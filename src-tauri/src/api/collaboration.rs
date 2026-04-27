// WebSocket Collaboration Server
// Real-time collaboration using Yjs CRDT for conflict-free editing

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Path, State,
    },
    response::IntoResponse,
    routing::get,
    Router,
};
use futures::{sink::SinkExt, stream::StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{broadcast, RwLock};
use uuid::Uuid;

// Collaboration state
pub struct CollaborationState {
    // Map of document_id -> document state
    pub documents: Arc<RwLock<HashMap<String, DocumentState>>>,
    // Broadcast channels for each document
    pub channels: Arc<RwLock<HashMap<String, broadcast::Sender<CollaborationMessage>>>>,
}

impl CollaborationState {
    pub fn new() -> Self {
        Self {
            documents: Arc::new(RwLock::new(HashMap::new())),
            channels: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn get_or_create_channel(&self, doc_id: &str) -> broadcast::Sender<CollaborationMessage> {
        let mut channels = self.channels.write().await;

        if let Some(sender) = channels.get(doc_id) {
            sender.clone()
        } else {
            let (sender, _) = broadcast::channel(100);
            channels.insert(doc_id.to_string(), sender.clone());
            sender
        }
    }
}

// Document state with Yjs updates
pub struct DocumentState {
    pub doc_id: String,
    pub project_id: String,
    pub yjs_state: Vec<u8>, // Yjs document state
    pub version: u64,
    pub collaborators: HashMap<String, Collaborator>,
    pub last_modified: i64,
}

// Collaborator information
#[derive(Clone, Serialize, Deserialize)]
pub struct Collaborator {
    pub user_id: String,
    pub user_name: String,
    pub color: String,
    pub cursor_position: Option<CursorPosition>,
    pub selection: Option<Selection>,
    pub last_seen: i64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct CursorPosition {
    pub line: u32,
    pub column: u32,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Selection {
    pub start: CursorPosition,
    pub end: CursorPosition,
}

// Collaboration messages
#[derive(Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum CollaborationMessage {
    // Yjs sync messages
    SyncStep1 { state_vector: Vec<u8> },
    SyncStep2 { update: Vec<u8> },
    Update { update: Vec<u8> },

    // Awareness messages (cursor, selection)
    Awareness {
        user_id: String,
        user_name: String,
        color: String,
        cursor: Option<CursorPosition>,
        selection: Option<Selection>,
    },

    // User presence
    UserJoined {
        user_id: String,
        user_name: String,
        color: String,
    },
    UserLeft {
        user_id: String,
    },

    // Comments
    Comment {
        id: String,
        user_id: String,
        user_name: String,
        content: String,
        position: CursorPosition,
        timestamp: i64,
    },

    // Errors
    Error {
        message: String,
    },
}

// WebSocket handler
pub async fn ws_handler(
    ws: WebSocketUpgrade,
    Path((project_id, doc_id)): Path<(String, String)>,
    State(state): State<Arc<CollaborationState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, project_id, doc_id, state))
}

async fn handle_socket(
    socket: WebSocket,
    project_id: String,
    doc_id: String,
    state: Arc<CollaborationState>,
) {
    let (mut sender, mut receiver) = socket.split();
    let user_id = Uuid::new_v4().to_string();
    let user_color = generate_user_color();

    // Get or create broadcast channel for this document
    let tx = state.get_or_create_channel(&doc_id).await;
    let mut rx = tx.subscribe();

    // Initialize document state if needed
    {
        let mut documents = state.documents.write().await;
        documents.entry(doc_id.clone()).or_insert_with(|| DocumentState {
            doc_id: doc_id.clone(),
            project_id: project_id.clone(),
            yjs_state: Vec::new(),
            version: 0,
            collaborators: HashMap::new(),
            last_modified: chrono::Utc::now().timestamp(),
        });
    }

    // Send initial sync message
    let state_vector = {
        let documents = state.documents.read().await;
        if let Some(doc) = documents.get(&doc_id) {
            doc.yjs_state.clone()
        } else {
            Vec::new()
        }
    };

    let sync_msg = CollaborationMessage::SyncStep1 { state_vector };
    if let Ok(json) = serde_json::to_string(&sync_msg) {
        let _ = sender.send(Message::Text(json)).await;
    }

    // Broadcast user joined
    let join_msg = CollaborationMessage::UserJoined {
        user_id: user_id.clone(),
        user_name: format!("User {}", &user_id[..8]),
        color: user_color.clone(),
    };
    let _ = tx.send(join_msg);

    // Spawn task to forward broadcast messages to this client
    let mut send_task = tokio::spawn(async move {
        while let Ok(msg) = rx.recv().await {
            if let Ok(json) = serde_json::to_string(&msg) {
                if sender.send(Message::Text(json)).await.is_err() {
                    break;
                }
            }
        }
    });

    // Handle incoming messages from this client
    let tx_clone = tx.clone();
    let state_clone = state.clone();
    let doc_id_clone = doc_id.clone();
    let user_id_clone = user_id.clone();

    let mut recv_task = tokio::spawn(async move {
        while let Some(Ok(msg)) = receiver.next().await {
            if let Message::Text(text) = msg {
                if let Ok(collab_msg) = serde_json::from_str::<CollaborationMessage>(&text) {
                    match collab_msg {
                        CollaborationMessage::Update { update } => {
                            // Apply Yjs update to document state
                            let mut documents = state_clone.documents.write().await;
                            if let Some(doc) = documents.get_mut(&doc_id_clone) {
                                // In production, use actual Yjs library to merge updates
                                doc.yjs_state.extend_from_slice(&update);
                                doc.version += 1;
                                doc.last_modified = chrono::Utc::now().timestamp();
                            }

                            // Broadcast update to other clients
                            let _ = tx_clone.send(CollaborationMessage::Update { update });
                        }
                        CollaborationMessage::Awareness { cursor, selection, .. } => {
                            // Update collaborator awareness
                            let mut documents = state_clone.documents.write().await;
                            if let Some(doc) = documents.get_mut(&doc_id_clone) {
                                if let Some(collab) = doc.collaborators.get_mut(&user_id_clone) {
                                    collab.cursor_position = cursor.clone();
                                    collab.selection = selection.clone();
                                    collab.last_seen = chrono::Utc::now().timestamp();
                                }
                            }

                            // Broadcast awareness to other clients
                            let awareness_msg = CollaborationMessage::Awareness {
                                user_id: user_id_clone.clone(),
                                user_name: format!("User {}", &user_id_clone[..8]),
                                color: user_color.clone(),
                                cursor,
                                selection,
                            };
                            let _ = tx_clone.send(awareness_msg);
                        }
                        CollaborationMessage::Comment { content, position, .. } => {
                            // Create comment
                            let comment_msg = CollaborationMessage::Comment {
                                id: Uuid::new_v4().to_string(),
                                user_id: user_id_clone.clone(),
                                user_name: format!("User {}", &user_id_clone[..8]),
                                content,
                                position,
                                timestamp: chrono::Utc::now().timestamp(),
                            };
                            let _ = tx_clone.send(comment_msg);
                        }
                        _ => {}
                    }
                }
            }
        }
    });

    // Wait for either task to finish
    tokio::select! {
        _ = (&mut send_task) => recv_task.abort(),
        _ = (&mut recv_task) => send_task.abort(),
    }

    // Cleanup: remove user from collaborators
    {
        let mut documents = state.documents.write().await;
        if let Some(doc) = documents.get_mut(&doc_id) {
            doc.collaborators.remove(&user_id);
        }
    }

    // Broadcast user left
    let leave_msg = CollaborationMessage::UserLeft { user_id };
    let _ = tx.send(leave_msg);
}

// Generate random user color
fn generate_user_color() -> String {
    let colors = vec![
        "#FF6B6B", "#4ECDC4", "#45B7D1", "#FFA07A", "#98D8C8",
        "#F7DC6F", "#BB8FCE", "#85C1E2", "#F8B739", "#52B788",
    ];
    let idx = rand::random::<usize>() % colors.len();
    colors[idx].to_string()
}

// Create collaboration router
pub fn create_collaboration_router(state: Arc<CollaborationState>) -> Router {
    Router::new()
        .route("/ws/:project_id/:doc_id", get(ws_handler))
        .with_state(state)
}

// Get active collaborators for a document
pub async fn get_collaborators(
    state: &CollaborationState,
    doc_id: &str,
) -> Vec<Collaborator> {
    let documents = state.documents.read().await;
    if let Some(doc) = documents.get(doc_id) {
        doc.collaborators.values().cloned().collect()
    } else {
        Vec::new()
    }
}

// Save document state to disk
pub async fn save_document_state(
    state: &CollaborationState,
    doc_id: &str,
    file_path: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    let documents = state.documents.read().await;
    if let Some(doc) = documents.get(doc_id) {
        // In production, decode Yjs state to markdown and save
        tokio::fs::write(file_path, &doc.yjs_state).await?;
    }
    Ok(())
}
