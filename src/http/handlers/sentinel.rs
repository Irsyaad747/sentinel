use std::net::Ipv4Addr;

use laravel::auth::Auth;
use laravel::db::{self, AnyTransaction};
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::actions::audit;
use crate::actions::source_tokens::generate_source_token;
use crate::models::{Incident, Source, User};
use crate::policies::SentinelPolicy;

// =========================================================
// SECURITY EVENTS
// =========================================================

#[laravel::query]
#[derive(serde::Serialize)]
pub struct EventFilters {
    #[validate(max_length(120))]
    pub search: Option<String>,
    #[validate(one_of("Critical", "High", "Medium", "Low", "Informational"))]
    pub severity: Option<String>,
    pub source_id: Option<i64>,
    #[validate(max_length(120))]
    pub event_type: Option<String>,
    #[validate(one_of("Authentication", "Network", "Application", "System", "Access Control"))]
    pub category: Option<String>,
    #[validate(max_length(40))]
    pub from: Option<String>,
    #[validate(max_length(40))]
    pub to: Option<String>,
    pub page: Option<u64>,
    #[validate(one_of("received_at", "severity", "event_type", "source"))]
    pub sort: Option<String>,
    #[validate(one_of("asc", "desc"))]
    pub direction: Option<String>,
    pub event: Option<i64>,
}

