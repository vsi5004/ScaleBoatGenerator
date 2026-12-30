import { createKernel } from "../site/kernel.js";
import { assemble } from "../site/boats.js";
import { normalize } from "../site/settings.js";
import { stl } from "../site/stl.js";
import { readFileSync } from "node:fs";
const cat = JSON.parse(readFileSync("site/catalog.json"));
const g = await createKernel(readFileSync("site/fleet.wasm"));
for (const [name, p] of Object.entries(cat.presets)) {
  if (process.argv[2] && !name.match(process.argv[2])) continue;
  for (const scale of [87, 220]) {
    const c = structuredClone(p);
    c.scale = scale;
    if (c.gear)
      Object.assign(c.gear, {
        join_bow: true,
        taper_stern: true,
        taper_bow: scale === 220,
      });
    const m = c.power || c.open_power;
    if (m)
      Object.assign(m, {
        style: scale === 87 ? "classic" : "sport",
        tilt_deg: 19,
        mount: scale === 87 ? "offset" : "transom",
        outboards: scale === 87 ? 3 : 4,
        size_percent: 82,
      });
    const f = c.fittings;
    if (f?.rod_holders) f.rod_holders.enabled = true;
    if (f?.deck_rod_holders) f.deck_rod_holders.enabled = true;
    if (f?.radome)
      Object.assign(f.radome, {
        style: scale === 87 ? "open_array" : "low_profile",
        enabled: true,
      });
    if (f?.wipers) f.wipers.enabled = true;
    if (c.cat_rig && scale === 220)
      c.wire_mast = cat.presets.wiremodern40.wire_mast;
    g.begin(c.printer, false);
    try {
      assemble(g, normalize(cat, c), cat);
      const m = g.printable();
      stl(m.xyz);
      g.finish(true);
      console.log(name, scale, m.triangles);
    } catch (e) {
      console.error(name, scale, e.message?.slice(0, 240) || e);
      process.exitCode = 1;
      g.finish(false);
    }
  }
}
