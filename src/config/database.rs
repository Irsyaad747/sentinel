use laravel::config::Env;
use laravel::config::database::Database;

fn database(env: &Env) -> Database {
    Database::from_env(env)
}
