"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync(new URL("./owner-center.html", "file://" + __filename), "utf8");
const match = html.match(/<script>([\\s\\S]*?)<\\/script>/i);
if (!match) throw new Error("OWNER_CENTER_INLINE_SCRIPT_MISSING");
new vm.Script(match[1], { filename: "owner-center.html:inline-script" });
process.stdout.write("Owner center UI script syntax: OK\\n");
