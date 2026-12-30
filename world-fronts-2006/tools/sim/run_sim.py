#!/usr/bin/env python3
"""Собирает offline-симулятор серверной логики и запускает его в Luau CLI.

НЕ часть игры: вспомогательный тестовый инструмент. Запускает настоящие
Luau-модули из Source/ против заглушек Roblox API, чтобы проверить логику
(экономика, армия, бой, AI, дипломатия, сохранение) без Roblox Studio.

Запуск: LUAU=/path/to/luau python3 tools/sim/run_sim.py
"""
from __future__ import annotations

import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "Source")
HARNESS = os.path.join(ROOT, "tools", "sim", "harness.luau")
OUT = os.path.join(ROOT, "tools", "sim", "_generated_sim.luau")

LUAU = os.environ.get("LUAU", "/tmp/luau-0.641/luau")


def collect() -> list[tuple[str, str]]:
    mods: list[tuple[str, str]] = []
    shared = os.path.join(SRC, "ReplicatedStorage", "Shared")
    for f in sorted(os.listdir(shared)):
        if f.endswith(".lua"):
            mods.append(("Shared." + f[:-4], os.path.join(shared, f)))
    mods_dir = os.path.join(SRC, "ServerScriptService", "ServerModules")
    for f in sorted(os.listdir(mods_dir)):
        if f.endswith(".lua"):
            mods.append(("ServerModules." + f[:-4], os.path.join(mods_dir, f)))
    scripts_dir = os.path.join(SRC, "ServerScriptService", "ServerScripts")
    for f in sorted(os.listdir(scripts_dir)):
        if f.endswith(".server.lua"):
            mods.append(("ServerScripts." + f[: -len(".server.lua")], os.path.join(scripts_dir, f)))
    return mods


def main() -> int:
    mods = collect()
    lines = ["{"]
    for path, file_path in mods:
        with open(file_path, encoding="utf-8") as f:
            source = f.read()
        lines.append('\t{ path = "%s", source = [==[\n%s\n]==] },' % (path, source))
    lines.append("}")
    modules_lua = "\n".join(lines)

    with open(HARNESS, encoding="utf-8") as f:
        harness = f.read()
    harness = harness.replace("MODULES_PLACEHOLDER", modules_lua)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(harness)

    print("sim: modules=%d, harness=%d bytes" % (len(mods), len(harness)))
    if not os.path.exists(LUAU):
        print("sim: luau binary not found at %s (set LUAU=...)" % LUAU)
        return 1
    proc = subprocess.run([LUAU, OUT], capture_output=True, text=True, timeout=600)
    sys.stdout.write(proc.stdout)
    if proc.stderr.strip():
        sys.stdout.write("\n--- stderr ---\n" + proc.stderr)
    return 0 if "SIM_STATUS=OK" in proc.stdout else 2


if __name__ == "__main__":
    sys.exit(main())
