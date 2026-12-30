--!strict
-- Тесты этапа 4: бой и захват регионов (раздел 13), прогноз, валидатор.
-- Запуск: npm test (см. README).

local MapData = require("../src/Shared/MapData")
local MapGen = require("../src/Shared/MapGen")
local ArmyService = require("../src/Server/ArmyService")
local CombatService = require("../src/Server/CombatService")
local GameStateModule = require("../src/Server/GameState")
local TurnService = require("../src/Server/TurnService")
local Validator = require("../src/Server/Validator")
local Types = require("../src/Shared/Types")

type GameState = Types.GameState

local generated = MapGen.generate(nil, nil)
local neighbors = generated.neighbors
local landNeighbors = generated.landNeighbors
local graph = ArmyService.buildGraph(generated)

local function regionIdByName(name: string): number
	local def = MapData.RegionByName[name]
	assert(def ~= nil, "нет региона " .. name)
	return def.id
end

local function makeStartedState(): (GameState, Types.CountryState, Types.CountryState)
	local state = GameStateModule.create(nil)
	local host = GameStateModule.registerLobbyPlayer(state, 101, "Хост")
	host.regionId = regionIdByName("Калифорния")
	host.ready = true
	local friend = GameStateModule.registerLobbyPlayer(state, 102, "Друг")
	friend.regionId = regionIdByName("Центральная Россия")
	friend.ready = true
	state.settings.botCount = 2
	assert(GameStateModule.startMatch(state, neighbors), "startMatch не удался")
	local hostCountry = GameStateModule.countryOfUser(state, 101)
	local friendCountry = GameStateModule.countryOfUser(state, 102)
	if hostCountry == nil or friendCountry == nil then
		error("страны людей не созданы")
	end
	return state, hostCountry, friendCountry
end

local function insertArmy(state: GameState, countryId: number, regionId: number, kind: string, count: number): number
	local armyId = state.nextArmyId
	state.nextArmyId += 1
	state.armies[armyId] = {
		id = armyId,
		countryId = countryId,
		regionId = regionId,
		kind = kind,
		count = count,
		path = {},
		progress = 0,
		travel = 0,
		attackTarget = 0,
		attackFrom = 0,
		attackViaSea = false,
	}
	return armyId
end

local function squadsOf(state: GameState, countryId: number, regionId: number, kind: string): number
	local total = 0
	for _, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == regionId and army.kind == kind then
			total += army.count
		end
	end
	return total
end

-- Первый нейтральный регион по шаблонным признакам ТЗ (для тестов боя).
local function findNeutral(terrain: string, population: number, state: GameState): number
	for _, def in ipairs(MapData.Regions) do
		if def.terrain == terrain and def.population == population
			and state.regions[def.id].owner == 0 and #landNeighbors[def.id] > 0 then
			return def.id
		end
	end
	error("подходящий нейтральный регион не найден")
end

local function buildingsTotal(state: GameState, regionId: number): number
	local region = state.regions[regionId]
	return region.buildings.farm + region.buildings.mine + region.buildings.rig
		+ region.buildings.factory + region.buildings.barracks + region.buildings.fortress
		+ region.buildings.port + region.buildings.airfield + region.buildings.hospital
		+ region.buildings.school
end

