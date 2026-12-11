use crate::room_manager::RoomManager;
use std::sync::Arc;
use std::time::Duration;

pub fn spawn_expiry_sweeper(manager: Arc<RoomManager>) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(15));
        loop {
            interval.tick().await;
            let removed = manager.sweep_expired().await;
            if removed > 0 {
                tracing::info!("swept {removed} expired signaling room(s)");
            }
        }
    });
}
