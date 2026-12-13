use laravel::db;

use crate::actions::audit;

const DEFAULT_RETENTION_DAYS: i32 = 90;
const DELETE_BATCH_SIZE: i64 = 1_000;

pub async fn prune_expired_events() -> laravel::Result<u64> {
    let setting = db::query!(
        "SELECT setting_value #>> '{{}}' AS days
         FROM application_settings
         WHERE setting_key = 'events.retention_days'"
    )
    .select_one()
    .await?;
    let setting_value = match setting {
        Some(row) => row.try_get::<Option<String>>("days")?,
        None => None,
    };
    let days = configured_retention_days(setting_value.as_deref());

    db::transaction(async |tx| {
        let deleted = db::query!(
            tx,
            "WITH expired AS (
                SELECT e.id
                FROM security_events e
                WHERE e.received_at < CURRENT_TIMESTAMP - make_interval(days => {days})
                  AND NOT EXISTS (
                      SELECT 1 FROM alert_events ae WHERE ae.security_event_id = e.id
                  )
                  AND NOT EXISTS (
                      SELECT 1 FROM alerts a
                      WHERE a.first_event_id = e.id OR a.last_event_id = e.id
                  )
                ORDER BY e.received_at ASC, e.id ASC
                LIMIT {DELETE_BATCH_SIZE}
                FOR UPDATE OF e SKIP LOCKED
             )
             DELETE FROM security_events e
             USING expired
             WHERE e.id = expired.id
             RETURNING e.id"
        )
        .select()
        .await?;
        let deleted_count = deleted.len() as u64;

        if deleted_count > 0 {
            audit::record(
                tx,
                None,
                "security_event.retention_pruned",
                "security_events",
                None,
                Some(serde_json::json!({
                    "deleted_count": deleted_count,
                    "retention_days": days,
                })),
            )
            .await?;
        }

        Ok(deleted_count)
    })
    .await
}

fn configured_retention_days(value: Option<&str>) -> i32 {
    value
        .and_then(|value| value.parse::<i32>().ok())
        .filter(|value| matches!(value, 30 | 90 | 180 | 365))
        .unwrap_or(DEFAULT_RETENTION_DAYS)
}

#[cfg(test)]
mod tests {
    #[test]
    fn retention_cleanup_uses_only_supported_periods_and_a_safe_default() {
        for value in ["30", "90", "180", "365"] {
            assert_eq!(
                super::configured_retention_days(Some(value)),
                value.parse::<i32>().unwrap()
            );
        }
        assert_eq!(super::configured_retention_days(Some("0")), 90);
        assert_eq!(super::configured_retention_days(Some("3650")), 90);
        assert_eq!(super::configured_retention_days(Some("invalid")), 90);
        assert_eq!(super::configured_retention_days(None), 90);
    }
}
