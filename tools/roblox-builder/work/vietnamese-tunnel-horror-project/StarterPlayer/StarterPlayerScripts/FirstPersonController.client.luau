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
local stamina, exhausted = 100, false
local sprintAttrState = false
local prevVy, landDip = 0, 0
local dustTimer = 0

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
	-- новые суставы (AnimationConstraint): их Transform ведёт Animator.
	-- Записывать туда конъюгацию от C0 нельзя — рука выворачивается в «палку».
	-- Возвращаем текущее значение: присвоение становится нейтральным.
	if motor:IsA("AnimationConstraint") then
		return motor.Transform
	end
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
		if isLocal then
			local toolName = tool and tool.Name or nil
			if rig.toolName ~= toolName then
				rig.toolName = toolName
				if toolName then rig.equipAt = os.clock() end -- осмотр оружия при взятии
			end
		end
		local function guiOpen(i)
			local g = overlays[i]
			local root = g and g:FindFirstChild("Root")
			return g ~= nil and g.Enabled and root ~= nil and root.Visible
		end
		local healingSelf = isLocal and player:GetAttribute("HealingSelf") == true
		local healingAlly = isLocal and player:GetAttribute("HealingAlly") == true
		local mapOpen = isLocal and guiOpen(1)
		local wheelOpen = isLocal and guiOpen(2)
		local aiming = isLocal and tool ~= nil and isDeployed() and rig.alpha < 0.5
			and not healingSelf and not healingAlly and not mapOpen
		if not (aiming or healingSelf or healingAlly or mapOpen or rig.alpha > 0 or rig.posed) then continue end
		local motors = getMotors(character)
		if healingSelf then
			-- перевязка: правая рука елозит бинтом у груди, левая держит повязку
			local wag = math.sin(os.clock() * 7)
			local rShoulder = motors.RightShoulder or motors["Right Shoulder"]
			local lShoulder = motors.LeftShoulder or motors["Left Shoulder"]
			if rShoulder then rShoulder.Transform = jointPose(rShoulder, CFrame.Angles(math.rad(55) + wag * 0.22, 0, 0.35 + wag * 0.1)) end
			if lShoulder then lShoulder.Transform = jointPose(lShoulder, CFrame.Angles(math.rad(50), 0, -0.3)) end
			if motors.RightElbow then motors.RightElbow.Transform = jointPose(motors.RightElbow, CFrame.Angles(math.rad(-35), 0, 0)) end
		elseif healingAlly then
			-- руки тянутся к раненому, пока держится кнопка перевязки
			local reach = math.sin(os.clock() * 3) * 0.06
			local rShoulder = motors.RightShoulder or motors["Right Shoulder"]
			local lShoulder = motors.LeftShoulder or motors["Left Shoulder"]
			if rShoulder then rShoulder.Transform = jointPose(rShoulder, CFrame.Angles(math.rad(62) + reach, 0, 0.18)) end
			if lShoulder then lShoulder.Transform = jointPose(lShoulder, CFrame.Angles(math.rad(58) - reach, 0, -0.18)) end
			if motors.RightElbow then motors.RightElbow.Transform = jointPose(motors.RightElbow, CFrame.Angles(math.rad(-25), 0, 0)) end
			if motors.LeftElbow then motors.LeftElbow.Transform = jointPose(motors.LeftElbow, CFrame.Angles(math.rad(-20), 0, 0)) end
		elseif mapOpen then
			-- обе руки держат карту перед собой
			local swayM = math.sin(os.clock() * 1.8) * 0.04
			local rShoulder = motors.RightShoulder or motors["Right Shoulder"]
			local lShoulder = motors.LeftShoulder or motors["Left Shoulder"]
			if rShoulder then rShoulder.Transform = jointPose(rShoulder, CFrame.Angles(math.rad(52) + swayM, 0, 0.32)) end
			if lShoulder then lShoulder.Transform = jointPose(lShoulder, CFrame.Angles(math.rad(52) - swayM, 0, -0.32)) end
			if motors.RightElbow then motors.RightElbow.Transform = jointPose(motors.RightElbow, CFrame.Angles(math.rad(-38), 0, 0)) end
			if motors.LeftElbow then motors.LeftElbow.Transform = jointPose(motors.LeftElbow, CFrame.Angles(math.rad(-38), 0, 0)) end
		elseif aiming then
			local nowC = os.clock()
			local pitch = math.asin(math.clamp(workspace.CurrentCamera.CFrame.LookVector.Y, -0.95, 0.95))
			-- короткие жесты поверх прицела: осмотр при взятии, отдача, сухой щелчок, взмах фонаря, мел
			local equipAmt = 0
			if rig.equipAt then
				local et = (nowC - rig.equipAt) / 0.55
				if et >= 0 and et < 1 then equipAmt = math.sin(et * math.pi) end
			end
			local kick, dry, flashDip, chalkAmt = 0, 0, 0, 0
			if tool.Name == "Pistol" then
				local kickAt = player:GetAttribute("WeaponKickAt")
				if kickAt then kick = math.max(0, 1 - (nowC - kickAt) / 0.16) end
				local dryAt = player:GetAttribute("WeaponDryAt")
				if dryAt then dry = math.max(0, 1 - (nowC - dryAt) / 0.22) end
			elseif tool.Name == "Flashlight" then
				local flashAt = player:GetAttribute("FlashDipAt")
				if flashAt then flashDip = math.max(0, 1 - (nowC - flashAt) / 0.35) end
			elseif tool.Name == "Chalk" and wheelOpen then
				chalkAmt = 1
			end
			local pitchComp = -math.clamp(pitch, -1.15, 1.15) -- рука следует за взглядом: вниз-вниз, вверх-вверх
			local rotation = CFrame.Angles(math.rad(90) + pitchComp + swayY, swayX, 0)
				* CFrame.Angles(-equipAmt * 0.55 - kick * 0.16 + dry * 0.1 + flashDip * 0.3, equipAmt * 0.25, chalkAmt * math.sin(nowC * 5) * 0.12)
			local shoulder = motors.RightShoulder or motors["Right Shoulder"]
			if shoulder then shoulder.Transform = jointPose(shoulder, rotation) end
			-- вторая рука поддерживает оружие снизу вместо маха ходьбы у камеры (при осмотре подходит позже)
			local lShoulder = motors.LeftShoulder or motors["Left Shoulder"]
			if lShoulder then lShoulder.Transform = jointPose(lShoulder, CFrame.Angles(math.rad(68) - equipAmt * 0.3 + pitchComp * 0.6, 0, -0.38)) end
			if motors.LeftElbow then motors.LeftElbow.Transform = jointPose(motors.LeftElbow, CFrame.Angles(math.rad(-28), 0, 0)) end
			if motors.RightElbow then motors.RightElbow.Transform = jointPose(motors.RightElbow, CFrame.Angles(-kick * 0.35 - equipAmt * 0.3 - dry * 0.5 + chalkAmt * math.cos(nowC * 5) * 0.12, 0, 0)) end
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
local surface = {Ambient = Lighting.Ambient, Outdoor = Lighting.OutdoorAmbient, FogColor = Lighting.FogColor, FogStart = Lighting.FogStart, FogEnd = Lighting.FogEnd}
local envTarget = {Ambient = surface.Ambient, Outdoor = surface.Outdoor, FogColor = surface.FogColor, FogStart = surface.FogStart, FogEnd = surface.FogEnd}
local wasUnderground = false
local function updateEnvironment()
	local underground = workspace.CurrentCamera.CFrame.Position.Y < GameConfig.TunnelDepth
	if underground == wasUnderground then return end
	wasUnderground = underground
	if underground then
		if atmosphere then atmosphere.Parent = nil end -- с Atmosphere свойства FogEnd не действуют
		envTarget.Ambient = Color3.fromRGB(3, 3, 3)
		envTarget.Outdoor = Color3.new(0, 0, 0)
		envTarget.FogColor = Color3.new(0, 0, 0)
		envTarget.FogStart = GameConfig.TunnelFogStart
		envTarget.FogEnd = GameConfig.TunnelFogEnd
	else
		if atmosphere then atmosphere.Parent = Lighting end
		envTarget.Ambient = surface.Ambient
		envTarget.Outdoor = surface.Outdoor
		envTarget.FogColor = surface.FogColor
		envTarget.FogStart = surface.FogStart
		envTarget.FogEnd = surface.FogEnd
	end
