use app::actions::source_tokens::generate_source_token;
use app::models::User;
use laravel::db::{self, col, values};
use laravel::testing::prelude::*;

// =========================================================
// TEST FIXTURES
// =========================================================

#[derive(Clone, Copy, PartialEq, Eq)]
enum FixtureState {
    Active,
    Revoked,
    Expired,
    Inactive,
}

async fn create_source_fixture(state: FixtureState) -> laravel::Result<(i64, String)> {
    // Create an owner for the source.
    let user = User::factory().create().await?;

    let source_active = !matches!(state, FixtureState::Inactive);

    // Create source record.
    let source_id: i64 = db::table("sources")
        .insert_get_id(
            values! {
                created_by: user.id as i64,
                name: "Ingestion Test Source",
                source_type: "Linux Server",
                environment: "Development",
                ip_address: "192.0.2.10",
                is_active: source_active,
                total_events: 0_i64,
            },
            "id",
        )
        .await?;

    // Generate a genuine source token.
    let generated = generate_source_token()?;

    let token_id = generated.token_id.as_str();
    let token_hash = generated.token_hash.as_str();

    // Store only identifier and SHA-256 hash.
    db::table("source_tokens")
        .insert(values! {
            source_id: source_id,
            created_by: user.id as i64,
            token_id: token_id,
            token_hash: token_hash,
        })
        .await?;

    // Change credential state when needed.
    match state {
        FixtureState::Active | FixtureState::Inactive => {}

        FixtureState::Revoked => {
            db::query!(
                "UPDATE source_tokens
                 SET revoked_at = CURRENT_TIMESTAMP
                 WHERE token_id = {token_id}"
            )
            .update()
            .await?;
        }

        FixtureState::Expired => {
            db::query!(
                "UPDATE source_tokens
                 SET expires_at = CURRENT_TIMESTAMP - INTERVAL '1 minute'
                 WHERE token_id = {token_id}"
            )
            .update()
            .await?;
        }
    }

    // Return plaintext only to the test client.
    Ok((source_id, generated.plaintext))
}

// =========================================================
// VALID EVENT FIXTURE
// =========================================================

fn valid_event(event_id: &str) -> serde_json::Value {
    json!({
        "event_id": event_id,
        "event_type": "authentication.failed",
        "severity": "High",
        "message": "Multiple failed login attempts detected",
        "payload": {
            "username": "test-user",
            "failed_attempts": 12,
            "source_ip": "192.0.2.10"
        }
    })
}

// =========================================================
// 1. MISSING TOKEN
// =========================================================

#[laravel::test]
async fn ingestion_rejects_missing_bearer_token(app: Application) {
    app.post("/api/v1/events")
        .json(valid_event("missing-token-001"))
        .await
        .assert_unauthorized();
}

// =========================================================
// 2. MALFORMED TOKEN
// =========================================================

#[laravel::test]
async fn ingestion_rejects_malformed_token(app: Application) {
    app.post("/api/v1/events")
        .token("not-a-valid-source-token")
        .json(valid_event("malformed-token-001"))
        .await
        .assert_unauthorized();
}

// =========================================================
// 3. UNKNOWN TOKEN IDENTIFIER
// =========================================================

#[laravel::test]
async fn ingestion_rejects_unknown_token_identifier(app: Application) {
    let unknown_token = format!("snt_{}_{}", "a".repeat(24), "b".repeat(64));

    app.post("/api/v1/events")
        .token(&unknown_token)
        .json(valid_event("unknown-token-001"))
        .await
        .assert_unauthorized();
}

// =========================================================
// 4. WRONG SECRET
// =========================================================

#[laravel::test]
async fn ingestion_rejects_wrong_token_secret(app: Application) -> laravel::Result<()> {
    let (_source_id, valid_token) = create_source_fixture(FixtureState::Active).await?;

    let token_id = valid_token.split('_').nth(1).expect("token identifier missing");

    let wrong_token = format!("snt_{}_{}", token_id, "0".repeat(64));

    app.post("/api/v1/events")
        .token(&wrong_token)
        .json(valid_event("wrong-secret-001"))
        .await
        .assert_unauthorized();

    Ok(())
}

// =========================================================
// 5. REVOKED TOKEN
// =========================================================

#[laravel::test]
async fn ingestion_rejects_revoked_token(app: Application) -> laravel::Result<()> {
    let (_source_id, token) = create_source_fixture(FixtureState::Revoked).await?;

    app.post("/api/v1/events")
        .token(&token)
        .json(valid_event("revoked-token-001"))
        .await
        .assert_unauthorized();

    Ok(())
}

