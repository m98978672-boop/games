--!strict
-- Client controller: first-person camera, input, equipment, audio and HUD.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")
local SoundService = game:GetService("SoundService")
local RunService = game:GetService("RunService")
local ContextActionService = game:GetService("ContextActionService")

local player = Players.LocalPlayer
local Shared = require(ReplicatedStorage:WaitForChild("TunnelRatsShared"))
local Character = require(ReplicatedStorage:WaitForChild("TunnelRatsCharacter"))
local ClientUI = require(ReplicatedStorage:WaitForChild("TunnelRatsClientUI"))
local AudioConfig: any = {}
local audioConfigModule = ReplicatedStorage:FindFirstChild("TunnelRatsAudioConfig")
if audioConfigModule then
	local configOk, configValue = pcall(function()
		return require(audioConfigModule)
	end)
	if configOk and type(configValue) == "table" then
		AudioConfig = configValue
	end
end
local remotes = ReplicatedStorage:WaitForChild("Remotes")
local equipRequest = remotes:WaitForChild("TunnelRatsEquip") :: RemoteEvent
local unequipRequest = remotes:WaitForChild("TunnelRatsUnequip") :: RemoteEvent
local settingsGet = remotes:WaitForChild("TunnelRatsSettingsGet") :: RemoteFunction
local shoot = remotes:WaitForChild("TunnelRatsShoot") :: RemoteEvent
local heal = remotes:WaitForChild("TunnelRatsHealRequest") :: RemoteEvent
local gameEvent = remotes:WaitForChild("TunnelRatsGameEvent") :: RemoteEvent
local settingsChanged = remotes:WaitForChild("TunnelRatsSettingsChanged") :: RemoteEvent
local lobbyGet = remotes:WaitForChild("TunnelRatsLobbyGet") :: RemoteFunction
local crouchState = remotes:WaitForChild("CrouchState") :: RemoteEvent
local toggleFlashlightRemote = remotes:WaitForChild("ToggleFlashlight") :: RemoteEvent
local placeWallMark = remotes:WaitForChild("PlaceWallMark") :: RemoteEvent
local oxygenUpdate = remotes:WaitForChild("OxygenUpdate") :: RemoteEvent

local settings: any = Shared.SanitizeSettings(nil, Shared.DEFAULTS)
local ui: any = nil
local crawling = false
local crouching = false
local sprinting = false
local crawlIntent = false
-- C toggles crawl; LeftControl is a hold-to-crawl alternative.  Keeping the
-- two intents separate lets releasing Ctrl stop a held crawl without cancelling
-- a crawl toggled with C.
local crawlHeld = false
local crouchIntent = false
local sprintIntent = false
local flashlightOn = false
local battery = 100
local stamina = 100
local oxygen = 100
local underwater = false
local yaw = 0
local pitch = 0
local scareUntil = 0
local scareSerial = 0
local scareCameraUntil = 0
local scareCameraAnchor: BasePart? = nil
local scareCameraTarget: BasePart? = nil
local lastUnderwaterEffect: boolean? = nil
local lastHeadHideCheck = 0
-- Original local-only render values are saved once.  Decal has no Visible
-- property in the Roblox API; LocalTransparencyModifier hides the face without
-- changing replicated Transparency.  Legacy Texture is not written because it
-- does not expose that modifier either.
local firstPersonRenderStates: { [Instance]: any } = {}
local crawlCameraBlend = 0
local crawlPhase = 0
local STAND_CAMERA_OFFSET = Vector3.new(0, 0, -0.45)
-- The crawl root center is 0.375 studs above the floor.  With the normal
-- 1.65-stud eye height, -1.375 puts the eye at 0.65 rather than below the floor.
local CRAWL_CAMERA_OFFSET = Vector3.new(0, -1.375, -0.5)
local RETICLE_COLOR = Color3.fromRGB(255, 255, 255)
local hallucinationUntil = 0
local localGhost: Model? = nil
local lightFlickerSerial = 0
local selectedMark = "Arrow"
local mapOpen = false
local markOpen = false
local currentCharacter: Model? = nil
local cameraEye: Vector3? = nil
local baseSoundVolumes: { [Instance]: number } = {}
local baseGroupVolumes: { [Instance]: number } = {}
local soundsByName: { [string]: Sound } = {}
-- A record is required even for non-positional sounds: assigning nil as the
-- table value would otherwise make stopAllSounds forget the clone.
local activeSounds: { [Sound]: { Anchor: BasePart? } } = {}
-- Resolve the single AudioConfig module into runtime lookups.  There are no
-- hardcoded audio IDs in Client.lua: the module owns every asset and source URL.
local soundAssetOverrides: { [string]: string } = {}
local soundAssetSources: { [string]: string } = {}
do
	local assets = type(AudioConfig) == "table" and AudioConfig.Assets or {}
	local configuredSounds = type(AudioConfig) == "table" and AudioConfig.Sounds or {}
	if type(assets) == "table" and type(configuredSounds) == "table" then
		for soundName, assetKey in pairs(configuredSounds) do
			local asset = assets[assetKey]
			if type(asset) == "table" and type(asset.Id) == "number" and asset.Id > 0 then
				soundAssetOverrides[soundName] = "rbxassetid://" .. string.format("%.0f", asset.Id)
				soundAssetSources[soundName] = type(asset.Url) == "string" and asset.Url or ""
			end
		end
	end
end
local lastMovementPush = 0
local lastInteractionPush = 0
local lastFlashlightValue: boolean? = nil
local stoppedAnimationTracks: { AnimationTrack } = {}
local poseFallbackCharacter: Model? = nil
local poseFallbackActive: boolean? = nil
local hurtUntil = 0
local hitConfirmedUntil = 0
local assetFallbackShown = false
local playSound: (string, Vector3?) -> boolean
local updateMap: () -> ()
local detailsHUDUntil = 0
local ammoHUDUntil = 0
local lastObjectiveText: string? = nil
local lastQuestSignature: string? = nil
local lastPistolEquipped = false
local lastMouseLocation: Vector2? = nil
local lastTouchPosition: Vector2? = nil
local touchLookActive = false
local cursorReleased = false
local TAB_KEY = Enum.KeyCode and Enum.KeyCode.Tab or nil
local mouseModeInitialized = false
local previousFpsLookActive = false
-- These are assigned below, after the input/UI helpers have been declared.
-- Forward declarations keep setMouseMode from accidentally resolving globals.
local blockingGameplayInput: () -> boolean
local blockingMenuInput: () -> boolean

local function playerGui(): PlayerGui
	return player:WaitForChild("PlayerGui")
end

local function focusedTextBox(): boolean
	return UserInputService:GetFocusedTextBox() ~= nil
end

local function categoryVolume(groupName: string): number
	if groupName == "Ambience" or groupName == "Underwater" then
		return settings.AmbienceVolume
 elseif groupName == "Enemies" or groupName == "Jumpscares" then
		return settings.EnemyVolume
 end
	return settings.SFXVolume
end

local function applyAudioSettings()
	for _, descendant in ipairs(SoundService:GetDescendants()) do
		if descendant:IsA("SoundGroup") then
			if baseGroupVolumes[descendant] == nil then
				baseGroupVolumes[descendant] = descendant.Volume
			end
			descendant.Volume = baseGroupVolumes[descendant] * settings.MasterVolume
		elseif descendant:IsA("Sound") then
			if baseSoundVolumes[descendant] == nil then
				baseSoundVolumes[descendant] = descendant.Volume
			end
			local group = descendant.SoundGroup
			local factor = categoryVolume(group and group.Name or "SFX")
			if group == nil then
				factor *= settings.MasterVolume
			end
			descendant.Volume = baseSoundVolumes[descendant] * factor
		end
	end
end

local function applyVisualSettings(incoming: any)
	settings = Shared.SanitizeSettings(incoming, settings)
	Lighting.Brightness = settings.AmbientBrightness
	Lighting.GlobalShadows = settings.Shadows and settings.Quality ~= "Low"
	Lighting.FogStart = settings.FogStart
	Lighting.FogEnd = settings.FogEnd
	local atmosphere = Lighting:FindFirstChild("HorrorAtmosphere")
	if atmosphere and atmosphere:IsA("Atmosphere") then
		atmosphere.Density = settings.FogEnabled and (settings.Quality == "Low" and 0.25 or settings.Quality == "High" and 0.65 or 0.45) or 0
	end
	local color = Lighting:FindFirstChild("HorrorColorCorrection")
	if color and color:IsA("ColorCorrectionEffect") then
		color.Saturation = settings.ColorSaturation - 1
		color.Contrast = settings.ColorContrast - 1
	end
	local blur = Lighting:FindFirstChild("HorrorBlur")
	if blur and blur:IsA("BlurEffect") then
		blur.Size = settings.Quality == "High" and 0.35 or 0
	end
	local depth = Lighting:FindFirstChild("HorrorDepthOfField")
	if depth and depth:IsA("DepthOfFieldEffect") then
		depth.Enabled = settings.Quality == "High"
	end
	player.CameraFieldOfView = settings.FieldOfView
	-- Camera look below uses raw InputChanged pixel deltas and applies the
	-- player's setting exactly once.  Do not scale the same delta a second
	-- time through MouseDeltaSensitivity.
	UserInputService.MouseDeltaSensitivity = 1
	if Workspace.CurrentCamera then
		Workspace.CurrentCamera.FieldOfView = settings.FieldOfView
	end
	applyAudioSettings()
end

local function onSettingsChanged(incoming: any)
	applyVisualSettings(incoming)
end

local function isEndingVisible(): boolean
	local ending = playerGui():FindFirstChild("EndingScreenUI")
	return ending ~= nil and ending.Enabled == true
end

-- The game is a first-person experience, including the lobby.  In particular,
-- do not let a transient lobby root position select the old 8-stud orbit while
-- the server is moving the player to the surface.  Only the ending/cinematic
-- screen uses the classic orbit camera.
local function isFirstPersonArea(_root: BasePart?): boolean
	local state = Workspace:GetAttribute("TunnelRatsGameState")
	return state ~= "Ending" and not isEndingVisible()
end

local function setMouseMode()
	if Workspace:GetAttribute("TunnelRatsGameState") ~= "Playing" then
		cursorReleased = false
	end
	-- LockFirstPerson is a runtime setting, not a global StarterPlayer setting.
	-- Opening a menu releases the pointer without switching the view back to an
	-- orbit camera.  The custom camera remains in control of the actual view,
	-- while these Player properties keep Roblox's native input/transparency
	-- contract consistent.
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local firstPersonArea = isFirstPersonArea(root)
	local fpsLookActive = firstPersonArea and not blockingGameplayInput() and not cursorReleased
	-- Opening a menu releases the pointer, but must not silently switch
	-- surface/tunnel gameplay (or the lobby) back to an orbit camera mode.
	local cameraModeClassic = Enum.CameraMode and Enum.CameraMode.Classic or "Classic"
	local cameraModeFirstPerson = Enum.CameraMode and Enum.CameraMode.LockFirstPerson or "LockFirstPerson"
	pcall(function()
		-- Native LockFirstPerson also owns the mouse lock.  Use it only while
		-- the custom controller actually wants locked FPS input; menus and the
		-- Tab-released cursor must be able to use ordinary GUI input instead.
		player.CameraMode = firstPersonArea and fpsLookActive and cameraModeFirstPerson or cameraModeClassic
		player.CameraMinZoomDistance = 0.5
		player.CameraMaxZoomDistance = firstPersonArea and 0.5 or 12
	end)
	local touchDevice = UserInputService.TouchEnabled == true
	local behavior = fpsLookActive and not touchDevice and Enum.MouseBehavior.LockCenter or Enum.MouseBehavior.Default
	local modeChanged = not mouseModeInitialized or previousFpsLookActive ~= fpsLookActive
	pcall(function()
		if UserInputService.MouseBehavior ~= behavior then
			UserInputService.MouseBehavior = behavior
		end
	end)
	pcall(function()
		UserInputService.MouseIconEnabled = not fpsLookActive
	end)
	if modeChanged then
		-- Never carry a cursor position from the previous camera mode into the
		-- next one.  A stale absolute position otherwise looks like a large mouse
		-- delta and makes the view jump back to the previous point.
		lastMouseLocation = UserInputService:GetMouseLocation()
		lastTouchPosition = nil
		touchLookActive = false
	end
	mouseModeInitialized = true
	previousFpsLookActive = fpsLookActive
