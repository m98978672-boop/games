--!strict
--[[
	FlashlightController — свет фонаря на клиенте: SpotLight в Handle инструмента,
	мерцание при низком заряде, щелчок при включении, полное отключение на нуле.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/FlashlightController  (ModuleScript)

	Почему свет локальный: SpotLight, созданный на клиенте, освещает мир только у этого
	игрока — 0 лишних реплицируемых объектов и никакого «фонаря сквозь стены».
	Заряд и состояние держит сервер (Remotes/PlayerStats), клиент только рисует.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local Modules = script.Parent
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))
local SoundController = require(Modules:WaitForChild("SoundController"))
local Ui = require(Modules:WaitForChild("Ui"))

local FlashlightController = {}

local S = Config.STAGE2
local TOOL_NAME = "Flashlight"
local BASE_RANGE = 58
local BASE_ANGLE = 62
local BASE_BRIGHTNESS = 2.6

local player = Players.LocalPlayer
local tool: Tool? = nil
local beam: SpotLight? = nil
local spill: PointLight? = nil
local lastOnState: boolean = false
local flickerClock: number = 0
local flickerValue: number = 1

local function ensureLights(handle: BasePart): ()
	local existingBeam = handle:FindFirstChild("FlashlightBeam")
	if existingBeam ~= nil and existingBeam:IsA("SpotLight") then
		beam = existingBeam
	else
		local created = Instance.new("SpotLight")
		created.Name = "FlashlightBeam"
		created.Face = Enum.NormalId.Front
		created.Angle = BASE_ANGLE
		created.Range = BASE_RANGE
		created.Brightness = 0
		created.Color = Color3.fromRGB(255, 246, 220)
		created.Shadows = true
		created.Enabled = false
		created.Parent = handle
		beam = created
	end

	local existingSpill = handle:FindFirstChild("FlashlightSpill")
	if existingSpill ~= nil and existingSpill:IsA("PointLight") then
		spill = existingSpill
	else
		local created = Instance.new("PointLight")
		created.Name = "FlashlightSpill"
		created.Range = 12
		created.Brightness = 0
		created.Color = Color3.fromRGB(255, 236, 200)
		created.Shadows = false
		created.Parent = handle
		spill = created
	end
end

local function bindTool(candidate: Tool): ()
	if candidate.Name ~= TOOL_NAME then
		return
	end
	tool = candidate
	local handle = candidate:FindFirstChild("Handle")
	if handle ~= nil and handle:IsA("BasePart") then
		ensureLights(handle)
	end
end

local function unbindTool(candidate: Tool): ()
	if candidate.Name ~= TOOL_NAME then
		return
	end
	if tool == candidate then
		tool = nil
		beam = nil
		spill = nil
	end
end

local function watchCharacter(character: Model): ()
	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Tool") then
			bindTool(child)
		end
	end
	character.ChildAdded:Connect(function(child: Instance)
		if child:IsA("Tool") then
			bindTool(child)
		end
	end)
	character.ChildRemoved:Connect(function(child: Instance)
		if child:IsA("Tool") then
			unbindTool(child)
		end
	end)
end

local function requestToggle(): ()
	local stats = LocalPlayerState.get()
	if not stats.inMatch then
		return
	end
	if tool == nil then
		Ui.notice("Фонарик не в руках — нажмите 2", "warn")
		return
	end
	Net.toggleFlashlight():FireServer(not stats.flashlight)
end

-- Мерцание: чем меньше заряд, тем чаще провалы и тем длиннее «мёртвые» промежутки.
local function updateFlicker(deltaTime: number, stats: LocalPlayerState.Stats): number
	if not stats.flashlight then
		flickerValue = 0
		return 0
	end
	if not stats.flicker then
		flickerValue = 1
		return 1
	end

	flickerClock -= deltaTime
	if flickerClock <= 0 then
		local ratio = math.clamp(stats.battery / math.max(1, stats.batteryMax * S.flickerBelow), 0, 1)
		local deadChance = 0.55 + (1 - ratio) * 0.4
		if math.random() < deadChance then
			flickerValue = math.random() * 0.25
			flickerClock = 0.04 + math.random() * 0.12
			SoundController.play("Flashlight_Flicker", 0.25)
		else
			flickerValue = 0.7 + math.random() * 0.3
			flickerClock = 0.05 + math.random() * 0.35
		end
	end
	return flickerValue
end

local function applyLight(stats: LocalPlayerState.Stats, deltaTime: number): ()
	local beamLight = beam
	local spillLight = spill
	if beamLight == nil or spillLight == nil then
		return
	end

	local multiplier = updateFlicker(deltaTime, stats)
	local on = stats.flashlight and multiplier > 0.05
	beamLight.Enabled = on
	spillLight.Brightness = if on then 0.55 * multiplier else 0
	beamLight.Brightness = if on then BASE_BRIGHTNESS * multiplier else 0
	beamLight.Range = BASE_RANGE * (if multiplier < 0.4 then 0.75 else 1)

	if stats.flashlight ~= lastOnState then
		lastOnState = stats.flashlight
		SoundController.play("Flashlight_Click", 0.5)
	end
end

function FlashlightController.init(): ()
	UserInputService.InputBegan:Connect(function(input: InputObject, processed: boolean)
		if processed then
			return
		end
		if input.KeyCode == S.keys.flashlight then
			requestToggle()
		end
	end)

	RunService.Heartbeat:Connect(function(deltaTime: number)
		local stats = LocalPlayerState.get()
		if not stats.inMatch then
			local beamLight = beam
			if beamLight ~= nil then
				beamLight.Enabled = false
			end
			return
		end
		applyLight(stats, deltaTime)
	end)

	player.CharacterAdded:Connect(function(character: Model)
		tool = nil
		beam = nil
		spill = nil
		task.defer(watchCharacter, character)
	end)
	if player.Character ~= nil then
		watchCharacter(player.Character)
	end

	print("[FlashlightController] готов: F — включить/выключить, мерцание ниже " .. math.floor(S.flickerBelow * 100) .. "%")
end

return FlashlightController