end

-- туман и свет плавно перетекают при спуске/подъёме, а не щёлкают
local function applyEnvironment(dt)
	local k = math.min(1, dt * 2.5)
	Lighting.FogStart += (envTarget.FogStart - Lighting.FogStart) * k
	Lighting.FogEnd += (envTarget.FogEnd - Lighting.FogEnd) * k
	Lighting.Ambient = Lighting.Ambient:Lerp(envTarget.Ambient, k)
	Lighting.OutdoorAmbient = Lighting.OutdoorAmbient:Lerp(envTarget.Outdoor, k)
	Lighting.FogColor = Lighting.FogColor:Lerp(envTarget.FogColor, k)
end

---------------------------------------------------------------- КАДР
-- в первом лице видно только руки и инструменты: торс, ноги и всё навешенное на них
-- (рюкзак, разгрузка, пояс) прячем целиком — иначе на бегу/спринте в кадр лезет своё туловище
local function isBodyName(name)
	return name == "Head" or name == "Torso" or name == "UpperTorso" or name == "LowerTorso"
		or string.find(name, "Leg") ~= nil or string.find(name, "Foot") ~= nil
end

local function isArmName(name)
	return string.find(name, "Arm") ~= nil or string.find(name, "Hand") ~= nil
end

local function updateTransparency(character)
	for _, d in ipairs(character:GetDescendants()) do
		if not d:IsA("BasePart") or d.Name == "HumanoidRootPart" then continue end
		if d:FindFirstAncestorWhichIsA("Tool") then
			d.LocalTransparencyModifier = 0
			continue
		end
		local hidden
		if isBodyName(d.Name) or d:GetAttribute("HideInFirstPerson") == true
			or d:FindFirstAncestorWhichIsA("Accessory") ~= nil then
			hidden = true
		elseif isArmName(d.Name) then
			hidden = false
		else
			-- снаряжение решает по НАСТОЯЩИМ связям: приварено к руке — видно, к торсу/голове/ногам — нет.
			-- (прежняя проверка сварки на самой детали не видела привязку, и куски разгрузки парили перед глазами)
			local hasArmPeer, hasBodyPeer = false, false
			for _, peer in ipairs(d:GetConnectedParts()) do
				if peer ~= d then
					if isArmName(peer.Name) then hasArmPeer = true end
					if isBodyName(peer.Name) then hasBodyPeer = true end
				end
			end
			if hasBodyPeer and not hasArmPeer then
				hidden = true
			elseif hasArmPeer then
				hidden = false
			elseif d:GetAttribute("Gear") then
				hidden = false -- непривязанное снаряжение не трогаем
			else
				hidden = true
			end
		end
		d.LocalTransparencyModifier = hidden and 1 or 0
	end
