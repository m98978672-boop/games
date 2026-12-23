--[[
	Облики оружия и форма бойцов. Рисунков-картинок нет: облик перекрашивает детали модели
	и кладёт полосы поверх крупных, поэтому подходит к любому стволу.
	У каждого оружия десять обликов: 3 обычных, 3 редких, 2 особых, легендарный и реликвия.
	Реликвию нельзя ни купить, ни выбить из кейса: только аукцион.
	Номер облика — «оружие:отделка», например AKM:Gold.
]]
local Weapons = require(script.Parent.Weapons)

local Skins = {}
local Mat = Enum.Material
local function rgb(r, g, b)
	return Color3.fromRGB(r, g, b)
end

Skins.Rarity = {
	Common = { Name = "Обычный", Color = rgb(168, 176, 178), Price = 700 },
	Rare = { Name = "Редкий", Color = rgb(92, 152, 222), Price = 2000 },
	Epic = { Name = "Особый", Color = rgb(178, 104, 222), Price = 6000 },
	Legend = { Name = "Легендарный", Color = rgb(238, 178, 64), Price = 16000 },
	Relic = { Name = "Реликвия", Color = rgb(236, 84, 74), Price = 30000 }, -- начальная цена на аукционе
}
Skins.Order = { "Common", "Rare", "Epic", "Legend", "Relic" }

