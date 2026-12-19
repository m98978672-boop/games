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
assert len(parts) == 32, f'expected 32 static objects, got {len(parts)}'
for name, kind in [('ArenaGround', 'Part'), ('GrassTop', 'Part'), ('BaseFloor', 'Part'),
                   ('LobbyBase', 'Part'), ('LobbyGrass', 'Part'), ('LobbySign', 'Part'), ('LobbySpawn', 'SpawnLocation')]:
    item = find(scenery, name)
    assert item.get('class') == kind
    assert item.find('./Properties/bool[@name="Anchored"]').text == 'true'
    assert item.find('./Properties/CoordinateFrame[@name="CFrame"]') is not None
    assert item.find('./Properties/Vector3[@name="size"]') is not None
arena = find(scenery, 'ArenaGround')
assert [float(arena.find(f'./Properties/Vector3[@name="size"]/{axis}').text) for axis in ('X', 'Y', 'Z')] == [224, 8, 224]
spawn = find(scenery, 'LobbySpawn')
assert float(spawn.find('./Properties/CoordinateFrame[@name="CFrame"]/Z').text) == 270
assert find(scenery, 'GrassTop').find('./Properties/token[@name="Material"]').text == '1280'

verify(['ReplicatedStorage','Shared','Config'], 'ModuleScript', 'src/shared/Config.lua')
verify(['ReplicatedStorage','Shared','Rules'], 'ModuleScript', 'src/shared/Rules.lua')
verify(['ReplicatedStorage','Shared','VisualMath'], 'ModuleScript', 'src/shared/VisualMath.lua')
verify(['ServerScriptService','GameServer','ProgressService'], 'ModuleScript', 'src/server/ProgressService.lua')
verify(['ServerScriptService','GameServer','GridNav'], 'ModuleScript', 'src/server/GridNav.lua')
verify(['ServerScriptService','GameServer','Main'], 'Script', 'src/server/Main.server.lua')
verify(['StarterPlayer','StarterPlayerScripts','GameClient','Main'], 'LocalScript', 'src/client/Main.client.lua')
verify(['StarterPlayer','StarterPlayerScripts','GameClient','Visuals'], 'ModuleScript', 'src/client/Visuals.lua')
print('Place XML: editor map, lobby spawn, camera, services and script sources passed')
