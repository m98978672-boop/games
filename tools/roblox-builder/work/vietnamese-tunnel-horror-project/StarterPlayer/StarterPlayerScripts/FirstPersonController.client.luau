-- StarterPlayer/StarterPlayerScripts/FirstPersonController (LocalScript)
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local ContextActionService = game:GetService("ContextActionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")

local GameConfig = require(ReplicatedStorage:WaitForChild("GameConfig"))
local AudioManager = require(ReplicatedStorage:WaitForChild("AudioManager"))
local CameraFX = require(ReplicatedStorage:WaitForChild("CameraFX"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local hud = playerGui:WaitForChild("HorrorHUD")
local overlays = {
	playerGui:WaitForChild("OldMapOverlay"),
	playerGui:WaitForChild("WallMarkWheel"),
	playerGui:WaitForChild("EndingScreenUI"),
}

AudioManager.Start()

local wantCrawl = false
local wasDeployed = false
local bobTime, bobWeight = 0, 0
local lastShake = CFrame.identity
local lastLook = nil
local swayX, swayY = 0, 0
local rigs = {} -- [character] = {alpha, phase, posed}

---------------------------------------------------------------- СОСТОЯНИЕ
local function isDeployed()
	return player:GetAttribute("Deployed") == true
end

local function overlayOpen()
	for _, gui in ipairs(overlays) do
		local root = gui:FindFirstChild("Root")
		if gui.Enabled and root and root.Visible then return true end
	end
	return false
end

local function getCharacter()
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	local root = character and character:FindFirstChild("HumanoidRootPart")
	if humanoid and root and humanoid.Health > 0 then
		return character, humanoid, root
	end
	return nil
end

---------------------------------------------------------------- ПОЛЗАНИЕ
local function canStand(character, humanoid, root)
	local hip = humanoid.HipHeight
	local height = root.Size.Y / 2 + hip
	if humanoid.RigType == Enum.HumanoidRigType.R6 then height += 2 end
	local floorY = root.Position.Y - height

	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	local ignore = {}
	for _, other in ipairs(Players:GetPlayers()) do
		if other.Character then table.insert(ignore, other.Character) end
	end
	params.FilterDescendantsInstances = ignore
	params.RespectCanCollide = true
	params.IgnoreWater = true

	for _, offset in ipairs({Vector3.zero, Vector3.new(0.9, 0, 0.6), Vector3.new(-0.9, 0, 0.6), Vector3.new(0.9, 0, -0.6), Vector3.new(-0.9, 0, -0.6)}) do
		local world = root.CFrame:VectorToWorldSpace(offset)
		local origin = Vector3.new(root.Position.X + world.X, floorY + 1.6, root.Position.Z + world.Z)
		if workspace:Raycast(origin, Vector3.new(0, GameConfig.StandClearance - 1.6, 0), params) then
			return false
		end
	end
	return true
end

local function setCrawl(value)
	local character, humanoid, root = getCharacter()
	if not character then return end
	if value == wantCrawl then return end
	if not value and not canStand(character, humanoid, root) then
		return -- над головой потолок: остаёмся лёжа
	end
	wantCrawl = value
	local rig = rigs[character]
	if value and (not rig or rig.alpha < 0.01) then
		character:SetAttribute("BaseHipHeight", humanoid.HipHeight)
	end
	humanoid:SetStateEnabled(Enum.HumanoidStateType.Jumping, not value)
	character:SetAttribute("Crawling", value)
	Remotes.CrawlState:FireServer(value)
end

ContextActionService:BindAction("Crawl", function(_, state)
	if state == Enum.UserInputState.Begin and isDeployed() and not overlayOpen() then
		setCrawl(not wantCrawl)
	end
	return Enum.ContextActionResult.Pass
end, true, Enum.KeyCode.C, Enum.KeyCode.LeftControl, Enum.KeyCode.ButtonB)
ContextActionService:SetTitle("Crawl", "Ползти")

---------------------------------------------------------------- ПРОЦЕДУРНАЯ АНИМАЦИЯ
-- rotation задаётся в пространстве родительской части, поэтому одинаково работает на R6 и R15
local function jointPose(motor, rotation, offset)
	local c0 = motor.C0.Rotation
	return c0:Inverse() * CFrame.new(offset or Vector3.zero) * rotation * c0
end

-- Новые R15-аватары используют AnimationConstraint вместо Motor6D (Avatar Joint Upgrade).
-- У обоих есть Transform и читаемый C0, поэтому дальше код общий.
local function getMotors(character)
	local motors = {}
	for _, d in ipairs(character:GetDescendants()) do
		if d:IsA("Motor6D") or d:IsA("AnimationConstraint") then motors[d.Name] = d end
	end
	return motors
end

local CRAWL_JOINTS = {"Root", "RootJoint", "Neck", "RightShoulder", "LeftShoulder", "Right Shoulder", "Left Shoulder",
	"RightElbow", "LeftElbow", "RightHip", "LeftHip", "Right Hip", "Left Hip", "RightKnee", "LeftKnee"}

local function animateCrawl(motors, alpha, phase, isLocal)
	local rx = CFrame.Angles
	local function set(name, rotation, offset)
		local motor = motors[name]
		if motor then
			motor.Transform = motor.Transform:Lerp(jointPose(motor, rotation, offset), alpha)
		end
	end
	local s = math.sin(phase)
	local rootOffset = Vector3.new(0, -0.3, isLocal and 0.7 or 0.3)
	local tilt = rx(math.rad(-75), 0, math.sin(phase) * 0.08)
	set("Root", tilt, rootOffset)
	set("RootJoint", tilt, rootOffset)
	set("Neck", rx(math.rad(65), 0, 0))
	for _, side in ipairs({{"Right", 1}, {"Left", -1}}) do
		local name, sign = side[1], side[2]
		local arm = rx(math.rad(148) + s * sign * 0.45, 0, sign * 0.25)
		set(name .. "Shoulder", arm)
		set(name .. " Shoulder", arm)
		set(name .. "Elbow", rx(math.rad(30) - s * sign * 0.3, 0, 0))
		local leg = rx(math.rad(8) - s * sign * 0.35, 0, sign * 0.2)
		set(name .. "Hip", leg)
		set(name .. " Hip", leg)
		set(name .. "Knee", rx(-math.max(0, s * sign) * 0.7, 0, 0))
	end
end

-- PreSimulation выполняется после Animator, поэтому Transform не перетирается
RunService.PreSimulation:Connect(function(dt)
	for _, other in ipairs(Players:GetPlayers()) do
		local character = other.Character
		local humanoid = character and character:FindFirstChildOfClass("Humanoid")
		local root = character and character:FindFirstChild("HumanoidRootPart")
		if not (humanoid and root) or humanoid.Health <= 0 then continue end

		local rig = rigs[character]
		if not rig then
			rig = {alpha = 0, phase = 0, posed = false}
			rigs[character] = rig
		end
		local isLocal = other == player
		local crawling
		if isLocal then
			crawling = wantCrawl
		else
			crawling = character:GetAttribute("Crawling") == true
		end
		rig.alpha += ((crawling and 1 or 0) - rig.alpha) * math.min(1, dt * 9)
		if rig.alpha < 0.01 and not crawling then rig.alpha = 0 end

		local velocity = root.AssemblyLinearVelocity
		rig.phase += dt * Vector3.new(velocity.X, 0, velocity.Z).Magnitude * 1.5

		local r15 = humanoid.RigType == Enum.HumanoidRigType.R15
		if isLocal then
			local base = character:GetAttribute("BaseHipHeight")
			if base and (rig.alpha > 0 or rig.posed) then
				local low = r15 and GameConfig.CrawlHipHeightR15 or GameConfig.CrawlHipHeightR6
				humanoid.HipHeight = base + (low - base) * rig.alpha
			end
			if rig.alpha > 0.05 then
				-- Humanoid каждый кадр включает коллизию обратно, поэтому выключаем перед физикой
				for _, name in ipairs({"Head", "UpperTorso", "LowerTorso", "Torso"}) do
					local bodyPart = character:FindFirstChild(name)
					if bodyPart then bodyPart.CanCollide = false end
				end
			end
		end

		-- рука с оружием/мелом следует за взглядом
		local tool = character:FindFirstChildOfClass("Tool")
		local aiming = isLocal and tool ~= nil and isDeployed() and rig.alpha < 0.5
		if not (aiming or rig.alpha > 0 or rig.posed) then continue end
		local motors = getMotors(character)
		if aiming then
			local pitch = math.asin(math.clamp(workspace.CurrentCamera.CFrame.LookVector.Y, -0.95, 0.95))
			local rotation = CFrame.Angles(math.rad(90) + pitch + swayY, swayX, 0)
			local shoulder = motors.RightShoulder or motors["Right Shoulder"]
			if shoulder then shoulder.Transform = jointPose(shoulder, rotation) end
			if motors.RightElbow then motors.RightElbow.Transform = CFrame.identity end
			if motors.RightWrist then motors.RightWrist.Transform = CFrame.identity end
		end

		if rig.alpha > 0 then
			animateCrawl(motors, rig.alpha, rig.phase, isLocal)
			rig.posed = true
		elseif rig.posed then
			rig.posed = false
			for _, name in ipairs(CRAWL_JOINTS) do
				if motors[name] then motors[name].Transform = CFrame.identity end
			end
		end
	end
	for character in pairs(rigs) do
		if not character.Parent then rigs[character] = nil end
	end
end)

---------------------------------------------------------------- РЕЖИМ КАМЕРЫ
local function applyCameraMode()
	if isDeployed() then
		player.CameraMaxZoomDistance = 0.5
		player.CameraMinZoomDistance = 0.5
		player.CameraMode = Enum.CameraMode.LockFirstPerson
	else
		player.CameraMode = Enum.CameraMode.Classic
		player.CameraMaxZoomDistance = 20
		player.CameraMinZoomDistance = 0.5
		task.defer(function()
			-- отодвигаем камеру после первого лица
			if isDeployed() then return end
			player.CameraMinZoomDistance = 12
			task.wait(0.2)
			if not isDeployed() then player.CameraMinZoomDistance = 0.5 end
		end)
		UserInputService.MouseBehavior = Enum.MouseBehavior.Default
		UserInputService.MouseIconEnabled = true
		local _, humanoid = getCharacter()
		if humanoid then
			humanoid.CameraOffset = Vector3.zero
			humanoid.WalkSpeed = 16
		end
	end
end
player:GetAttributeChangedSignal("Deployed"):Connect(applyCameraMode)

player.CharacterAdded:Connect(function()
	wantCrawl = false
	applyCameraMode()
end)
applyCameraMode()

---------------------------------------------------------------- ОКРУЖЕНИЕ (локально)
local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere")
local surface = {Ambient = Lighting.Ambient, Outdoor = Lighting.OutdoorAmbient, FogStart = Lighting.FogStart, FogEnd = Lighting.FogEnd}
local wasUnderground = false
local function updateEnvironment()
	local underground = workspace.CurrentCamera.CFrame.Position.Y < GameConfig.TunnelDepth
	if underground == wasUnderground then return end
	wasUnderground = underground
	if underground then
		if atmosphere then atmosphere.Parent = nil end -- с Atmosphere свойства FogEnd не действуют
		Lighting.Ambient = Color3.fromRGB(3, 3, 3)
		Lighting.OutdoorAmbient = Color3.new(0, 0, 0)
		Lighting.FogColor = Color3.new(0, 0, 0)
		Lighting.FogStart = GameConfig.TunnelFogStart
		Lighting.FogEnd = GameConfig.TunnelFogEnd
	else
		if atmosphere then atmosphere.Parent = Lighting end
		Lighting.Ambient = surface.Ambient
		Lighting.OutdoorAmbient = surface.Outdoor
		Lighting.FogStart = surface.FogStart
		Lighting.FogEnd = surface.FogEnd
	end
end

---------------------------------------------------------------- КАДР
local LIMB_WORDS = {"Arm", "Hand", "Leg", "Foot", "Torso"}

local function updateTransparency(character)
	for _, d in ipairs(character:GetDescendants()) do
		if not d:IsA("BasePart") or d.Name == "HumanoidRootPart" then continue end
		local hidden = d.Name == "Head" or d:GetAttribute("HideInFirstPerson") == true
			or d:FindFirstAncestorWhichIsA("Accessory") ~= nil
		if hidden then
			d.LocalTransparencyModifier = 1
		elseif d:FindFirstAncestorWhichIsA("Tool") or d:GetAttribute("Gear") then
			d.LocalTransparencyModifier = 0
		else
			for _, word in ipairs(LIMB_WORDS) do
				if string.find(d.Name, word) then
					d.LocalTransparencyModifier = 0
					break
				end
			end
		end
	end
end

-- убираем тряску прошлого кадра, чтобы она не накапливалась
RunService:BindToRenderStep("HorrorUndoShake", Enum.RenderPriority.Camera.Value - 1, function()
	local camera = workspace.CurrentCamera
	if camera.CameraType ~= Enum.CameraType.Scriptable then
		camera.CFrame = camera.CFrame * lastShake:Inverse()
	end
	lastShake = CFrame.identity
end)

RunService:BindToRenderStep("HorrorFirstPerson", Enum.RenderPriority.Camera.Value + 1, function(dt)
	local camera = workspace.CurrentCamera
	local deployed = isDeployed()
	local open = overlayOpen()
	local character, humanoid, root = getCharacter()
	updateEnvironment()

	local crosshair = hud:FindFirstChild("Crosshair")
	if crosshair then crosshair.Visible = deployed and not open and character ~= nil end

	if not deployed then
		if wasDeployed then
			wasDeployed = false
			wantCrawl = false
		end
		return
	end
	wasDeployed = true

	if open or not character then
		UserInputService.MouseBehavior = Enum.MouseBehavior.Default
		UserInputService.MouseIconEnabled = true
	else
		UserInputService.MouseBehavior = Enum.MouseBehavior.LockCenter
		UserInputService.MouseIconEnabled = false
	end
	if not character then return end

	updateTransparency(character)

	local multiplier = player:GetAttribute("SpeedMultiplier") or 1
	humanoid.WalkSpeed = (wantCrawl and GameConfig.CrawlSpeed or GameConfig.WalkSpeed) * multiplier

	local velocity = root.AssemblyLinearVelocity
	local speed = Vector3.new(velocity.X, 0, velocity.Z).Magnitude
	local moving = speed > 1 and humanoid.FloorMaterial ~= Enum.Material.Air
	bobWeight += ((moving and 1 or 0) - bobWeight) * math.min(1, dt * 8)
	bobTime += dt * math.max(speed, 0) * 0.75
	local amplitude = (wantCrawl and 0.09 or 0.12) * bobWeight
	local bob = Vector3.new(math.cos(bobTime) * amplitude * 0.6, -math.abs(math.sin(bobTime)) * amplitude, 0)

	local rig = rigs[character]
	local alpha = rig and rig.alpha or 0
	local target = Vector3.new(0, GameConfig.CrawlCameraOffsetY * alpha, GameConfig.CameraForward) + bob
	humanoid.CameraOffset = humanoid.CameraOffset:Lerp(target, math.min(1, dt * 14))

	if camera.CameraType ~= Enum.CameraType.Scriptable then
		local look = camera.CFrame.LookVector
		if lastLook then
			local yawDelta = math.clamp(lastLook:Cross(look).Y, -0.2, 0.2)
			swayX += (math.clamp(-yawDelta * 2.5, -0.18, 0.18) - swayX) * math.min(1, dt * 7)
			swayY = math.sin(bobTime) * 0.025 * bobWeight
		end
		lastLook = look
		camera.CFrame = camera.CFrame * CFrame.Angles(CameraFX.ConsumeRecoil(dt), 0, 0)
		lastShake = CameraFX.GetShake()
		camera.CFrame = camera.CFrame * lastShake
	end
end)

Remotes:WaitForChild("CameraShake").OnClientEvent:Connect(function(intensity, duration)
	CameraFX.Shake(intensity, duration)
end)
