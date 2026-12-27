--!strict
--[[
	LobbyService — комната ожидания до 4 игроков: режим (Только друзья / Открытое),
	готовность, таймер 15 секунд, «Старт сейчас» для хоста, передача хоста при выходе,
	телепорт ко входу в туннель через MatchService.

	Куда положить: ServerScriptService/Services/LobbyService  (ModuleScript)

	Схема данных: единственный источник правды — сервер. Клиент видит только Snapshot,
	который собирается здесь же (buildSnapshot) и рассылается пакетом kind = "state".
	Никакой клиент не может включить матч, изменить чужую готовность или режим.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local AntiExploit = require(script.Parent:WaitForChild("AntiExploit"))
local WorldService = require(script.Parent:WaitForChild("WorldService"))

local LobbyService = {}

export type Member = {
	userId: number,
	player: Player,
	ready: boolean,
	joinedAt: number,
}

export type RosterMember = {
	player: Player,
	userId: number,
	slot: number,
	ready: boolean,
}

-- Подмножество MatchService, которое нужно лобби (чтобы не было циклического require).
export type MatchApi = {
	start: (roster: { any }, mode: Config.LobbyMode, onComplete: (boolean, string?) -> ()) -> (),
	returnToLobby: (roster: { any }, onComplete: (() -> ())?) -> (),
	isInMatch: () -> boolean,
}

local matchApi: MatchApi? = nil

local members: { [number]: Member } = {}
local order: { number } = {}
local mode: Config.LobbyMode = Config.LOBBY.defaultMode
local phase: Config.Phase = "Idle"
local hostUserId: number? = nil
local countdownEndsAt: number? = nil
local countdownToken: number = 0
local dirty: boolean = false
-- Дополнительные команды от других сервисов (этап 5: «returnFromEnding» у EndingService).
-- Нужны, чтобы EndingService не делал require LobbyService (иначе циклическая зависимость).
local extraHandlers: { [string]: (Player) -> boolean } = {}
local startedAt: number? = nil

local function now(): number
	return Workspace:GetServerTimeNow()
end

local function api(): MatchApi
	local resolved = matchApi
	assert(resolved ~= nil, "[LobbyService] init(matchService) не вызывался")
	return resolved
end

-- ------------------------------------------------------------------ снимок состояния
local function buildSnapshot(): Config.Snapshot
	local list: { Config.MemberPublic } = {}
	for index, userId in ipairs(order) do
		local member = members[userId]
		if member ~= nil and member.player.Parent == Players then
			table.insert(list, {
				userId = member.userId,
				name = member.player.Name,
				displayName = member.player.DisplayName,
				ready = member.ready,
				isHost = member.userId == hostUserId,
				slot = index,
			})
		end
	end

	return {
		phase = phase,
		mode = mode,
		hostUserId = hostUserId,
		members = list,
		countdownEndsAt = countdownEndsAt,
		serverTime = now(),
		maxPlayers = Config.MAX_PLAYERS,
		minPlayers = Config.MIN_PLAYERS_TO_START,
		canStartNow = #order >= Config.HOST_START_MIN_PLAYERS,
	}
end

local function broadcast(): ()
	dirty = false
	Net.broadcastState(buildSnapshot())
end

function LobbyService.markDirty(): ()
	if dirty then
		return
	end
	dirty = true
	task.defer(broadcast)
end

local function notify(player: Player, text: string, tone: Config.NoticeTone?): ()
	Net.notify(player, text, tone)
end

local function notifyAll(text: string, tone: Config.NoticeTone?): ()
	Net.notifyAll(text, tone)
end

-- ------------------------------------------------------------------ таймер готовности
local function allReady(): boolean
	if #order == 0 then
		return false
	end
	for _, userId in ipairs(order) do
		local member = members[userId]
		if member ~= nil and member.player.Parent == Players and not member.ready then
			return false
		end
	end
	return true
end

local function activeCount(): number
	local count = 0
	for _, userId in ipairs(order) do
		local member = members[userId]
		if member ~= nil and member.player.Parent == Players then
			count += 1
		end
	end
	return count
end

local function cancelCountdown(): ()
	countdownToken += 1
	if countdownEndsAt ~= nil then
		countdownEndsAt = nil
		LobbyService.markDirty()
	end
end

local function startCountdown(): ()
	if countdownEndsAt ~= nil then
		return
	end
	if activeCount() < Config.MIN_PLAYERS_TO_START then
		return
	end
	if not allReady() then
		return
	end
	if phase ~= "Idle" and phase ~= "Waiting" then
		return
	end

	countdownToken += 1
	local token = countdownToken
	countdownEndsAt = now() + Config.READY_COUNTDOWN
	LobbyService.markDirty()

	task.spawn(function()
		while countdownToken == token and countdownEndsAt ~= nil do
			local left = (countdownEndsAt :: number) - now()
			if left <= 0 then
				break
			end
			task.wait(math.min(0.2, left))
		end
		if countdownToken ~= token then
			return
		end
		countdownEndsAt = nil
		if not allReady() then
			LobbyService.markDirty()
			return
		end
		LobbyService.startMatch(false)
	end)
end

local function reevaluateCountdown(): ()
	if phase == "Loading" or phase == "InMatch" then
		return
	end
	if allReady() and activeCount() >= Config.MIN_PLAYERS_TO_START then
		startCountdown()
	else
		cancelCountdown()
	end
end

-- ------------------------------------------------------------------ состав лобби
function LobbyService.isMember(player: Player): boolean
	return members[player.UserId] ~= nil
end

function LobbyService.getSlot(player: Player): number
	for index, userId in ipairs(order) do
		if userId == player.UserId then
			return index
		end
	end
	return 0
end

function LobbyService.getPhase(): Config.Phase
	return phase
end

function LobbyService.isInMatch(): boolean
	return phase == "InMatch" or phase == "Loading"
end

local function isFriendsWithHost(player: Player): boolean
	local hostId = hostUserId
	if hostId == nil or hostId == player.UserId then
		return true
	end
	if RunService:IsStudio() then
		return true -- в Studio друзей нет, иначе не протестировать режим «Только друзья»
	end
	local ok, result = pcall(function()
		return player:IsFriendsWith(hostId)
	end)
	if not ok then
		warn("[LobbyService] IsFriendsWith упал: " .. tostring(result))
		return false
	end
	return result == true
end

function LobbyService.join(player: Player): (boolean, string?)
	if members[player.UserId] ~= nil then
		return true, nil
	end
	if phase == "Loading" or phase == "InMatch" then
		return false, "Матч уже идёт — дождитесь возврата в лобби"
	end
	if #order >= Config.MAX_PLAYERS then
		return false, "Лобби заполнено (4/4)"
	end
	if mode == "Friends" and hostUserId ~= nil and not isFriendsWithHost(player) then
		return false, "Это лобби только для друзей хоста"
	end

	local member: Member = {
		userId = player.UserId,
		player = player,
		ready = false,
		joinedAt = now(),
	}
	members[player.UserId] = member
	table.insert(order, player.UserId)
	if hostUserId == nil then
		hostUserId = player.UserId
	end

	local slot = #order
	notifyAll(player.DisplayName .. " присоединился (" .. slot .. "/" .. Config.MAX_PLAYERS .. ")", "info")
	LobbyService.markDirty()
	return true, nil
end

function LobbyService.leave(player: Player, silent: boolean?): boolean
	if members[player.UserId] == nil then
		return false
	end
	members[player.UserId] = nil
	for index = #order, 1, -1 do
		if order[index] == player.UserId then
			table.remove(order, index)
		end
	end

	if hostUserId == player.UserId then
		local nextHost = order[1]
		hostUserId = nextHost
		local newHost = if nextHost ~= nil then Players:GetPlayerByUserId(nextHost) else nil
		if newHost ~= nil then
			notifyAll(newHost.DisplayName .. " теперь хост лобби", "info")
		end
	end

	if not silent then
		notifyAll(player.DisplayName .. " вышел из лобби", "warn")
	end
	reevaluateCountdown()
	LobbyService.markDirty()
	return true
end

function LobbyService.setReady(player: Player, ready: boolean): (boolean, string?)
	local member = members[player.UserId]
	if member == nil then
		return false, "Сначала войдите в лобби"
	end
	if phase ~= "Idle" and phase ~= "Waiting" then
		return false, "Матч уже идёт"
	end
	if member.ready == ready then
		return true, nil
	end
	member.ready = ready
	reevaluateCountdown()
	LobbyService.markDirty()
	return true, nil
end

function LobbyService.toggleReady(player: Player): (boolean, string?)
	local member = members[player.UserId]
	if member == nil then
		return LobbyService.join(player)
	end
	return LobbyService.setReady(player, not member.ready)
end

function LobbyService.setMode(player: Player, requested: Config.LobbyMode): (boolean, string?)
	if hostUserId ~= player.UserId then
		return false, "Менять режим может только хост"
	end
	if phase ~= "Idle" and phase ~= "Waiting" then
		return false, "Матч уже идёт"
	end
	if mode == requested then
		return true, nil
	end
	mode = requested
	cancelCountdown()
	for _, userId in ipairs(order) do
		local member = members[userId]
		if member ~= nil then
			member.ready = false -- смена правил сбрасывает готовность
		end
	end
	notifyAll("Режим лобби: " .. (if requested == "Friends" then "Только друзья" else "Открытое"), "info")
	LobbyService.markDirty()
	return true, nil
end

-- ------------------------------------------------------------------ старт матча
function LobbyService.startMatch(force: boolean): boolean
	if phase ~= "Idle" and phase ~= "Waiting" then
		return false
	end
	if activeCount() == 0 then
		return false
	end
	if not force and not allReady() then
		return false
	end

	local roster: { RosterMember } = {}
	for _, userId in ipairs(order) do
		local member = members[userId]
		if member ~= nil and member.player.Parent == Players then
			table.insert(roster, {
				player = member.player,
				userId = member.userId,
				slot = #roster + 1,
				ready = member.ready,
			})
		end
	end
	if #roster == 0 then
		return false
	end

	phase = "Loading"
	startedAt = now()
	countdownEndsAt = nil
	countdownToken += 1
	LobbyService.markDirty()
	notifyAll("Матч начинается: " .. #roster .. " игрок(ов) спускаются к туннелям", "info")

	api().start(roster, mode, function(ok: boolean, reason: string?)
		if ok then
			phase = "InMatch"
		else
			phase = "Waiting"
			startedAt = nil
			notifyAll(reason or "Не удалось начать матч", "error")
		end
		LobbyService.markDirty()
	end)
	return true
end

function LobbyService.requestStart(player: Player): (boolean, string?)
	if hostUserId ~= player.UserId then
		return false, "Запускать матч может только хост"
	end
	if phase ~= "Idle" and phase ~= "Waiting" then
		return false, "Матч уже идёт"
	end
	if activeCount() < Config.HOST_START_MIN_PLAYERS then
		return false, "Некого запускать — в лобби пусто"
	end
	if not LobbyService.startMatch(true) then
		return false, "Старт не удался"
	end
	return true, nil
end

-- Возврат после матча (этапы 2–5: смерть команды, концовка, отладка).
function LobbyService.returnToLobby(): ()
	if phase ~= "InMatch" and phase ~= "Loading" then
		return
	end
	phase = "Loading"
	for _, userId in ipairs(order) do
		local member = members[userId]
		if member ~= nil then
			member.ready = false
		end
	end
	LobbyService.markDirty()

	local roster: { RosterMember } = {}
	for _, userId in ipairs(order) do
		local member = members[userId]
		if member ~= nil and member.player.Parent == Players then
			table.insert(roster, {
				player = member.player,
				userId = member.userId,
				slot = #roster + 1,
				ready = false,
			})
		end
	end

	api().returnToLobby(roster, function()
		phase = "Waiting"
		startedAt = nil
		countdownEndsAt = nil
		countdownToken += 1
		LobbyService.markDirty()
	end)
end

function LobbyService.addCommandHandler(action: string, handler: (Player) -> boolean): ()
	extraHandlers[action] = handler
end

-- ------------------------------------------------------------------ команды с клиента
local function handleCommand(player: Player, payload: unknown): ()
	local data = AntiExploit.table(payload)
	if data == nil then
		warn("[LobbyService] " .. player.Name .. " прислал не таблицу в LobbyAction")
		return
	end
	local action = AntiExploit.string(data.action, 24)
	if action == nil then
		return
	end

	if action == "join" then
		local ok, reason = LobbyService.join(player)
		if not ok then
			notify(player, reason or "Не удалось войти в лобби", "warn")
		end
	elseif action == "leave" then
		LobbyService.leave(player, false)
	elseif action == "toggleReady" then
		local ok, reason = LobbyService.toggleReady(player)
		if not ok then
			notify(player, reason or "Не удалось изменить готовность", "warn")
		end
	elseif action == "startNow" then
		local ok, reason = LobbyService.requestStart(player)
		if not ok then
			notify(player, reason or "Старт недоступен", "warn")
		end
	elseif action == "setMode" then
		local requested = AntiExploit.oneOf(data.value, { "Friends", "Public" })
		if requested == nil then
			return
		end
		local ok, reason = LobbyService.setMode(player, requested :: Config.LobbyMode)
		if not ok then
			notify(player, reason or "Не удалось сменить режим", "warn")
		end
	elseif action == "state" then
		if AntiExploit.consume(player, "state", 1) then
			Net.lobbyAction():FireClient(player, { kind = "state", snapshot = buildSnapshot() })
		end
	else
		local extra = extraHandlers[action]
		if extra ~= nil then
			extra(player)
		else
			warn("[LobbyService] " .. player.Name .. " прислал неизвестную команду: " .. action)
		end
	end
end

-- ------------------------------------------------------------------ инициализация
function LobbyService.init(matchService: MatchApi): ()
	matchApi = matchService
	phase = "Idle"

	Net.lobbyAction().OnServerEvent:Connect(function(player: Player, payload: unknown)
		if not AntiExploit.consume(player, "lobby", 1) then
			return
		end
		handleCommand(player, payload)
	end)

	Net.getLobbyState().OnServerInvoke = function(player: Player): Config.Snapshot
		if not AntiExploit.consume(player, "state", 1) then
			return buildSnapshot()
		end
		return buildSnapshot()
	end

	Players.PlayerRemoving:Connect(function(player: Player)
		LobbyService.leave(player, true)
		AntiExploit.forget(player)
	end)

	Players.PlayerAdded:Connect(function(player: Player)
		task.defer(function()
			if Config.LOBBY.autoJoin then
				local ok, reason = LobbyService.join(player)
				if not ok and reason ~= nil then
					notify(player, reason, "warn")
				end
			end
		end)
	end)

	WorldService.bindLobbyPrompt(function(player: Player)
		local ok, reason = LobbyService.join(player)
		if not ok then
			notify(player, reason or "Не удалось войти в лобби", "warn")
		else
			notify(player, "Вы в лобби: нажмите «Готов» в панели снизу", "info")
		end
	end)

	print("[LobbyService] готов: режим " .. mode .. ", максимум " .. Config.MAX_PLAYERS .. " игроков")
end

return LobbyService
