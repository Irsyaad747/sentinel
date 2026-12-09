use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::ingestion;

pub fn routes(route: &mut Router) {
    // Framework version endpoint
    route.get("/version", async || {
        Json(json!({
            "laravel": laravel::VERSION
        }))
    });

    // Security event ingestion
    route.post("/v1/events", ingestion::store);

    // API fallback
    route.fallback(async || laravel::abort(404));
}
