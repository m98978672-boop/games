--!strict
-- Клиентские эффекты ловушек. Сервер уже нанёс урон: здесь только звук, CameraShake,
-- вспышки, сообщения и зелёный blur/ColorCorrection от яда бамбуковой гадюки.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local TweenService = game:GetService("TweenService")
local SoundService = game:GetService("SoundService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared:WaitForChild("Net"))
local Modules = script.Parent
local SoundController = require(Modules:WaitForChild("SoundController"))
local CameraFx = require(Modules:WaitForChild("CameraFx"))
local PlayerHud = require(Modules:WaitForChild("PlayerHud"))
local Ui = require(Modules:WaitForChild("Ui"))
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))

local TrapController = {}
local player = Players.LocalPlayer
local poisonToken = 0
local poisonActive = false

local function distanceTo(position: Vector3?): number
	if position == nil then return math.huge end
	local character = player.Character
	if character == nil then return math.huge end
	local root = character:FindFirstChild("HumanoidRootPart")
	if root == nil or not root:IsA("BasePart") then return math.huge end
	return (root.Position - position).Magnitude
end

local function screenFlash(color: Color3, strength: number): ()
	local existing = Lighting:FindFirstChild("TrapFlash")
	if existing ~= nil then existing:Destroy() end
	local correction = Instance.new("ColorCorrectionEffect")
	correction.Name = "TrapFlash"
	correction.TintColor = color
	correction.Brightness = strength
	correction.Contrast = 0.2
	correction.Parent = Lighting
	TweenService:Create(correction, TweenInfo.new(0.9, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Brightness = 0,
		Contrast = 0,
	}):Play()
	task.delay(1.1, function() if correction.Parent ~= nil then correction:Destroy() end end)
end

local function setPoisonEffect(active: boolean, duration: number?): ()
	poisonToken += 1
	local token = poisonToken
	poisonActive = active
	local blur = Lighting:FindFirstChild("TrapPoisonBlur")
	local correction = Lighting:FindFirstChild("TrapPoisonColor")
	if not active then
		if blur ~= nil then blur:Destroy() end
		if correction ~= nil then correction:Destroy() end
		return
	end
	if blur == nil then
		blur = Instance.new("BlurEffect")
		blur.Name = "TrapPoisonBlur"
		blur.Parent = Lighting
	end
	if correction == nil then
		correction = Instance.new("ColorCorrectionEffect")
		correction.Name = "TrapPoisonColor"
		correction.Parent = Lighting
	end
	blur.Size = 6
	correction.Enabled = true
	correction.TintColor = Color3.fromRGB(120, 220, 120)
	correction.Saturation = -0.35
	correction.Contrast = 0.15
	correction.Brightness = -0.05
	task.delay(math.max(0.1, duration or 15), function()
		if token == poisonToken and poisonActive then setPoisonEffect(false) end
	end)
end

local function playTrapSound(name: string, position: Vector3?, volume: number?): ()
	local aliases = {
		Trap_BambooWhip = "Trap_TripwireSnap",
		Trap_Pendulum = "Trap_TripwireSnap",
		Trap_CartridgeShot = "Pistol_Fire",
		Trap_BambooViper = "Scare_2_Hallucination",
		Trap_Defuse = "Hatch_Open",
	}
	local soundName = name
	if SoundService:FindFirstChild(name, true) == nil and aliases[name] ~= nil then soundName = aliases[name] end
	SoundController.playAt(soundName, position or Vector3.zero, volume or 0.8)
end

