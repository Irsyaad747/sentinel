use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

use crate::http::handlers::{auth, welcome};

pub fn routes(route: &mut Router) {
    // Guest-only routes
    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", auth::show_login);
        route.post("/login", auth::login);
    });

    // Authenticated routes
    route.middleware(Authenticate).group(|route| {
        route.get("/", welcome::show);
        route.post("/logout", auth::logout);
    });

    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}