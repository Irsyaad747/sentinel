use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::models::User;
use crate::policies::SentinelPolicy;

#[laravel::query]
pub struct DashboardFilters {
    pub range: Option<String>,
}

#[laravel::auth::page(home)]
pub async fn show(user: Authenticated<User>, Query(filters): Query<DashboardFilters>) -> laravel::Result<Page> {
    user.authorize(SentinelPolicy::view_dashboard, ()).await?;

    let range = filters
        .range
        .filter(|value| matches!(value.as_str(), "24h" | "7d" | "30d"))
        .unwrap_or_else(|| "24h".to_owned());
    let (range_seconds, bucket_count, bucket_seconds, bucket_format, bucket_unit) = match range.as_str() {
        "7d" => (604_800_i64, 7_i64, 86_400_i64, "Dy", "day"),
        "30d" => (2_592_000_i64, 30_i64, 86_400_i64, "Mon DD", "day"),
        _ => (86_400_i64, 24_i64, 3_600_i64, "HH24:00", "hour"),
    };

    let metrics_row = db::query!(
        "WITH bounds AS (
            SELECT CURRENT_TIMESTAMP - ({range_seconds} * INTERVAL '1 second') AS cutoff
         )
         SELECT
            (SELECT count(*) FROM security_events e, bounds b WHERE e.received_at >= b.cutoff) AS total_events,
            (SELECT count(*) FROM security_events e WHERE e.received_at >= CURRENT_DATE) AS events_today,
            (SELECT count(*) FROM security_events e, bounds b WHERE e.received_at >= b.cutoff AND e.severity = 'Critical') AS critical_events,
            (SELECT count(*) FROM security_events e, bounds b WHERE e.received_at >= b.cutoff AND e.severity = 'High') AS high_events,
            (SELECT count(*) FROM alerts a WHERE a.status <> 'Resolved') AS open_alerts,
            (SELECT count(*) FROM alerts a WHERE a.status <> 'Resolved' AND a.severity = 'Critical') AS critical_alerts,
            (SELECT count(*) FROM incidents i WHERE i.status <> 'Resolved') AS active_incidents,
            (SELECT count(*) FROM sources) AS registered_sources,
            (SELECT count(*) FROM sources s WHERE s.is_active = TRUE
                AND s.last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '5 minutes') AS healthy_sources,
            (SELECT count(*) FROM sources s WHERE s.is_active = TRUE
                AND s.last_seen_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes'
                AND s.last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '1 hour') AS warning_sources,
            (SELECT count(*) FROM sources s WHERE s.is_active = FALSE OR s.last_seen_at IS NULL
                OR s.last_seen_at < CURRENT_TIMESTAMP - INTERVAL '1 hour') AS offline_sources"
    )
    .select_one()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Dashboard metrics query returned no row")))?;

    let metrics = serde_json::json!({
        "totalEvents": metrics_row.try_get::<i64>("total_events")?,
        "eventsToday": metrics_row.try_get::<i64>("events_today")?,
        "criticalEvents": metrics_row.try_get::<i64>("critical_events")?,
        "highEvents": metrics_row.try_get::<i64>("high_events")?,
        "openAlerts": metrics_row.try_get::<i64>("open_alerts")?,
        "criticalAlerts": metrics_row.try_get::<i64>("critical_alerts")?,
        "activeIncidents": metrics_row.try_get::<i64>("active_incidents")?,
        "registeredSources": metrics_row.try_get::<i64>("registered_sources")?,
        "healthySources": metrics_row.try_get::<i64>("healthy_sources")?,
        "warningSources": metrics_row.try_get::<i64>("warning_sources")?,
        "offlineSources": metrics_row.try_get::<i64>("offline_sources")?,
    });

    let trend_rows = db::query!(
        "WITH buckets AS (
            SELECT generate_series(
                date_trunc({bucket_unit}, CURRENT_TIMESTAMP)
                    - ({bucket_seconds} * ({bucket_count} - 1) * INTERVAL '1 second'),
                date_trunc({bucket_unit}, CURRENT_TIMESTAMP),
                ({bucket_seconds} * INTERVAL '1 second')
            ) AS bucket
         )
         SELECT to_char(b.bucket, {bucket_format}) AS label, count(e.id) AS events
         FROM buckets b
         LEFT JOIN security_events e
           ON e.received_at >= b.bucket
          AND e.received_at < b.bucket + ({bucket_seconds} * INTERVAL '1 second')
         GROUP BY b.bucket
         ORDER BY b.bucket"
    )
    .select()
    .await?;
    let trend = trend_rows
        .into_iter()
        .map(|row| {
            Ok(serde_json::json!({
                "label": row.try_get::<String>("label")?,
                "events": row.try_get::<i64>("events")?,
            }))
        })
        .collect::<laravel::Result<Vec<_>>>()?;

    let severity_rows = db::query!(
        "SELECT e.severity AS name, count(*) AS value
         FROM security_events e
         WHERE e.received_at >= CURRENT_TIMESTAMP - ({range_seconds} * INTERVAL '1 second')
         GROUP BY e.severity
         ORDER BY CASE e.severity
            WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 WHEN 'Medium' THEN 3
            WHEN 'Low' THEN 4 WHEN 'Informational' THEN 5 ELSE 6 END"
    )
    .select()
    .await?;
    let severity_distribution = severity_rows
        .into_iter()
        .map(|row| {
            Ok(serde_json::json!({
                "name": row.try_get::<String>("name")?,
                "value": row.try_get::<i64>("value")?,
            }))
        })
        .collect::<laravel::Result<Vec<_>>>()?;

    let category_rows = db::query!(
        "SELECT CASE
            WHEN event_type LIKE 'authentication.%' OR event_type LIKE 'auth.%' THEN 'Authentication'
            WHEN event_type LIKE 'network.%' THEN 'Network'
            WHEN event_type LIKE 'application.%' THEN 'Application'
            WHEN event_type LIKE 'access.%' OR event_type LIKE 'identity.%' THEN 'Access Control'
            WHEN event_type LIKE 'system.%' THEN 'System'
            ELSE 'Other'
         END AS name, count(*) AS value
         FROM security_events
         WHERE received_at >= CURRENT_TIMESTAMP - ({range_seconds} * INTERVAL '1 second')
         GROUP BY name ORDER BY value DESC, name ASC
         LIMIT 6"
    )
    .select()
    .await?;
    let mut categories = Vec::with_capacity(category_rows.len());
    for row in category_rows {
        let value: i64 = row.try_get("value")?;
        categories.push(serde_json::json!({
            "name": row.try_get::<String>("name")?,
            "value": value,
        }));
    }
    let category_total: i64 = categories
        .iter()
        .filter_map(|category| category.get("value").and_then(serde_json::Value::as_i64))
        .sum();
    for category in &mut categories {
        let value = category.get("value").and_then(serde_json::Value::as_i64).unwrap_or(0);
        category["percentage"] = serde_json::json!(if category_total == 0 {
            0
        } else {
            ((value * 100) / category_total) as u8
        });
    }

    let event_rows = db::query!(
        "SELECT e.id, e.event_id, e.event_type, e.severity, e.message, e.payload, e.received_at,
            s.name AS source_name
         FROM security_events e
         JOIN sources s ON s.id = e.source_id
         ORDER BY e.received_at DESC, e.id DESC
         LIMIT 5"
    )
    .select()
    .await?;
    let mut recent_events = Vec::with_capacity(event_rows.len());
    for row in event_rows {
        let id: i64 = row.try_get("id")?;
        let timestamp: laravel::time::Timestamp = row.try_get("received_at")?;
        recent_events.push(serde_json::json!({
            "id": row.try_get::<String>("event_id")?,
            "databaseId": id,
            "timestamp": timestamp.to_string(),
            "severity": row.try_get::<String>("severity")?,
            "eventType": row.try_get::<String>("event_type")?,
            "description": row.try_get::<String>("message")?,
            "source": row.try_get::<String>("source_name")?,
            "rawPayload": row.try_get::<Option<serde_json::Value>>("payload")?.unwrap_or(serde_json::Value::Null),
        }));
    }

    let alert_rows = db::query!(
        "SELECT a.id, a.title, a.severity, a.status, a.last_seen_at, s.name AS source_name
         FROM alerts a JOIN sources s ON s.id = a.source_id
         WHERE a.status <> 'Resolved'
         ORDER BY CASE a.severity WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 ELSE 3 END,
            a.last_seen_at DESC, a.id DESC
         LIMIT 4"
    )
    .select()
    .await?;
    let mut recent_alerts = Vec::with_capacity(alert_rows.len());
    for row in alert_rows {
        let id: i64 = row.try_get("id")?;
        let last_seen: laravel::time::Timestamp = row.try_get("last_seen_at")?;
        recent_alerts.push(serde_json::json!({
            "id": format!("ALR-{id:06}"),
            "title": row.try_get::<String>("title")?,
            "severity": row.try_get::<String>("severity")?,
            "status": row.try_get::<String>("status")?,
            "lastSeen": last_seen.to_string(),
            "source": row.try_get::<String>("source_name")?,
        }));
    }

    let sources_rows = db::query!(
        "SELECT id, name,
            CASE
                WHEN is_active = FALSE OR last_seen_at IS NULL
                    OR last_seen_at < CURRENT_TIMESTAMP - INTERVAL '1 hour' THEN 'Offline'
                WHEN last_seen_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes' THEN 'Warning'
                ELSE 'Healthy'
            END AS health
         FROM sources ORDER BY last_seen_at DESC NULLS LAST, id DESC LIMIT 5"
    )
    .select()
    .await?;
    let mut source_health = Vec::with_capacity(sources_rows.len());
    for row in sources_rows {
        let id: i64 = row.try_get("id")?;
        source_health.push(serde_json::json!({
            "id": format!("SRC-{id:03}"),
            "name": row.try_get::<String>("name")?,
            "status": row.try_get::<String>("health")?,
        }));
    }

    Ok(inertia::render(
        "Sentinel/Overview",
        props! {
            range => range,
            metrics => metrics,
            trend => trend,
            severity_distribution => severity_distribution,
            category_distribution => categories,
            recent_events => recent_events,
            recent_alerts => recent_alerts,
            source_health => source_health,
        },
    ))
}
