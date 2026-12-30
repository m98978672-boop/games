--!strict
-- Искусственный интеллект (раздел 17): боты принимают приказы теми же
-- сервисами, что и игроки (стройка, найм, походы, атаки), платят из тех
-- же запасов и видят ту же публичную картину карты — бесплатных ресурсов
-- и читерского «тумана» здесь нет. Решения — по полезности: постройки
-- оцениваются по ресурсам региона и личности, цели атак — по прогнозу
-- сил боя (CombatService.forecastPowers, те же числа, что видит игрок).
-- Личность (1 Сбалансированный, 2 Атакующий, 3 Экономист, 4 Стражной)
-- и сложность (1 легко, 2 средне, 3 сильно) меняют пороги и состав армии.

local Config = require("../Shared/Config")
local MapData = require("../Shared/MapData")
local UnitData = require("../Shared/UnitData")
local BuildingData = require("../Shared/BuildingData")
local ArmyService = require("./ArmyService")
local BuildingService = require("./BuildingService")
local CombatService = require("./CombatService")
local DiplomacyService = require("./DiplomacyService")
local GameStateModule = require("./GameState")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState
type ArmyState = Types.ArmyState
type RegionState = Types.RegionState
type MapGraph = Types.MapGraph

local AIService = {}

type AiParams = {
	difficulty: number,
	personality: number,
	attackRatio: number, -- минимальный перевес сил для атаки
	idleChance: number,
	armyMul: number,
	reserve: number,
	maxBuilds: number,
	maxAttacks: number,
}

local function paramsOf(country: CountryState): AiParams
	local diff = country.difficulty
	if diff < 1 or diff > 3 then
		diff = 2
	end
	local pers = country.personality
	if pers < 1 or pers > #Config.AI.Names then
		pers = 1
	end
	return {
		difficulty = diff,
		personality = pers,
		attackRatio = Config.AI.AttackRatio[diff] * Config.AI.PersonalityAttackMul[pers],
		idleChance = Config.AI.IdleChance[diff],
		armyMul = Config.AI.ArmyMul[diff] * Config.AI.PersonalityArmyMul[pers],
		reserve = Config.AI.BuildReserve[diff],
		maxBuilds = Config.AI.MaxBuildsPerTurn[diff],
		maxAttacks = Config.AI.MaxAttacksPerTurn[diff],
	}
end

local function regionName(regionId: number): string
	local def = MapData.Regions[regionId]
	if def then
		return def.name
	end
	return "?"
end

local function totalSquads(state: GameState, countryId: number): number
	local total = 0
	for _, army in pairs(state.armies) do
		if army.countryId == countryId then
			total += army.count
		end
	end
	return total
end

local function queuedSquads(state: GameState, countryId: number): number
	local total = 0
	for _, region in pairs(state.regions) do
		if region.owner == countryId then
			for _, job in ipairs(region.recruitQueue) do
				total += job.count
			end
		end
	end
	return total
end

-- Неподвижные армии страны в регионе (без маршрута и без приказа атаки).
local function armiesInRegion(state: GameState, countryId: number, regionId: number): { ArmyState }
	local ids: { number } = {}
	for id, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == regionId and army.count > 0
			and #army.path == 0 and (army.attackTarget or 0) == 0 then
			table.insert(ids, id)
		end
	end
	table.sort(ids)
	local result: { ArmyState } = {}
	for _, id in ipairs(ids) do
		table.insert(result, state.armies[id])
	end
	return result
end

local function hasForeignLandNeighbor(
	state: GameState,
	graph: MapGraph,
	countryId: number,
	regionId: number
): boolean
	local function scan(list: { number }): boolean
		for _, other in ipairs(list) do
			local region = state.regions[other]
			if region and region.owner ~= countryId then
				return true
			end
		end
		return false
	end
	return scan(graph.landNeighbors[regionId] or {}) or scan(graph.manualNeighbors[regionId] or {})
end

-- Ближайший свой регион с чужой границей по суше (BFS по своим землям).
local function nearestBorderRegion(
	state: GameState,
	graph: MapGraph,
	countryId: number,
	fromRegionId: number
): number
	local visited: { [number]: boolean } = { [fromRegionId] = true }
	local queue: { number } = { fromRegionId }
	local head = 1
	while head <= #queue do
		local id = queue[head]
		head += 1
		if hasForeignLandNeighbor(state, graph, countryId, id) then
			return id
		end
		local function expand(list: { number })
			for _, other in ipairs(list) do
				local region = state.regions[other]
				if region and region.owner == countryId and not visited[other] then
					visited[other] = true
					table.insert(queue, other)
				end
			end
		end
		expand(graph.landNeighbors[id] or {})
		expand(graph.manualNeighbors[id] or {})
	end
	return 0
