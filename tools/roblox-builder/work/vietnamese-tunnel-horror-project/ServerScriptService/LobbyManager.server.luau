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
	LobbyUpdate:FireClient(p, {
		rooms = list,
		yourRoom = myId,
		isLeader = room ~= nil and room.Leader == p.UserId or false,
		memberCount = room and #roomPlayers(room) or 0,
		maxSize = room and room.Max or GameConfig.MaxSquadSize,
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

		removeFromRoom(player)
		table.insert(room.Members, player.UserId)
		roomOf[player] = id
		notify(player, "Ты в отряде: " .. room.Name)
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
	task.delay(1.5, function()
		if player.Parent then sendUpdate(player) end
	end)
end)

print("[LobbyManager] Готов: комнаты отрядов активны")
