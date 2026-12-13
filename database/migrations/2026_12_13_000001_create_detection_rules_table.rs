use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("detection_rules", |table| {
            table.id();
            table.string("name").length(120).unique();
            table.text("description");
            table.string("rule_type").length(60);
            table.string("severity").length(16);
            table.json("conditions");
            table.boolean("is_enabled").default(true);
            table.boolean("is_system").default(true);
            table.timestamp("last_matched_at").nullable();
            table.big_integer("match_count").default(0);
            table.timestamps();

            table.index(["is_enabled", "rule_type"]);
        })
        .await?;

    laravel::db::query!(
        tx,
        "INSERT INTO detection_rules (
            name, description, rule_type, severity, conditions, is_enabled, is_system, match_count, created_at, updated_at
        ) VALUES
            (
                'Repeated Failed Login',
                'Detects multiple failed authentication events for the same actor from one source within a short window.',
                'failed_login_threshold',
                'High',
                json_build_object('threshold_count', 5, 'window_seconds', 300),
                TRUE, TRUE, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            ),
            (
                'Login After Multiple Failures',
                'Detects a successful authentication after repeated failures for the same actor and source.',
                'login_after_failures',
                'High',
                json_build_object('threshold_count', 5, 'window_seconds', 300),
                TRUE, TRUE, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            ),
            (
                'Disabled Account Login Attempt',
                'Detects authentication events explicitly reporting that the attempted account is disabled.',
                'disabled_account_login',
                'High',
                json_build_object(),
                TRUE, TRUE, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            ),
            (
                'Critical Security Event',
                'Creates an alert for each critical event accepted from an authorized source.',
                'critical_event',
                'Critical',
                json_build_object(),
                TRUE, TRUE, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            ),
            (
                'Suspicious Event Frequency',
                'Detects unusually high event volume from a single source within a short time window.',
                'event_frequency',
                'Medium',
                json_build_object('threshold_count', 100, 'window_seconds', 60),
                TRUE, TRUE, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            )"
    )
    .update()
    .await?;

    Ok(())
}
