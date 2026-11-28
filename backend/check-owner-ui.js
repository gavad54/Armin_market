"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync(new URL("./owner-center.html", "file://" + __filename), "utf8");
const server = fs.readFileSync(new URL("./server.js", "file://" + __filename), "utf8");
const start = html.indexOf("<script>");
const end = html.indexOf("</script>", start + 8);
if (start < 0 || end < 0) throw new Error("OWNER_CENTER_INLINE_SCRIPT_MISSING");
const script = html.slice(start + 8, end);
new vm.Script(script, { filename: "owner-center.html:inline-script" });
for (const route of [
  "/api/owner/profile",
  "/api/owner/modules",
  "/api/owner/revenue-engines",
  "/api/owner/audit",
  "/api/ai-command/analyze",
  "/api/ai-command/findings"
]) {
  if (!html.includes(route)) throw new Error("OWNER_UI_ROUTE_MISSING: " + route);
  if (!server.includes(route)) throw new Error("OWNER_API_ROUTE_MISSING: " + route);
}
for (const id of ["setModuleStatus", "setEngineStatus", "moduleStatusKey", "engineStatusKey"]) {
  if (!html.includes('id="' + id + '"')) throw new Error("OWNER_UI_CONTROL_MISSING: " + id);
}
if (!script.includes("owner_approved") || !script.includes("window.confirm")) {
  throw new Error("OWNER_ACTIVATION_APPROVAL_GUARD_MISSING");
}
if (!server.includes("OWNER_JWT_SECRET") || !server.includes("OWNER_USER_IDS")) {
  throw new Error("OWNER_AUTH_CONFIGURATION_MISSING");
}
process.stdout.write("Owner center API contract, approval controls and UI syntax: OK\\n");