local function run(): ({ string }, { string })
	local failures: { string } = {}
	local stats: { string } = {}
	local function check(condition: boolean, message: string)
		if not condition then
			table.insert(failures, message)
		end
	end
	local function stat(message: string)
		table.insert(stats, message)
	end

	-- Захват столицы сильным отрядом: владелец, шаблон сброшен, столица
	-- врага потеряна, страна без регионов выбывает, здания целы почти все.
	local state, host, friend = makeStartedState()
	local friendCap = friend.capitalRegionId
	local staging = landNeighbors[friendCap][1]
	state.regions[staging].owner = host.id
	insertArmy(state, host.id, staging, "infantry", 20)
	host.resources.money = 5000
	host.resources.food = 5000
	TurnService.beginTurn(state)
	local okStrong, reasonStrong = ArmyService.issueAttack(state, graph, host.id, staging, friendCap)
	check(okStrong, "приказ атаки на соседнюю столицу должен проходить: " .. reasonStrong)
	local buildingsBefore = buildingsTotal(state, friendCap)
	TurnService.resolveTurn(state, graph)
	local captured = state.regions[friendCap]
	check(captured.owner == host.id, "сильный отряд должен захватить столицу врага")
	check(captured.justCapturedTurn == state.turn, "регион помечен захваченным в этом ходу")
	check(not captured.template, "шаблон столицы сброшен после захвата (раздел 8.6)")
	check(captured.foodStat == MapData.Regions[friendCap].food,
		"статы региона возвращены к обычным значениям карты")
	check(friend.capitalRegionId == 0, "страна без регионов теряет столицу (перенос некуда)")
	check(not friend.alive, "страна без единого региона выбывает")
	check(buildingsTotal(state, friendCap) >= buildingsBefore - 1,
		"при захвате здания теряют не больше 1 уровня суммарно")
	check(squadsOf(state, host.id, friendCap, "infantry") >= 10, "захватчики остаются в захваченном регионе")
	check(host.warFatigue >= 3, "усталость от войны выросла после боя (4 за бой минус 1 мирный ход)")
	stat("захват столицы: владелец сменился, шаблон сброшен, враг выбыл, здания почти целы")

	-- Слабая атака на крепкий нейтрал отбита: регион остаётся нейтральным.
	local weakState, weakHost, _ = makeStartedState()
	local weakTarget = findNeutral("Р", 5, weakState)
	local weakStaging = landNeighbors[weakTarget][1]
	weakState.regions[weakStaging].owner = weakHost.id
	local weakArmyId = insertArmy(weakState, weakHost.id, weakStaging, "infantry", 1)
	local okWeak = ArmyService.issueAttack(weakState, graph, weakHost.id, weakStaging, weakTarget)
	check(okWeak, "приказ слабой атаки должен приниматься")
	ArmyService.advanceArmies(weakState, graph)
	CombatService.resolveBattles(weakState, graph)
	check(weakState.regions[weakTarget].owner == 0, "слабый отряд не должен захватить крепкий нейтрал")
	check(weakState.regions[weakTarget].neutralGarrison >= 20,
		"нейтральный гарнизон после отбитой атаки почти цел")
	local weakArmy = weakState.armies[weakArmyId]
	check(weakArmy == nil or weakArmy.count == 0 or (weakArmy.attackTarget or 0) == 0,
		"после боя у атакующих нет активного приказа атаки")
	stat("отбитая атака: крепкий нейтрал устоял, гарнизон почти цел")

	-- Равные силы: захвата нет (перевес < 1.5x), выжившие отступают домой.
	local retreatState, retreatHost, retreatFriend = makeStartedState()
	local retreatTarget = retreatFriend.capitalRegionId
	local retreatStaging = landNeighbors[retreatTarget][1]
	retreatState.regions[retreatStaging].owner = retreatHost.id
	insertArmy(retreatState, retreatHost.id, retreatStaging, "infantry", 20)
	insertArmy(retreatState, retreatFriend.id, retreatTarget, "infantry", 18)
	local okEqual = ArmyService.issueAttack(retreatState, graph, retreatHost.id, retreatStaging, retreatTarget)
	check(okEqual, "приказ равной атаки должен приниматься")
	ArmyService.advanceArmies(retreatState, graph)
	CombatService.resolveBattles(retreatState, graph)
	check(retreatState.regions[retreatTarget].owner == retreatFriend.id,
		"равные силы не дают перевеса 1.5x — захвата быть не должно")
	local survivorsAtTarget = squadsOf(retreatState, retreatHost.id, retreatTarget, "infantry")
	ArmyService.advanceArmies(retreatState, graph)
	local backHome = squadsOf(retreatState, retreatHost.id, retreatStaging, "infantry")
	check(backHome >= 1, "выжившие атакующие отступили в свой регион")
	check(survivorsAtTarget == 0 or backHome >= 1, "отступающие не остаются в чужом регионе после хода")
	check(squadsOf(retreatState, retreatFriend.id, retreatTarget, "infantry") < 20,
		"защитники понесли потери в равном бою")
	stat("равный бой: захвата нет, выжившие отступили домой, защитники потеряли людей")

	-- Пустой нейтральный регион: вход без боя.
	local emptyState, emptyHost, _ = makeStartedState()
	local emptyTarget = findNeutral("Р", 1, emptyState)
	local emptyStaging = landNeighbors[emptyTarget][1]
	emptyState.regions[emptyStaging].owner = emptyHost.id
	emptyState.regions[emptyTarget].neutralGarrison = 0
	insertArmy(emptyState, emptyHost.id, emptyStaging, "infantry", 1)
	local okEmpty = ArmyService.issueAttack(emptyState, graph, emptyHost.id, emptyStaging, emptyTarget)
	check(okEmpty, "атака пустого региона должна приказываться")
	ArmyService.advanceArmies(emptyState, graph)
	CombatService.resolveBattles(emptyState, graph)
	check(emptyState.regions[emptyTarget].owner == emptyHost.id, "пустой регион занимается без боя")
	stat("пустой регион: захват без боя")

	-- Реальное время: армия буквально идёт по плечу маршрута (доля travel),
	-- бой случается по прибытии; месячный тик не трогает фазу и не двигает армии.
	local rtState, rtHost, _rtFriend = makeStartedState()
	local rtTarget = findNeutral("Р", 1, rtState)
	local rtStaging = landNeighbors[rtTarget][1]
	rtState.regions[rtStaging].owner = rtHost.id
	rtState.regions[rtTarget].neutralGarrison = 0
	local rtArmyId = insertArmy(rtState, rtHost.id, rtStaging, "infantry", 5)
	local okRt = ArmyService.issueAttack(rtState, graph, rtHost.id, rtStaging, rtTarget)
	check(okRt, "realtime: приказ атаки должен приниматься")
	local rtArmy = rtState.armies[rtArmyId]
	if rtArmy == nil then
		error("realtime: армия не найдена после приказа")
	end
	local _rtLines1, rtMoving1, rtArrived1 = ArmyService.advanceRealtime(rtState, graph, generated.regionCentroids, 0.05)
	check(rtMoving1 and not rtArrived1, "realtime: малый шаг — армия в пути, боя ещё нет")
	check(rtArmy.regionId == rtStaging and (rtArmy.travel or 0) > 0 and rtArmy.travel < 1,
		"realtime: travel показывает долю пройденного плеча")
	local _rtLines2, _rtMoving2, rtArrived2 = ArmyService.advanceRealtime(rtState, graph, generated.regionCentroids, 120)
	check(rtArrived2, "realtime: большое dt доводит армию до цели атаки")
	CombatService.resolveBattles(rtState, graph)
	check(rtState.regions[rtTarget].owner == rtHost.id, "realtime: по прибытии пустой нейтрал захвачен")
	local rtTurnBefore = rtState.turn
	TurnService.monthTick(rtState, graph)
	check(rtState.turn == rtTurnBefore + 1 and rtState.phase == "orders",
		"monthTick: месяц прибавился, фаза осталась игровой (без резолюции хода)")
	stat("реальное время: армия идёт по плечу (travel), бой по прибытии, monthTick без фаз")

	-- Формулы сил: мораль, местность, танки в горах, десант (раздел 13).
	local powState, powHost, _ = makeStartedState()
	powHost.happiness = 100
	powHost.warFatigue = 0
	powHost.starving = false
	powHost.noOil = false
	check(math.abs(CombatService.moraleOf(powHost) - 1.2) < 0.001,
		"мораль: довольство 100 -> 0.7+0.5 = 1.2")
	powHost.happiness = 0
	powHost.warFatigue = 100
	check(math.abs(CombatService.moraleOf(powHost) - 0.45) < 0.001,
		"мораль: довольство 0 и усталость 100 -> 0.7-0.25 = 0.45")
	powHost.happiness = 50
	powHost.warFatigue = 0
	local plainRegion = powHost.capitalRegionId -- шаблонная равнина
	local mountainRegion = findNeutral("Г", 3, powState)
	local tankStack = { kind = "tank", count = 10, armyId = 0, viaSea = false }
	local tankPlain = CombatService.attackPower(powState, { tankStack }, plainRegion, powHost.id, false)
	local tankMountain = CombatService.attackPower(powState, { tankStack }, mountainRegion, powHost.id, false)
	check(math.abs(tankPlain - 10 * 30 * 0.95) < 0.01, "танки на равнине: 10x30xмораль0.95")
	check(math.abs(tankMountain / tankPlain - 0.6) < 0.01, "танки в горах атакуют x0.6")
	local shipStack = { kind = "ship", count = 10, armyId = 0, viaSea = true }
	local shipSea = CombatService.attackPower(powState, { shipStack }, plainRegion, powHost.id, false)
	local shipStackLand = { kind = "ship", count = 10, armyId = 0, viaSea = false }
	local shipLand = CombatService.attackPower(powState, { shipStackLand }, plainRegion, powHost.id, false)
	check(math.abs(shipSea / shipLand - 0.7) < 0.01, "десант по морю бьёт x0.7")
	local infStack = { kind = "infantry", count = 10, armyId = 0, viaSea = false }
	local defPlain = CombatService.defensePower(powState, { infStack }, plainRegion, 0)
	local defMountain = CombatService.defensePower(powState, { infStack }, mountainRegion, 0)
	check(math.abs(defMountain / defPlain - 1.5) < 0.01, "горы дают защите x1.5")
	stat("формулы сил: мораль 1.2/0.45, танки в горах x0.6, десант x0.7, горы защите x1.5")

	-- Прогноз боя: сильная армия видит уверенную победу, слабая — риск.
	local fcState, fcHost, fcFriend = makeStartedState()
	local fcStaging = landNeighbors[fcFriend.capitalRegionId][1]
	fcState.regions[fcStaging].owner = fcHost.id
	insertArmy(fcState, fcHost.id, fcStaging, "infantry", 20)
	local strongText = CombatService.forecastText(fcState, fcHost.id, fcStaging, fcFriend.capitalRegionId)
	check(string.find(strongText, "уверенная победа", 1, true) ~= nil,
		"прогноз сильной атаки должен обещать уверенную победу: " .. strongText)
	check(string.find(strongText, "Пехота", 1, true) ~= nil, "прогноз называет защитников")
	local weakNeutral = findNeutral("Р", 5, fcState)
	local weakStaging2 = landNeighbors[weakNeutral][1]
	fcState.regions[weakStaging2].owner = fcHost.id
	insertArmy(fcState, fcHost.id, weakStaging2, "infantry", 1)
	local weakText = CombatService.forecastText(fcState, fcHost.id, weakStaging2, weakNeutral)
	check(string.find(weakText, "рискованная атака", 1, true) ~= nil,
		"прогноз слабой атаки должен предупреждать о риске: " .. weakText)
	stat("прогноз: сильная атака — уверенная победа, слабая — рискованная")

	-- Валидатор атаки и прогноза (раздел 3).
	local valState, valHost, valFriend = makeStartedState()
	local valCap = valHost.capitalRegionId
	local valNb = landNeighbors[valCap][1]
	valState.regions[valNb].owner = valHost.id
	local function accept(action: any): boolean
		local ok = Validator.validate(valState, 101, action, graph)
		return ok
	end
	check(not accept({ type = "attack", fromRegionId = valCap, targetRegionId = valNb }),
		"валидатор: атака своего региона отклоняется (это обычный поход)")
	check(not accept({ type = "attack", fromRegionId = valFriend.capitalRegionId, targetRegionId = valCap }),
		"валидатор: атака чужими войсками отклоняется")
	check(not accept({ type = "forecast", fromRegionId = valCap, targetRegionId = valNb }),
		"валидатор: прогноз по своему региону отклоняется")
	local valStaging = landNeighbors[valFriend.capitalRegionId][1]
	valState.regions[valStaging].owner = valHost.id
	check(not accept({ type = "attack", fromRegionId = valStaging, targetRegionId = valFriend.capitalRegionId }),
		"валидатор: атака без войск в регионе отклоняется")
	insertArmy(valState, valHost.id, valStaging, "infantry", 3)
	check(accept({ type = "attack", fromRegionId = valStaging, targetRegionId = valFriend.capitalRegionId }),
		"валидатор: атака соседа с войсками проходит")
	check(accept({ type = "forecast", fromRegionId = valStaging, targetRegionId = valFriend.capitalRegionId }),
		"валидатор: прогноз атаки проходит")
	check(not accept({ type = "attack", fromRegionId = valCap, targetRegionId = valFriend.capitalRegionId }),
		"валидатор: дальняя атака без пути по своим землям отклоняется")
	stat("валидатор: атака и прогноз проверяются по правам, войскам и маршруту")

	return failures, stats
end

return { run = run }
