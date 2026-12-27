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
}

local lobbyApi: LobbyApi? = nil

local function placeInLobby(player: Player, slot: number): ()
	task.delay(0.15, function()
		if player.Parent ~= Players then
			return
		end
		if lobbyApi ~= nil and (lobbyApi :: LobbyApi).isInMatch() then
			return
		end
		MatchService.sendToLobby(player, if slot > 0 then slot else 1)
	end)
end

-- Вид от первого лица (этап 3): ставим на Player, чтобы камера не «выпрыгивала» в третий вид.
local function applyCameraMode(player: Player): ()
	local camera = Config.CAMERA
	if camera.firstPerson then
		player.CameraMode = Enum.CameraMode.LockFirstPerson
		player.CameraMinZoomDistance = camera.zoomDistance
		player.CameraMaxZoomDistance = camera.zoomDistance
	end
end

local function onCharacterAdded(player: Player, character: Model): ()
	local humanoid = character:WaitForChild("Humanoid", 10)
	if humanoid ~= nil and humanoid:IsA("Humanoid") then
		humanoid.MaxHealth = Config.PLAYER.maxHealth
		humanoid.Health = Config.PLAYER.maxHealth
		humanoid.WalkSpeed = Config.PLAYER.defaultWalkSpeed
		humanoid.JumpPower = Config.PLAYER.defaultJumpPower
	end

	if lobbyApi ~= nil and (lobbyApi :: LobbyApi).isInMatch() then
		return -- в матче точку появления выбирает MatchService/этапы 2–5
	end
	local slot = if lobbyApi ~= nil then (lobbyApi :: LobbyApi).getSlot(player) else 0
	placeInLobby(player, slot)
end

function PlayerService.init(lobby: LobbyApi): ()
	lobbyApi = lobby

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

	print("[PlayerService] готов: респавн вне матча — в комнату ожидания, вид от первого лица")
end

return PlayerService
