import { groundTackle } from "./anchoring.js";
export const sides = [-1, 1];
export const samples = (n, fn) =>
  Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
export function lid(g, name, o, x, y, z, l, w) {
  if (!o || o.enabled === false) return;
  const a = (l * o.size) / 100,
    b = (w * o.size) / 100;
  g.part(name, g.box(x, y, z - 0.24, a, b, 0.43, 0.13 * b));
  if (o.pull)
    g.part(
      name,
      g.box(x - 0.28 * a, y, z + 0.15, 0.15 * a, 0.32 * b, 0.18, 0.1),
    );
  if (o.hinges)
    for (const s of sides)
      g.part(
        name,
        g.box(
          x + 0.46 * a,
          y + s * b * 0.29,
          z + 0.09,
          0.2 * a,
          0.15 * b,
          0.24,
          0.07,
        ),
      );
}
export function cushion(g, d, x, y, z, l, w, h) {
  const o = d.f.upholstery;
  if (!o?.enabled || !o.roundness) return g.box(x, y, z, l, w, h);
  const r = (Math.min(l, w, h) * o.roundness) / 215;
  return g.loft(
    1,
    [
      [0, 0.55],
      [r, 0],
      [h - r, 0],
      [h, 0.85],
    ].map(([dz, k]) => [
      x,
      y,
      z + dz,
      l - 2 * r * k,
      w - 2 * r * k,
      r * (1 - k),
    ]),
    2,
  );
}
export function fence(g, d, o, x, y, z, l) {
  if (!o.enabled) return;
  const p = d.c.printer,
    h = o.height * d.unit,
    r = p.rail_mm / 2,
    len = (l * o.length) / 100;
  for (const t of samples(Math.ceil(len / p.max_span_mm), (t) => t - 0.5))
    g.part(
      "Bridge rail posts",
      g.cyl(
        x + t * len,
        y,
        z - 0.24,
        Math.max(p.post_mm / 2, r + 0.04, h / 30),
        h + 0.26,
      ),
    );
  for (const k of o.midrail ? [0.5, 1] : [1])
    g.part(
      "Guardrails",
      g.beam([x - len / 2, y, z + h * k], [x + len / 2, y, z + h * k], r),
    );
}
function railSetback(d, h) {
  const p = d.c.printer,
    cap = d.f.gunwale;
  return (
    Math.max(p.post_mm / 2, p.rail_mm / 2 + 0.04, h / 30) +
    (cap?.enabled ? cap.width + cap.inset + 0.18 : 0.45)
  );
}
export function outerRails(g, d) {
  const { f, c, L, deck, breadth, axis } = d,
    o = f.side_rails;
  if (!o.enabled) return;
  const p = c.printer,
    h = o.height * d.unit,
    r = p.rail_mm / 2;
  const inset = railSetback(d, h);
  const path = (u) => {
    const t = 0.5 + (0.8 * (u - 0.5) * o.length) / 100;
    return [t * L, axis + breadth(t) - inset, deck(t * L)];
  };
  const points = samples(84, path);
  for (const level of o.midrail ? [0.5, 1] : [1]) {
    const bar = g.tube(
      points.map(([x, y, z]) => [x, y, z + h * level]),
      r,
    );
    g.part("Guardrails", bar, g.mirror(bar));
  }
  for (const [x, y, z] of supports(points, path, p.max_span_mm)) {
    const post = g.cyl(
      x,
      y,
      z - 0.25,
      Math.max(p.post_mm / 2, r + 0.04, h / 30),
      h + 0.27,
    );
    g.part("Stanchions", post, g.mirror(post));
  }
}
function rails(g, d) {
  const { L, c, unit, breadth, deck } = d,
    o = c.gear,
    p = c.printer;
  if (!o?.rails) return;
  const h = o.rail_height_ft * unit,
    r = p.rail_mm / 2;
  const inset = railSetback(d, h);
  const margin = (2 * Math.max(p.post_mm / 2, r + 0.04, h / 30)) / L;
  const start = (c.power || c.open_power || c.yacht ? 0.3 : 0.1) + margin;
  const end = o.join_bow ? 0.96 : 0.9 - margin;
  const span = end - start;
  const ease = (t) => (t >= 1 ? 1 : o.curved_taper ? t * (2 - t) : t);
  // Follow the inset deck edge into a tangent bow return. Multiplying its
  // breadth by a closing factor pinches both sides inward near the stem.
  const shoulder = 0.82;
  const widthAt = (t) => Math.max(0.05, breadth(t) - inset);
  const width = widthAt(shoulder);
  const slope = (widthAt(shoulder + 0.001) - widthAt(shoulder - 0.001)) / 0.002;
  const controlX = o.rounded_bow ? end : (shoulder + end) / 2;
  const controlY = Math.max(0.01, width + slope * (controlX - shoulder));
  const path = (u) => {
    let t = start + span * u;
    let y = widthAt(t);
    if (o.join_bow && t > shoulder) {
      const v = (t - shoulder) / (end - shoulder);
      const back = 1 - v;
      t = back * back * shoulder + 2 * back * v * controlX + v * v * end;
      y = back * back * width + 2 * back * v * controlY;
    }
    const k = 100 / o.taper_percent;
    const factor = Math.min(
      o.taper_stern ? ease(u * k) : 1,
      o.taper_bow ? ease((1 - u) * k) : 1,
    );
    return [
      L * t,
      y,
      deck(L * t) + (h + 0.08) * factor - 0.08,
    ];
  };
  const pts = samples(90, path);
  const opposite = pts.map(([x, y, z]) => [x, -y, z]);
  if (o.join_bow && o.rounded_bow)
    g.part("Railings", g.tube([...pts, ...opposite.reverse().slice(1)], r));
  else g.part("Railings", g.tube(pts, r), g.tube(opposite, r));
  // The maximum span applies to the full deck path before trimming the
  // two ends for the post radii. Keep the same count on borderline spans.
  const clearance = margin * L * (o.join_bow ? 1 : 2);
  for (const [x, y, z] of supports(pts, path, p.max_span_mm, clearance)) {
    const base = deck(x) - 0.28;
    if (z < base + 0.32) continue;
    for (const s of y < 0.001 ? [0] : sides)
      g.part(
        "Stanchions",
        g.cyl(
          x,
          s * y,
          base,
          Math.max(p.post_mm / 2, r + 0.04, h / 30),
          z - base + 0.02,
        ),
      );
  }
}
// Resample by arc length so the bow return and tapered ends also get support.
function supports(points, path, limit, endClearance = 0) {
  const distances = [0];
  for (let i = 1; i < points.length; i++)
    distances.push(
      distances[i - 1] +
        Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])),
    );
  const total = distances.at(-1);
  return samples(Math.ceil((total + endClearance) / limit), (u) => {
    const target = u * total,
      i = Math.max(
        1,
        distances.findIndex((v) => v >= target),
      );
    const fraction =
      (target - distances[i - 1]) / (distances[i] - distances[i - 1]);
    return path((i - 1 + fraction) / (points.length - 1));
  });
}
export function planks(g, o, x, z, l, w) {
  if (!o?.enabled) return;
  const pitch = w / (2 * o.pairs + 1);
  for (let j = -o.pairs; j <= o.pairs; j++)
    g.part(
      "Planking",
      g.box(
        x,
        j * pitch,
        z - 0.07,
        (l * o.length) / 100,
        Math.max(0.08, pitch - o.gap),
        0.2,
        0.05,
      ),
    );
}
export function deckGear(g, d) {
  const { c, f, L, B, axis, breadth, deck, well } = d;
  const a = f.gunwale;
  if (a?.enabled)
    for (const y of axis ? [-axis, axis] : [0])
      for (const s of sides) {
        const path = samples(84, (u) => {
          const start = c.yacht ? 0.077 : 0.018,
            t = start + u * (0.947 - start);
          return [
            L * t,
            y + s * Math.max(0, breadth(t) - a.width / 2 - a.inset),
            deck(t * L),
          ];
        });
        g.part("Gunwale", g.tube(path, a.width / 2));
      }
  rails(g, d);
  groundTackle(g, d);
  if (!d.bowWell && c.gear?.hatch && f.hatch) {
    const x = (L * f.hatch.position) / 100;
    lid(g, "Hatch", f.hatch, x, 0, deck(x), 0.075 * L, 0.19 * B);
  }
  if (f.cleats?.enabled)
    for (const s of sides) {
      const o = f.cleats,
        x = (L * o.position) / 100,
        y = s * Math.min((B * o.spread) / 200, breadth(x / L) * 0.9),
        z = deck(x),
        a = (0.028 * L * o.size) / 100;
      g.part(
        "Cleats",
        g.box(x, y, z - 0.18, 0.6 * a, 0.34 * a, 0.18 + 0.28 * a, 0.08 * a),
        g.box(x, y, z + 0.21 * a, a, 0.27 * a, 0.19 * a, 0.09 * a),
      );
    }
  const o = f.foredeck;
  if (o?.enabled && !d.bowWell) {
    const start =
      { runabout: 0.61, center_console: 0.72, motor_yacht: 0.705 }[c.family] ??
      0.766;
    const halfWidth = 0.46 * Math.max(...d.rows.map((row) => row[1]));
    const pitch = halfWidth / o.pairs;
    const point = (y, u) => {
      const end = 0.934 - (0.128 * y) / halfWidth;
      const x = L * (start + ((end - start) * u * o.length) / 100);
      return [x, y, deck(x) + 0.12];
    };
    for (let i = 0; i < o.pairs; i++) {
      const gap = Math.min(o.gap, pitch * 0.85);
      const rows = samples(4, (u) => {
        const a = point(i * pitch + gap / 2, u),
          b = point((i + 1) * pitch - gap / 2, u);
        return [a[0], a[1], a[2] - 0.3, b[0], b[1], b[2] - 0.3, ...b, ...a];
      });
      const board = g.loft(3, rows, 2);
      g.part("Foredeck", board, g.mirror(board));
    }
  }
  if (d.bowWell && f.bow_seating.pads) {
    const { padAft: aft = d.bowWell.aft, padWidth: aftWidth = d.bowWell.aftWidth,
      fore, foreWidth, seat, floor, aisle } = d.bowWell;
    const middle = (1 + aisle) / 2;
    const angle = Math.atan2((foreWidth - aftWidth) * middle, fore - aft);
    const pad = cushion(g, d, 0, 0, -0.04, 0.78 * (fore - aft),
      0.86 * foreWidth * (1 - aisle), 0.04 + 0.24 * (seat - floor));
    for (const sign of sides)
      g.part("Bow seat cushions", g.move(g.turn(pad, 0, 0, sign * angle * 180 / Math.PI),
        (aft + fore) / 2, sign * middle * (aftWidth + foreWidth) / 2, seat));
  }
  if (well)
    planks(
      g,
      f.cockpit_planks,
      well.x,
      well.floor,
      0.9 * well.l,
      well.w * (well.stepped ? 0.45 : 0.9),
    );
}
