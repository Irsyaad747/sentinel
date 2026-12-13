use laravel::db::{self, AnyTransaction};
use serde_json::Value;

pub async fn record(
    tx: &mut AnyTransaction<'_>,
    actor_id: Option<i64>,
    action: &str,
    target_type: &str,
    target_id: Option<i64>,
    metadata: Option<Value>,
) -> laravel::Result<()> {
    let metadata_json = metadata.map(|value| value.to_string());
    db::query!(
        tx,
        "INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata, created_at)
         VALUES ({actor_id}, {action}, {target_type}, {target_id}, CAST({metadata_json} AS JSON), CURRENT_TIMESTAMP)"
    )
    .insert()
    .await?;

    Ok(())
}

pub async fn record_event(
    actor_id: Option<i64>,
    action: &str,
    target_type: &str,
    target_id: Option<i64>,
    metadata: Option<Value>,
) -> laravel::Result<()> {
    let metadata_json = metadata.map(|value| value.to_string());
    db::query!(
        "INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata, created_at)
         VALUES ({actor_id}, {action}, {target_type}, {target_id}, CAST({metadata_json} AS JSON), CURRENT_TIMESTAMP)"
    )
    .insert()
    .await?;

    Ok(())
}
