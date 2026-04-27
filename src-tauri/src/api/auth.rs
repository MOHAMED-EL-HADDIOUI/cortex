// Authentication module for Cortex API
// JWT-based authentication with refresh tokens

use axum::{
    extract::State,
    http::StatusCode,
    response::Json,
};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

const JWT_SECRET: &[u8] = b"cortex_secret_key_change_in_production";
const ACCESS_TOKEN_EXPIRY: i64 = 3600; // 1 hour
const REFRESH_TOKEN_EXPIRY: i64 = 604800; // 7 days

// JWT Claims
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Claims {
    pub sub: String,      // User ID
    pub email: String,
    pub role: String,     // "admin", "editor", "viewer"
    pub exp: i64,         // Expiration timestamp
    pub iat: i64,         // Issued at timestamp
}

// Authentication state
pub struct AuthState {
    pub users: HashMap<String, User>,
    pub refresh_tokens: HashMap<String, String>, // token -> user_id
}

impl AuthState {
    pub fn new() -> Self {
        Self {
            users: HashMap::new(),
            refresh_tokens: HashMap::new(),
        }
    }
}

// User model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub email: String,
    pub password_hash: String,
    pub role: String,
    pub created_at: i64,
    pub last_login: Option<i64>,
}

// Login request
#[derive(Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

// Login response
#[derive(Serialize)]
pub struct LoginResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub user: UserInfo,
}

#[derive(Serialize)]
pub struct UserInfo {
    pub id: String,
    pub email: String,
    pub role: String,
}

// Register request
#[derive(Deserialize)]
pub struct RegisterRequest {
    pub email: String,
    pub password: String,
    pub name: String,
}

// Token refresh request
#[derive(Deserialize)]
pub struct RefreshRequest {
    pub refresh_token: String,
}

// Generate JWT token
fn generate_token(user_id: &str, email: &str, role: &str, expiry: i64) -> Result<String, jsonwebtoken::errors::Error> {
    let now = chrono::Utc::now().timestamp();
    let claims = Claims {
        sub: user_id.to_string(),
        email: email.to_string(),
        role: role.to_string(),
        exp: now + expiry,
        iat: now,
    };

    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(JWT_SECRET),
    )
}

// Verify JWT token
pub fn verify_token(token: &str) -> Result<Claims, jsonwebtoken::errors::Error> {
    let validation = Validation::default();
    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(JWT_SECRET),
        &validation,
    )?;

    Ok(token_data.claims)
}

// Hash password using bcrypt
fn hash_password(password: &str) -> Result<String, bcrypt::BcryptError> {
    bcrypt::hash(password, bcrypt::DEFAULT_COST)
}

// Verify password
fn verify_password(password: &str, hash: &str) -> Result<bool, bcrypt::BcryptError> {
    bcrypt::verify(password, hash)
}

