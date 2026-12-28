"""Compare whole seeded plans against the original Python generator."""

import json
import subprocess
from pathlib import Path

import marina
from marina.config import Family
from marina.fleet import FleetMix, plan

presets = Path(marina.__file__).parents[1] / "presets"
cases = json.loads(subprocess.check_output(["node", "tests/plans.js"]))
for case in cases:
    options = case["options"]
    key = options.pop("selection")
    if key in {v.value for v in FleetMix}:
        options["mix"] = FleetMix(key)
    else:
        options["family"] = Family(key)
    assert plan(presets, **options) == case["boats"], key
print(len(cases), "seeded plans match the Python reference")
