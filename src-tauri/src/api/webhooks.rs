// Webhook System for Cortex
// Allows external systems to receive real-time notifications about events

use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::Json,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

// Webhook events
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "event")]
pub enum WebhookEvent {
    #[serde(rename = "project.created")]
    ProjectCreated {
        project_id: String,
        project_name: String,
        owner_id: String,
        timestamp: i64,
    },

    #[serde(rename = "ingest.started")]
    IngestStarted {
        project_id: String,
        file_name: String,
        file_size: u64,
        timestamp: i64,
    },

    #[serde(rename = "ingest.completed")]
    IngestCompleted {
        project_id: String,
        file_name: String,
        pages_created: Vec<String>,
        duration_ms: u64,
        timestamp: i64,
    },

    #[serde(rename = "ingest.failed")]
    IngestFailed {
        project_id: String,
        file_name: String,
        error: String,
        timestamp: i64,
    },

    #[serde(rename = "page.created")]
    PageCreated {
        project_id: String,
        page_path: String,
        page_title: String,
        page_type: String,
        created_by: String,
        timestamp: i64,
    },

    #[serde(rename = "page.updated")]
    PageUpdated {
        project_id: String,
        page_path: String,
        page_title: String,
        updated_by: String,
        timestamp: i64,
    },

    #[serde(rename = "page.deleted")]
    PageDeleted {
        project_id: String,
        page_path: String,
        deleted_by: String,
        timestamp: i64,
    },

    #[serde(rename = "query.executed")]
    QueryExecuted {
        project_id: String,
        query: String,
        pages_used: Vec<String>,
        tokens_used: u32,
        timestamp: i64,
    },

    #[serde(rename = "research.completed")]
    ResearchCompleted {
        project_id: String,
        topic: String,
        sources_found: u32,
        pages_created: Vec<String>,
        timestamp: i64,
    },

    #[serde(rename = "collaborator.joined")]
    CollaboratorJoined {
        project_id: String,
        user_id: String,
        user_name: String,
        timestamp: i64,
    },
}

// Webhook configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Webhook {
    pub id: String,
    pub project_id: String,
    pub url: String,
    pub events: Vec<String>,
    pub secret: String,
    pub is_active: bool,
    pub created_at: i64,
    pub last_triggered: Option<i64>,
    pub failure_count: u32,
}

// Webhook state
pub struct WebhookState {
    pub webhooks: Arc<RwLock<HashMap<String, Vec<Webhook>>>>, // project_id -> webhooks
}

impl WebhookState {
    pub fn new() -> Self {
        Self {
            webhooks: Arc::new(RwLock::new(HashMap::new())),
        }
    }
}

// Create webhook request
#[derive(Deserialize)]
pub struct CreateWebhookRequest {
    pub project_id: String,
    pub url: String,
    pub events: Vec<String>,
}

// Create webhook response
#[derive(Serialize)]
pub struct CreateWebhookResponse {
    pub id: String,
    pub secret: String,
}

// Create webhook
pub async fn create_webhook(
    State(state): State<Arc<WebhookState>>,
    Json(payload): Json<CreateWebhookRequest>,
) -> Result<Json<super::ApiResponse<CreateWebhookResponse>>, super::ApiError> {
    // Validate URL
    if !payload.url.starts_with("http://") && !payload.url.starts_with("https://") {
        return Err(super::ApiError::BadRequest("Invalid webhook URL".to_string()));
    }

    // Validate events
    let valid_events = vec![
        "project.created", "ingest.started", "ingest.completed", "ingest.failed",
        "page.created", "page.updated", "page.deleted", "query.executed",
        "research.completed", "collaborator.joined",
    ];

    for event in &payload.events {
        if !valid_events.contains(&event.as_str()) {
            return Err(super::ApiError::BadRequest(format!("Invalid event: {}", event)));
        }
    }

    // Generate webhook ID and secret
    let webhook_id = uuid::Uuid::new_v4().to_string();
    let secret = generate_webhook_secret();

    let webhook = Webhook {
        id: webhook_id.clone(),
        project_id: payload.project_id.clone(),
        url: payload.url,
        events: payload.events,
        secret: secret.clone(),
        is_active: true,
        created_at: chrono::Utc::now().timestamp(),
        last_triggered: None,
        failure_count: 0,
    };

    // Store webhook
    let mut webhooks = state.webhooks.write().await;
    webhooks
        .entry(payload.project_id)
        .or_insert_with(Vec::new)
        .push(webhook);

    let response = CreateWebhookResponse {
        id: webhook_id,
        secret,
    };

    Ok(Json(super::ApiResponse::success(response)))
}

// List webhooks
pub async fn list_webhooks(
    State(state): State<Arc<WebhookState>>,
    Path(project_id): Path<String>,
) -> Result<Json<super::ApiResponse<Vec<Webhook>>>, super::ApiError> {
    let webhooks = state.webhooks.read().await;
    let project_webhooks = webhooks
        .get(&project_id)
        .cloned()
        .unwrap_or_default();

    Ok(Json(super::ApiResponse::success(project_webhooks)))
}

