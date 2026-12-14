"use strict";
const { randomUUID } = require("node:crypto");
const MAX_PAYLOAD_BYTES = 64 * 1024;
const DEFAULT_LEASE_MS = 30_000;
const DEFAULT_POLL_MS = 1_000;
const DEFAULT_MAX_ATTEMPTS = 5;

function validateJob(input, allowed) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("JOB_INPUT_INVALID");
  const type = typeof input.type === "string" ? input.type.trim() : "";
  if (!allowed.has(type)) throw new TypeError("JOB_TYPE_NOT_ALLOWED");
  const payload = input.payload === undefined ? {} : input.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new TypeError("JOB_PAYLOAD_INVALID");
  if (Buffer.byteLength(JSON.stringify(payload), "utf8") > MAX_PAYLOAD_BYTES) throw new RangeError("JOB_PAYLOAD_TOO_LARGE");
  const priority = input.priority === undefined ? 0 : input.priority;
  const maxAttempts = input.maxAttempts === undefined ? DEFAULT_MAX_ATTEMPTS : input.maxAttempts;
  if (!Number.isInteger(priority) || priority < -100 || priority > 100) throw new TypeError("JOB_PRIORITY_INVALID");
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) throw new TypeError("JOB_MAX_ATTEMPTS_INVALID");
  const dedupeKey = input.dedupeKey == null ? null : String(input.dedupeKey).trim();
  if (dedupeKey !== null && (!dedupeKey || dedupeKey.length > 200)) throw new TypeError("JOB_DEDUPE_KEY_INVALID");
  const runAfter = input.runAfter == null ? null : new Date(input.runAfter);
  if (runAfter && Number.isNaN(runAfter.getTime())) throw new TypeError("JOB_RUN_AFTER_INVALID");
  return { id: randomUUID(), type, payload, priority, maxAttempts, dedupeKey, runAfter };
}
function retryDelay(attempt, baseMs = 1000, maxMs = 60000) {
  if (!Number.isInteger(attempt) || attempt < 1) throw new TypeError("RETRY_ATTEMPT_INVALID");
  return Math.min(maxMs, baseMs * (2 ** Math.min(attempt - 1, 16)));
}
function createQueue(pool, options = {}) {
  if (!pool || typeof pool.query !== "function" || typeof pool.connect !== "function") throw new TypeError("POSTGRES_POOL_REQUIRED");
  const allowed = new Set(options.allowedJobTypes || []);
  if (!allowed.size) throw new TypeError("ALLOWED_JOB_TYPES_REQUIRED");
  const jobs = "armin_market_worker_jobs";
  const workers = "armin_market_worker_instances";
  async function enqueue(input) {
    const j = validateJob(input, allowed);
    const inserted = await pool.query(
      `INSERT INTO ${jobs}(id,job_type,payload,priority,max_attempts,dedupe_key,run_after,status)
       VALUES($1,$2,$3::jsonb,$4,$5,$6,COALESCE($7::timestamptz,NOW()),'queued')
       ON CONFLICT(dedupe_key) DO NOTHING
       RETURNING id,job_type,status,attempts,max_attempts`,
      [j.id,j.type,JSON.stringify(j.payload),j.priority,j.maxAttempts,j.dedupeKey,j.runAfter]
    );
    if (inserted.rows[0]) return inserted.rows[0];
    if (j.dedupeKey) {
      const existing = await pool.query(`SELECT id,job_type,status,attempts,max_attempts FROM ${jobs} WHERE dedupe_key=$1`,[j.dedupeKey]);
      if (existing.rows[0]) return existing.rows[0];
    }
    throw new Error("JOB_ENQUEUE_CONFLICT");
  }
  async function heartbeat(workerId) {
    await pool.query(
      `INSERT INTO ${workers}(worker_id,product,status,last_heartbeat_at,started_at)
       VALUES($1,'ARMIN_MARKET','running',NOW(),NOW())
       ON CONFLICT(worker_id) DO UPDATE SET status='running',last_heartbeat_at=NOW(),stopped_at=NULL`,
      [workerId]
    );
  }
  async function stop(workerId) {
    await pool.query(`UPDATE ${workers} SET status='stopped',stopped_at=NOW(),last_heartbeat_at=NOW() WHERE worker_id=$1`,[workerId]);
  }
  async function claim(workerId, leaseMs = DEFAULT_LEASE_MS) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE ${jobs} SET status='dead',worker_id=NULL,lease_until=NULL,
          last_error=COALESCE(last_error,'Lease expired after final attempt'),updated_at=NOW()
         WHERE status='running' AND lease_until<NOW() AND attempts>=max_attempts`
      );
      const result = await client.query(
        `WITH candidate AS (
          SELECT id FROM ${jobs}
          WHERE (((status IN('queued','retry')) AND run_after<=NOW())
             OR (status='running' AND lease_until<NOW()))
            AND attempts<max_attempts
          ORDER BY priority DESC,run_after ASC,created_at ASC
          FOR UPDATE SKIP LOCKED LIMIT 1
        )
        UPDATE ${jobs} j SET status='running',worker_id=$1,
          lease_until=NOW()+($2::int*INTERVAL '1 millisecond'),
          attempts=j.attempts+1,updated_at=NOW()
        FROM candidate WHERE j.id=candidate.id
        RETURNING j.id,j.job_type,j.payload,j.attempts,j.max_attempts`,
        [workerId,leaseMs]
      );
      await client.query("COMMIT");
      return result.rows[0] || null;
    } catch (error) {
      await client.query("ROLLBACK").catch(()=>{});
      throw error;
    } finally { client.release(); }
  }
  async function renew(jobId,workerId,leaseMs=DEFAULT_LEASE_MS) {
    const r=await pool.query(`UPDATE ${jobs} SET lease_until=NOW()+($3::int*INTERVAL '1 millisecond'),updated_at=NOW()
      WHERE id=$1 AND worker_id=$2 AND status='running'`,[jobId,workerId,leaseMs]);
    return r.rowCount===1;
  }
  async function complete(jobId,workerId,resultValue) {
    const value=JSON.stringify(resultValue===undefined?null:resultValue);
    if(Buffer.byteLength(value,"utf8")>MAX_PAYLOAD_BYTES) throw new RangeError("JOB_RESULT_TOO_LARGE");
    const r=await pool.query(`UPDATE ${jobs} SET status='succeeded',result=$3::jsonb,worker_id=NULL,lease_until=NULL,
      completed_at=NOW(),updated_at=NOW(),last_error=NULL
      WHERE id=$1 AND worker_id=$2 AND status='running'`,[jobId,workerId,value]);
    if(r.rowCount!==1) throw new Error("JOB_LEASE_LOST");
  }
  async function fail(job,workerId,error,options={}) {
    const message=String(error&&error.message?error.message:error||"JOB_FAILED").slice(0,2000);
    const delay=retryDelay(job.attempts,options.baseDelayMs||1000,options.maxDelayMs||60000);
    const r=await pool.query(`UPDATE ${jobs}
      SET status=CASE WHEN $4::boolean OR attempts>=max_attempts THEN 'dead' ELSE 'retry' END,
      run_after=NOW()+($3::int*INTERVAL '1 millisecond'),worker_id=NULL,lease_until=NULL,last_error=$5,updated_at=NOW()
      WHERE id=$1 AND worker_id=$2 AND status='running'`,
      [job.id,workerId,delay,options.permanent===true,message]);
    if(r.rowCount!==1) throw new Error("JOB_LEASE_LOST");
    return {dead:options.permanent===true||job.attempts>=job.max_attempts,retryDelayMs:delay};
  }
  return {enqueue,heartbeat,stop,claim,renew,complete,fail};
}
function createWorker({queue,handlers,workerId,logger={info(){},error(){}},pollIntervalMs=DEFAULT_POLL_MS,leaseMs=DEFAULT_LEASE_MS}) {
  if(!queue||typeof queue.claim!=="function") throw new TypeError("WORKER_QUEUE_REQUIRED");
  if(!handlers||typeof handlers!=="object"||Array.isArray(handlers)) throw new TypeError("WORKER_HANDLERS_REQUIRED");
  if(typeof workerId!=="string"||!workerId||workerId.length>120) throw new TypeError("WORKER_ID_INVALID");
  async function processOne() {
    const job=await queue.claim(workerId,leaseMs);
    if(!job) return false;
    const handler=handlers[job.job_type];
    if(typeof handler!=="function") {
      await queue.fail(job,workerId,new Error("JOB_HANDLER_NOT_REGISTERED"),{permanent:true});
      return true;
    }
    const timer=setInterval(()=>{
      queue.renew(job.id,workerId,leaseMs).catch(e=>logger.error("lease_renewal_failed",{jobId:job.id,error:e.message}));
      if(typeof queue.heartbeat==="function") queue.heartbeat(workerId).catch(e=>logger.error("worker_heartbeat_failed",{workerId,error:e.message}));
    },Math.max(1000,Math.floor(leaseMs/3)));
    if(typeof timer.unref==="function") timer.unref();
    try {
      const result=await handler(job.payload,{jobId:job.id,workerId,product:"ARMIN_MARKET",attempt:job.attempts});
      await queue.complete(job.id,workerId,result);
      logger.info("job_succeeded",{jobId:job.id,type:job.job_type,attempt:job.attempts});
    } catch(error) {
      const outcome=await queue.fail(job,workerId,error);
      logger.error("job_failed",{jobId:job.id,type:job.job_type,attempt:job.attempts,dead:outcome.dead});
    } finally { clearInterval(timer); }
    return true;
  }
  async function run({signal}={}) {
    await queue.heartbeat(workerId);
    logger.info("worker_started",{product:"ARMIN_MARKET",workerId});
    try {
      while(!signal||!signal.aborted) {
        await queue.heartbeat(workerId);
        if(!await processOne()) await new Promise(resolve=>setTimeout(resolve,pollIntervalMs));
      }
    } finally { await queue.stop(workerId); logger.info("worker_stopped",{product:"ARMIN_MARKET",workerId}); }
  }
  return {processOne,run,workerId};
}
module.exports={validateJob,retryDelay,createQueue,createWorker};
