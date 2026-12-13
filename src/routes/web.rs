use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

use crate::http::handlers::{auth, sentinel, source_tokens, welcome};

pub fn routes(route: &mut Router) {
    // Guest-only routes
    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", auth::show_login);
        route.post("/login", auth::login);
    });

    // Authenticated routes
    route.middleware(Authenticate).group(|route| {
        // Overview
        route.get("/", welcome::show);

        // Security Operations Center
        route.get("/events", sentinel::events);
        route.get("/rules", sentinel::rules);
        route.post("/rules/{rule}/activation", sentinel::set_rule_activation);
        route.get("/alerts", sentinel::alerts);
        route.post("/alerts/{alert}/acknowledgements", sentinel::acknowledge_alert);
        route.post("/alerts/{alert}/assignments", sentinel::assign_alert);
        route.post("/alerts/{alert}/resolutions", sentinel::resolve_alert);
        route.get("/incidents", sentinel::incidents);
        route.post("/incidents", sentinel::create_incident);
        route.post("/incidents/{incident}", sentinel::update_incident);
        route.post("/incidents/{incident}/notes", sentinel::add_incident_note);

        // Security Sources
        route.get("/sources", sentinel::sources);
        route.post("/sources", sentinel::create_source);

        // Source Token Management
        route.post("/sources/{source}/tokens", source_tokens::store);

        route.delete("/sources/{source}/tokens", source_tokens::destroy);

        // Audit Logs
        route.get("/audit", sentinel::audit);
        route.get("/profile", sentinel::profile);
        route.post("/profile", sentinel::update_profile);
        route.post("/profile/password", sentinel::update_profile_password);

        // Administration
        route.get("/settings", sentinel::settings);
        route.post("/settings/general", sentinel::update_general_settings);
        route.post("/settings/retention", sentinel::update_retention_settings);
        route.post("/settings/users", sentinel::create_user);
        route.post("/settings/users/{user}", sentinel::update_user);
        route.post("/settings/users/{user}/password", sentinel::reset_user_password);

        // Logout
        route.post("/logout", auth::logout);
    });

    // Fallback
    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
