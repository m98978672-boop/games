#!/usr/bin/env python3
"""Загрузка модулей без Roblox — ловит «Requested module experienced an error
while loading» до того, как это увидит игрок.

Модули исполняются в одном файле-зонде с заглушками классов Roblox: каждый
модуль оборачивается в функцию, поэтому `Shared.Config`, `script.Parent.State`
и прочие требования достают настоящий код, а не пустоту. Ошибка печатается
настоящим файлом и настоящей строкой.

Запуск из roblox-tochka (нужен luau в PATH или LUAU=/путь/к/luau):

    python3 tools/loadtest.py                 # все клиентские и общие модули
    python3 tools/loadtest.py src/client/FX.luau
"""
import os
import re
import subprocess
import sys

STUBS = r'''--[[ заглушки среды Roblox; генерирует tools/loadtest.py, руками не править ]]
local v3mt
local function vec(x, y, z)
	return setmetatable({ X = x or 0, Y = y or 0, Z = z or 0 }, v3mt)
end
v3mt = { __index = function(o, k)
	if k == "Magnitude" or k == "magnitude" then
		return (o.X * o.X + o.Y * o.Y + o.Z * o.Z) ^ 0.5
	elseif k == "Unit" then
		local m = (o.X * o.X + o.Y * o.Y + o.Z * o.Z) ^ 0.5
		return vec(o.X / m, o.Y / m, o.Z / m)
	elseif k == "X" or k == "Y" or k == "Z" then
		return 0
	end
	return function(...)
		return vec(0, 0, 0)
	end
end, __add = function(a, b) return vec(a.X + b.X, a.Y + b.Y, a.Z + b.Z) end,
__sub = function(a, b) return vec(a.X - b.X, a.Y - b.Y, a.Z - b.Z) end,
__mul = function(a, b)
	if type(b) == "number" then
		return vec(a.X * b, a.Y * b, a.Z * b)
	end
	return vec(a.X * b.X, a.Y * b.Y, a.Z * b.Z)
end,
__div = function(a, b)
	if type(b) == "number" then
		return vec(a.X / b, a.Y / b, a.Z / b)
	end
	return vec(0, 0, 0)
end,
__unm = function(a) return vec(-a.X, -a.Y, -a.Z) end }
local function cf()
	local t
	t = setmetatable({ Position = vec(0, 0, 0), LookVector = vec(0, 0, -1),
		RightVector = vec(1, 0, 0), UpVector = vec(0, 1, 0) }, {
		__index = function(o, k)
			if k == "XVector" then
				return o.RightVector
			end
			return function(...)
				return o, vec(0, 0, 0)
			end
		end,
		__mul = function(a, b) return a end })
	return t
end
local function inst(kind)
	local bag = { ClassName = kind, Name = kind, Parent = nil, Archivable = false,
		Position = vec(0, 0, 0), CFrame = cf(), Size = vec(1, 1, 1),
		GetDescendants = function() return {} end, GetChildren = function() return {} end,
		GetFullName = function() return kind end,
		GetPropertyChangedSignal = function()
			return { Connect = function() return { Disconnect = function() end } end }
		end,
		Descendants = {}, Children = {},
		FindFirstAncestorOfClass = function() return nil end,
		IsA = function() return false end, Destroy = function() end,
		Clone = function() return inst(kind) end }
	bag.WaitForChild = function() return nil end
	bag.FindFirstChild = bag.WaitForChild
	return setmetatable({}, {
		__index = function(_, key)
			if bag[key] ~= nil then
				return bag[key]
			end
			return function(...)
				return nil
			end
		end,
		__newindex = function(_, key, value)
			bag[key] = value
		end })
end
-- Roblox требует модуль по Instance; здесь папки-заглушки уже отдают готовые
-- таблицы, поэтому require просто пропускает их к себе
local rrequire = require
local require = function(x, ...)
	if type(x) == "table" then
		return x
	end
	return rrequire(x, ...)
end
SOURCES = {}
LOADED = {}
local function module(key)
	if LOADED[key] ~= nil then
		return LOADED[key]
	end
	local make = SOURCES[key]
	if make == nil then
		error("модуля " .. tostring(key) .. " нет среди исходников", 0)
	end
	local mod = make()
	LOADED[key] = mod
	return mod
end
folder = setmetatable({}, {
	__index = function(_, key)
		if key == "Name" or key == "ClassName" then
			return "Shared"
		elseif key == "Parent" then
			return nil
		elseif key == "WaitForChild" or key == "FindFirstChild" then
			return function(_, n)
				local ok, mod = pcall(module, tostring(n))
				if ok then
					return mod
				end
				return nil
			end
		elseif key == "GetDescendants" or key == "GetChildren" then
			return function()
				local out = {}
				for _, mod in LOADED do
					table.insert(out, mod)
				end
				return out
			end
		end
		return module(key)
	end })
SERVICES = {}
local function service(name)
	if not SERVICES[name] then
		SERVICES[name] = inst(name)
	end
	return SERVICES[name]
end
local ReplicatedStorage = service("ReplicatedStorage")
ReplicatedStorage.Shared = folder
ReplicatedStorage.WaitForChild = function(_, n)
	if n == "Shared" then
		return folder
	end
	return nil
end
ReplicatedStorage.FindFirstChild = ReplicatedStorage.WaitForChild
game = setmetatable({}, { __index = function(_, key)
	if key == "GetService" or key == "FindService" then
		return function(_, name)
			if name == "ReplicatedStorage" then
				return ReplicatedStorage
			end
			return service(name)
		end
	end
	if key == "Workspace" then
		return service("Workspace")
	end
	return service(key)
end, __call = function(_, name)
	return service(name)
end })
workspace = service("Workspace")
workspace.CurrentCamera = inst("Camera")
workspace.Camera = workspace.CurrentCamera
workspace.Workspace = workspace
local Players = service("Players")
Players.LocalPlayer = inst("Player")
Players.LocalPlayer.Character = inst("Character")
Instance = { new = function(kind) return inst(kind) end }
RaycastParams = { new = function() return inst("RaycastParams") end }
OverlapParams = { new = function() return inst("OverlapParams") end }
ColorSequence = { new = function() return {} end }
NumberSequence = { new = function() return {} end }
Random = { new = function(seed) return {
	NextNumber = function(_, a, b) return (a or 0) + 1 end,
	NextInteger = function(_, a, b) return a or 1 end } end }
task = { wait = function() end, delay = function() end, cancel = function() end,
	spawn = function(fn, ...)
		if fn then
			pcall(fn, ...)
		end
	end }
task.defer = task.spawn
UserSettings = function()
	return { GetService = function() return { SavedQualityLevel = 10, SimulationSpeed = 1 } end }
end
typeof = function(x) return type(x) end
Drawing = { new = function() return inst("Draw") end, Text = function() return 0 end,
	Line = function() end, clear = function() end }
CFrame = setmetatable({ new = function(...) return cf() end,
	Angles = function(...) return cf() end, identity = cf(),
	lookAt = function(...) return cf() end, fromMatrix = function(...) return cf() end },
	{ __index = function() return nil end })
Vector3 = setmetatable({ new = vec, zero = vec(0, 0, 0), xAxis = vec(1, 0, 0),
	yAxis = vec(0, 1, 0), zAxis = vec(0, 0, 1) }, { __index = function(_, k)
	if k == "fromAxisDirection" then
		return function() return vec(0, 1, 0) end
	end
	return nil
end })
Color3 = { new = function(...) return {} end, fromRGB = function(...) return {} end,
	fromHSV = function(...) return {} end, fromHex = function() return {} end }
Vector2 = { new = function(x, y) return { X = x or 0, Y = y or 0 } end }
UDim = { new = function(a, b) return { Scale = a, Offset = b } end }
UDim2 = { new = function(...) return {} end, fromScale = function(...) return {} end,
	fromOffset = function(...) return {} end }
NumberRange = { new = function(...) return {} end }
TweenInfo = { new = function(...) return {} end }
Enum = setmetatable({}, { __index = function(_, name)
	return setmetatable({}, { __index = function(_, key) return { Name = key, Value = 0 } end })
end })
script = inst("ModuleScript")
script.Name = "probe"
script.Parent = folder
'''

