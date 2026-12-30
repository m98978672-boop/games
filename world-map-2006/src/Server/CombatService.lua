--!strict
-- Бой и захват регионов (раздел 13). Армии с приказом атаки (ArmyService.
-- issueAttack) доходят до цели в шаге движения; здесь, в шаге боёв,
-- каждая группа атакующих бьётся с защитниками региона:
--   сила удара = атака отрядов x местность x особые правила вида войск
--     x мораль (0.7 + довольство/200 - усталость/400) x состояние страны
--     (голод -25%, нет топлива у техники -40%);
--   сила защиты = защита отрядов x местность x крепость x мораль x снабжение;
--   3 раунда обмена ударами; захват — при полном разгроме защитников
--   или перевесе >= 1.5x по итогам раундов; иначе атакующие отступают.
-- Прогноз боя считается из тех же сил до первого выстрела (раздел 20).

local Config = require("../Shared/Config")
local MapData = require("../Shared/MapData")
local UnitData = require("../Shared/UnitData")
local ArmyService = require("./ArmyService")
local BuildingService = require("./BuildingService")
local DiplomacyService = require("./DiplomacyService")
local GameStateModule = require("./GameState")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState
type ArmyState = Types.ArmyState
type MapGraph = Types.MapGraph

local CombatService = {}

-- Стек отрядов одного вида на одной стороне боя. armyId = 0 — синтетика
-- (нейтральный гарнизон: живых записей армии у нейтралов нет).
type Stack = {
	kind: string,
	count: number,
	armyId: number,
	viaSea: boolean,
}

local function isMechanized(kind: string): boolean
	return kind == "tank" or kind == "plane" or kind == "ship"
end

local function regionName(regionId: number): string
	local def = MapData.Regions[regionId]
	if def then
		return def.name
	end
	return "?"
end

local function countryName(state: GameState, countryId: number): string
	local country = state.countries[countryId]
	if country then
		return country.name
	end
	return "?"
end

-- Мораль страны (раздел 13): 0.7 + довольство/200 - усталость от войны/400.
function CombatService.moraleOf(country: CountryState): number
	local morale = 0.7 + country.happiness / 200 - country.warFatigue / 400
	return math.clamp(morale, Config.Combat.MoraleMin, Config.Combat.MoraleMax)
end

local function stacksSquads(stacks: { Stack }): number
	local total = 0
	for _, stack in ipairs(stacks) do
		total += stack.count
	end
	return total
end

local function hasAA(stacks: { Stack }): boolean
	for _, stack in ipairs(stacks) do
		if stack.kind == "aa" and stack.count > 0 then
			return true
		end
	end
	return false
end

-- Сила удара стеков: атака с поправками местности, вида войск и страны.
-- enemyHasAa ухудшает работу самолётов (раздел 13).
function CombatService.attackPower(
	state: GameState,
	stacks: { Stack },
	targetRegionId: number,
	countryId: number,
	enemyHasAa: boolean
): number
	local region = state.regions[targetRegionId]
	if not region then
		return 0
	end
	local country = state.countries[countryId]
	local morale = 1.0
	if country then
		morale = CombatService.moraleOf(country)
	end
	local rough = region.terrain == "Г" or region.terrain == "Д"
	local power = 0.0
	for _, stack in ipairs(stacks) do
		if stack.count > 0 then
			local def = UnitData.def(stack.kind)
			local mod = 1.0
			if stack.kind == "tank" and rough then
				mod *= Config.Combat.TankRoughPenalty
			end
			if stack.viaSea then
				mod *= Config.Combat.AmphibiousPenalty
			end
			if stack.kind == "plane" and enemyHasAa then
				mod *= Config.Combat.PlaneVsAA
			end
			if country then
				if country.starving then
					mod *= Config.Combat.StarvingPower
				end
				if country.noOil and isMechanized(stack.kind) then
					mod *= Config.Combat.NoOilPower
				end
			end
			power += stack.count * def.attack * mod * morale
		end
	end
	return power
end

