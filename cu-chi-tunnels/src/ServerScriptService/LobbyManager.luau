--!nonstrict
--[[
	LobbyManager — комнаты отряда, пароли, друзья, высадка в туннели.
	Путь в Explorer: ServerScriptService/LobbyManager (Script)

	Правила игры:
	* в лобби-лагере до 30 игроков (GameConfig.Session.LobbyCapacity);
	* отряд — 1..4 бойца: слоты 1..4 = Commander / Medic / RTO / Assault;
	* комнаты: публичная, «только друзья» (IsFriendsWithAsync), по 4-значному коду;
	* старт раунда нажимает только хозяин комнаты, после чего LobbyManager
	  бросает BE_StartRound(roomId, members, seed) — карту строит RoundDirector;
	* если GameConfig.Session.UsePlaceTeleport = true и задан TeleportPlaceId,
	  отряд уезжает на зарезервированный сервер; иначе (и в Studio) карта
	  строится сразу в текущем сервере — кнопка Play работает без публикации.

	Контракт с клиентом:
	RE_LobbyAction  (client -> server): action: string, a: any, b: any
	  "create"  a = "public"|"friends"|"password", b = код (4 цифры)
	  "join"    a = roomId, b = код
	  "joincode" a = код (4 цифры)
	  "leave" | "refresh" | "start"
	  "role"    a = номер слота 1..4
	  "visibility" a = "public"|"friends"|"password", b = код
	RE_LobbyState   (server -> client): таблица состояния (см. buildStatePayload)
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TeleportService = game:GetService("TeleportService")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))

local SoldierMorphSystem = require(script.Parent:WaitForChild("SoldierMorphSystem"))

local SESSION = GameConfig.Session
local ATTR = GameConfig.Attributes
local TAGS = GameConfig.Tags

local rooms = {} -- [roomId] = room
local playerRoom = {} -- [player] = roomId
local friendCache = {} -- [userId .. "-" .. userId] = bool

local lobbySpawn = nil
local lastActionAt = {} -- антиспам действий на игрока
local VALID_VISIBILITY = { public = true, friends = true, password = true }

-- ===========================================================================
-- СЛУЖЕБНОЕ
-- ===========================================================================
local function now()
	return os.clock()
end

