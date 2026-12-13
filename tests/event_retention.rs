use app::actions::event_retention::prune_expired_events;
use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn retention_prunes_only_old_unreferenced_events_and_preserves_audit(app: Application) -> laravel::Result<()> {
    let owner = create!(User::factory() {
        role: "admin"
    })
    .await?;
    let created_by = owner.id as i64;
    let source_id: i64 = db::query!(
        "INSERT INTO sources (
            created_by, name, source_type, environment, ip_address, is_active,
            total_events, created_at, updated_at
        )
        VALUES (
            {created_by}, 'Retention test source', 'Linux Server', 'Development',
            '192.0.2.70', TRUE, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Source insert returned no ID")))?;

    let old_event_ids = db::query!(
        "INSERT INTO security_events (
            source_id, event_id, event_type, severity, message, received_at
        )
        VALUES
            ({source_id}, 'retention-unlinked', 'system.test', 'Low', 'Old unlinked test event',
                CURRENT_TIMESTAMP - INTERVAL '60 days'),
            ({source_id}, 'retention-linked', 'system.test', 'Critical', 'Old alert-linked test event',
                CURRENT_TIMESTAMP - INTERVAL '60 days')
        RETURNING id, event_id"
    )
    .select()
    .await?;
    let mut unlinked_id = None;
    let mut linked_id = None;
    for row in old_event_ids {
        let id: i64 = row.try_get("id")?;
        match row.try_get::<String>("event_id")?.as_str() {
            "retention-unlinked" => unlinked_id = Some(id),
            "retention-linked" => linked_id = Some(id),
            _ => {}
        }
    }
    let unlinked_id = unlinked_id
        .ok_or_else(|| laravel::Error::from(std::io::Error::other("Unlinked event insert returned no ID")))?;
    let linked_id =
        linked_id.ok_or_else(|| laravel::Error::from(std::io::Error::other("Linked event insert returned no ID")))?;

    let rule = db::query!("SELECT id FROM detection_rules WHERE rule_type = 'critical_event'")
        .select_one()
        .await?
        .ok_or_else(|| laravel::Error::from(std::io::Error::other("Seeded rule is missing")))?;
    let rule_id: i64 = rule.try_get("id")?;
    let fingerprint = format!("{linked_id:064x}");
    let alert_id: i64 = db::query!(
        "INSERT INTO alerts (
            detection_rule_id, source_id, first_event_id, last_event_id, fingerprint,
            title, description, severity, status, occurrence_count, first_seen_at,
            last_seen_at, created_at, updated_at
        )
        VALUES (
            {rule_id}, {source_id}, {linked_id}, {linked_id}, {fingerprint},
            'Retention protection test', 'Must preserve linked telemetry',
            'Critical', 'New', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Alert insert returned no ID")))?;
    db::query!(
        "INSERT INTO alert_events (alert_id, security_event_id, created_at)
         VALUES ({alert_id}, {linked_id}, CURRENT_TIMESTAMP)"
    )
    .insert()
    .await?;

    db::query!(
        "INSERT INTO application_settings (
            setting_key, setting_value, updated_by, created_at, updated_at
        )
        VALUES (
            'events.retention_days', '30'::json, {created_by},
            CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        ON CONFLICT (setting_key) DO UPDATE SET
            setting_value = EXCLUDED.setting_value,
            updated_by = EXCLUDED.updated_by,
            updated_at = CURRENT_TIMESTAMP"
    )
    .insert()
    .await?;

    assert_eq!(prune_expired_events().await?, 1);
    app.assert_database_missing("security_events", json!({ "id": unlinked_id }))
        .await;
    app.assert_database_has("security_events", json!({ "id": linked_id }))
        .await;
    app.assert_database_has(
        "audit_logs",
        json!({ "action": "security_event.retention_pruned", "actor_id": null }),
    )
    .await;

    Ok(())
}
