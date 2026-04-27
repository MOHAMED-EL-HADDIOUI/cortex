use std::fs;
use std::path::{Path, PathBuf};
use calamine::Reader;

/// Known binary formats that need special extraction
const OFFICE_EXTS: &[&str] = &["docx", "pptx", "xlsx", "odt", "ods", "odp"];
const IMAGE_EXTS: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "tiff", "tif", "avif", "heic", "heif", "svg",
];
const MEDIA_EXTS: &[&str] = &[
    "mp4", "webm", "mov", "avi", "mkv", "flv", "wmv", "m4v",
    "mp3", "wav", "ogg", "flac", "aac", "m4a", "wma",
];
const LEGACY_DOC_EXTS: &[&str] = &["doc", "xls", "ppt", "pages", "numbers", "key", "epub"];

/// Check if a path exists
#[tauri::command]
pub fn path_exists(path: String) -> Result<bool, String> {
    let path_buf = PathBuf::from(&path);
    Ok(path_buf.exists())
}

/// Rename a directory (for migration)
#[tauri::command]
pub fn rename_directory(old_path: String, new_path: String) -> Result<(), String> {
    let old = PathBuf::from(&old_path);
    let new = PathBuf::from(&new_path);

    if !old.exists() {
        return Err(format!("Source directory does not exist: {}", old_path));
    }

    if new.exists() {
        return Err(format!("Destination directory already exists: {}", new_path));
    }

    fs::rename(&old, &new)
        .map_err(|e| format!("Failed to rename directory: {}", e))?;

    Ok(())
}

/// Validate that a path is safe and doesn't contain path traversal attempts
pub(crate) fn validate_path(path: &str) -> Result<PathBuf, String> {
    let path_buf = PathBuf::from(path);

    // Check for path traversal attempts
    let components: Vec<_> = path_buf.components().collect();
    for component in &components {
        let component_str = component.as_os_str().to_string_lossy();
        if component_str == ".." {
            return Err("Path traversal detected: '..' is not allowed".to_string());
        }
        if component_str.starts_with("..") {
            return Err("Path traversal detected: paths starting with '..' are not allowed".to_string());
        }
    }

    // Canonicalize to resolve any remaining issues
    match path_buf.canonicalize() {
        Ok(canonical) => Ok(canonical),
        Err(_) => {
            // If canonicalize fails (e.g., path doesn't exist yet), just return the original
            // but ensure it's absolute
            if path_buf.is_absolute() {
                Ok(path_buf)
            } else {
                Err("Relative paths are not allowed".to_string())
            }
        }
    }
}

/// Validate that a path is within an allowed base directory
#[allow(dead_code)]
fn validate_path_within_base(path: &Path, base: &Path) -> Result<(), String> {
    let canonical_path = path.canonicalize()
        .unwrap_or_else(|_| path.to_path_buf());
    let canonical_base = base.canonicalize()
        .unwrap_or_else(|_| base.to_path_buf());

    if !canonical_path.starts_with(&canonical_base) {
        return Err(format!(
            "Access denied: path '{}' is outside allowed directory '{}'",
            path.display(),
            base.display()
        ));
    }

    Ok(())
}

