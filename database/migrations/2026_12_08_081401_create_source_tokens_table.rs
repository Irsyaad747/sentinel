use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("source_tokens", |table| {
            table.id();

            table
                .foreign_id("source_id")
                .constrained()
                .cascade_on_delete();

            table.foreign_id("created_by").references("users");

            table.string("token_id").length(24).unique();
            table.string("token_hash").length(64);

            table.string("label").length(100).nullable();

            table.timestamp("last_used_at").nullable();
            table.timestamp("expires_at").nullable();
            table.timestamp("revoked_at").nullable();

            table.timestamps();

            table.index(["source_id", "revoked_at"]);
        })
        .await
}