#!/usr/bin/env python3
"""Собирает готовый ЛЁГКИЙ файл места TransportTycoon.rbxlx из Luau-исходников и модель-пака.

Файл открывается прямо в Roblox Studio (Open From File) — без Command Bar и Rojo.
Workspace содержит СТАТИЧНОЕ ПРЕВЬЮ: землю, трассы, города, зоны, деревья и
ОБЛЕГЧЁННУЮ выставку моделей (крупные детали пака: кузова, кабины, колёса,
торсы/головы граждан — без мелочей вроде дисков, фар и зеркал; полный детальный
пак — models/TransportTycoonPack.rbxmx). При Play GameServer удаляет превью
(TT_PreviewMap, TransportTycoon_Models), Builder строит живую карту сразу,
а детальную выставку техники — в фоне (task.defer), чтобы старт был быстрым.

  ReplicatedStorage/TT_Shared/Catalog          (ModuleScript)
  ServerScriptService/TT_Modules/Builder       (ModuleScript)
  ServerScriptService/TT_Templates/*           (Script: VehicleDrive, CitizenAnim, TrailerTow)
  ServerScriptService/TT_GameServer            (Script)
  StarterPlayer/StarterPlayerScripts/TT_Client (LocalScript)
  Workspace/TT_PreviewMap + TransportTycoon_Models

Координаты городов — data.js ×3.4 студий (как Builder.cityPos).
Запуск: python3 transport-tycoon-roblox/tools/gen-rbxlx.py
"""
import copy
import math
import random
import xml.etree.ElementTree as ET
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent  # transport-tycoon-roblox/
ROB = ROOT / 'roblox'
OUT = ROB / 'TransportTycoon.rbxlx'

_counter = [0]

def ref(prefix='RBXS'):
    _counter[0] += 1
    return f'{prefix}{_counter[0]}'

def item(cls, name=None, inner='', source=None, extra_props=''):
    props = ''
    if name is not None:
        props += f'<string name="Name">{escape(name)}</string>'
    if source is not None:
        props += f'<ProtectedString name="Source">{escape(source)}</ProtectedString>'
    props += extra_props
    return (f'<Item class="{cls}" referent="{ref()}">'
            f'<Properties>{props}</Properties>{inner}</Item>')

def folder(name, inner=''):
    return item('Folder', name, inner)

def read(p):
    return (ROB / p).read_text(encoding='utf-8')

catalog_src = read('src/shared/Catalog.luau')
builder_src = read('src/server/modules/Builder.luau')
gameserver_src = read('src/server/GameServer.server.luau')
controller_src = read('src/client/Controller.client.luau')
tpl_drive = read('src/server/templates/VehicleDrive.server.luau')
tpl_citizen = read('src/server/templates/CitizenAnim.server.luau')
tpl_trailer = read('src/server/templates/TrailerTow.server.luau')

# --- модель-пак: облегчаем (оставляем крупные детали), считаем bbox, перенумеровываем ---
pack_path = ROB / 'models/TransportTycoonPack.rbxmx'
pack_root = ET.parse(pack_path).getroot()
pack_folder = None
for el in pack_root.iter('Item'):
    if el.get('class') == 'Folder':
        nm = el.find('./Properties/string')
        if nm is not None and nm.text == 'TransportTycoon_Models':
            pack_folder = el
            break
assert pack_folder is not None, 'в паке не найден TransportTycoon_Models'
pack_folder = copy.deepcopy(pack_folder)

def pname(el):
    p = el.find('Properties')
    s = p.find('string') if p is not None else None
    return s.text if (s is not None and s.text) else ''

def pvol(el):
    sz = el.find('Properties/Vector3')
    if sz is None:
        return 0.0
    return abs(float(sz.findtext('X')) * float(sz.findtext('Y')) * float(sz.findtext('Z')))

DROP_SUB = ['Rim', 'Light', 'Mirror', 'Roof', 'Exhaust', 'Step', 'Grille', 'Plate',
            'Mudflap', 'Deflector', 'Snorkel', 'Handle', 'Wiper', 'Antenna', 'Horn',
            'TankCap', 'FuelTank', 'Spare', 'Bumper']
VEH_KEEP = ['Chassis', 'BodyLow', 'Cab', 'Cargo', 'Van', 'Tent', 'Bed', 'Board',
            'Wheel', 'Box', 'Container', 'Fridge', 'Hood', 'Cabin', 'Trunk']
