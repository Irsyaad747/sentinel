use std::net::Ipv4Addr;

use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::actions::source_tokens::generate_source_token;
use crate::models::{Source, User};
use crate::policies::SentinelPolicy;

// =========================================================
// SECURITY EVENTS
// =========================================================

pub async fn events(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_events, ()).await?;

    Ok(inertia::render("Sentinel/Events", props! {}))
}

// =========================================================
// DETECTION RULES
// =========================================================

pub async fn rules(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_rules, ()).await?;

    Ok(inertia::render("Sentinel/Rules", props! {}))
}

// =========================================================
// ALERTS
// =========================================================

pub async fn alerts(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_alerts, ()).await?;

    Ok(inertia::render("Sentinel/Alerts", props! {}))
}

// =========================================================
// INCIDENTS
// =========================================================

pub async fn incidents(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_incidents, ()).await?;

    Ok(inertia::render("Sentinel/Incidents", props! {}))
}

// =========================================================
// SECURITY SOURCES
// =========================================================

pub async fn sources(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_sources, ()).await?;

    Ok(inertia::render("Sentinel/Sources", props! {}))
}

// =========================================================
// AUDIT LOGS
// =========================================================

pub async fn audit(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_audit_logs, ()).await?;

    Ok(inertia::render("Sentinel/Audit", props! {}))
}

// =========================================================
// SETTINGS
// =========================================================

pub async fn settings(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::manage_settings, ()).await?;

    Ok(inertia::render("Sentinel/Settings", props! {}))
}

// =========================================================
// CREATE SOURCE INPUT
// =========================================================

#[laravel::input(fills = Source)]
#[validate(authenticated)]
pub struct CreateSource {
    #[validate(required, max_length(120))]
    pub name: String,

    #[validate(required, max_length(60))]
    pub source_type: String,

    #[validate(required, max_length(20))]
    pub environment: String,

    #[validate(required, max_length(15))]
    pub ip_address: String,
}

// =========================================================
// CREATE SOURCE + TOKEN
// =========================================================

pub async fn create_source(
    Authenticated(user): Authenticated<User>,
    Valid(form): Valid<CreateSource>,
) -> laravel::Result<Redirect> {
    // -----------------------------------------------------
    // 1. Authorization
    // -----------------------------------------------------

    user.authorize(SentinelPolicy::manage_sources, ()).await?;

    // -----------------------------------------------------
    // 2. Normalize input
    // -----------------------------------------------------

    let name = form.name.trim().to_owned();
    let source_type = form.source_type.trim().to_owned();
    let environment = form.environment.trim().to_owned();
    let ip_address = form.ip_address.trim().to_owned();

    if name.is_empty() {
        invalid!(name => "Source name cannot be empty.");
    }

    // -----------------------------------------------------
    // 3. Validate source type
    // -----------------------------------------------------

    if !matches!(
        source_type.as_str(),
        "Linux Server" | "Windows Server" | "Web Application" | "API Service" | "Other Authorized System"
    ) {
        invalid!(source_type => "Invalid source type.");
    }

    // -----------------------------------------------------
    // 4. Validate environment
    // -----------------------------------------------------

    if !matches!(environment.as_str(), "Production" | "Staging" | "Development") {
        invalid!(environment => "Invalid environment.");
    }

    // -----------------------------------------------------
    // 5. Validate documentation IPv4
    // -----------------------------------------------------

    let ip = match ip_address.parse::<Ipv4Addr>() {
        Ok(ip) => ip,
        Err(_) => {
            invalid!(ip_address => "Enter a valid IPv4 address.");
        }
    };

    let octets = ip.octets();

    let is_documentation_ip = (octets[0] == 192 && octets[1] == 0 && octets[2] == 2)
        || (octets[0] == 198 && octets[1] == 51 && octets[2] == 100)
        || (octets[0] == 203 && octets[1] == 0 && octets[2] == 113);

    if !is_documentation_ip {
        invalid!(
            ip_address => "Only documentation IPv4 addresses are accepted in this demo."
        );
    }

    // -----------------------------------------------------
    // 6. Generate secure token
    // -----------------------------------------------------

    let generated = generate_source_token()?;

    let token_id = &generated.token_id;
    let token_hash = &generated.token_hash;

    // PostgreSQL BIGINT uses signed i64.
    // User IDs originate from PostgreSQL BIGSERIAL.
    let created_by = user.id as i64;

    // -----------------------------------------------------
    // 7. Save source and token atomically
    // -----------------------------------------------------

    db::transaction(async |tx| {
        // Create source and retrieve its ID.
        let source_id: i64 = db::query!(
            tx,
            "INSERT INTO sources (
                created_by,
                name,
                source_type,
                environment,
                ip_address,
                is_active,
                total_events,
                created_at,
                updated_at
            )
            VALUES (
                {created_by},
                {name},
                {source_type},
                {environment},
                {ip_address},
                TRUE,
                0,
                CURRENT_TIMESTAMP,
                CURRENT_TIMESTAMP
            )
            RETURNING id"
        )
        .insert_returning_id()
        .await?
        .expect("Inserted source must return an ID");

        // Store only identifier and SHA-256 hash.
        db::query!(
            tx,
            "INSERT INTO source_tokens (
                source_id,
                created_by,
                token_id,
                token_hash,
                created_at,
                updated_at
            )
            VALUES (
                {source_id},
                {created_by},
                {token_id},
                {token_hash},
                CURRENT_TIMESTAMP,
                CURRENT_TIMESTAMP
            )"
        )
        .insert()
        .await?;

        Ok(())
    })
    .await?;

    // -----------------------------------------------------
    // 8. Flash plaintext token for one-time display
    // -----------------------------------------------------

    inertia::flash("source_token", &generated.plaintext)?;

    inertia::flash(
        "source_token_warning",
        "Copy this token now. It will not be shown again.",
    )?;

    inertia::flash("toast", "Security source registered successfully.")?;

    // -----------------------------------------------------
    // 9. Redirect
    // -----------------------------------------------------

    Ok(Redirect::to("/sources"))
}
