use std::{env, error::Error, time::Duration};

use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::time::sleep;
use uuid::Uuid;

#[derive(Debug)]
struct Config {
    ingest_url: Url,
    token: String,
    count: usize,
    interval: Duration,
    duplicate_first: bool,
    agent_name: String,
}

#[derive(Debug, Serialize, Clone)]
struct EventRequest {
    event_id: String,
    event_type: String,
    severity: String,
    message: String,
    payload: Value,
}

#[derive(Debug, Deserialize)]
struct IngestResponse {
    accepted: bool,
    duplicate: bool,
    event_id: String,
    source_id: i64,
}

#[derive(Debug)]
struct Scenario {
    event_type: &'static str,
    severity: &'static str,
    message: &'static str,
    username: &'static str,
    source_ip: &'static str,
}

const SCENARIOS: &[Scenario] = &[
    Scenario {
        event_type: "authentication.failed",
        severity: "High",
        message: "Multiple failed login attempts detected",
        username: "demo-user",
        source_ip: "192.0.2.20",
    },
    Scenario {
        event_type: "authentication.success",
        severity: "Informational",
        message: "A user authenticated successfully",
        username: "demo-user",
        source_ip: "192.0.2.21",
    },
    Scenario {
        event_type: "process.suspicious",
        severity: "Critical",
        message: "A simulated suspicious process was observed",
        username: "service-account",
        source_ip: "192.0.2.22",
    },
    Scenario {
        event_type: "service.health_changed",
        severity: "Medium",
        message: "A monitored service changed health state",
        username: "system",
        source_ip: "192.0.2.23",
    },
    Scenario {
        event_type: "firewall.policy_changed",
        severity: "Medium",
        message: "A firewall policy change was recorded",
        username: "admin-demo",
        source_ip: "192.0.2.24",
    },
    Scenario {
        event_type: "privileged_action.detected",
        severity: "High",
        message: "A privileged administrative action was recorded",
        username: "admin-demo",
        source_ip: "192.0.2.25",
    },
];

fn usage() {
    println!(
        "Sentinel Agent Simulator\n\n\
         Required environment variables:\n\
           SENTINEL_INGEST_URL    Full URL, e.g. http://127.0.0.1:8000/api/v1/events\n\
           SENTINEL_SOURCE_TOKEN  Source token (never printed by this program)\n\n\
         Options:\n\
           --count <n>            Number of unique events to send (default: 10)\n\
           --interval-ms <n>     Delay between events in milliseconds (default: 1500)\n\
           --duplicate-first     Send the first event twice to demonstrate idempotency\n\
           --agent-name <name>   Agent label included in payload (default: demo-agent)\n\
           --help                 Show this help"
    );
}

fn parse_config() -> Result<Option<Config>, Box<dyn Error>> {
    let mut count = 10usize;
    let mut interval_ms = 1500u64;
    let mut duplicate_first = false;
    let mut agent_name = String::from("demo-agent");

    let mut args = env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--help" | "-h" => {
                usage();
                return Ok(None);
            }
            "--count" => {
                count = args.next().ok_or("Missing value for --count")?.parse()?;
            }
            "--interval-ms" => {
                interval_ms = args
                    .next()
                    .ok_or("Missing value for --interval-ms")?
                    .parse()?;
            }
            "--duplicate-first" => duplicate_first = true,
            "--agent-name" => {
                agent_name = args.next().ok_or("Missing value for --agent-name")?;
            }
            _ => return Err(format!("Unknown argument: {arg}. Use --help.").into()),
        }
    }

    if count == 0 || count > 10_000 {
        return Err("--count must be between 1 and 10000".into());
    }
    if interval_ms > 3_600_000 {
        return Err("--interval-ms must not exceed 3600000".into());
    }

    let ingest_url = env::var("SENTINEL_INGEST_URL")
        .map_err(|_| "SENTINEL_INGEST_URL is required")?;
    let ingest_url = Url::parse(&ingest_url)?;
    if !matches!(ingest_url.scheme(), "http" | "https") {
        return Err("SENTINEL_INGEST_URL must use HTTP or HTTPS".into());
    }
    if ingest_url.scheme() != "https"
        && !matches!(ingest_url.host_str(), Some("localhost" | "127.0.0.1" | "::1"))
    {
        return Err("HTTP is allowed only for localhost; use HTTPS for remote servers".into());
    }

    let token = env::var("SENTINEL_SOURCE_TOKEN")
        .map_err(|_| "SENTINEL_SOURCE_TOKEN is required")?;
    if !token.starts_with("snt_") {
        return Err("SENTINEL_SOURCE_TOKEN does not have the expected Sentinel token prefix".into());
    }

    Ok(Some(Config {
        ingest_url,
        token,
        count,
        interval: Duration::from_millis(interval_ms),
        duplicate_first,
        agent_name,
    }))
}

