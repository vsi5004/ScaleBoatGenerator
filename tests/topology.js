// Exercise the serialized mesh checks independently of Manifold.
import assert from "node:assert/strict";
import { stl } from "../site/stl.js";
import { sequence } from "../site/random.js";

const { below } = sequence(1319);
const faces = [
  [0, 2, 1],
  [0, 1, 3],
  [1, 2, 3],
  [2, 0, 3],
];
for (let i = 0; i < 2000; i++) {
  const x = below(4000) - 2000,
    y = below(4000) - 2000;
  const points = [
    [x, y, 0],
    [x + 1, y, 0],
    [x, y + 1, 0],
    [x, y, 1],
  ];
  const triangles = faces.map((face) => face.flatMap((index) => points[index]));
  const clean = new Float32Array(triangles.flat());
  clean[2] = -0;
  assert.equal(stl(clean).byteLength, 284);
  const index = below(4);
  const bad = triangles.slice();
  switch (i % 4) {
    case 0:
      bad.splice(index, 1);
      break;
    case 1:
      bad.push(bad[index]);
      break;
    case 2:
      bad[index] = [
        ...bad[index].slice(3, 6),
        ...bad[index].slice(0, 3),
        ...bad[index].slice(6),
      ];
      break;
    case 3:
      bad[index] = Array(9).fill(x);
      break;
  }
  assert.throws(
    () => stl(new Float32Array(bad.flat())),
    /boundary|Coincident|Degenerate/,
  );
}
console.log("2000 closed tetrahedra accepted and 2000 damaged meshes rejected");
