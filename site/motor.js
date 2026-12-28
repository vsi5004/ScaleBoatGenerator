import { sides } from "./deck.js";
const classic = [
  [0, 0, 1.05, 0.83, 0.25],
  [0.13, 0, 1.32, 1, 0.29],
  [0.96, 0, 1.3, 1, 0.31],
  [1.1, 0, 1.14, 0.83, 0.3],
];
export function outboards(g, d) {
  const { c, f, B, L, unit, deck, profiles } = d,
    p = c.power || c.open_power;
  if (!p) return;
  const o = f.motor,
    rows = profiles[p.style] || classic,
    h = rows.at(-1)[0];
  const standard = Math.min(2.05 * unit, Math.max(1.55 * unit, 0.18 * B));
  const width =
    (Math.min([0, 0.235, 0.235, 0.2, 0.155][p.outboards] * B, standard) *
      p.size_percent) /
    100;
  let step = 0;
  if (p.outboards > 1) {
    const min = 1.12 * width + 0.15,
      max =
        (0.77 * B - 0.436 * width - Math.max(0.2 * width, 0.4)) /
        (p.outboards - 1);
    if (min > max)
      throw Error("Reduce motor size or count to fit this transom");
    const preferred = [0, 0, 0.29, 0.255, 0.195][p.outboards] * B;
    step = p.spacing_in
      ? (p.spacing_in * unit) / 12
      : Math.min(max, Math.max(min, preferred));
    if (step < min || step > max)
      throw Error(
        "Use automatic spacing or set " +
          ((min * 12) / unit).toFixed(2) +
          "–" +
          ((max * 12) / unit).toFixed(2) +
          " inches",
      );
  }
  const stern = deck(0),
    lift = (p.mount_offset_in * unit) / 12;
  if (0.34 * stern + lift < 0.15 || 0.7 * stern + lift > stern - 0.1)
    throw Error("Reduce the mount offset to keep the clamp on the transom");
  const seam = (0.79 * stern) / width,
    pin = (0.6 * stern) / width;
  let hood = g.loft(
    1,
    rows.map(([z, x, l, w, r]) => [x, 0, z, l, w, r]),
  );
  const tools = [],
    parts = [];
  if (o.top_intake)
    tools.push(g.box(-0.04, 0, h - 0.093, 0.35, 0.45, 0.18, 0.063));
  if (o.rear_intake)
    tools.push(g.box(-0.74, 0, h * 0.72, 0.48, 0.58, 0.13, 0.04));
  for (const s of sides) {
    if (o.side_vents)
      tools.push(
        g.move(
          g.turn(g.box(0, 0, 0, 0.83, 0.25, 0.113, 0.043), 0, 12, 0),
          -0.07,
          0.48 * s,
          0.61 * h,
        ),
      );
    if (o.side_trim)
      parts.push(
        g.move(
          g.turn(g.box(0, 0, 0, 0.79, 0.15, 0.094, 0.04), 0, -18, 0),
          -0.05,
          s * 0.45,
          0.27 * h,
        ),
      );
  }
  parts.push(
    g.cut(hood, ...tools),
    g.box(0, 0, -0.065, 1.28, 0.95, 0.104, 0.3),
    g.loft(1, [
      [-0.08, 0, -seam - 2, 0.58, 0.36, 0.15],
      [-0.08, 0, -seam, 0.58, 0.36, 0.15],
      [0, 0, -0.48 * seam, 0.54, 0.39, 0.16],
      [0.035, 0, -0.19 * seam, 0.73, 0.53, 0.22],
      [0, 0, 0.05, 1.04, 0.76, 0.26],
    ]),
    g.loft(1, [
      [0, 0, -0.27 * seam, 0.76, 0.57, 0.22],
      [0, 0, -0.03, 1.16, 0.82, 0.29],
    ]),
  );
  // Rotate about the transverse mounting pin, then clear the transom by the
  // actual extent of the tilted cowling.
  const local = g.move(g.join(...parts), -0.44, 0, seam - pin);
  const engine = g.size(g.turn(local, 0, p.tilt_deg, 0), width);
  const X = -Math.max(
    p.mount === "offset" ? 0.81 * width : 0,
    engine.boundingBox().max[0] + 0.035 * width,
  );
  const Z = pin * width + lift;
  const pinRadius = width * 0.115;
  // Keep the cheek face clear of the pin tangent. Coincident surfaces can
  // leave disconnected slivers when the mount is fused at STL precision.
  const cheekHeight =
    Math.abs(0.055 * stern - pinRadius) < 0.05
      ? 0.26 * stern + pinRadius + 0.06
      : 0.315 * stern;
  for (let i = 0; i < p.outboards; i++) {
    const y = (i - (p.outboards - 1) / 2) * step;
    const end = L * (c.stern_rake + 0.01);
    g.part("Outboards", g.clip(g.move(engine, X, y, Z)));
    g.part(
      "Mounts",
      g.beam([X, y - 0.395 * width, Z], [X, y + 0.395 * width, Z], pinRadius),
    );
    for (const side of sides) {
      const left = X - 0.39 * width;
      g.part(
        "Mounts",
        g.box(
          (left + end) / 2,
          y + side * 0.218 * width,
          0.34 * stern + lift,
          end - left,
          Math.max(0.35, width * 0.19),
          cheekHeight,
          0.075 * width,
        ),
      );
    }
    if (p.mount === "transom") {
      const plate = [0.3, 0.715].map((t) => {
        const z = t * stern + lift,
          x = L * c.stern_rake * (1 - z / stern);
        return [x, y, z, 0.22 * width, 0.72 * width, 0.06 * width];
      });
      g.part("Clamp plates", g.loft(1, plate));
    }
  }
}
