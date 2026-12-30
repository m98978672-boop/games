--!strict
-- Все числа баланса игры лежат здесь (раздел 2 ТЗ).
-- Этап 1: карта и камера. Этап 2: страны, лобби, ходы, экономика (разделы 8, 19).

local Config = {}

-- Карта мира (раздел 4): поле 2048x1024 stud, клетки 8x8 stud.
Config.Map = {
	WidthStuds = 2048,
	HeightStuds = 1024,
	CellSize = 8,
	Cols = 256, -- 2048 / 8
	Rows = 128, -- 1024 / 8
	MinCellsPerRegion = 4,
	-- Прямоугольная проекция (раздел 4.1):
	-- x = lon / 180 * 1024, z = -lat / 90 * 512
	MetersPerDegreeLon = 1024 / 180,
	MetersPerDegreeLat = 512 / 90,
	SeaTravelTurns = 2, -- обычный морской переход (раздел 4.3)
}

-- Камера (раздел 5): строго сверху, Scriptable, поле зрения около 10.
Config.Camera = {
	FieldOfView = 10,
	MinHeight = 320, -- минимальная высота камеры над картой (stud)
	MaxHeight = 24000, -- запас большой: «Вся карта» должна влезать даже в узком окне Studio
	PanMargin = 260, -- насколько центр камеры может уйти за край карты
	KeyboardSpeed = 0.9, -- скорость WASD: доля видимой высоты экрана за секунду
}

-- Стиль 2006 (раздел 6): цвета BrickColor.
Config.Style = {
	OceanBrickColor = "Bright blue",
	NeutralLandBrickColor = "Beige",
	RegionBorderBrickColor = "Black",
	CountryBorderBrickColor = "Black",
	RegionBorderThickness = 0.22, -- stud
	CountryBorderThickness = 0.5, -- stud, появится с этапа 2 (страны)
	LandHeight = 1, -- высота деталей суши, stud
	BorderHeight = 1.06,
	OceanHeight = 0.4,
	SeaRouteDotBrickColor = "White",
	SeaRouteDotSize = 2.4,
	SeaRouteDotSpacing = 13, -- stud между точками пунктира
	SelectedLighten = 0.45, -- насколько высветлить выбранный регион
}

-- Страны и стартовый шаблон (разделы 8.6, 19).
Config.Countries = {
	Colors = {
		{ brick = "Bright red", name = "Красный" },
		{ brick = "Bright blue", name = "Синий" },
		{ brick = "Bright yellow", name = "Жёлтый" },
		{ brick = "Bright green", name = "Зелёный" },
		{ brick = "Br. yellowish orange", name = "Оранжевый" },
		{ brick = "Really red", name = "Багровый" },
		{ brick = "Deep blue", name = "Тёмно-синий" },
		{ brick = "Lime green", name = "Лайм" },
		{ brick = "Hot pink", name = "Розовый" },
		{ brick = "Medium stone grey", name = "Серый" },
		{ brick = "Black", name = "Чёрный" },
		{ brick = "White", name = "Белый" },
		-- Дополнительные цвета не из BrickColor: клиент строит их по hue (0..1).
		{ brick = "White", hue = 0.78, name = "Фиолетовый" },
		{ brick = "White", hue = 0.48, name = "Бирюзовый" },
		{ brick = "White", hue = 0.07, name = "Коричневый" },
		{ brick = "White", hue = 0.85, name = "Сиреневый" },
		{ brick = "White", hue = 0.22, name = "Оливковый" },
		{ brick = "White", hue = 0.56, name = "Морской" },
		{ brick = "White", hue = 0.11, name = "Песочный" },
		{ brick = "White", hue = 0.97, name = "Бордовый" },
	},
	MaxHumans = 4, -- до 4 людей (раздел 19)
	MaxBots = 19, -- ботов от 0 до 19; при нескольких людях старт ограничивается свободными цветами
	StartingHappiness = 50, -- в ТЗ не задано: середина шкалы
	StartingResources = { money = 500, food = 200, metal = 120, oil = 60 }, -- 8.6
	CapitalTemplate = {
		terrain = "Р",
		foodStat = 5,
		metalStat = 4,
		oilStat = 3,
		population = 300000, -- 300 тысяч (8.4, 8.6)
	},
	InitialInfantrySquads = 2, -- 20 пехоты = 2 отряда (8.6, раздел 10)
}

