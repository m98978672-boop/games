--[[
	Тяжёлые травмы. Обычное ранение бинт лечит почти целиком, травма остаётся до конца раунда:
	бинт только останавливает кровь и ставит шину, вполсилы.

	Кости.    Перелом руки: оружие ходит, перезарядка дольше. Перелом ноги: ни бега, ни прыжков.
	          Сломаны обе ноги — только ползком.
	Грудь.    Рёбра ломаются и через броню: пластина держит пулю, но не удар. Осколок ребра
	          или пуля пробивают лёгкое: дыхания не хватает.
	Живот.    Разорванный живот: бежать нельзя, крови уходит много.
	Голова.   Шлем спас, но заливает глаз.
	Спина.    Перебит позвоночник: ноги отнимаются сразу.
	Артерия.  Кровь бьёт толчками; без бинта это смерть за полминуты.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Vitals = require(Shared.Vitals)

local Trauma = {}
local rng = Random.new()
local LIMB = { ArmL = true, ArmR = true, LegL = true, LegR = true }

local function set(ent, name: string, value: number)
	ent.trauma[name] = if value > 0 then value else nil
	if ent.char then
		ent.char:SetAttribute(name, value)
	end
end

function Trauma.reset(ent)
	ent.trauma, ent.mince = {}, {}
	for _, name in Vitals.Traumas do
		ent.char:SetAttribute(name, 0)
	end
	ent.char:SetAttribute("ArteryAt", "")
end

local function chance(ent, name: string, p: number): boolean
	if ent.trauma[name] or rng:NextNumber() > p then
		return false
	end
	set(ent, name, 1)
	return true
end

local function hurt(ent, zone: string, amount: number, raw: number, armored: boolean, def)
	-- тяжёлая пуля дробит кость, пистолетная чаще проходит мимо
	local heavy = if def and def.Damage then math.clamp(def.Damage / 38, 0.6, 1.8) else 1
	if LIMB[zone] then
		if amount >= 12 then
			chance(ent, "Break" .. zone, (amount - 6) / 62 * heavy)
			if chance(ent, "Artery", amount / 230) then
				ent.char:SetAttribute("ArteryAt", zone)
			end
		end
	elseif zone == "Chest" then
		if raw >= 14 then
			chance(ent, "Ribs", raw / 95 * heavy * (if armored then 0.8 else 1))
		end
		if amount >= 12 then
			chance(ent, "Lung", (if ent.trauma.Ribs then 0.3 else 0.12) + (if armored then 0 else amount / 160))
		end
		if amount >= 50 then
			chance(ent, "Spine", 0.12)
		end
	elseif zone == "Stomach" then
		if amount >= 14 then
			chance(ent, "Gut", amount / 80 * heavy)
		end
		if amount >= 26 then
			chance(ent, "Spine", 0.1 * heavy)
		end
	elseif zone == "Head" then
		chance(ent, "Eye", 0.6)
	end
end

local ALL = { "ArmL", "ArmR", "LegL", "LegR", "Chest", "Stomach", "Head" }
-- true — ноги больше не держат
function Trauma.hit(ent, zone: string, amount: number, info, armored: boolean): boolean
	if not ent.char or not ent.trauma then
		return false
	end
	if info.cause == "Bullet" then
		hurt(ent, zone, amount, info.raw or amount, armored, info.def)
	elseif info.cause == "Blast" then
		if info.touched then
			for other in info.touched do
				hurt(ent, other, amount * 0.55, amount * 0.6, false, nil)
			end
		end
		for _ = 1, math.floor(amount / 26) do -- волна ломает всё подряд
			hurt(ent, ALL[rng:NextInteger(1, #ALL)], amount * 0.6, amount * 0.8, false, nil)
		end
	end
	local t = ent.trauma
	if t.Artery then
		ent.bleed = 40 -- сама не остановится, см. Trauma.flow
	elseif t.Gut or t.Lung then
		ent.bleed = math.max(ent.bleed, 12)
	end
	return t.Spine ~= nil or (t.BreakLegL ~= nil and t.BreakLegR ~= nil)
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
		ent.mince[part] = (ent.mince[part] or 0) + amount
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
function Trauma.treat(ent)
	if not ent.trauma then
		return
	end
	for name in table.clone(ent.trauma) do
		if name == "Artery" then
			set(ent, name, 0)
			ent.char:SetAttribute("ArteryAt", "")
		elseif name ~= "Spine" then
			set(ent, name, 0.5)
		end
	end
end

-- Сколько крови уходит за секунду и останавливается ли она со временем
function Trauma.flow(ent): (number, boolean)
	local open = ent.trauma ~= nil and ent.trauma.Artery ~= nil
	return if open then 3.2 else 1.4, not open
end

return Trauma
