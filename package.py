"""Bundle a local, ready-to-serve checkout and a separate print sample archive."""

import hashlib
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parents[1] / "outputs"
OUT.mkdir(exist_ok=True)


def bundle(name, entries, prefix):
    path = OUT / name
    with ZipFile(path, "w", compression=ZIP_DEFLATED, compresslevel=6) as archive:
        for item in entries:
            if item.is_dir():
                for f in sorted(item.rglob("*")):
                    if f.is_file() and "__pycache__" not in f.parts:
                        archive.write(f, f.relative_to(prefix))
            else:
                archive.write(item, item.relative_to(prefix))
    with ZipFile(path) as archive:
        assert archive.testzip() is None
        print(name, len(archive.namelist()), path.stat().st_size)


sources = [ROOT.parent / "build.ps1", ROOT.parent / ".cargo" / "config.toml"]
sources.extend(
    ROOT / p
    for p in (
        "site",
        "src",
        "tests",
        ".vscode",
        "build.ps1",
        "serve.ps1",
        "verify.ps1",
        "README.md",
        "Cargo.toml",
        "Cargo.lock",
        "package.json",
        "package-lock.json",
        "catalog.py",
        "integration",
        "package.py",
        "results/refined-verify.log",
        "results/browsers",
        "results/astro.log",
        "results/regression.log",
        "results/topology.log",
        "results/campaign",
        "results/campaign-summary.json",
        "results/performance.json",
        "results/review/surface.csv",
        "results/review/geometry.html",
        "results/comparison.csv",
    )
)
overlay = ROOT / "results/portfolio"
for mode in ("", "portfolio-"):
    for engine in ("chromium", "firefox", "webkit"):
        result = json.loads(
            (ROOT / f"results/browsers/{mode}{engine}.json").read_text()
        )
        assert result["ok"] and result["closed"] and len(result["screens"]) == 6
for source in (ROOT / "site").rglob("*"):
    if source.is_file():
        staged = (
            overlay / "public/tools/marina-editor" / source.relative_to(ROOT / "site")
        )
        assert source.read_bytes() == staged.read_bytes()
bundle("Marina-Portfolio-Astro.zip", [overlay / "src", overlay / "public"], overlay)
bundle("Marina-SolidCore-Refined.zip", sources, ROOT.parent)

catalog = json.loads((ROOT / "site/catalog.json").read_text(encoding="utf8"))
samples = []
for key in catalog["presets"]:
    samples.extend(ROOT / "results" / (key + ext) for ext in (".stl", ".json"))
benchmarks = json.loads((ROOT / "results/performance.json").read_text())
assert benchmarks["matchingLiveExports"] == len(catalog["presets"])
for result in benchmarks["results"]:
    mesh = ROOT / "results" / (result["key"] + ".stl")
    assert hashlib.sha256(mesh.read_bytes()).hexdigest() == result["stlSha256"]
bundle("Marina-Refined-STLs.zip", samples, ROOT / "results")
