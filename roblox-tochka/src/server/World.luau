-- Загружает карту из ServerStorage.Maps, читает метки и ставит свет.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local Lighting = game:GetService("Lighting")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Maps = require(Shared.Maps)
local AntiCheat = require(script.Parent.AntiCheat)
local Bullets = require(script.Parent.Bullets)
local Smash = require(script.Parent.Smash)
local Tanks = require(script.Parent.Tanks)
local Nav = require(script.Parent.Nav)

local World = {}
World.id = nil :: string?
World.model = nil :: Model?
World.zones = {} :: { [string]: { cf: CFrame, size: Vector3 } }
World.dark = {} :: { Vector3 } -- середины участков, где свет не горит
local DARK = 30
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
	-- прямой свет сильнее рассеянного: тогда тени читаются, а углы остаются тёмными
	Lighting.Brightness = l.Brightness * 1.15
	Lighting.Ambient = l.Ambient:Lerp(Color3.new(), 0.18)
	Lighting.OutdoorAmbient = l.OutdoorAmbient:Lerp(Color3.new(), 0.08)
	Lighting.EnvironmentDiffuseScale, Lighting.EnvironmentSpecularScale = 0.6, 0.7
	Lighting.ShadowSoftness = if l.Air.Haze > 2.4 then 0.6 else 0.18
	-- выдержка выше нуля вместе с фонарями выжигала белые стены и асфальт добела
	Lighting.ExposureCompensation = math.min(l.Exposure, 0.05)
	Lighting.GlobalShadows = true
	local air = effect("Atmosphere", "Air")
	for key, value in l.Air do
		air[key] = value
	end
	local grade = effect("ColorCorrectionEffect", "Grade")
	grade.TintColor = l.Grade.Tint
	grade.Contrast = l.Grade.Contrast
	grade.Saturation = l.Grade.Saturation
	local rays = effect("SunRaysEffect", "Rays")
	rays.Intensity, rays.Spread = l.Air.Glare * 0.22, 0.7
	local bloom = effect("BloomEffect", "Bloom")
	bloom.Intensity, bloom.Size, bloom.Threshold = 0.28, 20, 2.4
end

--[[
	Фонари стоят часто, и под соседними лампами свет складывался: стена рядом с ними на экране
	становилась сплошным белым пятном. Каждая лампа делится с соседями, а сама не ярче CAP.
]]
local CAP, SHARE = 1.25, 1.7
local function calmLamps(model: Instance)
	local lamps = {}
	for _, d in model:GetDescendants() do
		if d:IsA("PointLight") and d.Parent and d.Parent:IsA("BasePart") then
			table.insert(lamps, { light = d, pos = d.Parent.Position, base = d.Brightness, range = d.Range })
		end
	end
	for _, a in lamps do
		local sum = 0
		for _, b in lamps do
			local gap = (a.pos - b.pos).Magnitude
			if gap < b.range then
				sum += b.base * (1 - gap / b.range) ^ 2
			end
		end
		a.light.Brightness = math.min(CAP, a.base * math.min(1, SHARE / math.max(sum, 0.01)))
	end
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
		Tanks.clear()
		World.model = nil
	end
	Nav.clear()
	World.id = nil
	World.zones = {}
	World.spawns = { T = {}, G = {} }
	applyLight(LOBBY_LIGHT)
	refreshIgnores()
end

-- Ночные карты: в нескольких местах лампы не горят, каждый матч в других
local function blackout(model: Instance, count: number)
	local lamps = {}
	for _, d in model:GetDescendants() do
		if d:IsA("BasePart") and Smash.lampOf(d) then
			table.insert(lamps, d)
		end
	end
	for _ = 1, 40 do
		if #World.dark >= count or #lamps == 0 then
			break
		end
		local at = lamps[math.random(1, #lamps)].Position
		local far = true
		for _, other in World.dark do
			far = far and (other - at).Magnitude > DARK * 2
		end
		for _, side in World.spawns do -- базы освещены
			far = far and (not side[1] or (side[1].Position - at).Magnitude > DARK * 1.4)
		end
		if far then
			table.insert(World.dark, at)
		end
	end
	for _, lamp in lamps do
		if World.isDark(lamp.Position) then
			(Smash.lampOf(lamp) :: Light).Enabled = false
			if lamp.Material == Enum.Material.Neon then
				lamp.Material = Enum.Material.SmoothPlastic
				lamp.Color = Color3.fromRGB(52, 52, 54)
			end
		end
	end
end

function World.isDark(pos: Vector3): boolean
	for _, at in World.dark do
		if (at - pos).Magnitude < DARK then
			return true
		end
	end
	return false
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
	table.clear(World.dark)
	if Maps.get(id).Dark then
		blackout(model, Maps.get(id).Dark)
	end
	calmLamps(model)
	for _, old in workspace:GetChildren() do -- вторая копия карты удвоила бы и свет, и стены
		if old.Name == "Map" and old:IsA("Model") then
			old:Destroy()
		end
	end
	model.Parent = workspace
	Smash.scan(model)
	Tanks.scan(model)
	World.model = model
	World.id = id
	applyLight(Maps.get(id).Light)
	refreshIgnores()
	-- сетка для ботов строится, пока идёт загрузка
	local seeds = {}
	for _, side in World.spawns do
		for _, cf in side do
			table.insert(seeds, cf.Position)
		end
	end
	task.spawn(Nav.build, model, seeds, Maps.get(id).NavCell)
end

function World.inZone(name: string, pos: Vector3): boolean
	local zone = World.zones[name]
	if not zone then
		return false
	end
	local p = zone.cf:PointToObjectSpace(pos)
	return math.abs(p.X) <= zone.size.X / 2 and math.abs(p.Z) <= zone.size.Z / 2 and math.abs(p.Y) <= zone.size.Y / 2 + 1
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
