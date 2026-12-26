--[[
	Струи, лужи и пожары у пробитых ёмкостей. Уровень и дыры приходят с сервера (ReplicatedStorage.Tanks).
	Струя — один Beam, изогнутый точно по параболе вытекающей жидкости: чем ниже уровень над дырой,
	тем ближе к бочке она падает. Дешевле сотни капель и выглядит цельной.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Photometry = require(Shared.Photometry)
local Sounds = require(Shared.Sounds)
local FX = require(script.Parent.FX)
local Audio = require(script.Parent.Audio)
local Glow = require(script.Parent.Glow)
local State = require(script.Parent.State)

local Leaks = {}

local G = 70
local FAR = 170
local SMOKE, FLAME = "rbxasset://textures/particles/smoke_main.dds", "rbxasset://textures/particles/fire_main.dds"
local LOOK = {
	Water = { jet = Color3.fromRGB(168, 200, 216), pool = Color3.fromRGB(70, 88, 98), clear = 0.45, shine = 0.22 },
	Oil = { jet = Color3.fromRGB(26, 23, 20), pool = Color3.fromRGB(16, 14, 13), clear = 0.05, shine = 0.3 },
	Fuel = { jet = Color3.fromRGB(196, 148, 58), pool = Color3.fromRGB(122, 92, 40), clear = 0.35, shine = 0.3 },
}

local params = RaycastParams.new()
params.FilterType = Enum.RaycastFilterType.Exclude
params.CollisionGroup = "Bullets"

local cards: { [Instance]: any } = {}
local blazes: { any } = {}

-- Огонь ------------------------------------------------------------------------------------

local function emitter(parent: Instance, o: any): ParticleEmitter
	local e = Instance.new("ParticleEmitter")
	e.Texture = o.tex
	e.Rate = o.rate
	e.LightEmission = o.glow
	e.LightInfluence = 1 - o.glow
	e.Color = ColorSequence.new(o.from, o.to)
	e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, o.size * 0.4), NumberSequenceKeypoint.new(0.35, o.size), NumberSequenceKeypoint.new(1, o.size * o.grow) })
	e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.7), NumberSequenceKeypoint.new(0.15, o.clear), NumberSequenceKeypoint.new(1, 1) })
	e.Lifetime = NumberRange.new(o.life * 0.6, o.life)
	e.Speed = NumberRange.new(o.speed * 0.5, o.speed)
	e.SpreadAngle = Vector2.new(o.wide, o.wide)
	e.Rotation = NumberRange.new(0, 360)
	e.RotSpeed = NumberRange.new(-60, 60)
	e.Acceleration = Vector3.new(0, o.rise, 0)
	e.Drag = 1
	e.Parent = parent
	return e
end

-- Пожар: пламя по всей площади, столб дыма, дрожащий свет и треск
local function blaze(pos: Vector3, radius: number, till: number)
	local p = FX.part("Blaze")
	p.Transparency = 1
	p.Size = Vector3.new(radius * 1.5, 0.3, radius * 1.5)
	p.CFrame = CFrame.new(pos + Vector3.new(0, 0.3, 0))
	local k = math.clamp(radius / 5, 0.6, 2.4)
	emitter(p, { tex = FLAME, rate = 34 * k, glow = 1, from = Color3.fromRGB(255, 196, 96), to = Color3.fromRGB(206, 62, 18), size = 2.6 * math.sqrt(k), grow = 0.35, clear = 0.15, life = 0.95, speed = 7, wide = 12, rise = 9 })
	emitter(p, { tex = SMOKE, rate = 9 * k, glow = 0, from = Color3.fromRGB(30, 27, 25), to = Color3.fromRGB(74, 70, 66), size = 4.4 * math.sqrt(k), grow = 2.4, clear = 0.3, life = 4.6, speed = 9, wide = 10, rise = 4 })
	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(255, 150, 62)
	-- огонь по яркости с фару: пятно считаем из силы, но не тащим через всё здание
	Photometry.aim(light, 1.1 + k * 0.6, math.min(Photometry.reach((1.1 + k * 0.6) / Photometry.Fit), math.clamp(radius * 4, 16, 44) * 1.2))
	light.Parent = p
	local sound = Audio.attach(p, Sounds.Fire, 140, 8)
	local b = { part = p, light = light, sound = sound, till = till, power = 1.1 + k * 0.6, seed = math.random() * 50 }
	table.insert(blazes, b)
	return b
end

local function quench(b)
	if b.out then
		return
	end
	b.out = true
	for _, e in b.part:GetChildren() do
		if e:IsA("ParticleEmitter") then
			e.Enabled = false
		end
	end
	b.light.Enabled = false
	if b.sound then
		b.sound:Stop()
	end
	task.delay(5, function()
		b.part:Destroy()
	end)
end

