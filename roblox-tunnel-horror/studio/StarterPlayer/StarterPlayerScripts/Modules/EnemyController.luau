--!strict
--[[
	EnemyController — этап 4: всё, что игрок видит и слышит от ИИ.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/EnemyController  (ModuleScript)

	Сервер присылает:
		CombatFx { kind = "vcShot",    origin, hit, userId?, headshot? } — выстрел вьетнамца
		CombatFx { kind = "enemySteps", position }                       — шаги рядом
		CombatFx { kind = "vcDeath",   position }                        — смерть бойца
		MonsterEvent { kind = "spawn" | "growl" | "proximity" | "attack" | "retreat" | "despawn" }

	Здесь только визуал и звук: трассер, вспышка у ствола, тряска, сердцебиение, тосты.
	Ни одного урона клиент не наносит и ни одного решения ИИ не принимает.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local Modules = script.Parent
local SoundController = require(Modules:WaitForChild("SoundController"))
local CameraFx = require(Modules:WaitForChild("CameraFx"))
local Ui = require(Modules:WaitForChild("Ui"))

local EnemyController = {}

local S = Config.STAGE4
local player = Players.LocalPlayer

local lastHeartbeatAt: number = 0

-- ---------------------------------------------------------------- трассер и вспышка
local function drawTracer(origin: Vector3, target: Vector3, color: Color3): ()
	local delta = target - origin
	local distance = delta.Magnitude
	if distance < 1 then
		return
	end
	local tracer = Instance.new("Part")
	tracer.Name = "VcTracer"
	tracer.Size = Vector3.new(0.07, 0.07, distance)
	tracer.CFrame = CFrame.lookAt(origin + delta * 0.5, target)
	tracer.Anchored = true
	tracer.CanCollide = false
	tracer.CanQuery = false
	tracer.CanTouch = false
	tracer.CastShadow = false
	tracer.Material = Enum.Material.Neon
	tracer.Color = color
	tracer.Transparency = 0.3
	tracer.Parent = Workspace
	task.delay(0.06, function()
		tracer:Destroy()
	end)
end

local function muzzleFlash(position: Vector3): ()
	local holder = Instance.new("Part")
	holder.Name = "VcMuzzle"
	holder.Size = Vector3.new(0.2, 0.2, 0.2)
	holder.Transparency = 1
	holder.Anchored = true
	holder.CanCollide = false
	holder.CanQuery = false
	holder.CanTouch = false
	holder.CastShadow = false
	holder.Position = position

	local light = Instance.new("PointLight")
	light.Brightness = 9
	light.Range = 22
	light.Color = Color3.fromRGB(255, 186, 120)
	light.Shadows = false
	light.Parent = holder
	holder.Parent = Workspace

	TweenService:Create(light, TweenInfo.new(0.12), { Brightness = 0, Range = 4 }):Play()
	task.delay(0.35, function()
		holder:Destroy()
	end)
end

-- ---------------------------------------------------------------- события выстрелов ИИ
local function onVcShot(packet: any): ()
	local origin = packet.origin
	local hit = packet.hit
	if typeof(origin) ~= "Vector3" then
		return
	end
	local targetPosition = if typeof(hit) == "Vector3" then hit :: Vector3 else (origin :: Vector3) + Vector3.new(0, 0, -40)
	drawTracer(origin :: Vector3, targetPosition, Color3.fromRGB(255, 128, 72))
	muzzleFlash(origin :: Vector3)

	local isVictim = packet.userId == player.UserId
	if isVictim then
		CameraFx.shake(0.5, 0.25)
		SoundController.play("Player_Hurt", 0.7)
		Ui.notice(if packet.headshot then "Пуля в голову! Живи пока можешь" else "Вас ранили — уходите с линии огня", "error")
	end
end
-- ---------------------------------------------------------------- монстр
local function setHeartbeat(volume: number): ()
	SoundController.setLoop("Heartbeat_Fast", volume, 0.6)
end

local function onMonsterEvent(packet: any): ()
	if typeof(packet) ~= "table" then
		return
	end
	local kind = packet.kind
	if kind == "spawn" then
		Ui.notice("Где-то в туннеле что-то огромное поднялось на ноги…", "warn")
		CameraFx.shake(0.25, 0.6)
	elseif kind == "growl" then
		CameraFx.shake(0.18, 0.5)
	elseif kind == "proximity" then
		local distance = tonumber(packet.distance) or 999
		local intensity = math.clamp(1 - distance / S.monster.proximityRange, 0, 1)
		local now = os.clock()
		if now - lastHeartbeatAt > 0.2 then
			lastHeartbeatAt = now
			setHeartbeat(0.15 + intensity * 0.6)
		end
	elseif kind == "attack" then
		setHeartbeat(0)
		CameraFx.shake(1.6, 0.9)
		SoundController.play("Monster_Screech", 1)
		SoundController.play("Player_Hurt", 0.9)
		Ui.notice("ОНО ДОГНАЛО ВАС", "error")
	elseif kind == "retreat" then
		setHeartbeat(0)
		Ui.notice("Монстр отступил от света фонаря", "info")
	elseif kind == "despawn" then
		setHeartbeat(0)
	end
end

-- ---------------------------------------------------------------- события бойцов
local function onCombatFx(packet: any): ()
	if typeof(packet) ~= "table" then
		return
	end
	local kind = packet.kind
	if kind == "vcShot" then
		onVcShot(packet)
	elseif kind == "enemySteps" then
		if typeof(packet.position) == "Vector3" then
			SoundController.playAt("VC_Footsteps", packet.position :: Vector3, 0.55)
		end
	elseif kind == "vcDeath" then
		-- звук смерти играет сервер из точки (его слышат все рядом) — здесь только отметка в HUD
		if typeof(packet.position) == "Vector3" then
			CameraFx.shake(0.06, 0.1)
		end
	end
end

function EnemyController.init(): ()
	Net.combatFx().OnClientEvent:Connect(onCombatFx)
	Net.monsterEvent().OnClientEvent:Connect(onMonsterEvent)

	player.CharacterAdded:Connect(function()
		setHeartbeat(0)
	end)

	print("[EnemyController] готов: трассеры вьетнамцев, шаги, сердцебиение и гул Монстра")
end

return EnemyController
