#!/usr/bin/env python3
"""Собирает готовый файл места TransportTycoon.rbxlx из Luau-исходников и модель-пака.

Файл открывается прямо в Roblox Studio (Open File) — без Command Bar и Rojo:
  ReplicatedStorage/TT_Shared/Catalog          (ModuleScript)
  ServerScriptService/TT_Modules/Builder       (ModuleScript)
  ServerScriptService/TT_Templates/*           (Script: VehicleDrive, CitizenAnim, TrailerTow)
  ServerScriptService/TT_GameServer            (Script)
  StarterPlayer/StarterPlayerScripts/TT_Client (LocalScript)
  ServerStorage/TransportTycoon_Models         (модель-пак из .rbxmx, не мешает карте)

Карту и выставку при Play строит GameServer -> Builder.BuildWorld(), как и в остальных способах сборки.
Запуск: python3 transport-tycoon-roblox/tools/gen-rbxlx.py
"""
import copy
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

# --- модель-пак: вытаскиваем дерево TransportTycoon_Models и перенумеровываем referent'ы,
# чтобы не столкнулись с referent'ами скриптов ---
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
n = 0
for el in pack_folder.iter():
    if 'referent' in el.attrib:
        n += 1
        el.set('referent', f'RBXP{n}')
pack_xml = ET.tostring(pack_folder, encoding='unicode')

readme_text = ('Транспортный Тайкун — готовая сборка. Нажмите Play: GameServer построит карту '
               '(6 городов, дороги, выставку техники), граждан R15 и участки игроков. '
               'В ServerStorage лежит TransportTycoon_Models — все модели (112 машин, 48 граждан R15, '
               'грузы, прицепы, колёса, аксессуары, офисы): можно перетащить в Workspace. '
               'Для сохранения прогресса включите Studio Access to API Services: Game Settings -> Security.')

services = ''.join([
    # Workspace: пустой, мир строит Builder при запуске
    item('Workspace', 'Workspace'),
    # ReplicatedStorage/TT_Shared/Catalog
    item('ReplicatedStorage', 'ReplicatedStorage',
         folder('TT_Shared', item('ModuleScript', 'Catalog', source=catalog_src))),
    # ServerScriptService: модули, шаблоны, сервер игры
    item('ServerScriptService', 'ServerScriptService',
         folder('TT_Modules', item('ModuleScript', 'Builder', source=builder_src))
         + folder('TT_Templates',
                  item('Script', 'VehicleDrive', source=tpl_drive)
                  + item('Script', 'CitizenAnim', source=tpl_citizen)
                  + item('Script', 'TrailerTow', source=tpl_trailer))
         + item('Script', 'TT_GameServer', source=gameserver_src)),
    # StarterPlayer/StarterPlayerScripts/TT_Client
    item('StarterPlayer', 'StarterPlayer',
         folder('StarterPlayerScripts', item('LocalScript', 'TT_Client', source=controller_src))),
    # ServerStorage: модель-пак + подсказка
    item('ServerStorage', 'ServerStorage',
         pack_xml
         + item('StringValue', 'README_Game',
                extra_props=f'<string name="Value">{escape(readme_text)}</string>')) ,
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
print(f'{OUT}: {len(doc.encode("utf-8"))} байт, частей в паке: {n}')
