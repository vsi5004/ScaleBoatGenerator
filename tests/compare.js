// Compare the browser exports to saved desktop reports without running desktop CAD.
import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => JSON.parse(readFileSync(path));
const cat = read("site/catalog.json");
const rows = [
  [
    "preset",
    "desktop length",
    "desktop beam",
    "desktop height",
    "browser length",
    "browser beam",
    "browser height",
    "desktop mm3",
    "browser mm3",
    "volume delta %",
  ],
];
for (const key of Object.keys(cat.presets)) {
  const desktop = read(process.argv[2] + "/" + key + ".report.json");
  const browser = read("results/" + key + ".json");
  const delta = (browser.volume / desktop.mesh_volume_mm3 - 1) * 100;
  rows.push([
    key,
    ...desktop.dimensions_mm,
    ...browser.dimensions.map((x) => x.toFixed(4)),
    desktop.mesh_volume_mm3.toFixed(2),
    browser.volume.toFixed(2),
    delta.toFixed(2),
  ]);
}
writeFileSync(
  "results/comparison.csv",
  rows.map((row) => row.join(",")).join("\n") + "\n",
);