local function stepFire(now: number)
	for i = #blazes, 1, -1 do
		local b = blazes[i]
		if now > b.till or b.out then
			quench(b)
			table.remove(blazes, i)
		else
			Glow.set(b.light, b.power * (0.8 + 0.35 * math.noise(now * 7, b.seed)))
		end
	end
end

-- Струя --------------------------------------------------------------------------------------

local function axisX(at: Vector3, dir: Vector3): CFrame
	local up = if math.abs(dir.Unit.Y) > 0.97 then Vector3.zAxis else Vector3.yAxis
	return CFrame.lookAt(at, at + dir, up) * CFrame.Angles(0, math.pi / 2, 0)
end

-- Полёт жидкости до первой преграды: время, точка, куда упала
local function fall(from: Vector3, vel: Vector3): (number, Vector3, boolean)
	local pos, t = from, 0
	for _ = 1, 16 do
		local nextT = t + 0.05
		local to = from + vel * nextT - Vector3.new(0, G / 2 * nextT * nextT, 0)
		local hit = workspace:Raycast(pos, to - pos, params)
		if hit then
			return t + 0.05 * (hit.Distance / math.max(0.01, (to - pos).Magnitude)), hit.Position, hit.Normal.Y > 0.6
		end
		pos, t = to, nextT
	end
	return t, pos, false
end

local function jetOf(card)
	local a0, a1, beam = Instance.new("Attachment"), Instance.new("Attachment"), Instance.new("Beam")
	a0.Name, a1.Name = "Jet", "Jet"
	a0.Parent, a1.Parent = workspace.Terrain, workspace.Terrain
	beam.Attachment0, beam.Attachment1 = a0, a1
	beam.FaceCamera = true
	beam.Segments = 14
	beam.LightInfluence = 1
	beam.Color = ColorSequence.new(card.look.jet)
	beam.Transparency = NumberSequence.new(if card.kind == "Oil" then 0.02 else 0.3)
	beam.Parent = FX.Folder
	return { a0 = a0, a1 = a1, beam = beam }
end

local function spillAt(card, at: Vector3)
	local p = FX.part("Spill")
	p.Shape = Enum.PartType.Cylinder
	p.Material = Enum.Material.SmoothPlastic
	p.Color = card.look.pool
	p.Transparency = card.look.clear
	p.Reflectance = card.look.shine
	p.Size = Vector3.new(0.04, 0.3, 0.3)
	p.CFrame = CFrame.new(at + Vector3.new(0, 0.02 + math.random() * 0.012, 0)) * CFrame.Angles(0, 0, math.pi / 2)
	return { part = p, at = at, size = 0.3, stuck = false }
end

-- Лужа растёт, пока под краем есть пол
local function grow(spill, want: number)
	if spill.stuck or want < spill.size + 0.06 then
		return
	end
	if math.floor(want * 2) ~= math.floor(spill.size * 2) then
		for i = 0, 3 do
			local rim = spill.at + Vector3.new(math.cos(i * 1.571), 0, math.sin(i * 1.571)) * want * 0.46
			if not workspace:Raycast(rim + Vector3.new(0, 0.4, 0), Vector3.new(0, -0.9, 0), params) then
				spill.stuck = true
				return
			end
		end
	end
	spill.size = want
	spill.part.Size = Vector3.new(0.04, want, want)
end

