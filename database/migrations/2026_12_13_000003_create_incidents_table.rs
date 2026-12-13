use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("incidents", |table| {
            table.id();
            table.string("title").length(180);
            table.text("description");
            table.string("severity").length(16);
            table.string("status").length(20).default("Open");
            table.foreign_id("assigned_to").nullable().references("users").null_on_delete();
            table.foreign_id("created_by").references("users").restrict_on_delete();
            table.timestamp("resolved_at").nullable();
            table.timestamps();

            table.index(["status", "severity", "updated_at"]);
            table.index(["assigned_to", "status"]);
        })
        .await?;

    tx.schema()
        .create("incident_alerts", |table| {
            table.id();
            table.foreign_id("incident_id").constrained().cascade_on_delete();
            table.foreign_id("alert_id").constrained().restrict_on_delete();
            table.foreign_id("linked_by").references("users").restrict_on_delete();
            table.timestamp("created_at");

            table.unique(["incident_id", "alert_id"]);
            table.index(["alert_id"]);
        })
        .await?;

    tx.schema()
        .create("incident_activities", |table| {
            table.id();
            table.foreign_id("incident_id").constrained().cascade_on_delete();
            table.foreign_id("actor_id").nullable().references("users").null_on_delete();
            table.string("action").length(80);
            table.text("note").nullable();
            table.timestamp("created_at");

            table.index(["incident_id", "created_at"]);
        })
        .await
}
