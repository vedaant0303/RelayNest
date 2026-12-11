use chrono::{DateTime, Utc};
use relaynest_shared::{RelayNestError, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransferDirection {
    Outgoing,
    Incoming,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransferStatus {
    PendingApproval,
    Approved,
    InProgress,
    Completed,
    Rejected,
    Cancelled,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferItem {
    pub transfer_id: String,
    pub file_name: String,
    pub size_bytes: u64,
    pub bytes_transferred: u64,
    pub sha256_hex: String,
    pub direction: TransferDirection,
    pub status: TransferStatus,
    pub save_path: Option<PathBuf>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl TransferItem {
    pub fn progress_percent(&self) -> f32 {
        if self.size_bytes == 0 {
            return 0.0;
        }
        ((self.bytes_transferred as f64 / self.size_bytes as f64) * 100.0).min(100.0) as f32
    }
}

#[derive(Debug, Default)]
pub struct TransferQueue {
    items: HashMap<String, TransferItem>,
    order: Vec<String>,
}

impl TransferQueue {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn enqueue(&mut self, item: TransferItem) {
        let id = item.transfer_id.clone();
        if !self.items.contains_key(&id) {
            self.order.push(id.clone());
        }
        self.items.insert(id, item);
    }

    pub fn get(&self, transfer_id: &str) -> Option<&TransferItem> {
        self.items.get(transfer_id)
    }

    pub fn get_mut(&mut self, transfer_id: &str) -> Option<&mut TransferItem> {
        self.items.get_mut(transfer_id)
    }

    pub fn approve(&mut self, transfer_id: &str, save_path: PathBuf) -> Result<&TransferItem> {
        let item = self.items.get_mut(transfer_id).ok_or_else(|| {
            RelayNestError::TransferAborted(format!("unknown transfer '{transfer_id}'"))
        })?;
        if item.status != TransferStatus::PendingApproval {
            return Err(RelayNestError::TransferAborted(
                "transfer is not awaiting approval".to_string(),
            ));
        }
        item.status = TransferStatus::Approved;
        item.save_path = Some(save_path);
        item.updated_at = Utc::now();
        Ok(item)
    }

    pub fn reject(&mut self, transfer_id: &str) -> Result<&TransferItem> {
        let item = self.items.get_mut(transfer_id).ok_or_else(|| {
            RelayNestError::TransferAborted(format!("unknown transfer '{transfer_id}'"))
        })?;
        item.status = TransferStatus::Rejected;
        item.updated_at = Utc::now();
        Ok(item)
    }

    pub fn cancel(&mut self, transfer_id: &str) -> Result<&TransferItem> {
        let item = self.items.get_mut(transfer_id).ok_or_else(|| {
            RelayNestError::TransferAborted(format!("unknown transfer '{transfer_id}'"))
        })?;
        if matches!(
            item.status,
            TransferStatus::Completed | TransferStatus::Rejected | TransferStatus::Cancelled
        ) {
            return Err(RelayNestError::TransferAborted(
                "transfer is already finalized".to_string(),
            ));
        }
        item.status = TransferStatus::Cancelled;
        item.updated_at = Utc::now();
        Ok(item)
    }

    pub fn list(&self) -> Vec<TransferItem> {
        self.order
            .iter()
            .filter_map(|id| self.items.get(id).cloned())
            .collect()
    }
}
