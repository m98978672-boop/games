--[[
	Гранаты: бросок, полёт, подрыв. Осколочная бьёт по прямой видимости и слабеет с расстоянием,
	дымовая закрывает обзор и ботам, свето-шумовая слепит тех, кто смотрел на вспышку.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Net = require(Shared.Net)
local Nade = require(Shared.Nade)
local Pose = require(Shared.Pose)
local Weapons = require(Shared.Weapons)
local Entities = require(script.Parent.Entities)
local Arsenal = require(script.Parent.Arsenal)
local Damage = require(script.Parent.Damage)
local Smash = require(script.Parent.Smash)

local Nades = {}
local flying: { any } = {}
Nades.smokes = {} :: { any }
Nades.flying = flying
local counter = 0

local sight = RaycastParams.new()
sight.FilterType = Enum.RaycastFilterType.Exclude
sight.CollisionGroup = "Bullets"

local function eyeOf(ent): Vector3
	return Pose.eyeAt(ent.root, ent.crouchK, ent.downK, ent.leanK)
end

local function ignores(): { Instance }
	local list = {}
	for _, name in { "Characters", "Drops" } do
		local f = (Room :: any)[name]
		if f then
			table.insert(list, f)
		end
	end
	return list
end

function Nades.throw(ent, dir: Vector3, soft: boolean): boolean
	local w, def = Arsenal.current(ent)
	local now = os.clock()
	if not Arsenal.canFire or not ent.alive or ent.out or ent.drag or ent.reel or not w or def.Class ~= "Grenade" or w.mag <= 0 or ent.using or now < ent.readyAt then
		return false
	end
	w.mag -= 1
	ent.readyAt = now + 0.9
	local eye = eyeOf(ent)
	sight.FilterDescendantsInstances = ignores()
	-- рука не должна просунуть гранату сквозь стену
	local right = CFrame.lookAt(Vector3.zero, dir).RightVector
	local reach = dir * 1.1 + right * 0.35
	local wall = workspace:Raycast(eye, reach * 1.3, sight)
	local from = if wall then eye - dir * 0.2 else eye + reach
	counter += 1
	local n: any = Nade.new(from, Nade.launch(dir, soft, ent.root.AssemblyLinearVelocity))
	n.id, n.def, n.owner, n.team, n.boomAt = counter, def, ent, ent.team, now + def.Fuse
	n.onGlass = function(part, pos, way)
		Smash.hit(part, pos, way, 90)
	end
	table.insert(flying, n)
	Room.all("Nade", counter, def.Id, from, n.vel, workspace:GetServerTimeNow(), ent.char)
	local slot = ent.slot
	task.delay(0.55, function()
		if ent.alive and ent.slot == slot and ent.inv[slot] == w then
			if w.mag <= 0 then
				ent.inv[slot] = nil
				Arsenal.best(ent)
			else
				Arsenal.equip(ent, slot)
			end
		elseif w.mag <= 0 and ent.inv[slot] == w then
			ent.inv[slot] = nil
			Arsenal.sync(ent)
		end
	end)
	return true
end

local function flash(n)
	local pos = n.pos + Vector3.new(0, 0.3, 0)
	sight.FilterDescendantsInstances = ignores()
	for _, ent in Entities.living() do
		local eye = eyeOf(ent)
		local delta = pos - eye
		local dist = delta.Magnitude
		if dist > n.def.Radius or workspace:Raycast(eye, delta * 0.98, sight) then
			continue
		end
		local look = (ent.root.CFrame.Rotation * CFrame.Angles(ent.state.pitch or 0, 0, 0)).LookVector
		local facing = if dist > 0.5 then look:Dot(delta.Unit) else 1
		-- отвернулся — почти не задело
		local power = (1 - dist / n.def.Radius * 0.65) * (if facing > 0.45 then 1 elseif facing > 0 then 0.55 else 0.2)
		Damage.scare(ent, 0.35 * power)
		Damage.daze(ent, power * 0.75, 1.5 + power * 5)
		if ent.player then
			Net.to(ent.player, "Flash", power, n.def.Name or "Светошумовая граната")
		elseif power > 0.25 then
			ent.blindUntil = os.clock() + 1 + power * 4.5
		end
	end
end

Nades.boom = function(_pos) end
local function burst(n)
	local kind = n.def.Kind
	Room.all("NadeEnd", n.id, kind, n.pos, n.def.Radius)
	if kind == "Frag" then
		Nades.boom(n.pos)
		Damage.blast(n.pos + Vector3.new(0, 0.4, 0), n.def.Radius, n.def.Damage, n.owner, n.def)
	elseif kind == "Flash" then
		flash(n)
	else
		table.insert(Nades.smokes, { pos = n.pos + Vector3.new(0, 3.5, 0), radius = n.def.Radius, from = os.clock() + 0.5, stop = os.clock() + n.def.Time })
	end
end

-- Закрывает ли дым отрезок между двумя точками: важно, сколько дыма на пути луча.
-- Три стада насквозь уже не разглядеть, даже если смотреть через самый край облака.
function Nades.smoked(a: Vector3, b: Vector3): boolean
	local now = os.clock()
	for _, s in Nades.smokes do
		if now > s.from and now < s.stop then
			local ab = b - a
			local len = math.max(0.01, ab.Magnitude)
			local dir = ab / len
			local mid = (s.pos - a):Dot(dir)
			local off = (a + dir * mid - s.pos).Magnitude
			if off < s.radius then
				local half = math.sqrt(s.radius * s.radius - off * off)
				if math.min(len, mid + half) - math.max(0, mid - half) > 3 then
					return true
				end
			end
		end
	end
	return false
end

-- Ближайшая чужая граната рядом с точкой — от неё бегут
function Nades.danger(pos: Vector3, team: string): Vector3?
	for _, n in flying do
		if n.def.Kind == "Frag" and (n.pos - pos).Magnitude < 20 and (n.rest or n.bounced > 0) then
			return n.pos
		end
	end
	return nil
end

function Nades.step(dt: number)
	if #flying > 0 then
		Nade.ignore(ignores())
	end
	local now = os.clock()
	for i = #flying, 1, -1 do
		local n = flying[i]
		Nade.advance(n, dt)
		if now >= n.boomAt or n.pos.Y < -80 then
			table.remove(flying, i)
			burst(n)
		end
	end
	for i = #Nades.smokes, 1, -1 do
		if now > Nades.smokes[i].stop then
			table.remove(Nades.smokes, i)
		end
	end
end

function Nades.clear()
	table.clear(flying)
	table.clear(Nades.smokes)
end

return Nades
