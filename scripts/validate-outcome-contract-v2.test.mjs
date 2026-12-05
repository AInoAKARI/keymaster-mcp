import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateFile } from "./validate-outcome-contract-v2.mjs";

const valid = {
  schema: "akari.outcome.v2",
  outcome: "Generate a reproducible test report",
  authorized_scope: "Public repository fixture only",
  acceptance_evidence: "JSON report and passing test output",
  budget: { currency: "JPY", maximum: 0 },
  capability: "verified",
  proposed_delivery: "Within a separately agreed window",
  cancellation_refund_terms_to_agree: "Agree before any order; no payment taken yet",
  quote_valid_until: "2028-02-29",
  status: "proposal_not_order",
  payment_authorized: false
};

async function withProposal(value, run) {
  const dir = await mkdtemp(join(tmpdir(), "akari-outcome-"));
  const file = join(dir, "proposal.json");
  try {
    await writeFile(file, JSON.stringify(value));
    await run(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("accepts a valid zero-budget proposal and leap day", async () => {
  await withProposal(valid, async file => assert.deepEqual(await validateFile(file), []));
});

test("rejects a proposal that authorizes payment", async () => {
  await withProposal({ ...valid, payment_authorized: true }, async file => {
    assert.match((await validateFile(file)).join("\n"), /payment_authorized/);
  });
});

test("rejects an unexpected field", async () => {
  await withProposal({ ...valid, customer_secret: "never" }, async file => {
    assert.match((await validateFile(file)).join("\n"), /unexpected property/);
  });
});

test("rejects a negative or fractional budget", async () => {
  for (const maximum of [-1, 1.5]) {
    await withProposal({ ...valid, budget: { currency: "JPY", maximum } }, async file => {
      assert.ok((await validateFile(file)).length > 0);
    });
  }
});

test("rejects an invalid date shape and unknown capability", async () => {
  await withProposal({ ...valid, quote_valid_until: "tomorrow", capability: "guaranteed" }, async file => {
    assert.ok((await validateFile(file)).length >= 2);
  });
});

test("rejects impossible calendar dates", async () => {
  for (const quote_valid_until of ["2026-02-29", "2026-04-31", "2026-13-01"]) {
    await withProposal({ ...valid, quote_valid_until }, async file => {
      assert.match((await validateFile(file)).join("\n"), /real calendar date/);
    });
  }
});