end

-- Вес постройки для личности: экономист любит производство, атакующий —
-- военные объекты, стражной — крепости.
local function personalityWeight(personality: number, key: string): number
	if personality == 2 then -- Атакующий
		if key == "factory" or key == "barracks" or key == "fortress" or key == "port" or key == "airfield" then
			return 1.3
		end
		return 0.7
	elseif personality == 3 then -- Экономист
		if key == "farm" or key == "mine" or key == "rig" or key == "factory" or key == "school" then
			return 1.4
		end
		if key == "fortress" then
			return 0.8
		end
		return 1.0
	elseif personality == 4 then -- Стражной
		if key == "fortress" then
			return 2.4
		end
		if key == "barracks" or key == "hospital" then
			return 1.25
		end
		return 1.0
	end
	return 1.0
end

local function buildScore(
	state: GameState,
	graph: MapGraph,
	country: CountryState,
	regionId: number,
	personality: number,
	key: string
): number
	local region = state.regions[regionId]
	local level = BuildingService.levelOf(region, key)
	if level >= Config.Buildings.MaxLevel then
		return 0
	end
	local score = 0.0
	if key == "farm" then
		score = if region.foodStat >= 3 then 6 + region.foodStat * 2 elseif region.foodStat == 2 then 4 else 1
	elseif key == "mine" then
		score = if region.metalStat >= 3 then 6 + region.metalStat * 2 elseif region.metalStat == 2 then 4 else 1
	elseif key == "rig" then
		score = if region.oilStat >= 3 then 6 + region.oilStat * 2 elseif region.oilStat == 2 then 4 else 1
	elseif key == "barracks" then
		score = if level == 0 then 40 elseif level == 1 then 6 else 2
	elseif key == "factory" then
		local barracks = BuildingService.levelOf(region, "barracks")
		score = if level == 0 then (if barracks >= 1 then 30 else 12) elseif level == 1 then 10 else 3
	elseif key == "fortress" then
		local border = hasForeignLandNeighbor(state, graph, country.id, regionId)
		score = if level < 3 then (if border then 10 else 2) else 0
	elseif key == "port" then
		local coastal = #(graph.seaNeighbors[regionId] or {}) > 0
		score = if level == 0 and coastal then 12 else 1
	elseif key == "airfield" then
		local factory = BuildingService.levelOf(region, "factory")
		score = if level == 0 and factory >= 1 then 10 else 1
	elseif key == "hospital" then
		score = if country.happiness < 45 then 12 else 2
	elseif key == "school" then
		score = 3
	end
	return score * personalityWeight(personality, key)
end

local function planBuilds(state: GameState, graph: MapGraph, country: CountryState, params: AiParams): { string }
	local lines: { string } = {}
	local regionIds = GameStateModule.regionsOfCountry(state, country.id)
	for _ = 1, params.maxBuilds do
		local bestScore = 0.0
		local bestRegionId = 0
		local bestKey = ""
		for _, regionId in ipairs(regionIds) do
			local region = state.regions[regionId]
			if not region.construction then
				for _, def in ipairs(BuildingData.List) do
					local score = buildScore(state, graph, country, regionId, params.personality, def.key)
					if score > bestScore then
						local ok, _reason, price = BuildingService.canBuild(state, country, regionId, def.key)
						if ok and country.resources.money - price >= params.reserve then
							bestScore = score
							bestRegionId = regionId
							bestKey = def.key
						end
					end
				end
			end
		end
		if bestRegionId == 0 then
			break
		end
		local okStart = BuildingService.startConstruction(state, country.id, bestRegionId, bestKey)
		if not okStart then
			break
		end
		local region = state.regions[bestRegionId]
		local targetLevel = if region.construction then region.construction.targetLevel else 0
		table.insert(lines, string.format(
			"%s: строит — %s ур.%d в «%s».",
			country.name,
			BuildingData.name(bestKey),
			targetLevel,
			regionName(bestRegionId)
		))
	end
	return lines
end