// =========================================================
// 6. EXPIRED TOKEN
// =========================================================

#[laravel::test]
async fn ingestion_rejects_expired_token(app: Application) -> laravel::Result<()> {
    let (_source_id, token) = create_source_fixture(FixtureState::Expired).await?;

    app.post("/api/v1/events")
        .token(&token)
        .json(valid_event("expired-token-001"))
        .await
        .assert_unauthorized();

    Ok(())
}

// =========================================================
// 7. INACTIVE SOURCE
// =========================================================

#[laravel::test]
async fn ingestion_rejects_token_from_inactive_source(app: Application) -> laravel::Result<()> {
    let (_source_id, token) = create_source_fixture(FixtureState::Inactive).await?;

    app.post("/api/v1/events")
        .token(&token)
        .json(valid_event("inactive-source-001"))
        .await
        .assert_unauthorized();

    Ok(())
}

// =========================================================
// 8. INVALID SEVERITY
// =========================================================

#[laravel::test]
async fn ingestion_rejects_invalid_severity(app: Application) -> laravel::Result<()> {
    let (_source_id, token) = create_source_fixture(FixtureState::Active).await?;

    let payload = json!({
        "event_id": "invalid-severity-001",
        "event_type": "authentication.failed",
        "severity": "extreme",
        "message": "Invalid severity test",
        "payload": {}
    });

    app.post("/api/v1/events")
        .token(&token)
        .json(payload)
        .await
        .assert_unprocessable();

    Ok(())
}

// =========================================================
// 9. OVERSIZED PAYLOAD
// =========================================================

#[laravel::test]
async fn ingestion_rejects_payload_larger_than_32_kb(app: Application) -> laravel::Result<()> {
    let (_source_id, token) = create_source_fixture(FixtureState::Active).await?;

    let large_payload = "x".repeat(33 * 1024);

    let payload = json!({
        "event_id": "oversized-payload-001",
        "event_type": "authentication.failed",
        "severity": "High",
        "message": "Oversized payload test",
        "payload": {
            "data": large_payload
        }
    });

    app.post("/api/v1/events")
        .token(&token)
        .json(payload)
        .await
        .assert_status(413);

    Ok(())
}

// =========================================================
// 10. VALID EVENT PERSISTENCE
// =========================================================

#[laravel::test]
async fn ingestion_accepts_valid_event_and_updates_source(app: Application) -> laravel::Result<()> {
    let (source_id, token) = create_source_fixture(FixtureState::Active).await?;

    app.post("/api/v1/events")
        .token(&token)
        .json(valid_event("valid-event-001"))
        .await
        .assert_ok()
        .assert_json(json!({
            "accepted": true,
            "duplicate": false,
            "event_id": "valid-event-001",
            "source_id": source_id
        }));

    // Verify persisted event.
    app.assert_database_has(
        "security_events",
        json!({
            "source_id": source_id,
            "event_id": "valid-event-001",
            "event_type": "authentication.failed",
            "severity": "High"
        }),
    )
    .await;

    // Verify source event counter.
    app.assert_database_has(
        "sources",
        json!({
            "id": source_id,
            "total_events": 1
        }),
    )
    .await;

    Ok(())
}

// =========================================================
// 11. DUPLICATE EVENT
// =========================================================

#[laravel::test]
async fn ingestion_deduplicates_repeated_events(app: Application) -> laravel::Result<()> {
    let (source_id, token) = create_source_fixture(FixtureState::Active).await?;

    let payload = valid_event("duplicate-event-001");

    // First request.
    app.post("/api/v1/events")
        .token(&token)
        .json(payload.clone())
        .await
        .assert_ok()
        .assert_json(json!({
            "accepted": true,
            "duplicate": false,
            "event_id": "duplicate-event-001",
            "source_id": source_id
        }));

    // Repeated request with the same event ID.
    app.post("/api/v1/events")
        .token(&token)
        .json(payload)
        .await
        .assert_ok()
        .assert_json(json!({
            "accepted": true,
            "duplicate": true,
            "event_id": "duplicate-event-001",
            "source_id": source_id
        }));

    // Exactly one event must exist.
    let event_count: u64 = db::table("security_events")
        .filter(col("source_id").eq(source_id) & col("event_id").eq("duplicate-event-001"))
        .count()
        .await?;

    assert_eq!(event_count, 1);

    // total_events must not count the duplicate.
    let total_events: Option<i64> = db::table("sources")
        .filter(col("id").eq(source_id))
        .value("total_events")
        .await?;

    assert_eq!(total_events, Some(1));

    Ok(())
}
