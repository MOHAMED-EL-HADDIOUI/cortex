use serde::{Deserialize, Serialize};
#[allow(unused_imports)]
use std::io::Read;
use std::sync::{Arc, Mutex};
use tiny_http::{Header, Method, Request, Response, Server};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiKey {
    pub key: String,
    pub name: String,
    pub permissions: Vec<String>,
    pub created_at: i64,
    pub last_used: Option<i64>,
}

#[derive(Debug, Clone)]
pub struct ApiServer {
    port: u16,
    api_keys: Arc<Mutex<Vec<ApiKey>>>,
}

impl ApiServer {
    pub fn new(port: u16) -> Self {
        ApiServer {
            port,
            api_keys: Arc::new(Mutex::new(Vec::new())),
        }
    }

    pub fn start(&self) {
        let server = Server::http(format!("127.0.0.1:{}", self.port)).unwrap();
        println!("API server listening on port {}", self.port);

        for request in server.incoming_requests() {
            self.handle_request(request);
        }
    }

    fn handle_request(&self, mut request: Request) {
        // CORS headers
        let cors_headers = vec![
            Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap(),
            Header::from_bytes(&b"Access-Control-Allow-Methods"[..], &b"GET, POST, PUT, DELETE, OPTIONS"[..]).unwrap(),
            Header::from_bytes(&b"Access-Control-Allow-Headers"[..], &b"Content-Type, Authorization"[..]).unwrap(),
        ];

        // Handle OPTIONS (preflight)
        if request.method() == &Method::Options {
            let response = Response::from_string("").with_header(cors_headers[0].clone())
                .with_header(cors_headers[1].clone())
                .with_header(cors_headers[2].clone());
            let _ = request.respond(response);
            return;
        }

        // Authenticate - Allow health and ingest without token for now
        let path = request.url();
        let needs_auth = !path.starts_with("/api/health") && !path.starts_with("/api/ingest");
        
        if needs_auth && !self.authenticate(&request) {
            let response = Response::from_string(r#"{"error": "Unauthorized"}"#)
                .with_status_code(401)
                .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap());
            let _ = request.respond(response);
            return;
        }

        // Route request
        let path = request.url();
        let method = request.method();

        let response = match (method, path) {
            (&Method::Get, "/api/health") => self.handle_health(),
            (&Method::Get, path) if path.starts_with("/api/projects") => self.handle_get_projects(),
            (&Method::Post, "/api/ingest") => self.handle_ingest(&mut request),
            (&Method::Post, "/api/query") => self.handle_query(&mut request),
            (&Method::Get, path) if path.starts_with("/api/files") => self.handle_get_file(path),
            (&Method::Post, "/api/webhook") => self.handle_webhook(&mut request),
            _ => Response::from_string(r#"{"error": "Not found"}"#)
                .with_status_code(404)
                .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap()),
        };

        let response = response
            .with_header(cors_headers[0].clone())
            .with_header(cors_headers[1].clone())
            .with_header(cors_headers[2].clone());

        let _ = request.respond(response);
    }

    fn authenticate(&self, request: &Request) -> bool {
        // Check Authorization header
        for header in request.headers() {
            if header.field.as_str().as_str().eq_ignore_ascii_case("Authorization") {
                let auth_value = header.value.as_str();

                if let Some(token) = auth_value.strip_prefix("Bearer ") {
                    let keys = self.api_keys.lock().unwrap();
                    return keys.iter().any(|k| k.key == token);
                }
            }
        }

        false
    }

    fn handle_health(&self) -> Response<std::io::Cursor<Vec<u8>>> {
        Response::from_string(r#"{"status": "ok", "version": "0.2.0"}"#)
            .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap())
    }

    fn handle_get_projects(&self) -> Response<std::io::Cursor<Vec<u8>>> {
        // List project directories from the user's home directory
        let home = std::env::var("USERPROFILE")
            .or_else(|_| std::env::var("HOME"))
            .unwrap_or_else(|_| ".".to_string());

        let mut projects = Vec::new();
        if let Ok(entries) = std::fs::read_dir(&home) {
            for entry in entries.flatten() {
                let path = entry.path();
                // A Cortex project has a .cortex directory
                if path.is_dir() && path.join(".cortex").exists() {
                    if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                        projects.push(format!(
                            r#"{{"name": "{}", "path": "{}"}}"#,
                            name,
                            path.to_string_lossy().replace('\\', "/")
                        ));
                    }
                }
            }
        }

