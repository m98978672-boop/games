--[[
	Боты заполняют пустые места, поэтому в игру можно играть одному прямо в Studio.
	Они ходят по PathfindingService и стреляют теми же пулями, что и люди.

	Зрение:  замечают врага не сразу, а чем дальше и чем сильнее сбоку — тем дольше.
	         Перед каждым выстрелом проверяют, что между стволом и врагом нет стены.
	Память:  помнят, где видели врага, слышат выстрелы и шаги, передают координаты своим.
	Прицел:  целятся в корпус, а не в голову. Первые пули идут мимо, потом рука «пристреливается».
	Голова:  раненые и пустые уходят в укрытие, перезаряжаются там и возвращаются в бой.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local PathfindingService = game:GetService("PathfindingService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Pose = require(Shared.Pose)
local Net = require(Shared.Net)
local Vitals = require(Shared.Vitals)
local Weapons = require(Shared.Weapons)
local Entities = require(script.Parent.Entities)
local World = require(script.Parent.World)
local Arsenal = require(script.Parent.Arsenal)
local Objective = require(script.Parent.Objective)
local Damage = require(script.Parent.Damage)

local Bots = {}

local AGENT = { AgentRadius = 1.6, AgentHeight = 5.4, AgentCanJump = true, AgentCanClimb = false, WaypointSpacing = 7 }
local brains = {}
local sight = RaycastParams.new()
sight.FilterType = Enum.RaycastFilterType.Exclude
sight.CollisionGroup = "Bullets"

local function eyeOf(ent): Vector3
	return ent.root.Position + Pose.eye(ent.crouchK, ent.downK)
end

local function clear(from: Vector3, to: Vector3): boolean
	return workspace:Raycast(from, to - from, sight) == nil
end

local UP = Vector3.new(0, 1, 0)
local nextSite = 0

local function flat(v: Vector3): Vector3
	return Vector3.new(v.X, 0, v.Z)
end

-- Случайная ошибка: чаще маленькая, изредка большая
local function wobble(size: number): number
	return (math.random() + math.random() - 1) * size
end

function Bots.reset(ent)
	local look = if ent.root then ent.root.CFrame.LookVector else Vector3.new(0, 0, -1)
	local yaw = math.atan2(-look.X, -look.Z)
	nextSite += 1 -- защитники делятся между точками поровну
	brains[ent] = {
		thinkAt = os.clock() + math.random() * 0.4,
		yaw = yaw,
		pitch = 0,
		wantYaw = yaw,
		wantPitch = 0,
		step = 1,
		fails = 0,
		nextShot = 0,
		burst = 0,
		strafe = 0,
		strafeAt = 0,
		movedAt = os.clock(),
		movedPos = if ent.root then ent.root.Position else Vector3.zero,
		site = if nextSite % 2 == 0 then "SiteA" else "SiteB",
		memory = {}, -- [враг] = { pos, at, sure }
		notice = {}, -- [враг] = насколько уже замечен, 0…1
		errYaw = 0,
		errPitch = 0,
		coverAt = 0,
		bold = math.random(), -- характер: 0 — осторожный, 1 — напористый
	}
end

local function remember(brain, foe, pos: Vector3, sure: boolean, now: number)
	local old = brain.memory[foe]
	-- слух не перебивает то, что бот только что видел сам
	if old and old.sure and not sure and now - old.at < 1.5 then
		return
	end
	brain.memory[foe] = { pos = pos, at = now, sure = sure }
end

-- Самое свежее, что бот знает о врагах
local function recall(brain, from: Vector3, now: number, age: number)
	local best, bestScore = nil, math.huge
	for foe, note in brain.memory do
		if not foe.alive or now - note.at > 12 then
			brain.memory[foe] = nil
		elseif now - note.at < age then
			local score = (now - note.at) * 12 + (note.pos - from).Magnitude
			if score < bestScore then
				best, bestScore = note, score
			end
		end
	end
	return best
end

local function lookAt(brain, dir: Vector3)
	brain.wantYaw = math.atan2(-dir.X, -dir.Z)
	brain.wantPitch = math.asin(math.clamp(dir.Unit.Y, -0.95, 0.95))
end

-- Части тела, которые бот ищет глазами. Голова последняя: в неё целятся, если больше ничего не видно.
local function visiblePoint(eye: Vector3, foe): (Vector3?, boolean)
	local root = foe.root.Position
	local drop = foe.crouchK * 0.8 + foe.downK
	local chest = root + Vector3.new(0, -0.05 - drop, 0)
	if clear(eye, chest) then
		return chest, false
	end
	local hips = root + Vector3.new(0, -0.9 - drop * 0.6, 0)
	if clear(eye, hips) then
		return hips, false
	end
	local to = flat(chest - eye)
	if to.Magnitude > 0.1 then
		local side = to.Unit:Cross(UP) * 0.75
		if clear(eye, chest + side) then
			return chest + side, false
		elseif clear(eye, chest - side) then
			return chest - side, false
		end
	end
	local head = eyeOf(foe)
	if clear(eye, head) then
		return head, true
	end
	return nil, false
end

-- Кого видит бот. Враг замечается постепенно: вблизи и по центру — почти сразу, краем глаза вдалеке — нет.
local function findTarget(ent, brain, now: number, dt: number)
	local eye = eyeOf(ent)
	local look = CFrame.Angles(0, brain.yaw, 0).LookVector
	local best, bestScore, bestPoint, bestHead = nil, math.huge, nil, false
	for _, foe in Entities.list do
		if not foe.alive or foe.team == ent.team or not foe.root then
			brain.notice[foe] = nil
			continue
		end
		local delta = foe.root.Position - eye
		local dist = delta.Magnitude
		local seen = brain.notice[foe] or 0
		local facing = if dist > 0.1 then look:Dot(delta.Unit) else 1
		local point, onlyHead = nil, false
		if dist < 190 and (facing > 0.34 or dist < 7) then
			point, onlyHead = visiblePoint(eye, foe)
		end
		if point then
			local speed = flat(foe.root.AssemblyLinearVelocity).Magnitude
			local rate = 1 / (0.12 + dist * 0.0035)
			rate *= if facing > 0.85 then 1 else 0.45
			rate *= 0.7 + math.min(speed, 16) * 0.035
			if onlyHead or foe.state.crouch then
				rate *= 0.6
			end
			if brain.memory[foe] and now - brain.memory[foe].at < 4 then
				rate *= 1.8 -- бот ждал его именно тут
			end
			seen = math.min(1, seen + rate * dt)
			if seen >= 1 then
				remember(brain, foe, foe.root.Position, true, now)
				local score = dist * (if facing > 0.8 then 0.8 else 1)
				if foe == brain.target then
					score *= 0.7
				end
				if ent.lastAttacker == foe and now - ent.lastHurt < 2 then
					score *= 0.6
				end
				if score < bestScore then
					best, bestScore, bestPoint, bestHead = foe, score, point, onlyHead
				end
			end
		else
			seen = math.max(0, seen - dt * 0.8)
			-- не видно, но слышно
			local gun = Weapons.get((foe.inv[foe.slot] or {}).id) or {}
			local shot = now - (foe.shotAt or 0) < 0.5 and dist < (if gun.Quiet then 32 else 130)
			local steps = dist < 26 and flat(foe.root.AssemblyLinearVelocity).Magnitude > 13
			if (shot or steps) and now > (brain.hearAt or 0) then
				brain.hearAt = now + 0.5
				local blur = dist * 0.13
				remember(brain, foe, foe.root.Position + Vector3.new(wobble(blur), 0, wobble(blur)), false, now)
			end
		end
		brain.notice[foe] = seen
	end
	return best, bestPoint, bestHead
end

-- «Вижу врага!» — свои узнают место с задержкой и неточно
local function callOut(ent, foe)
	if not foe.root or not ent.root then
		return
	end
	local pos = foe.root.Position + Vector3.new(wobble(5), 0, wobble(5))
	for _, mate in Entities.living(ent.team) do
		local brain = brains[mate]
		if mate ~= ent and mate.bot and brain and mate.root and (mate.root.Position - ent.root.Position).Magnitude < 150 then
			task.delay(0.5 + math.random() * 0.7, function()
				if mate.alive and foe.alive and brains[mate] == brain then
					remember(brain, foe, pos, false, os.clock())
				end
			end)
		end
	end
end

-- Можно ли пройти по прямой: на пути нет стены, а под точкой есть пол
local function canStep(ent, to: Vector3): boolean
	local from = ent.root.Position
	if not clear(from, to) or not clear(from - UP * 1.6, to - UP * 1.6) then
		return false
	end
	return workspace:Raycast(to, UP * -5.5, sight) ~= nil
end

-- Ближайшее место, где враг бота не видит
local function findCover(ent, threat: Vector3): Vector3?
	local from = ent.root.Position
	local best, bestScore = nil, math.huge
	local turnBy = math.random() * math.pi
	for ring = 1, 3 do
		for i = 1, 10 do
			local a = turnBy + i / 10 * math.pi * 2
			local spot = from + Vector3.new(math.cos(a), 0, math.sin(a)) * (ring * 6)
			local score = ring * 6 + math.max(0, (from - threat).Magnitude - (spot - threat).Magnitude) * 0.8
			if score < bestScore and not clear(threat + UP * 1.6, spot + UP * 0.2) and canStep(ent, spot) then
				best, bestScore = spot, score
			end
		end
		if best then
			break
		end
	end
	return best
end

-- На посту бот смотрит туда, откуда могут прийти, а не в стену
local function pickWatch(ent, brain, now: number)
	brain.watchAt = now + 1.6 + math.random() * 2
	local note = recall(brain, ent.root.Position, now, 10)
	local eye = eyeOf(ent)
	local best, bestScore = nil, -1
	for _ = 1, 9 do
		local a = math.random() * math.pi * 2
		local dir = Vector3.new(math.cos(a), 0, math.sin(a))
		local wall = workspace:Raycast(eye, dir * 90, sight)
		local open = if wall then (wall.Position - eye).Magnitude else 90
		if note and flat(note.pos - eye).Magnitude > 1 then
			open *= 1 + dir:Dot(flat(note.pos - eye).Unit)
		end
		open *= 0.7 + math.random() * 0.6
		if open > bestScore then
			best, bestScore = dir, open
		end
	end
	if best then
		lookAt(brain, best)
	end
end

-- Свободная точка в зоне: не внутри ящика и не в стене
local function spotIn(name: string, k: number): Vector3?
	local last = nil
	for _ = 1, 7 do
		local p = World.randomPoint(name, k)
		if not p then
			return nil
		end
		last = p
		local floor = workspace:Raycast(p + UP * 5, UP * -9, sight)
		if floor and math.abs(floor.Position.Y - p.Y) < 2.2 then
			return floor.Position + UP
		end
	end
	return last
end

-- Куда идти, если никого не видно
local function pickGoal(ent, brain): (Vector3?, number)
	local mode = Objective.mode
	if mode == "Bomb" then
		local bomb = Objective.bomb
		if bomb.state == "Planted" then
			if ent.team == "G" then
				return bomb.pos + Vector3.new(0, 1, 0), 3
			end
			-- охрана заряда: место рядом, откуда его видно
			for _ = 1, 8 do
				local a = math.random() * math.pi * 2
				local r = 10 + math.random() * 16
				local p = bomb.pos + Vector3.new(math.cos(a) * r, 2.5, math.sin(a) * r)
				if clear(bomb.pos + UP * 2, p) and workspace:Raycast(p, UP * -5, sight) then
					return p - UP * 1.5, 4
				end
			end
			return bomb.pos + UP, 4
		end
		if ent.team == "T" then
			if bomb.state == "Dropped" then
				return bomb.pos + Vector3.new(0, 1, 0), 3
			end
			return spotIn(Objective.plan, if bomb.carrier == ent then 0.35 else 0.95), 4
		end
		return spotIn(brain.site, 0.9), 4
	elseif mode == "Hold" then
		return spotIn("HoldZone", if ent.team == "T" then 0.8 else 0.6), 4
	end
	local names = { "SiteA", "SiteB", "HoldZone" }
	return spotIn(names[math.random(1, #names)], 0.9), 6
end

local function goTo(ent, brain, goal: Vector3)
	if brain.pathing or not ent.root then
		return
	end
	brain.pathing = true
	local from = ent.root.Position
	task.spawn(function()
		local path = PathfindingService:CreatePath(AGENT)
		local ok = pcall(function()
			path:ComputeAsync(from, goal)
		end)
		if brains[ent] ~= brain or not ent.alive then
			brain.pathing = false
			return
		end
		if ok and path.Status == Enum.PathStatus.Success then
			brain.path = path:GetWaypoints()
			brain.step = 2
			brain.fails = 0
		else
			brain.path = nil
			brain.goal = nil
			brain.fails += 1
			-- напрямую — только если дорога свободна, иначе бот упрётся в стену
			if brain.fails > 3 and ent.alive and ent.hum and canStep(ent, Vector3.new(goal.X, ent.root.Position.Y, goal.Z)) then
				ent.hum:MoveTo(goal)
			end
		end
		brain.pathing = false
	end)
end

local function follow(ent, brain)
	local path = brain.path
	if not path then
		return
	end
	local point = path[brain.step]
	if not point then
		brain.path = nil
		brain.arrived = os.clock()
		return
	end
	local delta = point.Position - ent.root.Position
	if Vector3.new(delta.X, 0, delta.Z).Magnitude < 2.6 then
		brain.step += 1
		point = path[brain.step]
		if not point then
			brain.path = nil
			brain.arrived = os.clock()
			return
		end
	end
	if point.Action == Enum.PathWaypointAction.Jump then
		ent.hum.Jump = true
	end
	ent.hum:MoveTo(point.Position)
	if not brain.target and not brain.watching then
		local ahead = path[math.min(brain.step + 1, #path)].Position - ent.root.Position
		if Vector3.new(ahead.X, 0, ahead.Z).Magnitude > 1 then
			lookAt(brain, Vector3.new(ahead.X, 0, ahead.Z).Unit)
		end
	end
end

local function unstick(ent, brain, now: number)
	if (ent.root.Position - brain.movedPos).Magnitude > 1.6 then
		brain.movedPos = ent.root.Position
		brain.movedAt = now
		brain.stuck = 0
	elseif brain.path and now - brain.movedAt > 1 then
		brain.stuck = (brain.stuck or 0) + 1
		brain.movedAt = now
		ent.hum.Jump = true
		if brain.stuck >= 2 then
			-- прыжок не помог: шаг в сторону и новый маршрут
			brain.path = nil
			local right = ent.root.CFrame.RightVector * (if math.random() < 0.5 then 5 else -5)
			for _, side in { right, -right } do
				if canStep(ent, ent.root.Position + side) then
					brain.sideUntil = now + 0.5
					ent.hum:MoveTo(ent.root.Position + side)
					break
				end
			end
		end
	end
end

local function setState(ent, crouch: boolean, sprint: boolean, aim: boolean)
	local s, char = ent.state, ent.char
	if s.crouch ~= crouch then
		s.crouch = crouch
		char:SetAttribute("Crouch", crouch)
	end
	if s.sprint ~= sprint then
		s.sprint = sprint
		char:SetAttribute("Sprint", sprint)
	end
	if s.aim ~= aim then
		s.aim = aim
		char:SetAttribute("Aim", aim)
	end
end

-- Бой: враг на виду
local function fight(ent, brain, def, now: number): (boolean, boolean, boolean)
	local eye = eyeOf(ent)
	local w = Arsenal.current(ent)
	local dist = (brain.point - eye).Magnitude
	local root = ent.root.Position
	if def and def.Class == "Pistol" and ent.inv[1] and ent.inv[1].mag + ent.inv[1].reserve > 0 and not (w and w.mag > 0 and dist < 25) then
		Arsenal.equip(ent, 1)
	end

	-- пора прятаться: пустой магазин, перезарядка или тяжёлое ранение
	local empty = ent.reload ~= nil or (w ~= nil and w.mag <= 0)
	local hurt = now - ent.lastHurt < 1.2 and (ent.hp < 45 or ent.stress > 0.75) and brain.bold < 0.8
	if (empty or hurt) and now > brain.coverAt then
		brain.coverAt = now + 1.5
		brain.cover = findCover(ent, eyeOf(brain.target))
		brain.coverUntil = now + 2.5
	end
	if brain.cover and now < brain.coverUntil and flat(brain.cover - root).Magnitude > 1.5 then
		ent.hum:MoveTo(brain.cover)
		return false, not empty and dist > 60, false
	end
	brain.cover = nil

	if now > brain.strafeAt then
		-- вдали бот замирает на время очереди, вблизи почти всё время двигается
		local still = dist > 45 and brain.strafe ~= 0 or math.random() < 0.2
		brain.strafeAt = now + (if still then 0.7 else 0.35) + math.random() * 0.7
		brain.strafe = if still then 0 elseif math.random() < 0.5 then 1 else -1
		brain.crouch = still and dist > 30 and math.random() < 0.45
		brain.push = 0
		if def then
			local short = def.Class == "SMG" or def.Class == "Pistol"
			if short and dist > 45 and brain.bold > 0.35 then
				brain.push = 1
			elseif def.Class == "Rifle" and dist < 22 then
				brain.push = -1
			end
		end
	end
	local go = ent.root.CFrame.RightVector * brain.strafe * 5 + flat(brain.point - eye).Unit * (brain.push or 0) * 5
	if go.Magnitude > 0.1 then
		if not canStep(ent, root + go) then
			brain.strafe = -brain.strafe -- там стена или обрыв
			brain.push = 0
			go = ent.root.CFrame.RightVector * brain.strafe * 4
		end
		if go.Magnitude > 0.1 and not canStep(ent, root + go) then
			go = Vector3.zero
		end
	end
	ent.hum:MoveTo(root + go)
	return brain.crouch == true and go.Magnitude < 0.1, false, dist > 22
end

local function think(ent, brain, now: number)
	local w, def = Arsenal.current(ent)
	local char = ent.char
	local dt = math.min(0.4, now - (brain.lastThink or now))
	brain.lastThink = now
	local target, point, onlyHead = findTarget(ent, brain, now, dt)
	brain.sees = target ~= nil
	brain.watching = false

	if target then
		if target ~= brain.target then
			brain.target = target
			brain.fails = 0
			local skill = Config.Bots.Skill
			brain.reactAt = now + (0.34 - skill * 0.2 + math.random() * 0.22) * (1 + ent.stress * 0.5)
			-- первые пули почти всегда идут мимо, потом бот пристреливается
			local first = 5.2 - skill * 3.2 + ent.stress * 1.5
			if brain.lastFoe == target and now - (brain.seenAt or 0) < 2.5 then
				first *= 0.5 -- тот же враг выглянул снова
			end
			brain.lastFoe = target
			brain.errYaw = (if math.random() < 0.5 then -1 else 1) * first * (0.5 + math.random() * 0.6)
			brain.errPitch = wobble(first * 0.45)
			callOut(ent, target)
			if math.random() < 0.12 then
				Bots.say(ent, 1)
			end
		end
		brain.point = point
		brain.onlyHead = onlyHead
		brain.seenAt = now
	elseif brain.target and (not brain.target.alive or now - brain.seenAt > 0.45) then
		brain.target = nil
		brain.path = nil
		brain.arrived = nil
		-- кто-то держит угол, кто-то сразу идёт добивать
		brain.holdUntil = now + (1 - brain.bold) * 2.6 + math.random() * 0.8
		brain.hunt = now + 9
	end

	local bomb = Objective.bomb
	local crouch, sprint, aim = false, false, false

	if brain.target and brain.point then
		if ent.using then
			Objective.stopUse(ent)
		end
		crouch, sprint, aim = fight(ent, brain, def, now)
	else
		local root = ent.root.Position
		local note = recall(brain, root, now, 6)
		if w and def and def.Class ~= "Bomb" and w.reserve > 0 and w.mag < def.Mag * (if note then 0.3 else 0.6) then
			Arsenal.reload(ent)
		end
		-- перезаряжаться на виду нельзя: доходим до укрытия
		if brain.cover and now < (brain.coverUntil or 0) and flat(brain.cover - root).Magnitude > 1.5 then
			ent.hum:MoveTo(brain.cover)
			setState(ent, false, false, false)
			local vest = Weapons.vest(ent.vest)
			ent.hum.WalkSpeed = Vitals.speed(char, (if def then def.Weight else 1) * (if vest then vest.Weight else 1), {})
			return
		end
		brain.cover = nil
		-- враг где-то рядом: ствол уже смотрит туда
		if note and flat(note.pos - root).Magnitude > 3 then
			local to = note.pos + UP - eyeOf(ent)
			if to.Magnitude < 100 then
				brain.watching = true
				lookAt(brain, to.Unit)
			end
		end
		local using = false
		if Objective.mode == "Bomb" and Objective.live then
			if bomb.carrier == ent and (World.inZone("SiteA", ent.root.Position) or World.inZone("SiteB", ent.root.Position)) then
				if brain.path == nil or World.inZone(Objective.plan, ent.root.Position) then
					ent.hum:MoveTo(ent.root.Position)
					brain.path = nil
					Objective.use(ent, true)
					using = true
				end
			elseif ent.team == "G" and bomb.state == "Planted" and (ent.root.Position - bomb.pos).Magnitude < 5.5 and (not bomb.worker or bomb.worker == ent) then
				ent.hum:MoveTo(ent.root.Position)
				brain.path = nil
				Objective.use(ent, true)
				using = true
				crouch = true
			end
		end
		if not using then
			if ent.using then
				Objective.stopUse(ent)
			end
			local key = Objective.mode .. bomb.state
			if brain.key ~= key then
				brain.key = key
				brain.path = nil
				brain.goal = nil
			end
			-- заряд важнее погони
			local busy = Objective.mode == "Bomb" and (bomb.carrier == ent or bomb.state == "Planted" or bomb.state == "Dropped")
			if now < (brain.sideUntil or 0) then
				-- отходит от препятствия
			elseif note and now < (brain.holdUntil or 0) and not busy then
				ent.hum:MoveTo(root)
				brain.path = nil
				aim = true
				crouch = brain.bold < 0.4
			elseif not brain.path and not brain.pathing then
				if note and brain.hunt and now < brain.hunt and not busy and (note.pos - root).Magnitude < 90 then
					brain.hunt = nil
					goTo(ent, brain, note.pos)
				elseif not brain.arrived or now - brain.arrived > (if ent.team == "T" then 3 else 4.5) + math.random() * 3 then
					local goal = pickGoal(ent, brain)
					brain.arrived = nil
					if goal then
						goTo(ent, brain, goal)
					end
				elseif not brain.watching and now > (brain.watchAt or 0) then
					pickWatch(ent, brain, now)
				end
			end
			follow(ent, brain)
			unstick(ent, brain, now)
			local zone = if Objective.mode == "Hold" then "HoldZone" elseif ent.team == "T" then Objective.plan else brain.site
			sprint = brain.path ~= nil and not World.inZone(zone, ent.root.Position) and ent.stress < 0.5 and not brain.watching
			if not brain.path and brain.arrived then
				crouch = ent.id:byte(-1) % 2 == 0
			end
		end
	end

	setState(ent, crouch, sprint and Vitals.canSprint(char), aim)
	local vest = Weapons.vest(ent.vest)
	local weight = (if def then def.Weight else 1) * (if vest then vest.Weight else 1)
	ent.hum.WalkSpeed = Vitals.speed(char, weight, { sprint = sprint, crouch = crouch, aim = aim })
end

-- Свой на линии огня
local function mateAhead(ent, eye: Vector3, dir: Vector3, dist: number): boolean
	for _, mate in Entities.living(ent.team) do
		if mate ~= ent and mate.root then
			local to = mate.root.Position - eye
			local along = to:Dot(dir)
			if along > 0 and along < dist and (to - dir * along).Magnitude < 1.6 then
				return true
			end
		end
	end
	return false
end

local function shoot(ent, brain, now: number)
	local w, def = Arsenal.current(ent)
	if not w or def.Class == "Bomb" or not brain.target or not brain.point then
		return
	end
	if w.mag <= 0 then
		local near = (brain.point - eyeOf(ent)).Magnitude < 28
		local side = ent.inv[2]
		if ent.slot == 1 and side and side.mag > 0 and (near or w.reserve <= 0) and not ent.reload then
			Arsenal.equip(ent, 2) -- вблизи достать пистолет быстрее, чем сменить магазин
		elseif w.reserve > 0 then
			Arsenal.reload(ent)
		end
		return
	end
	if not brain.sees or not brain.target.alive or not brain.target.root or now < (brain.reactAt or 0) or now < brain.nextShot then
		return
	end
	local eye = eyeOf(ent)
	local want = brain.point - eye
	local dist = want.Magnitude
	if dist < 0.5 then
		return
	end
	local body = CFrame.Angles(0, brain.yaw, 0) * CFrame.Angles(brain.pitch, 0, 0)
	if math.deg(math.acos(math.clamp(body.LookVector:Dot(want.Unit), -1, 1))) > 7 then
		return
	end
	-- упреждение на полёт пули: на глаз, а не точно
	local vel = flat(brain.target.root.AssemblyLinearVelocity)
	want += vel * (dist / def.Speed) * (0.5 + math.random() * 0.6)

	-- дрожь рук поверх ошибки прицеливания
	local shake = 0.55 + (1 - Config.Bots.Skill) * 0.9 + ent.stress * 0.9 + vel.Magnitude * 0.035
	if brain.onlyHead then
		shake *= 2.3 -- в торчащую голову попасть трудно
	end
	local yaw = math.rad(brain.errYaw + wobble(shake * 1.6))
	local rise = brain.errPitch + wobble(shake)
	if rise > 0 and not brain.onlyHead then
		rise *= 0.45 -- промах скорее уйдёт в ноги или вбок, чем в голову
	end
	local pitch = math.rad(rise)
	local dir = (CFrame.lookAt(Vector3.zero, want.Unit) * CFrame.Angles(pitch, yaw, 0)).LookVector

	-- между стволом и врагом стена или товарищ — не стреляем, а меняем место
	local wall = workspace:Raycast(eye, dir * math.max(1, dist - 1.5), sight)
	if wall or mateAhead(ent, eye, dir, dist) then
		brain.nextShot = now + 0.08
		brain.blocked = (brain.blocked or 0) + 1
		if brain.blocked > 4 then
			brain.blocked = 0
			brain.strafeAt = now + 0.5
			brain.strafe = if brain.strafe == 0 then (if math.random() < 0.5 then 1 else -1) else -brain.strafe
		end
		return
	end
	if Arsenal.fire(ent, eye, dir, workspace:GetServerTimeNow(), math.random(1, 2 ^ 30), true) then
		brain.blocked = 0
		brain.burst += 1
		local gap = 60 / def.Rpm
		if not def.Auto then
			brain.nextShot = now + math.max(gap, 0.3) + math.random() * (if def.Bolt then 0.5 else 0.3)
		else
			local limit = if dist > 70 then 3 elseif def.Class == "MG" then 11 elseif dist < 22 then 9 else 5
			if brain.burst >= limit then
				brain.burst = 0
				brain.nextShot = now + (if dist < 22 then 0.2 else 0.4) + math.random() * 0.45
				-- между очередями прицел сбивается, иногда заметно
				local slip = if math.random() < 0.25 then 2.4 else 0.9
				brain.errYaw += wobble(slip)
				brain.errPitch += wobble(slip * 0.5)
			else
				brain.nextShot = now + gap
			end
		end
	end
end

local function turn(from: number, to: number, max: number): number
	local d = (to - from + math.pi) % (math.pi * 2) - math.pi
	return from + math.clamp(d, -max, max)
end

function Bots.step(dt: number, frozen: boolean)
	local now = os.clock()
	sight.FilterDescendantsInstances = { workspace:FindFirstChild("Characters") :: Instance }
	for _, ent in table.clone(Entities.list) do
		if not ent.bot or not ent.alive or not ent.root then
			continue
		end
		local brain = brains[ent]
		if not brain then
			Bots.reset(ent)
			brain = brains[ent]
		end
		if frozen then
			ent.hum.WalkSpeed = 0
			continue
		end
		if now >= brain.thinkAt then
			brain.thinkAt = now + 0.13 + math.random() * 0.05
			think(ent, brain, now)
			if not ent.alive then
				continue
			end
		end
		if brain.target and brain.point then
			local to = brain.point - eyeOf(ent)
			if to.Magnitude > 0.1 then
				lookAt(brain, to.Unit)
			end
			if brain.sees and now > (brain.reactAt or 0) then
				-- пристрелка: ошибка тает, но под огнём медленнее
				local keep = math.exp(-dt * (0.9 + Config.Bots.Skill * 1.8) * (1 - ent.stress * 0.45))
				brain.errYaw *= keep
				brain.errPitch *= keep
			end
		end
		local rate = (4.5 + Config.Bots.Skill * 5) * dt * (1 - (ent.wounds.ArmR or 0) * 0.35)
		brain.yaw = turn(brain.yaw, brain.wantYaw, rate)
		brain.pitch += math.clamp(brain.wantPitch - brain.pitch, -rate, rate)
		ent.state.pitch = brain.pitch
		if math.abs(brain.pitch - (brain.sentPitch or 9)) > 0.05 then
			brain.sentPitch = brain.pitch
			ent.char:SetAttribute("Pitch", math.round(brain.pitch * 50) / 50)
		end
		ent.root.CFrame = CFrame.new(ent.root.Position) * CFrame.Angles(0, brain.yaw, 0)
		if not ent.using then
			shoot(ent, brain, now)
		end
	end
end

function Bots.say(ent, index: number)
	for _, other in Entities.list do
		if other.player and other.team == ent.team then
			Net.to(other.player, "Radio", ent.name, ent.team, index, ent.char)
		end
	end
end

-- Попали — бот понимает, откуда, и разворачивается туда
Damage.Hit:Connect(function(attacker, ent, info)
	local brain = brains[ent]
	if not brain or not ent.alive or not ent.root or not attacker.root or info.cause ~= "Bullet" then
		return
	end
	local now = os.clock()
	local far = (attacker.root.Position - ent.root.Position).Magnitude
	local blur = far * 0.1
	remember(brain, attacker, attacker.root.Position + Vector3.new(wobble(blur), 0, wobble(blur)), false, now)
	brain.errYaw += wobble(2.5) -- попадание сбивает прицел
	brain.holdUntil = 0
	brain.thinkAt = math.min(brain.thinkAt, now + 0.12 + math.random() * 0.12)
end)

function Bots.forget(ent)
	brains[ent] = nil
end

return Bots
