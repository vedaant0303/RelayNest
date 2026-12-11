use relaynest_shared::{RelayNestError, Result};
use std::path::{Component, Path, PathBuf};

pub const DEFAULT_MAX_TRANSFER_BYTES: u64 = 250 * 1024 * 1024; // 250 MiB

/// Rejects path traversal, directory separators, null bytes, and invalid names.
pub fn sanitize_file_name(raw: &str) -> Result<String> {
    if raw.is_empty() || raw.len() > 255 {
        return Err(RelayNestError::ValidationError(
            "file name must be between 1 and 255 characters".to_string(),
        ));
    }
    if raw.contains('\0') || raw.contains('/') || raw.contains('\\') || raw.contains("..") {
        return Err(RelayNestError::ValidationError(
            "file name contains disallowed path characters".to_string(),
        ));
    }
    if raw == "." || raw == ".." {
        return Err(RelayNestError::ValidationError(
            "invalid file name".to_string(),
        ));
    }

    let path = Path::new(raw);
    let mut comps = path.components();
    match (comps.next(), comps.next()) {
        (Some(Component::Normal(_)), None) => Ok(raw.to_string()),
        _ => Err(RelayNestError::ValidationError(
            "file name must be a single normal path component".to_string(),
        )),
    }
}

pub fn validate_transfer_size(size_bytes: u64, max_bytes: u64) -> Result<()> {
    if size_bytes == 0 {
        return Err(RelayNestError::ValidationError(
            "empty files are not allowed for transfer".to_string(),
        ));
    }
    if size_bytes > max_bytes {
        return Err(RelayNestError::ValidationError(format!(
            "file size {size_bytes} exceeds limit of {max_bytes} bytes"
        )));
    }
    Ok(())
}

/// Ensures destination stays strictly inside `target_dir`.
pub fn resolve_safe_destination(target_dir: &Path, raw_file_name: &str) -> Result<PathBuf> {
    let clean = sanitize_file_name(raw_file_name)?;
    Ok(target_dir.join(clean))
}
