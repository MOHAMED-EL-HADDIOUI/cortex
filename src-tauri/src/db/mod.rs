use rusqlite::{Connection, Result, params};
use std::path::Path;
use std::sync::{Arc, Mutex};
use sha2::{Sha256, Digest};

pub mod models;
pub mod operations;
pub mod commands;

pub use models::*;
pub use commands::*;

/// Database wrapper with thread-safe connection
pub struct Database {
    conn: Arc<Mutex<Connection>>,
}

impl Database {
    /// Create a new database connection and initialize schema
    pub fn new(db_path: &Path) -> Result<Self> {
        let conn = Connection::open(db_path)?;

        // Enable foreign keys
        conn.execute("PRAGMA foreign_keys = ON", [])?;

        // Initialize schema
        let schema = include_str!("schema.sql");
        conn.execute_batch(schema)?;

        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    /// Create an in-memory database (for testing)
    #[cfg(test)]
    pub fn new_in_memory() -> Result<Self> {
        let conn = Connection::open(":memory:")?;
        conn.execute("PRAGMA foreign_keys = ON", [])?;
        let schema = include_str!("schema.sql");
        conn.execute_batch(schema)?;

        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    /// Compute SHA256 hash of content
    pub fn compute_hash(content: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(content.as_bytes());
        format!("{:x}", hasher.finalize())
    }

    /// Upsert a cortex page (insert or update if exists)
    pub fn upsert_cortex_page(&self, page: &CortexPage) -> Result<i64> {
        let conn = self.conn.lock().unwrap();

        conn.execute(
            "INSERT INTO cortex_pages (path, title, type, content, content_hash, sources, tags, created_at, updated_at, word_count, token_count)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
             ON CONFLICT(path) DO UPDATE SET
                title = excluded.title,
                type = excluded.type,
                content = excluded.content,
                content_hash = excluded.content_hash,
                sources = excluded.sources,
                tags = excluded.tags,
                updated_at = excluded.updated_at,
                word_count = excluded.word_count,
                token_count = excluded.token_count",
            params![
                page.path,
                page.title,
                page.page_type,
                page.content,
                page.content_hash,
                page.sources.as_ref().map(|s| serde_json::to_string(s).unwrap()),
                page.tags.as_ref().map(|t| serde_json::to_string(t).unwrap()),
                page.created_at,
                page.updated_at,
                page.word_count,
                page.token_count,
            ],
        )?;

        Ok(conn.last_insert_rowid())
    }

    /// Get a cortex page by path
    pub fn get_cortex_page_by_path(&self, path: &str) -> Result<Option<CortexPage>> {
        let conn = self.conn.lock().unwrap();

        let mut stmt = conn.prepare(
            "SELECT id, path, title, type, content, content_hash, sources, tags, created_at, updated_at, word_count, token_count
             FROM cortex_pages WHERE path = ?1"
        )?;

        let mut rows = stmt.query(params![path])?;

        if let Some(row) = rows.next()? {
            Ok(Some(CortexPage::from_row(row)?))
        } else {
            Ok(None)
        }
    }

    /// Get all cortex pages
    pub fn get_all_cortex_pages(&self) -> Result<Vec<CortexPage>> {
        let conn = self.conn.lock().unwrap();

        let mut stmt = conn.prepare(
            "SELECT id, path, title, type, content, content_hash, sources, tags, created_at, updated_at, word_count, token_count
             FROM cortex_pages ORDER BY updated_at DESC"
        )?;

        let pages = stmt.query_map([], |row| CortexPage::from_row(row))?
            .collect::<Result<Vec<_>>>()?;

        Ok(pages)
    }

    /// Get cortex pages by type
    pub fn get_pages_by_type(&self, page_type: &str) -> Result<Vec<CortexPage>> {
        let conn = self.conn.lock().unwrap();

        let mut stmt = conn.prepare(
            "SELECT id, path, title, type, content, content_hash, sources, tags, created_at, updated_at, word_count, token_count
             FROM cortex_pages WHERE type = ?1 ORDER BY updated_at DESC"
        )?;

        let pages = stmt.query_map(params![page_type], |row| CortexPage::from_row(row))?
            .collect::<Result<Vec<_>>>()?;

        Ok(pages)
    }

    /// Full-text search using FTS5
    pub fn full_text_search(&self, query: &str, limit: usize) -> Result<Vec<CortexPage>> {
        let conn = self.conn.lock().unwrap();

        let mut stmt = conn.prepare(
            "SELECT p.id, p.path, p.title, p.type, p.content, p.content_hash, p.sources, p.tags, p.created_at, p.updated_at, p.word_count, p.token_count
             FROM cortex_pages p
             JOIN cortex_pages_fts fts ON p.id = fts.rowid
             WHERE cortex_pages_fts MATCH ?1
             ORDER BY rank
             LIMIT ?2"
        )?;

        let pages = stmt.query_map(params![query, limit], |row| CortexPage::from_row(row))?
            .collect::<Result<Vec<_>>>()?;

        Ok(pages)
    }

    /// Delete a cortex page by path
    pub fn delete_cortex_page(&self, path: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM cortex_pages WHERE path = ?1", params![path])?;
        Ok(())
    }

    /// Insert or update a cortex link
    pub fn upsert_cortex_link(&self, link: &CortexLink) -> Result<()> {
        let conn = self.conn.lock().unwrap();

        conn.execute(
            "INSERT INTO cortex_links (source_page_id, target_page_id, link_text, context)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(source_page_id, target_page_id) DO UPDATE SET
                link_text = excluded.link_text,
                context = excluded.context",
            params![link.source_page_id, link.target_page_id, link.link_text, link.context],
        )?;

        Ok(())
    }

    /// Get all cortex links (for graph building)
    pub fn get_all_cortex_links(&self) -> Result<Vec<CortexLink>> {
        let conn = self.conn.lock().unwrap();

        let mut stmt = conn.prepare(
            "SELECT id, source_page_id, target_page_id, link_text, context FROM cortex_links"
        )?;

        let links = stmt.query_map([], |row| {
            Ok(CortexLink {
                id: row.get(0)?,
                source_page_id: row.get(1)?,
                target_page_id: row.get(2)?,
                link_text: row.get(3)?,
                context: row.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

        Ok(links)
    }

    /// Get links for a specific page
    pub fn get_page_links(&self, page_id: i64) -> Result<Vec<CortexLink>> {
        let conn = self.conn.lock().unwrap();

        let mut stmt = conn.prepare(
            "SELECT id, source_page_id, target_page_id, link_text, context
             FROM cortex_links
             WHERE source_page_id = ?1 OR target_page_id = ?1"
        )?;

        let links = stmt.query_map(params![page_id], |row| {
            Ok(CortexLink {
                id: row.get(0)?,
                source_page_id: row.get(1)?,
                target_page_id: row.get(2)?,
                link_text: row.get(3)?,
                context: row.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

        Ok(links)
    }

    /// Record token usage
    pub fn record_usage(&self, usage: &UsageRecord) -> Result<()> {
        let conn = self.conn.lock().unwrap();

        conn.execute(
            "INSERT INTO usage_records (operation, provider, model, input_tokens, output_tokens, cost_usd, file_path, timestamp)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                usage.operation,
                usage.provider,
                usage.model,
                usage.input_tokens,
                usage.output_tokens,
                usage.cost_usd,
                usage.file_path,
                usage.timestamp,
            ],
        )?;

        Ok(())
    }

    /// Get usage statistics for a time range
    pub fn get_usage_stats(&self, start_time: i64, end_time: i64) -> Result<Vec<UsageRecord>> {
        let conn = self.conn.lock().unwrap();

        let mut stmt = conn.prepare(
            "SELECT id, operation, provider, model, input_tokens, output_tokens, cost_usd, file_path, timestamp
             FROM usage_records
             WHERE timestamp BETWEEN ?1 AND ?2
             ORDER BY timestamp DESC"
        )?;

        let records = stmt.query_map(params![start_time, end_time], |row| {
            Ok(UsageRecord {
                id: row.get(0)?,
                operation: row.get(1)?,
                provider: row.get(2)?,
                model: row.get(3)?,
                input_tokens: row.get(4)?,
                output_tokens: row.get(5)?,
                cost_usd: row.get(6)?,
                file_path: row.get(7)?,
                timestamp: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

        Ok(records)
    }

    /// Get total cost for a time range
    pub fn get_total_cost(&self, start_time: i64, end_time: i64) -> Result<f64> {
        let conn = self.conn.lock().unwrap();

        let cost: f64 = conn.query_row(
            "SELECT COALESCE(SUM(cost_usd), 0.0) FROM usage_records WHERE timestamp BETWEEN ?1 AND ?2",
            params![start_time, end_time],
            |row| row.get(0),
        )?;

        Ok(cost)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_database_creation() {
        let db = Database::new_in_memory().unwrap();
        assert!(db.conn.lock().is_ok());
    }

    #[test]
    fn test_upsert_cortex_page() {
        let db = Database::new_in_memory().unwrap();

        let page = CortexPage {
            id: 0,
            path: "test/page.md".to_string(),
            title: "Test Page".to_string(),
            page_type: "concept".to_string(),
            content: "Test content".to_string(),
            content_hash: Database::compute_hash("Test content"),
            sources: Some(vec!["source1.md".to_string()]),
            tags: Some(vec!["test".to_string()]),
            created_at: 1000,
            updated_at: 1000,
            word_count: 2,
            token_count: 5,
        };

        let id = db.upsert_cortex_page(&page).unwrap();
        assert!(id > 0);

        let retrieved = db.get_cortex_page_by_path("test/page.md").unwrap();
        assert!(retrieved.is_some());
        assert_eq!(retrieved.unwrap().title, "Test Page");
    }

    #[test]
    fn test_full_text_search() {
        let db = Database::new_in_memory().unwrap();

        let page = CortexPage {
            id: 0,
            path: "test/search.md".to_string(),
            title: "Machine Learning".to_string(),
            page_type: "concept".to_string(),
            content: "Machine learning is a subset of artificial intelligence".to_string(),
            content_hash: Database::compute_hash("Machine learning is a subset of artificial intelligence"),
            sources: None,
            tags: Some(vec!["ai".to_string(), "ml".to_string()]),
            created_at: 1000,
            updated_at: 1000,
            word_count: 9,
            token_count: 15,
        };

        db.upsert_cortex_page(&page).unwrap();

        let results = db.full_text_search("machine learning", 10).unwrap();
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].title, "Machine Learning");
    }
}
