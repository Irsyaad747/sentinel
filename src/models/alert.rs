use laravel::model::model;
use laravel::time::Timestamp;
use serde_json::Value;

#[model]
pub struct Alert {
    pub id: u64,
    pub detection_rule_id: u64,
    pub source_id: u64,
    pub first_event_id: u64,
    pub last_event_id: u64,
    pub fingerprint: String,
    pub title: String,
    pub description: String,
    pub severity: String,
    pub status: String,
    pub occurrence_count: i64,
    pub details: Option<Value>,
    pub assigned_to: Option<u64>,
    pub acknowledged_at: Option<Timestamp>,
    pub resolved_at: Option<Timestamp>,
    pub first_seen_at: Timestamp,
    pub last_seen_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
