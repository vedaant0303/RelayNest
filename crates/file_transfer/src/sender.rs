use crate::transfer_queue::{TransferDirection, TransferItem, TransferStatus};
use crate::validation::{sanitize_file_name, validate_transfer_size, DEFAULT_MAX_TRANSFER_BYTES};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use chrono::Utc;
use relaynest_shared::{FileTransferOffer, RelayNestError, Result};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;
use uuid::Uuid;

pub const DEFAULT_CHUNK_SIZE: usize = 64 * 1024;

pub struct FileSender;

impl FileSender {
    pub fn prepare_offer_from_bytes(
        file_name: &str,
        bytes: &[u8],
    ) -> Result<(FileTransferOffer, TransferItem, Vec<String>)> {
        let clean_name = sanitize_file_name(file_name)?;
        validate_transfer_size(bytes.len() as u64, DEFAULT_MAX_TRANSFER_BYTES)?;

        let mut hasher = Sha256::new();
        hasher.update(bytes);
        let sha256_hex = format!("{:x}", hasher.finalize());

        let transfer_id = Uuid::new_v4().to_string();
        let now = Utc::now();
        let offer = FileTransferOffer {
            transfer_id: transfer_id.clone(),
            file_name: clean_name.clone(),
            size_bytes: bytes.len() as u64,
            sha256_hex: sha256_hex.clone(),
        };

        let item = TransferItem {
            transfer_id,
            file_name: clean_name,
            size_bytes: bytes.len() as u64,
            bytes_transferred: 0,
            sha256_hex,
            direction: TransferDirection::Outgoing,
            status: TransferStatus::PendingApproval,
            save_path: None,
            created_at: now,
            updated_at: now,
        };

        let chunks = bytes
            .chunks(DEFAULT_CHUNK_SIZE)
            .map(|c| STANDARD.encode(c))
            .collect();

        Ok((offer, item, chunks))
    }

    pub fn prepare_offer_from_path(
        path: &Path,
    ) -> Result<(FileTransferOffer, TransferItem, Vec<String>)> {
        let file_name = path
            .file_name()
            .and_then(|s| s.to_str())
            .ok_or_else(|| RelayNestError::ValidationError("invalid source file path".to_string()))?;
        let data = fs::read(path)
            .map_err(|e| RelayNestError::IoError(format!("failed to read source file: {e}")))?;
        Self::prepare_offer_from_bytes(file_name, &data)
    }
}
