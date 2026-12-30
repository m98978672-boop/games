--!strict
-- World Fronts: 2006 — ServerScripts/EconomyHeartbeat.server.lua
-- Экономический тик, очередь строительства, предложения, отвес мира, снапшот.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local S = script.Parent.Parent.ServerModules

local DataService = require(S.DataService)
local EconomyService = require(S.EconomyService)
local BuildingService = require(S.BuildingService)
local ProposalService = require(S.ProposalService)
local WarService = require(S.WarService)
local WorldService = require(S.WorldService)
local StateService = require(S.StateService)

local lastProposalTick: { [number]: number } = {}

while true do
	task.wait(math.max(0.5, Config.TICK_INTERVAL / (Config.TIME_SCALE or 1)))
	if WorldService.state ~= "Playing" then continue end
	BuildingService.tick()
	EconomyService.tickAll(WarService)
	for _, nation in pairs(DataService.nations) do
		ProposalService.tick(nation)
		local last = lastProposalTick[nation.id] or 0
		if os.time() - last >= Config.PROPOSAL_INTERVAL and #ProposalService.pending(nation) < 3 then
			ProposalService.generate(nation)
			lastProposalTick[nation.id] = os.time()
		end
	end
	WorldService.tick(Config.TICK_INTERVAL)
	StateService.pushAll()
end
