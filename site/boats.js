import { pickSurface } from "./picking.js";
import { inspectStructure } from "./printability.js";
import { reference, hull, deckSockets } from "./hull.js";
import {
  deckGear,
  lid,
  fence,
  outerRails,
  planks,
  sides,
  samples,
  cushion,
} from "./deck.js";
import { hullLights, house, roofGear, roofSlab, screen } from "./house.js";
import { outboards } from "./motor.js";

function rig(g, d, z) {
  const { c, L, unit, f } = d,
    p = c.printer,
    o = c.cat_rig || c.sloop;
  const x = L * (c.cat_rig ? 0.59 : c.family === "modern" ? 0.585 : 0.612);
  const h = L * o.mast_ratio,
    boom = Math.max(p.boom_mm, (L * o.boom_ratio) / 48),
    mast = Math.max(p.mast_mm, h / 90, boom * 1.25);
  const b = Math.max(
    o.boom_clearance_ft ? o.boom_clearance_ft * unit : 0.14 * d.B,
    boom * 1.5,
  );
  if (c.wire_mast) {
    const a = c.wire_mast,
      r = (a.diameter_mm + a.clearance_mm) / 2;
    if (
      z - a.depth_mm <
      (c.catamaran?.tunnel_height_ft || 0) * unit + p.wall_mm
    )
      throw Error("Reduce socket depth to preserve the hull floor");
    const drill = pickSurface(g, "wire_mast", g.cyl(x, 0, z - a.depth_mm, r, a.depth_mm + 10));
    for (const [name, parts] of g.parts)
      g.parts.set(
        name,
        parts.map((part) => {
          const { min, max } = part.boundingBox();
          return min[0] < x + r &&
            max[0] > x - r &&
            min[1] < r &&
            max[1] > -r &&
            max[2] > z - a.depth_mm
            ? g.cut(part, drill)
            : part;
        }),
      );
    d.wire = h + a.depth_mm;
    return;
  }
  g.part(
    "Rig",
    g.cyl(x, 0, z - 0.24, mast / 2, h + 0.24),
    g.beam([x, 0, z + b], [x - L * o.boom_ratio, 0, z + b], boom / 2),
  );
  const a = f.spreaders;
  if (a?.enabled) {
    const y = (d.B * a.span) / 200,
      t = z + (h * a.height) / 100;
    g.part(
      "Spreaders",
      g.beam([x, -y, t], [x, y, t], Math.max(p.rail_mm, p.post_mm, y / 16) / 2),
    );
  }
}
function sloop(g, d) {
  const { c, L, B, D, f, unit, deck } = d,
    modern = c.family === "modern";
  const x = L * (modern ? 0.5625 : 0.5475),
    l = L * (modern ? 0.395 : 0.335),
    w = B * (modern ? 0.55 : 0.58);
  const z =
    Math.max(deck(x - l / 2), deck(x + l / 2)) + c.sloop.coachroof_ft * unit;
  const foot = deck(0.5 * L) - 0.45;
  house(g, d, x, foot, l, w, z - foot, true);
  roofGear(g, d, x, z, l, w);
  lid(
    g,
    "Companionway",
    f.companionway,
    (L * f.companionway.position) / 100,
    0,
    z,
    0.1 * L,
    0.21 * B,
  );
  if (f.winches.enabled)
    for (const s of sides) {
      const x = 0.32 * L,
        y = s * d.rows[3][1] * 0.743,
        size = f.winches.size / 100;
      g.part(
        "Winches",
        g.cyl(x, y, deck(x) - 0.25, 0.53 * size, 1.1 * size),
        g.cyl(x, y, deck(x) + size - 0.26, 0.67 * size, 0.26),
      );
    }
  rig(g, d, z);
}
function seat(g, d, o, x, y, z, l, w, h) {
  if (!o?.enabled) return;
  const a = o.size / 100;
  if (d.c.open_power) {
    const depth = d.well.base - z;
    if (o === d.f.rear_bench) l *= a;
    else w *= a;
    let pad = cushion(g, d, x, y, z - 0.2, l, w, 0.2 + 0.72 * depth);
    if (d.f.seams.enabled)
      pad = g.cut(
        pad,
        ...sides.map((s) =>
          g.box(
            x + 0.085 * l,
            y + s * w * 0.23,
            z + 0.72 * depth - 0.13,
            l * 0.65,
            0.15,
            0.3,
            0.05,
          ),
        ),
      );
    g.part(
      o === d.f.rear_bench ? "Rear bench" : o === d.f.front_seats ? "Front seats" : "Leaning post",
      pad,
      cushion(
        g,
        d,
        x - 0.37 * l,
        y,
        z + 0.53 * depth,
        0.26 * l,
        w,
        0.78 * depth,
      ),
    );
    return;
  }
  g.part(
    "Seats",
    cushion(g, d, x, y, z - 0.14, l * a, w * a, h * a + 0.14),
    cushion(g, d, x - 0.39 * l * a, y, z, 0.24 * l * a, w * a, 2 * h * a),
  );
  if (d.f.seams?.enabled)
    for (const s of sides)
      g.part(
        "Piping",
        g.box(
          x + 0.06 * l * a,
          y + s * w * a * 0.23,
          z + h * a - 0.13,
          0.63 * l * a,
          0.12,
          0.2,
          0.05,
        ),
      );
}
function helm(g, d, x, z) {
  const { B, f } = d,
    o = f.wheel;
  if (!o.enabled) return;
  const y =
      B *
      ((d.c.family === "center_console" || d.c.yacht ? 0 : -0.148) +
        o.offset / 100),
    r = ((d.c.yacht ? Math.min(0.05 * B, 1.25) : 0.056 * B) * o.size) / 100;
  const ring = g.cut(
    g.cyl(0, 0, 0, r, 0.22),
    g.cyl(0, 0, -0.1, 0.79 * r, 0.46),
  );
  const wheel = g.join(
    ring,
    g.box(0, 0, 0, r * 1.83, 0.2, 0.2),
    g.box(0, 0, 0, 0.2, r * 1.83, 0.2),
  );
  g.part(
    "Wheel",
    g.move(g.turn(wheel, 0, -63, 0), x, y, z),
    g.beam([x - 0.12, y, z], [x + 0.11 * B, y, z - 0.055 * B], 0.17),
  );
}
function yacht(g, d, z) {
  const { L, B, D, unit, c, f, deck } = d,
    h = unit * c.yacht.arch_height_ft;
  for (const s of sides) {
    fence(g, d, f.bridge_rails, L * 0.425, s * 0.319 * B, z, L * 0.233);
    g.part(
      "Arch",
      g.loft(1, [
        [0.261 * L, s * 0.254 * B, z - 0.25, 0.061 * L, 0.061 * B, 0.015 * B],
        [
          0.232 * L,
          s * 0.254 * B,
          z + h - 0.15,
          0.033 * L,
          0.052 * B,
          0.013 * B,
        ],
      ]),
    );
    const a = f.cockpit_lockers,
      x = (a.position * L) / 100;
    lid(
      g,
      "Lockers",
      a,
      x,
      (s * B * a.spread) / 200,
      d.well.floor + 0.1,
      0.048 * L,
      0.125 * B,
    );
  }
  g.part(
    "Arch",
    roofSlab(g,
      0.232 * L,
      z + h - c.printer.wall_mm,
      0.051 * L,
      0.607 * B,
      c.printer.wall_mm,
      0.38,
    ),
  );
  roofGear(g, d, 0.232 * L, z + h, 0.051 * L, 0.607 * B);
  const wall = c.printer.wall_mm;
  const rim = g.box(
    0.441 * L,
    0,
    z - 0.24,
    0.283 * L,
    0.583 * B,
    0.29 * h + 0.24,
    0.1 * Math.min(0.283 * L, 0.583 * B),
  );
  const opening = g.box(
    0.398 * L,
    0,
    z - 0.4,
    0.294 * L,
    0.583 * B - 2 * wall,
    h,
    0.1 * Math.min(0.294 * L, 0.583 * B - 2 * wall),
  );
  g.part("Coaming", g.cut(rim, opening));
  const bench = f.bridge_bench;
  if (bench.enabled)
    g.part(
      "Bridge bench",
      cushion(
        g,
        d,
        (bench.position * L) / 100,
        0,
        z - 0.24,
        0.046 * L,
        (0.319 * B * bench.size) / 100,
        0.24 + 0.21 * h,
      ),
    );
  g.part(
    "Helm",
    g.box(
      0.521 * L,
      0,
      z - 0.22,
      0.035 * L,
      0.336 * B,
      0.22 + 0.31 * h,
      0.0035 * L,
    ),
  );
  helm(g, d, 0.5035 * L - 0.66, z + 0.235 * h);
  const a = f.platform_treads;
  if (a.enabled)
    for (const s of sides)
      for (const t of [0.017, 0.032, 0.047])
        g.part(
          "Treads",
          g.box(
            t * L,
            (s * B * a.spread) / 200,
            d.platform - 0.1,
            0.01 * L,
            (0.19 * B * a.size) / 100,
            0.27,
            0.09,
          ),
        );
  const k = f.sun_pad;
  if (k.enabled)
    g.part(
      "Sun pad",
      cushion(
        g,
        d,
        0.714 * L,
        0,
        deck(0.714 * L) - 0.52,
        0.116 * L,
        (0.382 * B * k.size) / 100,
        1.32,
      ),
    );
}
function enclosed(g, d) {
  const { L, B, D, c, unit, well, f } = d;
  if (c.yacht) {
    const base = d.deck(0.38 * L),
      height = c.yacht.saloon_height_ft * unit,
      wall = c.printer.wall_mm;
    house(g, d, 0.463 * L, base - 0.65, 0.51 * L, 0.761 * B, height + 0.45);
    g.part(
      "Roof",
      roofSlab(g, 0.384 * L, base + height - wall, 0.45 * L, 0.715 * B, wall, 0.5),
    );
    return yacht(g, d, base + height);
  }
  const wall = c.printer.wall_mm;
  const h = (c.power?.cabin_height_ft ?? c.trawler.house_height_ft) * unit;
  const base = d.deck((c.power ? 0.43 : 0.42) * L);
  const top = base + h;
  let roof;
  if (c.trawler) {
    house(
      g,
      d,
      0.703 * L,
      base - 0.5,
      0.134 * L,
      0.48 * B,
      0.5 + 0.24 * h,
      true,
    );
    house(
      g,
      d,
      0.584 * L,
      base + 0.29 * h,
      0.205 * L,
      0.598 * B,
      0.71 * h - 0.2,
    );
    g.part(
      "Aft roof",
      roofSlab(g,
        0.397 * L,
        base + 0.67 * h - wall,
        0.195 * L,
        0.715 * B,
        wall + 0.16,
        0.21,
        true,
      ),
    );
    roof = [0.593 * L, top, 0.264 * L, 0.674 * B];
  } else {
    house(
      g,
      d,
      0.522 * L,
      base - 0.48,
      0.45 * L,
      0.73 * B,
      0.49 * h + 0.48,
      true,
    );
    house(
      g,
      d,
      0.477 * L,
      base + 0.49 * h - 0.26,
      0.332 * L,
      0.607 * B,
      0.51 * h - 0.05,
    );
    roof = [0.448 * L, top, 0.293 * L, 0.62 * B];
  }
  g.part(
    "Roof",
    roofSlab(g,
      roof[0],
      top - wall,
      roof[2],
      roof[3],
      wall,
      c.power ? 0.065 * B : 0.2,
      !!c.trawler,
    ),
  );
  roofGear(g, d, ...roof);
  if (c.trawler) {
    const height = c.trawler.stack_height_ft * unit,
      start = base + 0.67 * h;
    g.part(
      "Stack",
      g.cyl(0.406 * L, 0, start, 0.08 * B, height + 0.4, 0.068 * B),
      g.cyl(0.406 * L, 0, start + height + 0.25, 0.085 * B, 0.46),
    );
    lid(
      g,
      "Engine lid",
      f.engine_lid,
      (f.engine_lid.position * L) / 100,
      0,
      well.floor,
      0.115 * L,
      0.31 * B,
    );
  } else {
    const height =
      (Math.min(0.78, 0.32 * (well.base - well.floor)) * f.cushions.size) / 100;
    for (const s of sides) {
      if (f.cushions.enabled)
        for (const t of [0.116, 0.204])
          g.part(
            "Cushions",
            cushion(
              g,
              d,
              t * L,
              s * 0.24 * B,
              well.ledge - 0.18,
              0.081 * L,
              0.106 * B,
              0.18 + height,
            ),
          );
      if (f.backrests.enabled)
        g.part(
          "Backrests",
          cushion(
            g,
            d,
            0.16 * L,
            s * 0.294 * B,
            well.ledge - 0.18,
            0.17 * L,
            0.52,
            well.base - well.ledge + 0.59,
          ),
        );
    }
    const a = f.slats,
      pitch = (0.28 * B) / a.count;
    if (a.enabled)
      for (let i = 0; i < a.count; i++)
        g.part(
          "Slats",
          g.box(
            0.16 * L,
            (i - (a.count - 1) / 2) * pitch,
            well.floor - 0.1,
            (0.163 * L * a.length) / 100,
            pitch - 0.14,
            0.24,
            0.05,
          ),
        );
  }
}
function openPower(g, d) {
  const { L, B, D, c, well, f, unit, deck } = d,
    run = c.family === "runabout";
  const z = run ? well.base : well.base + 0.14 * B,
    h = c.open_power.windshield_ft * unit;
  const x = (run ? 0.604 : 0.528) * L;
  const a = f.locker,
    X = (L * a.position) / 100;
  if (!run || !d.bowWell) lid(
    g,
    "Locker",
    a,
    X,
    0,
    run ? deck(X) : well.floor,
    (run ? 0.098 : 0.102) * L,
    0.34 * B,
  );
  if (run) {
    if (f.dash.enabled) {
      g.part(
        "Dash",
        g.box(
          0.508 * L,
          0,
          well.floor - 0.15,
          0.056 * L,
          0.56 * B,
          z - well.floor + 0.37,
          0.3,
        ),
      );
      if (f.glovebox.enabled)
        g.part(
          "Glovebox",
          g.box(
            0.48 * L,
            0.148 * B,
            z - 0.07 * B,
            0.011 * L,
            (0.21 * B * f.glovebox.size) / 100,
            0.065 * B,
            0.12,
          ),
        );
      helm(g, d, 0.48 * L - 0.68, z - 0.035 * B);
    }
    for (const s of sides)
      seat(
        g,
        d,
        f.front_seats,
        0.373 * L,
        s * 0.16 * B,
        well.floor,
        0.116 * L,
        0.22 * B,
        0.143 * B,
      );
    seat(
      g,
      d,
      f.rear_bench,
      0.17 * L,
      0,
      well.floor,
      0.112 * L,
      0.57 * B,
      0.121 * B,
    );
  } else {
    g.part(
      "Console",
      g.loft(1, [
        [0.49 * L, 0, well.floor - 0.23, 0.153 * L, 0.31 * B, 0.04 * B],
        [0.49 * L, 0, z, 0.126 * L, 0.27 * B, 0.04 * B],
      ]),
    );
    helm(g, d, 0.423 * L - 0.58, z - 0.056 * B);
    seat(
      g,
      d,
      f.leaning_post,
      0.303 * L,
      0,
      well.floor,
      0.108 * L,
      0.292 * B,
      0.169 * B,
    );
    const top = z + h + 0.105 * B,
      wall = c.printer.wall_mm;
    for (const s of sides)
      for (const t of [0.345, 0.557])
        g.part(
          "Canopy supports",
          g.cyl(
            L * t,
            s * 0.19 * B,
            well.floor - 0.1,
            Math.max(0.25, wall / 2),
            top - well.floor + 0.17,
          ),
        );
    g.part("T-top", roofSlab(g, 0.451 * L, top, 0.332 * L, 0.49 * B, wall, 0.63));
    roofGear(g, d, 0.451 * L, top + wall, 0.332 * L, 0.49 * B);
    const v = f.vent;
    if (v.enabled)
      g.part(
        "Roof vent",
        g.box(
          (L * v.position) / 100,
          0,
          top + wall - 0.16,
          (0.052 * L * v.size) / 100,
          (0.105 * B * v.size) / 100,
          0.48,
          0.26,
        ),
      );
  }
  screen(g, d, x, z, (run ? 0.78 : 0.24) * B, h);
}
function twin(g, d, body) {
  const { L, B, D, c, axis, unit, f } = d,
    z = Math.min(...d.rows.map((r) => r[2])) - 0.25,
    h = c.catamaran.saloon_height_ft * unit,
    base = c.catamaran.tunnel_height_ft * unit;
  if (z - base < c.printer.wall_mm)
    throw Error("Lower the tunnel to preserve the minimum deck thickness");
  d.bridgeTop = z;
  const end = 0.8095;
  const starboard = g.move(deckSockets(g, d, body), 0, axis, 0);
  g.part("Demi-hulls", starboard, g.mirror(starboard));
  g.part(
    "Bridge deck",
    g.box(
      (L * (0.0545 + end)) / 2,
      0,
      base,
      L * (end - 0.0545),
      2 * axis,
      z - base,
      0.7,
    ),
  );
  house(g, d, 0.495 * L, z - 0.22, 0.41 * L, 0.51 * B, h + 0.02);
  const top = z + h,
    wall = c.printer.wall_mm;
  g.part(
    "Roof",
    roofSlab(g, 0.435 * L, top - wall, 0.49 * L, 0.61 * B, wall, 0.81),
  );
  const radius = Math.max(wall, h / 14, c.printer.post_mm) / 2;
  for (const s of sides)
    g.part(
      "Canopy supports",
      g.cyl(0.217 * L, s * 0.24 * B, z - 0.25, radius, h + 0.15),
    );
  roofGear(g, d, 0.435 * L, top, 0.49 * L, 0.61 * B);
  outerRails(g, d);
  const a = f.solar_panels;
  for (const s of sides) {
    if (a.enabled) {
      const x = (a.position * L) / 100,
        y = s * 0.115 * B,
        w = (0.205 * B * a.size) / 100,
        l = (0.109 * L * a.size) / 100;
      g.part("Solar panels", g.box(x, y, top - 0.08, l, w, 0.26, 0.15));
      for (const t of samples(4, (u) => 0.89 * (u - 0.5)))
        g.part("Cells", g.box(x + t * l, y, top + 0.13, 0.12, w, 0.14));
    }
  }
  lid(
    g,
    "Bridge locker",
    f.bridge_locker,
    (L * f.bridge_locker.position) / 100,
    0,
    z,
    0.065 * L,
    0.188 * B,
  );
  if (f.rear_bench.enabled) {
    const width = (0.375 * B * f.rear_bench.size) / 100;
    g.part(
      "Rear bench",
      cushion(g, d, 0.146 * L, 0, z - 0.2, 0.083 * L, width, 0.2 + 0.2 * h),
      cushion(
        g,
        d,
        0.118 * L,
        0,
        z + 0.15 * h,
        0.025 * L,
        0.997 * width,
        0.19 * h,
      ),
    );
  }
  planks(g, f.cockpit_planks, 0.17 * L, z, 0.19 * L, 0.41 * B);
  const depth = Math.min(z - base, Math.max(c.printer.wall_mm, 0.16 * z));
  g.part(
    "Crossbeam",
    g.box(
      (c.cat_rig ? 0.925 : 0.9) * L,
      0,
      z - depth,
      0.032 * L,
      2 * axis,
      depth,
      0.28,
    ),
  );
  if (c.cat_rig) {
    const o = f.trampoline;
    if (o.enabled) {
      const w = o.thickness,
        h = Math.min(w, c.printer.wall_mm),
        inner = 0.04 * L,
        outer = 0.31 * B;
      const n = Math.min(
        o.strands,
        1 + Math.floor((outer - inner - w) / (w + 0.15)),
      );
      for (const s of sides) {
        for (const u of samples(n - 1, (v) => v)) {
          const y = s * (inner + w / 2 + u * (outer - inner - w));
          g.part("Trampoline", g.box(0.863 * L, y, z - h, 0.114 * L, w, h));
        }
        for (const t of [0.844, 0.882])
          g.part(
            "Trampoline ties",
            g.box(t * L, (s * (inner + outer)) / 2, z - h, w, outer - inner, h),
          );
      }
    }
    rig(g, d, top);
  }
}
function dinghy(g, d, body) {
  const { L, B, c, unit, deck, f } = d,
    a = c.dinghy,
    wall = c.printer.wall_mm;
  const rim = Math.min(...d.rows.map((r) => r[2]));
  const z = Math.max(wall, rim - a.floor_depth_ft * unit),
    seat = z + a.seat_height_ft * unit;
  if (seat >= rim - 0.14 || seat - z < wall || a.seat_width_ft * unit < wall)
    throw Error("Adjust floor depth and seat height to clear the gunwale");
  const inner = d.rows.slice(1, -1).map(([x, w, h, base]) => {
    const X = base + ((x - base) * z) / h,
      y = 0.78 * w - 1.24 * wall,
      Y = 0.97 * w - 1.24 * wall;
    if (y <= 0.1) throw Error("Reduce wall width or increase dinghy beam");
    return [X, -y, z, X, y, z, x, Y, 1.65 * rim, x, -Y, 1.65 * rim];
  });
  // Preserve the supports as stock so the outer flare is continuous.
  const stock = [0.205, 0.465, 0.725].map((t) =>
    g.box(t * L, 0, 0, a.seat_width_ft * unit, B, seat),
  );
  const cut = g.cut(g.loft(3, inner, 3), ...stock);
  g.part("Hull", g.cut(body, cut));
  const b = f.bow_post;
  if (b.enabled) {
    const x = (L * b.position) / 100,
      r = (0.3 * b.size) / 100,
      base = deck(x);
    g.part(
      "Bow post",
      g.cyl(x, 0, base - 0.29, r, 0.29 + 1.55 * r),
      g.cyl(x, 0, base + 1.18 * r, 1.32 * r, 0.23),
    );
  }
  const o = f.rowlocks;
  if (o.enabled)
    for (const s of sides) {
      const x = 0.465 * L,
        r = (0.47 * o.size) / 100,
        y = (s * o.spread * B) / 200;
      g.part(
        "Rowlocks",
        g.cut(
          g.cyl(x, y, seat - 0.18, r, 0.6),
          g.cyl(x, y, seat + 0.08, r * 0.48, 0.52),
        ),
      );
    }
  const k = f.floorboards;
  if (k.enabled)
    for (let i = 0; i < k.count; i++)
      g.part(
        "Floorboards",
        g.box(
          0.465 * L,
          ((i - (k.count - 1) / 2) * B * 0.33) / k.count,
          z - 0.06,
          (0.52 * L * k.length) / 100,
          (0.222 * B) / k.count,
          0.23,
          0.06,
        ),
      );
}
export function assemble(g, c, catalog, onHull) {
  const d = reference(c, catalog),
    body = hull(g, d);
  if (c.catamaran) twin(g, d, body);
  else if (c.dinghy) dinghy(g, d, body);
  else {
    const fittedHull = deckSockets(g, d, body);
    g.part("Hull", c.yacht ? hullLights(g, d, fittedHull) : fittedHull);
  }
  g.inspection = inspectStructure(d, body);
  onHull?.();
  if (d.f) deckGear(g, d);
  if (c.sloop) sloop(g, d);
  if (c.open_power) openPower(g, d);
  if (c.power || c.yacht || c.trawler) enclosed(g, d);
  outboards(g, d);
  return d.wire;
}
