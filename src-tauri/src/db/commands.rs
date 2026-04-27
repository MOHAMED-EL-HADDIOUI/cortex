use tauri::State;
use std::sync::Mutex;
use super::{Database, models::*, operations::*};

/// Tauri state wrapper for database
pub struct DbState(pub Mutex<Database>);

/// Search cortex pages using full-text search
#[tauri::command]
pub async fn db_search_cortex(
    query: String,
    limit: usize,
    db: State<'_, DbState>,
) -> Result<Vec<CortexPage>, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.full_text_search(&query, limit)
        .map_err(|e| e.to_string())
}

/// Get all cortex pages
#[tauri::command]
pub async fn db_get_all_pages(
    db: State<'_, DbState>,
) -> Result<Vec<CortexPage>, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.get_all_cortex_pages()
        .map_err(|e| e.to_string())
}

/// Get cortex pages by type
#[tauri::command]
pub async fn db_get_pages_by_type(
    page_type: String,
    db: State<'_, DbState>,
) -> Result<Vec<CortexPage>, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.get_pages_by_type(&page_type)
        .map_err(|e| e.to_string())
}

/// Get a cortex page by path
#[tauri::command]
pub async fn db_get_page_by_path(
    path: String,
    db: State<'_, DbState>,
) -> Result<Option<CortexPage>, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.get_cortex_page_by_path(&path)
        .map_err(|e| e.to_string())
}

/// Sync a cortex page from file to database
#[tauri::command]
pub async fn db_sync_page(
    path: String,
    title: String,
    page_type: String,
    content: String,
    sources: Option<Vec<String>>,
    tags: Option<Vec<String>>,
    db: State<'_, DbState>,
) -> Result<bool, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.sync_cortex_page_from_file(&path, &title, &page_type, &content, sources, tags)
        .map_err(|e| e.to_string())
}

/// Sync cortex links for a page
#[tauri::command]
pub async fn db_sync_links(
    page_path: String,
    content: String,
    db: State<'_, DbState>,
) -> Result<(), String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.sync_cortex_links_for_page(&page_path, &content)
        .map_err(|e| e.to_string())
}

/// Get all cortex links (for graph building)
#[tauri::command]
pub async fn db_get_all_links(
    db: State<'_, DbState>,
) -> Result<Vec<CortexLink>, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.get_all_cortex_links()
        .map_err(|e| e.to_string())
}

/// Get links for a specific page
#[tauri::command]
pub async fn db_get_page_links(
    page_id: i64,
    db: State<'_, DbState>,
) -> Result<Vec<CortexLink>, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.get_page_links(page_id)
        .map_err(|e| e.to_string())
}

/// Delete a cortex page
#[tauri::command]
pub async fn db_delete_page(
    path: String,
    db: State<'_, DbState>,
) -> Result<(), String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.delete_cortex_page(&path)
        .map_err(|e| e.to_string())
}

/// Record token usage
#[tauri::command]
pub async fn db_record_usage(
    operation: String,
    provider: String,
    model: String,
    input_tokens: i32,
    output_tokens: i32,
    cost_usd: f64,
    file_path: Option<String>,
    db: State<'_, DbState>,
) -> Result<(), String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;

    let usage = UsageRecord {
        id: 0,
        operation,
        provider,
        model,
        input_tokens,
        output_tokens,
        cost_usd,
        file_path,
        timestamp: chrono::Utc::now().timestamp(),
    };

    db.record_usage(&usage)
        .map_err(|e| e.to_string())
}

/// Get usage statistics for a time range
#[tauri::command]
pub async fn db_get_usage_stats(
    start_time: i64,
    end_time: i64,
    db: State<'_, DbState>,
) -> Result<Vec<UsageRecord>, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.get_usage_stats(start_time, end_time)
        .map_err(|e| e.to_string())
}

/// Get total cost for a time range
#[tauri::command]
pub async fn db_get_total_cost(
    start_time: i64,
    end_time: i64,
    db: State<'_, DbState>,
) -> Result<f64, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.get_total_cost(start_time, end_time)
        .map_err(|e| e.to_string())
}

/// Get graph statistics
#[tauri::command]
pub async fn db_get_graph_stats(
    db: State<'_, DbState>,
) -> Result<GraphStats, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    db.get_graph_stats()
        .map_err(|e| e.to_string())
}

/// Advanced search with filters
#[tauri::command]
pub async fn db_advanced_search(
    query: String,
    page_type: Option<String>,
    date_start: Option<i64>,
    date_end: Option<i64>,
    limit: Option<usize>,
    db: State<'_, DbState>,
) -> Result<Vec<CortexPage>, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;

    let filters = SearchFilters {
        page_type,
        date_start,
        date_end,
        limit,
    };

    db.advanced_search(&query, filters)
        .map_err(|e| e.to_string())
}

/// Batch sync multiple pages (for initial sync or bulk updates)
#[tauri::command]
pub async fn db_batch_sync_pages(
    pages: Vec<(String, String, String, String, Option<Vec<String>>, Option<Vec<String>>)>,
    db: State<'_, DbState>,
) -> Result<usize, String> {
    let db = db.0.lock().map_err(|e| e.to_string())?;
    let mut synced_count = 0;

    for (path, title, page_type, content, sources, tags) in pages {
        if db.sync_cortex_page_from_file(&path, &title, &page_type, &content, sources, tags)
            .map_err(|e| e.to_string())? {
            synced_count += 1;
        }
    }

    Ok(synced_count)
}
