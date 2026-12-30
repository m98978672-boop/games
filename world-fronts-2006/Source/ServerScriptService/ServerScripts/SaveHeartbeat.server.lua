--!strict
-- World Fronts: 2006 — ServerScripts/SaveHeartbeat.server.lua
-- Автосохранение, продление SessionLock, периодическая проверка целостности.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local S = script.Parent.Parent.ServerModules
local DataService = require(S.DataService)
local SaveService = require(S.SaveService)
local MigrationService = require(S.MigrationService)

while true do
	task.wait(Config.SAVE_INTERVAL)
	SaveService.heartbeatSessionLock()
	for _, player in ipairs(Players:GetPlayers()) do
		local nation = DataService.getNationByUser(player.UserId)
		if nation ~= nil then
			local data = SaveService.serializeNation(nation)
			if MigrationService.validate(data) then
				SaveService.save(player.UserId, data)
			else
				warn("[SaveHeartbeat] Invalid save skipped for " .. player.Name)
			end
		end
	end
end
