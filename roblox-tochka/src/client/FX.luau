--[[
	Эффекты из кубиков: крошка, искры, гильзы, капли и лужи, вспышки, дым, взрыв, протечки.
	Детали берутся из запаса и возвращаются в него, поэтому перестрелка не засоряет память.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)

local FX = {}

local folder = Instance.new("Folder")
folder.Name = "Effects"
folder.Parent = workspace
FX.Folder = folder

local AWAY = CFrame.new(0, -5000, 0)
local GRAVITY = Vector3.new(0, -70, 0)
local rng = Random.new()

local function newPart(name: string): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CFrame = AWAY
	p.Parent = folder
	return p
end
FX.part = newPart

local params = RaycastParams.new()
params.FilterType = Enum.RaycastFilterType.Exclude
params.CollisionGroup = "Bullets"
local function ignore()
	params.FilterDescendantsInstances = { folder, workspace:FindFirstChild("Characters") :: Instance, workspace.CurrentCamera :: Instance }
end

local function spread(dir: Vector3, k: number): Vector3
	return (dir + rng:NextUnitVector() * k).Unit
end

-- Пятна и пробоины: кольцо деталей, старые используются заново ----------------

local function ring(count: number, name: string)
	local list, at = {}, 0
	return function(): Part
		at = at % count + 1
		if not list[at] then
			list[at] = newPart(name)
		end
		return list[at]
	end
end

local nextHole = ring(150, "Hole")
local nextSplat = ring(130, "Splat")

local function onSurface(pos: Vector3, normal: Vector3): CFrame
	local up = if math.abs(normal.Y) > 0.95 then Vector3.xAxis else Vector3.yAxis
	return CFrame.lookAt(pos, pos + normal, up) * CFrame.Angles(0, 0, rng:NextNumber(0, 6.28))
end

-- Далеко от камеры мелочь не разглядеть, там её делаем меньше
local function tooFar(pos: Vector3): boolean
	local camera = workspace.CurrentCamera
	return camera ~= nil and (camera.CFrame.Position - pos).Magnitude > 110
end

function FX.hole(pos: Vector3, normal: Vector3, color: Color3, size: number)
	local p = nextHole()
	p.Size = Vector3.new(size, size, 0.03)
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Transparency = 0
	p.CFrame = onSurface(pos + normal * 0.005, normal)
end

function FX.splat(pos: Vector3, normal: Vector3, size: number, color: Color3)
	local p = nextSplat()
	p.Size = Vector3.new(size, size * rng:NextNumber(0.6, 1), 0.04)
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Reflectance = 0.06
	p.Transparency = 0.05
	p.CFrame = onSurface(pos + normal * 0.012, normal)
	TweenService:Create(p, TweenInfo.new(4, Enum.EasingStyle.Linear, Enum.EasingDirection.In, 0, false, Config.Gore.SplatTime), { Transparency = 1 }):Play()
end

-- Лужа медленно растекается по полу
function FX.puddle(pos: Vector3, size: number, color: Color3, time: number, material: Enum.Material?)
	ignore()
	local floor = workspace:Raycast(pos + Vector3.new(0, 0.6, 0), Vector3.new(0, -9, 0), params)
	if not floor or floor.Normal.Y < 0.7 then
		return
	end
	local p = newPart("Puddle")
	p.Shape = Enum.PartType.Cylinder
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.Reflectance = 0.12
	p.Transparency = 0.08
	p.Size = Vector3.new(0.05, 0.2, 0.2)
	p.CFrame = CFrame.new(floor.Position + Vector3.new(0, 0.03, 0)) * CFrame.Angles(0, rng:NextNumber(0, 6), math.pi / 2)
	TweenService:Create(p, TweenInfo.new(time * 0.25, Enum.EasingStyle.Quad), { Size = Vector3.new(0.05, size, size) }):Play()
	task.delay(time, function()
		TweenService:Create(p, TweenInfo.new(3), { Transparency = 1 }):Play()
		task.wait(3)
		p:Destroy()
	end)
end

--[[
	Жидкость вытекает из раны. Сначала натекает пятно прямо под ней, потом из него
	выползают языки. Каждый язык сам ищет пол под собой, поэтому на лестнице жидкость
	спускается по ступеням, а у края стены останавливается. Деталь появляется, только
	когда до неё дошла очередь.
]]
local pools: { Part } = {}
local MAX_POOLS = 130

local function floorUnder(pos: Vector3, reach: number)
	local hit = workspace:Raycast(pos + Vector3.new(0, 0.5, 0), Vector3.new(0, -reach - 0.5, 0), params)
	return if hit and hit.Normal.Y > 0.6 then hit else nil
end

local function pool(at: RaycastResult, size: number, color: Color3, time: number)
	local p = table.remove(pools, if #pools >= MAX_POOLS then 1 else #pools + 1) or newPart("Puddle")
	p.Shape = Enum.PartType.Cylinder
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Reflectance = 0.16
	p.Transparency = 0.04
	p.Size = Vector3.new(0.04, 0.15, 0.15)
	-- пятна лежат на чуть разной высоте, иначе края мерцают
	local lift = 0.02 + rng:NextNumber(0, 0.018)
	p.CFrame = CFrame.lookAt(at.Position + at.Normal * lift, at.Position + at.Normal, Vector3.xAxis) * CFrame.Angles(0, math.pi / 2, 0)
	table.insert(pools, p)
	TweenService:Create(p, TweenInfo.new(time, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Size = Vector3.new(0.04, size, size) }):Play()
	-- со временем темнеет и перестаёт блестеть
	TweenService:Create(p, TweenInfo.new(50, Enum.EasingStyle.Linear, Enum.EasingDirection.In, 0, false, time), { Color = color:Lerp(Color3.new(0.06, 0.01, 0.01), 0.55), Reflectance = 0.02 }):Play()
end

function FX.bleed(part: BasePart, at: CFrame, power: number)
	if not Config.Gore.Fluids or not State.settings.fluids then
		return
	end
	local color = Config.Gore.Color:Lerp(Color3.new(0.05, 0, 0), 0.22)
	local time = Config.Gore.BleedTime
	task.spawn(function()
		-- пока тело падает, капает; лужа начинается, когда оно легло
		local begin = os.clock()
		while part.Parent and os.clock() - begin < 1.7 do
			local cf = part.CFrame * at
			FX.drops(cf.Position, cf.LookVector, 1, 4, 0.8)
			task.wait(0.12)
		end
		if not part.Parent or not Config.Gore.Pools then
			return
		end
		ignore()
		local wound = (part.CFrame * at).Position
		local base = floorUnder(wound, 7)
		if not base then
			return
		end
		pool(base, rng:NextNumber(1.7, 2.3) * power, color, time)
		local arms = {}
		local first = rng:NextNumber(0, 6.28)
		local count = if power > 0.8 then 4 else 2
		for i = 1, count do
			table.insert(arms, { angle = first + i * 6.28 / count + rng:NextNumber(-0.5, 0.5), pos = base.Position, alive = true })
		end
		for ring = 1, 4 do
			task.wait(time / 5)
			if not part.Parent then
				return
			end
			ignore()
			for _, arm in arms do
				if not arm.alive then
					continue
				end
				arm.angle += rng:NextNumber(-0.45, 0.45)
				local step = Vector3.new(math.cos(arm.angle), 0, math.sin(arm.angle)) * rng:NextNumber(0.4, 0.75) * power
				local from = arm.pos + Vector3.new(0, 0.12, 0)
				if workspace:Raycast(from, step * 1.3, params) then
					arm.alive = false -- упёрлась в стену
					continue
				end
				local ground = floorUnder(arm.pos + step, 6)
				if not ground then
					arm.alive = false
					continue
				end
				if arm.pos.Y - ground.Position.Y > 0.4 then -- стекает с уступа
					FX.drops(arm.pos + step, Vector3.new(0, -1, 0), 3, 2, 0.9)
				end
				arm.pos = ground.Position
				pool(ground, rng:NextNumber(1.1, 1.7) * power * (1 - ring * 0.13), color, time * 0.5)
			end
		end
	end)
end

-- Летящие кубики -----------------------------------------------------------------

local chips = {}
local spare: { Part } = {}
local MAX_CHIPS = 240

export type Chip = { life: number?, bounce: number?, splat: Color3?, spin: number?, sound: any?, gravity: number?, fade: boolean? }

function FX.chip(pos: Vector3, vel: Vector3, size: Vector3, color: Color3, material: Enum.Material, o: Chip?)
	if #chips >= MAX_CHIPS then
		return
	end
	local opts: Chip = o or {}
	local p = table.remove(spare) or newPart("Chip")
	p.Size = size
	p.Color = color
	p.Material = material
	p.Transparency = 0
	table.insert(chips, {
		part = p,
		pos = pos,
		vel = vel,
		rot = CFrame.Angles(rng:NextNumber(0, 6), rng:NextNumber(0, 6), 0),
		axis = rng:NextUnitVector(),
		spin = opts.spin or 12,
		life = opts.life or 0.8,
		age = 0,
		bounce = opts.bounce or 0.3,
		splat = opts.splat,
		sound = opts.sound,
		gravity = opts.gravity or 1,
		size = size,
		rest = false,
	})
end

local moved: { BasePart } = {}
local places: { CFrame } = {}

function FX.step(dt: number)
	dt = math.min(dt, 0.05)
	ignore()
	table.clear(moved)
	table.clear(places)
	for i = #chips, 1, -1 do
		local c = chips[i]
		c.age += dt
		local done = c.age > c.life
		if not done and not c.rest then
			c.vel += GRAVITY * (dt * c.gravity)
			local delta = c.vel * dt
			local hit = workspace:Raycast(c.pos, delta * 1.05, params)
			if hit then
				if c.splat then
					FX.splat(hit.Position, hit.Normal, c.size.X * rng:NextNumber(1.8, 3.2), c.splat)
					done = true
				else
					local n = hit.Normal
					c.vel = (c.vel - n * (2 * c.vel:Dot(n))) * c.bounce
					c.pos = hit.Position + n * (c.size.Y * 0.5)
					c.spin *= 0.6
					if c.sound then
						Audio.at(c.sound, c.pos, { max = 26, min = 3, wall = false })
						c.sound = nil
					end
					if c.vel.Magnitude < 2.4 and n.Y > 0.6 then
						c.rest = true
					end
				end
			else
				c.pos += delta
			end
			c.rot = CFrame.fromAxisAngle(c.axis, c.spin * dt) * c.rot
		end
		if done then
			c.part.CFrame = AWAY
			table.insert(spare, c.part)
			table.remove(chips, i)
		else
			local left = c.life - c.age
			if left < 0.25 then
				c.part.Size = c.size * math.max(0.08, left / 0.25)
			end
			table.insert(moved, c.part)
			table.insert(places, CFrame.new(c.pos) * c.rot)
		end
	end
	if #moved > 0 then
		workspace:BulkMoveTo(moved, places, Enum.BulkMoveMode.FireCFrameChanged)
	end
end

-- Дым и пыль -----------------------------------------------------------------------

local puffs, puffAt = {}, 0
local function puff(pos: Vector3, normal: Vector3, color: Color3, size: number, count: number, life: number, speed: number)
	puffAt = puffAt % 18 + 1
	local p = puffs[puffAt]
	if not p then
		local spot = Instance.new("Attachment")
		spot.Name = "Puff"
		spot.Parent = workspace.Terrain
		local e = Instance.new("ParticleEmitter")
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"
		e.Rate = 0
		e.LightInfluence = 1
		e.Rotation = NumberRange.new(0, 360)
		e.RotSpeed = NumberRange.new(-40, 40)
		e.Drag = 4
		e.SpreadAngle = Vector2.new(28, 28)
		e.Parent = spot
		p = { spot = spot, e = e }
		puffs[puffAt] = p
	end
	p.spot.WorldCFrame = CFrame.lookAt(pos, pos + normal, if math.abs(normal.Y) > 0.95 then Vector3.xAxis else Vector3.yAxis) * CFrame.Angles(-math.pi / 2, 0, 0)
	local e = p.e
	e.Color = ColorSequence.new(color)
	e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, size * 0.3), NumberSequenceKeypoint.new(1, size) })
	e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.45), NumberSequenceKeypoint.new(1, 1) })
	e.Lifetime = NumberRange.new(life * 0.6, life)
	e.Speed = NumberRange.new(speed * 0.4, speed)
	e.Acceleration = Vector3.new(0, 1.4, 0)
	e:Emit(count)
