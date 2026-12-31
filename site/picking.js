// A cut surface belongs to its tool even after it becomes part of the hull.
export function pickSurface(g, section, solid) {
  if (!g.surfaceTags) return solid;
  const tagged = g.op("selectable", [section, solid], () => solid.asOriginal());
  g.surfaceTags.set(tagged.originalID(), section);
  return tagged;
}

const sections = {
  "Bridge rail posts": "bridge_rails", "T-top": "printer",
  "Cabin access hatch": "bow_seating",
  "Bow seat cushions": "bow_seating", "Rod holders": "rod_holders", "Rod rack": "rod_holders",
  Radar: "radome", Planking: "cockpit_planks", Trim: "windscreen_trim",
  "Screen returns": "open_power", Windshield: "open_power", "Roof vent": "vent",
  "Portlight rims": "portlight_rims", Mullions: "window_frames",
  "Aft window frames": "aft_windows", "Bridge locker": "bridge_locker",
  Lockers: "cockpit_lockers", Treads: "platform_treads", Cells: "solar_panels",
  "Trampoline ties": "trampoline", Piping: "seams", "Clamp plates": "motor",
  "Bow post": "bow_post", "Anchor beam": "anchor", "Demi-hulls": "catamaran",
  "Bridge deck": "catamaran", Crossbeam: "catamaran", Hull: "hull",
};

export function sectionForPart(name, c, surface) {
  if (surface) {
    return ({ sloop: "sloop_cockpit", yacht: "yacht_cockpit", trawler: "trawler_deck",
      open_power: "hull", power: "hull" })[surface] ?? surface;
  }
  if (["Outboards", "Mounts", "Clamp plates"].includes(name)) return "outboards";
  if (["Coachroof", "Roof", "Aft roof", "Cabin"].includes(name)) {
    if (c.sloop) return "sloop_house";
    if (c.catamaran) return "cat_house";
  }
  const key = sections[name] ?? name.toLowerCase().replaceAll(" ", "_");
  if (c.fittings?.[key] || c[key] || key === "hull") return key;
  if (name === "Stanchions" || name === "Guardrails" || name === "Railings")
    return c.catamaran ? "side_rails" : name === "Guardrails" ? "bridge_rails" : "gear";
  if (name === "Rig") return c.cat_rig ? "cat_rig" : "sloop";
  if (name === "Anchor beam") return "bow_roller";
  return ["power", "open_power", "yacht", "trawler", "sloop", "catamaran", "dinghy"]
    .find(section => c[section]) ?? "hull";
}
