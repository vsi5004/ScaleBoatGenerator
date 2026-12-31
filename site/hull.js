import { pickSurface } from "./picking.js";
// Eleven matched transverse sections. Every dimension past this point is in printed mm.
export function reference(c, catalog) {
  const unit = 304.8 / c.scale,
    L = c.length_ft * unit,
    B = c.beam_ft * unit,
    D = c.freeboard_ft * unit;
  const family = c.family,
    cat = c.catamaran,
    beam = cat ? cat.hull_beam_ft * unit : B;
  const stem = c.printer.stem_width_mm / 2;
  const sheer = (t) =>
    D * (1 + c.stern_rise * (1 - t) ** 4 + c.bow_rise * t ** 4);
  const deck = (x) => sheer(x / L);
  const widths = catalog.breadths[family];
  const span = (t) => stem + (beam / 2 - stem) * t;
  const rows = widths.map((w, i) => {
    const t = i / 10,
      s = (1 - t) ** 4,
      b = t ** 4;
    const flare = {
      motor_yacht: 0.088 + 0.03 * (1 - t) ** 3 + 0.36 * b,
      sailing_catamaran: 0.14 + 0.13 * b,
      catamaran: 0.11 + 0.14 * b,
      dinghy: 0.16 + 0.12 * s + 0.16 * b,
      trawler: 0.078 + 0.072 * s + 0.37 * b,
      center_console: 0.19 + 0.27 * b,
      runabout: 0.095 + 0.04 * (1 - t) ** 3 + 0.24 * b,
      traditional: 0.12 + 0.31 * s + 0.26 * b,
      modern: 0.07 + 0.07 * s + 0.14 * b,
      hard_chine: 0.11 + 0.32 * b,
    }[family];
    const shape = catalog.chines[family] || [
      0,
      {
        traditional: 0.94,
        modern: 0.66,
        trawler: 0.85,
        catamaran: 0.7,
        sailing_catamaran: 0.66,
        dinghy: 0.82,
      }[family],
    ];
    return [
      L * t,
      span(w),
      sheer(t),
      L * (t + c.stern_rake * s - c.bow_rake * b),
      span(w * (1 - flare)),
      ...shape,
    ];
  });
  function breadth(t) {
    const v = t * 10,
      i = Math.min(9, Math.max(0, Math.floor(v))),
      u = v - i;
    const y = (j) => rows[Math.max(0, Math.min(10, j))][1];
    const a = y(i),
      b = y(i + 1),
      m = (b - y(i - 1)) / 2,
      n = (y(i + 2) - a) / 2;
    return (
      a + (m + (3 * (b - a) - 2 * m - n + (2 * (a - b) + m + n) * u) * u) * u
    );
  }
  return {
    c,
    L,
    B,
    D,
    unit,
    f: c.fittings,
    deck,
    breadth,
    rows,
    axis: (B - beam) / 2,
    beam,
    profiles: catalog.profiles,
  };
}
// Keep the roof outline fixed. Pull the foot of the lower cabin face aft
// on the seating layout, then continue its incline down to the hatch sill.
export function cruiserCoach(d) {
  const x = 0.522 * d.L, length = 0.45 * d.L;
  const z = d.deck(0.43 * d.L) - 0.48;
  const height = 0.49 * d.c.power.cabin_height_ft * d.unit + 0.48;
  const inset = 0.16 * length;
  const run = 0.9 * inset;
  const baseSetback = d.f?.bow_seating?.enabled ? 0.36 * run : 0;
  const rake = (run - baseSetback) / height;
  const frontAt = level => x + length / 2 - baseSetback - rake * (level - z);
  return { x, length, z, height, inset, baseSetback, rake, frontAt };
}