pub async fn events(user: Authenticated<User>, Query(filters): Query<EventFilters>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_events, ()).await?;

    let search = filters
        .search
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let from = filters.from.as_deref().filter(|value| is_valid_event_timestamp(value));
    let to = filters.to.as_deref().filter(|value| is_valid_event_timestamp(value));
    let source_id = filters.source_id.filter(|id| *id > 0);
    let event_type = filters.event_type.as_deref().filter(|value| !value.trim().is_empty());
    let category = filters.category.clone();
    let page = filters.page.unwrap_or(1).clamp(1, 100_000);
    let per_page = 25_i64;
    let offset = ((page - 1) as i64).saturating_mul(per_page);
    let search = search.map(str::to_owned);
    let from = from.map(str::to_owned);
    let to = to.map(str::to_owned);
    let event_type = event_type.map(str::to_owned);
    let severity = filters.severity.clone();

    let count_row = db::query!(
        "SELECT COUNT(*) AS total
         FROM security_events e
         INNER JOIN sources s ON s.id = e.source_id
         WHERE ({search} IS NULL OR
                e.event_id ILIKE '%' || {search} || '%' OR
                e.event_type ILIKE '%' || {search} || '%' OR
                e.message ILIKE '%' || {search} || '%' OR
                s.name ILIKE '%' || {search} || '%')
           AND ({severity} IS NULL OR e.severity = {severity})
           AND ({source_id} IS NULL OR e.source_id = {source_id})
           AND ({event_type} IS NULL OR e.event_type ILIKE '%' || {event_type} || '%')
           AND ({category} IS NULL OR
                (CASE
                    WHEN e.event_type LIKE 'auth.%' OR e.event_type LIKE 'login.%' THEN 'Authentication'
                    WHEN e.event_type LIKE 'network.%' THEN 'Network'
                    WHEN e.event_type LIKE 'application.%' OR e.event_type LIKE 'http.%' THEN 'Application'
                    WHEN e.event_type LIKE 'access.%' OR e.event_type LIKE 'identity.%' OR e.event_type LIKE 'account.%' THEN 'Access Control'
                    ELSE 'System'
                 END) = {category})
           AND ({from} IS NULL OR e.received_at >= {from}::timestamptz)
           AND ({to} IS NULL OR e.received_at <= {to}::timestamptz)"
    )
    .select_one()
    .await?;
    let total: i64 = count_row
        .ok_or_else(|| laravel::Error::from(std::io::Error::other("Event count query returned no row")))?
        .try_get("total")?;

    let sort_key = match filters.sort.as_deref() {
        Some("severity") => "severity",
        Some("event_type") => "event_type",
        Some("source") => "source",
        _ => "received_at",
    };
    let ascending = filters.direction.as_deref() == Some("asc");
    let rows = db::query!(
        "SELECT e.id, e.event_id, e.event_type, e.severity, e.message, e.payload,
                e.received_at, s.id AS source_id, s.name AS source_name, s.ip_address
         FROM security_events e
         INNER JOIN sources s ON s.id = e.source_id
         WHERE ({search} IS NULL OR
                e.event_id ILIKE '%' || {search} || '%' OR
                e.event_type ILIKE '%' || {search} || '%' OR
                e.message ILIKE '%' || {search} || '%' OR
                s.name ILIKE '%' || {search} || '%')
           AND ({severity} IS NULL OR e.severity = {severity})
           AND ({source_id} IS NULL OR e.source_id = {source_id})
           AND ({event_type} IS NULL OR e.event_type ILIKE '%' || {event_type} || '%')
           AND ({category} IS NULL OR
                (CASE
                    WHEN e.event_type LIKE 'auth.%' OR e.event_type LIKE 'login.%' THEN 'Authentication'
                    WHEN e.event_type LIKE 'network.%' THEN 'Network'
                    WHEN e.event_type LIKE 'application.%' OR e.event_type LIKE 'http.%' THEN 'Application'
                    WHEN e.event_type LIKE 'access.%' OR e.event_type LIKE 'identity.%' OR e.event_type LIKE 'account.%' THEN 'Access Control'
                    ELSE 'System'
                 END) = {category})
           AND ({from} IS NULL OR e.received_at >= {from}::timestamptz)
           AND ({to} IS NULL OR e.received_at <= {to}::timestamptz)
         ORDER BY
           CASE WHEN {sort_key} = 'received_at' AND {ascending} THEN e.received_at END ASC,
           CASE WHEN {sort_key} = 'received_at' AND NOT {ascending} THEN e.received_at END DESC,
           CASE WHEN {sort_key} = 'severity' AND {ascending} THEN
             CASE e.severity WHEN 'Informational' THEN 1 WHEN 'Low' THEN 2 WHEN 'Medium' THEN 3 WHEN 'High' THEN 4 ELSE 5 END END ASC,
           CASE WHEN {sort_key} = 'severity' AND NOT {ascending} THEN
             CASE e.severity WHEN 'Informational' THEN 1 WHEN 'Low' THEN 2 WHEN 'Medium' THEN 3 WHEN 'High' THEN 4 ELSE 5 END END DESC,
           CASE WHEN {sort_key} = 'event_type' AND {ascending} THEN e.event_type END ASC,
           CASE WHEN {sort_key} = 'event_type' AND NOT {ascending} THEN e.event_type END DESC,
           CASE WHEN {sort_key} = 'source' AND {ascending} THEN s.name END ASC,
           CASE WHEN {sort_key} = 'source' AND NOT {ascending} THEN s.name END DESC,
           e.id DESC
         LIMIT {per_page} OFFSET {offset}"
    )
    .select()
    .await?;
    let mut events = Vec::with_capacity(rows.len());
    for row in rows {
        let payload: Option<serde_json::Value> = row.try_get("payload")?;
        let payload = payload.unwrap_or_else(|| serde_json::json!({}));
        let event_type: String = row.try_get("event_type")?;
        let severity: String = row.try_get("severity")?;
        let message: String = row.try_get("message")?;
        let received_at: laravel::time::Timestamp = row.try_get("received_at")?;
        let event_id: String = row.try_get("event_id")?;
        let source_id: i64 = row.try_get("source_id")?;
        let source_name: String = row.try_get("source_name")?;
        let source_ip: String = row.try_get("ip_address")?;
        let id: i64 = row.try_get("id")?;
        let category = event_category(&event_type);
        let actor = payload
            .get("actor")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("Unknown");
        let outcome = payload
            .get("outcome")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("Observed");
        events.push(serde_json::json!({
            "id": event_id,
            "databaseId": id,
            "timestamp": received_at.to_string(),
            "severity": severity,
            "eventType": event_type,
            "description": message,
            "category": category,
            "source": source_name,
            "sourceId": source_id,
            "sourceIp": source_ip,
            "outcome": normalize_event_outcome(outcome),
            "actor": actor,
            "metadata": payload,
            "rawPayload": payload,
        }));
    }

    let sources = db::query!("SELECT id, name FROM sources WHERE is_active = TRUE ORDER BY name ASC, id ASC")
        .select()
        .await?;
    let sources = sources
        .into_iter()
        .map(|row| Ok(serde_json::json!({ "id": row.try_get::<i64>("id")?, "name": row.try_get::<String>("name")? })))
        .collect::<laravel::Result<Vec<_>>>()?;
    let event = if let Some(event_id) = filters.event.filter(|id| *id > 0) {
        let row = db::query!(
            "SELECT e.id, e.event_id, e.event_type, e.severity, e.message, e.payload,
                    e.received_at, s.id AS source_id, s.name AS source_name, s.ip_address
             FROM security_events e
             INNER JOIN sources s ON s.id = e.source_id
             WHERE e.id = {event_id}"
        )
        .select_one()
        .await?;
        row.map(|row| {
            let payload: Option<serde_json::Value> = row.try_get("payload")?;
            let payload = payload.unwrap_or_else(|| serde_json::json!({}));
            let event_type: String = row.try_get("event_type")?;
            let outcome = payload
                .get("outcome")
                .and_then(serde_json::Value::as_str)
                .unwrap_or("Observed");
            Ok::<serde_json::Value, laravel::Error>(serde_json::json!({
                "id": row.try_get::<String>("event_id")?,
                "databaseId": row.try_get::<i64>("id")?,
                "timestamp": row.try_get::<laravel::time::Timestamp>("received_at")?.to_string(),
                "severity": row.try_get::<String>("severity")?,
                "eventType": event_type,
                "description": row.try_get::<String>("message")?,
                "category": event_category(&event_type),
                "source": row.try_get::<String>("source_name")?,
                "sourceId": row.try_get::<i64>("source_id")?,
                "sourceIp": row.try_get::<String>("ip_address")?,
                "outcome": normalize_event_outcome(outcome),
                "actor": payload.get("actor").and_then(serde_json::Value::as_str).unwrap_or("Unknown"),
                "metadata": payload,
                "rawPayload": payload,
            }))
        })
        .transpose()?
    } else {
        None
    };

    Ok(inertia::render(
        "Sentinel/Events",
        props! {
            events => events,
            sources => sources,
            filters => serde_json::json!({
                "search": filters.search.unwrap_or_default(),
                "severity": filters.severity.unwrap_or_default(),
                "sourceId": filters.source_id.map(|id| id.to_string()).unwrap_or_default(),
                "eventType": filters.event_type.unwrap_or_default(),
                "category": filters.category.unwrap_or_default(),
                "from": filters.from.unwrap_or_default(),
                "to": filters.to.unwrap_or_default(),
                "page": page,
                "sort": filters.sort.unwrap_or_else(|| "received_at".to_owned()),
                "direction": filters.direction.unwrap_or_else(|| "desc".to_owned()),
            }),
            pagination => serde_json::json!({
                "page": page,
                "perPage": per_page,
                "total": total,
                "lastPage": ((total + per_page - 1) / per_page).max(1),
            }),
            selectedEvent => event,
        },
    ))
}

