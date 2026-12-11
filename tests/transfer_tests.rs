use relaynest_file_transfer::{
    sanitize_file_name, FileReceiver, FileSender, TransferQueue, TransferStatus,
};
use std::fs;

#[test]
fn path_traversal_names_are_rejected() {
    assert!(sanitize_file_name("../secret.txt").is_err());
    assert!(sanitize_file_name("subdir/file.txt").is_err());
    assert!(sanitize_file_name("..\\evil.exe").is_err());
    assert!(sanitize_file_name("").is_err());
    assert_eq!(sanitize_file_name("report-2026.log").unwrap(), "report-2026.log");
}

#[test]
fn incoming_file_requires_explicit_approval_before_accepting_chunks() {
    let payload = b"RelayNest diagnostic summary payload";
    let (offer, _sender_item, chunks) =
        FileSender::prepare_offer_from_bytes("diag.txt", payload).unwrap();

    let mut queue = TransferQueue::new();
    let mut receiver = FileReceiver::new();
    receiver.register_offer(&mut queue, &offer).unwrap();

    // Unapproved chunks must be rejected.
    assert!(receiver
        .accept_chunk(&mut queue, &offer.transfer_id, 0, chunks.len() as u64, &chunks[0])
        .is_err());

    let target_dir = std::env::temp_dir().join(format!("relaynest_test_{}", offer.transfer_id));
    receiver
        .approve_into_dir(&mut queue, &offer.transfer_id, &target_dir)
        .unwrap();

    let final_item = receiver
        .accept_chunk(&mut queue, &offer.transfer_id, 0, chunks.len() as u64, &chunks[0])
        .unwrap();
    assert_eq!(final_item.status, TransferStatus::Completed);

    let written = fs::read(target_dir.join("diag.txt")).unwrap();
    assert_eq!(written, payload);
    let _ = fs::remove_dir_all(target_dir);
}
