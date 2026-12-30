--!strict
-- World Fronts: 2006 — ServerModules/MigrationService.lua
-- Миграция сохранений между версиями схемы.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)

local MigrationService = {}

function MigrationService.migrate(data: any): any
	if type(data) ~= "table" then return nil end
	local version = data.version or 0
	data.resources = MigrationService.fillResources(data.resources)
	if version == Config.SCHEMA_VERSION then
		return data
	end
	-- v0 -> v1: добавить недостающие поля
	if version < 1 then
		data.version = 1
		data.resources = data.resources or Utilities.copyBag(Config.START_RESOURCES)
		data.stats = data.stats or { battlesWon = 0, battlesLost = 0, captures = 0, built = 0, recruited = 0 }
		data.resolvedProposals = data.resolvedProposals or {}
		data.relations = data.relations or {}
		data.alliances = data.alliances or {}
		data.taxRate = data.taxRate or 1.0
		data.reputation = data.reputation or 0
		data.started = true -- не выдавать стартовые ресурсы повторно
	end
	return data
end

-- Дополняет отсутствующие ресурсы нулями (не стартовым набором!).
function MigrationService.fillResources(resources: any): { [string]: number }
	local out: { [string]: number } = {}
	for _, key in ipairs(Config.RESOURCES) do
		local v = type(resources) == "table" and resources[key]
		out[key] = (type(v) == "number" and v >= 0) and math.floor(v) or 0
	end
	return out
end

function MigrationService.validate(data: any): boolean
	if type(data) ~= "table" then return false end
	if type(data.resources) ~= "table" then return false end
	if type(data.territories) ~= "table" then return false end
	for _, key in ipairs(Config.RESOURCES) do
		local v = data.resources[key]
		if type(v) ~= "number" or v < 0 then return false end
	end
	return true
end

return MigrationService
