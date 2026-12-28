--!nonstrict
--[[
	FirstPersonController — жёсткое первое лицо, ползание, покачивание, тряска.
	Путь в Explorer:
	StarterPlayer/StarterPlayerScripts/FirstPersonController (LocalScript)

	Что делает:
	1. Лобби: Classic-камера, свободный курсор, видны чужие аватары.
	2. Туннели (атрибут Deployed = true): LockFirstPerson, зум 0.5/0.5,
	   курсор заперт в центре, прицел-точка 6x6 из HorrorHUD.
	3. Любое открытое меню (OldMapOverlay / WallMarkWheel / EndingScreenUI или
	   атрибут UIOpen) — курсор освобождается, прицел гаснет, камера остаётся
	   первой, чтобы игрока не «выкинуло» в третье лицо.
	4. Ползание без Sit/PlatformStand: поза строится через Motor6D.Transform,
	   камера опускается, WalkSpeed задаёт сервер, встать можно только если
	   Raycast вверх чист (низкий лаз не даст встать).
	5. Покачивание при ходьбе, инерция оружия (sway), тряска камеры, отдача.
	6. Скрывает Head/лицо/аксессуары/детали с HideInFirstPerson, оставляя
	   торс, руки и ноги видимыми.
]]

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local player = Players.LocalPlayer
local camera = Workspace.CurrentCamera

local ATTR = GameConfig.Attributes
local TAGS = GameConfig.Tags
local CFG = GameConfig.Character
local UI = GameConfig.Ui

-- ===========================================================================
-- СОСТОЯНИЕ
-- ===========================================================================
local state = {
	character = nil,
	humanoid = nil,
	root = nil,
	deployed = false,
	crawlRequested = false,
	crawlAlpha = 0, -- 0 = стоим, 1 = ползём (визуально)
	poseActive = false,
	bobPhase = 0,
	bobAmount = 0,
	stepDistance = 0,
	recoilKick = 0,
	sway = Vector2.new(0, 0),
	mode = "",
	menuOpen = false,
	lastZoneTouch = 0,
}

local shake = { amount = 0, duration = 0.001, remaining = 0 }

local hiddenParts = {}
local visibleParts = {}
local characterConnections = {}
local zoneConnections = {}
local zoneParts = {}

local function disconnectAll(list)
	for index = #list, 1, -1 do
		local connection = list[index]
		if connection and connection.Connected then
			connection:Disconnect()
		end
		list[index] = nil
	end
end

-- ===========================================================================
-- ПОЛЕЗНЫЕ ФУНКЦИИ
-- ===========================================================================
local function getPlayerGui()
	return player:FindFirstChildOfClass("PlayerGui")
end

local function getHud()
	local playerGui = getPlayerGui()
	if not playerGui then
		return nil
	end
	return playerGui:FindFirstChild(UI.Hud)
end

local function setReticleVisible(visible)
	local hud = getHud()
	if not hud then
		return
	end
	local reticle = hud:FindFirstChild(UI.Reticle)
	if reticle and reticle:IsA("GuiObject") then
		reticle.Visible = visible
	end
end

local function isMenuOpen()
	local uiOpen = player:GetAttribute(ATTR.UIOpen)
	if typeof(uiOpen) == "string" and uiOpen ~= "" then
		return true
	end
	local playerGui = getPlayerGui()
	if not playerGui then
		return false
	end
	for _, name in ipairs(UI.MenuScreens) do
		local gui = playerGui:FindFirstChild(name)
		if gui and gui:IsA("ScreenGui") and gui.Enabled then
			return true
		end
	end
	return false
end

local function isDeployedPlayer()
	return player:GetAttribute(ATTR.Deployed) == true
end

-- ===========================================================================
-- КЛАССИФИКАЦИЯ ДЕТАЛЕЙ ПЕРСОНАЖА (что скрывать в первом лице)
-- ===========================================================================
local function shouldHide(instance)
	if not instance:IsA("BasePart") then
		return false
	end
	if instance:GetAttribute(ATTR.HideInFirstPerson) then
		return true
	end
	if instance.Name == "Head" or instance.Name == "Face" then
		return true
	end
	if instance.Name == "Handle" then
		local parent = instance.Parent
		if parent and (parent:IsA("Accessory") or parent:IsA("Accoutrement")) then
			return true
		end
	end
	if instance:FindFirstAncestorOfClass("Accessory") or instance:FindFirstAncestorOfClass("Accoutrement") then
		return true
	end
	return false
