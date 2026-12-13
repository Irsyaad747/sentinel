mod bootstrap_admin;
mod inspire;

use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule
        .call(prune_expired_events)
        .daily_at("02:00")
        .without_overlapping();
}

async fn prune_expired_events() -> laravel::Result<()> {
    crate::actions::event_retention::prune_expired_events().await?;
    Ok(())
}
