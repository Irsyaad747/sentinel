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
        route.get("/events/{event}", sentinel::show_event);
        route.get("/rules", sentinel::rules);
        route.get("/alerts", sentinel::alerts);
        route.get("/incidents", sentinel::incidents);

        // Security Sources
        route.get("/sources", sentinel::sources);
        route.post("/sources", sentinel::create_source);

        // Source Token Management
        route.post("/sources/{source}/tokens", source_tokens::store);

        route.delete("/sources/{source}/tokens", source_tokens::destroy);

        // Audit Logs
        route.get("/audit", sentinel::audit);

        // Administration
        route.get("/settings", sentinel::settings);

        // Logout
        route.post("/logout", auth::logout);
    });

    // Fallback
    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