CITIZEN_KEEP = {'Head', 'Hair', 'UpperTorso', 'LowerTorso', 'LeftUpperLeg', 'RightUpperLeg',
                'LeftLowerLeg', 'RightLowerLeg', 'LeftFoot', 'RightFoot',
                'LeftUpperArm', 'RightUpperArm'}
TRAILER_KEEP = ['TrailerRoot', 'Wheel', 'Drawbar', 'FlatBox', 'Tent', 'Fridge',
                'Container', 'Tank', 'Stake', 'Box', 'Board', 'Cargo']

def keep_vehicle(nm, vol):
    if any(d in nm for d in DROP_SUB):
        return False
    if any(nm.startswith(k) for k in VEH_KEEP):
        return True
    return vol >= 80

def keep_trailer(nm, vol):
    if any(d in nm for d in DROP_SUB):
        return False
    return any(nm.startswith(k) for k in TRAILER_KEEP)

removed = 0
for f in list(pack_folder):
    if f.tag != 'Item' or f.get('class') != 'Folder':
        continue
    fname = pname(f)
    for m in list(f):
        if m.tag != 'Item' or m.get('class') != 'Model':
            continue
        for ch in list(m):
            if ch.tag != 'Item' or ch.get('class') != 'Part':
                continue
            nm = pname(ch)
            if fname.startswith('Vehicles'):
                keep = keep_vehicle(nm, pvol(ch))
            elif fname.startswith('Citizens'):
                keep = nm in CITIZEN_KEEP
            elif fname.startswith('Trailers'):
                keep = keep_trailer(nm, pvol(ch))
            else:
                keep = True  # грузы, колёса, аксессуары, офисы — как есть
            if not keep:
                m.remove(ch)
                removed += 1

minx = minz = 1e18
maxx = maxz = -1e18
for el in pack_folder.iter('Item'):
    if el.get('class') != 'Part':
        continue
    p = el.find('Properties')
    cf = p.find('CoordinateFrame')
    sz = p.find('Vector3')
    x, z = float(cf.findtext('X')), float(cf.findtext('Z'))
    sx = float(sz.findtext('X')); szz = float(sz.findtext('Z'))
    minx = min(minx, x - abs(sx) / 2 - 10); maxx = max(maxx, x + abs(sx) / 2 + 10)
    minz = min(minz, z - abs(szz) / 2 - 10); maxz = max(maxz, z + abs(szz) / 2 + 10)

n = 0
for el in pack_folder.iter():
    if 'referent' in el.attrib:
        n += 1
        el.set('referent', f'RBXP{n}')
pack_xml = ET.tostring(pack_folder, encoding='unicode')
pack_parts = n

# --- статичное превью карты (облегчённое) ---
S = 3.4
CITIES = {  # id: (имя, x*S, z*S) из data.js
    'volzhsk':   ('Волжск',        0 * S,  700 * S),
    'kamensk':   ('Каменск',    -1050 * S, -100 * S),
    'zavodsk':   ('Заводск',     1050 * S, -500 * S),
    'lesogorsk': ('Лесогорск',   -600 * S, -1150 * S),
    'port':      ('Речной Порт',  950 * S,  850 * S),
    'airport':   ('Аэропорт',     150 * S, -1250 * S),
}
ROADS = [('volzhsk', 'kamensk'), ('volzhsk', 'zavodsk'), ('volzhsk', 'port'),
         ('volzhsk', 'airport'), ('kamensk', 'lesogorsk'), ('kamensk', 'airport'),
         ('zavodsk', 'airport'), ('zavodsk', 'port'), ('lesogorsk', 'airport'),
         ('airport', 'port')]

ROT_I = [1, 0, 0, 0, 1, 0, 0, 0, 1]
ROT_Z90 = [0, -1, 0, 1, 0, 0, 0, 0, 1]  # локальная X -> вертикаль (для цилиндров-стволов)

