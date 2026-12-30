--!strict
-- World Fronts: 2006 — ServerScripts/AIHeartbeat.server.lua
-- Сердцебиение AI-государств (решения по расписанию сложности).
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local AIService = require(script.Parent.Parent.ServerModules.AIService)
local WorldService = require(script.Parent.Parent.ServerModules.WorldService)

while true do
	task.wait(math.max(0.5, Config.AI_TICK_INTERVAL / (Config.TIME_SCALE or 1)))
	if WorldService.state == "Playing" then
		AIService.tickAll()
	end
end