-- Лобби (раздел 19). Сложность и туман войны применяются на этапах 5 и 8,
-- значения настроек хранятся и передаются уже сейчас.
Config.Lobby = {
	Modes = {
		{ key = "versus", label = "Друг против друга" },
		{ key = "coop", label = "Вместе против ИИ" },
		{ key = "ffa", label = "Каждый сам за себя" },
	},
	Difficulties = { "Лёгкий", "Средний", "Сильный" },
	DefaultSettings = {
		mode = "versus",
		botCount = 19,
		difficulty = 2,
		turnSeconds = 45,
		fogOfWar = true,
	},
	MinCapitalDistance = 3, -- минимум 3 региона между столицами (8.6)
}

-- Реальное время (игра без ходов): армии идут по карте непрерывно,
-- бои случаются по прибытии в регион. Экономика, стройки и найм
-- продвигаются месячным тиком в фоне (внутренний счётчик turn при этом
-- не виден игроку: ни таймера, ни кнопки «Готово» больше нет).
Config.Realtime = {
	MonthSeconds = 12, -- период месячного тика экономики/строек/найма
	AiStepSeconds = 0.75, -- раз в столько секунд ИИ планирует одну страну бота (реже = меньше нагрузка)
	MoveBroadcastInterval = 0.2, -- раз в столько секунд сервер шлёт позиции идущих армий
	SeaTurnSeconds = 5, -- минимум секунд на единицу «ходов пути» морского плеча
	-- Скорость по карте, stud/с: соседние регионы ~30–80 stud, т.е. пехота
	-- пересекает регион за несколько секунд — движение видно буквально.
	Speeds = {
		infantry = 16,
		tank = 26,
		artillery = 12,
		plane = 90,
		ship = 38,
		aa = 16,
	} :: { [string]: number },
}

-- Ход (разделы 5, 11). Остался только как внутренний месячный счётчик
-- длительностей (стройкa 1–3 «хода» = 1–3 месячных тика).
Config.Turn = {
	DefaultSeconds = 45, -- фаза приказов (11)
	DurationOptions = { 30, 45, 60, 90 },
	MinSeconds = 15,
	MaxSeconds = 120,
}

-- Экономика (раздел 8). Один ход = один месяц.
local TAX_LEVELS: { [string]: { rate: number, happinessPerTurn: number, label: string } } = {
	low = { rate = 0.7, happinessPerTurn = 2, label = "Низкие" },
	medium = { rate = 1.0, happinessPerTurn = 0, label = "Средние" },
	high = { rate = 1.4, happinessPerTurn = -3, label = "Высокие" },
}
Config.Economy = {
	FoodPerRegionPoint = 8,
	FarmFoodBonusPerLevel = 0.4,
	MetalPerRegionPoint = 4,
	MineMetalBonusPerLevel = 0.5,
	OilPerRegionPoint = 3,
	RigOilBonusPerLevel = 0.5,
	MoneyPerThousandPopulation = 0.2, -- деньги = тыс. жителей * 0.2 * налог * (1+0.3*завод)
	FactoryMoneyBonusPerLevel = 0.3,
	SchoolMoneyBonusPerLevel = 0.05, -- школа: +5% к деньгам региона за уровень (9)
	NeutralPopulationPerPoint = 80000, -- нейтральный регион: показатель * 80 тысяч (8.4)
	FoodPerTenThousandPopulation = 1, -- каждые 10 тысяч жителей едят 1 еду (8.3)
	PopulationGrowthPerTurn = 0.005, -- 0.5% при сытости и довольстве > 40 (8.4)
	HospitalGrowthBonusPerLevel = 0.002, -- решение этапа 2: числа в ТЗ нет, см. README
	TaxLevels = TAX_LEVELS,
	HungerHappinessPerTurn = -8, -- нет еды (8.3)
	HungerPopulationLossPerTurn = 0.01, -- население убывает на 1% (8.3)
	RevoltChanceBelow30 = 0.10, -- довольство < 30 (8.5)
	RevoltChanceBelow15 = 0.25, -- довольство < 15 (8.5)
	RevoltSuppressTurns = 2, -- гарнизон держит регион 2 хода (8.5)
	RevoltInfantrySquads = 1, -- гарнизон из 10 пехоты = 1 отряд (8.5, раздел 10)
	MoneyShortageDesertionRate = 0.05, -- нет денег: уходит 5% армии (8.3)
	JustCapturedOrderCoef = 0.5, -- 0.5 в только что захваченном регионе (8.2)
}

