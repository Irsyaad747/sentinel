use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn create_dashboard_fixtures(user: &User) -> laravel::Result<()> {
    let created_by = user.id as i64;
    let source_id = db::query!(
        "INSERT INTO sources (
            created_by, name, source_type, environment, ip_address, is_active,
            total_events, last_seen_at, created_at, updated_at
        )
        VALUES (
            {created_by}, 'Dashboard test source', 'Linux Server', 'Development',
            '192.0.2.40', TRUE, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Source insert returned no ID")))?;

    db::query!(
        "INSERT INTO security_events (
            source_id, event_id, event_type, severity, message, received_at
        )
        VALUES
            ({source_id}, 'dashboard-current', 'authentication.login_failed', 'Critical',
                'Current synthetic dashboard test event', CURRENT_TIMESTAMP),
            ({source_id}, 'dashboard-old', 'network.connection', 'High',
                'Older synthetic dashboard test event', CURRENT_TIMESTAMP - INTERVAL '10 days')"
    )
    .insert()
    .await?;

    Ok(())
}

#[laravel::test]
async fn dashboard_aggregates_real_events_and_accepts_supported_ranges(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    create_dashboard_fixtures(&analyst).await?;

    app.get("/?range=24h")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .component("Sentinel/Overview")
        .equals("range", "24h")
        .equals("metrics.totalEvents", 1)
        .equals("metrics.criticalEvents", 1)
        .equals("metrics.highEvents", 0)
        .equals("metrics.eventsToday", 1)
        .equals("categoryDistribution.0.name", "Authentication")
        .equals("recentEvents.0.id", "dashboard-current");

    app.get("/?range=invalid")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .component("Sentinel/Overview")
        .equals("range", "24h");

    Ok(())
}
