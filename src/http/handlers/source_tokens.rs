use laravel::db;
use laravel::inertia;
use laravel::prelude::*;

use crate::actions::audit;
use crate::actions::source_tokens::generate_source_token;
use crate::models::{Source, User};
use crate::policies::SentinelPolicy;

pub async fn store(source: Source, Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::manage_sources, ()).await?;

    let generated = generate_source_token()?;
    let source_id = source.id as i64;
    let created_by = user.id as i64;
    let token_id = &generated.token_id;
    let token_hash = &generated.token_hash;

    db::transaction(async |tx| {
        db::query!(tx, "SELECT id FROM sources WHERE id = {source_id} FOR UPDATE")
            .select()
            .await?;

        db::query!(
            tx,
            "UPDATE source_tokens
             SET revoked_at = CURRENT_TIMESTAMP,
                 updated_at = CURRENT_TIMESTAMP
             WHERE source_id = {source_id}
               AND revoked_at IS NULL"
        )
        .update()
        .await?;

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
            "source.token_rotated",
            "source",
            Some(source_id),
            None,
        )
        .await
    })
    .await?;

    inertia::flash("source_token_source_id", format!("SRC-{:03}", source.id))?;
    inertia::flash("source_token_title", "Token rotated — copy your new token")?;
    inertia::flash("source_token", &generated.plaintext)?;
    inertia::flash(
        "source_token_warning",
        "The previous token has been revoked. Copy this new token now; it will not be shown again.",
    )?;
    inertia::flash("toast", "Source token rotated successfully.")?;

    Ok(Redirect::to("/sources"))
}

pub async fn destroy(source: Source, Authenticated(user): Authenticated<User>) -> laravel::Result<Redirect> {
    user.authorize(SentinelPolicy::manage_sources, ()).await?;

    let source_id = source.id as i64;
    let actor_id = user.id as i64;

    db::transaction(async |tx| {
        db::query!(tx, "SELECT id FROM sources WHERE id = {source_id} FOR UPDATE")
            .select()
            .await?;

        db::query!(
            tx,
            "UPDATE source_tokens
             SET revoked_at = CURRENT_TIMESTAMP,
                 updated_at = CURRENT_TIMESTAMP
             WHERE source_id = {source_id}
               AND revoked_at IS NULL"
        )
        .update()
        .await?;

        audit::record(
            tx,
            Some(actor_id),
            "source.tokens_revoked",
            "source",
            Some(source_id),
            None,
        )
        .await
    })
    .await?;

    inertia::flash("toast", "Active source tokens have been revoked.")?;

    Ok(Redirect::to("/sources"))
}
