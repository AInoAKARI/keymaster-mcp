# Reliable webhook intake (synthetic, zero-cost example)

A small reference implementation for accepting third-party webhook events without treating an HTTP request as proof that downstream work completed.

## What it demonstrates

- HMAC-SHA256 signature verification over `timestamp.payload`.
- A bounded timestamp window to reject stale replays.
- A strict payload-size limit and JSON object validation.
- SQLite-backed idempotency using the provider event ID.
- A durable `pending` receipt that a separate worker can claim; intake does **not** execute privileged work.
- No logging of payloads, signatures, tokens, or secret values.

## Run

Requires Python 3.11+ and only the standard library.

```bash
python -m unittest -v
```

The tests use a synthetic key and temporary database. No network, account, paid service, or real credential is used.

## Integration boundary

The host must inject `signing_secret` from its approved secret manager (for example, Keymaster-backed workload binding). Do not place it in source, command-line arguments, environment files, logs, or model-visible output.

The downstream worker must independently enforce its own authorization, bounded retries, and acceptance evidence. A row marked `pending` means only that a signed event was durably accepted—not that a customer task ran, succeeded, was delivered, or was paid.

This is a portfolio/reference example, not a production-ready payment webhook or a claim of a deployed integration. Before production use, add provider-specific canonicalization, database migrations, operational monitoring, retention policy, and an independently tested worker.
