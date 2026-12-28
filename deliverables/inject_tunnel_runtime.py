#!/usr/bin/env python3
"""Inject the reviewed Tunnel Rats runtime into a Luau scene JSON export.

The scene JSON is an intermediate build input, not a Roblox deliverable. Existing
instance IDs and references are preserved. Runtime nodes are upserted so rerunning
this script never leaves an older copy of a ModuleScript in the place.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path


REMOTES = {
    "TunnelRatsSettingsGet": "RemoteFunction",
    "TunnelRatsSettingsSave": "RemoteEvent",
    "TunnelRatsSettingsChanged": "RemoteEvent",
    "TunnelRatsRoleRequest": "RemoteEvent",
    "TunnelRatsReadyRequest": "RemoteEvent",
    "TunnelRatsModeRequest": "RemoteEvent",
    "TunnelRatsReturnRequest": "RemoteEvent",
    "TunnelRatsLobbyUpdated": "RemoteEvent",
    "TunnelRatsLobbyGet": "RemoteFunction",
    "TunnelRatsGameEvent": "RemoteEvent",
    "TunnelRatsShoot": "RemoteEvent",
    "TunnelRatsEquip": "RemoteEvent",
    "TunnelRatsUnequip": "RemoteEvent",
    "TunnelRatsBadgeRequest": "RemoteEvent",
    "TunnelRatsHealRequest": "RemoteEvent",
    # Public contracts used by the supplied template and the completed runtime.
    "CrouchState": "RemoteEvent",
    "ToggleFlashlight": "RemoteEvent",
    "PlaceWallMark": "RemoteEvent",
    "OxygenUpdate": "RemoteEvent",
    "RequestTeamInventory": "RemoteFunction",
}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scene", type=Path, required=True)
    parser.add_argument("--runtime", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    scene = json.loads(args.scene.read_text(encoding="utf-8"))
    services = scene.setdefault("services", {})

    def max_id(node: dict) -> int:
        return max([int(node.get("id", 0))] + [max_id(child) for child in node.get("ch", [])])

    next_id = max((max_id(service) for service in services.values()), default=0) + 1

    def make(name: str, class_name: str, source: Path | None = None, **kwargs) -> dict:
        nonlocal next_id
        node = {"id": next_id, "n": name, "c": class_name, "ch": []}
        next_id += 1
        if source is not None:
            node["p"] = {"Source": source.read_text(encoding="utf-8")}
            node["a"] = {"TunnelRatsRuntime": True}
        node.update(kwargs)
        return node

    def service(name: str) -> dict:
        if name not in services:
            services[name] = make(name, name)
        return services[name]

    def upsert(parent: dict, name: str, class_name: str, source: Path | None = None, **kwargs) -> dict:
        children = parent.setdefault("ch", [])
        existing = next((child for child in children if child.get("n") == name), None)
        if existing is None:
            node = make(name, class_name, source, **kwargs)
            children.append(node)
            return node
        # Keep the original referent/id and any authored metadata, but replace
        # stale runtime source and class information on every build.
        existing["c"] = class_name
        if source is not None:
            existing.setdefault("p", {})["Source"] = source.read_text(encoding="utf-8")
            existing.setdefault("a", {})["TunnelRatsRuntime"] = True
        for key, value in kwargs.items():
            if key == "a":
                existing.setdefault("a", {}).update(value)
            else:
                existing[key] = value
        return existing

    replicated = service("ReplicatedStorage")
    for module_name, filename in (
        ("TunnelRatsShared", "Shared.lua"),
        ("TunnelRatsCharacter", "Character.lua"),
        ("TunnelRatsClientUI", "ClientUI.lua"),
    ):
        upsert(replicated, module_name, "ModuleScript", args.runtime / filename)

    remotes = next((child for child in replicated.get("ch", []) if child.get("n") == "Remotes" and child.get("c") == "Folder"), None)
    if remotes is None:
        remotes = make("Remotes", "Folder")
        replicated.setdefault("ch", []).append(remotes)
    for remote_name, class_name in REMOTES.items():
        upsert(remotes, remote_name, class_name)

    server_storage = service("ServerStorage")
    upsert(server_storage, "TunnelRatsGameplay", "ModuleScript", args.runtime / "Gameplay.lua")
    upsert(
        server_storage,
        "TunnelRatsRuntimeManifest",
        "Configuration",
        a={
            "Version": "1.3.0",
            "Stage": "AuthoritativeMovementCrawlCoopAndFiveEndings",
            "SourceArchive": "roblox-tunnel-horror-template.zip",
            "Languages": "en,ru,es,fr,de,pt",
            "SectorCount": 3,
            "TrapCount": 8,
            "AuthoredTrapCount": 6,
            "TrapGeneration": "Six authored models plus two procedural clones",
            "ScareCount": 5,
            "EndingCount": 5,
            "AudioFallback": "Empty template sounds use captions unless a verified Roblox Tool equip/activate override is available.",
            "ToolAudioAssets": "Official Create player tools tutorial: Equip=282906960; Activate=130113322",
            "AnimationFallback": "R6 Motor6D prone pose; empty Animation IDs are not played.",
        },
    )

    server_service = service("ServerScriptService")
    upsert(server_service, "TunnelRatsServer", "Script", args.runtime / "Server.lua")

    starter_player = service("StarterPlayer")
    # The supplied runtime uses an R6 rig (Head/Torso/limbs and Motor6D pose
    # fallbacks).  The mock scene omitted StarterPlayer entirely, so without
    # these saved defaults Studio falls back to its R15 avatar default.
    starter_player.setdefault("p", {}).update({
        "GameSettingsAvatar": "enum:GameAvatarType.R6",
        "LoadCharacterAppearance": True,
        "CreateDefaultPlayerModule": True,
        "CameraMode": "enum:CameraMode.Classic",
        "DevComputerCameraMovementMode": "enum:DevComputerCameraMovementMode.Classic",
        "EnableMouseLockOption": False,
    })
    starter_scripts = next((child for child in starter_player.setdefault("ch", []) if child.get("n") == "StarterPlayerScripts"), None)
    if starter_scripts is None:
        starter_scripts = make("StarterPlayerScripts", "StarterPlayerScripts")
        starter_player["ch"].append(starter_scripts)
    upsert(starter_scripts, "TunnelRatsClient", "LocalScript", args.runtime / "Client.lua")
    # Keep the standard character-script injection point present.  It is empty
    # intentionally: the custom avatar is loaded by Roblox, not replaced by a
    # second, incomplete rig.
    if not any(child.get("n") == "StarterCharacterScripts" for child in starter_player["ch"]):
        starter_player["ch"].append(make("StarterCharacterScripts", "StarterCharacterScripts"))

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(scene, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {args.output} with runtime scripts and {len(REMOTES)} remotes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
