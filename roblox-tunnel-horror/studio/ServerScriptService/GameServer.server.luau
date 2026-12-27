--!strict
--[[
	GameServer — единственный Script на сервере: инициализирует модули в правильном порядке
	и печатает карту найденных объектов. Порядок важен:

		1. Net.init()            — создаёт недостающие Remote-объекты контракта
		2. WorldService.init()   — находит карту (StartZone, спавны, вход в туннель)
		3. AtmosphereService     — свет/туман/пост-эффекты лобби
		4. MatchService.init()   — телепорт и состояние матча
		5. LobbyService.init()   — лобби, готовность, таймер, команды с клиента
		6. PlayerService.init()  — респавн вне матча

	Куда положить: ServerScriptService/GameServer  (Script, RunContext = Legacy/Server)
	Дочерняя папка: ServerScriptService/GameServer/Services  (все ModuleScript этапа 1)
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local Services = script:WaitForChild("Services")
local WorldService = require(Services:WaitForChild("WorldService"))
local AtmosphereService = require(Services:WaitForChild("AtmosphereService"))
local MatchService = require(Services:WaitForChild("MatchService"))
local LobbyService = require(Services:WaitForChild("LobbyService"))
local PlayerService = require(Services:WaitForChild("PlayerService"))

Net.init()
WorldService.init()
AtmosphereService.init()
MatchService.init()
LobbyService.init(MatchService)
PlayerService.init(LobbyService)

Players.CharacterAutoLoads = true

local report = WorldService.describe()
print("========== Tunnel Rats '67 — сервер этапа 1 ==========")
print("Максимум игроков в лобби: " .. Config.MAX_PLAYERS .. " | таймер готовности: " .. Config.READY_COUNTDOWN .. " c")
for _, line in ipairs(report) do
	print("  • " .. line)
end
print("=====================================================")
