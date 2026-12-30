#!/usr/bin/env python3
"""Сборка game.rbxlx без Rojo: тот же результат по default.project.json.

Rojo в песочнице недоступен (хост релизов GitHub блокируется сетью),
поэтому этот скрипт раскладывает исходники проекта в XML-формат
Roblox (.rbxlx) вручную — той же структурой, что дал бы Rojo:

  ReplicatedStorage/Shared      <- src/Shared    (ModuleScript)
  ServerScriptService/Server    <- src/Server    (*.server.lua -> Script,
                                                  остальные ModuleScript)
  StarterPlayer/StarterPlayerScripts/Client
                                <- src/Client    (*.client.lua -> LocalScript,
                                                  остальные ModuleScript)

Использование: python3 tools/build-rbxlx.py [выход]  (по умолчанию game.rbxlx)
"""
import json
import sys
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "game.rbxlx"

_counter = 0


def ref() -> str:
    global _counter
    _counter += 1
    return f"RBX{_counter}"


def item(class_name: str, name: str, inner: str = "", source: str | None = None) -> str:
    props = [f'<string name="Name">{escape(name)}</string>']
    if source is not None:
        props.append(f'<string name="Source">{escape(source)}</string>')
        props.append('<bool name="Disabled">false</bool>')
    body = f"<Properties>{''.join(props)}</Properties>" + inner
    return f'<Item class="{class_name}" referent="{ref()}">{body}</Item>'


def script_class(filename: str) -> tuple[str, str]:
    """Имя экземпляра и класс по соглашению Rojo о суффиксах файлов."""
    if filename.endswith(".server.lua"):
        return filename[: -len(".server.lua")], "Script"
    if filename.endswith(".client.lua"):
        return filename[: -len(".client.lua")], "LocalScript"
    return filename[: -len(".lua")], "ModuleScript"


def folder_from_dir(path: Path) -> str:
    """XML-дети: файлы — скрипты, подпапки — Folder (рекурсивно)."""
    parts: list[str] = []
    for child in sorted(path.iterdir()):
        if child.is_dir():
            parts.append(item("Folder", child.name, folder_from_dir(child)))
        elif child.suffix == ".lua":
            display_name, class_name = script_class(child.name)
            source = child.read_text(encoding="utf-8")
            parts.append(item(class_name, display_name, source=source))
    return "".join(parts)


# --- Запечённая карта (видна в Studio сразу, без запуска Play) ---
# tools/dump-map.mjs пишет tools/mapdump.json; детали кладём в
# Workspace/WorldMapBaked на 0.6 stud ниже runtime-рендера MapRenderer,
# чтобы при запуске игры не было z-мерцания (runtime рисует поверх).
BAKE_Y_OFFSET = -0.6
OCEAN_RGB = (13 / 255, 105 / 255, 171 / 255)  # Bright blue
LAND_RGB = (217 / 255, 200 / 255, 154 / 255)  # Beige
BORDER_RGB = (0.05, 0.05, 0.05)  # Black


def part(name: str, x: float, y: float, z: float, sx: float, sy: float, sz: float,
         rgb: tuple[float, float, float]) -> str:
    r, g, b = rgb
    props = (
        f'<string name="Name">{escape(name)}</string>'
        f'<Vector3 name="Size"><X>{sx}</X><Y>{sy}</Y><Z>{sz}</Z></Vector3>'
        f'<CFrame name="CFrame"><X>{x}</X><Y>{y}</Y><Z>{z}</Z>'
        "<R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12>"
        "<R20>0</R20><R21>0</R21><R22>1</R22></CFrame>"
        f'<Color3f name="Color"><R>{r}</R><G>{g}</G><B>{b}</B></Color3f>'
        '<bool name="Anchored">true</bool>'
        '<bool name="CanCollide">false</bool>'
    )
    return f'<Item class="Part" referent="{ref()}"><Properties>{props}</Properties></Item>'


def baked_map_xml() -> str:
    dump_path = ROOT / "tools" / "mapdump.json"
    if not dump_path.exists():
        return ""
    data = json.loads(dump_path.read_text(encoding="utf-8"))
    parts: list[str] = []
    ocean = data["ocean"]
    parts.append(part("Ocean", 0, -0.2 + BAKE_Y_OFFSET, 0,
                      ocean["sx"], 0.4, ocean["sz"], OCEAN_RGB))
    for rect in data["rects"]:
        parts.append(part("RegionPart", rect["x"], 0.5 + BAKE_Y_OFFSET, rect["z"],
                          rect["sx"], 1, rect["sz"], LAND_RGB))
    for seg in data["borders"]:
        # Толщина 1.1 stud вместо 0.22: запечённая карта видна в редакторе
        # Studio с любой высоты, а тонкие линии сверху тоньше пикселя.
        # В игре runtime-карта заменяет запечённую и толщину ставит setLOD.
        if seg["h"]:
            sx, sz = seg["len"], 1.1
        else:
            sx, sz = 1.1, seg["len"]
        parts.append(part("Border", seg["x"], 0.55 + BAKE_Y_OFFSET, seg["z"],
                          sx, 1.06, sz, BORDER_RGB))
    return item("Folder", "WorldMapBaked", "".join(parts))


shared = item("Folder", "Shared", folder_from_dir(ROOT / "src" / "Shared"))
# Серверные модули требуют ../Shared/... — относительный require в Studio
# резолвится по DataModel, поэтому копия Shared нужна и под
# ServerScriptService (как в default.project.json).
shared_for_server = item("Folder", "Shared", folder_from_dir(ROOT / "src" / "Shared"))
server = item("Folder", "Server", folder_from_dir(ROOT / "src" / "Server"))
client = item("Folder", "Client", folder_from_dir(ROOT / "src" / "Client"))
starter_scripts = item("StarterPlayerScripts", "StarterPlayerScripts", client)
starter_player = item("StarterPlayer", "StarterPlayer", starter_scripts)

services = "".join(
    [
        item("Workspace", "Workspace", baked_map_xml()),
        item("Lighting", "Lighting"),
        item("ReplicatedStorage", "ReplicatedStorage", shared),
        item("ServerScriptService", "ServerScriptService", server + shared_for_server),
        starter_player,
    ]
)

xml = (
    '<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" '
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
    'xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">'
    "<External>nil</External><External>nil</External>"
    f'<Item class="DataModel" referent="RBX0">'
    "<Properties>"
    '<string name="Name">world-map-2006</string>'
    '<string name="CreatorType">User</string>'
    '<int64 name="CreatorId">0</int64>'
    '<int64 name="PlaceVersion">1</int64>'
    '<int64 name="GameRefId">0</int64>'
    "</Properties>"
    f"{services}"
    "</Item></roblox>"
)

OUT.write_text(xml, encoding="utf-8")
print(f"Записан {OUT} ({OUT.stat().st_size} байт, элементов: {_counter + 1})")
