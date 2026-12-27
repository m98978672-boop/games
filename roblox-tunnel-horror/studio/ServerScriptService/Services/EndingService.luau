--!strict
--[[
	EndingService — этап 5: концовки, жизни команды, экран результатов, респавн в матче.

	Куда положить: ServerScriptService/GameServer/Services/EndingService  (ModuleScript)

	Как получаются концовки (тексты берутся из StarterGui/EndingScreenUI/EndingsData/Ending_N):
		1 «Эвакуация»        — выйти через Exit_True с документами команды;
		2 «Похоронить туннели» — заложить C4 на опоре, дождаться взрыва и выйти через Exit_True;
		3 «Снять проклятие»   — собрать 3 записки и уничтожить CursedHeart;
		4 «Предательство»     — выйти через Exit_True без документов;
		5 «Ложный выход»      — войти в Exit_False (там ждёт засада).
	Плюс поражение: у команды кончились жизни (по Config.STAGE5.endings.lives на игрока).

	Что делает модуль:
		• биндит ExitTrigger и следит за смертями/жизнями;
		• респавнит выживших внутри матча на поверхности и выдаёт снаряжение заново;
		• по концовке останавливает ИИ, собирает статистику и рассылает Remotes/TriggerEnding;
		• хранит открытые концовки (DataStore, в Studio без API тихо пропускается)
		  и отдаёт их через Remotes/GetUnlockedEndings.
]]

local Players = game:GetService("Players")
local CollectionService = game:GetService("CollectionService")
local DataStoreService = game:GetService("DataStoreService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local StarterGui = game:GetService("StarterGui")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = require(script.Parent:WaitForChild("PlayerState"))
local LoadoutService = require(script.Parent:WaitForChild("LoadoutService"))
local MatchService = require(script.Parent:WaitForChild("MatchService"))
local WorldService = require(script.Parent:WaitForChild("WorldService"))
local EnemyService = require(script.Parent:WaitForChild("EnemyService"))
local MonsterService = require(script.Parent:WaitForChild("MonsterService"))
local TeamService = require(script.Parent:WaitForChild("TeamService"))

local EndingService = {}

local S5 = Config.STAGE5
local E = S5.endings

export type EndingInfo = {
	id: number,
	title: string,
	description: string,
}

export type LobbyApi = {
	returnToLobby: () -> (),
}

local lobbyApi: LobbyApi? = nil
local unlocked: { [number]: boolean } = {}
local resultsSkip: boolean = false
local finished: boolean = false
local matchStartedAt: number = 0
local store: DataStore? = nil
local watchedCharacters: { [Model]: boolean } = {}
local respawnThreads: { [Player]: number } = {}

-- ---------------------------------------------------------------- данные концовок
local function endingConfig(endingId: number): Configuration?
	local gui = StarterGui:FindFirstChild("EndingScreenUI")
	local data = if gui ~= nil then gui:FindFirstChild("EndingsData") else nil
	local config = if data ~= nil then data:FindFirstChild("Ending_" .. endingId) else nil
	if config ~= nil and config:IsA("Configuration") then
		return config
	end
	return nil
end

local function endingInfo(endingId: number): EndingInfo
	local config = endingConfig(endingId)
	if config ~= nil then
		return {
			id = endingId,
			title = tostring(config:GetAttribute("Title") or ("Концовка " .. endingId)),
			description = tostring(config:GetAttribute("Description") or ""),
		}
	end
	return { id = endingId, title = "Концовка " .. endingId, description = "" }
end

local function countUnlocked(): number
	local count = 0
	for _ in pairs(unlocked) do
		count += 1
	end
	return count
end

local function unlockedList(): { number }
	local list: { number } = {}
	for id in pairs(unlocked) do
		table.insert(list, id)
	end
	table.sort(list)
	return list
end

local function refreshBoard(): ()
	local board = Workspace:FindFirstChild("EndingsBoard", true)
	if board ~= nil then
		board:SetAttribute("Unlocked", countUnlocked())
	end
end

-- ---------------------------------------------------------------- сохранение
local function loadUnlocked(): ()
	if not E.saveUnlocked then
		return
	end
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore(E.dataStoreKey)
	end)
	if not ok then
		warn("[EndingService] DataStore недоступен (Studio без API) — концовки только в памяти")
		return
	end
	store = result
	local loaded, data = pcall(function()
		return (result :: DataStore):GetAsync("global")
	end)
	if loaded and typeof(data) == "table" then
		for _, id in ipairs(data :: { any }) do
			local number = tonumber(id)
			if number ~= nil then
				unlocked[number] = true
			end
		end
	end
	refreshBoard()
