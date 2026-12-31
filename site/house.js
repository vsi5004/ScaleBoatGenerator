import { pickSurface } from "./picking.js";
import { sides, samples } from "./deck.js";

// Each facade has local horizontal, vertical and outward coordinates.
function facade(g, x, y, z, azimuth, rake = 0) {
  return (a) =>
    g.move(g.turn(g.turn(a, 90, 0, 90), 0, -rake, azimuth), x, y, z);
}
function wipe(g, o, place, u, w, h, depth, key) {
  if (!o?.enabled || o[key] === false) return;
  const a = (o.angle * Math.PI) / 180,
    dir = o.top_mount ? -1 : 1;
  const x = u + (o.horizontal / 100 - 0.5) * w,
    y = dir * (o.vertical / 100 - 0.5) * h;
  const l = (Math.min(h * 0.59, w * 0.45) * o.size) / 100;
  const at = (t) => [
    x + Math.sin(a) * l * t,
    y + dir * Math.cos(a) * l * t,
    -depth + 0.065,
  ];
  g.part(
    "Wipers",
    place(g.cyl(x, y, -depth - 0.07, 0.14, 0.26)),
    place(g.beam(at(0), at(0.82), 0.075)),
    place(g.beam(at(0.45), at(1.32), 0.108)),
  );
}
export function screen(g, d, x, z, w, h) {
  const { windscreen_trim: o, wipers, divider } = d.f;
  const run = d.c.family === "runabout",
    rake = run ? 0.62 : 0.27;
  const thick = d.c.printer.wall_mm;
  const place = facade(
    g,
    x - rake * (h * 0.43 + (run ? 0.38 : 0)),
    0,
    z + h * 0.43,
    0,
    (Math.atan(rake) * 180) / Math.PI,
  );
  const height = h * Math.hypot(1, rake);
  g.part(
    "Windshield",
    place(g.box(0, 0, 0.07 - thick, w, height * 1.15, thick, 0.12)),
  );
  if (run) {
    // The two returns follow the rake and land on the side decks.
    const span = 0.162 * d.L;
    const shell = (offset, width, radius, extra) =>
      g.loft(
        1,
        [-0.38 - extra, h + extra].map((dz) => [
          x - span / 2 - offset - rake * (dz + 0.38),
          0,
          z + dz,
          span,
          width,
          radius,
        ]),
      );
    const outside = shell(0, w, 0.05 * d.B, 0);
    const inside = shell(
      thick * Math.hypot(1, rake),
      w - 2 * thick,
      0.038 * d.B,
      0.1,
    );
    const opening = g.box(x - 1.27 * span, 0, z - 0.5, span, d.B, h + 1);
    g.part("Screen returns", g.cut(outside, inside, opening));
  }
  if (o.enabled) {
    if (o.top_rail)
      g.part(
        "Trim",
        place(g.box(0, height * 0.54, -0.23, w, o.width, 0.3 + o.relief)),
      );
    if (o.side_posts)
      for (const s of sides)
        g.part(
          "Trim",
          place(
            g.box(
              s * w * 0.48,
              0,
              -0.23,
              o.width,
              height * 1.13,
              0.3 + o.relief,
            ),
          ),
        );
  }
  if (divider?.enabled)
    g.part("Divider", place(g.box(0, 0, -0.22, 0.3, h * 1.1, 0.44)));
  if (d.c.family === "runabout")
    for (const s of sides)
      wipe(
        g,
        wipers,
        place,
        s * w * 0.25,
        w * 0.44,
        h,
        -0.07,
        s > 0 ? "port" : "starboard",
      );
  else wipe(g, wipers, place, 0, w, h, -0.07, "center");
}
export function hullLights(g, d, body) {
  const { L, D, B, f } = d,
    frame = f.portlight_rims,
    tools = [];
  for (const t of [0.34, 0.397, 0.454, 0.511]) {
    const x = t * L,
      z = 0.604 * D;
    const hit = body.rayCast([x, B, z], [x, 0, z])[0];
    if (!hit) throw Error("No hull under portlight");
    const face = facade(
      g,
      ...hit.position,
      (Math.atan2(hit.normal[1], hit.normal[0]) * 180) / Math.PI,
      (Math.asin(hit.normal[2]) * 180) / Math.PI,
    );
    const radius = 0.073 * D,
      depth = f.recess.portlights;
    const tool = pickSurface(g, "recess", face(g.cyl(0, 0, -depth, radius, depth + 1)));
    tools.push(tool, g.mirror(tool));
    if (frame.enabled) {
      const ring = g.cut(
        face(g.cyl(0, 0, -0.18, radius + frame.width, 0.18 + frame.relief)),
        tool,
      );
      g.part("Portlight rims", ring, g.mirror(ring));
    }
  }
  return g.cut(body, ...tools);
}
// Round or bevel only the top perimeter. The original base still meets
// the supports, and the flat centre stays at the roof hardware's datum.
function roofBody(g, base, top, chamfer) {
  const height = top[2] - base[2];
  const edge = Math.min(0.65 * height, 0.8 * top[5], 0.035 * Math.min(top[3], top[4]));
  const rows = [base];
  const segments = chamfer ? 1 : 4;
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI / 2;
    const belowTop = edge * (1 - Math.sin(angle));
    const inset = edge * (1 - Math.cos(angle));
    const row = top.map((v, k) => v + (base[k] - v) * belowTop / height);
    row[3] -= 2 * inset;
    row[4] -= 2 * inset;
    row[5] -= inset;
    rows.push(row);
  }
  return g.loft(1, rows);
}

