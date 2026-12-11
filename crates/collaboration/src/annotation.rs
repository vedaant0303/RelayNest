use chrono::{DateTime, Duration, Utc};
use relaynest_shared::{AnnotationKind, AnnotationPayload, RelayNestError, Result};
use uuid::Uuid;

#[derive(Debug, Default, Clone)]
pub struct AnnotationBoard {
    items: Vec<AnnotationPayload>,
    next_number: u32,
}

impl AnnotationBoard {
    pub fn new() -> Self {
        Self {
            items: Vec::new(),
            next_number: 1,
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn add_pointer(
        &mut self,
        author_id: impl Into<String>,
        author_name: impl Into<String>,
        kind: AnnotationKind,
        x_norm: f64,
        y_norm: f64,
        width_norm: Option<f64>,
        height_norm: Option<f64>,
        label: Option<String>,
        ttl_seconds: i64,
    ) -> Result<AnnotationPayload> {
        if !(0.0..=1.0).contains(&x_norm) || !(0.0..=1.0).contains(&y_norm) {
            return Err(RelayNestError::ValidationError(
                "annotation coordinates must be normalized in 0.0..=1.0".to_string(),
            ));
        }

        let number = self.next_number;
        self.next_number += 1;

        let item = AnnotationPayload {
            id: Uuid::new_v4().to_string(),
            number,
            kind,
            author_id: author_id.into(),
            author_name: author_name.into(),
            x_norm,
            y_norm,
            width_norm,
            height_norm,
            label,
            expires_at: Utc::now() + Duration::seconds(ttl_seconds.clamp(3, 120)),
        };

        self.prune_expired(Utc::now());
        self.items.push(item.clone());
        Ok(item)
    }

    pub fn prune_expired(&mut self, now: DateTime<Utc>) {
        self.items.retain(|item| item.expires_at > now);
    }

    pub fn clear(&mut self) {
        self.items.clear();
    }

    pub fn active(&mut self) -> Vec<AnnotationPayload> {
        self.prune_expired(Utc::now());
        self.items.clone()
    }
}
