"use strict";
const { Pool } = require("pg");
async function main() {
  const connectionString = process.env.WORKER_DATABASE_URL;
  const workerId = process.env.WORKER_ID;
  if (!connectionString || !workerId) throw new Error("WORKER_HEALTHCHECK_CONFIG_REQUIRED");
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 3000, application_name: "armin-market-worker-healthcheck" });
  try {
    const result = await pool.query(
      "SELECT last_heartbeat_at FROM armin_market_worker_instances WHERE worker_id = $1 AND status = 'running'",
      [workerId]
    );
    if (!result.rows[0]) throw new Error("WORKER_HEARTBEAT_MISSING");
    const ageMs = Date.now() - new Date(result.rows[0].last_heartbeat_at).getTime();
    if (!Number.isFinite(ageMs) || ageMs > 90_000) throw new Error("WORKER_HEARTBEAT_STALE");
  } finally {
    await pool.end();
  }
}
main().catch(error => { process.stderr.write(JSON.stringify({level:"healthcheck_failed",error:error.message}) + "\n"); process.exitCode=1; });
