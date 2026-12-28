import { archive } from "../site/archive.js";
import { createKernel } from "../site/kernel.js";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { unzipSync } from "../site/fflate.js";
import assert from "node:assert/strict";
const cat = JSON.parse(readFileSync("site/catalog.json"));
const g = await createKernel(readFileSync("site/fleet.wasm"));
const bytes = archive(
  g,
  cat,
  { selection: "balanced", count: 3, scale: 160, seed: 1234 },
  console.log,
);
const files = unzipSync(bytes);
assert.equal(Object.keys(files).length, 10);
for (const m of JSON.parse(new TextDecoder().decode(files["manifest.json"]))
  .members) {
  const size =
    JSON.parse(new TextDecoder().decode(files[m.id + "/report.json"]))
      .triangles *
      50 +
    84;
  assert.equal(files[m.id + "/boat.stl"].length, size);
}
mkdirSync("results", { recursive: true });
writeFileSync("results/example.zip", bytes);
