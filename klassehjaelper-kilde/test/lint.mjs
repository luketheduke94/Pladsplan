// Samler modulerne i byggerækkefølge (som i den færdige fil) og kører ESLint på dem.
import fs from "fs";
import path from "path";
import { ESLint } from "eslint";
import globals from "globals";
const B = JSON.parse(fs.readFileSync("build.json", "utf8"));
const LIB = new Set(["qrkode-lib"]); // lånt kode
const parts = []; let line = 1; const map = [];
for (const n of B.order) { const t = fs.readFileSync(`js/${n}.js`, "utf8"); map.push([line, n]); if (!LIB.has(n)) parts.push(t); else parts.push("/* eslint-disable */\n" + t + "\n/* eslint-enable */"); line += t.split("\n").length + (LIB.has(n) ? 2 : 0); }
const where = (l) => { let m = map[0]; for (const x of map) if (x[0] <= l) m = x; return `${m[1]}.js:${l - m[0] + 1}`; };
const eslint = new ESLint({ overrideConfigFile: true, overrideConfig: [{ languageOptions: { ecmaVersion: 2023, sourceType: "script", globals: { ...globals.browser, themeApply: "readonly", themeMode: "readonly", themeSet: "readonly" } },
  rules: { "no-undef": "error", "no-unused-vars": ["warn", { args: "none", caughtErrors: "none", vars: "local" }], "no-redeclare": "error", "no-dupe-keys": "error", "no-unreachable": "error",
    "no-self-assign": "error", "no-dupe-else-if": "error", "no-duplicate-case": "error", "no-cond-assign": ["error", "except-parens"], "no-unsafe-finally": "error", "use-isnan": "error", "valid-typeof": "error",
    "no-func-assign": "error", "no-unsafe-negation": "error", "no-self-compare": "error", "no-constant-binary-expression": "error", "no-sparse-arrays": "error" } }] });
const [r] = await eslint.lintText(parts.join("\n"), { filePath: "alle.js" });
const fmt = (m) => `${where(m.line)} ${m.ruleId}: ${m.message}`;
console.log(JSON.stringify({ errors: r.messages.filter((m) => m.severity === 2).map(fmt), warnings: r.messages.filter((m) => m.severity === 1).map(fmt) }));
