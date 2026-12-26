--[[
	Система попаданий.

	1. Каждый кадр сервер запоминает, где стоял каждый боец (0,7 с истории).
	2. Когда прилетает пуля, сервер откатывает цель в тот момент, который видел стрелок,
	   с поправкой на его пинг. Попал на своём экране — попал и на сервере.
	3. По позе (Pose) строятся 15 повёрнутых боксов — голова, грудь, живот, части рук и ног.
	   Размеры берутся из Rig, а не из моделей в workspace, поэтому читы,
	   которые раздувают чужие головы у себя на клиенте, ничего не дают.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Rig = require(Shared.Rig)
local Pose = require(Shared.Pose)
local Falls = require(Shared.Falls)
local Ballistics = require(Shared.Ballistics)
local Entities = require(script.Parent.Entities)

local Hitbox = {}

local KEEP = 0.7
local BROAD = 3.9 -- радиус грубой проверки вокруг бойца

local PRIORITY = { Head = 4, Chest = 3, Stomach = 2, ArmL = 1, ArmR = 1, LegL = 1, LegR = 1 }

-- Эта деталь уже улетела вместе с конечностью: пуля проходит насквозь
local function gone(cut: string?, name: string): boolean
	local chain = cut and Rig.Limb[Rig.Zone[name]]
	local a = chain and table.find(chain, cut)
	return chain ~= nil and a ~= nil and table.find(chain, name) >= a
end

local probe = RaycastParams.new()
probe.FilterType = Enum.RaycastFilterType.Exclude
local REST_EVERY = 0.25 -- луч раз в четверть секунды на бойца: лёжа он не двигается быстро

--[[
	Куда ложится тело. Поза считает пол на три стада ниже центра корня,
	и на ступенях, бордюре или склоне нарисованный лежачий боец висит
	над землёй или закапывается в неё. Клиент позу доводит (см.
	Characters), и хитбоксы обязаны ехать вместе с ней, иначе пули
	ловят не то, что видит стрелок. Формула та же: сдвиг до трёх
	четвертей студа, наклон из нормали, поворот вокруг точки касания.
]]
local function restAt(ent, root: BasePart, now: number): CFrame?
	if (ent.downK or 0) <= 1.4 then
		ent.rest, ent.restAt = nil, 0
		return nil
	end
	if ent.rest and now - (ent.restAt or 0) < REST_EVERY then
		return ent.rest :: CFrame
	end
	ent.restAt = now
	probe.FilterDescendantsInstances = { ent.char or root, root.Parent :: Instance }
	local contact = root.Position - Vector3.new(0, 3, 0)
	local hit = workspace:Raycast(contact + Vector3.new(0, 2.4, 0), Vector3.new(0, -7, 0), probe)
	if not hit or (hit.Normal :: Vector3).Y <= 0.6 then
		ent.rest = nil
		return nil
	end
	local n, f, r = hit.Normal :: Vector3, root.CFrame.LookVector, root.CFrame.RightVector
	local shift = math.clamp((hit.Position :: Vector3).Y - contact.Y, -0.75, 0.75)
	ent.rest = CFrame.lookAt(contact, contact + f, Vector3.yAxis)
		* CFrame.Angles(math.clamp(math.asin(math.clamp(-n:Dot(f), -0.8, 0.8)), -0.32, 0.32), 0,
			math.clamp(math.asin(math.clamp(n:Dot(r), -0.8, 0.8)), -0.32, 0.32))
		* CFrame.new(0, 3 + shift, 0)
	return ent.rest :: CFrame
end

local SHIELD_AT = CFrame.new(0, -0.35, -1.45)
local SHIELD_HALF = Vector3.new(1.15, 1.85, 0.5)

local boxes = {}
for name, size in Rig.Sizes do
	if name ~= "HumanoidRootPart" then
		local margin = if name:find("Leg") or name:find("Foot") then 0.08 else 0.02
		table.insert(boxes, { name = name, half = size / 2 + Vector3.one * margin, zone = Rig.Zone[name] })
	end
end

function Hitbox.record(now: number)
	for _, ent in Entities.list do
		local root = ent.root
		if ent.alive and root then
			local track = ent.track
			table.insert(track, {
				t = now,
				cf = root.CFrame,
				vel = root.AssemblyLinearVelocity,
				crouch = ent.crouchK,
				down = ent.downK,
				rest = restAt(ent, root, now),
				lean = ent.leanK,
				pitch = ent.state.pitch,
				points = if ent.out then nil else ent.points,
				back = if ent.out then 1 else nil,
				fall = if ent.state.prone then nil else ent.fall,
				fallAt = ent.fallAt,
			})
			while #track > 2 and track[1].t < now - KEEP do
				table.remove(track, 1)
			end
		end
	end
end

local function solve(snap)
	if not snap.pose then
		local flat = Vector3.new(snap.vel.X, 0, snap.vel.Z)
		local dir = snap.cf:VectorToObjectSpace(if flat.Magnitude > 0.5 then flat.Unit else snap.cf.LookVector)
		snap.pose = Pose.solve({
			speed = flat.Magnitude,
			dir = Vector3.new(dir.X, 0, dir.Z),
			phase = snap.t * 9,
			crouch = snap.crouch,
			down = snap.down,
			lean = snap.lean,
			back = snap.back,
			fall = if snap.fall and snap.down > 0.02 then Falls.state(snap.fall, snap.t - snap.fallAt) else nil,
			pitch = snap.pitch,
			ready = 1,
			gun = snap.points,
		})
		if snap.rest then
			-- та же доводка, что и на клиенте: картинка и хитбоксы вместе
			local off = snap.cf:ToObjectSpace(snap.rest :: CFrame)
			for name, cf in snap.pose :: { [string]: CFrame } do
				(snap.pose :: { [string]: CFrame })[name] = off * cf
			end
		end
	end
	return snap.pose
end

-- Где боец был в момент t
function Hitbox.sample(ent, t: number): (CFrame?, any)
	local track = ent.track
	local n = #track
	if n == 0 then
		return nil, nil
	end
	if t >= track[n].t then
		return track[n].cf, track[n]
	end
	for i = n - 1, 1, -1 do
		local a = track[i]
		if a.t <= t then
			local b = track[i + 1]
			return a.cf:Lerp(b.cf, (t - a.t) / math.max(1e-4, b.t - a.t)), a
		end
	end
	return track[1].cf, track[1]
end

--[[
	Отрезок from→to против всех бойцов в момент t.
	Пуля, задевшая руку перед грудью, идёт дальше в корпус: возвращаются обе зоны,
	а главной считается та, что важнее.
]]
function Hitbox.cast(from: Vector3, to: Vector3, t: number, shooter, skip): any
	local dir = to - from
	local best = nil
	-- Тело, которым прикрываются: стоит перед бойцом от колен до подбородка
	for _, ent in Entities.list do
		local load = ent.drag
		if load and load.shield and ent.alive and ent ~= shooter and not skip[load.ent] and (not shooter or ent.team ~= shooter.team) then
			local cf = Hitbox.sample(ent, t)
			if cf and Ballistics.pointToSegment(cf.Position, from, to) < BROAD then
				local at, face = Ballistics.rayBox(from, dir, cf * SHIELD_AT, SHIELD_HALF)
				if at and (best == nil or at < best.at) then
					best = { ent = ent, load = load.ent, at = at, pos = from + dir * at, normal = face, part = "UpperTorso", zone = "Chest", touched = {} }
				end
			end
		end
	end
	for _, ent in Entities.list do
		if not ent.alive or ent == shooter or skip[ent] or (ent.carrier and ent.carrier.drag and ent.carrier.drag.shield) then
			continue
		end
		if not Config.Match.FriendlyFire and shooter and ent.team == shooter.team then
			continue
		end
		local cf, snap = Hitbox.sample(ent, t)
		if not cf then
			continue
		end
		if Ballistics.pointToSegment(cf.Position, from, to) > BROAD then
			continue
		end
		local pose = solve(snap)
		local first, normal, part = 2, nil, nil
		local main, mainPart, mainAt, mainFace = nil, nil, 2, nil
		local touched = {}
		local lost = ent.lost
		for _, box in boxes do
			if lost and gone(lost[box.zone], box.name) then
				continue
			end
			local at, face = Ballistics.rayBox(from, dir, cf * pose[box.name], box.half)
			if at then
				touched[box.zone] = true
				if at < first then
					first, normal, part = at, face, box.name
				end
				local better = main == nil or PRIORITY[box.zone] > PRIORITY[main] or (box.zone == main and at < mainAt)
				if better then
					main, mainPart, mainAt, mainFace = box.zone, box.name, at, face
				end
			end
		end
		if part and (best == nil or first < best.at) then
			best = {
				ent = ent,
				at = first,
				pos = from + dir * first,
				normal = normal,
				part = mainPart,
				zone = main,
				touched = touched,
				-- место на детали и угол встречи: по ним броня решает, куда пришлась пуля
				spot = (cf * pose[mainPart]):PointToObjectSpace(from + dir * mainAt),
				slant = if mainFace then math.abs(mainFace:Dot(dir.Unit)) else 1,
			}
		end
	end
	return best
end

return Hitbox
