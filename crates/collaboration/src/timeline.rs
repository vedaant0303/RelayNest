use chrono::{DateTime, Utc};
use relaynest_shared::TimelineEventKind;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimelineEntry {
    pub id: String,
    pub kind: TimelineEventKind,
    pub actor: String,
    pub description: String,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Default, Clone)]
pub struct SessionTimeline {
    entries: Vec<TimelineEntry>,
}

impl SessionTimeline {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn record(
        &mut self,
        kind: TimelineEventKind,
        actor: impl Into<String>,
        description: impl Into<String>,
    ) -> TimelineEntry {
        let entry = TimelineEntry {
            id: Uuid::new_v4().to_string(),
            kind,
            actor: actor.into(),
            description: description.into(),
            timestamp: Utc::now(),
        };
        self.entries.push(entry.clone());
        entry
    }

    pub fn entries(&self) -> &[TimelineEntry] {
        &self.entries
    }
}
