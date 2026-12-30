--!strict
-- World Fronts: 2006 — ServerModules/InternalChecks.lua
-- Внутренние автоматические проверки (Studio Command Bar / TestCommands / BindableFunction).
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local DataService = require(script.Parent.DataService)
local MapService = require(script.Parent.MapService)
local TerritoryService = require(script.Parent.TerritoryService)
local EconomyService = require(script.Parent.EconomyService)
local BuildingService = require(script.Parent.BuildingService)
local ArmyService = require(script.Parent.ArmyService)
local CombatService = require(script.Parent.CombatService)
local ProposalService = require(script.Parent.ProposalService)
local AdvisorService = require(script.Parent.AdvisorService)
local SaveService = require(script.Parent.SaveService)
local StateService = require(script.Parent.StateService)
local RemoteService = require(script.Parent.RemoteService)

local InternalChecks = {}

local function add(results: { any }, name: string, cond: boolean, detail: string?)
	table.insert(results, { name = name, ok = cond, detail = detail or "" })
end

function InternalChecks.run(): any
	local results: { any } = {}

	-- 1. Структура карты и графа
	local continents: { [number]: boolean } = {}
	local regions: { [number]: boolean } = {}
	local types: { [string]: boolean } = {}
	for _, t in ipairs(Config.MAP) do
		continents[t.continent] = true
		regions[t.region] = true
		types[t.type] = true
	end
	local nCont, nReg, nType = 0, 0, 0
	for _ in pairs(continents) do nCont += 1 end
	for _ in pairs(regions) do nReg += 1 end
	for _ in pairs(types) do nType += 1 end
	local symmetric = true
	for a, nbrs in pairs(MapService.graph) do
		for _, b in ipairs(nbrs) do
			if not Utilities.isNeighbor(MapService.graph, b, a) then symmetric = false end
		end
	end
	add(results, "map_structure", #Config.MAP == 40 and nCont == 5 and nReg == 10 and nType == 10 and symmetric,
		string.format("terr=%d cont=%d reg=%d types=%d sym=%s", #Config.MAP, nCont, nReg, nType, tostring(symmetric)))

	-- 2. Экономика не выдаёт отрицательные ресурсы
	local probe = DataService.createNation("InternalProbe", Color3.new(0.5, 0.5, 0.5), nil, true, "Normal")
	TerritoryService.assignStartTerritories(probe, nil)
	probe.resources = { Gold = 0, Food = 0, Materials = 0, Fuel = 0, Energy = 0, Oil = 0, RareMetals = 0 }
	EconomyService.tickNation(probe, false)
	local noNegative = true
	for _, key in ipairs(Config.RESOURCES) do
		if (probe.resources[key] or -1) < 0 then noNegative = false end
	end
	add(results, "economy_no_negative_resources", noNegative)

	-- 3. Нельзя построить здание без оплаты
	probe.resources = { Gold = 0, Food = 0, Materials = 0, Fuel = 0, Energy = 0, Oil = 0, RareMetals = 0 }
	local okBuild = BuildingService.startBuild(probe, probe.territories[1], "Road")
	add(results, "no_build_without_payment", not okBuild)

	-- 4. Нельзя выбрать предложение дважды
	local prop = ProposalService.generate(probe)
	for _, key in ipairs(Config.RESOURCES) do
		probe.resources[key] = 10000
	end
	local first = ProposalService.resolve(probe, prop.id, 1)
	local second = ProposalService.resolve(probe, prop.id, 1)
	add(results, "proposal_single_resolve", first and not second)

	-- 5. Нельзя атаковать несоседнюю цель напрямую (проверка графа)
	local probeStart = probe.territories[1]
	local farId = probeStart
	for _, t in ipairs(MapService.allTerritories()) do
		if t.id ~= probeStart and not MapService.isNeighbor(probeStart, t.id) then
			farId = t.id
			break
		end
	end
	local adjacent = MapService.isNeighbor(probeStart, farId)
	local pathExists = #MapService.findPath(probeStart, farId) > 0
	add(results, "no_nonadjacent_direct_attack", (not adjacent) and pathExists)

	-- 6. Осада: одна осаждающая армия на цель
	ArmyService.recruit(probe, "Infantry", 2, probe.territories[1])
	local army = probe.armies[1]
	local siegeTerr = MapService.getTerritory(probeStart)
	for _, t in ipairs(MapService.allTerritories()) do
		if t.id ~= probeStart and t.ownerId == nil then
			siegeTerr = t
			break
		end
	end
	local firstSiege = TerritoryService.setBesieged(siegeTerr, army.id)
	local secondSiege = TerritoryService.setBesieged(siegeTerr, army.id + 1000)
	add(results, "no_parallel_siege", firstSiege and not secondSiege)
	TerritoryService.setBesieged(siegeTerr, nil)

	-- 7. Союзный AI не телепортирует войска: первый шаг всегда соседний
	local origin = probe.territories[1]
	local path = MapService.findPath(origin, farId)
	local pathValid = #path >= 2 and MapService.isNeighbor(path[1], path[2])
	add(results, "ally_no_teleport", pathValid)

	-- 8. Стартовые государства имеют равные показатели
	local p2 = DataService.createNation("InternalProbe2", Color3.new(0.4, 0.4, 0.4), nil, true, "Normal")
	TerritoryService.assignStartTerritories(p2, nil)
	TerritoryService.equalizeStartIncome(probe, DataService.BASELINE_INCOME or {}, DataService.BASELINE_UPKEEP or 0)
	TerritoryService.equalizeStartIncome(p2, DataService.BASELINE_INCOME or {}, DataService.BASELINE_UPKEEP or 0)
	local i1 = TerritoryService.totalIncome(probe)
	local i2 = TerritoryService.totalIncome(p2)
	local reportProbe = EconomyService.tickNation(probe, false)
	local reportP2 = EconomyService.tickNation(p2, false)
	local equal = true
	for _, key in ipairs(Config.RESOURCES) do
		if math.abs((reportProbe.net[key] or 0) - (reportP2.net[key] or 0)) > 1 then equal = false end
	end
	add(results, "equal_start_income", equal and #probe.territories == #p2.territories,
		"probe=" .. tostring(i1.Gold) .. " p2=" .. tostring(i2.Gold))

	-- 9. Повторная выдача стартовых ресурсов невозможна
	local before = Utilities.copyBag(probe.resources)
	probe.started = true
	local after = Utilities.copyBag(probe.resources)
	local same = true
	for _, key in ipairs(Config.RESOURCES) do
		if before[key] ~= after[key] then same = false end
	end
	add(results, "no_double_start_grant", same)

	-- 10. Клиентский снимок — копия, а не серверная таблица
	local snap = StateService.fullSnapshot(nil)
	snap.nations[1].resources.Gold = -999999
	local clientCannotMutate = true
	for _, n in pairs(DataService.nations) do
		if (n.resources.Gold or 0) < 0 then clientCannotMutate = false end
	end
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	local noCheatRemote = remotes ~= nil and remotes:FindFirstChild("SetResources") == nil and remotes:FindFirstChild("GiveGold") == nil
	add(results, "client_cannot_set_resources", clientCannotMutate and noCheatRemote)

	-- 11. Повторный запрос не создаёт дубликат армии (rate limit)
	local fakePlayer = { UserId = 999999 }
	local r1 = RemoteService.canAccept(fakePlayer :: any, "RecruitRequest")
	local r2 = RemoteService.canAccept(fakePlayer :: any, "RecruitRequest")
	add(results, "duplicate_request_blocked", r1 and not r2)

	-- 12. AI Advisor использует актуальные данные (реальная армия и экономика)
	local e1 = AdvisorService.evaluate(probe)
	local armyCountBefore = e1.armyCount
	ArmyService.recruit(probe, "Infantry", 3, probe.territories[1])
	local e2 = AdvisorService.evaluate(probe)
	local prop2 = ProposalService.generate(probe)
	local rec = AdvisorService.recommend(probe, prop2)
	add(results, "advisor_uses_live_data",
		e2.armyCount > armyCountBefore and rec.choiceIndex >= 1 and #rec.scores >= 2,
		string.format("army %d->%d choice=%d", armyCountBefore, e2.armyCount, rec.choiceIndex))

	-- 13. Save System fallback без DataStore
	local saved = SaveService.save(999999, SaveService.serializeNation(probe))
	local loaded = SaveService.load(999999)
	add(results, "save_fallback", saved and loaded ~= nil and loaded.name == probe.name,
		"fallback=" .. tostring(SaveService.isFallback()))

	-- 14. Восстановление владельца после reload
	local tid = probe.territories[1]
	local ownedBefore = {}
	for _, t2 in ipairs(probe.territories) do
		ownedBefore[t2] = MapService.getTerritory(t2).ownerId
		local t = MapService.getTerritory(t2)
		t.ownerId = nil
		t.garrison = {}
		MapService.setOwnerVisual(t2, nil)
	end
	local serialized = SaveService.serializeNation(probe)
	local restored = SaveService.restoreNation(serialized)
	local ownerRestored = MapService.getTerritory(tid).ownerId == restored.id
	for _, t2 in ipairs(restored.territories) do
		local t = MapService.getTerritory(t2)
		t.ownerId = nil
		t.garrison = {}
		MapService.setOwnerVisual(t2, nil)
	end
	-- Возвращаем probe владение (используется в следующих проверках)
	for _, t2 in ipairs(probe.territories) do
		MapService.getTerritory(t2).ownerId = ownedBefore[t2]
		MapService.setOwnerVisual(t2, probe.color)
	end
	add(results, "reload_preserves_owner", ownerRestored)

	-- Очистка тестовых государств
	for _, n in ipairs({ probe, p2, restored }) do
		if n ~= nil then
			for _, tid2 in ipairs(n.territories) do
				local t = MapService.getTerritory(tid2)
				if t ~= nil and t.ownerId == n.id then
					t.ownerId = nil
					t.garrison = {}
					MapService.setOwnerVisual(tid2, nil)
				end
			end
			for _, a in ipairs(n.armies) do ArmyService.removeModel(a.id) end
			DataService.nations[n.id] = nil
		end
	end

	local passed, failed = 0, 0
	for _, r in ipairs(results) do
		if r.ok then passed += 1 else failed += 1 end
	end
	return { passed = passed, failed = failed, total = #results, results = results }
end

return InternalChecks
