// Coordinates in the local mounting plane, scaled once for the boat length.
function anchor(g) {
  const stem = g.cut(
    g.join(
      g.plate(
        [
          [-1.05, -0.13],
          [0.98, -0.18],
          [0.98, 0.18],
          [-1.05, 0.13],
        ],
        0.3,
        0.34,
      ),
      g.cyl(-0.98, 0, 0.32, 0.265, 0.32),
    ),
    g.cyl(-0.98, 0, 0.22, 0.115, 0.6),
  );
  const blade = g.plate(
    [
      [-0.7, 0.34],
      [0.91, 0.24],
      [1.06, 0.73],
      [0.68, 0.84],
      [-0.55, 0.49],
    ],
    0.3,
    0.23,
  );
  return g.join(
    stem,
    blade,
    g.mirror(blade),
    g.beam([0.88, -0.95, 0.46], [0.88, 0.95, 0.46], 0.19),
    ...[-0.37, 0.72].map((x) => g.box(x, 0, -0.19, 0.36, 1.42, 0.52, 0.1)),
  );
}
function roller(g) {
  const cheek = g.turn(
    g.plate(
      [
        [-0.73, 0.25],
        [0.73, 0.25],
        [0.73, 0.68],
        [0.53, 0.92],
        [0.18, 0.92],
        [-0.73, 0.51],
      ],
      0.3,
      0.2,
    ),
    90,
    0,
    0,
  );
  const drum = g.move(
    g.turn(g.cyl(0, 0, 0, 0.17, 0.28, 0.27), 90, 0, 0),
    0.37,
    0,
    0.66,
  );
  return g.join(
    g.box(0, 0, -0.19, 1.5, 0.98, 0.52, 0.1),
    cheek,
    g.mirror(cheek),
    drum,
    g.mirror(drum),
    g.beam([0.37, -0.61, 0.66], [0.37, 0.61, 0.66], 0.12),
  );
}
function windlass(g) {
  return g.join(
    g.box(0, 0, -0.19, 1.72, 1.26, 0.52, 0.1),
    ...[
      [0.57, 0.29, 0.22],
      [0.39, 0.44, 0.69],
      [0.54, 0.65, 0.18],
      [0.48, 1.04, 0.19],
      [0.2, 1.19, 0.21],
    ].map(([r, z, h]) => g.cyl(0.17, 0, z, r, h)),
    ...[-0.35, 0.35].map((y) => g.cyl(-0.6, y, 0.29, 0.115, 0.19)),
  );
}
export function groundTackle(g, d) {
  const { c, f, L, deck } = d;
  if (![f.anchor, f.windlass, f.bow_roller].some((o) => o?.enabled)) return;
  const twin = !!c.catamaran;
  let beamTop;
  if (twin) {
    const z = d.bridgeTop - 0.06,
      thickness = Math.max(c.printer.wall_mm, 0.012 * L);
    g.part(
      "Anchor beam",
      g.box(0.868 * L, 0, z, 0.15 * L, 0.065 * L, thickness),
    );
    beamTop = z + thickness;
  }
  const start =
    !d.bowWell && c.gear?.hatch && f.hatch
      ? Math.max(
          0.856,
          f.hatch.position / 100 + (0.0325 * f.hatch.size) / 100 + 0.003,
        )
      : 0.856;
  function mount(name, make, [from, to, shift]) {
    const o = f[name];
    if (!o?.enabled) return;
    const part = g.size(make(g), (Math.min(L / 60, 1.6) * o.size) / 100);
    const { min, max } = part.boundingBox();
    const aft = from * L - min[0],
      front = to * L - max[0];
    const x = aft + ((front - aft) * o.position) / 100,
      y = (L * shift * o.offset) / 100;
    const slope = twin ? 0 : (deck(x + 0.01) - deck(x - 0.01)) / 0.02;
    g.part(
      name,
      g.move(
        g.turn(part, 0, (-Math.atan(slope) * 180) / Math.PI, 0),
        x,
        y,
        beamTop ?? deck(x),
      ),
    );
  }
  mount("anchor", anchor, twin ? [0.84, 0.895, 0.011] : [0.902, 0.953, 0.01]);
  mount(
    "bow_roller",
    roller,
    twin ? [0.899, 0.942, 0.016] : [0.966, 0.998, 0.004],
  );
  mount(
    "windlass",
    windlass,
    twin ? [0.795, 0.837, 0.014] : [start, 0.897, 0.021],
  );
}