end

local function revealHUDDetails(seconds: number)
	detailsHUDUntil = math.max(detailsHUDUntil, os.clock() + seconds)
end

local function interactiveState(): boolean
	local state = Workspace:GetAttribute("TunnelRatsGameState")
	return state == "Playing" or state == "Lobby"
end

local function blockingInput(): boolean
	-- Lobby controls are intentionally usable while the menu is open.  The
	-- ending and modal UI still block them; gameplay-only actions use the
	-- stricter blockingGameplayInput below.
	return not ui or ui.IsSettingsOpen() or not ui.IsLanguageChosen()
		or focusedTextBox() or isEndingVisible() or not interactiveState()
end

blockingMenuInput = function(): boolean
	return blockingInput() or mapOpen or markOpen
end

blockingGameplayInput = function(): boolean
	local state = Workspace:GetAttribute("TunnelRatsGameState")
	return blockingInput() or state ~= "Playing" or mapOpen or markOpen
end

-- Tab is an explicit cursor mode, not a second camera input.  While released,
-- Mouse.Move supplies absolute deltas and visible buttons remain clickable;
-- Tab again returns to the centered, locked first-person pointer.
local function toggleCursorRelease()
	if Workspace:GetAttribute("TunnelRatsGameState") ~= "Playing" or blockingInput() then
		return
	end
	cursorReleased = not cursorReleased
	lastMouseLocation = UserInputService:GetMouseLocation()
	lastTouchPosition = nil
	touchLookActive = false
	setMouseMode()
end

local function findTool(name: string, equippedOnly: boolean?): Tool?
	local character = player.Character
	if character then
		local equipped = character:FindFirstChild(name)
		if equipped and equipped:IsA("Tool") then
			return equipped
		end
	end
	if equippedOnly then
		return nil
	end
	local backpack = player:FindFirstChildOfClass("Backpack")
	local tool = backpack and backpack:FindFirstChild(name)
	if tool and tool:IsA("Tool") then
		return tool
	end
	return nil
end

local function setFlashlightLight(enabled: boolean)
	local tool = findTool("Flashlight", true)
	if not tool then
		enabled = false
	end
	local character = player.Character
	local head = character and character:FindFirstChild("Head")
	if head then
		local light = head:FindFirstChild("TunnelRatsClientFlashlight")
		if not light then
			light = Instance.new("SpotLight")
			light.Name = "TunnelRatsClientFlashlight"
			light.Brightness = 3
			light.Range = 35
			light.Angle = 45
			light.Face = Enum.NormalId.Back
			light.Parent = head
		end
		light.Enabled = enabled
	end
	if tool then
		for _, descendant in ipairs(tool:GetDescendants()) do
			if descendant:IsA("Light") then
				descendant.Enabled = enabled
			end
		end
	end
end

local function setUnderwaterEffects(active: boolean)
	if lastUnderwaterEffect == active then
		return
	end
	lastUnderwaterEffect = active
	for _, descendant in ipairs(SoundService:GetDescendants()) do
		if descendant:IsA("EqualizerSoundEffect") and descendant.Name == "UnderwaterMuffle" then
			descendant.Enabled = active
		end
	end
	local correction = Lighting:FindFirstChild("UnderwaterColorCorrection")
	if correction and correction:IsA("ColorCorrectionEffect") then
		correction.Enabled = active
	end
	if active then
		playSound("Water_Submerge", nil)
		playSound("Water_Bubbles", nil)
	else
		playSound("Water_Emerge", nil)
	end
end

local function flickerFlashlight()
	playSound("Flashlight_Flicker", nil)
	local character = player.Character
	local head = character and character:FindFirstChild("Head")
	local light = head and head:FindFirstChild("TunnelRatsClientFlashlight")
	if light then
		light.Enabled = false
		task.delay(0.07, function()
			if light.Parent then
				light.Enabled = flashlightOn and battery > 0
			end
		end)
	end
end

local function sendMovement(force: boolean?)
	if not ui or not ui.IsLanguageChosen() then
		return
	end
	local now = os.clock()
	if not force and now - lastMovementPush < 0.05 then
		return
	end
	lastMovementPush = now
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	local moveDirection = humanoid and humanoid.MoveDirection
	local moving = moveDirection ~= nil and moveDirection.Magnitude > 0.1
	-- MoveDirection can briefly be zero while the native camera is being
	-- replaced.  Key intent keeps the server from treating that frame as idle
	-- and rewriting the physics root during locomotion.
	if not moving then
		for _, key in ipairs({ Enum.KeyCode.W, Enum.KeyCode.A, Enum.KeyCode.S, Enum.KeyCode.D }) do
			if key and UserInputService:IsKeyDown(key) then
				moving = true
				break
			end
		end
	end
	crouchState:FireServer({
		Crawling = crawlIntent or crawlHeld,
		Crouching = crouchIntent and not (crawlIntent or crawlHeld),
		Sprinting = sprintIntent and moving,
		Moving = moving,
		-- The server applies look to the Neck motor and large body turns to the
		-- root.  Sending pitch as well keeps the visible head aligned with camera.
		Yaw = yaw,
		Pitch = pitch,
	})
end

local function setPoseFallback(active: boolean)
	local character = player.Character
	-- syncRuntimeState runs every Heartbeat.  Do not stop/restart animation
	-- tracks or rewrite the character attribute when the pose has not changed.
	if character == poseFallbackCharacter and active == poseFallbackActive then
		return
	end
	poseFallbackCharacter = character
	poseFallbackActive = active
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	local animator = humanoid and humanoid:FindFirstChildOfClass("Animator")
	if active then
		if animator then
			for _, track in ipairs(animator:GetChildren()) do
				if track:IsA("AnimationTrack") and track.IsPlaying then
					track:Stop()
					if not table.find(stoppedAnimationTracks, track) then
						table.insert(stoppedAnimationTracks, track)
					end
				end
			end
		end
	else
		for _, track in ipairs(stoppedAnimationTracks) do
			if track.Parent then
				track:Play()
			end
		end
		stoppedAnimationTracks = {}
	end
	if character then
		character:SetAttribute("TunnelRatsAnimationFallback", active and "R6MotorPose" or nil)
	end
end

local function syncRuntimeState()
	local crawlingValue = player:GetAttribute("TunnelRatsCrawling") == true
	local crouchingValue = player:GetAttribute("TunnelRatsCrouching") == true
	crawling = crawlingValue
	setPoseFallback(crawlingValue)
	crouching = crouchingValue and not crawlingValue
	sprinting = player:GetAttribute("TunnelRatsSprinting") == true and not crawling
	stamina = tonumber(player:GetAttribute("TunnelRatsStamina")) or stamina
	oxygen = tonumber(player:GetAttribute("TunnelRatsOxygen")) or oxygen
	underwater = player:GetAttribute("TunnelRatsUnderwater") == true
	setUnderwaterEffects(underwater)
	battery = tonumber(player:GetAttribute("TunnelRatsBattery")) or battery
	local flashlightValue = player:GetAttribute("TunnelRatsFlashlightOn") == true
	if flashlightValue ~= flashlightOn or lastFlashlightValue == nil then
		flashlightOn = flashlightValue
		setFlashlightLight(flashlightOn and battery > 0)
		lastFlashlightValue = flashlightValue
	end
end

local FIRST_PERSON_BODY_PARTS = {
	Torso = true,
	UpperTorso = true,
	LowerTorso = true,
	["Left Arm"] = true,
	["Right Arm"] = true,
	LeftUpperArm = true,
	RightUpperArm = true,
	LeftLowerArm = true,
	RightLowerArm = true,
	LeftHand = true,
	RightHand = true,
	["Left Leg"] = true,
	["Right Leg"] = true,
	LeftUpperLeg = true,
	RightUpperLeg = true,
	LeftLowerLeg = true,
	RightLowerLeg = true,
	LeftFoot = true,
	RightFoot = true,
}

local function isRenderTransparencyObject(instance: Instance): boolean
	-- Legacy Texture has no LocalTransparencyModifier in the Roblox API.  Writing
	-- it would abort the whole avatar pass; BasePart and Decal support the
	-- non-replicated modifier used here.
	return instance:IsA("BasePart") or instance:IsA("Decal")
end

local function isRenderVisibleObject(instance: Instance): boolean
	return instance:IsA("GuiObject") or instance:IsA("Frame") or instance:IsA("TextLabel")
		or instance:IsA("TextButton") or instance:IsA("ImageLabel") or instance:IsA("ImageButton")
		or instance:IsA("TextBox") or instance:IsA("ScrollingFrame")
end

local function isRadioEquipmentName(name: string): boolean
	local lower = name:lower()
	return lower:find("prc", 1, true) ~= nil or lower:find("radio", 1, true) ~= nil
		or lower:find("walkietalkie", 1, true) ~= nil or lower:find("walkie_talkie", 1, true) ~= nil
end

local function rememberFirstPersonRenderState(instance: Instance, hidden: boolean?): any
	local state = firstPersonRenderStates[instance]
	if state then
		return state
	end
	state = {}
	if isRenderTransparencyObject(instance) then
		state.HasTransparency = true
		local modifier = instance.LocalTransparencyModifier or 0
		-- Native LockFirstPerson may hide a newly cloned part before this pass.
		-- Do not save that transient value as the third-person baseline.
		if hidden and modifier >= 1 then
			modifier = 0
		end
		state.Transparency = modifier
	end
	if isRenderVisibleObject(instance) then
		state.HasVisible = true
		state.Visible = instance.Visible ~= false
	end
	firstPersonRenderStates[instance] = state
	return state
end

local function applyFirstPersonRenderState(instance: Instance, hidden: boolean, forceVisible: boolean?)
	local state = rememberFirstPersonRenderState(instance, hidden or forceVisible == true)
	if state.HasTransparency and isRenderTransparencyObject(instance) then
		instance.LocalTransparencyModifier = hidden and 1 or forceVisible and 0 or state.Transparency
	end
	if state.HasVisible and isRenderVisibleObject(instance) then
		instance.Visible = not hidden and (forceVisible and true or state.Visible) or false
	end
end

