mod api_server;
mod clip_server;
mod commands;
mod types;
mod db;

use std::sync::Mutex;
use std::path::PathBuf;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    clip_server::start_clip_server();
    api_server::start_api_server();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_http::init())
        .setup(|app| {
            // Initialize database state (will be populated when project opens)
            app.manage(db::DbState(Mutex::new(
                db::Database::new(&PathBuf::from(":memory:")).unwrap()
            )));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::fs::read_file,
            commands::fs::read_file_bytes,
            commands::fs::write_file,
            commands::fs::write_file_bytes,
            commands::fs::list_directory,
            commands::fs::copy_file,
            commands::fs::preprocess_file,
            commands::fs::delete_file,
            commands::fs::find_related_cortex_pages,
            commands::fs::create_directory,
            commands::fs::path_exists,
            commands::fs::rename_directory,
            commands::project::create_project,
            commands::project::open_project,
            commands::http::fetch_json,
            commands::append_file::append_to_file,
            commands::vault::vault_encrypt,
            commands::vault::vault_decrypt,
            commands::s3::s3_upload_vault,
            commands::s3::s3_download_vault,
            // Database commands
            db::db_search_cortex,
            db::db_get_all_pages,
            db::db_get_pages_by_type,
            db::db_get_page_by_path,
            db::db_sync_page,
            db::db_sync_links,
            db::db_get_all_links,
            db::db_get_page_links,
            db::db_delete_page,
            db::db_record_usage,
            db::db_get_usage_stats,
            db::db_get_total_cost,
            db::db_get_graph_stats,
            db::db_advanced_search,
            db::db_batch_sync_pages,
            db_init_project_database,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// Initialize database for a project
#[tauri::command]
async fn db_init_project_database(
    project_path: String,
    db_state: tauri::State<'_, db::DbState>,
) -> Result<(), String> {
    let db_path = PathBuf::from(&project_path)
        .join(".cortex")
        .join("cortex.db");

    // Create .cortex directory if it doesn't exist
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    // Create new database connection
    let new_db = db::Database::new(&db_path).map_err(|e| e.to_string())?;

    // Replace the database in state
    let mut db = db_state.0.lock().map_err(|e| e.to_string())?;
    *db = new_db;

    Ok(())
}
