--[[
	Настоящие пули. Каждая — объект со скоростью, падением и остатком энергии,
	сервер двигает её каждый кадр. Клиент никогда не сообщает «я попал»:
	он присылает только точку и направление выстрела.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Config = require(Shared.Config)
local Ballistics = require(Shared.Ballistics)
local Pose = require(Shared.Pose)
local Net = require(Shared.Net)
local Entities = require(script.Parent.Entities)
local Hitbox = require(script.Parent.Hitbox)
local Damage = require(script.Parent.Damage)
local Smash = require(script.Parent.Smash)
local Breach = require(script.Parent.Breach)
local Tanks = require(script.Parent.Tanks)

local Bullets = {}

-- {с какой дистанции падает урон, где перестаёт, во что превращается}
local FALLOFF = {
	Pistol = { 40, 190, 0.5 },
	SMG = { 45, 210, 0.5 },
	AR = { 90, 380, 0.65 },
	MG = { 100, 420, 0.7 },
	Shotgun = { 26, 130, 0.25 },
	Rifle = { 220, 700, 0.85 },
}

Bullets.broke = function(_ent) end -- пуля что-то разбила
Bullets.struck = function(_part: Instance, _by) end -- пуля попала в дрон, см. Drones

local active = {}

local params = RaycastParams.new()
params.FilterType = Enum.RaycastFilterType.Exclude
params.CollisionGroup = "Bullets"
Bullets.touched = function(_part) end -- попал в мишень полигона
function Bullets.setIgnore(list: { Instance })
	params.FilterDescendantsInstances = list
end

local function falloff(def, dist: number): number
	local f = FALLOFF[def.Class] or FALLOFF.AR
	local k = math.clamp((dist - f[1]) / (f[2] - f[1]), 0, 1)
	return 1 + (f[3] - 1) * k
end

-- Свист рядом с головой пугает
local function whiz(b, from: Vector3, to: Vector3)
	for _, ent in Entities.list do
		if ent.alive and ent ~= b.ent and ent.root and ent.team ~= b.ent.team and not b.scared[ent] then
			local head = Pose.eyeAt(ent.root, ent.crouchK, ent.downK, ent.leanK)
			local dist = Ballistics.pointToSegment(head, from, to)
			if dist < 7 then
				b.scared[ent] = true
				Damage.scare(ent, (1 - dist / 7) * 0.11)
			end
		end
	end
end

local function advance(b, dt: number)
	local to, vel = Ballistics.step(b.pos, b.vel, dt)
	local from = b.pos
	b.t += dt
	for _ = 1, 6 do
		local seg = to - from
		if seg.Magnitude < 1e-3 then
			break
		end
		local dir = seg.Unit
		local wall = workspace:Raycast(from, seg, params)
		local stop = if wall then wall.Position else to
		local hit = Hitbox.cast(from, stop, b.t - b.rewind, b.ent, b.hit)
		local reached = if hit then hit.pos else stop
		whiz(b, from, reached)
		b.dist += (reached - from).Magnitude

		if hit and hit.load then
			-- пулю принял тот, кого держат перед собой: раненого ранит, мёртвое тело просто гасит
			b.hit[hit.ent] = true
			if hit.load.alive then
				Damage.apply(hit.load, {
					amount = b.def.Damage * b.energy * falloff(b.def, b.dist),
					force = b.energy * falloff(b.def, b.dist),
					zone = "Chest", part = "UpperTorso", pos = hit.pos, dir = dir,
					def = b.def, cause = "Bullet", attacker = b.ent, through = b.walls > 0,
				})
			else
				-- класс раны того же калибра: из мёртвого тела пуля тоже выходит рвано
				local w = Ballistics.wound(b.def, b.energy * falloff(b.def, b.dist), "Chest", false)
				Room.all("BodyHit", nil, "UpperTorso", "Chest", hit.pos, dir, math.round(b.def.Damage * b.energy), false, false, b.def.Pen * b.energy > 0.72, if w then w.cav else 1, if w then w.perm else 9)
			end
			b.power -= 1.1
			b.energy *= 0.5
			if b.power <= 0 then
				b.dead = true
				return
			end
			b.hit[hit.ent] = nil
			b.hit[hit.load] = true
			from = hit.pos + dir * 0.05
		elseif hit then
			b.hit[hit.ent] = true
			local kept = Damage.apply(hit.ent, {
				amount = b.def.Damage * b.energy * falloff(b.def, b.dist),
				force = b.energy * falloff(b.def, b.dist),
				spot = hit.spot,
				slant = hit.slant,
				zone = hit.zone,
				touched = hit.touched,
				part = hit.part,
				pos = hit.pos,
				dir = dir,
				def = b.def,
				cause = "Bullet",
				attacker = b.ent,
				through = b.walls > 0,
			})
			if kept then -- осталась в броне
				b.dead = true
				return
			end
			-- тело гасит пулю, но винтовочная может пройти насквозь
			b.power -= 0.9
			b.energy *= 0.55
			if b.power <= 0 then
				b.dead = true
				return
			end
			from = hit.pos + dir * 0.05
		elseif wall and wall.Instance.Name == "Drone" then
			Bullets.struck(wall.Instance, b.ent)
			b.dead = true
			return
		elseif wall then
			local force = b.def.Damage * b.energy
			local vessel = Tanks.of(wall.Instance)
			if wall.Instance.Name == "Target" then
				Bullets.touched(wall.Instance)
			end
			if Smash.hit(wall.Instance, wall.Position, dir, force) or Breach.bullet(wall.Instance, wall.Position, dir, force, b.def.Class) then
				Bullets.broke(b.ent)
			end
			if vessel then
				Tanks.hit(wall.Instance, wall.Position, wall.Normal, force, b.ent)
			elseif wall.Normal.Y > 0.7 then
				Tanks.graze(wall.Position, b.ent)
			end
			local what, power, thick = Ballistics.interact(wall, dir, b.power, b.seed + b.bounces, b.rico)
			b.bounces += 1
			if what == "ricochet" then
				local out = Ballistics.reflect(dir, wall.Normal)
				local rest = (to - wall.Position).Magnitude * Ballistics.RicochetSpeed
				vel = out * (vel.Magnitude * Ballistics.RicochetSpeed)
				b.rico += 1
				b.max = math.min(b.max, b.dist + Ballistics.RicochetReach)
				from = wall.Position + wall.Normal * 0.03
				to = from + out * rest
				b.power = power
				b.energy *= 0.35
			elseif what == "pass" and b.bounces < 6 then
				b.walls += 1
				b.energy *= math.clamp(0.35 + power / b.def.Pen * 0.65, 0.3, 1)
				b.power = power
				from = wall.Position + dir * (thick + 0.03)
				if vessel then -- прошла насквозь: с другой стороны такая же дыра
					Tanks.hit(wall.Instance, from, dir, force * 0.8, b.ent)
				end
				if (from - wall.Position).Magnitude > (to - wall.Position).Magnitude then
					to = from
				end
			else
				b.dead = true
				return
			end
		else
			break
		end
	end
	b.pos, b.vel = to, vel
	if b.dist > b.max or to.Y < -90 then
		b.dead = true
	end
end

local function launch(ent, def, origin: Vector3, dir: Vector3, sentAt: number, seed: number)
	local now = workspace:GetServerTimeNow()
	local max = Config.AntiCheat.MaxRewind
	local lag = math.clamp(now - sentAt, 0, max)
	local rewind = 0
	if ent.player then
		rewind = math.clamp(ent.player:GetNetworkPing() * 0.5 + 0.05, 0.03, max)
	end
	local b = {
		ent = ent,
		def = def,
		pos = origin,
		vel = dir * def.Speed,
		t = now - lag,
		rewind = rewind,
		seed = seed,
		energy = 1,
		power = def.Pen,
		dist = 0,
		bounces = 0,
		rico = 0,
		max = Ballistics.MaxDistance,
		walls = 0,
		hit = {},
		scared = {},
		dead = false,
	}
	-- Сразу догоняем время, пока пакет был в пути
	local left = math.max(lag, 1 / 60)
	while left > 0 and not b.dead do
		local h = math.min(left, 1 / 60)
		advance(b, h)
		left -= h
	end
	if not b.dead then
		table.insert(active, b)
	end
end

--[[
	sentAt — время сервера, когда стрелок нажал на спуск.
	Цели отматываются на rewind назад: стрелок видел их с этой задержкой.
]]
function Bullets.fire(ent, def, origin: Vector3, dir: Vector3, sentAt: number, seed: number)
	for i, way in Ballistics.pellets(def, dir, seed) do
		launch(ent, def, origin, way, sentAt, seed + i - 1)
	end
end

function Bullets.step(dt: number)
	for i = #active, 1, -1 do
		local b = active[i]
		advance(b, math.min(dt, 0.05))
		if b.dead then
			table.remove(active, i)
		end
	end
end

function Bullets.clear()
	table.clear(active)
end

return Bullets