-- Содержание армии за ход (раздел 10): деньги/еда/нефть за отряд.
-- Виды войск появятся на этапе 3, таблица полна уже сейчас.
local ARMY_UPKEEP: { [string]: { money: number, food: number, oil: number } } = {
	infantry = { money = 1, food = 2, oil = 0 },
	tank = { money = 5, food = 0, oil = 3 },
	artillery = { money = 4, food = 0, oil = 1 },
	plane = { money = 9, food = 0, oil = 6 },
	ship = { money = 8, food = 0, oil = 4 },
	aa = { money = 3, food = 0, oil = 0 },
}
Config.ArmyUpkeep = ARMY_UPKEEP

-- Снабжение (раздел 12): стоимость пути и коэффициенты по расстоянию.
local ROUGH_TERRAINS: { [string]: boolean } = { ["Г"] = true, ["Д"] = true }
Config.Supply = {
	FullCoef = 1.0, -- стоимость пути до 4
	MidCoef = 0.85, -- от 4 до 8
	LowCoef = 0.7, -- больше 8
	CutOffCoef = 0.4, -- нет пути
	MidMaxCost = 4,
	LowMaxCost = 8,
	RoadCost = 0.5, -- переход по дороге
	NormalCost = 1, -- обычный переход
	RoughCost = 2, -- горы и джунгли без дороги
	RoughTerrains = ROUGH_TERRAINS,
	CutOffAttritionRate = 0.07, -- отрезанная армия теряет 7% за ход (12)
}

-- Строительство (раздел 9): уровни построек и дороги. Цены и сроки —
-- в BuildingData; здесь только общие множители и цена дороги.
Config.Buildings = {
	MaxLevel = 3, -- уровни построек 0..3
	LevelPriceMultipliers = { 1.0, 1.6, 2.5 }, -- цена уровня 1, 2, 3 от базовой (9)
	CaptureDamageChance = 0.4, -- при захвате 40%: постройка теряет 1 уровень (9)
	RoadPrice = { money = 40, metal = 5 }, -- дорога между своими соседними регионами
	RoadTurns = 2, -- ходов на строительство дороги
}

-- Армия (раздел 10): цены, скорости и сроки — в UnitData; здесь общие правила.
Config.Army = {
	MaxRecruitPerOrder = 20, -- не больше отрядов одним приказом найма
}

-- Бой (раздел 13): множители местности к защите, штрафы по видам войск,
-- захват при перевесе 1.5x, 3 раунда обмена ударами.
local TERRAIN_DEFENSE: { [string]: number } = {
	["Р"] = 1.0, -- равнина
	["Л"] = 1.25, -- лес
	["Г"] = 1.5, -- горы
	["П"] = 1.1, -- пустыня
	["Т"] = 1.1, -- тундра
	["Д"] = 1.35, -- джунгли
}
Config.Combat = {
	Rounds = 3, -- раундов обмена ударами (13)
	RoundDamageFactor = 0.35, -- доля силы стороны, наносимая за раунд
	CaptureRatio = 1.5, -- захват, если сила атакующих >= 1.5x защитников (13)
	TerrainDefense = TERRAIN_DEFENSE,
	TankRoughPenalty = 0.6, -- танки в горах и джунглях атакуют вполсилы (13)
	AmphibiousPenalty = 0.7, -- десант по морю (13)
	PlaneVsAA = 0.7, -- самолёты против ПВО в регионе (13)
	FortressDefensePerLevel = 0.15, -- крепость: +15% защиты за уровень (9)
	MoraleMin = 0.3,
	MoraleMax = 1.3,
	StarvingPower = 0.75, -- голод: боевая сила -25% (8.3)
	NoOilPower = 0.6, -- нет топлива: техника бьёт вполсилы (8.3)
	WarFatiguePerBattle = 4, -- усталость от войны за каждый бой страны (13)
	WarFatigueDecay = 1, -- снижение усталости в мирный ход
}

