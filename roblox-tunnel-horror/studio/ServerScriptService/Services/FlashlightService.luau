--!strict
--[[
	FlashlightService — фонарик с батареей: заряд ~2.5 минуты непрерывного света,
	ниже 20% мерцает (флаг flicker в PlayerStats), на нуле гаснет сам.
	Свет рисует КЛИЕНТ (SpotLight в Handle), сервер держит только заряд и состояние —
	поэтому нет ни одного лишнего реплицируемого объекта и нет читов «вечный фонарь».

	Куда положить: ServerScriptService/GameServer/Services/FlashlightService  (ModuleScript)
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local AntiExploit = require(script.Parent:WaitForChild("AntiExploit"))
local PlayerState = require(script.Parent:WaitForChild("PlayerState"))

local FlashlightService = {}

local S = Config.STAGE2
local TOOL_NAME = "Flashlight"

local function setOn(player: Player, state: PlayerState.State, on: boolean): boolean
	if on and state.battery <= 0 then
		Net.notify(player, "Батарея фонаря пуста — нужна новая", "warn")
		return false
	end
	if on and not PlayerState.holdsTool(state, TOOL_NAME) then
		Net.notify(player, "Фонарик не в руках — выберите слот 2", "warn")
		return false
	end
	if state.flashlightOn == on then
		return true
	end
	state.flashlightOn = on
	PlayerState.broadcast(state, true)
	Net.combatFx():FireClient(player, { kind = "flashlight", on = on })
	return true
end

-- Следим за руками: убрал фонарик из рук — свет гаснет (никакого «света из кармана»).
local function watchTools(player: Player): ()
	player.CharacterAdded:Connect(function(character: Model)
		character.ChildRemoved:Connect(function(child: Instance)
			if child:IsA("Tool") and child.Name == TOOL_NAME then
				local state = PlayerState.tryGet(player)
				if state ~= nil and state.flashlightOn then
					setOn(player, state, false)
				end
			end
		end)
	end)
end

local function drainLoop(): ()
	task.spawn(function()
		local interval = 1 / math.max(1, S.tickHz)
		while true do
			task.wait(interval)
			for _, player in ipairs(Players:GetPlayers()) do
				local state = PlayerState.tryGet(player)
				if state ~= nil and state.inMatch and state.flashlightOn then
					if not PlayerState.isAlive(state) then
						setOn(player, state, false)
						continue
					end
					state.battery = math.max(0, state.battery - interval)
					if state.battery <= 0 then
						setOn(player, state, false)
						Net.notify(player, "Фонарь погас: батарея села", "error")
					else
						PlayerState.broadcast(state, false)
					end
				end
			end
		end
	end)
end

function FlashlightService.init(): ()
	Net.toggleFlashlight().OnServerEvent:Connect(function(player: Player, desired: unknown)
		if not AntiExploit.consume(player, "flashlight", 1) then
			return
		end
		local state = PlayerState.ensure(player)
		if not state.inMatch then
			return
		end
		local on = if typeof(desired) == "boolean" then desired :: boolean else not state.flashlightOn
		setOn(player, state, on)
	end)

	Players.PlayerAdded:Connect(watchTools)
	for _, player in ipairs(Players:GetPlayers()) do
		watchTools(player)
	end

	drainLoop()
	print("[FlashlightService] готов: заряд " .. S.batterySeconds .. " c, мерцание ниже " .. math.floor(S.flickerBelow * 100) .. "%")
end

return FlashlightService
