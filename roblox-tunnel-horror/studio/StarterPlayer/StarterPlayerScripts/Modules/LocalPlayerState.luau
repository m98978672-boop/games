--!strict
--[[
	LocalPlayerState — последний пакет Remotes/PlayerStats на клиенте.
	Единственное место, откуда HUD, оружие и фонарик берут патроны/батарею/стамину,
	а с этапа 5 — ещё и командные квесты (карта/документы/C4/записки), цель, таймер C4,
	жизни и статистику.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/LocalPlayerState  (ModuleScript)
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local LocalPlayerState = {}

export type Stats = Net.PlayerStatsPacket

local DEFAULT: Stats = {
	ammo = 0,
	magazine = Config.STAGE2.magazine,
	reserve = 0,
	battery = 0,
	batteryMax = Config.STAGE2.batteryMax,
	flashlight = false,
	flicker = false,
	stamina = Config.STAGE2.stamina,
	staminaMax = Config.STAGE2.stamina,
	stance = "Stand",
	sprinting = false,
	bleeding = false,
	poisoned = false,
	poisonUntil = 0,
	slowUntil = 0,
	crawlUntil = 0,
	lameUntil = 0,
	trappedUntil = 0,
	health = 100,
	inMatch = false,
	oxygen = Config.STAGE3.oxygenMax,
	oxygenMax = Config.STAGE3.oxygenMax,
	underwater = false,
	depth = 0,
	kills = 0,
	deaths = 0,
	lives = Config.STAGE5.endings.lives,
	teamNotes = 0,
	teamMap = false,
	teamDocs = false,
	teamC4 = false,
	objective = Config.STAGE5.team.objectiveDefault,
	c4Timer = 0,
}

local current: Stats? = nil
local listeners: { (stats: Stats) -> () } = {}

function LocalPlayerState.get(): Stats
	local snapshot = current
	if snapshot == nil then
		return DEFAULT
	end
	return snapshot
end

function LocalPlayerState.hasData(): boolean
	return current ~= nil
end

function LocalPlayerState.onChange(callback: (stats: Stats) -> ()): ()
	table.insert(listeners, callback)
	local snapshot = current
	if snapshot ~= nil then
		task.spawn(callback, snapshot)
	end
end

function LocalPlayerState.init(): ()
	Net.playerStats().OnClientEvent:Connect(function(packet: any)
		if typeof(packet) ~= "table" then
			return
		end
		local stats = packet :: Stats
		current = stats
		for _, callback in ipairs(listeners) do
			task.spawn(callback, stats)
		end
	end)
	print("[LocalPlayerState] слушает PlayerStats")
end

return LocalPlayerState
