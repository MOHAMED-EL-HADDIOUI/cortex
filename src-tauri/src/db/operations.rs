use super::{Database, models::*};
use rusqlite::{Result, params};

impl Database {
    /// Sync a cortex page from filesystem to database
    /// Returns true if the page was updated, false if it was already up-to-date
    pub fn sync_cortex_page_from_file(
        &self,
        path: &str,
        title: &str,
        page_type: &str,
        content: &str,
        sources: Option<Vec<String>>,
        tags: Option<Vec<String>>,
    ) -> Result<bool> {
        let content_hash = Self::compute_hash(content);
        let now = chrono::Utc::now().timestamp();

        // Check if page exists and has same hash
        if let Some(existing) = self.get_cortex_page_by_path(path)? {
            if existing.content_hash == content_hash {
                return Ok(false); // No changes
            }
        }

        let word_count = content.split_whitespace().count() as i32;
        let token_count = (word_count as f32 * 1.3) as i32; // Rough estimate

        let page = CortexPage {
            id: 0,
            path: path.to_string(),
            title: title.to_string(),
            page_type: page_type.to_string(),
            content: content.to_string(),
            content_hash,
            sources,
            tags,
            created_at: now,
            updated_at: now,
            word_count,
            token_count,
        };

        self.upsert_cortex_page(&page)?;
        Ok(true)
    }

    /// Extract and store cortex links from a page
    pub fn sync_cortex_links_for_page(&self, page_path: &str, content: &str) -> Result<()> {
        // Get page ID
        let page = self.get_cortex_page_by_path(page_path)?;
        if page.is_none() {
            return Ok(()); // Page doesn't exist yet
        }
        let page_id = page.unwrap().id;

        // Delete existing links for this page
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "DELETE FROM cortex_links WHERE source_page_id = ?1",
            params![page_id],
        )?;
        drop(conn);

        // Extract CortexLinks using regex pattern [[...]]
        let re = regex::Regex::new(r"\[\[([^\]]+)\]\]").unwrap();
        for cap in re.captures_iter(content) {
            let link_text = cap.get(1).unwrap().as_str();

            // Try to find target page by title or path
            if let Some(target_page) = self.find_page_by_title_or_path(link_text)? {
                let link = CortexLink {
                    id: 0,
                    source_page_id: page_id,
                    target_page_id: target_page.id,
                    link_text: Some(link_text.to_string()),
                    context: None,
                };
                self.upsert_cortex_link(&link)?;
            }
        }

        Ok(())
    }

    /// Find a page by title or path (fuzzy matching)
    fn find_page_by_title_or_path(&self, query: &str) -> Result<Option<CortexPage>> {
        let conn = self.conn.lock().unwrap();

        // Try exact path match first
        let mut stmt = conn.prepare(
            "SELECT id, path, title, type, content, content_hash, sources, tags, created_at, updated_at, word_count, token_count
             FROM cortex_pages WHERE path = ?1 OR title = ?1 LIMIT 1"
        )?;

        let mut rows = stmt.query(params![query])?;
        if let Some(row) = rows.next()? {
            return Ok(Some(CortexPage::from_row(row)?));
        }

        // Try fuzzy match on title
        let fuzzy_query = format!("%{}%", query);
        let mut stmt = conn.prepare(
            "SELECT id, path, title, type, content, content_hash, sources, tags, created_at, updated_at, word_count, token_count
             FROM cortex_pages WHERE title LIKE ?1 LIMIT 1"
        )?;

        let mut rows = stmt.query(params![fuzzy_query])?;
        if let Some(row) = rows.next()? {
            return Ok(Some(CortexPage::from_row(row)?));
        }

        Ok(None)
    }

    /// Get pages that need to be synced (file modified after last DB update)
    #[allow(dead_code)]
    pub fn get_stale_pages(&self, file_timestamps: Vec<(String, i64)>) -> Result<Vec<String>> {
        let mut stale = Vec::new();

        for (path, file_time) in file_timestamps {
            if let Some(page) = self.get_cortex_page_by_path(&path)? {
                if file_time > page.updated_at {
                    stale.push(path);
                }
            } else {
                // Page not in DB yet
                stale.push(path);
            }
        }

        Ok(stale)
    }

    /// Get graph statistics
    pub fn get_graph_stats(&self) -> Result<GraphStats> {
        let conn = self.conn.lock().unwrap();

        let total_pages: i32 = conn.query_row(
            "SELECT COUNT(*) FROM cortex_pages",
            [],
            |row| row.get(0),
        )?;

        let total_links: i32 = conn.query_row(
            "SELECT COUNT(*) FROM cortex_links",
            [],
            |row| row.get(0),
        )?;

        let pages_by_type: Vec<(String, i32)> = {
            let mut stmt = conn.prepare(
                "SELECT type, COUNT(*) FROM cortex_pages GROUP BY type"
            )?;
            let rows = stmt.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
            rows.collect::<Result<Vec<_>>>()?
        };

        Ok(GraphStats {
            total_pages,
            total_links,
            pages_by_type,
        })
    }

    /// Advanced search with filters
    pub fn advanced_search(&self, query: &str, filters: SearchFilters) -> Result<Vec<CortexPage>> {
        let conn = self.conn.lock().unwrap();

        let mut sql = String::from(
            "SELECT p.id, p.path, p.title, p.type, p.content, p.content_hash, p.sources, p.tags, p.created_at, p.updated_at, p.word_count, p.token_count
             FROM cortex_pages p"
        );

        let mut conditions = Vec::new();
        let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

        // Full-text search
        if !query.is_empty() {
            sql.push_str(" JOIN cortex_pages_fts fts ON p.id = fts.rowid");
            conditions.push("cortex_pages_fts MATCH ?");
            params_vec.push(Box::new(query.to_string()));
        }

        // Type filter
        if let Some(page_type) = &filters.page_type {
            conditions.push("p.type = ?");
            params_vec.push(Box::new(page_type.clone()));
        }

        // Date range filter
        if let Some(start) = filters.date_start {
            conditions.push("p.created_at >= ?");
            params_vec.push(Box::new(start));
        }
        if let Some(end) = filters.date_end {
            conditions.push("p.created_at <= ?");
            params_vec.push(Box::new(end));
        }

        // Build WHERE clause
        if !conditions.is_empty() {
            sql.push_str(" WHERE ");
            sql.push_str(&conditions.join(" AND "));
        }

        sql.push_str(" ORDER BY p.updated_at DESC");

        if let Some(limit) = filters.limit {
            sql.push_str(&format!(" LIMIT {}", limit));
        }

        let mut stmt = conn.prepare(&sql)?;

        // Convert params to references
        let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter()
            .map(|p| p.as_ref() as &dyn rusqlite::ToSql)
            .collect();

        let pages = stmt.query_map(params_refs.as_slice(), |row| CortexPage::from_row(row))?
            .collect::<Result<Vec<_>>>()?;

        Ok(pages)
    }
}

#[derive(Debug, Clone)]
pub struct SearchFilters {
    pub page_type: Option<String>,
    pub date_start: Option<i64>,
    pub date_end: Option<i64>,
    pub limit: Option<usize>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct GraphStats {
    pub total_pages: i32,
    pub total_links: i32,
    pub pages_by_type: Vec<(String, i32)>,
}
