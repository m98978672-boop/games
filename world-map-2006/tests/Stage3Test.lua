--!strict
-- Тесты этапа 3: строительство (раздел 9), найм и движение войск
-- (раздел 10), дороги и отрезанные войска (раздел 12), валидатор.
-- Запуск: npm test (см. README).

local Config = require("../src/Shared/Config")
local MapData = require("../src/Shared/MapData")
local MapGen = require("../src/Shared/MapGen")
local ArmyService = require("../src/Server/ArmyService")
local BuildingService = require("../src/Server/BuildingService")
local GameStateModule = require("../src/Server/GameState")
local SupplyService = require("../src/Server/SupplyService")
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

	-- Строительство: цена уровней x1.6/x2.5, одна стройка, максимум 3 (раздел 9).
	local state, host, _ = makeStartedState()
	local cap = host.capitalRegionId
	local moneyBefore = host.resources.money
	local okBuild = BuildingService.startConstruction(state, host.id, cap, "farm")
	check(okBuild, "стройка фермы ур.2 должна начинаться")
	check(host.resources.money == moneyBefore - 96,
		"ферма ур.2: ожидалась цена 96, деньги " .. tostring(host.resources.money))
	local construction = state.regions[cap].construction
	check(construction ~= nil and construction.targetLevel == 2 and construction.turnsLeft == 1,
		"стройка: неверное состояние строительства")
	local okBusy = BuildingService.startConstruction(state, host.id, cap, "mine")
	check(not okBusy, "вторая стройка в регионе до конца первой должна отклоняться")
	BuildingService.progressAll(state)
	check(state.regions[cap].buildings.farm == 2, "ферма должна достроиться до ур.2 за 1 ход")
	check(state.regions[cap].construction == nil, "после завершения стройки поле должно очиститься")
	local moneyBefore2 = host.resources.money
	check(BuildingService.startConstruction(state, host.id, cap, "farm"), "стройка фермы ур.3 должна начинаться")
	check(host.resources.money == moneyBefore2 - 150,
		"ферма ур.3: ожидалась цена 150, деньги " .. tostring(host.resources.money))
	BuildingService.progressAll(state)
	check(state.regions[cap].buildings.farm == 3, "ферма должна достроиться до ур.3")
	local okMax, _reasonMax = BuildingService.canBuild(state, host, cap, "farm")
	check(not okMax, "ферма ур.3 — максимум, дальше строить нельзя")
	host.resources.money = 0
	local okBroke, _reasonBroke, minePrice = BuildingService.canBuild(state, host, cap, "mine")
	check(not okBroke and minePrice == 80, "без денег стройка шахты должна отклоняться с ценой 80")
	host.resources.money = 500
	stat("стройки: цены уровней 96/150, одна стройка на регион, максимум ур.3, нет денег — отказ")

	-- Повреждение при захвате: 40% шанс потерять уровень (раздел 9).
	local capState, capHost, _ = makeStartedState()
	local capRegion = capState.regions[capHost.capitalRegionId]
	capRegion.buildings.factory = 1
	capRegion.buildings.mine = 1
	local totalBefore = capRegion.buildings.farm + capRegion.buildings.factory + capRegion.buildings.mine
		+ capRegion.buildings.barracks
	local noDamage = BuildingService.damageOnCapture(capState, capHost.capitalRegionId, 0.9)
	check(noDamage == nil, "бросок 0.9: повреждений при захвате быть не должно")
	local totalAfterGood = capRegion.buildings.farm + capRegion.buildings.factory + capRegion.buildings.mine
		+ capRegion.buildings.barracks
	check(totalAfterGood == totalBefore, "бросок 0.9: уровни построек изменились")
	local damageLine = BuildingService.damageOnCapture(capState, capHost.capitalRegionId, 0.1)
	local totalAfterHit = capRegion.buildings.farm + capRegion.buildings.factory + capRegion.buildings.mine
		+ capRegion.buildings.barracks
	check(damageLine ~= nil and totalAfterHit == totalBefore - 1,
		"бросок 0.1: одна постройка должна потерять 1 уровень")
	stat("захват: при броске <0.4 постройка теряет уровень, иначе целы")

	-- Дороги: цена, срок 2 хода, ребро снабжения 0.5 (разделы 9, 12).
	local roadState, roadHost, _ = makeStartedState()
	local roadCap = roadHost.capitalRegionId
	local roadNb = landNeighbors[roadCap][1]
	roadState.regions[roadNb].owner = roadHost.id
	roadHost.resources.money = 500
	roadHost.resources.metal = 120
	local roadKey = SupplyService.roadKey(roadCap, roadNb)
	check(BuildingService.startRoad(roadState, roadHost.id, roadCap, roadNb, landNeighbors),
		"стройка дороги между своими соседями должна начинаться")
	check(roadHost.resources.money == 460 and roadHost.resources.metal == 115,
		"дорога: списывается 40 денег и 5 металла")
	check(roadState.roadWorks[roadKey] == Config.Buildings.RoadTurns, "дорога: неверный срок стройки")
	local okSecondRoad = BuildingService.startRoad(roadState, roadHost.id, roadCap, roadNb, landNeighbors)
	check(not okSecondRoad, "вторая дорога по тому же ребру должна отклоняться")
	BuildingService.progressAll(roadState)
	check(roadState.roads[roadKey] ~= true, "дорога не должна быть готова за 1 ход")
	BuildingService.progressAll(roadState)
	check(roadState.roads[roadKey] == true, "дорога должна быть готова за 2 хода")
	check(SupplyService.edgeCost(roadState, roadCap, roadNb) == Config.Supply.RoadCost,
		"ребро с дорогой должно стоить 0.5")
	stat("дороги: 40$ + 5 металла, 2 хода, потом снабжение 0.5 по ребру")

	-- Найм: постройка по виду войск, сроки, ресурсы (раздел 10).
	local hireState, hireHost, hireFriend = makeStartedState()
	local hireCap = hireHost.capitalRegionId
	hireHost.resources.money = 1000
	hireHost.resources.metal = 500
	hireHost.resources.oil = 500
	check(squadsOf(hireState, hireHost.id, hireCap, "infantry") == 2, "старт: в столице 2 отряда пехоты")
	check(ArmyService.startRecruit(hireState, hireHost.id, hireCap, "infantry", 3), "найм пехоты должен проходить")
	check(hireHost.resources.money == 970, "пехота x3: списывается 30 денег")
	ArmyService.produceRecruits(hireState)
	check(squadsOf(hireState, hireHost.id, hireCap, "infantry") == 5,
		"после 1 хода пехота должна быть в столице (2+3)")
	local okTankEarly = ArmyService.startRecruit(hireState, hireHost.id, hireCap, "tank", 1)
	check(not okTankEarly, "танк без завода должен отклоняться")
	hireState.regions[hireCap].buildings.factory = 1
	check(ArmyService.startRecruit(hireState, hireHost.id, hireCap, "tank", 1), "танк с заводом должен наниматься")
	ArmyService.produceRecruits(hireState)
	check(squadsOf(hireState, hireHost.id, hireCap, "tank") == 0, "танк не должен быть готов за 1 ход (срок 2)")
	ArmyService.produceRecruits(hireState)
	check(squadsOf(hireState, hireHost.id, hireCap, "tank") == 1, "танк должен быть готов за 2 хода")
	hireHost.resources.metal = 0
	check(not ArmyService.startRecruit(hireState, hireHost.id, hireCap, "artillery", 1),
		"артиллерия без металла должна отклоняться")
	hireHost.resources.metal = 500
	check(not ArmyService.startRecruit(hireState, hireHost.id, hireFriend.capitalRegionId, "infantry", 1),
		"найм в чужом регионе должен отклоняться")
	stat("найм: пехота 1 ход, танк 2 хода и только с заводом, ресурсы списываются")

	-- Движение по суше: скорость пехоты 1, танка 2 (раздел 10).
	local moveState, moveHost, moveFriend = makeStartedState()
	local moveCap = moveHost.capitalRegionId
	local nb1 = landNeighbors[moveCap][1]
	moveState.regions[nb1].owner = moveHost.id
	local nb2 = 0
	for _, candidate in ipairs(landNeighbors[nb1]) do
		if candidate ~= moveCap then
			nb2 = candidate
			break
		end
	end
	check(nb2 ~= 0, "у соседа столицы должен быть второй регион")
	moveState.regions[nb2].owner = moveHost.id
	insertArmy(moveState, moveHost.id, moveCap, "tank", 1)
	local okMove, moveMessage = ArmyService.issueMove(moveState, graph, moveHost.id, moveCap, nb2)
	check(okMove, "поход на 2 региона по своим землям должен приказываться: " .. moveMessage)
	ArmyService.advanceArmies(moveState, graph)
	check(squadsOf(moveState, moveHost.id, nb2, "tank") == 1, "танк (скорость 2) должен пройти 2 региона за ход")
	check(squadsOf(moveState, moveHost.id, nb1, "infantry") == 2, "пехота (скорость 1) должна быть в первом регионе")
	ArmyService.advanceArmies(moveState, graph)
	check(squadsOf(moveState, moveHost.id, nb2, "infantry") == 2, "пехота должна дойти до цели за 2 хода")
	local okForeignMove = ArmyService.canMove(moveState, graph, moveHost.id, moveCap, moveFriend.capitalRegionId)
	check(not okForeignMove, "поход в чужой регион на этапе 3 должен отклоняться")
	stat("движение по суше: танк 2 региона/ход, пехота 1 регион/ход, чужие земли закрыты")

	-- Движение по морю: Калифорния — Центральная Япония, 3 хода пути (4.3).
	local seaState, seaHost, _seaFriend = makeStartedState()
	local california = regionIdByName("Калифорния")
	local japan = regionIdByName("Центральная Япония")
	seaState.regions[japan].owner = seaHost.id
	local shipId = insertArmy(seaState, seaHost.id, california, "ship", 1)
	local okSea = ArmyService.issueMove(seaState, graph, seaHost.id, california, japan)
	check(okSea, "морской поход Калифорния — Центральная Япония должен приказываться")
	ArmyService.advanceArmies(seaState, graph)
	local ship = seaState.armies[shipId]
	check(ship ~= nil and ship.regionId == california and #ship.path == 1 and ship.progress == 2,
		"корабль (скорость 2) после 1 хода: в пути, накоплено 2 из 3")
	ArmyService.advanceArmies(seaState, graph)
	ship = seaState.armies[shipId]
	check(ship ~= nil and ship.regionId == japan and #ship.path == 0,
		"корабль должен прибыть за 2 хода при пути в 3")
	local seaOnlyState, seaOnlyHost, _ = makeStartedState()
	local inland = landNeighbors[seaOnlyHost.capitalRegionId][1]
	seaOnlyState.regions[inland].owner = seaOnlyHost.id
	insertArmy(seaOnlyState, seaOnlyHost.id, seaOnlyHost.capitalRegionId, "ship", 1)
	local okShipInland, _reasonShip = ArmyService.canMove(
		seaOnlyState, graph, seaOnlyHost.id, seaOnlyHost.capitalRegionId, inland)
	-- В столице может не быть сухопутного пути для корабля, но наземной
	-- пехоты там достаточно для canMove=true; проверяем именно маршрут корабля.
	local shipDef = require("../src/Shared/UnitData").def("ship")
	local shipPath = ArmyService.findPath(
		graph, seaOnlyState, seaOnlyHost.id, shipDef, seaOnlyHost.capitalRegionId, inland)
	check(shipPath == nil or not okShipInland, "корабль не должен иметь сухопутного маршрута внутрь материка")
	stat("движение по морю: путь в 3 хода корабль проходит за 2 хода при скорости 2")

	-- Отрезанные войска: нет пути снабжения — минус 7% за ход (12, 23).
	local cutState, cutHost, cutFriend = makeStartedState()
	local farRegion = cutFriend.capitalRegionId
	cutState.regions[farRegion].owner = cutHost.id
	insertArmy(cutState, cutHost.id, farRegion, "infantry", 100)
	ArmyService.applyCutOffAttrition(cutState, graph)
	check(squadsOf(cutState, cutHost.id, farRegion, "infantry") == 93,
		"отрезанная армия: ожидалось 100 -> 93, получено " .. tostring(squadsOf(cutState, cutHost.id, farRegion, "infantry")))
	check(squadsOf(cutState, cutHost.id, cutHost.capitalRegionId, "infantry") == 2,
		"армия в столице не должна терять от отрезанности")
	stat("снабжение: отрезанная армия 100 -> 93 за ход (-7%)")

	-- Валидатор новых приказов (раздел 3).
	local valState, valHost, valFriend = makeStartedState()
	local valCap = valHost.capitalRegionId
	local valNb = landNeighbors[valCap][1]
	valState.regions[valNb].owner = valHost.id
	local function accept(action: any): boolean
		local ok = Validator.validate(valState, 101, action, graph)
		return ok
	end
	check(accept({ type = "build", regionId = valCap, building = "mine" }), "валидатор: своя стройка проходит")
	check(not accept({ type = "build", regionId = valFriend.capitalRegionId, building = "mine" }),
		"валидатор: стройка в чужом регионе отклоняется")
	check(not accept({ type = "build", regionId = valCap, building = "castle" }),
		"валидатор: неизвестная постройка отклоняется")
	check(not accept({ type = "recruit", regionId = valCap, unit = "tank", count = 1 }),
		"валидатор: танк без завода отклоняется")
	check(not accept({ type = "recruit", regionId = valCap, unit = "infantry", count = 0 }),
		"валидатор: ноль отрядов отклоняется")
	check(not accept({ type = "recruit", regionId = valCap, unit = "infantry", count = 1.5 }),
		"валидатор: дробное число отрядов отклоняется")
	check(not accept({ type = "recruit", regionId = valCap, unit = "infantry", count = 99 }),
		"валидатор: больше максимума за приказ отклоняется")
	check(accept({ type = "recruit", regionId = valCap, unit = "infantry", count = 2 }),
		"валидатор: пехота при казарме проходит")
	check(not accept({ type = "recruit", regionId = valCap, unit = "ship", count = 1 }),
		"валидатор: корабль без порта отклоняется")
	check(accept({ type = "move", fromRegionId = valCap, targetRegionId = valNb }),
		"валидатор: поход в свой соседний регион проходит")
	check(not accept({ type = "move", fromRegionId = valCap, targetRegionId = valFriend.capitalRegionId }),
		"валидатор: поход в чужой регион отклоняется")
	check(not accept({ type = "move", fromRegionId = valFriend.capitalRegionId, targetRegionId = valCap }),
		"валидатор: приказ чужими войсками отклоняется")
	check(accept({ type = "buildRoad", regionId = valCap, neighborId = valNb }),
		"валидатор: дорога между своими соседями проходит")
	check(not accept({ type = "buildRoad", regionId = valCap, neighborId = valFriend.capitalRegionId }),
		"валидатор: дорога в чужой регион отклоняется")
	stat("валидатор: стройка/найм/поход/дорожные приказы проверяются по правам и ресурсам")

	-- Полный ход через TurnService: стройка + найм + движение за один ход.
	local turnState, turnHost, _ = makeStartedState()
	local turnCap = turnHost.capitalRegionId
	local turnNb = landNeighbors[turnCap][1]
	turnState.regions[turnNb].owner = turnHost.id
	turnHost.resources.money = 2000
	turnHost.resources.metal = 500
	turnHost.resources.oil = 500
	check(BuildingService.startConstruction(turnState, turnHost.id, turnCap, "mine"), "ход: стройка шахты начата")
	check(ArmyService.startRecruit(turnState, turnHost.id, turnCap, "infantry", 2), "ход: найм начат")
	local okTurnMove = ArmyService.issueMove(turnState, graph, turnHost.id, turnCap, turnNb)
	check(okTurnMove, "ход: поход приказан")
	TurnService.resolveTurn(turnState, graph)
	local turnConstruction = turnState.regions[turnCap].construction
	check(turnConstruction ~= nil and turnConstruction.turnsLeft == 1, "ход: шахта ещё строится (остался 1 ход)")
	check(turnState.regions[turnCap].buildings.mine == 0, "ход: шахта ещё не построена")
	check(squadsOf(turnState, turnHost.id, turnNb, "infantry") == 2, "ход: стартовая пехота ушла в соседний регион")
	check(squadsOf(turnState, turnHost.id, turnCap, "infantry") == 2, "ход: новобранцы остались в столице")
	TurnService.resolveTurn(turnState, graph)
	check(turnState.regions[turnCap].buildings.mine == 1, "ход: шахта достроена на второй ход")
	stat("TurnService: стройка, найм и движение происходят в одном разрешении хода")

	return failures, stats
end

return { run = run }
