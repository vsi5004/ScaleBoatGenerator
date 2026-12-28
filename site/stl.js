export function stl(xyz) {
  checkEdges(xyz);
  const bytes = new ArrayBuffer(84 + (50 * xyz.length) / 9);
  const view = new DataView(bytes);
  view.setUint32(80, xyz.length / 9, true);
  for (let i = 0, p = 84; i < xyz.length; i += 9, p += 50) {
    const a = xyz[i + 3] - xyz[i],
      b = xyz[i + 4] - xyz[i + 1],
      c = xyz[i + 5] - xyz[i + 2];
    const d = xyz[i + 6] - xyz[i],
      e = xyz[i + 7] - xyz[i + 1],
      f = xyz[i + 8] - xyz[i + 2];
    const n = [b * f - c * e, c * d - a * f, a * e - b * d];
    const length = Math.hypot(...n);
    if (!(length > 0)) throw Error("Degenerate triangle " + i / 9);
    for (let j = 0; j < 3; j++) view.setFloat32(p + 4 * j, n[j] / length, true);
    for (let j = 0; j < 9; j++)
      view.setFloat32(p + 12 + 4 * j, xyz[i + j], true);
  }
  return bytes;
}

// STL drops vertex indices. Check the topology a slicer sees after welding
// equal float32 positions, including coincident edges from tangent solids.
function checkEdges(xyz) {
  // Intern float32 triples by their bit patterns. Verify collisions by value
  // and canonicalize signed zeros, which describe the same STL vertex.
  const bits = new Uint32Array(xyz.buffer, xyz.byteOffset, xyz.length);
  const mask = 2 ** Math.ceil(Math.log2(Math.max(16, xyz.length / 2))) - 1;
  const slots = new Uint32Array(mask + 1);
  // At most xyz.length / 3 distinct edges, even for triangle soup.
  // Reserve zero as the empty slot and keep paired edges to detect a third face.
  const low = new Uint32Array(mask + 1);
  const high = new Uint32Array(mask + 1);
  const orientation = new Int8Array(mask + 1);
  let unmatched = 0;
  const word = (i) => (xyz[i] === 0 ? 0 : bits[i]);
  const id = (i) => {
    let hash =
      Math.imul(word(i), 73856093) ^
      Math.imul(word(i + 1), 19349663) ^
      Math.imul(word(i + 2), 83492791);
    let pos = (hash ^ (hash >>> 16)) & mask;
    while (slots[pos]) {
      const k = slots[pos] - 1;
      if (
        xyz[i] === xyz[k] &&
        xyz[i + 1] === xyz[k + 1] &&
        xyz[i + 2] === xyz[k + 2]
      )
        return k / 3;
      pos = (pos + 1) & mask;
    }
    slots[pos] = i + 1;
    return i / 3;
  };
  function edge(a, b, triangle) {
    if (a === b) throw Error("Degenerate triangle " + triangle);
    const u = Math.min(a, b) + 1,
      v = Math.max(a, b) + 1;
    const sign = a < b ? 1 : -1;
    let slot = (Math.imul(u, 73856093) ^ Math.imul(v, 19349663)) & mask;
    while (low[slot]) {
      if (low[slot] === u && high[slot] === v) {
        if (orientation[slot] !== -sign)
          throw Error(
            "Coincident edges after STL welding near triangle " + triangle,
          );
        orientation[slot] = 0;
        unmatched--;
        return;
      }
      slot = (slot + 1) & mask;
    }
    low[slot] = u;
    high[slot] = v;
    orientation[slot] = sign;
    unmatched++;
  }
  for (let i = 0; i < xyz.length; i += 9) {
    const a = id(i),
      b = id(i + 3),
      c = id(i + 6);
    edge(a, b, i / 9);
    edge(b, c, i / 9);
    edge(c, a, i / 9);
  }
  if (unmatched) throw Error("Open STL boundary");
}
