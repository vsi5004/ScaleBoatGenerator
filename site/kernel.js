import { inspectOverhangs } from "./printability.js";
import { LoftCache } from "./cache.js";
import init from "./manifold.js";
export async function createKernel(bytes) {
  const module = await init();
  module.setup();
  const loaded = await WebAssembly.instantiate(bytes);
  const instance = loaded.instance || loaded;
  return new Geometry(instance.exports, module);
}
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const sub = (a, b) => a.map((x, i) => x - b[i]);
const unit = (v) => v.map((x) => x / Math.hypot(...v));
const cross = ([x, y, z], [a, b, c]) => [
  y * c - z * b,
  z * a - x * c,
  x * b - y * a,
];
const radians = 180 / Math.PI;

// Retain only the previous successful operation graph and the work in flight.
// Inputs include shape identities, so a changed solid invalidates its descendants.
class Geometry {
  constructor(core, mod) {
    this.core = core;
    this.mod = mod;
    this.M = mod.Manifold;
    this.loftCache = new LoftCache();
    this.current = new Map();
    this.ids = new WeakMap();
    this.serial = 0;
    this.buffers = new WeakMap();
    this.surfaceRuns = new WeakMap();
  }
  begin(printer, quality, picking = false) {
    this.surfaceTags = picking ? new Map() : null;
    this.inspection = null;
    this.next = new Map();
    this.parts = new Map();
    this.hits = 0;
    this.misses = 0;
    this.lofts = 0;
    this.restored = 0;
    this.tolerance = quality
      ? [printer.chord_mm, printer.angle_rad]
      : [0.02, 0.21];
  }
  finish(ok) {
    const keep = ok ? this.next : this.current,
      discard = ok ? this.current : this.next;
    for (const [k, v] of discard) if (!keep.has(k)) v.delete();
    this.current = keep;
    this.next = null;
  }
  op(type, args, fn) {
    const key =
      type +
      JSON.stringify(args, (_, v) =>
        this.ids.has(v) ? "#" + this.ids.get(v) : v,
      );
    let result = this.next.get(key) || this.current.get(key);
    if (result) this.hits++;
    else {
      result = fn(key);
      this.misses++;
      this.ids.set(result, ++this.serial);
    }
    this.next.set(key, result);
    return result;
  }
  segments(r) {
    const [chord, angle] = this.tolerance;
    return clamp(
      4 *
        Math.ceil(
          Math.PI / 2 / Math.max(angle, Math.acos(clamp(1 - chord / r, -1, 1))),
        ),
      16,
      160,
    );
  }
  solid(xyz, indices) {
    const m = new this.mod.Mesh({
      numProp: 3,
      vertProperties: xyz,
      triVerts:
        indices || Uint32Array.from({ length: xyz.length / 3 }, (_, i) => i),
    });
    return new this.M(indices ? m : m.merge());
  }
  loft(kind, rows, degree = 1) {
    return this.op("loft", [kind, rows, degree, this.tolerance], (key) => {
      const prior = this.loftCache.get(key);
      if (prior) {
        this.restored++;
        return this.solid(prior);
      }
      const e = this.core,
        values = rows.flat(),
        ptr = e.input(values.length);
      if (!ptr || !values.every(Number.isFinite))
        throw Error("Invalid loft dimensions");
      new Float64Array(e.memory.buffer, ptr, values.length).set(values);
      const count = e.build(kind, rows[0].length, degree, ...this.tolerance);
      if (!count)
        throw Error(
          "SolidCore · " +
            new TextDecoder()
              .decode(
                new Uint8Array(e.memory.buffer, e.message(), e.message_len()),
              )
              .slice(0, 160),
        );
      this.lofts++;
      const xyz = new Float32Array(e.memory.buffer, e.coords(), count).slice();
      const solid = this.solid(xyz);
      this.loftCache.set(key, xyz);
      return solid;
    });
  }
  move(a, x, y, z) {
    return this.op("move", [a, x, y, z], () => a.translate([x, y, z]));
  }
  turn(a, x, y, z) {
    return this.op("rotate", [a, x, y, z], () => a.rotate([x, y, z]));
  }
  size(a, v) {
    return this.op("scale", [a, v], () => a.scale(v));
  }
  mirror(a) {
    return this.op("mirror", [a], () => a.mirror([0, 1, 0]));
  }
  join(...items) {
    const p = items.flat().filter(Boolean);
    return p.length === 1 ? p[0] : this.op("join", p, () => this.M.union(p));
  }
  cut(a, ...tools) {
    if (!tools.length) return a;
    const tool = this.join(...tools);
    return this.op("cut", [a, tool], () => a.subtract(tool));
  }
  clip(a) {
    return this.op("water", [a], () => a.trimByPlane([0, 0, 1], 0));
  }
  // Centred in X/Y, based at z.
  plate(points, z, height) {
    const solid = this.op("plate", [points, height], () => {
      const section = new this.mod.CrossSection([points]);
      try {
        return section.extrude(height);
      } finally {
        section.delete();
      }
    });
    return this.move(solid, 0, 0, z);
  }
  box(x, y, z, l, w, h, r = 0) {
    if (!(Math.min(l, w, h) > 0))
      throw Error(
        "Non-positive part dimension. Increase hull size or reduce detail size.",
      );
    const radius = Math.min(r, l * 0.48, w * 0.48);
    const blank = this.op("block", [l, w, h, radius, this.tolerance], () => {
      if (!radius) return this.M.cube([l, w, h], true);
      const path = rounded(l, w, radius, this.segments(radius) / 4);
      const profile = new this.mod.CrossSection([path]);
      try {
        return profile.extrude(h);
      } finally {
        profile.delete();
      }
    });
    return this.move(blank, x, y, z + (r ? 0 : h / 2));
  }
  cyl(x, y, z, r, h, top = r) {
    const n = this.segments(Math.max(r, top));
    const base = this.op("drum", [r, h, top, n], () =>
      this.M.cylinder(h, r, top, n),
    );
    return this.move(base, x, y, z);
  }
  beam(a, b, r, width = 0) {
    const [dx, dy, dz] = sub(b, a),
      length = Math.hypot(dx, dy, dz);
    const shape = width
      ? this.box(0, 0, 0, width, r * 2, length)
      : this.cyl(0, 0, 0, r, length);
    return this.move(
      this.turn(
        shape,
        0,
        Math.atan2(Math.hypot(dx, dy), dz) * radians,
        Math.atan2(dy, dx) * radians,
      ),
      ...a,
    );
  }
  tube(points, r) {
    const n = this.segments(r);
    return this.op("sweep", [points, r, n], () => {
      const xyz = [],
        tri = [];
      points.forEach((p, i) => {
        const t = unit(
          sub(
            points[Math.min(i + 1, points.length - 1)],
            points[Math.max(i - 1, 0)],
          ),
        );
        const u = unit(cross(t, [0, 0, 1])),
          v = cross(t, u);
        for (let j = 0; j < n; j++) {
          const a = (2 * Math.PI * j) / n;
          xyz.push(
            ...p.map(
              (x, k) => x + r * (Math.cos(a) * u[k] + Math.sin(a) * v[k]),
            ),
          );
          const s = i * n + j,
            b = i * n + ((j + 1) % n);
          if (i) tri.push(s - n, b - n, s, b - n, b, s);
        }
      });
      const last = (points.length - 1) * n;
      for (let j = 1; j < n - 1; j++)
        tri.push(0, j + 1, j, last, last + j, last + j + 1);
      return this.solid(new Float32Array(xyz), new Uint32Array(tri));
    });
  }
  part(name, ...items) {
    const list = items.flat().filter(Boolean);
    if (list.length)
      this.parts.set(name, [...(this.parts.get(name) || []), ...list]);
  }
  triangles(body) {
    if (this.buffers.has(body)) return this.buffers.get(body);
    const m = body.getMesh(),
      p = new Float32Array(3 * m.triVerts.length);
    m.triVerts.forEach((v, i) => {
      for (let k = 0; k < 3; k++)
        p[i * 3 + k] = m.vertProperties[v * m.numProp + k];
    });
    if (!p.length || !p.every(Number.isFinite))
      throw Error("Empty mesh or invalid dimensions");
    if (this.surfaceTags) {
      const runs = [];
      for (const [i, id] of m.runOriginalID.entries()) {
        const section = this.surfaceTags.get(id);
        if (section) runs.push([m.runIndex[i] / 3, (m.runIndex[i+1] ?? m.triVerts.length) / 3, section]);
      }
      if (runs.length) this.surfaceRuns.set(body, runs);
    }
    this.buffers.set(body, p);
    return p;
  }
  preview() {
    const layers = {};
    for (const [name, parts] of this.parts)
      layers[name] = parts.map((p) => ({
        id: this.ids.get(p),
        xyz: this.triangles(p),
        surfaces: this.surfaceRuns.get(p),
      }));
    return layers;
  }
  printable() {
    const list = [...this.parts.values()].flat();
    const joined = this.M.union(list);
    const shells = joined.decompose();
    try {
      const bodies = shells.filter((s) => s.volume() > 0);
      if (bodies.length !== 1)
        throw Error(
          "Detached part · " +
            bodies
              .sort((a, b) => a.volume() - b.volume())
              .slice(0, 3)
              .map((b) => JSON.stringify(b.boundingBox()))
              .join(" "),
        );
      if (shells.some((b) => b.volume() < -0.05))
        throw Error("Enclosed cavity · check overlapping fittings");
      const body = bodies[0],
        xyz = this.triangles(body);
      const { min, max } = body.boundingBox();
      if (Math.abs(min[2]) > 1e-4) throw Error("Waterline is not flat at zero");
      return {
        xyz,
        inspection: this.inspection
          ? inspectOverhangs(body, this.inspection, max[2])
          : undefined,
        volume: body.volume(),
        dimensions: max.map((x, i) => x - min[i]),
        triangles: xyz.length / 9,
      };
    } finally {
      shells.forEach((b) => b.delete());
      joined.delete();
    }
  }
}
function rounded(l, w, r, count) {
  const pts = [];
  for (let i = 0; i < 4; i++) {
    const x = (i === 0 || i === 3 ? 1 : -1) * (l / 2 - r),
      y = (i < 2 ? 1 : -1) * (w / 2 - r);
    for (let j = 0; j <= count; j++) {
      const t = ((i + j / count) * Math.PI) / 2;
      pts.push([x + r * Math.cos(t), y + r * Math.sin(t)]);
    }
  }
  return pts;
}
