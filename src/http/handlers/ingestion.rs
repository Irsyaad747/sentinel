use laravel::db;
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use serde_json::{Value, json};

use crate::actions::source_tokens::parse_source_token;
use crate::jobs::ProcessSecurityEvent;

// =========================================================
// EVENT INPUT
// =========================================================

#[laravel::input]
#[validate(anyone)]
pub struct IngestEvent {
    #[validate(required, max_length(100))]
    pub event_id: String,

    #[validate(required, max_length(120))]
    pub event_type: String,

    #[validate(required, max_length(16))]
    pub severity: String,

    #[validate(required, max_length(2000))]
    pub message: String,

    #[serde(default)]
    pub payload: Option<Value>,
}

// =========================================================
// EVENT INGESTION
// =========================================================

pub async fn store(request: Request) -> laravel::Result<Json<Value>> {
    // -----------------------------------------------------
    // 1. Extract bearer token
    // -----------------------------------------------------

    let bearer = request.bearer_token().unwrap_or_default();

    let Some(parsed_token) = parse_source_token(bearer) else {
        laravel::abort!(401, "Invalid source token.");
    };

    let token_id = parsed_token.token_id().to_owned();

    // -----------------------------------------------------
    // 2. Find credential and source
    // -----------------------------------------------------

    let credential = db::query!(
        "SELECT
            st.source_id,
            st.token_hash,
            (st.revoked_at IS NOT NULL) AS is_revoked,
            COALESCE(
                st.expires_at <= CURRENT_TIMESTAMP,
                FALSE
            ) AS is_expired,
            s.is_active AS source_is_active
        FROM source_tokens st
        INNER JOIN sources s
            ON s.id = st.source_id
        WHERE st.token_id = {token_id}"
    )
    .select_one()
    .await?
    .or_abort(401)?;

    let token_hash: String = credential.try_get("token_hash")?;
    let is_revoked: bool = credential.try_get("is_revoked")?;
    let is_expired: bool = credential.try_get("is_expired")?;
    let source_is_active: bool = credential.try_get("source_is_active")?;

    // -----------------------------------------------------
    // 3. Verify credential
    // -----------------------------------------------------

    if !parsed_token.verify_hash(&token_hash) || is_revoked || is_expired || !source_is_active {
        laravel::abort!(401, "Invalid or inactive source token.");
    }

    // -----------------------------------------------------
    // 4. Rate limiting
    // -----------------------------------------------------

    let rate_key = format!("sentinel:ingestion:{token_id}");
    let limit = Limit::per_minute(120);

    rate_limit::check(&rate_key, limit).await??;
    rate_limit::hit(&rate_key, limit).await?;

    // -----------------------------------------------------
    // 5. Validate JSON request
    // -----------------------------------------------------

    let input: IngestEvent = request.validate().await?;

    let event_id = input.event_id.trim().to_owned();
    let event_type = input.event_type.trim().to_owned();
    let message = input.message.trim().to_owned();

    if event_id.is_empty() || event_type.is_empty() || message.is_empty() {
        laravel::abort!(422, "Event fields cannot be empty.");
    }

    // -----------------------------------------------------
    // 6. Normalize severity
    // -----------------------------------------------------

    let severity = match input.severity.trim().to_ascii_lowercase().as_str() {
        "informational" => "Informational",
        "low" => "Low",
        "medium" => "Medium",
        "high" => "High",
        "critical" => "Critical",
        _ => {
            laravel::abort!(422, "Invalid event severity.");
        }
    };

    // -----------------------------------------------------
    // 7. Serialize optional JSON payload
    // -----------------------------------------------------

    let payload_json = input.payload.map(|value| value.to_string());

    if payload_json.as_ref().is_some_and(|value| value.len() > 32 * 1024) {
        laravel::abort!(413, "Event payload exceeds 32 KB.");
    }

    // -----------------------------------------------------
    // 8. Persist event atomically
    // -----------------------------------------------------

    let (source_id, security_event_id, inserted_new) = db::transaction(async |tx| {
        // Recheck authorization while holding shared row locks.
        // This prevents a concurrent token revocation or source
        // deactivation from racing with event persistence.

        let current = db::query!(
            tx,
            "SELECT
                st.source_id,
                st.token_hash,
                (st.revoked_at IS NOT NULL) AS is_revoked,
                COALESCE(
                    st.expires_at <= CURRENT_TIMESTAMP,
                    FALSE
                ) AS is_expired,
                s.is_active AS source_is_active
            FROM source_tokens st
            INNER JOIN sources s
                ON s.id = st.source_id
            WHERE st.token_id = {token_id}
            FOR SHARE OF st, s"
        )
        .select_one()
        .await?
        .or_abort(401)?;

        let source_id: i64 = current.try_get("source_id")?;
        let current_hash: String = current.try_get("token_hash")?;
        let revoked: bool = current.try_get("is_revoked")?;
        let expired: bool = current.try_get("is_expired")?;
        let active: bool = current.try_get("source_is_active")?;

        if !parsed_token.verify_hash(&current_hash) || revoked || expired || !active {
            laravel::abort!(401, "Invalid or inactive source token.");
        }

        // Insert only if this source has not received this event ID.
        let inserted = db::query!(
            tx,
            "INSERT INTO security_events (
                source_id,
                event_id,
                event_type,
                severity,
                message,
                payload,
                received_at
            )
            VALUES (
                {source_id},
                {event_id},
                {event_type},
                {severity},
                {message},
                CAST({payload_json} AS JSON),
                CURRENT_TIMESTAMP
            )
            ON CONFLICT (source_id, event_id)
            DO NOTHING
            RETURNING id"
        )
        .select_one()
        .await?;

        let inserted_new = inserted.is_some();
        let security_event_id = match inserted {
            Some(row) => row.try_get("id")?,
            None => db::query!(
                tx,
                "SELECT id FROM security_events
                 WHERE source_id = {source_id} AND event_id = {event_id}"
            )
            .select_one()
            .await?
            .ok_or_else(|| laravel::Error::from(std::io::Error::other("Duplicate event disappeared")))?
            .try_get("id")?,
        };

        let total_increment: i64 = if inserted_new { 1 } else { 0 };

        // Source activity is refreshed even on a duplicate retry.
        // Event count increases only for a new event.
        db::query!(
            tx,
            "UPDATE sources
             SET
                last_seen_at = CURRENT_TIMESTAMP,
                total_events = total_events + {total_increment},
                updated_at = CURRENT_TIMESTAMP
             WHERE id = {source_id}"
        )
        .update()
        .await?;

        db::query!(
            tx,
            "UPDATE source_tokens
             SET
                last_used_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
             WHERE token_id = {token_id}"
        )
        .update()
        .await?;

        Ok((source_id, security_event_id, inserted_new))
    })
    .await?;

    ProcessSecurityEvent { security_event_id }.dispatch().await?;

    // -----------------------------------------------------
    // 9. API response
    // -----------------------------------------------------

    Ok(Json(json!({
        "accepted": true,
        "duplicate": !inserted_new,
        "event_id": event_id,
        "source_id": source_id
    })))
}