#[tauri::command]
pub fn read_file(path: String) -> Result<String, String> {
    let validated_path = validate_path(&path)?;
    let p = validated_path.as_path();

    let ext = p
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();

    match ext.as_str() {
        "pdf" => {
            match pdf_extract::extract_text(&path) {
                Ok(text) => Ok(text),
                Err(e) => Ok(format!("[PDF Extraction Error: {} — {}]",
                    p.file_name().unwrap_or_default().to_string_lossy(), e))
            }
        }
        e if OFFICE_EXTS.contains(&e) => {
            match e {
                "docx" => {
                    // Extract text from DOCX using docx-rs
                    match fs::read(&validated_path) {
                        Ok(bytes) => {
                            match docx_rs::read_docx(&bytes) {
                                Ok(doc) => {
                                    let mut text = String::new();
                                    for child in doc.document.children {
                                        if let docx_rs::DocumentChild::Paragraph(para) = child {
                                            for pc in &para.children {
                                                if let docx_rs::ParagraphChild::Run(run) = pc {
                                                    for rc in &run.children {
                                                        if let docx_rs::RunChild::Text(t) = rc {
                                                            text.push_str(&t.text);
                                                        }
                                                    }
                                                }
                                            }
                                            text.push('\n');
                                        }
                                    }
                                    if text.trim().is_empty() {
                                        Ok(format!("[DOCX: {} — no extractable text content]",
                                            p.file_name().unwrap_or_default().to_string_lossy()))
                                    } else {
                                        Ok(text)
                                    }
                                }
                                Err(e) => Ok(format!("[DOCX Parse Error: {} — {}]",
                                    p.file_name().unwrap_or_default().to_string_lossy(), e))
                            }
                        }
                        Err(e) => Ok(format!("[DOCX Read Error: {} — {}]",
                            p.file_name().unwrap_or_default().to_string_lossy(), e))
                    }
                }
                "xlsx" | "xls" | "ods" => {
                    // Extract text from spreadsheets using calamine
                    match calamine::open_workbook_auto(&validated_path) {
                        Ok(mut workbook) => {
                            let mut text = String::new();
                            let sheet_names: Vec<String> = workbook.sheet_names().to_vec();
                            for name in &sheet_names {
                                text.push_str(&format!("## Sheet: {}\n", name));
                                if let Ok(range) = workbook.worksheet_range(name) {
                                    for row in range.rows() {
                                        let cells: Vec<String> = row.iter().map(|c| {
                                            match c {
                                                calamine::Data::Empty => String::new(),
                                                calamine::Data::String(s) => s.clone(),
                                                calamine::Data::Float(f) => f.to_string(),
                                                calamine::Data::Int(i) => i.to_string(),
                                                calamine::Data::Bool(b) => b.to_string(),
                                                _ => format!("{:?}", c),
                                            }
                                        }).collect();
                                        text.push_str(&format!("| {} |\n", cells.join(" | ")));
                                    }
                                    text.push('\n');
                                }
                            }
                            if text.trim().is_empty() {
                                Ok(format!("[Spreadsheet: {} — no data]",
                                    p.file_name().unwrap_or_default().to_string_lossy()))
                            } else {
                                Ok(text)
                            }
                        }
                        Err(e) => Ok(format!("[Spreadsheet Error: {} — {}]",
                            p.file_name().unwrap_or_default().to_string_lossy(), e))
                    }
                }
                _ => {
                    let size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
                    Ok(format!("[Office Document: {} ({:.1} KB) — .{} extraction not yet supported]",
                        p.file_name().unwrap_or_default().to_string_lossy(), size as f64 / 1024.0, e))
                }
            }
        }
        e if IMAGE_EXTS.contains(&e) => {
            let size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
            Ok(format!("[Image: {} ({:.1} KB)]", p.file_name().unwrap_or_default().to_string_lossy(), size as f64 / 1024.0))
        }
        e if MEDIA_EXTS.contains(&e) => {
            let size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
            Ok(format!("[Media: {} ({:.1} MB)]", p.file_name().unwrap_or_default().to_string_lossy(), size as f64 / 1048576.0))
        }
        e if LEGACY_DOC_EXTS.contains(&e) => {
            Ok(format!("[Document: {} — text extraction not supported for .{} format]",
                p.file_name().unwrap_or_default().to_string_lossy(), e))
        }
        _ => {
            // Try reading as text; if it fails (binary), return a friendly message
            match fs::read_to_string(&path) {
                Ok(content) => Ok(content),
                Err(_) => {
                    let size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
                    Ok(format!("[Binary file: {} ({:.1} KB)]",
                        p.file_name().unwrap_or_default().to_string_lossy(), size as f64 / 1024.0))
                }
            }
        }
    }
}

#[tauri::command]
pub fn read_file_bytes(path: String) -> Result<Vec<u8>, String> {
    let validated_path = validate_path(&path)?;
    fs::read(&validated_path)
        .map_err(|e| format!("Failed to read file bytes '{}': {}", path, e))
}

#[tauri::command]
pub fn write_file_bytes(path: String, content: Vec<u8>) -> Result<(), String> {
    let validated_path = validate_path(&path)?;

    if let Some(parent) = validated_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create parent directory: {}", e))?;
    }

    fs::write(&validated_path, content)
        .map_err(|e| format!("Failed to write file bytes '{}': {}", path, e))
}

#[tauri::command]
pub fn write_file(path: String, content: String) -> Result<(), String> {
    let validated_path = validate_path(&path)?;

    // Ensure parent directory exists
    if let Some(parent) = validated_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create parent directory: {}", e))?;
    }

    fs::write(&validated_path, content)
        .map_err(|e| format!("Failed to write file '{}': {}", path, e))
}

