use app::models::User;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn user_can_update_their_own_profile_and_audit_the_change(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    app.post("/profile")
        .form([("name", "Updated Profile"), ("email", "updated.profile@example.test")])
        .acting_as(&analyst)
        .await
        .assert_redirect();

    app.assert_database_has(
        "users",
        [
            ("id", analyst.id.to_string()),
            ("name", "Updated Profile".to_owned()),
            ("email", "updated.profile@example.test".to_owned()),
        ],
    )
    .await;
    app.assert_database_has(
        "audit_logs",
        [("action", "user.profile_updated"), ("target_type", "user")],
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn user_can_change_password_after_confirming_the_current_password(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst",
        password: "password"
    })
    .await?;

    app.post("/profile/password")
        .form([
            ("current_password", "password"),
            ("password", "a-new-secure-password"),
            ("password_confirmation", "a-new-secure-password"),
        ])
        .acting_as(&analyst)
        .await
        .assert_redirect();

    app.assert_database_has(
        "audit_logs",
        [("action", "user.password_changed"), ("target_type", "user")],
    )
    .await;

    Ok(())
}
