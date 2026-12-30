--!strict
-- World Fronts: 2006 — ServerModules/DataService.lua
-- Серверное состояние государств. НЕ привязано напрямую к Player:
-- NationState связан с UserId, переживает выход игрока (AI-контроль).
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)

local DataService = {}

DataService.nations = {} :: { [number]: any } -- nationId -> NationState
DataService.playerToNation = {} :: { [number]: number } -- userId -> nationId
DataService.nextNationId = 1
DataService.nextArmyId = 1

function DataService.init()
	DataService.nations = {}
	DataService.playerToNation = {}
	DataService.nextNationId = 1
	DataService.nextArmyId = 1
end

function DataService.newArmyId(): number
	local id = DataService.nextArmyId
	DataService.nextArmyId += 1
	return id
end

function DataService.createNation(name: string, color: Color3, userId: number?, isAI: boolean, difficulty: string): any
	local id = DataService.nextNationId
	DataService.nextNationId += 1
	local nation: any = {
		id = id,
		name = name,
		color = color,
		userId = userId,
		isAI = isAI,
		difficulty = difficulty or Config.DEFAULT_DIFFICULTY,
		resources = Utilities.copyBag(Config.START_RESOURCES),
		territories = {},
		armies = {},
		relations = {},
		alliances = {},
		reputation = 0,
		proposals = {},
		resolvedProposals = {},
		stats = { battlesWon = 0, battlesLost = 0, captures = 0, built = 0, recruited = 0 },
		taxRate = 1.0,
		createdAt = os.time(),
		aiControlled = isAI,
		priority = "Economy",
		started = false, -- защита от повторной выдачи стартовых ресурсов
		equalization = {}, -- выравнивание стартового дохода между игроками
	}
	DataService.nations[id] = nation
	if userId ~= nil then
		DataService.playerToNation[userId] = id
	end
	return nation
end

-- Свободный стартовый слот: территория без владельца, у которой есть свободный сосед.
function DataService.claimStartSlot(): number?
	local MapService = require(script.Parent.MapService)
	for _, t in ipairs(MapService.allTerritories()) do
		if t.ownerId == nil then
			for _, n in ipairs(t.neighbors) do
				local nt = MapService.getTerritory(n)
				if nt ~= nil and nt.ownerId == nil then
					return t.id
				end
			end
		end
	end
	return nil
end

function DataService.getNation(id: number): any
	return DataService.nations[id]
end

function DataService.getNationByUser(userId: number): any
	local nid = DataService.playerToNation[userId]
	if nid == nil then return nil end
	return DataService.nations[nid]
end

function DataService.allNations(): { any }
	local out: { any } = {}
	for _, n in pairs(DataService.nations) do
		table.insert(out, n)
	end
	table.sort(out, function(a, b) return a.id < b.id end)
	return out
end

function DataService.removePlayerBinding(userId: number)
	DataService.playerToNation[userId] = nil
end

-- Безопасный снапшот для клиента: только отображаемые поля, копии таблиц.
function DataService.buildSnapshot(forNationId: number?): any
	local nations: { any } = {}
	for _, n in pairs(DataService.nations) do
		local armyCount = 0
		for _, a in ipairs(n.armies) do armyCount += a.count end
		table.insert(nations, {
			id = n.id, name = n.name, color = n.color, isAI = n.isAI,
			territoryCount = #n.territories, armyCount = armyCount,
			reputation = n.reputation, difficulty = n.difficulty,
			resources = Utilities.copyBag(n.resources),
			taxRate = n.taxRate,
		})
	end
	return {
		nations = nations,
		forNationId = forNationId,
	}
end

return DataService
