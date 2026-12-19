"""Generate the static editor-visible map. The server reuses it in Play mode."""
from pathlib import Path
import math
import xml.etree.ElementTree as ET

BASE = Path(__file__).resolve().parent.parent / 'src' / 'map'
BASE.mkdir(parents=True, exist_ok=True)

def property_(props, kind, name, value):
    element = ET.SubElement(props, kind, {'name': name})
    element.text = str(value)
    return element

def vector(props, kind, name, values):
    element = ET.SubElement(props, kind, {'name': name})
    for key, value in zip(('X', 'Y', 'Z'), values):
        ET.SubElement(element, key).text = str(value)
    return element

def cframe(props, name, position, rotation=None):
    element = vector(props, 'CoordinateFrame', name, position)
    rotation = rotation or ((1, 0, 0), (0, 1, 0), (0, 0, 1))
    for i in range(3):
        for j in range(3):
            ET.SubElement(element, f'R{i}{j}').text = str(rotation[i][j])
    return element

def write(root, filename):
    ET.indent(root, space='  ')
    ET.ElementTree(root).write(BASE / filename, encoding='unicode', xml_declaration=False)
    with (BASE / filename).open('a') as file:
        file.write('\n')

root = ET.Element('roblox', {'version': '4'})
folder = ET.SubElement(root, 'Item', {'class': 'Folder', 'referent': 'RBXSCENERY'})
props = ET.SubElement(folder, 'Properties')
property_(props, 'string', 'Name', 'Scenery')
MATERIALS = {'Ground': 1360, 'Grass': 1280, 'Slate': 800, 'Neon': 288, 'SmoothPlastic': 272}
colors = {'dirt': (120, 81, 55), 'grass': (90, 143, 72), 'stone': (111, 120, 117),
          'dark': (43, 52, 57), 'cyan': (97, 226, 218)}
index = 0

def add_part(name, size, position, color, material, class_name='Part', transparent=False):
    global index
    index += 1
    item = ET.SubElement(folder, 'Item', {'class': class_name, 'referent': f'RBXPART{index}'})
    props = ET.SubElement(item, 'Properties')
    property_(props, 'string', 'Name', name)
    property_(props, 'bool', 'Anchored', 'true')
    property_(props, 'token', 'TopSurface', 0)
    property_(props, 'token', 'BottomSurface', 0)
    property_(props, 'token', 'Material', MATERIALS[material])
    r, g, b = colors[color]
    property_(props, 'Color3uint8', 'Color3uint8', (r << 16) | (g << 8) | b)
    vector(props, 'Vector3', 'size', size)
    cframe(props, 'CFrame', position)
    if transparent:
        property_(props, 'float', 'Transparency', 1)
        property_(props, 'bool', 'CanCollide', 'false')
    if class_name == 'SpawnLocation':
        property_(props, 'bool', 'Neutral', 'true')
        property_(props, 'bool', 'Enabled', 'true')
    return item

add_part('ArenaGround', (224, 8, 224), (0, -4, 0), 'dirt', 'Ground')
add_part('GrassTop', (224, 1, 224), (0, -0.5, 0), 'grass', 'Grass')
add_part('BaseFloor', (36, 0.3, 36), (0, 0.15, 0), 'stone', 'Slate')
for x in (-1, 1):
    for z in (-1, 1): add_part('CornerStone', (4, 8, 4), (x * 18, 4, z * 18), 'stone', 'Slate')
for x in (-88, 88):
    for z in (-88, 88):
        add_part('HillBase', (28, 4, 28), (x, 2, z), 'dirt', 'Ground')
        add_part('HillMiddle', (20, 4, 20), (x, 6, z), 'stone', 'Slate')
        add_part('HillTop', (12, 2, 12), (x, 9, z), 'grass', 'Grass')
add_part('LobbyBase', (86, 4, 70), (0, 8, 260), 'dirt', 'Ground')
add_part('LobbyGrass', (86, 1, 70), (0, 10.5, 260), 'grass', 'Grass')
add_part('LobbyPath', (20, 0.3, 35), (0, 11.15, 256), 'stone', 'Slate')
for x in (-32, 32):
    for z in (-24, 24):
        add_part('LobbyPillar', (4, 13, 4), (x, 17, 260 + z), 'stone', 'Slate')
        add_part('PillarLight', (3, 2, 3), (x, 24.5, 260 + z), 'cyan', 'Neon')
add_part('LobbySign', (20, 8, 2), (0, 19, 233), 'dark', 'SmoothPlastic')
add_part('LobbySpawn', (6, 1, 6), (0, 12, 270), 'grass', 'SmoothPlastic', 'SpawnLocation', True)

# A saved editor camera frames the arena instead of looking into an empty origin.
root = ET.Element('roblox', {'version': '4'})
camera = ET.SubElement(root, 'Item', {'class': 'Camera', 'referent': 'RBXCAMERA'})
props = ET.SubElement(camera, 'Properties')
property_(props, 'string', 'Name', 'Camera')
property_(props, 'float', 'FieldOfView', 70)
pos, target = (145, 125, 190), (0, 0, 15)
def normalize(v):
    length = math.sqrt(sum(n * n for n in v))
    return tuple(n / length for n in v)
def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
back = normalize(tuple(p - t for p, t in zip(pos, target)))
right = normalize(cross((0, 1, 0), back))
up = cross(back, right)
rotation = tuple(tuple(axis[i] for axis in (right, up, back)) for i in range(3))
cframe(props, 'CFrame', pos, rotation)
cframe(props, 'Focus', target)
print('Generated', index, 'static map parts and a Studio camera')

# Keep the camera reference and map in one Rojo model so the saved Studio view
# points at the actual camera object (rather than an unreferenced sibling).
root = ET.Element('roblox', {'version': '4'})
workspace = ET.SubElement(root, 'Item', {'class': 'Workspace', 'referent': 'RBXWORKSPACE'})
props = ET.SubElement(workspace, 'Properties')
property_(props, 'string', 'Name', 'Workspace')
property_(props, 'Ref', 'CurrentCamera', 'RBXCAMERA')
workspace.append(camera)
world = ET.SubElement(workspace, 'Item', {'class': 'Folder', 'referent': 'RBXWORLD'})
props = ET.SubElement(world, 'Properties')
property_(props, 'string', 'Name', 'CubicFrontierWorld')
world.append(folder)
write(root, 'Workspace.rbxmx')
