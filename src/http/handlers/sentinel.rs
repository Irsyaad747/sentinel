use std::net::Ipv4Addr;

use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::validation::invalid;
use serde::Serialize;

use crate::actions::source_tokens::generate_source_token;
use crate::models::{Source, User};
use crate::policies::SentinelPolicy;

// =========================================================
// SECURITY EVENTS
// =========================================================

#[derive(Serialize)]
#[laravel::query]
pub struct EventFilters {
    pub q: Option<String>,
    pub severity: Option<String>,
    pub source_id: Option<i64>,
    pub event_type: Option<String>,
    pub from: Option<String>,
    pub to: Option<String>,
    pub sort: Option<String>,
    pub direction: Option<String>,
}

#[derive(db::FromRow, Serialize)]
pub struct EventRow {
    pub id: i64,
    pub source_id: i64,
    pub source_name: String,
    pub event_id: String,
    pub event_type: String,
    pub severity: String,
    pub message: String,
    pub received_at: Timestamp,
}

#[derive(db::FromRow, Serialize)]
pub struct EventDetail {
    pub id: i64,
    pub source_id: i64,
    pub source_name: String,
    pub event_id: String,
    pub event_type: String,
    pub severity: String,
    pub message: String,
    pub payload: Option<serde_json::Value>,
    pub received_at: Timestamp,
}

#[derive(db::FromRow, Serialize)]
pub struct EventSourceOption {
    pub id: i64,
    pub name: String,
}

pub async fn events(user: Authenticated<User>, Query(mut filters): Query<EventFilters>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_events, ()).await?;

    if let Some(severity) = filters.severity.as_deref() {
        if !matches!(severity, "Critical" | "High" | "Medium" | "Low" | "Informational") {
            filters.severity = None;
        }
    }

    filters.q = filters
        .q
        .map(|value| value.trim().chars().take(120).collect())
        .filter(|value: &String| !value.is_empty());
    filters.event_type = filters
        .event_type
        .map(|value| value.trim().chars().take(120).collect())
        .filter(|value: &String| !value.is_empty());

    // Only accept ISO calendar dates; the database cast additionally verifies
    // that the date exists before it can affect the query.
    filters.from = filters.from.filter(|value| is_iso_date(value));
    filters.to = filters.to.filter(|value| is_iso_date(value));

    filters.sort = Some(
        match filters.sort.as_deref() {
            Some("severity") => "severity",
            Some("event_type") => "event_type",
            Some("source") => "source",
            _ => "received_at",
        }
        .to_owned(),
    );
    filters.direction = Some(
        if filters.direction.as_deref() == Some("asc") {
            "asc"
        } else {
            "desc"
        }
        .to_owned(),
    );
    let sort_column = match filters.sort.as_deref() {
        Some("severity") => "e.severity",
        Some("event_type") => "e.event_type",
        Some("source") => "s.name",
        _ => "e.received_at",
    };
    let sort_direction = filters.direction.as_deref() == Some("asc");

    let mut query = db::table("security_events as e")
        .join("sources as s", db::col("s.id").eq(db::col("e.source_id")))
        .select([
            "e.id",
            "e.source_id",
            "s.name as source_name",
            "e.event_id",
            "e.event_type",
            "e.severity",
            "e.message",
            "e.received_at",
        ])
        .filter(filters.severity.as_deref().map(|value| db::col("e.severity").eq(value)))
        .filter(filters.source_id.map(|value| db::col("e.source_id").eq(value)))
        .filter(
            filters
                .event_type
                .as_deref()
                .map(|value| db::col("e.event_type").eq(value)),
        )
        .when_some(filters.from.as_deref(), |query, value| {
            query.filter(db::raw!("e.received_at >= {value}::date"))
        })
        .when_some(filters.to.as_deref(), |query, value| {
            query.filter(db::raw!("e.received_at < ({value}::date + INTERVAL '1 day')"))
        });

    if let Some(term) = filters.q.as_deref() {
        query = query.filter(db::raw!(
            "(e.event_id ILIKE '%' || {term} || '%' OR e.event_type ILIKE '%' || {term} || '%' OR e.message ILIKE '%' || {term} || '%' OR s.name ILIKE '%' || {term} || '%')"
        ));
    }

    query = if sort_direction {
        query.order_by(db::col(sort_column).asc())
    } else {
        query.order_by(db::col(sort_column).desc())
    };
    let events = query
        .order_by(db::col("e.id").desc())
        .paginate::<EventRow>(25)
        .await?
        .with_query_string();

    let sources: Vec<EventSourceOption> = db::table("sources")
        .select(["id", "name"])
        .order_by("name")
        .get()
        .await?;
    let mut event_types: Vec<String> = db::table("security_events")
        .distinct()
        .order_by("event_type")
        .limit(100)
        .pluck("event_type")
        .await?;
    if let Some(event_type) = filters.event_type.as_ref() {
        if !event_types.contains(event_type) {
            event_types.push(event_type.clone());
            event_types.sort();
        }
    }

    Ok(inertia::render(
        "Sentinel/Events",
        props! { events, sources, event_types, filters },
    ))
}

