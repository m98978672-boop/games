--!strict
--[[
	ScareFx — клиентская часть пяти скримеров этапа 5.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/ScareFx  (ModuleScript)

	Оверлей берётся из StarterGui/HorrorHUD/JumpscareOverlay (он приходит в PlayerGui
	вместе с HorrorHUD), поэтому картинка и вспышки видны уже в Studio:
		JumpscareOverlay (Frame, Visible = false) — тёмный задник и «шторка» скримера;
			ScareImage  (ImageLabel) — картинка скримера (пустая = работает Placeholder);
			StaticNoise (ImageLabel) — серый шум;
			FlashWhite / FlashRed (Frame) — вспышки;
			Placeholder (TextLabel) — «СКРИМЕР 3: ЗАСАДА», если ассет ещё не вставлен.

	Сервер (ScareService) присылает Remotes/TriggerJumpscare, клиент только рисует:
	картинку, шум, вспышки, тряску камеры (CameraFx.shake), «толчок» объектива через
	Humanoid.CameraOffset (не конфликтует с PlayerController/FirstPersonController),
	приглушение микса (SoundManager.duck), стингер и ложные шаги позади игрока.

	Ни один эффект не влияет на геймплей: урон, кислород и жизни считает сервер.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local Modules = script.Parent
local CameraFx = require(Modules:WaitForChild("CameraFx"))
local SoundManager = require(Modules:WaitForChild("SoundManager"))

local ScareFx = {}

local S5 = Config.STAGE5

type Elements = {
	host: Frame?,
	image: ImageLabel?,
	noise: ImageLabel?,
	flashWhite: Frame?,
	flashRed: Frame?,
	placeholder: TextLabel?,
}

local E: Elements = {
	host = nil,
	image = nil,
	noise = nil,
	flashWhite = nil,
	flashRed = nil,
	placeholder = nil,
}

local pushUntil: number = 0
local pushStrength: number = 0
local pushSeed: number = 0
local activeToken: number = 0

local SCARE_TITLES: { [number]: string } = {
	[1] = "СКРИМЕР 1: ОНО ЗДЕСЬ",
	[2] = "СКРИМЕР 2: ГАЛЛЮЦИНАЦИЯ",
	[3] = "СКРИМЕР 3: ЗАСАДА",
	[4] = "СКРИМЕР 4: ПРИЗРАК ПОД ВОДОЙ",
	[5] = "СКРИМЕР 5: СВЕТ УМИРАЕТ",
}

local function find(root: Instance?, name: string): Instance?
	if root == nil then
		return nil
	end
	return root:FindFirstChild(name, true)
end

local function create(className: string, props: { [string]: any }, parent: Instance?): Instance
	local instance = Instance.new(className)
	for key, value in pairs(props) do
		(instance :: any)[key] = value
	end
	if parent ~= nil then
		instance.Parent = parent
	end
	return instance
end

-- Запасной оверлей: если HorrorHUD/JumpscareOverlay удалили, скримеры всё равно работают.
local function buildFallback(playerGui: PlayerGui): Frame
	local screen = playerGui:FindFirstChild("HorrorHUD")
	local parent: Instance = if screen ~= nil then screen else playerGui
	local host = create("Frame", {
		Name = "JumpscareOverlay",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = Color3.fromRGB(22, 22, 22),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		Visible = false,
		ZIndex = 50,
	}, parent) :: Frame
	create("ImageLabel", { Name = "ScareImage", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, ImageTransparency = 1, ZIndex = 51 }, host)
	create("ImageLabel", { Name = "StaticNoise", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, ImageTransparency = 1, ZIndex = 52 }, host)
	create("Frame", { Name = "FlashWhite", Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(228, 226, 216), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 53 }, host)
	create("Frame", { Name = "FlashRed", Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(200, 20, 16), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 54 }, host)
	create("TextLabel", {
		Name = "Placeholder",
		Position = UDim2.fromScale(0.3, 0.44),
		Size = UDim2.fromScale(0.4, 0.12),
		BackgroundTransparency = 1,
		Font = Enum.Font.Creepster,
		TextSize = 34,
		TextColor3 = Color3.fromRGB(200, 30, 24),
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Center,
		Text = "",
		ZIndex = 55,
	}, host)
	return host
end

local function bind(playerGui: PlayerGui): ()
	local host = playerGui:FindFirstChild("JumpscareOverlay", true)
	if host == nil then
		-- HorrorHUD клонируется при спавне: даём ему немного времени
		host = playerGui:WaitForChild("HorrorHUD", 5)
	end
	local frame: Frame? = nil
	if host ~= nil and host:IsA("Frame") then
		frame = host
	elseif host ~= nil and host:IsA("ScreenGui") then
		local inner = host:FindFirstChild("JumpscareOverlay", true)
		if inner ~= nil and inner:IsA("Frame") then
			frame = inner
		end
	else
		local inner = find(playerGui, "JumpscareOverlay")
		if inner ~= nil and inner:IsA("Frame") then
			frame = inner
		end
	end
	if frame == nil then
		frame = buildFallback(playerGui)
	end

	E.host = frame
	local image = frame:FindFirstChild("ScareImage")
	E.image = if image ~= nil and image:IsA("ImageLabel") then image else nil
	local noise = frame:FindFirstChild("StaticNoise")
	E.noise = if noise ~= nil and noise:IsA("ImageLabel") then noise else nil
	local white = frame:FindFirstChild("FlashWhite")
	E.flashWhite = if white ~= nil and white:IsA("Frame") then white else nil
	local red = frame:FindFirstChild("FlashRed")
	E.flashRed = if red ~= nil and red:IsA("Frame") then red else nil
	local placeholder = frame:FindFirstChild("Placeholder")
	E.placeholder = if placeholder ~= nil and placeholder:IsA("TextLabel") then placeholder else nil
end

-- «Толчок» камеры: мягко и без конфликтов с бобингом PlayerController.
local function applyPush(deltaTime: number): ()
	local character = Players.LocalPlayer.Character
	if character == nil then
		return
	end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if humanoid == nil then
		return
	end
	if os.clock() >= pushUntil then
		return
	end
	local t = os.clock() * 26 + pushSeed
	local push = Vector3.new(
		(math.sin(t * 1.7) + math.sin(t * 3.1)) * 0.5,
		(math.cos(t * 2.3) + math.sin(t * 5.7)) * 0.5,
		0
	) * pushStrength
	local base = humanoid.CameraOffset
	humanoid.CameraOffset = Vector3.new(base.X, base.Y, base.Z) + push * deltaTime * 12
end

local function flash(frame: Frame?, color: Color3, hold: number): ()
	if frame == nil then
		return
	end
	frame.BackgroundColor3 = color
	frame.BackgroundTransparency = 0.05
	TweenService:Create(frame, TweenInfo.new(hold, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		BackgroundTransparency = 1,
	}):Play()
end

local function noiseBurst(seconds: number): ()
	local noise = E.noise
	if noise == nil then
		return
	end
	local token = activeToken
	task.spawn(function()
		local deadline = os.clock() + seconds
		noise.BackgroundTransparency = 0.45
		noise.BackgroundColor3 = Color3.fromRGB(196, 196, 188)
		while os.clock() < deadline and token == activeToken do
			noise.BackgroundTransparency = 0.55 + math.random() * 0.35
			noise.BackgroundColor3 = if math.random() > 0.5
				then Color3.fromRGB(210, 210, 200)
				else Color3.fromRGB(60, 60, 58)
			task.wait(0.03 + math.random() * 0.05)
		end
		noise.BackgroundTransparency = 1
	end)
end

local function showScareHost(): ()
	local host = E.host
	if host == nil then
		return
	end
	host.Visible = true
	host.BackgroundTransparency = 0.1
end

local function hideScreen(): ()
	local host = E.host
	local image = E.image
	if image ~= nil and image.Image ~= "" then
		TweenService:Create(image, TweenInfo.new(0.35), { ImageTransparency = 1 }):Play()
	end
	local placeholder = E.placeholder
	if placeholder ~= nil then
		TweenService:Create(placeholder, TweenInfo.new(0.35), { TextTransparency = 1 }):Play()
	end
	task.delay(0.4, function()
		if host == nil then
			return
		end
		host.Visible = false
		host.BackgroundTransparency = 1
		if placeholder ~= nil then
			placeholder.Text = ""
		end
	end)
end

local function playStinger(name: string?, position: Vector3?): ()
	if name == nil or name == "" then
		return
	end
	if position == nil then
		SoundManager.stinger(name, 1)
	else
		SoundManager.stingerAt(name, position, 0.8)
	end
end

-- ---------------------------------------------------------------- обработка пакета
local function onScare(payload: any): ()
	if typeof(payload) ~= "table" then
		return
	end
	local data = payload :: { [string]: any }
	local kind = tostring(data.kind or "scare")
	local scareId = tonumber(data.scareId) or 0
	local shake = tonumber(data.shake) or 0.8
	local duration = tonumber(data.duration) or 1.6
	local position = data.position

	if kind == "ambient" then
		-- сосед по команде «услышал» скример: только направленный звук и лёгкая тряска
		playStinger(
			if typeof(data.sound) == "string" then data.sound else nil,
			if typeof(position) == "Vector3" then position else nil
		)
		CameraFx.shake(shake, 0.4)
		return
	end

	activeToken += 1
	local token = activeToken

	-- 1. экран: тёмный задник, картинка/заглушка, шум, вспышки
	showScareHost()

	local imageUrl = if typeof(data.image) == "string" then data.image else ""
	local image = E.image
	if image ~= nil then
		if imageUrl ~= "" then
			image.Image = imageUrl
			image.ImageTransparency = 0
		else
			image.Image = ""
			image.ImageTransparency = 1
		end
	end

	local placeholder = E.placeholder
	if placeholder ~= nil then
		if imageUrl == "" then
			placeholder.Text = SCARE_TITLES[scareId] or ("СКРИМЕР " .. tostring(scareId))
			placeholder.TextTransparency = 1
			TweenService:Create(placeholder, TweenInfo.new(0.12), { TextTransparency = 0.05 }):Play()
		else
			placeholder.TextTransparency = 1
		end
	end

	flash(E.flashWhite, Color3.fromRGB(255, 255, 255), 0.18)
	flash(E.flashRed, Color3.fromRGB(150, 10, 6), 0.55)
	noiseBurst(math.min(1.2, duration))

	-- 2. звук и глушение микса
	playStinger(if typeof(data.sound) == "string" then data.sound else ("Scare_" .. tostring(scareId)), nil)

	-- 3. камера: тряска + толчок объектива
	CameraFx.shake(shake, math.max(0.35, duration * 0.6))
	pushUntil = os.clock() + math.max(0.4, duration * 0.7)
	pushStrength = shake * 1.6
	pushSeed = math.random() * 100

	-- 4. ложные шаги позади (ScareId 5 и скримеры «кто-то рядом»)
	local steps = data.falseFootsteps
	if typeof(steps) == "string" then
		local character = Players.LocalPlayer.Character
		local root = if character ~= nil then character:FindFirstChild("HumanoidRootPart") else nil
		if root ~= nil and root:IsA("BasePart") then
			local behind = (root.CFrame * CFrame.new(0, 0, 7)).Position
			task.delay(0.25, function()
				SoundManager.stingerAt(steps :: string, behind, 0.8)
			end)
		end
	end

	-- 5. уборка
	task.delay(math.max(0.5, duration), function()
		if token == activeToken then
			hideScreen()
		end
	end)
end

function ScareFx.init(): ()
	local player = Players.LocalPlayer
	local playerGui = player:WaitForChild("PlayerGui") :: PlayerGui
	bind(playerGui)

	Net.triggerJumpscare().OnClientEvent:Connect(onScare)
	RunService.RenderStepped:Connect(applyPush)

	print("[ScareFx] готов: 5 скримеров (JumpscareOverlay), тряска, ложные шаги, приглушение x"
		.. S5.sound.duckFactor)
end

return ScareFx
