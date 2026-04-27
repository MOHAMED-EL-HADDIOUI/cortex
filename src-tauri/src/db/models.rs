#![allow(dead_code)]
use rusqlite::{Row, Result};
use serde::{Deserialize, Serialize};

/// Cortex page model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CortexPage {
    pub id: i64,
    pub path: String,
    pub title: String,
    #[serde(rename = "type")]
    pub page_type: String,
    pub content: String,
    pub content_hash: String,
    pub sources: Option<Vec<String>>,
    pub tags: Option<Vec<String>>,
    pub created_at: i64,
    pub updated_at: i64,
    pub word_count: i32,
    pub token_count: i32,
}

impl CortexPage {
    pub fn from_row(row: &Row) -> Result<Self> {
        let sources_json: Option<String> = row.get(6)?;
        let tags_json: Option<String> = row.get(7)?;

        Ok(CortexPage {
            id: row.get(0)?,
            path: row.get(1)?,
            title: row.get(2)?,
            page_type: row.get(3)?,
            content: row.get(4)?,
            content_hash: row.get(5)?,
            sources: sources_json.and_then(|s| serde_json::from_str(&s).ok()),
            tags: tags_json.and_then(|t| serde_json::from_str(&t).ok()),
            created_at: row.get(8)?,
            updated_at: row.get(9)?,
            word_count: row.get(10)?,
            token_count: row.get(11)?,
        })
    }
}

/// Cortex link model (graph edge)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CortexLink {
    pub id: i64,
    pub source_page_id: i64,
    pub target_page_id: i64,
    pub link_text: Option<String>,
    pub context: Option<String>,
}

/// Conversation model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Conversation {
    pub id: String,
    pub title: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub message_count: i32,
}

/// Message model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Message {
    pub id: i64,
    pub conversation_id: String,
    pub role: String,
    pub content: String,
    pub thinking: Option<String>,
    pub cited_pages: Option<Vec<i64>>,
    pub token_count: i32,
    pub created_at: i64,
}

/// Review item model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReviewItem {
    pub id: String,
    #[serde(rename = "type")]
    pub item_type: String,
    pub title: String,
    pub description: Option<String>,
    pub source_file: Option<String>,
    pub search_queries: Option<Vec<String>>,
    pub status: String,
    pub created_at: i64,
    pub completed_at: Option<i64>,
}

/// Activity model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Activity {
    pub id: i64,
    #[serde(rename = "type")]
    pub activity_type: String,
    pub status: String,
    pub file_path: Option<String>,
    pub message: Option<String>,
    pub progress: f64,
    pub started_at: i64,
    pub completed_at: Option<i64>,
}

/// Usage record model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsageRecord {
    pub id: i64,
    pub operation: String,
    pub provider: String,
    pub model: String,
    pub input_tokens: i32,
    pub output_tokens: i32,
    pub cost_usd: f64,
    pub file_path: Option<String>,
    pub timestamp: i64,
}

/// Graph community model
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GraphCommunity {
    pub id: i64,
    pub page_id: i64,
    pub community_id: i32,
    pub cohesion: Option<f64>,
    pub computed_at: i64,
}

/// Search result with relevance score
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchResult {
    pub page: CortexPage,
    pub score: f64,
    pub snippet: Option<String>,
}

/// Usage statistics summary
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsageStats {
    pub total_cost: f64,
    pub total_input_tokens: i64,
    pub total_output_tokens: i64,
    pub by_operation: Vec<OperationStats>,
    pub by_provider: Vec<ProviderStats>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OperationStats {
    pub operation: String,
    pub count: i32,
    pub total_cost: f64,
    pub total_tokens: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderStats {
    pub provider: String,
    pub count: i32,
    pub total_cost: f64,
    pub total_tokens: i64,
}
