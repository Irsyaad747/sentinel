use app::models::User;
use laravel::model::create;
use laravel::testing::prelude::*;

// Security Analyst dapat membuka halaman operasional.
#[laravel::test]
async fn rbac_security_analyst_can_access_operational_pages(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    let routes = ["/", "/events", "/rules", "/alerts", "/incidents", "/sources", "/audit"];

    for route in routes {
        app.get(route).acting_as(&analyst).await.assert_ok();
    }

    Ok(())
}

// Security Analyst tidak dapat membuka halaman Settings.
#[laravel::test]
async fn rbac_security_analyst_cannot_access_admin_settings(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    app.get("/settings").acting_as(&analyst).await.assert_forbidden();

    Ok(())
}

// Administrator dapat membuka seluruh halaman Sentinel.
#[laravel::test]
async fn rbac_admin_can_access_all_pages(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;

    let routes = [
        "/",
        "/events",
        "/rules",
        "/alerts",
        "/incidents",
        "/sources",
        "/audit",
        "/settings",
    ];

    for route in routes {
        app.get(route).acting_as(&admin).await.assert_ok();
    }

    Ok(())
}

// Akun admin yang dinonaktifkan tetap harus ditolak.
#[laravel::test]
async fn rbac_inactive_admin_is_denied_access(app: Application) -> laravel::Result<()> {
    let inactive_admin = create!(User::factory() {
        role: "admin",
        is_active: false
    })
    .await?;

    app.get("/").acting_as(&inactive_admin).await.assert_forbidden();

    Ok(())
}
