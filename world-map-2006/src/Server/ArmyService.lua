--!strict
-- Армия (разделы 10 и 12): найм отрядов в своих регионах (нужна постройка
-- по виду войск, срок 1–2 хода), походы по суше по своим землям, по морю
-- по морским путям и по воздуху для самолётов, потеря отрезанных войск.
-- Боевые действия (атака чужих регионов) — этап 4; до него войска ходят
-- только по своим регионам. Каждая запись армии — отряды одного вида;
-- приказ «в поход» двигает все армии региона, каждая своим маршрутом
-- и со своей скоростью.

local Config = require("../Shared/Config")
local MapData = require("../Shared/MapData")
local UnitData = require("../Shared/UnitData")
local BuildingData = require("../Shared/BuildingData")
local BuildingService = require("./BuildingService")
local DiplomacyService = require("./DiplomacyService")
local SupplyService = require("./SupplyService")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState
type MapGraph = Types.MapGraph
type UnitDef = UnitData.UnitDef

local ArmyService = {}

-- Граф из сгенерированной карты: списки соседей по видам путей и цены
-- морских переходов по ключу ребра "minId-maxId".
function ArmyService.buildGraph(map: Types.GeneratedMap): MapGraph
	local count = #MapData.Regions
	local seaNeighbors: { { number } } = {}
	local manualNeighbors: { { number } } = {}
	local seaTurns: { [string]: number } = {}
	local manualSet: { [string]: boolean } = {}
	for id = 1, count do
		seaNeighbors[id] = {}
		manualNeighbors[id] = {}
	end
	local function addEdge(list: { { number } }, a: number, b: number)
		table.insert(list[a], b)
		table.insert(list[b], a)
	end
	for _, link in ipairs(map.seaLinks) do
		local ra = MapData.RegionByName[link.a]
		local rb = MapData.RegionByName[link.b]
		if ra and rb then
			addEdge(seaNeighbors, ra.id, rb.id)
			local turns = link.turns
			if turns == nil then
				turns = Config.Map.SeaTravelTurns
			end
			seaTurns[SupplyService.roadKey(ra.id, rb.id)] = turns
		end
	end
	for _, link in ipairs(map.manualLinks) do
		local ra = MapData.RegionByName[link.a]
		local rb = MapData.RegionByName[link.b]
		if ra and rb then
			addEdge(manualNeighbors, ra.id, rb.id)
			manualSet[SupplyService.roadKey(ra.id, rb.id)] = true
		end
	end
	return {
		neighbors = map.neighbors,
		landNeighbors = map.landNeighbors,
		seaNeighbors = seaNeighbors,
		manualNeighbors = manualNeighbors,
		seaTurns = seaTurns,
		manualSet = manualSet,
	}
end

local function countryName(state: GameState, countryId: number): string
	local country = state.countries[countryId]
	if country then
		return country.name
	end
	return "?"
end

local function regionName(regionId: number): string
	local def = MapData.Regions[regionId]
	if def then
		return def.name
	end
	return "?"
end

function ArmyService.priceOf(def: UnitDef, count: number): (number, number, number)
	return def.priceMoney * count, def.priceMetal * count, def.priceOil * count
end

-- Проверка найма. Возвращает (можно, причина отказа по-русски).
function ArmyService.canRecruit(
	state: GameState,
	country: CountryState,
	regionId: number,
	kind: string,
	count: number
): (boolean, string)
	local region = state.regions[regionId]
	if not region then
		return false, "Такого региона нет."
	end
	if region.owner ~= country.id then
		return false, "Нанимать войска можно только в своём регионе."
	end
	local def = UnitData.ByKind[kind]
	if not def then
		return false, "Такого вида войск нет."
	end
	if BuildingService.levelOf(region, def.requires) < 1 then
		return false, "Для найма нужна постройка: " .. BuildingData.name(def.requires) .. "."
	end
	local money, metal, oil = ArmyService.priceOf(def, count)
	if country.resources.money < money or country.resources.metal < metal or country.resources.oil < oil then
		return false, "Не хватает ресурсов на найм."
	end
	return true, ""
