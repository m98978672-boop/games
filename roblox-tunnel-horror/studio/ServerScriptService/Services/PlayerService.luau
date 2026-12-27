--!strict
--[[
	PlayerService — жизненный цикл персонажа вне матча: игрок всегда появляется в комнате
	ожидания (LobbySpawn_1..4), а не там, где умер. В матче респавном управляют этапы 2–5.

	Куда положить: ServerScriptService/Services/PlayerService  (ModuleScript)
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local MatchService = require(script.Parent:WaitForChild("MatchService"))

local PlayerService = {}

export type LobbyApi = {
	isMember: (player: Player) -> boolean,
	getSlot: (player: Player) -> number,
	isInMatch: () -> boolean,
	isPlayerInMatch: ((player: Player) -> boolean)?,
}

local lobbyApi: LobbyApi? = nil

local function playerInMatch(player: Player): boolean
	local lobby = lobbyApi
	if lobby == nil then
		return false
	end
	local perPlayer = lobby.isPlayerInMatch
	if perPlayer ~= nil then
		return perPlayer(player)
	end
	return lobby.isInMatch()
end

local function placeInLobby(player: Player, slot: number): ()
	task.delay(0.15, function()
		if player.Parent ~= Players then
			return
		end
		if playerInMatch(player) then
			return
		end
		MatchService.sendToLobby(player, if slot > 0 then slot else 1)
	end)
end

-- Classic — свободная камера хаба; LockFirstPerson — только во время матча.
local function applyCameraMode(player: Player): ()
	local camera = Config.CAMERA
	if playerInMatch(player) and camera.firstPerson then
		player.CameraMode = Enum.CameraMode.LockFirstPerson
		player.CameraMinZoomDistance = camera.zoomDistance
		player.CameraMaxZoomDistance = camera.zoomDistance
	else
		player.CameraMode = Enum.CameraMode.Classic
		player.CameraMinZoomDistance = 0.5
		player.CameraMaxZoomDistance = 40
	end
end

local function onCharacterAdded(player: Player, character: Model): ()
	local humanoid = character:WaitForChild("Humanoid", 10)
	-- В матче MaxHealth принадлежит SoldierMorphSystem (100/110/120/130),
	-- поэтому стандартный респавн не должен его перезаписывать.
	if humanoid ~= nil and humanoid:IsA("Humanoid") and not playerInMatch(player) then
		humanoid.MaxHealth = Config.PLAYER.maxHealth
		humanoid.Health = Config.PLAYER.maxHealth
		humanoid.WalkSpeed = Config.PLAYER.defaultWalkSpeed
		humanoid.JumpPower = Config.PLAYER.defaultJumpPower
	end

	if playerInMatch(player) then
		applyCameraMode(player)
		return -- в матче точку появления выбирает MatchService/этапы 2–5
	end
	applyCameraMode(player)
	local slot = if lobbyApi ~= nil then (lobbyApi :: LobbyApi).getSlot(player) else 0
	placeInLobby(player, slot)
end

function PlayerService.init(lobby: LobbyApi): ()
	lobbyApi = lobby

	MatchService.onMatchStart(function(roster: { any }): ()
		for _, entry in ipairs(roster) do
			if entry.player ~= nil then applyCameraMode(entry.player) end
		end
	end)
	MatchService.onMatchEnd(function(): ()
		for _, player in ipairs(Players:GetPlayers()) do applyCameraMode(player) end
	end)

	Players.PlayerAdded:Connect(function(player: Player)
		applyCameraMode(player)
		player.CharacterAdded:Connect(function(character: Model)
			onCharacterAdded(player, character)
		end)
	end)

	for _, player in ipairs(Players:GetPlayers()) do
		applyCameraMode(player)
		player.CharacterAdded:Connect(function(character: Model)
			onCharacterAdded(player, character)
		end)
		if player.Character ~= nil then
			task.spawn(onCharacterAdded, player, player.Character)
		end
	end

	print("[PlayerService] готов: респавн вне матча — хаб Classic, в матче LockFirstPerson")
end

return PlayerService