-- Hide the local client's complete avatar in first person, including torso,
-- arms, legs, and their descendants.  A held tool is the exception: its
-- decorative parts remain as the view model instead of making the avatar look
-- like a third-person character.  LocalTransparencyModifier is not replicated,
-- so teammates keep their normal view of this character.  Decals use
-- transparency rather than the nonexistent Decal.Visible property; legacy
-- Texture nodes are left untouched.
local function setFirstPersonHeadHidden(character: Model?, hidden: boolean)
	if not character then
		if not hidden then
			firstPersonRenderStates = {}
		end
		return
	end
	local head = character:FindFirstChild("Head")
	for _, descendant in ipairs(character:GetDescendants()) do
		local isHead = head ~= nil and (descendant == head or descendant:IsDescendantOf(head))
		local isAccessory = false
		local isMarkedEquipment = false
		local isRadio = false
		local isHeldTool = false
		local isBodyPart = false
		local current: Instance? = descendant
		while current and current ~= character do
			isAccessory = isAccessory or current:IsA("Accessory")
			isMarkedEquipment = isMarkedEquipment or current:GetAttribute("HideInFirstPerson") == true
			-- Radio equipment can be a Tool, a Model, or individual welded
			-- parts.  Only ancestors inside this character are inspected, so
			-- world radios are never affected.
			isRadio = isRadio or isRadioEquipmentName(current.Name)
			isHeldTool = isHeldTool or current:IsA("Tool")
			-- Check ancestors as well as the part itself.  Meshes, decals, and
			-- accessory pieces parented to a limb must disappear with that limb.
			isBodyPart = isBodyPart or (current:IsA("BasePart") and FIRST_PERSON_BODY_PARTS[current.Name] == true)
			current = current.Parent
		end
		-- A tool parented beneath a hand is still a view model, not avatar skin.
		-- Leave every tool render property alone: forcing LocalTransparencyModifier
		-- to zero would destroy authored values such as the flashlight lens and
		-- its intentionally invisible LightEmitter.
		isBodyPart = isBodyPart and not isHeldTool
		local shouldHide = hidden and (isHead or isAccessory or isBodyPart
			or (not isHeldTool and (isMarkedEquipment or isRadio)))
		local isRenderCandidate = isHead or isAccessory or isMarkedEquipment or isRadio or isBodyPart
		if isRenderCandidate then
			-- Capture even on a lobby/first-person pass.  Otherwise a part first
			-- seen after native first-person hiding can never be restored later.
			rememberFirstPersonRenderState(descendant, hidden)
		end
		if shouldHide then
			applyFirstPersonRenderState(descendant, true)
		end
	end
	if not hidden then
		for instance, state in pairs(firstPersonRenderStates) do
			if instance.Parent then
				if state.HasTransparency and isRenderTransparencyObject(instance) then
					instance.LocalTransparencyModifier = state.Transparency
				end
				if state.HasVisible and isRenderVisibleObject(instance) then
					instance.Visible = state.Visible
				end
			end
		end
		firstPersonRenderStates = {}
	end
end

local function setupCharacter(character: Model)
	currentCharacter = character
	lastMouseLocation = nil
	lastTouchPosition = nil
	touchLookActive = false
	cursorReleased = false
	firstPersonRenderStates = {}
	setFirstPersonHeadHidden(character, isFirstPersonArea(character:FindFirstChild("HumanoidRootPart")))
	crawlHeld = false
	crawlCameraBlend = 0
	crawlPhase = 0
	cameraEye = nil
	mapOpen = false
	markOpen = false
	crawlIntent = false
	crouchIntent = false
	sprintIntent = false
	stoppedAnimationTracks = {}
	poseFallbackCharacter = nil
	poseFallbackActive = nil
	lastFlashlightValue = nil
	scareUntil = 0
	scareCameraUntil = 0
	scareCameraAnchor = nil
	scareCameraTarget = nil
	hurtUntil = 0
	hitConfirmedUntil = 0
	local head = character:FindFirstChild("Head")
	if head and head:IsA("BasePart") then
		local camera = Workspace.CurrentCamera
		if camera then
			camera.CameraType = Enum.CameraType.Scriptable
			local yawValue, _pitchValue, _rollValue = head.CFrame:ToEulerAnglesYXZ()
			yaw = yawValue
			pitch = 0
		end
	end
	syncRuntimeState()
	sendMovement(true)
	setMouseMode()
end

local function toggleCrawl()
	if blockingMenuInput() then
		return
	end
	-- C toggles crawling.  The server validates the request and applies the
	-- low collision volume and procedural Motor6D cycle.
	crawlIntent = not crawlIntent
	crawlHeld = false
	if crawlIntent then
		crouchIntent = false
	end
	sprintIntent = false
	sendMovement(true)
end

local function setCrawlHeld(value: boolean)
	if value and blockingMenuInput() then
		return
	end
	crawlHeld = value
	if value then
		crouchIntent = false
		sprintIntent = false
	end
	sendMovement(true)
end

local function equipTool(name: string)
	if blockingMenuInput() then
		return
	end
	equipRequest:FireServer(name)
end

local function toggleFlashlight()
	if blockingMenuInput() then
		return
	end
	if not findTool("Flashlight", true) then
		ui.ShowMessage("flashlightRequired")
		return
	end
	flashlightOn = not flashlightOn and battery > 0
	setFlashlightLight(flashlightOn)
	toggleFlashlightRemote:FireServer(flashlightOn)
	playSound("Flashlight_Click", nil)
end

local function hud(): Instance?
	return playerGui():FindFirstChild("HorrorHUD")
end

local function ensureCenterReticle(): Frame?
	-- Keep the aim dot outside HorrorHUD. ShowLobby disables that HUD, but the
	-- lobby is still a first-person view and must not disable the reticle too.
	local gui = playerGui()
	local interface = gui:FindFirstChild("TunnelRatsReticle")
	if interface and not interface:IsA("ScreenGui") then
		-- The name is owned by this controller. Replace an invalid authored node
		-- instead of creating another same-named GUI on every heartbeat.
		interface:Destroy()
		interface = nil
	end
	if not interface then
		interface = Instance.new("ScreenGui")
		interface.Name = "TunnelRatsReticle"
		interface.Parent = gui
	end
	interface.Enabled = true
	interface.ResetOnSpawn = false
	interface.IgnoreGuiInset = true
	interface.DisplayOrder = 20
	if Enum.ZIndexBehavior then
		interface.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	end
	local crosshair = interface:FindFirstChild("Crosshair")
	if crosshair and not crosshair:IsA("Frame") then
		crosshair:Destroy()
		crosshair = nil
	end
	if not crosshair then
		-- Reuse the authored dot when possible instead of leaving a second dot
		-- behind in the HUD. The fallback is only for older places.
		local legacyHud = gui:FindFirstChild("HorrorHUD")
		local legacy = legacyHud and legacyHud:FindFirstChild("Crosshair", true)
		if legacy and legacy:IsA("Frame") then
			crosshair = legacy
			crosshair.Parent = interface
		else
			crosshair = Instance.new("Frame")
			crosshair.Name = "Crosshair"
			crosshair.Parent = interface
		end
	end
	if not crosshair:IsA("Frame") then
		return nil
	end
	-- Anchor and position both refer to the exact screen center. This also
	-- repairs an authored offset instead of relying on a default GUI layout.
	crosshair.AnchorPoint = Vector2.new(0.5, 0.5)
	crosshair.Position = UDim2.fromScale(0.5, 0.5)
	crosshair.Size = UDim2.new(0, 6, 0, 6)
	crosshair.BackgroundColor3 = RETICLE_COLOR
	crosshair.BackgroundTransparency = 0
	crosshair.BorderSizePixel = 0
	crosshair.Active = false
	crosshair.ZIndex = 10
	crosshair:SetAttribute("TunnelRatsDynamic", true)
	local stroke = crosshair:FindFirstChild("UIStroke")
	if not stroke or not stroke:IsA("UIStroke") then
		stroke = Instance.new("UIStroke")
		stroke.Name = "UIStroke"
		stroke.Parent = crosshair
	end
	stroke.Color = Color3.fromRGB(0, 0, 0)
	stroke.Thickness = 2
	stroke.Transparency = 0
	if Enum.ApplyStrokeMode then
		stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	end
	local corner = crosshair:FindFirstChild("UICorner")
	if not corner or not corner:IsA("UICorner") then
		corner = Instance.new("UICorner")
		corner.Name = "UICorner"
		corner.Parent = crosshair
	end
	if UDim then
		corner.CornerRadius = UDim.new(0, 3)
	end
	return crosshair :: Frame
end

local function connectButton(button: GuiButton, callback: () -> ())
	-- Use the multi-platform event so touch and gamepad activation also work.
	local activated = button.Activated
	if activated then
		activated:Connect(callback)
	else
		button.MouseButton1Click:Connect(callback)
	end
end

local function ensureUnequipButton(): TextButton?
	local interface = hud()
	if not interface then
		return nil
	end
	local function connect(button: TextButton)
		if button:GetAttribute("TunnelRatsUnequipConnected") == true then
			return
		end
		button:SetAttribute("TunnelRatsUnequipConnected", true)
		button.Active = true
		connectButton(button, function()
			if not blockingMenuInput() then
				unequipRequest:FireServer()
			end
		end)
	end
	local existing = interface:FindFirstChild("UnequipButton", true)
	if existing and existing:IsA("TextButton") then
		connect(existing :: TextButton)
		return existing :: TextButton
	end
	local button = Instance.new("TextButton")
	button.Name = "UnequipButton"
	button.Text = Shared.Translate("unequip", settings.Language)
	button.Position = UDim2.new(0.5, -82, 1, -108)
	button.Size = UDim2.new(0, 164, 0, 32)
	button.BackgroundColor3 = Color3.fromRGB(24, 26, 20)
	button.BackgroundTransparency = 0.2
	button.BorderSizePixel = 0
	button.TextColor3 = Color3.fromRGB(228, 226, 216)
	button.TextSize = 14
	button.Font = Enum.Font.RobotoMono
	button.TextXAlignment = Enum.TextXAlignment.Center
	button.Visible = false
	button.ZIndex = 20
	button:SetAttribute("TunnelRatsDynamic", true)
	button.Parent = interface
	connect(button)
	return button
end

local function setOverlayVisibility()
	local interface = hud()
	local map = interface and interface:FindFirstChild("OldMapOverlay", true)
	local wheel = interface and interface:FindFirstChild("WallMarkWheel", true)
	if map then
		map.Visible = mapOpen
		map:SetAttribute("TeamHasMap", player:GetAttribute("HasOldMap") == true or findTool("OldPaperMap") ~= nil)
	end
	if wheel then
		wheel.Visible = markOpen
	end
	setMouseMode()
end

local function toggleMap()
	if blockingInput() then
		return
	end
	local hasMap = player:GetAttribute("HasOldMap") == true or findTool("OldPaperMap") ~= nil
	if not hasMap then
		ui.ShowMessage("mapRequired")
		return
	end
	mapOpen = not mapOpen
	markOpen = false
	setOverlayVisibility()
	updateMap()
	playSound(mapOpen and "Map_Unfold" or "Map_Fold", nil)
end

local function markSymbol(markType: string): string
	if markType == "Cross" then
		return "✖"
elseif markType == "Skull" then
		return "☠"
elseif markType == "Safe" then
		return "✔"
else
		return "➔"
	end
end

local function requestWallMark(markType: string?)
	if blockingInput() or mapOpen then
		return
	end
	local camera = Workspace.CurrentCamera
	if camera == nil then
		return
	end
	selectedMark = markType or selectedMark
	placeWallMark:FireServer(camera.CFrame.Position, camera.CFrame.LookVector, selectedMark)
	markOpen = false
	setOverlayVisibility()
end

local function toggleMarkWheel()
	if blockingGameplayInput() then
		return
	end
	markOpen = not markOpen
	mapOpen = false
	setOverlayVisibility()
end

local NUMBER_KEY_TOOL = {
	[Enum.KeyCode.One] = "Pistol",
	[Enum.KeyCode.Two] = "Flashlight",
}
local MARK_KEY_TO_TYPE = {
	[Enum.KeyCode.One] = "Arrow",
	[Enum.KeyCode.Two] = "Cross",
	[Enum.KeyCode.Three] = "Skull",
	[Enum.KeyCode.Four] = "Safe",
}

-- Return true when this key belongs to the game rather than the native
-- Backpack.  ContextActionService uses the same result to sink the key, which
-- prevents Roblox from also toggling the tool before our remote arrives.
local function handleNumberKey(keyCode: KeyCode): boolean
	if markOpen then
		local markType = MARK_KEY_TO_TYPE[keyCode]
		if markType then
			requestWallMark(markType)
			return true
		end
		return false
	end
	local toolName = NUMBER_KEY_TOOL[keyCode]
	if toolName then
		equipTool(toolName)
		return true
	end
	return false