-- Сила защиты региона: защита с местностью, крепостью и моралью.
function CombatService.defensePower(
	state: GameState,
	stacks: { Stack },
	targetRegionId: number,
	countryId: number
): number
	local region = state.regions[targetRegionId]
	if not region then
		return 0
	end
	local country = state.countries[countryId]
	local morale = 1.0
	if country then
		morale = CombatService.moraleOf(country)
	end
	local terrainMod = Config.Combat.TerrainDefense[region.terrain] or 1.0
	local fortressMod = 1 + Config.Combat.FortressDefensePerLevel * region.buildings.fortress
	local power = 0.0
	for _, stack in ipairs(stacks) do
		if stack.count > 0 then
			local def = UnitData.def(stack.kind)
			local mod = terrainMod
			if country then
				if country.starving then
					mod *= Config.Combat.StarvingPower
				end
				if country.noOil and isMechanized(stack.kind) then
					mod *= Config.Combat.NoOilPower
				end
			end
			power += stack.count * def.defense * mod * morale
		end
	end
	return power * fortressMod
end

local function verdictOf(attack: number, defense: number): string
	if attack <= 0 then
		return "атаковать нечем."
	end
	if defense <= 0 then
		return "уверенная победа: защита пуста."
	end
	local ratio = attack / defense
	if ratio >= Config.Combat.CaptureRatio then
		return "уверенная победа (перевес не меньше 1.5x)."
	end
	if ratio >= 1 then
		return "шансы хорошие, но захват не гарантирован."
	end
	return "рискованная атака: сил меньше, чем у защиты."
end

-- Защитники региона стеками: армии владельца либо нейтральный гарнизон
-- (бойцы -> отряды по 10). Возвращает (стеки, владелец).
local function defenderStacks(state: GameState, targetRegionId: number): ({ Stack }, number)
	local region = state.regions[targetRegionId]
	if not region then
		return {}, 0
	end
	local owner = region.owner
	if owner == 0 then
		local squads = math.ceil(region.neutralGarrison / 10)
		if squads > 0 then
			return { { kind = "infantry", count = squads, armyId = 0, viaSea = false } }, 0
		end
		return {}, 0
	end
	local ids: { number } = {}
	for id, army in pairs(state.armies) do
		if army.countryId == owner and army.regionId == targetRegionId and army.count > 0 then
			table.insert(ids, id)
		end
	end
	table.sort(ids)
	local stacks: { Stack } = {}
	for _, id in ipairs(ids) do
		local army = state.armies[id]
		table.insert(stacks, {
			kind = army.kind,
			count = army.count,
			armyId = id,
			viaSea = false,
		})
	end
	return stacks, owner
end

local function describeStacks(stacks: { Stack }): string
	local parts: { string } = {}
	for _, stack in ipairs(stacks) do
		if stack.count > 0 then
			table.insert(parts, UnitData.name(stack.kind) .. " ×" .. tostring(stack.count))
		end
	end
	if #parts == 0 then
		return "нет войск"
	end
	return table.concat(parts, ", ")
end

-- Силы сторон перед боем (атака, защита): используется прогнозом для
-- игроков и оценкой целей ИИ (раздел 17) — одни и те же числа.
-- viaSea для прогноза: корабли считаются десантом, остальные — по суше.
function CombatService.forecastPowers(
	state: GameState,
	countryId: number,
	fromRegionId: number,
	targetRegionId: number
): (number, number)
	local attackerStacks: { Stack } = {}
	local ids: { number } = {}
	for id, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == fromRegionId and army.count > 0 then
			table.insert(ids, id)
		end
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local army = state.armies[id]
		table.insert(attackerStacks, {
			kind = army.kind,
			count = army.count,
			armyId = id,
			viaSea = UnitData.def(army.kind).seaOnly,
		})
	end
	local defStacks, ownerId = defenderStacks(state, targetRegionId)
	local attack = CombatService.attackPower(state, attackerStacks, targetRegionId, countryId, hasAA(defStacks))
	local defense = CombatService.defensePower(state, defStacks, targetRegionId, ownerId)
	return attack, defense
end

