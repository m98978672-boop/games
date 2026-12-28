--!strict
-- Client controller: first-person camera, input, equipment, audio and HUD.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")
local SoundService = game:GetService("SoundService")
local RunService = game:GetService("RunService")

local player = Players.LocalPlayer
local Shared = require(ReplicatedStorage:WaitForChild("TunnelRatsShared"))
local Character = require(ReplicatedStorage:WaitForChild("TunnelRatsCharacter"))
local ClientUI = require(ReplicatedStorage:WaitForChild("TunnelRatsClientUI"))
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
local headPartTransparency: { [BasePart]: number } = {}
local headDecalVisibility: { [Decal]: boolean } = {}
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
-- The supplied template deliberately contains empty SoundId placeholders.
-- These two IDs are published in Roblox's official Create player tools
-- tutorial (Equip and Activate).  They are used only when a matching placeholder
-- is empty; authored, non-empty SoundIds always take precedence.
local soundAssetOverrides: { [string]: string } = {
	Pistol_Fire = "rbxassetid://130113322",
	VC_RifleShot = "rbxassetid://130113322",
	Pistol_EmptyClick = "rbxassetid://282906960",
	Flashlight_Click = "rbxassetid://282906960",
	Flashlight_Flicker = "rbxassetid://282906960",
	Chalk_Draw = "rbxassetid://130113322",
	Item_Pickup = "rbxassetid://282906960",
	Map_Unfold = "rbxassetid://282906960",
	Map_Fold = "rbxassetid://282906960",
	Hatch_Open = "rbxassetid://130113322",
}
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