local function randomId()
	local alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	local rng = Random.new(os.time() + math.floor(now() * 1000))
	local id = {}
	for index = 1, SESSION.RoomIdLength do
		local position = rng:NextInteger(1, #alphabet)
		table.insert(id, alphabet:sub(position, position))
	end
	return table.concat(id)
end

local function getLobbySpawn()
	if lobbySpawn and lobbySpawn.Parent then
		return lobbySpawn
	end
	local lobby = game:GetService("Workspace"):FindFirstChild("Map_Lobby")
	lobbySpawn = lobby and lobby:FindFirstChild("LobbySpawn") or nil
	return lobbySpawn
end

local function isFriend(a, b)
	if a == b then
		return true
	end
	local key = tostring(a.UserId) .. "-" .. tostring(b.UserId)
	if friendCache[key] ~= nil then
		return friendCache[key]
	end
	local ok, result = pcall(function()
		return a:IsFriendsWithAsync(b.UserId)
	end)
	local value = ok and result == true
	friendCache[key] = value
	return value
end

local function roomMemberCount(room)
	local count = 0
	for _, member in ipairs(room.members) do
		if member.Parent then
			count += 1
		end
	end
	return count
end

local function roomHost(room)
	if room.host and room.host.Parent and table.find(room.members, room.host) then
		return room.host
	end
	for _, member in ipairs(room.members) do
		if member.Parent then
			room.host = member
			return member
		end
	end
	room.host = nil
	return nil
end

local function freeSlot(room)
	local used = {}
	for _, member in ipairs(room.members) do
		local slot = member:GetAttribute(ATTR.SquadSlot)
		if member.Parent and slot then
			used[slot] = true
		end
	end
	for slot = 1, SESSION.MaxSquad do
		if not used[slot] then
			return slot
		end
	end
	return nil
end

local function pruneRooms()
	for id, room in pairs(rooms) do
		local alive = {}
		for _, member in ipairs(room.members) do
			if member.Parent then
				table.insert(alive, member)
			else
				playerRoom[member] = nil
			end
		end
		room.members = alive
		if #alive == 0 then
			rooms[id] = nil
		end
	end
end

-- ===========================================================================
-- СОСТОЯНИЕ ДЛЯ КЛИЕНТА
-- ===========================================================================
local function endingsFound()
	local roundState = ReplicatedStorage:FindFirstChild("RoundState")
	if not roundState then
		return 0
	end
	return roundState:GetAttribute("EndingsFound") or 0
end

local function roomSummary(room, viewer)
	local host = roomHost(room)
	if not host then
		return nil
	end
	local visibility = room.visibility
	if visibility == "friends" and not isFriend(viewer, host) then
		return nil
	end
	if visibility == "password" and playerRoom[viewer] ~= room.id then
		-- Комнаты с кодом не светим в списке: вход только по 4-значному коду.
		return nil
	end
	return {
		id = room.id,
		host = host.DisplayName ~= "" and host.DisplayName or host.Name,
		visibility = visibility,
		players = roomMemberCount(room),
		max = SESSION.MaxSquad,
		running = room.running == true,
		inRound = room.running == true,
	}
end

local function buildStatePayload(viewer, status)
	pruneRooms()
	local list = {}
	for _, room in pairs(rooms) do
		local summary = roomSummary(room, viewer)
		if summary then
			table.insert(list, summary)
		end
	end
	table.sort(list, function(a, b)
		return a.id < b.id
	end)

	local payload = {
		rooms = list,
		roomId = nil,
		isHost = false,
		squad = {},
		status = status or "",
		endings = { found = endingsFound(), total = GameConfig.Endings.Total },
		deployed = viewer:GetAttribute(ATTR.Deployed) == true,
	}

	local roomId = playerRoom[viewer]
	local room = roomId and rooms[roomId]
	if room then
		payload.roomId = room.id
		payload.visibility = room.visibility
		payload.isHost = roomHost(room) == viewer
		payload.running = room.running == true
		for _, member in ipairs(room.members) do
			if member.Parent then
				table.insert(payload.squad, {
					slot = member:GetAttribute(ATTR.SquadSlot) or 0,
					name = member.DisplayName ~= "" and member.DisplayName or member.Name,
					role = member:GetAttribute(ATTR.Role) or "Assault",
					isHost = member == roomHost(room),
					userId = member.UserId,
				})
			end
		end
		table.sort(payload.squad, function(a, b)
			return a.slot < b.slot
		end)
	end

	return payload
end

local function sendState(viewer, status)
	if not viewer.Parent then
		return
	end
	Net.Event("LobbyState"):FireClient(viewer, buildStatePayload(viewer, status))
end

local function broadcast(status)
	pruneRooms()
	for _, player in ipairs(Players:GetPlayers()) do
		if player.Parent then
			Net.Event("LobbyState"):FireClient(player, buildStatePayload(player, status))
		end
	end
end

-- ===========================================================================
-- КОМНАТЫ
-- ===========================================================================
local function leaveRoom(player, silent)
	local roomId = playerRoom[player]
	if not roomId then
		return false
	end
	local room = rooms[roomId]
	playerRoom[player] = nil
	if room then
		local index = table.find(room.members, player)
		if index then
			table.remove(room.members, index)
		end
		if roomHost(room) == player then
			room.host = room.members[1]
		end
		if #room.members == 0 then
			rooms[roomId] = nil
		end
	end
	player:SetAttribute(ATTR.SquadSlot, 1)
	player:SetAttribute(ATTR.Role, SoldierMorphSystem.GetRoleForSlot(1))
	if not silent then
		sendState(player, "Ты вышел из отряда")
		broadcast("Состав отряда изменился")
	end
	return true
end

local function createRoom(player, visibility, password)
	visibility = VALID_VISIBILITY[visibility] and visibility or "public"
	if visibility == "password" then
		password = tostring(password or "")
		if not password:match("^%d%d%d%d$") then
			sendState(player, "Код комнаты — ровно 4 цифры")
			return false
		end
	else
		password = nil
	end

	if playerRoom[player] then
		leaveRoom(player, true)
	end

	local id = randomId()
	while rooms[id] do
		id = randomId()
	end

	local room = {
		id = id,
		host = player,
		members = { player },
		visibility = visibility,
		password = password,
		running = false,
		seed = nil,
		createdAt = os.time(),
	}
	rooms[id] = room
	playerRoom[player] = id
	player:SetAttribute(ATTR.SquadSlot, 1)
	player:SetAttribute(ATTR.Role, SoldierMorphSystem.GetRoleForSlot(1))

	local names = { public = "публичная", friends = "только друзья", password = "по коду " .. tostring(password) }
	broadcast("Отряд создан: комната " .. id .. " (" .. names[visibility] .. ")")
	return true
end

local function joinRoom(player, roomId, password, byCode)
	if roomId then
		local room = rooms[roomId]
		if not room then
			sendState(player, "Комната не найдена")
			return false
		end
		if room.running then
			sendState(player, "Отряд уже в туннелях")
			return false
		end
		if roomMemberCount(room) >= SESSION.MaxSquad then
			sendState(player, "В отряде уже 4 бойца")
			return false
		end
		if room.visibility == "password" then
			if tostring(password or "") ~= tostring(room.password or "") then
				sendState(player, "Неверный код комнаты")
				return false
			end
		end
		if room.visibility == "friends" and not isFriend(player, roomHost(room)) then
			sendState(player, "Комната только для друзей её хозяина")
			return false
		end
	elseif byCode then
		local code = tostring(byCode)
		local found = nil
		for _, room in pairs(rooms) do
			if room.visibility == "password" and room.password == code and not room.running then
				found = room
				break
			end
		end
		if not found then
			sendState(player, "Комната с таким кодом не найдена")
			return false
		end
		return joinRoom(player, found.id, code)
	else
		sendState(player, "Укажи комнату или код")
		return false
	end

	if playerRoom[player] == roomId then
		sendState(player, "Ты уже в этой комнате")
		return false
	end
	leaveRoom(player, true)

	local room = rooms[roomId]
	local slot = freeSlot(room)
	if not slot then
		sendState(player, "Свободных слотов нет")
		return false
	end
	table.insert(room.members, player)
	playerRoom[player] = roomId
	player:SetAttribute(ATTR.SquadSlot, slot)
	player:SetAttribute(ATTR.Role, SoldierMorphSystem.GetRoleForSlot(slot))

	local character = player.Character
	if character then
		SoldierMorphSystem.Apply(player, character, player:GetAttribute(ATTR.Role))
	end

	broadcast((player.DisplayName ~= "" and player.DisplayName or player.Name) .. " вступил в отряд (слот " .. slot .. ")")
	return true
end

local function setRoleSlot(player, slot)
	local roomId = playerRoom[player]
	local room = roomId and rooms[roomId]
	if not room then
		sendState(player, "Сначала создай или найди отряд")
		return
	end
	slot = math.clamp(tonumber(slot) or 1, 1, SESSION.MaxSquad)
	for _, member in ipairs(room.members) do
		if member ~= player and member.Parent and member:GetAttribute(ATTR.SquadSlot) == slot then
			-- Обмениваемся слотами, чтобы никто не остался без роли.
			member:SetAttribute(ATTR.SquadSlot, player:GetAttribute(ATTR.SquadSlot) or 1)
			member:SetAttribute(ATTR.Role, SoldierMorphSystem.GetRoleForSlot(member:GetAttribute(ATTR.SquadSlot)))
		end
	end
	player:SetAttribute(ATTR.SquadSlot, slot)
	player:SetAttribute(ATTR.Role, SoldierMorphSystem.GetRoleForSlot(slot))
	local character = player.Character
	if character then
		SoldierMorphSystem.Apply(player, character, player:GetAttribute(ATTR.Role))
	end
	broadcast("Смена роли: слот " .. slot)
end

-- ===========================================================================
-- ВЫСАДКА
-- ===========================================================================
local function deployRoom(room, host)
	if room.running then
		sendState(host, "Отряд уже высадился")
		return
	end
	local members = {}
	for _, member in ipairs(room.members) do
		if member.Parent and member.Character then
			table.insert(members, member)
		end
	end
	if #members == 0 then
		sendState(host, "В отряде нет бойцов")
		return
	end

	local seed = os.time() + host.UserId
	room.running = true
	room.seed = seed
	broadcast("Отряд " .. room.id .. " высаживается в туннели (" .. #members .. " чел.)")

	local function startInPlace()
		for _, member in ipairs(members) do
			member:SetAttribute(ATTR.Deployed, true)
			member:SetAttribute(ATTR.SafeZone, false)
			member:SetAttribute(ATTR.Escaped, false)
			member:SetAttribute(ATTR.EndingId, "")
			member:SetAttribute(ATTR.Downed, false)
			member:SetAttribute(ATTR.C4Placed, false)
			member:SetAttribute(ATTR.ValvesTurned, 0)
			member:SetAttribute(ATTR.BulkheadOpen, false)
			member:SetAttribute(ATTR.C4Timer, 0)
		end
		Net.BindableEvent("StartRound"):Fire(room.id, members, seed)
	end

	if SESSION.UsePlaceTeleport and SESSION.TeleportPlaceId and SESSION.TeleportPlaceId > 0 then
		task.spawn(function()
			local ok, code = pcall(function()
				return TeleportService:ReserveServer(SESSION.TeleportPlaceId)
			end)
			if ok and code then
				for _, member in ipairs(members) do
					member:SetAttribute(ATTR.Deployed, true)
				end
				local teleportOk = pcall(function()
					TeleportService:TeleportToPrivateServer(SESSION.TeleportPlaceId, code, members, nil, { roomId = room.id, seed = seed })
				end)
				if teleportOk then
					return
				end
				warn("[LobbyManager] TeleportToPrivateServer не сработал, строю карту в текущем сервере")
			else
				warn("[LobbyManager] ReserveServer недоступен (Studio/нет PlaceId), строю карту в текущем сервере")
			end
			startInPlace()
		end)
	else
		startInPlace()
	end

	sendState(host, "Высадка началась")
end

-- ===========================================================================
-- ДЕЙСТВИЯ КЛИЕНТА
-- ===========================================================================
local RATE_LIMIT = 0.35

local function handleAction(player, action, a, b)
	if type(player) ~= "Instance" or not player:IsA("Player") then
		return
	end
	local stamp = lastActionAt[player] or 0
	if now() - stamp < RATE_LIMIT then
		return
	end
	lastActionAt[player] = now()

	action = tostring(action or "")

	if action == "create" then
		createRoom(player, tostring(a or "public"), b)
	elseif action == "join" then
		joinRoom(player, tostring(a or ""), b, nil)
	elseif action == "joincode" then
		joinRoom(player, nil, nil, tostring(a or ""))
	elseif action == "leave" then
		if not leaveRoom(player) then
			sendState(player, "Ты не в отряде")
		end
	elseif action == "refresh" then
		sendState(player, "Список комнат обновлён")
	elseif action == "role" then
		setRoleSlot(player, a)
	elseif action == "visibility" then
		local roomId = playerRoom[player]
		local room = roomId and rooms[roomId]
		if not room then
			sendState(player, "Сначала создай отряд")
			return
		end
		if roomHost(room) ~= player then
			sendState(player, "Менять настройки может только хозяин комнаты")
			return
		end
		local visibility = tostring(a or "public")
		if visibility == "password" then
			local code = tostring(b or "")
			if not code:match("^%d%d%d%d$") then
				sendState(player, "Код комнаты — ровно 4 цифры")
				return
			end
			room.password = code
		else
			room.password = nil
		end
		room.visibility = VALID_VISIBILITY[visibility] and visibility or "public"
		broadcast("Настройки комнаты " .. room.id .. " изменены")
	elseif action == "start" then
		local roomId = playerRoom[player]
		local room = roomId and rooms[roomId]
		if not room then
			sendState(player, "Сначала создай отряд")
			return
		end
		if roomHost(room) ~= player then
			sendState(player, "Высадку запускает хозяин комнаты")
			return
		end
		deployRoom(room, player)
	end
end

Net.OnServerEvent("LobbyAction", handleAction)

-- ===========================================================================
-- ИГРОКИ
-- ===========================================================================
local function sendToLobbySpawn(player)
	local character = player.Character
	if not character then
		return
	end
	local spawn = getLobbySpawn()
	if not spawn then
		return
	end
	character:PivotTo(spawn.CFrame + Vector3.new(0, 4, 0))
end

local function setupPlayer(player)
	player:SetAttribute(ATTR.Deployed, false)
	player:SetAttribute(ATTR.SafeZone, true)
	player:SetAttribute(ATTR.SquadSlot, player:GetAttribute(ATTR.SquadSlot) or 1)
	player:SetAttribute(ATTR.Role, player:GetAttribute(ATTR.Role) or SoldierMorphSystem.GetRoleForSlot(1))
	player:SetAttribute(ATTR.Escaped, false)
	player:SetAttribute(ATTR.EndingId, "")
	player:SetAttribute(ATTR.ValvesTurned, 0)
	player:SetAttribute(ATTR.BulkheadOpen, false)
	player:SetAttribute(ATTR.C4Placed, false)
	player:SetAttribute(ATTR.C4Timer, 0)

	player.CharacterAdded:Connect(function(character)
		task.wait(0.35)
		if player:GetAttribute(ATTR.Deployed) ~= true and character.Parent then
			sendToLobbySpawn(player)
			SoldierMorphSystem.Apply(player, character, player:GetAttribute(ATTR.Role))
		end
	end)

	sendState(player, "Добро пожаловать в лагерь CU CHI, боец")
end

for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(setupPlayer, player)
end
Players.PlayerAdded:Connect(function(player)
	task.spawn(setupPlayer, player)
	broadcast("Боец прибыл в лагерь")
end)
Players.PlayerRemoving:Connect(function(player)
	leaveRoom(player, true)
	playerRoom[player] = nil
	lastActionAt[player] = nil
	broadcast("Боец покинул лагерь")
end)

-- Возврат в лагерь после концовки: EndingSystem снимает Deployed.
task.spawn(function()
	while true do
		task.wait(1)
		for _, player in ipairs(Players:GetPlayers()) do
			if player:GetAttribute(ATTR.Deployed) == false then
				local roomId = playerRoom[player]
				local room = roomId and rooms[roomId]
				if room and room.running then
					local aliveInside = false
					for _, member in ipairs(room.members) do
						if member.Parent and member:GetAttribute(ATTR.Deployed) == true then
							aliveInside = true
							break
						end
					end
					if not aliveInside then
						room.running = false
						room.seed = nil
					end
				end
			end
		end
	end
end)

warn("[LobbyManager] готов: комнаты, пароли, друзья, высадка (UsePlaceTeleport = " .. tostring(SESSION.UsePlaceTeleport) .. ")")
