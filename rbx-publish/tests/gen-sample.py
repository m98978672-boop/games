#!/usr/bin/env python3
"""Генератор демо-файла samples/sample.rbxlx для RBX Publish."""
import os

PARTS = []  # (class, name, x, y, z, sx, sy, sz, rgb, transparency, extra_props, rot)


def rot45():
    c = 0.7071067811865476
    return [c, 0, c, 0, 1, 0, -c, 0, c]


def rot90y():
    return [0, 0, 1, 0, 1, 0, -1, 0, 0]


def item(cls, ref, props, children=""):
    lines = [f'  <Item class="{cls}" referent="{ref}">', "    <Properties>"]
    lines.append(f'      <string name="Name">{props.get("Name", cls)}</string>')
    for key, value in props.get("_order", []):
        tag, text = value
        lines.append(f"      <{tag} name=\"{key}\">{text}</{tag}>")
    lines.append("    </Properties>")
    if children:
        lines.append(children)
    lines.append("  </Item>")
    return "\n".join(lines)


def part_props(name, x, y, z, sx, sy, sz, rgb, transparency=0, anchored=True,
               material=256, cframe_rot=None, shape=None):
    r = cframe_rot or [1, 0, 0, 0, 1, 0, 0, 0, 1]
    packed = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2]
    order = [
        ("Anchored", ("bool", "true" if anchored else "false")),
        ("CanCollide", ("bool", "true" if anchored else "false")),
        ("CFrame", (
            "CoordinateFrame",
            f"<X>{x}</X><Y>{y}</Y><Z>{z}</Z>"
            f"<R00>{r[0]}</R00><R01>{r[1]}</R01><R02>{r[2]}</R02>"
            f"<R10>{r[3]}</R10><R11>{r[4]}</R11><R12>{r[5]}</R12>"
            f"<R20>{r[6]}</R20><R21>{r[7]}</R21><R22>{r[8]}</R22>",
        )),
        ("size", ("Vector3", f"<X>{sx}</X><Y>{sy}</Y><Z>{sz}</Z>")),
        ("Color3uint8", ("Color3uint8", str(packed))),
        ("Material", ("token", str(material))),
        ("Transparency", ("float", str(transparency))),
        ("TopSurface", ("token", "0")),
        ("BottomSurface", ("token", "0")),
    ]
    if shape is not None:
        order.append(("shape", ("token", str(shape))))
    return {"Name": name, "_order": order}


def esc(text):
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


parts = []
refs = iter(range(1, 1000))


def add_part(cls, name, x, y, z, sx, sy, sz, rgb, **kw):
    ref = f"RBX{next(refs)}"
    parts.append(item(cls, ref, part_props(name, x, y, z, sx, sy, sz, rgb, **kw)))


# Базовая плита
add_part("Part", "Baseplate", 0, -10, 0, 512, 20, 512, (91, 138, 74), material=1280)
# Спавн
add_part("SpawnLocation", "SpawnLocation", 0, 1, -40, 6, 1, 6, (60, 180, 90))
# Платформы, одна повёрнута на 45°
add_part("Part", "Platform1", 0, 4, -20, 14, 2, 14, (52, 104, 194))
add_part("Part", "Platform2", 16, 8, -6, 12, 2, 12, (196, 40, 40), cframe_rot=rot45())
add_part("Part", "Platform3", 30, 12, 10, 12, 2, 12, (239, 196, 74))
# Скользкая горка (клин), повёрнутая на 90°
add_part("WedgePart", "Ramp", 0, 3, 8, 10, 6, 14, (163, 163, 163), cframe_rot=rot90y())
# Башня из трёх блоков
add_part("Part", "TowerBase", -24, 3, 16, 8, 6, 8, (205, 127, 50))
add_part("Part", "TowerMid", -24, 9, 16, 6, 6, 6, (205, 127, 50))
add_part("Part", "TowerTop", -24, 15, 16, 4, 6, 4, (205, 127, 50))
# Полупрозрачная стена
add_part("Part", "GlassWall", 12, 5, 24, 16, 10, 1, (220, 235, 255), transparency=0.5,
         material=272)
# Скрытая деталь в ServerStorage — в превью не должна показываться
storage_part = item(
    "Part", f"RBX{next(refs)}",
    part_props("HiddenSpare", 0, 0, 0, 4, 4, 4, (255, 0, 255)),
)

tower_children = parts[7] + "\n" + parts[8] + "\n" + parts[9]
# Собираем башню внутрь Model
tower_model = item(
    "Model", f"RBX{next(refs)}", {"Name": "Tower"},
    children=tower_children,
)
# Убираем составные части из общего списка (они уже внутри Model)
parts = parts[:7] + parts[10:]  # Tower* (7,8,9) ушли в Model

script_item = item(
    "Script", f"RBX{next(refs)}",
    {
        "Name": "HelloScript",
        "_order": [
            ("Disabled", ("bool", "false")),
            ("Source", ("ProtectedString", esc('print("Hello from RBX Publish!")'))),
        ],
    },
)

services = [
    item("Workspace", "RBXW", {"Name": "Workspace"},
         children="\n".join(parts) + "\n" + tower_model),
    item("Lighting", "RBXL", {"Name": "Lighting"}),
    item("SoundService", "RBXS", {"Name": "SoundService"}),
    item("Players", "RBXP", {"Name": "Players"}),
    item("ServerScriptService", "RBXSS", {"Name": "ServerScriptService"},
         children=script_item),
    item("ServerStorage", "RBXST", {"Name": "ServerStorage"},
         children=storage_part),
    item("StarterGui", "RBXG", {"Name": "StarterGui"}),
    item("StarterPack", "RBXK", {"Name": "StarterPack"}),
    item("StarterPlayer", "RBXSP", {"Name": "StarterPlayer"}),
    item("Chat", "RBXC", {"Name": "Chat"}),
    item("TextChatService", "RBXT", {"Name": "TextChatService"}),
    item("LocalizationService", "RBXLC", {"Name": "LocalizationService"}),
    item("RobloxReplicatedStorage", "RBXRR", {"Name": "RobloxReplicatedStorage"}),
]

xml = (
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" '
    'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
    'xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">\n'
    '  <Meta name="ExplicitAutoJoints">true</Meta>\n'
    + "\n".join(services)
    + "\n</roblox>\n"
)

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "samples", "sample.rbxlx")
out = os.path.normpath(out)
with open(out, "w", encoding="utf-8") as f:
    f.write(xml)
print("written", out, len(xml), "bytes")
