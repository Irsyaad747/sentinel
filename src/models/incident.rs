use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct Incident {
    pub id: u64,
    pub title: String,
    pub description: String,
    pub severity: String,
    pub status: String,
    pub assigned_to: Option<u64>,
    pub created_by: u64,
    pub resolved_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
