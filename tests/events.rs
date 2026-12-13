use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn event_explorer_filters_stored_events_and_returns_pagination_props(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let owner_id = analyst.id as i64;
    let source_id: i64 = db::query!(
        "INSERT INTO sources (
            created_by, name, source_type, environment, ip_address, is_active, total_events
        ) VALUES (
            {owner_id}, 'Event Explorer Test Source', 'Linux Server',
            'Development', '192.0.2.20', TRUE, 2
        )
        RETURNING id"
    )
    .select_one()
    .await?
    .expect("inserted source should be returned")
    .try_get("id")?;
    let payload = r#"{"actor":"demo"}"#;

    db::query!(
        "INSERT INTO security_events (
            source_id, event_id, event_type, severity, message, payload, received_at
        ) VALUES
            ({source_id}, 'explorer-match', 'authentication.failed', 'High',
             'Failed login from test fixture', CAST({payload} AS JSON), CURRENT_TIMESTAMP),
            ({source_id}, 'explorer-other', 'system.started', 'Low',
             'System started normally', NULL, CURRENT_TIMESTAMP)"
    )
    .update()
    .await?;

    app.get("/events?severity=High&q=failed")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .component("Sentinel/Events")
        .has("events")
        .has("sources")
        .has("event_types")
        .has_count("events.data", 1)
        .equals("events.data.0.event_id", "explorer-match")
        .equals("events.data.0.source_id", source_id);

    let external_id = "explorer-match";
    let event_id: i64 =
        db::query!("SELECT id FROM security_events WHERE source_id = {source_id} AND event_id = {external_id}")
            .select_one()
            .await?
            .expect("inserted event should exist")
            .try_get("id")?;

    app.get(&format!("/events/{event_id}"))
        .acting_as(&analyst)
        .await
        .assert_ok()
        .assert_json(json!({
            "event_id": external_id,
            "payload": { "actor": "demo" }
        }));

    Ok(())
}
