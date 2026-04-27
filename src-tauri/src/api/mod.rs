// REST API Server for Cortex
// Provides HTTP endpoints for external integrations and mobile apps

use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::Json,
    routing::{delete, get, post, put},
    Router,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::RwLock;
use tower_http::cors::{Any, CorsLayer};

mod auth;
mod projects;
mod cortex;
mod search;
mod ingest;
mod collaboration;

pub use auth::{AuthState, Claims};

// API Server State
#[derive(Clone)]
pub struct ApiState {
    pub auth: Arc<RwLock<AuthState>>,
    pub db_pool: sqlx::PgPool,
}

// API Response wrapper
#[derive(Serialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub data: Option<T>,
    pub error: Option<String>,
    pub timestamp: i64,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn success(data: T) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
            timestamp: chrono::Utc::now().timestamp(),
        }
    }

    pub fn error(message: String) -> ApiResponse<()> {
        ApiResponse {
            success: false,
            data: None,
            error: Some(message),
            timestamp: chrono::Utc::now().timestamp(),
        }
    }
}

// Pagination parameters
#[derive(Deserialize)]
pub struct PaginationParams {
    #[serde(default = "default_page")]
    pub page: u32,
    #[serde(default = "default_limit")]
    pub limit: u32,
}

fn default_page() -> u32 { 1 }
fn default_limit() -> u32 { 20 }

// Health check endpoint
async fn health_check() -> Json<ApiResponse<String>> {
    Json(ApiResponse::success("OK".to_string()))
}

// Build API router
pub fn create_router(state: ApiState) -> Router {
    // CORS configuration
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        // Health check
        .route("/health", get(health_check))

        // Authentication
        .route("/auth/login", post(auth::login))
        .route("/auth/logout", post(auth::logout))
        .route("/auth/refresh", post(auth::refresh_token))
        .route("/auth/register", post(auth::register))

        // Projects
        .route("/projects", get(projects::list_projects))
        .route("/projects", post(projects::create_project))
        .route("/projects/:id", get(projects::get_project))
        .route("/projects/:id", put(projects::update_project))
        .route("/projects/:id", delete(projects::delete_project))

        // Cortex pages
        .route("/projects/:id/cortex", get(cortex::list_pages))
        .route("/projects/:id/cortex/:page_path", get(cortex::get_page))
        .route("/projects/:id/cortex/:page_path", put(cortex::update_page))
        .route("/projects/:id/cortex/:page_path", delete(cortex::delete_page))

        // Search
        .route("/projects/:id/search", get(search::search_cortex))
        .route("/projects/:id/search/advanced", post(search::advanced_search))

        // Ingest
        .route("/projects/:id/ingest", post(ingest::ingest_file))
        .route("/projects/:id/ingest/status/:job_id", get(ingest::get_ingest_status))

        // Collaboration
        .route("/projects/:id/collaborators", get(collaboration::list_collaborators))
        .route("/projects/:id/collaborators", post(collaboration::add_collaborator))
        .route("/projects/:id/collaborators/:user_id", delete(collaboration::remove_collaborator))

        // Webhooks
        .route("/webhooks", get(webhooks::list_webhooks))
        .route("/webhooks", post(webhooks::create_webhook))
        .route("/webhooks/:id", delete(webhooks::delete_webhook))

        .layer(cors)
        .with_state(state)
}

// Start API server
pub async fn start_api_server(port: u16, db_pool: sqlx::PgPool) -> Result<(), Box<dyn std::error::Error>> {
    let auth_state = Arc::new(RwLock::new(AuthState::new()));

    let state = ApiState {
        auth: auth_state,
        db_pool,
    };

    let app = create_router(state);

    let addr = format!("127.0.0.1:{}", port);
    println!("🚀 API Server listening on http://{}", addr);

    let listener = tokio::net::TcpListener::bind(&addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}

// Error handling
pub type ApiResult<T> = Result<Json<ApiResponse<T>>, ApiError>;

#[derive(Debug)]
pub enum ApiError {
    Unauthorized,
    NotFound,
    BadRequest(String),
    InternalError(String),
    DatabaseError(sqlx::Error),
}

impl From<sqlx::Error> for ApiError {
    fn from(err: sqlx::Error) -> Self {
        ApiError::DatabaseError(err)
    }
}

impl axum::response::IntoResponse for ApiError {
    fn into_response(self) -> axum::response::Response {
        let (status, message) = match self {
            ApiError::Unauthorized => (StatusCode::UNAUTHORIZED, "Unauthorized".to_string()),
            ApiError::NotFound => (StatusCode::NOT_FOUND, "Not found".to_string()),
            ApiError::BadRequest(msg) => (StatusCode::BAD_REQUEST, msg),
            ApiError::InternalError(msg) => (StatusCode::INTERNAL_SERVER_ERROR, msg),
            ApiError::DatabaseError(err) => (StatusCode::INTERNAL_SERVER_ERROR, err.to_string()),
        };

        (status, Json(ApiResponse::<()>::error(message))).into_response()
    }
}
