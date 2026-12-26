--[[
	Видимые пули. Каждая летит по той же траектории, что и серверная: светящийся брусок
	и тающий след за ним. Пролёт рядом с головой слышно и видно по вздрогнувшей камере.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared", 15)
local Ballistics = require(Shared:WaitForChild("Ballistics", 10))
local Sounds = require(Shared:WaitForChild("Sounds", 10))
local Weapons = require(Shared:WaitForChild("Weapons", 10))
local Audio = require(script.Parent:WaitForChild("Audio", 10))
local FX = require(script.Parent:WaitForChild("FX", 10))
local Cam = require(script.Parent:WaitForChild("Cam", 10))
local Remains = require(script.Parent:WaitForChild("Remains", 10))
local Ragdoll = require(script.Parent:WaitForChild("Ragdoll", 10))
local Water = require(script.Parent:WaitForChild("Water", 10))
local State = require(script.Parent:WaitForChild("State", 10))

local Tracers = {}

local AWAY = CFrame.new(0, -5000, 0)
local flying = {}
local spare = {}
local rangAt = 0

local world = RaycastParams.new()
world.FilterType = Enum.RaycastFilterType.Exclude
world.CollisionGroup = "Bullets"
local bodies = RaycastParams.new()
bodies.FilterType = Enum.RaycastFilterType.Include

local LOOK = {
	Pistol = { 0.08, 1, Color3.fromRGB(255, 214, 140) },
	SMG = { 0.08, 1.2, Color3.fromRGB(255, 206, 128) },
	AR = { 0.09, 1.7, Color3.fromRGB(255, 196, 108) },
	MG = { 0.11, 2.2, Color3.fromRGB(255, 176, 84) },
	Shotgun = { 0.05, 0.6, Color3.fromRGB(255, 190, 110) },
	Rifle = { 0.11, 2.4, Color3.fromRGB(255, 226, 170) },
}

local function take()
	local pair = table.remove(spare)
	if not pair then
		local slug = FX.part("Bullet")
		slug.Material = Enum.Material.Neon
		local wake = FX.part("Wake")
		wake.Material = Enum.Material.Neon
		wake.Color = Color3.fromRGB(230, 226, 214)
		pair = { slug = slug, wake = wake }
	end
	return pair
end

-- muzzle — откуда пуля видна глазом: она вылетает из ствола и плавно выходит на линию прицела
local function launch(def, origin: Vector3, dir: Vector3, seed: number, muzzle: Vector3, own: boolean, mute: boolean)
	if #flying > 90 then
		return
	end
	local look = LOOK[def.Class] or LOOK.AR
	local pair = take()
	pair.slug.Color = look[3]
	pair.slug.Transparency = 0
	table.insert(flying, {
		pair = pair,
		def = def,
		width = look[1],
		length = look[2],
		pos = origin,
		vel = dir * def.Speed,
		shift = muzzle - origin,
		dist = 0,
		seed = seed,
		power = def.Pen,
		bounces = 0,
		rico = 0,
		max = Ballistics.MaxDistance,
		own = own,
		heard = own or mute,
		tail = muzzle,
		trail = {},
		age = 0,
		dead = false,
		fade = 0,
	})
end

function Tracers.fire(def, origin: Vector3, dir: Vector3, seed: number, muzzle: Vector3, own: boolean)
	for i, way in Ballistics.pellets(def, dir, seed) do
		launch(def, origin, way, seed + i - 1, muzzle, own, i > 1) -- свистит одна дробина за всех
	end
end

local function shown(b, pos: Vector3): Vector3
	local k = 1 - math.clamp(b.dist / 45, 0, 1)
	return pos + b.shift * (k * k)
end

local function strike(b, hit: RaycastResult, dir: Vector3)
	local surface = Ballistics.surface(hit.Material)
	local part = hit.Instance :: BasePart
	if Water.at(part) then
		Water.splash(hit.Position, math.clamp(b.def.Damage / 60, 0.3, 2))
		return
	end
	FX.impact(hit.Position, hit.Normal, surface.fx, part.Color, dir, math.clamp(b.def.Damage / 40, 0.35, 2.4), part)
	if part:GetAttribute("Liquid") == "Steam" then -- остальные течи ведёт сервер, рисует Leaks
		FX.steam(hit.Position, hit.Normal)
	end
end

local function advance(b, dt: number)
	local to, vel = Ballistics.step(b.pos, b.vel, dt)
	local from = b.pos
	for _ = 1, 5 do
		local seg = to - from
		if seg.Magnitude < 1e-3 then
			break
		end
		local dir = seg.Unit
		local hit = workspace:Raycast(from, seg, world)
		local body = if b.dist > 5 then workspace:Raycast(from, seg, bodies) else nil
		local stop = if hit then hit.Position else to
		if body and (body.Position - from).Magnitude < (stop - from).Magnitude then
			b.pos = body.Position
			b.dist += (body.Position - from).Magnitude
			b.dead = true
			-- Тело получает импульс как любое тело: конечность дёргается, а
			-- тот, кто тащит человека, чувствует удар через руки.
			Ragdoll.shock(body.Instance :: BasePart, dir, Ballistics.round(b.def).mass * (vel.Magnitude * 0.2))
			return
		end
		local meat = Remains.shot(from, stop, b.def.Damage * math.clamp(1 - b.dist / 900, 0.4, 1), Weapons.tear(b.def))
		if meat and b.def.Pen < 0.7 then -- слабая пуля в теле и остаётся
			b.pos = meat
			b.dead = true
			return
		end
		if not b.heard then
			local camera = workspace.CurrentCamera
			local near, at = Ballistics.pointToSegment(camera.CFrame.Position, from, stop)
			if near < 10 then
				b.heard = true
				Audio.at(Sounds.Whiz, at, { volume = 1.2 - near * 0.07, max = 40, min = 5, wall = false })
				if b.def.Speed > 600 then
					Audio.at(Sounds.Crack, at, { volume = 0.9 - near * 0.05, max = 50, min = 6, wall = false })
				end
				Cam.shake((1 - near / 10) * 0.35)
			end
		end
		b.dist += (stop - from).Magnitude
		if not hit then
			break
		end
		local what, power, thick = Ballistics.interact(hit, dir, b.power, b.seed + b.bounces, b.rico)
		b.bounces += 1
		strike(b, hit, dir)
		if what == "ricochet" then
			local out = Ballistics.reflect(dir, hit.Normal)
			if os.clock() - rangAt > 0.12 then -- очередь по железу не сливается в сплошной звон
				rangAt = os.clock()
				Audio.at(Sounds.Ricochet, hit.Position, { max = 110, min = 7 })
			end
			FX.sparks(hit.Position, out)
			vel = out * (vel.Magnitude * Ballistics.RicochetSpeed)
			b.rico += 1
			b.max = math.min(b.max, b.dist + Ballistics.RicochetReach)
			from = hit.Position + hit.Normal * 0.03
			to = from + out * ((to - hit.Position).Magnitude * Ballistics.RicochetSpeed)
			b.power = power
			b.shift = Vector3.zero
			b.tail = hit.Position
		elseif what == "pass" and b.bounces < 6 then
			b.power = power
			from = hit.Position + dir * (thick + 0.03)
			-- выходное отверстие
			FX.impact(from, dir, Ballistics.surface(hit.Material).fx, (hit.Instance :: BasePart).Color, -dir, 0.6, hit.Instance :: BasePart)
			if (from - hit.Position).Magnitude > (to - hit.Position).Magnitude then
				to = from
			end
		else
			b.pos = hit.Position
			b.dead = true
			return
		end
	end
	b.pos, b.vel = to, vel
	if b.dist > b.max then
		b.dead = true
	end
end

local around: Instance? = nil -- фильтры лучей меняем, только когда сменился зал
local eye: Instance? = nil
function Tracers.step(dt: number)
	if #flying == 0 then
		return
	end
	-- Осколок чужого модуля не имеет права заморозить следы: если шаг сорвался
	-- на одной пуле, остальные всё равно обрабатываются, а сорванная снимается
	-- с привязки. Невозвращённая пуля — это как раз «след висит»: деталь
	-- остаётся висеть в воздухе, потому что в ящик она попадёт только в ветке
	-- дождившейся записи (см. b.fade ниже).
	pcall(Remains.frame)
	dt = math.min(dt, 0.05)
	local characters = State.at("Characters")
	if characters ~= around or workspace.CurrentCamera ~= eye then
		around, eye = characters, workspace.CurrentCamera
		world.FilterDescendantsInstances = { FX.Folder, characters, eye :: Instance }
		bodies.FilterDescendantsInstances = { characters }
	end
	for i = #flying, 1, -1 do
		local b = flying[i]
		b.age += dt
		if not b.dead then
			local ok = pcall(advance, b, dt)
			if not ok or b.age > 6 then
				-- шаг сорвался или пуля забыла умереть: гасим её сами, иначе
				-- деталь навсегда останется висящей в воздухе
				b.dead = true
			end
		else
			b.fade += dt
		end
		local head = shown(b, b.pos)
		-- хвост отстаёт на 0,07 с: по нему видно путь пули
		table.insert(b.trail, { b.age, head })
		while #b.trail > 1 and b.trail[1][1] < b.age - 0.07 do
			b.tail = b.trail[1][2]
			table.remove(b.trail, 1)
		end
		local slug, wake = b.pair.slug, b.pair.wake
		local line = head - b.tail
		if line.Magnitude > 0.2 then
			wake.Size = Vector3.new(0.045, 0.045, line.Magnitude)
			wake.CFrame = CFrame.lookAt(b.tail + line / 2, head)
			wake.Transparency = 0.72 + math.min(0.28, b.fade * 2.2)
		end
		if b.dead then
			slug.CFrame = AWAY
			if b.fade > 0.13 then
				wake.CFrame = AWAY
				table.insert(spare, b.pair)
				table.remove(flying, i)
			end
		else
			slug.Size = Vector3.new(b.width, b.width, b.length)
			local dir = if line.Magnitude > 0.2 then line.Unit else b.vel.Unit
			slug.CFrame = CFrame.lookAt(head - dir * b.length * 0.5, head)
		end
	end
end

function Tracers.clear()
	for _, b in flying do
		b.pair.slug.CFrame = AWAY
		b.pair.wake.CFrame = AWAY
		table.insert(spare, b.pair)
	end
	table.clear(flying)
end

return Tracers
