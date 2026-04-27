use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use std::collections::HashMap;
use tiny_http::{Header, Method, Response, Server};

static CURRENT_PROJECT: Mutex<String> = Mutex::new(String::new());
static PENDING_CLIPS: Mutex<Vec<(String, String)>> = Mutex::new(Vec::new());

// Rate limiting: track requests per IP
struct RateLimiter {
    requests: HashMap<String, Vec<Instant>>,
    max_requests: usize,
    window: Duration,
}

impl RateLimiter {
    fn new(max_requests: usize, window_secs: u64) -> Self {
        Self {
            requests: HashMap::new(),
            max_requests,
            window: Duration::from_secs(window_secs),
        }
    }

    fn check_rate_limit(&mut self, ip: &str) -> bool {
        let now = Instant::now();
        let entry = self.requests.entry(ip.to_string()).or_insert_with(Vec::new);

        // Remove old requests outside the window
        entry.retain(|&time| now.duration_since(time) < self.window);

        if entry.len() >= self.max_requests {
            return false; // Rate limit exceeded
        }

        entry.push(now);
        true
    }

    fn cleanup_old_entries(&mut self) {
        let now = Instant::now();
        self.requests.retain(|_, times| {
            times.retain(|&time| now.duration_since(time) < self.window);
            !times.is_empty()
        });
    }
}

static RATE_LIMITER: OnceLock<Mutex<RateLimiter>> = OnceLock::new();

fn get_rate_limiter() -> &'static Mutex<RateLimiter> {
    RATE_LIMITER.get_or_init(|| {
        Mutex::new(RateLimiter::new(60, 60)) // 60 requests per minute
    })
}

