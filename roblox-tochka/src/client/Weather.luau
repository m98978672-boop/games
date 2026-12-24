-- Погода из кубиков вокруг камеры: дождь, снег, пыль, искры. Под крышей осадков нет.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Maps = require(Shared.Maps)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local FX = require(script.Parent.FX)
local Quality = require(script.Parent.Quality)
local Ragdoll = require(script.Parent.Ragdoll)

local Weather = {}

local KIND = {
	Rain = { count = 110, size = Vector3.new(0.035, 1.5, 0.035), color = Color3.fromRGB(176, 196, 214), alpha = 0.55, vel = Vector3.new(3, -74, 2), box = 46, high = 26 },
	Snow = { count = 130, size = Vector3.new(0.13, 0.13, 0.13), color = Color3.fromRGB(248, 250, 252), alpha = 0.1, vel = Vector3.new(11, -9, 5), box = 50, high = 22 },
	Dust = { count = 46, size = Vector3.new(0.05, 0.05, 0.05), color = Color3.fromRGB(226, 204, 166), alpha = 0.35, vel = Vector3.new(3.4, -0.3, 1.6), box = 44, high = 14 },
	Embers = { count = 34, size = Vector3.new(0.05, 0.05, 0.05), color = Color3.fromRGB(255, 150, 60), alpha = 0.05, vel = Vector3.new(0.7, 2.4, 0.4), box = 44, high = 16, neon = true },
}

local drops = {}
local kind: any = nil
local mapId = ""
local thunderAt = 0
local moved, places = {}, {}
local roof = RaycastParams.new()
roof.FilterType = Enum.RaycastFilterType.Exclude
local AWAY = CFrame.new(0, -5000, 0)
local around: Instance? = nil

local function drop(d, camera: Vector3, first: boolean)
	local x, z = (math.random() - 0.5) * kind.box * 2, (math.random() - 0.5) * kind.box * 2
	local y = if first then (math.random() - 0.35) * kind.high * 1.6 else (if kind.vel.Y < -5 then kind.high * (0.7 + math.random() * 0.3) else (math.random() - 0.4) * kind.high * 1.4)
	d.pos = camera + Vector3.new(x, y, z)
	d.speed = 0.8 + math.random() * 0.4
	d.life = 1 + math.random() * 5
	d.hidden = false
	if kind.vel.Y < -5 then
		-- над головой крыша — капли не видно
		d.hidden = workspace:Raycast(d.pos, Vector3.new(0, 70, 0), roof) ~= nil
		local floor = workspace:Raycast(d.pos, Vector3.new(0, -80, 0), roof)
		d.floor = if floor then floor.Position.Y else -1000
	else
		d.floor = -1000
	end
end

function Weather.step(dt: number)
	local id = State.match:GetAttribute("Map") or ""
	local camera = workspace.CurrentCamera.CFrame.Position
	if id ~= mapId then
		mapId = id
		for _, d in drops do
			d.part:Destroy()
		end
		table.clear(drops)
		local map = Maps.get(id)
		kind = map and KIND[map.Weather]
		Ragdoll.clear()
		FX.clear()
		if kind then
			for _ = 1, math.floor(kind.count * Quality.get("weather")) do
				local p = FX.part("Drop")
				p.Size = kind.size
				p.Color = kind.color
				p.Transparency = kind.alpha
				p.Material = if kind.neon then Enum.Material.Neon else Enum.Material.SmoothPlastic
				local d = { part = p }
				drop(d, camera, true)
				table.insert(drops, d)
			end
		end
	end
	local map = Maps.get(mapId)
	local inside = not State.menu
	Audio.loop("Ambient", if map then Sounds.Ambient[map.Ambient] else nil, if map and inside then 1 else 0)
	Audio.loop("Rain", if map and map.Weather == "Rain" then Sounds.Ambient.Rain else nil, if map and map.Weather == "Rain" and inside then 1 else 0)
	Audio.music(State.menu)
	if map and map.Weather == "Rain" and os.clock() > thunderAt then
		if thunderAt > 0 and inside then
			Audio.play(Sounds.Thunder, 0.8)
		end
		thunderAt = os.clock() + 18 + math.random() * 30
	end
	if not kind or #drops == 0 or State.menu then
		return
	end

	local characters = State.at("Characters")
	if characters ~= around then
		around = characters
		roof.FilterDescendantsInstances = { characters, FX.Folder }
	end
	table.clear(moved)
	table.clear(places)
	local t = os.clock()
	local swirl = Vector3.new(math.sin(t * 0.7) * 1.5, 0, math.cos(t * 0.5) * 1.5)
	for _, d in drops do
		d.life -= dt
		d.pos += (kind.vel * d.speed + (if kind.vel.Y > -20 then swirl else Vector3.zero)) * dt
		local delta = d.pos - camera
		if d.pos.Y < d.floor or d.life < 0 or math.abs(delta.X) > kind.box or math.abs(delta.Z) > kind.box or delta.Y < -kind.high then
			drop(d, camera, false)
		end
		if not d.hidden then
			d.away = false
			table.insert(moved, d.part)
			table.insert(places, CFrame.new(d.pos))
		elseif not d.away then -- под крышей каплю убираем один раз
			d.away = true
			table.insert(moved, d.part)
			table.insert(places, AWAY)
		end
	end
	if #moved > 0 then
		workspace:BulkMoveTo(moved, places, Enum.BulkMoveMode.FireCFrameChanged)
	end
end

return Weather
