import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { assemble } from "../site/boats.js";
import { hull, reference, cruiserCoach } from "../site/hull.js";
import { createKernel } from "../site/kernel.js";
import { sequence } from "../site/random.js";
import { normalize } from "../site/settings.js";
import { stl } from "../site/stl.js";

const catalog = JSON.parse(readFileSync("site/catalog.json"));
const kernel = await createKernel(readFileSync("site/fleet.wasm"));
const scales = [87, 96, 100, 120, 144, 148, 150, 160, 173, 192, 200, 220];
const output = "results/cruiser-hatch-clearance";
mkdirSync(output, { recursive: true });
const report = [];

function configuration(scale, trial, seed) {
  const { random } = sequence(seed);
  const between = (a, b) => +(a + random() * (b - a)).toFixed(4);
  const c = structuredClone(catalog.presets.cruiser32);
  c.scale = scale;
  c.length_ft = between(24, 44);
  c.beam_ft = c.length_ft * between(0.26, 0.40);
  c.freeboard_ft = c.length_ft * between(0.08, 0.14);
  c.bow_rise = between(0.1, 0.6);
  c.bow_rake = between(0, 0.09);
  c.power.cabin_height_ft = between(3.5, 6.5);
  c.printer.wall_mm = between(0.4, 1.15);
  c.fittings.upholstery.roundness = Math.round(between(0, 100));
  Object.assign(c.fittings.bow_seating, {
    enabled: true, access_hatch: true, pads: trial !== 0,
    seat_width: trial === 3 ? 48 : between(28, 48),
    depth_ft: trial === 3 ? (scales.indexOf(scale) % 2 ? 2 : 0.6) : between(0.6, 2),
  });
  return normalize(catalog, c);
}

function inspect(c, solid, well, frame) {
  const { aft, fore, floor, seat } = well;
  const face = cruiserCoach(reference(c, catalog));
  const tolerance = 0.002;
  const halfWidth = frame.max[1];
  const sillRise = frame.min[2] - floor;
  assert.ok(sillRise > tolerance && frame.min[2] < seat, "Inaccessible sill");
  const span = fore - aft;
  // Check a continuous frame-wide volume in front of the hatch from floor
  // to head height. Include all finished fittings, cushions and integral seats.
  const start = aft + tolerance;
  const end = aft + span / 2;
  const bottom = floor + tolerance;
  const top = frame.max[2];
  const corridor = kernel.move(kernel.turn(kernel.plate([
    [face.frontAt(bottom)+tolerance,bottom], [end,bottom],
    [end,top], [face.frontAt(top)+tolerance,top],
  ], 0, 2 * halfWidth), 90, 0, 0), 0, halfWidth, 0);
  const overlap = solid.intersect(corridor);
  try { assert.ok(overlap.isEmpty(), "Bench or fitting intrudes into hatch approach"); }
  finally { overlap.delete(); }

  let clearance = Infinity;
  for (let i = 0; i <= 10; i++) {
    const x = start + (end - start) * i / 10;
    for (const z of [(floor + seat) / 2, seat + tolerance]) {
      for (const side of [-1, 1]) {
        const hits = solid.rayCast([x,0,z], [x,side * c.beam_ft * 304.8 / c.scale,z]);
        if (hits.length) clearance = Math.min(clearance, Math.abs(hits[0].position[1]) - halfWidth);
      }
    }
  }
  assert.ok(Number.isFinite(clearance) && clearance > 0, "No measured lateral clearance");
  // Below the sill, rays across almost the entire doorway must reach the
  // bulkhead itself. A cross-deck strip or a step would intercept these rays.
  for (const fraction of [-0.99,-0.5,0,0.5,0.99]) {
    const y = fraction * halfWidth;
    const z = floor + sillRise / 2;
    const hit = solid.rayCast([end,y,z], [face.frontAt(z) - 0.1,y,z])[0];
    assert.ok(hit && Math.abs(hit.position[0] - face.frontAt(z)) < tolerance, "Aisle blocked before sill");
    const x = aft + tolerance;
    const floorHit = solid.rayCast([x,y,z], [x,y,-1])[0];
    assert.ok(floorHit && Math.abs(floorHit.position[2] - floor) < tolerance, "Floor stops short of sill");
  }
  return { clearance_mm: clearance, sill_rise_mm: sillRise };
}

for (const scale of scales) {
  for (let trial = 0; trial < 4; trial++) {
    const seed = 76001 + scale * 4 + trial;
    const c = configuration(scale, trial, seed);
    const row = {scale, trial, seed, pads:c.fittings.bow_seating.pads};
    kernel.begin(c.printer, true);
    try {
      const d = reference(c, catalog);
      hull(kernel, d);
      assemble(kernel, c, catalog);
      assert.equal(kernel.parts.has("Bow seat cushions"), row.pads);
      const frame = kernel.parts.get("Cabin access hatch")[0].boundingBox();
      // The latch projects into the doorway by design. Test every other
      // finished part against the access path, then export with the hatch fitted.
      const surroundings = [...kernel.parts]
        .filter(([name]) => name !== "Cabin access hatch")
        .flatMap(([, parts]) => parts);
      const solid = kernel.M.union(surroundings);
      try { Object.assign(row, inspect(c, solid, d.bowWell, frame)); }
      catch (error) { row.clearance_error = error.message; }
      finally { solid.delete(); }
      const mesh = kernel.printable();
      const bytes = stl(mesh.xyz);
      assert.equal(new DataView(bytes).getUint32(80, true), mesh.triangles);
      assert.equal(bytes.byteLength, 84 + 50 * mesh.triangles);
      row.triangles = mesh.triangles;
    } catch (error) { row.build_error = error.message; }
    kernel.finish(!row.build_error);
    if (row.clearance_error || row.build_error) {
      writeFileSync(output + "/" + seed + ".json", JSON.stringify(c, null, 2));
      process.exitCode = 1;
    }
    report.push(row);
    writeFileSync(output + "/report.json", JSON.stringify(report, null, 2));
    console.log(scale, trial, row.clearance_error || row.clearance_mm, row.build_error || row.triangles);
  }
}
