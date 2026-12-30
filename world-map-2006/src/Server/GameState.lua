--!strict
-- Единое состояние партии (раздел 3): только строки, числа, boolean и таблицы,
-- всё можно сохранять (этап 8) и отправлять клиентам. Никаких Instance и
-- функций внутри. Здесь: создание партии, лобби, стартовые страны и шаблон
-- столицы (8.6), нейтральные регионы (8.7), генератор случайностей с
-- сохраняемым зерном (раздел 16 применит его для судьи).

local Config = require("../Shared/Config")
local MapData = require("../Shared/MapData")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState
type RegionState = Types.RegionState
type LobbyEntry = Types.LobbyEntry
type GameSettings = Types.GameSettings

local GameStateModule = {}

local function emptyBuildings(): Types.Buildings
	return {
		farm = 0,
		mine = 0,
		rig = 0,
		factory = 0,
		barracks = 0,
		fortress = 0,
		port = 0,
		airfield = 0,
		hospital = 0,
		school = 0,
	}
end

function GameStateModule.deepCopy(value: any): any
	if type(value) ~= "table" then
		return value
	end
	local copy: { [any]: any } = {}
	for k, v in pairs(value) do
		copy[k] = GameStateModule.deepCopy(v)
	end
	return copy
end

-- Случайность из зерна состояния: сид меняется, партию можно воспроизвести
-- из сохранения.
function GameStateModule.rand(state: GameState): number
	state.rngSeed = (state.rngSeed * 1103515245 + 12345) % 2147483648
	return state.rngSeed / 2147483648
end

local function createNeutralRegions(): { [number]: RegionState }
	local regions: { [number]: RegionState } = {}
	for _, def in ipairs(MapData.Regions) do
		regions[def.id] = {
			owner = 0,
			population = def.population * Config.Economy.NeutralPopulationPerPoint,
			terrain = def.terrain,
			foodStat = def.food,
			metalStat = def.metal,
			oilStat = def.oil,
			template = false,
			justCapturedTurn = 0,
			revolt = false,
			revoltSuppressTurns = 0,
			buildings = emptyBuildings(),
			neutralGarrison = 8 + def.population * 4, -- бойцов пехоты (8.7)
			recruitQueue = {},
		}
	end
	return regions
end

function GameStateModule.create(settings: GameSettings?): GameState
	local merged: GameSettings = {
		mode = Config.Lobby.DefaultSettings.mode,
		botCount = Config.Lobby.DefaultSettings.botCount,
		difficulty = Config.Lobby.DefaultSettings.difficulty,
		turnSeconds = Config.Lobby.DefaultSettings.turnSeconds,
		fogOfWar = Config.Lobby.DefaultSettings.fogOfWar,
	}
	if settings then
		merged.mode = settings.mode
		merged.botCount = settings.botCount
		merged.difficulty = settings.difficulty
		merged.turnSeconds = settings.turnSeconds
		merged.fogOfWar = settings.fogOfWar
	end
	return {
		version = 1,
		phase = "lobby",
		turn = 0,
		rngSeed = 20260101,
		settings = merged,
		lobby = {},
		countries = {},
		regions = createNeutralRegions(),
		armies = {},
		roads = {},
		roadWorks = {},
		relations = {},
		nextCountryId = 1,
		nextArmyId = 1,
		winner = 0,
	}
end

-- Расстояние по графу регионов (соседи из MapGen): BFS, math.huge если пути нет.
function GameStateModule.graphDistance(neighbors: { { number } }, fromId: number, toId: number): number
	if fromId == toId then
		return 0
	end
	local dist: { [number]: number } = { [fromId] = 0 }
	local queue: { number } = { fromId }
	local head = 1
	while head <= #queue do
		local id = queue[head]
		head += 1
		for _, other in ipairs(neighbors[id] or {}) do
			if dist[other] == nil then
				if other == toId then
					return (dist[id] or 0) + 1
				end
				dist[other] = (dist[id] or 0) + 1
				table.insert(queue, other)
			end
		end
	end
	return math.huge
end

