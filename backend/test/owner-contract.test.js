"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const ui = fs.readFileSync(path.join(__dirname, "..", "owner-center.js"), "utf8");

test("ARMIN_MARKET: service and database namespace remain product-specific", () => {
  assert.match(server, /const PRODUCT="ARMIN_MARKET"/);
  assert.match(server, /const P="armin_market"/);
  for (const table of ["_owner_modules", "_revenue_engines", "_owner_audit", "_ai_findings"]) {
    assert.ok(server.includes('P+"' + table + '"'), "missing product table " + table);
  }
});

test("ARMIN_MARKET: owner JWT requires issuer, audience, signature and allowlisted subject", () => {
  assert.match(server, /OWNER_JWT_SECRET/);
  assert.match(server, /jwt\.verify\(h\.slice\(7\),k,\{issuer:P\+"-auth",audience:P\+"-owner"\}\)/);
  assert.match(server, /OWNERS\.has\(String\(x\.sub\)\)/);
});

test("ARMIN_MARKET: owner APIs reject requests without an authorized owner", () => {
  assert.match(server, /if\(!actor\)return out\(r,403,\{error:"owner_access_required"\}\)/);
  assert.match(server, /if\(!pool\)return out\(r,503,\{error:"database_unavailable"\}\)/);
});

test("ARMIN_MARKET: new modules and revenue engines are drafts by default", () => {
  assert.match(server, /status TEXT DEFAULT 'draft'/);
  assert.match(server, /owner_approved!==true/);
  assert.match(server, /owner_approval_required/);
});

test("ARMIN_MARKET: owner actions create audit records", () => {
  assert.match(server, /module\.created/);
  assert.match(server, /revenue\.created/);
  assert.match(server, /INSERT INTO "\+t\.a/);
});

test("ARMIN_MARKET: AI analysis is bounded and cannot autonomously change production", () => {
  assert.match(server, /autonomousProductionChanges:false/);
  assert.match(server, /productionChanges:false/);
  assert.match(server, /\/api\/ai-command\/analyze/);
});

test("ARMIN_MARKET: browser sends bearer token and does not persist it in web storage", () => {
  assert.match(ui, /"Authorization":"Bearer "\+token/);
  assert.doesNotMatch(ui, /localStorage|sessionStorage/);
});
