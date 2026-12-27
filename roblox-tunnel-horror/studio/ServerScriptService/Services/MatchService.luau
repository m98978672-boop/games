--!strict
--[[
	MatchService — единственное место, где игроков физически переносят по карте.
	Порядок защищён от багов репликации: сначала затемнение у клиента, потом PivotTo
	на сервере (реплицируется автоматически), потом смена атмосферы и снятие затемнения.

	Куда положить: ServerScriptService/Services/MatchService  (ModuleScript)
	Кто вызывает: LobbyService (старт матча / возврат в лобби), этапы 2–5 (смерть, концовки).
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local WorldService = require(script.Parent:WaitForChild("WorldService"))
local AtmosphereService = require(script.Parent:WaitForChild("AtmosphereService"))
local PlayerState = require(script.Parent:WaitForChild("PlayerState"))

local MatchService = {}

export type RosterEntry = {
	player: Player,
	userId: number,
	slot: number,
	ready: boolean,
}

local inMatch = false

export type StartListener = (roster: { RosterEntry }, mode: Config.LobbyMode) -> ()
export type EndListener = () -> ()

local startListeners: { StartListener } = {}
local endListeners: { EndListener } = {}

function MatchService.isInMatch(): boolean
	return inMatch
end

-- Этапы 2–5 подписываются здесь: выдача снаряжения, спавн врагов, сброс HUD.
function MatchService.onMatchStart(callback: StartListener): ()
	table.insert(startListeners, callback)
end

function MatchService.onMatchEnd(callback: EndListener): ()
	table.insert(endListeners, callback)
end

local function fireStart(roster: { RosterEntry }, mode: Config.LobbyMode): ()
	for _, callback in ipairs(startListeners) do
		task.spawn(callback, roster, mode)
	end
end

local function fireEnd(): ()
	for _, callback in ipairs(endListeners) do
		task.spawn(callback)
	end
end

-- Ждём, пока реплицируется персонаж после респавна (иначе PivotTo уходит в никуда).
local function awaitCharacter(player: Player, timeout: number): Model?
	local deadline = os.clock() + timeout
	while os.clock() < deadline do
		local character = player.Character
		if character ~= nil and character.PrimaryPart ~= nil then
			return character
		end
		task.wait(0.1)
	end
	local fallback = player.Character
	if fallback ~= nil and fallback.PrimaryPart ~= nil then
		return fallback
	end
	return nil
end

function MatchService.teleport(player: Player, target: CFrame): boolean
	if player.Parent ~= Players then
		return false
	end
	local character = awaitCharacter(player, Config.TELEPORT.characterTimeout)
	if character == nil then
		warn("[MatchService] у " .. player.Name .. " нет персонажа — телепорт пропущен")
		return false
	end

	local humanoid = character:FindFirstChildOfClass("Humanoid")
	local walkSpeed = Config.PLAYER.defaultWalkSpeed
	if humanoid ~= nil then
		walkSpeed = humanoid.WalkSpeed
		humanoid.WalkSpeed = 0 -- не убежит в кадре затемнения
	end

	local ok = pcall(function()
		character:PivotTo(target)
	end)
	if not ok then
		warn("[MatchService] PivotTo упал для " .. player.Name)
		if humanoid ~= nil then
			humanoid.WalkSpeed = walkSpeed
		end
		return false
	end

	local root = character.PrimaryPart
	if root ~= nil then
		root.AssemblyLinearVelocity = Vector3.zero
		root.AssemblyAngularVelocity = Vector3.zero
	end

	if humanoid ~= nil then
		humanoid.Health = humanoid.MaxHealth
		task.delay(Config.TELEPORT.freezeWalkSpeed, function()
			if humanoid.Parent ~= nil then
				humanoid.WalkSpeed = walkSpeed
			end
		end)
	end
	return true
end

-- Старт матча: затемнение → расстановка у входа в туннель → ночные джунгли → свет.
function MatchService.start(roster: { RosterEntry }, _mode: Config.LobbyMode, onComplete: (boolean, string?) -> ()): ()
	task.spawn(function()
		if inMatch then
			onComplete(false, "Матч уже идёт")
			return
		end
		inMatch = true

		Net.startGame():FireAllClients({ kind = "fadeOut", text = "Спуск в туннели…" })
		task.wait(Config.TELEPORT.fadeOut)

		local placed = 0
		for index, entry in ipairs(roster) do
			if entry.player.Parent == Players then
				local target = WorldService.getSurfaceSpawn(entry.slot > 0 and entry.slot or index, #roster)
				if MatchService.teleport(entry.player, target) then
					placed += 1
				end
			end
		end

		if placed == 0 then
			inMatch = false
			Net.startGame():FireAllClients({ kind = "fadeIn" })
			onComplete(false, "Не удалось поставить игроков на поверхность — проверьте SurfaceSpawn_1..4")
			return
		end

		-- матч начался: у всех чистые патроны/батарея/стамина и своя стойка
		for _, entry in ipairs(roster) do
			if entry.player.Parent == Players then
				PlayerState.reset(entry.player, true)
			end
		end
		AtmosphereService.applyZone("Surface")
		task.wait(Config.TELEPORT.hold)
		Net.startGame():FireAllClients({ kind = "fadeIn" })
		fireStart(roster, _mode)
		onComplete(true, nil)
	end)
end

-- Возврат в лобби (смерть всей команды, концовка, ручной выход — этапы 2–5).
function MatchService.returnToLobby(roster: { RosterEntry }, onComplete: (() -> ())?): ()
	task.spawn(function()
		Net.startGame():FireAllClients({ kind = "fadeOut", text = "Возврат в лобби…" })
		task.wait(Config.TELEPORT.fadeOut)

		for index, entry in ipairs(roster) do
			if entry.player.Parent == Players then
				MatchService.teleport(entry.player, WorldService.getLobbySpawn(entry.slot > 0 and entry.slot or index))
			end
		end

		AtmosphereService.applyZone("Lobby")
		for _, entry in ipairs(roster) do
			if entry.player.Parent == Players then
				PlayerState.reset(entry.player, false)
			end
		end
		inMatch = false
		fireEnd()
		task.wait(Config.TELEPORT.hold)
		Net.startGame():FireAllClients({ kind = "fadeIn" })
		if onComplete ~= nil then
			onComplete()
		end
	end)
end

-- Одиночный телепорт в лобби (респавн, кик из матча).
function MatchService.sendToLobby(player: Player, slot: number): boolean
	return MatchService.teleport(player, WorldService.getLobbySpawn(slot))
end

function MatchService.init(): ()
	inMatch = false
end

return MatchService