export function hull(g, d) {
  const { c, rows, f, L, B, D, unit, deck } = d;
  let body = g.loft(0, rows, 3);
  if (f?.stripe?.enabled) {
    const stripe = f.stripe,
      k = stripe.level / 100;
    const guides = rows.slice(1, 9).map(([x, w, z, x0, w0, h, b]) => {
      const X = x0 + (x - x0) * k,
        y = w0 + (w - w0) * (b + ((1 - b) * (k - h)) / (1 - h)),
        Z = z * k;
      return [
        [-0.18, -1],
        [0.55, -1],
        [0.55, 1],
        [-0.18, 1],
      ].flatMap(([dy, s]) => [X, y + dy, Z + (s * stripe.width) / 2]);
    });
    const tool = pickSurface(g, "stripe", g.loft(3, guides, 3));
    body = g.cut(body, tool, g.mirror(tool));
  }
  if (!f || c.catamaran) return body;
  const wells = {
    power: [0.16, 0.22, 0.64, 0.44 * deck(0.43 * L)],
    open_power:
      c.family === "runabout"
        ? [0.3185, 0.463, 0.68, 0.51 * deck(0.43 * L)]
        : [0.3965, 0.619, 0.68, 0.6 * deck(0.43 * L)],
    yacht: [0.137, 0.122, 0.665, c.yacht?.cockpit_depth_ft * unit],
    sloop:
      c.family === "modern"
        ? [0.2045, 0.271, 0.62, c.sloop?.cockpit_depth_ft * unit]
        : [0.249, 0.222, 0.47, c.sloop?.cockpit_depth_ft * unit],
    trawler: [0.18, 0.264, 0.655, c.trawler?.workdeck_depth_ft * unit],
  };
  for (const [key, [x, l, w, depth]] of Object.entries(wells)) {
    if (!c[key]) continue;
    const base = c.power || c.open_power ? deck(0.43 * L) : deck(x * L),
      floor = Math.max(c.printer.wall_mm, base - depth);
    const stepped = !!(c.sloop || c.power);
    d.well = {
      x: x * L,
      l: l * L,
      w: w * B,
      floor,
      ledge: floor + 0.56 * (base - floor),
      base,
      stepped,
    };
    if (c.yacht) {
      d.platform = 0.42 * floor;
      if (d.platform < c.printer.wall_mm)
        throw Error("Reduce cockpit depth to preserve the swim platform");
      body = g.cut(
        body,
        g.box(0.007 * L, 0, d.platform, 0.11 * L, 1.2 * B, D * 2),
      );
    }
    const pocket = (z, width) =>
      pickSurface(g, key, g.box(x * L, 0, z, l * L, width, 2 * D, 0.12 * w * B));
    body = stepped
      ? g.cut(body, pocket(floor, 0.54 * w * B), pocket(d.well.ledge, w * B))
      : g.cut(body, pocket(floor, w * B));
  }
  if (f.bow_seating?.enabled) body = bowSeatingWell(g, d, body);
  return body;
}

// Machine blind sockets into the outboard strip of the cockpit deck. A twin
// uses the same local coordinates on the outer side of each mirrored demi-hull.
export function deckSockets(g, d, body) {
  const o = d.f?.deck_rod_holders;
  if (!o?.enabled) return body;
  const { L, unit, breadth, deck, c, well } = d;
  const inch = unit / 12;
  const collars = [], drills = [];
  for (let i = 0; i < o.count; i++) {
    const t = (o.position + (o.count > 1 ? o.run * i / (o.count - 1) : 0)) / 100;
    const x = L * t;
    const edge = breadth(t);
    const inner = well ? well.w / 2 : 0;
    const cap = d.f.gunwale;
    const outer = edge - (cap?.enabled ? cap.inset + cap.width : 0);
    const strip = outer - inner;
    if (strip <= 0) continue;
    const r = Math.min(o.diameter_in * inch / 2, 0.45 * strip);
    const offset = outer - r - (strip - 2 * r) * o.inset / 100;
    const z = deck(x);
    const bore = 0.67 * r;
    // Probe the hanging side of the hull under the bore before cutting. On
    // a narrow or flared hull the available material can limit socket depth.
    const hits = body.rayCast([x, offset + bore, z + 2], [x, offset + bore, -1]);
    if (hits.length < 2) continue;
    const top = hits[0].position[2];
    const floor = Math.max(top - o.depth_in * inch, hits.at(-1).position[2] + c.printer.wall_mm);
    const lip = Math.min(0.1, r * 0.3);
    if (floor >= top) continue;
    for (const sign of c.catamaran ? [1] : [-1, 1]) {
      const y = sign * offset;
      collars.push(pickSurface(g, "deck_rod_holders", g.cyl(x, y, top - r, r, r + lip)));
      drills.push(pickSurface(g, "deck_rod_holders", g.cyl(x, y, floor, bore, top - floor + lip + 0.5)));
    }
  }
  return g.cut(g.join(body, ...collars), ...drills);
}

