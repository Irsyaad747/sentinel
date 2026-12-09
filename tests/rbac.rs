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

#[laravel::test]
async fn rbac_analyst_receives_expected_action_permissions(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    app.get("/")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .component("Sentinel/Overview")
        .equals("auth.permissions.viewDashboard", true)
        .equals("auth.permissions.manageRules", false)
        .equals("auth.permissions.manageSources", false)
        .equals("auth.permissions.triageAlerts", true)
        .equals("auth.permissions.investigateIncidents", true)
        .equals("auth.permissions.manageUsers", false)
        .equals("auth.permissions.manageSettings", false);

    Ok(())
}

#[laravel::test]
async fn rbac_admin_receives_all_action_permissions(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;

    app.get("/")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .component("Sentinel/Overview")
        .equals("auth.permissions.manageRules", true)
        .equals("auth.permissions.manageSources", true)
        .equals("auth.permissions.triageAlerts", true)
        .equals("auth.permissions.investigateIncidents", true)
        .equals("auth.permissions.manageUsers", true)
        .equals("auth.permissions.manageSettings", true);

    Ok(())
}

#[laravel::test]
async fn rbac_analyst_cannot_create_sources(app: Application) -> laravel::Result<()> {
    let analyst = create!(User::factory() {
        role: "security_analyst"
    })
    .await?;

    app.post("/sources")
        .form([
            ("name", "Test Server"),
            ("source_type", "Linux Server"),
            ("environment", "Development"),
            ("ip_address", "192.0.2.10"),
        ])
        .acting_as(&analyst)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn rbac_admin_can_create_sources(app: Application) -> laravel::Result<()> {
    let admin = create!(User::factory() {
        role: "admin"
    })
    .await?;

    app.post("/sources")
        .form([
            ("name", "Sentinel Test Server"),
            ("source_type", "Linux Server"),
            ("environment", "Development"),
            ("ip_address", "192.0.2.10"),
        ])
        .acting_as(&admin)
        .await
        .assert_redirect_to("/sources");

    app.assert_database_has(
        "sources",
        json!({
            "created_by": admin.id,
            "name": "Sentinel Test Server",
            "source_type": "Linux Server",
            "environment": "Development",
            "ip_address": "192.0.2.10"
        }),
    )
    .await;

    app.assert_database_count("source_tokens", 1).await;
    app.get("/sources")
        .acting_as(&admin)
        .await
        .assert_inertia()
        .component("Sentinel/Sources")
        .has("sources")
        .equals("sources.0.name", "Sentinel Test Server")
        .equals("sources.0.tokenStatus", "Active");

    Ok(())
}