-- Прогноз боя до выстрелов (кнопка «Прогноз» в панели региона, раздел 20).
function CombatService.forecastText(
	state: GameState,
	countryId: number,
	fromRegionId: number,
	targetRegionId: number
): string
	local defStacks, _ownerId = defenderStacks(state, targetRegionId)
	local attack, defense = CombatService.forecastPowers(state, countryId, fromRegionId, targetRegionId)
	local ratioText = "—"
	if defense > 0 then
		ratioText = string.format("%.2f", attack / defense)
	end
	return string.format(
		"Прогноз боя за «%s»: ваши силы — %.0f, защита — %.0f (соотношение %s). %s Защитники: %s.",
		regionName(targetRegionId),
		attack,
		defense,
		ratioText,
		verdictOf(attack, defense),
		describeStacks(defStacks)
	)
end

-- Распределить потери по стекам пропорционально числу отрядов:
-- целая часть всегда, дробная — жребием из зерна партии.
local function applyLosses(state: GameState, stacks: { Stack }, squadsLost: number): number
	local total = stacksSquads(stacks)
	if total <= 0 or squadsLost <= 0 then
		return 0
	end
	if squadsLost >= total then
		local lost = total
		for _, stack in ipairs(stacks) do
			stack.count = 0
		end
		return lost
	end
	local lostTotal = 0
	for _, stack in ipairs(stacks) do
		if stack.count > 0 then
			local share = squadsLost * stack.count / total
			local whole = math.floor(share)
			local remainder = share - whole
			if GameStateModule.rand(state) < remainder then
				whole += 1
			end
			if whole > stack.count then
				whole = stack.count
			end
			stack.count -= whole
			lostTotal += whole
		end
	end
	return lostTotal
end

-- Перенос столицы страны, потерявшей столичный регион: самый людный
-- оставшийся регион; если не осталось ни одного — 0 (выбывание проверит
-- шаг выбывания в TurnService).
local function relocateCapital(state: GameState, countryId: number, lostRegionId: number)
	local country = state.countries[countryId]
	if not country or country.capitalRegionId ~= lostRegionId then
		return
	end
	local bestId = 0
	local bestPopulation = -1
	for regionId, region in pairs(state.regions) do
		if region.owner == countryId then
			if region.population > bestPopulation
				or (region.population == bestPopulation and (bestId == 0 or regionId < bestId)) then
				bestId = regionId
				bestPopulation = region.population
			end
		end
	end
	country.capitalRegionId = bestId
end