// Login endpoint
pub async fn login(
    State(state): State<Arc<RwLock<AuthState>>>,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<super::ApiResponse<LoginResponse>>, super::ApiError> {
    let auth_state = state.read().await;

    // Find user by email
    let user = auth_state
        .users
        .values()
        .find(|u| u.email == payload.email)
        .ok_or(super::ApiError::Unauthorized)?;

    // Verify password
    let valid = verify_password(&payload.password, &user.password_hash)
        .map_err(|_| super::ApiError::InternalError("Password verification failed".to_string()))?;

    if !valid {
        return Err(super::ApiError::Unauthorized);
    }

    // Generate tokens
    let access_token = generate_token(&user.id, &user.email, &user.role, ACCESS_TOKEN_EXPIRY)
        .map_err(|e| super::ApiError::InternalError(e.to_string()))?;

    let refresh_token = generate_token(&user.id, &user.email, &user.role, REFRESH_TOKEN_EXPIRY)
        .map_err(|e| super::ApiError::InternalError(e.to_string()))?;

    // Store refresh token
    drop(auth_state);
    let mut auth_state = state.write().await;
    auth_state.refresh_tokens.insert(refresh_token.clone(), user.id.clone());

    let response = LoginResponse {
        access_token,
        refresh_token,
        user: UserInfo {
            id: user.id.clone(),
            email: user.email.clone(),
            role: user.role.clone(),
        },
    };

    Ok(Json(super::ApiResponse::success(response)))
}

// Register endpoint
pub async fn register(
    State(state): State<Arc<RwLock<AuthState>>>,
    Json(payload): Json<RegisterRequest>,
) -> Result<Json<super::ApiResponse<UserInfo>>, super::ApiError> {
    let mut auth_state = state.write().await;

    // Check if email already exists
    if auth_state.users.values().any(|u| u.email == payload.email) {
        return Err(super::ApiError::BadRequest("Email already registered".to_string()));
    }

    // Hash password
    let password_hash = hash_password(&payload.password)
        .map_err(|e| super::ApiError::InternalError(e.to_string()))?;

    // Create user
    let user_id = uuid::Uuid::new_v4().to_string();
    let user = User {
        id: user_id.clone(),
        email: payload.email.clone(),
        password_hash,
        role: "editor".to_string(), // Default role
        created_at: chrono::Utc::now().timestamp(),
        last_login: None,
    };

    auth_state.users.insert(user_id.clone(), user.clone());

    let user_info = UserInfo {
        id: user.id,
        email: user.email,
        role: user.role,
    };

    Ok(Json(super::ApiResponse::success(user_info)))
}

// Refresh token endpoint
pub async fn refresh_token(
    State(state): State<Arc<RwLock<AuthState>>>,
    Json(payload): Json<RefreshRequest>,
) -> Result<Json<super::ApiResponse<LoginResponse>>, super::ApiError> {
    // Verify refresh token
    let claims = verify_token(&payload.refresh_token)
        .map_err(|_| super::ApiError::Unauthorized)?;

    let auth_state = state.read().await;

    // Check if refresh token exists
    if !auth_state.refresh_tokens.contains_key(&payload.refresh_token) {
        return Err(super::ApiError::Unauthorized);
    }

    // Get user
    let user = auth_state
        .users
        .get(&claims.sub)
        .ok_or(super::ApiError::Unauthorized)?;

    // Generate new tokens
    let access_token = generate_token(&user.id, &user.email, &user.role, ACCESS_TOKEN_EXPIRY)
        .map_err(|e| super::ApiError::InternalError(e.to_string()))?;

    let new_refresh_token = generate_token(&user.id, &user.email, &user.role, REFRESH_TOKEN_EXPIRY)
        .map_err(|e| super::ApiError::InternalError(e.to_string()))?;

    // Update refresh token
    drop(auth_state);
    let mut auth_state = state.write().await;
    auth_state.refresh_tokens.remove(&payload.refresh_token);
    auth_state.refresh_tokens.insert(new_refresh_token.clone(), user.id.clone());

    let response = LoginResponse {
        access_token,
        refresh_token: new_refresh_token,
        user: UserInfo {
            id: user.id.clone(),
            email: user.email.clone(),
            role: user.role.clone(),
        },
    };

    Ok(Json(super::ApiResponse::success(response)))
}

// Logout endpoint
pub async fn logout(
    State(state): State<Arc<RwLock<AuthState>>>,
    Json(payload): Json<RefreshRequest>,
) -> Result<Json<super::ApiResponse<String>>, super::ApiError> {
    let mut auth_state = state.write().await;
    auth_state.refresh_tokens.remove(&payload.refresh_token);

    Ok(Json(super::ApiResponse::success("Logged out successfully".to_string())))
}

// Middleware to extract and verify JWT from Authorization header
pub async fn require_auth(
    headers: axum::http::HeaderMap,
) -> Result<Claims, super::ApiError> {
    let auth_header = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|h| h.to_str().ok())
        .ok_or(super::ApiError::Unauthorized)?;

    if !auth_header.starts_with("Bearer ") {
        return Err(super::ApiError::Unauthorized);
    }

    let token = &auth_header[7..];
    verify_token(token).map_err(|_| super::ApiError::Unauthorized)
}
