# Sentinel Agent Simulator

A separate Rust CLI that sends synthetic security telemetry to the Sentinel Event Ingestion API. It is intentionally isolated from the Laravel Rust application crate so the simulator's HTTP-client dependencies do not affect the production server dependency graph.

## Requirements

- Rust toolchain (the repository uses a recent stable toolchain)
- A running Sentinel server
- An active source token created in Sentinel

## Configure PowerShell

```powershell
$env:SENTINEL_INGEST_URL = "http://127.0.0.1:8000/api/v1/events"
$env:SENTINEL_SOURCE_TOKEN = (Get-Clipboard -Raw).Trim()
```

The token is read from the environment and is never printed by the simulator. Do not commit the token or put it in this README.

For a deployed server, use the HTTPS ingestion URL, for example:

```powershell
$env:SENTINEL_INGEST_URL = "https://your-domain.example/api/v1/events"
```

Remote HTTP endpoints are intentionally rejected by the simulator.

## Run

From the repository root:

```powershell
cargo run --manifest-path tools/sentinel-agent-simulator/Cargo.toml -- --count 10 --interval-ms 1500
```

Send the first event twice to demonstrate idempotency:

```powershell
cargo run --manifest-path tools/sentinel-agent-simulator/Cargo.toml -- --count 5 --interval-ms 1000 --duplicate-first
```

Options:

- `--count <n>`: number of unique events (1–10000, default 10)
- `--interval-ms <n>`: delay between unique events (default 1500)
- `--duplicate-first`: immediately send the first event again with the same event ID
- `--agent-name <name>`: label embedded in event payload (default `demo-agent`)

## Event scenarios

The simulator cycles through synthetic events such as authentication failures, successful authentication, suspicious-process observations, service health changes, firewall policy changes, and privileged-action observations. Every payload includes `"simulated": true` and uses documentation-only IP addresses.

The simulator does not execute commands on the host, inspect host processes, or perform attack activity. It only sends synthetic JSON events to the configured Sentinel endpoint.

## Cleanup

After testing, clear the token from the current PowerShell session:

```powershell
Remove-Item Env:SENTINEL_SOURCE_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:SENTINEL_INGEST_URL -ErrorAction SilentlyContinue
```
