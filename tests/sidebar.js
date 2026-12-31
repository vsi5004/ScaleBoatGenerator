import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sidebarSections } from "../site/sidebar.js";
import { normalize } from "../site/settings.js";

const catalog = JSON.parse(readFileSync("site/catalog.json"));
for (const [id, preset] of Object.entries(catalog.presets)) {
  const c = normalize(catalog, preset);
  if (c.fittings?.bow_seating) c.fittings.bow_seating.enabled = false;
  const categories = sidebarSections(c);
  const groups = categories.flatMap(category => category.groups);
  assert.equal(new Set(groups.map(group => group.key)).size, groups.length, id);

  // Check coverage against the saved configuration, independently of the UI
  // layout. Splitting one settings object across panels must not lose a field.
  for (const [name, obj] of [...Object.entries(c), ...Object.entries(c.fittings ?? {})]) {
    if (!obj || typeof obj !== "object" || name === "fittings") continue;
    const keys = groups.filter(group => group.obj === obj).flatMap(group => group.keys);
    assert.deepEqual(keys.sort(), Object.keys(obj).sort(), id + " " + name);
  }
  function categoryOf(key) {
    return categories.find(category => category.groups.some(group => group.key === key))?.name;
  }
  if (c.power || c.open_power) assert.equal(categoryOf("outboards"), categoryOf("motor"));
  if (c.fittings?.deck_rod_holders && c.fittings?.rod_holders)
    assert.equal(categoryOf("deck_rod_holders"), categoryOf("rod_holders"));
  if (c.fittings?.bow_seating) {
    c.fittings.bow_seating.enabled = true;
    const visible = sidebarSections(c).flatMap(category => category.groups.map(group => group.key));
    for (const key of ["foredeck", "gear_hatch", "hatch"]) assert.ok(!visible.includes(key), id);
    assert.ok(visible.includes("bow_seating"), id);
  }
}
console.log("Sidebar coverage verified for every preset");
