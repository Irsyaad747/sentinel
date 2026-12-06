
use laravel::auth::policy;

use crate::models::User;

pub struct SentinelPolicy;

#[policy]
impl SentinelPolicy {
    /// Deny every ability to inactive accounts.
    /// Administrators bypass individual ability checks.
    fn before(user: &User) -> Option<bool> {
        if !user.is_active {
            Some(false)
        } else if user.role == "admin" {
            Some(true)
        } else {
            None
        }
    }

    // Dashboard
    pub fn view_dashboard(user: &User) -> bool {
        user.role == "security_analyst"
    }

    // Security Events
    pub fn view_events(user: &User) -> bool {
        user.role == "security_analyst"
    }

    // Detection Rules
    pub fn view_rules(user: &User) -> bool {
        user.role == "security_analyst"
    }

    pub fn manage_rules(user: &User) -> bool {
        user.role == "admin"
    }

    // Alerts
    pub fn view_alerts(user: &User) -> bool {
        user.role == "security_analyst"
    }

    pub fn triage_alerts(user: &User) -> bool {
        user.role == "security_analyst"
    }

    // Incidents
    pub fn view_incidents(user: &User) -> bool {
        user.role == "security_analyst"
    }

    pub fn investigate_incidents(user: &User) -> bool {
        user.role == "security_analyst"
    }

    // Sources
    pub fn view_sources(user: &User) -> bool {
        user.role == "security_analyst"
    }

    pub fn manage_sources(user: &User) -> bool {
        user.role == "admin"
    }

    // Audit Logs
    pub fn view_audit_logs(user: &User) -> bool {
        user.role == "security_analyst"
    }

    // Administration
    pub fn manage_users(user: &User) -> bool {
        user.role == "admin"
    }

    pub fn manage_settings(user: &User) -> bool {
        user.role == "admin"
    }
}