end

local function saveUnlocked(): ()
	if not E.saveUnlocked or store == nil then
		return
	end
	pcall(function()
		(store :: DataStore):SetAsync("global", unlockedList())
	end)
end

-- ---------------------------------------------------------------- статистика
local function collectStats(): { any }
	local roster: { any } = {}
	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil and state.inMatch then
			table.insert(roster, {
				name = player.DisplayName,
				kills = state.kills,
				deaths = state.deaths,
				lives = math.max(0, state.lives),
				alive = PlayerState.isAlive(state),
			})
		end
	end
	return roster
end

-- ---------------------------------------------------------------- финал
local function stopWorld(): ()
	EnemyService.despawnAll()
	MonsterService.despawnNow()
end

local function finish(endingId: number?, reason: string?): ()
	if finished then
		return
	end
	finished = true
	resultsSkip = false

	stopWorld()

	local info: EndingInfo
	if endingId ~= nil then
		info = endingInfo(endingId)
		unlocked[endingId] = true
		saveUnlocked()
		refreshBoard()
	else
		info = {
			id = 0,
			title = "Все погибли",
			description = "Туннели Кути забрали всю команду. Никто не вышел к свету.",
		}
	end

	local elapsed = if matchStartedAt > 0 then math.floor(os.clock() - matchStartedAt) else 0
	Net.triggerEnding():FireAllClients({
		kind = "ending",
		endingId = info.id,
		title = info.title,
		description = info.description,
		reason = reason,
		elapsed = elapsed,
		stats = collectStats(),
		progress = countUnlocked() .. "/5",
		unlocked = unlockedList(),
	})
	Net.notifyAll("Финал: " .. info.title, "info")
	print("[EndingService] концовка " .. info.id .. " («" .. info.title .. "»), причина: " .. tostring(reason))

	-- Кнопка возврата должна сокращать паузу, а не только менять флаг.
	-- Проверяем флаг небольшими шагами, чтобы не блокировать сервер на все 9 секунд.
	local deadline = os.clock() + E.resultsSeconds
	while finished and os.clock() < deadline do
		task.wait(0.2)
		if resultsSkip then
			break
		end
	end
	if not finished then
		return
	end
	finished = false
	resultsSkip = false
	matchStartedAt = 0
	local lobby = lobbyApi
	if lobby ~= nil then
		lobby.returnToLobby()
	end
end

-- Кнопка «Вернуться в лобби» на экране концовки: не ждём полный таймер результатов.
function EndingService.skipResults(): boolean
	if not finished then
		return false
	end
	resultsSkip = true
	return true
end

-- ---------------------------------------------------------------- жизни и респавн
local function aliveInMatch(): number
	local count = 0
	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil and state.inMatch and state.lives > 0 then
			count += 1
		end
	end
	return count
end

local function anyAlive(): boolean
	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil and state.inMatch and PlayerState.isAlive(state) then
			return true
		end
	end
	return false
end

local function respawnPlayer(player: Player, slot: number): ()
	local state = PlayerState.tryGet(player)
	if state == nil or not state.inMatch then
		return
	end
	PlayerState.respawn(state)
	MatchService.teleport(player, WorldService.getSurfaceSpawn(slot, 1))
	LoadoutService.give(player)
	Net.notify(player, "Вы выбираетесь обратно к входу в туннель (" .. state.lives .. " жизн.)", "info")
end