end

local function classifyPart(instance)
	if not instance:IsA("BasePart") then
		return
	end
	if shouldHide(instance) then
		hiddenParts[instance] = true
		visibleParts[instance] = nil
	else
		visibleParts[instance] = true
		hiddenParts[instance] = nil
	end
end

local function rebuildPartCache(character)
	hiddenParts = {}
	visibleParts = {}
	for _, instance in ipairs(character:GetDescendants()) do
		classifyPart(instance)
	end
end

local function clearPartCache()
	hiddenParts = {}
	visibleParts = {}
end

-- ===========================================================================
-- СУСТАВЫ И ПРОЦЕДУРНОЕ ПОЛЗАНИЕ (для себя и для напарников)
-- Motor6D.Transform не реплицируется, поэтому позу каждому персонажу считает
-- КАЖДЫЙ клиент по атрибуту Crawling. Иначе напарник «ползёт столбом».
-- ===========================================================================
local localRig = { joints = {}, alpha = 0, phase = 0, active = false }
local remoteRigs = {} -- [character] = { joints, alpha, phase, active, humanoid, root }

local function newRig()
	return { joints = {}, alpha = 0, phase = 0, active = false }
end

local function collectJoints(character, rig)
	rig.joints = {}
	for _, instance in ipairs(character:GetDescendants()) do
		if instance:IsA("Motor6D") then
			rig.joints[instance.Name] = instance
		end
	end
end

local function resetRig(rig)
	for _, motor in pairs(rig.joints) do
		if motor.Parent then
			motor.Transform = CFrame.identity
		end
	end
	rig.active = false
end

local function applyRigPose(rig, alpha, phase)
	if alpha <= 0.001 then
		if rig.active then
			resetRig(rig)
		end
		return
	end
	rig.active = true
	local stride = math.sin(phase) * alpha
	for name, angles in pairs(CFG.CrawlPose) do
		local motor = rig.joints[name]
		if motor and motor.Parent then
			local extra = 0
			if string.find(name, "Arm") then
				extra = stride * CFG.CrawlStride.Arms * (string.sub(name, 1, 4) == "Left" and 1 or -1)
			elseif string.find(name, "Leg") then
				extra = -stride * CFG.CrawlStride.Legs * (string.sub(name, 1, 4) == "Left" and 1 or -1)
			end
			motor.Transform = CFrame.Angles(
				math.rad(angles.X * alpha + extra),
				math.rad(angles.Y * alpha),
				math.rad(angles.Z * alpha)
			)
		end
	end
end

-- ===========================================================================
-- НИЗКИЕ ЛАЗЫ: КЛИЕНТ ТОЛЬКО ПРЕДУГАДЫВАЕТ, РЕШАЕТ СЕРВЕР
-- ===========================================================================
local function markZoneTouched()
	state.lastZoneTouch = os.clock()
end

local function connectZonePart(part)
	if zoneConnections[part] then
		return
	end
	zoneConnections[part] = part.Touched:Connect(function(hit)
		local character = state.character
		if not character then
			return
		end
		if hit and hit:IsDescendantOf(character) then
			markZoneTouched()
		end
	end)
end

local function refreshZones()
	for part, connection in pairs(zoneConnections) do
		if not part.Parent then
			connection:Disconnect()
			zoneConnections[part] = nil
		end
	end
	zoneParts = CollectionService:GetTagged(TAGS.CrawlZone)
	for _, part in ipairs(zoneParts) do
		if part:IsA("BasePart") then
			connectZonePart(part)
		end
	end
end

local function isInCrawlZone()
	-- Голосование по времени: касание живёт 0.35 сек после последнего Touch.
	if os.clock() - state.lastZoneTouch < 0.35 then
		return true
	end
	return false
end

-- ===========================================================================
-- ЗАПРОСЫ ПОЛЗАНИЯ
-- ===========================================================================
local function canStandHere()
	local root = state.root
	if not root then
		return false
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { state.character }
	params.IgnoreWater = true
	local origin = root.Position + Vector3.new(0, 1.5, 0)
	local distance = math.max(CFG.StandCeilingClearance - 1.5, 0.5)
	local result = Workspace:Raycast(origin, Vector3.new(0, distance, 0), params)
	return result == nil
