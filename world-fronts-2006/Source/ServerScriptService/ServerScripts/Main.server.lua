--!strict
-- World Fronts: 2006 — ServerScripts/Main.server.lua
-- Точка инициализации сервера: карта, сервисы, AI-государства, RemoteEvents, BindToClose.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)

local S = script.Parent.Parent.ServerModules
local DataService = require(S.DataService)
local MapService = require(S.MapService)
local TerritoryService = require(S.TerritoryService)
local EconomyService = require(S.EconomyService)
local BuildingService = require(S.BuildingService)
local ArmyService = require(S.ArmyService)
local CombatService = require(S.CombatService)
local WarService = require(S.WarService)
local ProposalService = require(S.ProposalService)
local AdvisorService = require(S.AdvisorService)
local AllianceService = require(S.AllianceService)
local DiplomacyService = require(S.DiplomacyService)
local AIService = require(S.AIService)
local EventService = require(S.EventService)
local WorldService = require(S.WorldService)
local SaveService = require(S.SaveService)
local RemoteService = require(S.RemoteService)
local StateService = require(S.StateService)

-- Инициализация состояния
DataService.init()
MapService.buildGraph()
MapService.initTerritories()
MapService.buildVisuals()
TerritoryService.recalcAll()

-- Создание стартовых AI-государств (равные условия: те же 2 территории, ресурсы, армия)
local AI_DIFFS = { "Easy", "Normal", "Normal", "Hard", "Normal", "Legendary" }
for i = 1, Config.AI_NATION_COUNT do
	local name = Config.NATION_NAMES[i] or ("AI Nation " .. tostring(i))
	local color = Config.NATION_COLORS[i] or Color3.fromRGB(140, 140, 140)
	local nation = DataService.createNation(name, color, nil, true, AI_DIFFS[i] or Config.DEFAULT_DIFFICULTY)
	local startId = DataService.claimStartSlot()
	TerritoryService.assignStartTerritories(nation, startId)
	for _, utype in ipairs(Config.UNIT_ORDER) do
		local cnt = Config.START_ARMY[utype]
		if cnt ~= nil and cnt > 0 then
			ArmyService.recruitStartArmy(nation, utype, cnt, startId)
		end
	end
	nation.started = true
end

-- Базовый доход эталонной стартовой пары (территории 1 и 2) для выравнивания игроков
local baseline: { [string]: number } = {}
for _, key in ipairs(Config.RESOURCES) do baseline[key] = 0 end
local baseUpkeep = 0
for _, id in ipairs({ 1, 2 }) do
	local terr = MapService.getTerritory(id)
	if terr ~= nil then
		for _, key in ipairs(Config.RESOURCES) do
			baseline[key] += terr.income[key] or 0
		end
		baseUpkeep += terr.upkeep
	end
end
DataService.BASELINE_INCOME = baseline
DataService.BASELINE_UPKEEP = baseUpkeep

-- Равные стартовые условия для всех: AI и игроки получают одинаковый чистый доход
for _, nation in pairs(DataService.nations) do
	TerritoryService.equalizeStartIncome(nation, baseline, baseUpkeep)
end

-- Регистрация всех RemoteEvent
RemoteService.connect()
SaveService.acquireSessionLock()

EventService.push("system", "World Fronts: 2006 initialized (" .. tostring(#Config.MAP) .. " territories)", nil)

-- Старт раунда через короткую подготовку
task.delay(2, function()
	if WorldService.state == "Preparing" then
		WorldService.startRound()
		StateService.pushAll()
	end
end)

-- Сохранение при закрытии сервера
game:BindToClose(function()
	for _, player in ipairs(Players:GetPlayers()) do
		local nation = DataService.getNationByUser(player.UserId)
		if nation ~= nil then
			SaveService.save(player.UserId, SaveService.serializeNation(nation))
		end
	end
	SaveService.releaseSessionLock()
end)

-- Экспорт сервисов для TestCommands и InternalChecks (через ServerStorage)
local ServerStorage = game:GetService("ServerStorage")
local servicesFolder = ServerStorage:FindFirstChild("Services")
if servicesFolder == nil then
	servicesFolder = Instance.new("Folder")
	servicesFolder.Name = "Services"
	servicesFolder.Parent = ServerStorage
end
local function ref(name: string, mod: any)
	local f = Instance.new("Folder")
	f.Name = name
	f:SetAttribute("Loaded", true)
	f.Parent = servicesFolder
end
for _, pair in ipairs({
	{ "DataService", DataService }, { "MapService", MapService }, { "TerritoryService", TerritoryService },
	{ "EconomyService", EconomyService }, { "BuildingService", BuildingService }, { "ArmyService", ArmyService },
	{ "CombatService", CombatService }, { "WarService", WarService }, { "ProposalService", ProposalService },
	{ "AdvisorService", AdvisorService }, { "AllianceService", AllianceService }, { "DiplomacyService", DiplomacyService },
	{ "AIService", AIService }, { "EventService", EventService }, { "WorldService", WorldService },
	{ "SaveService", SaveService }, { "RemoteService", RemoteService }, { "StateService", StateService },
}) do
	ref(pair[1], pair[2])
end

print("[WorldFronts2006] Server ready. Nations:", #DataService.allNations())
