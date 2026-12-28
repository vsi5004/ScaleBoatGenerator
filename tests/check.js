import { createKernel } from "../site/kernel.js";
import { assemble } from "../site/boats.js";
import { stl } from "../site/stl.js";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
mkdirSync("results", { recursive: true });
const cat = JSON.parse(readFileSync("site/catalog.json"));
const g = await createKernel(readFileSync("site/fleet.wasm"));
for (const [name, c] of Object.entries(cat.presets)) {
  if (process.argv[2] && !name.match(process.argv[2])) continue;
  g.begin(c.printer, !!process.argv[3]);
  try {
    assemble(g, c, cat);

    // Match the worker's export path. Materializing all preview layers
    // before union can change triangle order.
    if (!process.argv[3]) g.preview();
    const { xyz, ...report } = g.printable();

    writeFileSync("results/" + name + ".json", JSON.stringify(report));
    console.log(name, report.triangles);
    writeFileSync("results/" + name + ".stl", new Uint8Array(stl(xyz)));
    g.finish(true);
  } catch (e) {
    console.error(name, e.stack?.slice(0, 400) || e);
    g.finish(false);
    process.exitCode = 1;
  }
}
