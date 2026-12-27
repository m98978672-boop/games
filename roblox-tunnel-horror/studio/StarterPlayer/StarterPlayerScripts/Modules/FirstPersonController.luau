--!strict
-- Камера хаба — свободный Classic;LockFirstPerson включается только в матче.
-- После SoldierMorphSystem повторно применяет LocalTransparencyModifier к голове,
-- каске и частям тела, чтобы они не перекрывали прицел от первого лица.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Settings = require(Shared:WaitForChild("Settings"))
local Modules = script.Parent
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))

local FirstPersonController = {}
local S = Config.CAMERA
local player = Players.LocalPlayer
local currentFov = S.fov
local fovScale = 1.0
local originalModifiers: { [BasePart]: number } = {}
local lastCharacter: Model? = nil
local lastCameraMode: Enum.CameraMode? = nil

local function camera(): Camera?
	local found = Workspace.CurrentCamera
	if found ~= nil and found.Parent ~= nil then return found end
	return nil
end

local function isFirstPerson(): boolean
	return player.CameraMode == Enum.CameraMode.LockFirstPerson
end

local function hasHideAncestor(p: BasePart, character: Model): boolean
	local current: Instance? = p
	while current ~= nil and current ~= character do
		if current:GetAttribute("FirstPersonHide") == true then return true end
		current = current.Parent
	end
	return false
end

local function applyVisibility(character: Model?): ()
	if character == nil then
		for part, original in pairs(originalModifiers) do
			if part.Parent ~= nil then part.LocalTransparencyModifier = original end
		end
		table.clear(originalModifiers)
		return
	end
	local firstPerson = isFirstPerson()
	local head = character:FindFirstChild("Head")
	for _, descendant in ipairs(character:GetDescendants()) do
		if descendant:IsA("BasePart") then
			local p = descendant :: BasePart
			local headPart = p == head or (head ~= nil and p:IsDescendantOf(head))
			local hide = firstPerson and (headPart
				or hasHideAncestor(p, character)
				or p:GetAttribute("FirstPersonHide") == true
				or p:GetAttribute("FirstPersonBodyHide") == true)
			if hide then
				if originalModifiers[p] == nil then originalModifiers[p] = p.LocalTransparencyModifier end
				-- Явно локальное свойство: остальные игроки продолжают видеть модель.
				p.LocalTransparencyModifier = 1
			elseif originalModifiers[p] ~= nil then
				p.LocalTransparencyModifier = originalModifiers[p]
				originalModifiers[p] = nil
			end
		end
	end
end

local function updateCameraMode(): ()
	if not LocalPlayerState.hasData() then return end
	local stats = LocalPlayerState.get()
	if stats.inMatch then
		player.CameraMode = Enum.CameraMode.LockFirstPerson
		player.CameraMinZoomDistance = S.zoomDistance
		player.CameraMaxZoomDistance = S.zoomDistance
	else
		player.CameraMode = Enum.CameraMode.Classic
		player.CameraMinZoomDistance = 0.5
		player.CameraMaxZoomDistance = 40
	end
	lastCameraMode = player.CameraMode
	applyVisibility(player.Character)
end

local function onRenderStepped(deltaTime: number): ()
	local character = player.Character
	if character ~= lastCharacter or player.CameraMode ~= lastCameraMode then
		if character ~= lastCharacter then applyVisibility(nil) end
		lastCharacter = character
		lastCameraMode = player.CameraMode
		applyVisibility(character)
	end
	-- Морф меняет детей Character без CharacterAdded, поэтому проверяемflags каждый кадр.
	applyVisibility(character)

	local cam = camera()
	if cam == nil then return end
	local stats = LocalPlayerState.get()
	local target = S.fov * fovScale
	if isFirstPerson() then
		if stats.underwater then target = S.underwaterFov
		elseif stats.sprinting then target = S.sprintFov end
	end
	local alpha = 1 - math.exp(-deltaTime / math.max(0.01, S.fovLerpSeconds))
	currentFov += (target - currentFov) * alpha
	if math.abs(cam.FieldOfView - currentFov) > 0.05 then cam.FieldOfView = currentFov end
end

function FirstPersonController.applySettings(settings: { [string]: any }): ()
	local scale = if typeof(settings.cameraFovScale) == "number" then settings.cameraFovScale :: number else 1
	fovScale = math.clamp(scale, 0.8, 1.3)
	currentFov = S.fov * fovScale
	local cam = camera()
	if cam ~= nil then cam.FieldOfView = currentFov end
end

function FirstPersonController.init(): ()
	-- До первого PlayerStats сервер уже установилClassic для хаба; здесь делаем то же самое.
	player.CameraMode = Enum.CameraMode.Classic
	player.CameraMinZoomDistance = 0.5
	player.CameraMaxZoomDistance = 40
	local storedScale = Settings.get("cameraFovScale")
	if typeof(storedScale) == "number" then
		fovScale = math.clamp(storedScale, 0.8, 1.3)
	else
		fovScale = 1.0
	end
	currentFov = S.fov * fovScale
	local cam = camera()
	if cam ~= nil then cam.FieldOfView = currentFov end
	RunService.RenderStepped:Connect(onRenderStepped)
	LocalPlayerState.onChange(function() updateCameraMode() end)
	player.CharacterAdded:Connect(function(character: Model)
		lastCharacter = nil
		task.defer(applyVisibility, character)
	end)
	if player.Character ~= nil then task.defer(applyVisibility, player.Character) end
	print("[FirstPersonController] готов: Classic в хабе, LockFirstPerson в матче, скрытие головы/снаряжения")
end

return FirstPersonController