TAIL = '''
local ok, err = pcall(module, "TARGET")
if ok then
	print("загрузился")
else
	print("СБОЙ " .. tostring(err))
end
'''


def modules(base):
    """(имя, путь) всех модулей, которые могут потребоваться клиенту."""
    out = []
    for d in ('src/shared', 'src/client'):
        for f in sorted(os.listdir(os.path.join(base, d))):
            if not f.endswith('.luau') or f.endswith('.client.luau'):
                continue
            out.append((f[:-5], os.path.join(d, f)))
    return out


def build(base, target):
    parts = [STUBS]
    marks = []
    for name, path in modules(base):
        start = parts[0].count('\n') + 1 if len(marks) == 0 else None
        head = 'SOURCES["%s"] = function()\n' % name
        n = sum(p.count('\n') for p in parts) + 1
        parts.append(head)
        parts.append(open(os.path.join(base, path), encoding='utf-8').read())
        if not parts[-1].endswith('\n'):
            parts[-1] += '\n'
        parts.append('end\n')
        marks.append((n + 1, name, path))
    name = os.path.basename(target)[:-5]
    n = sum(p.count('\n') for p in parts) + 1
    parts.append(TAIL.replace('TARGET', name))
    marks.append((n, name, target))
    return ''.join(parts), marks