-- Выбор вида войск для найма с весами по личности и зданиям региона.
local function pickKind(
	state: GameState,
	region: RegionState,
	params: AiParams
): string?
	local pers = params.personality
	if BuildingService.levelOf(region, "barracks") < 1 then
		return nil
	end
	type Weighted = { kind: string, weight: number }
	local options: { Weighted } = {
		{ kind = "infantry", weight = ({ 5, 3, 7, 5 })[pers] or 5 },
	}
	if BuildingService.levelOf(region, "factory") >= 1 then
		table.insert(options, { kind = "tank", weight = ({ 2, 4, 1, 2 })[pers] or 2 })
		table.insert(options, { kind = "artillery", weight = ({ 2, 2, 1, 3 })[pers] or 2 })
		table.insert(options, { kind = "aa", weight = ({ 1, 1, 1, 2 })[pers] or 1 })
	end
	if BuildingService.levelOf(region, "port") >= 1 then
		table.insert(options, { kind = "ship", weight = ({ 1, 2, 1, 1 })[pers] or 1 })
	end
	if BuildingService.levelOf(region, "airfield") >= 1 and params.difficulty >= 3 then
		table.insert(options, { kind = "plane", weight = 1 })
	end
	local total = 0.0
	for _, option in ipairs(options) do
		total += option.weight
	end
	local roll = GameStateModule.rand(state) * total
	for _, option in ipairs(options) do
		roll -= option.weight
		if roll <= 0 then
			return option.kind
		end
	end
	return "infantry"
end

local function planRecruits(state: GameState, country: CountryState, params: AiParams): { string }
	local lines: { string } = {}
	local regionCount = #GameStateModule.regionsOfCountry(state, country.id)
	local desired = math.floor(
		(Config.AI.BaseArmySquads + Config.AI.ArmySquadsPerRegion * regionCount) * params.armyMul + 0.5
	)
	local deficit = desired - totalSquads(state, country.id) - queuedSquads(state, country.id)
	if deficit <= 0 then
		return lines
	end
	-- Голодная страна сначала кормит уже стоящую армию: найм встаёт,
	-- пока еды не хватит на ход (раздел 12: армия без еды теряет силы).
	if country.starving or country.resources.food < 25 then
		if totalSquads(state, country.id) >= 15 then
			return lines
		end
	end
	-- Порядок регионов найма: столица первой, дальше — по населению.
	local order: { number } = {}
	local seen: { [number]: boolean } = {}
	if country.capitalRegionId ~= 0 then
		local capital = state.regions[country.capitalRegionId]
		if capital and BuildingService.levelOf(capital, "barracks") >= 1 then
			table.insert(order, country.capitalRegionId)
			seen[country.capitalRegionId] = true
		end
	end
	local others: { number } = {}
	for regionId, region in pairs(state.regions) do
		if region.owner == country.id and not seen[regionId]
			and BuildingService.levelOf(region, "barracks") >= 1 then
			table.insert(others, regionId)
		end
	end
	table.sort(others, function(a: number, b: number)
		local pa = state.regions[a].population
		local pb = state.regions[b].population
		if pa ~= pb then
			return pa > pb
		end
		return a < b
	end)
	for _, regionId in ipairs(others) do
		table.insert(order, regionId)
	end

	for _, regionId in ipairs(order) do
		local region = state.regions[regionId]
		local attempts = 0
		while deficit > 0 and attempts < 4 do
			attempts += 1
			local kind = pickKind(state, region, params)
			if kind == nil then
				break
			end
			local batch = math.min(deficit, 10)
			local ok = ArmyService.startRecruit(state, country.id, regionId, kind, batch)
			if not ok and kind ~= "infantry" then
				ok = ArmyService.startRecruit(state, country.id, regionId, "infantry", batch)
				kind = "infantry"
			end
			if not ok then
				break
			end
			deficit -= batch
			table.insert(lines, string.format(
				"%s: нанимает — %s ×%d в «%s».",
				country.name,
				UnitData.name(kind),
				batch,
				regionName(regionId)
			))
		end
		if deficit <= 0 then
			break
		end
	end
	return lines
end

