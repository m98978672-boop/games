--!strict
-- Ход (раздел 11): чистая логика смены фаз. Таймер, пауза хоста и рассылка
-- клиентам живут в серверном Main (там есть task и Remotes); здесь только
-- переходы состояния, которые можно тестировать без Studio.
-- Порядок разрешения (шаги раздела 11; подключены шаги этапов 2–6):
--   1. стройки и дороги, 2. найм войск, 3. движение армий, 4. бои,
--   5. эффекты решений и договоров, 6. отрезанные войска (снабжение),
--   7. экономика, 8. выбывание стран, 9. проверка победы.
-- Договоры и торговля — на этапе 7, события и туман войны — на этапе 8,
-- победа — на этапе 9 (здесь же, в resolveTurn).

local ArmyService = require("./ArmyService")
local BuildingService = require("./BuildingService")
local CombatService = require("./CombatService")
local DiplomacyService = require("./DiplomacyService")
local ProposalService = require("./ProposalService")
local EconomyService = require("./EconomyService")
local EventService = require("./EventService")
local WinService = require("./WinService")
local GameStateModule = require("./GameState")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type MapGraph = Types.MapGraph

local TurnService = {}

local function normalizeGraph(graphOrNeighbors: any): MapGraph
	if type(graphOrNeighbors) == "table" and graphOrNeighbors.neighbors then
		local graph = graphOrNeighbors :: MapGraph
		if graph.landNeighbors == nil then
			graph.landNeighbors = {}
		end
		if graph.seaNeighbors == nil then
			graph.seaNeighbors = {}
		end
		if graph.manualNeighbors == nil then
			graph.manualNeighbors = {}
		end
		if graph.seaTurns == nil then
			graph.seaTurns = {}
		end
		if graph.manualSet == nil then
			graph.manualSet = {}
		end
		return graph
	end
	-- Старый вызов только с соседями (тесты этапа 2): строим минимальный граф.
	return {
		neighbors = graphOrNeighbors,
		landNeighbors = {},
		seaNeighbors = {},
		manualNeighbors = {},
		seaTurns = {},
		manualSet = {},
	}
end

TurnService.graphOf = normalizeGraph

-- Начало фазы приказов: номер хода +1, готовность сброшена;
-- боты и временно отсутствующие игроки готовы автоматически.
function TurnService.beginTurn(state: GameState)
	if state.winner ~= 0 then
		state.phase = "finished" -- матч окончен (этап 9): новые ходы не начинаем
		return
	end
	state.turn += 1
	state.phase = "orders"
	for _, country in pairs(state.countries) do
		country.ready = country.botControlled
	end
end

function TurnService.allReady(state: GameState): boolean
	if state.phase ~= "orders" then
		return false
	end
	local anyAlive = false
	for _, country in pairs(state.countries) do
		if country.alive then
			anyAlive = true
			if not country.ready then
				return false
			end
		end
	end
	return anyAlive
end

-- Разрешение хода по шагам раздела 11 (подключено на этапах 2–3).
function TurnService.resolveTurn(state: GameState, neighborsOrGraph: any): { string }
	state.phase = "resolving"
	local graph = normalizeGraph(neighborsOrGraph)
	local lines: { string } = {}
	local function append(stepLines: { string })
		for _, line in ipairs(stepLines) do
			table.insert(lines, line)
		end
	end

	append(BuildingService.progressAll(state)) -- 1: стройки и дороги (этап 3)
	append(ArmyService.produceRecruits(state)) -- 2: найм войск (этап 3)
	append(ArmyService.advanceArmies(state, graph)) -- 3: движение армий (этап 3)
	append(CombatService.resolveBattles(state, graph)) -- 4: бои и захваты (этап 4)
	append(ProposalService.resolveOutcomes(state)) -- 5: эффекты решений и судьи (этап 6)
	append(DiplomacyService.applyTurnEffects(state)) -- 5: договоры и торговля (этап 7)
	append(EventService.applyTurnEvents(state)) -- 5: случайные события (этап 8)
	append(ArmyService.applyCutOffAttrition(state, graph)) -- 6: отрезанные войска (12)
	append(EconomyService.resolveTurn(state, graph.neighbors)) -- 6: экономика (этап 2)

		append(TurnService.checkEliminationAndVictory(state))
	return lines
end

-- Выбывание стран без регионов + проверка победы. Вынесено отдельно:
-- в реальном времени бои идут по прибытии армий, и проверять выбывание
-- надо сразу после боя, не дожидаясь месячного тика.
function TurnService.checkEliminationAndVictory(state: GameState): { string }
	local lines: { string } = {}
	for _, country in pairs(state.countries) do
		if country.alive and #GameStateModule.regionsOfCountry(state, country.id) == 0 then
			country.alive = false
			table.insert(lines, country.name .. " выбывает: не осталось регионов.")
		end
	end
	-- Проверка победы (этап 9): 60% мира / все соперники выбыли / счёт на ходу 150.
	for _, line in ipairs(WinService.checkVictory(state)) do
		table.insert(lines, line)
	end
	return lines
end

-- Месячный тик реального времени: стройки, найм, эффекты предложений
-- и договоров, события, снабжение, экономика — но БЕЗ движения армий
-- и боёв (они идут непрерывно в Main) и без смены фаз/таймеров.
-- Внутренний state.turn здесь — просто счётчик месяцев для сроков
-- (стройкa 1–3 месяца, договоры, победа на месяце 150).
function TurnService.monthTick(state: GameState, neighborsOrGraph: any): { string }
	local lines: { string } = {}
	if state.winner ~= 0 then
		state.phase = "finished"
		return lines
	end
	local graph = normalizeGraph(neighborsOrGraph)
	local function append(stepLines: { string })
		for _, line in ipairs(stepLines) do
			table.insert(lines, line)
		end
	end
	append(BuildingService.progressAll(state))
	append(ArmyService.produceRecruits(state))
	append(ProposalService.resolveOutcomes(state))
	append(DiplomacyService.applyTurnEffects(state))
	append(EventService.applyTurnEvents(state))
	append(ArmyService.applyCutOffAttrition(state, graph))
	append(EconomyService.resolveTurn(state, graph.neighbors))
	append(TurnService.checkEliminationAndVictory(state))
	state.turn += 1
	return lines
end

return TurnService
