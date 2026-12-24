--[[
	Облики оружия и форма бойцов. Рисунков-картинок нет: облик перекрашивает детали модели
	и кладёт полосы поверх крупных, поэтому подходит к любому стволу.
	У каждого оружия десять обликов: 3 обычных, 3 редких, 2 особых, легендарный и реликвия.
	Реликвию нельзя ни купить, ни выбить из кейса: только аукцион.
	Номер облика — «оружие:отделка», например AKM:Gold.
]]
local Weapons = require(script.Parent.Weapons)
local Config = require(script.Parent.Config)
local Money = require(script.Parent.Money)

local ReplicatedStorage = game:GetService("ReplicatedStorage")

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
Skins.Rarity.Season = { Name = "Лимит", Color = rgb(92, 240, 214), Price = 45000 } -- только аукцион и только полгода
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
	--[[
		Лимитированная серия: 25 отделок по 4 ствола — ровно сто обликов. Полгода по одному лоту в каждом
		розыгрыше, потом новых не будет никогда, останутся только перепродажи между игроками. Срок — Config.Shop.Season.
	]]
	Winter = { "Зимний дворец", "Season", metal = { rgb(188, 214, 232), Mat.Foil, 0.26 }, body = { rgb(236, 240, 246), Mat.Marble, 0.14 }, small = { rgb(206, 168, 84), Mat.Metal, 0.25 }, bands = { rgb(120, 220, 255), rgb(255, 255, 255) }, glow = true, live = 0.35 },
	Khokhloma = { "Хохлома", "Season", metal = { rgb(24, 16, 14), Mat.SmoothPlastic, 0.24 }, body = { rgb(150, 20, 24), Mat.SmoothPlastic, 0.22 }, small = { rgb(226, 174, 66), Mat.Metal, 0.25 }, bands = { rgb(232, 180, 64), rgb(206, 34, 30), rgb(60, 120, 52) } },
	Gzhel = { "Гжель", "Season", metal = { rgb(240, 242, 246), Mat.SmoothPlastic, 0.2 }, body = { rgb(226, 232, 242), Mat.SmoothPlastic, 0.2 }, small = { rgb(28, 62, 148), Mat.Metal, 0.25 }, bands = { rgb(24, 70, 176), rgb(96, 150, 224) } },
	Malachite = { "Малахит", "Season", metal = { rgb(12, 84, 64), Mat.Marble, 0.22 }, body = { rgb(18, 112, 82), Mat.Marble, 0.22 }, small = { rgb(214, 170, 80), Mat.Metal, 0.25 }, bands = { rgb(44, 206, 140), rgb(12, 60, 46) }, glow = true, live = 0.25 },
	Amber = { "Янтарная комната", "Season", metal = { rgb(196, 112, 24), Mat.Ice, 0.18 }, body = { rgb(232, 150, 40), Mat.Ice, 0.2 }, small = { rgb(118, 66, 22), Mat.Metal, 0.25 }, bands = { rgb(255, 196, 80), rgb(255, 140, 30) }, glow = true, live = 0.4 },
	Nebula = { "Туманность", "Season", metal = { rgb(24, 14, 52), Mat.Foil, 0.32 }, body = { rgb(40, 18, 74), Mat.SmoothPlastic, 0.26 }, small = { rgb(255, 120, 220), Mat.Metal, 0.25 }, bands = { rgb(255, 90, 200), rgb(90, 120, 255), rgb(120, 255, 240) }, glow = true, live = 0.8 },
	Abyss = { "Марианская впадина", "Season", metal = { rgb(6, 22, 36), Mat.Foil, 0.3 }, body = { rgb(4, 16, 28), Mat.SmoothPlastic, 0.28 }, small = { rgb(40, 210, 220), Mat.Metal, 0.25 }, bands = { rgb(20, 240, 230), rgb(20, 90, 200) }, glow = true, live = 0.6 },
	Samurai = { "Последний самурай", "Season", metal = { rgb(34, 32, 36), Mat.Metal, 0.16 }, body = { rgb(120, 14, 20), Mat.Fabric, 0 }, small = { rgb(220, 176, 86), Mat.Metal, 0.25 }, bands = { rgb(220, 176, 86), rgb(180, 20, 28) } },
	Pharaoh = { "Фараон", "Season", metal = { rgb(224, 176, 70), Mat.Foil, 0.34 }, body = { rgb(18, 48, 110), Mat.Marble, 0.2 }, small = { rgb(250, 214, 120), Mat.Metal, 0.25 }, bands = { rgb(40, 160, 220), rgb(250, 214, 120) }, glow = true, live = 0.3 },
	Inferno = { "Преисподняя", "Season", metal = { rgb(24, 8, 6), Mat.Basalt, 0 }, body = { rgb(44, 10, 6), Mat.Basalt, 0 }, small = { rgb(255, 110, 30), Mat.Metal, 0.25 }, bands = { rgb(255, 60, 10), rgb(255, 190, 40), rgb(200, 10, 10) }, glow = true, live = 1.1 },
	Glacier = { "Ледник", "Season", metal = { rgb(150, 214, 240), Mat.Ice, 0.24 }, body = { rgb(196, 236, 250), Mat.Ice, 0.26 }, small = { rgb(60, 110, 150), Mat.Metal, 0.25 }, bands = { rgb(150, 240, 255), rgb(255, 255, 255) }, glow = true, live = 0.3 },
	Toxin = { "Токсин", "Season", metal = { rgb(30, 38, 22), Mat.DiamondPlate, 0.1 }, body = { rgb(20, 26, 16), Mat.SmoothPlastic, 0.12 }, small = { rgb(170, 255, 40), Mat.Metal, 0.25 }, bands = { rgb(160, 255, 40), rgb(220, 255, 90) }, glow = true, live = 0.9 },
	Kintsugi = { "Кинцуги", "Season", metal = { rgb(20, 20, 22), Mat.SmoothPlastic, 0.3 }, body = { rgb(28, 28, 30), Mat.Slate, 0.1 }, small = { rgb(240, 196, 90), Mat.Metal, 0.25 }, bands = { rgb(255, 208, 96) }, glow = true, live = 0.25 },
	Porcelain = { "Фарфор", "Season", metal = { rgb(246, 244, 240), Mat.SmoothPlastic, 0.28 }, body = { rgb(240, 236, 230), Mat.Marble, 0.2 }, small = { rgb(196, 60, 70), Mat.Metal, 0.25 }, bands = { rgb(206, 64, 76), rgb(240, 190, 196) } },
	Meteor = { "Метеорит", "Season", metal = { rgb(44, 42, 48), Mat.Slate, 0.12 }, body = { rgb(30, 28, 34), Mat.Basalt, 0.06 }, small = { rgb(255, 150, 60), Mat.Metal, 0.25 }, bands = { rgb(255, 120, 40), rgb(110, 90, 200) }, glow = true, live = 0.6 },
	Venom = { "Яд кобры", "Season", metal = { rgb(18, 30, 22), Mat.Foil, 0.24 }, body = { rgb(60, 18, 70), Mat.SmoothPlastic, 0.2 }, small = { rgb(200, 255, 90), Mat.Metal, 0.25 }, bands = { rgb(200, 60, 255), rgb(150, 255, 60) }, glow = true, live = 0.7 },
	Baroque = { "Барокко", "Season", metal = { rgb(118, 84, 30), Mat.Foil, 0.3 }, body = { rgb(64, 14, 30), Mat.Fabric, 0 }, small = { rgb(252, 212, 120), Mat.Metal, 0.25 }, bands = { rgb(252, 212, 120), rgb(150, 30, 60) } },
	Hologram = { "Голограмма", "Season", metal = { rgb(190, 196, 214), Mat.Foil, 0.46 }, body = { rgb(160, 170, 200), Mat.Foil, 0.4 }, small = { rgb(255, 255, 255), Mat.Metal, 0.25 }, bands = { rgb(90, 240, 255), rgb(255, 130, 240), rgb(255, 240, 110) }, glow = true, live = 1.6 },
	Bloodmoon = { "Кровавая луна", "Season", metal = { rgb(26, 6, 10), Mat.Foil, 0.3 }, body = { rgb(14, 4, 8), Mat.SmoothPlastic, 0.28 }, small = { rgb(230, 40, 40), Mat.Metal, 0.25 }, bands = { rgb(255, 30, 40), rgb(120, 0, 16) }, glow = true, live = 0.45 },
	Opal = { "Огненный опал", "Season", metal = { rgb(232, 226, 236), Mat.Ice, 0.22 }, body = { rgb(250, 236, 228), Mat.Ice, 0.2 }, small = { rgb(230, 140, 110), Mat.Metal, 0.25 }, bands = { rgb(255, 140, 90), rgb(120, 240, 220), rgb(250, 120, 220) }, glow = true, live = 0.7 },
	Damask = { "Дамаск", "Season", metal = { rgb(112, 112, 118), Mat.CorrodedMetal, 0.2 }, body = { rgb(72, 44, 28), Mat.Wood, 0 }, small = { rgb(200, 196, 190), Mat.Metal, 0.25 }, bands = { rgb(190, 190, 196), rgb(60, 58, 62) } },
	Lapis = { "Лазурит", "Season", metal = { rgb(20, 46, 140), Mat.Marble, 0.24 }, body = { rgb(14, 34, 110), Mat.Marble, 0.22 }, small = { rgb(226, 182, 84), Mat.Metal, 0.25 }, bands = { rgb(70, 130, 255), rgb(236, 196, 96) }, glow = true, live = 0.3 },
	Circuit = { "Микросхема", "Season", metal = { rgb(10, 46, 34), Mat.SmoothPlastic, 0.14 }, body = { rgb(8, 34, 26), Mat.DiamondPlate, 0.1 }, small = { rgb(230, 190, 90), Mat.Metal, 0.25 }, bands = { rgb(60, 255, 140), rgb(230, 190, 90) }, glow = true, live = 1.2 },
	Raven = { "Вороново крыло", "Season", metal = { rgb(16, 18, 28), Mat.Foil, 0.38 }, body = { rgb(10, 12, 18), Mat.Fabric, 0 }, small = { rgb(90, 100, 150), Mat.Metal, 0.25 }, bands = { rgb(70, 90, 200), rgb(140, 70, 200) }, glow = true, live = 0.3 },
	Tsar = { "Царь-пушка", "Season", metal = { rgb(150, 110, 50), Mat.Metal, 0.3 }, body = { rgb(88, 58, 26), Mat.Metal, 0.2 }, small = { rgb(246, 206, 110), Mat.Metal, 0.25 }, bands = { rgb(246, 206, 110), rgb(60, 34, 14) } },
}

