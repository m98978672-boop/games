#!/usr/bin/env python3
"""Вспомогательный build-скрипт: упаковывает Source/*.lua в Roblox XML (.rbxlx).

Это НЕ часть игры: вся игра написана на Luau и находится в Source/.
Скрипт только собирает .rbxlx (XML-дерево Instances) и добавляет статические
UI-инстансы, сервисные папки и Remotes.

Запуск:  python3 tools/build_rbxlx.py
Выход:   deliverables/WorldFronts2006.rbxlx
"""
from __future__ import annotations

import os
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "Source")
OUT_DIR = os.path.join(ROOT, "deliverables")
OUT_FILE = os.path.join(OUT_DIR, "WorldFronts2006.rbxlx")

_counter = [0]
_props = {}


def _ref() -> str:
    _counter[0] += 1
    return "RBX%08X" % _counter[0]


def item(parent: ET.Element, cls: str, name: str | None = None) -> ET.Element:
    el = ET.SubElement(parent, "Item", {"class": cls, "referent": _ref()})
    props = ET.SubElement(el, "Properties")
    _props[id(el)] = props
    if name is not None:
        add_str(el, "Name", name)
    return el


def props(el: ET.Element) -> ET.Element:
    return _props[id(el)]


# ---------------------------------------------------------------- свойства
def add_str(el, name, value):
    ET.SubElement(props(el), "string", {"name": name}).text = str(value)


def add_bool(el, name, value):
    ET.SubElement(props(el), "bool", {"name": name}).text = "true" if value else "false"


def add_int(el, name, value):
    ET.SubElement(props(el), "int", {"name": name}).text = str(int(value))


def add_float(el, name, value: float):
    text = ("%.4f" % float(value)).rstrip("0").rstrip(".")
    ET.SubElement(props(el), "float", {"name": name}).text = text or "0"


def add_token(el, name, value: int):
    ET.SubElement(props(el), "token", {"name": name}).text = str(int(value))


def add_color(el, name, rgb):
    e = ET.SubElement(props(el), "Color3", {"name": name})
    for tag, v in zip(("R", "G", "B"), rgb):
        ET.SubElement(e, tag).text = "%.4f" % (v / 255.0)


def add_vector2(el, name, x, y):
    e = ET.SubElement(props(el), "Vector2", {"name": name})
    ET.SubElement(e, "X").text = str(x)
    ET.SubElement(e, "Y").text = str(y)


def add_vector3(el, name, x, y, z):
    e = ET.SubElement(props(el), "Vector3", {"name": name})
    ET.SubElement(e, "X").text = str(x)
    ET.SubElement(e, "Y").text = str(y)
    ET.SubElement(e, "Z").text = str(z)


def add_cframe(el, name, x, y, z):
    e = ET.SubElement(props(el), "CoordinateFrame", {"name": name})
    ET.SubElement(e, "X").text = str(x)
    ET.SubElement(e, "Y").text = str(y)
    ET.SubElement(e, "Z").text = str(z)
    for i in range(3):
        for j in range(3):
            ET.SubElement(e, "R%d%d" % (i, j)).text = "1" if i == j else "0"


def add_udim2(el, name, xs, xo, ys, yo):
    e = ET.SubElement(props(el), "UDim2", {"name": name})
    for tag, v in (("XS", xs), ("XO", xo), ("YS", ys), ("YO", yo)):
        ET.SubElement(e, tag).text = str(v)


def add_source(el, source: str):
    ET.SubElement(props(el), "ProtectedString", {"name": "Source"}).text = source


def add_content_null(el, name):
    e = ET.SubElement(props(el), "Content", {"name": name})
    ET.SubElement(e, "null")


# ---------------------------------------------------------------- инстансы
def folder(parent, name):
    return item(parent, "Folder", name)


