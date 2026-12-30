--!strict
-- World Fronts: 2006 — ServerModules/AIService.lua
-- AI-государства: приоритеты, найм, строительство, атаки, дипломатия.
-- AI использует только серверные сервисы и не обходит ограничения.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local MapService = require(script.Parent.MapService)
local TerritoryService = require(script.Parent.TerritoryService)
local EconomyService = require(script.Parent.EconomyService)
local BuildingService = require(script.Parent.BuildingService)
local ArmyService = require(script.Parent.ArmyService)
local CombatService = require(script.Parent.CombatService)
local WarService = require(script.Parent.WarService)
local DiplomacyService = require(script.Parent.DiplomacyService)
local ProposalService = require(script.Parent.ProposalService)
local AdvisorService = require(script.Parent.AdvisorService)
local EventService = require(script.Parent.EventService)

local AIService = {}

AIService.enabled = true
AIService.lastThink = {} :: { [number]: number }

function AIService.think(nation: any)
	if not AIService.enabled then return end
	if nation.isAI == false and not nation.aiControlled then return end
	local diff = Config.AI_DIFFICULTY[nation.difficulty] or Config.AI_DIFFICULTY.Normal
	local now = os.time()
	local last = AIService.lastThink[nation.id] or 0
	if now - last < diff.think then return end
	AIService.lastThink[nation.id] = now

	-- 1. Приоритет
	local eval = AdvisorService.evaluate(nation)
	if eval.threats > 0 then nation.priority = "Defense"
	elseif (nation.resources.Gold or 0) < 300 then nation.priority = "Economy"
	elseif eval.armyCount < 6 then nation.priority = "Army"
	else nation.priority = "Expansion" end

	-- 2. Экономика: строительство по приоритету
	AIService.maybeBuild(nation, diff)

	-- 3. Найм армии
	AIService.maybeRecruit(nation, diff)

	-- 4. Гарнизоны: оставляем Infantry на слабых территориях
	AIService.maybeGarrison(nation)

	-- 5. Военные действия
	AIService.maybeAttack(nation, diff)

	-- 6. Дипломатия: союзники и мир
	AIService.maybeDiplomacy(nation, diff)

	-- 7. Предложения: AI выбирает сам через Advisor
	AIService.maybeProposals(nation)
end

function AIService.maybeBuild(nation: any, diff: any)
	local gold = nation.resources.Gold or 0
	if gold < 150 then return end
	-- Выбираем территорию с наибольшим доходом без зданий
	local bestTerr: any = nil
	local bestIncome = -1
	for _, tid in ipairs(nation.territories) do
		local terr = MapService.getTerritory(tid)
		if terr ~= nil then
			local inc = terr.income.Gold or 0
			if inc > bestIncome then bestIncome = inc; bestTerr = terr end
		end
	end
	if bestTerr == nil then return end
	-- Приоритет зданий по типу территории
	local candidates: { string } = {}
	if bestTerr.terrType == "Farming" then candidates = { "Farm", "Road" }
	elseif bestTerr.terrType == "OilField" then candidates = { "Refinery", "Road" }
	elseif bestTerr.terrType == "Mining" then candidates = { "Mine", "Road" }
	elseif bestTerr.terrType == "Industrial" then candidates = { "PowerPlant", "Road" }
	elseif bestTerr.terrType == "Port" then candidates = { "PortBuilding", "Road" }
	else candidates = { "MilitaryBase", "Road", "Fortification" } end
	for _, bid in ipairs(candidates) do
		local ok = BuildingService.canBuild(nation, bestTerr.id, bid)
		if ok then
			-- Экономическая эффективность AI
			if math.random() < diff.econ then
				BuildingService.startBuild(nation, bestTerr.id, bid)
				return
			end
		end
	end
end