local function setMouseMode()
	-- Playing uses the standard FPS contract: LockCenter keeps the pointer
	-- centered and InputChanged supplies its movement delta.  Lobby,
	-- settings, map, ending, and other modal states deliberately keep a free
	-- cursor so their buttons remain usable.
	local state = Workspace:GetAttribute("TunnelRatsGameState")
	local fpsLookActive = state == "Playing" and not blockingGameplayInput()
	local touchDevice = UserInputService.TouchEnabled == true
	local behavior = fpsLookActive and not touchDevice and Enum.MouseBehavior.LockCenter or Enum.MouseBehavior.Default
	local modeChanged = not mouseModeInitialized or previousFpsLookActive ~= fpsLookActive
	if UserInputService.MouseBehavior ~= behavior then
		UserInputService.MouseBehavior = behavior
	end
	UserInputService.MouseIconEnabled = not fpsLookActive
	if modeChanged and not fpsLookActive then
		-- Establish a baseline when returning to the free-cursor Lobby/menu.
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
	local moving = humanoid ~= nil and humanoid.MoveDirection.Magnitude > 0.1
	crouchState:FireServer({
		Crawling = crawlIntent,
		Crouching = crouchIntent and not crawlIntent,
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

-- The camera is first-person, so the local avatar must not render its head or
-- hair into the near plane.  LocalTransparencyModifier is deliberately used
-- instead of Transparency: it affects only this client and is not replicated
-- to teammates.  Decals (the face) need the same treatment because a decal can
-- remain visible even when its parent part is transparent.
local function setFirstPersonHeadHidden(character: Model?, hidden: boolean)
	if not character then
		return
	end
	for _, descendant in ipairs(character:GetDescendants()) do
		local name = descendant.Name:lower()
		if descendant:IsA("BasePart") and (descendant.Name == "Head" or name:find("hair", 1, true)) then
			if headPartTransparency[descendant] == nil then
				headPartTransparency[descendant] = descendant.LocalTransparencyModifier
			end
			descendant.LocalTransparencyModifier = hidden and 1 or headPartTransparency[descendant]
		elseif descendant:IsA("Accessory") then
			local handle = descendant:FindFirstChild("Handle")
			if handle and handle:IsA("BasePart") then
				if headPartTransparency[handle] == nil then
					headPartTransparency[handle] = handle.LocalTransparencyModifier
				end
				handle.LocalTransparencyModifier = hidden and 1 or headPartTransparency[handle]
			end
		elseif descendant:IsA("Decal") and descendant.Parent and descendant.Parent.Name == "Head" then
			if headDecalVisibility[descendant] == nil then
				headDecalVisibility[descendant] = descendant.Visible
			end
			descendant.Visible = hidden and false or headDecalVisibility[descendant]
		end
	end
	if not hidden then
		headPartTransparency = {}
		headDecalVisibility = {}
	end
end

local function setupCharacter(character: Model)
	currentCharacter = character
	lastMouseLocation = nil
	lastTouchPosition = nil
	touchLookActive = false
	headPartTransparency = {}
	headDecalVisibility = {}
	setFirstPersonHeadHidden(character, true)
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
	-- This is an input intent, not the crawl implementation.  Server.lua
	-- validates it, applies the prone R6 pose and changes the collision volume.
	crawlIntent = not crawlIntent
	if crawlIntent then
		crouchIntent = false
	end
	sprintIntent = false
	sendMovement(true)
end

local function setCrouching(value: boolean)
	if crawlIntent or crawling or (value and blockingMenuInput()) then
		return
	end
	crouchIntent = value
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
	local interface = hud()
	if not interface then
		return nil
	end
	local crosshair = interface:FindFirstChild("Crosshair", true)
	if not crosshair then
		crosshair = Instance.new("Frame")
		crosshair.Name = "Crosshair"
		crosshair.Parent = interface
	end
	if not crosshair:IsA("Frame") then
		return nil
	end
	-- Anchor and position both refer to the exact screen center.  This also
	-- repairs an authored offset instead of relying on a default GUI layout.
	crosshair.AnchorPoint = Vector2.new(0.5, 0.5)
	crosshair.Position = UDim2.fromScale(0.5, 0.5)
	-- A pixel offset on a scale-based position would move the reticle away
	-- from the actual camera ray, even when the scale is exactly centered.
	crosshair.Size = UDim2.new(0, 6, 0, 6)
	crosshair.BackgroundTransparency = 0
	crosshair.BorderSizePixel = 0
	crosshair.Active = false
	crosshair.ZIndex = 100
	crosshair:SetAttribute("TunnelRatsDynamic", true)
	return crosshair :: Frame
end

local function ensureUnequipButton(): TextButton?
	local interface = hud()
	if not interface then
		return nil
	end
	local existing = interface:FindFirstChild("UnequipButton", true)
	if existing and existing:IsA("TextButton") then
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
	button.MouseButton1Click:Connect(function()
		if not blockingMenuInput() then
			unequipRequest:FireServer()
		end
	end)
	button.Parent = interface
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
	template.Looped = false
	template.Volume = 0.7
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
	if tostring(clone.SoundId or "") == "" and override then
		clone.SoundId = override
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
	local volume = tonumber(clone.Volume) or 1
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
		if current:IsA("ScreenGui") and current.Enabled == false then
			return false
		end
		if current:IsA("GuiObject") and current.Visible == false then
			return false
		end
		current = current.Parent
	end
	return true
end

local function pointerOverInteractiveGui(position: Vector2?): boolean
	-- GUI hit-testing is used for the free-cursor Lobby and for the start of a
	-- touch drag.  It is not used to consume FPS mouse deltas while locked.
	local ok, objects = pcall(function()
		local point = position or UserInputService:GetMouseLocation()
		return playerGui():GetGuiObjectsAtPosition(math.floor(point.X), math.floor(point.Y))
	end)
	if not ok or type(objects) ~= "table" then
		return false
	end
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
	-- Lobby retains its free-cursor menu behavior.  Playing is handled by
	-- InputChanged below; polling absolute coordinates there
	-- would fight the locked pointer and could apply a delta twice.
	local state = Workspace:GetAttribute("TunnelRatsGameState")
	if state ~= "Lobby" then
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

-- Mouse.Move is only needed while the native cursor is free in Lobby.
pcall(function()
	local mouse = player:GetMouse()
	mouse.Move:Connect(function()
		updateMouseLook()
	end)
end)

UserInputService.InputChanged:Connect(function(input: InputObject)
	if input.UserInputType == Enum.UserInputType.MouseMovement then
		if Workspace:GetAttribute("TunnelRatsGameState") ~= "Playing" or blockingGameplayInput() then
			return
		end
		-- LockCenter is what makes this delta reliable in Studio.  InputChanged
		-- supplies the attempted mouse movement directly; do not also read
		-- GetMouseLocation here, which would double-count the same motion.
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
	end
end)

local function updateCamera(_deltaTime: number)
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local head = character and character:FindFirstChild("Head") :: BasePart?
	local camera = Workspace.CurrentCamera
	if not root or not camera then
		return
	end
	if character and os.clock() - lastHeadHideCheck >= 0.25 then
		lastHeadHideCheck = os.clock()
		setFirstPersonHeadHidden(character, true)
	end
	camera.CameraType = Enum.CameraType.Scriptable
	camera.FieldOfView = settings.FieldOfView
	if os.clock() < scareCameraUntil and scareCameraAnchor and scareCameraTarget
		and scareCameraAnchor.Parent and scareCameraTarget.Parent then
		local scareFrame = CFrame.lookAt(scareCameraAnchor.Position, scareCameraTarget.Position)
		camera.CFrame = scareFrame
		camera.Focus = scareFrame
		return
	end
	local lookRotation = CFrame.Angles(pitch, yaw, 0)
	-- The camera and the server-driven Neck use the same yaw/pitch.  Keep the
	-- eye at the head instead of pushing it through the face along LookVector;
	-- the local head/hair hiding prevents the near plane from showing the avatar.
	local desiredEye: Vector3
	if head then
		local eyeHeight = crawling and 0.1 or crouching and 0.2 or 0.25
		desiredEye = head.Position + Vector3.new(0, eyeHeight, 0)
	else
		local eyeHeight = crawling and 0.65 or crouching and 1.15 or 1.65
		desiredEye = root.Position + Vector3.new(0, eyeHeight, 0)
	end
	cameraEye = desiredEye
	local shake = os.clock() < scareUntil and settings.CameraShake * 0.06 or 0
	local shakeRotation = CFrame.Angles(
		math.sin(os.clock() * 47) * shake,
		math.cos(os.clock() * 61) * shake,
		0
	)
	-- Multiply the eye translation by the yaw/pitch rotation directly.  This
	-- keeps the center reticle aligned with the actual camera forward vector.
	camera.CFrame = CFrame.new(cameraEye) * lookRotation * shakeRotation
	camera.Focus = camera.CFrame
	-- Body yaw is applied by Server.lua from the validated movement intent.
	-- A LocalScript must never rewrite HumanoidRootPart: doing so would bypass
	-- server collision and let a client teleport or rotate through geometry.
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
	local crosshair = ensureCenterReticle()
	if crosshair then
		-- The dot marks the FPS aim direction even when the player has put
		-- the pistol away; it is not a weapon-ammo indicator.
		crosshair.Visible = settings.Crosshair
			and Workspace:GetAttribute("TunnelRatsGameState") == "Playing"
			and not blockingGameplayInput()
		local hit = os.clock() < hitConfirmedUntil
		crosshair.BackgroundColor3 = hit and Color3.fromRGB(255, 82, 62) or Color3.fromRGB(216, 198, 152)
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
	if not markOpen and input.KeyCode == Enum.KeyCode.One then
		equipTool("Pistol")
		return
	elseif not markOpen and input.KeyCode == Enum.KeyCode.Two then
		equipTool("Flashlight")
		return
	end
	if input.KeyCode == Enum.KeyCode.C then
		toggleCrawl()
	elseif input.KeyCode == Enum.KeyCode.LeftControl then
		setCrouching(true)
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
	elseif markOpen and input.KeyCode.Value >= Enum.KeyCode.One.Value and input.KeyCode.Value <= Enum.KeyCode.Four.Value then
		local index = input.KeyCode.Value - Enum.KeyCode.One.Value + 1
		local markTypes = { "Arrow", "Cross", "Skull", "Safe" }
		requestWallMark(markTypes[index])
	elseif input.UserInputType == Enum.UserInputType.MouseButton1 then
		tryShoot()
	end
end)

UserInputService.InputEnded:Connect(function(input: InputObject)
	if input.UserInputType == Enum.UserInputType.Touch then
		touchLookActive = false
		lastTouchPosition = nil
	end
	if input.KeyCode == Enum.KeyCode.LeftControl then
		setCrouching(false)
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
			startMatchAudio()
			clearTransientVisuals()
			crawlIntent = false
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
	-- custom first-person camera or the locked FPS pointer.
	setMouseMode()
	updateMouseLook()
	updateCamera(deltaTime)
end, Enum.RenderPriority.Last.Value)

RunService.Heartbeat:Connect(function(deltaTime: number)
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
ensureCenterReticle()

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
setMouseMode()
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

-- Wire the authored mark buttons without replacing their original layout.
local interface = playerGui():WaitForChild("HorrorHUD", 5)
if interface then
	for _, descendant in ipairs(interface:GetDescendants()) do
		if descendant:IsA("TextButton") and descendant.Name:match("^Mark_") then
			local markType = descendant:GetAttribute("MarkType") or "Arrow"
			descendant.MouseButton1Click:Connect(function()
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