fn is_valid_event_timestamp(value: &str) -> bool {
    value.parse::<laravel::time::Timestamp>().is_ok()
}

fn event_category(event_type: &str) -> &'static str {
    match event_type.split('.').next().unwrap_or_default() {
        "auth" | "login" => "Authentication",
        "network" => "Network",
        "application" | "http" => "Application",
        "access" | "identity" | "account" => "Access Control",
        _ => "System",
    }
}

fn normalize_event_outcome(value: &str) -> &'static str {
    match value.to_ascii_lowercase().as_str() {
        "allowed" | "success" => "Allowed",
        "denied" | "failure" => "Denied",
        "blocked" => "Blocked",
        _ => "Observed",
    }
}

// =========================================================
// DETECTION RULES
// =========================================================

pub async fn rules(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_rules, ()).await?;

    let rows = db::query!(
        "SELECT
            id,
            name,
            description,
            rule_type,
            severity,
            conditions,
            is_enabled,
            match_count,
            COALESCE(
                to_char(last_matched_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"'),
                'Never'
            ) AS last_matched
        FROM detection_rules
        ORDER BY is_system DESC, name ASC, id ASC"
    )
    .select()
    .await?;

    let mut rules = Vec::with_capacity(rows.len());
    for row in rows {
        let id: i64 = row.try_get("id")?;
        let name: String = row.try_get("name")?;
        let description: String = row.try_get("description")?;
        let rule_type: String = row.try_get("rule_type")?;
        let severity: String = row.try_get("severity")?;
        let conditions: serde_json::Value = row.try_get("conditions")?;
        let enabled: bool = row.try_get("is_enabled")?;
        let trigger_count: i64 = row.try_get("match_count")?;
        let last_triggered: String = row.try_get("last_matched")?;
        let category = match rule_type.as_str() {
            "failed_login_threshold" | "login_after_failures" | "disabled_account_login" => "Authentication",
            "critical_event" => "System",
            "event_frequency" => "Network",
            _ => "System",
        };
        let logic = match (
            conditions.get("threshold_count").and_then(serde_json::Value::as_i64),
            conditions.get("window_seconds").and_then(serde_json::Value::as_i64),
        ) {
            (Some(threshold), Some(window)) => {
                format!("At least {threshold} matching events within {window} seconds.")
            }
            _ => description.clone(),
        };

        rules.push(serde_json::json!({
            "id": format!("DET-{id:03}"),
            "databaseId": id,
            "name": name,
            "description": description,
            "severity": severity,
            "category": category,
            "logic": logic,
            "enabled": enabled,
            "triggerCount": trigger_count,
            "lastTriggered": last_triggered,
        }));
    }

    Ok(inertia::render("Sentinel/Rules", props! { rules => rules }))
}

#[laravel::input]
#[validate(authenticated)]
pub struct SetRuleActivation {
    pub is_enabled: bool,
}

pub async fn set_rule_activation(
    rule: crate::models::DetectionRule,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<SetRuleActivation>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::manage_rules, ()).await?;

    let rule_id = rule.id as i64;
    let is_enabled = input.is_enabled;
    let actor_id = user.id as i64;
    db::transaction(async |tx| {
        db::query!(
            tx,
            "UPDATE detection_rules
             SET is_enabled = {is_enabled}, updated_at = CURRENT_TIMESTAMP
             WHERE id = {rule_id}"
        )
        .update()
        .await?;
        audit::record(
            tx,
            Some(actor_id),
            "detection_rule.activation_changed",
            "detection_rule",
            Some(rule_id),
            Some(serde_json::json!({ "is_enabled": is_enabled })),
        )
        .await
    })
    .await?;

    inertia::flash(
        "toast",
        if is_enabled {
            "Detection rule enabled."
        } else {
            "Detection rule disabled."
        },
    )?;

    Ok(Redirect::to("/rules"))
}

// =========================================================
// ALERTS
// =========================================================

