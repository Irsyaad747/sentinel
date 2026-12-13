use laravel::db;
use laravel::queue::{Queueable, job};
use laravel::time::Timestamp;
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};

#[derive(Queueable)]
pub struct ProcessSecurityEvent {
    pub security_event_id: i64,
}

#[derive(db::FromRow)]
struct SecurityEvent {
    id: i64,
    source_id: i64,
    event_id: String,
    event_type: String,
    severity: String,
    message: String,
    payload: Option<Value>,
    received_at: Timestamp,
}

#[derive(db::FromRow)]
struct Rule {
    id: i64,
    name: String,
    rule_type: String,
    severity: String,
    conditions: Value,
}

#[derive(Serialize)]
struct AlertDetails<'a> {
    rule: &'a str,
    source_event_id: &'a str,
    message: &'a str,
    observed_count: Option<i64>,
    threshold: Option<i64>,
    window_seconds: Option<i64>,
    actor_fingerprint: Option<String>,
}

struct Match {
    fingerprint: String,
    title: String,
    description: String,
    details: String,
}

#[job]
impl ProcessSecurityEvent {
    pub async fn handle(self) -> laravel::Result<()> {
        let Some(event) = db::table("security_events")
            .find::<SecurityEvent>(self.security_event_id)
            .await?
        else {
            return Ok(());
        };

        let rules: Vec<Rule> = db::table("detection_rules")
            .filter(db::col("is_enabled").eq(true))
            .order_by("id")
            .get()
            .await?;

        for rule in rules {
            if let Some(matched) = evaluate(&rule, &event).await? {
                persist_match(&rule, &event, matched).await?;
            }
        }

        Ok(())
    }
}

async fn evaluate(rule: &Rule, event: &SecurityEvent) -> laravel::Result<Option<Match>> {
    let threshold = condition(&rule.conditions, "threshold_count", 5).clamp(1, 10_000);
    let window_seconds = condition(&rule.conditions, "window_seconds", 300).clamp(5, 86_400);
    let actor = actor_key(event.payload.as_ref());
    let actor_fingerprint = fingerprint(&actor);

    if actor.is_empty() && (is_failed_login(&event.event_type) || is_successful_login(&event.event_type)) {
        return Ok(None);
    }

    let matched = match rule.rule_type.as_str() {
        "critical_event" if event.severity == "Critical" => Some(Match {
            fingerprint: fingerprint(&format!("{}:{}", rule.id, event.id)),
            title: rule.name.clone(),
            description: event.message.clone(),
            details: details(rule, event, None, None, None, None)?,
        }),
        "disabled_account_login" if is_disabled_account_attempt(event) => Some(Match {
            fingerprint: fingerprint(&format!("{}:{}", rule.id, event.id)),
            title: rule.name.clone(),
            description: event.message.clone(),
            details: details(rule, event, None, None, None, None)?,
        }),
        "failed_login_threshold" if is_failed_login(&event.event_type) => {
            let (count, bucket) = count_matching_events(event, &actor, window_seconds, false).await?;
            if count >= threshold {
                Some(Match {
                    fingerprint: fingerprint(&format!(
                        "{}:{}:{}:{}",
                        rule.id, event.source_id, actor_fingerprint, bucket
                    )),
                    title: rule.name.clone(),
                    description: format!(
                        "{count} failed login events for the same actor and source within {window_seconds} seconds."
                    ),
                    details: details(
                        rule,
                        event,
                        Some(count),
                        Some(threshold),
                        Some(window_seconds),
                        Some(actor_fingerprint),
                    )?,
                })
            } else {
                None
            }
        }
        "login_after_failures" if is_successful_login(&event.event_type) => {
            let (count, _) = count_matching_events(event, &actor, window_seconds, true).await?;
            if count >= threshold {
                Some(Match {
                    fingerprint: fingerprint(&format!("{}:{}", rule.id, event.id)),
                    title: rule.name.clone(),
                    description: format!(
                        "Successful login followed {count} failed login events within {window_seconds} seconds."
                    ),
                    details: details(
                        rule,
                        event,
                        Some(count),
                        Some(threshold),
                        Some(window_seconds),
                        Some(actor_fingerprint),
                    )?,
                })
            } else {
                None
            }
        }
        "event_frequency" => {
            let (count, bucket) = count_source_events(event, window_seconds).await?;
            if count >= threshold {
                Some(Match {
                    fingerprint: fingerprint(&format!("{}:{}:{}", rule.id, event.source_id, bucket)),
                    title: rule.name.clone(),
                    description: format!("{count} events received from this source within {window_seconds} seconds."),
                    details: details(rule, event, Some(count), Some(threshold), Some(window_seconds), None)?,
                })
            } else {
                None
            }
        }
        _ => None,
    };

    Ok(matched)
}

