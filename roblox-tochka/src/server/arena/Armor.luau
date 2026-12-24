--[[
	Броня как в жизни. Пластина закрывает только середину груди и спину, вокруг неё мягкий арамид,
	руки, шея, лицо и таз голые. Пуля либо остановлена, либо прошла:

	остановлена — раны нет, но удар приходит в рёбра (запреградная травма), пластина трескается
	и в следующий раз держит хуже;
	прошла — теряет часть силы и ранит дальше как обычно, на выходе дыры нет.

	Сила пули зависит от патрона и от того, сколько скорости осталось: далёкий автомат держит и
	то, что вблизи он пробивает. Косое попадание держать легче, каска такие пули уводит в сторону.
	Перед, спина и бока изнашиваются отдельно. ent.armor — их общий остаток для интерфейса и ботов.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Rig = require(Shared.Rig)
local Weapons = require(Shared.Weapons)

local Armor = {}
local ACROSS = 0.8 -- пластина уже груди: её край не закрывает бок и подмышку

local function plates(def): { string }
	return if def.Side then { "F", "B", "S" } else { "F", "B" }
end

function Armor.sync(ent)
	local def = Weapons.vest(ent.vest)
	local sum, n = 0, 0
	if def and ent.plate then
		for _, side in plates(def) do
			sum += ent.plate[side]
			n += 1
		end
	end
	ent.armor = if def and n > 0 then def.Armor * sum / n else 0
	if ent.char then
		ent.char:SetAttribute("Armor", math.floor(ent.armor))
		for _, side in { "F", "B" } do
			ent.char:SetAttribute("Plate" .. side, if def and ent.plate then math.round(ent.plate[side] * 100) else 0)
		end
	end
end

-- Новый жилет или новый раунд: пластины целые
function Armor.fresh(ent)
	ent.plate = { F = 1, B = 1, S = 1, H = 1 }
	Armor.sync(ent)
end

-- Что закрывает это место: предел защиты, какая пластина изнашивается и мягкая ли это часть
local function cover(def, zone: string, part: string?, spot: Vector3?): (number, string?, boolean)
	if def.Full then
		return def.Plate, if zone == "Head" then "H" else "F", false
	elseif zone == "Head" then
		-- каска: темя, затылок и виски. Лицо и шея открыты
		if not def.Helm or spot and not (spot.Y > 0.16 or spot.Z > 0.1 and spot.Y > -0.22) then
			return 0, nil, false
		end
		return def.Helm, "H", false
	elseif zone == "Stomach" then
		return def.Soft, "F", true
	elseif zone ~= "Chest" then
		return 0, nil, false
	end
	local half = Rig.Sizes.UpperTorso / 2
	if not spot then
		return def.Soft, "F", true
	end
	local side = if spot.Z < 0 then "F" else "B"
	if math.abs(spot.X) > half.X * ACROSS then
		return if def.Side then def.Back else def.Soft, if def.Side then "S" else side, not def.Side
	elseif spot.Y < half.Y * 0.8 then
		return if side == "F" then def.Plate else def.Back, side, false
	end
	return def.Soft, side, true
end

-- Сила пули у цели: патрон и остаток скорости
function Armor.threat(def, force: number?): number
	return Weapons.threat(def) * math.sqrt(math.clamp(force or 1, 0.05, 1))
end

--[[
	Что пуля или осколок сделали с бронёй. Возвращает:
	  "none" — место открыто; "stop" — остановлена; "pass" — пробила,
	и долю урона, которая дошла до тела.
	slant — косинус угла встречи: 1 — в упор прямо, 0 — вскользь.
]]
function Armor.meet(ent, zone: string, part: string?, spot: Vector3?, threat: number, slant: number?): (string, number)
	local def = Weapons.vest(ent.vest)
	if not def or not ent.plate then
		return "none", 1
	end
	local rating, side, soft = cover(def, zone, part, spot)
	if rating <= 0 or not side then
		return "none", 1
	end
	local left = ent.plate[side]
	local cos = math.clamp(slant or 1, 0, 1)
	local helmet = zone == "Head"
	-- мягкая ткань держит и без пластин, а треснувшая керамика теряет до половины
	local hold = rating * (if soft then 0.75 + 0.25 * left else 0.5 + 0.5 * left)
	local push = threat * (0.62 + 0.38 * cos)
	local wear = (threat / rating) ^ 2 * (if soft then 8 else 30) / def.Armor
	if push <= hold or helmet and cos < 0.3 and threat < rating * 3 then
		ent.plate[side] = math.max(0, left - wear)
		Armor.sync(ent)
		local shock = math.min(1, push / hold)
		return "stop", if def.Full then 0.05 + 0.13 * shock elseif helmet then 0.16 + 0.2 * shock elseif soft then 0.14 + 0.22 * shock else 0.08 + 0.16 * shock
	end
	ent.plate[side] = math.max(0, left - math.max(wear, if soft then 0.05 else 0.3))
	Armor.sync(ent)
	return "pass", math.clamp(1 - 0.5 * hold / push, 0.45, 1)
end

return Armor
