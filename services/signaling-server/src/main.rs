mod expiry;
mod room_manager;
mod routes;

use room_manager::RoomManager;
use std::net::SocketAddr;
use std::sync::Arc;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse().unwrap()))
        .init();

    let manager = Arc::new(RoomManager::new());
    expiry::spawn_expiry_sweeper(Arc::clone(&manager));

    let app = routes::router(manager);
    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8787);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!("RelayNest signaling server listening on http://{addr}");

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("bind signaling address");
    axum::serve(listener, app).await.expect("serve signaling app");
}