-- Один бой: группа атакующих одной страны против защитников цели.
local function resolveBattle(
	state: GameState,
	graph: MapGraph,
	targetRegionId: number,
	attackerCountryId: number,
	attackerArmies: { ArmyState }
): { string }
	local lines: { string } = {}
	local region = state.regions[targetRegionId]
	if not region then
		return lines
	end
	local oldOwnerId = region.owner
	local attackerCountry = state.countries[attackerCountryId]
	local attackerName = countryName(state, attackerCountryId)

	local attStacks: { Stack } = {}
	for _, army in ipairs(attackerArmies) do
		table.insert(attStacks, {
			kind = army.kind,
			count = army.count,
			armyId = army.id,
			viaSea = army.attackViaSea == true,
		})
	end
	local defStacks, defOwnerId = defenderStacks(state, targetRegionId)
	local attInitial = stacksSquads(attStacks)
	local defInitial = stacksSquads(defStacks)

	-- Пустая цель: захват без боя.
	if defInitial == 0 and attInitial > 0 then
		region.owner = attackerCountryId
		region.justCapturedTurn = state.turn
		region.revolt = false
		region.revoltSuppressTurns = 0
		region.neutralGarrison = 0
		for _, army in ipairs(attackerArmies) do
			army.attackTarget = 0
			army.attackFrom = 0
			army.attackViaSea = false
			army.path = {}
			army.progress = 0
			army.travel = 0
		end
		table.insert(lines, string.format(
			"%s заняла пустой регион «%s» без боя.",
			attackerName,
			regionName(targetRegionId)
		))
		return lines
	end

	local attack0 = CombatService.attackPower(state, attStacks, targetRegionId, attackerCountryId, hasAA(defStacks))
	local defense0 = CombatService.defensePower(state, defStacks, targetRegionId, defOwnerId)
	local verdict = verdictOf(attack0, defense0)

	-- Три раунда обмена ударами (раздел 13).
	for _round = 1, Config.Combat.Rounds do
		local attNow = stacksSquads(attStacks)
		local defNow = stacksSquads(defStacks)
		if attNow <= 0 or defNow <= 0 then
			break
		end
		local attackNow = CombatService.attackPower(
			state, attStacks, targetRegionId, attackerCountryId, hasAA(defStacks))
		local defenseNow = CombatService.defensePower(state, defStacks, targetRegionId, defOwnerId)
		local factor = Config.Combat.RoundDamageFactor
		local damageToDef = attackNow * factor * (0.85 + GameStateModule.rand(state) * 0.3)
		local damageToAtt = defenseNow * factor * (0.85 + GameStateModule.rand(state) * 0.3)
		if defenseNow > 0 then
			local avgDef = defenseNow / defNow
			applyLosses(state, defStacks, damageToDef / avgDef)
		end
		if attackNow > 0 then
			local avgAtt = attackNow / attNow
			applyLosses(state, attStacks, damageToAtt / avgAtt)
		end
	end

	-- Запись потерь обратно в армии.
	for _, stack in ipairs(attStacks) do
		local army = state.armies[stack.armyId]
		if army then
			army.count = stack.count
		end
	end
	for _, stack in ipairs(defStacks) do
		if stack.armyId ~= 0 then
			local army = state.armies[stack.armyId]
			if army then
				army.count = stack.count
			end
		end
	end

	local attLeft = stacksSquads(attStacks)
	local defLeft = stacksSquads(defStacks)
	local attLost = attInitial - attLeft
	local defLost = defInitial - defLeft

	-- Усталость от войны у обеих стран-участниц (раздел 13).
	if attackerCountry then
		attackerCountry.warFatigue = math.min(100, attackerCountry.warFatigue + Config.Combat.WarFatiguePerBattle)
	end
	if defOwnerId ~= 0 then
		local defCountry = state.countries[defOwnerId]
		if defCountry then
			defCountry.warFatigue = math.min(100, defCountry.warFatigue + Config.Combat.WarFatiguePerBattle)
		end
	end

	local captured = false
	if defLeft == 0 and attLeft > 0 then
		captured = true
	elseif attLeft > 0 and defLeft > 0 then
		local attackEnd = CombatService.attackPower(
			state, attStacks, targetRegionId, attackerCountryId, hasAA(defStacks))
		local defenseEnd = CombatService.defensePower(state, defStacks, targetRegionId, defOwnerId)
		if attackEnd >= Config.Combat.CaptureRatio * defenseEnd then
			captured = true
		end
	end

	local defenderText = ""
	if defOwnerId == 0 then
		defenderText = " (нейтральная территория)"
	else
		defenderText = " у страны " .. countryName(state, defOwnerId)
	end

	if captured then
		-- Оставшиеся защитники уничтожены бегством вместе с регионом.
		for _, stack in ipairs(defStacks) do
			if stack.armyId ~= 0 then
				local army = state.armies[stack.armyId]
				if army then
					army.count = 0
				end
			end
		end
		region.owner = attackerCountryId
		region.justCapturedTurn = state.turn
		region.revolt = false
		region.revoltSuppressTurns = 0
		region.neutralGarrison = 0
		if oldOwnerId ~= 0 and oldOwnerId ~= attackerCountryId then
			-- Дипломатическая цена захвата (раздел 14): жертва настроена резко
			-- против, остальные страны осуждают агрессию.
			DiplomacyService.adjustOpinion(state, attackerCountryId, oldOwnerId, -Config.Diplomacy.AttackOpinionPenalty)
			for otherId, otherCountry in pairs(state.countries) do
				if otherCountry.alive and otherId ~= attackerCountryId and otherId ~= oldOwnerId then
					DiplomacyService.adjustOpinion(state, attackerCountryId, otherId, -Config.Diplomacy.ObserverOpinionPenalty)
				end
			end
		end
		if oldOwnerId ~= 0 then
			local oldCountry = state.countries[oldOwnerId]
			if oldCountry and oldCountry.capitalRegionId == targetRegionId then
				GameStateModule.restoreNormalStats(state, targetRegionId)
				relocateCapital(state, oldOwnerId, targetRegionId)
			end
		end
		for _, army in ipairs(attackerArmies) do
			army.attackTarget = 0
			army.attackFrom = 0
			army.attackViaSea = false
			army.path = {}
			army.progress = 0
			army.travel = 0
		end
		table.insert(lines, string.format(
			"%s захватила регион «%s»%s: потери атакующих — %d отряд(ов), защитников — %d. Прогноз перед боем: %s",
			attackerName,
			regionName(targetRegionId),
			defenderText,
			attLost,
			defLost,
			verdict
		))
		local damageLine = BuildingService.damageOnCapture(state, targetRegionId)
		if damageLine then
			table.insert(lines, "«" .. regionName(targetRegionId) .. "»: " .. damageLine)
		end
	else
		-- Нейтральный гарнизон переписываем выжившими отрядами (x10 бойцов).
		if defOwnerId == 0 then
			region.neutralGarrison = defLeft * 10
		end
		-- Выжившие атакующие отступают к региону, откуда начали атаку.
		for _, army in ipairs(attackerArmies) do
			if army.count > 0 and army.attackFrom ~= 0 then
				local retreat = ArmyService.findPath(
					graph, state, attackerCountryId, UnitData.def(army.kind), targetRegionId, army.attackFrom)
				if retreat then
					army.path = retreat
					army.progress = 0
					army.travel = 0
				end
			end
			army.attackTarget = 0
			army.attackFrom = 0
			army.attackViaSea = false
		end
		table.insert(lines, string.format(
			"%s атаковала регион «%s»%s, но захват не удался: потери атакующих — %d отряд(ов), защитников — %d. Прогноз перед боем: %s",
			attackerName,
			regionName(targetRegionId),
			defenderText,
			attLost,
			defLost,
			verdict
		))
	end
	return lines