end

-- Bind only the keys whose behavior is owned by this controller.  Three and
-- Four still pass through outside the mark wheel so the authored Backpack can
-- equip ChalkMarker and OldPaperMap.  Older mocks/Studio builds may not expose
-- this service; the InputBegan fallback below remains intact.
pcall(function()
	for _, entry in ipairs({
		{ "TunnelRatsEquipOne", Enum.KeyCode.One },
		{ "TunnelRatsEquipTwo", Enum.KeyCode.Two },
		{ "TunnelRatsMarkThree", Enum.KeyCode.Three },
		{ "TunnelRatsMarkFour", Enum.KeyCode.Four },
	}) do
		local keyCode = entry[2]
		ContextActionService:BindActionAtPriority(entry[1], function(_, inputState)
			if inputState ~= Enum.UserInputState.Begin then
				return Enum.ContextActionResult.Pass
			end
			if handleNumberKey(keyCode) then
				return Enum.ContextActionResult.Sink
			end
			return Enum.ContextActionResult.Pass
		end, false, 10000, keyCode)
	end
end)

local function tryShoot()
	if blockingGameplayInput() then
		return
	end
	local character = player.Character
	local head = character and character:FindFirstChild("Head")
	local pistol = findTool("Pistol", true)
	if not character or not head or not pistol then
		return
	end
	local ammo = tonumber(pistol:GetAttribute("Ammo")) or 0
	if ammo <= 0 then
		ui.ShowMessage("emptyWeapon")
		return
	end
	local camera = Workspace.CurrentCamera
	if camera then
		-- Use the authored muzzle as the server ray origin when available;
		-- the server still validates that it belongs to this character.
		local handle = pistol:FindFirstChild("Handle")
		-- The attachment is intentionally not sent over the remote: the
		-- server resolves it from the validated Handle instance.
		shoot:FireServer(handle or head, camera.CFrame.LookVector)
	end
end

local function cacheSounds()
	for _, descendant in ipairs(SoundService:GetDescendants()) do
		if descendant:IsA("Sound") and descendant:GetAttribute("TunnelRatsTransient") ~= true then
			soundsByName[descendant.Name] = descendant
			if baseSoundVolumes[descendant] == nil then
				baseSoundVolumes[descendant] = tonumber(descendant.Volume) or 1
			end
			local configuredId = soundAssetOverrides[descendant.Name]
			if configuredId then
				descendant.SoundId = configuredId
				descendant:SetAttribute("Placeholder", false)
				descendant:SetAttribute("TunnelRatsAudioConfigured", true)
				descendant:SetAttribute("TunnelRatsAudioSource", soundAssetSources[descendant.Name] or "")
			end
		end
	end
end

local function createOverrideSound(name: string, assetId: string): Sound
	local group: SoundGroup? = nil
	local candidate = SoundService:FindFirstChild("SFX")
	if candidate and candidate:IsA("SoundGroup") then
		group = candidate :: SoundGroup
	end
	local template = Instance.new("Sound")
	template.Name = name
	template.SoundId = assetId
	template:SetAttribute("Placeholder", false)
	template:SetAttribute("TunnelRatsAudioConfigured", true)
	template:SetAttribute("TunnelRatsAudioSource", soundAssetSources[name] or "")
	template.Looped = false
	template.Volume = 0.7
	baseSoundVolumes[template] = template.Volume
	if group then
		template.SoundGroup = group
	end
	template.Parent = group or SoundService
	soundsByName[name] = template
	return template
end

local function showAudioFallback()
	if not assetFallbackShown and ui then
		assetFallbackShown = true
		ui.ShowSubtitle(Shared.Translate("audioFallback", settings.Language))
	end
end

playSound = function(name: string, position: Vector3?): boolean
	-- Most effects reuse the initial cache.  Rescan only when a new name is
	-- requested, rather than walking every SoundService descendant per effect.
	local template = soundsByName[name]
	if template and template.Parent == nil then
		soundsByName[name] = nil
		template = nil
	end
	if not template then
		cacheSounds()
		template = soundsByName[name]
	end
	local override = soundAssetOverrides[name]
	if not template and override then
		template = createOverrideSound(name, override)
	end
	-- Never pretend an empty placeholder produced audio.  A verified override
	-- is applied to the clone below; all other missing assets keep the visible
	-- caption fallback and return false for callers that use visual cues.
	if not template or (tostring(template.SoundId or "") == "" and not override) then
		showAudioFallback()
		return false
	end
	local cloneOk, cloned = pcall(function()
		return template:Clone()
	end)
	if not cloneOk or not cloned then
		showAudioFallback()
		return false
	end
	local clone = cloned :: Sound
	-- The single config is authoritative even if an older place contains a
	-- nonempty but broken authored ID; never silently prefer that stale ID.
	if override then
		clone.SoundId = override
		clone:SetAttribute("TunnelRatsAudioConfigured", true)
		clone:SetAttribute("TunnelRatsAudioSource", soundAssetSources[name] or "")
	end
	if tostring(clone.SoundId or "") == "" then
		showAudioFallback()
		return false
	end
	local anchor: BasePart? = nil
	local parent: Instance = SoundService
	if position then
		anchor = Instance.new("Part")
		anchor.Name = "TunnelRatsSoundAnchor"
		anchor.Size = Vector3.new(0.1, 0.1, 0.1)
		anchor.CFrame = CFrame.new(position)
		anchor.Anchored = true
		anchor.CanCollide = false
		anchor.CanQuery = false
		anchor.Transparency = 1
		anchor.Parent = Workspace
		parent = anchor
	end
	clone:SetAttribute("TunnelRatsTransient", true)
	clone.Parent = parent
	clone.RollOffMaxDistance = 90
	local group = clone.SoundGroup
	-- applyAudioSettings also adjusts template volumes.  Clone from the saved
	-- authored volume, not that already-adjusted value, or category/master
	-- attenuation is applied twice on every playback.
	local volume = baseSoundVolumes[template] or tonumber(template.Volume) or 1
	baseSoundVolumes[clone] = volume
	clone.Volume = volume * categoryVolume(group and group.Name or "SFX")
	if group == nil then
		clone.Volume *= settings.MasterVolume
	end
	local function cleanup()
		activeSounds[clone] = nil
		baseSoundVolumes[clone] = nil
		if clone.Parent then
			clone:Destroy()
		end
		if anchor and anchor.Parent then
			anchor:Destroy()
		end
	end
	activeSounds[clone] = { Anchor = anchor }
	if clone.Ended then
		clone.Ended:Connect(cleanup)
	end
	local playOk = pcall(function()
		clone.Playing = true
	end)
	if not playOk then
		cleanup()
		showAudioFallback()
		return false
	end
	if not clone.Looped then
		task.delay(30, cleanup)
	end
	return true
end

local function stopAllSounds()
	local active = activeSounds
	activeSounds = {}
	for sound, state in pairs(active) do
		baseSoundVolumes[sound] = nil
		if sound.Parent then
			sound:Destroy()
		end
		local anchor = state.Anchor
		if anchor and anchor.Parent then
			anchor:Destroy()
		end
	end
end

local function startMatchAudio()
	stopAllSounds()
	playSound("Amb_JungleNight", nil)
	playSound("Amb_TunnelDrone", nil)
end

local function setHallucinationVisible(visible: boolean)
	local figure = Workspace:FindFirstChild("HallucinationFigure", true)
	if not figure then
		return
	end
	for _, descendant in ipairs(figure:GetDescendants()) do
		if descendant:IsA("BasePart") then
			descendant.LocalTransparencyModifier = visible and 0 or 1
		end
	end
end

local function showLocalGhost()
	if localGhost and localGhost.Parent then
		localGhost:Destroy()
	end
	local spawn = Workspace:FindFirstChild("GhostSpawnPoint", true)
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	local camera = Workspace.CurrentCamera
	local position = spawn and spawn:IsA("BasePart") and spawn.Position
		or root and camera and (root.Position + camera.CFrame.LookVector * 6)
		or Vector3.zero
	local ghost = Instance.new("Model")
	ghost.Name = "TunnelRatsLocalGhost"
	for _, entry in ipairs({ { "Head", Vector3.new(0, 1.2, 0), Vector3.new(1.4, 1.4, 1.4) }, { "Body", Vector3.new(0, -0.8, 0), Vector3.new(1.8, 3.2, 0.8) } }) do
		local part = Instance.new("Part")
		part.Name = entry[1]
		part.Size = entry[3]
		part.CFrame = CFrame.new(position + entry[2])
		part.Anchored = true
		part.CanCollide = false
		part.CanQuery = false
		part.Transparency = 0.35
		part.Color = Color3.fromRGB(190, 220, 214)
		part.Parent = ghost
	end
	local ok = pcall(function()
		ghost.Parent = Workspace
	end)
	if ok then
		localGhost = ghost
		task.delay(1.4, function()
			if localGhost == ghost and ghost.Parent then
				ghost:Destroy()
				localGhost = nil
			end
		end)
	else
		ghost:Destroy()
	end
end

local function flickerWorldLights(duration: number)
	lightFlickerSerial += 1
	local serial = lightFlickerSerial
	local oldBrightness = Lighting.Brightness
	local lights: { Light } = {}
	local lightStates: { [Light]: boolean } = {}
	for _, descendant in ipairs(Workspace:GetDescendants()) do
		if descendant:IsA("Light") then
			table.insert(lights, descendant)
			lightStates[descendant] = descendant.Enabled ~= false
		end
	end
	local function applyFrame(frame: number)
		if serial ~= lightFlickerSerial then
			return
		end
		Lighting.Brightness = frame % 2 == 0 and oldBrightness or math.max(0.05, oldBrightness * 0.15)
		for _, light in ipairs(lights) do
			pcall(function()
				light.Enabled = frame % 2 == 0 and (lightStates[light] ~= false)
			end)
		end
	end
	for frame = 1, 5 do
		task.delay(frame * 0.09, function()
			applyFrame(frame)
		end)
	end
	task.delay(math.max(0.6, duration), function()
		if serial ~= lightFlickerSerial then
			return
		end
		Lighting.Brightness = oldBrightness
		for _, light in ipairs(lights) do
			pcall(function()
				light.Enabled = lightStates[light] ~= false
			end)
		end
		setFlashlightLight(flashlightOn and battery > 0)
	end)
	playSound("Scare_FalseFootsteps", nil)
end

