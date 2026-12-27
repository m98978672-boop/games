--!strict
--[[
	LobbyManager — военный хаб на 30 игроков и независимые комнаты отрядов по 1–4.

	В отличие от старого LobbyService здесь есть не одна глобальная комната, а реестр
	roomId. Хаб — это просто место, где игроки выбирают/создают комнаты. Снимок и
	ServerBrowser передаются каждому игроку отдельно, поэтому чужой пароль и чужой
	состав комнаты не реплицируются.

	Production: при GameConfig.UsePlaceTeleport=true и ненулевом MatchPlaceId каждый
	отряд получает приватный сервер через TeleportService:ReserveServer. TeleportData
	содержит roles/roleList, чтобы SoldierMorphSystem восстановил роли после переезда.
	Studio и значения по умолчанию используют MapGenerator:GenerateDungeon() и
	Map_Surface в текущем плейсе.

	Куда положить: ServerScriptService/Systems/LobbyManager (ModuleScript).
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TeleportService = game:GetService("TeleportService")
local Workspace = game:GetService("Workspace")
local CollectionService = game:GetService("CollectionService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local ServerScriptService = game:GetService("ServerScriptService")
local Services: any = nil
local directServices = ServerScriptService:FindFirstChild("Services")
local gameServer = ServerScriptService:FindFirstChild("GameServer")
if directServices ~= nil and directServices:IsA("Folder") then
	Services = directServices :: Folder
elseif gameServer ~= nil and gameServer:FindFirstChild("Services") ~= nil then
	Services = gameServer:WaitForChild("Services") :: Folder
else
	Services = script.Parent.Parent:WaitForChild("Services") :: Folder
end
local AntiExploit = require(Services:WaitForChild("AntiExploit"))
local WorldService = require(Services:WaitForChild("WorldService"))

local gameConfigModule = Shared:FindFirstChild("GameConfig") or ReplicatedStorage:FindFirstChild("GameConfig")
local GameConfig: any = if gameConfigModule ~= nil then require(gameConfigModule) else {
	MatchPlaceId = 0,
	UsePlaceTeleport = false,
	HubCapacity = 30,
	SquadSize = 4,
}

local LobbyManager = {}

export type Member = {
	userId: number,
	player: Player,
	slot: number,
	role: number,
	ready: boolean,
	joinedAt: number,
}

export type Room = {
	id: string,
	name: string,
	mode: Config.LobbyMode,
	password: string?,
	hostUserId: number?,
	members: { [number]: Member },
	order: { number },
	phase: Config.Phase,
	countdownEndsAt: number?,
	countdownToken: number,
	createdAt: number,
}

export type RosterMember = {
	player: Player,
	userId: number,
	slot: number,
	role: number,
	roleName: string,
	ready: boolean,
}

export type MatchApi = {
	start: (roster: { any }, mode: Config.LobbyMode, onComplete: (boolean, string?) -> ()) -> (),
	returnToLobby: (roster: { any }, onComplete: (() -> ())?) -> (),
	isInMatch: () -> boolean,
	sendToLobby: (player: Player, slot: number) -> boolean,
	restoreMatch: ((roster: { any }, mode: Config.LobbyMode) -> ())?,
}

local matchApi: MatchApi? = nil
local rooms: { [string]: Room } = {}
local playerRoom: { [number]: string } = {}
local nextRoomNumber: number = 1
local activeRoomId: string? = nil
local initialized: boolean = false
local extraHandlers: { [string]: (Player) -> boolean } = {}

-- Forward declarations: leaveRoom/setMode/startMatch вызываются до своего
-- текстового определения, поэтому локальные функции не должны «потеряться» в scope.
local cancelCountdown: (room: Room) -> ()
local reevaluateCountdown: (room: Room) -> ()
local startMatch: (room: Room, force: boolean) -> (boolean, string?)
local shouldUseIsolatedServer: () -> boolean
local startIsolatedServer: (room: Room, roster: { RosterMember }, onComplete: (boolean, string?) -> ()) -> ()

local function now(): number
	return Workspace:GetServerTimeNow()
end

local function api(): MatchApi
	local resolved = matchApi
	assert(resolved ~= nil, "[LobbyManager] init(matchService) не вызывался")
	return resolved
end

local function roleInfo(role: number): { id: number, template: string, name: string, title: string }
	for _, info in ipairs(Config.STAGE6.soldiers.roles) do
		if info.id == role then
			return info
		end
	end
	return { id = role, template = "Soldier_1_Lead", name = "Боец " .. role, title = "Боец" }
end

local function roleName(role: number): string
	return roleInfo(role).name .. " · " .. roleInfo(role).title
end

local function getRoom(roomId: string?): Room?
	if roomId == nil then
		return nil
	end
	return rooms[roomId]
end

local function roomOf(player: Player): Room?
	return getRoom(playerRoom[player.UserId])
end

local function playerById(userId: number): Player?
	return Players:GetPlayerByUserId(userId)
end

local function activeMembers(room: Room): { Member }
	local result: { Member } = {}
	for _, userId in ipairs(room.order) do
		local member = room.members[userId]
		if member ~= nil and member.player.Parent == Players then
			table.insert(result, member)
		end
	end
	table.sort(result, function(a: Member, b: Member): boolean
		return a.slot < b.slot
	end)
	return result
end

local function activeCount(room: Room): number
	return #activeMembers(room)
end

local function allReady(room: Room): boolean
	local list = activeMembers(room)
	if #list == 0 then
		return false
	end
	for _, member in ipairs(list) do
		if not member.ready then
			return false
		end
	end
	return true
end

local function isHost(room: Room, player: Player): boolean
	return room.hostUserId == player.UserId
end

local function firstFreeSlot(room: Room): number?
	local used: { [number]: boolean } = {}
	for _, member in pairs(room.members) do
		used[member.slot] = true
	end
	for slot = 1, Config.SQUAD_SIZE do
		if not used[slot] then
			return slot
		end
	end
	return nil
end

local function normalizePassword(value: unknown): string?
	if value == nil or value == "" then
		return nil
	end
	if typeof(value) ~= "string" then
		return nil
	end
	local digits = string.gsub(value, "%D", "")
	if #digits ~= Config.LOBBY.passwordLength or digits ~= value then
		return nil
	end
	return digits
end

local function notify(player: Player, text: string, tone: Config.NoticeTone?): ()
	Net.notify(player, text, tone)
end

local function notifyRoom(room: Room, text: string, tone: Config.NoticeTone?): ()
	for _, member in ipairs(activeMembers(room)) do
		notify(member.player, text, tone)
	end
end

-- ------------------------------------------------------------------ снимки и браузер
local function publicMember(member: Member, room: Room): Config.MemberPublic
	local info = roleInfo(member.role)
	return {
		userId = member.userId,
		name = member.player.Name,
		displayName = member.player.DisplayName,
		ready = member.ready,
		isHost = room.hostUserId == member.userId,
		slot = member.slot,
		role = member.role,
		roleName = info.name .. " · " .. info.title,
	}
end

local function buildSnapshot(room: Room?, player: Player?): Config.Snapshot
	local list: { Config.MemberPublic } = {}
	local phase: Config.Phase = "Idle"
	local mode: Config.LobbyMode = Config.LOBBY.defaultMode
	local hostUserId: number? = nil
	local countdownEndsAt: number? = nil
	local roomId: string? = nil
	local roomName: string? = nil
	local passwordRequired: boolean? = nil
	local canStartNow = false
	if room ~= nil then
		phase = room.phase
		mode = room.mode
		hostUserId = room.hostUserId
		countdownEndsAt = room.countdownEndsAt
		roomId = room.id
		roomName = room.name
		passwordRequired = room.password ~= nil
		for _, member in ipairs(activeMembers(room)) do
			table.insert(list, publicMember(member, room))
		end
		canStartNow = player ~= nil and isHost(room, player)
			and #list >= Config.HOST_START_MIN_PLAYERS
			and (phase == "Idle" or phase == "Waiting")
	end
	return {
		phase = phase,
		mode = mode,
		hostUserId = hostUserId,
		members = list,
		countdownEndsAt = countdownEndsAt,
		serverTime = now(),
		maxPlayers = Config.SQUAD_SIZE,
		minPlayers = Config.MIN_PLAYERS_TO_START,
		canStartNow = canStartNow,
		roomId = roomId,
		roomName = roomName,
		passwordRequired = passwordRequired,
		hubCapacity = Config.HUB_MAX_PLAYERS,
	}
end

local function sendState(player: Player): ()
	if player.Parent ~= Players then
		return
	end
	Net.lobbyAction():FireClient(player, {
		kind = "state",
		snapshot = buildSnapshot(roomOf(player), player),
	})
end

local function sendRoomState(room: Room): ()
	for _, member in ipairs(activeMembers(room)) do
		sendState(member.player)
	end
end

local function isFriendsWithAsync(player: Player, hostUserId: number): boolean
	if hostUserId == player.UserId then return true end
	-- Production использует именно асинхронный Roblox API. В Studio API друзей
	-- часто недоступен, поэтому там разрешаем локальное тестирование режима.
	local ok, result = pcall(function()
		return player:IsFriendsWithAsync(hostUserId)
	end)
	if not ok then
		if RunService:IsStudio() then return true end
		warn("[LobbyManager] IsFriendsWithAsync упал для " .. player.Name .. ": " .. tostring(result))
		return false
	end
	return result == true
end

local function browserEntry(room: Room): Config.BrowserEntry
	local host = playerById(room.hostUserId or 0)
	return {
		roomId = room.id,
		name = room.name,
		hostName = if host ~= nil then host.DisplayName else "—",
		mode = room.mode,
		players = activeCount(room),
		maxPlayers = Config.SQUAD_SIZE,
		passwordRequired = room.password ~= nil,
		phase = room.phase,
	}
end

local function buildBrowserFor(player: Player): { Config.BrowserEntry }
	local result: { Config.BrowserEntry } = {}
	for _, room in pairs(rooms) do
		if room.mode == "Friends" and room.hostUserId ~= nil and not isFriendsWithAsync(player, room.hostUserId) then
			-- Комната с друзьями не показывает посторонним даже название хоста.
		else
			table.insert(result, browserEntry(room))
		end
	end
	table.sort(result, function(a: Config.BrowserEntry, b: Config.BrowserEntry): boolean
		return a.roomId < b.roomId
	end)
	return result
end

local function sendBrowser(player: Player): ()
	if player.Parent ~= Players then
		return
	end
	Net.lobbyAction():FireClient(player, {
		kind = "browser",
		rooms = buildBrowserFor(player),
		serverTime = now(),
	})
end

local function broadcastBrowser(): ()
	for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(sendBrowser, player)
	end
end

local function markRoomDirty(room: Room): ()
	task.defer(function()
		if rooms[room.id] == room then
			sendRoomState(room)
		end
		broadcastBrowser()
	end)
end

-- ------------------------------------------------------------------ комнаты
function LobbyManager.getRoom(roomId: string): Room?
	return rooms[roomId]
end

function LobbyManager.getRooms(): { Room }
	local result: { Room } = {}
	for _, room in pairs(rooms) do
		table.insert(result, room)
	end
	table.sort(result, function(a: Room, b: Room): boolean
		return a.createdAt < b.createdAt
	end)
	return result
end

local function newRoom(name: string, mode: Config.LobbyMode, password: string?): Room
	local id = "room-" .. nextRoomNumber
	nextRoomNumber += 1
	local room: Room = {
		id = id,
		name = name,
		mode = mode,
		password = password,
		hostUserId = nil,
		members = {},
		order = {},
		phase = "Idle",
		countdownEndsAt = nil,
		countdownToken = 0,
		createdAt = now(),
	}
	rooms[id] = room
	return room
end

local function addMember(room: Room, player: Player, requestedRole: number?): (boolean, string?)
	if room.members[player.UserId] ~= nil then
		playerRoom[player.UserId] = room.id
		return true, nil
	end
	if room.phase == "Loading" or room.phase == "InMatch" then
		return false, "Матч уже идёт — дождитесь возврата"
	end
	if activeCount(room) >= Config.SQUAD_SIZE then
		return false, "Отряд заполнен (4/4)"
	end
	local slot = firstFreeSlot(room)
	if slot == nil then
		return false, "Нет свободного слота"
	end
	-- выбираем роль: запрошенную, если она свободна, иначе первую свободную.
	-- Слот используется только как гарантированная последняя инстанция (свободная
	-- роль всегда есть, пока активных участников меньше SQUAD_SIZE).
	local used: { [number]: boolean } = {}
	for _, other in pairs(room.members) do
		used[other.role] = true
	end
	local role = requestedRole
	if role == nil or role < 1 or role > Config.SQUAD_SIZE or used[role] == true then
		role = 1
		while role <= Config.SQUAD_SIZE and used[role] == true do
			role = role + 1
		end
		if role > Config.SQUAD_SIZE then
			role = slot
		end
	end
	local member: Member = {
		userId = player.UserId,
		player = player,
		slot = slot,
		role = role,
		ready = false,
		joinedAt = now(),
	}
	room.members[player.UserId] = member
	table.insert(room.order, player.UserId)
	playerRoom[player.UserId] = room.id
	if room.hostUserId == nil then
		room.hostUserId = player.UserId
	end
	return true, nil
end

local function removeMember(room: Room, player: Player): Member?
	local member = room.members[player.UserId]
	if member == nil then
		return nil
	end
	room.members[player.UserId] = nil
	for index = #room.order, 1, -1 do
		if room.order[index] == player.UserId then
			table.remove(room.order, index)
		end
	end
	if playerRoom[player.UserId] == room.id then
		playerRoom[player.UserId] = nil
	end
	if room.hostUserId == player.UserId then
		local list = activeMembers(room)
		room.hostUserId = if #list > 0 then list[1].userId else nil
	end
	if activeCount(room) == 0 and room.phase ~= "Loading" and room.phase ~= "InMatch" then
		rooms[room.id] = nil
	end
	return member
end

function LobbyManager.createRoom(player: Player, value: any?): (boolean, string?)
	if roomOf(player) ~= nil then
		LobbyManager.leaveRoom(player, true)
	end
	local data = if typeof(value) == "table" then value :: { [any]: any } else {}
	local requestedMode = data.mode
	local mode: Config.LobbyMode = if requestedMode == "Friends" then "Friends" else "Public"
	local password: string? = nil
	if data.password ~= nil and data.password ~= "" then
		password = normalizePassword(data.password)
		if password == nil then
			return false, "Пароль должен состоять ровно из 4 цифр"
		end
	end
	local requestedName = AntiExploit.string(data.name, 32) or (Config.LOBBY.defaultRoomName .. " " .. nextRoomNumber)
	local room = newRoom(requestedName, mode, password)
	local ok, reason = addMember(room, player)
	if not ok then
		rooms[room.id] = nil
		return false, reason
	end
	sendState(player)
	broadcastBrowser()
	notify(player, "Комната создана: " .. room.name .. " · " .. (if mode == "Friends" then "Только для друзей" else "Публичное"), "info")
	return true, nil
end

function LobbyManager.joinRoom(player: Player, value: any?): (boolean, string?)
	local data = if typeof(value) == "table" then value :: { [any]: any } else {}
	local roomId = AntiExploit.string(data.roomId, 64)
	if roomId == nil then
		return false, "Не указана комната"
	end
	local room = rooms[roomId]
	if room == nil then
		return false, "Комната закрыта"
	end
	if roomOf(player) == room then
		return true, nil
	end
	if room.phase == "Loading" or room.phase == "InMatch" then
		return false, "Матч уже идёт"
	end
	if activeCount(room) >= Config.SQUAD_SIZE then
		return false, "Отряд заполнен (4/4)"
	end
	if room.password ~= nil then
		-- Не обрезаем ввод: пять цифр не должны превращаться в корректный пароль.
		local supplied = data.password
		if typeof(supplied) ~= "string" or (supplied :: string) ~= room.password then
			return false, "Неверный пароль из 4 цифр"
		end
	end
	if room.mode == "Friends" and room.hostUserId ~= nil and not isFriendsWithAsync(player, room.hostUserId) then
		return false, "Эта комната только для друзей хоста"
	end
	if roomOf(player) ~= nil then
		LobbyManager.leaveRoom(player, true)
	end
	local ok, reason = addMember(room, player)
	if not ok then
		return false, reason
	end
	sendState(player)
	sendRoomState(room)
	broadcastBrowser()
	notify(player, "Вы в отряде «" .. room.name .. "» · слот " .. tostring((room.members[player.UserId] :: Member).slot), "info")
	return true, nil
end

-- Старая команда join: быстро попасть в открытый отряд или создать свой.
function LobbyManager.join(player: Player): (boolean, string?)
	if roomOf(player) ~= nil then
		return true, nil
	end
	for _, room in ipairs(LobbyManager.getRooms()) do
		if room.mode == "Public" and room.password == nil and room.phase ~= "Loading" and room.phase ~= "InMatch" and activeCount(room) < Config.SQUAD_SIZE then
			return LobbyManager.joinRoom(player, { roomId = room.id })
		end
	end
	return LobbyManager.createRoom(player, { name = Config.LOBBY.defaultRoomName, mode = "Public" })
end

function LobbyManager.leaveRoom(player: Player, silent: boolean?): boolean
	local room = roomOf(player)
	if room == nil then
		return false
	end
	local member = removeMember(room, player)
	if member == nil then
		return false
	end
	sendState(player)
	if rooms[room.id] == room then
		sendRoomState(room)
		notifyRoom(room, player.DisplayName .. " вышел из отряда", "warn")
		reevaluateCountdown(room)
	end
	broadcastBrowser()
	if not silent and matchApi ~= nil then
		local slot = (player.UserId % Config.HUB_MAX_PLAYERS) + 1
		api().sendToLobby(player, slot)
	end
	return true
end

function LobbyManager.kick(player: Player, value: any?): (boolean, string?)
	local room = roomOf(player)
	if room == nil or not isHost(room, player) then
		return false, "Кикнуть может только хост"
	end
	local targetId: number? = nil
	if typeof(value) == "number" then
		targetId = math.floor(value)
	elseif typeof(value) == "table" then
		local data = value :: { [any]: any }
		if typeof(data.userId) == "number" then
			targetId = math.floor(data.userId)
		end
	end
	if targetId == nil or targetId == player.UserId then
		return false, "Некого кикнуть"
	end
	local target = playerById(targetId)
	if target == nil or roomOf(target) ~= room then
		return false, "Игрок уже не в этом отряде"
	end
	LobbyManager.leaveRoom(target, true)
	notify(target, "Хост кикнул вас из отряда", "warn")
	notify(player, "Игрок кикнут из отряда", "info")
	return true, nil
end

function LobbyManager.setReady(player: Player, ready: boolean): (boolean, string?)
	local room = roomOf(player)
	local member = if room ~= nil then room.members[player.UserId] else nil
	if room == nil or member == nil then
		return false, "Сначала войдите в отряд"
	end
	if room.phase ~= "Idle" and room.phase ~= "Waiting" then
		return false, "Матч уже идёт"
	end
	member.ready = ready
	reevaluateCountdown(room)
	markRoomDirty(room)
	return true, nil
end

function LobbyManager.toggleReady(player: Player): (boolean, string?)
	local room = roomOf(player)
	local member = if room ~= nil then room.members[player.UserId] else nil
	if room == nil or member == nil then
		return LobbyManager.join(player)
	end
	return LobbyManager.setReady(player, not member.ready)
end

function LobbyManager.setMode(player: Player, requested: Config.LobbyMode): (boolean, string?)
	local room = roomOf(player)
	if room == nil or not isHost(room, player) then
		return false, "Менять режим может только хост"
	end
	if room.phase ~= "Idle" and room.phase ~= "Waiting" then
		return false, "Матч уже идёт"
	end
	if requested ~= "Friends" and requested ~= "Public" then
		return false, "Неизвестный режим"
	end
	if room.mode == "Public" and requested == "Friends" then
		for _, member in ipairs(activeMembers(room)) do
			if member.userId ~= player.UserId and room.hostUserId ~= nil and not isFriendsWithAsync(member.player, room.hostUserId) then
				return false, member.player.DisplayName .. " не в друзьях у хоста"
			end
		end
	end
	room.mode = requested
	-- Пароль можно оставить и в публичной комнате: режим друзей и пароль — разные защиты.
	for _, member in pairs(room.members) do
		member.ready = false
	end
	cancelCountdown(room)
	notifyRoom(room, "Режим отряда: " .. (if requested == "Friends" then "Только для друзей" else "Публичное"), "info")
	markRoomDirty(room)
	return true, nil
end

function LobbyManager.setPassword(player: Player, value: any?): (boolean, string?)
	local room = roomOf(player)
	if room == nil or not isHost(room, player) then
		return false, "Пароль может менять только хост"
	end
	if room.phase ~= "Idle" and room.phase ~= "Waiting" then
		return false, "Матч уже идёт"
	end
	if value == nil or value == "" then
		room.password = nil
	else
		local password = normalizePassword(value)
		if password == nil then return false, "Пароль должен состоять ровно из 4 цифр" end
		room.password = password
	end
	for _, member in pairs(room.members) do member.ready = false end
	cancelCountdown(room)
	markRoomDirty(room)
	return true, nil
end

function LobbyManager.setRole(player: Player, value: any?): (boolean, string?)
	local room = roomOf(player)
	if room == nil then
		return false, "Сначала войдите в отряд"
	end
	local targetId = player.UserId
	local requested: unknown = value
	if typeof(value) == "table" then
		local data = value :: { [any]: any }
		requested = data.role
		if typeof(data.userId) == "number" then
			targetId = math.floor(data.userId)
		end
	end
	local role = AntiExploit.integer(requested, 1, Config.SQUAD_SIZE)
	if role == nil then
		return false, "Роль должна быть от 1 до 4"
	end
	if targetId ~= player.UserId and not isHost(room, player) then
		return false, "Чужую роль может менять только хост"
	end
	local target = room.members[targetId]
	if target == nil then
		return false, "Игрока нет в отряде"
	end
	for userId, other in pairs(room.members) do
		if userId ~= targetId and other.role == role then
			return false, "Эта роль уже занята"
		end
	end
	target.role = role
	markRoomDirty(room)
	return true, nil
end

-- ------------------------------------------------------------------ таймер и старт матча
cancelCountdown = function(room: Room): ()
	room.countdownToken += 1
	room.countdownEndsAt = nil
end

startMatch = function(room: Room, force: boolean): (boolean, string?)
	if room.phase ~= "Idle" and room.phase ~= "Waiting" then
		return false, "Матч уже идёт"
	end
	local list = activeMembers(room)
	if #list == 0 then
		return false, "В отряде никого нет"
	end
	if not force and not allReady(room) then
		return false, "Все должны быть готовы"
	end
	if matchApi ~= nil and api().isInMatch() and activeRoomId ~= room.id then
		return false, "В этом плейсе уже идёт другой матч"
	end
	local roster: { RosterMember } = {}
	for _, member in ipairs(list) do
		table.insert(roster, {
			player = member.player,
			userId = member.userId,
			slot = member.slot,
			role = member.role,
			roleName = roleName(member.role),
			ready = member.ready,
		})
	end
	cancelCountdown(room)
	room.phase = "Loading"
	activeRoomId = room.id
	markRoomDirty(room)
	notifyRoom(room, "Начинаем высадку: " .. #roster .. " боец(ев), роли сохранены", "info")
	local function completed(ok: boolean, reason: string?): ()
		if rooms[room.id] ~= room then
			return
		end
		if ok then
			room.phase = "InMatch"
		else
			room.phase = "Waiting"
			activeRoomId = nil
			notifyRoom(room, reason or "Не удалось начать высадку", "error")
		end
		markRoomDirty(room)
	end
	if shouldUseIsolatedServer() then
		startIsolatedServer(room, roster, completed)
	else
		api().start(roster, room.mode, completed)
	end
	return true, nil
end

shouldUseIsolatedServer = function(): boolean
	return not RunService:IsStudio()
		and GameConfig.UsePlaceTeleport == true
		and typeof(GameConfig.MatchPlaceId) == "number"
		and GameConfig.MatchPlaceId > 0
end

local function teleportData(room: Room, roster: { RosterMember }): { [any]: any }
	local roles: { [string]: number } = {}
	local roleList: { any } = {}
	for _, entry in ipairs(roster) do
		roles[tostring(entry.userId)] = entry.role
		table.insert(roleList, {
			userId = entry.userId,
			role = entry.role,
			slot = entry.slot,
			roleName = entry.roleName,
		})
	end
	return {
		roomId = room.id,
		roomName = room.name,
		mode = room.mode,
		roles = roles,
		roleList = roleList,
		isolatedSquad = true,
	}
end

startIsolatedServer = function(room: Room, roster: { RosterMember }, onComplete: (boolean, string?) -> ()): ()
	task.spawn(function()
		local placeId = GameConfig.MatchPlaceId
		if typeof(placeId) ~= "number" or placeId <= 0 then
			onComplete(false, "MatchPlaceId не задан")
			return
		end
		local options = Instance.new("TeleportOptions")
		options.Name = "SquadTeleportOptions"
		options:SetAttribute("RoomId", room.id)
		local reservation: any = nil
		local ok, err = pcall(function()
			reservation = TeleportService:ReserveServer(placeId, #roster, options)
		end)
		if not ok or reservation == nil then
			options:Destroy()
			onComplete(false, "ReserveServer failed: " .. tostring(err))
			return
		end
		local data = teleportData(room, roster)
		local accessCode = reservation.ReservedServerAccessCode
		local players: { Player } = {}
		for _, entry in ipairs(roster) do
			table.insert(players, entry.player)
		end
		local teleported, teleportErr = pcall(function()
			-- TeleportData передаётся четвёртым аргументом; TeleportOptions — пятым.
			-- ReservedServer не имеет реплицируемого поля TeleportData.
			TeleportService:TeleportToPrivateServer(placeId, accessCode, players, data, options)
		end)
		options:Destroy()
		if not teleported then
			onComplete(false, "TeleportToPrivateServer failed: " .. tostring(teleportErr))
		else
			onComplete(true, nil)
		end
		-- В приватном плейсе restoreTeleportRoom восстанавливает ту же roomId и роли.
	end)
end

function LobbyManager.requestStart(player: Player): (boolean, string?)
	local room = roomOf(player)
	if room == nil or not isHost(room, player) then
		return false, "Начать высадку может только хост"
	end
	if activeCount(room) < Config.HOST_START_MIN_PLAYERS then
		return false, "В отряде никого нет"
	end
	return startMatch(room, true)
end

local function startCountdown(room: Room): ()
	if room.countdownEndsAt ~= nil or (room.phase ~= "Idle" and room.phase ~= "Waiting") then
		return
	end
	if not allReady(room) or activeCount(room) < Config.MIN_PLAYERS_TO_START then
		return
	end
	room.countdownToken += 1
	local token = room.countdownToken
	room.countdownEndsAt = now() + Config.READY_COUNTDOWN
	markRoomDirty(room)
	task.spawn(function()
		while rooms[room.id] == room and room.countdownToken == token and room.countdownEndsAt ~= nil do
			local left = (room.countdownEndsAt :: number) - now()
			if left <= 0 then
				break
			end
			task.wait(math.min(0.2, left))
		end
		if rooms[room.id] ~= room or room.countdownToken ~= token then
			return
		end
		room.countdownEndsAt = nil
		if allReady(room) then
			startMatch(room, false)
		else
			markRoomDirty(room)
		end
	end)
end

reevaluateCountdown = function(room: Room): ()
	if room.phase == "Loading" or room.phase == "InMatch" then
		return
	end
	if allReady(room) and activeCount(room) >= Config.MIN_PLAYERS_TO_START then
		startCountdown(room)
	else
		cancelCountdown(room)
	end
end

-- Возврат после одной из пяти концовок; EndingService вызывает без arguments.
function LobbyManager.returnToLobby(): ()
	local room = getRoom(activeRoomId)
	if room == nil then
		for _, candidate in pairs(rooms) do
			if candidate.phase == "InMatch" or candidate.phase == "Loading" then
				room = candidate
				break
			end
		end
	end
	if room == nil or matchApi == nil then
		return
	end
	room.phase = "Loading"
	local roster: { RosterMember } = {}
	for _, member in ipairs(activeMembers(room)) do
		table.insert(roster, {
			player = member.player,
			userId = member.userId,
			slot = member.slot,
			role = member.role,
			roleName = roleName(member.role),
			ready = false,
		})
		member.ready = false
	end
	markRoomDirty(room)
	api().returnToLobby(roster, function()
		if rooms[room.id] == room then
			room.phase = "Waiting"
			activeRoomId = nil
			markRoomDirty(room)
		end
	end)
end

function LobbyManager.addCommandHandler(action: string, handler: (Player) -> boolean): ()
	extraHandlers[action] = handler
end

function LobbyManager.isMember(player: Player): boolean
	return roomOf(player) ~= nil
end

function LobbyManager.getSlot(player: Player): number
	local room = roomOf(player)
	local member = if room ~= nil then room.members[player.UserId] else nil
	if member ~= nil then
		return member.slot
	end
	return (player.UserId % Config.HUB_MAX_PLAYERS) + 1
end

function LobbyManager.getRole(player: Player): number
	local room = roomOf(player)
	local member = if room ~= nil then room.members[player.UserId] else nil
	return if member ~= nil then member.role else 1
end

function LobbyManager.getPhase(): Config.Phase
	local room = getRoom(activeRoomId)
	return if room ~= nil then room.phase else "Idle"
end

function LobbyManager.isInMatch(): boolean
	if matchApi ~= nil and api().isInMatch() then
		return true
	end
	local room = getRoom(activeRoomId)
	return room ~= nil and (room.phase == "Loading" or room.phase == "InMatch")
end

function LobbyManager.isPlayerInMatch(player: Player): boolean
	local room = roomOf(player)
	return room ~= nil and (room.phase == "Loading" or room.phase == "InMatch")
end

-- ------------------------------------------------------------------ команды Remote
local function handleCommand(player: Player, payload: unknown): ()
	local data = AntiExploit.table(payload)
	if data == nil then
		return
	end
	local action = AntiExploit.string(data.action, 32)
	if action == nil then
		return
	end
	if action == "join" then
		local ok, reason = LobbyManager.join(player)
		if not ok then notify(player, reason or "Не удалось войти", "warn") end
	elseif action == "createRoom" then
		local ok, reason = LobbyManager.createRoom(player, data.value)
		if not ok then notify(player, reason or "Не удалось создать комнату", "warn") end
	elseif action == "joinRoom" then
		local ok, reason = LobbyManager.joinRoom(player, data.value)
		if not ok then notify(player, reason or "Не удалось войти в комнату", "warn") end
	elseif action == "leave" or action == "leaveRoom" then
		LobbyManager.leaveRoom(player, false)
	elseif action == "toggleReady" then
		local ok, reason = LobbyManager.toggleReady(player)
		if not ok then notify(player, reason or "Не удалось изменить готовность", "warn") end
	elseif action == "startNow" then
		local ok, reason = LobbyManager.requestStart(player)
		if not ok then notify(player, reason or "Высадка недоступна", "warn") end
	elseif action == "setMode" then
		local requested = AntiExploit.oneOf(data.value, { "Friends", "Public" })
		if requested == nil then return end
		local ok, reason = LobbyManager.setMode(player, requested :: Config.LobbyMode)
		if not ok then notify(player, reason or "Не удалось сменить режим", "warn") end
	elseif action == "setPassword" then
		local ok, reason = LobbyManager.setPassword(player, data.value)
		if not ok then notify(player, reason or "Не удалось изменить пароль", "warn") end
	elseif action == "kick" then
		local ok, reason = LobbyManager.kick(player, data.value)
		if not ok then notify(player, reason or "Не удалось кикнуть", "warn") end
	elseif action == "setRole" then
		local ok, reason = LobbyManager.setRole(player, data.value)
		if not ok then notify(player, reason or "Не удалось выбрать роль", "warn") end
	elseif action == "refreshBrowser" then
		sendBrowser(player)
	elseif action == "state" then
		if AntiExploit.consume(player, "state", 1) then
			Net.lobbyAction():FireClient(player, { kind = "state", snapshot = buildSnapshot(roomOf(player), player) })
		end
	elseif action == "returnFromEnding" then
		local extra = extraHandlers[action]
		if extra ~= nil then extra(player) end
	else
		local extra = extraHandlers[action]
		if extra ~= nil then
			extra(player)
		else
			warn("[LobbyManager] неизвестная команда: " .. action)
		end
	end
end

-- ------------------------------------------------------------------ восстановление приватного сервера
local function restoreTeleportRoom(): ()
	local data: any = nil
	local ok, result = pcall(function()
		return TeleportService:GetLocalPlayerTeleportData()
	end)
	if ok and typeof(result) == "table" then data = result end
	if typeof(data) ~= "table" or typeof(data.roomId) ~= "string" or typeof(data.roleList) ~= "table" then
		return
	end
	local roomId = data.roomId :: string
	task.spawn(function()
		local roster: { RosterMember } = {}
		local expected = #data.roleList :: number
		-- В новом private server Player objects появляются немного позже ModuleScript init.
		-- Ждём ВСЕХ игроков из roleList (не первый попавшийся), чтобы не потерять
		-- участников отряда при восстановлении после телепорта.
		for _attempt = 1, 50 do
			table.clear(roster)
			for _, raw in ipairs(data.roleList :: { any }) do
				if typeof(raw) == "table" and typeof(raw.userId) == "number" then
					local player = playerById(raw.userId)
					if player ~= nil then
						local role = AntiExploit.integer(raw.role, 1, Config.SQUAD_SIZE) or 1
						local slot = AntiExploit.integer(raw.slot, 1, Config.SQUAD_SIZE) or role
						table.insert(roster, {
							player = player,
							userId = player.UserId,
							slot = slot,
							role = role,
							roleName = roleName(role),
							ready = true,
						})
					end
				end
			end
			if #roster >= expected and expected > 0 then break end
			task.wait(0.2)
		end
		if #roster == 0 then return end
		if #roster < expected then
			warn("[LobbyManager] restoreTeleportRoom: не дождались всех игроков — " .. #roster .. "/" .. expected)
		end

		local room = rooms[roomId]
		if room == nil then
			room = newRoom(tostring(data.roomName or "Отряд"), if data.mode == "Friends" then "Friends" else "Public", nil)
			local generatedId = room.id
			-- Сначала снимаем временный ключ, затем восстанавливаем TeleportData id.
			-- Это важно, когда generatedId совпадает с roomId (room-1 в новом сервере).
			rooms[generatedId] = nil
			room.id = roomId
			rooms[roomId] = room
		end
		table.clear(room.members)
		table.clear(room.order)
		for _, entry in ipairs(roster) do
			local member: Member = {
				userId = entry.userId,
				player = entry.player,
				slot = entry.slot,
				role = entry.role,
				ready = true,
				joinedAt = now(),
			}
			room.members[entry.userId] = member
			table.insert(room.order, entry.userId)
			playerRoom[entry.userId] = room.id
		end
		room.hostUserId = roster[1].userId
		room.phase = "InMatch"
		activeRoomId = room.id

		-- Роли нельзя потерять при переезде: TeleportData читается и морфом.
		local systems = ServerScriptService:FindFirstChild("Systems")
		local morph = if systems ~= nil then systems:FindFirstChild("SoldierMorphSystem") else nil
		if morph ~= nil then
			local okMorph, module = pcall(require, morph)
			if okMorph and typeof(module) == "table" and module.restoreFromTeleportData ~= nil then
				module.restoreFromTeleportData(data)
			end
		end
		local restore = if matchApi ~= nil then api().restoreMatch else nil
		if restore ~= nil then restore(roster, room.mode) end
		sendRoomState(room)
		broadcastBrowser()
	end)
end

-- ------------------------------------------------------------------ физический хаб
local function hubPart(parent: Instance, name: string, size: Vector3, position: Vector3, color: Color3): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Position = position
	p.Color = color
	p.Material = Enum.Material.Concrete
	p.Anchored = true
	p.Parent = parent
	return p
end

function LobbyManager.ensureHub(): ()
	local map = Workspace:FindFirstChild(Config.NAMES.lobbyFolder)
	if map == nil then
		map = Instance.new("Folder")
		map.Name = Config.NAMES.lobbyFolder
		map.Parent = Workspace
	end
	map:SetAttribute("MapRole", "Lobby")
	map:SetAttribute("MaxPlayers", Config.HUB_MAX_PLAYERS)
	map:SetAttribute("SquadSize", Config.SQUAD_SIZE)
	map:SetAttribute("CameraMode", "Classic")
	if map:IsA("Folder") and map:FindFirstChild("Ground") == nil then
		hubPart(map, "Ground", Vector3.new(70, 2, 60), Vector3.new(-150, -1, 0), Color3.fromRGB( 60,  60,  50))
		hubPart(map, "BriefingWall", Vector3.new(70, 10, 1), Vector3.new(-150, 5, -30), Color3.fromRGB( 50,  50,  40))
	end
	local spawnFolder = map:FindFirstChild("LobbySpawns")
	if spawnFolder == nil then
		spawnFolder = Instance.new("Folder")
		spawnFolder.Name = "LobbySpawns"
		spawnFolder.Parent = map
	end
	-- Одна общая спавн-плита вместо 30 отдельных SpawnLocation.
	-- Игроки спавнятся по кругу на этой плитке.
	local spawnPlate = spawnFolder:FindFirstChild("SpawnPlate")
	if spawnPlate == nil or not spawnPlate:IsA("Part") then
		if spawnPlate then spawnPlate:Destroy() end
		spawnPlate = Instance.new("Part")
		spawnPlate.Name = "SpawnPlate"
		spawnPlate.Size = Vector3.new(60, 1, 60)
		spawnPlate.Position = Vector3.new(-150, 0.5, -20)
		spawnPlate.Color = Color3.fromRGB(80, 70, 50)
		spawnPlate.Material = Enum.Material.Concrete
		spawnPlate.Anchored = true
		spawnPlate.CanCollide = true
		spawnPlate.Parent = spawnFolder
	end
	-- Сохраняем информацию о плитке для WorldService.
	spawnPlate:SetAttribute("SpawnPlate", true)
	spawnPlate:SetAttribute("SpawnRadius", 22)
	for index = 1, Config.HUB_MAX_PLAYERS do
		local name = "LobbySpawn_" .. index
		local spawn = Workspace:FindFirstChild(name, true)
		-- Удаляем старые SpawnLocation — спавн теперь на общей плитке.
		if spawn ~= nil and spawn:IsA("SpawnLocation") then
			spawn:Destroy()
			spawn = nil
		end
		if spawn == nil then
			spawn = Instance.new("SpawnLocation")
			spawn.Name = name
			spawn.Size = Vector3.new(4, 0.3, 4)
			spawn.Anchored = true
			spawn.Parent = spawnFolder
		end
		-- Позиционируем спавны по кругу на общей плитке.
		if spawn:IsA("SpawnLocation") then
			local location = spawn :: SpawnLocation
			location.Neutral = true
			location.Duration = 0
			-- Enabled=false — скрываем визуальную метку спавна. Позицию
			-- читаем через PivotTo/CFrame, визуальная плита — SpawnPlate.
			location.Enabled = false
			location.CanCollide = false
			local angle = (index - 1) * (2 * math.pi / Config.HUB_MAX_PLAYERS)
			local radius = 12
			location.Position = Vector3.new(
				-150 + math.cos(angle) * radius,
				1.5,
				-20 + math.sin(angle) * radius
			)
		end
		spawn:SetAttribute("SlotIndex", index)
		spawn:SetAttribute("HubIndex", index)
		if not CollectionService:HasTag(spawn, "LobbySpawn") then CollectionService:AddTag(spawn, "LobbySpawn") end
	end
	if map:FindFirstChild(Config.NAMES.startZone) == nil then
		local start = hubPart(map, Config.NAMES.startZone, Vector3.new(10, 0.3, 10), Vector3.new(-130, 0.15, 10), Color3.fromRGB(60, 120, 60))
		start.Transparency = 0.45
		start.CanCollide = false
		start.CanQuery = false
		start.CanTouch = true
		if not CollectionService:HasTag(start, "StartZone") then CollectionService:AddTag(start, "StartZone") end
	end
	-- WorldService мог кэшеровать отсутствующие спавны до init лобби.
	if WorldService.refresh ~= nil then WorldService.refresh() end
end

-- ------------------------------------------------------------------ инициализация
function LobbyManager.init(matchService: MatchApi): ()
	if initialized then
		return
	end
	initialized = true
	matchApi = matchService
	LobbyManager.ensureHub()

	Net.lobbyAction().OnServerEvent:Connect(function(player: Player, payload: unknown)
		if not AntiExploit.consume(player, "lobby", 1) then
			return
		end
		handleCommand(player, payload)
	end)

	Net.getLobbyState().OnServerInvoke = function(player: Player): Config.Snapshot
		if not AntiExploit.consume(player, "state", 1) then
			return buildSnapshot(roomOf(player), player)
		end
		local snapshot = buildSnapshot(roomOf(player), player)
		snapshot.browser = buildBrowserFor(player)
		return snapshot
	end

	Players.PlayerRemoving:Connect(function(player: Player)
		LobbyManager.leaveRoom(player, true)
		AntiExploit.forget(player)
	end)
	Players.PlayerAdded:Connect(function(player: Player)
		task.defer(function()
			if Config.LOBBY.autoJoin then
				local ok, reason = LobbyManager.join(player)
				if not ok and reason ~= nil then notify(player, reason, "warn") end
			end
			sendState(player)
			sendBrowser(player)
		end)
	end)

	WorldService.bindLobbyPrompt(function(player: Player)
		local ok, reason = LobbyManager.join(player)
		if not ok then
			notify(player, reason or "Не удалось войти в отряд", "warn")
		else
			notify(player, "Вы в хабе: создайте отряд или выберите комнату в ServerBrowserFrame", "info")
		end
	end)

	for _, player in ipairs(Players:GetPlayers()) do
		task.defer(sendState, player)
		task.defer(sendBrowser, player)
	end
	task.defer(restoreTeleportRoom)
	print("[LobbyManager] готов: хаб " .. Config.HUB_MAX_PLAYERS .. " спавнов, комнаты по " .. Config.SQUAD_SIZE .. " игрока; UsePlaceTeleport=" .. tostring(GameConfig.UsePlaceTeleport))
end

return LobbyManager
