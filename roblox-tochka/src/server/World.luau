-- Загружает карту из ServerStorage.Maps, читает метки и ставит свет.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local Lighting = game:GetService("Lighting")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Maps = require(Shared.Maps)
local AntiCheat = require(script.Parent.AntiCheat)
local Bullets = require(script.Parent.Bullets)

local World = {}
World.id = nil :: string?
World.model = nil :: Model?
World.zones = {} :: { [string]: { cf: CFrame, size: Vector3 } }
World.spawns = { T = {}, G = {} } :: { [string]: { CFrame } }

local function effect(class: string, name: string): any
	local found = Lighting:FindFirstChild(name)
	if not found then
		found = Instance.new(class)
		found.Name = name
		found.Parent = Lighting
	end
	return found
end

local LOBBY_LIGHT = {
	ClockTime = 19.4, Brightness = 1.2, Ambient = Color3.fromRGB(66, 68, 70), OutdoorAmbient = Color3.fromRGB(80, 80, 84), Exposure = 0.2,
	Air = { Density = 0.3, Offset = 0, Color = Color3.fromRGB(150, 146, 140), Decay = Color3.fromRGB(90, 80, 74), Glare = 0, Haze = 1.4 },
	Grade = { Tint = Color3.fromRGB(255, 246, 234), Contrast = 0.16, Saturation = -0.12 },
}

local function applyLight(l)
	Lighting.ClockTime = l.ClockTime
	Lighting.Brightness = l.Brightness
	Lighting.Ambient = l.Ambient
	Lighting.OutdoorAmbient = l.OutdoorAmbient
	Lighting.ExposureCompensation = l.Exposure
	Lighting.GlobalShadows = true
	local air = effect("Atmosphere", "Air")
	for key, value in l.Air do
		air[key] = value
	end
	local grade = effect("ColorCorrectionEffect", "Grade")
	grade.TintColor = l.Grade.Tint
	grade.Contrast = l.Grade.Contrast
	grade.Saturation = l.Grade.Saturation
	local bloom = effect("BloomEffect", "Bloom")
	bloom.Intensity, bloom.Size, bloom.Threshold = 0.45, 26, 1.5
end

local function refreshIgnores()
	local characters = workspace:FindFirstChild("Characters")
	local list = {}
	local drops = workspace:FindFirstChild("Drops")
	if drops then
		table.insert(list, drops)
	end
	if characters then
		table.insert(list, characters)
	end
	AntiCheat.setIgnore(list)
	Bullets.setIgnore(list)
end

function World.unload()
	if World.model then
		World.model:Destroy()
		World.model = nil
	end
	World.id = nil
	World.zones = {}
	World.spawns = { T = {}, G = {} }
	applyLight(LOBBY_LIGHT)
	refreshIgnores()
end

function World.load(id: string)
	World.unload()
	local source = ServerStorage:WaitForChild("Maps"):FindFirstChild(id)
	assert(source, "Карта не найдена в ServerStorage.Maps: " .. id)
	local model = source:Clone()
	model.Name = "Map"
	local markers = model:FindFirstChild("Markers")
	if markers then
		for _, mark in markers:GetChildren() do
			local kind = mark:GetAttribute("Kind")
			if kind == "SpawnT" then
				table.insert(World.spawns.T, mark.CFrame)
			elseif kind == "SpawnG" then
				table.insert(World.spawns.G, mark.CFrame)
			elseif kind == "Zone" then
				World.zones[mark.Name] = { cf = mark.CFrame, size = mark.Size }
			end
		end
	end
	model.Parent = workspace
	World.model = model
	World.id = id
	applyLight(Maps.get(id).Light)
	refreshIgnores()
end

function World.inZone(name: string, pos: Vector3): boolean
	local zone = World.zones[name]
	if not zone then
		return false
	end
	local p = zone.cf:PointToObjectSpace(pos)
	return math.abs(p.X) <= zone.size.X / 2 and math.abs(p.Z) <= zone.size.Z / 2 and math.abs(p.Y) <= zone.size.Y / 2 + 1
end

-- Случайная точка где угодно на карте: между базами, у точек, на флангах
function World.roam(): Vector3?
	local names = {}
	for name in World.zones do
		table.insert(names, name)
	end
	local t, g = World.spawns.T[1], World.spawns.G[1]
	if #names == 0 or not t or not g then
		return nil
	end
	local a = World.randomPoint(names[math.random(1, #names)], 1) :: Vector3
	local base = (if math.random() < 0.5 then t else g).Position
	local mid = a:Lerp(base, math.random() * 0.8)
	return mid + Vector3.new(math.random(-24, 24), 0, math.random(-24, 24))
end

-- Случайная точка внутри зоны, k — какую её долю использовать
function World.randomPoint(name: string, k: number?): Vector3?
	local zone = World.zones[name]
	if not zone then
		return nil
	end
	local s = k or 0.8
	return (zone.cf * CFrame.new(
		(math.random() - 0.5) * zone.size.X * s,
		-zone.size.Y / 2 + 1,
		(math.random() - 0.5) * zone.size.Z * s
	)).Position
end

return World
