#!/usr/bin/env python3
"""Собирает наш BIOS из bios/bios.S в src/devices/bios_image.hpp.

Цепочка: GNU as (.code16, intel) -> ld (бинарь с базы 0) -> objcopy.
Код режется до первого хвостового нуля (ROM всё равно нулевой дальше),
reset-вектор на 0xFFF0 кладётся отдельно.
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIOS_DIR = ROOT / "bios"
OUT = ROOT / "include" / "sampc" / "devices" / "bios_image.hpp"
BUILD = ROOT / "bios" / ".build"


def run(cmd):
    print("+", " ".join(cmd))
    subprocess.run(cmd, check=True)


def format_array(name, data):
    lines = [f"inline constexpr std::uint8_t {name}[] = {{"]
    for i in range(0, len(data), 12):
        chunk = ", ".join(f"0x{b:02X}" for b in data[i:i + 12])
        lines.append("    " + chunk + ",")
    lines.append("};")
    return "\n".join(lines)


def main():
    BUILD.mkdir(parents=True, exist_ok=True)
    obj = str(BUILD / "bios.o")
    elf = str(BUILD / "bios.elf")
    binary = str(BUILD / "bios.bin")
    run(["as", "--32", "-o", obj, str(BIOS_DIR / "bios.S")])
    run(["ld", "-m", "elf_i386", "-Ttext=0x0", "-e", "_start", "-o", elf, obj])
    run(["objcopy", "-O", "binary", "-j", ".text", elf, binary])

    data = Path(binary).read_bytes()
    if len(data) < 0xFFF0 + 5:
        sys.exit(f"bios.bin too short: {len(data)} bytes")
    reset = data[0xFFF0:0xFFF0 + 5]
    if reset[0] != 0xEA:
        sys.exit(f"reset vector does not start with JMP far (EA): {reset.hex()}")
    code = data[:0xFFF0].rstrip(b"\x00")

    header = (
        "#pragma once\n\n"
        "// Сгенерировано tools/build_bios.py из bios/bios.S. Не править руками.\n\n"
        "#include <cstddef>\n"
        "#include <cstdint>\n\n"
        "namespace sampc {\n\n"
        + format_array("kBiosCode", code) + "\n\n"
        + format_array("kBiosReset", reset) + "\n\n"
        "inline constexpr std::size_t kBiosResetOffset = 0xFFF0;\n\n"
        "}  // namespace sampc\n"
    )
    OUT.write_text(header)
    print(f"wrote {OUT} (code {len(code)} bytes, reset {reset.hex()})")


if __name__ == "__main__":
    main()