def yaw_rot(yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    return [c, 0, s, 0, 1, 0, -s, 0, c]

def num(v):
    return ('%.4f' % v).rstrip('0').rstrip('.') if '.' in ('%.4f' % v) else str(v)

def col(hexv):
    r = ((hexv >> 16) & 255) / 255; g = ((hexv >> 8) & 255) / 255; b = (hexv & 255) / 255
    return f'<R>{num(r)}</R><G>{num(g)}</G><B>{num(b)}</B>'

def part(name, x, y, z, sx, sy, sz, hexv, rot=None, shape=0):
    rot = rot if rot is not None else ROT_I
    r = ''.join(f'<R{i:02d}>{num(rot[i])}</R{i:02d}>' for i in range(9))
    return (f'<Item class="Part" referent="{ref("RBXQ")}">'
            f'<Properties><string name="Name">{escape(name)}</string>'
            f'<CoordinateFrame><X>{num(x)}</X><Y>{num(y)}</Y><Z>{num(z)}</Z>{r}</CoordinateFrame>'
            f'<Vector3 name="Size"><X>{num(sx)}</X><Y>{num(sy)}</Y><Z>{num(sz)}</Z></Vector3>'
            f'<Color3 name="Color">{col(hexv)}</Color3>'
            f'<bool name="Anchored">true</bool><bool name="CanCollide">true</bool>'
            f'<float name="Transparency">0</float><int name="Shape">{shape}</int>'
            f'</Properties></Item>')

def dist_seg(px, pz, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    L2 = dx * dx + dz * dz or 1
    t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / L2))
    return math.hypot(px - (ax + t * dx), pz - (az + t * dz))

def near_road(x, z, pad):
    for a, b in ROADS:
        ax, az = CITIES[a][1], CITIES[a][2]
        bx, bz = CITIES[b][1], CITIES[b][2]
        if dist_seg(x, z, ax, az, bx, bz) < pad:
            return True
    return False

def in_pack(x, z, pad=80):
    return (minx - pad) < x < (maxx + pad) and (minz - pad) < z < (maxz + pad)

rng = random.Random(42)
preview = []

# земля (верх на y=0)
preview.append(part('Ground', 0, -2, -700, 10400, 4, 10400, 0x6f9a52))
# площадка выставки (верх на y=0.3)
pcx, pcz = (minx + maxx) / 2, (minz + maxz) / 2
preview.append(part('ShowcasePlatform', pcx, -1.2, pcz,
                    (maxx - minx) + 320, 3, (maxz - minz) + 320, 0x9aa0a6))
# река на западе
preview.append(part('River', -4400, -0.4, -700, 280, 1, 10200, 0x3d7ac4))

# трассы + разметка (шаг разметки крупный — ради скорости файла)
for ai, (a, b) in enumerate(ROADS):
    ax, az = CITIES[a][1], CITIES[a][2]
    bx, bz = CITIES[b][1], CITIES[b][2]
    mx, mz = (ax + bx) / 2, (az + bz) / 2
    L = math.hypot(bx - ax, bz - az) + 320
    yaw = math.atan2(-(bz - az), bx - ax)
    rot = yaw_rot(yaw)
    preview.append(part(f'Road_{a}_{b}', mx, -0.6, mz, L, 1.5, 68, 0x3c4046, rot=rot))
    steps = int((L - 320) / 420)
    for i in range(1, steps):
        t = i / steps
        preview.append(part(f'Dash_{ai}_{i}', ax + (bx - ax) * t, 0.3, az + (bz - az) * t,
                            80, 0.5, 8, 0xf2f2ea, rot=rot))

# города: здания, склад, зоны
palette = [0xcfc8ba, 0xb7c2cc, 0xd8c3a5, 0xa8b6c2, 0xc4b8a8, 0x9fb4c0, 0xb0a696]
extras = {
    'port': [(CITIES['port'][1] + 430, CITIES['port'][2] + 330)],
    'airport': [(CITIES['airport'][1] + 150, CITIES['airport'][2] - 150)],
}
for cid, (cname, cx, cz) in CITIES.items():
    preview.append(part(f'Warehouse_{cid}', cx + 270, 27, cz + 190, 175, 55, 125, 0x8a8f96))
    preview.append(part(f'DeliveryZone_{cid}', cx, 0.75, cz, 200, 1.2, 200, 0x3ddc5a))
    preview.append(part(f'GasZone_{cid}', cx - 270, 0.85, cz + 130, 95, 1.2, 95, 0x3d8bff))
    preview.append(part(f'RepairZone_{cid}', cx + 130, 0.85, cz - 290, 95, 1.2, 95, 0xf2b544))
    placed = 0
    tries = 0
    while placed < 12 and tries < 300:
        tries += 1
        x = cx + rng.uniform(-440, 440)
        z = cz + rng.uniform(-440, 440)
        if math.hypot(x - cx, z - cz) < 150:
            continue
        if in_pack(x, z, 60) or near_road(x, z, 105):
            continue
        if any(math.hypot(x - ex, z - ez) < 560 for ex, ez in extras.get(cid, [])):
            continue
        w = rng.uniform(52, 118); d = rng.uniform(52, 118)
        hmax = 115 if cid == 'volzhsk' else 85
        h = rng.uniform(34, hmax)
        preview.append(part(f'B_{cid}_{placed}', x, h / 2, z, w, h, d, rng.choice(palette)))
        placed += 1

