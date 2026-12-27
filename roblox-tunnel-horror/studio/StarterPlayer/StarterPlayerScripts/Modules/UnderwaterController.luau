--!strict
--[[
	UnderwaterController — этап 3: всё, что видит и слышит игрок под водой.
	Сервер только сообщает событиями Remotes/OxygenUpdate («погрузился», «всплыл»,
	«воздуха на 35 %», «нет воздуха», «утоп»), а клиент рисует мутную воду, пузыри,
	приглушает звук и качает камеру. Поэтому у каждого игрока своя вода: если один
	плавает в затопленном зале, второй в сухом туннеле видит и слышит нормально.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/UnderwaterController  (ModuleScript)

	Почему не AtmosphereService: он глобальный (свет общий для всех), а погружение личное.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local Modules = script.Parent
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))
local SoundController = require(Modules:WaitForChild("SoundController"))
local SoundManager = require(Modules:WaitForChild("SoundManager"))
local CameraFx = require(Modules:WaitForChild("CameraFx"))
local Ui = require(Modules:WaitForChild("Ui"))

local UnderwaterController = {}

local UNDERWATER = Config.ATMOSPHERE.Underwater
local player = Players.LocalPlayer

local underwater: boolean = false
local savedFog: { fogStart: number, fogEnd: number, fogColor: Color3 }? = nil
local tint: ColorCorrectionEffect? = nil
local blur: BlurEffect? = nil
local bubbles: ParticleEmitter? = nil

local function ensureEffect(className: string, name: string): Instance
	local existing = Lighting:FindFirstChild(name)
	if existing ~= nil and existing.ClassName == className then
		return existing
	end
	if existing ~= nil then
		existing:Destroy()
	end
	local created = Instance.new(className)
	created.Name = name
	created.Parent = Lighting
	return created
end

local function attachBubbles(): ()
	local character = player.Character
	if character == nil then
		return
	end
	local head = character:FindFirstChild("Head")
	if head == nil or not head:IsA("BasePart") then
		return
	end
	local existing = head:FindFirstChild("WaterBubbles")
	if existing ~= nil then
		existing:Destroy()
	end

	local attachment = Instance.new("Attachment")
	attachment.Name = "WaterBubblesAttachment"
	attachment.Position = Vector3.new(0, -0.4, 0.3)
	attachment.Parent = head

	local emitter = Instance.new("ParticleEmitter")
	emitter.Name = "WaterBubbles"
	emitter.Texture = "rbxasset://textures/particles/sparkles_main.dds"
	emitter.Rate = 7
	emitter.Lifetime = NumberRange.new(0.6, 1.4)
	emitter.Speed = NumberRange.new(1.2, 2.6)
	emitter.SpreadAngle = Vector2.new(35, 35)
	emitter.Size = NumberSequence.new(0.18, 0.02)
	emitter.Transparency = NumberSequence.new(0.35, 1)
	emitter.Color = ColorSequence.new(Color3.fromRGB(196, 226, 226))
	emitter.LightEmission = 0.15
	emitter.LightInfluence = 0.2
	emitter.Acceleration = Vector3.new(0, 9, 0)
	emitter.Parent = attachment
	bubbles = emitter
end

local function detachBubbles(): ()
	local character = player.Character
	if character == nil then
		return
	end
	local head = character:FindFirstChild("Head")
	if head ~= nil then
		local attachment = head:FindFirstChild("WaterBubblesAttachment")
		if attachment ~= nil then
			attachment:Destroy()
		end
	end
	bubbles = nil
end

