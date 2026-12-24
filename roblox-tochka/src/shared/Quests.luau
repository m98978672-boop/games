--[[
	Задания. Больше десяти тысяч заданий не записаны, а вычисляются: номер раскладывается на дело,
	чем его делать, условие и сколько раз. Из них собраны двести наборов по пять-семь заданий.
	Каждый день — один набор, одинаковый для всех; за двести дней он не повторится.
]]
local Shared = script.Parent
local Weapons = require(Shared.Weapons)
local Maps = require(Shared.Maps)

local Quests = {}
Quests.Sets = 200

-- Чем выбить врага: любым, классом оружия или одним стволом
local TOOLS: { { Kind: string, Id: string, Name: string } } = { { Kind = "Any", Id = "", Name = "" } }
for _, c in { { "SMG", "пистолет-пулемёт" }, { "AR", "автомат" }, { "Rifle", "винтовка" }, { "MG", "пулемёт" }, { "Shotgun", "дробовик" }, { "Pistol", "пистолет" }, { "Grenade", "граната" } } do
	table.insert(TOOLS, { Kind = "Class", Id = c[1], Name = c[2] })
end
local guns = {}
for id, def in Weapons.List do
	if def.Slot == nil and def.Class ~= "Bomb" and def.Class ~= "Grenade" and def.Class ~= "Medic" and not def.IsVest and not def.Film and def.Price > 0 then
		table.insert(guns, id)
	end
end
table.sort(guns)
for _, id in guns do
	table.insert(TOOLS, { Kind = "Gun", Id = id, Name = Weapons.List[id].Name })
end

local PLACES = { { Kind = "", Id = "", Name = "" } }
for _, id in Maps.All do
	table.insert(PLACES, { Kind = "Map", Id = id, Name = Maps.List[id].Name })
end
for _, id in Maps.ModeOrder do
	if id ~= "Story" then -- миссии открыты не всегда, задание могло бы оказаться невыполнимым
		table.insert(PLACES, { Kind = "Mode", Id = id, Name = Maps.Modes[id].Name })
	end
end
local WAYS = table.clone(PLACES)
for _, w in { { "Head", "в голову" }, { "Far", "дальше 25 метров" }, { "VeryFar", "дальше 45 метров" }, { "Near", "ближе 5 метров" }, { "Crouch", "сидя" }, { "Prone", "лёжа" }, { "Lean", "выглядывая из-за угла" }, { "Hip", "не целясь" }, { "Wall", "сквозь преграду" }, { "Hurt", "будучи раненым" }, { "Last", "оставшись последним в команде" } } do
	table.insert(WAYS, { Kind = w[1], Id = "", Name = w[2] })
end

-- Дела без оружия. Мера — сколько раз на самом лёгком уровне, Pay — жетонов за единицу
local DEEDS = {
	{ Id = "Round", Name = "Выиграть раунды: %d", Base = 3, Pay = 14 },
	{ Id = "Match", Name = "Сыграть матчи: %d", Base = 1, Pay = 45 },
	{ Id = "Win", Name = "Победить в матчах: %d", Base = 1, Pay = 80 },
	{ Id = "Live", Name = "Дожить до конца раунда: %d", Base = 2, Pay = 16 },
	{ Id = "Save", Name = "Поднять раненых: %d", Base = 1, Pay = 34 },
	{ Id = "Assist", Name = "Помочь выбить врага: %d", Base = 2, Pay = 12 },
	{ Id = "Damage", Name = "Нанести урон: %d", Base = 300, Pay = 0.09 },
	{ Id = "Smash", Name = "Разбить стёкла и ящики: %d", Base = 10, Pay = 2 },
	{ Id = "Walk", Name = "Пройти метров: %d", Base = 600, Pay = 0.04 },
	{ Id = "Heal", Name = "Перевязать себя: %d", Base = 2, Pay = 14 },
	{ Id = "Order", Name = "Отдать команды по рации: %d", Base = 4, Pay = 6 },
	{ Id = "Multi", Name = "Выбить двоих за 5 секунд: %d", Base = 1, Pay = 36 },
	{ Id = "Objective", Name = "Заложить или обезвредить заряд: %d", Base = 1, Pay = 45 },
	{ Id = "Carry", Name = "Вытащить раненого на себе: %d", Base = 1, Pay = 22 },
	{ Id = "Drone", Name = "Сбить дрон: %d", Base = 1, Pay = 70 },
	{ Id = "Limb", Name = "Попасть в руки и ноги: %d", Base = 8, Pay = 3 },
}

local KILL = #TOOLS * #WAYS
local AMOUNT = { 2, 3, 4, 5, 7, 10, 14, 18 }
local STEP = { 1, 1.5, 2, 3, 4, 6, 8, 10, 13 }
local kills = KILL * #AMOUNT
local deeds = #DEEDS * #PLACES * #STEP
Quests.Total = kills + deeds

export type Quest = { Id: number, Deed: string, Need: number, Pay: number, Tool: any, Way: any, Level: number }

