
use laravel::console::{Console, command};
use laravel::model::create;
use laravel::prelude::*;
use laravel::hash::Password;

use crate::models::User;

/// Create the first Sentinel administrator.
#[command("sentinel:admin:create")]
pub async fn bootstrap_admin(console: &mut Console) -> laravel::Result<()> {
    console.line("==========================================");
    console.line("       SENTINEL ADMINISTRATOR SETUP");
    console.line("==========================================");

    // Require a real interactive terminal.
    if !console.is_interactive() {
        console.error(
            "This command requires an interactive terminal."
        );
        return Ok(());
    }

    // Never allow this bootstrap command to create another admin.
    let admin_exists = User::query()
        .filter(User::role.eq("admin"))
        .exists()
        .await?;

    if admin_exists {
        console.error(
            "An administrator already exists. Bootstrap denied."
        );
        return Ok(());
    }

    console.new_line();

    // Administrator name.
    let name = console
        .ask("Administrator name")
        .required(true)
        .validate(|value: &String| {
            let length = value.trim().chars().count();

            if length == 0 || length > 120 {
                Err("Name must contain between 1 and 120 characters.")
            } else {
                Ok(())
            }
        })
        .await?;

    // Administrator email.
    let email = console
        .ask("Administrator email")
        .required(true)
        .validate(|value: &String| {
            let email = value.trim();

            let Some((local, domain)) = email.split_once('@') else {
                return Err("Enter a valid email address.");
            };

            if local.is_empty()
                || domain.is_empty()
                || !domain.contains('.')
                || email.chars().any(char::is_whitespace)
                || email.len() > 254
            {
                Err("Enter a valid email address.")
            } else {
                Ok(())
            }
        })
        .await?
        .trim()
        .to_lowercase();

    // Prevent duplicate email accounts.
    let email_exists = User::query()
        .filter(User::email.eq(email.as_str()))
        .exists()
        .await?;

    if email_exists {
        console.error(
            "This email address is already registered."
        );
        return Ok(());
    }

    // Collect and confirm the password without displaying it.
    let password = loop {
        let password = console
            .password("Administrator password")
            .required(true)
            .validate(|value: &String| {
                if value.chars().count() < 12 {
                    Err("Password must contain at least 12 characters.")
                } else if value.len() > 72 {
                    Err("Password must not exceed 72 bytes.")
                } else {
                    Ok(())
                }
            })
            .await?;

        let confirmation = console
            .password("Confirm administrator password")
            .required(true)
            .await?;

        if password == confirmation {
            break password;
        }

        console.warn("Passwords do not match. Please try again.");
    };

    if !console
        .confirm("Create the Sentinel Administrator?")
        .default(false)
        .await?
    {
        console.warn("Administrator creation cancelled.");
        return Ok(());
    }

    // Convert to Laravel's redacted Password type.
    let password = Password::from(password);

    // Create the administrator.
    let admin = create!(User {
        name: name.trim(),
        email: email.as_str(),
        email_verified_at: laravel::now(),
        password: &password,
        role: "admin",
        is_active: true,
    })
    .await?;

    console.new_line();
    console.success("Sentinel Administrator created successfully.");
    console.line(format!("Administrator ID: {}", admin.id));
    console.line(format!("Administrator email: {}", admin.email));
    console.line("Role: admin");
    console.line("Status: active");

    Ok(())
}
