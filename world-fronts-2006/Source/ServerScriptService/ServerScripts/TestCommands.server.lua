--!strict
-- World Fronts: 2006 — ServerScripts/TestCommands.server.lua
-- Отладочные команды. Доступны ТОЛЬКО в Studio при Config.DEV_MODE = true.
-- Все команды вызывают те же безопасные серверные сервисы (не обходят валидацию).
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ServerStorage = game:GetService("ServerStorage")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TextChatService = game:GetService("TextChatService")

local Config = require(ReplicatedStorage.Shared.Config)
local S = script.Parent.Parent.ServerModules
local DataService = require(S.DataService)
local MapService = require(S.MapService)
local TerritoryService = require(S.TerritoryService)
local EconomyService = require(S.EconomyService)
local ArmyService = require(S.ArmyService)
local CombatService = require(S.CombatService)
local ProposalService = require(S.ProposalService)
local WorldService = require(S.WorldService)
local SaveService = require(S.SaveService)
local StateService = require(S.StateService)
local AIService = require(S.AIService)
local EventService = require(S.EventService)
local InternalChecks = require(S.InternalChecks)

local ENABLED = Config.DEV_MODE and RunService:IsStudio()
if not ENABLED then
	-- В опубликованной игре модуль неактивен: команд нет, поверхность атаки отсутствует
	return
end

local aiEnabled = true
local debugOwners: { [number]: boolean } = {}

local function reply(player: Player, text: string): boolean
	EventService.push("debug", text, nil)
	print("[TestCommands] -> " .. player.Name .. ": " .. text)
	return true
end

local function parseAmount(word: string?): number
	local n = tonumber(word or "")
	if n == nil then return 100 end
	return math.clamp(math.floor(n), 0, 1000000)
end

local function nationOf(player: Player): any
	return DataService.getNationByUser(player.UserId)
end

local function freeTerritory(): number?
	for _, t in ipairs(MapService.allTerritories()) do
		if t.ownerId == nil then return t.id end
	end
	return nil
end

local commands: { [string]: (Player, { string }) -> any } = {}

commands["givegold"] = function(player, args)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	local amount = parseAmount(args[2])
	EconomyService.grant(nation, { Gold = amount, Materials = math.floor(amount / 2) })
	reply(player, string.format("granted Gold=%d Materials=%d", amount, math.floor(amount / 2)))
	StateService.pushFull(player)
end

commands["giveterritory"] = function(player, args)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	local id = tonumber(args[2] or "")
	local terr = id ~= nil and MapService.getTerritory(id) or nil
	if terr == nil then
		local free = freeTerritory()
		if free == nil then return reply(player, "no free territory") end
		terr = MapService.getTerritory(free)
	end
	local oldOwner = terr.ownerId ~= nil and DataService.getNation(terr.ownerId) or nil
	TerritoryService.capture(terr, nation, oldOwner)
	reply(player, "captured " .. terr.name)
	StateService.pushFull(player)
end

commands["tp"] = function(player, args)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	local id = tonumber(args[2] or "")
	local terr = id ~= nil and MapService.getTerritory(id) or MapService.getTerritory(nation.territories[1])
	if terr == nil then return reply(player, "no territory") end
	local char = player.Character
	local hrp = char ~= nil and char:FindFirstChild("HumanoidRootPart") :: BasePart? or nil
	if hrp ~= nil then
		hrp.CFrame = CFrame.new(terr.position.X, 6, terr.position.Z + 10)
	end
	reply(player, "teleported to " .. terr.name)
end

commands["spawnarmy"] = function(player, args)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	local unit = args[2] or "Infantry"
	if Config.UNITS[unit] == nil then return reply(player, "unknown unit") end
	local count = math.clamp(tonumber(args[3] or "") or 2, 1, 10)
	local at = nation.territories[1]
	local ok, reason = ArmyService.recruit(nation, unit, count, at)
	reply(player, "spawnarmy " .. unit .. ": " .. tostring(ok) .. " " .. tostring(reason))
	StateService.pushFull(player)