local function enterWater(depth: number?): ()
	if underwater then
		return
	end
	underwater = true

	if savedFog == nil then
		savedFog = { fogStart = Lighting.FogStart, fogEnd = Lighting.FogEnd, fogColor = Lighting.FogColor }
	end

	local fade = TweenInfo.new(0.55, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
	TweenService:Create(Lighting, fade, {
		FogStart = 0,
		FogEnd = UNDERWATER.fogEnd,
		FogColor = UNDERWATER.fogColor,
	}):Play()

	local tintEffect = ensureEffect("ColorCorrectionEffect", "UnderwaterTint") :: ColorCorrectionEffect
	tint = tintEffect
	tintEffect.Enabled = true
	tintEffect.TintColor = UNDERWATER.tint
	tintEffect.Contrast = UNDERWATER.contrast
	tintEffect.Saturation = UNDERWATER.saturation
	tintEffect.Brightness = UNDERWATER.colorBrightness

	local blurEffect = ensureEffect("BlurEffect", "UnderwaterBlur") :: BlurEffect
	blur = blurEffect
	blurEffect.Enabled = true
	blurEffect.Size = UNDERWATER.blurSize

	SoundManager.setUnderwater(true)
	SoundController.play("Water_Splash", 0.7)
	SoundController.play("Water_Submerge", 0.85)
	SoundController.setLoop("Water_SwimLoop", 0.32, 0.6)
	attachBubbles()

	if depth ~= nil and depth > 4 then
		CameraFx.shake(0.18, 0.5)
	end
end

local function exitWater(): ()
	if not underwater then
		return
	end
	underwater = false

	local fog = savedFog
	if fog ~= nil then
		TweenService:Create(Lighting, TweenInfo.new(0.7, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
			FogStart = fog.fogStart,
			FogEnd = fog.fogEnd,
			FogColor = fog.fogColor,
		}):Play()
	end

	local tintEffect = tint
	if tintEffect ~= nil then
		tintEffect.Enabled = false
	end
	local blurEffect = blur
	if blurEffect ~= nil then
		blurEffect.Size = 0
		blurEffect.Enabled = false
	end

	SoundManager.setUnderwater(false)
	SoundManager.heartbeat(0)
	SoundController.setLoop("Water_SwimLoop", 0, 0.4)
	SoundController.play("Water_Emerge", 0.8)
	detachBubbles()
end

local function onPacket(packet: any): ()
	if typeof(packet) ~= "table" then
		return
	end
	local kind = packet.kind
	if kind == "submerge" then
		enterWater(tonumber(packet.depth))
	elseif kind == "surface" then
		exitWater()
	elseif kind == "warn" then
		Ui.notice("Воздух кончается: " .. tostring(packet.label), "warn")
		SoundController.play("Water_Drowning", 0.45)
		SoundManager.heartbeat(0.65)
		CameraFx.shake(0.12, 0.3)
	elseif kind == "airpocket" then
		Ui.notice(tostring(packet.label), "info")
	elseif kind == "drown" then
		Ui.notice("Нет воздуха! Всплывай!", "error")
		SoundController.play("Water_Drowning", 0.7)
		SoundManager.heartbeat(1)
		CameraFx.shake(0.4, 0.35)
	elseif kind == "death" then
		Ui.notice(tostring(packet.label), "error")
		SoundController.play("Player_Death", 0.8)
	end
end

function UnderwaterController.isUnderwater(): boolean
	return underwater
end

function UnderwaterController.init(): ()
	Net.oxygenUpdate().OnClientEvent:Connect(onPacket)

	-- ушли из матча / умерли — вода не должна остаться на экране
	LocalPlayerState.onChange(function(stats)
		if not stats.inMatch and underwater then
			exitWater()
		end
	end)

	player.CharacterAdded:Connect(function()
		underwater = false
		bubbles = nil
		local tintEffect = tint
		if tintEffect ~= nil then
			tintEffect.Enabled = false
		end
		local blurEffect = blur
		if blurEffect ~= nil then
			blurEffect.Enabled = false
		end
		SoundController.setMuffle(false)
	end)

	print("[UnderwaterController] готов: муть, пузыри, приглушение звука, предупреждения о воздухе")
end

return UnderwaterController