pub async fn alerts(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_alerts, ()).await?;

    let rows = db::query!(
        "SELECT
            a.id,
            a.title,
            a.description,
            a.severity,
            a.status,
            a.occurrence_count,
            a.assigned_to,
            COALESCE(u.name, 'Unassigned') AS assigned_analyst,
            r.name AS rule_name,
            s.name AS source_name,
            a.first_seen_at,
            a.last_seen_at,
            e.event_id AS related_event_id
        FROM alerts AS a
        INNER JOIN detection_rules AS r ON r.id = a.detection_rule_id
        INNER JOIN sources AS s ON s.id = a.source_id
        INNER JOIN security_events AS e ON e.id = a.first_event_id
        LEFT JOIN users AS u ON u.id = a.assigned_to
        ORDER BY a.last_seen_at DESC, a.id DESC
        LIMIT 500"
    )
    .select()
    .await?;

    let mut alerts = Vec::with_capacity(rows.len());
    for row in rows {
        let id: i64 = row.try_get("id")?;
        let title: String = row.try_get("title")?;
        let description: String = row.try_get("description")?;
        let severity: String = row.try_get("severity")?;
        let status: String = row.try_get("status")?;
        let occurrence_count: i64 = row.try_get("occurrence_count")?;
        let assigned_to: Option<i64> = row.try_get("assigned_to")?;
        let assigned_analyst: String = row.try_get("assigned_analyst")?;
        let rule_name: String = row.try_get("rule_name")?;
        let source: String = row.try_get("source_name")?;
        let first_seen: laravel::time::Timestamp = row.try_get("first_seen_at")?;
        let last_seen: laravel::time::Timestamp = row.try_get("last_seen_at")?;
        let related_event_id: String = row.try_get("related_event_id")?;

        alerts.push(serde_json::json!({
            "id": format!("ALR-{id:06}"),
            "databaseId": id,
            "title": title,
            "description": description,
            "ruleName": rule_name,
            "severity": severity,
            "source": source,
            "firstSeen": first_seen.to_string(),
            "lastSeen": last_seen.to_string(),
            "status": status,
            "assignedAnalyst": assigned_analyst,
            "assignedAnalystId": assigned_to,
            "relatedEventId": related_event_id,
            "relatedIncidentId": serde_json::Value::Null,
            "occurrenceCount": occurrence_count,
        }));
    }

    let analyst_rows = db::query!(
        "SELECT id, name
         FROM users
         WHERE is_active = TRUE AND role = 'security_analyst'
         ORDER BY name ASC, id ASC"
    )
    .select()
    .await?;
    let mut analysts = Vec::with_capacity(analyst_rows.len());
    for row in analyst_rows {
        let id: i64 = row.try_get("id")?;
        let name: String = row.try_get("name")?;
        analysts.push(serde_json::json!({ "id": id, "name": name }));
    }

    Ok(inertia::render(
        "Sentinel/Alerts",
        props! { alerts => alerts, analysts => analysts },
    ))
}

pub async fn acknowledge_alert(
    alert: crate::models::Alert,
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::triage_alerts, ()).await?;

    let alert_id = alert.id as i64;
    let actor_id = user.id as i64;
    db::transaction(async |tx| {
        db::query!(
            tx,
            "UPDATE alerts
             SET status = CASE WHEN status = 'New' THEN 'Acknowledged' ELSE status END,
                 acknowledged_at = COALESCE(acknowledged_at, CURRENT_TIMESTAMP),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = {alert_id} AND status <> 'Resolved'"
        )
        .update()
        .await?;
        audit::record(tx, Some(actor_id), "alert.acknowledged", "alert", Some(alert_id), None).await
    })
    .await?;

    inertia::flash("toast", "Alert acknowledged.")?;
    Ok(Redirect::to("/alerts"))
}

#[laravel::input]
#[validate(authenticated)]
pub struct AssignAlert {
    pub assigned_to: Option<i64>,
}

pub async fn assign_alert(
    alert: crate::models::Alert,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<AssignAlert>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::triage_alerts, ()).await?;

    let alert_id = alert.id as i64;
    let assigned_to = input.assigned_to;
    let actor_id = user.id as i64;
    db::transaction(async |tx| {
        if let Some(assignee_id) = assigned_to {
            if assignee_id <= 0 {
                laravel::abort!(422, "Choose an active Security Analyst.");
            }

            let candidate = db::query!(
                tx,
                "SELECT id FROM users
                 WHERE id = {assignee_id}
                   AND role = 'security_analyst'
                   AND is_active = TRUE
                 FOR SHARE"
            )
            .select_one()
            .await?;

            if candidate.is_none() {
                laravel::abort!(422, "Choose an active Security Analyst.");
            }
        }

        db::query!(
            tx,
            "UPDATE alerts
             SET assigned_to = {assigned_to},
                 status = CASE
                     WHEN {assigned_to} IS NOT NULL THEN 'Assigned'
                     WHEN acknowledged_at IS NOT NULL THEN 'Acknowledged'
                     ELSE 'New'
                 END,
                 acknowledged_at = CASE
                     WHEN {assigned_to} IS NOT NULL THEN COALESCE(acknowledged_at, CURRENT_TIMESTAMP)
                     ELSE acknowledged_at
                 END,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = {alert_id} AND status <> 'Resolved'"
        )
        .update()
        .await?;

        audit::record(
            tx,
            Some(actor_id),
            "alert.assignment_changed",
            "alert",
            Some(alert_id),
            Some(serde_json::json!({ "assigned_to": assigned_to })),
        )
        .await?;

        Ok(())
    })
    .await?;

    inertia::flash("toast", "Alert assignment updated.")?;
    Ok(Redirect::to("/alerts"))
}

pub async fn resolve_alert(
    alert: crate::models::Alert,
    Authenticated(user): Authenticated<User>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::triage_alerts, ()).await?;

    let alert_id = alert.id as i64;
    let actor_id = user.id as i64;
    db::transaction(async |tx| {
        db::query!(
            tx,
            "UPDATE alerts
             SET status = 'Resolved',
                 resolved_at = COALESCE(resolved_at, CURRENT_TIMESTAMP),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = {alert_id} AND status <> 'Resolved'"
        )
        .update()
        .await?;
        audit::record(tx, Some(actor_id), "alert.resolved", "alert", Some(alert_id), None).await
    })
    .await?;

    inertia::flash("toast", "Alert resolved.")?;
    Ok(Redirect::to("/alerts"))
}

// =========================================================
// INCIDENTS
// =========================================================

