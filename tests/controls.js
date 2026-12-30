// Exercise a single field at a time with all prerequisite details switched on.
// Comparing shape identities catches controls that never reach a geometry operation.
import { createKernel } from "../site/kernel.js";
import { assemble } from "../site/boats.js";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const cat = JSON.parse(readFileSync("site/catalog.json"));
const g = await createKernel(readFileSync("site/fleet.wasm"));
let count = 0;
for (const p of Object.values(cat.presets)) {
  if (!p.fittings || p.wire_mast || (!p.gear && p.sloop)) continue;
  const c = structuredClone(p);
  const props = cat.fitting_controls[c.family];
  for (const [name, meta] of Object.entries(props)) {
    const o = c.fittings[name];
    for (const k of Object.keys(meta))
      if (typeof o[k] === "boolean") o[k] = true;
  }
  if (c.open_power && !c.gear) c.gear = cat.presets.cruiser32.gear;
  function signature() {
    g.begin(c.printer, false);
    assemble(g, c, cat);
    return JSON.stringify(
      Array.from(g.parts, ([group, items]) => [
        group,
        items.map((x) => g.ids.get(x)),
      ]),
    );
  }
  const ref = signature();
  g.finish(true);
  assert.equal(signature(), ref);
  assert.equal(g.misses, 0);
  g.finish(true);
  for (const [name, meta] of Object.entries(props)) {
    const o = c.fittings[name];
    // Foredeck boards and the bow locker are replaced by the seating layout.
    // Exercise each group in the layout in which its controls are visible.
    if (c.fittings.bow_seating) c.fittings.bow_seating.enabled = name === "bow_seating";
    const baseline = signature();
    g.finish(true);
    for (const [k, s] of Object.entries(meta)) {
      const value = o[k];
      o[k] = s.enum
        ? s.enum.find((v) => v !== value)
        : s.type === "boolean"
          ? !value
          : value === s.minimum
            ? s.maximum
            : s.minimum;
      try {
        if (signature() === baseline) throw Error("No change");
        count++;
      } catch (e) {
        console.error(c.family, name, k, e.message);
        process.exitCode = 1;
      } finally {
        g.finish(false);
        o[k] = value;
      }
    }
  }
}
console.log(count, "individual fitting edits changed the operation graph");
