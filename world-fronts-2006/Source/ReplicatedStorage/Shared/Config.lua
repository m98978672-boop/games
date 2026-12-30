--!strict
-- World Fronts: 2006 — Shared/Config.lua
-- Единая точка баланса: ресурсы, типы территорий, здания, юниты, AI, карта.
-- Сервер и клиент читают только этот модуль (через ReplicatedStorage).

local Config = {}

-- ========================= ОБЩЕЕ =========================
Config.GAME_NAME = "World Fronts: 2006"
Config.SCHEMA_VERSION = 1
Config.DEV_MODE = true -- TestCommands только в Studio при true
Config.TIME_SCALE = 1 -- ускоритель тиков (TestCommands: speedtime)
Config.AI_PAUSED = false -- отключение AI (TestCommands: disableai)
Config.TICK_INTERVAL = 5 -- секунд: экономический тик
Config.AI_TICK_INTERVAL = 5
Config.COMBAT_TICK_INTERVAL = 0.5
Config.SAVE_INTERVAL = 60
Config.PROPOSAL_INTERVAL = 90 -- секунд между предложениями на государство
Config.MAX_PLAYERS = 8
Config.AI_NATION_COUNT = 6 -- AI-государств при старте (всего 14 государств на 40 территорий)
Config.WIN_TERRITORY_RATIO = 0.6
Config.WIN_CAPITAL_RATIO = 0.7
Config.WIN_GRACE_TICKS = 6 -- тиков преимущества до победы

-- ========================= РЕСУРСЫ =========================
Config.RESOURCES = { "Gold", "Food", "Materials", "Fuel", "Energy", "Oil", "RareMetals" }
Config.START_RESOURCES = {
	Gold = 1200, Food = 800, Materials = 600, Fuel = 400,
	Energy = 500, Oil = 300, RareMetals = 120,
}
Config.RESOURCE_NAMES = {
	Gold = "Gold", Food = "Food", Materials = "Materials", Fuel = "Fuel",
	Energy = "Energy", Oil = "Oil", RareMetals = "Rare Metals",
}

-- ========================= ТИПЫ ТЕРРИТОРИЙ =========================
-- income: доход за тик по ресурсам; upkeep: содержание за тик (Gold); defense: бонус обороны 0..1
Config.TERRITORY_TYPES = {
	CoastalCity = { display = "Coastal City", income = { Gold = 60, Food = 10, Materials = 5, Fuel = 0, Energy = 10, Oil = 0, RareMetals = 0 }, upkeep = 25, defense = 0.10, icon = "🏙" },
	Industrial = { display = "Industrial Region", income = { Gold = 25, Food = 0, Materials = 30, Fuel = 0, Energy = 25, Oil = 0, RareMetals = 5 }, upkeep = 20, defense = 0.05, icon = "🏭" },
	Farming = { display = "Farming Region", income = { Gold = 15, Food = 55, Materials = 0, Fuel = 0, Energy = 0, Oil = 0, RareMetals = 0 }, upkeep = 8, defense = 0.0, icon = "🌾" },
	OilField = { display = "Oil Field", income = { Gold = 20, Food = 0, Materials = 0, Fuel = 0, Energy = 0, Oil = 45, RareMetals = 0 }, upkeep = 18, defense = 0.0, icon = "🛢" },
	Mining = { display = "Mining Region", income = { Gold = 20, Food = 0, Materials = 15, Fuel = 0, Energy = 0, Oil = 0, RareMetals = 25 }, upkeep = 15, defense = 0.05, icon = "⛏" },
	MountainFortress = { display = "Mountain Fortress", income = { Gold = 8, Food = 5, Materials = 5, Fuel = 0, Energy = 0, Oil = 0, RareMetals = 5 }, upkeep = 12, defense = 0.35, icon = "🏔" },
	Port = { display = "Port", income = { Gold = 45, Food = 10, Materials = 10, Fuel = 10, Energy = 5, Oil = 0, RareMetals = 0 }, upkeep = 20, defense = 0.05, icon = "⚓" },
	Capital = { display = "Capital", income = { Gold = 50, Food = 20, Materials = 15, Fuel = 10, Energy = 20, Oil = 0, RareMetals = 10 }, upkeep = 30, defense = 0.20, icon = "★" },
	Rural = { display = "Rural District", income = { Gold = 18, Food = 25, Materials = 5, Fuel = 0, Energy = 5, Oil = 0, RareMetals = 0 }, upkeep = 6, defense = 0.0, icon = "🏡" },
	SupplyBase = { display = "Supply Base", income = { Gold = 15, Food = 15, Materials = 10, Fuel = 15, Energy = 10, Oil = 0, RareMetals = 0 }, upkeep = 12, defense = 0.10, icon = "📦" },
}

