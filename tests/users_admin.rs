use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn administrator_can_create_an_account_and_audit_the_action(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;

    app.post("/settings/users")
        .form([
            ("name", "New Analyst"),
            ("email", "new.analyst@example.test"),
            ("role", "security_analyst"),
            ("password", "a-long-temporary-password"),
            ("password_confirmation", "a-long-temporary-password"),
        ])
        .acting_as(&admin)
        .await
        .assert_redirect_to("/settings");

    app.assert_database_has(
        "users",
        [("email", "new.analyst@example.test"), ("role", "security_analyst")],
    )
    .await;
    app.assert_database_has("audit_logs", [("action", "user.created"), ("target_type", "user")])
        .await;

    Ok(())
}

#[laravel::test]
async fn analyst_cannot_create_an_account(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    app.post("/settings/users")
        .form([
            ("name", "Unauthorized"),
            ("email", "unauthorized@example.test"),
            ("role", "admin"),
            ("password", "a-long-temporary-password"),
            ("password_confirmation", "a-long-temporary-password"),
        ])
        .acting_as(&analyst)
        .await
        .assert_forbidden();

    app.assert_database_missing("users", [("email", "unauthorized@example.test")])
        .await;

    Ok(())
}

#[laravel::test]
async fn account_creation_rejects_unsupported_roles(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;

    app.post("/settings/users")
        .form([
            ("name", "Unsupported Role"),
            ("email", "unsupported@example.test"),
            ("role", "superuser"),
            ("password", "a-long-temporary-password"),
            ("password_confirmation", "a-long-temporary-password"),
        ])
        .acting_as(&admin)
        .await
        .assert_redirect();

    app.assert_database_missing("users", [("email", "unsupported@example.test")])
        .await;

    Ok(())
}

#[laravel::test]
async fn administrator_can_update_an_account_and_audit_the_change(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;
    let target = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let path = format!("/settings/users/{}", target.id);

    app.post(&path)
        .form([
            ("name", "Updated Analyst"),
            ("email", "updated.analyst@example.test"),
            ("role", "security_analyst"),
            ("is_active", "false"),
        ])
        .acting_as(&admin)
        .await
        .assert_redirect_to("/settings");

    app.assert_database_has(
        "users",
        [
            ("id", target.id.to_string()),
            ("email", "updated.analyst@example.test".to_owned()),
            ("name", "Updated Analyst".to_owned()),
        ],
    )
    .await;
    app.assert_database_has("audit_logs", [("action", "user.updated"), ("target_type", "user")])
        .await;

    Ok(())
}

#[laravel::test]
async fn administrator_cannot_remove_their_own_access(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;
    let path = format!("/settings/users/{}", admin.id);

    app.post(&path)
        .form([
            ("name", admin.name.as_str()),
            ("email", admin.email.as_str()),
            ("role", "security_analyst"),
            ("is_active", "true"),
        ])
        .acting_as(&admin)
        .await
        .assert_redirect();

    app.assert_database_has("users", [("id", admin.id.to_string()), ("role", "admin".to_owned())])
        .await;

    Ok(())
}

#[laravel::test]
async fn administrator_can_reset_another_users_password_without_auditing_the_secret(
    app: Application,
) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;
    let target = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;
    let path = format!("/settings/users/{}/password", target.id);

    app.post(&path)
        .form([
            ("password", "a-new-secure-password"),
            ("password_confirmation", "a-new-secure-password"),
        ])
        .acting_as(&admin)
        .await
        .assert_redirect_to("/settings");

    app.assert_database_has(
        "audit_logs",
        [("action", "user.password_reset_by_admin"), ("target_type", "user")],
    )
    .await;
    let target_id = target.id as i64;
    let audit = db::query!(
        "SELECT metadata::text AS metadata FROM audit_logs
         WHERE action = 'user.password_reset_by_admin' AND target_id = {target_id}
         ORDER BY id DESC LIMIT 1"
    )
    .select_one()
    .await?
    .expect("password reset audit entry should exist");
    let metadata: Option<String> = audit.try_get("metadata")?;
    assert!(metadata.is_none());

    Ok(())
}
