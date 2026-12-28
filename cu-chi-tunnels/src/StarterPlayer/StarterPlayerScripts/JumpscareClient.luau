--!nonstrict
--[[
	JumpscareClient — отрисовка пяти скримеров и камеры ужаса.
	Путь в Explorer: StarterPlayer/StarterPlayerScripts/JumpscareClient (LocalScript)

	Сервер (JumpscareSystem / EnemyAI) присылает RE_Jumpscare(kind, payload).
	Клиент на 1–2 секунды забирает камеру (CameraType.Scriptable), накладывает
	поверх HUD чёрную рамку, рисует силуэт и возвращает управление.

	Виды: MonsterFace, TunnelFace, WallHand, BatSwarm, FallingBody.
	Всё нарисовано из Frame/UIStroke/UIGradient — ни одной внешней картинки,
	поэтому скримеры не зависят от модерации ассетов. Текстура зерна —
	встроенная rbxasset://textures/particles/smoke_main.dds с ResampleMode.Pixelated.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local player = Players.LocalPlayer
local camera = Workspace.CurrentCamera

local state = {
	active = false,
	target = nil,
	kind = nil,
	jitter = 0,
	savedCameraType = nil,
	savedFov = 70,
}

local gui = nil
local root = nil
local faceFrame = nil
local eyeLeft = nil
local eyeRight = nil
local mouth = nil
local grain = nil
local flash = nil

-- ===========================================================================
-- ИНТЕРФЕЙС СКРИМЕРА
-- ===========================================================================
local function ensureGui()
	local playerGui = player:FindFirstChildOfClass("PlayerGui")
	if not playerGui then
		return false
	end
	if gui and gui.Parent then
		return true
	end
	gui = Instance.new("ScreenGui")
	gui.Name = "JumpscareFX"
	gui.ResetOnSpawn = false
	gui.IgnoreGuiInset = true
	gui.DisplayOrder = 60
	gui.Enabled = false
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	gui.Parent = playerGui

	root = Instance.new("Frame")
	root.Name = "Stage"
	root.Size = UDim2.fromScale(1, 1)
	root.BackgroundColor3 = Color3.fromRGB(0, 0, 0)
	root.BackgroundTransparency = 1
	root.BorderSizePixel = 0
	root.Parent = gui

	local face = Instance.new("Frame")
	face.Name = "Face"
	face.AnchorPoint = Vector2.new(0.5, 0.5)
	face.Position = UDim2.fromScale(0.5, 0.5)
	face.Size = UDim2.fromScale(0.42, 0.62)
	face.BackgroundColor3 = Color3.fromRGB(196, 188, 170)
	face.BorderSizePixel = 0
	face.BackgroundTransparency = 1
	face.Visible = false
	face.Parent = root
	local faceCorner = Instance.new("UICorner")
	faceCorner.CornerRadius = UDim.new(0.45, 0)
	faceCorner.Parent = face
	faceFrame = face

	local function eye(name, x)
		local eye = Instance.new("Frame")
		eye.Name = name
		eye.AnchorPoint = Vector2.new(0.5, 0.5)
		eye.Position = UDim2.fromScale(x, 0.4)
		eye.Size = UDim2.fromScale(0.2, 0.22)
		eye.BackgroundColor3 = Color3.fromRGB(10, 8, 8)
		eye.BorderSizePixel = 0
		eye.BackgroundTransparency = 1
		eye.Parent = face
		local corner = Instance.new("UICorner")
		corner.CornerRadius = UDim.new(0.5, 0)
		corner.Parent = eye
		return eye
	end
	eyeLeft = eye("Eye_L", 0.3)
	eyeRight = eye("Eye_R", 0.7)

	mouth = Instance.new("Frame")
	mouth.Name = "Mouth"
	mouth.AnchorPoint = Vector2.new(0.5, 0.5)
	mouth.Position = UDim2.fromScale(0.5, 0.74)
	mouth.Size = UDim2.fromScale(0.34, 0.16)
	mouth.BackgroundColor3 = Color3.fromRGB(26, 6, 6)
	mouth.BorderSizePixel = 0
	mouth.BackgroundTransparency = 1
	mouth.Parent = face

	grain = Instance.new("ImageLabel")
	grain.Name = "Grain"
	grain.Size = UDim2.fromScale(1, 1)
	grain.BackgroundTransparency = 1
	grain.Image = GameConfig.Ui.FilmGrainTexture
	grain.ImageTransparency = 0.45
	grain.ScaleType = Enum.ScaleType.Tile
	grain.TileSize = UDim2.fromOffset(180, 180)
	grain.ResampleMode = Enum.ResampleMode.Pixelated
	grain.Parent = root

	flash = Instance.new("Frame")
	flash.Name = "Flash"
	flash.Size = UDim2.fromScale(1, 1)
	flash.BackgroundColor3 = Color3.fromRGB(120, 12, 10)
	flash.BackgroundTransparency = 1
	flash.BorderSizePixel = 0
	flash.Parent = root

	return true
end

local function clearStage()
	if not root then
		return
	end
	root.BackgroundTransparency = 1
	for _, child in ipairs(root:GetChildren()) do
		if child:IsA("Frame") and child ~= faceFrame and child ~= grain and child ~= flash then
			child:Destroy()
		end
	end
	local face = faceFrame
	if face then
		face.Visible = false
		face.BackgroundTransparency = 1
		face.Size = UDim2.fromScale(0.42, 0.62)
		local eyes = { eyeLeft, eyeRight, mouth }
		for _, object in ipairs(eyes) do
			if object then
				object.BackgroundTransparency = 1
			end
		end
	end
	if flash then
		flash.BackgroundTransparency = 1
	end
	if grain then
		grain.ImageTransparency = 0.45
	end
	if gui then
		gui.Enabled = false
	end
end

-- ===========================================================================
-- КАМЕРА
-- ===========================================================================
local function bindCamera()
	if state.cameraBound then
		return
	end
	state.cameraBound = true
	RunService:BindToRenderStep("CuChiScare", Enum.RenderPriority.Camera.Value + 2, function(dt)
		if not state.active then
			return
		end
		local current = Workspace.CurrentCamera
		if not current then
			return
		end
		camera = current
		if not state.target then
			return
		end
		local position = current.CFrame.Position
		local goal = state.target
		local desired = CFrame.lookAt(position:Lerp(goal, math.clamp(dt * 9, 0, 1)), goal)
		local noiseTime = os.clock() * 42
		local jitter = state.jitter
		local offset = Vector3.new(
			math.noise(noiseTime, 0.3, 0.7) * jitter,
			math.noise(0.9, noiseTime, 0.1) * jitter,
			0
		)
		current.CFrame = desired * CFrame.new(offset) * CFrame.Angles(
			math.rad(math.noise(noiseTime, 1.7, 0.5) * jitter * 1.6),
			math.rad(math.noise(0.4, noiseTime, 2.1) * jitter * 1.6),
			math.rad(math.noise(noiseTime, 3.1, 1.2) * jitter * 1.2)
		)
		current.FieldOfView = state.savedFov + math.noise(noiseTime, 0.2, 0.2) * jitter * 0.6
	end)
end

local function takeCamera(targetPosition, jitter)
	local current = Workspace.CurrentCamera
	if not current then
		return
	end
	camera = current
	bindCamera()
	if not state.active then
		state.savedCameraType = current.CameraType
		state.savedFov = current.FieldOfView
	end
	current.CameraType = Enum.CameraType.Scriptable
	state.target = targetPosition
	state.jitter = jitter or 0.06
	state.active = true
end

local function releaseCamera()
	local current = Workspace.CurrentCamera
	state.active = false
	state.target = nil
	if current then
		current.CameraType = state.savedCameraType or Enum.CameraType.Custom
		current.FieldOfView = state.savedFov
	end
end

-- ===========================================================================
-- СКРИМЕРЫ
-- ===========================================================================
local function finish(duration)
	task.delay(duration, function()
		clearStage()
		releaseCamera()
	end)
end

local function popIn(object, targetSize, targetPosition, time)
	if not object then
		return
	end
	object.Visible = true
	local tween = TweenService:Create(object, TweenInfo.new(time or 0.18, Enum.EasingStyle.Back, Enum.EasingDirection.Out), {
		Size = targetSize,
		Position = targetPosition,
		BackgroundTransparency = 0,
	})
	tween:Play()
end

local function monsterFace(payload)
	local anchor = payload.anchor
	local position = anchor and anchor.Position or (payload.position or Vector3.zero)
	AudioManager.PlayLocal("MonsterScream")
	AudioManager.PlayLocal("Jumpscare")

	gui.Enabled = true
	flash.BackgroundTransparency = 0.55
	TweenService:Create(flash, TweenInfo.new(0.5), { BackgroundTransparency = 1 }):Play()

	local face = faceFrame
	face.Position = UDim2.fromScale(0.5, 0.5)
	face.Size = UDim2.fromScale(0.2, 0.2)
	face.Visible = true
	popIn(face, UDim2.fromScale(0.95, 1.35), UDim2.fromScale(0.5, 0.5), 0.16)
	popIn(eyeLeft, UDim2.fromScale(0.2, 0.22), UDim2.fromScale(0.3, 0.4), 0.22)
	popIn(eyeRight, UDim2.fromScale(0.2, 0.22), UDim2.fromScale(0.7, 0.4), 0.22)
	popIn(mouth, UDim2.fromScale(0.34, 0.2), UDim2.fromScale(0.5, 0.74), 0.3)

	takeCamera(position, 0.14)
	local seconds = tonumber(payload.seconds) or 1.6
	task.delay(seconds - 0.35, function()
		if face then
			TweenService:Create(face, TweenInfo.new(0.3), {
				Size = UDim2.fromScale(1.4, 1.9),
				BackgroundTransparency = 1,
			}):Play()
		end
		if grain then
			TweenService:Create(grain, TweenInfo.new(0.3), { ImageTransparency = 1 }):Play()
		end
	end)
	finish(seconds)
end

local function tunnelFace(payload)
	AudioManager.PlayLocal("WhisperGhost")
	gui.Enabled = true
	flash.BackgroundColor3 = Color3.fromRGB(8, 10, 8)
	flash.BackgroundTransparency = 0.35
	TweenService:Create(flash, TweenInfo.new(0.8), { BackgroundTransparency = 1 }):Play()

	local face = faceFrame
	face.Size = UDim2.fromScale(0.12, 0.16)
	face.Position = UDim2.fromScale(0.5, 0.46)
	face.Visible = true
	face.BackgroundColor3 = Color3.fromRGB(206, 198, 180)
	popIn(face, UDim2.fromScale(0.26, 0.36), UDim2.fromScale(0.5, 0.46), 0.9)
	popIn(eyeLeft, UDim2.fromScale(0.05, 0.07), UDim2.fromScale(0.34, 0.42), 0.95)
	popIn(eyeRight, UDim2.fromScale(0.05, 0.07), UDim2.fromScale(0.66, 0.42), 0.95)
	mouth.BackgroundTransparency = 0
	mouth.Size = UDim2.fromScale(0.08, 0.03)
	mouth.Position = UDim2.fromScale(0.5, 0.62)

	local position = payload.position or (camera.CFrame.Position + camera.CFrame.LookVector * 10)
	takeCamera(position, 0.02)
	finish(tonumber(payload.seconds) or 1.35)
end

local function wallHand(payload)
	AudioManager.PlayLocal("TrapSpiderHole")
	gui.Enabled = true
	flash.BackgroundColor3 = Color3.fromRGB(0, 0, 0)
	flash.BackgroundTransparency = 0.25
	TweenService:Create(flash, TweenInfo.new(0.7), { BackgroundTransparency = 1 }):Play()

	local hand = Instance.new("Frame")
	hand.Name = "Hand"
	hand.AnchorPoint = Vector2.new(0.5, 0.5)
	hand.Size = UDim2.fromScale(0.22, 0.3)
	hand.Position = UDim2.fromScale(1.2, 0.55)
	hand.BackgroundColor3 = Color3.fromRGB(150, 140, 124)
	hand.BorderSizePixel = 0
	hand.Parent = root
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0.3, 0)
	corner.Parent = hand

	for index = 1, 4 do
		local finger = Instance.new("Frame")
		finger.Name = "Finger_" .. index
		finger.AnchorPoint = Vector2.new(0.5, 1)
		finger.Size = UDim2.fromScale(0.16, 0.55)
		finger.Position = UDim2.fromScale(0.14 + (index - 1) * 0.24, 0.06)
		finger.BackgroundColor3 = Color3.fromRGB(160, 150, 134)
		finger.BorderSizePixel = 0
		finger.Rotation = -12 + index * 8
		finger.Parent = hand
		local fingerCorner = Instance.new("UICorner")
		fingerCorner.CornerRadius = UDim.new(0.5, 0)
		fingerCorner.Parent = finger
	end

	TweenService:Create(hand, TweenInfo.new(0.5, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Position = UDim2.fromScale(0.76, 0.55),
		Rotation = -18,
	}):Play()

	local position = payload.position or (camera.CFrame.Position + camera.CFrame.RightVector * 2)
	takeCamera(position, 0.05)
	finish(tonumber(payload.seconds) or 1.15)
end

local function batSwarm(payload)
	AudioManager.PlayLocal("TrapViper")
	AudioManager.PlayLocal("WhisperGhost")
	gui.Enabled = true
	flash.BackgroundColor3 = Color3.fromRGB(0, 0, 0)
	flash.BackgroundTransparency = 0.15
	TweenService:Create(flash, TweenInfo.new(0.9), { BackgroundTransparency = 1 }):Play()

	for index = 1, 16 do
		local bat = Instance.new("Frame")
		bat.Name = "Bat_" .. index
		bat.AnchorPoint = Vector2.new(0.5, 0.5)
		bat.Size = UDim2.fromScale(0.05, 0.02)
		bat.Position = UDim2.fromScale(-0.1, math.random())
		bat.BackgroundColor3 = Color3.fromRGB(6, 6, 6)
		bat.BorderSizePixel = 0
		bat.Rotation = math.random(-30, 30)
		bat.Parent = root

		local targetY = math.random()
		TweenService:Create(bat, TweenInfo.new(0.55 + math.random() * 0.5, Enum.EasingStyle.Linear), {
			Position = UDim2.fromScale(1.1, targetY),
			Rotation = math.random(-80, 80),
			BackgroundTransparency = 0.15,
		}):Play()
	end

	local position = payload.position or (camera.CFrame.Position + camera.CFrame.LookVector * 4)
	takeCamera(position, 0.08)
	finish(tonumber(payload.seconds) or 1.6)
end

local function fallingBody(payload)
	AudioManager.PlayLocal("LandHard")
	AudioManager.PlayLocal("BoneSnap")
	gui.Enabled = true
	flash.BackgroundColor3 = Color3.fromRGB(20, 14, 10)
	flash.BackgroundTransparency = 0.4
	TweenService:Create(flash, TweenInfo.new(0.7), { BackgroundTransparency = 1 }):Play()

	local body = Instance.new("Frame")
	body.Name = "Body"
	body.AnchorPoint = Vector2.new(0.5, 0.5)
	body.Size = UDim2.fromScale(0.3, 0.22)
	body.Position = UDim2.new(0.5, 0, -0.4, 0)
	body.BackgroundColor3 = Color3.fromRGB(64, 70, 48)
	body.BorderSizePixel = 0
	body.Rotation = 24
	body.Parent = root
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0.2, 0)
	corner.Parent = body

	local head = Instance.new("Frame")
	head.Name = "Head"
	head.AnchorPoint = Vector2.new(0.5, 0.5)
	head.Size = UDim2.fromScale(0.4, 0.5)
	head.Position = UDim2.fromScale(0.12, 0.5)
	head.BackgroundColor3 = Color3.fromRGB(124, 92, 64)
	head.BorderSizePixel = 0
	head.Parent = body
	local headCorner = Instance.new("UICorner")
	headCorner.CornerRadius = UDim.new(0.45, 0)
	headCorner.Parent = head

	local slam = TweenService:Create(body, TweenInfo.new(0.32, Enum.EasingStyle.Quad, Enum.EasingDirection.In), {
		Position = UDim2.fromScale(0.5, 0.72),
		Rotation = 8,
	})
	slam:Play()

	slam.Completed:Connect(function()
		local camera2 = Workspace.CurrentCamera
		if camera2 then
			local position = payload.position or (camera2.CFrame.Position + camera2.CFrame.LookVector * 3)
			takeCamera(position, 0.1)
		end
		AudioManager.PlayLocal("TrapCollapse")
	end)

	finish(tonumber(payload.seconds) or 1.45)
