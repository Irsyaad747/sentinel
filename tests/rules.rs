use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn repeated_failed_login_rule_id() -> laravel::Result<i64> {
    let row = db::query!("SELECT id FROM detection_rules WHERE rule_type = 'failed_login_threshold'")
        .select_one()
        .await?;

    row.ok_or_else(|| laravel::Error::from(std::io::Error::other("Seeded detection rule is missing")))?
        .try_get("id")
}

#[laravel::test]
async fn admin_can_disable_a_seeded_detection_rule(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;
    let rule_id = repeated_failed_login_rule_id().await?;

    app.post(&format!("/rules/{rule_id}/activation"))
        .json(serde_json::json!({ "is_enabled": false }))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/rules");

    app.assert_database_has(
        "detection_rules",
        serde_json::json!({
            "id": rule_id,
            "is_enabled": false,
        }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn analyst_cannot_change_detection_rule_activation(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let rule_id = repeated_failed_login_rule_id().await?;

    app.post(&format!("/rules/{rule_id}/activation"))
        .json(serde_json::json!({ "is_enabled": false }))
        .acting_as(&analyst)
        .await
        .assert_forbidden();

    app.assert_database_has(
        "detection_rules",
        serde_json::json!({
            "id": rule_id,
            "is_enabled": true,
        }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn rules_page_renders_persisted_seeded_rules(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    app.get("/rules")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .component("Sentinel/Rules")
        .has("rules")
        .equals("rules.0.name", "Critical Security Event");

    Ok(())
}