pub async fn incidents(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_incidents, ()).await?;

    let rows = db::query!(
        "SELECT i.id, i.title, i.description, i.severity, i.status, i.assigned_to,
            COALESCE(u.name, 'Unassigned') AS assigned_analyst,
            i.created_at, i.updated_at,
            COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'id', a.id, 'reference', 'ALR-' || lpad(a.id::text, 6, '0'), 'title', a.title
                ) ORDER BY a.id)
                FROM incident_alerts ia JOIN alerts a ON a.id = ia.alert_id
                WHERE ia.incident_id = i.id
            ), '[]'::jsonb) AS related_alerts,
            COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'timestamp', ac.created_at, 'actor', COALESCE(actor.name, 'System'),
                    'action', ac.action, 'note', ac.note
                ) ORDER BY ac.created_at, ac.id)
                FROM incident_activities ac LEFT JOIN users actor ON actor.id = ac.actor_id
                WHERE ac.incident_id = i.id
            ), '[]'::jsonb) AS activities
         FROM incidents i
         LEFT JOIN users u ON u.id = i.assigned_to
         ORDER BY i.updated_at DESC, i.id DESC
         LIMIT 500"
    )
    .select()
    .await?;

    let mut incidents = Vec::with_capacity(rows.len());
    for row in rows {
        let id: i64 = row.try_get("id")?;
        let created_at: laravel::time::Timestamp = row.try_get("created_at")?;
        let updated_at: laravel::time::Timestamp = row.try_get("updated_at")?;
        let related_alerts: serde_json::Value = row.try_get("related_alerts")?;
        let activities: serde_json::Value = row.try_get("activities")?;
        let related_alert_ids = related_alerts
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|alert| alert.get("reference").and_then(serde_json::Value::as_str))
            .collect::<Vec<_>>();
        incidents.push(serde_json::json!({
            "id": format!("INC-{id:06}"),
            "databaseId": id,
            "title": row.try_get::<String>("title")?,
            "summary": row.try_get::<String>("description")?,
            "severity": row.try_get::<String>("severity")?,
            "status": row.try_get::<String>("status")?,
            "assignedAnalyst": row.try_get::<String>("assigned_analyst")?,
            "assignedAnalystId": row.try_get::<Option<i64>>("assigned_to")?,
            "createdAt": created_at.to_string(),
            "updatedAt": updated_at.to_string(),
            "relatedAlerts": related_alerts,
            "relatedAlertIds": related_alert_ids,
            "activities": activities,
        }));
    }

    let analysts = db::query!(
        "SELECT id, name FROM users
         WHERE is_active = TRUE AND role = 'security_analyst'
         ORDER BY name, id"
    )
    .select()
    .await?
    .into_iter()
    .map(|row| {
        Ok(serde_json::json!({
            "id": row.try_get::<i64>("id")?,
            "name": row.try_get::<String>("name")?,
        }))
    })
    .collect::<laravel::Result<Vec<_>>>()?;

    Ok(inertia::render(
        "Sentinel/Incidents",
        props! {
            incidents => incidents,
            analysts => analysts,
        },
    ))
}

#[laravel::input]
#[validate(authenticated)]
pub struct CreateIncident {
    #[validate(required, max_length(180))]
    pub title: String,
    #[validate(required, max_length(10000))]
    pub description: String,
    pub severity: String,
    pub alert_id: Option<i64>,
}

pub async fn create_incident(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<CreateIncident>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::investigate_incidents, ()).await?;
    let title = input.title.trim().to_owned();
    let description = input.description.trim().to_owned();
    let severity = input.severity;
    let alert_id = input.alert_id;
    if title.is_empty() || description.is_empty() {
        invalid!(title => "Title and description are required.");
    }
    if !matches!(
        severity.as_str(),
        "Critical" | "High" | "Medium" | "Low" | "Informational"
    ) {
        invalid!(severity => "Choose a valid severity.");
    }
    let user_id = user.id as i64;

    db::transaction(async |tx| {
        if let Some(id) = alert_id {
            let exists = db::query!(tx, "SELECT id FROM alerts WHERE id = {id} FOR SHARE")
                .select_one()
                .await?;
            if exists.is_none() {
                laravel::abort!(404);
            }
        }
        let incident_id: i64 = db::query!(
            tx,
            "INSERT INTO incidents (title, description, severity, status, created_by, created_at, updated_at)
             VALUES ({title}, {description}, {severity}, 'Open', {user_id}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
             RETURNING id"
        )
        .insert_returning_id()
        .await?
        .expect("Inserted incident must return an ID");
        if let Some(id) = alert_id {
            db::query!(
                tx,
                "INSERT INTO incident_alerts (incident_id, alert_id, linked_by, created_at)
                VALUES ({incident_id}, {id}, {user_id}, CURRENT_TIMESTAMP)"
            )
            .insert()
            .await?;
        }
        db::query!(
            tx,
            "INSERT INTO incident_activities (incident_id, actor_id, action, created_at)
            VALUES ({incident_id}, {user_id}, 'Incident created', CURRENT_TIMESTAMP)"
        )
        .insert()
        .await?;
        audit::record(
            tx,
            Some(user_id),
            "incident.created",
            "incident",
            Some(incident_id),
            Some(serde_json::json!({ "severity": severity })),
        )
        .await?;
        Ok(())
    })
    .await?;
    inertia::flash("toast", "Incident created.")?;
    Ok(Redirect::to("/incidents"))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateIncident {
    pub status: String,
    pub assigned_to: Option<i64>,
}

pub async fn update_incident(
    incident: Incident,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpdateIncident>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::investigate_incidents, ()).await?;
    if !matches!(
        input.status.as_str(),
        "Open" | "Investigating" | "Contained" | "Resolved"
    ) {
        invalid!(status => "Choose a valid incident status.");
    }
    let incident_id = incident.id as i64;
    let assigned_to = input.assigned_to;
    let status = input.status;
    let actor_id = user.id as i64;
    db::transaction(async |tx| {
        if let Some(id) = assigned_to {
            let analyst = db::query!(
                tx,
                "SELECT id FROM users WHERE id = {id}
                AND role = 'security_analyst' AND is_active = TRUE FOR SHARE"
            )
            .select_one()
            .await?;
            if analyst.is_none() {
                laravel::abort!(422, "Choose an active Security Analyst.");
            }
        }
        db::query!(
            tx,
            "UPDATE incidents SET status = {status}, assigned_to = {assigned_to},
            resolved_at = CASE WHEN {status} = 'Resolved' THEN COALESCE(resolved_at, CURRENT_TIMESTAMP) ELSE NULL END,
            updated_at = CURRENT_TIMESTAMP WHERE id = {incident_id}"
        )
        .update()
        .await?;
        db::query!(
            tx,
            "INSERT INTO incident_activities (incident_id, actor_id, action, created_at)
            VALUES ({incident_id}, {actor_id}, 'Incident updated', CURRENT_TIMESTAMP)"
        )
        .insert()
        .await?;
        audit::record(
            tx,
            Some(actor_id),
            "incident.updated",
            "incident",
            Some(incident_id),
            Some(serde_json::json!({ "status": status, "assigned_to": assigned_to })),
        )
        .await?;
        Ok(())
    })
    .await?;
    inertia::flash("toast", "Incident updated.")?;
    Ok(Redirect::to("/incidents"))
}

