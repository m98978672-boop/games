--!strict
-- World Fronts: 2006 — ServerScripts/CombatHeartbeat.server.lua
-- Движение армий, восстановление, осада и повторные штурмы.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local S = script.Parent.Parent.ServerModules

local DataService = require(S.DataService)
local MapService = require(S.MapService)
local CombatService = require(S.CombatService)
local TerritoryService = require(S.TerritoryService)
local WarService = require(S.WarService)
local ArmyService = require(S.ArmyService)
local WorldService = require(S.WorldService)

while true do
	task.wait(Config.COMBAT_TICK_INTERVAL)
	if WorldService.state ~= "Playing" then continue end
	CombatService.tickMovement(DataService, ArmyService, WarService)
	-- Осада: повторный штурм каждые ~10 секунд + восстановление на базе
	for _, nation in pairs(DataService.nations) do
		for _, army in ipairs(nation.armies) do
			if #army.path == 0 and army.cooldown <= 0 then
				local terr = MapService.getTerritory(army.locationId)
				if terr ~= nil then
					if terr.ownerId == nation.id then
						army.health = math.min(100, army.health + 2)
						army.supply = math.min(100, army.supply + 5)
						army.morale = math.min(100, army.morale + 1)
						if army.order == "Attack" then army.order = "Idle" end
					elseif terr.status == "Besieged" and army.order == "Attack" then
						local defender = terr.ownerId ~= nil and DataService.getNation(terr.ownerId) or nil
						if defender ~= nil then
							CombatService.resolveBattle(nation, defender, terr, { army })
						else
							TerritoryService.setBesieged(terr, nil)
						end
					end
				end
			end
		end
	end
end