local function planAttacks(state: GameState, graph: MapGraph, country: CountryState, params: AiParams): { string }
	local lines: { string } = {}
	local attacksDone = 0
	for _, regionId in ipairs(GameStateModule.regionsOfCountry(state, country.id)) do
		if attacksDone >= params.maxAttacks then
			break
		end
		local armies = armiesInRegion(state, country.id, regionId)
		if #armies > 0 then
			local hasShip = false
			local hasPlane = false
			local hasGround = false
			for _, army in ipairs(armies) do
				local def = UnitData.def(army.kind)
				if def.seaOnly then
					hasShip = true
				elseif def.air then
					hasPlane = true
				else
					hasGround = true
				end
			end
			local targets: { [number]: boolean } = {}
			local function addForeign(list: { number })
				for _, other in ipairs(list) do
					local region = state.regions[other]
					-- Договоры уважаются: союзников и мирных партнёров не выбираем целью.
					if region and region.owner ~= country.id
						and (DiplomacyService.canAttackCountry(state, country.id, region.owner)) then
						targets[other] = true
					end
				end
			end
			addForeign(graph.landNeighbors[regionId] or {})
			addForeign(graph.manualNeighbors[regionId] or {})
			if hasShip then
				addForeign(graph.seaNeighbors[regionId] or {})
			end
			if hasPlane then
				addForeign(graph.neighbors[regionId] or {})
			end
			local bestTarget = 0
			local bestRatio = -1.0
			local bestDefense = math.huge
			local bestScore = -1.0
			local goalRatio = -1.0
			local targetIds: { number } = {}
			for targetId in pairs(targets) do
				table.insert(targetIds, targetId)
			end
			table.sort(targetIds)
			for _, targetId in ipairs(targetIds) do
				local attack, defense = CombatService.forecastPowers(state, country.id, regionId, targetId)
				if attack > 0 then
					local ratio = if defense > 0 then attack / defense else 999.0
					-- Ценность цели (усиление ИИ): богатый ресурсами регион и
					-- чужая столица привлекательнее при равном перевесе сил.
					local targetRegion = state.regions[targetId]
					local targetDef = MapData.Regions[targetId]
					local value = 0.0
					if targetRegion then
						value += targetRegion.foodStat + targetRegion.metalStat + targetRegion.oilStat
					end
					if targetDef then
						value += targetDef.population * 0.5
					end
					if targetRegion and targetRegion.owner > 0 then
						local victim = state.countries[targetRegion.owner]
						if victim and victim.capitalRegionId == targetId then
							value += 4 -- столица врага стоит дорого
						end
					end
					local score = ratio * (1 + value * 0.04)
					if score > bestScore or (score == bestScore and defense < bestDefense) then
						bestScore = score
						bestRatio = ratio
						bestDefense = defense
						bestTarget = targetId
					end
					if targetId == country.aiGoalRegionId then
						goalRatio = ratio
					end
				end
			end
			-- Память цели на несколько ходов: прежняя цель предпочтительна,
			-- если почти не уступает лучшей (раздел 17 — планирование).
			if country.aiGoalRegionId ~= 0 and targets[country.aiGoalRegionId]
				and goalRatio >= math.max(params.attackRatio * 0.9, bestRatio * 0.8) then
				bestTarget = country.aiGoalRegionId
				bestRatio = math.max(bestRatio, goalRatio)
			end
			if bestTarget ~= 0 and bestRatio >= params.attackRatio * 0.75 and bestRatio < params.attackRatio then
				-- Силы почти достаточны: запоминаем цель и собираем армию
				-- подтягиванием внутренних войск к границе в следующих ходах.
				country.aiGoalRegionId = bestTarget
			end
			if bestTarget ~= 0 and bestRatio >= params.attackRatio then
				local ok, message = ArmyService.issueAttack(state, graph, country.id, regionId, bestTarget)
				if ok then
					attacksDone += 1
					country.aiGoalRegionId = bestTarget
					table.insert(lines, country.name .. ": " .. message)
				end
			elseif hasGround and not hasForeignLandNeighbor(state, graph, country.id, regionId) then
				-- Внутренний регион: подтягиваем войска к границе.
				local dest = nearestBorderRegion(state, graph, country.id, regionId)
				if dest ~= 0 and dest ~= regionId then
					ArmyService.issueMove(state, graph, country.id, regionId, dest)
				end
			end
		end
	end
	return lines
end