#[laravel::input]
#[validate(authenticated)]
pub struct AddIncidentNote {
    #[validate(required, max_length(10000))]
    pub note: String,
}

pub async fn add_incident_note(
    incident: Incident,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<AddIncidentNote>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::investigate_incidents, ()).await?;
    let incident_id = incident.id as i64;
    let actor_id = user.id as i64;
    let note = input.note.trim().to_owned();
    if note.is_empty() {
        invalid!(note => "Note cannot be empty.");
    }
    db::transaction(async |tx| {
        db::query!(
            tx,
            "INSERT INTO incident_activities (incident_id, actor_id, action, note, created_at)
            VALUES ({incident_id}, {actor_id}, 'Investigation note added', {note}, CURRENT_TIMESTAMP)"
        )
        .insert()
        .await?;
        db::query!(
            tx,
            "UPDATE incidents SET updated_at = CURRENT_TIMESTAMP WHERE id = {incident_id}"
        )
        .update()
        .await?;
        audit::record(
            tx,
            Some(actor_id),
            "incident.note_added",
            "incident",
            Some(incident_id),
            None,
        )
        .await?;
        Ok(())
    })
    .await?;
    inertia::flash("toast", "Investigation note added.")?;
    Ok(Redirect::to("/incidents"))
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

    let rows = db::query!(
        "SELECT l.id, l.action, l.target_type, l.target_id, l.metadata, l.created_at,
            COALESCE(u.name, 'Deleted user') AS actor_name
         FROM audit_logs l
         LEFT JOIN users u ON u.id = l.actor_id
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT 500"
    )
    .select()
    .await?;
    let mut entries = Vec::with_capacity(rows.len());
    for row in rows {
        let id: i64 = row.try_get("id")?;
        let target_type: String = row.try_get("target_type")?;
        let target_id: Option<i64> = row.try_get("target_id")?;
        let metadata: Option<serde_json::Value> = row.try_get("metadata")?;
        let timestamp: laravel::time::Timestamp = row.try_get("created_at")?;
        let action: String = row.try_get("action")?;
        let summary = metadata
            .as_ref()
            .and_then(|value| value.get("summary"))
            .and_then(serde_json::Value::as_str)
            .map(str::to_owned)
            .unwrap_or_else(|| action.replace('.', " "));
        entries.push(serde_json::json!({
            "id": format!("AUD-{id:08}"),
            "databaseId": id,
            "timestamp": timestamp.to_string(),
            "actor": row.try_get::<String>("actor_name")?,
            "action": action,
            "resource": match target_id {
                Some(target_id) => format!("{target_type} #{target_id}"),
                None => target_type,
            },
            "ipAddress": "Not recorded",
            "summary": summary,
            "metadata": metadata.unwrap_or(serde_json::Value::Null),
        }));
    }

    Ok(inertia::render("Sentinel/Audit", props! { entries => entries }))
}

// =========================================================
// SETTINGS
// =========================================================

pub async fn profile(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_dashboard, ()).await?;

    Ok(inertia::render(
        "Sentinel/Settings",
        props! {
            "users" => Vec::<serde_json::Value>::new(),
            "systemSettings" => serde_json::json!({
                "workspaceName": "Sentinel",
                "timezone": "UTC",
                "retentionDays": 90,
            }),
            "currentUser" => serde_json::json!({
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "role": user.role,
            }),
            "profileOnly" => true,
        },
    ))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateProfile {
    #[validate(required, max_length(120))]
    pub name: String,

    #[transform(lowercase)]
    #[validate(required, email, max_length(254), unique(User::email, ignore = user))]
    pub email: String,
}