end

local BUILDERS = {
	MonsterFace = monsterFace,
	TunnelFace = tunnelFace,
	WallHand = wallHand,
	BatSwarm = batSwarm,
	FallingBody = fallingBody,
}

-- ===========================================================================
-- ПРИЁМ СОБЫТИЙ
-- ===========================================================================
Net.OnEvent("Jumpscare", function(kind, payload)
	if type(kind) ~= "string" then
		return
	end
	payload = payload or {}
	if not ensureGui() then
		return
	end
	if state.active then
		-- Скримеры не накладываются друг на друга.
		return
	end
	clearStage()
	local builder = BUILDERS[kind]
	if not builder then
		return
	end
	local ok, err = pcall(builder, payload)
	if not ok then
		warn("[JumpscareClient] ошибка скримера " .. kind .. ": " .. tostring(err))
		clearStage()
		releaseCamera()
	end
end)

-- Удар/выстрел врага: короткая вспышка + сердцебиение (без захвата камеры).
Net.OnEvent("EnemyAlert", function(kind)
	if kind == "Hit" or kind == "Shot" then
		AudioManager.PlayLocal("HeartBeat")
	elseif kind == "EnemyNear" then
		AudioManager.PlayLocal("HeartLow")
	end
end)

player.CharacterAdded:Connect(function()
	state.active = false
	clearStage()
	releaseCamera()
end)

if ensureGui() then
	gui.Enabled = false
end

warn("[JumpscareClient] готов: 5 скримеров, камера ужаса")