local function showScare(id: number, soundName: string)
	scareSerial += 1
	local serial = scareSerial
	scareUntil = os.clock() + 1.2
	if soundName == "" then
		local fallbackSounds = {
			[1] = "Scare_1_MonsterJumpscare",
			[2] = "Scare_2_Hallucination",
			[3] = "Scare_3_VietcongAmbush",
			[4] = "Scare_4_UnderwaterGhost",
			[5] = "Scare_5_LightsFlicker",
		}
		soundName = fallbackSounds[id] or ""
	end
	if id == 2 then
		hallucinationUntil = os.clock() + 4
		setHallucinationVisible(true)
		task.delay(4, function()
			if serial == scareSerial then
				setHallucinationVisible(false)
			end
		end)
	elseif id == 4 then
		showLocalGhost()
	elseif id == 5 then
		flickerWorldLights(3.5)
	end
	playSound(soundName, nil)
	local interface = hud()
	local overlay = interface and interface:FindFirstChild("JumpscareOverlay", true)
	if not overlay then
		return
	end
	overlay.Visible = true
	local image = overlay:FindFirstChild("ScareImage", true)
	if image and image:IsA("ImageLabel") and image.Image == "" then
		image.BackgroundColor3 = Color3.fromRGB(45, 8, 8)
		image.BackgroundTransparency = 0.15
		image:SetAttribute("TunnelRatsDynamic", true)
	end
	local placeholder = overlay:FindFirstChild("Placeholder", true)
	if placeholder and placeholder:IsA("TextLabel") then
		placeholder:SetAttribute("TunnelRatsDynamic", true)
		placeholder.Text = Shared.Translate("visualScareFallback", settings.Language) .. " " .. tostring(id)
	end
	local caption = overlay:FindFirstChild("ScareCaption", true)
	if not caption then
		caption = Instance.new("TextLabel")
		caption.Name = "ScareCaption"
		caption.Position = UDim2.new(0.1, 0, 0.82, 0)
		caption.Size = UDim2.new(0.8, 0, 0.12, 0)
		caption.BackgroundTransparency = 1
		caption.TextColor3 = Color3.fromRGB(230, 210, 170)
		caption.TextSize = 24
		caption.Font = Enum.Font.SpecialElite
		caption.TextWrapped = true
		caption.TextXAlignment = Enum.TextXAlignment.Center
		caption.ZIndex = 60
		caption.Parent = overlay
	end
	caption:SetAttribute("TunnelRatsDynamic", true)
	caption.Text = Shared.Translate("scare" .. id, settings.Language)
	task.delay(1.2, function()
		if serial == scareSerial and overlay.Parent then
			overlay.Visible = false
		end
	end)
end

local function clearTransientVisuals()
	scareSerial += 1
	scareUntil = 0
	scareCameraUntil = 0
	scareCameraAnchor = nil
	scareCameraTarget = nil
	hallucinationUntil = 0
	setHallucinationVisible(false)
	lightFlickerSerial += 1
	Lighting.Brightness = settings.AmbientBrightness
	if localGhost and localGhost.Parent then
		localGhost:Destroy()
	end
	localGhost = nil
	hurtUntil = 0
	hitConfirmedUntil = 0
	local interface = hud()
	local overlay = interface and interface:FindFirstChild("JumpscareOverlay", true)
	if overlay then
		overlay.Visible = false
	end
end

local function guiObjectIsVisible(object: Instance): boolean
	local current: Instance? = object
	while current do
		if (current:IsA("ScreenGui") or current:IsA("LayerCollector") or current:IsA("SurfaceGui"))
			and current.Enabled == false then
			return false
		end
		if (current:IsA("GuiObject") or current:IsA("Frame") or current:IsA("TextLabel")
			or current:IsA("TextButton") or current:IsA("ImageLabel") or current:IsA("ImageButton")) and current.Visible == false then
			return false
		end
		current = current.Parent
	end
	return true
end

local function trackSurfaceButtonHover(button: GuiButton)
	if button:GetAttribute("TunnelRatsHoverConnected") == true then
		return
	end
	local surface: SurfaceGui? = nil
	local current = button.Parent
	while current do
		if current:IsA("SurfaceGui") then
			surface = current
			break
		end
		current = current.Parent
	end
	local ok = pcall(function()
		button.MouseEnter:Connect(function()
			button:SetAttribute("TunnelRatsPointerInside", true)
		end)
		button.MouseLeave:Connect(function()
			button:SetAttribute("TunnelRatsPointerInside", false)
		end)
	end)
	if ok then
		button:SetAttribute("TunnelRatsHoverConnected", true)
		if surface then
			surface:SetAttribute("TunnelRatsHoverTracking", true)
		end
	end
end

-- GuiButton.Modal belongs to the button, not ScreenGui.  A visible menu button
-- may release the pointer; an invisible/closed one must never do so.  Audit both
-- PlayerGui and the authored lobby SurfaceGuis every frame so cloned or newly
-- opened menus cannot leave a stale Modal button behind.
local function auditModalButtons()
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local freeCursor = cursorReleased or not (isFirstPersonArea(root) and not blockingGameplayInput())
	-- Keep the known menu/overlay roots in sync with their actual state.  In
	-- particular, a closed Modal button must not remain visible through an
	-- ancestor that was left enabled by an older place or a state transition.
	local interface = hud()
	if interface then
		local map = interface:FindFirstChild("OldMapOverlay", true)
		local wheel = interface:FindFirstChild("WallMarkWheel", true)
		local scare = interface:FindFirstChild("JumpscareOverlay", true)
		if map then
			map.Visible = mapOpen
		end
		if wheel then
			wheel.Visible = markOpen
		end
		if scare and os.clock() >= scareUntil then
			scare.Visible = false
		end
	end
	if ui then
		local settingsGui = playerGui():FindFirstChild("TunnelRatsSettingsUI")
		local layer = settingsGui and settingsGui:FindFirstChild("SettingsLayer")
		if layer and not ui.IsSettingsOpen() then
			layer.Visible = false
		end
	end
	local function visit(rootInstance: Instance)
		for _, descendant in ipairs(rootInstance:GetDescendants()) do
			-- A SurfaceGui is not clickable until Active is enabled.  This is
			-- especially important for the authored ModeBoard in the lobby.
			if descendant:IsA("SurfaceGui") then
				local hasVisibleInteractive = false
				for _, child in ipairs(descendant:GetDescendants()) do
					local interactive = child:IsA("TextButton") or child:IsA("ImageButton")
						or child:IsA("TextBox") or child:IsA("ScrollingFrame")
					if interactive and guiObjectIsVisible(child) then
						hasVisibleInteractive = true
					end
					if child:IsA("TextButton") or child:IsA("ImageButton") then
						pcall(function()
							trackSurfaceButtonHover(child :: GuiButton)
						end)
					end
				end
				pcall(function()
					descendant.Active = hasVisibleInteractive
				end)
			end
			if descendant:IsA("TextButton") or descendant:IsA("ImageButton") then
				local visible = guiObjectIsVisible(descendant)
				local shouldModal = visible and freeCursor
				pcall(function()
					descendant.Active = visible
					if descendant.Modal ~= shouldModal then
						descendant.Modal = shouldModal
					end
					descendant:SetAttribute("TunnelRatsModal", shouldModal)
				end)
			end
		end
	end
	visit(playerGui())
	local lobby = Workspace:FindFirstChild("Map_Lobby")
	if lobby then
		visit(lobby)
	end
end

local function surfaceGuiForPart(part: BasePart): SurfaceGui?
	-- Interactive SurfaceGuis are parented to PlayerGui by the injector and
	-- retain their world target through Adornee.
	for _, descendant in ipairs(playerGui():GetDescendants()) do
		if descendant:IsA("SurfaceGui") and descendant.Adornee == part then
			return descendant
		end
	end
	-- Older places keep the container on the part itself.
	return part:FindFirstChildOfClass("SurfaceGui")
end

local function pointerOverWorldGui(position: Vector2): boolean
	-- PlayerGui:GetGuiObjectsAtPosition does not include SurfaceGui buttons.
	-- In the free-cursor Lobby, use the camera ray only as a fallback so the
	-- authored ModeBoard cannot turn the camera under the pointer.
	local ok, result = pcall(function(): boolean
		local camera = Workspace.CurrentCamera
		if not camera or not camera.ViewportPointToRay then
			return false
		end
		local ray = camera:ViewportPointToRay(math.floor(position.X), math.floor(position.Y))
		if not ray then
			return false
		end
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		if player.Character then
			params.FilterDescendantsInstances = { player.Character }
		end
		params.IgnoreWater = true
		local hit = Workspace:Raycast(ray.Origin, ray.Direction * 1000, params)
		if not hit or not hit.Instance:IsA("BasePart") then
			return false
		end
		local surface = surfaceGuiForPart(hit.Instance)
		if not surface or surface.Active == false or surface.Enabled == false then
			return false
		end
		local hoverTracked = surface:GetAttribute("TunnelRatsHoverTracking") == true
		for _, descendant in ipairs(surface:GetDescendants()) do
			if (descendant:IsA("TextButton") or descendant:IsA("ImageButton") or descendant:IsA("TextBox"))
				and guiObjectIsVisible(descendant) then
				if not hoverTracked or descendant:GetAttribute("TunnelRatsPointerInside") == true then
					-- Older places may not have hover events connected.  The raycast
					-- fallback is deliberately limited to those legacy surfaces.
					return true
				end
			end
		end
		return false
	end)
	return ok and result == true
end

local function pointerOverInteractiveGui(position: Vector2?): boolean
	-- GUI hit-testing is used for free-cursor look, touch drags, and click
	-- suppression.  Locked mouse deltas do not use this hit-test.
	local point = position or UserInputService:GetMouseLocation()
	local ok, objects = pcall(function()
		return playerGui():GetGuiObjectsAtPosition(math.floor(point.X), math.floor(point.Y))
	end)
	if ok and type(objects) == "table" then
		for _, object in ipairs(objects) do
			local current: Instance? = object
			while current do
				if (current:IsA("GuiButton") or current:IsA("TextButton") or current:IsA("TextBox") or current:IsA("ScrollingFrame"))
					and guiObjectIsVisible(current) then
					return true
				end
				current = current.Parent
			end
		end
	end
	local state = Workspace:GetAttribute("TunnelRatsGameState")
	if state ~= "Playing" or cursorReleased then
		return pointerOverWorldGui(point)
	end
	return false
end

local function applyLookDelta(deltaX: number, deltaY: number)
	if deltaX == 0 and deltaY == 0 then
		return
	end
	local sensitivity = settings.MouseSensitivity * 0.002
	yaw -= deltaX * sensitivity
	pitch -= deltaY * sensitivity * (settings.InvertY and -1 or 1)
	pitch = math.clamp(pitch, -1.45, 1.45)
end

local function touchLookAllowed(): boolean
	local state = Workspace:GetAttribute("TunnelRatsGameState")
	if state == "Playing" then
		return not blockingGameplayInput()
	elseif state == "Lobby" then
		return not blockingMenuInput()
	end
	return false
end

local function updateMouseLook()
	-- Absolute coordinates are the primary input for a free cursor (Lobby or
	-- Tab-released gameplay).  Locked gameplay has no absolute fallback: its
	-- InputChanged.Delta path is the sole owner of mouse movement.
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local state = Workspace:GetAttribute("TunnelRatsGameState")
	local playingFirstPerson = state == "Playing" and isFirstPersonArea(root)
	-- Locked FPS movement belongs exclusively to InputChanged.Delta.  Polling
	-- GetMouseLocation in this mode can apply the same physical movement twice,
	-- and a center-lock position change can look like a jump to the old point.
	if playingFirstPerson and not cursorReleased then
		return
	end
	local location = UserInputService:GetMouseLocation()
	local previous = lastMouseLocation
	lastMouseLocation = location
	if previous == nil or blockingMenuInput() or pointerOverInteractiveGui(location) then
		return
	end
	applyLookDelta(location.X - previous.X, location.Y - previous.Y)
end

-- Mouse.Move is needed for absolute/free-cursor look.  While the normal FPS
-- pointer is locked, InputChanged.Delta is the sole owner; skipping this event
-- and the RenderStepped poll prevents a center-lock event being counted twice.
pcall(function()
	local mouse = player:GetMouse()
	mouse.Move:Connect(function()
		local state = Workspace:GetAttribute("TunnelRatsGameState")
		if state ~= "Playing" or cursorReleased or blockingGameplayInput() then
			updateMouseLook()
		end
	end)
end)