end
FX.puff = puff

-- Попадание пули в мир ---------------------------------------------------------------

local GREY = Color3.fromRGB(40, 38, 36)
function FX.impact(pos: Vector3, normal: Vector3, kind: string, color: Color3, dir: Vector3, power: number)
	Audio.at(Sounds.Impact[kind] or Sounds.Impact.stone, pos, { max = 130, min = 6 })
	local out = (normal * 1.4 - dir * 0.4).Unit
	local n = if tooFar(pos) then 1 else math.floor(4 + power * 3)
	if kind == "metal" then
		FX.hole(pos, normal, Color3.fromRGB(28, 28, 30), 0.13)
		for _ = 1, n + 3 do
			FX.chip(pos, spread(out, 0.8) * rng:NextNumber(14, 34), Vector3.new(0.045, 0.045, 0.12), Color3.fromRGB(255, 196, 96), Enum.Material.Neon, { life = rng:NextNumber(0.15, 0.4), bounce = 0.4 })
		end
		return
	elseif kind == "glass" then
		FX.hole(pos, normal, Color3.fromRGB(225, 240, 246), 0.24)
		for _ = 1, n + 4 do
			local s = rng:NextNumber(0.05, 0.14)
			FX.chip(pos, spread(out, 0.9) * rng:NextNumber(5, 14), Vector3.new(s, s * 0.3, s), Color3.fromRGB(200, 226, 236), Enum.Material.Glass, { life = 1 })
		end
		return
	elseif kind == "dirt" or kind == "snow" then
		puff(pos, normal, color, 1.7, 5, 0.7, 7)
		for _ = 1, n do
			local s = rng:NextNumber(0.06, 0.16)
			FX.chip(pos, spread(out, 0.5) * rng:NextNumber(6, 16), Vector3.new(s, s, s), color, Enum.Material.Sand, { life = 0.8 })
		end
		return
	end
	FX.hole(pos, normal, if kind == "wood" then Color3.fromRGB(54, 34, 20) else GREY, 0.17)
	if kind ~= "cloth" then
		puff(pos, normal, color:Lerp(Color3.new(1, 1, 1), 0.25), 1.2 + power * 0.4, 4, 0.8, 6)
	end
	for _ = 1, n do
		local s = rng:NextNumber(0.05, 0.15)
		FX.chip(pos, spread(out, 0.7) * rng:NextNumber(6, 18), if kind == "wood" then Vector3.new(s * 0.5, s * 0.5, s * 2.4) else Vector3.new(s, s, s), color, if kind == "wood" then Enum.Material.Wood else Enum.Material.Concrete, { life = 1 })
	end
