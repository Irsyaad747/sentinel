use laravel::db::{self, AnyTransaction};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    db::query!(
        tx,
        "CREATE INDEX IF NOT EXISTS security_events_received_at_index
         ON security_events (received_at)"
    )
    .update()
    .await?;

    Ok(())
}