pub async fn update_profile(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpdateProfile>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::view_dashboard, ()).await?;

    let user_id = user.id as i64;
    let name = input.name.trim();
    let email = input.email;
    db::transaction(async |tx| {
        db::query!(
            tx,
            "UPDATE users
             SET name = {name}, email = {email}, updated_at = CURRENT_TIMESTAMP
             WHERE id = {user_id}"
        )
        .update()
        .await?;
        audit::record(tx, Some(user_id), "user.profile_updated", "user", Some(user_id), None).await
    })
    .await?;

    inertia::flash("toast", "Profile updated.")?;
    Ok(Redirect::back())
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateProfilePassword {
    #[validate(required, current_password)]
    pub current_password: Password,

    #[validate(required, password(min = 12), confirmed)]
    pub password: Password,
}

pub async fn update_profile_password(
    auth: Auth<User>,
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpdateProfilePassword>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::view_dashboard, ()).await?;
    auth.update_password(&input.password).await?;
    audit::record_event(
        Some(user.id as i64),
        "user.password_changed",
        "user",
        Some(user.id as i64),
        None,
    )
    .await?;

    inertia::flash(
        "toast",
        "Password changed. Other active sessions have been invalidated.",
    )?;
    Ok(Redirect::back())
}

pub async fn settings(user: Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::manage_settings, ()).await?;

    let rows = db::query!(
        "SELECT id, name, email, role, is_active, created_at
         FROM users
         ORDER BY name ASC, id ASC"
    )
    .select()
    .await?;

    let mut users = Vec::with_capacity(rows.len());
    for row in rows {
        let id: i64 = row.try_get("id")?;
        let name: String = row.try_get("name")?;
        let email: String = row.try_get("email")?;
        let role: String = row.try_get("role")?;
        let is_active: bool = row.try_get("is_active")?;
        let created_at: laravel::time::Timestamp = row.try_get("created_at")?;

        users.push(serde_json::json!({
            "id": id,
            "name": name,
            "email": email,
            "role": role,
            "isActive": is_active,
            "createdAt": created_at.to_string(),
        }));
    }

    let setting_rows = db::query!("SELECT setting_key, setting_value FROM application_settings")
        .select()
        .await?;
    let mut workspace_name = "Sentinel".to_owned();
    let mut timezone = "UTC".to_owned();
    let mut retention_days = 90_u16;
    for row in setting_rows {
        let key: String = row.try_get("setting_key")?;
        let value: serde_json::Value = row.try_get("setting_value")?;
        match key.as_str() {
            "workspace.name" => {
                if let Some(value) = value.as_str() {
                    workspace_name = value.to_owned();
                }
            }
            "workspace.timezone" => {
                if let Some(value) = value.as_str() {
                    timezone = value.to_owned();
                }
            }
            "events.retention_days" => {
                if let Some(value) = value.as_u64().and_then(|days| u16::try_from(days).ok()) {
                    retention_days = value;
                }
            }
            _ => {}
        }
    }

    Ok(inertia::render(
        "Sentinel/Settings",
        props! {
            users => users,
            "systemSettings" => serde_json::json!({
                "workspaceName": workspace_name,
                "timezone": timezone,
                "retentionDays": retention_days,
            }),
            "currentUser" => serde_json::json!({
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "role": user.role,
            }),
            "profileOnly" => false,
        },
    ))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateGeneralSettings {
    #[validate(required, max_length(120))]
    pub workspace_name: String,

    #[validate(required)]
    pub timezone: String,
}

pub async fn update_general_settings(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpdateGeneralSettings>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::manage_settings, ()).await?;

    if !matches!(input.timezone.as_str(), "UTC" | "America/Los_Angeles" | "Europe/London") {
        invalid!(timezone => "Choose a supported timezone.");
    }

    let actor_id = user.id as i64;
    let workspace_name = input.workspace_name.trim();
    db::transaction(async |tx| {
        save_application_setting(tx, actor_id, "workspace.name", &serde_json::json!(workspace_name)).await?;
        save_application_setting(tx, actor_id, "workspace.timezone", &serde_json::json!(input.timezone)).await?;
        audit::record(
            tx,
            Some(actor_id),
            "settings.workspace_updated",
            "application_settings",
            None,
            Some(serde_json::json!({
                "workspace_name": workspace_name,
                "timezone": input.timezone,
            })),
        )
        .await
    })
    .await?;

    inertia::flash("toast", "Workspace settings saved.")?;
    Ok(Redirect::to("/settings"))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateRetentionSettings {
    #[validate(required, min_value(1), max_value(3650))]
    pub retention_days: u16,
}

pub async fn update_retention_settings(
    Authenticated(user): Authenticated<User>,
    Valid(input): Valid<UpdateRetentionSettings>,
) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::manage_settings, ()).await?;

    if !matches!(input.retention_days, 30 | 90 | 180 | 365) {
        invalid!(retention_days => "Choose one of the supported retention periods.");
    }

    let actor_id = user.id as i64;
    db::transaction(async |tx| {
        save_application_setting(
            tx,
            actor_id,
            "events.retention_days",
            &serde_json::json!(input.retention_days),
        )
        .await?;
        audit::record(
            tx,
            Some(actor_id),
            "settings.event_retention_updated",
            "application_settings",
            None,
            Some(serde_json::json!({ "retention_days": input.retention_days })),
        )
        .await
    })
    .await?;

    inertia::flash(
        "toast",
        "Retention preference saved. Event cleanup is not automated yet.",
    )?;
    Ok(Redirect::to("/settings"))
}