end

local addShake -- объявлено ниже, но нужно toggleCrawl выше

local function requestCrawl(wantCrawl)
	if state.crawlRequested == wantCrawl then
		return
	end
	state.crawlRequested = wantCrawl
	Net.Event("SetCrawl"):FireServer(wantCrawl)
end

local function toggleCrawl()
	if state.menuOpen or not state.deployed then
		return
	end
	if state.crawlRequested then
		if isInCrawlZone() then
			addShake(0.12, 0.2)
			return
		end
		if not canStandHere() then
			addShake(0.1, 0.18)
			return
		end
		requestCrawl(false)
	else
		requestCrawl(true)
	end
end

-- ===========================================================================
-- ТРЯСКА, ОТДАЧА, SWAY
-- ===========================================================================
function addShake(intensity, duration)
	local amount = math.max(0, tonumber(intensity) or 0)
	local time = math.max(0.01, tonumber(duration) or 0.2)
	if amount >= shake.amount then
		shake.amount = amount
		shake.duration = time
		shake.remaining = time
	else
		shake.remaining = math.max(shake.remaining, time * 0.6)
	end
end

local function addRecoil(strength)
	local value = math.clamp(tonumber(strength) or 1, 0, 2.5)
	state.recoilKick = math.min(state.recoilKick + value * 3.2, 7)
	addShake(value * CFG.Sway.MaxDegrees * 0.35, 0.22)
end

local function updateSway(dt)
	if not state.deployed or state.menuOpen then
		state.sway = state.sway:Lerp(Vector2.new(0, 0), math.clamp(dt * CFG.Sway.DecaySpeed * 2, 0, 1))
		return
	end
	local delta = Vector2.new(0, 0)
	if UserInputService.MouseBehavior == Enum.MouseBehavior.LockCenter then
		delta = UserInputService:GetMouseDelta()
	end
	local target = Vector2.new(
		math.clamp(-delta.X * CFG.Sway.MouseSensitivityScale, -CFG.Sway.MaxDegrees, CFG.Sway.MaxDegrees),
		math.clamp(-delta.Y * CFG.Sway.MouseSensitivityScale, -CFG.Sway.MaxDegrees, CFG.Sway.MaxDegrees)
	)
	state.sway = state.sway:Lerp(target, math.clamp(dt * CFG.Sway.FollowSpeed, 0, 1))
	state.sway = state.sway:Lerp(Vector2.new(0, 0), math.clamp(dt * CFG.Sway.DecaySpeed * 0.5, 0, 1))
	state.recoilKick = state.recoilKick * math.exp(-dt * 9)
end

-- ===========================================================================
-- РЕЖИМ УПРАВЛЕНИЯ (ПЕРВОЕ ЛИЦО / МЕНЮ / ЛОББИ)
-- ===========================================================================
local function applyMode(mode)
	if state.mode == mode then
		return
	end
	state.mode = mode
	if mode == "locked" then
		player.CameraMode = Enum.CameraMode.LockFirstPerson
		player.CameraMinZoomDistance = 0.5
		player.CameraMaxZoomDistance = 0.5
		UserInputService.MouseBehavior = Enum.MouseBehavior.LockCenter
		UserInputService.MouseIconEnabled = false
	elseif mode == "menu" then
		-- Первое лицо остаётся (зум зажат в 0.5), но курсор свободен для кнопок.
		player.CameraMode = Enum.CameraMode.Classic
		player.CameraMinZoomDistance = 0.5
		player.CameraMaxZoomDistance = 0.5
		UserInputService.MouseBehavior = Enum.MouseBehavior.Default
		UserInputService.MouseIconEnabled = true
	else
		player.CameraMode = Enum.CameraMode.Classic
		player.CameraMinZoomDistance = 0.5
		player.CameraMaxZoomDistance = 40
		UserInputService.MouseBehavior = Enum.MouseBehavior.Default
		UserInputService.MouseIconEnabled = true
	end
	setReticleVisible(mode == "locked")
end

local function desiredMode()
	if not state.deployed then
		return "lobby"
	end
	if state.menuOpen then
		return "menu"
	end
	return "locked"
