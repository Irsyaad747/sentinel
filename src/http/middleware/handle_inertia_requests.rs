use laravel::http::Request;
use laravel::db;
use laravel::inertia::{self, Props, props};
use serde_json::json;

use crate::models::User;
use crate::policies::SentinelPolicy;

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let user: Option<User> = request.user().await?;
        let settings = db::query!(
            "SELECT setting_key, setting_value
             FROM application_settings
             WHERE setting_key IN ('workspace.name', 'workspace.timezone')"
        )
        .select()
        .await?;
        let mut workspace_name = "Sentinel".to_owned();
        let mut timezone = "UTC".to_owned();
        for setting in settings {
            let key: String = setting.try_get("setting_key")?;
            let value: serde_json::Value = setting.try_get("setting_value")?;
            match key.as_str() {
                "workspace.name" => {
                    if let Some(value) = value.as_str() {
                        workspace_name = value.to_owned();
                    }
                }
                "workspace.timezone" => {
                    if let Some(value) = value.as_str() {
                        timezone = value.to_owned();
                    }
                }
                _ => {}
            }
        }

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
            "workspace" => json!({
                "name": workspace_name,
                "timezone": timezone,
            }),
            status => request.session().ok()
                .and_then(|session| session.get::<String>("status")),
            auth => auth,
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