// Two nested cuts leave the benches integral with the hull. Keep a solid
// forepeak for anchor gear. On the cruiser the aft cut also locates the
// forward cabin bulkhead, so the footwell meets the hatch sill directly.
function bowSeatingWell(g, d, body) {
  const { c, f, L, D, unit, deck, breadth } = d;
  const o = f.bow_seating;
  if (c.power) return cruiserBowWell(g, d, body);
  const cockpit = c.family === "center_console" ? d.well : null;
  // Overlap the cockpit cut slightly so the center aisle opens directly onto it.
  const start = cockpit ? (cockpit.x + cockpit.l / 2) / L - 0.002 : 0.644;
  const aft = start * L, fore = 0.844 * L;
  const aftWidth = 0.55 * breadth(start), foreWidth = 0.55 * breadth(fore / L);
  const deckZ = deck(aft);
  let minimumFloor = c.printer.wall_mm;
  // Sample the actual underbody along the flared sides, including the
  // thinnest forward corners, before setting the horizontal floor level.
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const x = aft + t * (fore - aft);
    const y = aftWidth + t * (foreWidth - aftWidth);
    const hits = body.rayCast([x, y, 2 * D + deckZ], [x, y, -1]);
    if (hits.length >= 2)
      minimumFloor = Math.max(minimumFloor, hits.at(-1).position[2] + c.printer.wall_mm);
  }
  let floor = Math.max(minimumFloor, deckZ - o.depth_ft * unit);
  // Treat up to two full-size inches as a flush threshold where the hull permits.
  if (cockpit && cockpit.floor >= minimumFloor && Math.abs(cockpit.floor - floor) <= unit / 6)
    floor = cockpit.floor;
  const seat = floor + (deckZ - floor) * 0.48;
  const aisle = 1 - o.seat_width / 100;
  const length = fore - aft;
  const clipped = (width, z) => {
    const a = aftWidth * width, b = foreWidth * width;
    const k = Math.min(0.09 * length, 0.22 * b);
    return g.plate([
      [aft, -a+k], [aft+k, -a], [fore-k, -b], [fore, -b+k],
      [fore, b-k], [fore-k, b], [aft+k, a], [aft, a-k],
    ], z, 3 * D);
  };
  d.bowWell = { aft, fore, aftWidth, foreWidth, seat, floor, aisle };
  return g.cut(body, ...[clipped(1, seat), clipped(aisle, floor)].map(tool => pickSurface(g, "bow_seating", tool)));
}

// Intersect the pocket with the space ahead of the cabin face. Cutting the
// hull this way exposes the original sloping cabin instead of trimming it.
function cruiserBowWell(g, d, body) {
  const { L, B, D, f, c, unit, deck, breadth } = d;
  const coach = cruiserCoach(d);
  const fore = 0.844 * L;
  const deckZ = deck(coach.frontAt(coach.z));
  const wall = c.printer.wall_mm;
  // Keep enough length for feet at the deepest point of a strongly raked face.
  const floor = Math.max(wall, deckZ - f.bow_seating.depth_ft * unit,
    coach.z + (coach.frontAt(coach.z) - (fore - 0.057 * L)) / coach.rake);
  const seat = floor + 0.48 * (deckZ - floor);
  const aft = coach.frontAt(floor), padAft = coach.frontAt(seat);
  const back = coach.frontAt(coach.z + coach.height);
  const aisle = 1 - f.bow_seating.seat_width / 100;
  const cap = f.gunwale;
  const post = c.gear?.rails ? Math.max(c.printer.post_mm / 2,
    c.printer.rail_mm / 2 + 0.04, c.gear.rail_height_ft * unit / 30) : 0;
  const rim = Math.max(wall, (cap?.enabled ? cap.width + cap.inset : 0.45) + 2 * post + 0.3);

  // Size the benches from the real outer skin at bench level, and the narrower
  // aisle from the skin at floor level. Leave stock both below and beside them.
  function availableWidth(x) {
    const limits = [breadth(x / L) - rim];
    for (const [z, fraction] of [[seat, 1], [floor, aisle]]) {
      const hit = body.rayCast([x,B,z-wall+0.001], [x,0,z-wall+0.001])[0];
      if (hit) limits.push((hit.position[1] - wall) / fraction);
    }
    return Math.min(...limits);
  }
  const left = availableWidth(back), right = availableWidth(fore);
  const linearWidth = x => left + (right - left) * (x - back) / (fore - back);
  let allowance = 0;
  for (let i = 1; i < 16; i++) {
    const x = back + (fore - back) * i / 16;
    allowance = Math.max(allowance, linearWidth(x) - availableWidth(x));
  }
  const width = x => linearWidth(x) - allowance;
  const lower = floor - 1, upper = deckZ + D + 1;
  const behind = g.move(g.turn(g.plate([
    [-L, lower], [coach.frontAt(lower), lower], [coach.frontAt(upper), upper], [-L, upper],
  ], 0, 2 * B), 90, 0, 0), 0, B, 0);
  const pocket = (fraction, z) => {
    const a = width(back) * fraction, b = width(fore) * fraction;
    const corner = Math.min(0.08 * (fore - aft), 0.16 * b);
    const prism = g.plate([[back,-a],[fore-corner,-b],[fore,-b+corner],
      [fore,b-corner],[fore-corner,b],[back,a]], z, upper - z);
    return pickSurface(g, "bow_seating", g.cut(prism, behind));
  };
  d.bowWell = { aft, fore, aftWidth: width(aft), foreWidth: width(fore),
    padAft, padWidth: width(padAft), floor, seat, aisle };
  return g.cut(body, pocket(1, seat), pocket(aisle, floor));
}
