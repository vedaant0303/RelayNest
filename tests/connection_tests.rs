use chrono::Utc;
use relaynest_security::{KeyExchangePair, TokenAuthority};
use relaynest_shared::{Envelope, ProtocolMessage};
use relaynest_transport::{ConnectionMetrics, ConnectionStatus, ReconnectPolicy, RelayCodec};
use std::time::Duration;
use uuid::Uuid;

#[test]
fn encrypted_relay_envelope_roundtrip_and_token_validation() {
    let sid = Uuid::new_v4();
    let auth = TokenAuthority::new_ephemeral();
    let (token, _claims) = auth.issue_invite_token(sid, "RN-1234-ABCD", 120).unwrap();
    assert!(auth.verify_invite_token(&token, Utc::now()).is_ok());

    let host_kx = KeyExchangePair::generate();
    let helper_kx = KeyExchangePair::generate();
    let host_pk = host_kx.public_key_b64();
    let helper_pk = helper_kx.public_key_b64();

    let mut host_cipher = host_kx.derive_cipher(&helper_pk, sid.as_bytes()).unwrap();
    let mut helper_cipher = helper_kx.derive_cipher(&host_pk, sid.as_bytes()).unwrap();

    let env = Envelope::new(
        sid,
        "host-1",
        ProtocolMessage::Heartbeat { rtt_ms: Some(18) },
    );
    let frame = RelayCodec::seal(&mut host_cipher, &env).unwrap();
    let opened = RelayCodec::open(&mut helper_cipher, &frame).unwrap();
    assert_eq!(opened.session_id, sid);

    let mut metrics = ConnectionMetrics::default();
    metrics.update_rtt(18);
    assert_eq!(metrics.status, ConnectionStatus::Connected);

    let policy = ReconnectPolicy::default();
    assert_eq!(policy.delay_for_attempt(0), Some(Duration::from_millis(500)));
    assert_eq!(policy.delay_for_attempt(1), Some(Duration::from_millis(1000)));
    assert_eq!(policy.delay_for_attempt(99), None);
}