-- ========================= ЗДАНИЯ =========================
-- cost: ресурсы; buildTime: тиков; upkeep: Gold/тик; maxLevel; requires: тип территории (nil = любой)
Config.BUILDINGS = {
	Road = { display = "Road", cost = { Gold = 100, Materials = 40 }, buildTime = 2, upkeep = 2, maxLevel = 3, requires = nil, desc = "+скорость армии, -логистика" },
	Bridge = { display = "Bridge", cost = { Gold = 150, Materials = 60 }, buildTime = 3, upkeep = 3, maxLevel = 1, requires = nil, desc = "проход через водные разрывы" },
	MilitaryBase = { display = "Military Base", cost = { Gold = 250, Materials = 120, Energy = 50 }, buildTime = 4, upkeep = 10, maxLevel = 3, requires = nil, desc = "+лимит армии, +скорость найма" },
	Farm = { display = "Farm", cost = { Gold = 80, Materials = 30 }, buildTime = 2, upkeep = 2, maxLevel = 3, requires = "Farming", desc = "+Food" },
	Mine = { display = "Mine", cost = { Gold = 120, Materials = 20 }, buildTime = 3, upkeep = 4, maxLevel = 3, requires = "Mining", desc = "+Rare Metals, +Materials" },
	Refinery = { display = "Refinery", cost = { Gold = 180, Materials = 80, Energy = 40 }, buildTime = 4, upkeep = 8, maxLevel = 3, requires = "OilField", desc = "Oil → Fuel" },
	PowerPlant = { display = "Power Plant", cost = { Gold = 160, Materials = 70 }, buildTime = 3, upkeep = 6, maxLevel = 3, requires = "Industrial", desc = "+Energy" },
	PortBuilding = { display = "Port Facility", cost = { Gold = 200, Materials = 90 }, buildTime = 4, upkeep = 8, maxLevel = 2, requires = "Port", desc = "+торговый Gold" },
	Fortification = { display = "Fortification", cost = { Gold = 140, Materials = 70 }, buildTime = 3, upkeep = 5, maxLevel = 3, requires = nil, desc = "+оборона" },
	RadarStation = { display = "Radar Station", cost = { Gold = 170, Materials = 60, Energy = 60 }, buildTime = 3, upkeep = 6, maxLevel = 2, requires = nil, desc = "+разведка" },
	TrainingGround = { display = "Training Ground", cost = { Gold = 130, Materials = 50 }, buildTime = 3, upkeep = 5, maxLevel = 2, requires = nil, desc = "+обучение и восстановление" },
}

-- ========================= ЮНИТЫ =========================
-- price/upkeep в Gold; dmg/def — сила; speed — studs/сек; size — размер отряда (кол-во солдат в 1 единице)
Config.UNITS = {
	Infantry = { display = "Infantry", price = 60, upkeep = 4, dmg = 10, def = 10, range = 1, speed = 14, size = 100, fuel = 0, hp = 100 },
	HeavyInfantry = { display = "Heavy Infantry", price = 110, upkeep = 8, dmg = 12, def = 20, range = 1, speed = 9, size = 80, fuel = 0, hp = 140 },
	Scout = { display = "Scout", price = 45, upkeep = 3, dmg = 5, def = 6, range = 2, speed = 22, size = 40, fuel = 2, hp = 60 },
	Artillery = { display = "Artillery", price = 160, upkeep = 12, dmg = 28, def = 6, range = 4, speed = 10, size = 30, fuel = 4, hp = 80 },
	Tank = { display = "Tank", price = 280, upkeep = 22, dmg = 30, def = 24, range = 2, speed = 16, size = 12, fuel = 8, hp = 200 },
	AssaultVehicle = { display = "Assault Vehicle", price = 190, upkeep = 15, dmg = 22, def = 14, range = 2, speed = 20, size = 20, fuel = 6, hp = 130 },
	Transport = { display = "Transport", price = 90, upkeep = 7, dmg = 3, def = 8, range = 1, speed = 18, size = 25, fuel = 5, hp = 90 },
	Engineer = { display = "Engineer", price = 85, upkeep = 6, dmg = 6, def = 8, range = 1, speed = 13, size = 35, fuel = 2, hp = 80 },
	Support = { display = "Support", price = 75, upkeep = 6, dmg = 4, def = 7, range = 2, speed = 13, size = 30, fuel = 2, hp = 75 },
}
Config.UNIT_ORDER = { "Infantry", "HeavyInfantry", "Scout", "Artillery", "Tank", "AssaultVehicle", "Transport", "Engineer", "Support" }