-- Искусственный интеллект (раздел 17): параметры по сложности бота.
-- Личности (1..4) выдаются ботам по кругу в GameState.startMatch:
-- 1 Сбалансированный, 2 Атакующий, 3 Экономист, 4 Стражной.
Config.AI = {
	Names = { "Сбалансированный", "Атакующий", "Экономист", "Стражной" },
	AttackRatio = { 2.0, 1.5, 1.3 }, -- минимальный перевес сил для атаки, по сложности 1..3
	IdleChance = { 0.35, 0.15, 0.0 }, -- шанс пропустить приказы в ходу (лёгкий бот ленивее)
	ArmyMul = { 0.7, 1.0, 1.25 }, -- множитель целевой численности армии по сложности
	BuildReserve = { 100, 50, 0 }, -- запас денег, который бот не тратит на стройки
	MaxBuildsPerTurn = { 2, 3, 4 },
	MaxAttacksPerTurn = { 1, 2, 3 },
	PersonalityAttackMul = { 1.0, 0.85, 1.25, 1.2 }, -- порог атаки по личности (1..4)
	PersonalityArmyMul = { 1.0, 1.25, 0.8, 1.1 },
	BaseArmySquads = 8, -- целевая армия бота: база + за регион (см. ArmySquadsPerRegion)
	ArmySquadsPerRegion = 3,
}

-- Предложения и судья (разделы 15, 16).
Config.Diplomacy = {
	PactDurationTurns = 10, -- мирный договор действует 10 ходов (14)
	OfferExpireTurns = 3, -- дипломатическое предложение висит 3 хода
	BreakCooldownTurns = 5, -- после разрыва договора 5 ходов без новых предложений
	BreakOpinionPenalty = 25, -- разрыв союза/торговли: мнение -25
	BreakPactOpinionPenalty = 15, -- досрочный разрыв мира: мнение -15
	AllianceOpinionBonus = 15, -- принятие союза улучшает отношения сразу
	TradeOpinionBonus = 10,
	RejectOpinionPenalty = 5, -- отказ от предложения слегка портит отношения
	AttackOpinionPenalty = 15, -- захват чужого региона
	ObserverOpinionPenalty = 3, -- прочие страны осуждают захват
	TradeMoneyPerPartnerRegion = 2, -- торговый договор: монеты за регион партнёра в ход
	TradeHappinessPerTurn = 1, -- торговля радует население обеих сторон
	AppreciationDrift = 1, -- мнение медленно возвращается к нулю не используется: мнения держат события
	ResourceValue = { money = 1, food = 1, metal = 2, oil = 3 }, -- условная ценность в обмене
	ExchangeFairBot = { 0.7, 0.85, 1.0 }, -- порог выгодности обмена для бота по сложности
	BotOfferChance = 0.5, -- шанс, что бот в ход сделает дипломатический ход
	AllianceOpinionMin = -20, -- бот примет союз не ниже этого мнения
	TradeOpinionMin = -20,
	PactOpinionMin = -40,
}

Config.Events = {
	ChancePerTurn = 0.6, -- шанс события в ход (этап 8, раздел 18)
	SecondChance = 0.3, -- шанс второго события в тот же ход
}

Config.Save = {
	DataStoreName = "WorldMap2006Save_v1",
	Key = "match",
	Version = 2, -- формат сохранения; поднимать при смене структуры состояния (v2: realtime travel у армий)
}

Config.Victory = {
	RegionShare = 0.6, -- победа при 60% регионов (раздел 19)
	MaxTurn = 150, -- на ходу 150 побеждает лучший по счёту
	ScoreRegion = 15,
	ScoreSquad = 1,
	ScoreMoneyDivisor = 20,
	ScoreHappinessDivisor = 2,
}

Config.Proposal = {
	OfferEveryTurns = 3, -- новое предложение каждые 3 хода (15)
	NoRepeatTurns = 15, -- не повторять предложение стране 15 ходов (15)
	SilenceTurns = 2, -- молчание 2 хода = отказ (15)
	LaterDelayTurns = 3, -- «Отложить» возвращает предложение через 3 хода (15)
	TierBaseChance = { 60, 30, 10 }, -- база успеха по классу риска 1/2/3, проценты (16)
	MinChance = 15, -- успех не ниже 15% (16)
	MaxChance = 97, -- провал не ниже 3% (16)
	ScoreChanceFactor = 0.25, -- балл судьи -> проценты к базе (16)
}

-- Названия местностей (раздел 4.2): Р равнина, Л лес, Г горы,
-- П пустыня, Т тундра, Д джунгли.
Config.TerrainNames = {
	["Р"] = "равнина",
	["Л"] = "лес",
	["Г"] = "горы",
	["П"] = "пустыня",
	["Т"] = "тундра",
	["Д"] = "джунгли",
}

return Config
