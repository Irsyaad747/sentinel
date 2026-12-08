use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("sources", |table| {
            table.id();

            table.foreign_id("created_by").references("users");

            table.string("name").length(120);
            table.string("source_type").length(60);
            table.string("environment").length(20);
            table.string("ip_address").length(45);

            table.boolean("is_active").default(true);

            table.timestamp("last_seen_at").nullable();

            table.big_integer("total_events").default(0);

            table.timestamps();

            table.index(["is_active", "created_at"]);
        })
        .await
}