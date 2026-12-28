// Surface-to-triangle distance in the original print coordinates, in millimetres.
// Prune only when the node's entire bounding box is farther than the best hit.
import { Triangle, Vector3, Box3 } from "../site/three.module.js";
import { readFileSync } from "node:fs";
import { sequence } from "../site/random.js";

function tree(tris, depth = 0) {
  const box = new Box3();
  for (const t of tris)
    box.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);
  if (tris.length <= 12 || depth > 36) return { box, tris };
  const centers = new Box3();
  for (const t of tris) centers.expandByPoint(t.center);
  const size = centers.getSize(new Vector3());
  const axis =
    size.x >= size.y && size.x >= size.z ? "x" : size.y >= size.z ? "y" : "z";
  const split = (centers.min[axis] + centers.max[axis]) / 2;
  const left = [],
    right = [];
  for (const t of tris) (t.center[axis] < split ? left : right).push(t);
  if (!left.length || !right.length) return { box, tris };
  return { box, left: tree(left, depth + 1), right: tree(right, depth + 1) };
}
function nearest(node, p, best, scratch) {
  if (node.tris) {
    for (const t of node.tris) {
      t.closestPointToPoint(p, scratch);
      best = Math.min(best, scratch.distanceTo(p));
    }
    return best;
  }
  let a = node.left,
    b = node.right;
  let x = a.box.distanceToPoint(p),
    y = b.box.distanceToPoint(p);
  if (y < x) {
    [a, b] = [b, a];
    [x, y] = [y, x];
  }
  if (x < best) best = nearest(a, p, best, scratch);
  if (y < best) best = nearest(b, p, best, scratch);
  return best;
}
export function load(path) {
  const bytes = readFileSync(path);
  const n = bytes.readUInt32LE(80);
  if (n * 50 + 84 !== bytes.length) throw Error("Expected binary STL " + path);
  const vector = (i) =>
    new Vector3(
      bytes.readFloatLE(i),
      bytes.readFloatLE(i + 4),
      bytes.readFloatLE(i + 8),
    );
  let area = 0;
  const tris = [];
  for (let i = 96; i < bytes.length; i += 50) {
    const tri = new Triangle(vector(i), vector(i + 12), vector(i + 24));
    const weight = tri.getArea();
    if (!weight) continue;
    area += weight;
    tri.center = tri.getMidpoint(new Vector3());
    tri.cumulative = area;
    tris.push(tri);
  }
  return { tris, area, root: tree(tris) };
}
export function samples(from, to, count = 4096) {
  const { random } = sequence(1234);
  let index = 0;
  const out = [],
    p = new Vector3(),
    q = new Vector3();
  for (let i = 0; i < count; i++) {
    const target = ((i + random()) * from.area) / count;
    while (from.tris[index].cumulative < target) index++;
    const t = from.tris[index],
      u = Math.sqrt(random()),
      v = random();
    p.copy(t.a)
      .multiplyScalar(1 - u)
      .addScaledVector(t.b, u * (1 - v))
      .addScaledVector(t.c, u * v);
    out.push([p.x, p.y, p.z, nearest(to.root, p, Infinity, q)]);
  }
  return out;
}
export function section(mesh, x) {
  const lines = [];
  function edge(a, b) {
    if (a.x < x === b.x < x) return;
    const t = (x - a.x) / (b.x - a.x);
    lines.push(a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  }
  for (const { a, b, c } of mesh.tris) {
    if (a.x < x === b.x < x && b.x < x === c.x < x) continue;
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  return lines;
}
// Integrate 512 horizontal scan lines through each pair of contours.
// Bit 0 marks the reference interior and bit 1 marks the new mesh.
export function disagreement(a, b) {
  let height = 0;
  for (const lines of [a, b])
    for (let i = 1; i < lines.length; i += 2)
      height = Math.max(height, lines[i]);
  let union = 0,
    xor = 0;
  for (let row = 0; row < 512; row++) {
    const z = (height * (row + 0.5)) / 512,
      events = [];
    for (const [lines, bit] of [
      [a, 1],
      [b, 2],
    ])
      for (let i = 0; i < lines.length; i += 4) {
        const low = lines[i + 1],
          high = lines[i + 3];
        if (low < z !== high < z)
          events.push([
            lines[i] + ((lines[i + 2] - lines[i]) * (z - low)) / (high - low),
            bit,
          ]);
      }
    events.sort((a, b) => a[0] - b[0]);
    let last = 0,
      mask = 0;
    for (const [y, bit] of events) {
      if (mask) union += y - last;
      if (mask === 1 || mask === 2) xor += y - last;
      last = y;
      mask ^= bit;
    }
    if (mask) throw Error("Open cross section");
  }
  return union ? (100 * xor) / union : 0;
}
