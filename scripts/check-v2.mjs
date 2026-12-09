import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import assert from "node:assert/strict";

const file = resolve("v2/index.html");
const html = readFileSync(file, "utf8");
const firestoreRules = readFileSync(resolve("firestore.rules"), "utf8");
const scripts = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 1, "Expected exactly one module script in v2/index.html");
const source = scripts[0][1];
const syntax = spawnSync(process.execPath, ["--check", "--input-type=module"], { input: source, encoding: "utf8" });
assert.equal(syntax.status, 0, "Browser module syntax check failed:\n" + syntax.stderr);

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(ids.length, new Set(ids).size, "HTML contains duplicate element IDs");
const idSet = new Set(ids);
for (const match of source.matchAll(/\$\("([^"]+)"\)/g)) {
  assert.ok(idSet.has(match[1]), "Missing DOM element referenced by script: " + match[1]);
}
for (const match of source.matchAll(/from\s+["'](\.\/[^"']+)["']/g)) {
  const target = resolve(dirname(file), match[1]);
  assert.ok(existsSync(target), "Missing local module import: " + match[1]);
}
assert.ok(html.includes('accept="image/*"'), "Slip picker must accept camera/gallery images");
assert.ok(html.includes('list="bankOptions"') && html.includes('id="bankOptions"'), "Bank issuers must use a searchable datalist");
assert.ok(!html.includes('ออมสิน (GSB)'), "Bank list should only include common credit-card issuers");
assert.ok(!html.includes('capture="environment"'), "Slip picker must allow gallery selection, not force camera capture");
assert.match(html, /<section id="tab-slip" class="hidden">/, "Slip tab must be hidden on initial app load");
assert.ok(html.includes("processSlipImage(file"), "Slip image must use temporary processing flow");
assert.ok(!html.includes("firebase-storage"), "Firebase Storage must remain disabled");
assert.match(firestoreRules, /request\.auth\.uid\s*==\s*userId/, "Firestore rules must restrict each user path to the authenticated UID");
assert.ok(html.includes('getDoc(doc(db,"users",uid,"previewData","main"))'), "Legacy cloud migration check missing");
console.log("V2 UI static checks passed: module syntax, DOM IDs, local imports, and temporary slip constraints.");
