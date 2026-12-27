--[[
	Урон и состояние бойца: броня, ранения по зонам, падение, кровопотеря, страх, смерть.
	Все решения принимает сервер. Клиенты получают только события для картинки и звука.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Signal = require(Shared.Signal)
local Vitals = require(Shared.Vitals)
local Rig = require(Shared.Rig)
local Falls = require(Shared.Falls)
local Weapons = require(Shared.Weapons)
local Ballistics = require(Shared.Ballistics)
local Entities = require(script.Parent.Entities)
local Smash = require(script.Parent.Smash)
local Breach = require(script.Parent.Breach)
local Trauma = require(script.Parent.Trauma)
local Armor = require(script.Parent.Armor)
local Hitbox = require(script.Parent.Hitbox)
local Nade = require(Shared.Nade)
local AntiCheat = require(script.Parent.Parent.AntiCheat)

local Damage = {}
Damage.Died = Signal.new() -- (ent, info)
Damage.Hit = Signal.new() -- (attacker, ent, info)
Damage.Active = false -- урон проходит только во время раунда

-- Уронить оружие погибшего. Подставляет Match, чтобы модули не ссылались друг на друга по кругу
Damage.helped = function(_ent) end -- помог выбить врага
Damage.drop = function(_ent): boolean
	return false
end

-- Смертельный урон, после которого боец ещё может выжить. Подставляет Care
Damage.save = function(_ent, _info, _overkill: number): boolean
	return false
end

-- Пробитая ёмкость и взрыв рядом с топливом. Подставляет Tanks
Damage.spill = function(_part: Instance, _pos: Vector3, _normal: Vector3, _power: number, _by) end
Damage.heat = function(_pos: Vector3, _radius: number, _by) end

local rng = Random.new()
local brng = Random.new() -- жребий баллистики: не трогает очередь остального урона

local ground = RaycastParams.new()
ground.FilterType = Enum.RaycastFilterType.Exclude
ground.RespectCanCollide = true

-- нога человека кончается на три студа ниже корня (см. Rig.Sizes и Rig.Joints), стойка стоит на полу
FEET, LYING = 3.0, 0.72

--[[
	Тело в полу. Пока Humanoid падал в состоянии Ragdoll, он ехал по земле и нередко въезжал
	в покрытие — а обратно его отдаёт не физика, а шарниры: вошедшее в пол тело физика выталкивает
	ударом в десятки студа/с, и боец вместо того чтобы лежать, тонет в асфальте. Поэтому перед тем
	как снять ragdoll, тело поднимают на поверхность (тот же приём у оживающих трупов, Ragdoll.wake).
]]
local function unbury(ent, char: Model, root: BasePart)
	if ent.player ~= nil then
		return -- своего бойца держит его клиент, сервер его не переставит
	end
	local probe = ground
	probe.FilterDescendantsInstances = { char :: Model }
	local here = root.Position
	local hit = workspace:Raycast(here + Vector3.new(0, 1.4, 0), Vector3.new(0, -14, 0), probe)
	if hit == nil or hit.Position.Y <= here.Y then
		return -- крышка пола ниже центра тела: лежать нормально
	end
	local lift = hit.Position.Y + LYING - here.Y
	if lift < 0.05 then
		return
	end
	-- PivotTo двигает модель по её пивоту, а не по корню: сдвиг считаем от корня
	char:PivotTo(CFrame.new(root.Position.X, hit.Position.Y + LYING, root.Position.Z) * root.CFrame:Inverse() * char:GetPivot())
	root.AssemblyLinearVelocity = Vector3.zero
	root.AssemblyAngularVelocity = Vector3.zero
	ent.safe = root.CFrame
end

--[[
	Карта под ногами кончилась: пролом, сорванная плита, неудачная точка высадки. За игроком следит
	AntiCheat — он помнит последнее чистое место и возвращает бойца туда. У ботов такого стража не
	было: уходил под землю — и через минуту погибал от «Void», на глазах у своих. Здесь то же самое,
	что делает страж игрока: пока под бедром есть пол рядом, бойца не трогаем; провалился — ставим
	на последнее место, где он стоял обеими ногами, а если такого нет, на место высадки.
]]
local function sink(ent, now: number, force: boolean?): boolean
	local root, char = ent.root, ent.char :: Model?
	-- своего бойца двигает его компьютер: серверной перестановкой его не вернуть,
	-- там за это стоит AntiCheat со своим Setback
	if root == nil or char == nil or ent.player ~= nil then
		return false
	end
	if not force and now < (ent.checkAt or 0) then
		return false -- раз в четверть секунды: луч под ногами дорогого в нём ничего нет
	end
	ent.checkAt = now + 0.2
	local home = ent.home :: CFrame?
	local pos = root.Position
	-- вниз смотрим только когда боец и правда ушёл под уровень высадки: в лишнем луче нужды нет
	if pos.Y > (if home then (home :: CFrame).Y else 400) - 10 and pos.Y > -60 then
		return false
	end
	local probe = ground
	probe.FilterDescendantsInstances = { char :: Model }
	local deep = workspace:Raycast(pos + Vector3.new(1.2, 0, 0), Vector3.new(0, -620, 0), probe)
	local gap = if deep then pos.Y - (deep :: RaycastResult).Position.Y else 999
	-- Провалиться на второй этаж честному падению не даём: там пол находится сразу под ногами.
	local under = home ~= nil and pos.Y < (home :: CFrame).Y - 12
	if deep ~= nil and gap <= 90 and not (under and gap > 40) then
		-- цел до земли, а под собой видит пол: значит просто упал с высоты, так и надо
		ent.safe = root.CFrame
		return false
	end
	local back = ent.safe :: CFrame?
	if back == nil or (home ~= nil and back.Position.Y < (home :: CFrame).Y - 8) then
		back = home -- запомненное место само под землёй: ставим на базу
	end
	if back == nil then
		return false -- вернуть некуда: остаётся только считать его погибшим
	end
	char:PivotTo(back * root.CFrame:Inverse() * char:GetPivot()) -- то же: цель задана корнем
	root.AssemblyLinearVelocity = Vector3.zero
	root.AssemblyAngularVelocity = Vector3.zero
	ent.safe = back
	return true
end

--[[
	Толчок. Пуля почти не двигает человека, зато дробь в упор и взрывная волна сбивают с шага и
	отбрасывают. Игроку его исполняет свой компьютер (тело считает он), боту — Steer.
]]
function Damage.shove(ent, v: Vector3)
	if not ent.alive or ent.out or not ent.root or not ent.char or ent.char:GetAttribute("Frozen") or v.Magnitude < 0.8 then
		return
	end
	if ent.player then
		AntiCheat.nudge(ent.player, v.Magnitude * 0.45 + 3)
		Net.to(ent.player, "Push", v)
	else
		ent.shove, ent.shoveAt = v, os.clock()
	end
end

local function setStress(ent, value: number)
	value = math.clamp(value, 0, 1)
	if math.abs(value - (ent.sentStress or -1)) > 0.02 then
		ent.sentStress = value
		if ent.char then
			ent.char:SetAttribute("Stress", math.round(value * 100) / 100)
		end
	end
	ent.stress = value
end

-- Напугать: свист пули, взрыв, гибель товарища рядом
function Damage.scare(ent, amount: number)
	if ent.alive then
		ent.calmAt = os.clock() + 2.5
		setStress(ent, ent.stress + amount * (if amount > 0 then ent.nerve else 1))
	end
end

-- Контузия от взрыва или вспышки: шатает, прицел плывёт, бежать не выходит
function Damage.daze(ent, power: number, len: number)
	local char = ent.char
	if not ent.alive or not char or power < 0.08 then
		return
	end
	local till = workspace:GetServerTimeNow() + len
	if power >= Vitals.daze(char) or till > (char:GetAttribute("DazeUntil") or 0) then
		char:SetAttribute("Daze", math.clamp(math.max(power, Vitals.daze(char)), 0, 1))
		char:SetAttribute("DazeUntil", till)
	end
end

-- Перевязка: здоровье, кровь и часть ранений
function Damage.treat(ent, hp: number, keep: number, medic: boolean?)
	ent.hp, ent.bleed = hp, 0
	Trauma.treat(ent, medic)
	for zone, value in ent.wounds do
		ent.wounds[zone] = value * keep
		if ent.char then
			ent.char:SetAttribute(zone, math.round(value * keep * 100) / 100)
		end
	end
	if ent.char then
		ent.char:SetAttribute("HP", math.ceil(hp))
	end
end

-- Ноги больше не держат: до конца раунда только ползком
-- Как именно он упал: номер из Falls. По ноге — вышибает из-под него, в корпус и взрывом — толкает от удара
local function topple(ent, kind: string, info: any?)
	if not ent.root or not ent.char then
		return
	end
	local dir = info and info.dir
	local angle = rng:NextNumber(-math.pi, math.pi)
	if dir and Vector3.new(dir.X, 0, dir.Z).Magnitude > 0.1 then
		local leg = info.zone == "LegL" or info.zone == "LegR"
		angle = Falls.angle(ent.root.CFrame, if leg then -dir else dir)
		if leg then
			angle += (if info.zone == "LegL" then -0.5 else 0.5) * (if math.cos(angle) > 0 then 1 else -1)
		end
	end
	ent.fall = Falls.pick(kind, angle, ent.fall, rng)
	--[[
		Падение должно быть физическим, а не только позой: без удара
		боец «тает на месте», и со стороны не видно, что его сбило.
		Толчок идёт вдоль направления попадания — плечи уходят назад,
		колени подгибаются позой Falls, а корень успевает сместиться
		и подскочить. Своему бойцу импульс передаётся через Push:
		корень у него в сетевом владении клиента, серверная запись
		ничего не изменит. Силу держим скромной — человека не должно
		отбросить через всю улицу или столкнуть с пролёта.
	]]
	local root = ent.root :: BasePart
	local knock = if dir and Vector3.new(dir.X, 0, dir.Z).Magnitude > 0.1
		then Vector3.new(dir.X, 0, dir.Z).Unit else (root.CFrame.LookVector :: Vector3)
	local power = if kind == "Out" then 7 elseif kind == "Crawl" then 5.5 else 4
	local shove = knock * power + Vector3.new(0, 1.3, 0)
	if ent.player then
		Net.to(ent.player :: Player, "Push", shove)
	else
		root.AssemblyLinearVelocity = (root.AssemblyLinearVelocity :: Vector3) + shove
	end
	-- кто уже лежит, второй раз не падает: меняется только то, как он лежит
	ent.fallAt = workspace:GetServerTimeNow() - (if ent.downK > 1.2 then 5 else 0)
	ent.char:SetAttribute("FallAt", ent.fallAt)
	ent.char:SetAttribute("Fall", ent.fall)
	--[[
		Падение отдаётся физике. Humanoid в состоянии Ragdoll меняет
		шарниры рига на подпружиненные шаровые связи: тело складывается,
		едет по земле и замирает само, а не по таблице поз. Окно держится
		ровно столько, сколько идёт падение из Falls, потом состояние
		снимается — шарниры возвращаются на место, а клиент за Config.Care.Ramp
		секунд доводит позу силой шарнира (Motor6D.Intensity), чтобы
		перехода «бесформенное тело -> лежит» не было видно.

		Всё в pcall: если сборка не знает ни состояния, ни Intensity,
		ничего не ломается — падение остаётся прежним, позным. Подножку
		("Down") в ragdoll не отдаём: там боец через полсекунды встаёт.
	]]
	local hum, char = ent.hum :: Humanoid?, ent.char :: Model
	if hum ~= nil and char ~= nil and kind ~= "Down" then
		local len = (Config.Care.Ragdoll :: number) * (if kind == "Out" then 1 else 0.8)
		local untilAt = workspace:GetServerTimeNow() + len
		ent.ragUntil = untilAt
		char:SetAttribute("RagUntil", untilAt)
		pcall(function()
			local h = hum :: Humanoid
			h.BreakJointsOnDeath = false
			h:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, true)
			h:ChangeState(Enum.HumanoidStateType.Ragdoll)
		end)
		task.delay(len, function()
			local h = hum :: Humanoid
			if h.Parent ~= nil then
				unbury(ent, char, root)
				pcall(function()
					h:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false)
					h:ChangeState(Enum.HumanoidStateType.Freefall)
				end)
			end
		end)
	end