end

-- Шаг боёв: все группы прибывших атакующих по порядку (цель, страна).
function CombatService.resolveBattles(state: GameState, graph: MapGraph): { string }
	local lines: { string } = {}
	type Group = { targetId: number, countryId: number, armies: { ArmyState } }
	local groups: { [string]: Group } = {}
	local armyIds: { number } = {}
	for id in pairs(state.armies) do
		table.insert(armyIds, id)
	end
	table.sort(armyIds)
	for _, id in ipairs(armyIds) do
		local army = state.armies[id]
		local target = army.attackTarget or 0
		if army.count > 0 and target ~= 0 and #army.path == 0 and army.regionId == target then
			local key = tostring(target) .. "|" .. tostring(army.countryId)
			local group = groups[key]
			if not group then
				group = { targetId = target, countryId = army.countryId, armies = {} }
				groups[key] = group
			end
			table.insert(group.armies, army)
		end
	end
	local ordered: { Group } = {}
	for _, group in pairs(groups) do
		table.insert(ordered, group)
	end
	table.sort(ordered, function(a: Group, b: Group)
		if a.targetId ~= b.targetId then
			return a.targetId < b.targetId
		end
		return a.countryId < b.countryId
	end)
	for _, group in ipairs(ordered) do
		local region = state.regions[group.targetId]
		if region and region.owner == group.countryId then
			-- Цель уже своя (захватили раньше в этом ходу): просто прибыть.
			for _, army in ipairs(group.armies) do
				army.attackTarget = 0
				army.attackFrom = 0
				army.attackViaSea = false
			end
		elseif region then
			for _, line in ipairs(resolveBattle(state, graph, group.targetId, group.countryId, group.armies)) do
				table.insert(lines, line)
			end
		end
	end
	ArmyService.removeEmptyArmies(state)
	ArmyService.mergeStationaryArmies(state)
	return lines
end

return CombatService
