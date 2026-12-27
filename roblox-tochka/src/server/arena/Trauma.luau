--[[
	Тяжёлые травмы. Обычное ранение бинт лечит почти целиком, травма остаётся до конца раунда:
	бинт только останавливает кровь и ставит шину, вполсилы.

	Кости.    Перелом руки: оружие ходит, перезарядка дольше. Перелом ноги: ни бега, ни прыжков.
	          Сломаны обе ноги — только ползком.
	Грудь.    Рёбра трескаются и через броню: пластина держит пулю, но не удар. Сломанные не дают
	          вдохнуть: ни бега, ни ровного прицела, воздуха вполовину. Побежал или упал — обломок
	          пробивает лёгкое. С пробитым лёгким человек задыхается за минуту с небольшим, если
	          рану не закрыть бинтом. Воздух — атрибут Air, см. Trauma.breathe.
	Уши.      Взрыв рядом глушит: звон, вата, речь не разобрать; слух возвращается минутами. Рвануло
	          вплотную — лопается перепонка, и часть слуха не вернётся до конца раунда. Стрельба
	          под крышей без глушителя тоже копит звон. Атрибут Deaf, см. Trauma.loud и Trauma.hear.
	Глаза.    Осколок в лицо выбивает глаз, второй — и человек слепнет до конца раунда.
	Живот.    Разорванный живот: бежать нельзя, крови уходит много.
	Голова.   Шлем спас, но заливает глаз.
	Спина.    Перебит позвоночник: ноги отнимаются сразу.
	Артерия.  Кровь бьёт толчками; без бинта это смерть за полминуты.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Vitals = require(Shared.Vitals)
local Weapons = require(Shared.Weapons)
local Ballistics = require(Shared.Ballistics)
local Rig = require(Shared.Rig)

local Trauma = {}
local rng = Random.new()
local LIMB = { ArmL = true, ArmR = true, LegL = true, LegR = true }
local ZONES = { "ArmL", "ArmR", "LegL", "LegR" }

local function set(ent, name: string, value: number)
	ent.trauma[name] = if value > 0 then value else nil
	if ent.char then
		ent.char:SetAttribute(name, value)
	end
end

function Trauma.reset(ent)
	ent.trauma, ent.mince, ent.lost = {}, {}, {}
	for _, zone in ZONES do
		ent.char:SetAttribute("Lost_" .. zone, "")
	end
	for _, name in Vitals.Traumas do
		ent.char:SetAttribute(name, 0)
	end
	ent.char:SetAttribute("ArteryAt", "")
	ent.air = 1
	ent.char:SetAttribute("Air", 1)
	ent.ring, ent.deaf = 0, 0
	ent.char:SetAttribute("Deaf", 0)
end

-- Осколки или пуля в лицо: глаза
local function blind(ent)
	set(ent, "Blind", math.min(2, (ent.trauma.Blind or 0) + 1))
end

-- Рёбра: сначала трещина, потом перелом
local function ribs(ent, p: number, full: boolean)
	local now = ent.trauma.Ribs or 0
	if now < 1 and rng:NextNumber() < p then
		set(ent, "Ribs", if full or now > 0 then 1 else 0.5)
	end
end

local function chance(ent, name: string, p: number): boolean
	if ent.trauma[name] or rng:NextNumber() > p then
		return false
	end
	set(ent, name, 1)
	return true
end

--[[
	Класс раны. Решает плотность энергии — сколько джоулей пуля отдала ткани на
	сантиметр пути (см. Ballistics.wound): кость ломается от того, как резко она
	тормозит рядом с костью, сосуд — от диаметра канала, лёгкое и кишку рвёт
	временной полостью. Одного «урона» для этого мало: 5,45 в упор и 5,45 на 300
	метрах имеют одинаковый паспортный урон и совершенно разные раны.

	Частоты при этом остались прежними: за отправную точку взята плотность
	винтовочной пули в упор (Ballistics.Norm.REF), дальше идёт только множитель:
	бойцы начнут выбывать не там, где их ждёт игрок.
--]]
local function class(hit, amount: number): (number, number, number, boolean)
	if hit then
		return hit.dens, hit.cav, hit.perm, hit.bone == true
	end
	-- осколок, волна, огонь: баллистики нет, пусть останется прежний порядок
	return Ballistics.Norm.REF, 1 + math.clamp(amount / 240, 0, 0.8), 9, false
end

-- Ранение по зоне. amount — снятое здоровье, raw — урон до брони.
local function hurt(ent, zone: string, amount: number, raw: number, armored: boolean, hit, def)
	local d, cav, perm, bone = class(hit, amount)
	-- тяжесть раны считается в Ballistics.severity: те же числа читает и
	-- tools/severcheck.luau, так что сверка не расходится с игрой
	local v = Ballistics.severity(d, cav, perm, bone)
	--[[
		Живому игроку тяжесть считает баллистика. Бойцам — прежняя шкала
		«тяжести патрона»: темп боёв, подсказки и весь сценарный рисунок подогнаны
		под неё, и сдвинуть выбытие той же винтовкой на пару секунд значит сломать
		миссию. Рана при этом остаётся настоящей: сквозное, размер отверстий, толчок
		и кровь на куртке считаются по Ballistics для всех, без исключений.
	--]]
	if ent.player == nil and def then
		local heavy = math.clamp(def.Damage / 38, 0.6, 1.8)
		v = {
			k = heavy, limb = heavy, ribs = heavy, lung = 1, gut = 1, artery = 1,
			spine = 0.12, spineHead = 0.1 * heavy, eye = 0.6, drum = 0.5, bleed = v.bleed,
		}
	end
	local k = v.k
	if LIMB[zone] then
		if amount >= 12 then
			-- прошлый множитель «тяжести пули» теперь делает плотность энергии
			chance(ent, "Break" .. zone, (amount - 6) / 62 * k)
			if chance(ent, "Artery", amount / 230 * v.artery) then
				ent.char:SetAttribute("ArteryAt", zone)
			end
		end
	elseif zone == "Chest" then
		if raw >= 14 then
			-- рёбра ломаются и через броню: пластина держит пулю, удар остаётся
			ribs(ent, raw / 95 * k * (if armored then 0.7 else 1.1), not armored)
		end
		if amount >= 12 and not armored then
			-- лёгкое рвёт временной полостью: сквозная дырка шила опаснее, чем
			-- столько же джоулей, отданных по пути
			chance(ent, "Lung", ((if ent.trauma.Ribs then 0.3 else 0.12) + amount / 160)
				* v.lung)
		end
		if amount >= 50 then
			chance(ent, "Spine", v.spine)
		end
	elseif zone == "Stomach" then
		if amount >= 14 then
			chance(ent, "Gut", amount / 80 * v.gut)
		end
		if amount >= 26 then
			chance(ent, "Spine", v.spineHead)
		end
	elseif zone == "Head" then
		-- череп держит до ~65 Дж: лёгкая пуля на дистанции гаснет в кости и глаз
		-- не выбивает, тяжёлая в упор сносит поллица
		chance(ent, "Eye", v.eye)
		if not armored and rng:NextNumber() < v.drum then
			blind(ent) -- пуля прошла через лицо, а человек жив
		end
	end
end

local ALL = { "ArmL", "ArmR", "LegL", "LegR", "Chest", "Stomach", "Head" }
-- true — ноги больше не держат
function Trauma.hit(ent, zone: string, amount: number, info, armored: boolean): boolean
	if not ent.char or not ent.trauma then
		return false
	end
	if info.cause == "Bullet" then
		hurt(ent, zone, amount, info.raw or amount, armored, info.hit, info.def)
	elseif info.cause == "Blast" then
		if info.touched then
			for other in info.touched do
				hurt(ent, other, amount * 0.55, amount * 0.6, false, nil)
			end
		end
		if info.face then
			chance(ent, "Eye", 0.8)
			for _ = 1, math.min(3, info.face) do
				if rng:NextNumber() < 0.4 then
					blind(ent)
				end
			end
		end
		for _ = 1, math.floor(amount / 26) do -- волна ломает всё подряд
			hurt(ent, ALL[rng:NextInteger(1, #ALL)], amount * 0.6, amount * 0.8, false, nil)
		end
	end
	local t = ent.trauma
	if info.cause == "Bullet" and info.hit then
		-- Временная полость: рана рваная, кровь идёт и по периметру канала, а не
		-- только из входного отверстия. Тяжесть берётся оттуда же, откуда и все
		-- травмы (Ballistics.severity), а сам прирост — нарочно хвост: 0 при 1.55
		-- и 9 при 2.0. Дать ему вес (6 + 26*(cav-1.55), до 16) значит передвинуть
		-- смерть бойца на десять секунд вперёд и рассинхронизировать сценарии.
		local bleed = Ballistics.severity(info.hit.dens, info.hit.cav, info.hit.perm, info.hit.bone).bleed
		if bleed > 0 then
			ent.bleed = math.max(ent.bleed, bleed)
		end
	end
	if t.Artery then
		ent.bleed = 40 -- сама не остановится, см. Trauma.flow
	elseif t.Gut or t.Lung then
		ent.bleed = math.max(ent.bleed, 12)
	end
	return Trauma.crippled(ent)
end

-- Ноги больше не держат: перебитый позвоночник, обе ноги сломаны или обе оторваны
function Trauma.crippled(ent): boolean
	local t = ent.trauma or {}
	local lost = ent.lost or {}
	return t.Spine ~= nil or (t.BreakLegL ~= nil and t.BreakLegR ~= nil)
		or (lost.LegL ~= nil and lost.LegR ~= nil)
end

--[[
	Конечность уходит с тела по-настоящему, а не на картинке. Клиент перенести деталь не может:
	боец реплицируется сервером, серверный шарнир цел, и он каждый кадр возвращает ногу на бедро —
	отрыв остаётся подёргиванием. Поэтому решает сервер: деталь прячется и перестаёт цеплять лучи,
	а летящий кусок клиент лепит сам, своей копией (см. Ragdoll.cut).
]]
local function erase(char: Model, part: string)
	local chain = Rig.Limb[Rig.Zone[part]]
	if not chain then
		return
	end
	local gone: { [Instance]: boolean } = {}
	local from = table.find(chain, part)
	if not from then
		return
	end
	for i = from, #chain do
		local d = char:FindFirstChild(chain[i]) :: BasePart?
		if d then
			gone[d] = true
			d.Transparency = 1
			d.CanCollide, d.CanQuery, d.CanTouch, d.CastShadow = false, false, false, false
		end
	end
	-- подсумки, обувь и одежда на этой цепочке тем более больше ни к чему не пристёгнуты
	for _, d in char:GetChildren() do
		local weld = d:IsA("BasePart") and not Rig.Sizes[d.Name] and d:FindFirstChildOfClass("Weld")
		if weld and gone[weld.Part0] then
			(d :: BasePart).Transparency = 1
			(d :: BasePart).CanCollide = false
			(d :: BasePart).CanQuery, (d :: BasePart).CanTouch = false, false
		end
	end
end

--[[
	Конечность оторвана: `part` — та деталь, что держалась на теле, всё ниже неё улетело вместе с
	ней. Кулья — это вскрытая артерия: без бинта кровь уходит за минуту. Бинт остановит кровотечение
	и поставит шину, но ногу не вернёт: до конца раунда боец калека.
	Атрибут Lost_<зона> читают клиенты: по нему деталь снимают с тела и рисуют кулью.
]]
function Trauma.sever(ent, part: string): (boolean, string?)
	local zone = part and Rig.Zone[part]
	if not zone or not Rig.Limb[zone] or not ent.alive or not ent.char then
		return false
	end
	local lost = ent.lost
	if not lost then
		lost = {}
		ent.lost = lost
	elseif lost[zone] then
		return false
	end
	lost[zone] = part
	set(ent, zone, 1)
	chance(ent, "Break" .. zone, 1)
	chance(ent, "Artery", 1)
	ent.char:SetAttribute("ArteryAt", zone)
	ent.bleed = math.max(ent.bleed, Config.Gore.SeverBleed)
	-- атрибут пишем последним: раны клиент рисует по перелому, деталь прячет уже по этому значению
	erase(ent.char :: Model, part)
	ent.char:SetAttribute("Lost_" .. zone, part)
	return true, zone
end

-- Насколько искромсана каждая деталь тела: по этому гибель решает, что от неё осталось
function Trauma.mince(ent, part: string?, amount: number, info)
	if not ent.mince then
		return
	end
	if info.cause == "Blast" then
		for _, name in { "UpperTorso", "LowerTorso", "LeftUpperLeg", "RightUpperLeg", "LeftLowerLeg", "RightLowerLeg", "LeftLowerArm", "RightLowerArm", "LeftUpperArm", "RightUpperArm" } do
			ent.mince[name] = (ent.mince[name] or 0) + amount * rng:NextNumber(0, 0.8)
		end
	elseif part then
		-- руку и ногу перебить легче, чем вскрыть корпус
		local limb = part ~= "UpperTorso" and part ~= "LowerTorso"
		ent.mince[part] = (ent.mince[part] or 0) + amount * math.min(1.1, Weapons.tear(info.def) * (if limb then 1.8 else 1))
	end
end

function Trauma.pulp(ent, limit: number): { string }
	local out = {}
	for name, sum in ent.mince or {} do
		if name ~= "Head" and sum >= limit * (if name == "UpperTorso" or name == "LowerTorso" then 1.35 else 1) then
			table.insert(out, name)
		end
	end
	return out
end

-- Бинт и шина
function Trauma.treat(ent, medic: boolean?)
	if not ent.trauma then
		return
	end
	local lost = ent.lost or {}
	for name in table.clone(ent.trauma) do
		if name == "Artery" then
			-- жгут перетягивает сосуд выше культи: кровь встаёт, нога от этого не растёт
			set(ent, name, 0)
			ent.char:SetAttribute("ArteryAt", "")
		elseif name == "Eye" then
			-- глаз промоют и заклеят: кровь сходит, но зрение возвращается не сразу.
			-- Сам себе глаз не вылечит — это работа врача, см. Care
			set(ent, name, if medic then 0.12 else math.min(1, (ent.trauma.Eye or 0) * 0.72))
		elseif name == "Blind" then
			if medic then
				set(ent, name, 0) -- врач вымыл кровь из-под века: мир снова виден обоими глазами
			end
		elseif name ~= "Spine" and name ~= "Drum" then
			set(ent, name, if lost[name] ~= nil then 1 else 0.5)
		end
	end
	-- оторванное не срастается: шина стоит, нога остаётся оторванной до конца раунда
	for zone in lost do
		set(ent, zone, 1)
		set(ent, "Break" .. zone, 1)
	end
end

--[[
	Дыхание за последнюю секунду. Возвращает, сколько здоровья отняло удушье.
	Со сломанными рёбрами вдох короткий; бег и падение загоняют обломок в лёгкое. Из пробитого
	лёгкого воздух уходит, пока рану не закроют.
]]
function Trauma.breathe(ent, hard: boolean): number
	local t = ent.trauma
	if not t or not ent.char then
		return 0
	end
	local bones, lung = t.Ribs or 0, t.Lung or 0
	if bones == 0 and lung == 0 and ent.air >= 1 then
		return 0
	end
	if bones >= 1 and lung == 0 and hard and rng:NextNumber() < 0.07 then
		set(ent, "Lung", 1)
		lung = 1
	end
	local goal = if lung >= 1 then 0 elseif lung > 0 then 0.6 elseif bones >= 1 then 0.5 elseif bones > 0 then 0.75 else 1
	local step = if ent.air > goal then (if lung >= 1 then (if bones >= 1 then 1 / 55 else 1 / 75) else 0.05) * (if hard then 1.7 else 1) else 0.06
	ent.air = if ent.air > goal then math.max(goal, ent.air - step) else math.min(goal, ent.air + step)
	ent.char:SetAttribute("Air", math.round(ent.air * 100) / 100)
	return if ent.air <= 0.02 then 5 elseif lung >= 1 and ent.air < 0.35 then 1.2 elseif bones >= 1 and hard then 0.8 else 0
end

-- Нужен ли бинт при целой крови: закрыть лёгкое, стянуть рёбра, шина
function Trauma.open(ent): boolean
	local t = ent.trauma or {}
	return (t.Lung or 0) >= 1 or (t.Ribs or 0) >= 1 or (t.Gut or 0) >= 1
end

-- Сколько крови уходит за секунду и останавливается ли она со временем
function Trauma.flow(ent): (number, boolean)
	local open = ent.trauma ~= nil and ent.trauma.Artery ~= nil
	return if open then 3.2 else 1.4, not open
end


local DRUM = 0.42 -- столько слуха не вернётся с лопнувшей перепонкой
local function setDeaf(ent)
	local drum = ent.trauma and ent.trauma.Drum and DRUM or 0
	ent.deaf = math.clamp(math.max(ent.ring or 0, drum), 0, 1)
	local sent = math.round(ent.deaf * 50) / 50
	if ent.char and sent ~= ent.sentDeaf then
		ent.sentDeaf = sent
		ent.char:SetAttribute("Deaf", sent)
	end
end

-- Громкий звук у самого уха. power 0…1: взрыв под ногами — 1. add — копить, а не брать наибольшее
function Trauma.loud(ent, power: number, add: boolean?)
	if not ent.char or not ent.trauma or power <= 0 then
		return
	end
	local now = ent.ring or 0
	ent.ring = if add then math.min(math.max(now, 0.5), now + power) else math.min(1, math.max(now, power) + math.min(now, power) * 0.25)
	if not add and power > 0.72 then
		chance(ent, "Drum", (power - 0.72) * 2.4)
	end
	setDeaf(ent)
end

-- Слух возвращается: первые секунды быстро, потом всё медленнее. Вызывается раз в секунду
function Trauma.hear(ent)
	if (ent.ring or 0) > 0 then
		ent.ring = math.max(0, ent.ring - (0.012 + ent.ring * 0.045))
		setDeaf(ent)
	end
end

return Trauma
