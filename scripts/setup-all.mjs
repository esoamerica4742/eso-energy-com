/**
 * One-shot local setup: DB migrations, tenant bootstrap, env secrets, checks, optional edge deploy.
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function run(label, cmd, args) {
  console.log(`\n▶ ${label}`);
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: true });
  if (r.status !== 0) {
    console.error(`✗ ${label} failed (exit ${r.status})`);
    return false;
  }
  return true;
}

console.log("=== ESO Energy — full setup ===\n");

run("DB migrations", "npm", ["run", "db:migrate"]);
run("Bootstrap company + profiles", "node", ["scripts/bootstrap-tenant.mjs"]);
run("Verify tables", "npm", ["run", "verify:tables"]);
run("Backend env check", "npm", ["run", "verify:backend"]);

console.log("\n▶ Supabase CLI edge deploy (optional)");
const supabase = spawnSync("npx", ["supabase@latest", "--version"], {
  cwd: root,
  encoding: "utf8",
  shell: true,
});
if (supabase.status === 0) {
  console.log("  Supabase CLI available via npx");
  console.log("  Run manually after `npx supabase login`:");
  console.log("    npx supabase link --project-ref ssmcnzsvrcxfbgufvoed");
  console.log("    npx supabase secrets set --env-file .env");
  console.log("    npx supabase functions deploy monitoring-api");
} else {
  console.log("  Using web BFF at /api/monitoring (no CLI deploy required for local dev)");
}

console.log(`
=== Done ===

Web BFF (works without edge deploy):
  npm run dev  →  http://10.110.187.192:5178/api/monitoring

Mobile .env — for device on same Wi‑Fi, set:
  EXPO_PUBLIC_MONITORING_API_URL=http://10.110.187.192:5178/api/monitoring


Test sign-in:
  node scripts/test-supabase-auth.mjs your@email.com yourpassword
`);