end

-- ===========================================================================
-- ПЕРСОНАЖ
-- ===========================================================================
local function unloadCharacter()
	disconnectAll(characterConnections)
	clearPartCache()
	resetRig(localRig)
	localRig.joints = {}
	state.character = nil
	state.humanoid = nil
	state.root = nil
	state.crawlAlpha = 0
	state.crawlRequested = false
	state.bobAmount = 0
end

local function loadCharacter(character)
	unloadCharacter()
	state.character = character
	local humanoid = character:WaitForChild("Humanoid", 10)
	local root = character:WaitForChild("HumanoidRootPart", 10)
	state.humanoid = humanoid
	state.root = root
	if not humanoid or not root then
		return
	end
	if humanoid.RigType == Enum.HumanoidRigType.R6 then
		warn("[FirstPersonController] персонаж R6: процедурная поза ползания рассчитана на R15, камера всё равно опустится")
	end
	rebuildPartCache(character)
	collectJoints(character, localRig)

	table.insert(characterConnections, character.DescendantAdded:Connect(function(instance)
		classifyPart(instance)
		if instance:IsA("Motor6D") then
			localRig.joints[instance.Name] = instance
		end
	end))
	table.insert(characterConnections, character.DescendantRemoving:Connect(function(instance)
		hiddenParts[instance] = nil
		visibleParts[instance] = nil
		if instance:IsA("Motor6D") and localRig.joints[instance.Name] == instance then
			localRig.joints[instance.Name] = nil
		end
	end))
	table.insert(characterConnections, humanoid.Died:Connect(function()
		resetRig(localRig)
		requestCrawl(false)
	end))
end

-- ===========================================================================
-- ВВОД
-- ===========================================================================
UserInputService.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end
	if input.KeyCode == GameConfig.Keys.Crawl or input.KeyCode == GameConfig.Keys.CrawlAlt then
		toggleCrawl()
	end
end)

-- ===========================================================================
-- ОСНОВНОЙ ЦИКЛ
-- ===========================================================================
local function updateTransparency()
	if not state.deployed then
		return
	end
	for part in pairs(hiddenParts) do
		if part.Parent and part:IsA("BasePart") then
			part.LocalTransparencyModifier = 1
		end
	end
	for part in pairs(visibleParts) do
		if part.Parent and part:IsA("BasePart") then
			part.LocalTransparencyModifier = 0
		end
	end
end

local function updateDeployed()
	local deployed = isDeployedPlayer()
	if deployed ~= state.deployed then
		state.deployed = deployed
		if not deployed then
			requestCrawl(false)
			if state.humanoid then
				state.humanoid.CameraOffset = Vector3.new(0, 0, 0)
			end
		end
	end
	state.menuOpen = isMenuOpen()

	local mode = desiredMode()
	applyMode(mode)
	if mode == "locked" then
		-- Держим захват мыши, даже если другой скрипт его сбросил.
		if UserInputService.MouseBehavior ~= Enum.MouseBehavior.LockCenter then
			UserInputService.MouseBehavior = Enum.MouseBehavior.LockCenter
		end
		if UserInputService.MouseIconEnabled then
			UserInputService.MouseIconEnabled = false
		end
	elseif mode == "menu" then
		if UserInputService.MouseBehavior == Enum.MouseBehavior.LockCenter then
			UserInputService.MouseBehavior = Enum.MouseBehavior.Default
		end
		if not UserInputService.MouseIconEnabled then
			UserInputService.MouseIconEnabled = true
		end
	end
end

local function updateCrawlState(dt)
	local character = state.character
	if not character or not state.deployed then
		state.crawlAlpha = math.max(0, state.crawlAlpha - dt * CFG.CrawlBlendSpeed)
		return
	end
	local forced = isInCrawlZone()
	if forced and not state.crawlRequested then
		requestCrawl(true)
	end
	if forced then
		-- Из низкого лаза встать нельзя, даже если игрок нажал C.
		state.crawlRequested = true
	end
	local serverCrawling = character:GetAttribute(ATTR.Crawling) == true
	local target = (state.crawlRequested or serverCrawling) and 1 or 0
	state.crawlAlpha += (target - state.crawlAlpha) * math.clamp(dt * CFG.CrawlBlendSpeed, 0, 1)
	state.crawlAlpha = math.clamp(state.crawlAlpha, 0, 1)
