// Precompute only the underlying SolidCore lofts. All fittings, cuts, and
// Boolean unions still follow the same parameter graph at runtime.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { assemble } from "../site/boats.js";
import { createKernel } from "../site/kernel.js";
const wasm = readFileSync("site/fleet.wasm");
const cat = JSON.parse(readFileSync("site/catalog.json"));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const manifest = { engine: sha(wasm), bundles: {} };
mkdirSync("site/lofts", { recursive: true });
writeFileSync("site/fleet.wasm.gz", gzipSync(wasm, { level: 9 }));
const g = await createKernel(wasm);
for (const quality of [false, true]) {
  for (const [id, c] of Object.entries(cat.presets)) {
    g.begin(c.printer, quality);
    assemble(g, c, cat);
    const header = [],
      chunks = [];
    for (const key of g.next.keys())
      if (key.startsWith("loft")) {
        const xyz = g.loftCache.get(key);
        header.push([key, xyz.length]);
        chunks.push(Buffer.from(xyz.buffer, xyz.byteOffset, xyz.byteLength));
      }
    const index = Buffer.from(JSON.stringify(header));
    const size = Buffer.alloc(4);
    size.writeUInt32LE(index.length);
    const bytes = gzipSync(Buffer.concat([size, index, ...chunks]), {
      level: 3,
    });
    const file = id + (quality ? "-print" : "") + ".bin";
    writeFileSync("site/lofts/" + file, bytes);
    manifest.bundles[file] = sha(bytes);
    g.finish(true);
    console.log(file, header.length, bytes.length);
  }
}
writeFileSync("site/lofts/index.json", JSON.stringify(manifest));
