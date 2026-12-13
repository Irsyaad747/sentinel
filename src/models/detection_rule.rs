use laravel::model::model;
use laravel::time::Timestamp;
use serde_json::Value;

#[model]
pub struct DetectionRule {
    pub id: u64,
    pub name: String,
    pub description: String,
    pub rule_type: String,
    pub severity: String,
    pub conditions: Value,
    #[default]
    pub is_enabled: bool,
    #[default]
    pub is_system: bool,
    pub last_matched_at: Option<Timestamp>,
    #[default]
    pub match_count: i64,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
