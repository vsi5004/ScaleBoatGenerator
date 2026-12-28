import { normalize } from "../site/settings.js";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const cat = JSON.parse(readFileSync("site/catalog.json"));
for (const [key, p] of Object.entries(cat.presets)) {
  assert.deepEqual(normalize(cat, p), p, key);
  if (process.argv[2])
    assert.deepEqual(
      normalize(
        cat,
        JSON.parse(readFileSync(process.argv[2] + "/" + key + ".json")),
      ),
      p,
      key,
    );
}
assert.throws(() => normalize(cat, { ...cat.presets.cruiser32, scale: 500 }));
assert.throws(() =>
  normalize(cat, { ...cat.presets.cruiser32, gear: { rails: 1 } }),
);
