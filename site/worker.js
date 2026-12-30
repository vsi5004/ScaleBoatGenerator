import { createKernel } from "./kernel.js";
import { assemble } from "./boats.js";
import { archive } from "./archive.js";
import { stl } from "./stl.js";

import { loadEngine, historyStore, preload } from "./assets.js";
async function init() {
  const [catalog, engine] = await Promise.all([
    fetch("./catalog.json").then((r) => r.json()),
    loadEngine(),
  ]);
  const preview = await createKernel(engine.module);
  return { catalog, engine, preview, history: historyStore(engine.version) };
}
let fine, ready;
self.onmessage = async ({ data: { c, exporting, known, batch, key } }) => {
  const progress = (stage) => postMessage({ stage });
  let g;
  try {
    if (!ready) progress("Loading SolidCore and Manifold");
    const { catalog, engine, preview, history } = await (ready ??= init());
    const start = performance.now();
    progress(
      exporting ? "Preparing print geometry" : "Lofting hull and fittings",
    );
    if (exporting) fine ??= await createKernel(engine.module);
    g = exporting ? fine : preview;
    if (batch) {
      const zip = archive(g, catalog, batch, progress);
      postMessage({ zip }, [zip.buffer]);
      return;
    }
    if (catMatches(catalog, key, c)) await preload(g, engine, key, exporting);
    if (!exporting) await history.restore(g.loftCache, c.family);
    g.begin(c.printer, exporting, !exporting);
    const first = !exporting && !known.length;
    const wire = assemble(
      g,
      c,
      catalog,
      first
        ? () => {
            postMessage({ partial: g.preview() });
            progress("Adding deck hardware and superstructure");
          }
        : undefined,
    );
    const stats = {
      inspection: g.inspection,
      restored: g.restored,
      hits: g.hits,
      misses: g.misses,
      lofts: g.lofts,
      wire,
    };
    if (exporting) {
      progress("Joining solids at the waterline");
      const { xyz, ...report } = g.printable();
      progress("Checking edges and writing STL");
      const bytes = stl(xyz);
      postMessage({ bytes, report }, [bytes]);
    } else {
      progress("Updating preview");
      const layers = g.preview();
      const cached = new Set(known);
      for (const items of Object.values(layers))
        for (const item of items) if (cached.has(item.id)) delete item.xyz;
      postMessage({ layers, ...stats, ms: performance.now() - start });
    }
    g.finish(true);
    if (!exporting) history.save(g, c.family);
  } catch (e) {
    if (!g) ready = null;
    if (g?.next) g.finish(false);
    postMessage({ error: e.message || String(e) });
  }
};
function catMatches(cat, key, c) {
  return (
    cat.presets[key]?.scale === c.scale && cat.presets[key]?.family === c.family
  );
}