UserInputService.InputChanged:Connect(function(input: InputObject)
	if input.UserInputType == Enum.UserInputType.MouseMovement then
		if Workspace:GetAttribute("TunnelRatsGameState") ~= "Playing" or cursorReleased or blockingGameplayInput() then
			return
		end
		-- In the locked path there is no free cursor over a button.  Menus and
		-- Tab-released input return above, so their clicks never reach this path.
		local delta = input.Delta
		applyLookDelta(delta.X, delta.Y)
	elseif input.UserInputType == Enum.UserInputType.Touch then
		if not touchLookActive or not touchLookAllowed() then
			lastTouchPosition = input.Position
			return
		end
		local previous = lastTouchPosition
		lastTouchPosition = input.Position
		if previous then
			applyLookDelta(input.Position.X - previous.X, input.Position.Y - previous.Y)
		elseif input.Delta then
			applyLookDelta(input.Delta.X, input.Delta.Y)
		end
	elseif input.UserInputType == Enum.UserInputType.MouseWheel then
		-- LockFirstPerson should not offer a zoom wheel.  Reassert both limits
		-- after native input processing as well as during the per-frame refresh.
		local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
		if isFirstPersonArea(root) then
			player.CameraMinZoomDistance = 0.5
			player.CameraMaxZoomDistance = 0.5
		end
	end
end)

local function updateCamera(deltaTime: number)
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local humanoid = character and character:FindFirstChildOfClass("Humanoid") :: Humanoid?
	local camera = Workspace.CurrentCamera
	if not root or not camera then
		return
	end
	if humanoid then
		humanoid.AutoRotate = false
	end
	local firstPersonArea = isFirstPersonArea(root)
	-- Reapply local visibility after Roblox's camera/transparency scripts.  The
	-- function is idempotent and also picks up newly cloned accessories/tools.
	setFirstPersonHeadHidden(character, firstPersonArea)
	camera.CameraType = Enum.CameraType.Scriptable
	camera.FieldOfView = settings.FieldOfView
	pcall(function()
		camera.CameraSubject = humanoid
		camera.HeadLocked = firstPersonArea
	end)
	if os.clock() < scareCameraUntil and scareCameraAnchor and scareCameraTarget
		and scareCameraAnchor.Parent and scareCameraTarget.Parent then
		local scareFrame = CFrame.lookAt(scareCameraAnchor.Position, scareCameraTarget.Position)
		camera.CFrame = scareFrame
		camera.Focus = scareFrame
		return
	end
	local dt = math.max(0.001, deltaTime or 0.016)
	if not firstPersonArea then
		-- Only the ending/cinematic presentation uses the classic orbit view.
		-- Lobby and gameplay always stay at eye level; menus merely release input.
		crawlCameraBlend = math.max(0, crawlCameraBlend - dt * 6)
		local orbitRotation = CFrame.Angles(math.clamp(pitch, -0.65, 0.65), yaw, 0)
		local orbitOffset = orbitRotation * Vector3.new(0, 0, 8)
		local desiredEye = root.Position + Vector3.new(0, 2, 0) + orbitOffset
		cameraEye = desiredEye
		local focus = CFrame.new(root.Position + Vector3.new(0, 1, 0))
		camera.CFrame = CFrame.lookAt(desiredEye, focus.Position)
		camera.Focus = focus
		if humanoid then
			humanoid.CameraOffset = Vector3.zero
		end
		return
	end
	local targetBlend = crawling and 1 or crouching and 0.45 or 0
	local blendSpeed = targetBlend > crawlCameraBlend and 9 or 6
	local alpha = 1 - math.exp(-dt * blendSpeed)
	crawlCameraBlend += (targetBlend - crawlCameraBlend) * alpha
	if math.abs(targetBlend - crawlCameraBlend) < 0.001 then
		crawlCameraBlend = targetBlend
	end
	local moveDirection = humanoid and humanoid.MoveDirection
	local moving = moveDirection ~= nil and moveDirection.Magnitude > 0.1
	if crawling then
		crawlPhase += dt * (moving and 7 or 2)
	else
		crawlPhase = 0
	end
	-- Interpolate in root/yaw space so looking up or down never turns the
	-- vertical crawl offset into a sideways displacement.  The crawl root is
	-- already low, so the offset is calibrated to the floor rather than added
	-- to the old standing-root height.
	local offset = Vector3.new(
		STAND_CAMERA_OFFSET.X + (CRAWL_CAMERA_OFFSET.X - STAND_CAMERA_OFFSET.X) * crawlCameraBlend,
		STAND_CAMERA_OFFSET.Y + (CRAWL_CAMERA_OFFSET.Y - STAND_CAMERA_OFFSET.Y) * crawlCameraBlend,
		STAND_CAMERA_OFFSET.Z + (CRAWL_CAMERA_OFFSET.Z - STAND_CAMERA_OFFSET.Z) * crawlCameraBlend
	)
	local eyeOffset = Vector3.new(0, 1.65, 0) + offset
	local eyeFrame = CFrame.new(root.Position) * CFrame.Angles(0, yaw, 0) * CFrame.new(eyeOffset)
	local desiredEye = eyeFrame.Position
	if crawling and crawlCameraBlend > 0.01 then
		-- Only a few hundredths of a stud: enough to sell the crawl cycle without
		-- putting feet or the avatar's torso into the near plane.
		local bobAmount = moving and 1 or 0.25
		desiredEye += Vector3.new(0, math.sin(crawlPhase * 2) * 0.025 * crawlCameraBlend * bobAmount, 0)
	end
	cameraEye = desiredEye
	if humanoid then
		-- Keep the native fallback in sync as well; Server.lua remains the
		-- authority for the replicated character state.
		pcall(function()
			humanoid.CameraOffset = offset
		end)
	end
	local lookRotation = CFrame.Angles(pitch, yaw, 0)
	local shake = os.clock() < scareUntil and settings.CameraShake * 0.06 or 0
	local shakeRotation = CFrame.Angles(
		math.sin(os.clock() * 47) * shake,
		math.cos(os.clock() * 61) * shake,
		0
	)
	camera.CFrame = CFrame.new(cameraEye) * lookRotation * shakeRotation
	camera.Focus = camera.CFrame
	-- Body yaw is applied by Server.lua from the validated movement intent.
	-- A LocalScript never rewrites HumanoidRootPart.
end

local function setBarFill(bar: Instance?, value: number)
	local fill = bar and bar:FindFirstChild("Fill")
	if fill and fill:IsA("Frame") then
		fill.Size = UDim2.new(math.clamp(value, 0, 1), 0, 1, 0)
	end
end

local function setBarCaption(bar: Instance?, value: string)
	local caption = bar and bar:FindFirstChild("Caption")
	if caption and caption:IsA("TextLabel") then
		caption:SetAttribute("TunnelRatsDynamic", true)
		caption.Text = value
	end
end

local function markDynamic(instance: Instance?)
	if instance then
		instance:SetAttribute("TunnelRatsDynamic", true)
	end
end

updateMap = function()
	local interface = hud()
	local overlay = interface and interface:FindFirstChild("OldMapOverlay", true)
	local mapTool = findTool("OldPaperMap")
	local roots: { Instance } = {}
	if overlay then
		table.insert(roots, overlay)
	end
	if mapTool then
		table.insert(roots, mapTool)
	end
	if #roots == 0 then
		return
	end
	local hasMap = player:GetAttribute("HasOldMap") == true or mapTool ~= nil
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	local u = root and math.clamp((root.Position.X - 14) / (396 - 14), 0.02, 0.98) or 0.5
	local v = root and math.clamp((root.Position.Z + 106) / (162 + 106), 0.02, 0.98) or 0.5
	for _, mapRoot in ipairs(roots) do
		mapRoot:SetAttribute("TeamHasMap", hasMap)
		if hasMap then
			for _, descendant in ipairs(mapRoot:GetDescendants()) do
				if descendant:IsA("TextLabel") and descendant:GetAttribute("TracksPlayer") == true then
					markDynamic(descendant)
					descendant.Position = UDim2.fromScale(u, v)
					descendant.Text = Shared.Translate("youAreHere", settings.Language)
				elseif descendant:GetAttribute("Hidden") == true and descendant:GetAttribute("Flooded") ~= true then
					descendant.Visible = true
				end
			end
		end
	end
end

local function updateInteractionHint()
	local interface = hud()
	local hint = interface and interface:FindFirstChild("InteractHint", true)
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	if not hint or not hint:IsA("TextLabel") or not root or blockingInput() then
		if hint then
			hint.Visible = false
		end
		return
	end
	local camera = Workspace.CurrentCamera
	local best: ProximityPrompt? = nil
	local bestDistance = math.huge
	for _, descendant in ipairs(Workspace:GetDescendants()) do
		if descendant:IsA("ProximityPrompt") and descendant.Enabled then
			local owner = descendant.Parent
			if owner and owner:IsA("BasePart") then
				local distance = (root.Position - owner.Position).Magnitude
				if distance <= descendant.MaxActivationDistance + 1 and distance < bestDistance then
					if camera == nil or camera.CFrame.LookVector:Dot((owner.Position - camera.CFrame.Position).Unit) > 0.15 then
						best = descendant
						bestDistance = distance
					end
				end
			end
		end
	end
	if best then
		markDynamic(hint)
		hint.Text = "[E] " .. best.ActionText
		hint.Visible = true
	else
		hint.Visible = false
	end
end

