--!strict
-- World Fronts: 2006 — ServerModules/StateService.lua
-- Формирует безопасные копии снапшотов для клиента (без прямых серверных таблиц).
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local DataService = require(script.Parent.DataService)
local MapService = require(script.Parent.MapService)
local TerritoryService = require(script.Parent.TerritoryService)
local ArmyService = require(script.Parent.ArmyService)
local ProposalService = require(script.Parent.ProposalService)
local AdvisorService = require(script.Parent.AdvisorService)
local AllianceService = require(script.Parent.AllianceService)
local EventService = require(script.Parent.EventService)
local WorldService = require(script.Parent.WorldService)
local EconomyService = require(script.Parent.EconomyService)

local StateService = {}

function StateService.territoriesSnapshot(): { any }
	local out: { any } = {}
	for _, t in pairs(MapService.territories) do
		table.insert(out, TerritoryService.territorySnapshot(t))
	end
	table.sort(out, function(a, b) return a.id < b.id end)
	return out
end

function StateService.armiesSnapshot(): { any }
	local out: { any } = {}
	for _, n in pairs(DataService.nations) do
		for _, a in ipairs(n.armies) do
			local s = ArmyService.armySnapshot(a)
			s.nationName = n.name
			s.color = n.color
			table.insert(out, s)
		end
	end
	table.sort(out, function(a, b) return a.id < b.id end)
	return out
end

function StateService.proposalsSnapshot(nation: any): { any }
	local out: { any } = {}
	if nation == nil then return out end
	for _, p in ipairs(ProposalService.pending(nation)) do
		local copy = Utilities.deepCopy(p)
		copy.aiRecommendation = AdvisorService.recommend(nation, p)
		table.insert(out, copy)
	end
	return out
end

function StateService.nationDetail(nation: any): any
	if nation == nil then return nil end
	local report = EconomyService.lastReport[nation.id]
	return {
		id = nation.id, name = nation.name, color = nation.color,
		resources = Utilities.copyBag(nation.resources),
		territories = Utilities.deepCopy(nation.territories),
		relations = Utilities.copyBag(nation.relations),
		alliances = Utilities.deepCopy(nation.alliances),
		reputation = nation.reputation, taxRate = nation.taxRate,
		armyLimit = ArmyService.armyLimit(nation),
		armyCount = ArmyService.totalUnits(nation),
		stats = Utilities.copyBag(nation.stats),
		influence = WorldService.influenceScore(nation),
		income = report ~= nil and Utilities.copyBag(report.net) or TerritoryService.totalIncome(nation),
		upkeep = report ~= nil and report.totalUpkeep or TerritoryService.totalUpkeep(nation),
		deficit = report ~= nil and report.deficit or false,
		advice = AdvisorService.strategicAdvice(nation),
		priority = nation.priority,
		proposals = StateService.proposalsSnapshot(nation),
		armies = (function()
			local out: { any } = {}
			for _, a in ipairs(nation.armies) do table.insert(out, ArmyService.armySnapshot(a)) end
			return out
		end)(),
	}
end

-- Полный снапшот (по запросу GetState и периодически раз в несколько тиков).
function StateService.fullSnapshot(forUserId: number?): any
	local nation = forUserId ~= nil and DataService.getNationByUser(forUserId) or nil
	local nations: { any } = {}
	for _, n in pairs(DataService.nations) do
		local armyCount = 0
		for _, a in ipairs(n.armies) do armyCount += a.count end
		table.insert(nations, {
			id = n.id, name = n.name, color = n.color, isAI = n.isAI,
			aiControlled = n.aiControlled, difficulty = n.difficulty,
			territoryCount = #n.territories, armyCount = armyCount,
			reputation = n.reputation, influence = WorldService.influenceScore(n),
			resources = Utilities.copyBag(n.resources),
			relations = Utilities.copyBag(n.relations),
			taxRate = n.taxRate,
		})
	end
	table.sort(nations, function(a, b) return a.id < b.id end)
	return {
		version = Config.SCHEMA_VERSION,
		serverTime = os.time(),
		state = WorldService.snapshot(),
		nations = nations,
		territories = StateService.territoriesSnapshot(),
		armies = StateService.armiesSnapshot(),
		alliances = (function()
			local out: { any } = {}
			for _, a in ipairs(AllianceService.all()) do
				table.insert(out, Utilities.deepCopy(a))
			end
			return out
		end)(),
		events = EventService.recent(60),
		me = StateService.nationDetail(nation),
		forNationId = nation ~= nil and nation.id or nil,
		config = {
			resources = Config.RESOURCES,
			resourceNames = Config.RESOURCE_NAMES,
			units = Config.UNIT_ORDER,
			unitDefs = Config.UNITS,
			buildingDefs = Config.BUILDINGS,
			territoryTypes = Config.TERRITORY_TYPES,
			aiDifficulties = Config.AI_DIFFICULTY,
		},
	}
end

-- Компактное обновление (раз в тик).
function StateService.deltaSnapshot(): any
	return {
		serverTime = os.time(),
		state = WorldService.snapshot(),
		territories = StateService.territoriesSnapshot(),
		armies = StateService.armiesSnapshot(),
	}
end

function StateService.pushFull(player: Player)
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	local ev = remotes ~= nil and remotes:FindFirstChild("StateUpdate") :: any or nil
	if ev ~= nil then
		ev:FireClient(player, StateService.fullSnapshot(player.UserId))
	end
end

function StateService.pushAll()
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	local ev = remotes ~= nil and remotes:FindFirstChild("StateUpdate") :: any or nil
	if ev == nil then return end
	for _, player in ipairs(game.Players:GetPlayers()) do
		ev:FireClient(player, StateService.fullSnapshot(player.UserId))
	end
end

return StateService
