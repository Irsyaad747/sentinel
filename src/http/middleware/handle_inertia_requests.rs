
use laravel::http::Request;
use laravel::inertia::{self, Props, props};
use serde_json::json;

use crate::models::User;
use crate::policies::SentinelPolicy;

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;

        let auth = json!({
            "user": user.map(|user| {
                json!({
                    "id": user.id,
                    "name": user.name,
                    "email": user.email,
                    "role": user.role,
                    "isActive": user.is_active,
                })
            }),
            "permissions": {
                "viewDashboard": request.can(SentinelPolicy::view_dashboard, ()).await?,
                "viewEvents": request.can(SentinelPolicy::view_events, ()).await?,
                "viewRules": request.can(SentinelPolicy::view_rules, ()).await?,
                "manageRules": request.can(SentinelPolicy::manage_rules, ()).await?,
                "viewAlerts": request.can(SentinelPolicy::view_alerts, ()).await?,
                "triageAlerts": request.can(SentinelPolicy::triage_alerts, ()).await?,
                "viewIncidents": request.can(SentinelPolicy::view_incidents, ()).await?,
                "investigateIncidents": request.can(SentinelPolicy::investigate_incidents, ()).await?,
                "viewSources": request.can(SentinelPolicy::view_sources, ()).await?,
                "manageSources": request.can(SentinelPolicy::manage_sources, ()).await?,
                "viewAuditLogs": request.can(SentinelPolicy::view_audit_logs, ()).await?,
                "manageUsers": request.can(SentinelPolicy::manage_users, ()).await?,
                "manageSettings": request.can(SentinelPolicy::manage_settings, ()).await?,
            }
        });

        Ok(props! {
            name => laravel::config().app.name.clone(),
            status => request.session().ok()
                .and_then(|session| session.get::<String>("status")),
            auth => auth,
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