local function updateHUD(deltaTime: number)
	syncRuntimeState()
	-- Update the independent reticle before the HUD early-out. It remains
	-- available in the first-person lobby, but modal UI still suppresses it.
	local crosshair = ensureCenterReticle()
	if crosshair then
		local state = Workspace:GetAttribute("TunnelRatsGameState")
		local reticleAllowed = (state == "Playing" and not blockingGameplayInput())
			or (state == "Lobby" and not blockingMenuInput())
		crosshair.Visible = settings.Crosshair and reticleAllowed
		local hit = os.clock() < hitConfirmedUntil
		crosshair.BackgroundColor3 = hit and Color3.fromRGB(255, 82, 62) or RETICLE_COLOR
	end
	if hallucinationUntil > 0 then
		local figure = Workspace:FindFirstChild("HallucinationFigure", true)
		local camera = Workspace.CurrentCamera
		if os.clock() >= hallucinationUntil then
			setHallucinationVisible(false)
			hallucinationUntil = 0
		elseif figure and camera and flashlightOn then
			local figurePart = figure:FindFirstChild("Head", true) or figure:FindFirstChildOfClass("BasePart")
			if figurePart and figurePart:IsA("BasePart") then
				local toFigure = figurePart.Position - camera.CFrame.Position
				if toFigure.Magnitude <= 42 and toFigure.Unit and camera.CFrame.LookVector:Dot(toFigure.Unit) > 0.96 then
					setHallucinationVisible(false)
					hallucinationUntil = 0
				end
			end
		end
	end
	if not blockingGameplayInput() then
		sprintIntent = UserInputService:IsKeyDown(Enum.KeyCode.LeftShift) and not crawling and not crouching and stamina > 0
	else
		sprintIntent = false
	end
	local interface = hud()
	if not interface then
		return
	end
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		local healthBar = interface:FindFirstChild("HealthBar", true)
		setBarFill(healthBar, humanoid.Health / math.max(1, humanoid.MaxHealth))
		setBarCaption(healthBar, "HP " .. math.ceil(humanoid.Health))
	end
	local staminaBar = interface:FindFirstChild("StaminaBar", true)
	setBarFill(staminaBar, stamina / 100)
	setBarCaption(staminaBar, tostring(math.ceil(stamina)))
	local oxygenBar = interface:FindFirstChild("OxygenBar", true)
	if oxygenBar then
		oxygenBar.Visible = underwater or oxygen < 99.9
		setBarFill(oxygenBar, oxygen / 100)
		setBarCaption(oxygenBar, tostring(math.ceil(oxygen)))
	end
	local underwaterOverlay = interface:FindFirstChild("UnderwaterOverlay", true)
	if underwaterOverlay then
		underwaterOverlay.Visible = underwater
	end
	local healthVignette = interface:FindFirstChild("HealthVignette", true)
	if healthVignette then
		local lowHealth = humanoid ~= nil and humanoid.Health <= humanoid.MaxHealth * 0.3
		healthVignette.Visible = os.clock() < hurtUntil or (lowHealth and not blockingInput())
		healthVignette.BackgroundTransparency = os.clock() < hurtUntil and 0.25 or 1
	end
	local fearVignette = interface:FindFirstChild("FearVignette", true)
	if fearVignette then
		fearVignette.Visible = os.clock() < scareUntil or hallucinationUntil > 0
	end
	local pistol = findTool("Pistol", true)
	local pistolEquipped = pistol ~= nil
	if pistolEquipped and not lastPistolEquipped then
		ammoHUDUntil = os.clock() + 4
	end
	lastPistolEquipped = pistolEquipped
	local ammoLabel = interface:FindFirstChild("AmmoLabel", true)
	if ammoLabel and ammoLabel:IsA("TextLabel") then
		markDynamic(ammoLabel)
		local ammo = pistol and tonumber(pistol:GetAttribute("Ammo")) or 0
		local maxAmmo = pistol and tonumber(pistol:GetAttribute("MaxAmmo")) or 7
		ammoLabel.Text = tostring(ammo or 0) .. " / " .. tostring(maxAmmo or 7)
	end
	local batteryLabel = interface:FindFirstChild("BatteryLabel", true)
	if batteryLabel and batteryLabel:IsA("TextLabel") then
		markDynamic(batteryLabel)
		batteryLabel.Text = math.ceil(battery) .. "%"
	end
	local batteryBar = interface:FindFirstChild("BatteryBar", true)
	setBarFill(batteryBar, battery / 100)
	setBarCaption(batteryBar, "")
	local unequipButton = ensureUnequipButton()
	if unequipButton then
		unequipButton.Text = Shared.Translate("unequip", settings.Language)
		unequipButton.Visible = Workspace:GetAttribute("TunnelRatsGameState") == "Playing"
			and not blockingGameplayInput()
	end
	local hints = interface:FindFirstChild("KeyHints", true)
	if hints then
		hints.Visible = settings.KeyHints and not blockingGameplayInput()
			and (detailsHUDUntil > os.clock() or crawling or crouching)
		local firstHint = hints:FindFirstChild("Hint_1", true)
		if firstHint and firstHint:IsA("TextLabel") then
			markDynamic(firstHint)
			firstHint.Text = "[C] " .. (crawling and Shared.Translate("stand", settings.Language) or Shared.Translate("crawl", settings.Language))
		end
	end
	local crawlState = interface:FindFirstChild("CrawlStateLabel", true)
	if crawlState and crawlState:IsA("TextLabel") then
		markDynamic(crawlState)
		crawlState.Visible = not blockingGameplayInput()
			and (detailsHUDUntil > os.clock() or crawling or crouching)
		crawlState.Text = (crawling and Shared.Translate("crawling", settings.Language) or crouching and Shared.Translate("crouching", settings.Language) or Shared.Translate("standing", settings.Language))
			if crawling then
				crawlState.Text ..= " · " .. Shared.Translate("r6PoseFallback", settings.Language)
			end
	end
	local hasMap = player:GetAttribute("HasOldMap") == true or findTool("OldPaperMap") ~= nil
	local hasDocuments = player:GetAttribute("Intel_Documents") == true or player:GetAttribute("Documents") == true
	local hasC4 = player:GetAttribute("HasC4") == true
	local notes = tonumber(player:GetAttribute("RitualNotes")) or 0
	local slots = {
		Slot_Map = hasMap,
		Slot_Documents = hasDocuments,
		Slot_C4 = hasC4,
		Slot_Notes = notes > 0,
	}
	for name, owned in pairs(slots) do
		local slot = interface:FindFirstChild(name, true)
		if slot and slot:IsA("TextLabel") then
			markDynamic(slot)
			slot:SetAttribute("Owned", owned)
			if name == "Slot_Map" then
				slot.Text = Shared.Translate("map", settings.Language) .. (owned and " ✓" or " —")
			elseif name == "Slot_Documents" then
				slot.Text = Shared.Translate("documents", settings.Language) .. (owned and " ✓" or " —")
			elseif name == "Slot_C4" then
				slot.Text = "C4 " .. (owned and "✓" or "—")
			else
				slot.Text = Shared.Translate("notes", settings.Language) .. " " .. notes .. "/3"
			end
		end
	end
	local questSignature = tostring(hasMap) .. "|" .. tostring(hasDocuments) .. "|"
		.. tostring(hasC4) .. "|" .. tostring(notes)
	if questSignature ~= lastQuestSignature then
		lastQuestSignature = questSignature
		revealHUDDetails(5)
	end
	local objective = interface:FindFirstChild("ObjectiveLabel", true)
	if objective and objective:IsA("TextLabel") then
		markDynamic(objective)
		local key = "objectiveHatch"
		if player:GetAttribute("C4Planted") == true then
			key = "objectiveEscapeC4"
		elseif player:GetAttribute("ExtractionCalled") == true then
			key = "objectiveHelicopter"
		elseif hasDocuments then
			key = "objectiveEscape"
		elseif notes < 3 then
			key = "objectiveNotes"
		end
		objective.Text = Shared.Translate(key, settings.Language)
		if objective.Text ~= lastObjectiveText then
			lastObjectiveText = objective.Text
			revealHUDDetails(6)
		end
	end
	local wheel = interface:FindFirstChild("WallMarkWheel", true)
	local counter = wheel and wheel:FindFirstChild("Counter", true)
	if counter and counter:IsA("TextLabel") then
		markDynamic(counter)
		local used = tonumber(player:GetAttribute("TunnelRatsWallMarks")) or 0
		counter.Text = tostring(math.max(0, 12 - used)) .. "/12"
	end
	local timer = interface:FindFirstChild("EscapeTimerLabel", true)
	if timer and timer:IsA("TextLabel") then
		markDynamic(timer)
		local c4Remaining = tonumber(Workspace:GetAttribute("TunnelRatsC4Remaining")) or 0
		local extractionRemaining = tonumber(Workspace:GetAttribute("TunnelRatsExtractionRemaining")) or 0
		local remaining = c4Remaining > 0 and c4Remaining or extractionRemaining
		timer.Visible = remaining > 0
		if remaining > 0 then
			timer.Text = string.format("%.1f", remaining)
		end
	end
	local now = os.clock()
	local statusPanel = interface:FindFirstChild("StatusPanel", true)
	if statusPanel then
		local healthMissing = humanoid ~= nil and humanoid.Health < humanoid.MaxHealth
		local statusNeeded = healthMissing or stamina < 99.9 or crawling or crouching
			or underwater or oxygen < 99.9 or (flashlightOn and battery < 99.9)
		statusPanel.Visible = not blockingInput() and (statusNeeded or detailsHUDUntil > now)
	end
	local ammoPanel = interface:FindFirstChild("AmmoPanel", true)
	if ammoPanel then
		ammoPanel.Visible = pistolEquipped and ammoHUDUntil > now and not blockingGameplayInput()
	end
	local objectiveVisible = not blockingInput() and detailsHUDUntil > now
	if objective then
		objective.Visible = objectiveVisible
	end
	local questRow = interface:FindFirstChild("QuestRow", true)
	if questRow then
		questRow.Visible = objectiveVisible
	end
	local subtitle = interface:FindFirstChild("SubtitleLabel", true)
	if subtitle and subtitle:IsA("TextLabel") then
		subtitle.Visible = settings.Subtitles and subtitle.Text ~= ""
	end
	if mapOpen then
		updateMap()
	end
end

UserInputService.InputBegan:Connect(function(input: InputObject, processed: boolean)
	if input.KeyCode == Enum.KeyCode.P and not focusedTextBox() then
		if ui then
			ui.ToggleSettings()
			setMouseMode()
		end
		return
	end
	if input.KeyCode == Enum.KeyCode.Escape then
		if ui and ui.IsSettingsOpen() then
			ui.CloseSettings()
		elseif mapOpen or markOpen then
			mapOpen = false
			markOpen = false
			setOverlayVisibility()
		end
		return
	end
	if input.UserInputType == Enum.UserInputType.Touch then
		-- A touch only steers the camera when the drag began in the world;
		-- touches on buttons, sliders, and text boxes remain GUI input.
		touchLookActive = not processed and touchLookAllowed()
			and not pointerOverInteractiveGui(input.Position)
		lastTouchPosition = input.Position
		return
	end
	if TAB_KEY ~= nil and input.KeyCode == TAB_KEY then
		-- ContextActionService is not required for this fallback: on desktop the
		-- InputBegan event is sufficient, and GUI/keyboard focus still wins.
		if not processed and not blockingInput() then
			toggleCursorRelease()
		end
		return
	end
	if processed or blockingInput() then
		return
	end
	if input.KeyCode == Enum.KeyCode.LeftShift then
		sprintIntent = true
		sendMovement(true)
		return
	end
	if input.KeyCode == Enum.KeyCode.Q then
		if not blockingMenuInput() then
			unequipRequest:FireServer()
		end
		return
	end
	if handleNumberKey(input.KeyCode) then
		return
	end
	if input.KeyCode == Enum.KeyCode.C then
		toggleCrawl()
	elseif input.KeyCode == Enum.KeyCode.LeftControl then
		setCrawlHeld(true)
	elseif input.KeyCode == Enum.KeyCode.F then
		toggleFlashlight()
	elseif input.KeyCode == Enum.KeyCode.M then
		toggleMap()
	elseif input.KeyCode == Enum.KeyCode.G then
		toggleMarkWheel()
	elseif input.KeyCode == Enum.KeyCode.H then
		if not blockingGameplayInput() then
			heal:FireServer()
		end
	elseif input.UserInputType == Enum.UserInputType.MouseButton1 then
		local position = input.Position or UserInputService:GetMouseLocation()
		if not pointerOverInteractiveGui(position) then
			tryShoot()
		end
	end
end)

UserInputService.InputEnded:Connect(function(input: InputObject)
	if input.UserInputType == Enum.UserInputType.Touch then
		touchLookActive = false
		lastTouchPosition = nil
	end
	if input.KeyCode == Enum.KeyCode.LeftControl then
		setCrawlHeld(false)
	elseif input.KeyCode == Enum.KeyCode.LeftShift then
		sprinting = false
		sprintIntent = false
		sendMovement(true)
	end
end)

player.CharacterRemoving:Connect(function(character: Model)
	setFirstPersonHeadHidden(character, false)
end)

player.CharacterAdded:Connect(function(character: Model)
	setupCharacter(character)
end)

settingsChanged.OnClientEvent:Connect(function(incoming: any, hasSaved: boolean)
	if ui then
		ui.ApplySettings(incoming, hasSaved)
	end
end)

oxygenUpdate.OnClientEvent:Connect(function(value: number, isUnderwater: boolean, airPocket: boolean)
	oxygen = value
	underwater = isUnderwater and not airPocket
	setUnderwaterEffects(underwater)
end)

