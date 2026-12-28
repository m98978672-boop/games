#!/usr/bin/env python3
"""Inject the reviewed Tunnel Rats runtime into a Luau scene JSON export.

The scene JSON is an intermediate build input, not a Roblox deliverable. Existing
instance IDs and references are preserved. Runtime nodes are upserted so rerunning
this script never leaves an older copy of a ModuleScript in the place.
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


def audio_config_projections(config_path: Path) -> dict[str, tuple[str, str]]:
    """Read the single Luau audio table without maintaining a second ID list.

    The returned mapping is sound name -> (asset id, catalog URL).  The Luau
    module remains authoritative at runtime; this projection only prevents an
    exported place from retaining empty placeholder assets.
    """
    source = config_path.read_text(encoding="utf-8")
    assets: dict[str, tuple[str, str]] = {}
    asset_rows = re.findall(r"(?m)^\s*([A-Za-z][A-Za-z0-9]*)\s*=\s*\{([^\n]*)\},?\s*$", source)
    for key, row in asset_rows:
        asset_id = re.search(r"\bId\s*=\s*(\d+)", row)
        url = re.search(r'\bUrl\s*=\s*"([^"]+)"', row)
        if asset_id and url:
            assets[key] = (asset_id.group(1), url.group(1))
    if "Sounds = {" not in source:
        raise ValueError(f"AudioConfig has no Sounds table: {config_path}")
    sound_source = source.split("Sounds = {", 1)[1]
    projections: dict[str, tuple[str, str]] = {}
    for sound_name, asset_key in re.findall(
        r"(?m)^\s*([A-Za-z][A-Za-z0-9_]*)\s*=\s*\"([A-Za-z][A-Za-z0-9]*)\"",
        sound_source,
    ):
        if asset_key in assets:
            projections[sound_name] = assets[asset_key]
    return projections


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

    # Normalize the authored equipment, not just clones made by the server.
    # Handles were the remaining collidable parts in the supplied templates.
    base_part_classes = {
        "Part", "SpawnLocation", "Seat", "VehicleSeat", "WedgePart",
        "CornerWedgePart", "TrussPart", "MeshPart", "UnionOperation",
    }

    def descendants(node: dict):
        for child in node.get("ch", []):
            yield child
            yield from descendants(child)

    assets = next((child for child in replicated.get("ch", []) if child.get("n") == "Assets"), None)
    tools = assets and next((child for child in assets.get("ch", []) if child.get("n") == "Tools"), None)
    if tools is not None:
        for tool in tools.get("ch", []):
            if tool.get("c") != "Tool":
                continue
            tool.setdefault("p", {}).update({"RequiresHandle": True, "CanBeDropped": False})
            for descendant in descendants(tool):
                if descendant.get("c") in base_part_classes:
                    descendant.setdefault("p", {}).update({
                        "Anchored": False,
                        "CanCollide": False,
                        "CanTouch": False,
                        "CanQuery": False,
                        "Massless": True,
                    })

    # Keep one authored reticle in its own ScreenGui. HorrorHUD is disabled in
    # Lobby, so the first-person dot must not be a descendant of that GUI.
    starter_gui = services.get("StarterGui")
    if starter_gui is not None:
        def direct_child(parent: dict, name: str) -> dict | None:
            return next(
                (child for child in parent.get("ch", []) if child.get("n") == name),
                None,
            )

        def detach_node(parent: dict, target: dict) -> bool:
            for child in list(parent.get("ch", [])):
                if child is target:
                    parent["ch"].remove(child)
                    return True
                if detach_node(child, target):
                    return True
            return False

        reticle = direct_child(starter_gui, "TunnelRatsReticle")
        if reticle is None:
            reticle = make("TunnelRatsReticle", "ScreenGui")
            starter_gui.setdefault("ch", []).append(reticle)
        else:
            reticle["c"] = "ScreenGui"
        reticle.setdefault("p", {}).update({
            "Enabled": True,
            "ResetOnSpawn": False,
            "IgnoreGuiInset": True,
            "DisplayOrder": 20,
            "ZIndexBehavior": "enum:ZIndexBehavior.Sibling",
        })

        crosshair = direct_child(reticle, "Crosshair")
        hud = next(
            (node for node in descendants(starter_gui) if node.get("n") == "HorrorHUD"),
            None,
        )
        legacy = hud and next(
            (node for node in descendants(hud) if node.get("n") == "Crosshair"),
            None,
        )
        if crosshair is None and legacy is not None and legacy.get("c") == "Frame":
            # Preserve the authored Frame, UICorner, UIStroke, and their IDs.
            if detach_node(starter_gui, legacy):
                crosshair = legacy
        if crosshair is not None and crosshair.get("c") != "Frame":
            detach_node(starter_gui, crosshair)
            crosshair = None
        if crosshair is None:
            crosshair = make("Crosshair", "Frame")
        if crosshair not in reticle.get("ch", []):
            reticle.setdefault("ch", []).append(crosshair)

        # Remove only duplicate reticle nodes in the two owned locations. Do
        # not prune unrelated GUI elements that happen to share a name.
        for root in (reticle, hud):
            if root is None:
                continue
            for node in list(descendants(root)):
                if node is not crosshair and node.get("n") == "Crosshair":
                    detach_node(root, node)

        crosshair.setdefault("p", {}).update({
            "AnchorPoint": [0.5, 0.5],
            "Position": [0.5, 0, 0.5, 0],
            "Size": [0, 6, 0, 6],
            "BackgroundColor3": [255, 255, 255],
            "BackgroundTransparency": 0,
            "Active": False,
            "Visible": True,
            "ZIndex": 10,
        })
        corner = direct_child(crosshair, "UICorner")
        if corner is None or corner.get("c") != "UICorner":
            if corner is not None:
                detach_node(crosshair, corner)
            corner = make("UICorner", "UICorner", p={"CornerRadius": [0, 3]})
            crosshair.setdefault("ch", []).append(corner)
        else:
            corner.setdefault("p", {})["CornerRadius"] = [0, 3]
        stroke = direct_child(crosshair, "UIStroke")
        if stroke is None or stroke.get("c") != "UIStroke":
            if stroke is not None:
                detach_node(crosshair, stroke)
            stroke = make("UIStroke", "UIStroke", p={
                "Color": [0, 0, 0],
                "Thickness": 2,
                "Transparency": 0,
                "ApplyStrokeMode": "enum:ApplyStrokeMode.Border",
            })
            crosshair.setdefault("ch", []).append(stroke)
        else:
            stroke.setdefault("p", {}).update({
                "Color": [0, 0, 0],
                "Thickness": 2,
                "Transparency": 0,
                "ApplyStrokeMode": "enum:ApplyStrokeMode.Border",
            })

    # Keep the original generated GameConfig, but make the reviewed movement
    # values explicit in the scene that is actually serialized into the place.
    # This avoids a runtime fallback changing while the authored module still
    # says CrawlSpeed=5.
    game_config = next(
        (child for child in replicated.get("ch", []) if child.get("n") == "GameConfig"),
        None,
    )
    if game_config is not None:
        source = game_config.setdefault("p", {}).get("Source", "")
        # Remove our previous injected block before adding the current one.  This
        # makes repeated injector runs update values instead of preserving a
        # stale override merely because the key is already present.
        reviewed_marker = "-- Reviewed first-person crawl constants (injected runtime build)."
        source = re.sub(
            r"\n" + re.escape(reviewed_marker) + r".*?(?=\nreturn GameConfig\n)",
            "",
            source,
            flags=re.DOTALL,
        )
        source = re.sub(r"(CrawlSpeed\s*=\s*)5\b", r"\g<1>6", source, count=1)
        source = re.sub(
            r"(CrawlCameraOffsetY\s*=\s*)-?(?:\d+(?:\.\d*)?|\.\d+)",
            r"\g<1>-1.375",
            source,
            count=1,
        )
        movement_overrides = (
            "\n" + reviewed_marker + "\n"
            "GameConfig.Movement.CrawlCameraOffsetY = -1.375\n"
            "GameConfig.Movement.CrawlCameraOffsetZ = -0.5\n"
            "GameConfig.Movement.CrawlCollisionHeight = 0.75\n"
            "GameConfig.Movement.CrawlCollisionLength = 3.2\n"
            "GameConfig.Movement.StandClearanceHeight = 4.5\n"
        )
        source = source.replace("\nreturn GameConfig\n", movement_overrides + "\nreturn GameConfig\n", 1)
        game_config.setdefault("p", {})["Source"] = source

    # Closed Modal buttons must not release the first-person pointer.  Start
    # with every authored button non-modal; Client.lua enables Modal only for
    # visible lobby/menu/ending buttons and disables it again when closed.
    # SurfaceGui also needs Active=true before its buttons can receive clicks.
    interactive_gui_classes = {"TextButton", "ImageButton", "TextBox", "ScrollingFrame"}
    button_classes = {"TextButton", "ImageButton"}

    def prepare_gui(node: dict) -> None:
        if node.get("c") in button_classes:
            node.setdefault("p", {}).update({"Modal": False, "Active": True})
        if node.get("c") == "SurfaceGui" and any(
            child.get("c") in interactive_gui_classes
            for child in descendants(node)
        ):
            node.setdefault("p", {})["Active"] = True
        for child in node.get("ch", []):
            prepare_gui(child)

    for service_node in services.values():
        prepare_gui(service_node)

    # Roblox only delivers button input to SurfaceGuis parented to PlayerGui
    # (normally via StarterGui).  Keep the visual adornee on the authored part,
    # but move the interactive container into StarterGui.  Adornee references
    # use the scene exporter's @id format and remain valid in the RBXLX writer.
    def relocate_interactive_surface_guis() -> None:
        workspace = services.get("Workspace")
        if workspace is None:
            return
        starter_gui = service("StarterGui")
        nodes_by_id: dict[str, dict] = {}

        def index_nodes(node: dict) -> None:
            if node.get("id") is not None:
                nodes_by_id[str(node["id"])] = node
            for child in node.get("ch", []):
                index_nodes(child)

        for service_node in services.values():
            index_nodes(service_node)

        def relocate(parent: dict) -> None:
            for child in list(parent.get("ch", [])):
                interactive = child.get("c") == "SurfaceGui" and any(
                    descendant.get("c") in interactive_gui_classes
                    for descendant in descendants(child)
                )
                if interactive:
                    props = child.setdefault("p", {})
                    adornee = props.get("Adornee")
                    if (not adornee or adornee == "@null") and parent.get("c") in base_part_classes \
                            and parent.get("id") is not None:
                        adornee = "@" + str(parent["id"])
                        props["Adornee"] = adornee
                    if adornee and adornee != "@null":
                        # It is now a direct StarterGui child; retain one clone
                        # across character respawns like the authored HUDs.
                        props["ResetOnSpawn"] = False
                        target = nodes_by_id.get(str(adornee).removeprefix("@"))
                        if target is not None:
                            # SurfaceGui input also requires a queryable adornee.
                            target.setdefault("p", {})["CanQuery"] = True
                        parent["ch"].remove(child)
                        starter_gui.setdefault("ch", []).append(child)
                        continue
                relocate(child)

        relocate(workspace)
        # Also normalize containers relocated by an earlier injector run.
        for node in descendants(starter_gui):
            if node.get("c") != "SurfaceGui" or not node.get("p", {}).get("Adornee"):
                continue
            if not any(child.get("c") in interactive_gui_classes for child in descendants(node)):
                continue
            node.setdefault("p", {})["ResetOnSpawn"] = False
            target = nodes_by_id.get(str(node["p"]["Adornee"]).removeprefix("@"))
            if target is not None:
                target.setdefault("p", {})["CanQuery"] = True

    relocate_interactive_surface_guis()

    # Project the module's own mappings into authored Sound placeholders.  This
    # is a serialization convenience, not another audio configuration: the
    # Luau module remains the sole source of IDs and catalog URLs.
    projections = audio_config_projections(args.runtime / "AudioConfig.lua")
    configured_sound_count = 0
    missing_sound_names: set[str] = set()

    def apply_audio_projection(node: dict) -> None:
        nonlocal configured_sound_count
        if node.get("c") == "Sound":
            sound_name = str(node.get("n", ""))
            projection = projections.get(sound_name)
            if projection is None:
                missing_sound_names.add(sound_name)
            else:
                asset_id, catalog_url = projection
                node.setdefault("p", {})["SoundId"] = f"rbxassetid://{asset_id}"
                attributes = node.setdefault("a", {})
                attributes["Placeholder"] = False
                attributes["TunnelRatsAudioConfigured"] = True
                attributes["TunnelRatsAudioSource"] = catalog_url
                configured_sound_count += 1
        for child in node.get("ch", []):
            apply_audio_projection(child)

    for service_node in services.values():
        apply_audio_projection(service_node)
    if missing_sound_names:
        print("warning: sounds without AudioConfig mappings:", ", ".join(sorted(missing_sound_names)))
    print(f"projected {configured_sound_count} authored sounds from TunnelRatsAudioConfig")

    for module_name, filename in (
        ("TunnelRatsShared", "Shared.lua"),
        ("TunnelRatsCharacter", "Character.lua"),
        ("TunnelRatsClientUI", "ClientUI.lua"),
        ("TunnelRatsAudioConfig", "AudioConfig.lua"),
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
            "AudioConfig": "ReplicatedStorage.TunnelRatsAudioConfig (single audited asset table)",
            "AudioFallback": "Missing or unconfigured sounds show the existing caption fallback; playback permission is verified separately in Studio.",
            "AnimationFallback": "Procedural R6/R15 Motor6D crawl and look pose; AvatarJointUpgrade serialized rollout is disabled; empty Animation IDs are not played.",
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
        # This serialized rollout property is writable in a place even though
        # StarterPlayer.AvatarJointUpgrade itself is RobloxScriptSecurity.  Keep
        # Motor6D joints so Character.lua never tries to write AnimationConstraint's
        # read-only C0/C1 aliases on upgraded R15 avatars.
        "AvatarJointUpgrade_SerializedRollout": "enum:RolloutState.Disabled",
        "LoadCharacterAppearance": True,
        "CreateDefaultPlayerModule": True,
        # Lobby starts in Classic with a free cursor.  Client.lua uses
        # LockFirstPerson only for locked gameplay; menus and the Tab-released
        # cursor use Classic so native input cannot fight the custom camera.
        "CameraMode": "enum:CameraMode.Classic",
        "CameraMinZoomDistance": 0.5,
        "CameraMaxZoomDistance": 12,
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
