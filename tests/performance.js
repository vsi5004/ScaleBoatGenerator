// Time the browser worker pipeline in Node. Timings include restoring the
// compressed lofts from disk, exclude worker startup, UI and network latency.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { restoreBundle, unpack } from "../site/assets.js";
import { createKernel } from "../site/kernel.js";
import { assemble } from "../site/boats.js";
import { stl } from "../site/stl.js";
const cat = JSON.parse(readFileSync("site/catalog.json"));
const manifest = JSON.parse(readFileSync("site/lofts/index.json"));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
mkdirSync("results", { recursive: true });
const engineStart = performance.now();
const wasm = await unpack(readFileSync("site/fleet.wasm.gz"));
assert.equal(digest(wasm), manifest.engine);
const module = await WebAssembly.compile(wasm);
const preview = await createKernel(module),
  fine = await createKernel(module);
const round = (ms) => Math.round(ms * 100) / 100;
const engineMs = round(performance.now() - engineStart);
async function restore(g, key, print) {
  const file = key + (print ? "-print" : "") + ".bin";
  const bytes = readFileSync("site/lofts/" + file);
  assert.equal(digest(bytes), manifest.bundles[file]);
  restoreBundle(g.loftCache, await unpack(bytes));
}
function run(g, c, print) {
  g.begin(c.printer, print);
  assemble(g, c, cat);
  let bytes;
  if (print) bytes = stl(g.printable().xyz);
  else g.preview();
  g.finish(true);
  return bytes;
}
// Force the same preset order in both kernels, while avoiding a live
// control run between timing samples.
const exportsByKey = new Map();
const results = [];
const keys = [
  "cruiser32",
  ...Object.keys(cat.presets).filter((k) => k !== "cruiser32"),
];
for (const key of keys) {
  const c = structuredClone(cat.presets[key]);
  const start = performance.now();
  await restore(preview, key, false);
  run(preview, c, false);
  const previewMs = round(performance.now() - start);
  assert.equal(preview.lofts, 0, key + " preview missing lofts");
  const begin = performance.now();
  await restore(fine, key, true);
  const bytes = run(fine, c, true);
  const printMs = round(performance.now() - begin);
  assert.equal(fine.lofts, 0, key + " print missing lofts");
  exportsByKey.set(key, digest(new Uint8Array(bytes)));
  results.push({ key, previewMs, printMs });
  console.log(key, previewMs, printMs);
}
const c = structuredClone(cat.presets.cruiser32);
await restore(preview, "cruiser32", false);
run(preview, c, false);
const timings = [],
  memory = [];
for (let i = 0; i < 600; i++) {
  c.fittings.radome.size = 75 + (i % 46);
  c.fittings.wipers.angle = (i % 181) - 90;
  const start = performance.now();
  run(preview, c, false);
  timings.push(performance.now() - start);
  assert.equal(preview.lofts, 0);
  if ((i + 1) % 100 === 0) {
    global.gc?.();
    const { heapUsed, external, rss } = process.memoryUsage();
    memory.push({
      edits: i + 1,
      heapUsed,
      external,
      rss,
      loftBytes: preview.loftCache.bytes,
      handles: preview.current.size,
    });
  }
}
assert.ok(memory.every((m) => m.loftBytes <= preview.loftCache.limit));
assert.ok(memory.at(-1).handles <= memory[0].handles + 8);
const summary = (values) => {
  const sorted = values.slice().sort((a, b) => a - b);
  return {
    median: round(
      (sorted[Math.floor((values.length - 1) / 2)] +
        sorted[Math.floor(values.length / 2)]) /
        2,
    ),
    p95: round(sorted[Math.ceil(values.length * 0.95) - 1]),
    max: round(sorted.at(-1)),
  };
};
const control = await createKernel(module);
for (const result of results) {
  const { key } = result;
  const start = performance.now();
  const bytes = run(control, structuredClone(cat.presets[key]), true);
  result.livePrintMs = round(performance.now() - start);
  result.loftsBuilt = control.lofts;
  result.stlSha256 = exportsByKey.get(key);
  assert.equal(
    exportsByKey.get(key),
    digest(new Uint8Array(bytes)),
    key + " differs from live STL",
  );
}
const report = {
  engineMs,
  livePrints: summary(results.map((r) => r.livePrintMs)),
  matchingLiveExports: exportsByKey.size,
  runtime: process.version,
  previews: summary(results.map((r) => r.previewMs)),
  prints: summary(results.map((r) => r.printMs)),
  edits: summary(timings),
  memory,
  results,
};
writeFileSync("results/performance.json", JSON.stringify(report, null, 2));
console.log(report.previews, report.prints, report.edits);