pub fn start_clip_server() {
    thread::spawn(|| {
        let server = match Server::http("127.0.0.1:19827") {
            Ok(s) => s,
            Err(e) => {
                eprintln!("Failed to start clip server: {}", e);
                return;
            }
        };

        println!("Clip server listening on http://127.0.0.1:19827");

        for mut request in server.incoming_requests() {
            // Get client IP for rate limiting
            let client_ip = request
                .remote_addr()
                .map(|addr| addr.to_string())
                .unwrap_or_else(|| "unknown".to_string());

            // Check rate limit
            let rate_ok = {
                let mut limiter = get_rate_limiter().lock().unwrap();
                limiter.check_rate_limit(&client_ip)
            };

            if !rate_ok {
                let error_body = r#"{"ok":false,"error":"Rate limit exceeded. Please try again later."}"#;
                let mut response = Response::from_string(error_body).with_status_code(429);
                response.add_header(
                    Header::from_bytes("Content-Type", "application/json").unwrap()
                );
                let _ = request.respond(response);
                continue;
            }

            let cors_headers = vec![
                Header::from_bytes("Access-Control-Allow-Origin", "*").unwrap(),
                Header::from_bytes("Access-Control-Allow-Methods", "GET, POST, OPTIONS").unwrap(),
                Header::from_bytes("Access-Control-Allow-Headers", "Content-Type").unwrap(),
                Header::from_bytes("Content-Type", "application/json").unwrap(),
                Header::from_bytes("X-Content-Type-Options", "nosniff").unwrap(),
                Header::from_bytes("X-Frame-Options", "DENY").unwrap(),
            ];

            // Handle CORS preflight
            if request.method() == &Method::Options {
                let mut response = Response::from_string("").with_status_code(204);
                for h in &cors_headers {
                    response.add_header(h.clone());
                }
                let _ = request.respond(response);
                continue;
            }

            let url = request.url().to_string();

            match (request.method(), url.as_str()) {
                (&Method::Get, "/status") => {
                    let body = r#"{"ok":true,"version":"0.2.0"}"#;
                    let mut response = Response::from_string(body);
                    for h in &cors_headers {
                        response.add_header(h.clone());
                    }
                    let _ = request.respond(response);
                }
                (&Method::Get, "/project") => {
                    let path = CURRENT_PROJECT.lock().unwrap().clone();
                    let body = format!(r#"{{"ok":true,"path":"{}"}}"#, path.replace('"', r#"\""#));
                    let mut response = Response::from_string(body);
                    for h in &cors_headers {
                        response.add_header(h.clone());
                    }
                    let _ = request.respond(response);
                }
                (&Method::Post, "/project") => {
                    let mut body = String::new();
                    if let Err(e) = request.as_reader().read_to_string(&mut body) {
                        let err = format!(r#"{{"ok":false,"error":"Failed to read body: {}"}}"#, e);
                        let mut response = Response::from_string(err).with_status_code(400);
                        for h in &cors_headers {
                            response.add_header(h.clone());
                        }
                        let _ = request.respond(response);
                        continue;
                    }

                    // Validate body size (max 1KB for project path)
                    if body.len() > 1024 {
                        let err = r#"{"ok":false,"error":"Request body too large"}"#;
                        let mut response = Response::from_string(err).with_status_code(413);
                        for h in &cors_headers {
                            response.add_header(h.clone());
                        }
                        let _ = request.respond(response);
                        continue;
                    }

                    let result = handle_set_project(&body);
                    let status = if result.contains(r#""ok":true"#) { 200 } else { 400 };
                    let mut response = Response::from_string(result).with_status_code(status);
                    for h in &cors_headers {
                        response.add_header(h.clone());
                    }
                    let _ = request.respond(response);
                }
                (&Method::Post, "/clip") => {
                    let mut body = String::new();
                    if let Err(e) = request.as_reader().read_to_string(&mut body) {
                        let err = format!(r#"{{"ok":false,"error":"Failed to read body: {}"}}"#, e);
                        let mut response = Response::from_string(err).with_status_code(400);
                        for h in &cors_headers {
                            response.add_header(h.clone());
                        }
                        let _ = request.respond(response);
                        continue;
                    }

                    // Validate body size (max 5MB for clips)
                    if body.len() > 5 * 1024 * 1024 {
                        let err = r#"{"ok":false,"error":"Clip content too large (max 5MB)"}"#;
                        let mut response = Response::from_string(err).with_status_code(413);
                        for h in &cors_headers {
                            response.add_header(h.clone());
                        }
                        let _ = request.respond(response);
                        continue;
                    }

                    let result = handle_clip(&body);
                    let status = if result.contains(r#""ok":true"#) { 200 } else { 500 };
                    let mut response = Response::from_string(result).with_status_code(status);
                    for h in &cors_headers {
                        response.add_header(h.clone());
                    }
                    let _ = request.respond(response);
                }
                _ => {
                    let body = r#"{"ok":false,"error":"Not found"}"#;
                    let mut response = Response::from_string(body).with_status_code(404);
                    for h in &cors_headers {
                        response.add_header(h.clone());
                    }
                    let _ = request.respond(response);
                }
            }
        }
    });

    // Cleanup thread for rate limiter
    thread::spawn(|| {
        loop {
            thread::sleep(Duration::from_secs(300)); // Every 5 minutes
            if let Ok(mut limiter) = get_rate_limiter().lock() {
                limiter.cleanup_old_entries();
            }
        }
    });
}

fn handle_set_project(body: &str) -> String {
    let parsed: serde_json::Value = match serde_json::from_str(body) {
        Ok(v) => v,
        Err(e) => return format!(r#"{{"ok":false,"error":"Invalid JSON: {}"}}"#, e),
    };

    let path = match parsed["path"].as_str() {
        Some(p) => p.to_string(),
        None => return r#"{"ok":false,"error":"path field is required"}"#.to_string(),
    };

    // Validate path doesn't contain suspicious patterns
    if path.contains("..") || path.contains("~") {
        return r#"{"ok":false,"error":"Invalid path: path traversal not allowed"}"#.to_string();
    }

    match CURRENT_PROJECT.lock() {
        Ok(mut guard) => {
            *guard = path;
            r#"{"ok":true}"#.to_string()
        }
        Err(e) => format!(r#"{{"ok":false,"error":"Lock error: {}"}}"#, e),
    }
}

fn handle_clip(body: &str) -> String {
    let parsed: serde_json::Value = match serde_json::from_str(body) {
        Ok(v) => v,
        Err(e) => return format!(r#"{{"ok":false,"error":"Invalid JSON: {}"}}"#, e),
    };

    let title = parsed["title"].as_str().unwrap_or("Untitled");
    let url = parsed["url"].as_str().unwrap_or("");
    let content = parsed["content"].as_str().unwrap_or("");

    // Sanitize title to prevent injection
    let title = title.replace('"', "'").replace('\n', " ").replace('\r', " ");
    let title = if title.len() > 200 {
        format!("{}...", &title[..200])
    } else {
        title
    };

    // Use projectPath from request body, or fall back to globally-set project path
    let project_path_from_body = parsed["projectPath"].as_str().unwrap_or("").to_string();
    let project_path = if project_path_from_body.is_empty() {
        match CURRENT_PROJECT.lock() {
            Ok(guard) => guard.clone(),
            Err(e) => return format!(r#"{{"ok":false,"error":"Lock error: {}"}}"#, e),
        }
    } else {
        project_path_from_body
    };

    if project_path.is_empty() {
        return r#"{"ok":false,"error":"projectPath is required"}"#.to_string();
    }

    // Validate project path
    if project_path.contains("..") || project_path.contains("~") {
        return r#"{"ok":false,"error":"Invalid project path"}"#.to_string();
    }

    if content.is_empty() {
        return r#"{"ok":false,"error":"content is required"}"#.to_string();
    }

    let date = chrono::Local::now().format("%Y-%m-%d").to_string();
    let date_compact = chrono::Local::now().format("%Y%m%d").to_string();

    // Generate slug from title
    let slug_raw: String = title
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == ' ' || c == '-' {
                c
            } else {
                ' '
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join("-")
        .to_lowercase();
    let slug: String = slug_raw.chars().take(50).collect();

    let base_name = format!("{}-{}", slug, date_compact);
    let dir_path = std::path::Path::new(&project_path).join("raw").join("sources");

    // Ensure directory exists
    if let Err(e) = std::fs::create_dir_all(&dir_path) {
        return format!(r#"{{"ok":false,"error":"Failed to create directory: {}"}}"#, e);
    }

    // Find unique filename
    let mut file_path = dir_path.join(format!("{}.md", base_name));
    let mut counter = 2u32;
    while file_path.exists() {
        file_path = dir_path.join(format!("{}-{}.md", base_name, counter));
        counter += 1;
        if counter > 1000 {
            return r#"{"ok":false,"error":"Too many files with same name"}"#.to_string();
        }
    }
    let file_path = file_path.to_string_lossy().to_string();

    // Build markdown content
    let markdown = format!(
        "---\ntype: clip\ntitle: \"{}\"\nurl: \"{}\"\nclipped: {}\norigin: web-clip\nsources: []\ntags: [web-clip]\n---\n\n# {}\n\nSource: {}\n\n{}\n",
        title.replace('"', "'"),
        url.replace('"', "'"),
        date,
        title,
        url,
        content,
    );

    if let Err(e) = std::fs::write(&file_path, &markdown) {
        return format!(r#"{{"ok":false,"error":"Failed to write file: {}"}}"#, e);
    }

    // Compute relative path
    let relative_path = {
        let full = std::path::Path::new(&file_path);
        let base = std::path::Path::new(&project_path);
        full.strip_prefix(base)
            .map(|p| p.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|_| file_path.replace('\\', "/"))
    };

    // Add to pending clips
    if let Ok(mut pending) = PENDING_CLIPS.lock() {
        pending.push((project_path, file_path.clone()));
    }

    format!(r#"{{"ok":true,"path":"{}"}}"#, relative_path.replace('"', r#"\""#))
}