end

function FX.sparks(pos: Vector3, dir: Vector3)
	for _ = 1, 6 do
		FX.chip(pos, spread(dir, 0.35) * rng:NextNumber(18, 40), Vector3.new(0.04, 0.04, 0.16), Color3.fromRGB(255, 210, 120), Enum.Material.Neon, { life = 0.25 })
	end
end

-- Жидкость из бойца: кубические капли, которые оставляют квадратные следы ---------------

function FX.drops(pos: Vector3, dir: Vector3, count: number, speed: number, size: number?)
	if not Config.Gore.Fluids or not State.settings.fluids then
		puff(pos, dir, Color3.fromRGB(190, 180, 168), 0.9, 4, 0.5, 5)
		return
	end
	local color = Config.Gore.Color
	if tooFar(pos) then
		count = math.ceil(count * 0.3)
	end
	for _ = 1, count do
		local s = rng:NextNumber(0.06, 0.15) * (size or 1)
		local tone = color:Lerp(Color3.new(0.05, 0, 0), rng:NextNumber(0, 0.3))
		FX.chip(pos, spread(dir, 0.55) * rng:NextNumber(speed * 0.35, speed), Vector3.new(s, s, s), tone, Enum.Material.SmoothPlastic, { life = 1.6, splat = tone, spin = 8 })
	end
