#!/usr/bin/env python3
"""Собирает deliverables/WorldFronts2006.zip: rbxlx + Source/ + docs + tools/.

Вспомогательный build-инструмент (не часть игры).
Запуск: python3 tools/build_zip.py
"""
from __future__ import annotations

import hashlib
import os
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "deliverables", "WorldFronts2006.zip")

TOP_FILES = [
    "WorldFronts2006.rbxlx",
    "README.md",
    "INSTALL.md",
    "TESTING.md",
    "BALANCE.md",
    "CHANGELOG.md",
    "VALIDATION.md",
]
TREES = ["Source", "tools"]
SKIP_NAMES = {"_generated_sim.luau", "__pycache__"}


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    if os.path.exists(OUT):
        os.remove(OUT)

    added = 0
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for name in TOP_FILES:
            path = os.path.join(ROOT, "deliverables", name) if name.endswith(".rbxlx") else os.path.join(ROOT, name)
            if not os.path.exists(path):
                print("missing:", path)
                return 1
            zf.write(path, name)
            added += 1
        for tree in TREES:
            base = os.path.join(ROOT, tree)
            for cur, dirs, files in os.walk(base):
                dirs[:] = sorted(d for d in dirs if d not in SKIP_NAMES)
                for f in sorted(files):
                    if f in SKIP_NAMES:
                        continue
                    path = os.path.join(cur, f)
                    rel = os.path.relpath(path, ROOT).replace(os.sep, "/")
                    zf.write(path, rel)
                    added += 1

    with zipfile.ZipFile(OUT) as zf:
        bad = zf.testzip()
    print("zip: %s" % OUT)
    print("entries: %d" % added)
    print("size: %d bytes" % os.path.getsize(OUT))
    print("integrity: %s" % ("OK" if bad is None else "CORRUPT at " + str(bad)))
    print("sha256: %s" % sha256(OUT))
    return 0 if bad is None else 2


if __name__ == "__main__":
    raise SystemExit(main())
