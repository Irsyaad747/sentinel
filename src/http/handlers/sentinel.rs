use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::models::User;
use crate::policies::SentinelPolicy;

// Security Events
pub async fn events(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_events, ()).await?;

    Ok(inertia::render("Sentinel/Events", props! {}))
}

// Detection Rules
pub async fn rules(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_rules, ()).await?;

    Ok(inertia::render("Sentinel/Rules", props! {}))
}

// Alerts
pub async fn alerts(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_alerts, ()).await?;

    Ok(inertia::render("Sentinel/Alerts", props! {}))
}

// Incidents
pub async fn incidents(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_incidents, ()).await?;

    Ok(inertia::render("Sentinel/Incidents", props! {}))
}

// Sources
pub async fn sources(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_sources, ()).await?;

    Ok(inertia::render("Sentinel/Sources", props! {}))
}

// Audit Logs
pub async fn audit(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_audit_logs, ()).await?;

    Ok(inertia::render("Sentinel/Audit", props! {}))
}

// Settings
pub async fn settings(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::manage_settings, ()).await?;

    Ok(inertia::render("Sentinel/Settings", props! {}))
}
