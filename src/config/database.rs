use laravel::config::database::Database;
use laravel::config::{self, Env};

fn database(env: &Env) -> Database {
    Database::from_env(env)
}