-- Карта расстояний сразу от нескольких столиц (для подбора места ботам).
local function distancesFromSet(neighbors: { { number } }, sources: { number }): { [number]: number }
	local dist: { [number]: number } = {}
	local queue: { number } = {}
	for _, id in ipairs(sources) do
		dist[id] = 0
		table.insert(queue, id)
	end
	local head = 1
	while head <= #queue do
		local id = queue[head]
		head += 1
		for _, other in ipairs(neighbors[id] or {}) do
			if dist[other] == nil then
				dist[other] = (dist[id] or 0) + 1
				table.insert(queue, other)
			end
		end
	end
	return dist
end

function GameStateModule.lobbyEntry(state: GameState, userId: number): LobbyEntry?
	return state.lobby[tostring(userId)]
end

function GameStateModule.registerLobbyPlayer(state: GameState, userId: number, name: string): LobbyEntry
	local key = tostring(userId)
	local existing = state.lobby[key]
	if existing then
		existing.name = name
		existing.present = true
		return existing
	end
	local isHost = true
	for _, entry in pairs(state.lobby) do
		if entry.host then
			isHost = false
			break
		end
	end
	local colorIndex = 1
	local usedColors: { [number]: boolean } = {}
	for _, entry in pairs(state.lobby) do
		usedColors[entry.colorIndex] = true
	end
	while usedColors[colorIndex] do
		colorIndex += 1
	end
	if colorIndex > #Config.Countries.Colors then
		colorIndex = 1
	end
	local entry: LobbyEntry = {
		userId = userId,
		name = name,
		colorIndex = colorIndex,
		regionId = 0,
		ready = false,
		host = isHost,
		present = true,
	}
	state.lobby[key] = entry
	return entry
end

function GameStateModule.countryOfUser(state: GameState, userId: number): CountryState?
	for _, country in pairs(state.countries) do
		if country.userId == userId then
			return country
		end
	end
	return nil
end

function GameStateModule.regionsOfCountry(state: GameState, countryId: number): { number }
	local list: { number } = {}
	for regionId, region in pairs(state.regions) do
		if region.owner == countryId then
			table.insert(list, regionId)
		end
	end
	table.sort(list)
	return list
end

-- Можно ли поставить столицу в регион: свободен и (если возможно) не ближе
-- минимума к чужим столицам. Возвращает (можно, причина отказа по-русски).
function GameStateModule.canPlaceCapital(
	state: GameState,
	regionId: number,
	neighbors: { { number } },
	forUserId: number
): (boolean, string)
	if regionId < 1 or regionId > #MapData.Regions or neighbors[regionId] == nil then
		return false, "Такого региона нет."
	end
	for key, entry in pairs(state.lobby) do
		if entry.userId ~= forUserId and entry.regionId == regionId then
			return false, "Этот регион уже выбрал другой игрок."
		end
		local _ = key
	end
	local capitalIds: { number } = {}
	for _, entry in pairs(state.lobby) do
		if entry.userId ~= forUserId and entry.regionId ~= 0 then
			table.insert(capitalIds, entry.regionId)
		end
	end
	for _, country in pairs(state.countries) do
		if country.capitalRegionId ~= 0 and country.capitalRegionId ~= regionId then
			table.insert(capitalIds, country.capitalRegionId)
		end
	end
	if #capitalIds == 0 then
		return true, ""
	end
	local minDist = Config.Lobby.MinCapitalDistance
	local ownDist = GameStateModule.graphDistance(neighbors, regionId, capitalIds[1])
	for i = 2, #capitalIds do
		ownDist = math.min(ownDist, GameStateModule.graphDistance(neighbors, regionId, capitalIds[i]))
	end
	if ownDist >= minDist then
		return true, ""
	end
	-- Запрещаем близкую столицу, только если существует регион с полной дистанцией.
	for _, def in ipairs(MapData.Regions) do
		local taken = false
		for _, cid in ipairs(capitalIds) do
			if cid == def.id then
				taken = true
				break
			end
		end
		if not taken then
			local d = GameStateModule.graphDistance(neighbors, def.id, capitalIds[1])
			for i = 2, #capitalIds do
				d = math.min(d, GameStateModule.graphDistance(neighbors, def.id, capitalIds[i]))
			end
			if d >= minDist then
				return false, "Слишком близко к чужой столице (минимум 3 региона между столицами)."
			end
		end
	end
	return true, ""
end

function GameStateModule.allLobbyReady(state: GameState): boolean
	local anyPresent = false
	for _, entry in pairs(state.lobby) do
		if entry.present then
			anyPresent = true
			if not entry.ready or entry.regionId == 0 then
				return false
			end
		end
	end
	return anyPresent