end

local function updateCamera(dt)
	local humanoid = state.humanoid
	local root = state.root
	if not humanoid or not root then
		return
	end
	if not camera or camera.Parent == nil then
		camera = Workspace.CurrentCamera
	end
	if not camera then
		return
	end
	if not state.deployed then
		humanoid.CameraOffset = Vector3.new(0, 0, 0)
		return
	end

	local crawlAlpha = state.crawlAlpha
	local velocity = root.AssemblyLinearVelocity
	local planarSpeed = Vector3.new(velocity.X, 0, velocity.Z).Magnitude
	local moving = planarSpeed > 1.5 and humanoid.MoveDirection.Magnitude > 0.1

	local frequency = crawlAlpha > 0.5 and CFG.Bob.CrawlFrequency or CFG.Bob.StandFrequency
	local amplitude = crawlAlpha > 0.5 and CFG.Bob.CrawlAmplitude or CFG.Bob.StandAmplitude
	local speedFactor = math.clamp(planarSpeed / CFG.Bob.SpeedForFullBob, 0.2, 1.4)

	if moving then
		state.bobPhase += dt * frequency * speedFactor
		state.bobAmount += (1 - state.bobAmount) * math.clamp(dt * 6, 0, 1)
	else
		state.bobPhase += dt * 0.9
		state.bobAmount += (0 - state.bobAmount) * math.clamp(dt * 5, 0, 1)
	end

	local bob = Vector3.new(
		math.sin(state.bobPhase * 0.5) * amplitude * CFG.Bob.HorizontalRatio * state.bobAmount,
		-math.abs(math.sin(state.bobPhase)) * amplitude * state.bobAmount,
		0
	)

	-- Тряска
	local shakeOffset = Vector3.new(0, 0, 0)
	local shakePitch, shakeYaw, shakeRoll = 0, 0, 0
	if shake.remaining > 0 then
		shake.remaining = math.max(0, shake.remaining - dt)
		local falloff = shake.remaining / math.max(shake.duration, 0.001)
		local noiseTime = os.clock() * 34
		local nx = math.noise(noiseTime, 0.17, 0.31)
		local ny = math.noise(0.71, noiseTime, 0.53)
		local strength = shake.amount * falloff
		shakeOffset = Vector3.new(nx * strength * 0.12, ny * strength * 0.12, 0)
		shakePitch = math.rad(ny * strength)
		shakeYaw = math.rad(nx * strength)
		shakeRoll = math.rad(nx * strength * 0.5)
		if shake.remaining <= 0 then
			shake.amount = 0
		end
	end

	-- Sway + отдача
	local swayPitch = math.rad(state.sway.Y + state.recoilKick)
	local swayYaw = math.rad(state.sway.X)
	local swayRoll = math.rad(state.sway.X * 0.35)

	local baseOffset = CFG.CameraOffsetStand:Lerp(CFG.CameraOffsetCrawl, crawlAlpha)
	humanoid.CameraOffset = baseOffset + bob + shakeOffset

	if state.mode ~= "lobby" then
		camera.CFrame = camera.CFrame * CFrame.Angles(swayPitch + shakePitch, swayYaw + shakeYaw, swayRoll + shakeRoll)
	end
end

local function updateFootsteps(dt)
	local humanoid = state.humanoid
	local root = state.root
	if not humanoid or not root or not state.deployed then
		return
	end
	local velocity = root.AssemblyLinearVelocity
	local planarSpeed = Vector3.new(velocity.X, 0, velocity.Z).Magnitude
	if planarSpeed < 1.5 or humanoid.MoveDirection.Magnitude < 0.1 then
		state.stepDistance = math.min(state.stepDistance, 4)
		return
	end
	state.stepDistance += planarSpeed * dt
	local threshold = state.crawlAlpha > 0.5 and 4.2 or 6.4
	if state.stepDistance >= threshold then
		state.stepDistance = 0
		local floorMaterial = "mud"
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = { state.character }
		params.IgnoreWater = true
		local result = Workspace:Raycast(root.Position, Vector3.new(0, -8, 0), params)
		if result then
			local material = result.Material
			if material == Enum.Material.Wood or material == Enum.Material.WoodPlanks then
				floorMaterial = "wood"
			elseif material == Enum.Material.Water or result.Instance:GetAttribute("IsWater") then
				floorMaterial = "water"
			end
		end
		AudioManager.PlayFootstep(floorMaterial, root, state.crawlAlpha > 0.5)
	end
