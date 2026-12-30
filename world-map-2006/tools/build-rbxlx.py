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


shared = item("Folder", "Shared", folder_from_dir(ROOT / "src" / "Shared"))
server = item("Folder", "Server", folder_from_dir(ROOT / "src" / "Server"))
client = item("Folder", "Client", folder_from_dir(ROOT / "src" / "Client"))
starter_scripts = item("StarterPlayerScripts", "StarterPlayerScripts", client)
starter_player = item("StarterPlayer", "StarterPlayer", starter_scripts)

services = "".join(
    [
        item("Workspace", "Workspace"),
        item("Lighting", "Lighting"),
        item("ReplicatedStorage", "ReplicatedStorage", shared),
        item("ServerScriptService", "ServerScriptService", server),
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
