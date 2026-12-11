use crate::state::AppState;
use relaynest_file_transfer::{FileSender, TransferItem};
use relaynest_shared::{FileTransferDecision, ProtocolMessage, TimelineEventKind};
use std::path::PathBuf;
use tauri::State;

#[tauri::command]
pub fn list_transfers(state: State<'_, AppState>) -> Result<Vec<TransferItem>, String> {
    let inner = state.inner.lock().map_err(|e| e.to_string())?;
    Ok(inner.transfer_queue.list())
}

#[tauri::command]
pub fn queue_outgoing_file(
    state: State<'_, AppState>,
    file_name: String,
    contents_b64: String,
) -> Result<TransferItem, String> {
    use base64_decode_helper as decoder;
    let bytes = decoder::decode(&contents_b64)?;
    let (offer, mut item, chunks) =
        FileSender::prepare_offer_from_bytes(&file_name, &bytes).map_err(|e| e.to_string())?;
    item.bytes_transferred = offer.size_bytes;

    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    inner.file_sender_chunks.insert(offer.transfer_id.clone(), chunks);
    inner.transfer_queue.enqueue(item.clone());
    inner.timeline.record(
        TimelineEventKind::FileOffered,
        "Participant",
        format!("Offered file '{}' ({} bytes)", item.file_name, item.size_bytes),
    );
    inner.send_protocol_message(ProtocolMessage::FileOffer(offer));
    Ok(item)
}

#[tauri::command]
pub fn simulate_incoming_file_offer(
    state: State<'_, AppState>,
    file_name: String,
    size_bytes: u64,
) -> Result<TransferItem, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    let offer = relaynest_shared::FileTransferOffer {
        transfer_id: uuid::Uuid::new_v4().to_string(),
        file_name,
        size_bytes,
        sha256_hex: "0".repeat(64),
    };
    let item = {
        let app = &mut *inner;
        app.file_receiver
            .register_offer(&mut app.transfer_queue, &offer)
            .map_err(|e| e.to_string())?
    };
    inner.timeline.record(
        TimelineEventKind::FileOffered,
        "Helper",
        format!("Incoming file offer '{}' ({} bytes)", item.file_name, item.size_bytes),
    );
    Ok(item)
}

#[tauri::command]
pub fn approve_incoming_transfer(
    state: State<'_, AppState>,
    transfer_id: String,
    save_dir: Option<String>,
) -> Result<TransferItem, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    let dir = PathBuf::from(save_dir.unwrap_or_else(|| inner.settings.default_save_dir.clone()));

    let item = {
        let app = &mut *inner;
        app.file_receiver
            .approve_into_dir(&mut app.transfer_queue, &transfer_id, &dir)
            .map_err(|e| e.to_string())?
    };

    inner.timeline.record(
        TimelineEventKind::FileApproved,
        "Host",
        format!("Approved transfer '{}'", item.file_name),
    );
    inner.send_protocol_message(ProtocolMessage::FileDecision(FileTransferDecision {
        transfer_id,
        accepted: true,
        reason: None,
    }));
    Ok(item)
}

#[tauri::command]
pub fn reject_transfer(
    state: State<'_, AppState>,
    transfer_id: String,
) -> Result<TransferItem, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    let item = inner
        .transfer_queue
        .reject(&transfer_id)
        .map_err(|e| e.to_string())?
        .clone();
    inner.timeline.record(
        TimelineEventKind::FileRejected,
        "Host",
        format!("Rejected transfer '{}'", item.file_name),
    );
    inner.send_protocol_message(ProtocolMessage::FileDecision(FileTransferDecision {
        transfer_id,
        accepted: false,
        reason: Some("rejected by recipient".to_string()),
    }));
    Ok(item)
}

#[tauri::command]
pub fn cancel_transfer(
    state: State<'_, AppState>,
    transfer_id: String,
) -> Result<TransferItem, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    let item = inner
        .transfer_queue
        .cancel(&transfer_id)
        .map_err(|e| e.to_string())?
        .clone();
    inner.timeline.record(
        TimelineEventKind::FileCancelled,
        "Participant",
        format!("Cancelled transfer '{}'", item.file_name),
    );
    inner.send_protocol_message(ProtocolMessage::FileCancel {
        transfer_id,
        reason: None,
    });
    Ok(item)
}

mod base64_decode_helper {
    pub fn decode(input: &str) -> Result<Vec<u8>, String> {
        let clean = input.trim();
        let bytes = clean.as_bytes();
        // Standard base64 decoding without adding extra workspace dependency here:
        const TABLE: &[u8; 64] =
            b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut out = Vec::with_capacity((bytes.len() * 3) / 4);
        let mut buf: u32 = 0;
        let mut bits: u8 = 0;
        for &b in bytes {
            if b == b'=' || b == b'\n' || b == b'\r' {
                continue;
            }
            let val = TABLE
                .iter()
                .position(|&c| c == b)
                .ok_or_else(|| "invalid base64 character".to_string())? as u32;
            buf = (buf << 6) | val;
            bits += 6;
            if bits >= 8 {
                bits -= 8;
                out.push(((buf >> bits) & 0xFF) as u8);
            }
        }
        Ok(out)
    }
}