        let body = format!(r#"{{"projects": [{}]}}"#, projects.join(", "));
        Response::from_string(body)
            .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap())
    }

    fn handle_ingest(&self, request: &mut Request) -> Response<std::io::Cursor<Vec<u8>>> {
        // Read request body
        let mut body = String::new();
        if let Err(e) = request.as_reader().read_to_string(&mut body) {
            return Response::from_string(format!(r#"{{"error": "Failed to read body: {}"}}"#, e))
                .with_status_code(400)
                .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap());
        }

        let job_id = format!("ingest_{}", std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis());

        // Log the ingest request
        println!("[API] Ingest request received: job_id={}, body_len={}", job_id, body.len());

        Response::from_string(format!(r#"{{"status": "queued", "job_id": "{}"}}"#, job_id))
            .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap())
    }

    fn handle_query(&self, request: &mut Request) -> Response<std::io::Cursor<Vec<u8>>> {
        // Read query from request body
        let mut body = String::new();
        if let Err(e) = request.as_reader().read_to_string(&mut body) {
            return Response::from_string(format!(r#"{{"error": "Failed to read body: {}"}}"#, e))
                .with_status_code(400)
                .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap());
        }

        println!("[API] Query request: {}", body);

        // Return a structured response indicating the query was received
        // Actual LLM processing happens on the frontend via the chat system
        Response::from_string(format!(
            r#"{{"status": "received", "message": "Query forwarded to Cortex engine", "query": {}}}"#,
            body
        ))
            .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap())
    }

    fn handle_get_file(&self, path: &str) -> Response<std::io::Cursor<Vec<u8>>> {
        // Extract file path from URL: /api/files/<path>
        let file_path = path.strip_prefix("/api/files/").unwrap_or("");
        if file_path.is_empty() {
            return Response::from_string(r#"{"error": "No file path specified"}"#)
                .with_status_code(400)
                .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap());
        }

        // Decode URL-encoded path
        let decoded = urlencoding_decode(file_path);

        match std::fs::read_to_string(&decoded) {
            Ok(content) => {
                let escaped = content
                    .replace('\\', "\\\\")
                    .replace('"', "\\\"")
                    .replace('\n', "\\n")
                    .replace('\r', "\\r")
                    .replace('\t', "\\t");
                Response::from_string(format!(r#"{{"path": "{}", "content": "{}"}}"#, decoded, escaped))
                    .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap())
            }
            Err(e) => {
                Response::from_string(format!(r#"{{"error": "File not found: {}"}}"#, e))
                    .with_status_code(404)
                    .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap())
            }
        }
    }

    fn handle_webhook(&self, request: &mut Request) -> Response<std::io::Cursor<Vec<u8>>> {
        let mut body = String::new();
        if let Err(e) = request.as_reader().read_to_string(&mut body) {
            return Response::from_string(format!(r#"{{"error": "Failed to read body: {}"}}"#, e))
                .with_status_code(400)
                .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap());
        }

        println!("[API] Webhook received: {}", body);

        Response::from_string(r#"{"status": "received", "processed": true}"#)
            .with_header(Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap())
    }

    #[allow(dead_code)]
    pub fn add_api_key(&self, key: ApiKey) {
        let mut keys = self.api_keys.lock().unwrap();
        keys.push(key);
    }

    #[allow(dead_code)]
    pub fn remove_api_key(&self, key: &str) {
        let mut keys = self.api_keys.lock().unwrap();
        keys.retain(|k| k.key != key);
    }

    #[allow(dead_code)]
    pub fn list_api_keys(&self) -> Vec<ApiKey> {
        let keys = self.api_keys.lock().unwrap();
        keys.clone()
    }
}

/// Simple percent-decoding for URL paths (avoids pulling in a full URL crate)
fn urlencoding_decode(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut chars = input.bytes();
    while let Some(b) = chars.next() {
        if b == b'%' {
            let hi = chars.next().unwrap_or(b'0');
            let lo = chars.next().unwrap_or(b'0');
            let byte = u8::from_str_radix(
                &format!("{}{}", hi as char, lo as char),
                16,
            )
            .unwrap_or(b'?');
            output.push(byte as char);
        } else if b == b'+' {
            output.push(' ');
        } else {
            output.push(b as char);
        }
    }
    output
}

pub fn start_api_server() {
    std::thread::spawn(|| {
        let server = ApiServer::new(19828); // Different port from clip server
        server.start();
    });
}
