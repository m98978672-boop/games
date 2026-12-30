--!strict
-- World Fronts: 2006 — ServerModules/BuildingService.lua
-- Серверное строительство с валидацией, очередью и завершением.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local MapService = require(script.Parent.MapService)
local EconomyService = require(script.Parent.EconomyService)
local TerritoryService = require(script.Parent.TerritoryService)
local EventService = require(script.Parent.EventService)

local BuildingService = {}

BuildingService.queue = {} :: { any } -- {nationId, territoryId, buildingId, ticksLeft}

function BuildingService.canBuild(nation: any, territoryId: number, buildingId: string): (boolean, string)
	local def = Config.BUILDINGS[buildingId]
	if def == nil then return false, "Unknown building" end
	local terr = MapService.getTerritory(territoryId)
	if terr == nil then return false, "Unknown territory" end
	if terr.ownerId ~= nation.id then return false, "Not your territory" end
	if def.requires ~= nil and terr.terrType ~= def.requires then
		return false, "Requires " .. def.requires .. " territory"
	end
	local lvl = terr.buildings[buildingId] or 0
	if lvl >= def.maxLevel then return false, "Max level reached" end
	if not EconomyService.canAfford(nation, def.cost) then return false, "Not enough resources" end
	return true, "OK"
end

-- Запуск строительства. Возвращает (ok, reason).
function BuildingService.startBuild(nation: any, territoryId: number, buildingId: string): (boolean, string)
	local ok, reason = BuildingService.canBuild(nation, territoryId, buildingId)
	if not ok then return false, reason end
	local def = Config.BUILDINGS[buildingId]
	EconomyService.pay(nation, def.cost)
	table.insert(BuildingService.queue, {
		nationId = nation.id, territoryId = territoryId,
		buildingId = buildingId, ticksLeft = def.buildTime,
	})
	nation.stats.built += 1
	EventService.push("build", nation.name .. " started " .. def.display .. " in " .. MapService.getTerritory(territoryId).name, nation.id)
	return true, "OK"
end

function BuildingService.tick()
	local i = 1
	while i <= #BuildingService.queue do
		local job = BuildingService.queue[i]
		job.ticksLeft -= 1
		if job.ticksLeft <= 0 then
			local terr = MapService.getTerritory(job.territoryId)
			if terr ~= nil then
				terr.buildings[job.buildingId] = (terr.buildings[job.buildingId] or 0) + 1
				TerritoryService.recalcIncome(terr)
				EventService.push("build", Config.BUILDINGS[job.buildingId].display .. " completed in " .. terr.name, job.nationId)
			end
			table.remove(BuildingService.queue, i)
		else
			i += 1
		end
	end
end

return BuildingService
