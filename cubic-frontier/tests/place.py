"""Validate the Studio XML contains the expected source and script classes, not Roblox runtime behavior."""
from pathlib import Path
import xml.etree.ElementTree as ET

base = Path(__file__).resolve().parent.parent
root = ET.parse(base / 'CubicFrontier.rbxlx').getroot()
assert root.tag == 'roblox'

def find(parent, name):
    for item in parent.findall('Item'):
        props = item.find('Properties')
        if props is not None and any(p.get('name') == 'Name' and p.text == name for p in props):
            return item
    raise AssertionError(f'place is missing {name}')

def verify(path, kind, source):
    item = root
    for name in path:
        item = find(item, name)
    assert item.get('class') == kind, (path, item.get('class'), kind)
    if kind in ('Script', 'LocalScript'):
        disabled = item.find('./Properties/bool[@name="Disabled"]')
        assert disabled is not None and disabled.text == 'false', f'{path} must be enabled'
    source_value = next(p.text for p in item.find('Properties') if p.get('name') == 'Source')
    assert source_value == (base / source).read_text(encoding='utf-8'), source

# These objects must exist before scripts run, so Studio Edit is not an empty place.
workspace = find(root, 'Workspace')
camera = find(workspace, 'Camera')
assert camera.get('class') == 'Camera'
camera_ref = workspace.find('./Properties/Ref[@name="CurrentCamera"]')
assert camera_ref is not None and camera_ref.text == camera.get('referent'), 'editor camera must be referenced'
world = find(workspace, 'CubicFrontierWorld')
scenery = find(world, 'Scenery')
parts = scenery.findall('Item')
assert len(parts) == 648, f'expected 648 static objects, got {len(parts)}'
names = [item.find('./Properties/string[@name="Name"]').text for item in parts]
assert names.count('GrassTile') == 516 and names.count('LobbyTile') == 20
assert names.count('TreeTrunk') == 11 and names.count('TreeLeaves') == 33
assert 'LobbySign' not in names, 'the oversized lobby sign must not obscure the view'
for name, kind in [('ArenaGround', 'Part'), ('GrassTop', 'Part'), ('BaseFloor', 'Part'),
                   ('LobbyBase', 'Part'), ('LobbyGrass', 'Part'), ('LobbySpawn', 'SpawnLocation'),
                   ('IdeaStandBoard', 'Part'),
                   ('VoxelBedrock', 'Part'), ('VoxelWall', 'Part')]:
    item = find(scenery, name)
    assert item.get('class') == kind
    assert item.find('./Properties/bool[@name="Anchored"]').text == 'true'
    assert item.find('./Properties/CoordinateFrame[@name="CFrame"]') is not None
    assert item.find('./Properties/Vector3[@name="size"]') is not None
arena = find(scenery, 'ArenaGround')
assert [float(arena.find(f'./Properties/Vector3[@name="size"]/{axis}').text) for axis in ('X', 'Y', 'Z')] == [288, 8, 288]
spawn = find(scenery, 'LobbySpawn')
assert float(spawn.find('./Properties/CoordinateFrame[@name="CFrame"]/Z').text) == 270
assert find(scenery, 'GrassTop').find('./Properties/token[@name="Material"]').text == '1280'

starter = find(root, 'StarterPlayer')
assert starter.find('./Properties/bool[@name="LoadCharacterAppearance"]').text == 'false'
assert starter.find('./Properties/token[@name="GameSettingsAvatar"]').text == '0', 'use the basic R6 rig'
boot = find(find(root, 'StarterGui'), 'CubicBoot')
assert boot.get('class') == 'ScreenGui' and find(boot, 'Status').get('class') == 'TextLabel'
verify(['ReplicatedStorage','Shared','Config'], 'ModuleScript', 'src/shared/Config.lua')
assert names.count('VoxelWall') == 4 and names.count('ArenaGround') == 1
assert 'CaveEntrance' not in names and 'CaveExit' not in names, 'caves must not need a teleport portal'
verify(['ReplicatedStorage','Shared','Structure'], 'ModuleScript', 'src/shared/Structure.lua')
verify(['ReplicatedStorage','Shared','VoxelGrid'], 'ModuleScript', 'src/shared/VoxelGrid.lua')
verify(['ReplicatedStorage','Shared','TechTree'], 'ModuleScript', 'src/shared/TechTree.lua')
verify(['ReplicatedStorage','Shared','Rules'], 'ModuleScript', 'src/shared/Rules.lua')
verify(['ReplicatedStorage','Shared','VisualMath'], 'ModuleScript', 'src/shared/VisualMath.lua')
verify(['ServerScriptService','ProgressService'], 'ModuleScript', 'src/server/ProgressService.lua')
verify(['ServerScriptService','SuggestionBoard'], 'ModuleScript', 'src/server/SuggestionBoard.lua')
verify(['ServerScriptService','Suggestions'], 'Script', 'src/server/Suggestions.server.lua')
verify(['StarterPlayer','StarterPlayerScripts','Research'], 'LocalScript', 'src/client/Research.client.lua')
verify(['StarterPlayer','StarterPlayerScripts','Suggestions'], 'LocalScript', 'src/client/Suggestions.client.lua')
verify(['ServerScriptService','VoxelRuntime'], 'ModuleScript', 'src/server/VoxelRuntime.lua')
verify(['ServerScriptService','GridNav'], 'ModuleScript', 'src/server/GridNav.lua')
verify(['ServerScriptService','Main'], 'Script', 'src/server/Main.server.lua')
verify(['StarterPlayer','StarterPlayerScripts','Main'], 'LocalScript', 'src/client/Main.client.lua')
verify(['StarterPlayer','StarterPlayerScripts','Visuals'], 'ModuleScript', 'src/client/Visuals.lua')
verify(['StarterPlayer','StarterPlayerScripts','PixelTiles'], 'ModuleScript', 'src/client/PixelTiles.lua')
verify(['StarterPlayer','StarterPlayerScripts','PixelMaterials'], 'ModuleScript', 'src/client/PixelMaterials.lua')
print('Place XML: editor map, lobby spawn, camera, services and script sources passed')