end

local function freeColorIndex(state: GameState): number
	local used: { [number]: boolean } = {}
	for _, country in pairs(state.countries) do
		used[country.colorIndex] = true
	end
	for i = 1, #Config.Countries.Colors do
		if not used[i] then
			return i
		end
	end
	return 1
end

local function applyCapital(state: GameState, country: CountryState, regionId: number)
	local region = state.regions[regionId]
	local template = Config.Countries.CapitalTemplate
	region.owner = country.id
	region.population = template.population
	region.terrain = template.terrain :: Types.TerrainCode
	region.foodStat = template.foodStat
	region.metalStat = template.metalStat
	region.oilStat = template.oilStat
	region.template = true
	region.justCapturedTurn = 0
	region.revolt = false
	region.revoltSuppressTurns = 0
	region.neutralGarrison = 0
	local buildings = emptyBuildings()
	buildings.farm = 1
	buildings.barracks = 1
	region.buildings = buildings
	country.capitalRegionId = regionId
	-- Стартовая армия: 20 пехоты = 2 отряда из населения столицы (8.6).
	local armyId = state.nextArmyId
	state.nextArmyId += 1
	state.armies[armyId] = {
		id = armyId,
		countryId = country.id,
		regionId = regionId,
		kind = "infantry",
		count = Config.Countries.InitialInfantrySquads,
		path = {},
		progress = 0,
		travel = 0,
		attackTarget = 0,
		attackFrom = 0,
		attackViaSea = false,
	}
end

local function newCountry(
	state: GameState,
	name: string,
	colorIndex: number,
	team: number,
	userId: number,
	botControlled: boolean,
	difficulty: number
): CountryState
	local id = state.nextCountryId
	state.nextCountryId += 1
	local start = Config.Countries.StartingResources
	local country: CountryState = {
		id = id,
		name = name,
		colorIndex = colorIndex,
		team = team,
		userId = userId,
		botControlled = botControlled,
		difficulty = difficulty,
		personality = 1,
		aiGoalRegionId = 0,
		pendingProposal = "",
		pendingAnswer = "",
		proposalOfferedTurn = 0,
		proposalNextTurn = 0,
		proposalLaterUsed = false,
		proposalHistory = {},
		pendingDiploFrom = 0,
		pendingDiploType = "",
		pendingDiploGiveKind = "",
		pendingDiploGiveAmount = 0,
		pendingDiploWantKind = "",
		pendingDiploWantAmount = 0,
		pendingDiploExpiresTurn = 0,
		alive = true,
		capitalRegionId = 0,
		resources = {
			money = start.money,
			food = start.food,
			metal = start.metal,
			oil = start.oil,
		},
		happiness = Config.Countries.StartingHappiness,
		warFatigue = 0,
		tax = "medium",
		ready = false,
		starving = false,
		noOil = false,
		noMoney = false,
		lastIncome = { money = 0, food = 0, metal = 0, oil = 0 },
		lastExpenses = { money = 0, food = 0, metal = 0, oil = 0 },
	}
	state.countries[id] = country
	return country
end

