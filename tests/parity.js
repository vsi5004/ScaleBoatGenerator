import { samples, load, section, disagreement } from "./surface.js";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const catalog = JSON.parse(readFileSync("site/catalog.json"));
const round = (n) => Math.round(n * 1000) / 1000;
assert.equal(
  disagreement([0, 0, 0, 1, 1, 0, 1, 1], [0, 0, 0, 1, 1, 0, 1, 1]),
  0,
);
assert.equal(
  disagreement([0, 0, 0, 1, 1, 0, 1, 1], [1, 0, 1, 1, 2, 0, 2, 1]),
  100,
);
function compare(ref, mesh, length) {
  const points = [...samples(ref, mesh), ...samples(mesh, ref)].sort(
    (a, b) => a[3] - b[3],
  );
  const slices = [];
  for (let t = 5; t < 100; t += 5) {
    const x = (length * t) / 100 + 0.00013;
    const a = section(ref, x),
      b = section(mesh, x);
    slices.push({
      t,
      gap: round(disagreement(a, b)),
      a: a.map(round),
      b: b.map(round),
    });
  }
  const metrics = [
    points.reduce((sum, p) => sum + p[3], 0) / points.length,
    points[Math.floor(0.95 * points.length)][3],
    points.at(-1)[3],
    slices.reduce((sum, s) => sum + s.gap, 0) / slices.length,
  ].map(round);
  return { metrics, points: points.map((p) => p.map(round)), slices };
}
const report = {};
const out = process.argv[3] || "results";
mkdirSync(out, { recursive: true });
const rows = [
  "preset,previous mean mm,previous p95 mm,previous sampled max mm,previous mean section mismatch %,mean mm,p95 mm,sampled max mm,mean section mismatch %",
];
for (const [name, c] of Object.entries(catalog.presets)) {
  const ref = load(process.argv[2] + "/" + name + ".stl");
  const length = (c.length_ft * 304.8) / c.scale;
  const file = (process.argv[4] || "results/before") + "/" + name + ".stl";
  const before = existsSync(file)
    ? compare(ref, load(file), length).metrics
    : ["", "", "", ""];
  const result = compare(ref, load("results/" + name + ".stl"), length);
  report[name] = { label: catalog.labels[name], length, before, ...result };
  rows.push([name, ...before, ...result.metrics].join(","));
  console.log(rows.at(-1));
}
writeFileSync(out + "/surface.csv", rows.join("\n") + "\n");
const template = readFileSync("tests/report.html", "utf8");
writeFileSync(
  out + "/geometry.html",
  template.replace("/*DATA*/", () => JSON.stringify(report)),
);
