/**
 * Quick backend readiness check — .env vars + process.env.
 * CI may run without a committed .env; missing production secrets warn instead of failing the gate.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const envPath = join(dirname(fileURLToPath(import.meta.url)), "../.env");
const required = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_PUBLISHABLE_KEY",
  "ENCRYPTION_MASTER_KEY",
  "AUTH_SECRET",
  "AUTH_URL",
  "DATABASE_URL",
  "TOTP_ISSUER",
];

console.log("\n=== Backend Readiness Check ===\n");

const env = { ...process.env };
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (!m) continue;
    env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}

const ciWithoutSecrets = process.env.CI === "true" && !existsSync(envPath);
let ok = true;
let missing = 0;
for (const key of required) {
  const val = env[key];
  const valid = !!val && val.length > 0;
  console.log(valid ? `  ✓ ${key}` : `  ✗ ${key} MISSING`);
  if (!valid) {
    missing += 1;
    if (!ciWithoutSecrets) ok = false;
  }
}

if (env.ENCRYPTION_MASTER_KEY && env.ENCRYPTION_MASTER_KEY.length !== 64) {
  console.log("  ✗ ENCRYPTION_MASTER_KEY must be 64 hex chars");
  if (!ciWithoutSecrets) ok = false;
}

if (env.SUPABASE_SERVICE_ROLE_KEY && !env.SUPABASE_SERVICE_ROLE_KEY.startsWith("eyJ")) {
  console.log("  ⚠ SUPABASE_SERVICE_ROLE_KEY may be malformed");
  if (!ciWithoutSecrets) ok = false;
}

if (ciWithoutSecrets && missing > 0) {
  console.log(
    "\nCI local gate: production secrets are not configured; skipping hard env failure.\n",
  );
  process.exit(0);
}

console.log("\nRun: npm run verify:tables && npm run test:totp-e2e\n");
process.exit(ok ? 0 : 1);
