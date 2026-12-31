// Entries identify the settings object and, for objects shared by several
// features, the fields that belong here. Saved boat files keep their schema.
const engines = "outboards style size_percent mount spacing_in mount_offset_in tilt_deg";
const categories = [
  ["Hull & deck", [
    ["hull", "Hull shape", "boat", "bow_rise stern_rise bow_rake stern_rake"],
    ["catamaran", "Twin hulls", "catamaran", "hull_beam_ft tunnel_height_ft"],
    ["sloop_cockpit", "Cockpit", "sloop", "cockpit_depth_ft"],
    ["yacht_cockpit", "Cockpit", "yacht", "cockpit_depth_ft"],
    ["trawler_deck", "Work deck", "trawler", "workdeck_depth_ft"],
    ["dinghy", "Cockpit floor", "dinghy", "floor_depth_ft"],
    ["gunwale", "Gunwale cap"], ["stripe", "Hull stripe"], ["foredeck", "Foredeck boards"],
    ["cockpit_planks", "Cockpit planking"], ["slats", "Cockpit floor slats"],
    ["floorboards", "Floorboards"], ["platform_treads", "Swim platform treads"],
    ["trampoline", "Trampoline"],
  ]],
  ["Railings", [
    ["gear", "Deck rails", "gear", "rails rail_height_ft join_bow rounded_bow taper_bow taper_stern curved_taper taper_percent"],
    ["side_rails", "Side rails"], ["bridge_rails", "Flybridge rails"],
  ]],
  ["Seating & upholstery", [
    ["bow_seating", "Bow seating"], ["dinghy_seats", "Thwarts", "dinghy", "seat_height_ft seat_width_ft"],
    ["front_seats", "Front seats"], ["rear_bench", "Rear bench"], ["bridge_bench", "Flybridge bench"],
    ["leaning_post", "Leaning post"], ["sun_pad", "Sun pad"], ["cushions", "Cushions"],
    ["backrests", "Backrests"], ["upholstery", "Upholstery"], ["seams", "Cushion seams"],
  ]],
  ["Engines & mounts", [
    ["outboards", "Outboard setup", "power", engines], ["outboards", "Outboard setup", "open_power", engines],
    ["motor", "Engine detailing"], ["engine_lid", "Engine cover"],
  ]],
  ["Cabin & roof", [
    ["power", "Cabin", "power", "cabin_height_ft"], ["sloop_house", "Coachroof", "sloop", "coachroof_ft"],
    ["cat_house", "Saloon", "catamaran", "saloon_height_ft"],
    ["trawler", "Wheelhouse & stack", "trawler", "house_height_ft stack_height_ft"],
    ["yacht", "Saloon & arch", "yacht", "saloon_height_ft arch_height_ft"],
    ["skylight", "Skylight"], ["vent", "Roof vent"], ["runners", "Roof runners"],
    ["radome", "Radar"], ["solar_panels", "Solar panels"],
  ]],
  ["Windows & windshield", [
    ["open_power", "Windshield height", "open_power", "windshield_ft"],
    ["recess", "Window recesses"], ["window_frames", "Window frames"], ["aft_windows", "Aft windows"],
    ["portlight_rims", "Portlight rims"], ["windscreen_trim", "Windshield trim"],
    ["divider", "Windshield divider"], ["wipers", "Windshield wipers"],
  ]],
  ["Helm", [["wheel", "Steering wheel"], ["dash", "Dashboard"], ["glovebox", "Glovebox"]]],
  ["Fishing rod holders", [["rod_holders", "Roof rod holders"], ["deck_rod_holders", "Deck rod holders"]]],
  ["Anchoring & deck hardware", [
    ["anchor", "Anchor"], ["bow_roller", "Bow roller"], ["windlass", "Windlass"],
    ["cleats", "Cleats"], ["bow_post", "Bow post"], ["rowlocks", "Rowlocks"],
  ]],
  ["Hatches & lockers", [
    ["gear_hatch", "Foredeck hatch", "gear", "hatch"], ["hatch", "Hatch hardware"],
    ["companionway", "Companionway"], ["locker", "Deck locker"],
    ["cockpit_lockers", "Cockpit lockers"], ["bridge_locker", "Flybridge locker"],
  ]],
  ["Sails & rigging", [
    ["sloop", "Mast & boom", "sloop", "mast_ratio boom_ratio"], ["cat_rig", "Mast & boom", "cat_rig"],
    ["wire_mast", "Mast socket", "wire_mast"], ["spreaders", "Spreaders"], ["winches", "Winches"],
  ]],
  ["Printer settings", [["printer", "Print dimensions & resolution", "printer"]]],
];

export function sidebarSections(c) {
  const seating = c.fittings?.bow_seating?.enabled;
  return categories.map(([name, entries]) => {
    const groups = [];
    for (const [key, label, source, subset] of entries) {
      const obj = source === "boat" ? c : source ? c[source] : c.fittings?.[key];
      if (!obj) continue;
      if (seating && (["gear_hatch", "hatch", "foredeck"].includes(key) ||
          (key === "locker" && c.family === "runabout"))) continue;
      groups.push({ key, label, source, obj, keys: subset ? subset.split(" ") : Object.keys(obj) });
    }
    return { name, groups };
  }).filter(section => section.groups.length);
}
