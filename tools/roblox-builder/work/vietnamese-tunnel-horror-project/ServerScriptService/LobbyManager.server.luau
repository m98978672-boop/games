-- ServerScriptService/LobbyManager (Script)
-- Комнаты отрядов в лобби: создание (Публичная / Только друзья / 4-значный пароль), список комнат,
-- вход/выход и старт высадки. В Studio (или при UsePlaceTeleport=false) генерирует карту через
-- MapGenerator и высаживает отряд к люку; в продакшене переносит отряд на ReserveServer.
-- Протокол (ReplicatedStorage/Remotes/LobbyRequest:FireServer):
--   "List" | "Create"(visibility, password, maxSize) | "Join"(roomId, password) | "Leave" | "Start" | "Respawn"
-- Ответ: LobbyUpdate:FireClient({rooms={...}, yourRoom=id|0, isLeader=bool})

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local RunService = game:GetService("RunService")
local TeleportService = game:GetService("TeleportService")

local GameConfig = require(ReplicatedStorage:WaitForChild("GameConfig"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Bindables = ServerStorage:WaitForChild("Bindables")
local LobbyRequest = Remotes:WaitForChild("LobbyRequest")
local LobbyUpdate = Remotes:WaitForChild("LobbyUpdate")
local Notify = Remotes:WaitForChild("Notify")
local DeploySquad = Bindables:WaitForChild("DeploySquad")

local rooms = {} -- id -> {Id, Name, Leader, Visibility, Password, Max, Members={UserId}}
local roomOf = {} -- Player -> roomId
local nextId = 1
local invites = {} -- userId -> {{Id, From, RoomId, At}} приглашения в маленькие отряды
local nextInviteId = 1

local function pruneInvites(userId)
	local now = os.clock()
	local list = invites[userId] or {}
	for i = #list, 1, -1 do
		if now - list[i].At > 120 then table.remove(list, i) end
	end
	invites[userId] = list
	return list
end

local function addToRoom(player, room)
	local oldId = roomOf[player]
	if oldId and rooms[oldId] and oldId ~= room.Id then
		local old = rooms[oldId]
		local members = {}
		for _, uid in ipairs(old.Members) do
			if uid ~= player.UserId then table.insert(members, uid) end
		end
		old.Members = members
		if #members == 0 then
			rooms[oldId] = nil
		elseif old.Leader == player.UserId then
			old.Leader = members[1]
		end
	end
	table.insert(room.Members, player.UserId)
	roomOf[player] = room.Id
end

local function notify(p, text)
	Notify:FireClient(p, text)
end

local function roomPlayers(room)
	local list = {}
	for _, uid in ipairs(room.Members) do
		local pl = Players:GetPlayerByUserId(uid)
		if pl then table.insert(list, pl) end
	end
	return list
end

local function sendUpdate(p)
	local list = {}
	for _, room in pairs(rooms) do
		table.insert(list, {
			Id = room.Id, Name = room.Name, Leader = room.Leader,
			Count = #roomPlayers(room), Max = room.Max,
			Visibility = room.Visibility, HasPassword = room.Password ~= "",
		})
	end
	table.sort(list, function(a, b) return a.Id < b.Id end)
	local myId = roomOf[p] or 0
	local room = rooms[myId]
	local online = {}
	for _, pl in ipairs(Players:GetPlayers()) do
		table.insert(online, {UserId = pl.UserId, Name = pl.DisplayName, InRoom = roomOf[pl] or 0})
	end
	local myInvites = {}
	for _, inv in ipairs(pruneInvites(p.UserId)) do
		local from = Players:GetPlayerByUserId(inv.From)
		local targetRoom = rooms[inv.RoomId]
		table.insert(myInvites, {
			Id = inv.Id,
			FromName = from and from.DisplayName or "Игрок",
			RoomId = inv.RoomId,
			RoomName = targetRoom and targetRoom.Name or "Отряд",
		})
	end
	LobbyUpdate:FireClient(p, {
		rooms = list,
		yourRoom = myId,
		isLeader = room ~= nil and room.Leader == p.UserId or false,
		memberCount = room and #roomPlayers(room) or 0,
		maxSize = room and room.Max or GameConfig.MaxSquadSize,
		players = online,
		invites = myInvites,
		lobbyCount = #online,
		lobbyMax = GameConfig.MaxLobbyPlayers or 30,
	})
end

local function broadcast()
	for _, p in ipairs(Players:GetPlayers()) do sendUpdate(p) end
end

local function removeFromRoom(p)
	local id = roomOf[p]
	if not id then return end
	local room = rooms[id]
	roomOf[p] = nil
	if room then
		local members = {}
		for _, uid in ipairs(room.Members) do
			if uid ~= p.UserId then table.insert(members, uid) end
		end
		room.Members = members
		if #members == 0 then
			rooms[id] = nil
		elseif room.Leader == p.UserId then
			room.Leader = members[1]
		end
	end
	broadcast()
end

LobbyRequest.OnServerEvent:Connect(function(player, action, a1, a2, a3)
	if action == "Respawn" then
		-- кнопка «В лагерь» на экране концовки: респаун на LobbySpawn
		local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
		if hum and hum.Health > 0 then hum.Health = 0 end
		return
	end

	if action == "List" then
		sendUpdate(player)
		return
	end

	if action == "Leave" then
		removeFromRoom(player)
		notify(player, "Ты вышел из отряда")
		return
	end

	if action == "Create" then
		local visibility, password, maxSize = a1, a2, a3
		if visibility ~= "Public" and visibility ~= "Friends" and visibility ~= "Password" then
			visibility = "Public"
		end
		if typeof(password) ~= "string" then password = "" end
		password = string.sub(password, 1, 8)
		if visibility ~= "Password" then password = "" end
		if visibility == "Password" and #password == 0 then
			notify(player, "Введи 4-значный пароль для закрытого отряда")
			return
		end
		maxSize = math.clamp(math.floor(tonumber(maxSize) or GameConfig.MaxSquadSize), 1, GameConfig.MaxSquadSize)

		removeFromRoom(player)
		local id = nextId
		nextId += 1
		rooms[id] = {
			Id = id,
			Name = "Отряд " .. player.DisplayName,
			Leader = player.UserId,
			Visibility = visibility,
			Password = password,
			Max = maxSize,
			Members = {player.UserId},
		}
		roomOf[player] = id
		notify(player, "Отряд создан. Нажми «Начать высадку», когда все соберутся")
		broadcast()
		return
	end

	if action == "Join" then
		local id = tonumber(a1)
		local room = id and rooms[id]
		if not room then
			notify(player, "Комната не найдена (отряд распался?)")
			return
		end
		if roomOf[player] == id then return end
		if #roomPlayers(room) >= room.Max then
			notify(player, "Отряд полон")
			return
		end
		if room.Visibility == "Password" and a2 ~= room.Password then
			notify(player, "Неверный пароль")
			return
		end
		if room.Visibility == "Friends" and room.Leader ~= player.UserId then
			local ok, isFriend = pcall(function() return player:IsFriendsWithAsync(room.Leader) end)
			if not (ok and isFriend) then
				notify(player, "Этот отряд — только для друзей командира")
				return
			end
		end

		addToRoom(player, room)
		notify(player, "Ты в отряде: " .. room.Name)
		broadcast()
		return
	end

	if action == "Invite" then
		local targetId = tonumber(a1)
		local target = targetId and Players:GetPlayerByUserId(targetId)
		if not target or target == player then return end
		local roomId = roomOf[player]
		if not roomId or not rooms[roomId] then
			-- приглашающий сам без отряда: создаём ему маленький отряд на ходу
			roomId = nextId
			nextId += 1
			rooms[roomId] = {
				Id = roomId, Name = "Отряд " .. player.DisplayName, Leader = player.UserId,
				Visibility = "Public", Password = "", Max = GameConfig.MaxSquadSize, Members = {player.UserId},
			}
			roomOf[player] = roomId
			notify(player, "Создан твой отряд — приглашай людей в него")
		end
		local room = rooms[roomId]
		if roomOf[target] == roomId then
			notify(player, target.DisplayName .. " уже в твоём отряде")
			return
		end
		if #roomPlayers(room) >= room.Max then
			notify(player, "Отряд полон")
			return
		end
		local list = pruneInvites(target.UserId)
		for _, inv in ipairs(list) do
			if inv.RoomId == roomId then
				notify(player, "Приглашение уже отправлено")
				sendUpdate(player)
				return
			end
		end
		table.insert(list, {Id = nextInviteId, From = player.UserId, RoomId = roomId, At = os.clock()})
		nextInviteId += 1
		sendUpdate(target)
		notify(player, "Приглашение отправлено: " .. target.DisplayName)
		broadcast()
		return
	end

	if action == "AcceptInvite" then
		local invId = tonumber(a1)
		local list = pruneInvites(player.UserId)
		for i, inv in ipairs(list) do
			if inv.Id == invId then
				table.remove(list, i)
				local room = rooms[inv.RoomId]
				if room then
					if #roomPlayers(room) >= room.Max then
						notify(player, "Отряд уже полон")
					else
						addToRoom(player, room)
						notify(player, "Ты в отряде: " .. room.Name)
					end
				else
					notify(player, "Отряд распался")
				end
				break
			end
		end
		broadcast()
		return
	end

	if action == "DeclineInvite" then
		local invId = tonumber(a1)
		local list = pruneInvites(player.UserId)
		for i, inv in ipairs(list) do
			if inv.Id == invId then
				table.remove(list, i)
				break
			end
		end
		sendUpdate(player)
		return
	end

	if action == "Kick" then
		local room = rooms[roomOf[player] or 0]
		if not room or room.Leader ~= player.UserId then return end
		local targetId = tonumber(a1)
		local target = targetId and Players:GetPlayerByUserId(targetId)
		if not target or target == player or roomOf[target] ~= room.Id then return end
		removeFromRoom(target)
		notify(player, "Выкинул из отряда: " .. target.DisplayName)
		notify(target, "Командир выкинул тебя из отряда")
		broadcast()
		return
	end

	if action == "Start" then
		local room = rooms[roomOf[player] or 0]
		if not room then
			notify(player, "Сначала создай отряд")
			return
		end
		if room.Leader ~= player.UserId then
			notify(player, "Только командир отряда начинает высадку")
			return
		end
		local squad = roomPlayers(room)
		if #squad == 0 then return end

		if GameConfig.UsePlaceTeleport and not RunService:IsStudio() then
			local ok, code = pcall(function() return TeleportService:ReserveServer(game.PlaceId) end)
			if not (ok and code) then
				notify(player, "Не удалось зарезервировать сервер")
				return
			end
			for _, p in ipairs(squad) do notify(p, "Перенос на сервер туннелей Кути...") end
			local ok2, err = pcall(function()
				TeleportService:TeleportToPrivateServer(game.PlaceId, code, squad, nil, {RoomId = room.Id})
			end)
			if not ok2 then
				warn("[LobbyManager] TeleportToPrivateServer: " .. tostring(err))
				for _, p in ipairs(squad) do notify(p, "Не удалось перенести отряд, попробуйте ещё раз") end
			end
			return
		end

		-- Студийный / локальный путь: генерируем карту здесь и сейчас, потом высаживаем отряд
		for _, p in ipairs(squad) do notify(p, "Генерация туннелей Кути...") end
		local MapGenerator = require(ServerScriptService:WaitForChild("MapGenerator"))
		local ok, err = MapGenerator.Generate()
		if not ok then
			warn("[LobbyManager] MapGenerator: " .. tostring(err))
			notify(player, "Генерация карты не удалась (" .. tostring(err) .. "), попробуй ещё раз")
			return
		end
		DeploySquad:Fire(squad)
		return
	end
end)

Players.PlayerRemoving:Connect(function(player)
	removeFromRoom(player)
end)

Players.PlayerAdded:Connect(function(player)
	local maxLobby = GameConfig.MaxLobbyPlayers or 30
	if #Players:GetPlayers() > maxLobby then
		player:Kick("Большое лобби Кути заполнено (" .. maxLobby .. " человек). Зайди чуть позже.")
		return
	end
	task.delay(1.5, function()
		if player.Parent then sendUpdate(player) end
	end)
end)

print("[LobbyManager] Готов: комнаты отрядов активны")
