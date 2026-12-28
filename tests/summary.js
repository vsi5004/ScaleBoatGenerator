import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const catalog = JSON.parse(readFileSync("site/catalog.json"));
const n = Number(process.argv[2] || 200);
const families = {};
const all = [];
for (const family of Object.keys(catalog.families)) {
  const rows = JSON.parse(readFileSync("results/campaign/" + family + ".json"));
  assert.equal(rows.length, n, family + " incomplete");
  rows.forEach((record, i) => {
    assert.equal(record.family, family);
    assert.equal(record.i, i);
    assert.ok(record.triangles > 0 || record.error);
  });
  families[family] = {
    builds: rows.length,
    print: rows.filter((r) => r.fine).length,
    errors: rows.filter((r) => r.error).length,
  };
  all.push(...rows);
}
const failures = all.filter((r) => r.error);
const summary = {
  builds: all.length,
  print: all.filter((r) => r.fine).length,
  preview: all.filter((r) => !r.fine).length,
  invalidInputsResampled: all.reduce((n, r) => n + r.rejections, 0),
  scales: [...new Set(all.map((r) => r.scale))].sort((a, b) => a - b),
  failures: failures.length,
  families,
};
writeFileSync(
  "results/campaign-summary.json",
  JSON.stringify(summary, null, 2),
);
console.log(summary);
assert.equal(failures.length, 0);