-- ========================= AI =========================
Config.AI_DIFFICULTY = {
	Easy = { think = 8, econ = 0.85, combat = 0.75, allyHelp = 0.3, aggression = 0.35, risk = 0.3, priorityShift = 20 },
	Normal = { think = 5, econ = 1.0, combat = 0.9, allyHelp = 0.5, aggression = 0.55, risk = 0.5, priorityShift = 12 },
	Hard = { think = 3, econ = 1.15, combat = 1.0, allyHelp = 0.7, aggression = 0.7, risk = 0.65, priorityShift = 8 },
	Legendary = { think = 2, econ = 1.3, combat = 1.1, allyHelp = 0.85, aggression = 0.85, risk = 0.8, priorityShift = 5 },
}
Config.DEFAULT_DIFFICULTY = "Normal"

-- ========================= ГОСУДАРСТВА =========================
Config.NATION_NAMES = {
	"Novaya Federatsiya", "Severny Soyuz", "Yuzhnaya Respublika", "Vostochny Korpus",
	"Zapadny Blok", "Tsentralnaya Liga", "Pribaltiyskaya Zvezda", "Kavkazskiy Front",
	"Sibirskiy Soyuz", "Povolzhskaya Respublika", "Ural-Korpus", "Chernozemye",
	"Dalnevostochny Front", "Zelenaya Dolina",
}
Config.NATION_COLORS = {
	Color3.fromRGB(90, 140, 90), Color3.fromRGB(70, 110, 180), Color3.fromRGB(200, 160, 60),
	Color3.fromRGB(180, 80, 70), Color3.fromRGB(120, 90, 170), Color3.fromRGB(80, 170, 170),
	Color3.fromRGB(210, 120, 60), Color3.fromRGB(100, 160, 110), Color3.fromRGB(150, 150, 160),
	Color3.fromRGB(190, 190, 80), Color3.fromRGB(90, 90, 160), Color3.fromRGB(170, 100, 130),
	Color3.fromRGB(60, 150, 130), Color3.fromRGB(200, 200, 200),
}
Config.START_ARMY = { Infantry = 3, HeavyInfantry = 1, Scout = 1, Support = 1 }
Config.START_GARRISON = 2 -- отрядов Infantry на стартовой территории
Config.START_TERRITORIES = 2 -- стартовая площадь: 2 соседние территории