async fn count_matching_events(
    event: &SecurityEvent,
    actor: &str,
    window_seconds: i64,
    failures_before_event: bool,
) -> laravel::Result<(i64, i64)> {
    let row = if failures_before_event {
        db::query!(
            "SELECT
                COUNT(*) AS total,
                FLOOR(EXTRACT(EPOCH FROM {event.received_at}) / {window_seconds})::BIGINT AS bucket
             FROM security_events
             WHERE source_id = {event.source_id}
               AND event_type IN (
                    'authentication.failed',
                    'authentication.login_failed',
                    'auth.login_failed',
                    'login.failed'
               )
               AND COALESCE(
                    payload->'actor'->>'name',
                    payload->'actor'->>'id',
                    payload->>'actor',
                    payload->>'username',
                    payload->>'source_ip',
                    ''
               ) = {actor}
               AND received_at >= {event.received_at} - ({window_seconds} * INTERVAL '1 second')
               AND received_at < {event.received_at}"
        )
        .select_one()
        .await?
    } else {
        db::query!(
            "SELECT
                COUNT(*) AS total,
                FLOOR(EXTRACT(EPOCH FROM {event.received_at}) / {window_seconds})::BIGINT AS bucket
             FROM security_events
             WHERE source_id = {event.source_id}
               AND event_type IN (
                    'authentication.failed',
                    'authentication.login_failed',
                    'auth.login_failed',
                    'login.failed'
               )
               AND COALESCE(
                    payload->'actor'->>'name',
                    payload->'actor'->>'id',
                    payload->>'actor',
                    payload->>'username',
                    payload->>'source_ip',
                    ''
               ) = {actor}
               AND received_at >= {event.received_at} - ({window_seconds} * INTERVAL '1 second')
               AND received_at <= {event.received_at}"
        )
        .select_one()
        .await?
    }
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Event threshold query returned no row")))?;

    Ok((row.try_get("total")?, row.try_get("bucket")?))
}

async fn count_source_events(event: &SecurityEvent, window_seconds: i64) -> laravel::Result<(i64, i64)> {
    let row = db::query!(
        "SELECT
            COUNT(*) AS total,
            FLOOR(EXTRACT(EPOCH FROM {event.received_at}) / {window_seconds})::BIGINT AS bucket
         FROM security_events
         WHERE source_id = {event.source_id}
           AND received_at >= {event.received_at} - ({window_seconds} * INTERVAL '1 second')
           AND received_at <= {event.received_at}"
    )
    .select_one()
    .await?
    .ok_or_else(|| laravel::Error::from(std::io::Error::other("Source frequency query returned no row")))?;

    Ok((row.try_get("total")?, row.try_get("bucket")?))
}

async fn persist_match(rule: &Rule, event: &SecurityEvent, matched: Match) -> laravel::Result<()> {
    let details = matched.details;
    let fingerprint = matched.fingerprint;
    let title = matched.title;
    let description = matched.description;
    let rule_id = rule.id;
    let source_id = event.source_id;
    let event_id = event.id;
    let severity = rule.severity.as_str();
    let received_at = event.received_at;

    db::transaction(async |tx| {
        let alert = db::query!(
            tx,
            "INSERT INTO alerts (
                detection_rule_id, source_id, first_event_id, last_event_id,
                fingerprint, title, description, severity, occurrence_count,
                details, first_seen_at, last_seen_at, created_at, updated_at
            )
            VALUES (
                {rule_id}, {source_id}, {event_id}, {event_id},
                {fingerprint}, {title}, {description}, {severity}, 0,
                CAST({details} AS JSON), {received_at}, {received_at},
                CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            )
            ON CONFLICT (fingerprint) DO UPDATE SET
                last_event_id = EXCLUDED.last_event_id,
                last_seen_at = GREATEST(alerts.last_seen_at, EXCLUDED.last_seen_at),
                updated_at = CURRENT_TIMESTAMP
            RETURNING id"
        )
        .select_one()
        .await?
        .ok_or_else(|| laravel::Error::from(std::io::Error::other("Alert upsert returned no row")))?;
        let alert_id: i64 = alert.try_get("id")?;

        let link = db::query!(
            tx,
            "INSERT INTO alert_events (alert_id, security_event_id, created_at)
             VALUES ({alert_id}, {event_id}, CURRENT_TIMESTAMP)
             ON CONFLICT (alert_id, security_event_id) DO NOTHING
             RETURNING id"
        )
        .select_one()
        .await?;

        if link.is_some() {
            db::query!(
                tx,
                "UPDATE alerts
                 SET occurrence_count = occurrence_count + 1,
                     first_seen_at = LEAST(first_seen_at, {received_at}),
                     last_seen_at = GREATEST(last_seen_at, {received_at}),
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = {alert_id}"
            )
            .update()
            .await?;

            db::query!(
                tx,
                "UPDATE detection_rules
                 SET match_count = match_count + 1,
                     last_matched_at = GREATEST(last_matched_at, {received_at}),
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = {rule_id}"
            )
            .update()
            .await?;
        }

        Ok(())
    })
    .await
}

