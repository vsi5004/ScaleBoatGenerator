// Specific structural checks on the actual cut hull. Ignore decorative grooves,
// upholstery and relief when measuring the stock under a cockpit.
export function inspectStructure(d, body) {
  const { c, well, L, B, D, unit, rows } = d;
  const wall = c.printer.wall_mm,
    warnings = [],
    measures = {};
  const limit = (name, value) => {
    if (!Number.isFinite(value) || value < wall - 0.001)
      throw Error(
        name +
          " falls below " +
          wall +
          " mm. Increase freeboard or reduce recess depth.",
      );
    measures[name] = value;
  };
  if (c.catamaran)
    limit(
      "Bridge deck",
      Math.min(...rows.map((row) => row[2])) -
        0.25 -
        unit * c.catamaran.tunnel_height_ft,
    );
  if (d.platform) limit("Swim platform", d.platform);
  if (well) {
    limit("Cockpit floor", well.floor);
    if (well.base - well.floor < 0.3)
      throw Error(
        "Cockpit too shallow. Increase freeboard or reduce minimum wall thickness.",
      );
    const floor = well.stepped ? well.ledge : well.floor;
    const z = floor + 0.18 * (well.base - floor);
    let min = B;
    for (const t of [-0.42, -0.25, 0, 0.25, 0.42]) {
      const x = well.x + t * well.l;
      for (const s of [-1, 1]) {
        const hits = body.rayCast([x, s * B, z], [x, 0, z]);
        if (hits.length < 2)
          throw Error(
            "Cockpit opens through the hull. Increase beam or reduce rake or cockpit depth.",
          );
        min = Math.min(
          min,
          Math.abs(hits[0].position[1] - hits[1].position[1]),
        );
      }
    }
    measures["Cockpit side sample"] = min;
    if (min < wall)
      warnings.push(
        "Cockpit side measures " +
          min.toFixed(2) +
          " mm at a sample, below the " +
          wall +
          " mm wall setting.",
      );
  }
  if (c.dinghy)
    limit(
      "Dinghy floor",
      Math.max(
        wall,
        Math.min(...rows.map((row) => row[2])) - unit * c.dinghy.floor_depth_ft,
      ),
    );
  const notes = [...warnings];
  if (c.wire_mast) notes.push("Test the wire fit after clearing the socket.");
  else if (c.cat_rig || c.sloop)
    notes.push("Support the boom and handle the integral mast carefully.");
  if (c.gear?.rails || d.f?.side_rails?.enabled || d.f?.bridge_rails?.enabled)
    notes.push("Support the fine rails when slicing.");
  return { measures, notes, warnings, length: L, beam: B, freeboard: D };
}

// Vertical ray pairs find unsupported horizontal undersides separated by
// clearance. This is a sampling warning for the current print orientation.
export function inspectOverhangs(body, info, height) {
  const { length, beam } = info;
  let largest = 0,
    location;
  for (let ix = 0; ix < 25; ix++)
    for (let iy = 0; iy < 13; iy++) {
      const x = (length * (ix + 0.5)) / 25,
        y = beam * ((iy + 0.5) / 13 - 0.5);
      const hits = body.rayCast([x, y, -1], [x, y, height + 1]);
      for (let i = 0; i < hits.length; i++) {
        const hit = hits[i];
        if (hit.normal[2] > -0.8) continue;
        const gap = hit.position[2] - (hits[i - 1]?.position[2] ?? 0);
        if (gap > largest) {
          largest = gap;
          location = hit.position;
        }
      }
    }
  const overhangWarnings = [];
  if (largest > 0.8)
    overhangWarnings.push(
      "Check supports under the overhang " +
        ((location[0] / length) * 100).toFixed(0) +
        "% from the stern, with " +
        largest.toFixed(1) +
        " mm of clearance.",
    );
  return {
    thickness_mm: info.measures,
    largestSampledGap_mm: largest,
    notes: [...info.notes, ...overhangWarnings],
    warnings: [...info.warnings, ...overhangWarnings],
  };
}