end

-- локальная пыль при ползке: эмиттер следует за камерой, частицы остаются в мире
local dustPart, dustEmitter
local function ensureDust()
	if dustPart and dustPart.Parent then return end
	dustPart = Instance.new("Part")
	dustPart.Name = "CrawlDust"
	dustPart.Anchored, dustPart.CanCollide, dustPart.CanTouch, dustPart.CanQuery = true, false, false, false
	dustPart.Transparency = 1
	dustPart.Size = Vector3.one * 0.2
	dustPart.Parent = workspace.CurrentCamera
	dustEmitter = Instance.new("ParticleEmitter")
	dustEmitter.Color = ColorSequence.new(Color3.fromRGB(150, 135, 110))
	dustEmitter.Size = NumberSequence.new(0.5, 1.8)
	dustEmitter.Transparency = NumberSequence.new(0.75, 1)
	dustEmitter.Lifetime = NumberRange.new(0.7, 1.4)
	dustEmitter.Speed = NumberRange.new(0.3, 0.9)
	dustEmitter.SpreadAngle = Vector2.new(70, 70)
	dustEmitter.Rate = 0
	dustEmitter.LightInfluence = 0
	dustEmitter.Parent = dustPart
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
	applyEnvironment(dt)

	local crosshair = hud:FindFirstChild("Crosshair")
	if crosshair then crosshair.Visible = deployed and not open and character ~= nil end

	if not deployed then
		if wasDeployed then
			wasDeployed = false
			wantCrawl = false
			-- вернулись в лагерь (третье лицо): тело снова видно целиком
			if character then
				for _, d in ipairs(character:GetDescendants()) do
					if d:IsA("BasePart") then d.LocalTransparencyModifier = 0 end
				end
			end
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
	local velocity = root.AssemblyLinearVelocity
	local speed = Vector3.new(velocity.X, 0, velocity.Z).Magnitude
	local moving = speed > 1 and humanoid.FloorMaterial ~= Enum.Material.Air

	-- спринт на Shift со стаминой; бег слышат враги (EquipmentSystem шлёт NoiseEvent)
	local sprinting = false
	if not wantCrawl and (UserInputService:IsKeyDown(Enum.KeyCode.LeftShift) or UserInputService:IsKeyDown(Enum.KeyCode.RightShift)) then
		if moving and stamina > 0 and not exhausted then sprinting = true end
	end
	if sprinting then
		stamina = math.max(0, stamina - dt * 20)
		if stamina <= 0 then exhausted = true end
	else
		stamina = math.min(100, stamina + dt * 14)
		if stamina > 25 then exhausted = false end
	end
	if sprinting ~= sprintAttrState then
		sprintAttrState = sprinting
		player:SetAttribute("Sprinting", sprinting)
	end
	humanoid.WalkSpeed = (wantCrawl and GameConfig.CrawlSpeed or GameConfig.WalkSpeed * (sprinting and 1.55 or 1)) * multiplier
	bobWeight += ((moving and 1 or 0) - bobWeight) * math.min(1, dt * 8)
	bobTime += dt * math.max(speed, 0) * 0.75
	-- приземление после падения: короткое проседание камеры
	if humanoid.FloorMaterial ~= Enum.Material.Air and prevVy < -26 and velocity.Y > -4 then
		landDip = math.min(0.45, -prevVy * 0.008)
	end
	prevVy = velocity.Y
	landDip = math.max(0, landDip - dt * 1.8)

	local amplitude = (wantCrawl and 0.09 or 0.12) * bobWeight * (sprinting and 1.5 or 1)
	local bob = Vector3.new(math.cos(bobTime) * amplitude * 0.6, -math.abs(math.sin(bobTime)) * amplitude - landDip, 0)

	local rig = rigs[character]
	local alpha = rig and rig.alpha or 0
	local target = Vector3.new(0, GameConfig.CrawlCameraOffsetY * alpha, GameConfig.CameraForward) + bob
	humanoid.CameraOffset = humanoid.CameraOffset:Lerp(target, math.min(1, dt * 14))

	ensureDust()
	dustPart.CFrame = camera.CFrame * CFrame.new(0, -1.1, 0.6)
	dustTimer += dt
	if dustTimer > 0.14 then
		dustTimer = 0
		if wantCrawl and moving and camera.CFrame.Position.Y < GameConfig.TunnelDepth then
			dustEmitter:Emit(2)
		end
	end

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
