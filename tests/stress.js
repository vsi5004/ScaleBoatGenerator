// Deterministic edits across every family, with optional fittings enabled.
import { createKernel } from "../site/kernel.js";
import { assemble } from "../site/boats.js";

import { stl } from "../site/stl.js";
import { readFileSync } from "node:fs";
const cat = JSON.parse(readFileSync("site/catalog.json"));
const g = await createKernel(readFileSync("site/fleet.wasm"));
for (const [name, p] of Object.entries(cat.presets)) {
  if (!p.fittings || (process.argv[2] && !name.match(process.argv[2])))
    continue;
  for (let trial = 0; trial < 4; trial++) {
    let seed = 173 + trial;
    const next = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
    const c = structuredClone(p);
    c.scale = [100, 148, 192, 220][trial];
    for (const [group, controls] of Object.entries(
      cat.fitting_controls[p.family],
    )) {
      const o = c.fittings[group];
      for (const [k, s] of Object.entries(controls)) {
        if (s.type === "boolean") o[k] = k === "enabled" || next() > 0.36;
        else if (s.enum) o[k] = s.enum[trial % s.enum.length];
        else {
          const v = s.minimum + next() * (s.maximum - s.minimum);
          o[k] = s.type === "integer" ? Math.round(v) : v;
        }
      }
    }
    if (c.gear)
      Object.assign(c.gear, {
        join_bow: true,
        taper_stern: true,
        rounded_bow: trial !== 2,
        taper_bow: trial === 3,
      });
    // Exercise the geometry independently of restrictions on accessory overlap.
    g.begin(c.printer, false);
    try {
      assemble(g, c, cat);
      const m = g.printable();
      stl(m.xyz);
      g.finish(true);
      console.log(name, trial, m.triangles);
    } catch (e) {
      console.error(name, trial, e.message?.slice(0, 240) || e);
      process.exitCode = 1;
      g.finish(false);
    }
  }
}
