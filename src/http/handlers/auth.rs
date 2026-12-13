use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, Inertia, Page, props};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::validation::{ValidRequest, invalid};

use crate::actions::audit;
use crate::models::User;

// Login form validation

#[laravel::input]
#[validate(anyone)]
pub struct Login {
    #[transform(lowercase)]
    #[validate(required, email)]
    email: String,

    #[validate(required)]
    password: Password,

    #[serde(default)]
    remember: bool,
}

// Display login page

#[laravel::auth::page(login)]
pub async fn show_login() -> Page {
    inertia::render("Auth/Login", props! {})
}

// Process login

pub async fn login(auth: Auth<User>, form: ValidRequest<Login>) -> laravel::Result<Redirect> {
    let limit = Limit::per_minute(5);

    let key = format!("sentinel:login:{}|{}", form.email.to_lowercase(), form.request().ip());

    rate_limit::check(&key, limit).await??;

    let Some(user) = auth.validate(&form.email, &form.password).await? else {
        rate_limit::hit(&key, limit).await?;

        invalid!(email => "These credentials do not match our records.");
    };

    // Reject inactive accounts using the same generic error.
    if !user.is_active {
        rate_limit::hit(&key, limit).await?;

        invalid!(email => "These credentials do not match our records.");
    }

    auth.login(&user).remember(form.remember).await?;
    audit::record_event(Some(user.id as i64), "auth.login", "user", Some(user.id as i64), None).await?;

    rate_limit::clear(&key).await?;

    Ok(Redirect::to("/"))
}

// Logout

pub async fn logout(
    auth: Auth<User>,
    inertia: Inertia,
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Redirect> {
    audit::record_event(Some(user.id as i64), "auth.logout", "user", Some(user.id as i64), None).await?;
    auth.logout().await?;

    inertia.clear_history();

    Ok(Redirect::to("/login"))
}