end
Damage.topple = topple

local function cripple(ent, zone: string, chance: number, info: any?)
	if ent.crawl or rng:NextNumber() > chance then
		return
	end
	ent.crawl = true
	for _, leg in if zone == "Chest" then { "LegL", "LegR" } else { zone } do
		ent.wounds[leg] = 1
		if ent.char then
			ent.char:SetAttribute(leg, 1)
		end
	end
	if ent.char then
		topple(ent, "Crawl", info)
		ent.char:SetAttribute("Crawl", true)
	end
end

local function wound(ent, zone: string, amount: number)
	local value = math.min(1, (ent.wounds[zone] or 0) + amount / 45)
	ent.wounds[zone] = value
	if ent.char then
		ent.char:SetAttribute(zone, math.round(value * 100) / 100)
	end
end

local function knockDown(ent, chance: number, info: any?)
	local now = os.clock()
	if ent.crawl or now < ent.nextFall or rng:NextNumber() > chance then
		return
	end
	local len = rng:NextNumber(1.6, 2.5)
	ent.nextFall = now + len + 5
	ent.downUntil = now + len
	if ent.char then
		topple(ent, "Down", info)
		ent.char:SetAttribute("DownUntil", workspace:GetServerTimeNow() + len)
	end
end

-- Какие детали отстегнутся. Голова не отрывается: вместо неё слетает шлем.
local LIMBS = { "LeftLowerArm", "RightLowerArm", "LeftUpperArm", "RightUpperArm", "LeftLowerLeg", "RightLowerLeg", "LeftUpperLeg", "RightUpperLeg" }
-- Где у стоящего тела каждая из них: по этому видно, что было ближе к взрыву
local WHERE = {
	LeftUpperArm = Vector3.new(-1.4, 0.8, 0), RightUpperArm = Vector3.new(1.4, 0.8, 0), LeftLowerArm = Vector3.new(-1.4, -0.2, -0.4), RightLowerArm = Vector3.new(1.4, -0.2, -0.4),
	LeftUpperLeg = Vector3.new(-0.5, -1.2, 0), RightUpperLeg = Vector3.new(0.5, -1.2, 0), LeftLowerLeg = Vector3.new(-0.5, -2.3, 0), RightLowerLeg = Vector3.new(0.5, -2.3, 0),
}
-- Второй список — перебитое, но не оторванное: висит на коже
local function detach(ent, info, overkill: number): ({ string }, { string })
	local out, hang = {}, {}
	if not Config.Gore.Detach then
		return out, hang
	end
	-- что оторвали ещё при жизни, на мёртвом теле не держится: цепочка уходит целиком
	for _, part in ent.lost or {} do
		local chain = Rig.Limb[Rig.Zone[part]]
		if chain then
			for _, name in chain do
				table.insert(out, name)
			end
		end
	end
	if info.from and info.reach and ent.root then
		-- рвёт только вблизи: чем ближе рука или нога к взрыву, тем вернее её оторвёт
		local at: CFrame = ent.root.CFrame
		if ent.out or ent.crawl or ent.state.prone then
			at = CFrame.new(at.Position - Vector3.new(0, 2, 0)) * at.Rotation * CFrame.Angles(-math.pi / 2, 0, 0)
		end
		for limb, spot in WHERE do
			local near = 1 - (at * spot - info.from).Magnitude / info.reach
			if near > 0 and rng:NextNumber() < near * 1.7 then
				table.insert(if near > 0.25 or rng:NextNumber() < 0.6 then out else hang, limb)
			end
		end
		if (at.Position - info.from).Magnitude < info.reach * 0.42 and overkill > 60 then
			table.insert(out, "UpperTorso")
		end
		if #out + #hang > 0 or not info.legs then
			return out, hang
		end
	end
	if info.legs then -- рвануло под ногами
		out = { "LeftUpperLeg", "RightUpperLeg" }
		if rng:NextNumber() < 0.35 then
			table.insert(out, LIMBS[rng:NextInteger(1, 4)])
		end
	elseif info.cause == "Blast" then
		for _ = 1, rng:NextInteger(1, 3) do
			local limb = LIMBS[rng:NextInteger(1, #LIMBS)]
			if not table.find(out, limb) then
				table.insert(out, limb)
			end
		end
	elseif info.def and info.part then
		local limb = info.part:gsub("Hand", "LowerArm"):gsub("Foot", "LowerLeg")
		--[[
			Конечность отрывает энергией и импульсом пули, а не паспортным уроном:
			рвёт то, что способно размотать ткань — от 1600 Дж (это 7,62×39 в упор)
			и от 3,8 кг·м/с, полностью — у 3200 Дж и 7,8 кг·м/с. Дальность входит
			сама собой: на 300 метрах у того же автомата энергии уже не хватает, а
			пистолет не отрывает никак, каким бы метким ни был стрелок. Пороги
			подогнаны по частоте: по всему арсеналу на дистанциях 5..250 м отрыв
			случается в 42.4% попаданий в руку или ногу — столько же давало правило
			«Damage >= 48». Считает tools/severcheck.luau.
		]]
		local joule = if info.hit then info.hit.J else info.def.Damage * 40
		local push = if info.hit then Ballistics.momentum(info.def, info.force) else info.def.Damage * 0.1
		local tear = Ballistics.tear(joule, push)
		if table.find(LIMBS, limb) and (rng:NextNumber() < math.max(tear, 0.3)
			or (info.def.Pellets and (info.volley or 0) > 55) or overkill > 14) then
			-- рвёт начисто только двукратный запас энергии: иначе конец висит на лоскуте
			local clean = rng:NextNumber() < math.max(Ballistics.clean(joule, push), 0.45)
				or (info.volley or 0) > 80 or overkill > 45
			table.insert(if clean then out else hang, limb)
		end
		if info.zone == "Head" and Config.Gore.DetachHead and (Ballistics.clean(joule, push) >= 0.5
			or (info.def.Pellets and (info.volley or 0) > 90)) then
			table.insert(out, "Head")
		end
	end
	return out, hang
end

local function die(ent, info, overkill: number)
	ent.alive = false
	ent.hp = 0
	ent.deaths += 1
	local killer = info.attacker
	if killer and killer ~= ent then
		killer.kills += 1
		if info.zone == "Head" then
			killer.heads += 1
		end
		Entities.pay(killer, Config.Match.KillMoney)
		Entities.sync(killer)
	end
	-- помощник — тот, кто снял хотя бы 40 здоровья
	local helper, most = nil, 40
	for other, dealt in ent.hurtBy do
		if other ~= killer and dealt > most then
			helper, most = other, dealt
		end
	end
	if helper then
		helper.assists += 1
		Damage.helped(helper)
		Entities.sync(helper)
	end
	Entities.sync(ent)

	local char = ent.char
	if char then
		char:SetAttribute("HP", 0)
		char:SetAttribute("ReloadAt", 0)
	end
	info.dropped = Damage.drop(ent)
	local off, hang = detach(ent, info, overkill)
	Room.all("Death", char, {
		eid = ent.id,
		dropped = info.dropped,
		dir = info.dir or Vector3.new(0, 0, 0),
		fall = Falls.pick("Dead", if ent.root and info.dir then Falls.angle(ent.root.CFrame, info.dir) else rng:NextNumber(-3, 3), nil, rng),
		lying = ent.downK > 1,
		power = math.clamp((if info.def and info.def.Pellets then info.volley or 30 else info.raw or 30) / 30, 0.6, 5) * (if info.cause == "Blast" then 3 else 1),
		part = info.part or "UpperTorso",
		pos = info.pos,
		off = off,
		hang = hang,
		from = info.from,
		pulp = if Config.Gore.Detach then Trauma.pulp(ent, Config.Gore.Pulp) else nil,
		helmet = info.zone == "Head" or info.cause == "Blast",
	})
	Room.all("Feed", {
		killer = if killer and killer ~= ent then killer.name else nil,
		killerTeam = killer and killer.team,
		helper = helper and helper.name,
		victim = ent.name,
		victimTeam = ent.team,
		weapon = if info.def then info.def.Id else info.cause,
		head = info.zone == "Head",
		wall = info.through == true,
		shards = info.shards == true,
		killerId = killer and killer.id,
		victimId = ent.id,
	})
	for _, mate in Entities.living(ent.team) do
		if mate.root and ent.root and (mate.root.Position - ent.root.Position).Magnitude < 45 then
			Damage.scare(mate, 0.22)
		end
	end
	Damage.Died:Fire(ent, info)
end

--[[
	info: amount, zone, touched, part, attacker, def, cause ("Bullet"/"Blast"/"Bleed"/"Void"),
	      dir, pos, through; у пули ещё force — остаток скорости, spot и slant — место и угол, см. Armor
	maimed — этим попаданием у цели оторвало руку или ногу (см. sever)
	Возвращает true, если пуля осталась в броне.
]]
--[[
	Ампутация. Кулья считается вскрытой артерией: её перевязывают, но конечность назад не растёт.
	Шок от самого момента отрыва рвёт сознание — см. страх и сердцебиение у клиента.
]]
local function sever(ent, part: string?, info): boolean
	local ok, zone = Trauma.sever(ent, part or "")
	if not ok then
		return false
	end
	Damage.scare(ent, 0.6)
	ent.hp -= Config.Gore.SeverPain
	if ent.char then
		ent.char:SetAttribute("HP", math.max(0, math.ceil(ent.hp)))
	end
	if zone == "ArmR" then
		Damage.drop(ent) -- оружие держала эта рука: оно ушло вместе с ней
	elseif (zone == "LegL" or zone == "LegR") and Trauma.crippled(ent) then
		cripple(ent, "Chest", 1, info) -- второй ноги нет: до конца раунда только ползком
	end
	if ent.player then
		Net.to(ent.player, "Announce",
			if zone == "LegL" or zone == "LegR" then "Вам оторвало ногу" else "Вам оторвало руку",
			if zone == "ArmR" then "Оружие потеряно: стрелять нечем" else "Перевяжитесь: кулья кровит без остановки", "Deny")
	end
	if ent.hp <= 0 and not ent.out then
		Damage.save(ent, info or { cause = "Maul", zone = zone, part = part }, 30)
	end
	return true
end

--[[
	Отрывает конечность по имени детали, державшейся на теле. Наружу — для симуляции и для тех,
	кто хочет оторвать конечность не взрывом (кусок машины, падение с высоты).
]]
function Damage.maul(ent, part: string): (boolean, string?)
	return sever(ent, part, { cause = "Maul", part = part, zone = Rig.Zone[part] })
end

-- Рука или нога, изрешечённая тяжёлыми пулями, отрывается: кость и мясо держат не вечно
local function shotSever(ent, info)
	local part = info.part
	if not part or not Config.Gore.Detach or not ent.mince then
		return
	end
	local zone = Rig.Zone[part]
	if zone and Rig.Limb[zone] and not (ent.lost or {})[zone]
		and (ent.mince[part] or 0) >= Config.Gore.Pulp * Config.Gore.Sever then
		sever(ent, part, info)
	end
end

--[[
	Взрыв рядом срывает ближайшую к заряду деталь: струна натянута на высоте колена — от неё теряют
	голень или стопу, граната под ногами отрывает стопу, снаряд в метре — бедро и плечо.
]]
local LOW, HIGH = { LegL = true, LegR = true }, { ArmL = true, ArmR = true }
local BIAS = 2.2 -- насколько студов «ближе» та конечность, что смотрит на заряд

local function blastSever(ent, at: Vector3, amount: number, def, info): boolean
	local char = ent.char
	if not ent.alive or not char or not Config.Gore.Detach then
		return false
	end
	local reach = Config.Gore.SeverBlast * math.clamp(amount / 150, 0.5, 2) * (if def then 0.8 else 1)
	-- заряд ниже пояса — достается ногам, выше груди — рукам: волна идёт по той конечности, что под ней
	local waist = char:FindFirstChild("LowerTorso") :: BasePart?
	local high = waist and (at.Y - waist.Position.Y) or 0
	local prefer = if high < -0.6 then LOW elseif high > 1.2 then HIGH else nil
	local lost = ent.lost or {}
	local best, bestPart, gap = nil, nil, 0
	for zone, names in Rig.Limb do
		if not lost[zone] then
			local bias = if prefer and prefer[zone] then -BIAS else 0
			for i = #names, 1, -1 do
				local part = char:FindFirstChild(names[i]) :: BasePart?
				local near = part and (part.Position - at).Magnitude
				if near and near < reach then
					local score = near + bias - i * 0.06 -- на равном расстоянии уйдёт деталь пониже: стопу, а не всю ногу
					if not best or score < best then
						best, bestPart, gap = score, names[i], near
					end
					break -- выше искать незачем: уйдёт вся цепочка от этой детали
				end
			end
		end
	end
	-- чем ближе деталь к заряду, тем вернее её отрывает: впритык нога уходит всегда
	if bestPart and best ~= nil and rng:NextNumber() < math.clamp(1.4 - gap / reach, 0.35, 1) then
		return sever(ent, bestPart, info)
	end
	return false
end

--[[
	Класс раны считается терминальной баллистикой — см. src/shared/Ballistics.luau.
	Сервер даёт только долю энергии, что осталась у пули: остальное выводится из
	паспорта патрона (масса, скорость, форма пули) и толщины тела по анатомии. Отсюда
	и сквозное ранение, и размер выходной раны, и то, насколько тело разорвано:
	винтовка накоротке рвёт, та же винтовка на 300 метрах делает дырку шилом, а
	пистолетная пуля чаще остаётся внутри.
]]
local function strike(def, force, zone: string, bone: boolean)
	if not def then
		return nil
	end
	return Ballistics.wound(def, force, zone, bone)
end

function Damage.apply(ent, info): boolean?
	if not ent.alive or not Damage.Active then
		return nil
	end
	local zone = info.zone or "Chest"
	local vest = Weapons.vest(ent.vest)
	local mult = if info.cause == "Bullet" then Vitals.Damage[zone] or 1 else 1
	local armored = false
	local passed = 1 -- какая доля энергии пули дошла до тела: броня забирает свою
	info.raw = info.amount * mult
	if vest and info.cause == "Bullet" then
		local what, share = Armor.meet(ent, zone, info.part, info.spot, Armor.threat(info.def, info.force), info.slant)
		armored = what == "stop"
		passed = share
		-- каска остановила пулю: удар в голову есть, раны нет
		mult = if armored and zone == "Head" then 1.4 * share else mult * share
	elseif vest and (info.cause == "Blast" or info.cause == "Fire") then
		-- от волны и огня жилет почти не спасает: осколки он уже остановил, см. shards
		mult = if vest.Full then 0.3 elseif info.cause == "Blast" and not info.legs then 0.9 else 1
	end
	local amount = info.amount * mult
	info.stopped = armored
	--[[
		Класс раны считается терминальной баллистикой (см. strike выше и
		src/shared/Ballistics.luau): из остатка энергии, толщины тела по анатомии и
		того, легла ли пуля бортом. Броня меняет картину: пуля, застрявшая в
		пластине, ломает рёбра ударом, но внутренности не рвёт — в тело вошла
		только доля share.
	]]
	if info.cause == "Bullet" then
		-- Кость на пути тянем один раз: по ней считаются и перелом, и энергия,
		-- которая ушла на то, чтобы её сломать. Жребий берётся из отдельного
		-- генератора: общий rng Damage ведёт и очерёдность отрываемых конечностей,
		-- и разброс падений, и вставлять в него лишний вызов значит переиграть
		-- всем уже подобранным сценариям — на глазах это выглядит как новый баг.
		local bone = info.def ~= nil and brng:NextNumber() < (Ballistics.Share[zone] or 0.3)
		local hit = strike(info.def, (info.force or 1) * passed, zone, bone)
		info.hit = hit
	end

	local now = os.clock()
	local reel = ent.reel
	if reel then
		if info.cause == "Bleed" then
			return nil
		elseif info.cause == "Bullet" then
			-- мёртв, но пули ещё держат его на ногах
			reel.last, reel.info, reel.over = now, info, reel.over + amount * 0.4
			Trauma.mince(ent, info.part, amount, info)
			shotSever(ent, info)
			Room.all("BodyHit", ent.char, info.part or "UpperTorso", zone, info.pos, info.dir, math.round(amount), false, armored, info.exit, if info.hit then info.hit.cav else 1, if info.hit then info.hit.perm else 9)
			return armored
		end
		ent.reel = nil
		ent.hp = 0
		if ent.char then
			ent.char:SetAttribute("Reel", 0)
		end
	end
	-- считаем пули одной очереди
	if info.cause == "Bullet" then
		-- дробины одного выстрела — это одно попадание, а не очередь
		if now - (ent.rainAt or 0) > 0.03 then
			ent.rain = if now - (ent.rainAt or 0) < 0.4 then (ent.rain or 0) + 1 else 1
			ent.volley = 0
		end
		ent.volley = (ent.volley or 0) + amount
		ent.rainAt = now
		info.volley = ent.volley
	end

	ent.hp -= amount
	if ent.hp <= 0 and not reel and info.cause == "Bullet" and zone ~= "Head" and (ent.rain or 0) >= 3 and not ent.out and not ent.crawl and ent.downK < 0.4 and ent.char then
		ent.reel = { last = now, till = now + rng:NextNumber(2, 2.9), info = info, over = -ent.hp }
		ent.hp = 1
		ent.reload = nil
		ent.char:SetAttribute("ReloadAt", 0)
		ent.char:SetAttribute("Reel", workspace:GetServerTimeNow())
	end
	-- упал, но жив: дальше его судьба в руках товарищей
	local fell = ent.hp <= 0 and Damage.save(ent, info, -ent.hp)
	if info.attacker and info.attacker ~= ent then
		ent.hurtBy[info.attacker] = (ent.hurtBy[info.attacker] or 0) + amount
	end
	local char = ent.char
	if char then
		char:SetAttribute("HP", math.max(0, math.ceil(ent.hp)))
	end

	if info.cause ~= "Bleed" then
		ent.lastHurt = now
		wound(ent, zone, if armored then amount * 0.4 else amount)
		if not armored then
			Trauma.mince(ent, info.part, amount, info)
			shotSever(ent, info)
		end
		-- рука, через которую пуля вошла в корпус, тоже ранена
		if info.touched then
			for other in info.touched do
				if other ~= zone and Vitals.Damage[other] < 1 then
					wound(ent, other, if armored then info.amount * 0.3 else amount * 0.35)
				end
			end
		end
		ent.bleed = if ent.out then 0 elseif armored then ent.bleed else math.min(40, ent.bleed + amount * 0.13)
		if ent.hp > 0 and not ent.out and Trauma.hit(ent, zone, amount, info, armored) then
			cripple(ent, "Chest", 1, info)
		end
		Damage.scare(ent, 0.16 + amount / 160)
		if ent.hp > 0 and amount >= (if info.cause == "Blast" then 1 else 0.55) * Config.Care.CrawlDamage then
			if info.cause == "Blast" then
				cripple(ent, "Chest", 0.55, info)
			elseif zone == "LegL" or zone == "LegR" then
				cripple(ent, zone, if amount >= Config.Care.CrawlDamage then 0.6 else 0.2, info)
			end
		end
		if ent.out then
			-- и так лежит
		elseif zone == "LegL" or zone == "LegR" then
			knockDown(ent, 0.3 + amount / 70, info)
		elseif info.cause == "Blast" and amount > 30 then
			knockDown(ent, 0.8, info)
		elseif amount > 60 or (info.volley or 0) > 70 then
			knockDown(ent, 0.4, info)
		end
	end

	local killed = ent.hp <= 0
	if info.cause == "Bullet" or info.cause == "Blast" then
		Room.all("BodyHit", char, info.part or "UpperTorso", zone, info.pos, info.dir, math.round(amount), killed, armored, info.exit, if info.hit then info.hit.cav else 1, if info.hit then info.hit.perm else 9)
	end
	if not killed and info.cause == "Bullet" and info.dir then
		-- дробь и винтовка толкают заметно, пистолет — едва: толкает импульс
		-- (масса на скорость), а не дыра в ткани — отсюда .45 АС «Вал» валит
		-- с ног лучше, чем шило 5,7×28 при вдвое меньшей ране
		local kick = if info.hit then info.hit.J / 900 + Ballistics.momentum(info.def, info.force) / 9 else 2
		local punch = math.clamp((info.volley or info.raw or 20) / 24, 0.4, 4.5) * math.clamp(0.55 + kick * 0.28, 0.6, 1.8)
			* (if armored then 1.25 else 1)
		Damage.shove(ent, Vector3.new(info.dir.X, 0, info.dir.Z) * punch * 1.7)
		if zone == "Head" then
			Trauma.loud(ent, if armored then 0.55 else 0.3) -- каска звенит, как колокол
		end
	end
	if ent.player then
		Net.to(ent.player, "Hurt", zone, math.round(amount), info.dir, info.cause)
	end
	local attacker = info.attacker
	if attacker and attacker ~= ent then
		if attacker.player and info.cause ~= "Bleed" then
			Net.to(attacker.player, "Confirm", zone, killed, armored)
		end
		Damage.Hit:Fire(attacker, ent, info, amount)
	end
	if killed then
		if info.cause == "Bleed" then
			info.attacker = ent.lastAttacker
			info.def = ent.lastDef
		end
		die(ent, info, -ent.hp)
	elseif attacker and (fell or not ent.out or info.def) then
		ent.lastAttacker = attacker
		ent.lastDef = info.def
	end
	return armored
end

-- Очередь кончилась: тело падает
local function collapse(ent)
	local reel = ent.reel
	ent.reel = nil
	if ent.char then
		ent.char:SetAttribute("Reel", 0)
	end
	if not Damage.Active then
		return
	end
	ent.hp = 0
	if not Damage.save(ent, reel.info, reel.over) then
		die(ent, reel.info, reel.over)
	end
end

local sight = RaycastParams.new()
sight.FilterType = Enum.RaycastFilterType.Exclude
sight.CollisionGroup = "Bullets"

-- Осколки: каждый летит своим лучом. Возвращает, кому сколько досталось и куда
local SHARD = { Head = 2.1, Chest = 1, Stomach = 1.1, ArmL = 0.55, ArmR = 0.55, LegL = 0.6, LegR = 0.6 }
local SLICE = 34 -- осколков за кадр: веер в 130 направлений расходится на четыре кадра

--[[
	Один укус осколков. Берёт следующий срез направлений и говорит true, когда
	веер пройден целиком. Дробить нужно именно его: 130 лучей вместе с Hitbox.cast
	и крошением стен в одном кадре — это и есть тот фриз на гранате.
]]
local function shards(job): boolean
	local pos, reach, attacker, cuts = job.pos, job.reach, job.attacker, job.cuts
	local now, dirs = job.now, job.dirs
	local upto = math.min(#dirs, job.at + SLICE - 1)
	for i = job.at, upto do
		local dir = dirs[i]
		local wall = workspace:Raycast(pos, dir * reach, sight)
		local stop = if wall then wall.Position else pos + dir * reach
		local hit = Hitbox.cast(pos, stop, now, nil, {})
		if hit then
			local ent = hit.load or hit.ent
			local mate = attacker and ent ~= attacker and ent.team == attacker.team and not Config.Match.FriendlyFire
			if ent.alive and not mate then
				local c = cuts[ent] or { sum = 0, most = 0, touched = {}, zone = hit.zone, part = hit.part, pos = hit.pos, dir = dir }
				cuts[ent] = c
				local k = 1 - (hit.pos - pos).Magnitude / reach
				local pain = 19 * (0.35 + 0.65 * k) * (SHARD[hit.zone] or 1)
				local what, share = Armor.meet(ent, hit.zone, hit.part, hit.spot, Armor.threat(nil, 0.3 + 0.7 * k), hit.slant)
				pain *= if what == "none" then 1 else share
				c.sum += pain
				if what ~= "stop" then
					c.touched[hit.zone] = true
				end
				if hit.zone == "Head" and hit.spot and hit.spot.Z < 0.1 and hit.spot.Y < 0.3 then
					c.face = (c.face or 0) + 1 -- в лицо: см. Trauma, глаза
				end
				if pain > c.most then
					c.most, c.zone, c.part, c.pos, c.dir = pain, hit.zone, hit.part, hit.pos, dir
				end
			end
		elseif wall then
			if not Smash.hit(wall.Instance, wall.Position, dir, 26) then
				Breach.shard(wall.Instance, wall.Position, dir, 26 * (1 - 0.6 * (wall.Position - pos).Magnitude / reach))
			end
			Damage.spill(wall.Instance, wall.Position, wall.Normal, 26, attacker)
		end
	end
	job.at = upto + 1
	return job.at > #dirs
end

local booms: { any } = {}
Damage.booms = booms -- очередь взрывов: на неё смотрит симулятор

-- Тротиловый эквивалент считается из радиуса поражения: 9.5 метров — полкило.
local function tntOf(radius: number): number
	return math.max(0.06, 0.5 * (radius * 0.28 / 9.5) ^ 3)
end

--[[
	Взрыв ставится в очередь: картинка и звук летят сразу, а осколки, крошение
	стен и счёт по людям разлагаются на несколько кадров. За 1/60 секунды этого
	никто не замечает, зато просадка на гранате исчезает совсем.
]]
function Damage.blast(pos: Vector3, radius: number, amount: number, attacker, def, look: string?)
	local seed = rng:NextInteger(1, 2 ^ 20)
	Room.all("Blast", pos, radius, look or (if def then "Nade" else "Bomb"), seed)
	table.insert(booms, {
		pos = pos, radius = radius, amount = amount, attacker = attacker, def = def, seed = seed,
		cuts = {}, dirs = if def then Nade.shards(seed) else {}, reach = radius * Nade.REACH,
		now = workspace:GetServerTimeNow(), at = 1, stage = 0,
	})
end


local function people(job)
	local pos, radius, amount, attacker, def = job.pos, job.radius, job.amount, job.attacker, job.def
	local cuts = job.cuts
	local tnt = tntOf(radius)
	sight.FilterDescendantsInstances = { Room.Characters :: Instance }
	for _, ent in table.clone(Entities.list) do
		local root = ent.root
		if ent.alive and root then
			local delta = root.Position - pos
			local dist = delta.Magnitude
			if (def or look) and not Config.Match.FriendlyFire and attacker and ent ~= attacker and ent.team == attacker.team then
				if dist < radius then -- своих взрыв щадит, но оглушает и толкает
					Damage.scare(ent, 0.3)
					Trauma.loud(ent, 0.8 * (1 - dist / radius) + 0.15)
					-- своего волна не калечит, но валит с ног: та же физика давления,
					-- только без осколков и вдвое слабее
					local z = math.max(0.55, dist * 0.28) / tnt
					local dp = (0.84 / z + 2.7 / (z * z) + 7 / (z * z * z)) * 10
					local push = math.min(46, 26 * math.sqrt(math.max(0, dp - 0.05)))
					local away = Vector3.new(delta.X, 0, delta.Z)
					Damage.shove(ent, (if away.Magnitude > 0.5 then away.Unit else Vector3.zero) * push
						+ Vector3.new(0, push * 0.25, 0))
				end
			elseif dist < radius then
				local k = 1 - dist / radius
				local hidden = workspace:Raycast(pos + Vector3.new(0, 2, 0), delta - Vector3.new(0, 2, 0), sight)
				if def then -- осколкам нужна прямая: грудь, голова или ноги на виду
					hidden = workspace:Raycast(pos, delta, sight)
						and workspace:Raycast(pos, delta + Vector3.new(0, 1.7, 0), sight)
						and workspace:Raycast(pos, delta - Vector3.new(0, 1.8, 0), sight)
				end
				Damage.scare(ent, 0.8 * k + 0.2)
				-- кто успел лечь, над тем проходит и волна, и часть осколков
				local low = if ent.downK > 1.4 then 0.55 else 1
				Trauma.loud(ent, math.clamp(0.25 + k * 1.05, 0, 1) * (if hidden then 0.7 else 1))
				Damage.daze(ent, k * 1.25 * low * (if hidden then 0.45 else 1), 3 + k * 7)
				-- граната под ногами: волна бьёт снизу и рвёт ноги
				local under = def ~= nil and not hidden and delta.Y > 1.2 and Vector3.new(delta.X, 0, delta.Z).Magnitude < 3.4
				local cut = cuts[ent]
				cuts[ent] = nil
				local wave = amount * k * k * (if hidden then (if def then 0.05 else 0.4) else 1) * (if def then 0.75 else 1) * low
				if under then
					wave = math.max(wave, 190)
				end
				-- сначала конечность, потом урон: оторванная нога забирает часть взрыва на себя,
				-- и то, что убило бы человека, оставляет его калеком живым
				local torn = blastSever(ent, pos, amount, def, nil)
				local blow = wave + (if cut then cut.sum else 0)
				if torn then -- энергию взрыва забрала оторванная конечность
					blow *= 0.6
				end
				Damage.apply(ent, {
					amount = blow,
					maimed = torn,
					def = def,
					legs = under,
					shards = cut ~= nil,
					touched = cut and cut.touched,
					face = cut and cut.face,
					zone = if under then "LegL" elseif cut and cut.sum > wave then cut.zone else "Chest",
					part = if under then "LowerTorso" elseif cut then cut.part else "UpperTorso",
					cause = "Blast",
					from = pos,
					reach = if hidden then nil else math.clamp(radius * 0.3, 5, 16),
					attacker = attacker,
					dir = (delta + Vector3.new(0, 4, 0)).Unit,
					pos = root.Position,
				})
				local away = Vector3.new(delta.X, 0, delta.Z)
				away = if away.Magnitude > 0.5 then away.Unit else Vector3.zero
				--[[
					Волна бьёт по давлению, а не по подобранному числу. Пиковое давление
					свободного взрыва по Садовскому: ΔP = 0.84/Z + 2.7/Z² + 7/Z³ МПа, где
					Z = d / W^(1/3) — приведённое расстояние, W — тротиловый эквивалент.
					Заряд в 0.5 кг (граната) на 3 стадах даёт десятки бар: человека
					отбрасывает, на 20 стадах остаётся 1-2 бара — его сбивает с ног.
					Скорость растёт как корень из избыточного давления: 0.2 бара — толчок,
					полбара — прыжок, бар — полёт через комнату.
				]]
				local z = math.max(0.55, dist * 0.28) / tnt
				local dp = (0.84 / z + 2.7 / (z * z) + 7 / (z * z * z)) * 10 -- бар
				local push = math.min(85, 32 * math.sqrt(math.max(0, dp - 0.05))) * (if hidden then 0.4 else 1) * low
				Damage.shove(ent, away * push + Vector3.new(0, push * 0.42, 0))
				if push > 26 and not ent.out then
					ent.downUntil = math.max(ent.downUntil, os.clock() + math.clamp(push / 40, 0.4, 2.2))
				end
			elseif dist < radius * 2.5 then
				Damage.scare(ent, 0.3)
				Trauma.loud(ent, 0.3 * (1 - (dist / radius - 1) / 1.5))
			end
		end
	end
	-- дальше волны долетают только осколки
	for ent, cut in cuts do
		if ent.alive then
			Damage.apply(ent, { amount = cut.sum, def = def, shards = true, touched = cut.touched, face = cut.face, zone = cut.zone, part = cut.part, cause = "Blast", attacker = attacker, dir = cut.dir, pos = cut.pos })
		end
	end
end

-- Один шаг взрыва: true — работа ещё есть.
--[[
 Один кадр — одна забота. Осколки, крошение стен, брешь, жар и счёт по людям
 идут разными кадрами: ни один взрыв, даже четыре сразу, не забирает себе кадр.
]]
local function boom(job): boolean
	if job.stage == 0 then
		job.stage = if job.def and not shards(job) then 0 else 1
		return true
	end
	if job.stage == 1 then
		sight.FilterDescendantsInstances = { Room.Characters :: Instance }
		Smash.blast(job.pos, if job.def then job.radius * 0.8 else job.radius)
		job.stage = 2
		return true
	end
	if job.stage == 2 then
		-- дрон, снаряд, заряд и цистерна рвут стены; граната — только доски и штукатурку
		local nade = job.def ~= nil and job.def.Id ~= "FPV"
		Breach.blast(job.pos, if nade then 2.6 else math.clamp(job.radius * 0.27, 5, 13), not nade)
		Breach.flush()
		job.stage = 3
		return true
	end
	if job.stage == 3 then
		Damage.heat(job.pos, job.radius, job.attacker)
		job.stage = 4
		return true
	end
	people(job)
	return false
end

--[[
	Конец раунда: крошить стены и считать жар уже незачем, а вот счёт по людям
	обязан дойти — иначе взрыв, случившийся на самой сирене, молча не убьёт никого.
]]
Damage.calm = function()
	for _, job in booms do
		-- долаживаем взрыв целиком: осколки, стены, жар и счёт по людям
		for _ = 1, 12 do
			if not boom(job) then
				break
			end
		end
	end
	table.clear(booms)
end

-- Кровопотеря, испуг, вставание после падения. Вызывается каждый кадр.
function Damage.step(dt: number)
	local now = os.clock()
	--[[
		Взрывы этого кадра: один шаг очереди, остальное дойдёт на следующих.
		Тяжёлых участков (крошение стен, брешь, жар) — не больше одного на кадр,
		иначе четыре гранаты сразу соберут весь свой вес в один кадр.
	]]
	local heavy = false
	for i = #booms, 1, -1 do
		local job = booms[i]
		if job.stage >= 1 and job.stage <= 3 then
			if heavy then
				continue
			end
			heavy = true
		end
		if not boom(job) then
			table.remove(booms, i)
		end
	end
	for _, ent in table.clone(Entities.list) do
		if ent.alive then
			ent.crouchK += ((if ent.state.crouch then 1 else 0) - ent.crouchK) * math.min(1, dt * 10)
			local flat = ent.out or ent.crawl or ent.state.prone
			ent.downK += ((if flat then 2 elseif now < ent.downUntil then 1 else 0) - ent.downK) * math.min(1, dt * (if ent.state.prone then 5 else 7))
			ent.leanK += ((ent.state.lean or 0) - ent.leanK) * math.min(1, dt * 9)
			if ent.reel and (now > ent.reel.till or now - ent.reel.last > 0.32) then
				collapse(ent)
				continue
			end
			if ent.hum ~= nil and ent.hum.FloorMaterial ~= Enum.Material.Air and ent.root ~= nil then
				local here, home = ent.root.Position, ent.home :: CFrame?
				-- стоящим на полу считаем только того, кто ещё не ушёл под уровень высадки:
				-- иначе провалившийся боец сам себе запомнит место под землёй
				if home == nil or here.Y > (home :: CFrame).Y - 8 then
					ent.safe = ent.root.CFrame -- последнее место, где боец точно стоял на полу
				end
			end
			if ent.root ~= nil and sink(ent, now, ent.root.Position.Y < -60) then
				continue -- боец возвращён на землю: этот кадр про него забываем
			end
			if ent.root and ent.root.Position.Y < -80 then
				Damage.apply(ent, { amount = 1000, cause = "Void", zone = "Chest" })
				continue
			end
			if now > (ent.weighAt or 0) and ent.char then
				ent.weighAt = now + 0.5
				local kg = math.round(Weapons.load(ent.inv, ent.vest, ent.bandages) * 2) / 2
				if kg ~= ent.char:GetAttribute("Load") then
					ent.char:SetAttribute("Load", kg)
				end
			end
			local rest = (100 - ent.hp) / 100 * 0.42
			if now > ent.calmAt and ent.stress > rest then
				setStress(ent, math.max(rest, ent.stress - dt * 0.075))
			elseif ent.stress < rest then
				setStress(ent, rest)
			end
			ent.breathTick = (ent.breathTick or 0) + dt
			if ent.breathTick >= 1 and Damage.Active and not ent.reel then
				ent.breathTick = 0
				Trauma.hear(ent)
				if not ent.out then
					local moving = ent.root and Vector3.new(ent.root.AssemblyLinearVelocity.X, 0, ent.root.AssemblyLinearVelocity.Z).Magnitude or 0
					local lost = Trauma.breathe(ent, moving > 11 or now < ent.downUntil)
					if lost > 0 then
						Damage.apply(ent, { amount = lost, cause = "Bleed", zone = "Chest" })
						if not ent.alive then
							continue
						end
					end
				end
			end
			if ent.bleed > 0 and not ent.out and now - ent.lastHurt > 0.6 then
				ent.bleedTick = (ent.bleedTick or 0) + dt
				if ent.bleedTick >= 1 then
					ent.bleedTick = 0
					local flow, stops = Trauma.flow(ent)
					local lost = math.min(ent.bleed, flow)
					if stops then
						ent.bleed -= lost
					end
					Damage.apply(ent, { amount = lost, cause = "Bleed", zone = "Chest" })
				end
			end
		end
	end
end

return Damage
