/**
 * Runs monitoring background jobs (offline detection, rollups/retention) and the
 * Solarman fleet sync through authenticated job endpoints.
 *
 * Required env:
 * - MONITORING_JOBS_BASE_URL (e.g. https://app.eso-energy.com/api/monitoring)
 * - MONITORING_JOB_TOKEN (falls back to the legacy job token secret if unset)
 *
 * Example:
 *   MONITORING_JOBS_BASE_URL=https://app.eso-energy.com/api/monitoring MONITORING_JOB_TOKEN=... node scripts/run-monitoring-jobs.mjs
 */

const baseUrl = (
  process.env.MONITORING_JOBS_BASE_URL ??
  process.env.ENODE_JOBS_BASE_URL ??
  ""
).replace(/\/$/, "");
const token = process.env.MONITORING_JOB_TOKEN ?? process.env.ENODE_JOB_TOKEN ?? "";

if (!baseUrl || !token) {
  console.error("Missing MONITORING_JOBS_BASE_URL or MONITORING_JOB_TOKEN");
  process.exit(1);
}

async function call(url) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "x-job-token": token,
      "content-type": "application/json",
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(url + " failed (" + res.status + "): " + JSON.stringify(json));
  }
  return json;
}

async function main() {
  console.log("Running offline detection...");
  const offline = await call(
    baseUrl + "/jobs/offline-check?staleMinutes=10&criticalMinutes=15&cooldownMinutes=30",
  );
  console.log(offline);

  console.log("Running rollups/prune...");
  const rollups = await call(
    baseUrl +
      "/jobs/rollups?hourlyHours=72&dailyDays=30&rawDays=14&fiveMinDays=120&hourlyRetainDays=730",
  );
  console.log(rollups);

  const solarmanBase = baseUrl.replace(
    /\/functions\/v1\/monitoring-api$/,
    "/functions/v1/solarman-api",
  );
  if (solarmanBase !== baseUrl) {
    console.log("Running Solarman fleet sync...");
    console.log(await call(solarmanBase + "/jobs/sync-all"));
  }
}

void main();
