"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {retryDelay,validateJob,createWorker,createQueue}=require("../workers/queue-worker.cjs");
test("ARMIN_MARKET: bounded exponential retry",()=>{
 assert.equal(retryDelay(1,500,5000),500);
 assert.equal(retryDelay(2,500,5000),1000);
 assert.equal(retryDelay(8,500,5000),5000);
 assert.throws(()=>retryDelay(0),/RETRY_ATTEMPT_INVALID/);
});
test("ARMIN_MARKET: reject unregistered jobs and oversized payloads",()=>{
 const allow=new Set(["diagnostic.ping","marketplace.catalog.integrity_check","marketplace.order.queue_health"]);
 assert.throws(()=>validateJob({type:"shell.exec",payload:{}},allow),/JOB_TYPE_NOT_ALLOWED/);
 assert.throws(()=>validateJob({type:allow.values().next().value,payload:{x:"x".repeat(70000)}},allow),/JOB_PAYLOAD_TOO_LARGE/);
 assert.equal(validateJob({type:allow.values().next().value,payload:{}},allow).type,allow.values().next().value);
});
test("ARMIN_MARKET: require explicit PostgreSQL pool and allowlist",()=>{
 assert.throws(()=>createQueue({}, {allowedJobTypes:["diagnostic.ping","marketplace.catalog.integrity_check","marketplace.order.queue_health"]}),/POSTGRES_POOL_REQUIRED/);
 assert.throws(()=>createQueue({query(){},connect(){} }),/ALLOWED_JOB_TYPES_REQUIRED/);
});
test("ARMIN_MARKET: complete a registered job",async()=>{
 const events=[];
 const job={id:"test-job",job_type:"diagnostic.ping",payload:{},attempts:1,max_attempts:5};
 const queue={claim:async()=>job,complete:async(...args)=>events.push(args),fail:async()=>{throw Error("unexpected")},renew:async()=>true};
 const worker=createWorker({queue,workerId:"armin_market-test",handlers:{[job.job_type]:async()=>({ok:true})}});
 assert.equal(await worker.processOne(),true);
 assert.equal(events.length,1);
 assert.equal(events[0][0],job.id);
 assert.deepEqual(events[0][2],{ok:true});
});
test("ARMIN_MARKET: route failed jobs to retry handler",async()=>{
 const events=[];
 const job={id:"test-fail",job_type:"diagnostic.ping",payload:{},attempts:1,max_attempts:5};
 const queue={claim:async()=>job,complete:async()=>{throw Error("unexpected")},fail:async(j,w,e)=>{events.push(e.message);return {dead:false,retryDelayMs:1000}},renew:async()=>true};
 const worker=createWorker({queue,workerId:"armin_market-test",handlers:{[job.job_type]:async()=>{throw Error("temporary")}}});
 await worker.processOne();
 assert.deepEqual(events,["temporary"]);
});
test("ARMIN MARKET handlers remain product-specific and read-only",()=>{const fs=require("node:fs");const source=fs.readFileSync(require.resolve("../workers/worker-handlers.cjs"),"utf8");assert.match(source,/armin_market_listings/);assert.match(source,/armin_market_orders/);assert.doesNotMatch(source,/UPDATE\\s+armin_market_|DELETE\\s+FROM\\s+armin_market_/i);});