-- Задание по номеру. nil — сочетание невыполнимое, такие в наборы не берут
function Quests.at(id: number): Quest?
	local n = id - 1
	if n < 0 or n >= Quests.Total then
		return nil
	end
	n = n * 7 % (kills + deeds) -- соседние номера не похожи друг на друга
	if n < kills then
		local tool, way = TOOLS[n % #TOOLS + 1], WAYS[n // #TOOLS % #WAYS + 1]
		local level = n // KILL + 1
		local class = if tool.Kind == "Class" then tool.Id elseif tool.Kind == "Gun" then Weapons.List[tool.Id].Class else ""
		local k = way.Kind
		if class == "Shotgun" and (k == "Far" or k == "VeryFar") or class == "Pistol" and k == "VeryFar" or class == "Grenade" and k ~= "" and k ~= "Map" and k ~= "Mode" or class == "MG" and k == "Near" then
			return nil
		end
		local hard = (if tool.Kind == "Gun" then 1.35 elseif tool.Kind == "Class" then 1.15 else 1) * (if k == "" then 1 elseif k == "Map" or k == "Mode" then 1.15 elseif k == "Head" or k == "Far" or k == "Near" then 1.4 else 2)
		local need = AMOUNT[level]
		if k ~= "" and k ~= "Map" and k ~= "Mode" or class == "Grenade" then
			need = math.max(1, math.floor(need / 2))
		end
		return { Id = id, Deed = "Kill", Need = need, Pay = math.floor(need * 11 * hard / 5 + 0.5) * 5 + 10, Tool = tool, Way = way, Level = math.ceil(level * 6 / #AMOUNT) }
	end
	n -= kills
	local deed, place = DEEDS[n % #DEEDS + 1], PLACES[n // #DEEDS % #PLACES + 1]
	local step = n // (#DEEDS * #PLACES) + 1
	if deed.Id == "Objective" and place.Kind == "Mode" and place.Id ~= "Bomb" and place.Id ~= "Siege" and place.Id ~= "Case" then
		return nil
	elseif deed.Id == "Drone" and (place.Kind == "Map" and not Maps.List[place.Id].Big and step > 2 or step > 3 or place.Id == "Elim" or place.Id == "Hold" or place.Id == "Case" or place.Id == "Duel") then
		return nil
	end
	local need = math.max(1, math.floor(deed.Base * STEP[step] + 0.5))
	if (deed.Id == "Match" or deed.Id == "Win") and need > 3 then
		return nil -- столько за вечер не сыграть
	end
	return { Id = id, Deed = deed.Id, Need = need, Pay = math.floor(need * deed.Pay * (if place.Kind == "" then 1 else 1.15) / 5 + 0.5) * 5 + 10, Tool = TOOLS[1], Way = place, Level = math.ceil(step * 6 / 9) }
end

-- Набор дня: два лёгких, два средних, одно трудное, иногда ещё одно-два
local cache: { [number]: { Quest } } = {}
function Quests.set(n: number): { Quest }
	if cache[n] then
		return cache[n]
	end
	local rng = Random.new(n * 7919 + 13)
	local list, used, narrow, shots, own = {}, {}, 0, 0, 0
	for i = 1, 5 + n % 3 do
		local low, high = if i <= 2 then 1 elseif i <= 4 then 3 else 5, if i <= 2 then 2 elseif i <= 4 then 4 else 6
		for _ = 1, 4000 do
			local q = Quests.at(rng:NextInteger(1, Quests.Total))
			local tag = q and (if q.Deed == "Kill" then "Kill" .. q.Tool.Id .. q.Way.Kind else q.Deed)
			local placed = q and (q.Way.Kind == "Map" or q.Way.Kind == "Mode")
			-- не больше одного задания про карту или режим: набор проходится где угодно
			if q and tag and q.Level >= low and q.Level <= high and not used[tag] and not (placed and narrow >= 1) and not (q.Deed == "Kill" and shots >= 3) and not (q.Tool.Kind == "Gun" and own >= 2) then
				used[tag] = true
				narrow += if placed then 1 else 0
				shots += if q.Deed == "Kill" then 1 else 0
				own += if q.Tool.Kind == "Gun" then 1 else 0
				table.insert(list, q)
				break
			end
		end
	end
	cache[n] = list
	return list
end

function Quests.today(): number
	return os.time() // 86400
end

function Quests.ofDay(day: number): { Quest }
	return Quests.set(day * 73 % Quests.Sets + 1)
end

-- Текст: шаблон и уточнения, переводятся по частям
function Quests.text(q: Quest, Lang): (string, string)
	local head = Lang.f(if q.Deed == "Kill" then "Выбить врагов: %d" else (function()
		for _, d in DEEDS do
			if d.Id == q.Deed then
				return d.Name
			end
		end
		return "%d"
	end)(), q.Need)
	local parts = {}
	if q.Tool.Name ~= "" then
		table.insert(parts, Lang.f("оружие: %s", q.Tool.Name))
	end
	if q.Way.Kind == "Map" then
		table.insert(parts, Lang.f("карта: %s", q.Way.Name))
	elseif q.Way.Kind == "Mode" then
		table.insert(parts, Lang.f("режим: %s", q.Way.Name))
	elseif q.Way.Name ~= "" then
		table.insert(parts, Lang.t(q.Way.Name))
	end
	return head, table.concat(parts, ", ")
end

Quests.Bonus = 250 -- за весь набор
Quests.Streak = 0.1 -- прибавка за каждый день подряд, до пяти дней

return Quests
