--!strict
--[[
	TrapController — этап 3: клиентская реакция на сработавшие ловушки вьетнамцев.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/TrapController  (ModuleScript)

	Сервер уже посчитал урон и разослал Remotes/TrapTriggered:
		{ trap = "PunjiPit" | "Tripwire" | "SpiderHole" | "Defused", position, radius?, victim? }
	Здесь только тряска камеры, звук из точки, вспышка в глазах, тосты и хитмаркер жертвы.
	Никакого урона клиент не наносит — иначе это был бы чит.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared:WaitForChild("Net"))

local Modules = script.Parent
local SoundController = require(Modules:WaitForChild("SoundController"))
local CameraFx = require(Modules:WaitForChild("CameraFx"))
local PlayerHud = require(Modules:WaitForChild("PlayerHud"))
local Ui = require(Modules:WaitForChild("Ui"))

local TrapController = {}

local player = Players.LocalPlayer

local function distanceTo(position: Vector3?): number
	if position == nil then
		return math.huge
	end
	local character = player.Character
	if character == nil then
		return math.huge
	end
	local root = character:FindFirstChild("HumanoidRootPart")
	if root == nil or not root:IsA("BasePart") then
		return math.huge
	end
	return (root.Position - position).Magnitude
end

-- Вспышка «в глазах» — только если игрок рядом со взрывом.
local function screenFlash(color: Color3, strength: number): ()
	local existing = Lighting:FindFirstChild("TrapFlash")
	if existing ~= nil then
		existing:Destroy()
	end
	local correction = Instance.new("ColorCorrectionEffect")
	correction.Name = "TrapFlash"
	correction.TintColor = color
	correction.Brightness = strength
	correction.Contrast = 0.2
	correction.Parent = Lighting
	TweenService:Create(
		correction,
		TweenInfo.new(0.9, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
		{ Brightness = 0, Contrast = 0 }
	):Play()
	task.delay(1.1, function()
		correction:Destroy()
	end)
end

local function onPunji(position: Vector3?, isVictim: boolean): ()
	SoundController.playAt("Trap_PunjiFall", position or Vector3.zero, 0.9)
	if isVictim then
		CameraFx.shake(0.95, 0.45)
		screenFlash(Color3.fromRGB(190, 40, 30), 0.12)
		PlayerHud.hitmarker(60, false)
		Ui.notice("Пунджи! Шипы разорвали ногу — останови кровь аптечкой", "error")
	elseif distanceTo(position) < 40 then
		CameraFx.shake(0.3, 0.25)
	end
end

local function onTripwire(position: Vector3?, radius: number?, isVictim: boolean): ()
	SoundController.playAt("Trap_GrenadeExplosion", position or Vector3.zero, 1)
	local distance = distanceTo(position)
	if isVictim or (radius ~= nil and distance <= radius * 1.5) then
		CameraFx.shake(1.35, 0.55)
		screenFlash(Color3.fromRGB(255, 196, 120), 0.35)
		Ui.notice("Растяжка! Граната сработала", "error")
	elseif distance < 60 then
		CameraFx.shake(0.45, 0.35)
	end
end

local function onSpiderHole(position: Vector3?, isVictim: boolean): ()
	SoundController.playAt("Trap_SpiderHoleOpen", position or Vector3.zero, 0.85)
	SoundController.play("Monster_Crawl", 0.35)
	if isVictim then
		CameraFx.shake(0.7, 0.4)
		Ui.notice("Из норы полезли пауки — беги!", "error")
	end
end

local function onPacket(packet: any): ()
	if typeof(packet) ~= "table" then
		return
	end
	local trap = packet.trap
	local position: Vector3? = if typeof(packet.position) == "Vector3" then packet.position else nil
	local isVictim = packet.victim == player.UserId
	local radius: number? = if typeof(packet.radius) == "number" then packet.radius else nil

	if trap == "PunjiPit" then
		onPunji(position, isVictim)
	elseif trap == "Tripwire" then
		onTripwire(position, radius, isVictim)
	elseif trap == "SpiderHole" then
		onSpiderHole(position, isVictim)
	elseif trap == "Defused" then
		if distanceTo(position) < 25 then
			Ui.notice("Рядом обезвредили растяжку", "info")
		end
	end
end

function TrapController.init(): ()
	Net.trapTriggered().OnClientEvent:Connect(onPacket)
	print("[TrapController] готов: пунджи, растяжка, нора с пауками (тряска, звук, вспышка)")
end

return TrapController