end

-- Дульная вспышка --------------------------------------------------------------------

local flashes, flashAt = {}, 0
function FX.muzzle(cf: CFrame, power: number, quiet: boolean?, inView: boolean?)
	local pos = cf.Position
	puff(pos, cf.LookVector, Color3.fromRGB(196, 192, 184), (if inView then 0.5 else 1.1) * (0.7 + power * 0.3), if quiet then 2 else 3, 0.6, 5)
	if quiet then
		return
	end
	flashAt = flashAt % 10 + 1
	local f = flashes[flashAt]
	if not f then
		f = { newPart("Flash"), newPart("Flash"), newPart("Flash") }
		for _, p in f do
			p.Material = Enum.Material.Neon
		end
		local light = Instance.new("PointLight")
		light.Color = Color3.fromRGB(255, 190, 110)
		light.Shadows = false
		light.Parent = f[1]
		f.light = light
		flashes[flashAt] = f
	end
	local k = (0.8 + power * 0.35) * rng:NextNumber(0.75, 1.2) * (if inView then 0.55 else 1)
	local spin = rng:NextNumber(0, 1.57)
	f[1].Size = Vector3.new(0.16, 0.16, 1) * k
	f[2].Size = Vector3.new(0.62, 0.1, 0.24) * k
	f[3].Size = Vector3.new(0.1, 0.62, 0.24) * k
	f[1].Color = Color3.fromRGB(255, 240, 190)
	f[2].Color = Color3.fromRGB(255, 196, 96)
	f[3].Color = Color3.fromRGB(255, 196, 96)
	f[1].CFrame = cf * CFrame.new(0, 0, -0.5 * k)
	f[2].CFrame = cf * CFrame.new(0, 0, -0.14 * k) * CFrame.Angles(0, 0, spin)
	f[3].CFrame = f[2].CFrame
	f.light.Brightness = 3.2 + power
	f.light.Range = 11 + power * 3
	f.light.Enabled = true
	local token = {}
	f.token = token
	task.delay(0.045, function()
		if f.token == token then
			f.light.Enabled = false
			for i = 1, 3 do
				f[i].CFrame = AWAY
			end
		end
	end)
