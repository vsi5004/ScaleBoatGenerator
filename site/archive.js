import { zipSync, strToU8 } from "./fflate.js";
import { assemble } from "./boats.js";
import { stl } from "./stl.js";
import { plan } from "./plan.js";

export function archive(g, cat, options, progress) {
  const members = plan(cat, options);
  const files = {};
  const json = (value) => strToU8(JSON.stringify(value, null, 2));
  for (const [i, m] of members.entries()) {
    progress("Building " + (i + 1) + " of " + members.length + " · " + m.id);
    const path = m.id + "/";
    g.begin(m.config.printer, true);
    try {
      const wire = assemble(g, m.config, cat);
      const { xyz, ...report } = g.printable();
      files[path + "boat.stl"] = new Uint8Array(stl(xyz));
      files[path + "boat.json"] = json(m.config);
      files[path + "report.json"] = json({ ...report, wire });
      g.finish(true);
    } catch (e) {
      g.finish(false);
      throw Error(m.id + " · " + e.message);
    }
  }
  files["manifest.json"] = json({ ...options, members });
  progress("Packing fleet");
  return zipSync(files, { level: 1 });
}
