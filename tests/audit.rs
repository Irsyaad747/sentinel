use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn audit_page_reads_persisted_records_and_context(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let actor_id = analyst.id as i64;
    let metadata = r#"{"is_enabled":false}"#;

    db::query!(
        "INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata, created_at)
         VALUES ({actor_id}, 'detection_rule.activation_changed', 'detection_rule', 42,
            CAST({metadata} AS JSON), CURRENT_TIMESTAMP)"
    )
    .insert()
    .await?;

    app.get("/audit")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .component("Sentinel/Audit")
        .equals("entries.0.actor", &analyst.name)
        .equals("entries.0.action", "detection_rule.activation_changed")
        .equals("entries.0.resource", "detection_rule #42")
        .equals("entries.0.metadata.is_enabled", false);

    Ok(())
}
