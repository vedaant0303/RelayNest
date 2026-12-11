use crate::invite_code::{normalize_invite_code, InviteCode};
use crate::lifecycle::SessionLifecycle;
use crate::participant::ParticipantRegistry;
use chrono::{DateTime, Utc};
use relaynest_security::AuditLog;
use relaynest_shared::{
    Participant, ParticipantRole, PermissionKind, PermissionSet, RelayNestError, Result,
    SessionId, SessionState, SessionSummary, TransferSummaryEntry,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JoinRequest {
    pub request_id: String,
    pub helper_id: String,
    pub helper_name: String,
    pub requested_at: DateTime<Utc>,
}

#[derive(Debug, Clone)]
pub struct SupportSession {
    pub id: SessionId,
    pub host_id: String,
    pub invite: InviteCode,
    pub lifecycle: SessionLifecycle,
    pub participants: ParticipantRegistry,
    pub permissions: PermissionSet,
    pub pending_join: Option<JoinRequest>,
    pub created_at: DateTime<Utc>,
    pub ended_at: Option<DateTime<Utc>>,
    pub permissions_granted_log: Vec<String>,
    pub permissions_revoked_log: Vec<String>,
    pub transfers_log: Vec<TransferSummaryEntry>,
    pub notes: String,
    pub audit: AuditLog,
}

impl SupportSession {
    pub fn create(host_name: impl Into<String>, ttl_seconds: i64) -> Result<Self> {
        let host_id = Uuid::new_v4().to_string();
        let invite = InviteCode::generate(ttl_seconds)?;
        let mut participants = ParticipantRegistry::new();
        let host = participants.add(host_id.clone(), host_name, ParticipantRole::Host)?;

        let mut audit = AuditLog::new();
        audit.record(
            "session",
            format!("session created by host {}", host.display_name),
        );

        Ok(Self {
            id: Uuid::new_v4(),
            host_id,
            invite,
            lifecycle: SessionLifecycle::new(),
            participants,
            permissions: PermissionSet::default(),
            pending_join: None,
            created_at: Utc::now(),
            ended_at: None,
            permissions_granted_log: Vec::new(),
            permissions_revoked_log: Vec::new(),
            transfers_log: Vec::new(),
            notes: String::new(),
            audit,
        })
    }

    pub fn submit_join_request(
        &mut self,
        code: &str,
        helper_id: impl Into<String>,
        helper_name: impl Into<String>,
    ) -> Result<JoinRequest> {
        let normalized = normalize_invite_code(code)?;
        if normalized != self.invite.code {
            return Err(RelayNestError::InvalidInvite("invite code mismatch".to_string()));
        }
        if !self.invite.is_valid_at(Utc::now()) {
            let _ = self.lifecycle.transition(SessionState::Expired);
            return Err(RelayNestError::InvalidInvite("invite code expired or already used".to_string()));
        }
        if self.lifecycle.state() != SessionState::Created {
            return Err(RelayNestError::InvalidSessionState(
                "session is not accepting join requests".to_string(),
            ));
        }

        let name = helper_name.into().trim().to_string();
        if name.is_empty() {
            return Err(RelayNestError::ValidationError(
                "helper display name cannot be empty".to_string(),
            ));
        }

        let req = JoinRequest {
            request_id: Uuid::new_v4().to_string(),
            helper_id: helper_id.into(),
            helper_name: name.clone(),
            requested_at: Utc::now(),
        };
        self.pending_join = Some(req.clone());
        self.lifecycle.transition(SessionState::WaitingForApproval)?;
        self.audit.record("join", format!("join requested by {name}"));
        Ok(req)
    }

    pub fn decide_join(&mut self, accepted: bool) -> Result<Option<Participant>> {
        let pending = self.pending_join.take().ok_or_else(|| {
            RelayNestError::InvalidSessionState("no pending join request".to_string())
        })?;

        if accepted {
            self.invite.invalidate();
            self.lifecycle.transition(SessionState::Active)?;
            let helper = self.participants.add(
                pending.helper_id,
                pending.helper_name.clone(),
                ParticipantRole::Helper,
            )?;
            self.audit.record("join", format!("join accepted for {}", helper.display_name));
            Ok(Some(helper))
        } else {
            self.lifecycle.transition(SessionState::Created)?;
            self.audit.record("join", format!("join rejected for {}", pending.helper_name));
            Ok(None)
        }
    }

    pub fn set_permission(&mut self, kind: PermissionKind, enabled: bool) -> Result<PermissionSet> {
        if self.lifecycle.state() != SessionState::Active {
            return Err(RelayNestError::InvalidSessionState(
                "permissions can only be changed during an active session".to_string(),
            ));
        }

        if kind == PermissionKind::RemoteControl && enabled && !self.permissions.screen_view {
            return Err(RelayNestError::PermissionDenied(
                "screen sharing must be active before granting remote control".to_string(),
            ));
        }

        self.permissions.set_permission(kind, enabled);
        let label = format!("{kind:?}");
        if enabled {
            self.permissions_granted_log.push(label.clone());
            self.audit.record("permission", format!("granted {label}"));
        } else {
            self.permissions_revoked_log.push(label.clone());
            self.audit.record("permission", format!("revoked {label}"));
        }

        Ok(self.permissions.clone())
    }

    pub fn pause_control(&mut self, paused: bool) -> Result<PermissionSet> {
        if self.lifecycle.state() != SessionState::Active {
            return Err(RelayNestError::InvalidSessionState(
                "session is not active".to_string(),
            ));
        }
        self.permissions.control_paused = paused && self.permissions.remote_control;
        self.permissions.last_updated = Utc::now();
        self.audit.record("permission", format!("control_paused={paused}"));
        Ok(self.permissions.clone())
    }

    pub fn stop_sharing(&mut self) -> Result<PermissionSet> {
        if self.lifecycle.state() != SessionState::Active {
            return Err(RelayNestError::InvalidSessionState(
                "session is not active".to_string(),
            ));
        }
        self.permissions.stop_sharing();
        self.permissions_revoked_log.push("ScreenView".to_string());
        self.audit.record("permission", "screen sharing stopped and control revoked");
        Ok(self.permissions.clone())
    }

    pub fn end_session(&mut self, ended_by: &str) -> SessionSummary {
        let end_time = Utc::now();
        self.invite.invalidate();
        self.permissions.stop_sharing();
        let _ = self.lifecycle.transition(SessionState::Ended);
        self.ended_at = Some(end_time);
        self.audit.record("session", format!("session ended by {ended_by}"));

        SessionSummary {
            session_id: self.id,
            invite_code: self.invite.code.clone(),
            started_at: self.created_at,
            ended_at: end_time,
            duration_seconds: (end_time - self.created_at).num_seconds().max(0),
            participants: self.participants.list(),
            permissions_granted: self.permissions_granted_log.clone(),
            permissions_revoked: self.permissions_revoked_log.clone(),
            transfers: self.transfers_log.clone(),
            notes: self.notes.clone(),
            final_permissions: self.permissions.clone(),
        }
    }
}

#[derive(Debug, Default)]
pub struct SessionManager {
    sessions: HashMap<SessionId, SupportSession>,
    by_code: HashMap<String, SessionId>,
    history: Vec<SessionSummary>,
}

impl SessionManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn create_session(&mut self, host_name: impl Into<String>, ttl_seconds: i64) -> Result<&SupportSession> {
        let session = SupportSession::create(host_name, ttl_seconds)?;
        let id = session.id;
        let code = session.invite.code.clone();
        self.by_code.insert(code, id);
        self.sessions.insert(id, session);
        Ok(self.sessions.get(&id).expect("just inserted"))
    }

    pub fn get_mut(&mut self, id: &SessionId) -> Option<&mut SupportSession> {
        self.sessions.get_mut(id)
    }

    pub fn get(&self, id: &SessionId) -> Option<&SupportSession> {
        self.sessions.get(id)
    }

    pub fn find_by_code_mut(&mut self, code: &str) -> Result<&mut SupportSession> {
        let normalized = normalize_invite_code(code)?;
        let sid = self
            .by_code
            .get(&normalized)
            .copied()
            .ok_or_else(|| RelayNestError::SessionNotFound(normalized.clone()))?;
        self.sessions
            .get_mut(&sid)
            .ok_or_else(|| RelayNestError::SessionNotFound(normalized))
    }

    pub fn end_session(&mut self, id: &SessionId, ended_by: &str) -> Result<SessionSummary> {
        let session = self
            .sessions
            .get_mut(id)
            .ok_or_else(|| RelayNestError::SessionNotFound(id.to_string()))?;
        let summary = session.end_session(ended_by);
        self.history.insert(0, summary.clone());
        Ok(summary)
    }

    pub fn recent_summaries(&self) -> &[SessionSummary] {
        &self.history
    }
}
