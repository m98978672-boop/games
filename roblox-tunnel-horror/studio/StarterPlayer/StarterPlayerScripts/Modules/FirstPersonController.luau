--!strict
--[[
	FirstPersonController — вид от первого лица на весь матч (это хоррор, третий вид запрещён).

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/FirstPersonController  (ModuleScript)

	Что делает:
		• Player.CameraMode = LockFirstPerson и CameraMin/MaxZoomDistance = 0.5 — колесо мыши
		  и «O» больше не выбивают игрока в третий вид (значения берутся из Config.CAMERA);
		• плавно меняет FieldOfView: бег — шире, под водой — уже и «давит»;
		• прячет голову/шляпу локального персонажа, чтобы вблизи не перекрывать обзор
		  (двигать камеру и делать боббинг продолжает PlayerController).

	Дополнительно (по желанию, для порядка в проекте): в Properties у StarterPlayer
	можно выставить CameraMode = LockFirstPerson и CameraMaxZoomDistance = 0.5 — тогда
	первый вид включается ещё до запуска скриптов. Скрипт делает то же самое в рантайме,
	поэтому проект работает и без ручных настроек.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Modules = script.Parent
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))

local FirstPersonController = {}

local S = Config.CAMERA
local player = Players.LocalPlayer

local currentFov: number = S.fov

local function camera(): Camera?
	local found = Workspace.CurrentCamera
	if found ~= nil and found.Parent ~= nil then
		return found
	end
	return nil
end

-- Голова и шляпы рядом с камерой мешают: гасим их только локально (движок сам это делает
-- для первого лица, но после респавна и смены персонажа модификатор иногда сбрасывается).
local function hideHeadParts(character: Model): ()
	local head = character:FindFirstChild("Head")
	if head ~= nil and head:IsA("BasePart") then
		head.LocalTransparencyModifier = 1
		for _, child in ipairs(head:GetChildren()) do
			if child:IsA("BasePart") then
				child.LocalTransparencyModifier = 1
			end
		end
	end
	for _, accessory in ipairs(character:GetChildren()) do
		if accessory:IsA("Accessory") then
			local handle = accessory:FindFirstChildWhichIsA("BasePart")
			if handle ~= nil then
				handle.LocalTransparencyModifier = 1
			end
		end
	end
end

local function onRenderStepped(deltaTime: number): ()
	local cam = camera()
	if cam == nil then
		return
	end

	local stats = LocalPlayerState.get()
	local target = S.fov
	if stats.underwater then
		target = S.underwaterFov
	elseif stats.sprinting then
		target = S.sprintFov
	end

	-- экспоненциальная интерполяция: не зависит от частоты кадров
	local alpha = 1 - math.exp(-deltaTime / math.max(0.01, S.fovLerpSeconds))
	currentFov += (target - currentFov) * alpha
	if math.abs(cam.FieldOfView - currentFov) > 0.05 then
		cam.FieldOfView = currentFov
	end

	-- голова может «проявиться» после респавна/смены персонажа — гасим каждый кадр
	local character = player.Character
	if character ~= nil then
		local head = character:FindFirstChild("Head")
		if head ~= nil and head:IsA("BasePart") and head.LocalTransparencyModifier < 1 then
			hideHeadParts(character)
		end
	end
end

function FirstPersonController.init(): ()
	if S.firstPerson then
		player.CameraMode = Enum.CameraMode.LockFirstPerson
		player.CameraMinZoomDistance = S.zoomDistance
		player.CameraMaxZoomDistance = S.zoomDistance
	end

	currentFov = S.fov
	local cam = camera()
	if cam ~= nil then
		cam.FieldOfView = S.fov
	end

	RunService.RenderStepped:Connect(onRenderStepped)

	player.CharacterAdded:Connect(function(character: Model)
		task.defer(hideHeadParts, character)
	end)
	if player.Character ~= nil then
		task.defer(hideHeadParts, player.Character)
	end

	print("[FirstPersonController] готов: вид от первого лица, FOV " .. S.fov .. " (" .. S.sprintFov .. " бег, "
		.. S.underwaterFov .. " вода)")
end

return FirstPersonController