async fn save_application_setting(
    tx: &mut AnyTransaction<'_>,
    actor_id: i64,
    key: &str,
    value: &serde_json::Value,
) -> laravel::Result<()> {
    let serialized = value.to_string();
    db::query!(
        tx,
        "INSERT INTO application_settings (
            setting_key, setting_value, updated_by, created_at, updated_at
         )
         VALUES ({key}, CAST({serialized} AS JSON), {actor_id}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT (setting_key) DO UPDATE SET
            setting_value = EXCLUDED.setting_value,
            updated_by = EXCLUDED.updated_by,
            updated_at = CURRENT_TIMESTAMP"
    )
    .insert()
    .await?;
    Ok(())
}

#[laravel::input]
#[validate(authenticated)]
pub struct CreateUser {
    #[validate(required, max_length(120))]
    pub name: String,

    #[transform(lowercase)]
    #[validate(required, email, max_length(254), unique(User::email))]
    pub email: String,

    #[validate(required, password(min = 12), confirmed)]
    pub password: Password,

    #[validate(required)]
    pub role: String,
}

pub async fn create_user(
    Authenticated(actor): Authenticated<User>,
    Valid(input): Valid<CreateUser>,
) -> laravel::Result<Redirect> {
    actor.authorize(SentinelPolicy::manage_users, ()).await?;

    if !matches!(input.role.as_str(), "admin" | "security_analyst") {
        invalid!(role => "Choose a supported Sentinel role.");
    }

    let created = create!(User {
        name: input.name.trim(),
        email: input.email.as_str(),
        email_verified_at: None,
        password: &input.password,
        role: input.role.as_str(),
        is_active: true,
    })
    .await?;

    audit::record_event(
        Some(actor.id as i64),
        "user.created",
        "user",
        Some(created.id as i64),
        Some(serde_json::json!({ "role": input.role })),
    )
    .await?;

    inertia::flash("toast", "User account created.")?;
    Ok(Redirect::to("/settings"))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateUser {
    #[validate(required, max_length(120))]
    pub name: String,

    #[transform(lowercase)]
    #[validate(required, email, max_length(254))]
    pub email: String,

    #[validate(required)]
    pub role: String,

    pub is_active: bool,
}

pub async fn update_user(
    target: User,
    Authenticated(actor): Authenticated<User>,
    Valid(input): Valid<UpdateUser>,
) -> laravel::Result<Redirect> {
    actor.authorize(SentinelPolicy::manage_users, ()).await?;

    if !matches!(input.role.as_str(), "admin" | "security_analyst") {
        invalid!(role => "Choose a supported Sentinel role.");
    }

    if target.id == actor.id && (input.role != "admin" || !input.is_active) {
        invalid!(role => "You cannot remove your own administrator access.");
    }

    let user_id = target.id as i64;
    let actor_id = actor.id as i64;
    let role = input.role;
    let is_active = input.is_active;
    let name = input.name.trim();
    let email = input.email;

    db::transaction(async |tx| {
        let active_admins = db::query!(
            tx,
            "SELECT id FROM users
             WHERE role = 'admin' AND is_active = TRUE
             ORDER BY id ASC
             FOR UPDATE"
        )
        .select()
        .await?;

        let current = db::query!(tx, "SELECT role, is_active FROM users WHERE id = {user_id} FOR UPDATE")
            .select_one()
            .await?;
        let Some(current) = current else {
            laravel::abort!(404);
        };
        let was_active_admin: bool = current.try_get::<String>("role")? == "admin" && current.try_get("is_active")?;
        let remains_active_admin = role == "admin" && is_active;
        if was_active_admin && !remains_active_admin && active_admins.len() <= 1 {
            laravel::abort!(422, "At least one active administrator must remain.");
        }

        let duplicate = db::query!(
            tx,
            "SELECT id FROM users
             WHERE lower(email) = lower({email}) AND id <> {user_id}
             LIMIT 1"
        )
        .select_one()
        .await?;
        if duplicate.is_some() {
            laravel::abort!(422, "This email address is already registered.");
        }

        db::query!(
            tx,
            "UPDATE users
             SET name = {name}, email = {email}, role = {role}, is_active = {is_active},
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = {user_id}"
        )
        .update()
        .await?;

        audit::record(
            tx,
            Some(actor_id),
            "user.updated",
            "user",
            Some(user_id),
            Some(serde_json::json!({ "role": role, "is_active": is_active })),
        )
        .await
    })
    .await?;

    inertia::flash("toast", "User account updated.")?;
    Ok(Redirect::to("/settings"))
}

#[laravel::input]
#[validate(authenticated)]
pub struct ResetUserPassword {
    #[validate(required, password(min = 12), confirmed)]
    pub password: Password,
}

pub async fn reset_user_password(
    mut target: User,
    Authenticated(actor): Authenticated<User>,
    Valid(input): Valid<ResetUserPassword>,
) -> laravel::Result<Redirect> {
    actor.authorize(SentinelPolicy::manage_users, ()).await?;

    if target.id == actor.id {
        invalid!(password => "Use your profile page to change your own password.");
    }

    update!(target {
        password: &input.password
    })
    .await?;
    audit::record_event(
        Some(actor.id as i64),
        "user.password_reset_by_admin",
        "user",
        Some(target.id as i64),
        None,
    )
    .await?;

    inertia::flash(
        "toast",
        "Account password reset. Share the new credential only through an approved secure channel.",
    )?;
    Ok(Redirect::to("/settings"))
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

        audit::record(
            tx,
            Some(created_by),
            "source.created",
            "source",
            Some(source_id),
            Some(serde_json::json!({ "source_type": source_type, "environment": environment })),
        )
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