local function onDied(player: Player): ()
	local state = PlayerState.tryGet(player)
	if state == nil or not state.inMatch then
		return
	end

	state.deaths += 1
	state.lives = math.max(0, state.lives - 1)
	state.bleeding = false
	PlayerState.broadcast(state, true)
	MonsterService.despawnNow()

	if state.lives <= 0 then
		Net.notify(player, "Жизни кончились — вы больше не возродитесь в этом матче", "error")
	else
		respawnThreads[player] = (respawnThreads[player] or 0) + 1
		local thread = respawnThreads[player]
		task.delay(E.respawnDelay, function()
			if respawnThreads[player] ~= thread then
				return
			end
			local current = PlayerState.tryGet(player)
			if current == nil or not current.inMatch or current.lives <= 0 then
				return
			end
			respawnPlayer(player, 1)
		end)
	end

	-- поражение: живых с запасом жизней не осталось
	task.delay(1, function()
		if aliveInMatch() <= 0 and not anyAlive() then
			finish(nil, "teamWipe")
		end
	end)
end

local function watchCharacter(player: Player, character: Model): ()
	if watchedCharacters[character] then
		return
	end
	watchedCharacters[character] = true
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if humanoid == nil then
		humanoid = character:WaitForChild("Humanoid", 10) :: Humanoid?
	end
	if humanoid == nil then
		return
	end
	(humanoid :: Humanoid).Died:Connect(function()
		onDied(player)
	end)
end

-- ---------------------------------------------------------------- выходы
local function endingForExit(exitType: string): number
	if exitType == "False" then
		return 5
	end
	if TeamService.isBlastDone() then
		return 2
	end
	local flags = TeamService.flags()
	if flags.hasDocs then
		return 1
	end
	return 4
end

local function bindExit(instance: Instance): ()
	if instance:GetAttribute("ExitBound") == true then
		return
	end
	local part: BasePart? = if instance:IsA("BasePart") then instance else instance:FindFirstChildWhichIsA("BasePart", true)
	if part == nil then
		return
	end
	instance:SetAttribute("ExitBound", true)
	local exitPart: BasePart = part :: BasePart
	exitPart.Touched:Connect(function(hit: BasePart)
		if finished then
			return
		end
		local character = hit.Parent
		if character == nil then
			return
		end
		local player = Players:GetPlayerFromCharacter(character)
		if player == nil then
			return
		end
		local state = PlayerState.tryGet(player)
		if state == nil or not state.inMatch or not PlayerState.isAlive(state) then
			return
		end
		local exitType = tostring(instance:GetAttribute("ExitType") or "True")
		finish(endingForExit(exitType), "exit:" .. exitType)
	end)
end

function EndingService.init(lobby: LobbyApi, matchApi: {
	onMatchStart: (callback: (roster: { any }, mode: Config.LobbyMode) -> ()) -> (),
	onMatchEnd: (callback: () -> ()) -> (),
}): ()
	lobbyApi = lobby
	-- респавн персонажа совпадает с задержкой возрождения в матче:
	-- EndingService.teleport ждёт нового персонажа, поэтому таймеры не расходятся
	Players.RespawnTime = math.max(3, E.respawnDelay)
	loadUnlocked()

	for _, instance in ipairs(CollectionService:GetTagged("ExitTrigger")) do
		bindExit(instance)
	end
	CollectionService:GetInstanceAddedSignal("ExitTrigger"):Connect(bindExit)

	TeamService.onEvent(function(event)
		if event.kind == "heart" then
			finish(3, "heart")
		end
	end)

	Net.getUnlockedEndings().OnServerInvoke = function(_player: Player)
		return { unlocked = unlockedList(), count = countUnlocked(), total = 5 }
	end

	local function watchPlayer(player: Player)
		player.CharacterAdded:Connect(function(character: Model)
			watchCharacter(player, character)
		end)
		if player.Character ~= nil then
			watchCharacter(player, player.Character)
		end
	end
	Players.PlayerAdded:Connect(watchPlayer)
	for _, player in ipairs(Players:GetPlayers()) do
		watchPlayer(player)
	end
	Players.PlayerRemoving:Connect(function(player: Player)
		respawnThreads[player] = nil
	end)

	matchApi.onMatchStart(function()
		finished = false
		matchStartedAt = os.clock()
		for _, player in ipairs(Players:GetPlayers()) do
			respawnThreads[player] = (respawnThreads[player] or 0) + 1
		end
	end)

	matchApi.onMatchEnd(function()
		matchStartedAt = 0
		finished = false
	end)

	print("[EndingService] готов: жизней " .. E.lives .. ", респавн через " .. E.respawnDelay
		.. " c, открыто концовок " .. countUnlocked() .. "/5")
end

return EndingService
