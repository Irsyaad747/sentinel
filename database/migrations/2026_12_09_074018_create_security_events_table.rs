use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("security_events", |table| {
            table.id();

            // Keep the source reference intact for event history.
            // Do not cascade-delete security events.
            table.foreign_id("source_id").constrained();

            // Idempotency key supplied by the source agent.
            table.string("event_id").length(100);

            table.string("event_type").length(120);
            table.string("severity").length(16);

            table.text("message");

            // Additional event fields.
            table.json("payload").nullable();

            // Assigned by Sentinel, not the source agent.
            table.timestamp("received_at");

            // Each source may send an event ID only once.
            table.unique(["source_id", "event_id"]);

            // Query indexes for the event explorer.
            table.index(["source_id", "received_at"]);
            table.index(["severity", "received_at"]);
            table.index(["event_type", "received_at"]);
        })
        .await
}