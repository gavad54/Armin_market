"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync(new URL("./owner-center.html", "file://" + __filename), "utf8");
const start = html.indexOf("<script>");
const end = html.indexOf("</script>", start + 8);
if (start < 0 || end < 0) throw new Error("OWNER_CENTER_INLINE_SCRIPT_MISSING");
new vm.Script(html.slice(start + 8, end), { filename: "owner-center.html:inline-script" });
process.stdout.write("Owner center UI script syntax: OK\\n");
