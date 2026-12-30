const roles = {
  modern: "sloop",
  traditional: "sloop",
  hard_chine: "power",
  runabout: "open_power",
  center_console: "open_power",
  motor_yacht: "yacht",
  dinghy: "dinghy",
  trawler: "trawler",
  catamaran: "catamaran",
  sailing_catamaran: "catamaran",
};
export function fields(cat, key) {
  const p = cat.schema.properties[key];
  return cat.schema.$defs[(p.anyOf?.[0] || p).$ref.split("/").pop()].properties;
}
export function spec(cat, p) {
  return p.$ref ? { ...cat.schema.$defs[p.$ref.split("/").pop()], ...p } : p;
}
function check(ok, error) {
  if (!ok) throw Error(error);
}
function keys(data, props) {
  check(
    data && typeof data === "object" && !Array.isArray(data),
    "Expected settings object",
  );
  for (const k of Object.keys(data))
    check(Object.hasOwn(props, k), "Unknown setting " + k);
}
function read(cat, data, props) {
  keys(data, props);
  const result = {};
  for (const [k, p] of Object.entries(props)) {
    const s = spec(cat, p),
      v = Object.hasOwn(data, k) ? data[k] : p.default;
    const number = ["number", "integer"].includes(s.type);
    check(
      number
        ? Number.isFinite(v) &&
            (s.type !== "integer" || Number.isInteger(v)) &&
            v >= (s.minimum ?? -Infinity) &&
            v <= (s.maximum ?? Infinity) &&
            v > (s.exclusiveMinimum ?? -Infinity)
        : typeof v === s.type,
      "Check " + k + " value and range",
    );
    check(!s.enum || s.enum.includes(v), "Unknown " + k);
    result[k] = v;
  }
  return result;
}
export function normalize(cat, data) {
  const props = cat.schema.properties;
  keys(data, props);
  const scalar = Object.keys(props).filter(
    (k) => k !== "printer" && !props[k].anyOf && k !== "fittings",
  );
  const c = read(
    cat,
    Object.fromEntries(
      Object.entries(data).filter(([k]) => scalar.includes(k)),
    ),
    Object.fromEntries(scalar.map((k) => [k, props[k]])),
  );
  const role = roles[c.family];
  for (const k of new Set([
    ...Object.values(roles),
    "gear",
    "wire_mast",
    "cat_rig",
    "printer",
  ])) {
    const v = k === "printer" ? (data[k] ?? {}) : data[k];
    c[k] = v == null ? null : read(cat, v, fields(cat, k));
    check(
      !c[k] || [role, "gear", "wire_mast", "cat_rig", "printer"].includes(k),
      "Incompatible " + k,
    );
  }
  const fitted = !!c[role];
  check(
    (c.family === "sailing_catamaran") === !!c.cat_rig,
    "Check catamaran rig",
  );
  check(!role.startsWith("cat") || fitted, "Twin hull dimensions required");
  check(
    !c.wire_mast || c.cat_rig || c.sloop,
    "Wire mast requires a sailing rig",
  );
  check(
    !c.gear || (fitted && !c.catamaran && !c.dinghy),
    "Deck gear requires a fitted monohull",
  );
  const f = data.fittings ?? {};
  check(!f.kind || f.kind === c.family, "Wrong fitting family");
  c.fittings = null;
  if (fitted) {
    const controls = cat.fitting_controls[c.family];
    keys(f, { kind: true, ...controls });
    c.fittings = { kind: c.family };
    for (const [key, group] of Object.entries(controls))
      c.fittings[key] = read(cat, f[key] ?? {}, group);
  } else check(!data.fittings, "Bare hull cannot carry fittings");
  const l = c.length_ft,
    b = c.beam_ft,
    ratio = b / l;
  check(
    c.family === "dinghy"
      ? l <= 16
      : c.family === "motor_yacht"
        ? l >= 42
        : l >= 20 && l <= 55,
    "Check length for this hull family",
  );
  check(
    !c.yacht || !c.stern_rake,
    "Set stern rake to zero for the swim platform",
  );
  check(
    c.freeboard_ft / l >= 0.065 && c.freeboard_ft / l <= 0.15,
    "Freeboard must be 6.5–15% of length",
  );
  const [lo, hi] = c.cat_rig
    ? [0.46, 0.65]
    : c.catamaran
      ? [0.4, 0.55]
      : [0.23, 0.42];
  check(
    ratio >= lo && ratio <= hi,
    "Beam must be " +
      Math.round(lo * 100) +
      "–" +
      Math.round(hi * 100) +
      "% of length",
  );
  if (c.catamaran) {
    const fraction = c.catamaran.hull_beam_ft / b;
    check(
      c.cat_rig
        ? fraction >= 0.14 && fraction <= 0.2
        : fraction >= 0.17 && fraction <= 0.235,
      "Check individual hull beam relative to overall beam",
    );
    check(
      c.catamaran.tunnel_height_ft < c.freeboard_ft,
      "Tunnel must fit below deck",
    );
  }
  if (fitted) checkClearances(c);
  return c;
}

function checkClearances(c) {
  const { hatch, locker, sun_pad, solar_panels, skylight, radome } = c.fittings;
  if (c.gear?.hatch && !c.fittings.bow_seating?.enabled) {
    const back = hatch.position - 0.0325 * hatch.size;
    if (sun_pad?.enabled)
      check(back > 77.2, "Move the hatch forward to clear the sun pad");
    if (c.family === "runabout" && locker.enabled)
      check(
        locker.position + 0.049 * locker.size < back,
        "Move the locker aft to clear the hatch",
      );
  }
  if (skylight?.enabled) {
    if (solar_panels?.enabled)
      check(
        solar_panels.position + 0.0575 * solar_panels.size <
          skylight.position - 0.058 * skylight.size,
        "Move solar panels aft to clear the skylight",
      );
    if (c.power && radome.enabled)
      check(
        skylight.position - radome.position >
          0.0525 * skylight.size +
            (0.095 * radome.size * c.beam_ft) / c.length_ft,
        "Move the radar aft to clear the skylight",
      );
  }
}
