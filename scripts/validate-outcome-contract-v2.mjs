#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validate(value, schema, path = "$") {
  const errors = [];
  const fail = (message) => errors.push(path + ": " + message);
  if (schema.type === "object") {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return [path + ": expected object"];
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) fail('missing required property "' + key + '"');
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) if (!Object.hasOwn(schema.properties ?? {}, key)) fail('unexpected property "' + key + '"');
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      if (Object.hasOwn(value, key)) errors.push(...validate(value[key], child, path + "." + key));
    }
    return errors;
  }
  if (schema.type === "string") {
    if (typeof value !== "string") return [path + ": expected string"];
    if (schema.minLength !== undefined && value.length < schema.minLength) fail("must contain at least " + schema.minLength + " character(s)");
    if (schema.maxLength !== undefined && value.length > schema.maxLength) fail("must contain at most " + schema.maxLength + " character(s)");
    if (schema.format === "date" && !isCalendarDate(value)) fail("must be a real calendar date in YYYY-MM-DD format");
  } else if (schema.type === "integer") {
    if (!Number.isSafeInteger(value)) return [path + ": expected safe integer"];
    if (schema.minimum !== undefined && value < schema.minimum) fail("must be >= " + schema.minimum);
    if (schema.maximum !== undefined && value > schema.maximum) fail("must be <= " + schema.maximum);
  } else if (schema.const !== undefined && value !== schema.const) {
    fail("must equal " + JSON.stringify(schema.const));
  }
  if (schema.enum && !schema.enum.includes(value)) fail("must be one of: " + schema.enum.join(", "));
  return errors;
}

export async function validateFile(filePath, schemaPath = new URL("../docs/outcome-contract-v2.schema.json", import.meta.url)) {
  const [raw, schemaRaw] = await Promise.all([
    readFile(resolve(filePath), "utf8"),
    readFile(schemaPath, "utf8")
  ]);
  return validate(JSON.parse(raw), JSON.parse(schemaRaw));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node scripts/validate-outcome-contract-v2.mjs <proposal.json>");
    process.exitCode = 2;
  } else {
    try {
      const errors = await validateFile(file);
      if (errors.length) {
        console.error(errors.join("\n"));
        process.exitCode = 1;
      } else {
        console.log("PASS: valid akari.outcome.v2 proposal (not an order or payment authorization)");
      }
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