local POOL = { Common = {}, Rare = {}, Epic = {}, Legend = {}, Relic = {}, Season = {} }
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
Skins.ByRarity = { Common = {}, Rare = {}, Epic = {}, Legend = {}, Relic = {}, Season = {} }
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
	-- сто лимитированных: четыре ствола на отделку, у ствола не больше четырёх таких обликов
	local names = POOL.Season
	for n = 0, #names * 4 - 1 do
		local gun = Skins.Guns[(n * 7 + n // #Skins.Guns) % #Skins.Guns + 1]
		local skin = gun .. ":" .. names[n % #names + 1]
		for k = 1, #Skins.Guns do -- такой уже есть — берём следующий ствол
			if not table.find(Skins.Of[gun], skin) then
				break
			end
			gun = Skins.Guns[(table.find(Skins.Guns, gun) :: number) % #Skins.Guns + 1]
			skin = gun .. ":" .. names[n % #names + 1]
		end
		table.insert(Skins.Of[gun], skin)
		table.insert(Skins.ByRarity.Season, skin)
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

-- Не купить и не выбить из кейса: только торги
function Skins.rare(skin: string): boolean
	local r = Skins.rarity(skin)
	return r == "Relic" or r == "Season"
end

function Skins.price(skin: string): number
	return Money.price(Skins.Rarity[Skins.rarity(skin)].Price)
end

-- Случай, одинаковый у всех серверов и в меню: зависит только от вещи и номера дня или шага
local function dice(id: string, n: number): Random
	local seed = n % 1000003
	for i = 1, #id do
		seed = (seed * 131 + id:byte(i)) % 2147483647
	end
	return Random.new(seed)
end

-- К какой цене вещь придёт к концу дня: 1 — обычная
local function goal(id: string, day: number): number
	local W = Config.Shop.Swing
	local rng = dice(id, day)
	local x = rng:NextNumber() * 100
	local range = if x < W.Up then W.Dear elseif x < W.Up + W.Down then W.Cheap else nil
	return if range then range[1] + (range[2] - range[1]) * rng:NextNumber() else 1
end

--[[
	Во сколько раз вещь сейчас дороже или дешевле обычного и куда идёт: 1 — вверх, -1 — вниз, 0 — простой.
	Утром цена там, где закончила вчера, к полуночи приходит к сегодняшней цели. Время — номер шага,
	его объявляет сервер. id — облик или форма.
]]
function Skins.swing(id: string): (number, number)
	local W = Config.Shop.Swing
	if Skins.rare(id) then
		return 1, 0 -- у реликвий и лимита цену решают торги
	end
	local step = ReplicatedStorage:GetAttribute("MarketStep") or os.time() // W.Step
	local all = W.Time // W.Step
	local day, k = step // all, (step % all) / all
	local from, to = goal(id, day - 1), goal(id, day)
	if from == 1 and to == 1 then
		return 1, 0
	end
	local noise = 1 + (dice(id, step + 500000):NextNumber() * 2 - 1) * W.Noise * math.sin(k * math.pi)
	local now = math.floor(from * (to / from) ^ k * noise * 100 + 0.5) / 100
	return math.clamp(now, W.Cheap[1], W.Dear[2]), if to > from * 1.03 then 1 elseif to < from / 1.03 then -1 else 0
end

-- Цена в магазине прямо сейчас: обычная с учётом скачка
function Skins.cost(skin: string): number
	return Money.price(Skins.Rarity[Skins.rarity(skin)].Price * Skins.swing(skin))
end

function Skins.outfitCost(o): number
	return Money.price(o.Price * Skins.swing(o.Id))
end

-- За столько игра заберёт облик сразу: редкий — из фонда рынка, остальные — за малую долю
function Skins.scrap(skin: string): number
	return math.floor(Skins.price(skin) * (if Skins.rare(skin) then Config.Shop.Market.Back else Config.Shop.Scrap))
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