end

commands["simulateeconomy"] = function(player, args)
	local ticks = math.clamp(tonumber(args[2] or "") or 3, 1, 20)
	local report = nil
	for _ = 1, ticks do
		report = EconomyService.tickNation(nationOf(player), false)
	end
	local nation = nationOf(player)
	if nation ~= nil and report ~= nil then
		reply(player, string.format("economy x%d ticks: net Gold=%d upkeep=%d gold=%d",
			ticks, report.net.Gold or 0, report.totalUpkeep, nation.resources.Gold or 0))
	end
	StateService.pushFull(player)
end

commands["speedtime"] = function(player, args)
	local factor = math.clamp(tonumber(args[2] or "") or 2, 1, 10)
	Config.TIME_SCALE = factor
	reply(player, "time scale = " .. tostring(factor))
end

commands["resave"] = function(player)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	local ok = SaveService.save(player.UserId, SaveService.serializeNation(nation))
	reply(player, "saved: " .. tostring(ok) .. " (fallback=" .. tostring(SaveService.isFallback()) .. ")")
end

commands["reloadstate"] = function(player)
	local data = SaveService.load(player.UserId)
	if data == nil then return reply(player, "no saved data") end
	local nation = SaveService.restoreNation(data)
	DataService.playerToNation[player.UserId] = nation.id
	reply(player, "state restored: " .. nation.name)
	StateService.pushFull(player)
end