export function roofSlab(g, x, z, length, width, thickness, corner, chamfer = false) {
  const base = [x, 0, z, length, width, corner];
  return roofBody(g, base, [x, 0, z + thickness, length, width, corner], chamfer);
}

function forwardCompanionway(g, d, cabin, cabinTop) {
  const { aft, floor, aftWidth, aisle } = d.bowWell;
  // Trim the raked cabin front back to the same plane as the footwell.
  // Below deck the uncut hull is the lower part of the same bulkhead.
  const trim = g.box(aft + d.L / 2, 0, floor - 1, d.L, 2 * d.B, cabinTop - floor + 2);
  const body = g.cut(cabin, pickSurface(g, "bow_seating", trim));
  if (!d.f.bow_seating.access_hatch) return body;

  const headroom = cabinTop - floor;
  const width = Math.min(2.2 * d.unit, 1.5 * aftWidth * aisle);
  const sill = Math.min(0.24 * d.unit, 0.12 * headroom);
  const height = Math.min(4.2 * d.unit, 0.85 * headroom - sill);
  const lip = Math.min(0.07 * width, 0.08 * height);
  const face = facade(g, aft, 0, floor + sill + height / 2, 0);
  const frame = g.cut(
    g.box(0, 0, -lip, width, height, 2 * lip, 1.5 * lip),
    g.box(0, 0, -2 * lip, width - 2 * lip, height - 2 * lip, 4 * lip, lip),
  );
  const panel = g.box(0, 0, -lip, width - 2.8 * lip, height - 2.8 * lip, 1.6 * lip, lip);
  const latch = g.box(0.23 * width, 0, 0.4 * lip, 0.23 * width, lip, 1.1 * lip, 0.35 * lip);
  g.part("Cabin access hatch", face(frame), face(panel), face(latch));
  return body;
}

