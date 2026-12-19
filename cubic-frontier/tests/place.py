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

verify(['ReplicatedStorage','Shared','Config'], 'ModuleScript', 'src/shared/Config.lua')
verify(['ReplicatedStorage','Shared','Rules'], 'ModuleScript', 'src/shared/Rules.lua')
verify(['ReplicatedStorage','Shared','VisualMath'], 'ModuleScript', 'src/shared/VisualMath.lua')
verify(['ServerScriptService','GameServer','ProgressService'], 'ModuleScript', 'src/server/ProgressService.lua')
verify(['ServerScriptService','GameServer','GridNav'], 'ModuleScript', 'src/server/GridNav.lua')
verify(['ServerScriptService','GameServer','Main'], 'Script', 'src/server/Main.server.lua')
verify(['StarterPlayer','StarterPlayerScripts','GameClient','Main'], 'LocalScript', 'src/client/Main.client.lua')
verify(['StarterPlayer','StarterPlayerScripts','GameClient','Visuals'], 'ModuleScript', 'src/client/Visuals.lua')
print('Place XML: expected services, script classes and sources passed')
