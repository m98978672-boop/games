#!/usr/bin/env python3
"""Порядок объявлений: ловит тихие обращения к несуществующим глобальным.

В Lua имя, объявленное ниже по файлу, внутри функции ABOVE него — это НЕ то же
самое имя: Lua ищет глобальную переменную и находит nil. Так `local Client`
правее `needC()` превращает все требования модулей в «папки нет» без единой
ошибки в коде. Проверка:

    python3 tools/order.py            # все модули
    python3 tools/order.py src/client/Main.client.luau
"""
import os
import re
import sys

# то, что объявляет имя: local X, local X, Y, local function X, и параметры
DECL = re.compile(r'\blocal\s+(?:function\s+)?([A-Za-z_][A-Za-z0-9_]*)'
                  r'((?:\s*,\s*[A-Za-z_][A-Za-z0-9_]*)*)')
NEEDLE = re.compile(r'(?<![./"\w])([A-Z][A-Za-z0-9_]{2,})(?![\w:])')
SAFE = set('''ReplicatedStorage RunService StarterGui UserInputService Players Lighting Workspace
SoundService SoundService TweenService CollectionService ContextActionService Debris TeleportService
HttpService MemoryStoreStorage ServerScriptService ServerStorage StarterPack StarterPlayer StarterPlayerScripts
StarterCharacterScripts Chat ReplicatedFirst TextService UserService NotificationService ScriptContext
ScriptSinks UserSettings PlaceId GameId AssetId Version DataModelPath ServerTime ClientReplicatedStorage
Instance RaycastParams OverlapParams ColorSequence NumberSequence NumberRange Color3 CFrame Enum Vector2
Vector3 UDim UDim2 TweenInfo Random Drawing math table string os task utf8 bit32 buffer typeof print warn
error pcall xpcall select setmetatable getmetatable rawget rawset unpack require tick workspace game script
self args true false nil if then else elseif end for in do while repeat until function local return break
continue and or not class NamedInstances Service Light PointLight SurfaceLight SpotLight Attachment
Particle Emitter Sound Decal Texture Frame TextLabel TextButton ScreenGui ImageButton ImageLabel
''' .split())


def strip(text):
    """Убирает комментарии и строки, оставляя номера строк."""
    out, i, n = [], 0, len(text)
    while i < n:
        two = text[i:i + 2]
        if two == '--':
            if text[i + 2:i + 4] == '[[':
                j = text.find(']]', i + 4)
                j = n if j < 0 else j + 2
                out.append('\n' * text.count('\n', i, j))
                i = j
                continue
            j = text.find('\n', i)
            j = n if j < 0 else j
            out.append(' ' * (j - i))
            i = j
            continue
        if text[i] == '"' or text[i] == "'":
            q, j = text[i], i + 1
            while j < n and text[j] != q:
                j += 2 if text[j] == '\\' else 1
            out.append(' ' * (min(j, n - 1) - i + 1))
            i = j + 1
            continue
        if text[i:i + 3] == '[[|' or text[i:i + 2] == '[[':
            j = text.find(']]', i)
            j = n if j < 0 else j + 2
            out.append('\n' * text.count('\n', i, j))
            i = j
            continue
        out.append(text[i])
        i += 1
    return ''.join(out)


def check(path):
    raw = open(path, encoding='utf-8').read()
    code = strip(raw)
    lines = code.split('\n')
    first = {}
    for idx, line in enumerate(lines, 1):
        for m in DECL.finditer(line):
            for name in [m.group(1)] + re.findall(r'([A-Za-z_][A-Za-z0-9_]*)', m.group(2) or ''):
                if name not in first:
                    first[name] = idx
    bad = []
    for idx, line in enumerate(lines, 1):
        for m in NEEDLE.finditer(line):
            name = m.group(1)
            if name in SAFE or name in ('self',):
                continue
            at = first.get(name)
            if at is not None and at > idx:
                bad.append((idx, name, at, raw.split('\n')[idx - 1].strip()[:70]))
    return bad


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    base = os.path.dirname(here)
    files = [a for a in sys.argv[1:] if a.endswith('.luau')]
    if not files:
        for d in ('src/client', 'src/shared', 'src/server', 'src/server/arena'):
            for f in sorted(os.listdir(os.path.join(base, d))):
                if f.endswith('.luau'):
                    files.append(os.path.join(d, f))
    total = 0
    for f in files:
        bad = check(os.path.join(base, f))
        if bad:
            total += len(bad)
            print('⚠ ' + f.replace(os.sep, '/'))
            for line, name, at, text in bad[:6]:
                print('   строка %d: «%s» используется до объявления на %d: %s' % (line, name, at, text))
    print('находок:', total)
