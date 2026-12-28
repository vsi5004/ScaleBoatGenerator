"""Snapshot local presets and field metadata into the static bundle."""

import json
from dataclasses import asdict
from pathlib import Path

import marina
from marina.cad import CHINES
from marina.catalog import discover
from marina.config import HullConfig
from marina.cowlings import MODERN, SPORT
from marina.fleet import ALL_TEMPLATES, MIXES
from marina.stations import BREADTHS

catalog = discover(Path(marina.__file__).parents[1] / "presets")
assert not catalog["issues"]
catalog["templates"] = {k: [asdict(t) for t in v] for k, v in MIXES.items()}
catalog["templates"]["all"] = [asdict(t) for t in ALL_TEMPLATES]
catalog.update(
    breadths=BREADTHS,
    chines=CHINES,
    profiles={"modern": MODERN, "sport": SPORT},
    schema=HullConfig.model_json_schema(),
)
Path("site/catalog.json").write_text(
    json.dumps(catalog, ensure_ascii=False), encoding="utf8"
)
