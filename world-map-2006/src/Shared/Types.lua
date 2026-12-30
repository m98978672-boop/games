--!strict
-- Общие типы данных (разделы 3 и 4). Только типы, без логики.

export type TerrainCode = "Р" | "Л" | "Г" | "П" | "Т" | "Д"

-- Описание региона из MapData (раздел 4.2).
export type RegionDef = {
	id: number, -- порядковый номер (присваивается в MapData по порядку строк)
	name: string,
	lon: number, -- долгота центра региона, градусы
	lat: number, -- широта центра региона, градусы
	terrain: TerrainCode,
	food: number, -- показатель еды 0..5
	metal: number, -- показатель металла 0..5
	oil: number, -- показатель нефти 0..5
	population: number, -- показатель населения 1..5
	landmass: string, -- массив суши (материк/остров) для назначения клеток
}

-- Многоугольник суши из Continents (раздел 4.1), точки в (долгота, широта).
export type LonLat = { lon: number, lat: number }

export type PolygonDef = {
	name: string,
	landmass: string, -- какому массиву суши принадлежит многоугольник
	points: { LonLat },
	minLon: number,
	maxLon: number,
	minLat: number,
	maxLat: number,
}

-- Морской путь или ручная сухопутная связь (раздел 4.3).
export type LinkDef = {
	a: string, -- название региона
	b: string, -- название региона
	turns: number?, -- сколько ходов занимает путь (для морских путей)
}

-- Сгенерированная карта (MapGen).
export type CellRect = {
	regionId: number,
	col: number, -- левый верхний столбец клетки
	row: number, -- левый верхний ряд клетки
	width: number, -- ширина в клетках
	height: number, -- высота в клетках
}

export type BorderSegment = {
	x: number, -- центр отрезка в stud (мировые координаты)
	z: number,
	length: number, -- длина отрезка в stud
	horizontal: boolean, -- true: отрезок идёт вдоль X
	countryBorder: boolean, -- true: граница стран (толстая), иначе граница регионов
	ownerA: number?, -- id страны с одной стороны (0 нейтрал, -1 океан); для союзных границ
	ownerB: number?, -- id страны с другой стороны
}

export type GeneratedMap = {
	cols: number,
	rows: number,
	cells: { number }, -- [row*cols+col+1] = id региона или 0 (вода); см. MapGen.cellIndex
	regionCells: { { number } }, -- [regionId] = список индексов клеток
	regionCentroids: { { x: number, z: number } }, -- [regionId] центр масс клеток, stud
	rects: { CellRect },
	borders: { BorderSegment },
	neighbors: { { number } }, -- [regionId] = список id соседей (суша + море + ручные связи)
	landNeighbors: { { number } }, -- только соседи по клеткам суши
	seaLinks: { LinkDef },
	manualLinks: { LinkDef },
}

-- ===== Состояние партии (раздел 3): только строки, числа, boolean и таблицы =====

export type Resources = {
	money: number,
	food: number,
	metal: number,
	oil: number,
}

export type Buildings = {
	farm: number,
	mine: number,
	rig: number,
	factory: number,
	barracks: number,
	fortress: number,
	port: number,
	airfield: number,
	hospital: number,
	school: number,
}

-- Идущее строительство в регионе (этап 3, раздел 9): одна стройка на регион.
export type ConstructionState = {
	building: string, -- ключ постройки из BuildingData
	targetLevel: number, -- до какого уровня строим
	turnsLeft: number, -- сколько ходов осталось
}

-- Задание найма войск (этап 3, раздел 10): партия отрядов одного вида.
export type RecruitJob = {
	kind: string, -- ключ вида войск из UnitData
	count: number, -- отрядов
	turnsLeft: number, -- сколько ходов до готовности
}

-- Граф регионов для серверной логики (собирается ArmyService.buildGraph
-- из результата MapGen.generate). Отдельные списки соседей нужны, чтобы
-- сухопутные войска, корабли и самолёты ходили разными путями.
export type MapGraph = {
	neighbors: { { number } }, -- все соседи (суша + море + ручные связи)
	landNeighbors: { { number } }, -- соседи по суше (по клеткам)
	seaNeighbors: { { number } }, -- соседи по морским путям
	manualNeighbors: { { number } }, -- ручные сухопутные связи (раздел 4.3)
	seaTurns: { [string]: number }, -- ключ "minId-maxId" -> ходов в пути по морю
	manualSet: { [string]: boolean }, -- ключ "minId-maxId" -> ручная связь
}

-- Динамическое состояние региона (статику см. RegionDef в MapData).
export type RegionState = {
	owner: number, -- id страны или 0 = нейтральный
	population: number,
	terrain: TerrainCode, -- может отличаться от MapData у временной столицы (шаблон 8.6)
	foodStat: number,
	metalStat: number,
	oilStat: number,
	template: boolean, -- действуют ли шаблонные стартовые значения столицы
	justCapturedTurn: number, -- ход захвата (0 = не захватывался); коэффициент порядка 0.5 на ход после
	revolt: boolean,
	revoltSuppressTurns: number, -- сколько ходов гарнизон уже держит восстание
	buildings: Buildings,
	neutralGarrison: number, -- бойцов пехоты у нейтралов: 8 + показатель*4 (8.7)
	construction: ConstructionState?, -- идёт ли стройка сейчас (этап 3)
	recruitQueue: { RecruitJob }, -- задания найма войск в регионе (этап 3)
}

