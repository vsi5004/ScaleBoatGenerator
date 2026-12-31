import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assemble } from "../site/boats.js";
import { hull, reference } from "../site/hull.js";
import { createKernel } from "../site/kernel.js";
import { normalize } from "../site/settings.js";
import { stl } from "../site/stl.js";

const cat = JSON.parse(readFileSync("site/catalog.json"));
const g = await createKernel(readFileSync("site/fleet.wasm"));
for (const id of ["console26", "runabout22", "cruiser32"]) {
  for (const [scale, depth, width, pads] of [[87, 0.6, 28, false], [160, 1.2, 38, true], [220, 2, 48, true]]) {
    const c = structuredClone(cat.presets[id]);
    c.scale = scale;
    c.gear ??= structuredClone(cat.presets.cruiser32.gear);
    Object.assign(c.fittings.bow_seating, {enabled:true, depth_ft:depth, seat_width:width, pads});
    g.begin(c.printer, true);
    const d = reference(c, cat);
    const body = hull(g, d);
    const { aft, fore, aftWidth, foreWidth, floor, seat, aisle } = d.bowWell;
    assert.ok(seat > floor && seat < d.deck(aft));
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
      assert.ok(hatch.min[0] < aft && hatch.max[0] > aft, "Frame must bed into bulkhead");
      assert.ok(Math.abs(coach.boundingBox().max[0] - aft) < 0.002);
      assert.ok(hatch.min[2] > floor && hatch.min[2] < seat, "Sill accessible from aisle");
      assert.ok(hatch.max[1] < aftWidth * aisle, "Benches must clear doorway");
      const approach = body.rayCast([fore - 0.1, 0, (floor + hatch.min[2]) / 2],
        [aft - 0.1, 0, (floor + hatch.min[2]) / 2]);
      assert.ok(approach.length && Math.abs(approach[0].position[0] - aft) < 0.002,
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
