import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assemble } from "../site/boats.js";
import { hull, reference, cruiserCoach } from "../site/hull.js";
import { createKernel } from "../site/kernel.js";
import { normalize } from "../site/settings.js";
import { stl } from "../site/stl.js";

const cat = JSON.parse(readFileSync("site/catalog.json"));
const g = await createKernel(readFileSync("site/fleet.wasm"));
for (const id of ["console26", "runabout22", "cruiser32"]) {
  const cases = [[87, 0.6, 28, false], [160, 1.2, 38, true], [220, 2, 48, true]];
  if (id === "console26") cases.push([160, 1.8, 38, true]);
  for (const [scale, depth, width, pads] of cases) {
    const c = structuredClone(cat.presets[id]);
    c.scale = scale;
    c.gear ??= structuredClone(cat.presets.cruiser32.gear);
    Object.assign(c.fittings.bow_seating, {enabled:true, depth_ft:depth, seat_width:width, pads});
    g.begin(c.printer, true);
    const d = reference(c, cat);
    const body = hull(g, d);
    const { aft, fore, aftWidth, foreWidth, floor, seat, aisle } = d.bowWell;
    assert.ok(seat > floor && seat < d.deck(aft));
    if (id === "console26") {
      const cockpitEnd = d.well.x + d.well.l / 2;
      const start = cockpitEnd - 0.02 * d.L, end = aft + 0.03 * d.L;
      const z = Math.max(d.well.floor, floor) + 0.01;
      for (const y of [-0.7, 0, 0.7].map(f => f * aisle * aftWidth)) {
        assert.equal(body.rayCast([start,y,z], [end,y,z]).length, 0, "Raised divider across bow aisle");
        for (const [x, expected] of [[start, d.well.floor], [end, floor]]) {
          const top = body.rayCast([x,y,3 * d.D], [x,y,-1])[0];
          assert.ok(Math.abs(top.position[2] - expected) < 0.002);
        }
      }
      if (depth === 1.8) assert.equal(floor, d.well.floor, "Near-level decks should meet flush");
    }
    for (const t of [0.12, 0.5, 0.88]) {
      const x = aft + t * (fore - aft);
      const width = aftWidth + t * (foreWidth - aftWidth);
      for (const fraction of [0, -(1 + aisle) / 2, (1 + aisle) / 2]) {
        const y = width * fraction;
        const hits = body.rayCast([x, y, 3 * d.D], [x, y, -1]);
        assert.ok(hits.length >= 2);
        assert.ok(Math.abs(hits[0].position[2] - (fraction ? seat : floor)) < 0.002);
        assert.ok(hits[0].position[2] - hits[1].position[2] >= c.printer.wall_mm - 0.002);
      }
    }
    assemble(g, normalize(cat,c), cat);
    const cruiser = id === "cruiser32";
    assert.equal(g.parts.has("Cabin access hatch"), cruiser);
    if (cruiser) {
      const coach = g.parts.get("Coachroof")[0];
      const hatch = g.parts.get("Cabin access hatch")[0].boundingBox();
      const face = cruiserCoach(d);
      const original = cruiserCoach({ ...d, f: { ...d.f, bow_seating: { enabled: false } } });
      assert.ok(face.rake > 0 && face.rake < original.rake);
      assert.ok(Math.abs(face.frontAt(face.z + face.height) - original.frontAt(face.z + face.height)) < 1e-6);
      assert.ok(face.frontAt(floor) < original.frontAt(floor), "Sill must leave more footroom");
      const xs = [0.35,0.68].map(t => {
        const z = face.z + t * face.height;
        const hit = coach.rayCast([fore,0,z],[0,0,z])[0];
        assert.ok(Math.abs(hit.position[0] - face.frontAt(z)) < 0.005, "Cabin front and hatch approach share the steeper rake");
        return hit.position[0];
      });
      assert.ok(xs[1] < xs[0]);
      assert.ok(aftWidth > 0.55 * d.breadth(aft / d.L), "Widen the seating to the side decks");
      assert.ok(hatch.min[2] > floor && hatch.min[2] < seat, "Sill accessible from aisle");
      assert.ok(hatch.max[1] < aftWidth * aisle, "Benches must clear doorway");
      const level = (floor + hatch.min[2]) / 2;
      const approach = body.rayCast([fore - 0.1, 0, level], [face.frontAt(level) - 0.1, 0, level]);
      assert.ok(approach.length && Math.abs(approach[0].position[0] - face.frontAt(level)) < 0.002,
        "Aisle must reach the bulkhead without a strip of raised deck");
    }
    assert.equal(g.parts.has("Bow seat cushions"), pads);
    assert.ok(!g.parts.has("Foredeck") && !g.parts.has("Hatch"));
    if (id === "runabout22") assert.ok(!g.parts.has("Locker"));
    stl(g.printable().xyz);
    g.finish(true);
    if (cruiser) {
      c.fittings.bow_seating.access_hatch = false;
      g.begin(c.printer, false);
      assemble(g, c, cat);
      assert.ok(!g.parts.has("Cabin access hatch"));
      assert.ok(!g.parts.has("Foredeck"));
      g.finish(true);
      c.fittings.bow_seating.access_hatch = true;
    }
    c.fittings.bow_seating.enabled = false;
    g.begin(c.printer, false);
    assemble(g, c, cat);
    assert.ok(!g.parts.has("Cabin access hatch"));
    assert.ok(g.parts.has("Foredeck") && g.parts.has("Hatch"));
    if (id === "runabout22") assert.ok(g.parts.has("Locker"));
    g.finish(true);
    console.log(id, scale, "bow seating and restored foredeck verified");
  }
}