function AIService.maybeRecruit(nation: any, diff: any)
	local gold = nation.resources.Gold or 0
	if gold < 120 then return end
	if ArmyService.totalUnits(nation) >= ArmyService.armyLimit(nation) then return end
	-- Баланс типов войск
	local counts: { [string]: number } = {}
	for _, a in ipairs(nation.armies) do counts[a.unitType] = (counts[a.unitType] or 0) + a.count end
	local want: { string } = { "Infantry", "Infantry", "HeavyInfantry", "Artillery", "Tank", "Scout", "Support" }
	local pick = want[math.random(1, #want)]
	if (counts[pick] or 0) > 8 then pick = "Infantry" end
	-- Найм на SupplyBase или столице
	local homeId: number? = nil
	for _, tid in ipairs(nation.territories) do
		local terr = MapService.getTerritory(tid)
		if terr ~= nil and terr.terrType == "SupplyBase" then homeId = tid break end
	end
	if homeId == nil and #nation.territories > 0 then homeId = nation.territories[1] end
	if homeId == nil then return end
	if math.random() < diff.econ then
		ArmyService.recruit(nation, pick, 1, homeId)
	end
end

function AIService.maybeGarrison(nation: any)
	for _, tid in ipairs(nation.territories) do
		local terr = MapService.getTerritory(tid)
		if terr ~= nil and Utilities.sumCounts(terr.garrison) == 0 then
			terr.garrison = { Infantry = 1 }
		end
	end
end

function AIService.maybeAttack(nation: any, diff: any)
	if math.random() > diff.aggression then return end
	-- Собираем армии на границе
	local borderArmies: { any } = {}
	for _, a in ipairs(nation.armies) do
		if a.locationId ~= 0 and #a.path == 0 then
			table.insert(borderArmies, a)
		end
	end
	if #borderArmies == 0 then return end
	-- Кандидаты: соседние нейтральные и враждебные территории
	local candidates: { any } = {}
	for _, tid in ipairs(nation.territories) do
		for _, nid in ipairs(MapService.graph[tid] or {}) do
			local terr = MapService.getTerritory(nid)
			if terr ~= nil and terr.ownerId ~= nation.id then
				local rel = nation.relations[terr.ownerId or -1] or "Neutral"
				if rel ~= "Allied" and rel ~= "Friendly" then
					table.insert(candidates, terr)
				end
			end
		end
	end
	if #candidates == 0 then return end
	-- Выбираем слабейшую цель (оценка боя с учётом качества AI)
	local DataService = require(script.Parent.DataService)
	local best: any = nil
	local bestScore = math.huge
	for _, terr in ipairs(candidates) do
		local defender = terr.ownerId ~= nil and DataService.getNation(terr.ownerId) or nil
		local defArmies: { any } = {}
		if defender ~= nil then
			for _, a in ipairs(defender.armies) do
				if a.locationId == terr.id then table.insert(defArmies, a) end
			end
		end
		local defPower = CombatService.stackPower(defArmies, terr, true) + Utilities.sumCounts(terr.garrison) * 10
		local score = defPower * (2 - diff.combat) -- Hard/Legendary точнее оценивают
		if score < bestScore then bestScore = score; best = terr end
	end
	if best == nil then return end
	-- Объявляем войну, если цель принадлежит другому государству
	if best.ownerId ~= nil then
		local defender = DataService.getNation(best.ownerId)
		if defender == nil then return end
		if not WarService.isAtWar(nation.id, defender.id) then
			if WarService.isTruceActive(nation.id, defender.id) then return end
			WarService.declareWar(nation, defender)
		end
	end
	-- Отправляем 1-2 армии
	local sent = 0
	for _, a in ipairs(borderArmies) do
		if sent >= 2 then break end
		-- Проверка: путь существует
		local path = MapService.findPath(a.locationId, best.id)
		if #path > 0 then
			ArmyService.orderMove(nation, a.id, best.id, "Attack")
			sent += 1
		end
	end
end

function AIService.maybeDiplomacy(nation: any, diff: any)
	local DataService = require(script.Parent.DataService)
	-- Помощь союзнику при наличии ресурсов
	for otherId, rel in pairs(nation.relations) do
		if rel == "Allied" then
			local ally = DataService.getNation(otherId)
			if ally ~= nil and math.random() < diff.allyHelp then
				if (ally.resources.Gold or 0) < 200 and (nation.resources.Gold or 0) > 500 then
					DiplomacyService.sendResources(nation, otherId, { Gold = 100 })
				end
			end
		end
	end
	-- Мир при проигрыше
	if WarService.isNationAtWar(nation.id) and #nation.territories <= 2 then
		for otherId, rel in pairs(nation.relations) do
			if rel == "AtWar" then
				local enemy = DataService.getNation(otherId)
				if enemy ~= nil and #enemy.territories > #nation.territories then
					WarService.makePeace(nation, enemy)
					break
				end
			end
		end
	end
	-- Поиск союзника при угрозе
	if AdvisorService.evaluate(nation).threats > 0 and math.random() < 0.3 then
		for _, other in pairs(DataService.nations) do
			if other.id ~= nation.id and (nation.relations[other.id] or "Neutral") == "Neutral" then
				if DiplomacyService.evaluateAlliance(nation, other) >= 50 then
					DiplomacyService.setRelation(nation, other, "Allied")
					EventService.push("diplomacy", other.name .. " allied with " .. nation.name, nation.id)
					break
				end
			end
		end
	end
end

function AIService.maybeProposals(nation: any)
	local pending = ProposalService.pending(nation)
	if #pending == 0 then
		ProposalService.generate(nation)
		return
	end
	-- AI выбирает через Advisor
	for _, p in ipairs(pending) do
		local rec = AdvisorService.recommend(nation, p)
		ProposalService.resolve(nation, p.id, rec.choiceIndex)
	end
end

function AIService.tickAll()
	if not AIService.enabled or Config.AI_PAUSED then return end
	local DataService = require(script.Parent.DataService)
	for _, nation in pairs(DataService.nations) do
		if nation.isAI or nation.aiControlled then
			AIService.think(nation)
		end
	end
end

return AIService