end

function FX.shell(cf: CFrame, vel: Vector3, big: boolean?)
	local k = if big then 1.4 else 1
	FX.chip(cf.Position, vel, Vector3.new(0.042, 0.042, 0.13) * k, Color3.fromRGB(206, 162, 74), Enum.Material.Metal, { life = 3.5, bounce = 0.42, spin = 26, sound = Sounds.Shell })
end

-- Протечки: пробитая бочка или труба ---------------------------------------------------

local LIQUID = {
	Water = { Color3.fromRGB(96, 146, 176), Enum.Material.Glass },
	Oil = { Color3.fromRGB(24, 22, 20), Enum.Material.SmoothPlastic },
	Fuel = { Color3.fromRGB(176, 132, 40), Enum.Material.Glass },
}
local leaks = 0
function FX.leak(pos: Vector3, normal: Vector3, kind: string)
	if leaks > 7 then
		return
	end
	leaks += 1
	if kind == "Steam" then
		Audio.at(Sounds.Steam, pos, { max = 60 })
		task.spawn(function()
			for _ = 1, 26 do
				puff(pos, normal, Color3.fromRGB(236, 238, 240), 2.6, 3, 1.1, 16)
				task.wait(0.09)
			end
			leaks -= 1
		end)
		return
	end
	local look = LIQUID[kind] or LIQUID.Water
	Audio.at(Sounds.Leak, pos, { max = 45, volume = 0.7 })
	task.spawn(function()
		task.delay(0.6, FX.puddle, pos + normal * 1.4, rng:NextNumber(3.4, 5), look[1], 34, look[2])
		local total = 90
		for i = 1, total do
			local pressure = 1 - i / total
			local s = rng:NextNumber(0.1, 0.18)
			FX.chip(pos + normal * 0.08, normal * (2 + 7 * pressure) + Vector3.new(rng:NextNumber(-0.5, 0.5), 0, rng:NextNumber(-0.5, 0.5)), Vector3.new(s, s, s), look[1], look[2], { life = 1.4, splat = look[1], spin = 4 })
			task.wait(0.05)
		end
		leaks -= 1
	end)
end

-- Взрыв заряда ----------------------------------------------------------------------------

