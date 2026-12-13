use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn create_event_fixtures(user: &User) -> laravel::Result<i64> {
    let created_by = user.id as i64;
    let source_id: i64 = db::query!(
        "INSERT INTO sources (
            created_by, name, source_type, environment, ip_address, is_active,
            total_events, created_at, updated_at
        )
        VALUES (
            {created_by}, 'Explorer source', 'Linux Server', 'Development',
            '192.0.2.60', TRUE, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Source insert returned no ID")))?;

    let event_id: i64 = db::query!(
        "INSERT INTO security_events (
            source_id, event_id, event_type, severity, message, payload, received_at
        )
        VALUES (
            {source_id}, 'explorer-failed-login', 'authentication.login_failed',
            'High', 'Synthetic failed login from explorer test',
            json_build_object('actor', 'test-actor', 'source_ip', '192.0.2.61', 'outcome', 'blocked'),
            CURRENT_TIMESTAMP
        )
        RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Event insert returned no ID")))?;

    db::query!(
        "INSERT INTO security_events (
            source_id, event_id, event_type, severity, message, received_at
        )
        VALUES (
            {source_id}, 'explorer-heartbeat', 'system.heartbeat',
            'Informational', 'Synthetic heartbeat from explorer test', CURRENT_TIMESTAMP - INTERVAL '1 hour'
        )"
    )
    .insert()
    .await?;

    Ok(event_id)
}

#[laravel::test]
async fn event_explorer_lists_filters_and_opens_persisted_events(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let event_id = create_event_fixtures(&analyst).await?;

    app.get("/events")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .component("Sentinel/Events")
        .equals("pagination.total", 2)
        .equals("events.0.id", "explorer-failed-login");

    app.get("/events?severity=Critical")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .equals("pagination.total", 0);

    app.get(&format!("/events?event={event_id}"))
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .equals("selectedEvent.id", "explorer-failed-login")
        .equals("selectedEvent.actor", "test-actor");

    Ok(())
}