local function onPacket(packet: any): ()
	if typeof(packet) ~= "table" then return end
	local trap = packet.trap
	if typeof(trap) ~= "string" then return end
	local position: Vector3? = if typeof(packet.position) == "Vector3" then packet.position else nil
	local isVictim = packet.victim == player.UserId
	local distance = distanceTo(position)
	local radius: number? = if typeof(packet.radius) == "number" then packet.radius else nil
	local duration: number? = if typeof(packet.duration) == "number" then packet.duration else nil
	local damaged = typeof(packet.damage) == "number" and (packet.damage :: number) > 0

	if packet.defused == true then
		if isVictim or distance < 25 then Ui.notice("Ловушка обезврежена", "info") end
		if packet.cured == true then
			setPoisonEffect(false)
			if isVictim then Ui.notice("Медик вывел яд и обработал рану", "info") end
		end
		playTrapSound("Trap_Defuse", position, 0.45)
		return
	end
	if packet.rescued == true then
		if isVictim or distance < 20 then Ui.notice("Вы выбрались из ямы Пунджи", "info") end
		return
	end

	if trap == "PunjiPit" then
		playTrapSound("Trap_PunjiFall", position, 0.9)
		if isVictim then
			CameraFx.shake(0.95, 0.45)
			screenFlash(Color3.fromRGB(190, 40, 30), 0.12)
			if damaged then PlayerHud.hitmarker(60, false) end
			Ui.notice("Пунджи! Кровотечение и замедление 8 c — вылезите или используйте аптечку", "error")
		elseif distance < 40 then CameraFx.shake(0.3, 0.25) end
	elseif trap == "BambooWhip" then
		playTrapSound("Trap_BambooWhip", position, 0.8)
		if isVictim then
			CameraFx.shake(0.65, 0.35)
			Ui.notice("Бамбуковая плеть: ползание 8 c. Обезвредьте плеть клавишей E", "error")
		elseif distance < 35 then CameraFx.shake(0.25, 0.25) end
	elseif trap == "SpikedPendulum" then
		playTrapSound("Trap_Pendulum", position, 0.9)
		local shake = if typeof(packet.shake) == "number" then packet.shake :: number else 1.35
		if packet.dodged == true and isVictim then
			CameraFx.shake(0.35, 0.2)
			Ui.notice("Вы уклонились под присед/ползание", "info")
		elseif isVictim or (radius ~= nil and distance <= radius) or distance < 25 then
			CameraFx.shake(shake, 0.5)
			if isVictim then Ui.notice("Шипы маятника! Приседайте или ползите, чтобы уклониться", "error") end
		end
	elseif trap == "TripwireGrenade" or trap == "Tripwire" then
		if packet.exploded == true then
			playTrapSound("Trap_GrenadeExplosion", position, 1)
			if isVictim or (radius ~= nil and distance <= radius * 1.5) or distance < 60 then
				CameraFx.shake(1.35, 0.55)
				screenFlash(Color3.fromRGB(255, 196, 120), 0.35)
				if isVictim then Ui.notice("Растяжка взорвалась — враги и Монстр услышали взрыв", "error") end
			end
		else
			playTrapSound("Trap_TripwireSnap", position, 0.75)
			if isVictim then Ui.notice("Растяжка! До взрыва 1,2 c — отойдите или обезвредьте", "error") end
		end
	elseif trap == "CartridgeSpike" then
		playTrapSound("Trap_CartridgeShot", position, 0.9)
		if isVictim then
			CameraFx.shake(0.75, 0.35)
			screenFlash(Color3.fromRGB(180, 50, 35), 0.12)
			Ui.notice("Патронный шип выстрелил в ногу — хромота 8 c, ловушка одноразовая", "error")
		end
	elseif trap == "SpiderHole" then
		if packet.falseScare == true then
			playTrapSound("Scare_3_VietcongAmbush", position, 0.65)
			if isVictim then
				CameraFx.shake(0.8, 0.4)
				Ui.notice("Ложная пугалка из норы — это была только тень", "warn")
			end
		else
			playTrapSound("Trap_SpiderHoleOpen", position, 0.85)
			if isVictim then
				CameraFx.shake(0.7, 0.4)
				Ui.notice("Из норы полезла засада — беги!", "error")
			end
		end
	elseif trap == "BambooViper" then
		playTrapSound("Trap_BambooViper", position, 0.7)
		if isVictim then
			setPoisonEffect(true, duration or 15)
			CameraFx.shake(0.45, 0.3)
			Ui.notice("Яд бамбуковой гадюки 15 c: зелёное зрение, нужен Медик или аптечка", "error")
		end
	elseif trap == "FalseCollapse" then
		playTrapSound("Tunnel_Collapse", position, 1)
		if isVictim or distance < 35 then CameraFx.shake(1.1, 0.5) end
		if isVictim then Ui.notice("Ложный обвал! Проход перекрыт на 12 c", "error") end
	end
end

function TrapController.init(): ()
	Net.trapTriggered().OnClientEvent:Connect(onPacket)
	LocalPlayerState.onChange(function(stats)
		if stats.poisoned and not poisonActive then
			setPoisonEffect(true, if typeof(stats.poisonRemaining) == "number" then stats.poisonRemaining :: number else 15)
		elseif not stats.poisoned and poisonActive then
			setPoisonEffect(false)
		end
	end)
	print("[TrapController] готов: 8 ловушек, CameraShake и зелёный эффект яда")
end

return TrapController
