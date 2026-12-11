use crate::room_manager::RoomManager;
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use futures_util::{SinkExt, StreamExt};
use relaynest_transport::SignalingWireMessage;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::mpsc;
use tower_http::cors::CorsLayer;
use tower_http::services::{ServeDir, ServeFile};

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    active_rooms: usize,
}

pub fn router(manager: Arc<RoomManager>) -> Router {
    let dist_dir = std::env::var("RELAYNEST_WEB_DIST")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("apps/desktop/frontend/dist"));
    let index_file = dist_dir.join("index.html");

    let mut app = Router::new()
        .route("/health", get(health_handler))
        .route("/ws", get(ws_handler));

    if index_file.exists() {
        let serve = ServeDir::new(&dist_dir).not_found_service(ServeFile::new(index_file));
        app = app.fallback_service(serve);
    } else {
        app = app.route("/", get(health_handler));
    }

    app.layer(CorsLayer::permissive()).with_state(manager)
}

async fn health_handler(State(manager): State<Arc<RoomManager>>) -> impl IntoResponse {
    Json(HealthResponse {
        status: "ok",
        active_rooms: manager.active_room_count().await,
    })
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(manager): State<Arc<RoomManager>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, manager))
}

async fn handle_socket(socket: WebSocket, manager: Arc<RoomManager>) {
    let (mut ws_tx, mut ws_rx) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<SignalingWireMessage>();

    let writer = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if let Ok(json) = serde_json::to_string(&msg) {
                if ws_tx.send(Message::Text(json.into())).await.is_err() {
                    break;
                }
            }
        }
    });

    while let Some(Ok(frame)) = ws_rx.next().await {
        if let Message::Text(text) = frame {
            match serde_json::from_str::<SignalingWireMessage>(&text) {
                Ok(SignalingWireMessage::CreateRoom {
                    session_id,
                    invite_code,
                    host_id,
                    host_name,
                    ttl_seconds,
                }) => {
                    manager
                        .create_room(
                            session_id,
                            invite_code.clone(),
                            host_id,
                            host_name,
                            ttl_seconds,
                            Some(tx.clone()),
                        )
                        .await;
                    let _ = tx.send(SignalingWireMessage::RoomCreated {
                        session_id,
                        invite_code,
                    });
                }
                Ok(SignalingWireMessage::JoinRoom {
                    invite_code,
                    helper_id,
                    helper_name,
                    otp,
                }) => {
                    if let Err(err) = manager
                        .join_room(&invite_code, helper_id, helper_name, otp, Some(tx.clone()))
                        .await
                    {
                        let _ = tx.send(SignalingWireMessage::Error { message: err });
                    }
                }
                Ok(SignalingWireMessage::CheckPeers { relay_ids }) => {
                    let online_ids = manager.online_relay_ids(&relay_ids).await;
                    let _ = tx.send(SignalingWireMessage::PeerStatuses { online_ids });
                }
                Ok(SignalingWireMessage::RelayPayload {
                    invite_code,
                    sender_id,
                    payload_json,
                }) => {
                    manager
                        .relay_payload(&invite_code, &sender_id, payload_json)
                        .await;
                }
                Ok(SignalingWireMessage::CloseRoom {
                    invite_code,
                    reason,
                }) => {
                    manager.close_room(&invite_code, reason).await;
                }
                Ok(_) => {}
                Err(e) => {
                    let _ = tx.send(SignalingWireMessage::Error {
                        message: format!("invalid signaling message: {e}"),
                    });
                }
            }
        }
    }

    writer.abort();
}
