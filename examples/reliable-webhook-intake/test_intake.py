import json
import tempfile
import unittest
from pathlib import Path

from intake import IntakeError, accept_event, signature_for


class IntakeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = Path(self.temp.name) / "receipts.sqlite"
        self.key = b"synthetic-test-key-never-for-production"
        self.now = 1_800_000_000
        self.payload = json.dumps(
            {"id": "evt_demo_001", "type": "task.requested"},
            separators=(",", ":")
        ).encode()
        self.signature = signature_for(self.payload, self.now, self.key)

    def tearDown(self):
        self.temp.cleanup()

    def accept(self, **overrides):
        args = dict(db_path=self.db, payload=self.payload, timestamp=self.now,
                    signature=self.signature, signing_secret=self.key,
                    now=self.now)
        args.update(overrides)
        return accept_event(**args)

    def test_valid_event_is_durably_pending(self):
        receipt = self.accept()
        self.assertEqual((receipt.event_id, receipt.status, receipt.duplicate),
                         ("evt_demo_001", "pending", False))

    def test_duplicate_event_is_not_inserted_twice(self):
        first = self.accept()
        second = self.accept()
        self.assertFalse(first.duplicate)
        self.assertTrue(second.duplicate)
        self.assertEqual(second.status, "pending")

    def test_invalid_signature_is_rejected(self):
        with self.assertRaisesRegex(IntakeError, "invalid_signature"):
            self.accept(signature="sha256=" + "0" * 64)

    def test_stale_signature_is_rejected(self):
        with self.assertRaisesRegex(IntakeError, "stale_signature"):
            self.accept(timestamp=self.now - 301)

    def test_payload_over_limit_is_rejected(self):
        with self.assertRaisesRegex(IntakeError, "payload_too_large"):
            self.accept(payload=b"x" * (64 * 1024 + 1))


if __name__ == "__main__":
    unittest.main()
