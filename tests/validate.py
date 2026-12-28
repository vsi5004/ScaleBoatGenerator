"""Independently read the serialized fleet, including STL vertex welding."""

import json
from pathlib import Path

import numpy as np
import trimesh
from marina.validate import check_mesh

failures = []
for key in json.loads(Path("site/catalog.json").read_text(encoding="utf8"))["presets"]:
    mesh = trimesh.load_mesh(Path("results") / (key + ".stl"))
    try:
        report = json.loads(Path("results", key + ".json").read_text())
        assert np.allclose(mesh.extents, report["dimensions"], atol=0.001)
        assert abs(mesh.bounds[0, 2]) < 1e-6
        check_mesh(mesh, mesh.bounds, report["volume"], 0.005)
        assert mesh.is_volume and mesh.body_count == 1
        print(key, mesh.faces.shape[0], round(mesh.volume, 2))
    except Exception as exc:
        print(key, str(exc), mesh.is_volume, mesh.body_count)
        failures.append(key)
assert not failures, failures