-- ========================= КАРТА (детерминированная) =========================
-- 5 континентов, 10 регионов, 40 территорий. x/z — центр в studs (сетка 40 studs).
-- type — ключ TERRITORY_TYPES. region — 1..10, continent — 1..5.
Config.MAP = {
	-- Континент 1: Север (регионы 1-2)
	{ id = 1, name = "Severgrad", region = 1, continent = 1, type = "Capital", x = -160, z = -160 },
	{ id = 2, name = "Tundra Fields", region = 1, continent = 1, type = "Rural", x = -120, z = -160 },
	{ id = 3, name = "Iron Peaks", region = 1, continent = 1, type = "MountainFortress", x = -160, z = -120 },
	{ id = 4, name = "Frost Harbor", region = 1, continent = 1, type = "Port", x = -120, z = -120 },
	{ id = 5, name = "Oil Sands", region = 2, continent = 1, type = "OilField", x = -80, z = -160 },
	{ id = 6, name = "Pine Districts", region = 2, continent = 1, type = "Rural", x = -80, z = -120 },
	{ id = 7, name = "Steelworks", region = 2, continent = 1, type = "Industrial", x = -40, z = -160 },
	{ id = 8, name = "North Farms", region = 2, continent = 1, type = "Farming", x = -40, z = -120 },
	-- Континент 2: Центр (регионы 3-4)
	{ id = 9, name = "Central Capital", region = 3, continent = 2, type = "Capital", x = -40, z = -40 },
	{ id = 10, name = "Riverside City", region = 3, continent = 2, type = "CoastalCity", x = 0, z = -40 },
	{ id = 11, name = "Grain Belt", region = 3, continent = 2, type = "Farming", x = -40, z = 0 },
	{ id = 12, name = "Coal Basin", region = 3, continent = 2, type = "Mining", x = 0, z = 0 },
	{ id = 13, name = "East Port", region = 4, continent = 2, type = "Port", x = 40, z = -40 },
	{ id = 14, name = "Highlands", region = 4, continent = 2, type = "MountainFortress", x = 40, z = 0 },
	{ id = 15, name = "Factory Zone", region = 4, continent = 2, type = "Industrial", x = 40, z = 40 },
	{ id = 16, name = "Supply Hub", region = 4, continent = 2, type = "SupplyBase", x = 0, z = 40 },
	-- Континент 3: Восток (регионы 5-6)
	{ id = 17, name = "Vostok Capital", region = 5, continent = 3, type = "Capital", x = 120, z = -120 },
	{ id = 18, name = "Jade Coast", region = 5, continent = 3, type = "CoastalCity", x = 160, z = -120 },
	{ id = 19, name = "Rice Terraces", region = 5, continent = 3, type = "Farming", x = 120, z = -80 },
	{ id = 20, name = "Copper Mines", region = 5, continent = 3, type = "Mining", x = 160, z = -80 },
	{ id = 21, name = "Desert Wells", region = 6, continent = 3, type = "OilField", x = 120, z = -40 },
	{ id = 22, name = "Steppe Roads", region = 6, continent = 3, type = "Rural", x = 160, z = -40 },
	{ id = 23, name = "East Arsenal", region = 6, continent = 3, type = "SupplyBase", x = 120, z = 0 },
	{ id = 24, name = "Harbor East", region = 6, continent = 3, type = "Port", x = 160, z = 0 },
	-- Континент 4: Юг (регионы 7-8)
	{ id = 25, name = "Yug Capital", region = 7, continent = 4, type = "Capital", x = -120, z = 80 },
	{ id = 26, name = "Palm Coast", region = 7, continent = 4, type = "CoastalCity", x = -80, z = 80 },
	{ id = 27, name = "Cotton Fields", region = 7, continent = 4, type = "Farming", x = -120, z = 120 },
	{ id = 28, name = "Black Oil", region = 7, continent = 4, type = "OilField", x = -80, z = 120 },
	{ id = 29, name = "South Mines", region = 8, continent = 4, type = "Mining", x = -40, z = 80 },
	{ id = 30, name = "South Port", region = 8, continent = 4, type = "Port", x = -40, z = 120 },
	{ id = 31, name = "Jungle Roads", region = 8, continent = 4, type = "Rural", x = 0, z = 80 },
	{ id = 32, name = "South Arsenal", region = 8, continent = 4, type = "SupplyBase", x = 0, z = 120 },
	-- Континент 5: Запад (регионы 9-10)
	{ id = 33, name = "Zapad Capital", region = 9, continent = 5, type = "Capital", x = -160, z = 40 },
	{ id = 34, name = "West Coast", region = 9, continent = 5, type = "CoastalCity", x = -160, z = 80 },
	{ id = 35, name = "West Mills", region = 9, continent = 5, type = "Industrial", x = -120, z = 40 },
	{ id = 36, name = "West Farms", region = 9, continent = 5, type = "Farming", x = -120, z = 80 },
	{ id = 37, name = "North Depot", region = 10, continent = 5, type = "SupplyBase", x = -160, z = 120 },
	{ id = 38, name = "Cliff Fort", region = 10, continent = 5, type = "MountainFortress", x = -120, z = 120 },
	{ id = 39, name = "West Harbor", region = 10, continent = 5, type = "Port", x = -80, z = 40 },
	{ id = 40, name = "Old Fields", region = 10, continent = 5, type = "Rural", x = -80, z = 80 },
}
Config.TERRITORY_SIZE = Vector3.new(36, 2, 36)
Config.NEIGHBOR_RADIUS = 62 -- studs: соседи по дистанции (детерминированно)
Config.WATER_GAP = 70 -- если расстояние > WATER_GAP нужен Bridge

-- ========================= БОЙ =========================
Config.BATTLE = {
	baseVariance = 0.25, -- ±25% случайность
	siegeDamagePerTick = 8,
	siegeIncomePenalty = 0.5,
	moraleLossPerDefeat = 10,
	expPerVictory = 15,
	roadSpeedBonus = 0.25,
	baseSpeedBonus = 0.15,
}

-- ========================= ПРЕДЛОЖЕНИЯ =========================
Config.PROPOSAL_TTL = 180 -- секунд до истечения

return Config