end

-- Начать найм: ресурсы списываются сразу, отряды появятся через срок (1–2 хода).
function ArmyService.startRecruit(
	state: GameState,
	countryId: number,
	regionId: number,
	kind: string,
	count: number
): (boolean, string)
	local country = state.countries[countryId]
	if not country then
		return false, "Страны нет."
	end
	local ok, reason = ArmyService.canRecruit(state, country, regionId, kind, count)
	if not ok then
		return false, reason
	end
	local def = UnitData.def(kind)
	local money, metal, oil = ArmyService.priceOf(def, count)
	country.resources.money -= money
	country.resources.metal -= metal
	country.resources.oil -= oil
	local region = state.regions[regionId]
	table.insert(region.recruitQueue, {
		kind = kind,
		count = count,
		turnsLeft = def.productionTurns,
	})
	return true, ""
end

-- Добавить отряды в регион: сливаем с неподвижной армией того же вида,
-- иначе создаём новую запись.
local function addUnits(state: GameState, countryId: number, regionId: number, kind: string, count: number)
	for _, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == regionId and army.kind == kind and #army.path == 0 then
			army.count += count
			return
		end
	end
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
end

-- Публичный помощник для эффектов предложений (этап 6): отряды без
-- очереди найма и без оплаты — поступление уже решено судьёй.
function ArmyService.grantUnits(state: GameState, countryId: number, regionId: number, kind: string, count: number)
	addUnits(state, countryId, regionId, kind, count)
end

-- Шаг найма для всех регионов (разрешение хода).
function ArmyService.produceRecruits(state: GameState): { string }
	local lines: { string } = {}
	local regionIds: { number } = {}
	for regionId in pairs(state.regions) do
		table.insert(regionIds, regionId)
	end
	table.sort(regionIds)
	for _, regionId in ipairs(regionIds) do
		local region = state.regions[regionId]
		if #region.recruitQueue > 0 then
			local remaining: { Types.RecruitJob } = {}
			for _, job in ipairs(region.recruitQueue) do
				job.turnsLeft -= 1
				if job.turnsLeft <= 0 then
					if region.owner ~= 0 then
						addUnits(state, region.owner, regionId, job.kind, job.count)
						table.insert(lines, string.format(
							"%s: готово отрядов — %s x%d в регионе «%s».",
							countryName(state, region.owner),
							UnitData.name(job.kind),
							job.count,
							regionName(regionId)
						))
					end
				else
					table.insert(remaining, job)
				end
			end
			region.recruitQueue = remaining
		end
	end
	return lines
end

-- Соседи для маршрута вида войск: суша — только свои регионы (этап 3),
-- море — любой промежуточный регион, воздух — любые соседи.
local function routeNeighbors(
	graph: MapGraph,
	state: GameState,
	countryId: number,
	def: UnitDef,
	regionId: number
): { number }
	if def.air then
		return graph.neighbors[regionId] or {}
	end
	if def.seaOnly then
		return graph.seaNeighbors[regionId] or {}
	end
	local result: { number } = {}
	local function addOwned(list: { number })
		for _, other in ipairs(list) do
			local region = state.regions[other]
			-- Свои земли и союзные: проход союзников разрешён договором (14).
			if region and (region.owner == countryId
				or DiplomacyService.isAllied(state, countryId, region.owner)) then
				table.insert(result, other)
			end
		end
	end
	addOwned(graph.landNeighbors[regionId] or {})
	addOwned(graph.manualNeighbors[regionId] or {})
	return result
end

-- Цена плеча пути: суша 1, море — ходы морского пути, воздух 1.
local function legCost(graph: MapGraph, def: UnitDef, fromId: number, toId: number): number
	if def.seaOnly then
		local turns = graph.seaTurns[SupplyService.roadKey(fromId, toId)]
		if turns then
			return turns
		end
		return Config.Map.SeaTravelTurns
	end
	return 1
