#!/usr/bin/env python3
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
REPO = ROOT.parent
FILES = {name: ROOT / name for name in ["README.md", "CargoTycoon.rbxlx", "preview.png", "factory.png", "office.png", "overview.png"]}
FILES.update({f"cargo-tycoon/{name}": ROOT / name for name in ["index.html", "style.css", "game.js", "cover.svg", "world.json"]})
FILES.update({f"shared/{name}": REPO / "shared" / name for name in ["engine.js", "engine-bootstrap.js", "tokens.css"]})
FILES["ratcore/ratcore.bundle.js"] = REPO / "ratcore" / "ratcore.bundle.js"
for name, source in FILES.items():
    if not source.is_file():
        raise SystemExit(f"Missing {name}; run npm run build and npm run preview first.")
output = ROOT / "CargoTycoon.zip"
with ZipFile(output, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for name, source in FILES.items():
        archive.write(source, name)
with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert set(archive.namelist()) == set(FILES)
print(f"CargoTycoon.zip: {len(FILES)} files, {output.stat().st_size:,} bytes; ZIP integrity verified.")