end

local function updateRemotePoses(dt)
	for character, rig in pairs(remoteRigs) do
		if not character.Parent or character == state.character then
			if not character.Parent then
				remoteRigs[character] = nil
			end
		elseif rig.humanoid and rig.humanoid.Health > 0 then
			local target = character:GetAttribute(ATTR.Crawling) == true and 1 or 0
			rig.alpha += (target - rig.alpha) * math.clamp(dt * CFG.CrawlBlendSpeed, 0, 1)
			local planar = 0
			if rig.root then
				local velocity = rig.root.AssemblyLinearVelocity
				planar = Vector3.new(velocity.X, 0, velocity.Z).Magnitude
			end
			rig.phase += dt * (1.5 + planar * 0.9)
			applyRigPose(rig, rig.alpha, rig.phase)
		end
	end
end

local function onRenderStep(dt)
	updateDeployed()
	updateCrawlState(dt)
	updateSway(dt)
	updateTransparency()
	updateCamera(dt)
	applyRigPose(localRig, state.crawlAlpha, state.bobPhase)
	updateRemotePoses(dt)
	updateFootsteps(dt)
end

-- ===========================================================================
-- ПОДКЛЮЧЕНИЕ СОБЫТИЙ
-- ===========================================================================
Net.OnEvent("Notify", function(kind, a, b)
	if kind == GameConfig.Remotes.NotifyKinds.Shake then
		addShake(a, b)
	elseif kind == GameConfig.Remotes.NotifyKinds.Recoil then
		addRecoil(a)
	end
end)

local function registerRemoteCharacter(character)
	if character == state.character or character == player.Character then
		return
	end
	local rig = newRig()
	collectJoints(character, rig)
	rig.humanoid = character:FindFirstChildOfClass("Humanoid")
	rig.root = character:FindFirstChild("HumanoidRootPart")
	remoteRigs[character] = rig
	character.DescendantAdded:Connect(function(instance)
		if instance:IsA("Motor6D") then
			rig.joints[instance.Name] = instance
		end
	end)
end

local function watchOtherPlayer(other)
	if other == player then
		return
	end
	if other.Character then
		registerRemoteCharacter(other.Character)
	end
	other.CharacterAdded:Connect(registerRemoteCharacter)
	other.CharacterRemoving:Connect(function(character)
		remoteRigs[character] = nil
	end)
end

for _, other in ipairs(Players:GetPlayers()) do
	watchOtherPlayer(other)
end
Players.PlayerAdded:Connect(watchOtherPlayer)

player:GetAttributeChangedSignal(ATTR.Deployed):Connect(function()
	state.deployed = isDeployedPlayer()
end)

if player.Character then
	task.spawn(loadCharacter, player.Character)
end
player.CharacterAdded:Connect(loadCharacter)
player.CharacterRemoving:Connect(unloadCharacter)

refreshZones()
CollectionService:GetInstanceAddedSignal(TAGS.CrawlZone):Connect(function(part)
	if part:IsA("BasePart") then
		connectZonePart(part)
	end
end)
CollectionService:GetInstanceRemovedSignal(TAGS.CrawlZone):Connect(function(part)
	local connection = zoneConnections[part]
	if connection then
		connection:Disconnect()
		zoneConnections[part] = nil
	end
end)

Workspace:GetPropertyChangedSignal("CurrentCamera"):Connect(function()
	if Workspace.CurrentCamera then
		camera = Workspace.CurrentCamera
	end
end)

RunService:BindToRenderStep("CuChiFirstPerson", Enum.RenderPriority.Camera.Value + 1, onRenderStep)

-- Экспорт для отладки из консоли Studio (Ctrl+F9): _G.CuChiFP.Shake(1, 0.4)
_G.CuChiFP = {
	Shake = addShake,
	Recoil = addRecoil,
	IsCrawling = function()
		return state.crawlAlpha > 0.5
	end,
}