gameEvent.OnClientEvent:Connect(function(event: string, ...)
	local payload = { ... }
		if event == "Started" then
			if ui then
				ui.SetGameStarted()
			end
			-- The server publishes Playing just before it teleports players to the
			-- surface.  Switch immediately instead of showing one lobby orbit frame.
			cursorReleased = false
			setMouseMode()
			startMatchAudio()
			clearTransientVisuals()
			crawlIntent = false
			crawlHeld = false
			crouchIntent = false
			sprintIntent = false
			mapOpen = false
			markOpen = false
			sendMovement(true)
			revealHUDDetails(8)
			ammoHUDUntil = os.clock() + 4
			setOverlayVisibility()
		elseif event == "LobbyUpdated" then
			if ui then
				ui.SetLobby(payload[1])
			end
		elseif event == "LobbyCountdown" then
			if ui then
				local countdown = tonumber(payload[1]) or 0
				ui.ShowLobbyCountdown(countdown)
				ui.ShowSubtitle(countdown > 0 and (tostring(countdown) .. " ...") or "")
			end
		elseif event == "Scare" then
			showScare(payload[1] or 1, payload[2] or "")
		elseif event == "MonsterEvent" then
			local monsterEvent = payload[1]
			if monsterEvent == "Attack" and payload[2] == player.UserId then
				local enemies = Workspace:FindFirstChild("Enemies", true)
				local monster = enemies and enemies:FindFirstChild(tostring(payload[3] or ""), true)
				if monster then
					local anchor = monster:FindFirstChild("JumpscareCamAnchor", true)
					local target = monster:FindFirstChild("Head", true) or monster:FindFirstChildOfClass("BasePart")
					if anchor and anchor:IsA("BasePart") and target and target:IsA("BasePart") then
						scareCameraAnchor = anchor
						scareCameraTarget = target
						scareCameraUntil = os.clock() + 1.1
					end
				end
				showScare(1, "Scare_1_MonsterJumpscare")
			elseif monsterEvent == "Stunned" and payload[2] == player.UserId then
				if ui then
					ui.ShowSubtitle(Shared.Translate("flashlightStun", settings.Language))
				end
			elseif monsterEvent == "Banished" then
				if ui then
					ui.ShowSubtitle(Shared.Translate("monsterBanished", settings.Language))
				end
			end
		elseif event == "LightsFlicker" then
			flickerWorldLights(tonumber(payload[1]) or 3.5)
		elseif event == "WeaponEmpty" then
			playSound("Pistol_EmptyClick", nil)
		elseif event == "FlashlightFlicker" then
			flickerFlashlight()
		elseif event == "SecretDoorBroken" then
			if ui then
				ui.ShowSubtitle(Shared.Translate("secretDoorBroken", settings.Language))
			end
		elseif event == "Rescued" then
			if ui then
				ui.ShowSubtitle(Shared.Translate("teammateRescued", settings.Language))
			end
		elseif event == "Ending5Ambush" then
			showScare(3, "Scare_Ending5Stinger")
			elseif event == "Ending" then
			stopAllSounds()
			clearTransientVisuals()
			crawlIntent = false
			crawlHeld = false
			crouchIntent = false
			sprintIntent = false
			mapOpen = false
			markOpen = false
			sendMovement(true)
			if ui then
				ui.ShowEnding(payload[1] or 1, payload[3], payload[4], payload[5])
			end
			local endingSound = ({ [2] = "C4_Explosion", [3] = "Heart_Destroy", [4] = "Radio_Call", [5] = "Scare_Ending5Stinger" })[payload[1]]
			if endingSound then
				playSound(endingSound, nil)
			end
			setMouseMode()
	elseif event == "Message" then
		if ui then
			ui.ShowMessage(payload[1] or "")
		end
		elseif event == "ReturnedToLobby" then
			stopAllSounds()
			clearTransientVisuals()
			playSound("Amb_LobbyRadioStatic", nil)
			crawlIntent = false
			crawlHeld = false
			crouchIntent = false
			sprintIntent = false
			mapOpen = false
			markOpen = false
			sendMovement(true)
		local gui = playerGui()
		local lobby = gui:FindFirstChild("LobbyUI")
		local ending = gui:FindFirstChild("EndingScreenUI")
		if lobby then
			lobby.Enabled = true
		end
		if ending then
			ending.Enabled = false
		end
		if ui then
			ui.ShowLobby()
		end
		setMouseMode()
		elseif event == "ShotFired" then
			ammoHUDUntil = os.clock() + 3
			playSound("Pistol_Fire", payload[1])
		elseif event == "HitConfirmed" then
			hitConfirmedUntil = os.clock() + 0.12
		elseif event == "EnemyShot" then
		playSound("VC_RifleShot", payload[1])
	elseif event == "EnemyDied" then
		playSound("VC_Death", nil)
		elseif event == "TrapTriggered" then
			local trapSound = ({ Tripwire = "Trap_GrenadeExplosion", PunjiPit = "Trap_PunjiFall", SpiderHole = "Trap_SpiderHoleOpen" })[payload[3]]
			playSound(trapSound or "Trap_TripwireSnap", nil)
	elseif event == "PlayerHurt" then
		hurtUntil = os.clock() + 0.35
		playSound("Player_Hurt", nil)
	elseif event == "Healed" then
		if ui then
			ui.ShowSubtitle("+" .. tostring(payload[1] or 0) .. " HP")
		end
		elseif event == "FlashlightChanged" then
			flashlightOn = payload[1] == true
			battery = tonumber(payload[2]) or battery
			setFlashlightLight(flashlightOn)
		elseif event == "ToolEquipped" then
			playSound("Item_Pickup", nil)
			elseif event == "WallMarkPlaced" then
			if payload[1] ~= player.UserId then
				playSound("Chalk_Draw", nil)
			end
		elseif event == "MarkPlaced" then
			playSound("Chalk_Draw", nil)
			elseif event == "InventoryChanged" then
			revealHUDDetails(5)
			setOverlayVisibility()
			updateMap()
	elseif event == "RadioPlayed" then
		playSound(payload[1] or "Amb_Whisper", nil)
		if ui then
			ui.ShowSubtitle(Shared.Translate("radioStatic", settings.Language))
		end
	elseif event == "C4Planted" then
		playSound("C4_Plant", nil)
	elseif event == "C4Exploded" then
		playSound("C4_Explosion", nil)
	elseif event == "ExtractionCalled" then
		playSound("Radio_Call", nil)
		elseif event == "HelicopterArrived" then
			playSound("Helicopter_Loop", nil)
		elseif event == "BadgeResult" then
			local ending = playerGui():FindFirstChild("EndingScreenUI")
			local background = ending and ending:FindFirstChild("Background", true)
			local badge = background and background:FindFirstChild("BadgeNotice", true)
			if badge then
				badge.Visible = true
				badge:SetAttribute("TunnelRatsBadgeAwarded", payload[2] == true)
				badge:SetAttribute("TunnelRatsBadgeId", payload[3] or 0)
				local badgeLabel = badge:FindFirstChild("BadgeLabel", true)
				if badgeLabel and badgeLabel:IsA("TextLabel") then
					badgeLabel:SetAttribute("TunnelRatsDynamic", true)
					badgeLabel.Text = Shared.Translate(payload[2] and "badge" or "badgeUnavailable", settings.Language)
				end
			end
		elseif event == "NoteRead" then
		if ui then
			ui.ShowSubtitle(payload[1] or "")
		end
		elseif event == "Interacted" then
			local interactionSound = ({
				openHatch = "Hatch_Open",
				takeMap = "Item_Pickup",
				takeDocuments = "Item_Pickup",
				takeC4 = "Item_Pickup",
				takeAmmo = "Item_Pickup",
				takeBattery = "Item_Pickup",
				takeMedkit = "Item_Pickup",
			})[payload[1]]
			if interactionSound then
				playSound(interactionSound, nil)
			end
			if payload[1] == "takeMap" then
			ui.ShowMessage("mapFound")
		elseif payload[1] == "takeDocuments" then
			ui.ShowMessage("documentsFound")
		elseif payload[1] == "takeC4" then
			ui.ShowMessage("c4Found")
		end
	end
end)

RunService.RenderStepped:Connect(function(deltaTime: number)
	-- PlayerModule's camera controller runs at RenderPriority.Camera.  Update
	-- after it so its per-frame CFrame/MouseBehavior writes cannot undo the
	-- custom first-person camera or the locked FPS pointer.  Refresh Modal
	-- flags first so closing a menu cannot leave a one-frame stale pointer lock.
	auditModalButtons()
	setMouseMode()
	updateMouseLook()
	updateCamera(deltaTime)
end, Enum.RenderPriority.Last.Value)

RunService.Heartbeat:Connect(function(deltaTime: number)
	auditModalButtons()
	setMouseMode()
	updateHUD(deltaTime)
	sendMovement(false)
	if os.clock() - lastInteractionPush >= 0.2 then
		lastInteractionPush = os.clock()
		updateInteractionHint()
	end
end)

setHallucinationVisible(false)
cacheSounds()

ui = ClientUI.Create({
	Shared = Shared,
	OnSettingsChanged = onSettingsChanged,
	OnSettingsToggled = function()
		setMouseMode()
	end,
	OnSettingsClosed = function()
		setMouseMode()
	end,
})
ensureUnequipButton()
-- The dedicated reticle GUI is independent of HorrorHUD's lobby visibility.
-- CoreGuiType has no Crosshair item, so do not issue a nonexistent CoreGUI
-- request or disable unrelated core interface elements here.
ensureCenterReticle()
auditModalButtons()

local ok, initialSettings, hasSaved = pcall(function()
	return settingsGet:InvokeServer()
end)
if ok then
	ui.ApplySettings(initialSettings, hasSaved)
else
	ui.ApplySettings(nil, false)
end
local lobbyOk, lobbyEntries = pcall(function()
	return lobbyGet:InvokeServer()
end)
if lobbyOk then
	ui.SetLobby(lobbyEntries)
end
applyVisualSettings(ui.GetSettings())
local recoveredState = Workspace:GetAttribute("TunnelRatsGameState")
	if recoveredState == "Playing" then
		ui.SetGameStarted()
		revealHUDDetails(8)
		ammoHUDUntil = os.clock() + 4
		startMatchAudio()
	elseif recoveredState == "Ending" then
		ui.SetGameStarted()
		ui.ShowEnding(
			tonumber(Workspace:GetAttribute("TunnelRatsLastEnding")) or 1,
			tonumber(Workspace:GetAttribute("TunnelRatsLastSurvivors")) or 0,
			tonumber(Workspace:GetAttribute("TunnelRatsLastElapsed")) or 0,
			tonumber(Workspace:GetAttribute("TunnelRatsLastUnlocked")) or 0
		)
	else
		ui.ShowLobby()
		playSound("Amb_LobbyRadioStatic", nil)
	end
if player.Character then
	setupCharacter(player.Character)
end
-- Capture the avatar's original local render state before enabling native
-- LockFirstPerson; setupCharacter also refreshes the mode for this area.
setMouseMode()

-- Wire the authored mark buttons without replacing their original layout.
local interface = playerGui():WaitForChild("HorrorHUD", 5)
if interface then
	for _, descendant in ipairs(interface:GetDescendants()) do
		if (descendant:IsA("TextButton") or descendant:IsA("ImageButton")) and descendant.Name:match("^Mark_") then
			descendant.Active = true
			local markType = descendant:GetAttribute("MarkType") or "Arrow"
			connectButton(descendant :: GuiButton, function()
				selectedMark = markType
				requestWallMark(selectedMark)
			end)
		end
	end
	-- A small state readout makes the physical crawl state visible without
	-- replacing any of the supplied HUD elements.
	if not interface:FindFirstChild("CrawlStateLabel", true) then
		local stateLabel = Instance.new("TextLabel")
		stateLabel.Name = "CrawlStateLabel"
		stateLabel.Position = UDim2.new(0, 24, 1, -136)
		stateLabel.Size = UDim2.new(0, 260, 0, 20)
		stateLabel.BackgroundTransparency = 1
		stateLabel.TextColor3 = Color3.fromRGB(196, 176, 120)
		stateLabel.TextSize = 14
		stateLabel.Font = Enum.Font.RobotoMono
		stateLabel.TextXAlignment = Enum.TextXAlignment.Left
		stateLabel.Parent = interface
	end
end

print("[TunnelRats] Client controller initialized")