# порт: вода + краны; аэропорт: полоса
px, pz = CITIES['port'][1], CITIES['port'][2]
preview.append(part('PortWater', px + 430, -0.3, pz + 330, 720, 1, 520, 0x2f6fb4))
for i, (ox, oz, yaw) in enumerate([(250, 200, 0.5), (560, 420, -0.4)]):
    preview.append(part(f'CraneTower_{i}', px + ox, 90, pz + oz, 20, 180, 20, 0xd87828))
    preview.append(part(f'CraneBoom_{i}', px + ox, 178, pz + oz, 190, 16, 16, 0xd87828,
                        rot=yaw_rot(yaw)))
ax, az = CITIES['airport'][1], CITIES['airport'][2]
preview.append(part('Runway', ax + 150, 0.1, az - 150, 980, 1.4, 115, 0x2b2f34,
                    rot=yaw_rot(0.35)))

# горы по краям
for i, (x, z, w) in enumerate([(-4700, -4900, 900), (4700, -5300, 1000), (-4900, 900, 800),
                               (4900, 3600, 900), (-800, -5500, 1100), (2400, 4000, 800)]):
    preview.append(part(f'Mountain_{i}', x, 40, z, w, 320, w, 0x8a8f96, shape=1))

# деревья (облегчённо: 80 штук)
greens = [0x35663a, 0x3f7a3a, 0x2e5c33, 0x4a8548]
placed = tries = 0
while placed < 80 and tries < 4000:
    tries += 1
    x = rng.uniform(-5000, 5000)
    z = rng.uniform(-5800, 4200)
    if in_pack(x, z, 40) or near_road(x, z, 165):
        continue
    if any(math.hypot(x - cx, z - cz) < 470 for _, cx, cz in CITIES.values()):
        continue
    g = rng.choice(greens)
    preview.append(part(f'Trunk_{placed}', x, 13, z, 26, 8, 8, 0x6b4a2f, rot=ROT_Z90, shape=2))
    preview.append(part(f'Canopy_{placed}', x, 56, z, 48, 62, 48, g, shape=1))
    placed += 1

preview_xml = folder('TT_PreviewMap', ''.join(preview))
static_parts = len(preview)

readme_text = ('Транспортный Тайкун — готовая сборка (лёгкая витрина для быстрой загрузки). '
               'В Workspace статичное превью карты (TT_PreviewMap) и облегчённая выставка '
               'TransportTycoon_Models (112 машин, 48 граждан R15, грузы, прицепы, колёса, '
               'аксессуары, офисы — крупные детали; полная детальная версия пака: '
               'models/TransportTycoonPack.rbxmx). Нажмите Play: GameServer удалит превью, '
               'сразу построит живую карту, а детальную выставку техники достроит в фоне. '
               'Для сохранения прогресса включите Studio Access to API Services: '
               'Game Settings -> Security.')

services = ''.join([
    item('Workspace', 'Workspace', preview_xml + pack_xml),
    item('ReplicatedStorage', 'ReplicatedStorage',
         folder('TT_Shared', item('ModuleScript', 'Catalog', source=catalog_src))),
    item('ServerScriptService', 'ServerScriptService',
         folder('TT_Modules', item('ModuleScript', 'Builder', source=builder_src))
         + folder('TT_Templates',
                  item('Script', 'VehicleDrive', source=tpl_drive)
                  + item('Script', 'CitizenAnim', source=tpl_citizen)
                  + item('Script', 'TrailerTow', source=tpl_trailer))
         + item('Script', 'TT_GameServer', source=gameserver_src)),
    item('StarterPlayer', 'StarterPlayer',
         folder('StarterPlayerScripts', item('LocalScript', 'TT_Client', source=controller_src))),
    item('ServerStorage', 'ServerStorage',
         item('StringValue', 'README_Game',
              extra_props=f'<string name="Value">{escape(readme_text)}</string>')),
    item('Lighting', 'Lighting'),
])

doc = ('<?xml version="1.0" encoding="utf-8"?>\n'
       '<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" '
       'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
       'xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">\n'
       '<External>null</External>\n<External>nil</External>\n'
       + services +
       '</roblox>\n')

OUT.write_text(doc, encoding='utf-8')
print(f'{OUT}: {len(doc.encode("utf-8"))} байт | облегчённый пак: {pack_parts} referent '
      f'(вырезано деталей: {removed}) | превью карты: {static_parts} частей | '
      f'всего деталей в файле: {pack_parts + static_parts}')
