use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct Source {
    pub id: u64,
    pub created_by: u64,

    pub name: String,
    pub source_type: String,
    pub environment: String,
    pub ip_address: String,

    #[default]
    pub is_active: bool,

    pub last_seen_at: Option<Timestamp>,

    #[default]
    pub total_events: i64,

    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
