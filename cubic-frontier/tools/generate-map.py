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
          'dark': (43, 52, 57), 'cyan': (97, 226, 218),
          'grass_light': (104, 157, 77), 'grass_mid': (92, 146, 70), 'grass_dark': (78, 129, 62),
          'wood': (102, 72, 47), 'leaf': (62, 120, 56), 'leaf_light': (77, 139, 64),
          'cobble': (116, 119, 109)}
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

# Four merged slabs surround a 32×32 dig site; the site itself is generated in Play.
for x, z, width, depth in ((-32, 0, 192, 256), (112, 0, 32, 256),
                            (80, -72, 32, 112), (80, 72, 32, 112)):
    add_part('ArenaGround', (width, 8, depth), (x, -4, z), 'dirt', 'Ground')
    add_part('GrassTop', (width, 1, depth), (x, -0.5, z), 'grass', 'Grass')
add_part('VoxelPreview', (32, 4, 32), (80, -2, 0), 'grass', 'Grass')
add_part('VoxelBedrock', (32, 4, 32), (80, -182, 0), 'dark', 'Slate')
# Boundary supports keep miners from falling out beneath the surrounding flat map.
for x in (62, 98):
    add_part('VoxelWall', (4, 172, 40), (x, -94, 0), 'stone', 'Slate')
for z in (-18, 18):
    add_part('VoxelWall', (32, 172, 4), (80, -94, z), 'stone', 'Slate')
add_part('MineMarker', (4, 4, 4), (60, 2, 0), 'stone', 'Slate')
# Tiled low-profile grass creates clear voxel seams without one part per tiny pixel.
for x in range(-120, 121, 16):
    for z in range(-120, 121, 16):
        # Fine cells near the playable area, merged cells near the perimeter.
        offsets = (-4, 4) if abs(x) <= 56 and abs(z) <= 56 else (0,)
        for ox in offsets:
            for oz in offsets:
                if 64 <= x + ox < 96 and -16 <= z + oz < 16:
                    continue
                shade = ('grass_light', 'grass_mid', 'grass_dark')[((x + ox) // 8 * 7 + (z + oz) // 8 * 11) % 3]
                width = 7.7 if ox else 15.6
                add_part('GrassTile', (width, 0.1, width), (x + ox, 0.05, z + oz), shade, 'SmoothPlastic')
add_part('BaseFloor', (36, 0.3, 36), (0, 0.15, 0), 'stone', 'Slate')
# Pixel-like cobblestone at the centre, set just above the floor.
for x in range(-16, 17, 8):
    for z in range(-16, 17, 8):
        add_part('CourtyardTile', (7.7, 0.12, 7.7), (x, 0.36, z), 'cobble' if (x + z) % 16 else 'stone', 'SmoothPlastic')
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
for x in (-32, -16, 0, 16, 32):
    for z in (236, 252, 268, 284):
        shade = ('grass_light', 'grass_mid', 'grass_dark')[(x // 16 + z // 16) % 3]
        add_part('LobbyTile', (15.6, 0.1, 15.6), (x, 11.05, z), shade, 'SmoothPlastic')
for x in (-32, 32):
    for z in (-24, 24):
        add_part('LobbyPillar', (4, 13, 4), (x, 17, 260 + z), 'stone', 'Slate')
        add_part('PillarLight', (3, 2, 3), (x, 24.5, 260 + z), 'cyan', 'Neon')
# Voxel trees use a few merged cuboids per tree, all outside the build zone.
for x, z in [(-76, -56), (-76, 0), (-76, 56), (76, -56), (76, 56),
             (-52, -76), (0, -80), (52, -76), (-52, 76), (0, 80), (52, 76)]:
    add_part('TreeTrunk', (4, 12, 4), (x, 6, z), 'wood', 'SmoothPlastic')
    add_part('TreeLeaves', (12, 4, 12), (x, 12, z), 'leaf', 'SmoothPlastic')
    add_part('TreeLeaves', (8, 4, 8), (x, 16, z), 'leaf_light', 'SmoothPlastic')
    add_part('TreeLeaves', (4, 4, 4), (x, 20, z), 'leaf', 'SmoothPlastic')
# Small block-built shrubs along the lobby edge; no oversized dark sign.
for x in (-28, -20, 20, 28):
    add_part('LobbyShrub', (4, 4, 4), (x, 13, 240), 'leaf', 'SmoothPlastic')
add_part('LobbySpawn', (6, 1, 6), (0, 12, 270), 'grass', 'SmoothPlastic', 'SpawnLocation', True)
# A small lobby kiosk; the on-screen button is also accessible from the lobby.
add_part('IdeaStandBase', (8, 1, 5), (14, 11.5, 270), 'dark', 'Slate')
add_part('IdeaStandPost', (2, 6, 2), (14, 15, 270), 'wood', 'SmoothPlastic')
add_part('IdeaStandBoard', (8, 5, 1), (14, 19, 270), 'cobble', 'SmoothPlastic')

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

# This StarterGui banner is copied before scripts run. It remains visible when
# either side fails to start, making a silent blank screen actionable.
root = ET.Element('roblox', {'version': '4'})
gui = ET.SubElement(root, 'Item', {'class': 'ScreenGui', 'referent': 'RBXBOOT'})
props = ET.SubElement(gui, 'Properties')
property_(props, 'string', 'Name', 'CubicBoot')
property_(props, 'bool', 'ResetOnSpawn', 'false')
property_(props, 'bool', 'IgnoreGuiInset', 'true')
property_(props, 'int', 'DisplayOrder', 100)
label = ET.SubElement(gui, 'Item', {'class': 'TextLabel', 'referent': 'RBXBOOTLABEL'})
props = ET.SubElement(label, 'Properties')
property_(props, 'string', 'Name', 'Status')
property_(props, 'string', 'Text', 'ЗАГРУЗКА ИГРЫ... Если экран не исчезает, откройте View → Output и пришлите ошибки.')
property_(props, 'bool', 'TextWrapped', 'true')
property_(props, 'float', 'TextSize', 16)
property_(props, 'float', 'BackgroundTransparency', 0.15)
property_(props, 'int', 'BorderSizePixel', 0)
for name, values in [('Size', (0.8, 0, 0, 62)), ('Position', (0.1, 0, 0, 65))]:
    dim = ET.SubElement(props, 'UDim2', {'name': name})
    for key, value in zip(('XS', 'XO', 'YS', 'YO'), values):
        ET.SubElement(dim, key).text = str(value)
write(root, 'CubicBoot.rbxmx')
