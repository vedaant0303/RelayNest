use thiserror::Error;

pub type Result<T> = std::result::Result<T, RelayNestError>;

#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum RelayNestError {
    #[error("permission denied: {0}")]
    PermissionDenied(String),

    #[error("invalid session state: {0}")]
    InvalidSessionState(String),

    #[error("invite code invalid or expired: {0}")]
    InvalidInvite(String),

    #[error("session not found: {0}")]
    SessionNotFound(String),

    #[error("participant not found: {0}")]
    ParticipantNotFound(String),

    #[error("authentication failed: {0}")]
    AuthenticationFailed(String),

    #[error("cryptographic error: {0}")]
    CryptoError(String),

    #[error("validation error: {0}")]
    ValidationError(String),

    #[error("transfer rejected or cancelled: {0}")]
    TransferAborted(String),

    #[error("transport error: {0}")]
    TransportError(String),

    #[error("screen capture error: {0}")]
    ScreenCaptureError(String),

    #[error("remote input error: {0}")]
    RemoteInputError(String),

    #[error("io error: {0}")]
    IoError(String),
}
