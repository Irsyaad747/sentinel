use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

struct AlertFixture {
    alert_id: i64,
}

async fn create_alert_fixture(owner: &User) -> laravel::Result<AlertFixture> {
    let rule = db::query!("SELECT id FROM detection_rules WHERE rule_type = 'critical_event'")
        .select_one()
        .await?
        .ok_or_else(|| laravel::Error::from(std::io::Error::other("Seeded critical rule is missing")))?;
    let rule_id: i64 = rule.try_get("id")?;
    let created_by = owner.id as i64;
    let source_id: i64 = db::query!(
        "INSERT INTO sources (
            created_by, name, source_type, environment, ip_address,
            is_active, total_events, created_at, updated_at
        )
        VALUES (
            {created_by}, 'Alert test source', 'Linux Server', 'Development',
            '192.0.2.10', TRUE, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Source insert returned no ID")))?;
    let event_id: i64 = db::query!(
        "INSERT INTO security_events (
            source_id, event_id, event_type, severity, message, received_at
        )
        VALUES (
            {source_id}, 'alert-test-event', 'system.test', 'Critical',
            'Synthetic alert test event', CURRENT_TIMESTAMP
        )
        RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Event insert returned no ID")))?;
    let fingerprint = format!("{event_id:064x}");
    let alert_id: i64 = db::query!(
        "INSERT INTO alerts (
            detection_rule_id, source_id, first_event_id, last_event_id,
            fingerprint, title, description, severity, status, occurrence_count,
            first_seen_at, last_seen_at, created_at, updated_at
        )
        VALUES (
            {rule_id}, {source_id}, {event_id}, {event_id},
            {fingerprint}, 'Synthetic critical alert', 'Alert lifecycle test',
            'Critical', 'New', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )
        RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Alert insert returned no ID")))?;

    Ok(AlertFixture { alert_id })
}

async fn alert_state(alert_id: i64) -> laravel::Result<(String, Option<i64>, bool, bool)> {
    let row = db::query!(
        "SELECT status, assigned_to,
                acknowledged_at IS NOT NULL AS acknowledged,
                resolved_at IS NOT NULL AS resolved
         FROM alerts WHERE id = {alert_id}"
    )
    .select_one()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Test alert was not found")))?;

    Ok((
        row.try_get("status")?,
        row.try_get("assigned_to")?,
        row.try_get("acknowledged")?,
        row.try_get("resolved")?,
    ))
}

#[laravel::test]
async fn alerts_page_renders_database_alerts_and_related_records(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let fixture = create_alert_fixture(&analyst).await?;

    app.get("/alerts")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .component("Sentinel/Alerts")
        .equals("alerts.0.title", "Synthetic critical alert")
        .equals("alerts.0.status", "New")
        .equals("alerts.0.relatedEventId", "alert-test-event")
        .equals("alerts.0.databaseId", fixture.alert_id);

    Ok(())
}

#[laravel::test]
async fn analyst_can_acknowledge_and_resolve_an_alert(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let fixture = create_alert_fixture(&analyst).await?;

    app.post(&format!("/alerts/{}/acknowledgements", fixture.alert_id))
        .acting_as(&analyst)
        .await
        .assert_redirect_to("/alerts");

    assert_eq!(alert_state(fixture.alert_id).await?.0, "Acknowledged");
    assert!(alert_state(fixture.alert_id).await?.2);

    app.post(&format!("/alerts/{}/resolutions", fixture.alert_id))
        .acting_as(&analyst)
        .await
        .assert_redirect_to("/alerts");

    let (status, _, _, resolved) = alert_state(fixture.alert_id).await?;
    assert_eq!(status, "Resolved");
    assert!(resolved);

    Ok(())
}

#[laravel::test]
async fn analyst_can_assign_alert_to_an_active_analyst(app: Application) -> laravel::Result<()> {
    let actor = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let assignee = create!(User::factory() {
        role: "security_analyst",
        is_active: true,
    })
    .await?;
    let fixture = create_alert_fixture(&actor).await?;

    app.post(&format!("/alerts/{}/assignments", fixture.alert_id))
        .json(serde_json::json!({ "assigned_to": assignee.id }))
        .acting_as(&actor)
        .await
        .assert_redirect_to("/alerts");

    let (status, assigned_to, acknowledged, _) = alert_state(fixture.alert_id).await?;
    assert_eq!(status, "Assigned");
    assert_eq!(assigned_to, Some(assignee.id as i64));
    assert!(acknowledged);

    Ok(())
}

#[laravel::test]
async fn analyst_cannot_assign_alert_to_an_administrator(app: Application) -> laravel::Result<()> {
    let actor = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let admin = create!(User::factory() {
        role: "admin",
    })
    .await?;
    let fixture = create_alert_fixture(&actor).await?;

    app.post(&format!("/alerts/{}/assignments", fixture.alert_id))
        .json(serde_json::json!({ "assigned_to": admin.id }))
        .acting_as(&actor)
        .await
        .assert_unprocessable();

    let (status, assigned_to, _, _) = alert_state(fixture.alert_id).await?;
    assert_eq!(status, "New");
    assert_eq!(assigned_to, None);

    Ok(())
}

#[laravel::test]
async fn resolved_alert_cannot_be_reassigned(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let fixture = create_alert_fixture(&analyst).await?;

    db::query!("UPDATE alerts SET status = 'Resolved', resolved_at = CURRENT_TIMESTAMP WHERE id = {fixture.alert_id}")
        .update()
        .await?;

    app.post(&format!("/alerts/{}/assignments", fixture.alert_id))
        .json(serde_json::json!({ "assigned_to": null }))
        .acting_as(&analyst)
        .await
        .assert_redirect_to("/alerts");

    let (status, assigned_to, _, resolved) = alert_state(fixture.alert_id).await?;
    assert_eq!(status, "Resolved");
    assert_eq!(assigned_to, None);
    assert!(resolved);

    Ok(())
}
