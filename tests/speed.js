import { readFileSync } from "node:fs";
import { createKernel } from "../site/kernel.js";
import { assemble } from "../site/boats.js";
import { stl } from "../site/stl.js";
const cat = JSON.parse(readFileSync("site/catalog.json"));
const bytes = readFileSync("site/fleet.wasm");
const g = await createKernel(bytes);
function time(c, fine = false) {
  const start = performance.now();
  g.begin(c.printer, fine);
  assemble(g, c, cat);
  const built = performance.now();
  if (fine) stl(g.printable().xyz);
  else g.preview();
  g.finish(true);
  return {
    ms: Math.round(performance.now() - start),
    build: Math.round(built - start),
    lofts: g.lofts,
  };
}
for (const key of [
  "cruiser32",
  "sailcat42",
  "console26",
  "fittedmodern40",
  "yacht52",
]) {
  const c = structuredClone(cat.presets[key]);
  const preview = time(c);
  const o = c.fittings.radome || c.fittings.winches;
  o.enabled = true;
  o.size = 110;
  const edit = time(c);
  o.size = 100;
  const print = time(cat.presets[key], true);
  console.log(JSON.stringify({ key, preview, edit, print }));
}
