use chrono::{Duration, Utc};
use relaynest_session::{InviteCode, SessionManager};
use relaynest_shared::{ParticipantRole, PermissionKind, SessionState};

#[test]
fn session_creation_join_approval_and_end_lifecycle() {
    let mut manager = SessionManager::new();
    let (session_id, invite_code) = {
        let session = manager.create_session("Alex", 600).unwrap();
        assert_eq!(session.lifecycle.state(), SessionState::Created);
        assert!(!session.permissions.screen_view);
        assert!(!session.permissions.remote_control);
        (session.id, session.invite.code.clone())
    };

    {
        let session = manager.find_by_code_mut(&invite_code).unwrap();
        let req = session
            .submit_join_request(&invite_code, "helper-1", "Sam")
            .unwrap();
        assert_eq!(req.helper_name, "Sam");
        assert_eq!(session.lifecycle.state(), SessionState::WaitingForApproval);

        let helper = session.decide_join(true).unwrap().expect("helper accepted");
        assert_eq!(helper.role, ParticipantRole::Helper);
        assert_eq!(session.lifecycle.state(), SessionState::Active);

        // Invite code is single-use and invalidated after acceptance.
        assert!(!session.invite.is_valid_at(Utc::now()));
    }

    {
        let session = manager.get_mut(&session_id).unwrap();
        session.set_permission(PermissionKind::ScreenView, true).unwrap();
        session.set_permission(PermissionKind::RemoteControl, true).unwrap();
    }

    let summary = manager.end_session(&session_id, "Alex").unwrap();
    assert_eq!(summary.participants.len(), 2);
    assert!(!summary.final_permissions.screen_view);
    assert!(!summary.final_permissions.remote_control);
}

#[test]
fn rejected_join_returns_session_to_created_and_expired_invite_fails() {
    let mut manager = SessionManager::new();
    let session = manager.create_session("Alex", 60).unwrap();
    let code = session.invite.code.clone();

    let session = manager.find_by_code_mut(&code).unwrap();
    session.submit_join_request(&code, "helper-1", "Sam").unwrap();
    assert!(session.decide_join(false).unwrap().is_none());
    assert_eq!(session.lifecycle.state(), SessionState::Created);

    let invite = InviteCode::generate(60).unwrap();
    assert!(!invite.is_valid_at(invite.expires_at + Duration::seconds(5)));
}