local function drain(card, i: number, hole: CFrame, size: number, level: number, camera: Vector3)
	local jet = card.jets[i]
	local head = level - hole.Position.Y
	if head < 0.04 or (hole.Position - camera).Magnitude > FAR then
		if jet then
			jet.beam.Enabled = false
		end
		return
	end
	if not jet then
		jet = jetOf(card)
		card.jets[i] = jet
		Audio.at(Sounds.Leak, hole.Position, { max = 45, volume = 0.7 })
	end
	-- скорость по Торричелли; вязкость и рваный край съедают часть
	local speed = math.sqrt(2 * G * head) * 0.62
	if jet.at ~= hole or math.abs((jet.speed or 0) - speed) > 0.25 then
		jet.at, jet.speed = hole, speed
		local from = hole.Position + hole.LookVector * 0.03
		local vel = hole.LookVector * speed
		local t, stop, flat = fall(from + hole.LookVector * 0.06, vel)
		t = math.max(t, 0.02)
		local last = vel - Vector3.new(0, G * t, 0)
		jet.a0.WorldCFrame = axisX(from, vel)
		jet.a1.WorldCFrame = axisX(stop, last)
		jet.beam.CurveSize0 = speed * t / 3
		jet.beam.CurveSize1 = last.Magnitude * t / 3
		jet.beam.Width0 = 0.07 + size * 0.05
		jet.beam.Width1 = 0.13 + size * 0.07
		jet.stop = stop
		if not jet.spill and flat then
			-- по мере падения напора струя подходит к бочке, поэтому середина лужи — между ними
			local base = Vector3.new(card.pos.X, stop.Y, card.pos.Z)
			local mid = stop:Lerp(base, 0.3)
			local floor = workspace:Raycast(mid + Vector3.new(0, 0.5, 0), Vector3.new(0, -1.2, 0), params)
			jet.spill = spillAt(card, if floor and floor.Normal.Y > 0.7 then floor.Position else stop)
		end
	end
	jet.beam.Enabled = true
	if jet.spill then
		local out = math.max(0, card.full - level) / card.height * card.volume
		grow(jet.spill, math.min(14, 0.8 + 1.5 * out ^ 0.375 * (if #card.jets > 2 then 0.75 else 1)))
	end
	if (jet.stop - camera).Magnitude < 45 and math.random() < 0.5 then -- брызги там, где струя бьёт в пол
		local s = 0.05 + math.random() * 0.05
		FX.chip(jet.stop + Vector3.new(0, 0.06, 0), Vector3.new(math.random() - 0.5, 0.9, math.random() - 0.5) * 5, Vector3.new(s, s, s), card.look.jet, Enum.Material.SmoothPlastic, { life = 0.35 })
	end
end

local function add(value: Instance)
	local card = value :: ObjectValue
	if cards[card] then
		return
	end
	cards[card] = {
		kind = card.Name, look = LOOK[card.Name] or LOOK.Water, jets = {}, flames = {},
		pos = card:GetAttribute("Pos"), bottom = card:GetAttribute("Bottom"), height = card:GetAttribute("Height"),
		full = card:GetAttribute("Full"), volume = card:GetAttribute("Volume"), wide = card:GetAttribute("Wide"),
	}
end

local function forget(value: Instance)
	local card = cards[value]
	if not card then
		return
	end
	cards[value] = nil
	for _, jet in card.jets do
		jet.beam:Destroy()
		jet.a0:Destroy()
		jet.a1:Destroy()
		if jet.spill then
			jet.spill.part:Destroy()
		end
	end
	for _, b in card.flames do
		quench(b)
	end
end

local function stepCard(value: Instance, card, camera: Vector3)
	local level = value:GetAttribute("Level") or card.bottom
	for i = 1, 10 do
		local hole = value:GetAttribute("H" .. i)
		if not hole then
			break
		end
		drain(card, i, hole, value:GetAttribute("S" .. i) or 1, level, camera)
	end
	if value:GetAttribute("Fire") then
		if not card.flames[1] then
			Audio.at(Sounds.Ignite, card.pos, { max = 160, min = 12 })
			card.flames[1] = blaze(Vector3.new(card.pos.X, card.bottom, card.pos.Z), card.wide + 1.8, math.huge)
			card.torches = 0
		end
		-- дыры выше уровня: пары горят факелами
		for i = 1, 10 do
			local hole = value:GetAttribute("H" .. i)
			if hole and hole.Position.Y > level and not card.flames[i + 1] and card.torches < 4 then
				card.torches += 1
				card.flames[i + 1] = blaze(hole.Position + hole.LookVector * 0.5 - Vector3.new(0, 0.3, 0), 1, math.huge)
			end
		end
	elseif card.flames[1] then
		for _, b in card.flames do
			quench(b)
		end
		table.clear(card.flames)
	end
	if value:GetAttribute("Dead") and not card.dead then
		card.dead = true
		for _, jet in card.jets do
			jet.beam.Enabled = false
			if jet.spill then -- топливо выгорело, осталось чёрное пятно
				jet.spill.part.Color = Color3.fromRGB(18, 16, 15)
				jet.spill.part.Reflectance = 0
				jet.spill.part.Transparency = 0.15
			end
		end
	end
end

local wait = 0
function Leaks.step(dt: number)
	stepFire(os.clock())
	wait += dt
	if wait < 0.12 then
		return
	end
	wait = 0
	local camera = workspace.CurrentCamera.CFrame.Position
	params.FilterDescendantsInstances = { FX.Folder, State.at("Characters") }
	for value, card in cards do
		stepCard(value, card, camera)
	end
end

-- Новый раунд: земля больше не горит
function Leaks.calm()
	for _, b in blazes do
		if b.till < math.huge then
			quench(b)
		end
	end
end

function Leaks.start()
	local links = {}
	State.Hall:Connect(function()
		for _, link in links do
			link:Disconnect()
		end
		table.clear(links)
		for card in table.clone(cards) do
			forget(card)
		end
		if State.hall() == 0 then
			return
		end
		local folder = ReplicatedStorage:WaitForChild("Hall" .. State.hall()):WaitForChild("Tanks")
		table.insert(links, folder.ChildAdded:Connect(add))
		table.insert(links, folder.ChildRemoved:Connect(forget))
		for _, card in folder:GetChildren() do
			add(card)
		end
	end)
	Net.on("Blaze", function(pos: Vector3, radius: number, len: number)
		blaze(pos, radius, os.clock() + len)
	end)
end

return Leaks
