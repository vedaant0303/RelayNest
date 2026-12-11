use relaynest_remote_input::{NoopInputDispatcher, PermissionGate};
use relaynest_screen_capture::{CaptureConfig, ScreenCapturer};
use relaynest_session::SessionManager;
use relaynest_shared::{InputCommand, PermissionKind, PermissionSet};

#[test]
fn remote_input_is_blocked_until_screen_and_control_are_granted() {
    let gate = PermissionGate::new(NoopInputDispatcher::default());
    let mut perms = PermissionSet::default();
    let move_cmd = InputCommand::MouseMove {
        x_norm: 0.5,
        y_norm: 0.5,
    };

    // Default: both screen_view and remote_control are false.
    assert!(gate.handle_input(&perms, &move_cmd).is_err());

    // Screen sharing alone does NOT allow control.
    perms.set_permission(PermissionKind::ScreenView, true);
    assert!(gate.handle_input(&perms, &move_cmd).is_err());

    // Granting remote control allows input.
    perms.set_permission(PermissionKind::RemoteControl, true);
    assert!(gate.handle_input(&perms, &move_cmd).is_ok());
    assert_eq!(gate.dispatcher().count(), 1);

    // Pausing control immediately blocks input.
    perms.control_paused = true;
    assert!(gate.handle_input(&perms, &move_cmd).is_err());

    // Stopping screen sharing automatically revokes remote control.
    perms.control_paused = false;
    perms.stop_sharing();
    assert!(!perms.remote_control);
    assert!(gate.handle_input(&perms, &move_cmd).is_err());
}

#[test]
fn screen_capture_respects_permission_and_session_rejects_control_without_screen() {
    let mut capturer = ScreenCapturer::new(CaptureConfig::default());
    let mut perms = PermissionSet::default();
    assert!(capturer.capture_if_permitted(&perms).is_err());

    perms.set_permission(PermissionKind::ScreenView, true);
    let frame = capturer.capture_if_permitted(&perms).unwrap();
    assert!(!frame.encoded_bytes.is_empty());

    let mut manager = SessionManager::new();
    let session = manager.create_session("Alex", 120).unwrap();
    let code = session.invite.code.clone();
    let sid = session.id;
    let session = manager.find_by_code_mut(&code).unwrap();
    session.submit_join_request(&code, "h1", "Sam").unwrap();
    session.decide_join(true).unwrap();

    let session = manager.get_mut(&sid).unwrap();
    assert!(session
        .set_permission(PermissionKind::RemoteControl, true)
        .is_err());
}