-- Подбор столицы бота: подальше от чужих столиц и побогаче ресурсами;
-- среди лучших по очкам выбор — жребием из зерна партии.
local function pickBotCapital(state: GameState, neighbors: { { number } }): number
	local capitals: { number } = {}
	local taken: { [number]: boolean } = {}
	for _, country in pairs(state.countries) do
		if country.capitalRegionId ~= 0 then
			table.insert(capitals, country.capitalRegionId)
			taken[country.capitalRegionId] = true
		end
	end
	-- В лобби столицы ещё не стали странами: их регионы тоже заняты.
	for _, entry in pairs(state.lobby) do
		if entry.regionId ~= 0 then
			table.insert(capitals, entry.regionId)
			taken[entry.regionId] = true
		end
	end
	local dist = distancesFromSet(neighbors, capitals)
	local minDist = Config.Lobby.MinCapitalDistance
	local function isFar(id: number): boolean
		local d = dist[id]
		return d ~= nil and d >= minDist
	end
	local anyFar = false
	for _, def in ipairs(MapData.Regions) do
		if not taken[def.id] and isFar(def.id) then
			anyFar = true
			break
		end
	end
	local bestScore = -math.huge
	local best: { number } = {}
	for _, def in ipairs(MapData.Regions) do
		if not taken[def.id] and (not anyFar or isFar(def.id)) then
			local d = dist[def.id] or 0
			local score = d * 100 + (def.food + def.metal + def.oil) * 2 + def.population * 3
			if score > bestScore then
				bestScore = score
				best = { def.id }
			elseif score == bestScore then
				table.insert(best, def.id)
			end
		end
	end
	if #best == 0 then
		return 0
	end
	local pick = math.floor(GameStateModule.rand(state) * #best) + 1
	return best[pick]
end

-- Подготовка лобби к старту по кнопке хозяина: присутствующим игрокам
-- без выбранного региона подбирается столица тем же алгоритмом, что
-- и ботам, а готовность выставляется автоматически. Поэтому кнопка
-- «Начать игру» не выглядит сломанной, если карту ещё не кликнули.
function GameStateModule.prepareLobbyForStart(state: GameState, neighbors: { { number } }): boolean
	if state.phase ~= "lobby" then
		return false
	end
	local entries: { LobbyEntry } = {}
	for _, entry in pairs(state.lobby) do
		if entry.present then
			table.insert(entries, entry)
		end
	end
	if #entries == 0 then
		return false
	end
	table.sort(entries, function(a: LobbyEntry, b: LobbyEntry)
		if a.host ~= b.host then
			return a.host
		end
		return a.userId < b.userId
	end)
	for _, entry in ipairs(entries) do
		if entry.regionId == 0 then
			local pick = pickBotCapital(state, neighbors)
			if pick == 0 then
				return false
			end
			entry.regionId = pick
		end
		entry.ready = true
	end
	return true
end

-- Старт матча: страны людей из лобби + боты, столицы-шаблоны, стартовые запасы.
-- Фазу «orders» и номер хода 1 выставит TurnService.beginTurn.
function GameStateModule.startMatch(state: GameState, neighbors: { { number } }): boolean
	if state.phase ~= "lobby" then
		return false
	end
	if not GameStateModule.prepareLobbyForStart(state, neighbors) then
		return false
	end
	local humans: { LobbyEntry } = {}
	for _, entry in pairs(state.lobby) do
		if entry.present then
			table.insert(humans, entry)
		end
	end
	table.sort(humans, function(a: LobbyEntry, b: LobbyEntry)
		if a.host ~= b.host then
			return a.host
		end
		return a.userId < b.userId
	end)
	local coop = state.settings.mode == "coop"
	for _, entry in ipairs(humans) do
		local team = if coop then 1 else state.nextCountryId
		local country = newCountry(state, entry.name, entry.colorIndex, team, entry.userId, false, 0)
		applyCapital(state, country, entry.regionId)
	end
	-- Ботов не может быть больше, чем осталось свободных цветов стран:
	-- в соло входит 19 ботов, при двух людях — 18, при четырёх — 16.
	local botTotal = math.max(
		0,
		math.min(state.settings.botCount, Config.Countries.MaxBots, #Config.Countries.Colors - #humans)
	)
	for botIndex = 1, botTotal do
		local colorIndex = freeColorIndex(state)
		local colorName = Config.Countries.Colors[colorIndex].name
		-- Личность ИИ выдаётся по кругу без жребия (раздел 17): игра
		-- остаётся воспроизводимой из зерна партии.
		local personality = (botIndex - 1) % #Config.AI.Names + 1
		local country = newCountry(
			state,
			"Бот " .. colorName .. " · " .. Config.AI.Names[personality],
			colorIndex,
			state.nextCountryId,
			0,
			true,
			state.settings.difficulty
		)
		country.personality = personality
		local capitalId = pickBotCapital(state, neighbors)
		if capitalId == 0 then
			return false
		end
		applyCapital(state, country, capitalId)
	end
	state.phase = "orders"
	return true
end

-- Вернуть региону обычные значения из MapData (при потере столицы шаблон
-- сбрасывается, раздел 8.6; применит боевой модуль на этапе 4).
function GameStateModule.restoreNormalStats(state: GameState, regionId: number)
	local region = state.regions[regionId]
	local def = MapData.Regions[regionId]
	if region and def then
		region.terrain = def.terrain
		region.foodStat = def.food
		region.metalStat = def.metal
		region.oilStat = def.oil
		region.template = false
	end
end

return GameStateModule