end

-- Маршрут BFS от fromId к toId для вида войск; nil, если пути нет.
-- Результат не включает fromId, включает toId.
function ArmyService.findPath(
	graph: MapGraph,
	state: GameState,
	countryId: number,
	def: UnitDef,
	fromId: number,
	toId: number
): { number }?
	if fromId == toId then
		return {}
	end
	local parent: { [number]: number } = {}
	local visited: { [number]: boolean } = { [fromId] = true }
	local queue: { number } = { fromId }
	local head = 1
	while head <= #queue do
		local id = queue[head]
		head += 1
		for _, other in ipairs(routeNeighbors(graph, state, countryId, def, id)) do
			if not visited[other] then
				visited[other] = true
				parent[other] = id
				if other == toId then
					local path: { number } = {}
					local cursor = toId
					while cursor ~= fromId do
						table.insert(path, 1, cursor)
						cursor = parent[cursor]
					end
					return path
				end
				table.insert(queue, other)
			end
		end
	end
	return nil
end

-- Можно ли двинуть войска из региона в регион (для существующей армии).
function ArmyService.canMove(
	state: GameState,
	graph: MapGraph,
	countryId: number,
	fromId: number,
	toId: number
): (boolean, string)
	if fromId == toId then
		return false, "Войска уже в этом регионе."
	end
	local from = state.regions[fromId]
	local to = state.regions[toId]
	if not from or not to then
		return false, "Такого региона нет."
	end
	if from.owner ~= countryId then
		return false, "Войска этого региона вам не принадлежат."
	end
	if to.owner ~= countryId and not DiplomacyService.isAllied(state, countryId, to.owner) then
		return false, "Войска ходят только по своим и союзным регионам; чужие земли — через атаку."
	end
	local hasArmy = false
	local hasPath = false
	for _, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == fromId and army.count > 0 then
			hasArmy = true
			local def = UnitData.def(army.kind)
			if ArmyService.findPath(graph, state, countryId, def, fromId, toId) ~= nil then
				hasPath = true
			end
		end
	end
	if not hasArmy then
		return false, "В регионе нет ваших войск."
	end
	if not hasPath then
		return false, "Нет пути для войск в этот регион."
	end
	return true, ""
end

