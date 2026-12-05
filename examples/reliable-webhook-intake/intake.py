"""Minimal signed-event intake with durable idempotency; standard library only."""
from __future__ import annotations

import hashlib
import hmac
import json
import sqlite3
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

MAX_BODY_BYTES = 64 * 1024
MAX_CLOCK_SKEW_SECONDS = 300


class IntakeError(ValueError):
    pass


@dataclass(frozen=True)
class Receipt:
    event_id: str
    status: str
    duplicate: bool


def signature_for(payload: bytes, timestamp: int, signing_secret: bytes) -> str:
    """Provider-style signature helper for tests and local synthetic examples."""
    signed = str(timestamp).encode("ascii") + b"." + payload
    digest = hmac.new(signing_secret, signed, hashlib.sha256).hexdigest()
    return f"sha256={digest}"


def _verify(payload: bytes, timestamp: int, supplied: str,
            signing_secret: bytes, now: int) -> None:
    if abs(now - timestamp) > MAX_CLOCK_SKEW_SECONDS:
        raise IntakeError("stale_signature")
    expected = signature_for(payload, timestamp, signing_secret)
    if not hmac.compare_digest(expected, supplied):
        raise IntakeError("invalid_signature")


def accept_event(db_path: str | Path, *, payload: bytes, timestamp: int,
                 signature: str, signing_secret: bytes,
                 now: int | None = None) -> Receipt:
    """Verify and persist one event. Never runs the event's requested action."""
    if not isinstance(payload, bytes) or len(payload) > MAX_BODY_BYTES:
        raise IntakeError("payload_too_large_or_invalid")
    if not isinstance(signing_secret, bytes) or len(signing_secret) < 16:
        raise IntakeError("signing_secret_not_configured")
    _verify(payload, timestamp, signature, signing_secret,
            int(time.time()) if now is None else now)

    try:
        document: Any = json.loads(payload)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise IntakeError("invalid_json") from exc
    if not isinstance(document, dict):
        raise IntakeError("json_object_required")
    event_id = document.get("id")
    event_type = document.get("type")
    if not isinstance(event_id, str) or not event_id or len(event_id) > 200:
        raise IntakeError("invalid_event_id")
    if not isinstance(event_type, str) or not event_type or len(event_type) > 200:
        raise IntakeError("invalid_event_type")

    # Persist the verified event as pending. INSERT OR IGNORE makes retries safe.
    with sqlite3.connect(str(db_path)) as connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS webhook_receipts (
                event_id TEXT PRIMARY KEY,
                event_type TEXT NOT NULL,
                payload_sha256 TEXT NOT NULL,
                status TEXT NOT NULL CHECK(status IN ('pending', 'accepted')),
                received_at INTEGER NOT NULL
            )
        """)
        cursor = connection.execute("""
            INSERT OR IGNORE INTO webhook_receipts
                (event_id, event_type, payload_sha256, status, received_at)
            VALUES (?, ?, ?, 'pending', ?)
        """, (event_id, event_type, hashlib.sha256(payload).hexdigest(),
              int(time.time()) if now is None else now))
        duplicate = cursor.rowcount == 0
        row = connection.execute(
            "SELECT status FROM webhook_receipts WHERE event_id = ?",
            (event_id,)
        ).fetchone()
        if row is None:
            raise RuntimeError("receipt_persistence_failed")
    return Receipt(event_id=event_id, status=row[0], duplicate=duplicate)