-- Реакция на угрозу (усиление ИИ): если соседняя чужая армия сильнее
-- нашего гарнизона в приграничном регионе, подтягиваем туда стоящие
-- войска с внутренних своих земель, а не ждём удара.
local function planDefenses(state: GameState, graph: MapGraph, country: CountryState): { string }
	local lines: { string } = {}
	local function squadsAt(countryId: number, regionId: number, stationaryOnly: boolean): number
		local total = 0
		for _, army in pairs(state.armies) do
			if army.countryId == countryId and army.regionId == regionId and army.count > 0 then
				if not stationaryOnly or (#army.path == 0 and (army.attackTarget or 0) == 0) then
					total += army.count
				end
			end
		end
		return total
	end
	-- Столица укрепляется первой: её потеря страшнее любого региона.
	local defenseOrder = GameStateModule.regionsOfCountry(state, country.id)
	table.sort(defenseOrder, function(a: number, b: number)
		local aCap = a == country.capitalRegionId
		local bCap = b == country.capitalRegionId
		if aCap ~= bCap then
			return aCap
		end
		return a < b
	end)
	for _, regionId in ipairs(defenseOrder) do
		local ourDefense = squadsAt(country.id, regionId, false)
		local threat = 0
		local function scanThreats(list: { number })
			for _, other in ipairs(list) do
				local enemyRegion = state.regions[other]
				if enemyRegion and enemyRegion.owner ~= country.id then
					threat = math.max(threat, squadsAt(enemyRegion.owner, other, false))
				end
			end
		end
		scanThreats(graph.landNeighbors[regionId] or {})
		scanThreats(graph.manualNeighbors[regionId] or {})
		if threat > ourDefense and threat >= 4 then
			-- Подтягиваем стоящие армии с соседних своих регионов.
			local donors: { number } = {}
			local function scanDonors(list: { number })
				for _, other in ipairs(list) do
					local donor = state.regions[other]
					if donor and donor.owner == country.id and squadsAt(country.id, other, true) > 0 then
						table.insert(donors, other)
					end
				end
			end
			scanDonors(graph.landNeighbors[regionId] or {})
			scanDonors(graph.manualNeighbors[regionId] or {})
			table.sort(donors)
			local moved = 0
			for _, donorId in ipairs(donors) do
				if moved >= 2 then
					break
				end
				local ok, _message = ArmyService.issueMove(state, graph, country.id, donorId, regionId)
				if ok then
					moved += 1
					table.insert(lines, string.format(
						"%s: укрепляет «%s» — угроза от соседей (%d против %d), войска подтянуты из «%s».",
						country.name,
						regionName(regionId),
						threat,
						ourDefense,
						regionName(donorId)
					))
				end
			end
		end
	end
	return lines
end

local function planCountry(
	state: GameState,
	graph: MapGraph,
	country: CountryState,
	forceOrders: boolean?
): { string }
	local params = paramsOf(country)
	if not forceOrders and GameStateModule.rand(state) < params.idleChance then
		return {}
	end
	local lines: { string } = {}
	local function append(stepLines: { string })
		for _, line in ipairs(stepLines) do
			table.insert(lines, line)
		end
	end
	-- Цель достигнута другим путём — забываем её.
	if country.aiGoalRegionId ~= 0 then
		local goal = state.regions[country.aiGoalRegionId]
		if goal and goal.owner == country.id then
			country.aiGoalRegionId = 0
		end
	end
	append(planBuilds(state, graph, country, params))
	append(planRecruits(state, country, params))
	append(planDefenses(state, graph, country))
	append(planAttacks(state, graph, country, params))
	return lines
end

-- Авто-приказы указанной страны (кнопка «Автоход» у игрока): тот же ИИ,
-- но без случайного пропуска хода — игрок нажал кнопку именно для этого.
function AIService.planCountryTurn(state: GameState, graph: MapGraph, countryId: number): { string }
	local country = state.countries[countryId]
	if not country or not country.alive then
		return {}
	end
	return planCountry(state, graph, country, true)
end

-- Приказы всех ботов на новый ход (вызывается сервером после beginTurn).
function AIService.planTurn(state: GameState, graph: MapGraph): { string }
	local lines: { string } = {}
	local ids: { number } = {}
	for id, country in pairs(state.countries) do
		if country.alive and country.botControlled then
			table.insert(ids, id)
		end
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local country = state.countries[id]
		for _, line in ipairs(planCountry(state, graph, country)) do
			table.insert(lines, line)
		end
	end
	-- Дипломатические ходы ботов (этап 7): договоры и срочные обмены.
	for _, line in ipairs(DiplomacyService.planBots(state)) do
		table.insert(lines, line)
	end
	return lines
end

return AIService