export function house(g, d, x, z, l, w, h, ports = false) {
  const { f } = d,
    frame = ports ? f.portlight_rims : f.window_frames;
  const { L, B, c } = d;
  const coach = ports && (c.sloop || c.power);
  const modern = c.family !== "traditional";
  const twin = !!c.catamaran;
  // The upper outline shifts aft and narrows. Derive the glazing plane
  // from the same two sections so its blind recess stays normal to the wall.
  const inset = coach ? l * (modern ? 0.16 : 0.07) : 0;
  let top = [x - 0.0575 * l, 0.885 * l, w];
  if (ports) top = [x - 0.4 * inset, l - inset, coach ? 0.82 * w : w];
  else if (c.trawler) top = [0.595 * L, 0.22 * L, 0.58 * B];
  else if (c.yacht) top = [0.408 * L, 0.355 * L, 0.612 * B];
  else if (twin) top = [0.466 * L, 0.314 * L, 0.443 * B];
  else if (c.power) top = [0.445 * L, 0.251 * L, 0.54 * B];
  const [cx, cl, cw] = top;
  const frontShift = x + l / 2 - cx - cl / 2;
  const aftShift = cx - cl / 2 - x + l / 2;
  const angle = (delta) => (Math.atan2(delta, h) * 180) / Math.PI;
  const r = coach ? 0.18 * w : twin ? 0.047 * B : Math.min(w, l) * 0.105;
  const baseSection = [x, 0, z, l, w, r];
  const topSection = [cx, 0, z + h, cl, cw, coach ? 0.14 * w : twin ? 0.045 * B : r];
  let body = ports
    ? roofBody(g, baseSection, topSection, !modern || !!c.trawler)
    : g.loft(1, [baseSection, topSection]);
  const tools = [];
  function pane(face, u, a, b, key, wiper) {
    const depth = f.recess[key],
      radius = frame.rounded_corners === false ? 0 : b * 0.16;
    const blank = (pad, start, len) =>
      face(
        g.box(
          u,
          0,
          start,
          a + pad * 2,
          b + pad * 2,
          len,
          radius ? radius + pad : 0,
        ),
      );
    const tool = pickSurface(g, key === "aft" ? "aft_windows" : "recess", blank(0, -depth, depth + 1));
    tools.push(tool);
    if (frame.enabled) {
      g.part(
        ports ? "Portlight rims" : key === "aft" ? "Aft window frames" : "Window frames",
        g.cut(blank(frame.width, -0.12, 0.12 + frame.relief), tool),
      );
      if (key === "sides" && frame.side_dividers)
        g.part(
          "Mullions",
          face(
            g.box(
              u,
              b * (frame.divider_level / 100 - 0.5),
              -depth - 0.03,
              a + 0.08,
              frame.width,
              depth + frame.relief,
            ),
          ),
        );
    }
    if (wiper) wipe(g, f.wipers, face, u, a, b, depth, wiper);
  }
  const level =
    c.trawler && !ports
      ? 0.57
      : c.yacht
        ? 0.58
        : coach
          ? 0.67
          : twin
            ? 0.58
            : c.power
              ? 0.49
              : 0.54;
  const centerZ = z + h * level;
  for (const s of sides) {
    const side = facade(
      g,
      c.yacht
        ? 0.418 * L
        : coach
          ? x - 0.06 * l
          : twin
            ? 0.4675 * L
            : c.power
              ? 0.4595 * L
              : x + (cx - x) * level,
      (s * (w + (cw - w) * level)) / 2,
      centerZ,
      s * 90,
      angle((w - cw) / 2),
    );
    const n =
      c.trawler && ports
        ? 2
        : coach && modern
          ? 2
          : ports || twin || c.yacht
            ? 3
            : 2;
    const pitch = c.trawler
      ? (ports ? 0.03 : 0.081) * L
      : c.yacht
        ? 0.108 * L
        : coach
          ? (0.63 * l) / n
          : twin
            ? 0.09 * L
            : c.power
              ? 0.106 * L
              : (l * 0.7) / n;
    const paneWidth = c.trawler
      ? (ports ? 0.016 : 0.07) * L
      : c.yacht
        ? 0.096 * L
        : coach
          ? pitch * (modern ? 0.88 : 0.6)
          : ports
            ? 0.148 * l
            : twin
              ? 0.077 * L
              : c.power
                ? 0.093 * L
                : 0.299 * l;
    const paneHeight = coach
      ? Math.min(h * 0.27, 0.95)
      : h * (ports ? 0.36 : twin || c.yacht ? 0.44 : 0.56);
    for (let i = 0; i < n; i++)
      pane(
        side,
        (i - (n - 1) / 2) * pitch,
        paneWidth,
        paneHeight,
        ports ? "portlights" : "sides",
      );
  }
  if (!ports) {
    const count = f.wipers.center === undefined ? 2 : 3;
    const front = facade(
      g,
      x + l / 2 - frontShift * level,
      0,
      centerZ,
      0,
      angle(frontShift),
    );
    const pitch = c.trawler
      ? 0.172 * B
      : c.yacht
        ? 0.257 * B
        : twin
          ? 0.126 * B
          : c.power
            ? 0.25 * B
            : (w * 0.78) / count;
    for (let i = 0; i < count; i++)
      pane(
        front,
        (i - (count - 1) / 2) * pitch,
        c.trawler
          ? 0.139 * B
          : c.yacht
            ? 0.233 * B
            : twin
              ? 0.107 * B
              : c.power
                ? 0.21 * B
                : (w * 0.69) / count,
        h * (twin || c.yacht ? 0.44 : 0.59),
        "windshield",
        i === 0 ? "starboard" : i === count - 1 ? "port" : "center",
      );
    if (c.yacht)
      for (const s of sides)
        tools.push(
          g.box(
            0.219 * L,
            s * 0.105 * B,
            z + 0.075 * h,
            0.074 * L,
            0.178 * B,
            0.7 * h,
          ),
        );
    if (twin)
      for (const s of sides)
        tools.push(
          g.box(
            0.29 * L,
            s * 0.0685 * B,
            z + 0.09 * h,
            0.084 * L,
            0.113 * B,
            0.71 * h,
          ),
        );
    if (f.aft_windows?.enabled)
      for (const s of sides)
        pane(
          facade(
            g,
            x - l / 2 + aftShift * 0.55,
            0,
            z + h * 0.55,
            180,
            angle(aftShift),
          ),
          s * w * 0.183,
          (w * 0.27 * f.aft_windows.size) / 100,
          (h * 0.47 * f.aft_windows.size) / 100,
          "aft",
        );
  }
  if (c.trawler && !ports) {
    const base = d.deck(0.42 * L),
      height = c.trawler.house_height_ft * d.unit;
    const aft = g.box(
      0.41 * L,
      0,
      base - 0.55,
      0.16 * L,
      0.65 * B,
      0.67 * height + 0.55,
      0.13,
    );
    const lower = g.box(
      0.58 * L,
      0,
      base - 0.55,
      0.2 * L,
      0.65 * B,
      0.34 * height + 0.55,
      0.13,
    );
    body = g.join(body, aft, lower);
    for (const s of sides)
      pane(
        facade(g, 0.4065 * L, s * 0.325 * B, base + 0.4035 * height, s * 90),
        0,
        0.093 * L,
        0.237 * height,
        "sides",
      );
    tools.push(
      g.box(
        0.3245 * L,
        0,
        base + 0.041 * height,
        0.047 * L,
        0.175 * B,
        0.49 * height,
      ),
    );
  }
  body = g.cut(body, ...tools);
  if (ports && c.power && d.bowWell) body = forwardCompanionway(g, d, body, z + h);
  g.part(ports ? "Coachroof" : "Cabin", body);
}
export function roofGear(g, d, x, z, l, w) {
  const { L, B, f } = d;
  const a = f.radome;
  if (a?.enabled) {
    const X = a.position ? (L * a.position) / 100 : x,
      Y = d.c.cat_rig ? -0.115 * B : (B * (a.offset || 0)) / 100,
      nominalRadius =
        B *
        (d.c.yacht
          ? 0.069
          : d.c.trawler
            ? 0.085
            : d.c.power
              ? 0.093
              : d.c.catamaran
                ? 0.06
                : 0.079),
      r = (nominalRadius * a.size) / 100;
    const disc = (radius, start, height) =>
      g.cyl(X, Y, z + start * r, radius * r, height * r);
    g.part("Radar", g.cyl(X, Y, z - 0.14, 0.57 * r, 0.14 + 0.35 * r));
    if (a.style === "open_array")
      g.part(
        "Radar",
        g.box(X, Y, z + 0.25 * r, 1.16 * r, 1.36 * r, 0.5 * r, 0.13 * r),
        disc(0.4, 0.7, 0.39),
        g.box(X, Y, z + 1.02 * r, 0.55 * r, 4.7 * r, 0.38 * r, 0.11 * r),
        g.box(X, Y, z + 1.36 * r, 0.3 * r, 4.23 * r, 0.13 * r, 0.08 * r),
      );
    else if (a.style === "low_profile")
      g.part(
        "Radar",
        disc(0.93, 0.21, 0.28),
        g.cyl(X, Y, z + 0.44 * r, r, 0.27 * r, 0.91 * r),
        disc(0.72, 0.68, 0.1),
      );
    else {
      // Build one dome at the largest supported radius for this family, then
      // scale down and position it. Moving or resizing never retessellates it.
      const maxRadius = nominalRadius * 1.2;
      const dome = g.loft(
        2,
        [
          [0.28, 0.89],
          [0.47, 1],
          [0.95, 0.95],
          [1.11, 0.68],
        ].map(([h, b]) => [0, 0, maxRadius * h, maxRadius * b]),
        2,
      );
      g.part("Radar", g.move(g.size(dome, a.size / 120), X, Y, z));
    }
  }
  const o = f.rod_holders;
  if (o?.enabled) {
    const span = (B * o.span) / 100,
      pitch = span / (o.count - 1);
    const inch = (d.unit / 12) * (o.size / 100);
    const r = Math.min(0.39 * pitch, (o.diameter_in * inch) / 2);
    const height = o.height_in * inch;
    const X = x - l / 2 + (L * o.inset) / 100;
    // At small scales preserve the outside silhouette with a solid cylinder.
    // Bore a socket only when both the lip and opening will resolve in print.
    const wall = d.c.printer.wall_mm;
    const bore = r - wall;
    let socket = g.cyl(0, 0, -r, r, height + r);
    if (2 * bore >= d.c.printer.rail_mm)
      socket = g.cut(socket, g.cyl(0, 0, height * 0.3, bore, height));
    const tilted = g.turn(socket, 0, -o.angle, 0);
    g.part(
      "Rod rack",
      g.box(X, 0, z - 0.14, 2.2 * r, span + 2.3 * r, 0.33, 0.12),
    );
    for (const t of samples(o.count - 1, (u) => u - 0.5))
      g.part("Rod holders", g.move(tilted, X, t * span, z));
  }
  const b = f.runners;
  if (b?.enabled)
    for (const s of sides)
      g.part(
        "Runners",
        g.box(
          x,
          (s * w * 0.38 * b.spacing) / 100,
          z - 0.12,
          (l * 0.79 * b.length) / 100,
          0.31,
          0.36,
          0.12,
        ),
      );
  const k = f.skylight;
  if (k?.enabled) {
    const X = (L * k.position) / 100,
      W = (w * 0.31 * k.size) / 100,
      A = (l * 0.225 * k.size) / 100;
    g.part(
      "Skylight",
      g.cut(
        g.box(X, 0, z - 0.12, A, W, 0.43, 0.4),
        g.box(X, 0, z + 0.16, A * 0.8, W * 0.8, 0.3, 0.25),
      ),
    );
  }
}