fn condition(conditions: &Value, name: &str, default: i64) -> i64 {
    conditions.get(name).and_then(Value::as_i64).unwrap_or(default)
}

fn actor_key(payload: Option<&Value>) -> String {
    let payload = payload;
    let actor = payload.and_then(|payload| payload.get("actor"));
    actor
        .and_then(Value::as_str)
        .or_else(|| actor.and_then(|actor| actor.get("name")).and_then(Value::as_str))
        .or_else(|| actor.and_then(|actor| actor.get("id")).and_then(Value::as_str))
        .or_else(|| {
            payload
                .and_then(|payload| payload.get("username"))
                .and_then(Value::as_str)
        })
        .or_else(|| {
            payload
                .and_then(|payload| payload.get("source_ip"))
                .and_then(Value::as_str)
        })
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_default()
        .to_owned()
}

fn is_failed_login(event_type: &str) -> bool {
    matches!(
        event_type,
        "authentication.failed" | "authentication.login_failed" | "auth.login_failed" | "login.failed"
    )
}

fn is_successful_login(event_type: &str) -> bool {
    matches!(
        event_type,
        "authentication.succeeded" | "authentication.login_succeeded" | "auth.login_succeeded" | "login.succeeded"
    )
}

fn is_disabled_account_attempt(event: &SecurityEvent) -> bool {
    event.event_type == "authentication.disabled_account_login"
        || event
            .payload
            .as_ref()
            .and_then(|payload| payload.get("account_disabled"))
            .and_then(Value::as_bool)
            == Some(true)
}

fn details(
    rule: &Rule,
    event: &SecurityEvent,
    observed_count: Option<i64>,
    threshold: Option<i64>,
    window_seconds: Option<i64>,
    actor_fingerprint: Option<String>,
) -> laravel::Result<String> {
    Ok(serde_json::to_string(&AlertDetails {
        rule: &rule.rule_type,
        source_event_id: &event.event_id,
        message: &event.message,
        observed_count,
        threshold,
        window_seconds,
        actor_fingerprint,
    })?)
}

fn fingerprint(value: &str) -> String {
    hex::encode(Sha256::digest(value.as_bytes()))
}

#[cfg(test)]
mod tests {
    use super::{actor_key, condition, fingerprint, is_disabled_account_attempt, is_failed_login, is_successful_login};
    use serde_json::json;

    #[test]
    fn recognizes_explicit_authentication_event_types() {
        assert!(is_failed_login("authentication.failed"));
        assert!(is_successful_login("login.succeeded"));
        assert!(!is_failed_login("authentication.succeeded"));
    }

    #[test]
    fn ignores_untrusted_disabled_account_claims_unless_boolean_true() {
        let mut event = super::SecurityEvent {
            id: 1,
            source_id: 1,
            event_id: "test".to_owned(),
            event_type: "authentication.attempt".to_owned(),
            severity: "Medium".to_owned(),
            message: "test".to_owned(),
            payload: Some(json!({"account_disabled": "true"})),
            received_at: "2026-12-13T00:00:00Z".parse().unwrap(),
        };
        assert!(!is_disabled_account_attempt(&event));
        event.payload = Some(json!({"account_disabled": true}));
        assert!(is_disabled_account_attempt(&event));
    }

    #[test]
    fn actor_hashes_are_stable_and_configuration_has_safe_fallbacks() {
        assert_eq!(actor_key(Some(&json!({"username": "demo"}))), "demo");
        assert_eq!(actor_key(Some(&json!({"actor": {"name": "demo-user"}}))), "demo-user");
        assert_eq!(actor_key(Some(&json!({"source_ip": "192.0.2.10"}))), "192.0.2.10");
        assert!(fingerprint("actor").len() == 64);
        assert_eq!(condition(&json!({"threshold_count": 7}), "threshold_count", 5), 7);
        assert_eq!(condition(&json!({}), "window_seconds", 300), 300);
    }
}