pub async fn show_event(
    Params(event_id): Params<i64>,
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Json<EventDetail>> {
    user.authorize(SentinelPolicy::view_events, ()).await?;

    let event: EventDetail = db::table("security_events as e")
        .join("sources as s", db::col("s.id").eq(db::col("e.source_id")))
        .select([
            "e.id",
            "e.source_id",
            "s.name as source_name",
            "e.event_id",
            "e.event_type",
            "e.severity",
            "e.message",
            "e.payload",
            "e.received_at",
        ])
        .filter(db::col("e.id").eq(event_id))
        .first()
        .await?
        .or_abort(404)?;

    Ok(Json(event))
}

fn is_iso_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    if !(bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(index, byte)| index == 4 || index == 7 || byte.is_ascii_digit()))
    {
        return false;
    }

    let year = value[..4].parse::<u32>().ok();
    let month = value[5..7].parse::<u32>().ok();
    let day = value[8..].parse::<u32>().ok();
    let (Some(year), Some(month), Some(day)) = (year, month, day) else {
        return false;
    };
    let leap_year = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let days_in_month = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if leap_year => 29,
        2 => 28,
        _ => return false,
    };

    day >= 1 && day <= days_in_month
}

#[cfg(test)]
mod event_filter_tests {
    use super::is_iso_date;

    #[test]
    fn accepts_valid_calendar_dates_and_rejects_invalid_dates() {
        assert!(is_iso_date("2024-02-29"));
        assert!(is_iso_date("2026-12-12"));
        assert!(!is_iso_date("2025-02-29"));
        assert!(!is_iso_date("2026-13-01"));
        assert!(!is_iso_date("2026-04-31"));
        assert!(!is_iso_date("12/12/2026"));
    }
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

    let rows = db::query!(
        "SELECT
            s.id,
            s.name,
            s.source_type,
            s.environment,
            s.ip_address,
            s.total_events,
            COALESCE(
                to_char(s.last_seen_at, 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'),
                'Never'
            ) AS last_event,
            CASE
                WHEN s.is_active = FALSE OR s.last_seen_at IS NULL THEN 'Offline'
                WHEN s.last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '5 minutes' THEN 'Healthy'
                WHEN s.last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '1 hour' THEN 'Warning'
                ELSE 'Offline'
            END AS connection_status,
            latest.token_id,
            CASE
                WHEN latest.token_id IS NULL THEN 'Missing'
                WHEN latest.revoked_at IS NULL THEN 'Active'
                ELSE 'Revoked'
            END AS token_status
        FROM sources AS s
        LEFT JOIN LATERAL (
            SELECT token_id, revoked_at
            FROM source_tokens
            WHERE source_id = s.id
            ORDER BY id DESC
            LIMIT 1
        ) AS latest ON TRUE
        ORDER BY s.created_at DESC, s.id DESC
        LIMIT 250"
    )
    .select()
    .await?;

    let mut sources = Vec::with_capacity(rows.len());

    for row in rows {
        let id: i64 = row.try_get("id")?;
        let name: String = row.try_get("name")?;
        let source_type: String = row.try_get("source_type")?;
        let environment: String = row.try_get("environment")?;
        let ip_address: String = row.try_get("ip_address")?;
        let total_events: i64 = row.try_get("total_events")?;
        let last_event: String = row.try_get("last_event")?;
        let connection_status: String = row.try_get("connection_status")?;
        let token_status: String = row.try_get("token_status")?;
        let token_id: Option<String> = row.try_get("token_id")?;

        let masked_token = token_id
            .map(|value| format!("snt_{}••••", value.chars().take(8).collect::<String>()))
            .unwrap_or_else(|| "Not issued".to_owned());

        sources.push(serde_json::json!({
            "databaseId": id,
            "id": format!("SRC-{id:03}"),
            "name": name,
            "type": source_type,
            "environment": environment,
            "ipAddress": ip_address,
            "status": connection_status,
            "lastEvent": last_event,
            "totalEvents": total_events,
            "tokenStatus": token_status,
            "maskedToken": masked_token,
        }));
    }

    Ok(inertia::render("Sentinel/Sources", props! { sources => sources }))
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

    let source_id: i64 = db::transaction(async |tx| {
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

        Ok(source_id)
    })
    .await?;

    // -----------------------------------------------------
    // 8. Flash plaintext token for one-time display
    // -----------------------------------------------------

    inertia::flash("source_token_source_id", format!("SRC-{source_id:03}"))?;
    inertia::flash("source_token_title", "Source registered — copy your token")?;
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
