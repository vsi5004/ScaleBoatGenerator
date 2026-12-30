import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createKernel } from "../site/kernel.js";
import { assemble } from "../site/boats.js";
import { stl } from "../site/stl.js";
import { LoftCache } from "../site/cache.js";

import { reference, hull, deckSockets } from "../site/hull.js";
import { deckGear } from "../site/deck.js";

const cache = new LoftCache(8);
for (const id of [1, 2]) cache.set(id, new Float32Array(1));
assert.ok(cache.get(1));
cache.set(3, new Float32Array(1));
assert.equal(cache.get(2), undefined);
assert.equal(cache.bytes, 8);
assert.deepEqual([...cache.dirty], [1, 3]);

const cat = JSON.parse(readFileSync("site/catalog.json"));
// In plan view, the forward rail must turn continuously toward the stem.
for (const rounded_bow of [false, true]) {
  const cruiser = structuredClone(cat.presets.cruiser32);
  Object.assign(cruiser.gear, { join_bow: true, rounded_bow });
  const d = reference(cruiser, cat);
  let starboard;
  deckGear({
    tube: points => points,
    cyl() {},
    part(name, points) {
      if (name === "Railings") starboard = points;
    },
  }, { ...d, f: {} });
  const bow = starboard.filter(([x, y]) => x > 0.82 * d.L && y >= 0);
  assert.ok(bow.length > 10);
  assert.ok(Math.abs(bow.at(-1)[1]) < 1e-8);
  let previousSlope = 0;
  for (let i = 1; i < bow.length; i++) {
    const [x, y] = bow[i];
    const slope = (y - bow[i - 1][1]) / (x - bow[i - 1][0]);
    assert.ok(slope <= previousSlope + 1e-8, "Inverted bow rail curve");
    previousSlope = slope;
  }
}

const fixture = JSON.parse(readFileSync("tests/tilted-triple.json"));
const g = await createKernel(readFileSync("site/fleet.wasm"));
// Probe the exported solid along the socket axis. Deck holders must leave a
// floor, and the roof bore must disappear when the configured wall cannot fit.
for (const scale of [87, 160]) {
  const c = structuredClone(cat.presets.cruiser32);
  c.scale = scale;
  c.printer.wall_mm = 0.4;
  Object.assign(c.fittings.rod_holders, { enabled: true, angle: 0, diameter_in: 5 });
  const sockets = c.fittings.deck_rod_holders;
  sockets.enabled = true;
  g.begin(c.printer, true);
  const d = reference(c, cat);
  const body = hull(g, d);
  const drilled = deckSockets(g, d, body);
  const t = sockets.position / 100;
  const x = t * d.L;
  const cap = d.f.gunwale;
  const y = (d.breadth(t) - cap.inset - cap.width + d.well.w / 2) / 2;
  for (const sign of [-1, 1]) {
    const surface = solid =>
      solid.rayCast([x, sign * y, 2 * d.D], [x, sign * y, -1])[0].position[2];
    assert.ok(Math.abs(surface(body) - surface(drilled) - sockets.depth_in * d.unit / 12) < 0.03);
  }
  assemble(g, c, cat);
  const holder = g.parts.get("Rod holders")[0];
  const { min, max } = holder.boundingBox();
  const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2];
  const top = holder.rayCast([...center, max[2] + 1], [...center, min[2] - 1])[0].position[2];
  assert.ok(scale === 87 ? top < max[2] - 0.2 : Math.abs(top - max[2]) < 0.001);
  stl(g.printable().xyz);
  g.finish(true);
}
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
