--[[ заглушки среды Roblox; генерирует tools/loadtest.py, руками не править ]]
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
		GetFullName = function() return kind end, GetPropertyChangedSignal = function()
			return { Connect = function() return { Disconnect = function() end } end }
		end,
		Descendants = {}, Children = {},
		FindFirstAncestorOfClass = function() return nil end,
		IsA = function() return false end, Destroy = function() end,
		Clone = function() return inst(kind) end }
	bag.WaitForChild = function(_, n)
		return nil
	end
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
SRCDIR = "/home/user/games/roblox-tochka/src"
SERVICES = {}
/home/user/games/roblox-tochka/srcS = { SRCDIR .. "/shared", SRCDIR .. "/client" }
local seen = {}
folder = setmetatable({}, {
	__index = function(o, key)
		if seen[key] ~= nil then
			return seen[key]
		end
		for _, root in /home/user/games/roblox-tochka/srcS do
			local ok, mod = pcall(require, root .. "/" .. tostring(key))
			if ok then
				seen[key] = mod
				return mod
			end
		end
		error("нет модуля " .. tostring(key), 0)
	end })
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
local Players = service("Players")
Players.LocalPlayer = inst("Player")
Players.LocalPlayer.Character = inst("Character")
game = setmetatable({}, { __index = function(_, key)
	if key == "GetService" or key == "FindService" then
		return function(_, name)
			if name == "ReplicatedStorage" then
				return ReplicatedStorage
			end
			return service(name)
		end
	end
	return service(key)
end, __call = function(_, name)
	return service(name)
end })
workspace = service("Workspace")
workspace.CurrentCamera = inst("Camera")
workspace.Camera = workspace.CurrentCamera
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
print("[заглушка] среда собрана")
