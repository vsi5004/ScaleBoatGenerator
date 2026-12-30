import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { assemble } from "../site/boats.js";
import { deckSockets, hull, reference } from "../site/hull.js";
import { createKernel } from "../site/kernel.js";
import { sequence } from "../site/random.js";
import { normalize } from "../site/settings.js";
import { stl } from "../site/stl.js";

const catalog = JSON.parse(readFileSync("site/catalog.json"));
const kernel = await createKernel(readFileSync("site/fleet.wasm"));
const scales = [87, 96, 100, 120, 144, 148, 150, 160, 173, 192, 200, 220];
const directory = "results/socket-stress";
mkdirSync(directory, { recursive: true });

function configuration(preset, scale, seed) {
  const c = structuredClone(preset);
  const { random } = sequence(seed);
  c.scale = scale;
  for (const name of ["rod_holders", "deck_rod_holders"]) {
    const group = c.fittings[name];
    if (!group) continue;
    for (const [key, spec] of Object.entries(catalog.fitting_controls[c.family][name])) {
      if (key === "enabled") group[key] = true;
      else {
        const value = spec.minimum + random() * (spec.maximum - spec.minimum);
        group[key] = spec.type === "integer" ? Math.round(value) : Number(value.toFixed(3));
      }
    }
  }
  if (c.fittings.gunwale) c.fittings.gunwale.enabled = random() > 0.25;
  c.printer.wall_mm = Number((0.4 + random() * 0.6).toFixed(3));
  return normalize(catalog, c);
}

function inspectSockets(c) {
  const d = reference(c, catalog);
  const body = hull(kernel, d);
  const cylinders = new Map();
  let cutters = [];
  // Observe the actual drill solids passed to subtraction, without duplicating
  // the production placement formula or guessing the effective clipped depth.
  const probe = {
    join: (...args) => kernel.join(...args),
    cyl(x,y,z,r,h) {
      const shape = kernel.cyl(x,y,z,r,h);
      cylinders.set(shape, { x,y,z,r });
      return shape;
    },
    cut(stock, ...tools) {
      cutters = tools.map(tool => cylinders.get(tool));
      return kernel.cut(stock, ...tools);
    },
  };
  const drilled = deckSockets(probe, d, body);
  assert.equal(cutters.length, c.fittings.deck_rod_holders.count * (c.catamaran ? 1 : 2));
  let clearance = Infinity;
  for (const {x,y,z,r} of cutters) {
    const from = d.deck(x) + 2;
    const surface = drilled.rayCast([x,y,from], [x,y,-1]);
    assert.ok(surface.length >= 2 && Math.abs(surface[0].position[2]-z) < 0.001, "Missing blind socket floor");
    let lowestDeck = Infinity;
    for (let i = 0; i < 32; i++) {
      const angle = i * Math.PI / 16;
      const px = x + (r + 0.01) * Math.cos(angle);
      const py = y + (r + 0.01) * Math.sin(angle);
      const hits = body.rayCast([px,py,from], [px,py,-1]);
      assert.ok(hits.length >= 2 && hits[0].position[2] > z, "Socket breaks through deck edge");
      clearance = Math.min(clearance, z - hits[1].position[2]);
      lowestDeck = Math.min(lowestDeck, hits[0].position[2]);
    }
    // Boolean difference checks the entire bore footprint plus 0.01 mm of
    // side stock, including the floor, against the original cockpit and hull.
    const bottom = z - 0.01;
    const plug = kernel.cyl(x,y,bottom,r+0.01,lowestDeck-0.001-bottom);
    assert.ok(kernel.cut(plug,body).volume() < 1e-7, "Socket intersects hull exterior or cockpit");
  }
  assert.ok(clearance > 0.01, "Socket breaks through underside");
  return { sockets: cutters.length * (c.catamaran ? 2 : 1), clearance };
}

const report = [];
for (const [id,preset] of Object.entries(catalog.presets)) {
  if (!preset.fittings?.deck_rod_holders || (process.argv[2] && id !== process.argv[2])) continue;
  for (const [index,scale] of scales.entries()) {
    const seed = 39173 + 127 * Object.keys(catalog.presets).indexOf(id) + index;
    const c = configuration(preset, scale, seed);
    const row = { id, scale, seed };
    kernel.begin(c.printer, true);
    try {
      try { Object.assign(row, inspectSockets(c)); }
      catch (error) { row.socketError = error.message; }
      assemble(kernel, c, catalog);
      const mesh = kernel.printable();
      const bytes = stl(mesh.xyz);
      assert.equal(bytes.byteLength, 84 + 50 * mesh.triangles);
      row.triangles = mesh.triangles;
    } catch (error) { row.exportError = error.message; }
    kernel.finish(!row.exportError);
    if (row.socketError || row.exportError) {
      writeFileSync(directory + "/" + id + "-" + seed + ".json", JSON.stringify(c));
      process.exitCode = 1;
    }
    report.push(row);
    writeFileSync(directory + "/report" + (process.argv[2] || "") + ".json", JSON.stringify(report,null,2));
    console.log(id, scale, row.socketError || row.sockets, row.exportError || row.triangles);
  }
}
assert.ok(report.length > 0, "No rod-holder presets were tested");