export type ArmyState = {
	id: number,
	countryId: number,
	regionId: number,
	kind: string, -- infantry | tank | artillery | plane | ship | aa (раздел 10)
	count: number, -- отрядов; 1 отряд пехоты = 10 бойцов
	path: { number }, -- оставшиеся регионы маршрута (пусто = стоит на месте)
	progress: number, -- очки хода, накопленные на текущее плечо пути (этап 3)
	travel: number, -- realtime: доля 0..1 пройденного текущего плеча между regionId и path[1]
	attackTarget: number, -- регион атаки по окончании маршрута (0 = обычный поход, этап 4)
	attackFrom: number, -- откуда начали атаку (куда отступать при неудаче)
	attackViaSea: boolean, -- последнее плечо — морское (десант x0.7, раздел 13)
}

export type CountryState = {
	id: number,
	name: string,
	colorIndex: number, -- индекс в Config.Countries.Colors
	team: number, -- команда для победы (раздел 19); у одиночек = свой id
	userId: number, -- 0 у ботов; у людей — UserId владельца (возврат после ухода, 19)
	botControlled: boolean, -- ведёт ли страну бот/временная замена (ИИ — этап 5)
	difficulty: number, -- 1 легко, 2 средне, 3 сильно (применится на этапе 5)
	personality: number, -- личность ИИ 1..4 из Config.AI.Names; у людей не используется
	aiGoalRegionId: number, -- цель ИИ на несколько ходов вперёд (0 = нет, этап 6)
	pendingProposal: string, -- id висящего предложения или "" (этап 6, раздел 15)
	pendingAnswer: string, -- ответ игрока/бота: "" | yes | no | later
	proposalOfferedTurn: number, -- ход вручения (молчание 2 хода = отказ)
	proposalNextTurn: number, -- ход, когда предложение можно вручить снова (после Later)
	proposalLaterUsed: boolean, -- «Отложить» уже использовали для этого предложения
	proposalHistory: { [string]: number }, -- proposalId -> ход последнего предложения
	-- Входящее дипломатическое предложение (этап 7, раздел 14); ""/0 = нет.
	pendingDiploFrom: number, -- страна-автор предложения
	pendingDiploType: string, -- "" | alliance | pact | trade | exchange
	pendingDiploGiveKind: string, -- что отдаёт автор (для exchange)
	pendingDiploGiveAmount: number,
	pendingDiploWantKind: string, -- что просит автор взамен
	pendingDiploWantAmount: number,
	pendingDiploExpiresTurn: number, -- ход, когда предложение сгорает
	alive: boolean,
	capitalRegionId: number,
	resources: Resources,
	happiness: number, -- 0..100
	warFatigue: number, -- 0..100
	tax: string, -- ключ Config.Economy.TaxLevels
	ready: boolean,
	starving: boolean, -- голод в этом ходу (8.3): боевая сила -25% проверим в бою (этап 4)
	noOil: boolean, -- нет нефти (8.3)
	noMoney: boolean, -- нет денег (8.3)
	lastIncome: Resources, -- производство прошлого хода (прозрачность 8.8)
	lastExpenses: Resources, -- потребности прошлого хода
}

export type LobbyEntry = {
	userId: number,
	name: string,
	colorIndex: number,
	regionId: number, -- 0 = ещё не выбран
	ready: boolean,
	host: boolean,
	present: boolean, -- сейчас на сервере
}

export type GameSettings = {
	mode: string, -- versus | coop | ffa
	botCount: number,
	difficulty: number,
	turnSeconds: number,
	fogOfWar: boolean,
}

-- Дипломатические отношения пары стран (этап 7, раздел 14).
export type RelationState = {
	opinion: number, -- -100..100, общее мнение пары друг о друге
	alliance: boolean, -- союз: нельзя атаковать, можно ходить по союзной земле
	nonAggressionUntil: number, -- мирный договор действует до этого хода (0 = нет)
	tradePact: boolean, -- торговый договор: доход каждый ход
	cooldownUntil: number, -- после разрыва новые предложения запрещены до этого хода
}

export type GameState = {
	version: number,
	phase: string, -- lobby | orders (после старта игра идёт в реальном времени) | finished
	turn: number,
	rngSeed: number,
	settings: GameSettings,
	lobby: { [string]: LobbyEntry }, -- ключ: tostring(userId)
	countries: { [number]: CountryState },
	regions: { [number]: RegionState },
	armies: { [number]: ArmyState },
	roads: { [string]: boolean }, -- ключ "minId-maxId" -> дорога построена (этап 3)
	roadWorks: { [string]: number }, -- ключ "minId-maxId" -> ходов до конца стройки дороги
	relations: { [string]: RelationState }, -- ключ "minId-maxId" -> отношения пары стран (этап 7)
	nextCountryId: number,
	nextArmyId: number,
	winner: number, -- 0 = ещё нет (проверка победы — этап 9)
}

local Types = {}
return Types
