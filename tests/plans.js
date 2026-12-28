import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { plan } from "../site/plan.js";
const cat = JSON.parse(readFileSync("site/catalog.json"));
const all = [];
for (const selection of [
  ...Object.keys(cat.mixes),
  ...Object.keys(cat.families),
]) {
  const options = { selection, seed: 1234, count: 4, scale: 160 };
  all.push({ options, boats: plan(cat, options) });
}
assert.deepEqual(all, JSON.parse(readFileSync("tests/fixtures/plans.json")));
console.log(all.length, "seeded plans match the archived Python results");
