// Add missing Rust command for audit logging
use std::fs::OpenOptions;
use std::io::Write;

#[tauri::command]
pub fn append_to_file(path: String, content: String) -> Result<(), String> {
    let validated_path = crate::commands::fs::validate_path(&path)?;

    // Ensure parent directory exists
    if let Some(parent) = validated_path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create parent directory: {}", e))?;
    }

    // Open file in append mode
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&validated_path)
        .map_err(|e| format!("Failed to open file for append: {}", e))?;

    // Write content
    file.write_all(content.as_bytes())
        .map_err(|e| format!("Failed to append to file: {}", e))?;

    Ok(())
}
