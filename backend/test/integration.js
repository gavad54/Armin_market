"use strict";
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const jwt = require("jsonwebtoken");
const secret = "integration-only-secret-not-for-production";
const ownerId = "integration-owner-1";
const token = jwt.sign({sub: ownerId}, secret, {issuer: process.env.TEST_ISSUER, audience: process.env.TEST_AUDIENCE, expiresIn: "5m"});
const port = Number(process.env.TEST_PORT || 3317);
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ["server.js"], {cwd: __dirname + "/..", env: {...process.env, PORT: String(port), OWNER_JWT_SECRET: secret, OWNER_USER_IDS: ownerId}, stdio: ["ignore","pipe","pipe"]});
let logs = "";
child.stdout.on("data", x => logs += x);
child.stderr.on("data", x => logs += x);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function request(path, method="GET", body, bearer=true) {
 const response=await fetch(base+path,{method,headers:{...(body?{"content-type":"application/json"}:{}),...(bearer?{authorization:"Bearer "+token}:{})},body:body?JSON.stringify(body):undefined});
 return {status:response.status,body:await response.json()};
}
(async()=>{
 try {
  let healthy=false;
  for(let i=0;i<40;i++){if(child.exitCode!==null)throw new Error("server exited: "+logs);try{const r=await fetch(base+"/health");if(r.ok&&(await r.json()).databaseConfigured){healthy=true;break;}}catch{}await sleep(500);}
  assert.equal(healthy,true,"server must start and connect to ephemeral PostgreSQL");
  assert.equal((await request("/api/owner/profile","GET",undefined,false)).status,403);
  const created=await request("/api/owner/modules","POST",{module_key:"integration-module",name:"Integration module",dependencies:["missing-dependency"]});
  assert.equal(created.status,201);assert.equal(created.body.module.status,"draft");
  const listed=await request("/api/owner/modules");assert.equal(listed.status,200);assert.ok(listed.body.modules.some(x=>x.module_key==="integration-module"));
  assert.equal((await request("/api/owner/modules","POST",{module_key:"integration-module",name:"Duplicate"})).status,409);
  const engine=await request("/api/owner/revenue-engines","POST",{engine_key:"integration-engine",name:"Integration subscription",revenue_model:"subscription",pricing_unit:"month",linked_module_keys:["integration-module"]});
  assert.equal(engine.status,201);assert.equal(engine.body.revenueEngine.status,"draft");
  assert.equal((await request("/api/owner/revenue-engines/integration-engine","PATCH",{status:"enabled"})).status,409);
  const activated=await request("/api/owner/revenue-engines/integration-engine","PATCH",{status:"enabled",owner_approved:true});
  assert.equal(activated.status,200);assert.equal(activated.body.revenueEngine.status,"enabled");
  const analysis=await request("/api/ai-command/analyze","POST",{});assert.equal(analysis.status,200);assert.ok(analysis.body.findingsCreated>=1);assert.equal(analysis.body.productionChanges,false);
  const findings=await request("/api/ai-command/findings");assert.ok(findings.body.findings.some(x=>x.target_key==="integration-module"));
  const audit=await request("/api/owner/audit");assert.ok(audit.body.events.some(x=>x.action==="module.created"));assert.ok(audit.body.events.some(x=>x.action==="revenue.enabled"));
  assert.equal((await request("/api/ai-command/overview")).status,200);
  console.log("PASS: PostgreSQL-backed owner API integration (auth, CRUD, draft approval, audit, AI analysis, overview)");
 }catch(error){console.error(error.stack||error);console.error(logs);process.exitCode=1;}finally{child.kill("SIGTERM");}
})();