// Delete webhook
pub async fn delete_webhook(
    State(state): State<Arc<WebhookState>>,
    Path((project_id, webhook_id)): Path<(String, String)>,
) -> Result<Json<super::ApiResponse<String>>, super::ApiError> {
    let mut webhooks = state.webhooks.write().await;

    if let Some(project_webhooks) = webhooks.get_mut(&project_id) {
        project_webhooks.retain(|w| w.id != webhook_id);
    }

    Ok(Json(super::ApiResponse::success("Webhook deleted".to_string())))
}

// Trigger webhooks for an event
pub async fn trigger_webhooks(
    state: &WebhookState,
    project_id: &str,
    event: WebhookEvent,
) -> Result<(), Box<dyn std::error::Error>> {
    let webhooks = state.webhooks.read().await;

    if let Some(project_webhooks) = webhooks.get(project_id) {
        let event_type = match &event {
            WebhookEvent::ProjectCreated { .. } => "project.created",
            WebhookEvent::IngestStarted { .. } => "ingest.started",
            WebhookEvent::IngestCompleted { .. } => "ingest.completed",
            WebhookEvent::IngestFailed { .. } => "ingest.failed",
            WebhookEvent::PageCreated { .. } => "page.created",
            WebhookEvent::PageUpdated { .. } => "page.updated",
            WebhookEvent::PageDeleted { .. } => "page.deleted",
            WebhookEvent::QueryExecuted { .. } => "query.executed",
            WebhookEvent::ResearchCompleted { .. } => "research.completed",
            WebhookEvent::CollaboratorJoined { .. } => "collaborator.joined",
        };

        // Filter webhooks that subscribe to this event
        let matching_webhooks: Vec<_> = project_webhooks
            .iter()
            .filter(|w| w.is_active && w.events.contains(&event_type.to_string()))
            .collect();

        // Trigger webhooks in parallel
        let tasks: Vec<_> = matching_webhooks
            .into_iter()
            .map(|webhook| {
                let webhook = webhook.clone();
                let event = event.clone();
                tokio::spawn(async move {
                    deliver_webhook(&webhook, &event).await
                })
            })
            .collect();

        // Wait for all deliveries
        for task in tasks {
            let _ = task.await;
        }
    }

    Ok(())
}

// Deliver webhook to endpoint
async fn deliver_webhook(
    webhook: &Webhook,
    event: &WebhookEvent,
) -> Result<(), Box<dyn std::error::Error>> {
    let client = reqwest::Client::new();

    // Serialize event
    let payload = serde_json::to_string(event)?;

    // Generate signature
    let signature = generate_signature(&payload, &webhook.secret);

    // Send webhook
    let response = client
        .post(&webhook.url)
        .header("Content-Type", "application/json")
        .header("X-Cortex-Signature", signature)
        .header("X-Cortex-Event", get_event_type(event))
        .header("X-Cortex-Webhook-Id", &webhook.id)
        .body(payload)
        .timeout(std::time::Duration::from_secs(10))
        .send()
        .await?;

    if !response.status().is_success() {
        return Err(format!("Webhook delivery failed: {}", response.status()).into());
    }

    Ok(())
}

// Generate webhook secret
fn generate_webhook_secret() -> String {
    use rand::Rng;
    const CHARSET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let mut rng = rand::thread_rng();

    (0..32)
        .map(|_| {
            let idx = rng.gen_range(0..CHARSET.len());
            CHARSET[idx] as char
        })
        .collect()
}

// Generate HMAC signature
fn generate_signature(payload: &str, secret: &str) -> String {
    use hmac::{Hmac, Mac};
    use sha2::Sha256;

    type HmacSha256 = Hmac<Sha256>;

    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .expect("HMAC can take key of any size");
    mac.update(payload.as_bytes());

    let result = mac.finalize();
    hex::encode(result.into_bytes())
}

// Get event type string
fn get_event_type(event: &WebhookEvent) -> String {
    match event {
        WebhookEvent::ProjectCreated { .. } => "project.created",
        WebhookEvent::IngestStarted { .. } => "ingest.started",
        WebhookEvent::IngestCompleted { .. } => "ingest.completed",
        WebhookEvent::IngestFailed { .. } => "ingest.failed",
        WebhookEvent::PageCreated { .. } => "page.created",
        WebhookEvent::PageUpdated { .. } => "page.updated",
        WebhookEvent::PageDeleted { .. } => "page.deleted",
        WebhookEvent::QueryExecuted { .. } => "query.executed",
        WebhookEvent::ResearchCompleted { .. } => "research.completed",
        WebhookEvent::CollaboratorJoined { .. } => "collaborator.joined",
    }
    .to_string()
}

// Verify webhook signature (for incoming webhooks)
pub fn verify_webhook_signature(
    payload: &str,
    signature: &str,
    secret: &str,
) -> bool {
    let expected_signature = generate_signature(payload, secret);
    signature == expected_signature
}
