use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct SourceToken {
    pub id: u64,
    pub source_id: u64,
    pub created_by: u64,

    pub token_id: String,

    // Never expose credential hashes through serialization.
    #[serde(skip)]
    pub token_hash: String,

    pub label: Option<String>,

    pub last_used_at: Option<Timestamp>,
    pub expires_at: Option<Timestamp>,
    pub revoked_at: Option<Timestamp>,

    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
