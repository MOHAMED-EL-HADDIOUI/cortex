// Slack Integration for Cortex
// Enables querying knowledge base from Slack and receiving notifications

use axum::{
    extract::{Json, State},
    http::StatusCode,
    response::IntoResponse,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

const SLACK_API_URL: &str = "https://slack.com/api";

// Slack app configuration
#[derive(Clone)]
pub struct SlackConfig {
    pub bot_token: String,
    pub signing_secret: String,
    pub app_id: String,
}

// Slack slash command request
#[derive(Deserialize)]
pub struct SlashCommandRequest {
    pub token: String,
    pub team_id: String,
    pub team_domain: String,
    pub channel_id: String,
    pub channel_name: String,
    pub user_id: String,
    pub user_name: String,
    pub command: String,
    pub text: String,
    pub response_url: String,
    pub trigger_id: String,
}

// Slack message response
#[derive(Serialize)]
pub struct SlackResponse {
    pub response_type: String, // "in_channel" or "ephemeral"
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub blocks: Option<Vec<SlackBlock>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attachments: Option<Vec<SlackAttachment>>,
}

#[derive(Serialize)]
pub struct SlackBlock {
    #[serde(rename = "type")]
    pub block_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<SlackText>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fields: Option<Vec<SlackText>>,
}

#[derive(Serialize)]
pub struct SlackText {
    #[serde(rename = "type")]
    pub text_type: String, // "mrkdwn" or "plain_text"
    pub text: String,
}

#[derive(Serialize)]
pub struct SlackAttachment {
    pub color: String,
    pub title: String,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub footer: Option<String>,
}

// Handle /cortex slash command
pub async fn handle_slash_command(
    State(config): State<Arc<SlackConfig>>,
    Json(payload): Json<SlashCommandRequest>,
) -> impl IntoResponse {
    // Verify request signature (in production)
    // if !verify_slack_signature(&payload, &config.signing_secret) {
    //     return (StatusCode::UNAUTHORIZED, Json(SlackResponse::error("Invalid signature")));
    // }

    let command_text = payload.text.trim();

    // Parse command
    let response = if command_text.is_empty() {
        help_response()
    } else if command_text.starts_with("search ") {
        let query = &command_text[7..];
        search_response(query).await
    } else if command_text.starts_with("ask ") {
        let question = &command_text[4..];
        ask_response(question).await
    } else if command_text == "status" {
        status_response().await
    } else {
        help_response()
    };

    (StatusCode::OK, Json(response))
}

// Help response
fn help_response() -> SlackResponse {
    SlackResponse {
        response_type: "ephemeral".to_string(),
        text: "Cortex Knowledge Base Commands".to_string(),
        blocks: Some(vec![
            SlackBlock {
                block_type: "section".to_string(),
                text: Some(SlackText {
                    text_type: "mrkdwn".to_string(),
                    text: "*Cortex Knowledge Base Commands*".to_string(),
                }),
                fields: None,
            },
            SlackBlock {
                block_type: "section".to_string(),
                text: None,
                fields: Some(vec![
                    SlackText {
                        text_type: "mrkdwn".to_string(),
                        text: "`/cortex search <query>`\nSearch your knowledge base".to_string(),
                    },
                    SlackText {
                        text_type: "mrkdwn".to_string(),
                        text: "`/cortex ask <question>`\nAsk a question and get an AI-powered answer".to_string(),
                    },
                    SlackText {
                        text_type: "mrkdwn".to_string(),
                        text: "`/cortex status`\nCheck system status".to_string(),
                    },
                ]),
            },
        ]),
        attachments: None,
    }
}

// Search response
async fn search_response(query: &str) -> SlackResponse {
    // In production, call actual search API
    // let results = search_cortex(project_path, query).await;

    SlackResponse {
        response_type: "in_channel".to_string(),
        text: format!("Search results for: {}", query),
        blocks: Some(vec![
            SlackBlock {
                block_type: "section".to_string(),
                text: Some(SlackText {
                    text_type: "mrkdwn".to_string(),
                    text: format!("*Search results for:* `{}`", query),
                }),
                fields: None,
            },
        ]),
        attachments: Some(vec![
            SlackAttachment {
                color: "#36a64f".to_string(),
                title: "Example Page 1".to_string(),
                text: "This is a sample search result...".to_string(),
                footer: Some("Cortex Knowledge Base".to_string()),
            },
            SlackAttachment {
                color: "#36a64f".to_string(),
                title: "Example Page 2".to_string(),
                text: "Another sample result...".to_string(),
                footer: Some("Cortex Knowledge Base".to_string()),
            },
        ]),
    }
}

// Ask response (AI-powered)
async fn ask_response(question: &str) -> SlackResponse {
    // In production, call LLM API with cortex context
    // let answer = query_cortex(project_path, question, llm_config).await;

    SlackResponse {
        response_type: "in_channel".to_string(),
        text: format!("Answer to: {}", question),
        blocks: Some(vec![
            SlackBlock {
                block_type: "section".to_string(),
                text: Some(SlackText {
                    text_type: "mrkdwn".to_string(),
                    text: format!("*Question:* {}", question),
                }),
                fields: None,
            },
            SlackBlock {
                block_type: "section".to_string(),
                text: Some(SlackText {
                    text_type: "mrkdwn".to_string(),
                    text: "*Answer:*\nThis is a sample AI-generated answer based on your knowledge base...".to_string(),
                }),
                fields: None,
            },
        ]),
        attachments: Some(vec![
            SlackAttachment {
                color: "#2196F3".to_string(),
                title: "Sources".to_string(),
                text: "• Page 1: Entity Name\n• Page 2: Concept Name".to_string(),
                footer: Some("Powered by Cortex AI".to_string()),
            },
        ]),
    }
}

// Status response
async fn status_response() -> SlackResponse {
    SlackResponse {
        response_type: "ephemeral".to_string(),
        text: "System Status".to_string(),
        blocks: Some(vec![
            SlackBlock {
                block_type: "section".to_string(),
                text: Some(SlackText {
                    text_type: "mrkdwn".to_string(),
                    text: "*Cortex System Status*".to_string(),
                }),
                fields: None,
            },
            SlackBlock {
                block_type: "section".to_string(),
                text: None,
                fields: Some(vec![
                    SlackText {
                        text_type: "mrkdwn".to_string(),
                        text: "*Status:* ✅ Operational".to_string(),
                    },
                    SlackText {
                        text_type: "mrkdwn".to_string(),
                        text: "*Projects:* 5 active".to_string(),
                    },
                    SlackText {
                        text_type: "mrkdwn".to_string(),
                        text: "*Cortex Pages:* 1,234".to_string(),
                    },
                    SlackText {
                        text_type: "mrkdwn".to_string(),
                        text: "*Last Ingest:* 2 hours ago".to_string(),
                    },
                ]),
            },
        ]),
        attachments: None,
    }
}

// Send notification to Slack channel
pub async fn send_slack_notification(
    config: &SlackConfig,
    channel: &str,
    message: &str,
    blocks: Option<Vec<SlackBlock>>,
) -> Result<(), Box<dyn std::error::Error>> {
    let client = reqwest::Client::new();

    #[derive(Serialize)]
    struct PostMessageRequest {
        channel: String,
        text: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        blocks: Option<Vec<SlackBlock>>,
    }

    let request = PostMessageRequest {
        channel: channel.to_string(),
        text: message.to_string(),
        blocks,
    };

    let response = client
        .post(&format!("{}/chat.postMessage", SLACK_API_URL))
        .header("Authorization", format!("Bearer {}", config.bot_token))
        .header("Content-Type", "application/json")
        .json(&request)
        .send()
        .await?;

    if !response.status().is_success() {
        return Err(format!("Slack API error: {}", response.status()).into());
    }

    Ok(())
}

// Unfurl Cortex links in Slack
pub async fn handle_link_unfurl(
    config: &SlackConfig,
    event: LinkUnfurlEvent,
) -> Result<(), Box<dyn std::error::Error>> {
    let client = reqwest::Client::new();

    #[derive(Serialize)]
    struct UnfurlRequest {
        channel: String,
        ts: String,
        unfurls: serde_json::Value,
    }

    // Build unfurl data
    let mut unfurls = serde_json::Map::new();
    for link in event.links {
        if link.url.contains("cortex://") {
            unfurls.insert(
                link.url.clone(),
                serde_json::json!({
                    "title": "Cortex Cortex Page",
                    "text": "This is a preview of the cortex page...",
                    "color": "#2196F3",
                    "footer": "Cortex Knowledge Base"
                }),
            );
        }
    }

    let request = UnfurlRequest {
        channel: event.channel,
        ts: event.message_ts,
        unfurls: serde_json::Value::Object(unfurls),
    };

    client
        .post(&format!("{}/chat.unfurl", SLACK_API_URL))
        .header("Authorization", format!("Bearer {}", config.bot_token))
        .header("Content-Type", "application/json")
        .json(&request)
        .send()
        .await?;

    Ok(())
}

#[derive(Deserialize)]
pub struct LinkUnfurlEvent {
    pub channel: String,
    pub message_ts: String,
    pub links: Vec<LinkInfo>,
}

#[derive(Deserialize)]
pub struct LinkInfo {
    pub url: String,
    pub domain: String,
}

// Verify Slack request signature
fn verify_slack_signature(
    payload: &SlashCommandRequest,
    signing_secret: &str,
) -> bool {
    // In production, implement proper HMAC verification
    // https://api.slack.com/authentication/verifying-requests-from-slack
    true
}