def locate(marks, line):
    best = None
    for start, name, path in marks:
        if start <= line and (best is None or start >= best[0]):
            best = (start, name, path)
    if best is None:
        return None, line
    return best[2], line - best[0] + 1


def run(files):
    here = os.path.dirname(os.path.abspath(__file__))
    base = os.path.dirname(here)
    tmp = os.path.join(here, '.probe.luau')
    luau = os.environ.get('LUAU', 'luau')
    bad = 0
    for target in files:
        text, marks = build(base, target)
        with open(tmp, 'w', encoding='utf-8') as f:
            f.write(text)
        r = subprocess.run([luau, '.probe.luau'], capture_output=True, text=True, timeout=180, cwd=here)
        raw = (r.stdout + r.stderr).strip()
        label = os.path.relpath(target, base).replace(os.sep, '/')
        lines = [l for l in raw.split('\n') if l and 'stacktrace' not in l and '[C] function' not in l
                 and not l.startswith('./.probe') and '.probe.luau' not in l or 'СБОЙ' in l]
        shown = []
        for l in lines[:6]:
            m = re.search(r'\.probe\.luau:(\d+)', l)
            if m:
                f2, l2 = locate(marks, int(m.group(1)))
                l = '%s:%d: %s' % (f2 or label, l2 or 0, l.split(': ', 1)[-1])
            shown.append(l)
        if r.returncode != 0:
            bad += 1
            print('✗ ' + label)
        elif any('СБОЙ' in l for l in shown):
            bad += 1
            print('✗ ' + label)
        else:
            print('✓ ' + label)
        for l in shown:
            if 'СБОЙ' in l or 'probe' in l or ':' in l:
                print('   ' + l)
    if os.path.exists(tmp):
        os.remove(tmp)
    print('модулей с боем:', bad)
    return bad


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    base = os.path.dirname(here)
    args = [a for a in sys.argv[1:] if a.endswith('.luau')]
    if not args:
        args = [p for _, p in modules(base)]
    else:
        args = [a if os.path.isabs(a) else os.path.join(base, a) for a in args]
    sys.exit(1 if run(args) else 0)
