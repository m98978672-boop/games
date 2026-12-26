--[[
	Боты заполняют пустые места, поэтому в игру можно играть одному прямо в Studio.
	Они ходят по своей сетке (модуль Nav) и стреляют теми же пулями, что и люди.

	Зрение:  замечают врага не сразу, а чем дальше и чем сильнее сбоку — тем дольше.
	         Перед каждым выстрелом проверяют, что между стволом и врагом нет стены.
	Память:  помнят, где видели врага, слышат выстрелы и шаги, передают координаты своим.
	Прицел:  целятся в корпус, а не в голову. Первые пули идут мимо, потом рука «пристреливается».
	Голова:  раненые и пустые уходят в укрытие, перезаряжаются там и возвращаются в бой.

	Цель жизни (brain.mood) у каждого своя на раунд:
	  live   — выжить, самая частая: ходит от укрытия к укрытию, пугается, отступает, не лезет один на толпу;
	  task   — выполнить задание: точка, заряд, удержание;
	  psycho — редкая: бежит на звук выстрелов и не прячется.
	Нервы: у каждого бота свои (ent.nerve). Свист пуль, крики раненых, темнота и одиночество копят страх.
	       Спокойный мажет примерно каждую третью пулю, напуганный — больше половины: замирает, палит
	       длинными очередями не целясь, прячется. Раненого товарища перевязывает, если есть бинт.
	Приказ по рации (Bots.order) на время важнее собственной цели.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Config = require(Shared.Config)
local Pose = require(Shared.Pose)
local Net = require(Shared.Net)
local Vitals = require(Shared.Vitals)
local Weapons = require(Shared.Weapons)
local Entities = require(script.Parent.Entities)
local World = require(script.Parent.World)
local Nav = require(script.Parent.Nav)
local Arsenal = require(script.Parent.Arsenal)
local Objective = require(script.Parent.Objective)
local Damage = require(script.Parent.Damage)
local Nades = require(script.Parent.Nades)
local Drops = require(script.Parent.Drops)
local Care = require(script.Parent.Care)
local Drones = require(script.Parent.Drones)
local Tanks = require(script.Parent.Tanks)
local Rescue = require(script.Parent.Rescue)
local Steer = require(script.Parent.Steer)
local Learn = require(script.Parent.Learn)
local Ear = require(script.Parent.Ear)
local Caller = require(script.Parent.Caller)
local Classes = require(Shared.Classes)
local Mines = require(script.Parent.Mines)

local Bots = {}
local M = Config.Match
local pickSapper: (number) -> ()
local defuse: (any, any, any, number) -> boolean
local chooseGlass: (any, any, number, number?) -> ()

local MOOD = { live = 0.6, task = 0.32 } -- остальное — psycho
local brains = {}
local setState -- ниже по файлу
local SCOPE = 2.5 -- с такого увеличения это уже прицел, а не колечко с точкой
local FAR = 130 -- дальше бот разглядит бойца не наверняка
local REACH = 430
local sight = RaycastParams.new()
sight.FilterType = Enum.RaycastFilterType.Exclude
sight.CollisionGroup = "Bullets"

local function eyeOf(ent): Vector3
	return Pose.eyeAt(ent.root, ent.crouchK, ent.downK, ent.leanK)
end

--[[
	Стекло — не стена. Человек стреляет через разбитую витрину и видит через неё, поэтому
	луч проходит сквозь прозрачное, но не больше двух стёкол подряд: двойной пакет в
	аквариуме уже мешает. Решение принимает сама деталь — материал и прозрачность.
]]
local function thin(part: BasePart): boolean
	-- витрина, стеклотара, подсветка: сквозь них видно; бетон и металл — нет.
	-- Отдельного атрибута для стекла никто не заводит: все стёкла в картах —
	-- Material.Glass, а ветка по атрибуту только делала вид, что их различает
	return part.Material == Enum.Material.Glass
end

local function passable(hit: RaycastResult?): boolean
	return hit ~= nil and thin(hit.Instance :: BasePart)
end

local function clear(from: Vector3, to: Vector3): boolean
	local at, left = from, to - from
	for _ = 1, 3 do
		local hit = workspace:Raycast(at, left, sight)
		if hit == nil then
			return true
		end
		if not passable(hit) then
			return false
		end
		local on = (to - hit.Position).Magnitude
		if on < 0.4 then
			return true
		end
		at = hit.Position + left.Unit * 0.4
		left = to - at
	end
	return false
end

-- Во сколько раз приближает прицел, который бот сейчас держит у глаза; 1 — смотрит поверх ствола
local function glass(ent): number
	local w = ent.inv[ent.slot]
	local def = w and w.optic and Weapons.get(w.id)
	return if def and def.Optic then def.Optic.Zoom else 1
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

local function pickMood(): string
	local roll = math.random()
	return if roll < MOOD.live then "live" elseif roll < MOOD.live + MOOD.task then "task" else "psycho"
end

function Bots.reset(ent)
	local mood = pickMood()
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
		walls = {}, -- [враг] = чем он был заслонён
		memory = {}, -- [враг] = { pos, at, sure }
		notice = {}, -- [враг] = насколько уже замечен, 0…1
		errYaw = 0,
		errPitch = 0,
		coverAt = 0,
		mood = mood,
		bold = if mood == "psycho" then 1 elseif mood == "live" then math.random() * 0.45 else 0.3 + math.random() * 0.5, -- 0 — осторожный, 1 — напористый
		taste = math.random(1, 9000), -- какие улицы ему больше по душе: маршруты у ботов разные
		lane = (math.random() - 0.5) * 5.4, -- своя сторона улицы
		lullAt = os.clock() + 4 + math.random() * 8,
		pace = 0.9 + math.random() * 0.1,
		startAt = nil, -- после заморозки срываются с места не все разом
		far = {}, -- [враг] = удалось ли разглядеть его издалека
		seenSpots = {}, -- где уже был: чтобы обходить карту, а не топтаться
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

--[[
	Почти все враги почти всегда за стеной, причём за той же, что и миг назад. Поэтому бот помнит,
	что заслоняло врага, и сперва считает, пересекает ли взгляд эту коробку: это в разы дешевле луча
	по всей карте, а ответ тот же. Стену разбили или сдвинули — снова обычный луч.
]]
local function behind(wall: BasePart, from: Vector3, to: Vector3): boolean
	if not wall.Parent or not wall.CanQuery or not wall:IsA("Part") or wall.Shape ~= Enum.PartType.Block then
		return false
	end
	local cf, half = wall.CFrame, wall.Size / 2
	local a, d = cf:PointToObjectSpace(from), cf:VectorToObjectSpace(to - from)
	-- самые близкие к нулю направления чуть сдвинуты, чтобы не делить на ноль
	local dx = if math.abs(d.X) < 1e-6 then 1e-6 else d.X
	local dy = if math.abs(d.Y) < 1e-6 then 1e-6 else d.Y
	local dz = if math.abs(d.Z) < 1e-6 then 1e-6 else d.Z
	local x1, x2 = (-half.X - a.X) / dx, (half.X - a.X) / dx
	local y1, y2 = (-half.Y - a.Y) / dy, (half.Y - a.Y) / dy
	local z1, z2 = (-half.Z - a.Z) / dz, (half.Z - a.Z) / dz
	local near = math.max(math.min(x1, x2), math.min(y1, y2), math.min(z1, z2))
	local far = math.min(math.max(x1, x2), math.max(y1, y2), math.max(z1, z2))
	return near > 0 and near < 1 and near < far -- глаз внутри коробки луч тоже не видит её
end

-- Части тела, которые бот ищет глазами. Голова последняя: в неё целятся, если больше ничего не видно.
local function visiblePoint(eye: Vector3, foe, walls): (Vector3?, boolean)
	-- прежняя стена проверяется первой, см. behind
	local function clear(from: Vector3, to: Vector3): boolean
		local wall = walls[foe]
		if wall and behind(wall, from, to) then
			return false
		end
		local at, left = from, to - from
		for _ = 1, 3 do
			local hit = workspace:Raycast(at, left, sight)
			if hit == nil then
				return true
			end
			if not passable(hit) then -- сквозь витрину бот видит и стреляет, как человек
				walls[foe] = hit.Instance
				return false
			end
			if (to - hit.Position).Magnitude < 0.4 then
				return true
			end
			at = hit.Position + left.Unit * 0.4
			left = to - at
		end
		return false
	end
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
-- Темно ли там, где стоит боец. Считается не чаще раза в 0.4 с: ботов много, ламп тоже
local function gloomOf(foe, now: number): number
	if now > (foe.gloomAt or 0) then
		foe.gloomAt = now + 0.4
		foe.gloom = World.gloom(foe.root.Position)
	end
	-- вспышка выстрела выдаёт стрелка и в полной темноте
	return if now - (foe.shotAt or -9) < 0.6 then foe.gloom * 0.15 elseif foe.torch then foe.gloom * 0.3 else foe.gloom
end

local function findTarget(ent, brain, now: number, dt: number)
	local eye = eyeOf(ent)
	local look = CFrame.Angles(0, brain.yaw, 0).LookVector
	local best, bestScore, bestPoint, bestHead = nil, math.huge, nil, false
	local side = CFrame.Angles(0, brain.yaw, 0).RightVector
	local zoom = if ent.state.aim then glass(ent) else 1
	local eyes = 2 - (ent.trauma.Blind or 0)
	local seesAll = now > (ent.blindUntil or 0) and eyes > 0
	for _, foe in Entities.list do
		-- лежачих не трогают, но того, кто кричит под носом, отчаянный добьёт
		local loudmouth = foe.out and now - (foe.criedAt or -99) < 5 and (brain.mood == "psycho" or brain.bold > 0.7)
		if not foe.alive or (foe.out and not loudmouth) or foe.team == ent.team or not foe.root then
			brain.notice[foe] = nil
			continue
		end
		local delta = foe.root.Position - eye
		local dist = delta.Magnitude
		local seen = brain.notice[foe] or 0
		local facing = if dist > 0.1 then look:Dot(delta.Unit) else 1
		local point, onlyHead = nil, false
		local gloom = gloomOf(foe, now)
		if ent.torch and dist < 60 then -- свой фонарик освещает того, на кого смотришь
			gloom *= 0.45
		end
		-- ночью бот, как и игрок, видит вблизи
		local able = dist < FAR * (1 - Config.Night.Sight * gloom) * (if zoom >= SCOPE and facing > 0.96 then math.min(2.2, 0.8 + zoom * 0.28) else 1)
		if not able and dist < REACH and gloom < 0.3 then
			-- вдали человек — это точка: за десять секунд её замечает один из пяти. Выстрелы выдают чаще
			local roll = brain.far[foe]
			local loud = now - (foe.shotAt or 0) < 0.6
			if not roll or now > roll.at or (loud and not roll.loud) then
				local chance = (if loud then 0.45 else 0.2) * (if zoom >= SCOPE and facing > 0.9 then 2 else 1)
				roll = { at = now + 10, ok = math.random() < chance, loud = loud }
				brain.far[foe] = roll
			end
			able = roll.ok
		end
		-- в трубе видно только то, что прямо перед ней; без одного глаза не видно той стороны
		local wide = if zoom >= SCOPE then 0.82 elseif dist < FAR then 0.34 else 0.8
		local lost = eyes == 1 and dist > 4 and facing < 0.93 and side:Dot(delta) < 0
		if able and (facing > wide or dist < 7) and seesAll and not lost then
			point, onlyHead = visiblePoint(eye, foe, brain.walls)
			if point and Nades.smoked(eye, point) then
				point = nil
			end
		end
		if point then
			local speed = flat(foe.root.AssemblyLinearVelocity).Magnitude
			local rate = 1 / (0.12 + dist * 0.0035)
			rate *= if facing > 0.85 then 1 else 0.45
			rate *= 0.7 + math.min(speed, 16) * 0.035
			if onlyHead or foe.state.crouch then
				rate *= 0.6
			end
			if dist > 9 then
				rate *= 1 - 0.75 * gloom -- в темноте силуэт не сразу отличишь от стены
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
			local ears = 1 - (ent.deaf or 0) * 0.85 -- оглохший бот не слышит ни шагов, ни выстрелов
			local shot = now - (foe.shotAt or 0) < 0.5 and dist < (if gun.Quiet then 32 else 130) * ears
			local steps = dist < 26 * ears and flat(foe.root.AssemblyLinearVelocity).Magnitude > 13
			if (shot or steps) and now > (brain.hearAt or 0) then
				brain.hearAt = now + 0.5
				-- за дымом и стеной слышно только сторону: чем дальше, тем грубее
				local fog = Nades.smoked(eye, foe.root.Position)
				local blur = 1.5 + dist * (if fog then 0.24 else 0.16) * (if shot then 0.8 else 1)
				if shot and fog then
					brain.blindAt = brain.blindAt or now + 0.35 + math.random() * 0.8
				end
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

-- Укрытие рядом: место, которое враг не простреливает, маршрут к нему и точка, откуда выглянуть.
-- toward — цель бота: перебежка от укрытия к укрытию приближает его к ней.
local function takeCover(ent, brain, threat: Vector3, now: number, reach: number, toward: Vector3?): boolean
	local from = ent.root.Position
	brain.coverAt = now + 1.2
	local spot = Nav.cover(from, reach, function(pos)
		return not clear(threat, pos + UP * 2.3)
	end, toward, if toward then nil else threat)
	if not spot then
		return false
	end
	local over = clear(threat, spot.hide + UP * 4.5) -- за низким укрытием достаточно встать
	brain.cover = {
		way = spot.way,
		step = 1,
		hide = spot.hide,
		peek = if over then spot.hide else spot.peek,
		over = over,
		threat = threat,
		mode = "go",
		peeks = 0,
		at = now,
		till = now + spot.cost / 7 + 2,
	}
	brain.path = nil
	return true
end

-- Ведёт бота по укрытию: добежал → спрятался → выглянул → спрятался. false — укрытие больше не нужно.
local function useCover(ent, brain, now: number, wait: boolean): (boolean, boolean, boolean)
	local c = brain.cover
	if not c then
		return false, false, false
	end
	local root = ent.root.Position
	if c.mode == "go" then
		local point = c.way[c.step]
		while point and flat(point - root).Magnitude < 1.3 do
			c.step += 1
			point = c.way[c.step]
		end
		if not point then
			c.mode, c.at = "hide", now
			c.till = now + 0.3 + (1 - brain.bold) * 0.7 + ent.stress * 0.9 + math.random() * 0.4
		elseif now > c.till then
			brain.cover = nil
			return false, false, false
		else
			Steer.to(brain, point)
			return true, false, not brain.sees
		end
	end
	if c.mode == "hide" then
		if flat(c.hide - root).Magnitude > 0.9 then
			Steer.to(brain, c.hide)
		end
		-- враг обошёл и видит бота в укрытии: оно больше не прячет
		if brain.sees and now - c.at > 0.5 then
			brain.cover = nil
			brain.coverAt = 0
			return false, false, false
		end
		if now > c.till and not wait then
			if not c.peek or c.peeks >= 3 or (c.peeks > 0 and brain.bold > 0.55) then
				brain.cover = nil
				return false, false, false
			end
			c.mode, c.at, c.peeks = "peek", now, c.peeks + 1
			c.till = now + 1.4 + brain.bold * 1.6 + math.random() * 0.6
		end
		return true, true, false
	end
	-- выглядывает; если врага уже нет на месте, сидеть незачем — идёт дальше
	if not brain.sees and now - c.at > 0.9 then
		brain.cover = nil
		return false, false, false
	end
	if flat(c.peek - root).Magnitude > 0.9 then
		Steer.to(brain, c.peek)
	end
	if now > c.till or wait or (now - ent.lastHurt < 0.3 and brain.bold < 0.85) then
		c.mode, c.at = "hide", now
		c.till = now + 0.45 + ent.stress * 1.1 + math.random() * 0.6
	end
	return true, false, false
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

-- Свободная точка в зоне, до которой можно дойти
local function spotIn(name: string, k: number): Vector3?
	local last = nil
	for _ = 1, 7 do
		local p = World.randomPoint(name, k)
		if not p then
			return nil
		end
		last = p
		local id = Nav.node(p, p.Y - 1, 2)
		if id then
			return Nav.pos(id) + UP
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
			if ent.team == "G" and not (brain.guard and Bots.sapper) then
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
	elseif mode == "Case" then
		local bomb = Objective.bomb
		if bomb.carrier == ent then
			return Objective.home(ent.team), 3
		elseif bomb.state == "Dropped" and Objective.story and ent.team == "G" then
			-- взять портфель правительство не может: стережёт место и перехватывает
			local p = bomb.pos + Vector3.new(wobble(26), 0, wobble(26))
			local id = Nav.node(p, p.Y, 3)
			return if id then Nav.pos(id) + UP else spotIn("HoldZone", 0.95), 4
		elseif bomb.state == "Dropped" then
			return bomb.pos + UP, 3
		elseif bomb.carrier and bomb.carrier.root then
			local mine = bomb.carrier.team == ent.team
			-- свои идут рядом с носильщиком, чужие отрезают ему дорогу домой
			local home = Objective.home(bomb.carrier.team)
			local at = if mine then bomb.carrier.root.Position elseif ent.seed % 2 == 0 then (bomb.pos or home) else home:Lerp(bomb.pos or home, 0.35)
			for _ = 1, 6 do
				local p = at + Vector3.new(wobble(22), 0, wobble(22))
				local id = Nav.node(p, p.Y - 1, 3)
				if id then
					return Nav.pos(id) + UP, 3
				end
			end
			return home, 3
		end
		return spotIn("HoldZone", 0.6), 4
	elseif mode == "War" and (ent.seed + math.floor(os.clock() / 60)) % 5 < 2 then
		return spotIn("HoldZone", 0.95), 6
	elseif mode == "Hold" then
		return spotIn("HoldZone", if ent.team == "T" then 0.8 else 0.6), 4
	end
	local names = { "SiteA", "SiteB", "HoldZone" }
	return spotIn(names[math.random(1, #names)], 0.9), 6
end

local function drop(brain)
	brain.path = nil
end

-- Маршрут считает Nav. Осторожные обходят места, где недавно видели врага.
local function goTo(ent, brain, goal: Vector3)
	local now = os.clock()
	if brain.pathing or not ent.root or now < (brain.routeAt or 0) then
		return
	end
	brain.pathing = true
	brain.routeAt = now + 0.45
	local avoid = {}
	for foe, note in brain.memory do
		if foe.alive and now - note.at < 8 and flat(note.pos - goal).Magnitude > 20 then
			table.insert(avoid, { pos = note.pos, reach = 22, cost = math.floor((1 - brain.bold) * 26) })
		end
	end
	if brain.bad and now < brain.bad.till then
		table.insert(avoid, { pos = brain.bad.pos, reach = 3, cost = 90 })
	end
	Learn.avoid(goal, (1 - brain.bold) * (if brain.rush then 0 else 1.6), avoid)
	-- товарищи уже идут этими улицами: отряд расходится по карте, а не вытягивается в цепочку
	local crowd = 0
	for _, mate in Entities.living(ent.team) do
		local other = mate ~= ent and brains[mate]
		if other and other.path and crowd < 12 and not brain.rush then
			for i = other.step + 1, #other.path - 1, 2 do
				if crowd < 12 and flat(other.path[i] - goal).Magnitude > 24 then
					crowd += 1
					table.insert(avoid, { pos = other.path[i], reach = 8, cost = 5 })
				end
			end
		end
	end
	task.spawn(function()
		local points = Nav.path(ent.root.Position, goal, {
			seed = brain.taste,
			avoid = if #avoid > 0 then avoid else nil,
			alive = function()
				return brains[ent] == brain and ent.alive and ent.root ~= nil
			end,
		})
		brain.pathing = false
		if brains[ent] ~= brain or not ent.alive then
			return
		end
		if points then
			brain.path = Steer.lane(brain, points)
			brain.step = 1
			brain.fails = 0
			brain.goal = goal
			brain.best = math.huge
			brain.gainAt = os.clock()
		else
			-- дороги нет: эту цель забываем и берём другую, а не идём в стену
			drop(brain)
			brain.goal = nil
			brain.fails += 1
			brain.arrived = nil
			brain.routeAt = os.clock() + math.min(2, 0.4 * brain.fails)
		end
	end)
end

-- Дальше по маршруту ведёт Steer, каждый кадр. Здесь только решения: куда смотреть и что делать, если застрял
local function follow(ent, brain)
	local path = brain.path
	if not path then
		if brain.follow then
			Steer.stop(brain)
		end
		return
	end
	brain.follow = true
	if brain.lost then
		-- до точки не становится ближе: это место запоминаем и обходим
		local goal = brain.goal
		brain.bad = { pos = brain.lost, till = os.clock() + 12 }
		brain.lost = nil
		drop(brain)
		if goal then
			brain.routeAt = 0
			goTo(ent, brain, goal)
		end
		return
	end
	if not brain.target and not brain.watching then
		local ahead = flat(path[math.min(brain.step + 1, #path)] - ent.root.Position)
		if ahead.Magnitude > 1 then
			lookAt(brain, ahead.Unit)
		end
	end
end

-- Уткнулся: шаг в свободную сторону, потом другая дорога. Прыжок только через преграду по колено (см. Steer)
local function unstick(ent, brain, now: number)
	local root = ent.root.Position
	if (root - brain.movedPos).Magnitude > 1.6 then
		brain.movedPos = root
		brain.movedAt = now
		brain.stuck = 0
	elseif brain.path and now - brain.movedAt > 0.9 then
		brain.stuck = (brain.stuck or 0) + 1
		brain.movedAt = now
		local right = CFrame.Angles(0, brain.yaw, 0).RightVector
		local first = if math.random() < 0.5 then 1 else -1
		brain.side = nil
		for _, dir in { right * first, -right * first, right:Cross(UP), -right:Cross(UP) } do
			if Nav.flat(root, root + dir * 3, 1) then
				brain.side = root + dir * 3
				break
			end
		end
		if not brain.side then
			local id = Nav.node(root, nil, 5)
			brain.side = id and Nav.pos(id) + UP * 3
		end
		brain.sideUntil = now + 0.45 + math.random() * 0.2
		if brain.stuck >= 2 then
			brain.bad = { pos = root, till = now + 12 }
			drop(brain)
		end
		if brain.stuck >= 4 then
			brain.arrived, brain.goal = nil, nil
			brain.stuck = 0
		end
	end
end

-- Сколько врагов бот помнит рядом и сколько своих
local function odds(ent, brain, now: number): (number, number)
	local foes, mates = 0, 0
	for foe, note in brain.memory do
		if foe.alive and now - note.at < 5 and (note.pos - ent.root.Position).Magnitude < 80 then
			foes += 1
		end
	end
	for _, mate in Entities.living(ent.team) do
		if mate ~= ent and mate.root and (mate.root.Position - ent.root.Position).Magnitude < 50 then
			mates += 1
		end
	end
	return foes, mates
end

-- Место для «выжить»: недавно не был, прикрыто с боков, но не тупик
local function roamSpot(ent, brain, away: Vector3?): Vector3?
	local best, bestScore = nil, -math.huge
	local root = ent.root.Position
	-- место, откуда живые игроки часто выбивали врагов: сесть там самому или проверить, нет ли там человека
	if not away and math.random() < 0.3 then
		local nest = Learn.nest(root, 110)
		local spot = nest and Nav.node(nest)
		if nest and spot and flat(nest - root).Magnitude > 12 then
			return nest
		end
	end
	for _ = 1, 9 do
		local p = Nav.random(1)
		if p then
			local spot = p + UP * 2.6
			local walls = 0
			for i = 0, 5 do
				if workspace:Raycast(spot, CFrame.Angles(0, i * 1.047, 0).LookVector * 11, sight) then
					walls += 1
				end
			end
			local dist = flat(spot - root).Magnitude
			local score = (if walls >= 2 and walls <= 4 then 22 elseif walls > 5 then -20 else 0) - math.abs(dist - 55) * 0.25 + math.random() * 22
			for _, old in brain.seenSpots do
				score -= math.max(0, 40 - flat(old - spot).Magnitude) * 0.7
			end
			if away then
				score += flat(spot - away).Magnitude * 0.55 - (if clear(away + UP * 2, spot) then 25 else 0)
			end
			if score > bestScore then
				best, bestScore = p + UP, score
			end
		end
	end
	if best then
		table.insert(brain.seenSpots, best)
		if #brain.seenSpots > 5 then
			table.remove(brain.seenSpots, 1)
		end
	end
	return best
end

--[[
	Обход. Кто-то из своих уже держит врага, значит второму незачем лезть в тот же проход: он ищет место
	сбоку от врага, откуда его видно. Один на один обходит только тот, кто осторожен.
]]
local function flank(ent, brain, foe: Vector3): Vector3?
	local root = ent.root.Position
	local mine = flat(root - foe)
	if mine.Magnitude < 14 then
		return nil
	end
	local held = 0
	for _, mate in Entities.living(ent.team) do
		local other = mate ~= ent and brains[mate]
		if mate.player and (mate.root.Position - foe).Magnitude < 90 or other and (other.target or other.press) and other.point and flat(other.point - foe).Magnitude < 25 then
			held += 1
		end
	end
	if held == 0 and brain.bold > 0.5 then
		return nil
	end
	local best, bestScore = nil, -math.huge
	for _ = 1, 16 do
		local p = Nav.random(1)
		local off = p and flat(p - foe)
		if p and off.Magnitude > 9 and off.Magnitude < 42 then
			local turn = off.Unit:Dot(mine.Unit) -- 1 — тот же проход, 0 — ровно сбоку, -1 — со спины
			if turn < 0.6 then
				local score = 20 - math.abs(turn + 0.1) * 14 - flat(p - root).Magnitude * 0.12 + (if clear(p + UP * 2.6, foe + UP) then 14 else 0) + math.random() * 6
				if score > bestScore then
					best, bestScore = p + UP, score
				end
			end
		end
	end
	return best
end

-- Напарник: в одиночку по карте не ходят. Второй идёт следом и смотрит в другую сторону
local function buddy(ent, brain): Vector3?
	local best, gap = nil, 60
	for _, mate in Entities.living(ent.team) do
		local other = mate ~= ent and mate.root and not mate.out and brains[mate]
		local far = other and flat(mate.root.Position - ent.root.Position).Magnitude or 1e9
		if (mate.player and mate ~= ent or other and other.goal and other.pal ~= ent) and mate.root and far < gap then
			best, gap = mate, far
		end
	end
	brain.pal = best
	if not best then
		return nil
	end
	local other = brains[best]
	local goal = if other and other.goal then other.goal else best.root.Position
	for _ = 1, 6 do
		local p = Nav.random(1)
		if p and flat(p - goal).Magnitude < 20 and flat(p - goal).Magnitude > 5 then
			return p + UP
		end
	end
	return if other then goal else nil
end

--[[
	Бот-подрывник. Растяжку тянет в узком проходе, когда вокруг тихо; тротил кладёт один раз у точки или на
	тропе и звонит, только если рядом с ним враг, которого видит кто-то из своих, а сами свои далеко.
]]
local function sap(ent, brain, now: number): boolean
	if ent.using and ent.use and (ent.use.kind == "Tnt" or ent.use.kind == "Wire" or ent.use.kind == "Cut") then
		Steer.stop(brain)
		setState(ent, true, false, false)
		return true
	end
	-- чужая закладка под ногами: заметил — снял. Замечает не каждый и не всегда
	if not ent.using and now > (brain.trapAt or 0) then
		brain.trapAt = now + 0.35
		local wire, owner = Mines.foeNear(ent)
		local key = wire or owner and Mines.charges[owner]
		if key and not (key.seen or {})[ent] then
			key.seen = key.seen or {}
			key.seen[ent] = true
			if math.random() < (if ent.class == "Demo" then 0.95 else 0.45) * (1 - ent.stress * 0.5) and Mines.use(ent, true) then
				drop(brain)
				Steer.stop(brain)
				return true
			end
		end
	end
	if ent.class ~= "Demo" or not Objective.live or ent.using then
		return false
	end
	local charge = Mines.charges[ent]
	if charge and not charge.ring and now > (brain.callAt or 0) then
		brain.callAt = now + 0.4
		local foes, seen = 0, false
		for _, one in Entities.living() do
			local gap = one.root and (one.root.Position - charge.pos).Magnitude or 1e9
			if one.team == ent.team then
				if gap < Config.Demo.TntRadius * 0.7 then
					return false
				end
				seen = seen or one.root ~= nil and gap < 150 and clear(eyeOf(one), charge.pos + UP * 2)
			elseif gap < 15 then
				foes += 1
			end
		end
		if foes > 0 and seen and Mines.dial(ent) then
			return false
		end
	end
	if now < (brain.sapAt or 0) or brain.target or recall(brain, ent.root.Position, now, 5) or ent.stress > 0.55 or now - (Bots.startedAt or now) < 7 then
		return false
	end
	brain.sapAt = now + 1.2
	local root = ent.root.Position
	if not charge and ent.char:GetAttribute("Tnt") == 1 then
		local site = World.inZone("SiteA", root) or World.inZone("SiteB", root) or World.inZone("HoldZone", root)
		if (site or now - Bots.startedAt > 35) and Mines.start(ent, "Tnt") then
			drop(brain)
			return true
		end
	end
	if (ent.wires or 0) > 0 then
		local side = ent.root.CFrame.RightVector
		local l, r = workspace:Raycast(root, side * -7, sight), workspace:Raycast(root, side * 7, sight)
		if l and r and l.Distance + r.Distance < 11 and Mines.start(ent, "Wire") then
			drop(brain)
			return true
		end
	end
	return false
end

-- Враг остался один и затих: команда прочёсывает карту. Каждый берёт угол, где ещё никто не был
local swept: { [string]: { Vector3 } } = { T = {}, G = {} }
local sweptAt = 0
local sweptSince: { [string]: number } = {}
local function sweepSpot(ent, brain): Vector3?
	local best, bestScore = nil, -math.huge
	for _ = 1, 12 do
		local p = Nav.random(1)
		if p then
			local lonely = 90
			for _, old in swept[ent.team] do
				lonely = math.min(lonely, flat(old - p).Magnitude)
			end
			for _, mate in Entities.living(ent.team) do
				local other = mate ~= ent and brains[mate]
				if other and other.goal then
					lonely = math.min(lonely, flat(other.goal - p).Magnitude)
				end
			end
			local score = lonely - flat(p - ent.root.Position).Magnitude * 0.22 + math.random() * 12
			if score > bestScore then
				best, bestScore = p + UP, score
			end
		end
	end
	return best
end

local function lastFoe(ent): any
	local foes = Entities.living(Config.Teams[ent.team].Enemy)
	return if #foes == 1 then foes[1] else nil
end

-- Где уже смотрели. Чем дольше ищут, тем больше выдаёт шорох: направление узнают, место нет
local function stepSweep(now: number)
	if now < sweptAt then
		return
	end
	sweptAt = now + 1.5
	for team, list in swept do
		local foes = Entities.living(Config.Teams[team].Enemy)
		if #foes ~= 1 then
			if #list > 0 then
				table.clear(list)
			end
			sweptSince[team] = nil
			continue
		end
		sweptSince[team] = sweptSince[team] or now
		for _, ent in Entities.living(team) do
			if ent.bot and ent.root then
				table.insert(list, ent.root.Position)
				local brain = brains[ent]
				if brain and foes[1].root and now - sweptSince[team] > 25 and now > (brain.hintAt or 0) then
					brain.hintAt = now + 11 + math.random() * 5
					remember(brain, foes[1], foes[1].root.Position + Vector3.new(wobble(48), 0, wobble(48)), false, now)
					brain.hunt = now + 9
				end
			end
		end
		while #list > 90 do
			table.remove(list, 1)
		end
	end
end

-- Живым бот нужен команде: в эти минуты даже осторожный идёт на задание
local function dutyCalls(ent, brain): boolean
	local bomb = Objective.bomb
	if bomb.carrier == ent then
		return true
	elseif Objective.mode == "Bomb" and bomb.state == "Planted" then
		return ent.team == "G" or brain.bold > 0.2
	elseif Objective.mode == "Bomb" and bomb.state == "Dropped" and ent.team == "T" then
		return brain.bold > 0.25
	elseif Objective.story and ent.team == "T" then
		return brain.bold > 0.2
	elseif Objective.mode == "Case" then
		return bomb.carrier ~= nil or brain.bold > 0.35
	elseif Objective.mode == "War" then
		return brain.bold > 0.5
	end
	return os.clock() - (Bots.startedAt or 0) > (Bots.length or Config.Match.RoundTime) * (if (Bots.length or 0) > 200 then 0.25 else 0.55)
end

function setState(ent, crouch: boolean, sprint: boolean, aim: boolean)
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

-- Куда бот пробивается с боем
local function aimGoal(ent, brain, now: number): Vector3?
	if brain.mood == "psycho" and brain.point then
		return brain.point
	end
	if brain.goal then
		return brain.goal
	end
	if (brain.mood == "task" or dutyCalls(ent, brain)) and now > (brain.goalAt or 0) then
		brain.goalAt = now + 3
		brain.goal = pickGoal(ent, brain)
	end
	return brain.goal
end

--[[
	Бой: враг на виду. Бот не стоит столбом, а делает одно из трёх:
	  прячется — перезарядка, рана, численный перевес врага;
	  наступает — перебежками от укрытия к укрытию в сторону своей цели, стреляя на ходу;
	  держит угол — выглядывает из-за укрытия и снова уходит за него.
	Если укрытия рядом нет, качается из стороны в сторону, как раньше.
]]
local function fight(ent, brain, def, now: number): (boolean, boolean, boolean)
	local eye = eyeOf(ent)
	local w = Arsenal.current(ent)
	local dist = (brain.point - eye).Magnitude
	local root = ent.root.Position
	local threat = eyeOf(brain.target)
	if def and def.Class == "Grenade" and now > (brain.tossing or 0) then
		Arsenal.best(ent)
	elseif def and def.Class == "Pistol" and ent.inv[1] and ent.inv[1].mag + ent.inv[1].reserve > 0 and not (w and w.mag > 0 and dist < 25) then
		Arsenal.equip(ent, 1)
	end
	local empty = ent.reload ~= nil or (w ~= nil and w.mag <= 0)
	local psycho = brain.mood == "psycho"

	-- «Выжить»: ранен или врагов больше — уходит из боя
	if brain.mood == "live" and not brain.order and now > (brain.fleeAt or 0) then
		local foes, mates = odds(ent, brain, now)
		if (ent.hp < 55 and now - ent.lastHurt < 2.5) or ent.stress > 0.7 or foes > mates + 1 then
			brain.fleeAt = now + 7
			brain.fleeUntil = now + 4.5
			takeCover(ent, brain, threat, now, 26)
		end
	end
	-- пора прятаться
	local hurt = now - ent.lastHurt < 1.2 and (ent.hp < 45 or ent.stress > 0.75) and brain.bold < 0.8 and not psycho
	if (empty or hurt) and not brain.cover and now > brain.coverAt then
		takeCover(ent, brain, threat, now, 20)
	end
	-- вдали и на середине — перебежка, вплотную уже поздно
	if not brain.cover and dist > 16 and now > brain.coverAt and now > (brain.boundAt or 0) then
		brain.boundAt = now + 2.5 + math.random() * 2
		if not psycho or math.random() < 0.3 then
			takeCover(ent, brain, threat, now, 24, if brain.bold > 0.3 then aimGoal(ent, brain, now) else nil)
		end
	end
	local busy, low, run = useCover(ent, brain, now, empty)
	if busy then
		brain.path = nil
		return low, run and dist > 40, not run and dist > 22 and brain.cover ~= nil and brain.cover.mode == "peek"
	end

	-- укрытия нет: смелый и тот, у кого задание, идёт вперёд и стреляет на ходу
	local goal = if brain.bold > 0.4 or psycho then aimGoal(ent, brain, now) else nil
	if goal and not empty and dist > 12 and flat(goal - root).Magnitude > 6 then
		if not brain.path and not brain.pathing then
			goTo(ent, brain, goal)
		end
		if brain.path then
			follow(ent, brain)
			unstick(ent, brain, now)
			return false, false, dist > 30 and not psycho
		end
	end
	brain.path = nil

	if now > brain.strafeAt then
		-- вдали бот замирает на время очереди, вблизи почти всё время двигается
		local still = dist > 45 and brain.strafe ~= 0 or math.random() < 0.2
		brain.strafeAt = now + (if still then 0.7 else 0.35) + math.random() * 0.7
		brain.strafe = if still then 0 elseif math.random() < 0.5 then 1 else -1
		brain.crouch = still and dist > 30 and math.random() < 0.45
		brain.push = if psycho and dist > 14 then 1 elseif def and def.Class == "Shotgun" and dist > 14 then 1 elseif def and def.Class == "Rifle" and dist < 22 then -1 else 0
	end
	-- наклон корпуса, как у живого: высовываясь из-за угла, бот заваливает плечо в шаг
	local lean = if brain.strafe ~= 0 and ent.state.aim then brain.strafe * 0.62 else 0
	if lean ~= 0 then
		local right = ent.root.CFrame.RightVector * lean
		if not clear(eyeOf(ent), eyeOf(ent) + right * 1.8) then
			lean = 0 -- в эту сторону стена: наклоняться некуда
		end
	end
	if (brain.lean or 0) ~= lean then
		brain.lean = lean
		ent.state.lean = lean -- хитбокс наклоняется вместе с моделью, а не вместо неё
		ent.char:SetAttribute("Lean", lean)
	end
	local go = ent.root.CFrame.RightVector * brain.strafe * 4 + flat(brain.point - eye).Unit * (brain.push or 0) * 4
	if go.Magnitude > 0.1 and not Nav.flat(root, root + go, 1) then
		brain.strafe = -brain.strafe -- там стена или обрыв
		brain.push = 0
		go = ent.root.CFrame.RightVector * brain.strafe * 4
		if not Nav.flat(root, root + go, 1) then
			go = Vector3.zero
		end
	end
	Steer.to(brain, root + go)
	return brain.crouch == true and go.Magnitude < 0.1, false, dist > 22
end

local function tossNade(ent, brain, slot: number, dir: Vector3, now: number)
	-- глазомер подводит всех: недолёт, перелёт, в сторону. Напуганный кидает совсем наугад
	local miss = 5.5 + ent.stress * 8 + (if math.random() < 0.18 then 9 else 0)
	dir = (CFrame.lookAt(Vector3.zero, dir) * CFrame.Angles(math.rad(wobble(miss * 0.9)), math.rad(wobble(miss * 1.5)), 0)).LookVector
	Arsenal.equip(ent, slot)
	lookAt(brain, dir)
	brain.tossing = now + 1.1
	brain.nadeAt = now + 14
	task.delay(math.max(0.5, ent.readyAt - now + 0.05), function()
		if ent.alive and brains[ent] == brain and ent.slot == slot then
			Nades.throw(ent, dir, false)
		end
	end)
end

-- Граната: дымит перед закладкой, кидает осколочную туда, где враг спрятался
local function considerNade(ent, brain, now: number): boolean
	if now < (brain.nadeAt or 0) or not Arsenal.canFire or ent.reload or ent.using then
		return false
	end
	brain.nadeAt = now + 1.5
	-- дым на точку, пока заряд ещё в пути
	local zone = brain.site and World.zones[brain.site]
	if ent.inv[5] and zone and ent.team == "T" and Objective.mode == "Bomb" and Objective.bomb.state == "Carried" then
		local eye = eyeOf(ent)
		local to = zone.cf.Position - eye
		local dist = to.Magnitude
		local dir = (flat(to).Unit + UP * (0.05 + dist * 0.0052)).Unit
		if dist > 28 and dist < 80 and not workspace:Raycast(eye, dir * 18, sight) then
			tossNade(ent, brain, 5, dir, now)
			return true
		end
	end
	local note = recall(brain, ent.root.Position, now, 3.5)
	if not note or not ent.inv[4] and not ent.inv[6] then
		return false
	end
	local eye = eyeOf(ent)
	local to = note.pos - eye
	local dist = to.Magnitude
	if dist < 30 or dist > 85 or math.random() > 0.2 then
		return false
	end
	for _, mate in Entities.living(ent.team) do
		if mate.root and (mate.root.Position - note.pos).Magnitude < 26 then
			return false
		end
	end
	local slot = if ent.inv[4] and (not ent.inv[6] or math.random() < 0.6) then 4 else 6
	-- угол навеса под дальность: чем дальше, тем выше
	local dir = (flat(to).Unit + UP * (0.05 + dist * 0.0052)).Unit
	if workspace:Raycast(eye, dir * 9, sight) then
		return false
	end
	tossNade(ent, brain, slot, dir, now)
	return true
end

--[[
	Сапёр. Заряд снимает один — тот, кто дойдёт раньше; с набором ему дают фору. Остальные встают
	вокруг и прикрывают. Человек взялся сам — бот отходит в прикрытие. Не успевают — уходят от взрыва.
]]
Bots.sapper = nil :: any
local sapperAt = 0
function pickSapper(now: number)
	if now < sapperAt then
		return
	end
	sapperAt = now + 0.5
	local bomb = Objective.bomb
	if Objective.mode ~= "Bomb" or bomb.state ~= "Planted" or not Objective.live then
		Bots.sapper = nil
		return
	end
	local left = bomb.explodeAt - now
	local best, bestTime = nil, math.huge
	for _, ent in Entities.living("G") do
		local brain = brains[ent]
		if ent.bot and brain and ent.root and not ent.out and not ent.crawl and (ent.trauma.Blind or 0) < 2 and now > (brain.lostWay or 0) then
			local gap = flat(ent.root.Position - bomb.pos).Magnitude + math.abs(ent.root.Position.Y - bomb.pos.Y) * 2
			local cost = gap * 1.35 / 15 + M.DefuseTime * (if ent.kit then M.KitTime else 1) - (if ent == Bots.sapper then 2 else 0)
			if bomb.worker == ent then
				cost = 0
			end
			if cost < bestTime then
				best, bestTime = ent, cost
			end
		end
	end
	local human = bomb.worker and bomb.worker.player
	Bots.sapper = if human then nil else best
	Bots.late = not human and bestTime > left + 1.5 and left < 14
	for _, ent in Entities.living("G") do
		local brain = brains[ent]
		if ent.bot and brain then
			local guard = ent ~= Bots.sapper
			if brain.guard ~= guard then
				brain.guard = guard
				drop(brain)
				brain.goal, brain.arrived = nil, nil
			end
		end
	end
end

-- Ход сапёра. true — он занят зарядом, остальное подождёт
function defuse(ent, brain, def, now: number): boolean
	if Bots.sapper ~= ent then
		return false
	end
	local bomb = Objective.bomb
	if bomb.state ~= "Planted" or not ent.root then
		return false
	end
	local root = ent.root.Position
	local left = bomb.explodeAt - now
	local need = M.DefuseTime * (if ent.kit then M.KitTime else 1)
	local gap = (root - bomb.pos).Magnitude
	local foe = brain.target and brain.point and (brain.point - root).Magnitude or nil
	if Bots.late and not (bomb.worker == ent) then
		-- не успеть: живой солдат дороже
		if not brain.path and not brain.pathing then
			local spot = roamSpot(ent, brain, bomb.pos)
			if spot then
				goTo(ent, brain, spot)
			end
		end
		follow(ent, brain)
		unstick(ent, brain, now)
		setState(ent, false, Vitals.canSprint(ent.char), false)
		ent.hum.WalkSpeed = Vitals.speed(ent.char, 1, { sprint = true })
		return true
	end
	-- время есть, враг на виду — сперва бой. Время вышло — работает под огнём
	local spare = left - need - math.max(0, gap - 5) / 13
	if foe and spare > 5 and not (bomb.worker == ent and left - (need - (now - ent.use.at)) < 5) and (now - ent.lastHurt < 1.5 or foe < 45) then
		return false
	end
	local weight = if def then def.Weight else 1
	if gap < 5.5 then
		Steer.stop(brain)
		drop(brain)
		if not (ent.use and ent.use.kind == "Defuse") then
			if ent.using then
				Objective.stopUse(ent)
			end
			if Objective.use(ent, true) then
				Bots.say(ent, 122)
			end
		end
		setState(ent, true, false, false)
		ent.hum.WalkSpeed = 0
		return true
	end
	if ent.using then
		Objective.stopUse(ent)
	end
	if not brain.pathing and (not brain.path or brain.saving ~= "bomb") then
		if brain.saving == "bomb" and brain.fails > 2 then
			brain.lostWay = now + 8 -- не дойти: пусть попробует другой
			brain.saving = nil
			return false
		end
		brain.saving = "bomb"
		goTo(ent, brain, bomb.pos + UP)
	end
	follow(ent, brain)
	unstick(ent, brain, now)
	local run = brain.path ~= nil and not foe
	setState(ent, false, run and Vitals.canSprint(ent.char), false)
	ent.hum.WalkSpeed = Vitals.speed(ent.char, weight, { sprint = run })
	return true
end

--[[
	Вот-вот рванёт, и бот это видит или слышит. Есть время — бежит за угол, нет — падает на живот
	ногами к взрыву и закрывает голову. Когда всё стихло, ещё секунду лежит и встаёт.
	Узнаёт он только честно: гранату — глазами или по стуку рядом, телефон — на слух, заряд — по писку.
]]
local function peril(ent, now: number): (Vector3?, number, number, string?)
	local root, eye = ent.root.Position, eyeOf(ent)
	local ears = 1 - (ent.deaf or 0)
	local best, bestLeft, bestReach, bestKey = nil, 1e9, 0, nil
	local function note(pos: Vector3, left: number, reach: number, key: string)
		if left < bestLeft and (pos - root).Magnitude < reach then
			best, bestLeft, bestReach, bestKey = pos, left, reach, key
		end
	end
	for _, n in Nades.flying do
		if n.def.Kind == "Frag" and (n.rest or n.bounced > 0) then
			local gap = (n.pos - root).Magnitude
			if gap < 9 * ears + 2 or gap < n.def.Radius + 4 and clear(eye, n.pos + UP * 0.6) then
				note(n.pos, n.boomAt - now, n.def.Radius + 4, "nade" .. n.id)
			end
		end
	end
	for _, call in Caller.calls do
		if call.ent ~= ent and (call.pos - root).Magnitude < 90 * ears then
			note(call.pos, call.at - now, Config.Kamikaze.Radius + 6, "call" .. call.ent.id)
		end
	end
	for owner, charge in Mines.charges do
		if charge.ring and owner ~= ent and (charge.pos - root).Magnitude < 70 * ears then
			note(charge.pos, charge.ring - now, Config.Demo.TntRadius + 4, "tnt" .. owner.id)
		end
	end
	local bomb = Objective.bomb
	if bomb.state == "Planted" and Objective.live and bomb.explodeAt and bomb.explodeAt - now < 7 and Bots.sapper ~= ent and bomb.worker ~= ent then
		note(bomb.pos, bomb.explodeAt - now, M.BlastRadius * 1.05, "bomb")
	end
	local buzz = Drones.near(root, ent.team, 15)
	if buzz and clear(eye, buzz) then
		note(buzz, 0.5, 16, "drone")
	end
	return best, bestLeft, bestReach, bestKey
end

local function lie(ent, brain, now: number, on: boolean)
	if ent.state.prone ~= on then
		ent.state.prone = on
		ent.char:SetAttribute("Prone", on)
		ent.char:SetAttribute("Cower", on)
	end
	if not on then
		brain.lieUntil = nil
	end
end

-- true — бот спасается, остальные дела подождут
local function dodge(ent, brain, def, now: number): boolean
	if brain.lieUntil then
		if now < brain.lieUntil and not ent.crawl then
			setState(ent, false, false, false)
			Steer.stop(brain)
			ent.hum.WalkSpeed = 0
			return true
		end
		lie(ent, brain, now, false)
		brain.arrived = nil
	end
	if ent.crawl or ent.drag or ent.treater then
		return false
	end
	local pos, left, reach, key = peril(ent, now)
	if not pos then
		brain.peril = nil
		return false
	end
	local p = brain.peril
	if not p or p.key ~= key then
		-- сообразить тоже нужно время, а перепуганный иногда застывает на месте
		local slow = 0.18 + math.random() * 0.3 + ent.stress * 0.35 + (if ent.stress > 0.75 and math.random() < 0.3 then 1.1 else 0)
		p = { key = key, at = now + slow }
		brain.peril = p
	end
	if now < p.at then
		return false
	end
	local root = ent.root.Position
	if ent.using then
		Objective.stopUse(ent)
	end
	brain.target, brain.point = nil, nil
	if not p.said then
		p.said = true
		Damage.scare(ent, 0.12)
		if math.random() < 0.45 then
			Bots.say(ent, if key:sub(1, 4) == "nade" and math.random() < 0.6 then 106 else 135)
		end
	end
	local hidden = not clear(pos + UP * 1.2, root)
	if hidden and brain.cover == nil or left < 0.75 or p.stuck then
		if left < 0.9 or p.stuck then
			-- лицом от взрыва, руками на затылок
			drop(brain)
			Steer.stop(brain)
			local away = flat(root - pos)
			if away.Magnitude > 0.5 then
				lookAt(brain, away.Unit)
			end
			lie(ent, brain, now, true)
			brain.lieUntil = now + math.max(0, left) + 0.7 + math.random() * 0.9 + ent.stress * 0.8
			ent.hum.WalkSpeed = 0
			return true
		end
		-- уже за стеной: пригнулся и ждёт
		drop(brain)
		Steer.stop(brain)
		setState(ent, true, false, false)
		ent.hum.WalkSpeed = 0
		return true
	end
	local weight = if def then def.Weight else 1
	local top = Vitals.speed(ent.char, weight, { sprint = true })
	if not p.run then
		p.run = true
		drop(brain)
		if not takeCover(ent, brain, pos + UP * 1.2, now, math.clamp((left - 0.6) * top * 0.8, 4, 26)) then
			-- прятаться негде: просто прочь, куда свободно
			local out = flat(root - pos)
			out = if out.Magnitude > 0.5 then out.Unit else CFrame.Angles(0, math.random() * 6.28, 0).LookVector
			for _, turn in { 0, 0.6, -0.6, 1.2, -1.2 } do
				local dir = CFrame.Angles(0, turn, 0) * out
				local far = math.min(reach, (left - 0.4) * top)
				if Nav.flat(root, root + dir * math.max(4, far * 0.6), 1) then
					brain.side, brain.sideUntil = root + dir * far, now + left - 0.6
					break
				end
			end
			p.stuck = now >= (brain.sideUntil or 0)
		end
	end
	if brain.cover then
		local busy, low = useCover(ent, brain, now, true)
		if busy and low then
			setState(ent, true, false, false)
			return true
		end
	end
	local run = Vitals.canSprint(ent.char)
	setState(ent, false, run, false)
	ent.hum.WalkSpeed = Vitals.speed(ent.char, weight, { sprint = run })
	return true
end

-- Дыхание бота: те же правила, что у игрока, поэтому вечно бежать он не может
local function pant(ent, brain, dt: number, sprint: boolean): boolean
	local extra = math.max(0, (ent.char:GetAttribute("Load") or 0) - Config.Move.LoadFree)
	local tired = (1 + extra * Config.Move.LoadTire) * Classes.tire(ent.class)
	local wind = brain.wind or 1
	if sprint and not brain.spent then
		wind = math.max(0, wind - Config.Move.StaminaDrain * tired * dt)
		brain.worn = math.min(Config.Move.FatigueMax, (brain.worn or 0) + Config.Move.Fatigue * tired * dt)
	else
		brain.worn = math.max(0, (brain.worn or 0) - (if Steer.moving(brain) then 0 else Config.Move.FatigueRest) * dt)
		wind = math.min(math.max(wind, 1 - brain.worn), wind + Config.Move.StaminaRegen / math.sqrt(tired) * dt)
	end
	brain.wind = wind
	if wind <= 0.02 then
		brain.spent = true
	elseif brain.spent and wind > math.min(0.4, 0.7 * (1 - (brain.worn or 0))) then
		brain.spent = false
	end
	return sprint and not brain.spent
end

local function think(ent, brain, now: number)
	local w, def = Arsenal.current(ent)
	local char = ent.char
	local dt = math.min(0.4, now - (brain.lastThink or now))
	brain.lastThink = now
	local target, point, onlyHead = findTarget(ent, brain, now, dt)
	chooseGlass(ent, brain, now, if target then (point :: Vector3 - eyeOf(ent)).Magnitude else nil)
	brain.sees = target ~= nil
	brain.watching = false
	if not ent.out and dodge(ent, brain, def, now) then
		return
	end

	if target then
		if target ~= brain.target then
			brain.target = target
			brain.fails = 0
			local skill = Config.Bots.Skill
			brain.reactAt = now + (0.34 - skill * 0.2 + math.random() * 0.22) * (1 + ent.stress * 0.9) / Learn.edge
			-- первые пули часто идут мимо, потом бот пристреливается
			local first = 5 - skill * 3.3 + ent.stress * ent.stress * 4.5
			if ent.stress > 0.6 and math.random() < 0.4 then
				-- нервы сдали: кто-то цепенеет, кто-то палит не целясь
				if math.random() < 0.45 then
					brain.freezeUntil = now + 0.5 + math.random() * 0.9
				else
					brain.panicUntil = now + 1 + math.random()
				end
			end
			local far = (point :: Vector3 - eyeOf(ent)).Magnitude - FAR
			local gloom = gloomOf(target, now)
			brain.reactAt += gloom * 0.25
			first *= 1 + gloom * 0.8 -- по тёмному силуэту и первые пули идут мимо
			if far > 0 then -- далёкую цель сначала выцеливают, а первые пули ложатся рядом
				brain.reactAt += 0.7 + math.random() * 0.9 + far * 0.002
				first *= 1.25
			end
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
		brain.arrived = nil
		-- кто-то держит угол, кто-то сразу идёт добивать
		brain.holdUntil = now + (1 - brain.bold) * 2.6 + math.random() * 0.8
		brain.hunt = now + 9
		-- прижать огнём угол, за которым скрылся враг, пока товарищ обходит
		if def and def.Auto and w and w.mag > def.Mag * 0.35 and not brain.onlyHead and ent.stress < 0.6 and brain.bold > 0.35 and math.random() < 0.55 then
			brain.press, brain.blindAt, brain.blindShots = true, now + 0.12, 0
		end
	end

	-- ничего не видит: приседает, водит стволом и бьёт на звук; временная слепота проходит сама
	local dark = (ent.trauma.Blind or 0) >= 2
	if (dark or now < (ent.blindUntil or 0)) and not ent.out and not (dark and ent.using) then
		brain.target, brain.point, brain.sees = nil, nil, false
		if ent.using then
			Objective.stopUse(ent)
		end
		if now > (brain.gropeAt or 0) then
			brain.gropeAt = now + 0.7 + math.random()
			brain.wantYaw += wobble(1.2)
			local step = CFrame.Angles(0, math.random() * 6.28, 0).LookVector * 3
			if Nav.flat(ent.root.Position, ent.root.Position + step, 1) then
				drop(brain)
				Steer.to(brain, ent.root.Position + step)
			else
				Steer.stop(brain)
			end
			Damage.scare(ent, 0.05)
			if dark and math.random() < 0.15 then
				brain.blindAt = brain.blindAt or now
			end
		end
		if dark and ent.hp < 60 and Care.heal(ent) then
			Steer.stop(brain)
		end
		setState(ent, true, false, false)
		ent.hum.WalkSpeed = Vitals.speed(char, 1, { crouch = true }) * 0.6
		return
	end

	if defuse(ent, brain, def, now) then
		return
	end
	if not brain.target and not ent.out and sap(ent, brain, now) then
		ent.hum.WalkSpeed = 0
		return
	end

	-- один, темно, враг где-то рядом: страх копится сам
	if ent.stress < 0.5 and brain.mood ~= "psycho" and now > (brain.fearAt or 0) then
		brain.fearAt = now + 1
		local foes, mates = odds(ent, brain, now)
		if mates == 0 or gloomOf(ent, now) > 0.6 then
			Damage.scare(ent, 0.035 + foes * 0.05)
		end
	end

	local bomb = Objective.bomb
	local crouch, sprint, aim = false, false, false
	local saving = Rescue.task(ent)

	-- у самого раненого бинтует, даже если враг виден, лишь бы не вплотную
	local tend = saving and (saving.root.Position - ent.root.Position).Magnitude < Config.Care.Reach - 1.5
	local free = tend and brain.target and flat(brain.target.root.Position - ent.root.Position).Magnitude > 22

	if saving and brain.target and not tend then
		-- бежит к раненому: отстреливается на ходу, но не останавливается ради перестрелки
		if not brain.path and not brain.pathing then
			brain.saving = saving
			goTo(ent, brain, saving.root.Position)
		end
		follow(ent, brain)
		unstick(ent, brain, now)
		sprint = brain.path ~= nil and flat(brain.target.root.Position - ent.root.Position).Magnitude > 45
	elseif brain.target and brain.point and not free then
		if ent.using then
			Objective.stopUse(ent)
		end
		if ent.treater and flat(brain.target.root.Position - ent.root.Position).Magnitude > 25 then
			Steer.stop(brain) -- медик шьёт: отстреливается сидя
			crouch, aim = true, true
		elseif now < (brain.freezeUntil or 0) then
			Steer.stop(brain)
			crouch = true
		else
			crouch, sprint, aim = fight(ent, brain, def, now)
		end
	else
		local root = ent.root.Position
		local note = recall(brain, root, now, 6)
		if now < (brain.tossing or 0) then
			Steer.stop(brain)
			return
		elseif w and def.Class == "Grenade" then
			Arsenal.best(ent)
		elseif considerNade(ent, brain, now) then
			drop(brain)
			return
		end
		if w and def and def.Class ~= "Bomb" and w.reserve > 0 and w.mag < def.Mag * (if note then 0.3 else 0.6) then
			Arsenal.reload(ent)
		end
		-- враг где-то рядом: ствол уже смотрит туда
		if note and flat(note.pos - root).Magnitude > 3 then
			local to = note.pos + UP - eyeOf(ent)
			if to.Magnitude < 100 then
				brain.watching = true
				lookAt(brain, to.Unit)
			end
		end
		-- укрытие ещё нужно: там перезаряжаются и оттуда выглядывают
		if brain.cover and not saving then
			local busy, low, run = useCover(ent, brain, now, ent.reload ~= nil)
			if busy then
				brain.watching = true
				lookAt(brain, (brain.cover.threat - eyeOf(ent)).Unit)
				setState(ent, low, false, not run and not low)
				local vest = Weapons.vest(ent.vest)
				ent.hum.WalkSpeed = Vitals.speed(char, (if def then def.Weight else 1) * (if vest then vest.Weight else 1), { crouch = low })
				return
			end
		end
		local using = false
		if (ent.treater or (now < (ent.waitMedic or 0) and not note)) and Objective.bomb.carrier ~= ent then
			Steer.stop(brain) -- его лечат: сидит и не дёргается
			drop(brain)
			setState(ent, true, false, false)
			return
		end
		-- товарищ лежит и кричит: перевязать, если рядом не ждут враги
		local mate = saving
		if not mate and Rescue.free(ent, nil) then
			mate = Care.fallenNear(ent, 40)
			if mate and ent.bandages <= 0 and mate.bandages <= 0 then
				mate = nil
			end
		end
		if mate then
			local gap = (mate.root.Position - root).Magnitude
			if gap < Config.Care.Reach - 1.5 then
				drop(brain)
				Steer.stop(brain)
				if not ent.using then
					Care.use(ent)
				end
				using, crouch = ent.using, true
			elseif not brain.pathing and brain.path and brain.goal and (brain.goal - mate.root.Position).Magnitude > 6 then
				drop(brain) -- раненый отполз или его перенесли
			elseif not brain.pathing and (brain.saving ~= mate or not brain.path) then
				if brain.saving == mate and brain.fails > 1 then
					brain.careAt = now + 8 -- не дойти
				else
					brain.saving = mate
					goTo(ent, brain, mate.root.Position)
				end
			end
		else
			brain.saving = nil
			local patient = if ent.class == "Medic" and ent.bandages > 0 and not note and (ent.healed or 0) < 3 then Care.hurtNear(ent, 45, 62) else nil
			if patient then
				-- медик обходит своих: зашивает раны тем, кто ещё на ногах
				if (patient.root.Position - root).Magnitude < 5 then
					drop(brain)
					Steer.stop(brain)
					if not ent.using then
						Care.use(ent)
					end
				elseif not brain.pathing and (not brain.path or now > (brain.trailAt or 0)) then
					brain.trailAt = now + 1.5
					patient.waitMedic = now + 6
					goTo(ent, brain, patient.root.Position)
				end
				using, crouch = ent.using, ent.using
			elseif (ent.trauma.Artery or (ent.trauma.Lung or 0) >= 1 or (ent.trauma.Ribs or 0) >= 1 and ent.hp < 80 or (ent.bleed > 6 and ent.hp < 60) or ent.hp < 48) and not note and Care.heal(ent) then
				Steer.stop(brain)
				drop(brain)
				using, crouch = true, true
			elseif ent.use and ent.use.kind == "Heal" then
				using, crouch = true, true
			end
		end
		if using then
			-- руки заняты бинтом
		elseif Objective.mode == "Bomb" and Objective.live then
			if bomb.carrier == ent and (World.inZone("SiteA", ent.root.Position) or World.inZone("SiteB", ent.root.Position)) then
				if brain.path == nil or World.inZone(Objective.plan, ent.root.Position) then
					Steer.stop(brain)
					brain.path = nil
					Objective.use(ent, true)
					using = true
				end
			elseif ent.team == "G" and bomb.state == "Planted" and (ent.root.Position - bomb.pos).Magnitude < 5.5 and (not bomb.worker or bomb.worker == ent) then
				Steer.stop(brain)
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
			local key = Objective.mode .. bomb.state .. Objective.stage
			if Objective.mode == "Case" and bomb.carrier and bomb.carrier ~= ent then
				key ..= bomb.carrier.id .. (now + ent.seed) // 7 -- носильщик идёт, и цель идёт вместе с ним
			end
			if brain.key ~= key then
				brain.key = key
				brain.path = nil
				brain.goal = nil
				brain.arrived = nil
			end
			local order = brain.order
			if order and (now > order.stop or (order.who and not order.who.alive)) then
				brain.order, order = nil, nil
				drop(brain)
				brain.arrived = nil
			end
			if mate then
				order = nil -- раненый важнее приказа
			end
			local duty = brain.mood == "task" or dutyCalls(ent, brain)
			-- заряд важнее погони
			local busy = Objective.mode == "Bomb" and duty and (bomb.carrier == ent or bomb.state == "Planted" or bomb.state == "Dropped")
			local danger = Tanks.danger(root) -- гранаты и звонки: см. dodge
			if danger and now > (brain.dodgeAt or 0) then -- рядом горит топливо: прочь от него
				brain.dodgeAt = now + 1.2
				if not takeCover(ent, brain, danger, now, 22) then
					local dir = flat(root - danger)
					local id = Nav.node(root + (if dir.Magnitude > 0.5 then dir.Unit else Vector3.xAxis) * 14, nil, 8)
					if id then
						drop(brain)
						brain.side = Nav.pos(id) + UP * 3
						brain.sideUntil = now + 1.1
					end
				end
			end
			if now < (brain.sideUntil or 0) then
				-- отходит от препятствия
			elseif now < (brain.fleeUntil or 0) then
				-- бежит от боя: подальше и так, чтобы его не видели
				if not brain.path and not brain.pathing then
					local spot = roamSpot(ent, brain, if note then note.pos else nil)
					if spot then
						brain.arrived = nil
						goTo(ent, brain, spot)
					end
				end
			elseif mate then
				-- идёт к раненому
			elseif order then
				if order.kind == "follow" and order.who.root then
					local gap = flat(order.who.root.Position - root).Magnitude
					if gap > 13 and not brain.pathing and (not brain.path or now > (brain.trailAt or 0)) then
						brain.trailAt = now + 1.4
						goTo(ent, brain, order.who.root.Position)
					elseif gap < 8 and order.gun then
						order.stop = 0
						if ent.inv[1] then
							Arsenal.equip(ent, 1)
							task.delay(0.5, function()
								if ent.alive and ent.slot == 1 then
									Drops.throw(ent)
								end
							end)
						end
					elseif gap < 4.5 and order.heal then
						drop(brain)
						Steer.stop(brain)
						ent.asked = true
						local busyNow = ent.using or Care.use(ent)
						ent.asked = nil
						if not busyNow then
							order.heal = nil -- лечить уже нечего или нечем
						end
					elseif gap < 8 and not order.heal then
						drop(brain)
						Steer.stop(brain)
						if not brain.watching and now > (brain.watchAt or 0) then
							pickWatch(ent, brain, now)
						end
					end
				elseif order.kind == "hold" then
					drop(brain)
					Steer.stop(brain)
					crouch = true
					if not brain.watching and now > (brain.watchAt or 0) then
						pickWatch(ent, brain, now)
					end
				elseif order.goal and not brain.path and not brain.pathing then
					if flat(order.goal - root).Magnitude > 7 then
						goTo(ent, brain, order.goal)
					elseif not brain.watching and now > (brain.watchAt or 0) then
						pickWatch(ent, brain, now)
					end
				end
			elseif note and now < (brain.holdUntil or 0) and not busy and brain.mood ~= "psycho" then
				Steer.stop(brain)
				drop(brain)
				aim = true
				crouch = brain.bold < 0.4
			elseif not brain.path and not brain.pathing then
				if note and brain.hunt and now < brain.hunt and not busy and (brain.mood ~= "live" or lastFoe(ent)) and (note.pos - root).Magnitude < (if lastFoe(ent) then 400 else 90) then
					brain.hunt = nil
					local side = if brain.mood ~= "psycho" then flank(ent, brain, note.pos) else nil
					goTo(ent, brain, side or note.pos)
				elseif brain.mood == "psycho" and not busy then
					-- ищет драку: последний шум, а если тихо — чужая половина карты
					local any = recall(brain, root, now, 12)
					local goal = if any then any.pos else roamSpot(ent, brain)
					if goal and (not brain.arrived or now - brain.arrived > 0.6) then
						goTo(ent, brain, goal)
					end
				elseif not ent.inv[1] and now > (brain.lootAt or 0) and not busy then
					brain.lootAt = now + 3
					local d = Drops.near(root, 45, function(d)
						return not Weapons.isPistol(Weapons.get(d.item.id)) and d.item.mag + d.item.reserve > 0
					end)
					if d then
						brain.loot = d
						goTo(ent, brain, d.handle.Position + UP)
					end
				elseif not brain.arrived or now - brain.arrived > (if brain.mood == "live" then 1 elseif ent.team == "T" then 1.6 else 3.5) + math.random() * 2 then
					local goal = if lastFoe(ent) and not busy then sweepSpot(ent, brain) elseif duty then pickGoal(ent, brain) elseif not note and math.random() < 0.45 then (buddy(ent, brain) or roamSpot(ent, brain, nil)) else roamSpot(ent, brain, if note then note.pos else nil)
					goal = goal or pickGoal(ent, brain)
					brain.arrived = nil
					if goal then
						goTo(ent, brain, goal)
					end
				elseif not brain.watching and now > (brain.watchAt or 0) then
					pickWatch(ent, brain, now)
				end
			end
			if brain.loot and Drops.take(ent, brain.loot) then
				brain.loot = nil
				drop(brain)
			end
			follow(ent, brain)
			unstick(ent, brain, now)
			local zone = if Objective.mode == "Hold" or Objective.story then "HoldZone" elseif ent.team == "T" then Objective.plan else brain.site
			brain.rush = mate ~= nil or (duty and bomb.state == "Planted") or now < (brain.fleeUntil or 0)
			sprint = brain.path ~= nil and (not brain.watching or mate ~= nil) and (mate ~= nil or now < (brain.fleeUntil or 0) or brain.mood == "psycho" or (not World.inZone(zone, ent.root.Position) and ent.stress < 0.5))
			-- осторожный у врага под боком идёт тихо
			if brain.mood == "live" and note and now > (brain.fleeUntil or 0) then
				sprint = false
			end
			if order and order.kind == "quiet" or brain.quietUntil and now < brain.quietUntil then
				sprint = false
				crouch = false
			end
			if not brain.path and brain.arrived then
				crouch = ent.id:byte(-1) % 2 == 0
			end
		end
	end

	-- с трубой на винтовке пустую улицу просматривают через неё
	if not brain.target and not brain.path and not ent.using and glass(ent) >= SCOPE and not ent.reload then
		aim = true
	end
	sprint = pant(ent, brain, dt, sprint and Vitals.canSprint(char))
	setState(ent, crouch, sprint, aim)
	local vest = Weapons.vest(ent.vest)
	local weight = (if def then def.Weight else 1) * (if vest then vest.Weight else 1)
	ent.hum.WalkSpeed = Vitals.speed(char, weight, { sprint = sprint, crouch = crouch, aim = aim }) * (if brain.rush then 1 else brain.pace)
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

-- Враг стреляет из дыма: короткая очередь на звук. Точность соответствующая.
-- Оптика: далеко ставит трубу, в тесноте снимает и бьёт по мушке. Точку на ПП и автоматах не снимает
function chooseGlass(ent, brain, now: number, dist: number?)
	if now < (brain.glassAt or 0) then
		return
	end
	brain.glassAt = now + 3
	local w, def = Arsenal.current(ent)
	if not w or not def or not def.Optic or ent.reload or w.jam or brain.sees and (dist or 0) < 60 then
		return
	end
	local tube = def.Optic.Zoom >= SCOPE
	brain.range = (brain.range or 55) * 0.8 + (dist or brain.range or 55) * 0.2 -- на какой дистанции здесь дерутся
	local want = not tube or def.Optic.Default == true and def.Bolt == true or brain.range > 45
	if want ~= (w.optic == true) then
		Arsenal.toggleOptic(ent)
		brain.nextShot = math.max(brain.nextShot, now + 0.9)
	end
end

local function shootBlind(ent, brain, w, def, now: number)
	if now < brain.blindAt or now < brain.nextShot then
		return
	end
	local note = recall(brain, ent.root.Position, now, 2)
	brain.blindShots = (brain.blindShots or 0) + 1
	if not note or note.sure and not brain.press or brain.blindShots > (if brain.press then 9 else 5) or w.mag < 4 or brain.bold < 0.2 then
		brain.blindAt, brain.blindShots, brain.press = nil, 0, nil
		brain.nextShot = now + 0.6
		return
	end
	local eye = eyeOf(ent)
	local want = note.pos - eye
	if want.Magnitude < 6 then
		return
	end
	local body = CFrame.Angles(0, brain.yaw, 0) * CFrame.Angles(brain.pitch, 0, 0)
	if math.deg(math.acos(math.clamp(body.LookVector:Dot(want.Unit), -1, 1))) > 12 then
		return
	end
	local dir = (CFrame.lookAt(Vector3.zero, want.Unit) * CFrame.Angles(math.rad(wobble(3)), math.rad(wobble(6)), 0)).LookVector
	if workspace:Raycast(eye, dir * want.Magnitude * 0.7, sight) or mateAhead(ent, eye, dir, want.Magnitude + 20) then
		brain.blindAt = nil
		return
	end
	if Arsenal.fire(ent, eye, dir, workspace:GetServerTimeNow(), math.random(1, 2 ^ 30), true) then
		brain.nextShot = now + math.max(60 / def.Rpm, if def.Auto then 0 else 0.45)
	end
end

local function shoot(ent, brain, now: number)
	local w, def = Arsenal.current(ent)
	if not w or def.Class == "Bomb" or def.Class == "Grenade" then
		return
	end
	if w.jam then
		Arsenal.unjam(ent) -- заклинило: чинит, а think уводит его в укрытие
		return
	end
	if not brain.target and brain.blindAt and w.mag > 0 and not ent.reload then
		shootBlind(ent, brain, w, def, now)
		return
	end
	if not brain.target or not brain.point then
		return
	end
	if def.Class == "Shotgun" then
		local gap = (brain.point - eyeOf(ent)).Magnitude
		if ent.reload and w.mag > 0 and brain.sees and gap < 30 then
			Arsenal.reload(ent) -- враг рядом: бросает заряжать и стреляет тем, что есть
			return
		elseif gap > 85 then
			return -- дробь туда не долетит: идёт ближе
		end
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
	if not brain.sees or not brain.target.alive or not brain.target.root or now < (brain.reactAt or 0) or now < brain.nextShot or now < (brain.freezeUntil or 0) or now < (brain.muteUntil or 0) and ent.hp > 60 then
		return
	end
	local eye = eyeOf(ent)
	if Nades.smoked(eye, brain.point) then -- дым закрыл врага: дальше только на слух
		brain.sees = false
		brain.blindAt = brain.blindAt or now + 0.3
		return
	end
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
	local eyeing = Config.Bots.Skill
	want += vel * (dist / def.Speed) * (1 + wobble(0.5 - eyeing * 0.35))

	-- дрожь рук поверх ошибки прицеливания
	-- страх растёт в прицеле не прямо, а круто: лёгкое волнение почти не мешает, ужас ломает всё
	local shake = 0.3 + (1 - eyeing) * 0.8 + ent.stress * ent.stress * 3.2 + vel.Magnitude * 0.03 + Vitals.daze(ent.char) * 4
	-- прицел у глаза: далёкую цель держит ровно, а вплотную в трубе видно только сукно
	local zoom = glass(ent)
	if zoom > 1 then
		if not ent.state.aim then
			brain.scopeAt = nil
		else
			brain.scopeAt = brain.scopeAt or now
		end
		if zoom >= SCOPE then
			if dist < 20 then
				shake *= 1.7
			elseif ent.state.aim then
				shake /= 1 + math.min(1.3, (zoom - 1) * 0.3)
			end
			if dist > 60 and ent.state.aim and now - (brain.scopeAt or now) < 0.35 then
				return -- поднёс к глазу, ловит цель
			end
		elseif dist > 12 then
			shake *= 0.82
		end
	end
	local panic = now < (brain.panicUntil or 0)
	if panic then
		shake += 3.5
	end
	if brain.onlyHead then
		shake *= 2.3 -- в торчащую голову попасть трудно
	end
	-- пока прицел гуляет шире самого врага, вдаль патроны не жгут: сперва наводят, потом стреляют
	if dist > 30 and not panic and ent.stress < 0.7 and now - (brain.reactAt or 0) < 1.1 and math.abs(brain.errYaw) > math.deg(math.atan(1.5 / dist)) * 1.6 then
		return
	end
	local yaw = math.rad(brain.errYaw + wobble(shake * 1.35))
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
			local limit = if panic then 14 elseif dist > 70 then 2 elseif dist > 45 and def.Class ~= "MG" then 3 elseif def.Class == "MG" then 11 elseif dist < 22 then 9 else 5
			if brain.burst >= limit then
				brain.burst = 0
				brain.nextShot = now + (if dist < 22 then 0.2 else 0.4) + math.random() * 0.45
				-- между очередями прицел сбивается, иногда заметно
				local slip = (if math.random() < 0.2 then 2 else 0.8) * (1.35 - eyeing)
				brain.errYaw += wobble(slip)
				brain.errPitch += wobble(slip * 0.5)
			else
				brain.nextShot = now + gap
			end
		end
	end
end

function Bots.step(dt: number, frozen: boolean)
	local now = os.clock()
	if now > (Bots.filterAt or 0) then
		Bots.filterAt = now + 1
		sight.FilterDescendantsInstances = { Room.Characters :: Instance, Room.Drops }
		Steer.ignore(sight.FilterDescendantsInstances)
	end
	stepSweep(now)
	pickSapper(now)
	for _, ent in table.clone(Entities.list) do
		if not ent.bot or not ent.alive or not ent.root then
			continue
		end
		local brain = brains[ent]
		if not brain then
			Bots.reset(ent)
			brain = brains[ent]
		end
		if frozen or ent.idle or ent.out or ent.reel or type(ent.drone) == "table" then
			ent.hum.WalkSpeed = 0
			ent.hum:Move(Vector3.zero)
			if ent.out then
				Steer.loose(ent)
			end
			if frozen then
				brain.startAt = nil
			else
				brain.target, brain.point, brain.path = nil, nil, nil
			end
			continue
		end
		if not brain.startAt then
			brain.startAt = now + math.random() * 2.4
		end
		if now >= brain.thinkAt and now >= brain.startAt then
			brain.thinkAt = now + 0.13 + math.random() * 0.05
			think(ent, brain, now)
			if not ent.alive then
				continue
			end
		end
		-- над головой чужой дрон: бьют влёт, если нет врага ближе
		local buzz = if not ent.using then Drones.near(ent.root.Position, ent.team, 85) else nil
		if buzz and not (brain.sees and brain.target) then
			local eye = eyeOf(ent)
			local to = buzz - eye
			lookAt(brain, to.Unit)
			local w, def = Arsenal.current(ent)
			if w and w.mag > 0 and not w.jam and not ent.reload and def.Speed > 0 and now > brain.nextShot and now > (brain.droneAt or 0) then
				brain.droneAt = brain.droneAt or now + 0.5
				local dir = (CFrame.lookAt(Vector3.zero, to.Unit) * CFrame.Angles(math.rad(wobble(2.6)), math.rad(wobble(3.6)), 0)).LookVector
				if clear(eye, eye + to * 0.96) and Arsenal.fire(ent, eye, dir, workspace:GetServerTimeNow(), math.random(1, 2 ^ 30), true) then
					brain.nextShot = now + math.max(60 / def.Rpm, if def.Auto then 0 else 0.45)
				end
			end
		elseif not buzz then
			brain.droneAt = now + 0.6
		end
		if brain.target and brain.point then
			local to = brain.point - eyeOf(ent)
			if to.Magnitude > 0.1 then
				lookAt(brain, to.Unit)
			end
			if brain.sees and now > (brain.reactAt or 0) then
				-- пристрелка: ошибка тает, но под огнём медленнее
				local gap = (brain.point - eyeOf(ent)).Magnitude
				local keep = math.exp(-dt * (if gap > FAR then 0.45 else 1) * (0.85 + Config.Bots.Skill * 1.7) * (1 - ent.stress * 0.7))
				brain.errYaw *= keep
				brain.errPitch *= keep
			end
		end
		local rate = (4.5 + Config.Bots.Skill * 5) * (1 - (ent.wounds.ArmR or 0) * 0.35)
		Steer.turn(ent, brain, dt, rate)
		Steer.step(ent, brain, dt, now)
		ent.state.pitch = brain.pitch
		if math.abs(brain.pitch - (brain.sentPitch or 9)) > 0.05 then
			brain.sentPitch = brain.pitch
			ent.char:SetAttribute("Pitch", math.round(brain.pitch * 50) / 50)
		end
		if not ent.using then
			shoot(ent, brain, now)
		end
	end
end

local function reply(ent, index: number)
	task.delay(0.6 + math.random() * 0.9, function()
		if ent.alive then
			Bots.say(ent, index)
		end
	end)
end

-- Может ли бот сейчас бросить дела ради раненого. К живому игроку идут даже отчаянные
Rescue.free = function(ent, mate): boolean
	local brain = brains[ent]
	local bomb = Objective.bomb
	return brain ~= nil
		and (mate ~= nil or not brain.target)
		and ent.downUntil < os.clock()
		and os.clock() > (brain.careAt or 0)
		and (brain.mood ~= "psycho" or mate == nil or mate.player ~= nil or ent.class == "Medic" or os.clock() - (mate.criedAt or -99) < 8)
		and bomb.carrier ~= ent
		and bomb.worker ~= ent
		and not (ent.team == "G" and bomb.state == "Planted")
end
-- Крик раненого слышен шагов за тридцать: враг идёт на голос, а у своих крик снимает сомнения
Care.cried = function(ent)
	local now = os.clock()
	for _, other in Entities.living() do
		local brain = brains[other]
		if brain and other.root and ent.root then
			local far = (other.root.Position - ent.root.Position).Magnitude
			if other.team ~= ent.team and far < 150 then
				local blur = 2 + far * 0.08
				remember(brain, ent, ent.root.Position + Vector3.new(wobble(blur), 0, wobble(blur)), false, now)
				if math.random() < 0.55 + brain.bold * 0.3 and not brain.target then
					brain.hunt, brain.arrived = now + 9, nil
					drop(brain)
				end
			elseif other.team == ent.team and far < 200 then
				brain.careAt = 0
			end
		end
	end
	if ent.helper and math.random() < 0.6 then
		reply(ent.helper, 102)
	end
end
Rescue.fighting = function(ent): boolean
	return brains[ent] ~= nil and brains[ent].target ~= nil
end
Rescue.shout = Care.cry
Rescue.said = function(ent)
	reply(ent, 102)
end

function Bots.say(ent, index: number)
	for _, other in Entities.list do
		if other.player and other.team == ent.team then
			Net.to(other.player, "Radio", ent.name, ent.team, index, ent.char)
		end
	end
end

-- Команда по рации от живого игрока ------------------------------------------------

function Bots.order(from, index: number)
	if not from.root or not from.alive then
		return
	end
	local now = os.clock()
	local crew = {}
	for _, mate in Entities.living(from.team) do
		if mate.bot and mate.root and brains[mate] then
			table.insert(crew, mate)
		end
	end
	table.sort(crew, function(a, b)
		return (a.root.Position - from.root.Position).Magnitude < (b.root.Position - from.root.Position).Magnitude
	end)
	local function give(ent, order, len: number)
		local brain = brains[ent]
		order.stop = now + len
		brain.order = order
		brain.arrived = nil
		drop(brain)
	end
	local answered = false
	local function say(ent, n: number)
		if not answered then
			answered = true
			reply(ent, n)
		end
	end

	if index == 1 then -- «Вижу врага!»: смотрят туда, куда смотрит командир
		local eye = eyeOf(from)
		local look = (from.root.CFrame.Rotation * CFrame.Angles(from.state.pitch or 0, 0, 0)).LookVector
		local best, bestDot = nil, 0.93
		for _, foe in Entities.living(Config.Teams[from.team].Enemy) do
			local to = foe.root.Position - eye
			local dot = look:Dot(to.Unit)
			if dot > bestDot and clear(eye, foe.root.Position) then
				best, bestDot = foe, dot
			end
		end
		for _, ent in crew do
			if best then
				remember(brains[ent], best, best.root.Position + Vector3.new(wobble(4), 0, wobble(4)), false, now)
				brains[ent].hunt = now + 6
			end
			say(ent, 101)
		end
	elseif index == 2 or index == 3 then -- «Нужна помощь!» / «Прикрой меня»
		for i = 1, math.min(#crew, if index == 2 then 2 else 1) do
			local ent = crew[i]
			local brain = brains[ent]
			if brain.target or Objective.bomb.carrier == ent then
				say(ent, 105)
			else
				give(ent, { kind = "follow", who = from }, if index == 2 then 14 else 30)
				say(ent, if index == 2 then 102 else 103)
			end
		end
	elseif index == 4 or index == 5 then -- «Иду на точку А / Б»: остальные идут туда же
		local site = if index == 4 then "SiteA" else "SiteB"
		if from.team == "T" then
			Objective.plan = site
		end
		for i, ent in crew do
			brains[ent].site = site
			-- у обороны один остаётся на другой точке
			if from.team == "T" or i < #crew or #crew == 1 then
				local goal = spotIn(site, 0.8)
				if goal and Objective.bomb.carrier ~= ent then
					give(ent, { kind = "go", goal = goal }, 35)
				else
					drop(brains[ent])
				end
			end
			say(ent, 104)
		end
	elseif index == 6 then -- «Держим позицию»
		for _, ent in crew do
			if Objective.bomb.carrier ~= ent then
				give(ent, { kind = "hold" }, 18)
			end
			say(ent, 101)
		end
	elseif index == 7 then -- «Отходим!»: к своим, на базу
		for _, ent in crew do
			local points = World.spawns[from.team]
			if #points > 0 then
				give(ent, { kind = "go", goal = points[math.random(1, #points)].Position + UP }, 14)
				brains[ent].fleeAt = now + 14
			end
			say(ent, 101)
		end
	elseif index == 8 then -- «Тихо»: без бега
		for _, ent in crew do
			brains[ent].quietUntil = now + 20
			say(ent, 101)
		end
	else -- похвала успокаивает
		for _, ent in crew do
			Damage.scare(ent, -0.3)
		end
	end
end

-- Сообщение своими словами: разбирает Ear, исполняет бот, к которому обратились, или ближайший
function Bots.hear(from, text: string)
	if not from.root then
		return
	end
	local now = os.clock()
	local crew, names = {}, {}
	for _, mate in Entities.living(from.team) do
		if mate.bot and mate.root and brains[mate] then
			table.insert(crew, mate)
			table.insert(names, mate.name)
		end
	end
	table.sort(crew, function(a, b)
		return (a.root.Position - from.root.Position).Magnitude < (b.root.Position - from.root.Position).Magnitude
	end)
	local what, who = Ear.parse(text, names)
	if not what or #crew == 0 then
		return
	end
	local one = crew[1]
	for _, mate in crew do
		if mate.name == who then
			one = mate
		end
	end
	local all = who == "all"
	local brain = brains[one]
	local list = if all then crew else { one }
	local function give(ent, order, len: number)
		order.stop = now + len
		brains[ent].order = order
		brains[ent].arrived = nil
		drop(brains[ent])
	end
	local SAME = { SiteA = 4, SiteB = 5, Retreat = 7, Quiet = 8, Thanks = 9 }
	if SAME[what] and (all or not who or what == "Thanks") then -- то же, что фраза рации
		Bots.order(from, SAME[what])
		if what == "Thanks" then
			reply(one, 125)
		end
	elseif what == "SiteA" or what == "SiteB" then
		local goal = spotIn(what, 0.8)
		if goal then
			brain.site = what
			give(one, { kind = "go", goal = goal }, 40)
			reply(one, 104)
		end
	elseif what == "Retreat" then
		local points = World.spawns[from.team]
		if #points > 0 then
			give(one, { kind = "go", goal = points[math.random(1, #points)].Position + UP }, 14)
			reply(one, 101)
		end
	elseif what == "Quiet" then
		brain.quietUntil = now + 20
		reply(one, 101)
	elseif what == "Follow" then
		for _, ent in list do
			if Objective.bomb.carrier ~= ent or not all then
				give(ent, { kind = "follow", who = from }, 45)
			end
		end
		reply(one, if brain.target then 105 else 102)
	elseif what == "Stay" or what == "Down" then
		for _, ent in list do
			give(ent, { kind = "hold" }, 30)
		end
		reply(one, 101)
	elseif what == "Spread" then
		for _, ent in list do
			brains[ent].order = nil
			drop(brains[ent])
		end
		reply(one, 101)
	elseif what == "Attack" then
		for _, ent in list do
			local b = brains[ent]
			b.order = nil
			b.hunt = now + 20
			b.muteUntil = nil
			local points = World.spawns[Config.Teams[from.team].Enemy]
			if not b.target and Objective.bomb.carrier ~= ent and #points > 0 then
				give(ent, { kind = "go", goal = points[math.random(1, #points)].Position + UP }, 30)
			end
		end
		reply(one, 132)
	elseif what == "CeaseFire" then
		for _, ent in list do
			brains[ent].muteUntil = now + 12
		end
		reply(one, 133)
	elseif what == "Heal" then
		-- лечит медик, если он есть рядом, иначе тот, у кого остался бинт
		local best = nil
		for _, ent in crew do
			if ent.bandages > 0 and not brains[ent].target and (not best or ent.class == "Medic" and best.class ~= "Medic") then
				best = ent
			end
		end
		if best then
			give(best, { kind = "follow", who = from, heal = true }, 25)
			reply(best, 118)
		else
			reply(one, if one.bandages > 0 then 105 else 117)
		end
	elseif what == "Ammo" then
		local w, def = Arsenal.current(one)
		reply(one, if w and def and def.Mag and (w.mag or 0) + (w.reserve or 0) < def.Mag then 114 else 113)
	elseif what == "Status" then
		reply(one, if one.hp > 75 then 110 elseif one.hp > 35 then 111 else 112)
	elseif what == "Where" then
		local near = math.huge
		for _, ent in crew do
			for foe, note in brains[ent].memory do
				if foe.alive and now - note.at < 8 then
					near = math.min(near, (note.pos - ent.root.Position).Magnitude)
					if near == (note.pos - ent.root.Position).Magnitude then
						one = ent
					end
				end
			end
		end
		reply(one, if near < 90 then 108 elseif near < math.huge then 109 else 107)
	elseif what == "Position" then
		local at = one.root.Position
		local a, b = World.zones.SiteA, World.zones.SiteB
		reply(one, if (at - from.root.Position).Magnitude < 25 then 131 elseif a and (a.cf.Position - at).Magnitude < 45 then 128 elseif b and (b.cf.Position - at).Magnitude < 45 then 129 else 130)
	elseif what == "Gun" then
		if one.inv[1] and (one.root.Position - from.root.Position).Magnitude < 40 and not brain.target then
			give(one, { kind = "follow", who = from, gun = true }, 12)
			reply(one, 119)
		else
			reply(one, 105)
		end
	elseif what == "Grenade" or what == "Smoke" or what == "Flash" then
		-- бросают туда, куда смотрит просящий
		local look = (from.root.CFrame.Rotation * CFrame.Angles(math.max(from.state.pitch or 0, -0.2), 0, 0)).LookVector
		local hit = workspace:Raycast(eyeOf(from), look * 90, sight)
		local to = (if hit then hit.Position else eyeOf(from) + look * 60)
		local thrower, slot = nil, nil
		for _, ent in list do
			local s = if what == "Smoke" then 5 elseif what == "Flash" then 6 else 4
			if s and ent.inv[s] and not ent.using and not ent.reload then
				thrower, slot = ent, s
				break
			end
		end
		local eye = thrower and eyeOf(thrower)
		local way = eye and to - eye
		if thrower and slot and way and Arsenal.canFire and way.Magnitude > 22 and way.Magnitude < 95 then
			tossNade(thrower, brains[thrower], slot, (flat(way).Unit + UP * (0.05 + way.Magnitude * 0.0052)).Unit, now)
			reply(thrower, 116)
		else
			reply(one, if thrower then 105 else 115)
		end
	elseif what == "Plant" then
		local holder = Objective.bomb.carrier
		if from.team == "T" and holder and holder.bot and brains[holder] then
			local best, gap = nil, math.huge
			for _, site in { "SiteA", "SiteB" } do
				local zone = World.zones[site]
				if zone and (zone.cf.Position - holder.root.Position).Magnitude < gap then
					best, gap = site, (zone.cf.Position - holder.root.Position).Magnitude
				end
			end
			Objective.plan = best or Objective.plan
			brains[holder].order = nil
			brains[holder].rush = true
			drop(brains[holder])
			reply(holder, 120)
		else
			reply(one, if from.team == "T" then 121 else 134)
		end
	elseif what == "Defuse" then
		if from.team == "G" and Objective.bomb.state == "Planted" then
			for _, ent in list do
				brains[ent].order = nil
				drop(brains[ent])
			end
			reply(one, 122)
		else
			reply(one, if from.team == "G" then 123 else 134)
		end
	elseif what == "Hello" then
		reply(one, 124)
	elseif what == "Rude" then
		reply(one, 126)
	else
		reply(one, 127)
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