def frame(parent, name, xo, yo, w, h, color=(42, 50, 44), visible=True, tr=0.0, zindex=1):
    el = item(parent, "Frame", name)
    add_udim2(el, "Size", 0, w, 0, h)
    add_udim2(el, "Position", 0, xo, 0, yo)
    add_vector2(el, "AnchorPoint", 0, 0)
    add_color(el, "BackgroundColor3", color)
    add_float(el, "BackgroundTransparency", tr)
    add_int(el, "BorderSizePixel", 1)
    add_color(el, "BorderColor3", (96, 110, 92))
    add_bool(el, "Visible", visible)
    add_int(el, "ZIndex", zindex)
    return el


def label(parent, name, text, xo, yo, w, h, size=14, color=(222, 228, 214), bold=False):
    el = item(parent, "TextLabel", name)
    add_udim2(el, "Size", 0, w, 0, h)
    add_udim2(el, "Position", 0, xo, 0, yo)
    add_float(el, "BackgroundTransparency", 1)
    add_str(el, "Text", text)
    add_color(el, "TextColor3", color)
    add_int(el, "TextSize", size)
    add_bool(el, "TextWrapped", True)
    add_token(el, "TextXAlignment", 0)
    add_token(el, "Font", 19 if bold else 18)
    return el


def button(parent, name, text, xo, yo, w, h):
    el = item(parent, "TextButton", name)
    add_udim2(el, "Size", 0, w, 0, h)
    add_udim2(el, "Position", 0, xo, 0, yo)
    add_color(el, "BackgroundColor3", (34, 41, 36))
    add_int(el, "BorderSizePixel", 1)
    add_color(el, "BorderColor3", (96, 110, 92))
    add_color(el, "TextColor3", (222, 228, 214))
    add_str(el, "Text", text)
    add_int(el, "TextSize", 14)
    add_bool(el, "AutoButtonColor", True)
    add_token(el, "Font", 19)
    return el


def panel_ui(parent, name, title, xo, yo, w, h):
    panel = frame(parent, name, xo, yo, w, h, visible=False, zindex=5)
    header = frame(panel, "Header", 0, 0, w, 26, color=(96, 110, 92), zindex=1)
    label(header, "Title", title, 8, 0, w - 70, 26, size=15, color=(28, 34, 30), bold=True)
    button(header, "Close", "X", w - 32, 3, 24, 20)
    frame(panel, "Body", 8, 32, w - 16, h - 40, tr=1.0)
    return panel


def read(path: str) -> str:
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def lua_files(folder_path: str):
    if not os.path.isdir(folder_path):
        return []
    return sorted(f for f in os.listdir(folder_path) if f.endswith(".lua"))


def module_tree(parent, folder_path):
    for fname in lua_files(folder_path):
        el = item(parent, "ModuleScript", fname[:-4])
        add_source(el, read(os.path.join(folder_path, fname)))


def server_script_tree(parent, folder_path):
    for fname in lua_files(folder_path):
        if not fname.endswith(".server.lua"):
            continue
        el = item(parent, "Script", fname[: -len(".server.lua")])
        add_bool(el, "Disabled", False)
        add_source(el, read(os.path.join(folder_path, fname)))


def client_tree(parent, folder_path):
    for fname in lua_files(folder_path):
        path = os.path.join(folder_path, fname)
        if fname.endswith(".client.lua"):
            el = item(parent, "LocalScript", fname[: -len(".client.lua")])
            add_bool(el, "Disabled", False)
            add_source(el, read(path))
        else:
            el = item(parent, "ModuleScript", fname[:-4])
            add_source(el, read(path))


CLIENT_EVENTS = [
    "GetState", "TerritorySelected", "BuildRequest", "RecruitRequest", "TrainRequest",
    "ArmyOrder", "SelectProposal", "DiplomacyRequest", "SendResources",
    "SendReinforcements", "AdvisorRequest", "CancelOrder", "ToggleMap", "RequestFocusTerritory",
]
SERVER_EVENTS = ["StateUpdate", "LogEvent", "AdvisorResponse", "ForecastResponse"]


