use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn analyst_can_create_incident_update_it_and_add_a_note(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    app.post("/incidents")
        .json(serde_json::json!({
            "title": "Synthetic investigation",
            "description": "Investigate an authorized test event.",
            "severity": "High",
            "alert_id": null,
        }))
        .acting_as(&analyst)
        .await
        .assert_redirect_to("/incidents");

    let row = db::query!("SELECT id FROM incidents WHERE title = 'Synthetic investigation'")
        .select_one()
        .await?
        .ok_or_else(|| laravel::Error::from(std::io::Error::other("Incident was not created")))?;
    let incident_id: i64 = row.try_get("id")?;

    app.post(&format!("/incidents/{incident_id}"))
        .json(serde_json::json!({
            "status": "Investigating",
            "assigned_to": analyst.id,
        }))
        .acting_as(&analyst)
        .await
        .assert_redirect_to("/incidents");

    app.post(&format!("/incidents/{incident_id}/notes"))
        .json(serde_json::json!({ "note": "Reviewed the synthetic event evidence." }))
        .acting_as(&analyst)
        .await
        .assert_redirect_to("/incidents");

    let state = db::query!(
        "SELECT i.status, i.assigned_to,
            (SELECT count(*) FROM incident_activities a WHERE a.incident_id = i.id) AS activity_count,
            EXISTS(SELECT 1 FROM incident_activities a
                WHERE a.incident_id = i.id AND a.note = 'Reviewed the synthetic event evidence.') AS note_recorded
         FROM incidents i WHERE i.id = {incident_id}"
    )
    .select_one()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Incident state was not found")))?;

    assert_eq!(state.try_get::<String>("status")?, "Investigating");
    assert_eq!(state.try_get::<Option<i64>>("assigned_to")?, Some(analyst.id as i64));
    assert!(state.try_get::<i64>("activity_count")? >= 3);
    assert!(state.try_get::<bool>("note_recorded")?);

    Ok(())
}

#[laravel::test]
async fn inactive_user_cannot_create_incident(app: Application) -> laravel::Result<()> {
    let inactive = create!(User::factory() {
        role: "security_analyst",
        is_active: false,
    })
    .await?;

    app.post("/incidents")
        .json(serde_json::json!({
            "title": "Should be denied",
            "description": "Inactive account test.",
            "severity": "Low",
        }))
        .acting_as(&inactive)
        .await
        .assert_forbidden();

    Ok(())
}