function FX.blast(pos: Vector3, radius: number)
	local camera = workspace.CurrentCamera
	local dist = if camera then (camera.CFrame.Position - pos).Magnitude else 0
	Audio.at(Sounds.Explosion, pos, { volume = 2.2, max = 1200, min = 60, late = true })
	Audio.at(Sounds.ExplosionFar, pos, { volume = 1, max = 1200, min = 90, late = true })
	task.delay(0.6 + dist / 1150, function()
		Audio.at(Sounds.Debris, pos, { volume = 1.2, max = 260, min = 20 })
	end)

	local core = newPart("Blast")
	core.Material = Enum.Material.Neon
	core.Color = Color3.fromRGB(255, 236, 190)
	core.Size = Vector3.new(4, 4, 4)
	core.CFrame = CFrame.new(pos + Vector3.new(0, 2, 0)) * CFrame.Angles(0.5, 0.7, 0.3)
	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(255, 186, 110)
	light.Brightness = 14
	light.Range = 60
	light.Parent = core
	TweenService:Create(core, TweenInfo.new(0.28, Enum.EasingStyle.Quad), { Size = Vector3.one * radius * 0.42, Transparency = 1 }):Play()
	TweenService:Create(light, TweenInfo.new(0.9), { Brightness = 0 }):Play()
	task.delay(1, core.Destroy, core)

	for i = 1, 26 do -- огненные кубы остывают в дым
		local cube = newPart("Fire")
		cube.Material = Enum.Material.Neon
		cube.Color = Color3.fromRGB(255, rng:NextInteger(120, 210), 60)
		local s = rng:NextNumber(2, 5)
		cube.Size = Vector3.one * s
		local dir = spread(Vector3.new(0, 0.7, 0), 1)
		cube.CFrame = CFrame.new(pos + dir * 2) * CFrame.Angles(rng:NextNumber(0, 6), rng:NextNumber(0, 6), 0)
		local reach = rng:NextNumber(0.12, 0.42) * radius
		local time = rng:NextNumber(0.7, 1.5)
		TweenService:Create(cube, TweenInfo.new(time, Enum.EasingStyle.Quint), { CFrame = CFrame.new(pos + dir * reach + Vector3.new(0, reach * 0.4, 0)) * CFrame.Angles(rng:NextNumber(0, 9), rng:NextNumber(0, 9), 0), Size = Vector3.one * s * 1.6 }):Play()
		task.delay(0.12 + i * 0.012, function()
			cube.Material = Enum.Material.SmoothPlastic
			TweenService:Create(cube, TweenInfo.new(time), { Color = Color3.fromRGB(46, 43, 41), Transparency = 1 }):Play()
			task.wait(time + 0.1)
			cube:Destroy()
		end)
	end
	for _ = 1, 46 do
		local s = rng:NextNumber(0.15, 0.7)
		FX.chip(pos + Vector3.new(0, 1, 0), spread(Vector3.yAxis, 1.1) * rng:NextNumber(24, 72), Vector3.new(s, s, s), Color3.fromRGB(92, 84, 76), Enum.Material.Concrete, { life = rng:NextNumber(1.6, 3.4), bounce = 0.35 })
	end
	for k = 0, 8 do
		task.delay(k * 0.18, puff, pos + Vector3.new(rng:NextNumber(-4, 4), 2, rng:NextNumber(-4, 4)), Vector3.yAxis, Color3.fromRGB(62, 58, 55), 15, 5, 4.5, 14)
	end
	FX.scorch(pos, 16)
end