-- Приказ «в поход»: каждой армии региона ставится маршрут по её виду войск.
-- Армии без пути (например, кораблю вглубь суши) остаются на месте.
function ArmyService.issueMove(
	state: GameState,
	graph: MapGraph,
	countryId: number,
	fromId: number,
	toId: number
): (boolean, string)
	local ok, reason = ArmyService.canMove(state, graph, countryId, fromId, toId)
	if not ok then
		return false, reason
	end
	local moved = 0
	for _, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == fromId and army.count > 0 then
			local def = UnitData.def(army.kind)
			local path = ArmyService.findPath(graph, state, countryId, def, army.regionId, toId)
			if path then
				-- Уже идёт именно сюда (в realtime ИИ перепланирует часто):
				-- не сбрасываем маршрут и пройденный путь.
				local alreadyGoing = #army.path > 0
					and (army.path[#army.path] == toId or (army.attackTarget or 0) == toId)
				if not alreadyGoing then
					army.path = path
					army.progress = 0
					army.travel = 0
					army.attackTarget = 0
					army.attackFrom = 0
					army.attackViaSea = false
					moved += 1
				end
			end
		end
	end
	if moved == 0 then
		-- Все подходящие армии уже в пути именно сюда: это не ошибка,
		-- но и нового приказа не было.
		for _, army in pairs(state.armies) do
			if army.countryId == countryId and army.count > 0 and #army.path > 0
				and (army.path[#army.path] == toId or (army.attackTarget or 0) == toId) then
				return true, string.format("Войска уже идут в «%s».", regionName(toId))
			end
		end
		return false, "Нет пути для войск в этот регион."
	end
	return true, string.format(
		"Приказано идти в «%s»: двинулось групп войск — %d.",
		regionName(toId),
		moved
	)
end

-- Соседи для маршрута атаки: промежуточные регионы — как в обычном
-- походе (суша только по своим), но в цель можно зайти с любого
-- примыкающего по правилам вида войск региона.
local function attackNeighbors(
	graph: MapGraph,
	state: GameState,
	countryId: number,
	def: UnitDef,
	regionId: number,
	targetId: number
): { number }
	if def.air then
		return graph.neighbors[regionId] or {}
	end
	if def.seaOnly then
		return graph.seaNeighbors[regionId] or {}
	end
	local result: { number } = {}
	local function addOwned(list: { number })
		for _, other in ipairs(list) do
			local region = state.regions[other]
			if region and (region.owner == countryId
				or DiplomacyService.isAllied(state, countryId, region.owner)) then
				table.insert(result, other)
			end
		end
	end
	addOwned(graph.landNeighbors[regionId] or {})
	addOwned(graph.manualNeighbors[regionId] or {})
	-- Промежуточные союзные земли проходимы (союз, раздел 14) — см. routeNeighbors.
	-- Последнее плечо: в цель можно из любого региона, связанного
	-- сухопутной или ручной связью.
	for _, other in ipairs(graph.landNeighbors[regionId] or {}) do
		if other == targetId then
			table.insert(result, other)
		end
	end
	for _, other in ipairs(graph.manualNeighbors[regionId] or {}) do
		if other == targetId then
			table.insert(result, other)
		end
	end
	return result
end

-- Маршрут атаки BFS: все промежуточные регионы свои (для суши),
-- последний регион — цель любого владельца. nil, если пути нет.
function ArmyService.findAttackPath(
	graph: MapGraph,
	state: GameState,
	countryId: number,
	def: UnitDef,
	fromId: number,
	toId: number
): { number }?
	if fromId == toId then
		return {}
	end
	local parent: { [number]: number } = {}
	local visited: { [number]: boolean } = { [fromId] = true }
	local queue: { number } = { fromId }
	local head = 1
	while head <= #queue do
		local id = queue[head]
		head += 1
		for _, other in ipairs(attackNeighbors(graph, state, countryId, def, id, toId)) do
			if not visited[other] then
				visited[other] = true
				parent[other] = id
				if other == toId then
					local path: { number } = {}
					local cursor = toId
					while cursor ~= fromId do
						table.insert(path, 1, cursor)
						cursor = parent[cursor]
					end
					return path
				end
				table.insert(queue, other)
			end
		end
	end
	return nil
end

-- Можно ли атаковать регион существующими войсками (для валидатора и UI).
function ArmyService.canAttack(
	state: GameState,
	graph: MapGraph,
	countryId: number,
	fromId: number,
	toId: number
): (boolean, string)
	if fromId == toId then
		return false, "Войска уже в этом регионе."
	end
	local from = state.regions[fromId]
	local to = state.regions[toId]
	if not from or not to then
		return false, "Такого региона нет."
	end
	if from.owner ~= countryId then
		return false, "Атаковать могут только войска из вашего региона."
	end
	if to.owner == countryId then
		return false, "Это свой регион: для него обычный поход, не атака."
	end
	local allowed, _blockReason = DiplomacyService.canAttackCountry(state, countryId, to.owner)
	if not allowed then
		-- Союзника не атакуют; в союзный регион войска идут обычным походом.
		return false, _blockReason
	end
	local hasArmy = false
	local hasPath = false
	for _, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == fromId and army.count > 0 then
			hasArmy = true
			local def = UnitData.def(army.kind)
			if ArmyService.findAttackPath(graph, state, countryId, def, fromId, toId) ~= nil then
				hasPath = true
			end
		end
	end
	if not hasArmy then
		return false, "В регионе нет ваших войск."
	end
	if not hasPath then
		return false, "Нет пути для атаки в этот регион."
	end
	return true, ""
end

-- Приказ атаки: каждой армии региона ставится маршрут к цели; бой
-- произойдёт в разрешении хода, когда армия дойдёт (этап 4, CombatService).
function ArmyService.issueAttack(
	state: GameState,
	graph: MapGraph,
	countryId: number,
	fromId: number,
	toId: number
): (boolean, string)
	local ok, reason = ArmyService.canAttack(state, graph, countryId, fromId, toId)
	if not ok then
		return false, reason
	end
	local moved = 0
	for _, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == fromId and army.count > 0 then
			local def = UnitData.def(army.kind)
			local path = ArmyService.findAttackPath(graph, state, countryId, def, army.regionId, toId)
			if path and #path > 0 and (army.attackTarget or 0) ~= toId then
				army.path = path
				army.progress = 0
				army.travel = 0
				army.attackTarget = toId
				army.attackFrom = fromId
				-- Корабль идёт по морю до цели — десант (раздел 13).
				army.attackViaSea = def.seaOnly
				moved += 1
			end
		end
	end
	if moved == 0 then
		for _, army in pairs(state.armies) do
			if army.countryId == countryId and army.count > 0 and (army.attackTarget or 0) == toId then
				return true, string.format("Войска уже атакуют «%s».", regionName(toId))
			end
		end
		return false, "Нет пути для атаки в этот регион."
	end
	return true, string.format(
		"Приказано атаковать «%s»: двинулось групп войск — %d.",
		regionName(toId),
		moved
	)
end

-- Движение всех армий с маршрутами на один ход: скорость вида войск —
-- очки пути; плечо оплачивается, когда очков хватает.
function ArmyService.advanceArmies(state: GameState, graph: MapGraph): { string }
	local lines: { string } = {}
	local ids: { number } = {}
	for id in pairs(state.armies) do
		table.insert(ids, id)
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local army = state.armies[id]
		if army and #army.path > 0 then
			local def = UnitData.def(army.kind)
			local points = army.progress + def.speed
			while #army.path > 0 do
				local nextId = army.path[1]
				local cost = legCost(graph, def, army.regionId, nextId)
				if points < cost then
					break
				end
				points -= cost
				army.regionId = nextId
				army.travel = 0
				table.remove(army.path, 1)
			end
			if #army.path == 0 then
				army.progress = 0
				table.insert(lines, string.format(
					"%s: отряды (%s) прибыли в регион «%s».",
					countryName(state, army.countryId),
					UnitData.name(army.kind),
					regionName(army.regionId)
				))
			else
				army.progress = points
			end
		end
	end
	-- Сливаем неподвижные армии одного вида в одном регионе.
	ArmyService.mergeStationaryArmies(state)
	return lines
end

-- Реальное время: непрерывное движение армий по маршруту. Армия идёт
-- от центра текущего региона к центру следующего (path[1]) со скоростью
-- вида войск (Config.Realtime.Speeds, stud/с); пройденная доля плеча —
-- army.travel (её клиент рисует маркер ровно между центрами). Морское
-- плечо не быстрее legCost*SeaTurnSeconds секунд. По прибытии в цель
-- атаки battle не здесь: CombatService.resolveBattles подберёт армию
-- с attackTarget == regionId (путь пуст) в том же тике сервера.
-- Возвращает (строки прибытий, двигалась ли хоть одна армия, прибыла ли
-- хоть одна армия в цель атаки).
function ArmyService.advanceRealtime(
	state: GameState,
	graph: MapGraph,
	centroids: { { x: number, z: number } },
	dt: number
): ({ string }, boolean, boolean)
	local lines: { string } = {}
	local anyMoving = false
	local arrivedAttack = false
	if dt <= 0 then
		return lines, false, false
	end
	local ids: { number } = {}
	for id in pairs(state.armies) do
		table.insert(ids, id)
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local army = state.armies[id]
		if army and #army.path > 0 and army.count > 0 then
			local def = UnitData.def(army.kind)
			local speed = Config.Realtime.Speeds[army.kind] or (def.speed * 14)
			local remaining = dt
			while #army.path > 0 and remaining > 0 do
				local nextId = army.path[1]
				local from = centroids[army.regionId]
				local to = centroids[nextId]
				if not from or not to then
					break
				end
				local dist = math.sqrt((to.x - from.x) ^ 2 + (to.z - from.z) ^ 2)
				if dist < 1 then
					dist = 1
				end
				local legSeconds = dist / speed
				if def.seaOnly then
					local minSeconds = legCost(graph, def, army.regionId, nextId) * Config.Realtime.SeaTurnSeconds
					if legSeconds < minSeconds then
						legSeconds = minSeconds
					end
				end
				local travel = (army.travel or 0) + remaining / legSeconds
				if travel >= 1 then
					remaining = (travel - 1) * legSeconds
					army.regionId = nextId
					army.travel = 0
					army.progress = 0
					table.remove(army.path, 1)
					anyMoving = true
					if #army.path == 0 then
						if (army.attackTarget or 0) == army.regionId and army.attackTarget ~= 0 then
							arrivedAttack = true
						end
						table.insert(lines, string.format(
							"%s: отряды (%s) прибыли в регион «%s».",
							countryName(state, army.countryId),
							UnitData.name(army.kind),
							regionName(army.regionId)
						))
					end
				else
					army.travel = travel
					anyMoving = true
					remaining = 0
				end
			end
		end
	end
	ArmyService.mergeStationaryArmies(state)
	return lines, anyMoving, arrivedAttack
end

-- Объединение неподвижных армий вида в регионе (меньший id выживает).
function ArmyService.mergeStationaryArmies(state: GameState)
	local byKey: { [string]: number } = {}
	local toRemove: { number } = {}
	local ids: { number } = {}
	for id in pairs(state.armies) do
		table.insert(ids, id)
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local army = state.armies[id]
		if army and #army.path == 0 then
			local key = tostring(army.countryId) .. "|" .. tostring(army.regionId) .. "|" .. army.kind
			local survivorId = byKey[key]
			if survivorId then
				local survivor = state.armies[survivorId]
				if survivor then
					survivor.count += army.count
				end
				table.insert(toRemove, id)
			else
				byKey[key] = id
			end
		end
	end
	for _, id in ipairs(toRemove) do
		state.armies[id] = nil
	end
	ArmyService.removeEmptyArmies(state)
end

function ArmyService.removeEmptyArmies(state: GameState)
	local toRemove: { number } = {}
	for id, army in pairs(state.armies) do
		if army.count <= 0 then
			table.insert(toRemove, id)
		end
	end
	for _, id in ipairs(toRemove) do
		state.armies[id] = nil
	end
end

-- Отрезанные войска теряют 7% численности за ход (разделы 12, 23):
-- регион без сухопутного пути снабжения к столице (коэффициент 0.4).
function ArmyService.applyCutOffAttrition(state: GameState, graph: MapGraph): { string }
	local lines: { string } = {}
	local rate = SupplyService.CutOffAttritionRate
	local countryIds: { number } = {}
	for id, country in pairs(state.countries) do
		if country.alive then
			table.insert(countryIds, id)
		end
	end
	table.sort(countryIds)
	for _, countryId in ipairs(countryIds) do
		local coefficients = SupplyService.computeForCountry(state, countryId, graph.neighbors)
		local lostTotal = 0
		for _, army in pairs(state.armies) do
			if army.countryId == countryId and coefficients[army.regionId] == Config.Supply.CutOffCoef then
				local lost = math.floor(army.count * rate)
				if army.count >= 10 and lost < 1 then
					lost = 1
				end
				if lost > army.count then
					lost = army.count
				end
				army.count -= lost
				lostTotal += lost
			end
		end
		if lostTotal > 0 then
			table.insert(lines, string.format(
				"%s: отрезанные от снабжения войска потеряли %d отряд(ов).",
				countryName(state, countryId),
				lostTotal
			))
		end
	end
	ArmyService.removeEmptyArmies(state)
	return lines
end

return ArmyService