-- metal — ствол и коробка, body — цевьё, рукоять, приклад, small — мелкие тёмные детали,
-- bands — цвета полос на крупных деталях. Второе поле — материал, третье — отражение
Skins.Finish = {
	Soot = { "Сажа", "Common", metal = { rgb(38, 38, 40), Mat.Metal }, body = { rgb(26, 26, 28), Mat.SmoothPlastic } },
	Sand = { "Песок", "Common", metal = { rgb(178, 156, 116), Mat.SmoothPlastic }, body = { rgb(200, 180, 142), Mat.SmoothPlastic } },
	Khaki = { "Хаки", "Common", metal = { rgb(86, 90, 62), Mat.SmoothPlastic }, body = { rgb(108, 110, 76), Mat.SmoothPlastic } },
	Asphalt = { "Асфальт", "Common", metal = { rgb(88, 92, 96), Mat.Metal }, body = { rgb(64, 66, 70), Mat.SmoothPlastic } },
	Rust = { "Ржавчина", "Common", metal = { rgb(128, 78, 50), Mat.CorrodedMetal }, body = { rgb(92, 62, 44), Mat.Wood } },
	Clay = { "Глина", "Common", metal = { rgb(96, 74, 64), Mat.SmoothPlastic }, body = { rgb(158, 92, 66), Mat.SmoothPlastic } },
	Birch = { "Берёза", "Rare", metal = { rgb(214, 212, 204), Mat.SmoothPlastic }, body = { rgb(226, 222, 212), Mat.Wood }, bands = { rgb(44, 44, 46), rgb(120, 118, 114) } },
	Taiga = { "Тайга", "Rare", metal = { rgb(58, 74, 48), Mat.SmoothPlastic }, body = { rgb(72, 90, 56), Mat.SmoothPlastic }, bands = { rgb(34, 44, 32), rgb(116, 104, 68) } },
	City = { "Город", "Rare", metal = { rgb(116, 122, 128), Mat.SmoothPlastic }, body = { rgb(96, 102, 108), Mat.SmoothPlastic }, bands = { rgb(52, 56, 60), rgb(176, 182, 186) } },
	Harbor = { "Бухта", "Rare", metal = { rgb(44, 72, 104), Mat.Metal }, body = { rgb(60, 98, 136), Mat.SmoothPlastic }, bands = { rgb(28, 44, 66) } },
	Autumn = { "Листопад", "Rare", metal = { rgb(142, 84, 40), Mat.SmoothPlastic }, body = { rgb(170, 106, 46), Mat.SmoothPlastic }, bands = { rgb(94, 46, 30), rgb(212, 156, 70) } },
	Granite = { "Гранит", "Rare", metal = { rgb(122, 118, 116), Mat.Granite }, body = { rgb(84, 82, 84), Mat.Granite } },
	Cherry = { "Вишня", "Epic", metal = { rgb(122, 18, 34), Mat.SmoothPlastic, 0.22 }, body = { rgb(74, 12, 24), Mat.SmoothPlastic, 0.2 }, small = { rgb(24, 20, 22), Mat.Metal } },
	Frost = { "Иней", "Epic", metal = { rgb(188, 218, 232), Mat.Ice }, body = { rgb(150, 192, 214), Mat.Ice }, small = { rgb(70, 92, 108), Mat.Metal } },
	Tiger = { "Тигр", "Epic", metal = { rgb(224, 126, 34), Mat.SmoothPlastic, 0.1 }, body = { rgb(232, 142, 48), Mat.SmoothPlastic, 0.1 }, bands = { rgb(22, 20, 20), rgb(22, 20, 20) } },
	Signal = { "Сигнал", "Epic", metal = { rgb(30, 32, 36), Mat.Metal }, body = { rgb(24, 26, 30), Mat.SmoothPlastic }, bands = { rgb(70, 236, 200) }, glow = true },
	Marble = { "Мрамор", "Epic", metal = { rgb(226, 222, 216), Mat.Marble, 0.06 }, body = { rgb(202, 196, 190), Mat.Marble, 0.06 }, small = { rgb(150, 122, 66), Mat.Metal } },
	Gold = { "Золото", "Legend", metal = { rgb(214, 164, 62), Mat.Foil, 0.28 }, body = { rgb(232, 186, 84), Mat.SmoothPlastic, 0.25 }, small = { rgb(72, 50, 22), Mat.Metal } },
	Onyx = { "Оникс", "Legend", metal = { rgb(18, 18, 22), Mat.Marble, 0.3 }, body = { rgb(12, 12, 15), Mat.SmoothPlastic, 0.3 }, small = { rgb(206, 160, 66), Mat.Metal, 0.2 }, bands = { rgb(206, 160, 66) }, glow = true, live = 0.3 },
	Lava = { "Лава", "Legend", metal = { rgb(34, 24, 22), Mat.Basalt }, body = { rgb(26, 18, 18), Mat.Basalt }, bands = { rgb(255, 92, 26), rgb(255, 160, 40) }, glow = true, live = 0.5 },
	Pearl = { "Жемчуг", "Legend", metal = { rgb(236, 230, 236), Mat.Foil, 0.2 }, body = { rgb(214, 206, 226), Mat.SmoothPlastic, 0.24 }, small = { rgb(140, 124, 160), Mat.Metal, 0.1 } },
	Sakura = { "Сакура", "Legend", metal = { rgb(38, 26, 34), Mat.SmoothPlastic, 0.2 }, body = { rgb(54, 34, 46), Mat.Wood }, small = { rgb(214, 170, 120), Mat.Metal, 0.2 }, bands = { rgb(255, 150, 190), rgb(255, 214, 228), rgb(232, 92, 148) }, glow = true, live = 0.45 },
	Dragon = { "Дракон", "Legend", metal = { rgb(16, 58, 44), Mat.Foil, 0.2 }, body = { rgb(20, 40, 34), Mat.Slate }, small = { rgb(222, 172, 70), Mat.Metal, 0.3 }, bands = { rgb(255, 188, 60), rgb(86, 232, 150) }, glow = true, live = 0.55 },
	Carbon = { "Карбон", "Epic", metal = { rgb(30, 31, 34), Mat.DiamondPlate, 0.12 }, body = { rgb(20, 21, 24), Mat.Fabric, 0.08 }, small = { rgb(214, 44, 36), Mat.Metal }, bands = { rgb(214, 44, 36), rgb(48, 50, 54) } },
	Chrome = { "Хром", "Epic", metal = { rgb(206, 212, 220), Mat.Foil, 0.42 }, body = { rgb(34, 36, 40), Mat.SmoothPlastic, 0.12 }, small = { rgb(176, 184, 194), Mat.Metal, 0.35 } },
	Plasma = { "Плазма", "Relic", metal = { rgb(22, 14, 40), Mat.Foil, 0.28 }, body = { rgb(14, 10, 26), Mat.SmoothPlastic, 0.25 }, small = { rgb(70, 220, 255), Mat.Metal, 0.2 }, bands = { rgb(255, 60, 200), rgb(90, 80, 255), rgb(60, 230, 255) }, glow = true, live = 1.1 },
	Phoenix = { "Феникс", "Relic", metal = { rgb(70, 14, 8), Mat.Foil, 0.26 }, body = { rgb(36, 12, 10), Mat.Basalt }, small = { rgb(255, 196, 84), Mat.Metal, 0.3 }, bands = { rgb(255, 214, 90), rgb(255, 96, 24), rgb(206, 26, 20) }, glow = true, live = 0.9 },
	Aurora = { "Северное сияние", "Relic", metal = { rgb(18, 30, 52), Mat.Foil, 0.2 }, body = { rgb(14, 24, 44), Mat.SmoothPlastic, 0.18 }, bands = { rgb(72, 255, 176), rgb(96, 172, 255), rgb(196, 104, 255) }, glow = true, live = 0.6 },
	Emperor = { "Император", "Relic", metal = { rgb(136, 14, 30), Mat.Foil, 0.24 }, body = { rgb(98, 10, 24), Mat.Marble, 0.16 }, small = { rgb(238, 188, 82), Mat.Metal, 0.3 }, bands = { rgb(238, 188, 82) }, glow = true, live = 0.35 },
	Void = { "Пустота", "Relic", metal = { rgb(8, 8, 14), Mat.Foil, 0.36 }, body = { rgb(6, 6, 10), Mat.SmoothPlastic, 0.3 }, small = { rgb(60, 24, 100), Mat.Metal, 0.2 }, bands = { rgb(150, 60, 255) }, glow = true, live = 0.5 },
	Ruby = { "Рубиновая звезда", "Relic", metal = { rgb(206, 208, 214), Mat.Foil, 0.4 }, body = { rgb(232, 26, 52), Mat.Ice, 0.12 }, small = { rgb(120, 10, 26), Mat.Metal, 0.2 }, bands = { rgb(255, 60, 80) }, glow = true, live = 0.7 },
}

