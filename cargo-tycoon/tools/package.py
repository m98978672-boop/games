#!/usr/bin/env python3
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
FILES = ["README.md", "CargoTycoon.rbxlx", "preview.png", "factory.png", "office.png", "overview.png"]
for name in FILES:
    if not (ROOT / name).is_file():
        raise SystemExit(f"Missing {name}; run npm run build and npm run preview first.")
output = ROOT / "CargoTycoon.zip"
with ZipFile(output, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for name in FILES:
        archive.write(ROOT / name, name)
with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert set(archive.namelist()) == set(FILES)
print(f"CargoTycoon.zip: {len(FILES)} files, {output.stat().st_size:,} bytes; ZIP integrity verified.")