fn build_event(sequence: usize, config: &Config) -> EventRequest {
    let scenario = &SCENARIOS[sequence % SCENARIOS.len()];
    let event_id = format!("sim-{}", Uuid::new_v4());

    EventRequest {
        event_id,
        event_type: scenario.event_type.to_owned(),
        severity: scenario.severity.to_owned(),
        message: scenario.message.to_owned(),
        payload: json!({
            "agent": config.agent_name,
            "agent_version": env!("CARGO_PKG_VERSION"),
            "sequence": sequence + 1,
            "hostname": "sentinel-simulated-host-01",
            "username": scenario.username,
            "source_ip": scenario.source_ip,
            "simulated": true
        }),
    }
}

async fn send_event(
    client: &Client,
    config: &Config,
    event: &EventRequest,
) -> Result<IngestResponse, Box<dyn Error>> {
    let response = client
        .post(config.ingest_url.clone())
        .bearer_auth(&config.token)
        .header(reqwest::header::ACCEPT, "application/json")
        .json(event)
        .send()
        .await?;

    let status = response.status();
    let response_text = response.text().await?;

    if !status.is_success() {
        let safe_body: String = response_text.chars().take(500).collect();
        return Err(format!("Ingestion returned HTTP {status}: {safe_body}").into());
    }

    let parsed: IngestResponse = serde_json::from_str(&response_text)?;
    Ok(parsed)
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let Some(config) = parse_config()? else {
        return Ok(());
    };

    let client = Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent(concat!("sentinel-agent-simulator/", env!("CARGO_PKG_VERSION")))
        .build()?;

    println!("Sentinel Agent Simulator");
    println!("Endpoint : {}", config.ingest_url);
    println!("Agent    : {}", config.agent_name);
    println!("Events   : {}", config.count);
    println!("Interval : {} ms", config.interval.as_millis());
    println!("Token    : loaded (value hidden)");
    println!();

    for sequence in 0..config.count {
        let event = build_event(sequence, &config);
        let result = send_event(&client, &config, &event).await?;

        println!(
            "[{}/{}] accepted={} duplicate={} source_id={} event_id={}",
            sequence + 1,
            config.count,
            result.accepted,
            result.duplicate,
            result.source_id,
            result.event_id
        );

        if !result.accepted {
            return Err(format!("Sentinel did not accept event {}", event.event_id).into());
        }

        if sequence == 0 && config.duplicate_first {
            let duplicate = send_event(&client, &config, &event).await?;
            println!(
                "[duplicate-first] accepted={} duplicate={} source_id={} event_id={}",
                duplicate.accepted,
                duplicate.duplicate,
                duplicate.source_id,
                duplicate.event_id
            );
            if !duplicate.accepted || !duplicate.duplicate {
                return Err("The duplicate event was not recognized by Sentinel".into());
            }
        }

        if sequence + 1 < config.count {
            sleep(config.interval).await;
        }
    }

    println!("\nSimulation completed.");
    Ok(())
}
