use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("alerts", |table| {
            table.id();
            table.foreign_id("detection_rule_id").constrained().restrict_on_delete();
            table.foreign_id("source_id").constrained().restrict_on_delete();
            table.foreign_id("first_event_id").references("security_events").restrict_on_delete();
            table.foreign_id("last_event_id").references("security_events").restrict_on_delete();
            table.string("fingerprint").length(64).unique();
            table.string("title").length(180);
            table.text("description");
            table.string("severity").length(16);
            table.string("status").length(20).default("New");
            table.big_integer("occurrence_count").default(1);
            table.json("details").nullable();
            table.foreign_id("assigned_to").nullable().references("users").null_on_delete();
            table.timestamp("acknowledged_at").nullable();
            table.timestamp("resolved_at").nullable();
            table.timestamp("first_seen_at");
            table.timestamp("last_seen_at");
            table.timestamps();

            table.index(["status", "severity", "last_seen_at"]);
            table.index(["source_id", "last_seen_at"]);
        })
        .await?;

    tx.schema()
        .create("alert_events", |table| {
            table.id();
            table.foreign_id("alert_id").constrained().cascade_on_delete();
            table.foreign_id("security_event_id").constrained().restrict_on_delete();
            table.timestamp("created_at");

            table.unique(["alert_id", "security_event_id"]);
            table.index(["security_event_id"]);
        })
        .await
}
