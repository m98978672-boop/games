--[[
	Раненые и тела.

	Пуля не в грудь и не в голову не убивает сразу: боец падает, кричит и слабеет. У товарищей есть
	Config.Care.Fade секунд, чтобы поднять его бинтом (удержание E). Бинт на H — для себя.
	Лежащего раненого или погибшего можно взять (F) и тащить, а на ПКМ — держать перед собой:
	пули тогда приходят в него. Руки устают, поэтому дольше DragTime секунд груз не удержать.
	Последний боец против троих и больше может сдаться (U): раунд сразу уходит противнику.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Phrases = require(Shared.Phrases)
local Entities = require(script.Parent.Entities)
local AntiCheat = require(script.Parent.Parent.AntiCheat)
local Damage = require(script.Parent.Damage)
local Trauma = require(script.Parent.Trauma)
local Arsenal = require(script.Parent.Arsenal)
local Objective = require(script.Parent.Objective)
local Drops = require(script.Parent.Drops)
local Classes = require(Shared.Classes)

local Care = {}
local C = Config.Care
local SOFT = { ArmL = true, ArmR = true, LegL = true, LegR = true, Stomach = true }
local HOLD = CFrame.new(0.15, 0, -2.9) * CFrame.Angles(0, math.rad(12), 0) -- тащит за ворот
local FRONT = CFrame.new(0, -0.1, -1.45) -- держит перед собой
local YIELD = 3.6
local Med = Classes.Medic

-- Жетоны медику платит Match: здесь о магазине не знают
Care.paid = function(_ent) end
Care.selfDone = function(_ent) end -- перевязал себя
Care.carried = function(_ent) end -- вынес раненого и положил
-- Боты на слух идут к крику. Подставляет Bots
Care.cried = function(_ent) end
-- Кого спасли: для заданий
Care.saved = function(_ent, _mate, _kind) end
-- Куда ушла плата за груз: заглушка, Match переопределяет её под анонсы
Care.money = function(_ent, _amount, _why) end
local TweenService = game:GetService("TweenService")

local function mark(ent, name: string, value: any)
	if ent.char then
		ent.char:SetAttribute(name, value)
	end
end

local function own(ent)
	pcall(function()
		ent.root:SetNetworkOwner(ent.player)
	end)
end

--[[
	Пол под точкой. Тело, которое тащат, не имеет права провалиться в грунт или
	встать внутри стены: оттуда его не вытаскивает ни физика, ни игрок.
]]
local soft = RaycastParams.new()
soft.FilterType = Enum.RaycastFilterType.Exclude

function Care.floor(at: Vector3, reach: number): Vector3?
	soft.FilterDescendantsInstances = { Room.Characters :: Instance }
	local hit = workspace:Raycast(at + Vector3.new(0, 4, 0), Vector3.new(0, -(reach + 4), 0), soft)
	return if hit then hit.Position else nil
end

-- Поставить тело на землю: ногами в пол, а не в пустоту
local function stand(ent, at: Vector3): boolean
	local ground = Care.floor(at, 12)
	if not ground then
		return false
	end
	ent.root.CFrame = CFrame.new(ground + Vector3.new(0, 1.15, 0))
	ent.root.AssemblyLinearVelocity = Vector3.zero
	ent.root.AssemblyAngularVelocity = Vector3.zero
	--[[
		Это перестановка сервера, а не пробег игрока. Без сброса бюджета
		античит считает возврат тела под руки рывком: "скорость", очки
		подозрений и — при накоплении — возврат на место у честного человека,
		которого тащили через яму.
	]]
	if ent.player then
		AntiCheat.moved(ent.player, ent.root.Position)
	end
	return true
end

local function near(ent, other): boolean
	return ent.root ~= nil and other.root ~= nil and (ent.root.Position - other.root.Position).Magnitude <= C.Reach
end

-- Ранение ------------------------------------------------------------------------------

-- Положить раненого сразу: обучение
function Care.lay(ent, len: number)
	ent.out, ent.stable = os.clock() + len, true
	ent.hp, ent.bleed, ent.aidAt = C.Finish, 0, math.huge
	mark(ent, "Stable", true)
	mark(ent, "HP", ent.hp)
	mark(ent, "Out", workspace:GetServerTimeNow() + len)
end

-- true — боец упал, но ещё жив
local function fall(ent, info, overkill: number): boolean
	if ent.out or overkill > 60 or #Entities.living(ent.team) < 2 then
		return false
	end
	local soft = info.cause == "Bleed" or (info.cause == "Bullet" and SOFT[info.zone]) or (info.cause == "Blast" and overkill < 45)
	if not soft then
		return false
	end
	Care.release(ent)
	Objective.dropFrom(ent)
	ent.out = os.clock() + C.Fade
	ent.stable, ent.aidTries, ent.aidAt = nil, 0, os.clock() + math.random(4, 14)
	mark(ent, "Stable", false)
	ent.hp, ent.bleed = C.Finish, 0
	ent.reload = nil
	mark(ent, "ReloadAt", 0)
	mark(ent, "HP", ent.hp)
	Damage.topple(ent, "Out", info)
	mark(ent, "Out", workspace:GetServerTimeNow() + C.Fade)
	for _, mate in Entities.living(ent.team) do
		if mate.root and ent.root and (mate.root.Position - ent.root.Position).Magnitude < 50 then
			Damage.scare(mate, 0.2)
		end
	end
	return true
end

function Care.fallenNear(ent, reach: number): any
	local best, bestDist = nil, reach
	for _, mate in Entities.list do
		if mate.out and mate.alive and mate.team == ent.team and mate.root and not mate.carrier then
			local dist = (mate.root.Position - ent.root.Position).Magnitude
			if dist < bestDist then
				best, bestDist = mate, dist
			end
		end
	end
	return best
end

local function begin(ent, kind: string, len: number, target: any?)
	ent.using = true
	ent.use = { kind = kind, at = os.clock(), len = len, from = ent.root.Position, target = target }
	mark(ent, "BusyAt", workspace:GetServerTimeNow())
	mark(ent, "BusyLen", len)
	mark(ent, "Busy", kind)
end

-- Раненый зовёт на помощь. Голос слышат все: свои торопятся, а чужие идут добивать
function Care.cry(ent)
	local now = os.clock()
	if ent.out and now > (ent.cryAt or 0) then
		ent.cryAt = now + 3.5
		ent.criedAt = now
		mark(ent, "CryAt", workspace:GetServerTimeNow())
		Care.cried(ent)
	end
end

-- Товарищ на ногах, но подстрелен: его может заштопать медик
function Care.hurtNear(ent, reach: number, limit: number?): any
	local best, bestDist = nil, reach
	for _, mate in Entities.living(ent.team) do
		if mate ~= ent and mate.root and not mate.treater and not mate.using and (mate.hp < (limit or Med.Cap - 12) or mate.bleed > 0) then
			local dist = (mate.root.Position - ent.root.Position).Magnitude
			if dist < bestDist then
				best, bestDist = mate, dist
			end
		end
	end
	return best
end

-- F рядом с раненым товарищем. true — клавиша потрачена
function Care.use(ent): boolean
	if ent.out then
		Care.cry(ent)
		return true
	end
	if not Objective.live or ent.using or ent.out or ent.drag then
		return ent.out ~= nil or ent.drag ~= nil
	end
	local mate = Care.fallenNear(ent, C.Reach)
	if not mate then
		if (ent.class == "Medic" or ent.asked) and (ent.bandages or 0) > 0 then -- asked — бота попросили в чате
			mate = Care.hurtNear(ent, Med.Reach)
			if mate then
				mate.treater, mate.treatUntil = ent, os.clock() + Med.Treat + 0.5
				begin(ent, "Treat", Med.Treat, mate)
				mark(mate, "Treated", ent.id)
				return true
			end
		end
		return false
	end
	if (ent.bandages or 0) <= 0 and (mate.bandages or 0) <= 0 then
		if ent.player then
			Net.to(ent.player, "Announce", "Нет бинта", "Купите его в начале раунда: B, раздел «Броня»", "Deny")
		end
		return true
	end
	begin(ent, "Revive", if ent.class == "Medic" then Med.Revive else C.ReviveTime, mate)
	return true
end

--[[
	Раненый сам перетягивает рану (держать H). Чаще срывается, чем выходит: бинт, выучка медика
	и каждая новая попытка прибавляют шансов, перебитая артерия отнимает. Получилось — кровь
	остановлена, и можно спокойно ждать помощи: встать без товарища всё равно не выйдет.
]]
local function aidChance(ent): number
	local k = if (ent.bandages or 0) > 0 then 0.5 else 0.28
	k += (if ent.class == "Medic" then 0.25 else 0) + (ent.aidTries or 0) * 0.13
	return math.clamp(k - (if ent.trauma and ent.trauma.Artery then 0.12 else 0), 0.12, 0.92)
end

function Care.aid(ent): boolean
	if not Objective.live or not ent.alive or not ent.root or not ent.out or ent.stable or ent.using or ent.carrier or os.clock() < (ent.aidRest or 0) then
		return false
	end
	begin(ent, "Aid", C.Aid)
	Room.all("Aid", ent.char, ent.name, "Try", math.random(1, #Phrases.Aid.Try))
	return true
end

local function stepAid(ent, now: number)
	local use = ent.use
	if not ent.out or ent.carrier then
		Objective.stopUse(ent)
		return
	elseif now - use.at < use.len then
		return
	end
	Objective.stopUse(ent)
	if math.random() < aidChance(ent) then
		ent.bandages = math.max(0, (ent.bandages or 0) - 1)
		ent.stable, ent.out = true, now + C.AidWait
		mark(ent, "Stable", true)
		mark(ent, "Out", workspace:GetServerTimeNow() + C.AidWait)
		Room.all("Aid", ent.char, ent.name, "Done", math.random(1, #Phrases.Aid.Done))
		Arsenal.sync(ent)
	else
		ent.aidTries = (ent.aidTries or 0) + 1
		ent.aidRest = now + C.AidRest
		ent.aidAt = now + C.AidRest + math.random() * 4
		ent.criedAt = now -- на крик идут и свои, и чужие
		Damage.scare(ent, 0.12)
		Room.all("Aid", ent.char, ent.name, "Fail", math.random(1, #Phrases.Aid.Fail))
	end
end

function Care.heal(ent): boolean
	if ent.out then
		return Care.aid(ent)
	end
	if not Objective.live or not ent.alive or ent.using or ent.out or ent.drag or (ent.bandages or 0) <= 0 or (ent.hp >= C.HealCap and ent.bleed <= 0 and not Trauma.open(ent)) then
		return false
	end
	begin(ent, "Heal", C.HealTime)
	return true
end

local function stepUse(ent, now: number)
	local use = ent.use
	if ent.treater and (not ent.treater.use or ent.treater.use.target ~= ent) then
		ent.treater = nil
		mark(ent, "Treated", "")
	end
	if use and use.kind == "Aid" then
		stepAid(ent, now)
		return
	end
	if not use or (use.kind ~= "Revive" and use.kind ~= "Heal" and use.kind ~= "Yield" and use.kind ~= "Treat") then
		return
	end
	local mate = use.target
	local lost = mate and (not mate.alive or (use.kind == "Treat") == (mate.out ~= nil) or mate.carrier or not near(ent, mate))
	if lost or ent.out or (ent.root.Position - use.from).Magnitude > 2.2 or (use.kind ~= "Yield" and now < ent.downUntil) then
		Objective.stopUse(ent)
		return
	end
	if mate and mate.out then
		mate.out += now - (use.seen or now) -- пока перевязывают, время не идёт
		use.seen = now
	end
	if now - use.at < use.len then
		return
	end
	Objective.stopUse(ent)
	if use.kind == "Yield" then
		Drops.throw(ent)
		Objective.yielded = ent.team
		return
	end
	if mate and ent.bandages <= 0 then
		mate.bandages = math.max(0, mate.bandages - 1) -- своего бинта нет: берут из подсумка раненого
	else
		ent.bandages -= 1
	end
	if mate then
		local medic = ent.class == "Medic"
		if use.kind == "Treat" then
			mate.treater = nil
			mark(mate, "Treated", "")
			Damage.treat(mate, math.max(mate.hp, math.min(Med.Cap, mate.hp + Med.TreatHp)), 0.35, true)
			Damage.scare(mate, -0.35)
		else
			mate.out, mate.stable = nil, nil
			if mate.hum then
				mate.hum.PlatformStand = false -- ожил: ноги снова его
			end
			mark(mate, "Out", 0)
			mark(mate, "Stable", false)
			if mate.using then
				Objective.stopUse(mate)
			end
			Damage.treat(mate, if medic then Med.ReviveHp else C.ReviveHp, if medic then 0.4 else 0.6, medic)
			mate.stress = math.max(mate.stress, if medic then 0.35 else 0.55)
		end
		ent.saves = (ent.saves or 0) + 1
		Care.saved(ent, mate, use.kind)
		if medic and (ent.healed or 0) < Med.Paid then
			ent.healed = (ent.healed or 0) + 1
			Entities.pay(ent, Med.Money)
			Care.paid(ent)
			if ent.player then
				Net.to(ent.player, "Announce", "Товарищ спасён", "Награда медику: $500 и жетоны", ent.team)
			end
		else
			-- 300 за раненого, 200 за того, кого вернули из мёртвых: груз
			-- стоит ровно столько, что на его концах
			Entities.pay(ent, if use.kind == "Treat" then C.SaveMoney else C.CorpseMoney)
		end
		if mate.player then
			Arsenal.sync(mate)
		end
	else
		Damage.treat(ent, math.max(ent.hp, math.min(C.HealCap, ent.hp + C.HealHp)), 0.65)
		Care.selfDone(ent)
	end
	Arsenal.sync(ent)
end

-- Переноска ----------------------------------------------------------------------------

local function seat(ent)
	local load = ent.drag
	if load.weld then
		-- груз не прыгает на место: его подхватывают, а перед собой поднимают рывком
		TweenService:Create(load.weld, TweenInfo.new(if load.shield then 0.38 else 0.55, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { C0 = if load.shield then FRONT else HOLD }):Play()
	end
end

-- Лёжа тело занимает больше места, чем его корень: рука торчит ближе, чем
-- спина. Берут за то, что ближе, — иначе человек у порога не может подхватить
-- товарища, который растянулся в дверном проёме.
local function grasp(char: Instance?, at: Vector3): Vector3?
	if not char then
		return nil
	end
	local best, gap = nil, 1e9
	for _, p in char:GetChildren() do
		if p:IsA("BasePart") then
			local d = (p.Position - at).Magnitude
			if d < gap then
				best, gap = p.Position, d
			end
		end
	end
	return best
end

function Care.grab(ent, id: string): boolean
	local now = os.clock()
	if not Objective.live or not ent.alive or not ent.root or ent.out or ent.crawl or ent.drag or ent.using or now < (ent.dragRest or 0) or now < ent.downUntil then
		return false
	end
	for _, body in Entities.list do
		if body.id == id and body ~= ent and not body.carrier then
			local at = if body.alive then (if body.out then grasp(body.char, ent.root.Position) or (body.root and body.root.Position) else nil) else body.corpse
			-- у каждого клиента тело падает чуть по-своему, отсюда запас
			if not at or (at - ent.root.Position).Magnitude > C.Reach + (if body.alive then 2.5 else 7) then
				return false
			end
			ent.drag = { ent = body, shield = false, till = now + C.DragTime, start = ent.root.Position }
			body.carrier = ent
			if body.alive then
				local weld = Instance.new("Weld")
				weld.Name = "Carry"
				weld.Part0, weld.Part1 = ent.root, body.root
				--[[
				Руки не вытягивают человека из-за стены. Тело сначала ставят перед
				собой на пол, и только тогда закрепляют: короткий рычаг не прошивает
				геометрию на первом же повороте и не уносит товарища под карту.
				]]
				local front = ent.root.Position + ent.root.CFrame.LookVector * 2.3
				if not stand(body, front) then
					-- яма, лестница, шахта: ставим туда, где пол есть — под ногами того, кто тащит
					stand(body, ent.root.Position)
				end
				weld.C0 = ent.root.CFrame:ToObjectSpace(body.root.CFrame)
				ent.drag.weld = weld
				seat(ent)
				--[[
					Вес снимаем со всех деталей, но помним, с каких именно. Декор рига
					(Rig.luau ставит Gear невесомым сразу) возвращать к весу нельзя:
					подсумок и жилет повисли бы на Humanoid. А без списка прежний код
					возвращал вес одному корню — руки, голова и ноги перенесённого
					товарища оставались невесомыми до конца раунда, и такое тело
					проваливалось сквозь геометрию, не держало позу и уходило под карту.
				]]
				local heft = {}
				for _, p in body.char:GetDescendants() do
					if p:IsA("BasePart") and not p.Massless then
						p.Massless = true
						table.insert(heft, p)
					end
				end
				ent.drag.heft = heft
				body.hum.PlatformStand = true
				body.root.RootPriority = -20
				weld.Parent = ent.root
				own(ent)
				mark(body, "Carrier", ent.id)
				if body.bot then
					task.delay(1.1, function()
						if body.carrier == ent and body.out then
							Care.plea(body, math.random(1, 2))
						end
					end)
				end
			end
			ent.reload = nil
			mark(ent, "ReloadAt", 0)
			if ent.inv[2] and ent.slot ~= 2 then
				Arsenal.equip(ent, 2) -- свободна одна рука
			end
			mark(ent, "Shield", false)
			mark(ent, "DragAt", workspace:GetServerTimeNow())
			mark(ent, "Drag", body.id)
			return true
		end
	end
	return false
end

function Care.shield(ent, on: boolean)
	if ent.drag then
		ent.drag.shield = on
		mark(ent, "Shield", on)
		seat(ent)
	end
end

function Care.drop(ent, tired: boolean?)
	local load = ent.drag
	if not load then
		return
	end
	ent.drag = nil
	ent.dragRest = os.clock() + (if tired then C.DragRest else 0.6)
	local body = load.ent
	if load.weld and ent.alive and body.alive and ent.root then
		-- бросок: рывок вперёд и вниз, и только потом тело отпускают
		mark(ent, "Drag", "")
		mark(ent, "Shield", false)
		if tired then
			Room.all("Load", ent.char)
		end
		local toss = TweenService:Create(load.weld, TweenInfo.new(0.4, Enum.EasingStyle.Quad, Enum.EasingDirection.In), { C0 = CFrame.new(0, -0.35, -2.7) * CFrame.Angles(math.rad(-9), 0, 0) })
		toss:Play()
		task.delay(0.4, function()
			if body.carrier == ent then
				Care.settle(ent, load, false)
			end
		end)
		return
	end
	Care.settle(ent, load, tired)
end

function Care.settle(ent, load, tired: boolean?)
	local body = load.ent
	body.carrier = nil
	if load.weld then
		load.weld:Destroy()
	end
	-- груз отпущен независимо от того, жив ли тот, кто его нёс: детали обратно
	-- тяжелели только внутри ветки «у носильщика есть корень», и труп, которого
	-- уронили вместе с носителем, оставался невесомым навсегда
	for _, p in (load.heft or {}) :: { BasePart } do
		if p.Parent then
			p.Massless = false
		end
	end
	if ent.root then
		-- кладём перед собой, но не в стену
		local look = ent.root.CFrame.LookVector
		local params = RaycastParams.new()
		params.FilterDescendantsInstances = { Room.Characters :: Instance }
		local wall = workspace:Raycast(ent.root.Position, look * 4, params)
		local at = ent.root.Position + look * (if wall then math.max(0, wall.Distance - 1.4) else 2.4)
		if body.alive and body.root then
			-- кладём на пол, а не в воздух и не в грунт
			local ground = Care.floor(at, 12)
			at = if ground then ground else at
			body.root.CFrame = CFrame.new(at + Vector3.new(0, 1.15, 0)) * ent.root.CFrame.Rotation
			body.root.AssemblyLinearVelocity = Vector3.zero
			--[[
				Без сознания тело не встаёт: позу держит анимация, а не Humanoid. Иначе
				в кадр отпуска он успевает выпрямиться на ноги и только потом падает —
				мёртвый (и потерявший сознание) так не делает.
			]]
			body.hum.PlatformStand = body.out ~= nil
			if body.out ~= nil then
				body.root.AssemblyLinearVelocity = Vector3.zero
				body.root.AssemblyAngularVelocity = Vector3.zero
			end
			body.root.Massless = false
			if load.start and (at - load.start).Magnitude > 25 and body.team == ent.team then
				Care.carried(ent)
			end
			--[[
				Раненый, которого вынесли из-под огня, стоит 300. Плата один
				раз на человека: иначе тело гоняют туда-сюда ради денег, и
				«300» превращается в конвейер.
			]]
			if load.start and (at - load.start).Magnitude > 25 and body.team == ent.team and not body.liftPaid then
				body.liftPaid = true
				Entities.pay(ent, C.SaveMoney)
				Care.money(ent, C.SaveMoney, "Раненый вынесен")
			end
			body.root.RootPriority = 0
			own(body)
			if body.player then
				AntiCheat.moved(body.player, at - Vector3.new(0, 3, 0))
			end
		else
			-- труп тоже кладём на пол: запись о теле — это то место, откуда его
			-- берут снова, и оставленная в воздухе или в грунте запись делает
			-- видимого мертвеца неподнимаемым
			local low = Care.floor(at, 12)
			body.corpse = if low then low + Vector3.new(0, 1.1, 0) else at
			-- труп, убранный с линии огня, — 200: меньше раненого, но тоже
			-- плата, а не бесплатная работа. Та же дистанция, тот же один
			-- раз на тело.
			if load.start and (at - load.start).Magnitude > 25 and body.team == ent.team and not body.liftPaid then
				body.liftPaid = true
				Entities.pay(ent, C.CorpseMoney)
				Care.money(ent, C.CorpseMoney, "Тело вынесено")
			end
		end
		mark(ent, "Drag", "")
		mark(ent, "Shield", false)
		if tired then
			Room.all("Load", ent.char)
		end
	end
	mark(body, "Carrier", "")
end

-- Боец выбыл, ушёл или упал: отпускает груз, и его отпускают
function Care.release(ent)
	Care.drop(ent)
	if ent.carrier then
		Care.drop(ent.carrier)
	end
end

-- Раненый, которого держат: 1 — «прикрывайся мной», 2 — «не надо»
function Care.plea(ent, index: number)
	if ent.out and ent.carrier and Phrases.Plea[index] and os.clock() > (ent.pleaAt or 0) then
		ent.pleaAt = os.clock() + 2.5
		Room.all("Speech", ent.char, ent.name, ent.team, index)
	end
end

-- Сдаться --------------------------------------------------------------------------------

function Care.canYield(ent): boolean
	return Objective.live
		and ent.alive
		and not ent.out
		and not ent.using
		and not ent.drag
		and ent.slot == 2
		and ent.inv[2] ~= nil
		and #Entities.living(ent.team) == 1
		and #Entities.living(Config.Teams[ent.team].Enemy) > 2
end

function Care.yield(ent)
	if Care.canYield(ent) then
		begin(ent, "Yield", YIELD)
		if ent.player then
			Net.to(ent.player, "Blackout", YIELD)
		end
	end
end

-- Кадр -----------------------------------------------------------------------------------

function Care.step()
	local now = os.clock()
	for _, ent in table.clone(Entities.list) do
		if ent.alive and ent.root then
			stepUse(ent, now)
			if ent.out and now > ent.out then
				Damage.apply(ent, { amount = 999, cause = "Bleed", zone = "Chest" })
			end
			if ent.bot and ent.out and not ent.stable and not ent.using and now > (ent.aidAt or 0) then
				ent.aidAt = now + 3
				Care.aid(ent)
			end
			local load = ent.drag
			if load and (now > load.till or now < ent.downUntil or ent.crawl or not load.ent.card.Parent or (load.ent.alive and not load.ent.out)) then
				Care.drop(ent, now > load.till)
				continue
			end
			if load and load.weld and not load.ent.alive then
				--[[
					Раненый умер на руках. Сварка держала живого: труп ведёт другая
					система, и висеть привязанным к носителю он не должен. Обычно
					это делает Damage.Died → Care.release, но Страж не имеет права
					держать груз, который перестал быть раненым, — на всякий случай.
				]]
				Care.drop(ent, false)
				continue
			end
			if load and not load.weld and not load.ent.alive and ent.root then
				--[[
					Трупом ведёт клиентская кукла, но серверная запись обязана ехать
					рядом: по ней тело берут снова и по ней решают, далеко ли оно.
					До этой правки её обновляли только в момент броска, и «адрес»
					мертвеца оставался у места смерти — унести тело из-под огня и
					передать товарищу было нельзя.
				]]
				local at = ent.root.Position + ent.root.CFrame.LookVector * 1.7 - Vector3.new(0, 0.6, 0)
				local low = Care.floor(at, 12)
				load.ent.corpse = if low then low + Vector3.new(0, 1.1, 0) else at
				continue
			end
			if load and load.ent.root and ent.root then
				--[[
					Тело, которое тащат, не должно уйти под карту или остаться за
					стеной: как только оно отрывается от земли дальше чем на метр
					или отстаёт больше чем на девять стадов, его возвращают под руки.
					Упрямого — отпускают, чтобы кнопки перевязки не висели в воздухе.
				]]
				local d = load.ent.root.Position - ent.root.Position
				if d.Magnitude > 9 or d.Y < -9 then
					load.lost = (load.lost or 0) + 1
					if not stand(load.ent, ent.root.Position + ent.root.CFrame.LookVector * 2.3) then
						stand(load.ent, ent.root.Position)
					end
					if load.lost > 5 then
						Care.drop(ent, false)
					end
				elseif d.Magnitude < 5 then
					load.lost = nil
				end
			end
		end
	end
end

function Care.clear()
	for _, ent in Entities.list do
		ent.treater, ent.criedAt, ent.cryAt = nil, nil, nil
		ent.stable, ent.aidRest, ent.aidAt = nil, nil, nil
		ent.drag, ent.carrier, ent.out, ent.crawl, ent.corpse, ent.dragRest = nil, nil, nil, nil, nil, 0
	end
end

Damage.save = fall
Damage.Died:Connect(function(ent)
	ent.out = nil
	--[[
		Раненый, который умер на руках, перестаёт быть раненым: сваренное к нему
		соединение держит уже труп, а труп ведёт другая система. Освобождаем того,
		кто нёс, — через полсекунды его можно поднять заново, уже как «200».
	]]
	Care.release(ent)
	if ent.root then
		ent.corpse = ent.root.Position
	end
end)

return Care