local POOL = { Common = {}, Rare = {}, Epic = {}, Legend = {}, Relic = {} }
do
	local names = {}
	for id in Skins.Finish do
		table.insert(names, id)
	end
	table.sort(names)
	for _, id in names do
		table.insert(POOL[Skins.Finish[id][2]], id)
	end
end
local QUOTA = { Common = 3, Rare = 3, Epic = 2, Legend = 1, Relic = 1 }

-- Десять обликов каждого оружия; наборы у разных стволов разные
Skins.Of = {} :: { [string]: { string } }
Skins.ByRarity = { Common = {}, Rare = {}, Epic = {}, Legend = {}, Relic = {} }
Skins.Guns = {} :: { string }
do
	local seen = {}
	for _, team in { "T", "G" } do
		for cat = 1, #Weapons.Order[team] do
			for _, id in Weapons.Order[team][cat] do
				local def = Weapons.List[id]
				if def and def.Class ~= "Grenade" and def.Class ~= "Medic" and def.Class ~= "Bomb" and not seen[id] then
					seen[id] = true
					table.insert(Skins.Guns, id)
				end
			end
		end
	end
	for n, id in Skins.Guns do
		local list = {}
		for _, rarity in Skins.Order do
			local pool = POOL[rarity]
			for i = 0, QUOTA[rarity] - 1 do
				local skin = id .. ":" .. pool[(n * 5 + i * (if #pool % 2 == 0 then 1 else 2)) % #pool + 1]
				table.insert(list, skin)
				table.insert(Skins.ByRarity[rarity], skin)
			end
		end
		Skins.Of[id] = list
	end
end

function Skins.parse(skin: any): (string?, any)
	if type(skin) ~= "string" then
		return nil, nil
	end
	local gun, finish = skin:match("^([%w_]+):(%w+)$")
	local list = gun and Skins.Of[gun]
	if list and table.find(list, skin) then
		return gun, Skins.Finish[finish]
	end
	return nil, nil
end

function Skins.rarity(skin: string): string
	local _, finish = Skins.parse(skin)
	return if finish then finish[2] else "Common"
end

function Skins.price(skin: string): number
	return Skins.Rarity[Skins.rarity(skin)].Price
end

-- Во что превращается деталь: key — её цвет в палитре модели
local ROLE = { st = "metal", gr = "metal", sv = "metal", dk = "small", wd = "body", w2 = "body", dw = "body", pl = "body", bk = "body", bq = "body", ol = "body", tn = "body", sm = "body" }
function Skins.look(finish, key: string, group: string): any
	if not finish or group == "O" or group == "D" or group == "P" then
		return nil
	end
	local role = ROLE[key]
	return role and finish[role]
end

-- Кейсы: доля каждой редкости в процентах. Показывается игроку до открытия.
Skins.Cases = {
	{ Id = "Field", Name = "Полевой кейс", Price = 500, Odds = { Common = 70, Rare = 25, Epic = 4.5, Legend = 0.5 }, Color = rgb(96, 104, 72) },
	{ Id = "Assault", Name = "Штурмовой кейс", Price = 1200, Odds = { Common = 35, Rare = 45, Epic = 17, Legend = 3 }, Color = rgb(58, 86, 116) },
	{ Id = "Trophy", Name = "Трофейный кейс", Price = 3500, Odds = { Common = 0, Rare = 40, Epic = 45, Legend = 15 }, Color = rgb(132, 58, 44) },
}

function Skins.case(id: string): any
	for _, case in Skins.Cases do
		if case.Id == id then
			return case
		end
	end
	return nil
end

-- sure — облик не ниже особого: так кейс платит за долгое невезение
function Skins.roll(case, rng: Random, sure: boolean?): string
	if sure then
		local pool = Skins.ByRarity[if rng:NextNumber() * 100 < case.Odds.Legend then "Legend" else "Epic"]
		return pool[rng:NextInteger(1, #pool)]
	end
	local x = rng:NextNumber() * 100
	for _, rarity in { "Legend", "Epic", "Rare", "Common" } do
		x -= case.Odds[rarity]
		if x < 0 and case.Odds[rarity] > 0 then
			local pool = Skins.ByRarity[rarity]
			return pool[rng:NextInteger(1, #pool)]
		end
	end
	local pool = Skins.ByRarity.Rare
	return pool[rng:NextInteger(1, #pool)]
end

-- Форма бойцов: покупается отдельно для каждой команды ----------------------------------------

local function outfit(id, team, name, rarity, price, jacket, pants, mask, vest, camo, gloves, boots)
	return { Id = id, Team = team, Name = name, Rarity = rarity, Price = price, Jacket = jacket, Pants = pants, Mask = mask, Vest = vest, Camo = camo, Gloves = gloves or rgb(38, 36, 34), Boots = boots or rgb(32, 29, 26) }
end
Skins.Outfits = {
	outfit("Hunter", "T", "Охотник", "Common", 900, rgb(92, 84, 58), rgb(70, 62, 46), rgb(64, 58, 44), rgb(84, 74, 50), { rgb(58, 62, 38), rgb(122, 104, 70) }),
	outfit("Welder", "T", "Сварщик", "Common", 900, rgb(64, 66, 72), rgb(48, 52, 62), rgb(28, 28, 30), rgb(96, 68, 44), nil, rgb(142, 96, 48)),
	outfit("Dune", "T", "Бархан", "Rare", 2600, rgb(186, 160, 118), rgb(162, 136, 98), rgb(204, 184, 148), rgb(132, 108, 74), { rgb(140, 112, 76), rgb(214, 194, 156) }),
	outfit("Swamp", "T", "Болотник", "Rare", 2600, rgb(62, 74, 48), rgb(54, 62, 42), rgb(44, 54, 36), rgb(52, 58, 38), { rgb(34, 44, 30), rgb(100, 102, 62) }),
	outfit("Crimson", "T", "Багровый", "Epic", 7500, rgb(104, 22, 28), rgb(34, 32, 34), rgb(24, 22, 24), rgb(44, 36, 36), { rgb(64, 12, 18) }, rgb(20, 20, 22)),
	outfit("Warlord", "T", "Главарь", "Legend", 20000, rgb(28, 26, 28), rgb(34, 32, 34), rgb(178, 142, 64), rgb(150, 116, 48), { rgb(178, 142, 64) }, rgb(18, 18, 20), rgb(20, 18, 18)),
	outfit("Patrol", "G", "Патруль", "Common", 900, rgb(46, 60, 84), rgb(38, 46, 62), rgb(38, 44, 54), rgb(30, 36, 46), nil),
	outfit("Forest", "G", "Егерь", "Common", 900, rgb(80, 92, 62), rgb(68, 76, 54), rgb(58, 66, 46), rgb(62, 68, 46), { rgb(48, 58, 38), rgb(116, 108, 74) }),
	outfit("Winter", "G", "Полярник", "Rare", 2600, rgb(214, 220, 224), rgb(196, 204, 210), rgb(224, 228, 230), rgb(168, 178, 186), { rgb(150, 162, 172), rgb(238, 240, 242) }, rgb(66, 72, 78)),
	outfit("Metro", "G", "Городской спецназ", "Rare", 2600, rgb(92, 98, 104), rgb(72, 78, 84), rgb(48, 52, 56), rgb(56, 60, 66), { rgb(52, 56, 62), rgb(142, 148, 154) }),
	outfit("Shadow", "G", "Ночной отряд", "Epic", 7500, rgb(22, 24, 30), rgb(20, 22, 26), rgb(16, 18, 22), rgb(28, 32, 40), { rgb(36, 44, 60) }, rgb(14, 15, 18), rgb(14, 14, 16)),
	outfit("Guard", "G", "Гвардия", "Legend", 20000, rgb(34, 52, 96), rgb(24, 30, 48), rgb(196, 168, 92), rgb(40, 48, 72), { rgb(196, 168, 92) }, rgb(230, 228, 220), rgb(18, 18, 22)),
}

function Skins.outfit(id: any): any
	for _, o in Skins.Outfits do
		if o.Id == id then
			return o
		end
	end
	return nil
end

return Skins
