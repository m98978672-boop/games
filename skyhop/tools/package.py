#!/usr/bin/env python3
"""Build the downloadable Skyhop archive from the current place and assets."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
FILES = [
    "README.md",
    "Skyhop.rbxlx",
    "preview.png",
    "overview.png",
    "models.png",
    "gameplay.png",
    *(f"audio/{name}.wav" for name in (
        "Star", "Checkpoint", "Finish", "Dash", "Jump", "Wind", "Click", "Fall", "Ambient",
    )),
]

for name in FILES:
    if not (ROOT / name).is_file():
        raise SystemExit(f"Missing {name}; run npm run build, npm run preview and npm run audio first.")

output = ROOT / "Skyhop.zip"
with ZipFile(output, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for name in FILES:
        archive.write(ROOT / name, name)

with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert set(archive.namelist()) == set(FILES)

print(f"Skyhop.zip: {len(FILES)} files, {output.stat().st_size:,} bytes; ZIP integrity verified.")
