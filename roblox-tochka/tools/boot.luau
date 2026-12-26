--[[
	Загрузка модулей без Roblox. Цель — поймать то, что Studio показывает как
	«Requested module experienced an error while loading»: модуль падает ещё до
	того, как интерфейс успевает появиться.luau tools/boot.luau
]]
local v3 = { X = 0, Y = 0, Z = 0 }
local function vec(x, y, z)
	local t = { X = x or 0, Y = y or 0, Z = z or 0 }
	setmetatable(t, { __index = function(o, k)
		if k == "Magnitude" or k == "magnitude" then
			return (o.X ^ 2 + o.Y ^ 2 + o.Z ^ 2) ^ 0.5
		end
		return vec(0, 0, 0)
	end, __add = function(a, b) return vec(a.X + b.X, a.Y + b.Y, a.Z + b.Z) end,
	__sub = function(a, b) return vec(a.X - b.X, a.Y - b.Y, a.Z - b.Z) end,
	__mul = function(a, b) return vec(a.X * b, a.Y * b, a.Z * b) end,
	__unm = function(a) return vec(-a.X, -a.Y, -a.Z) end,
	__index2 = nil })
	return t
end
local cframe = {
	new = function(...)
		local t = { Position = vec(0, 0, 0), LookVector = vec(0, 0, -1), RightVector = vec(1, 0, 0), UpVector = vec(0, 1, 0) }
		setmetatable(t, { __index = function(o, k)
			if k == "CFrame" then
				return o
			end
			return function(...)
				return o, vec(0, 0, 0)
			end
		end })
		return t
	end,
}
cframe.Angles = function(...) return cframe.new() end
cframe.lookAt = function(...) return cframe.new() end
cframe.identity = cframe.new()
local color = { new = function(...) return {} end, fromRGB = function(...) return {} end, fromHSV = function(...) return {} end }
local enummt = { __index = function(_, name)
	local inner = setmetatable({}, { __index = function(_, key) return { Name = key, Value = 0 } end })
	return inner
end }
local Enum = setmetatable({}, enummt)
local Vector3 = setmetatable({ new = vec, zero = vec(0, 0, 0), xAxis = vec(1, 0, 0), yAxis = vec(0, 1, 0), zAxis = vec(0, 0, 1) }, {
	__index = function(_, k)
		if k == "fromAxisDirection" then
			return function() return vec(0, 1, 0) end
		end
		return nil
	end,
})

local function instance(className: string)
	local api: { any } = {
		ClassName = className, Name = className, Parent = nil, Archivable = false,
		Position = vec(0, 0, 0), CFrame = cframe.new(), Size = vec(1, 1, 1),
		GetDescendants = function() return {} end, GetChildren = function() return {} end,
		Descendants = {}, Children = {},
		FindFirstAncestorOfClass = function() return nil end,
		FindFirstChild = function() return nil end,
		WaitForChild = function() return nil end,
		IsA = function() return false end, Destroy = function() end,
		Connect = function() return { Disconnect = function() end } end,
	}
	local self = setmetatable({}, {
		__index = function(_, key)
			if api[key] ~= nil then
				return api[key]
			end
			return function(...)
				return nil
			end
		end,
		__newindex = function(_, key, value)
			api[key] = value
		end,
	})
	self.ClassName = className
	self.Name = className
	return self :: any
end

local function lazy(dir: string)
	local cache: { any } = {}
	return setmetatable({}, { __index = function(_, key)
		if cache[key] ~= nil then
			return cache[key]
		end
		local ok, mod = pcall(require, dir .. "/" .. tostring(key))
		if not ok then
			error(tostring(key) .. ": " .. tostring(mod), 0)
		end
		cache[key] = mod
		return mod
	end, __newindex = function(_, key, value)
		cache[key] = value
	end })
end

local services: { any } = {}
local shared = lazy("../src/shared")
local client = lazy("../src/client")
local server = lazy("../src/server")
local ReplicatedStorage = instance("ReplicatedStorage")
ReplicatedStorage.Shared = shared
game = setmetatable({
	GetService = function(_, name: string)
		if name == "ReplicatedStorage" then
			return ReplicatedStorage
		end
		if not services[name] then
			services[name] = instance(name)
		end
		return services[name]
	end,
}, { __index = function(_, name: string)
	if name == "Players" or name == "Workspace" then
		return services[name] or game:GetService(name)
	end
	return services[name]
end })
workspace = game:GetService("Workspace")
workspace.CurrentCamera = instance("Camera")
local Players = game:GetService("Players")
Players.LocalPlayer = instance("Player")
Players.LocalPlayer.Character = instance("Character")
script = instance("ModuleScript")
script.Parent = client
Instance = { new = function(name) return instance(name) end }
RaycastParams = { new = function() return instance("RaycastParams") end }
RunService = game:GetService("RunService")
Drawing = { new = function() return instance("Draw") end, Text = function() return 0 end }
UserSettings = function()
	return { GetService = function() return { SavedQualityLevel = 10 } end }
end
CFrame, Vector3, Color3, Enum, UDim, UDim2, NumberRange, TweenInfo, Vector2 =
	CFrame, Vector3, color, Enum, { new = function() end, fromScale = function() end, fromOffset = function() end },
	{ new = function() end, fromScale = function() end, fromOffset = function() end },
	{ new = function() end }, { new = function() end }, { new = function(x, y) return { X = x, Y = y } end }

local bad = 0
for _, name in { "Photometry", "Light", "Pose", "Quality", "State", "Lights", "FX", "Tracers", "Ragdoll", "Carry", "Torch", "Trail", "ViewModel", "Camera", "Menu", "HUD", "Sound", "BodyCam", "Remains" } do
	local ok, err = pcall(function()
		if name == "Photometry" or name == "Light" or name == "Pose" then
			return shared[name]
		end
		if name == "Server" or name == "Match" then
			return server[name]
		end
		return client[name]
	end)
	if not ok then
		bad += 1
		print("ПАДАЕТ: " .. name .. " :: " .. tostring(err))
	else
		print("ок: " .. name)
	end
end
print("сбоев", bad)