#[tauri::command]
pub fn delete_file(path: String) -> Result<(), String> {
    let validated_path = validate_path(&path)?;

    if validated_path.is_dir() {
        fs::remove_dir_all(&validated_path)
            .map_err(|e| format!("Failed to delete directory '{}': {}", path, e))
    } else {
        fs::remove_file(&validated_path)
            .map_err(|e| format!("Failed to delete file '{}': {}", path, e))
    }
}

#[tauri::command]
pub fn copy_file(source: String, destination: String) -> Result<(), String> {
    let validated_src = validate_path(&source)?;
    let validated_dst = validate_path(&destination)?;

    // Ensure destination parent directory exists
    if let Some(parent) = validated_dst.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create destination directory: {}", e))?;
    }

    fs::copy(&validated_src, &validated_dst)
        .map_err(|e| format!("Failed to copy file from '{}' to '{}': {}", source, destination, e))?;

    Ok(())
}

#[tauri::command]
pub fn create_directory(path: String) -> Result<(), String> {
    let validated_path = validate_path(&path)?;

    fs::create_dir_all(&validated_path)
        .map_err(|e| format!("Failed to create directory '{}': {}", path, e))
}

#[tauri::command]
pub fn list_directory(path: String) -> Result<Vec<crate::types::cortex::FileNode>, String> {
    let validated_path = validate_path(&path)?;

    let entries = fs::read_dir(&validated_path)
        .map_err(|e| format!("Failed to read directory '{}': {}", path, e))?;

    let mut nodes = Vec::new();
    for entry in entries {
        if let Ok(entry) = entry {
            let entry_path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            let path_str = entry_path.to_string_lossy().to_string().replace('\\', "/");
            let is_dir = entry_path.is_dir();

            let children = if is_dir {
                // Recursively list children
                match list_directory(path_str.clone()) {
                    Ok(child_nodes) => Some(child_nodes),
                    Err(_) => None,
                }
            } else {
                None
            };

            nodes.push(crate::types::cortex::FileNode {
                name,
                path: path_str,
                is_dir,
                children,
            });
        }
    }

    Ok(nodes)
}

#[tauri::command]
pub fn preprocess_file(path: String) -> Result<String, String> {
    // Preprocess file - for now just return basic info
    let validated_path = validate_path(&path)?;

    let metadata = fs::metadata(&validated_path)
        .map_err(|e| format!("Failed to get file metadata: {}", e))?;

    let size = metadata.len();
    let is_dir = metadata.is_dir();

    Ok(format!("{{\"size\":{},\"isDirectory\":{}}}", size, is_dir))
}

#[tauri::command]
pub fn find_related_cortex_pages(project_path: String, source_name: String) -> Result<Vec<String>, String> {
    let validated_path = validate_path(&project_path)?;
    let cortex_dir = validated_path.join("cortex");

    if !cortex_dir.exists() {
        return Ok(Vec::new());
    }

    let mut related = Vec::new();
    let source_lower = source_name.to_lowercase();

    // Recursively scan cortex directory for .md files
    fn scan_dir(dir: &Path, source_lower: &str, related: &mut Vec<String>) {
        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    scan_dir(&path, source_lower, related);
                } else if path.extension().and_then(|e| e.to_str()) == Some("md") {
                    if let Ok(content) = fs::read_to_string(&path) {
                        // Check frontmatter sources[] field
                        if let Some(fm) = content.strip_prefix("---") {
                            if let Some(end) = fm.find("\n---") {
                                let frontmatter = &fm[..end];
                                // Check if sources field contains the source name
                                if frontmatter.to_lowercase().contains(source_lower) {
                                    related.push(
                                        path.to_string_lossy().replace('\\', "/")
                                    );
                                    continue;
                                }
                            }
                        }
                        // Also check body for [[source_name]] wiki-links
                        let body_lower = content.to_lowercase();
                        if body_lower.contains(&format!("[[{}]]", source_lower))
                            || body_lower.contains(&format!("[[{}|", source_lower))
                        {
                            related.push(
                                path.to_string_lossy().replace('\\', "/")
                            );
                        }
                    }
                }
            }
        }
    }

    scan_dir(&cortex_dir, &source_lower, &mut related);
    Ok(related)
}