-- Граната: резкая вспышка, осколки, столб пыли и копоть. Меньше и суше, чем заряд
function FX.frag(pos: Vector3)
	Audio.at(Sounds.Explosion, pos, { volume = 1.9, max = 900, min = 38, late = true, pitch = 1.22 })
	Audio.at(Sounds.Debris, pos, { volume = 0.7, max = 150, min = 12, pitch = 1.2 })
	local core = newPart("Blast")
	core.Material = Enum.Material.Neon
	core.Color = Color3.fromRGB(255, 226, 170)
	core.Shape = Enum.PartType.Ball
	core.Size = Vector3.one
	core.CFrame = CFrame.new(pos + Vector3.new(0, 0.6, 0))
	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(255, 190, 120)
	light.Brightness = 11
	light.Range = 34
	light.Parent = core
	TweenService:Create(core, TweenInfo.new(0.16, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Size = Vector3.one * 7, Transparency = 1 }):Play()
	TweenService:Create(light, TweenInfo.new(0.4), { Brightness = 0 }):Play()
	task.delay(0.5, core.Destroy, core)
	for _ = 1, 26 do -- осколки
		FX.chip(pos + Vector3.new(0, 0.3, 0), spread(Vector3.new(0, 0.55, 0), 1.1) * rng:NextNumber(46, 95), Vector3.new(0.05, 0.05, 0.22), Color3.fromRGB(255, 190, 92), Enum.Material.Neon, { life = rng:NextNumber(0.2, 0.55), bounce = 0.45, gravity = 0.6 })
	end
	for _ = 1, 20 do
		local s = rng:NextNumber(0.08, 0.3)
		FX.chip(pos + Vector3.new(0, 0.3, 0), spread(Vector3.yAxis, 0.9) * rng:NextNumber(14, 38), Vector3.new(s, s, s), Color3.fromRGB(96, 88, 78), Enum.Material.Concrete, { life = rng:NextNumber(1.2, 2.4), bounce = 0.3 })
	end
	puff(pos, Vector3.yAxis, Color3.fromRGB(120, 112, 102), 8, 9, 2.6, 16)
	for i = 0, 3 do
		local a = i * 1.57 + rng:NextNumber(0, 1)
		task.delay(0.05 + i * 0.05, puff, pos + Vector3.new(0, 0.4, 0), Vector3.new(math.cos(a), 0.35, math.sin(a)), Color3.fromRGB(92, 87, 80), 6, 5, 2.2, 15)
	end
	FX.scorch(pos, 6.5)
end

function FX.flash(pos: Vector3)
	Audio.at(Sounds.Explosion, pos, { volume = 1.5, max = 700, min = 40, late = true, pitch = 1.9 })
	local core = newPart("Blast")
	core.Material = Enum.Material.Neon
	core.Color = Color3.new(1, 1, 1)
	core.Shape = Enum.PartType.Ball
	core.Size = Vector3.one * 2
	core.CFrame = CFrame.new(pos + Vector3.new(0, 0.6, 0))
	local light = Instance.new("PointLight")
	light.Brightness = 30
	light.Range = 60
	light.Parent = core
	TweenService:Create(core, TweenInfo.new(0.12), { Size = Vector3.one * 5, Transparency = 1 }):Play()
	TweenService:Create(light, TweenInfo.new(0.3), { Brightness = 0 }):Play()
	task.delay(0.4, core.Destroy, core)
	for _ = 1, 16 do
		FX.chip(pos + Vector3.new(0, 0.3, 0), spread(Vector3.yAxis, 1) * rng:NextNumber(16, 44), Vector3.new(0.05, 0.05, 0.12), Color3.new(1, 1, 0.9), Enum.Material.Neon, { life = rng:NextNumber(0.3, 0.8), bounce = 0.5 })
	end
	puff(pos, Vector3.yAxis, Color3.fromRGB(226, 226, 222), 4.5, 8, 1.8, 7)
end

-- Подпалина держится три раунда. Рваный край — из лучей разной длины вокруг чёрного пятна
local scorches = {}
function FX.scorch(pos: Vector3, size: number)
	ignore()
	local floor = workspace:Raycast(pos + Vector3.new(0, 1.2, 0), Vector3.new(0, -9, 0), params)
	if not floor or floor.Normal.Y < 0.7 then
		return
	end
	local parts = {}
	local base = CFrame.lookAt(floor.Position + floor.Normal * 0.02, floor.Position + floor.Normal, Vector3.xAxis)
	local function blot(cf: CFrame, w: number, l: number, tone: number, clear: number)
		local p = newPart("Scorch")
		p.Shape = Enum.PartType.Block
		p.Material = Enum.Material.Slate
		p.Color = Color3.fromRGB(tone, tone, tone - 1)
		p.Transparency = clear
		p.Size = Vector3.new(w, l, 0.03)
		p.CFrame = cf
		table.insert(parts, p)
	end
	for i = 0, 3 do
		blot(base * CFrame.new(0, 0, -i * 0.004) * CFrame.Angles(0, 0, i * 0.785 + 0.2), size * 0.42, size * 0.42, 14, 0.06)
	end
	for i = 1, 14 do
		local a = i / 14 * 6.283 + rng:NextNumber(-0.2, 0.2)
		local l = size * rng:NextNumber(0.16, 0.34)
		blot(base * CFrame.Angles(0, 0, a) * CFrame.new(0, size * 0.18 + l / 2, -0.016 - i * 0.002), size * rng:NextNumber(0.05, 0.12), l, 22, rng:NextNumber(0.25, 0.55))
	end
	table.insert(scorches, { parts = parts, round = State.match:GetAttribute("Round") or 1 })
