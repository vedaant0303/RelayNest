use crate::transfer_queue::{TransferDirection, TransferItem, TransferQueue, TransferStatus};
use crate::validation::{
    resolve_safe_destination, sanitize_file_name, validate_transfer_size, DEFAULT_MAX_TRANSFER_BYTES,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use chrono::Utc;
use relaynest_shared::{FileTransferOffer, RelayNestError, Result};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;

#[derive(Default)]
pub struct FileReceiver {
    buffers: HashMap<String, Vec<u8>>,
}

impl FileReceiver {
    pub fn new() -> Self {
        Self::default()
    }

    /// Registers an incoming offer in `PendingApproval` state; no disk writes happen yet.
    pub fn register_offer(
        &self,
        queue: &mut TransferQueue,
        offer: &FileTransferOffer,
    ) -> Result<TransferItem> {
        let clean_name = sanitize_file_name(&offer.file_name)?;
        validate_transfer_size(offer.size_bytes, DEFAULT_MAX_TRANSFER_BYTES)?;

        let now = Utc::now();
        let item = TransferItem {
            transfer_id: offer.transfer_id.clone(),
            file_name: clean_name,
            size_bytes: offer.size_bytes,
            bytes_transferred: 0,
            sha256_hex: offer.sha256_hex.clone(),
            direction: TransferDirection::Incoming,
            status: TransferStatus::PendingApproval,
            save_path: None,
            created_at: now,
            updated_at: now,
        };
        queue.enqueue(item.clone());
        Ok(item)
    }

    pub fn approve_into_dir(
        &mut self,
        queue: &mut TransferQueue,
        transfer_id: &str,
        target_dir: &Path,
    ) -> Result<TransferItem> {
        let file_name = queue
            .get(transfer_id)
            .ok_or_else(|| RelayNestError::TransferAborted("unknown transfer".to_string()))?
            .file_name
            .clone();

        let dest = resolve_safe_destination(target_dir, &file_name)?;
        let item = queue.approve(transfer_id, dest)?.clone();
        self.buffers.insert(transfer_id.to_string(), Vec::new());
        Ok(item)
    }

    /// Appends a chunk ONLY if the transfer has been approved by the receiving user.
    pub fn accept_chunk(
        &mut self,
        queue: &mut TransferQueue,
        transfer_id: &str,
        chunk_index: u64,
        total_chunks: u64,
        data_b64: &str,
    ) -> Result<TransferItem> {
        let item = queue.get_mut(transfer_id).ok_or_else(|| {
            RelayNestError::TransferAborted(format!("unknown transfer '{transfer_id}'"))
        })?;

        if !matches!(
            item.status,
            TransferStatus::Approved | TransferStatus::InProgress
        ) {
            return Err(RelayNestError::PermissionDenied(
                "incoming file chunk rejected: transfer has not been approved".to_string(),
            ));
        }

        let bytes = STANDARD
            .decode(data_b64)
            .map_err(|e| RelayNestError::ValidationError(format!("invalid chunk base64: {e}")))?;
        let buf = self.buffers.entry(transfer_id.to_string()).or_default();
        buf.extend_from_slice(&bytes);

        if buf.len() as u64 > item.size_bytes {
            item.status = TransferStatus::Failed;
            return Err(RelayNestError::ValidationError(
                "received bytes exceed declared offer size".to_string(),
            ));
        }

        item.status = TransferStatus::InProgress;
        item.bytes_transferred = buf.len() as u64;
        item.updated_at = Utc::now();

        if chunk_index + 1 == total_chunks {
            let mut hasher = Sha256::new();
            hasher.update(buf.as_slice());
            let actual_hex = format!("{:x}", hasher.finalize());
            if actual_hex != item.sha256_hex {
                item.status = TransferStatus::Failed;
                return Err(RelayNestError::ValidationError(
                    "file checksum mismatch after transfer".to_string(),
                ));
            }

            let dest = item.save_path.clone().ok_or_else(|| {
                RelayNestError::ValidationError("missing approved destination path".to_string())
            })?;
            if let Some(parent) = dest.parent() {
                fs::create_dir_all(parent).map_err(|e| {
                    RelayNestError::IoError(format!("failed to create save directory: {e}"))
                })?;
            }
            let mut file = File::create(&dest).map_err(|e| {
                RelayNestError::IoError(format!("failed to create destination file: {e}"))
            })?;
            file.write_all(buf)
                .map_err(|e| RelayNestError::IoError(format!("failed to write file: {e}")))?;

            item.status = TransferStatus::Completed;
            item.updated_at = Utc::now();
            self.buffers.remove(transfer_id);
        }

        Ok(item.clone())
    }
}
