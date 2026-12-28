import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createKernel } from "../site/kernel.js";
import { assemble } from "../site/boats.js";
import { stl } from "../site/stl.js";
import { LoftCache } from "../site/cache.js";

const cache = new LoftCache(8);
for (const id of [1, 2]) cache.set(id, new Float32Array(1));
assert.ok(cache.get(1));
cache.set(3, new Float32Array(1));
assert.equal(cache.get(2), undefined);
assert.equal(cache.bytes, 8);
assert.deepEqual([...cache.dirty], [1, 3]);

const cat = JSON.parse(readFileSync("site/catalog.json"));
const fixture = JSON.parse(readFileSync("tests/tilted-triple.json"));
const g = await createKernel(readFileSync("site/fleet.wasm"));
g.begin(fixture.printer, false);
g.part("Test", g.box(0, 0, 0, 1, 1, 1), g.box(5, 0, 0, 1, 1, 1));
assert.throws(() => g.printable(), /Detached/);
g.finish(false);
g.begin(fixture.printer, false);
const invalid = structuredClone(fixture);
invalid.power.spacing_in = 1;
assert.throws(() => assemble(g, invalid, cat), /spacing/);
g.finish(false);

function build(c, fine) {
  g.begin(c.printer, fine);
  assemble(g, c, cat);
  const { xyz } = g.printable();
  stl(xyz);
  g.finish(true);
  return xyz;
}
for (const scale of [87, 150, 220]) {
  for (const delta of [0, -0.001, 0.001]) {
    build(
      { ...fixture, scale, freeboard_ft: fixture.freeboard_ft + delta },
      false,
    );
  }
}
const mesh = build(fixture, true);
assert.throws(() => stl(mesh.subarray(9)), /Open/);
const duplicate = new Float32Array(mesh.length + 9);
duplicate.set(mesh);
duplicate.set(mesh.subarray(0, 9), mesh.length);
assert.throws(() => stl(duplicate), /Coincident/);
console.log(
  "Cache eviction, invalid spacing, detached parts, tilted triples and welded STL checks passed",
);
