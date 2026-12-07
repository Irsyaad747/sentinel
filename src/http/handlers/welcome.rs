use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::models::User;
use crate::policies::SentinelPolicy;

#[laravel::auth::page(home)]
pub async fn show(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_dashboard, ()).await?;

    Ok(inertia::render("Sentinel/Overview", props! {}))
}
