// Inspect the bytes a slicer receives, independently of the generator's mesh objects.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Vector3 } from "../site/three.module.js";

function inspect(bytes, report) {
  const faces = bytes.readUInt32LE(80);
  assert.ok(faces > 0);
  assert.equal(faces, report.triangles);
  assert.equal(bytes.length, 84 + 50 * faces);
  const vertices = new Map();
  const edges = new Map();
  const parent = Int32Array.from({ length: faces }, (_, i) => i);
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  const points = [new Vector3(), new Vector3(), new Vector3()];
  const cross = new Vector3();
  let volume = 0;

  function root(i) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }

  for (let i = 0; i < faces; i++) {
    const ids = points.map((point, j) => {
      const start = 96 + 50 * i + 12 * j;
      point.set(
        bytes.readFloatLE(start),
        bytes.readFloatLE(start + 4),
        bytes.readFloatLE(start + 8),
      );
      min.min(point);
      max.max(point);
      const key = point.toArray().join(",");
      if (!vertices.has(key)) vertices.set(key, vertices.size);
      return vertices.get(key);
    });
    volume += points[0].dot(cross.crossVectors(points[1], points[2])) / 6;
    for (let j = 0; j < 3; j++) {
      const a = ids[j],
        b = ids[(j + 1) % 3];
      assert.notEqual(a, b);
      const key = Math.min(a, b) + ":" + Math.max(a, b);
      const previous = edges.get(key);
      if (previous === undefined) edges.set(key, a < b ? i + 1 : -(i + 1));
      else {
        assert.ok(
          previous !== 0 && previous > 0 !== a < b,
          "Inconsistent edge",
        );
        parent[root(i)] = root(Math.abs(previous) - 1);
        edges.set(key, 0);
      }
    }
  }
  for (const value of edges.values()) assert.equal(value, 0, "Open edge");
  for (let i = 1; i < faces; i++)
    assert.equal(root(i), root(0), "Detached shell");
  assert.ok(Math.abs(min.z) < 1e-6);
  assert.ok(
    volume > 0 && Math.abs(volume - report.volume) <= 0.005 * report.volume,
  );
  max
    .sub(min)
    .toArray()
    .forEach((size, i) =>
      assert.ok(Math.abs(size - report.dimensions[i]) < 0.001),
    );
}

const { presets } = JSON.parse(readFileSync("site/catalog.json"));
for (const name of Object.keys(presets)) {
  inspect(
    readFileSync("results/" + name + ".stl"),
    JSON.parse(readFileSync("results/" + name + ".json")),
  );
  console.log(name, "verified");
}
