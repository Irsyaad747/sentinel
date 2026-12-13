use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn administrator_can_persist_workspace_settings_and_audit_them(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;

    app.post("/settings/general")
        .form([("workspace_name", "Sentinel Operations"), ("timezone", "Europe/London")])
        .acting_as(&admin)
        .await
        .assert_redirect_to("/settings");

    let row = db::query!("SELECT setting_value FROM application_settings WHERE setting_key = 'workspace.name'")
        .select_one()
        .await?
        .expect("workspace setting should be saved");
    let name: serde_json::Value = row.try_get("setting_value")?;
    assert_eq!(name, "Sentinel Operations");

    app.assert_database_has(
        "audit_logs",
        [
            ("action", "settings.workspace_updated"),
            ("target_type", "application_settings"),
        ],
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn administrator_can_save_retention_preference(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;

    app.post("/settings/retention")
        .form([("retention_days", "180")])
        .acting_as(&admin)
        .await
        .assert_redirect_to("/settings");

    let row = db::query!("SELECT setting_value FROM application_settings WHERE setting_key = 'events.retention_days'")
        .select_one()
        .await?
        .expect("retention setting should be saved");
    let retention: serde_json::Value = row.try_get("setting_value")?;
    assert_eq!(retention, 180);

    Ok(())
}

#[laravel::test]
async fn analyst_cannot_change_application_settings(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    app.post("/settings/retention")
        .form([("retention_days", "30")])
        .acting_as(&analyst)
        .await
        .assert_forbidden();

    Ok(())
}