def build():
    roblox = ET.Element("roblox", {
        "xmlns:xmime": "http://www.w3.org/2005/05/xmlmime",
        "xmlns:xsi": "http://www.w3.org/2001/XMLSchema-instance",
        "xsi:noNamespaceSchemaLocation": "http://www.roblox.com/roblox.xsd",
        "version": "4",
    })
    ET.SubElement(roblox, "External").text = "null"
    ET.SubElement(roblox, "External").text = "nil"
    ET.SubElement(roblox, "Meta", {"name": "ExplicitAutoJoints"}).text = "true"

    # -------------------------------------------------- Workspace
    ws = item(roblox, "Workspace", "Workspace")
    world = folder(ws, "World")
    for name in ("Continents", "Territories", "Infrastructure", "Roads", "Decor"):
        folder(world, name)
    folder(ws, "Units")
    folder(ws, "Effects")
    folder(ws, "CameraRig")

    spawn = item(ws, "SpawnLocation", "BaseSpawn")
    add_bool(spawn, "Anchored", True)
    add_bool(spawn, "CanCollide", True)
    add_bool(spawn, "Neutral", True)
    add_bool(spawn, "Enabled", True)
    add_vector3(spawn, "size", 8, 1, 8)
    add_cframe(spawn, "CFrame", 0, 2, 0)
    add_color(spawn, "Color", (110, 130, 100))

    item(ws, "Terrain", "Terrain")

    # -------------------------------------------------- Lighting
    light = item(roblox, "Lighting", "Lighting")
    add_float(light, "Brightness", 2.0)
    add_float(light, "ClockTime", 14.0)
    add_bool(light, "GlobalShadows", True)
    add_color(light, "Ambient", (70, 78, 70))
    add_color(light, "OutdoorAmbient", (105, 115, 105))
    add_color(light, "FogColor", (150, 160, 155))
    add_float(light, "FogEnd", 1400.0)
    add_float(light, "FogStart", 500.0)

    atmo = item(light, "Atmosphere", "Atmosphere")
    add_float(atmo, "Density", 0.28)
    add_float(atmo, "Offset", 0.1)
    add_float(atmo, "Glare", 0.1)
    add_float(atmo, "Haze", 1.2)
    add_color(atmo, "Color", (190, 200, 195))
    add_color(atmo, "Decay", (120, 130, 120))

    clouds = item(light, "Clouds", "Clouds")
    add_float(clouds, "Cover", 0.4)
    add_float(clouds, "Density", 0.5)
    add_color(clouds, "Color", (235, 240, 240))
    add_bool(clouds, "Enabled", True)

    sky = item(light, "Sky", "Sky")
    for tex in ("SkyboxBk", "SkyboxDn", "SkyboxFt", "SkyboxLf", "SkyboxRt", "SkyboxUp"):
        add_content_null(sky, tex)
    add_bool(sky, "CelestialBodiesShown", True)
    add_int(sky, "StarCount", 1500)

    # -------------------------------------------------- ReplicatedStorage
    rs = item(roblox, "ReplicatedStorage", "ReplicatedStorage")
    shared = folder(rs, "Shared")
    module_tree(shared, os.path.join(SRC, "ReplicatedStorage", "Shared"))
    folder(rs, "Packages")

    remotes = folder(rs, "Remotes")
    for name in CLIENT_EVENTS + SERVER_EVENTS:
        item(remotes, "RemoteEvent", name)

    # -------------------------------------------------- ServerScriptService
    sss = item(roblox, "ServerScriptService", "ServerScriptService")
    mods = folder(sss, "ServerModules")
    module_tree(mods, os.path.join(SRC, "ServerScriptService", "ServerModules"))
    scripts = folder(sss, "ServerScripts")
    server_script_tree(scripts, os.path.join(SRC, "ServerScriptService", "ServerScripts"))

    # -------------------------------------------------- ServerStorage
    store = item(roblox, "ServerStorage", "ServerStorage")
    folder(folder(store, "Maps"), "WorldMap")
    assets = folder(store, "Assets")
    folder(assets, "GeneratedModels")
    folder(assets, "UIAssets")

    # -------------------------------------------------- StarterGui
    sg = item(roblox, "StarterGui", "StarterGui")
    add_bool(sg, "ShowDevelopmentGui", True)
    ui = item(sg, "ScreenGui", "WorldFrontsUI")
    add_bool(ui, "Enabled", True)
    add_bool(ui, "ResetOnSpawn", False)
    add_bool(ui, "IgnoreGuiInset", True)
    add_int(ui, "DisplayOrder", 10)
    add_token(ui, "ZIndexBehavior", 1)

    # Статический каркас HUD (клиент переиспользует эти контейнеры)
    frame(ui, "TopBar", 0, 0, 900, 56, color=(28, 34, 30))
    frame(ui, "TabBar", 10, 66, 96, 250, color=(28, 34, 30))
    frame(ui, "HintBar", 112, 700, 520, 24, color=(28, 34, 30))

    panel_ui(ui, "Panel_map", "WORLD MAP — 2006", 112, 66, 420, 400)
    panel_ui(ui, "Panel_territory", "TERRITORY", 430, 66, 470, 430)
    panel_ui(ui, "Panel_army", "ARMY", 112, 66, 440, 420)
    panel_ui(ui, "Panel_build", "CONSTRUCTION", 112, 66, 440, 420)
    panel_ui(ui, "Panel_diplo", "DIPLOMACY", 112, 66, 470, 440)
    panel_ui(ui, "Panel_proposals", "STATE PROPOSALS", 112, 66, 470, 430)
    panel_ui(ui, "Panel_advisor", "AI ADVISOR", 112, 66, 470, 430)
    panel_ui(ui, "Panel_log", "EVENT LOG", 235, 440, 470, 400)

    menu = frame(ui, "MainMenu", 230, 120, 460, 240, color=(28, 34, 30), visible=False)
    label(menu, "Title", "World Fronts: 2006", 10, 12, 440, 30, size=22,
          color=(150, 170, 120), bold=True)
    label(menu, "Text", "Кампания готовится...", 12, 48, 436, 130, size=14)
    button(menu, "Dismiss", "В БОЙ", 150, 190, 160, 30)

    # -------------------------------------------------- StarterPlayer
    sp = item(roblox, "StarterPlayer", "StarterPlayer")
    add_float(sp, "CameraMaxZoomDistance", 800.0)
    add_float(sp, "CameraMinZoomDistance", 8.0)
    add_bool(sp, "EnableMouseLockOption", False)
    sps = item(sp, "StarterPlayerScripts", "StarterPlayerScripts")
    client_tree(sps, os.path.join(SRC, "StarterPlayer", "StarterPlayerScripts"))
    item(sp, "StarterCharacterScripts", "StarterCharacterScripts")

    # -------------------------------------------------- Players / SoundService
    players = item(roblox, "Players", "Players")
    add_int(players, "MaxPlayers", 8)
    add_int(players, "PreferredPlayers", 4)
    add_bool(players, "CharacterAutoLoads", True)

    sound = item(roblox, "SoundService", "SoundService")
    add_bool(sound, "RespectFilteringEnabled", True)

    # -------------------------------------------------- запись
    os.makedirs(OUT_DIR, exist_ok=True)
    tree = ET.ElementTree(roblox)
    ET.indent(tree, space="  ")
    with open(OUT_FILE, "wb") as f:
        f.write(b'<?xml version="1.0" encoding="utf-8"?>\n')
        tree.write(f, encoding="utf-8", xml_declaration=False)
    print("written %s (%d bytes)" % (OUT_FILE, os.path.getsize(OUT_FILE)))


if __name__ == "__main__":
    build()