end

function FX.newRound()
	local round = State.match:GetAttribute("Round") or 1
	for i = #scorches, 1, -1 do
		if round >= scorches[i].round + 3 or round < scorches[i].round or #scorches > 14 and i == 1 then
			for _, p in scorches[i].parts do
				p:Destroy()
			end
			table.remove(scorches, i)
		end
	end
end

-- Разлетевшееся хрупкое: { CFrame, Size, Color } на каждую деталь
local DUST = { wood = Color3.fromRGB(150, 124, 92), tile = Color3.fromRGB(196, 194, 186) }
local MATTER = { glass = Enum.Material.Glass, lamp = Enum.Material.Glass, wood = Enum.Material.Wood, tile = Enum.Material.CeramicTiles }
function FX.smash(kind: string, list: { any }, dir: Vector3)
	local heard = 0
	for _, item in list do
		local cf, size, color = item[1], item[2], item[3]
		local pos = cf.Position
		if heard < 3 then
			heard += 1
			Audio.at(Sounds.Impact[if kind == "wood" then "wood" elseif kind == "tile" then "stone" else "glass"], pos, { max = 150, min = 9, volume = if size.Magnitude > 4 then 1.5 else 1, pitch = rng:NextNumber(0.85, 1.15) })
		end
		-- дальше ста метров хватает пары кусков, вблизи лист рассыпается целиком
		local area = size.Magnitude
		local count = math.clamp(math.floor(area * area * 0.9), 1, if tooFar(pos) then 3 elseif #list > 8 then 6 else 22)
		if area < 2.4 and kind == "glass" then
			count = 2
		end
		if DUST[kind] then
			puff(pos, Vector3.yAxis, DUST[kind], 2.4, 5, 1, 6)
		end
		for n = 1, count do
			local at = cf * Vector3.new(rng:NextNumber(-0.42, 0.42) * size.X, rng:NextNumber(-0.42, 0.42) * size.Y, rng:NextNumber(-0.42, 0.42) * size.Z)
			local s = math.clamp(area / math.sqrt(count) * rng:NextNumber(0.25, 0.6), 0.07, 0.9)
			local shape = if kind == "wood" then Vector3.new(s * 0.22, s * 0.12, s * 1.9) else Vector3.new(s, 0.05, s * rng:NextNumber(0.5, 1))
			local push = if dir.Magnitude > 0 then dir * rng:NextNumber(1, 9) else rng:NextUnitVector() * rng:NextNumber(8, 26)
			FX.chip(at, push + rng:NextUnitVector() * 2.4, shape, if kind == "lamp" then Color3.fromRGB(214, 218, 220) else color, MATTER[kind], { life = rng:NextNumber(1.6, 3.4), bounce = 0.22, spin = 7, sound = if n <= 2 and kind ~= "wood" then Sounds.Impact.glass else nil })
		end
		if kind == "lamp" then
			FX.sparks(pos, Vector3.new(0, -1, 0))
		end
	end
end

function FX.clear()
	for _, s in scorches do
		for _, p in s.parts do
			p:Destroy()
		end
	end
	table.clear(scorches)
	for _, p in folder:GetChildren() do
		if p.Name == "Puddle" or p.Name == "Corpse" then
			p:Destroy()
			table.clear(pools)
		elseif p.Name == "Hole" or p.Name == "Splat" then
			(p :: BasePart).CFrame = AWAY
		end
	end
end

return FX
