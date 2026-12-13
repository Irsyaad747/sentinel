use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("audit_logs", |table| {
            table.id();
            table.foreign_id("actor_id").nullable().references("users").null_on_delete();
            table.string("action").length(100);
            table.string("target_type").length(80);
            table.big_integer("target_id").nullable();
            table.json("metadata").nullable();
            table.timestamp("created_at");

            table.index(["created_at", "id"]);
            table.index(["actor_id", "created_at"]);
            table.index(["action", "created_at"]);
            table.index(["target_type", "target_id"]);
        })
        .await
}
