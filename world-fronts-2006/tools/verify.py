#!/usr/bin/env python3
"""Проверка структуры .rbxlx: сервисы, скрипты, RemoteEvents, UI, совпадение с Source/.

Вспомогательный инструмент сборки (не часть игры).
Запуск: python3 tools/verify.py
"""
from __future__ import annotations

import os
import re
import sys
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RBXLX = os.path.join(ROOT, "deliverables", "WorldFronts2006.rbxlx")
SRC = os.path.join(ROOT, "Source")

REQUIRED_SERVICES = [
    "Workspace", "ReplicatedStorage", "ServerScriptService", "ServerStorage",
    "StarterGui", "StarterPlayer", "Lighting",
]
REQUIRED_SERVER_MODULES = [
    "DataService", "SaveService", "MigrationService", "MapService", "TerritoryService",
    "EconomyService", "BuildingService", "ArmyService", "CombatService", "WarService",
    "ProposalService", "AdvisorService", "AllianceService", "DiplomacyService",
    "AIService", "EventService", "WorldService", "RemoteService", "StateService",
    "InternalChecks",
]
REQUIRED_SERVER_SCRIPTS = [
    "Main", "PlayerLifecycle", "EconomyHeartbeat", "AIHeartbeat", "CombatHeartbeat",
    "SaveHeartbeat", "TestCommands",
]
REQUIRED_CLIENT = [
    "ClientBootstrap", "CameraController", "SelectionController", "UIController",
    "MapController", "ArmyController", "ProposalController", "AdvisorController",
    "DiplomacyController", "StateStore", "UIBuilder", "RtsCamera",
]
REQUIRED_SHARED = ["Config", "Enums", "Types", "Utilities", "Formatters", "Remotes"]
CLIENT_EVENTS = [
    "GetState", "TerritorySelected", "BuildRequest", "RecruitRequest", "TrainRequest",
    "ArmyOrder", "SelectProposal", "DiplomacyRequest", "SendResources",
    "SendReinforcements", "AdvisorRequest", "CancelOrder", "ToggleMap", "RequestFocusTerritory",
]
SERVER_EVENTS = ["StateUpdate", "LogEvent", "AdvisorResponse", "ForecastResponse"]
REQUIRED_UI = [
    "TopBar", "TabBar", "HintBar",
    "Panel_map", "Panel_territory", "Panel_army", "Panel_build", "Panel_diplo",
    "Panel_proposals", "Panel_advisor", "Panel_log", "MainMenu",
]

errors: list[str] = []
notes: list[str] = []


def name_of(item):
    p = item.find('Properties/string[@name="Name"]')
    return p.text if p is not None else "?"


def source_of(item):
    p = item.find('Properties/ProtectedString[@name="Source"]')
    return p.text if p is not None else ""


def children(item):
    return item.findall("Item")


def find_child(item, name):
    for c in children(item):
        if name_of(c) == name:
            return c
    return None


def collect(item, cls):
    out = []
    for c in children(item):
        if c.get("class") == cls:
            out.append(c)
        out.extend(collect(c, cls))
    return out