commands["dumpworld"] = function(player)
	local lines = { "world dump: " .. tostring(#MapService.allTerritories()) .. " territories" }
	for _, t in ipairs(MapService.allTerritories()) do
		table.insert(lines, string.format("#%d %s [%s] owner=%s status=%s gar=%d",
			t.id, t.name, t.terrType, tostring(t.ownerId), t.status, t.garrison.Infantry or 0))
	end
	for _, n in ipairs(DataService.allNations()) do
		table.insert(lines, string.format("nation %d %s terr=%d armies=%d gold=%d ai=%s",
			n.id, n.name, #n.territories, #n.armies, n.resources.Gold or 0, tostring(n.aiControlled)))
	end
	for _, line in ipairs(lines) do print("[WorldFronts2006] " .. line) end
	reply(player, string.format("world dumped (%d lines) -> Output", #lines))
end

commands["forcecapture"] = function(player, args)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	local id = tonumber(args[2] or "")
	local terr = id ~= nil and MapService.getTerritory(id) or nil
	if terr == nil then
		local free = freeTerritory()
		if free == nil then return reply(player, "no target") end
		terr = MapService.getTerritory(free)
	end
	local oldOwner = terr.ownerId ~= nil and DataService.getNation(terr.ownerId) or nil
	TerritoryService.capture(terr, nation, oldOwner)
	reply(player, "force captured " .. terr.name)
	StateService.pushFull(player)
end

commands["resetproposals"] = function(player)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	nation.proposals = {}
	nation.resolvedProposals = {}
	ProposalService.generate(nation)
	reply(player, "proposals reset")
	StateService.pushFull(player)
end

commands["setai"] = function(player, args)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	local diff = args[2] or "Normal"
	if Config.AI_DIFFICULTY[diff] == nil then return reply(player, "difficulty: Easy|Normal|Hard|Legendary") end
	nation.difficulty = diff
	nation.aiControlled = true
	reply(player, "nation switched to AI " .. diff)
end

commands["spawnenemy"] = function(player, args)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	local free = freeTerritory()
	if free == nil then return reply(player, "no free territory") end
	local enemy = DataService.createNation("Test Enemy", Color3.fromRGB(180, 70, 70), nil, true, args[2] or "Hard")
	TerritoryService.assignStartTerritories(enemy, free)
	ArmyService.recruit(enemy, "Infantry", 4, enemy.territories[1])
	reply(player, "enemy spawned at " .. MapService.getTerritory(enemy.territories[1]).name)
	StateService.pushFull(player)
end

commands["disableai"] = function(player)
	aiEnabled = false
	Config.AI_PAUSED = true
	reply(player, "AI disabled")
end

commands["enableai"] = function(player)
	aiEnabled = true
	Config.AI_PAUSED = false
	reply(player, "AI enabled")
end

commands["showdebug"] = function(player)
	local nation = nationOf(player)
	if nation == nil then return reply(player, "no nation") end
	local eval = require(S.AdvisorService).evaluate(nation)
	reply(player, string.format("debug: score=%d econ=%d army=%d terr=%d security=%d state=%s ai=%s",
		eval.total, eval.econ, eval.army, eval.territories, eval.security, WorldService.state, tostring(aiEnabled)))
	debugOwners[player.UserId] = not (debugOwners[player.UserId] or false)
	StateService.pushFull(player)
end

commands["selfcheck"] = function(player)
	local result = InternalChecks.run()
	print(string.format("[WorldFronts2006] InternalChecks: %d passed / %d failed (total %d)",
		result.passed, result.failed, result.total))
	for _, r in ipairs(result.results) do
		print(string.format("  %s %s %s", r.ok and "PASS" or "FAIL", r.name, r.detail))
	end
	reply(player, string.format("selfcheck: %d passed, %d failed", result.passed, result.failed))
end

commands["help"] = function(player)
	local names = {}
	for name in pairs(commands) do table.insert(names, name) end
	table.sort(names)
	reply(player, "commands: " .. table.concat(names, ", "))
end

-- Дополнительный канал: BindableFunction в ServerStorage для Studio Command Bar
local bridge = ServerStorage:FindFirstChild("TestCommandBridge")
if bridge == nil then
	bridge = Instance.new("BindableFunction")
	bridge.Name = "TestCommandBridge"
	bridge.Parent = ServerStorage
end
;(bridge :: BindableFunction).OnInvoke = function(line: any)
	if type(line) ~= "string" then return "usage: <command> [args]" end
	local parts = string.split(line, " ")
	local name = string.lower(parts[1] or "")
	local cmd = commands[name]
	if cmd == nil then return "unknown command" end
	local player = Players:GetPlayers()[1]
	if player == nil then return "no player in server" end
	local ok, err = pcall(cmd, player, parts)
	return ok and ("ok: " .. line) or ("error: " .. tostring(err))
end

local function handle(player: Player, message: string)
	if message:sub(1, 1) ~= "/" then return end
	local parts = string.split(message:sub(2), " ")
	local name = string.lower(parts[1] or "")
	local cmd = commands[name]
	if cmd == nil then
		reply(player, "unknown command, try /help")
		return
	end
	local ok, err = pcall(cmd, player, parts)
	if not ok then
		reply(player, "command error: " .. tostring(err))
	end
end

Players.PlayerAdded:Connect(function(player)
	player.Chatted:Connect(function(message)
		handle(player, message)
	end)
	reply(player, "DEV MODE: /help для списка тестовых команд")
end)

for _, player in ipairs(Players:GetPlayers()) do
	player.Chatted:Connect(function(message)
		handle(player, message)
	end)
end

-- Поддержка TextChatService (новый чат): команды в канале RBXGeneral
pcall(function()
	local channels = TextChatService:WaitForChild("TextChannels", 10)
	if channels ~= nil then
		local general = channels:FindFirstChild("RBXGeneral")
		if general ~= nil then
			(general :: TextChannel).OnIncomingMessage:Connect(function(message: TextChatMessage)
				local player = Players:GetPlayerByUserId(message.TextSource.UserId)
				if player ~= nil then handle(player, message.Text) end
			end)
		end
	end
end)

print("[WorldFronts2006] TestCommands enabled (Studio + DEV_MODE). Try /help")
