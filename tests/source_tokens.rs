use app::models::User;
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn register_source(app: &Application, admin: &User, name: &str) -> laravel::Result<i64> {
    app.post("/sources")
        .form([
            ("name", name),
            ("source_type", "Linux Server"),
            ("environment", "Development"),
            ("ip_address", "192.0.2.10"),
        ])
        .acting_as(admin)
        .await
        .assert_redirect_to("/sources");

    let rows = db::query!("SELECT id FROM sources WHERE name = {name} ORDER BY id DESC LIMIT 1")
        .select()
        .await?;

    let source_id: i64 = rows.first().expect("registered source should exist").try_get("id")?;

    Ok(source_id)
}

async fn token_counts(source_id: i64) -> laravel::Result<(i64, i64)> {
    let rows = db::query!(
        "SELECT
            COUNT(*) FILTER (WHERE revoked_at IS NOT NULL) AS revoked_count,
            COUNT(*) FILTER (WHERE revoked_at IS NULL) AS active_count
         FROM source_tokens
         WHERE source_id = {source_id}"
    )
    .select()
    .await?;

    let row = rows.first().expect("aggregate query should return a row");
    let revoked: i64 = row.try_get("revoked_count")?;
    let active: i64 = row.try_get("active_count")?;

    Ok((revoked, active))
}

#[laravel::test]
async fn admin_rotation_revokes_previous_token_and_creates_one_active_token(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;

    let source_id = register_source(&app, &admin, "Rotation Test Source").await?;
    let path = format!("/sources/{source_id}/tokens");

    app.post(&path).acting_as(&admin).await.assert_redirect_to("/sources");

    app.assert_database_count("source_tokens", 2).await;
    assert_eq!(token_counts(source_id).await?, (1, 1));

    app.assert_database_has(
        "sources",
        json!({
            "id": source_id,
            "is_active": true
        }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn analyst_cannot_rotate_source_token(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    let source_id = register_source(&app, &admin, "Analyst Rotation Denial").await?;
    let path = format!("/sources/{source_id}/tokens");

    app.post(&path).acting_as(&analyst).await.assert_forbidden();

    assert_eq!(token_counts(source_id).await?, (0, 1));

    Ok(())
}

#[laravel::test]
async fn admin_revocation_preserves_source_and_revokes_active_token(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;

    let source_id = register_source(&app, &admin, "Revocation Test Source").await?;
    let path = format!("/sources/{source_id}/tokens");

    app.delete(&path).acting_as(&admin).await.assert_redirect_to("/sources");

    assert_eq!(token_counts(source_id).await?, (1, 0));

    app.assert_database_has(
        "sources",
        json!({
            "id": source_id,
            "is_active": true
        }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn analyst_cannot_revoke_source_token(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    let source_id = register_source(&app, &admin, "Analyst Revocation Denial").await?;
    let path = format!("/sources/{source_id}/tokens");

    app.delete(&path).acting_as(&analyst).await.assert_forbidden();

    assert_eq!(token_counts(source_id).await?, (0, 1));

    Ok(())
}
