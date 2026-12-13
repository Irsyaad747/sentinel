use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("application_settings", |table| {
            table.id();
            table.string("setting_key").length(100).unique();
            table.json("setting_value");
            table.foreign_id("updated_by").nullable().references("users").null_on_delete();
            table.timestamps();

            table.index(["updated_by", "updated_at"]);
        })
        .await
}