def main() -> int:
    if not os.path.exists(RBXLX):
        print("FAIL: %s not found" % RBXLX)
        return 1
    if os.path.getsize(RBXLX) < 10000:
        errors.append("rbxlx too small")

    tree = ET.parse(RBXLX)
    root = tree.getroot()
    if root.tag != "roblox":
        errors.append("root tag is %s" % root.tag)

    services = {name_of(item): item for item in children(root)}
    for svc in REQUIRED_SERVICES:
        if svc not in services:
            errors.append("missing service: " + svc)

    # ReplicatedStorage.Shared
    rs = services.get("ReplicatedStorage")
    if rs is not None:
        shared = find_child(rs, "Shared")
        if shared is None:
            errors.append("missing ReplicatedStorage.Shared")
        else:
            names = [name_of(c) for c in children(shared)]
            for req in REQUIRED_SHARED:
                if req not in names:
                    errors.append("missing Shared module: " + req)
            for c in children(shared):
                if not source_of(c).strip():
                    errors.append("empty source: Shared/" + name_of(c))
        remotes = find_child(rs, "Remotes")
        if remotes is None:
            errors.append("missing ReplicatedStorage.Remotes")
        else:
            ev_names = [name_of(c) for c in children(remotes) if c.get("class") == "RemoteEvent"]
            for ev in CLIENT_EVENTS + SERVER_EVENTS:
                if ev not in ev_names:
                    errors.append("missing RemoteEvent: " + ev)
            notes.append("RemoteEvents: %d (client %d + server %d)" %
                         (len(ev_names), len(CLIENT_EVENTS), len(SERVER_EVENTS)))

    # ServerScriptService
    sss = services.get("ServerScriptService")
    if sss is not None:
        mods = find_child(sss, "ServerModules")
        scripts = find_child(sss, "ServerScripts")
        if mods is None:
            errors.append("missing ServerModules folder")
        else:
            names = [name_of(c) for c in children(mods)]
            for req in REQUIRED_SERVER_MODULES:
                if req not in names:
                    errors.append("missing server module: " + req)
            for c in children(mods):
                if not source_of(c).strip():
                    errors.append("empty source: ServerModules/" + name_of(c))
            notes.append("ServerModules: %d" % len(names))
        if scripts is None:
            errors.append("missing ServerScripts folder")
        else:
            names = [name_of(c) for c in children(scripts)]
            for req in REQUIRED_SERVER_SCRIPTS:
                if req not in names:
                    errors.append("missing server script: " + req)
            for c in children(scripts):
                if c.get("class") != "Script":
                    errors.append("ServerScripts/%s is not a Script" % name_of(c))
                if not source_of(c).strip():
                    errors.append("empty source: ServerScripts/" + name_of(c))
            notes.append("ServerScripts: %d Script instances" % len(names))

    # StarterPlayer
    sp = services.get("StarterPlayer")
    if sp is not None:
        sps = find_child(sp, "StarterPlayerScripts")
        if sps is None:
            errors.append("missing StarterPlayerScripts")
        else:
            names = [name_of(c) for c in children(sps)]
            for req in REQUIRED_CLIENT:
                if req not in names:
                    errors.append("missing client script/module: " + req)
            for c in children(sps):
                if not source_of(c).strip():
                    errors.append("empty source: StarterPlayerScripts/" + name_of(c))
            notes.append("StarterPlayerScripts: %d instances" % len(names))
        if find_child(sp, "StarterCharacterScripts") is None:
            errors.append("missing StarterCharacterScripts")

    # StarterGui
    sg = services.get("StarterGui")
    if sg is not None:
        ui = None
        for c in children(sg):
            if c.get("class") == "ScreenGui":
                ui = c
                break
        if ui is None:
            errors.append("missing ScreenGui WorldFrontsUI")
        else:
            names = [name_of(c) for c in children(ui)]
            for req in REQUIRED_UI:
                if req not in names:
                    errors.append("missing UI panel: " + req)
                elif req.startswith("Panel_"):
                    panel = find_child(ui, req)
                    if find_child(panel, "Header") is None:
                        errors.append("UI panel %s has no Header" % req)
                    if find_child(panel, "Body") is None:
                        errors.append("UI panel %s has no Body" % req)
            notes.append("StarterGui: ScreenGui with %d children" % len(names))

    # Workspace
    ws = services.get("Workspace")
    if ws is not None:
        world = find_child(ws, "World")
        if world is None:
            errors.append("missing Workspace.World")
        else:
            for req in ("Continents", "Territories", "Infrastructure", "Roads", "Decor"):
                if find_child(world, req) is None:
                    errors.append("missing Workspace.World." + req)
        for req in ("Units", "Effects"):
            if find_child(ws, req) is None:
                errors.append("missing Workspace." + req)

    # Все .lua из Source попали в rbxlx
    lua_total = 0
    for base, _dirs, files in os.walk(SRC):
        for f in files:
            if f.endswith(".lua"):
                lua_total += 1
    xml_scripts = collect(root, "Script") + collect(root, "LocalScript") + collect(root, "ModuleScript")
    notes.append("Source .lua files: %d; XML script instances: %d" % (lua_total, len(xml_scripts)))
    if lua_total != len(xml_scripts):
        errors.append("script count mismatch: Source=%d XML=%d" % (lua_total, len(xml_scripts)))

    # RemoteEvent имена в Luau-коде, которых нет в Remotes.lua
    remotes_lua = os.path.join(SRC, "ReplicatedStorage", "Shared", "Remotes.lua")
    known = set()
    with open(remotes_lua, encoding="utf-8") as f:
        for m in re.finditer(r'"([A-Za-z]+)"', f.read()):
            known.add(m.group(1))
    used = set()
    for base, _dirs, files in os.walk(SRC):
        for f in files:
            if not f.endswith(".lua"):
                continue
            path = os.path.join(base, f)
            with open(path, encoding="utf-8") as fh:
                text = fh.read()
            for m in re.finditer(r'getRemote\("([A-Za-z]+)"\)', text):
                used.add(m.group(1))
            for m in re.finditer(r'WaitForChild\("([A-Za-z]+)", \d+\)', text):
                candidate = m.group(1)
                if candidate in known:
                    used.add(candidate)
    unknown = sorted(used - known)
    if unknown:
        errors.append("RemoteEvent names not in Remotes.lua: " + ", ".join(unknown))
    notes.append("RemoteEvent names used in code: %d" % len(used))

    print("== verify.rbxlx ==")
    for n in notes:
        print("  · " + n)
    if errors:
        print("\nERRORS (%d):" % len(errors))
        for e in errors:
            print("  ✗ " + e)
        return 1
    print("\nOK: structure valid, no errors")
    return 0


if __name__ == "__main__":
    sys.exit(main())
