--!strict
-- Server authoritative settings, persistence, lobby, character and runtime state.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local DataStoreService = game:GetService("DataStoreService")
local RunService = game:GetService("RunService")
local BadgeService = game:GetService("BadgeService")
local StarterGui = game:GetService("StarterGui")
local StarterPlayer = game:GetService("StarterPlayer")
local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")

local Shared = require(ReplicatedStorage:WaitForChild("TunnelRatsShared"))
local Character = require(ReplicatedStorage:WaitForChild("TunnelRatsCharacter"))
local configOk, configModule = pcall(function()
	return require(ReplicatedStorage:WaitForChild("GameConfig"))
end)
local GameConfig: any = configOk and type(configModule) == "table" and configModule or {}

local function configNumber(group: string, key: string, fallback: number): number
	local values = type(GameConfig) == "table" and GameConfig[group]
	local value = type(values) == "table" and tonumber(values[key])
	return value ~= nil and value or fallback
end

local function ensureChild(parent: Instance, name: string, className: string): Instance
	local existing = parent:FindFirstChild(name)
	if existing and existing:IsA(className) then
		return existing
	end
	if existing then
		local suffix = 2
		while parent:FindFirstChild(name .. "_" .. suffix) do
			suffix += 1
		end
		name = name .. "_" .. suffix
	end
	local created = Instance.new(className)
	created.Name = name
	created.Parent = parent
	return created
end

if Workspace:GetAttribute("TunnelRatsGameState") == nil then
	Workspace:SetAttribute("TunnelRatsGameState", "Lobby")
end

-- LeftShift is sprint in this game, so do not enable Roblox's legacy Shift
-- lock toggle.  The client uses UserInputService.MouseBehavior.LockCenter
-- directly during Playing; that explicit mode is independent of Shift-lock.
pcall(function()
	StarterPlayer.EnableMouseLockOption = false
end)
local function configureMouse(player: Player)
	-- Shift-lock is disabled so it cannot re-enable the native cursor while a
	-- menu is closed.  The client owns the per-area CameraMode and zoom values.
	player.DevEnableMouseLock = false
end

local remotes = ensureChild(ReplicatedStorage, "Remotes", "Folder")
local settingsGet = ensureChild(remotes, "TunnelRatsSettingsGet", "RemoteFunction") :: RemoteFunction
local settingsSave = ensureChild(remotes, "TunnelRatsSettingsSave", "RemoteEvent") :: RemoteEvent
local settingsChanged = ensureChild(remotes, "TunnelRatsSettingsChanged", "RemoteEvent") :: RemoteEvent
local roleRequest = ensureChild(remotes, "TunnelRatsRoleRequest", "RemoteEvent") :: RemoteEvent
local readyRequest = ensureChild(remotes, "TunnelRatsReadyRequest", "RemoteEvent") :: RemoteEvent
local modeRequest = ensureChild(remotes, "TunnelRatsModeRequest", "RemoteEvent") :: RemoteEvent
local returnRequest = ensureChild(remotes, "TunnelRatsReturnRequest", "RemoteEvent") :: RemoteEvent
local lobbyUpdated = ensureChild(remotes, "TunnelRatsLobbyUpdated", "RemoteEvent") :: RemoteEvent
local lobbyGet = ensureChild(remotes, "TunnelRatsLobbyGet", "RemoteFunction") :: RemoteFunction
local gameEvent = ensureChild(remotes, "TunnelRatsGameEvent", "RemoteEvent") :: RemoteEvent
local shoot = ensureChild(remotes, "TunnelRatsShoot", "RemoteEvent") :: RemoteEvent
local equipRequest = ensureChild(remotes, "TunnelRatsEquip", "RemoteEvent") :: RemoteEvent
local unequipRequest = ensureChild(remotes, "TunnelRatsUnequip", "RemoteEvent") :: RemoteEvent
local badgeRequest = ensureChild(remotes, "TunnelRatsBadgeRequest", "RemoteEvent") :: RemoteEvent
local healRequest = ensureChild(remotes, "TunnelRatsHealRequest", "RemoteEvent") :: RemoteEvent
-- These names are part of the supplied template's public remote contract.
local crouchState = ensureChild(remotes, "CrouchState", "RemoteEvent") :: RemoteEvent
local toggleFlashlight = ensureChild(remotes, "ToggleFlashlight", "RemoteEvent") :: RemoteEvent
local placeWallMark = ensureChild(remotes, "PlaceWallMark", "RemoteEvent") :: RemoteEvent
local oxygenUpdate = ensureChild(remotes, "OxygenUpdate", "RemoteEvent") :: RemoteEvent
local requestTeamInventory = ensureChild(remotes, "RequestTeamInventory", "RemoteFunction") :: RemoteFunction

local dataStore: DataStore?
do
	local ok, store = pcall(function()
		return DataStoreService:GetDataStore("TunnelRatsSettingsV1")
	end)
	if ok then
		dataStore = store
	else
		warn("[TunnelRats] DataStore unavailable; settings will last for this server session")
	end
end

local endingStore: DataStore? = nil
do
	local ok, store = pcall(function()
		return DataStoreService:GetDataStore("TunnelRatsEndingsV1")
	end)
	if ok then
		endingStore = store
	else
		warn("[TunnelRats] Ending DataStore unavailable; unlocked endings last for this server session")
	end
end

local settingsCache: { [number]: any } = {}
local savedCache: { [number]: boolean } = {}
local revisions: { [number]: number } = {}
local endingsLoaded: { [number]: boolean } = {}
local roles = { Rifleman = true, Medic = true, RadioOperator = true, Demolitions = true }
local refreshWorldLobby: (() -> ())? = nil

local function currentSettings(player: Player): (any, boolean)
	local cached = settingsCache[player.UserId]
	if cached ~= nil then
		return cached, savedCache[player.UserId] == true
	end
	return Shared.SanitizeSettings(nil, Shared.DEFAULTS), false
end

local function loadSettings(player: Player): (any, boolean)
	if settingsCache[player.UserId] ~= nil then
		return settingsCache[player.UserId], savedCache[player.UserId] == true
	end
	local stored: any = nil
	local hasSaved = false
	if dataStore ~= nil then
		local ok, result = pcall(function()
			return dataStore:GetAsync(player.UserId)
		end)
		if ok and type(result) == "table" then
			stored = result
			hasSaved = true
		end
	end
	local clean = Shared.SanitizeSettings(stored, Shared.DEFAULTS)
	settingsCache[player.UserId] = clean
	savedCache[player.UserId] = hasSaved
	revisions[player.UserId] = 0
	player:SetAttribute("TunnelRatsLanguage", clean.Language)
	player:SetAttribute("TunnelRatsSettingsSaved", hasSaved)
	return clean, hasSaved
end

local function notifySettings(player: Player, settings: any, hasSaved: boolean)
	settingsChanged:FireClient(player, settings, hasSaved)
end

local function persistSettings(player: Player, settings: any)
	if dataStore == nil then
		return
	end
	local userId = player.UserId
	local revision = (revisions[userId] or 0) + 1
	revisions[userId] = revision
	task.spawn(function()
		local ok = pcall(function()
			dataStore:UpdateAsync(userId, function(oldValue)
				if revisions[userId] ~= revision then
					return oldValue
				end
				return settings
			end)
		end)
		if not ok then
			warn("[TunnelRats] Could not save settings for user " .. userId)
		end
	end)
end

settingsGet.OnServerInvoke = function(player: Player): (any, boolean)
	return loadSettings(player)
end

settingsSave.OnServerEvent:Connect(function(player: Player, incoming: any)
	if type(incoming) ~= "table" then
		return
	end
	local old, hasSaved = currentSettings(player)
	if settingsCache[player.UserId] == nil then
		old, hasSaved = loadSettings(player)
	end
	local clean = Shared.SanitizeSettings(incoming, old)
	settingsCache[player.UserId] = clean
	savedCache[player.UserId] = true
	player:SetAttribute("TunnelRatsLanguage", clean.Language)
	player:SetAttribute("TunnelRatsSettingsSaved", true)
	notifySettings(player, clean, true)
	persistSettings(player, clean)
	if refreshWorldLobby then
		refreshWorldLobby()
	end
end)

local unlockedEndings: { [number]: { [number]: boolean } } = {}
local lastRecordedEnding = 0
local lastEndingPlayer = 0
local badgeRequests: { [number]: boolean } = {}

local function unlockedCount(userId: number): number
	local count = 0
	for _endingId, _unlocked in pairs(unlockedEndings[userId] or {}) do
		count += 1
	end
	return count
end

local function cleanUnlocked(value: any): { [number]: boolean }
	local result: { [number]: boolean } = {}
	if type(value) ~= "table" then
		return result
	end
	for endingId = 1, 5 do
		if value[endingId] == true or value[tostring(endingId)] == true then
			result[endingId] = true
		end
	end
	return result
end

local function loadUnlockedEndings(player: Player)
	local userId = player.UserId
	local existing = unlockedEndings[userId] or {}
	-- Publish the table before yielding so an ending earned while GetAsync is
	-- in flight is merged into this same table rather than overwritten later.
	unlockedEndings[userId] = existing
	if endingStore ~= nil and endingsLoaded[userId] ~= true then
		local ok, stored = pcall(function()
			return endingStore:GetAsync(userId)
		end)
		if ok then
			for endingId, unlocked in pairs(cleanUnlocked(stored)) do
				if unlocked then
					existing[endingId] = true
				end
			end
			endingsLoaded[userId] = true
		else
			warn("[TunnelRats] Could not load unlocked endings for user " .. tostring(userId))
		end
	end
	unlockedEndings[userId] = existing
	player:SetAttribute("TunnelRatsUnlockedEndings", unlockedCount(userId))
end

local function persistUnlockedEndings(userId: number)
	if endingStore == nil then
		return
	end
	local snapshot = cleanUnlocked(unlockedEndings[userId])
	task.spawn(function()
		local ok = pcall(function()
			endingStore:UpdateAsync(userId, function(oldValue)
				local merged = cleanUnlocked(oldValue)
				for endingId, unlocked in pairs(snapshot) do
					if unlocked then
						merged[endingId] = true
					end
				end
				return merged
			end)
		end)
		if not ok then
			warn("[TunnelRats] Could not save unlocked endings for user " .. tostring(userId))
		end
	end)
end

-- Workspace is server-owned.  Localization of world signs and prompts must
-- happen here, never from the LocalScript in ClientUI.  The host player's
-- language is used for the shared world; each player's HUD remains independent.
local worldTextKeys: { [Instance]: string } = setmetatable({}, { __mode = "k" })
local worldPromptActionKeys: { [Instance]: string } = setmetatable({}, { __mode = "k" })
local worldPromptObjectKeys: { [Instance]: string } = setmetatable({}, { __mode = "k" })

local function localizeWorld(language: string)
	local function visit(instance: Instance)
		if instance:GetAttribute("TunnelRatsDynamic") ~= true then
			if instance:IsA("TextLabel") or instance:IsA("TextButton") then
				local textObject = instance :: TextLabel
				local key = worldTextKeys[instance]
					or instance:GetAttribute("TunnelRatsKey")
					or Shared.KeyForText(textObject.Text)
				if key then
					worldTextKeys[instance] = key
					instance:SetAttribute("TunnelRatsKey", key)
					local suffix = instance:GetAttribute("TunnelRatsSuffix") or ""
					textObject.Text = Shared.Translate(key, language) .. suffix
				end
			elseif instance:IsA("ProximityPrompt") then
				local prompt = instance :: ProximityPrompt
				local actionKey = worldPromptActionKeys[instance] or Shared.KeyForPrompt(prompt.ActionText)
				local objectKey = worldPromptObjectKeys[instance] or Shared.KeyForPrompt(prompt.ObjectText)
				if actionKey then
					worldPromptActionKeys[instance] = actionKey
					prompt.ActionText = Shared.TranslatePrompt(actionKey, language)
				end
				if objectKey then
					worldPromptObjectKeys[instance] = objectKey
					prompt.ObjectText = Shared.TranslatePrompt(objectKey, language)
				end
			end
		end
		for _, child in ipairs(instance:GetChildren()) do
			visit(child)
		end
	end
	for _, name in ipairs({ "Map_Lobby", "Map_Surface", "Map_Tunnels", "Map_Underwater", "Map_Extraction", "Traps", "ScareTriggers" }) do
		local root = Workspace:FindFirstChild(name)
		if root then
			visit(root)
		end
	end
end

local function lobbySnapshot(): { any }
	local result: { any } = {}
	for _, player in ipairs(Players:GetPlayers()) do
		local endingIds: { number } = {}
		for endingId, unlocked in pairs(unlockedEndings[player.UserId] or {}) do
			if unlocked then
				table.insert(endingIds, endingId)
			end
		end
		table.sort(endingIds)
		table.insert(result, {
			UserId = player.UserId,
			Name = player.Name,
			Ready = player:GetAttribute("TunnelRatsReady") == true,
			Role = player:GetAttribute("TunnelRatsRole") or "Rifleman",
			Mode = player:GetAttribute("TunnelRatsGameMode") or "Friends",
			UnlockedEndings = unlockedCount(player.UserId),
			UnlockedEndingIds = endingIds,
		})
	end
	return result
end

refreshWorldLobby = function()
	local players = Players:GetPlayers()
	table.sort(players, function(a: Player, b: Player)
		return a.UserId < b.UserId
	end)
	local host = players[1]
	local language = "en"
	if host then
		local cached = settingsCache[host.UserId]
		local candidate = type(cached) == "table" and cached.Language or host:GetAttribute("TunnelRatsLanguage")
		if Shared.IsLanguage(candidate) then
			language = candidate
		end
	elseif Shared.IsLanguage(Workspace:GetAttribute("TunnelRatsWorldLanguage")) then
		language = Workspace:GetAttribute("TunnelRatsWorldLanguage")
	end
	if Workspace:GetAttribute("TunnelRatsWorldLanguage") ~= language then
		Workspace:SetAttribute("TunnelRatsWorldLanguage", language)
	end
	local localized, localizationError = pcall(localizeWorld, language)
	if not localized then
		warn("[TunnelRats] World localization failed: " .. tostring(localizationError))
	end

	local snapshot = lobbySnapshot()
	local hostEntry: any = nil
	if host then
		for _, entry in ipairs(snapshot) do
			if entry.UserId == host.UserId then
				hostEntry = entry
				break
			end
		end
	end
	local unlockedIds: { [number]: boolean } = {}
	if hostEntry and type(hostEntry.UnlockedEndingIds) == "table" then
		for _, endingId in ipairs(hostEntry.UnlockedEndingIds) do
			if type(endingId) == "number" and endingId >= 1 and endingId <= 5 then
				unlockedIds[endingId] = true
			end
		end
	end
	local unlockedCount = tonumber(hostEntry and hostEntry.UnlockedEndings) or 0
	local lobby = Workspace:FindFirstChild("Map_Lobby")
	local board = lobby and lobby:FindFirstChild("EndingsBoard", true)
	if board then
		board:SetAttribute("Unlocked", unlockedCount)
		board:SetAttribute("Total", 5)
		local counter = board:FindFirstChild("Counter", true)
		if counter and counter:IsA("TextLabel") then
			counter:SetAttribute("TunnelRatsDynamic", true)
			counter.Text = (Shared.Translate("endingsProgress", language):gsub("%d+/5", tostring(unlockedCount) .. "/5", 1))
		end
		for endingId = 1, 5 do
			local endingLabel = board:FindFirstChild("Ending_" .. endingId, true)
			if endingLabel and endingLabel:IsA("TextLabel") then
				endingLabel:SetAttribute("TunnelRatsDynamic", true)
				if unlockedIds[endingId] then
					local titleKey = endingId == 1 and "extraction" or "ending" .. endingId .. "Title"
					endingLabel.Text = tostring(endingId) .. ". " .. Shared.Translate(titleKey, language)
				else
					endingLabel.Text = tostring(endingId) .. ". ? ? ?"
				end
			end
		end
	end
end

local function broadcastLobby()
	local snapshot = lobbySnapshot()
	lobbyUpdated:FireAllClients(snapshot)
	gameEvent:FireAllClients("LobbyUpdated", snapshot)
	if refreshWorldLobby then
		refreshWorldLobby()
	end
end

local function recordEndingProgress()
	local endingId = tonumber(Workspace:GetAttribute("TunnelRatsLastEnding")) or 0
	local userId = tonumber(Workspace:GetAttribute("TunnelRatsLastEndingPlayer")) or 0
	if endingId < 1 or endingId > 5 or userId == 0 then
		return
	end
	if lastRecordedEnding == endingId and lastEndingPlayer == userId then
		return
	end
	lastRecordedEnding = endingId
	lastEndingPlayer = userId
	local unlocked = unlockedEndings[userId] or {}
	unlockedEndings[userId] = unlocked
	if not unlocked[endingId] then
		unlocked[endingId] = true
		persistUnlockedEndings(userId)
	end
	local player = Players:GetPlayerByUserId(userId)
	if player then
		player:SetAttribute("TunnelRatsUnlockedEndings", unlockedCount(userId))
		broadcastLobby()
	end
end

badgeRequest.OnServerEvent:Connect(function(player: Player, endingId: any)
	if Workspace:GetAttribute("TunnelRatsGameState") ~= "Ending"
		or Workspace:GetAttribute("TunnelRatsLastEndingPlayer") ~= player.UserId
		or Workspace:GetAttribute("TunnelRatsLastEnding") ~= endingId
		or type(endingId) ~= "number" or badgeRequests[player.UserId] == true then
		return
	end
	badgeRequests[player.UserId] = true
	local endingGui = StarterGui:FindFirstChild("EndingScreenUI")
	local endingsData = endingGui and endingGui:FindFirstChild("EndingsData")
	local config = endingsData and endingsData:FindFirstChild("Ending_" .. tostring(endingId))
	local badgeId = tonumber(config and config:GetAttribute("BadgeId")) or 0
	local awarded = false
	if badgeId > 0 then
		awarded = pcall(function()
			BadgeService:AwardBadge(player.UserId, badgeId)
		end)
	end
	gameEvent:FireClient(player, "BadgeResult", endingId, awarded, badgeId)
end)

lobbyGet.OnServerInvoke = function()
	return lobbySnapshot()
end

local function rootOf(player: Player): BasePart?
	local character = player.Character
	return character and (character:FindFirstChild("HumanoidRootPart") :: BasePart?) or nil
end

local function humanoidOf(player: Player): Humanoid?
	local character = player.Character
	return character and character:FindFirstChildOfClass("Humanoid") or nil
end

local function findTool(player: Player, name: string): Tool?
	local character = player.Character
	if character then
		local equipped = character:FindFirstChild(name)
		if equipped and equipped:IsA("Tool") then
			return equipped
		end
	end
	local backpack = player:FindFirstChildOfClass("Backpack")
	local tool = backpack and backpack:FindFirstChild(name)
	if tool and tool:IsA("Tool") then
		return tool
	end
	return nil
end

local EQUIPPABLE_TOOLS = { Pistol = true, Flashlight = true, ChalkMarker = true, OldPaperMap = true }
-- A manual unequip lasts for the current attempt.  Gear refreshes and respawns
-- must not silently turn the item back on; a new match starts with a fresh loadout.
local manuallyUnequipped: { [number]: { [string]: boolean } } = {}
local function markUnequipped(player: Player, name: string)
	local flags = manuallyUnequipped[player.UserId]
	if not flags then
		flags = {}
		manuallyUnequipped[player.UserId] = flags
	end
	flags[name] = true
end
local function clearUnequipped(player: Player, name: string)
	local flags = manuallyUnequipped[player.UserId]
	if flags then
		flags[name] = nil
	end
end
local stateFor: (Player) -> any
local updateFlashlightTool: (Player) -> ()
local stopFlashlight: (Player) -> ()
local watchPlayerTools: (Player) -> ()
local selectedTools: { [number]: Tool? } = {}
local reconcilingTools: { [number]: boolean } = {}

local function prepareTool(tool: Tool): boolean
	-- Roblox's default equip path welds a direct Handle to the right hand.
	-- Keep that contract: without it a cloned tool can remain at its authored
	-- world position and appear to vanish as soon as it is equipped.
	tool.RequiresHandle = true
	tool.CanBeDropped = false
	local handle = tool:FindFirstChild("Handle")
	if handle and not handle:IsA("BasePart") then
		handle = nil
	end
	if not handle then
		-- The supplied assets already have a Handle.  This fallback keeps a
		-- malformed clone from silently becoming an unequippable tool.
		handle = Instance.new("Part")
		handle.Name = "Handle"
		handle.Size = Vector3.new(0.5, 0.5, 0.5)
		handle.Parent = tool
	end
	tool.PrimaryPart = handle

	-- A held tool is a view model, not a physics obstacle.  In particular, the
	-- authored Pistol/Flashlight/Map Handles were collidable even though their
	-- decorative parts were not; that could push the avatar or knock the tool
	-- out of its grip.  Make the whole held model non-colliding and massless.
	for _, descendant in ipairs(tool:GetDescendants()) do
		if descendant:IsA("BasePart") then
			descendant.Anchored = false
			descendant.CanCollide = false
			descendant.CanTouch = false
			descendant.CanQuery = false
			descendant.Massless = true
		end
	end

	-- weldModel in the original builder already welds these assets.  Also
	-- repair older/malformed clones instead of assuming that every part is
	-- connected to the Handle.  Do not duplicate an existing handle joint.
	local connected: { [BasePart]: boolean } = { [handle] = true }
	-- Follow existing joints through the whole tool, not just direct Handle
	-- welds.  This avoids adding a second constraint to an indirectly welded
	-- decorative part, which could fight the authored transform.
	local changed = true
	while changed do
		changed = false
		for _, descendant in ipairs(tool:GetDescendants()) do
			if descendant:IsA("WeldConstraint") or descendant:IsA("Motor6D") then
				local first = descendant.Part0
				local second = descendant.Part1
				if first and second and first:IsA("BasePart") and second:IsA("BasePart") then
					if connected[first] and not connected[second] then
						connected[second] = true
						changed = true
					elseif connected[second] and not connected[first] then
						connected[first] = true
						changed = true
					end
				end
			end
		end
	end
	for _, descendant in ipairs(tool:GetDescendants()) do
		if descendant:IsA("BasePart") and descendant ~= handle and not connected[descendant] then
			local weld = Instance.new("WeldConstraint")
			weld.Name = "TunnelRatsWeld_" .. descendant.Name
			weld.Part0 = handle
			weld.Part1 = descendant
			weld.Parent = handle
			connected[descendant] = true
		end
	end
	return true
end

local function equipTool(player: Player, name: string, userInitiated: boolean?): boolean
	if not EQUIPPABLE_TOOLS[name] then
		return false
	end
	local character = player.Character
	local backpack = player:FindFirstChildOfClass("Backpack")
	local tool = findTool(player, name)
	if character == nil or tool == nil then
		return false
	end
	if not prepareTool(tool) then
		return false
	end
	watchPlayerTools(player)
	selectedTools[player.UserId] = tool
	local wasEquipped = character:FindFirstChild(name) == tool
	local flashlightUnequipped = false
	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Tool") and child ~= tool and backpack then
			flashlightUnequipped = flashlightUnequipped or child.Name == "Flashlight"
			child.Parent = backpack
		end
	end
	if flashlightUnequipped then
		stopFlashlight(player)
	end
	if wasEquipped then
		-- Even an already-equipped tool must not leave a second tool in the
		-- character when Roblox equipped it outside our remote request.
		if userInitiated == true then
			clearUnequipped(player, name)
		end
		return true
	end
	tool.Parent = character
	if userInitiated == true then
		-- Only the explicitly equipped tool leaves the manual-unequip list.
		clearUnequipped(player, name)
	end
	gameEvent:FireClient(player, "ToolEquipped", name)
	return true
end

stopFlashlight = function(player: Player)
	local state = stateFor(player)
	state.FlashlightOn = false
	updateFlashlightTool(player)
	gameEvent:FireClient(player, "FlashlightChanged", false, state.Battery)
end

local function unequipTool(player: Player, name: string): boolean
	local character = player.Character
	local backpack = player:FindFirstChildOfClass("Backpack")
	if character == nil or backpack == nil then
		return false
	end
	local tool = character:FindFirstChild(name)
	if not tool or not tool:IsA("Tool") then
		return false
	end
	watchPlayerTools(player)
	if selectedTools[player.UserId] == tool then
		selectedTools[player.UserId] = nil
	end
	tool.Parent = backpack
	if name == "Flashlight" then
		stopFlashlight(player)
	end
	markUnequipped(player, name)
	return true
end

local function unequipTools(player: Player)
	local character = player.Character
	local backpack = player:FindFirstChildOfClass("Backpack")
	if character == nil or backpack == nil then
		return
	end
	watchPlayerTools(player)
	selectedTools[player.UserId] = nil
	local hadFlashlight = false
	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Tool") then
			hadFlashlight = hadFlashlight or child.Name == "Flashlight"
			markUnequipped(player, child.Name)
			child.Parent = backpack
		end
	end
	if hadFlashlight then
		stopFlashlight(player)
	end
	-- Q also means "stay unarmed" when nothing is currently equipped.
	for name in pairs(EQUIPPABLE_TOOLS) do
		markUnequipped(player, name)
	end
end

local function enforceSingleEquippedTool(player: Player, preferred: Tool?)
	local character = player.Character
	local backpack = player:FindFirstChildOfClass("Backpack")
	if character == nil or backpack == nil then
		return
	end
	local equipped: { Tool } = {}
	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Tool") then
			table.insert(equipped, child)
		end
	end
	if #equipped == 0 then
		selectedTools[player.UserId] = nil
		return
	elseif #equipped == 1 then
		selectedTools[player.UserId] = equipped[1]
		return
	end
	local keep = preferred or selectedTools[player.UserId]
	local found = false
	for _, tool in ipairs(equipped) do
		found = found or tool == keep
	end
	if not found then
		-- This fallback is only for a multi-tool state that predates the
		-- parent-change watcher.  Normal equips supply the selected tool.
		keep = equipped[#equipped]
	end
	selectedTools[player.UserId] = keep
	reconcilingTools[player.UserId] = true
	local hadFlashlight = false
	for _, oldTool in ipairs(equipped) do
		if oldTool ~= keep then
			hadFlashlight = hadFlashlight or oldTool.Name == "Flashlight"
			oldTool.Parent = backpack
		end
	end
	reconcilingTools[player.UserId] = nil
	if hadFlashlight then
		stopFlashlight(player)
	end
end

local watchedTools: { [Tool]: boolean } = setmetatable({}, { __mode = "k" })
local function watchTool(player: Player, tool: Tool)
	if watchedTools[tool] then
		return
	end
	watchedTools[tool] = true
	-- Tool.Equipped/Unequipped only fire in LocalScripts.  AncestryChanged is
	-- available to this server Script and observes native backpack equips too.
	if not tool.AncestryChanged or not tool.AncestryChanged.Connect then
		return
	end
	tool.AncestryChanged:Connect(function(_, newParent)
		local backpack = player:FindFirstChildOfClass("Backpack")
		if newParent == player.Character and tool.Parent == player.Character then
			selectedTools[player.UserId] = tool
			if not reconcilingTools[player.UserId] then
				task.spawn(function()
					if tool.Parent == player.Character then
						enforceSingleEquippedTool(player, tool)
					end
				end)
			end
		elseif newParent == backpack and tool.Parent == backpack then
			if not reconcilingTools[player.UserId] and selectedTools[player.UserId] == tool then
				selectedTools[player.UserId] = nil
			end
			if not reconcilingTools[player.UserId] and tool.Name == "Flashlight"
				and stateFor(player).FlashlightOn then
				stopFlashlight(player)
			end
		end
	end)
end

watchPlayerTools = function(player: Player)
	local character = player.Character
	local backpack = player:FindFirstChildOfClass("Backpack")
	for _, container in ipairs({ character, backpack }) do
		if container then
			for _, child in ipairs(container:GetChildren()) do
				if child:IsA("Tool") then
					watchTool(player, child)
				end
			end
		end
	end
end

local function removeTool(player: Player, name: string)
	for _, container in ipairs({ player.Character, player:FindFirstChildOfClass("Backpack") }) do
		if container then
			local tool = container:FindFirstChild(name)
			if tool then
				tool:Destroy()
			end
		end
	end
end

local function newRuntimeState(): any
	return {
		Crawling = false,
		Crouching = false,
		Sprinting = false,
		Stamina = configNumber("Movement", "StaminaMax", 100),
		Oxygen = configNumber("Oxygen", "Max", 100),
		Battery = configNumber("Flashlight", "MaxBattery", 100),
		FlashlightOn = false,
		DrownDamage = 0,
		LastOxygenPush = 0,
	}
end

local runtimeState: { [number]: any } = {}
local movementInput: { [number]: any } = {}
local wallMarks: { [number]: { BasePart } } = {}
local lastMarkTime: { [number]: number } = {}

local function clearWallMarks()
	for userId, marks in pairs(wallMarks) do
		for _, mark in ipairs(marks) do
			if mark.Parent then
				mark:Destroy()
			end
		end
		wallMarks[userId] = nil
	end
	lastMarkTime = {}
end

stateFor = function(player: Player): any
	local state = runtimeState[player.UserId]
	if state == nil then
		state = newRuntimeState()
		runtimeState[player.UserId] = state
	end
	return state
end

local function setAttribute(instance: Instance, name: string, value: any)
	if instance:GetAttribute(name) ~= value then
		instance:SetAttribute(name, value)
	end
end

local function syncPlayerQuestAttributes(player: Player)
	for _, key in ipairs({ "Intel_Documents", "Documents", "HasC4", "C4Planted", "ExtractionCalled", "HatchOpen", "HasOldMap", "RitualNote_1", "RitualNote_2", "RitualNote_3" }) do
		player:SetAttribute(key, Workspace:GetAttribute("TunnelRatsTeam_" .. key))
	end
	player:SetAttribute("RitualNotes", tonumber(Workspace:GetAttribute("TunnelRatsTeam_RitualNotes")) or 0)
end

local function resetPlayerAfterDeath(player: Player, character: Model)
	if player.Character ~= nil and player.Character ~= character then
		return
	end
	local state = stateFor(player)
	state.Crawling = false
	state.Crouching = false
	state.Sprinting = false
	state.Stamina = 100
	state.Oxygen = 100
	state.DrownDamage = 0
	state.FlashlightOn = false
	state.LastOxygenPush = 0
	movementInput[player.UserId] = {}
	for _, attribute in ipairs({ "TunnelRatsCrawling", "TunnelRatsCrouching", "TunnelRatsForcedCrawl", "TunnelRatsSprinting", "TunnelRatsUnderwater", "TunnelRatsAirPocket", "TunnelRatsFlashlightOn" }) do
		player:SetAttribute(attribute, false)
	end
	player:SetAttribute("TunnelRatsMoveState", "Stand")
	player:SetAttribute("TunnelRatsStamina", 100)
	player:SetAttribute("TunnelRatsOxygen", 100)
	syncPlayerQuestAttributes(player)
	Character.Reset(character)
end

updateFlashlightTool = function(player: Player)
	local state = stateFor(player)
	local tool = findTool(player, "Flashlight")
	if tool then
		tool:SetAttribute("Battery", state.Battery)
		tool:SetAttribute("IsOn", state.FlashlightOn and state.Battery > 0)
		for _, descendant in ipairs(tool:GetDescendants()) do
			if descendant:IsA("Light") then
				descendant.Enabled = state.FlashlightOn and state.Battery > 0
			end
		end
	end
	setAttribute(player, "TunnelRatsBattery", state.Battery)
	setAttribute(player, "TunnelRatsFlashlightOn", state.FlashlightOn and state.Battery > 0)
end

local function giveGear(player: Player, autoEquipPistol: boolean?)
	local character = player.Character
	local backpack = player:FindFirstChildOfClass("Backpack")
	if character == nil or backpack == nil then
		return
	end
	local assets = ReplicatedStorage:FindFirstChild("Assets")
	local tools = assets and assets:FindFirstChild("Tools")
	if tools == nil then
		return
	end
	local state = stateFor(player)
	if player:GetAttribute("HasOldMap") ~= true then
		removeTool(player, "OldPaperMap")
	end
	for _, template in ipairs(tools:GetChildren()) do
		if template:IsA("Tool") then
			-- The paper map is a quest pickup, not starter gear.
			if template.Name == "OldPaperMap" and player:GetAttribute("HasOldMap") ~= true then
				continue
			end
			local existing = findTool(player, template.Name)
				if existing then
					prepareTool(existing)
					if template.Name == "Pistol" then
						local savedAmmo = tonumber(player:GetAttribute("TunnelRatsAmmo")) or tonumber(existing:GetAttribute("Ammo")) or 7
						existing:SetAttribute("Ammo", savedAmmo)
						existing:SetAttribute("MaxAmmo", 7)
				elseif template.Name == "Flashlight" then
					existing:SetAttribute("Battery", state.Battery)
					existing:SetAttribute("MaxBattery", 100)
				end
				continue
			end
			local tool = template:Clone()
			tool.Name = template.Name
			tool:SetAttribute("TunnelRatsGear", template.Name)
			if not prepareTool(tool) then
				tool:Destroy()
				continue
			end
			if template.Name == "Pistol" then
				tool:SetAttribute("Ammo", tonumber(player:GetAttribute("TunnelRatsAmmo")) or 7)
				tool:SetAttribute("MaxAmmo", 7)
			elseif template.Name == "Flashlight" then
				tool:SetAttribute("Battery", state.Battery)
				tool:SetAttribute("MaxBattery", 100)
				tool:SetAttribute("IsOn", false)
			end
			if template.Name == "Flashlight" then
				local emitter = tool:FindFirstChild("LightEmitter")
				if emitter and not emitter:FindFirstChild("TunnelRatsFlashlight") then
					local light = Instance.new("SpotLight")
					light.Name = "TunnelRatsFlashlight"
					light.Enabled = false
					light.Brightness = 3
					light.Range = 35
					light.Angle = 45
					light.Face = Enum.NormalId.Back
					light.Parent = emitter
				end
			end
			tool.Parent = backpack
		end
	end
	watchPlayerTools(player)
	updateFlashlightTool(player)
	if autoEquipPistol == true and Workspace:GetAttribute("TunnelRatsGameState") == "Playing"
		and not (manuallyUnequipped[player.UserId] and manuallyUnequipped[player.UserId].Pistol)
		and not (character:FindFirstChild("Pistol") and character:FindFirstChild("Pistol"):IsA("Tool")) then
		equipTool(player, "Pistol")
	end
end

local function setRole(player: Player, role: string): boolean
	if not roles[role] then
		return false
	end
	player:SetAttribute("TunnelRatsRole", role)
	giveGear(player)
	broadcastLobby()
	return true
end

roleRequest.OnServerEvent:Connect(function(player: Player, role: any)
	if Workspace:GetAttribute("TunnelRatsGameState") ~= "Lobby" then
		return
	end
	if type(role) == "string" then
		setRole(player, role)
	end
end)

local startScheduled = false
local startGeneration = 0
local function clearLobbyCountdown()
	Workspace:SetAttribute("TunnelRatsLobbyCountdown", nil)
	gameEvent:FireAllClients("LobbyCountdown", 0)
end
local function cancelStartCountdown()
	startScheduled = false
	startGeneration += 1
	clearLobbyCountdown()
end
local function startGame()
	if startScheduled then
		return
	end
	if Workspace:GetAttribute("TunnelRatsGameState") ~= "Lobby" then
		return
	end
	startScheduled = true
	startGeneration += 1
	local scheduledGeneration = startGeneration
	local countdown = math.max(1, math.floor(tonumber(GameConfig.LobbyCountdown) or 5))
	local function publishCountdown(value: number)
		if scheduledGeneration ~= startGeneration or not startScheduled then
			return
		end
		Workspace:SetAttribute("TunnelRatsLobbyCountdown", value)
		gameEvent:FireAllClients("LobbyCountdown", value)
	end
	publishCountdown(countdown)
	for elapsed = 1, countdown - 1 do
		task.delay(elapsed, function()
			publishCountdown(countdown - elapsed)
		end)
	end
	task.delay(countdown, function()
		if scheduledGeneration ~= startGeneration or not startScheduled then
			return
		end
		local players = Players:GetPlayers()
		local startZone = Workspace:FindFirstChild("Map_Lobby")
			and Workspace:FindFirstChild("Map_Lobby"):FindFirstChild("StartZone")
		local minPlayers = startZone and tonumber(startZone:GetAttribute("MinPlayers")) or 1
		local maxPlayers = startZone and tonumber(startZone:GetAttribute("MaxPlayers")) or 4
		if #players < minPlayers or #players > maxPlayers then
			cancelStartCountdown()
			return
		end
		for _, player in ipairs(players) do
			if player:GetAttribute("TunnelRatsReady") ~= true then
				cancelStartCountdown()
				return
			end
		end
		if Workspace:GetAttribute("TunnelRatsGameState") ~= "Lobby" then
			cancelStartCountdown()
			return
		end
		startScheduled = false
		clearLobbyCountdown()
			for _, key in ipairs({ "Intel_Documents", "Documents", "HasC4", "C4Planted", "ExtractionCalled", "HatchOpen", "HasOldMap", "RitualNotes", "RitualNote_1", "RitualNote_2", "RitualNote_3" }) do
				Workspace:SetAttribute("TunnelRatsTeam_" .. key, nil)
			end
			for _, player in ipairs(players) do
				for _, key in ipairs({ "Intel_Documents", "Documents", "HasC4", "C4Planted", "ExtractionCalled", "HatchOpen", "HasOldMap" }) do
					player:SetAttribute(key, nil)
				end
				player:SetAttribute("RitualNotes", 0)
				for noteIndex = 1, 3 do
					player:SetAttribute("RitualNote_" .. noteIndex, nil)
				end
				removeTool(player, "OldPaperMap")
			end
			Workspace:SetAttribute("TunnelRatsLastEnding", nil)
			Workspace:SetAttribute("TunnelRatsLastEndingPlayer", nil)
			Workspace:SetAttribute("TunnelRatsLastSurvivors", nil)
			Workspace:SetAttribute("TunnelRatsLastElapsed", nil)
			Workspace:SetAttribute("TunnelRatsLastUnlocked", nil)
			lastRecordedEnding = 0
			lastEndingPlayer = 0
			badgeRequests = {}
			Workspace:SetAttribute("TunnelRatsGameState", "Playing")
			Workspace:SetAttribute("TunnelRatsMatchStartedAt", os.clock())
		for _, player in ipairs(players) do
			manuallyUnequipped[player.UserId] = nil
			runtimeState[player.UserId] = newRuntimeState()
			movementInput[player.UserId] = {}
			player:SetAttribute("TunnelRatsCrawling", false)
			player:SetAttribute("TunnelRatsCrouching", false)
			player:SetAttribute("TunnelRatsForcedCrawl", false)
			player:SetAttribute("TunnelRatsSprinting", false)
			player:SetAttribute("TunnelRatsStamina", 100)
			player:SetAttribute("TunnelRatsOxygen", 100)
			player:SetAttribute("TunnelRatsBattery", 100)
			player:SetAttribute("TunnelRatsAmmo", 7)
			player:SetAttribute("TunnelRatsFlashlightOn", false)
			player:SetAttribute("TunnelRatsWallMarks", 0)
			player:SetAttribute("TunnelRatsMoveState", "Stand")
			player:SetAttribute("TunnelRatsUnderwater", false)
			player:SetAttribute("TunnelRatsAirPocket", false)
			player:SetAttribute("BatteryBonus", 0)
			player:SetAttribute("AmmoBonus", 0)
		end
		clearWallMarks()
		Workspace:SetAttribute("TunnelRatsTotalMarks", 0)
		gameEvent:FireAllClients("Started")
		local ok, gameplay = pcall(function()
			return require(ServerStorage:WaitForChild("TunnelRatsGameplay"))
		end)
		if not ok or type(gameplay) ~= "table" or type(gameplay.Start) ~= "function" then
			Workspace:SetAttribute("TunnelRatsGameState", "Lobby")
			gameEvent:FireAllClients("ReturnedToLobby")
			warn("[TunnelRats] Gameplay module could not be loaded")
			return
		end
		local startedOk, startError = pcall(function()
			gameplay.Start({
				GameEvent = gameEvent,
				Shoot = shoot,
				HealRequest = healRequest,
				OnEnding = function(player: Player, endingId: number)
					Workspace:SetAttribute("TunnelRatsLastEnding", endingId)
					Workspace:SetAttribute("TunnelRatsLastEndingPlayer", player.UserId)
					recordEndingProgress()
				end,
			})
		end)
		if not startedOk then
			if type(gameplay.Reset) == "function" then
				pcall(gameplay.Reset)
			end
			Workspace:SetAttribute("TunnelRatsGameState", "Lobby")
			gameEvent:FireAllClients("ReturnedToLobby")
			warn("[TunnelRats] Gameplay start failed: " .. tostring(startError))
			return
		end
		-- Gameplay creates loot and secret-door prompts at match start.  Refresh
		-- the shared world text so those new prompts use the host's language.
		if refreshWorldLobby then
			refreshWorldLobby()
		end
		local surface = Workspace:FindFirstChild("Map_Surface")
		local spawns = surface and surface:FindFirstChild("SurfaceSpawns")
		for index, player in ipairs(players) do
			task.spawn(function()
				local character = player.Character or player:LoadCharacter()
				if character == nil then
					return
				end
				local spawn = spawns and spawns:FindFirstChild("SurfaceSpawn_" .. index)
					or spawns and spawns:FindFirstChild("SurfaceSpawn_1")
				if spawn and spawn:IsA("BasePart") then
					Character.PivotToSpawn(character, spawn)
				else
					local fallbackSurface = CFrame.new(18, 0, index * 4 - 6)
					Character.PivotToRoot(character, Character.GetRootCFrameAbove(character, fallbackSurface))
				end
				Character.TryDepenetrate(character)
				-- Initial match equip is explicit; routine gear refreshes must not
				-- undo a player's manual unequip.
				giveGear(player, true)
			end)
		end
	end)
end

local function maybeStart()
	local players = Players:GetPlayers()
	if #players == 0 then
		return
	end
	for _, player in ipairs(players) do
		if player:GetAttribute("TunnelRatsReady") ~= true then
			return
		end
	end
	startGame()
end

readyRequest.OnServerEvent:Connect(function(player: Player, ready: any)
	if type(ready) ~= "boolean" or Workspace:GetAttribute("TunnelRatsGameState") ~= "Lobby" then
		return
	end
	player:SetAttribute("TunnelRatsReady", ready)
	broadcastLobby()
	maybeStart()
end)

modeRequest.OnServerEvent:Connect(function(player: Player, mode: any)
	if Workspace:GetAttribute("TunnelRatsGameState") ~= "Lobby" then
		return
	end
	if mode ~= "Friends" and mode ~= "Public" then
		return
	end
	player:SetAttribute("TunnelRatsGameMode", mode)
	broadcastLobby()
end)

local function resetToLobby()
	startGeneration += 1
	startScheduled = false
	lastRecordedEnding = 0
	lastEndingPlayer = 0
	badgeRequests = {}
	clearLobbyCountdown()
	Workspace:SetAttribute("TunnelRatsGameState", "Lobby")
	local ok, gameplay = pcall(function()
		return require(ServerStorage:WaitForChild("TunnelRatsGameplay"))
	end)
	if ok and type(gameplay) == "table" and type(gameplay.Reset) == "function" then
		pcall(gameplay.Reset)
	end
	clearWallMarks()
	Workspace:SetAttribute("TunnelRatsTotalMarks", 0)
	for _, key in ipairs({ "Intel_Documents", "Documents", "HasC4", "C4Planted", "ExtractionCalled", "HatchOpen", "HasOldMap", "RitualNotes", "RitualNote_1", "RitualNote_2", "RitualNote_3" }) do
		Workspace:SetAttribute("TunnelRatsTeam_" .. key, nil)
	end
	local lobby = Workspace:FindFirstChild("Map_Lobby")
	local spawns = lobby and lobby:FindFirstChild("LobbySpawns")
	for index, player in ipairs(Players:GetPlayers()) do
		player:SetAttribute("TunnelRatsReady", false)
		for _, key in ipairs({ "Intel_Documents", "Documents", "HasC4", "C4Planted", "ExtractionCalled", "HatchOpen", "HasOldMap" }) do
			player:SetAttribute(key, nil)
		end
		for noteIndex = 1, 3 do
			player:SetAttribute("RitualNote_" .. noteIndex, nil)
		end
		player:SetAttribute("RitualNotes", 0)
		removeTool(player, "OldPaperMap")
		player:SetAttribute("AmmoBonus", 0)
		player:SetAttribute("BatteryBonus", 0)
		player:SetAttribute("TunnelRatsWallMarks", 0)
		player:SetAttribute("TunnelRatsAmmo", 7)
		player:SetAttribute("TunnelRatsCrawling", false)
		player:SetAttribute("TunnelRatsCrouching", false)
		player:SetAttribute("TunnelRatsForcedCrawl", false)
		player:SetAttribute("TunnelRatsSprinting", false)
		player:SetAttribute("TunnelRatsStamina", 100)
		player:SetAttribute("TunnelRatsOxygen", 100)
		player:SetAttribute("TunnelRatsBattery", 100)
		player:SetAttribute("TunnelRatsFlashlightOn", false)
		player:SetAttribute("TunnelRatsMoveState", "Stand")
		player:SetAttribute("TunnelRatsUnderwater", false)
		player:SetAttribute("TunnelRatsAirPocket", false)
		runtimeState[player.UserId] = newRuntimeState()
		movementInput[player.UserId] = {}
		local character = player.Character
		if character then
			unequipTools(player)
			Character.Reset(character)
		end
		local spawn = spawns and spawns:FindFirstChild("LobbySpawn_" .. index)
			or spawns and spawns:FindFirstChild("LobbySpawn_1")
		if spawn and character then
			Character.PivotToSpawn(character, spawn)
		end
		giveGear(player)
		updateFlashlightTool(player)
	end
	Workspace:SetAttribute("TunnelRatsLastEnding", nil)
	Workspace:SetAttribute("TunnelRatsLastEndingPlayer", nil)
	Workspace:SetAttribute("TunnelRatsLastSurvivors", nil)
	Workspace:SetAttribute("TunnelRatsLastElapsed", nil)
	Workspace:SetAttribute("TunnelRatsLastUnlocked", nil)
	gameEvent:FireAllClients("ReturnedToLobby")
	broadcastLobby()
end

returnRequest.OnServerEvent:Connect(function(_player: Player)
	if Workspace:GetAttribute("TunnelRatsGameState") ~= "Ending"
		or Workspace:GetAttribute("TunnelRatsLastEnding") == nil then
		return
	end
	resetToLobby()
end)

healRequest.OnServerEvent:Connect(function(player: Player)
	local ok, gameplay = pcall(function()
		return require(ServerStorage:WaitForChild("TunnelRatsGameplay"))
	end)
	if ok and type(gameplay) == "table" and type(gameplay.Heal) == "function" then
		gameplay.Heal(player)
	end
end)

-- Lobby prompts are connected before Gameplay.Start runs.  Gameplay skips
-- prompts already carrying this marker, avoiding duplicate handlers.
do
	local lobby = Workspace:FindFirstChild("Map_Lobby")
	local startZone = lobby and lobby:FindFirstChild("StartZone", true)
	local startPrompt = startZone and startZone:FindFirstChild("Prompt", true)
	if startPrompt and startPrompt:IsA("ProximityPrompt")
		and not startPrompt:GetAttribute("TunnelRatsInteractionConnected") then
		startPrompt:SetAttribute("TunnelRatsInteractionConnected", true)
		startPrompt.Triggered:Connect(function(_player: Player)
			if Workspace:GetAttribute("TunnelRatsGameState") == "Lobby" then
				startGame()
			end
		end)
	end
	for _, entry in ipairs({ { "ModeButton_Friends", "Friends" }, { "ModeButton_Public", "Public" } }) do
		local modeButton = lobby and lobby:FindFirstChild(entry[1], true)
		local prompt = modeButton and modeButton:FindFirstChild("Prompt", true)
		local modeValue = entry[2]
		if prompt and prompt:IsA("ProximityPrompt")
			and not prompt:GetAttribute("TunnelRatsInteractionConnected") then
			prompt:SetAttribute("TunnelRatsInteractionConnected", true)
			prompt.Triggered:Connect(function(player: Player)
				if Workspace:GetAttribute("TunnelRatsGameState") ~= "Lobby" then
					return
				end
				player:SetAttribute("TunnelRatsGameMode", modeValue)
				broadcastLobby()
			end)
		end
	end
end

-- Client movement is only an input intent.  The server decides the actual
-- state, including the no-standing rule inside an authored CrawlZone.
crouchState.OnServerEvent:Connect(function(player: Player, incoming: any)
	local gameState = Workspace:GetAttribute("TunnelRatsGameState")
	if gameState ~= "Playing" and gameState ~= "Lobby" then
		movementInput[player.UserId] = {}
		return
	end
	local input: any = movementInput[player.UserId] or {}
	if type(incoming) == "table" then
		input.Crawling = incoming.Crawling == true
		input.Crouching = incoming.Crouching == true and input.Crawling ~= true
		input.Sprinting = incoming.Sprinting == true
		input.Moving = incoming.Moving == true
		if type(incoming.Yaw) == "number" and incoming.Yaw == incoming.Yaw
			and math.abs(incoming.Yaw) < 1000 then
			input.Yaw = incoming.Yaw
		end
		if type(incoming.Pitch) == "number" and incoming.Pitch == incoming.Pitch
			and math.abs(incoming.Pitch) < 10 then
			input.Pitch = math.clamp(incoming.Pitch, -1.45, 1.45)
		end
	elseif type(incoming) == "boolean" then
		input.Crawling = incoming
		input.Crouching = false
	elseif incoming == "Crawl" or incoming == "Stand" then
		input.Crawling = incoming == "Crawl"
		input.Crouching = false
	else
		return
	end
	local root = rootOf(player)
	if input.Crawling == false and Character.GetCrawlZone(root) ~= nil then
		input.Crawling = true
		gameEvent:FireClient(player, "Message", "crawlZoneRequired")
	end
	movementInput[player.UserId] = input
end)

toggleFlashlight.OnServerEvent:Connect(function(player: Player, desired: any)
	local gameState = Workspace:GetAttribute("TunnelRatsGameState")
	if gameState ~= "Playing" and gameState ~= "Lobby" then
		return
	end
	local state = stateFor(player)
	local tool = findTool(player, "Flashlight")
	if tool == nil then
		gameEvent:FireClient(player, "Message", "flashlightRequired")
		return
	end
	if desired == nil then
		state.FlashlightOn = not state.FlashlightOn
	elseif type(desired) == "boolean" then
		state.FlashlightOn = desired
	else
		return
	end
	if state.FlashlightOn and state.Battery <= 0 then
		state.FlashlightOn = false
		gameEvent:FireClient(player, "Message", "batteryEmpty")
	end
	updateFlashlightTool(player)
	gameEvent:FireClient(player, "FlashlightChanged", state.FlashlightOn, state.Battery)
end)

equipRequest.OnServerEvent:Connect(function(player: Player, name: any)
	local gameState = Workspace:GetAttribute("TunnelRatsGameState")
	if (gameState ~= "Playing" and gameState ~= "Lobby") or type(name) ~= "string"
		or not EQUIPPABLE_TOOLS[name] then
		return
	end
	local character = player.Character
	local equipped = character and character:FindFirstChild(name)
	if equipped and equipped:IsA("Tool") then
		-- Preserve the established same-slot toggle; Q and the explicit button
		-- remain available as separate manual unequip paths.
		unequipTool(player, name)
	else
		equipTool(player, name, true)
	end
end)

unequipRequest.OnServerEvent:Connect(function(player: Player, name: any)
	local gameState = Workspace:GetAttribute("TunnelRatsGameState")
	if gameState ~= "Playing" and gameState ~= "Lobby" then
		return
	end
	if name ~= nil and (type(name) ~= "string" or not EQUIPPABLE_TOOLS[name]) then
		return
	end
	if name == nil then
		unequipTools(player)
	else
		unequipTool(player, name)
	end
end)

local MARK_TYPES = { Arrow = true, Cross = true, Skull = true, Safe = true }
local MARK_SYMBOLS = { Arrow = "➔", Cross = "✖", Skull = "☠", Safe = "✔" }
local MARK_COLORS = {
	Arrow = Color3.fromRGB(228, 226, 216),
	Cross = Color3.fromRGB(170, 36, 30),
	Skull = Color3.fromRGB(228, 226, 216),
	Safe = Color3.fromRGB(64, 140, 70),
}

local function markCFrame(position: Vector3, normal: Vector3): CFrame
	local up = Vector3.new(0, 1, 0)
	if math.abs(normal.Y) > 0.95 then
		up = Vector3.new(0, 0, -1)
	end
	local offset = configNumber("WallMarks", "SurfaceOffset", 0.03)
	return CFrame.lookAt(position + normal * offset, position + normal * (offset + 1), up)
end

placeWallMark.OnServerEvent:Connect(function(player: Player, origin: any, direction: any, markType: any)
	if Workspace:GetAttribute("TunnelRatsGameState") ~= "Playing"
		or type(origin) ~= "Vector3" or type(direction) ~= "Vector3"
		or type(markType) ~= "string" or not MARK_TYPES[markType] then
		return
	end
	local root = rootOf(player)
	if root == nil or (origin - (root.Position + Vector3.new(0, 1.5, 0))).Magnitude > 4
		or direction.Magnitude < 0.1 or direction.Magnitude > 3 then
		return
	end
	local now = os.clock()
	if now - (lastMarkTime[player.UserId] or 0) < configNumber("WallMarks", "Cooldown", 1.5) then
		return
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { player.Character }
	params.IgnoreWater = true
	local hit = Workspace:Raycast(origin, direction.Unit * configNumber("WallMarks", "MaxDistance", 10), params)
	if hit == nil or not hit.Instance:IsA("BasePart") then
		return
	end
	local target = hit.Instance :: BasePart
	if target:GetAttribute("IsTemplate") == true or target:GetAttribute("WallMark") == true then
		return
	end
	lastMarkTime[player.UserId] = now
	local assets = ReplicatedStorage:FindFirstChild("Assets")
	local templates = assets and assets:FindFirstChild("WallMarks")
	local templateName = markType == "Arrow" and "WallMarkTemplate" or "WallMark_" .. markType
	local template = templates and templates:FindFirstChild(templateName)
	local marksFolder = Workspace:FindFirstChild("WallMarks")
	if marksFolder == nil then
		marksFolder = Instance.new("Folder")
		marksFolder.Name = "WallMarks"
		marksFolder.Parent = Workspace
	end
	local mark: BasePart
	if template and template:IsA("BasePart") then
		mark = template:Clone() :: BasePart
	else
		mark = Instance.new("Part")
		mark.Size = Vector3.new(2.4, 2.4, 0.05)
		local surface = Instance.new("SurfaceGui")
		surface.Name = "MarkGui"
		surface.Face = Enum.NormalId.Front
		surface.Parent = mark
		local symbol = Instance.new("TextLabel")
		symbol.Name = "Symbol"
		symbol.Size = UDim2.fromScale(1, 1)
		symbol.BackgroundTransparency = 1
		symbol.Parent = surface
	end
	mark.Name = "WallMark_" .. markType
	mark.Anchored = true
	mark.CanCollide = false
	mark.CanQuery = false
	mark.CanTouch = false
	mark.Transparency = 1
	mark.CastShadow = false
	mark.CFrame = markCFrame(hit.Position, hit.Normal)
	mark:SetAttribute("MarkType", markType)
	mark:SetAttribute("OwnerUserId", player.UserId)
	mark:SetAttribute("IsTemplate", false)
	local gui = mark:FindFirstChild("MarkGui")
	local symbol = gui and gui:FindFirstChild("Symbol")
	if symbol and symbol:IsA("TextLabel") then
		symbol.Text = MARK_SYMBOLS[markType]
		symbol.TextColor3 = MARK_COLORS[markType]
	end
	mark.Parent = marksFolder
	local owned = wallMarks[player.UserId] or {}
	table.insert(owned, mark)
	while #owned > configNumber("WallMarks", "MaxPerPlayer", 12) do
		local oldest = table.remove(owned, 1)
		if oldest.Parent then
			oldest:Destroy()
		end
	end
	wallMarks[player.UserId] = owned
	setAttribute(player, "TunnelRatsWallMarks", #owned)
	Workspace:SetAttribute("TunnelRatsTotalMarks", (tonumber(Workspace:GetAttribute("TunnelRatsTotalMarks")) or 0) + 1)
	gameEvent:FireAllClients("WallMarkPlaced", player.UserId, markType, #owned)
	gameEvent:FireClient(player, "MarkPlaced", markType)
end)

requestTeamInventory.OnServerInvoke = function(player: Player): any
	local function teamValue(key: string): any
		local value = Workspace:GetAttribute("TunnelRatsTeam_" .. key)
		if value == nil then
			value = player:GetAttribute(key)
		end
		return value
	end
	return {
		Map = teamValue("HasOldMap") == true,
		Documents = teamValue("Intel_Documents") == true or teamValue("Documents") == true,
		C4 = teamValue("HasC4") == true,
		Notes = tonumber(teamValue("RitualNotes")) or 0,
		C4Planted = teamValue("C4Planted") == true,
		ExtractionCalled = teamValue("ExtractionCalled") == true,
	}
end

local function applyLookIntent(character: Model, input: any, moving: boolean?)
	-- The local camera is already smooth and independent of the avatar.  Do not
	-- rewrite Neck motors during locomotion either: a replicated joint correction
	-- can push the connected body through a wall or back to an older pose.
	if moving == true or input.Moving == true then
		return
	end
	if type(input.Yaw) == "number" then
		local lookPitch = type(input.Pitch) == "number" and input.Pitch or 0
		Character.ApplyLook(character, input.Yaw, lookPitch)
	end
end

local function turnBodyToward(character: Model, root: BasePart, targetYaw: number, deltaTime: number, moving: boolean)
	-- Never write the physics root while the avatar is walking.  Besides causing
	-- visible snaps, root rotation changes the camera-relative movement basis and
	-- can make the character appear to return to its previous position.
	if moving then
		return
	end
	local ok, currentYaw, currentPitch, currentRoll = pcall(function()
		return root.CFrame:ToEulerAnglesYXZ()
	end)
	if not ok then
		return
	end
	-- Always remove pitch/roll from the root, not just when a turn is needed.
	-- Crawling is expressed by Motor6D joints and the low collider; it must not
	-- become a 90-degree rotation of HumanoidRootPart.
	if math.abs(currentPitch or 0) > 0.001 or math.abs(currentRoll or 0) > 0.001 then
		local vertical = CFrame.new(root.Position) * CFrame.Angles(0, currentYaw, 0)
		if not Character.HasBlockingOverlap(character, vertical) then
			root.CFrame = vertical
		end
	end
	local difference = (targetYaw - currentYaw + math.pi) % (math.pi * 2) - math.pi
	local threshold = math.rad(configNumber("Movement", "BodyTurnThresholdDegrees", 55))
	if math.abs(difference) < threshold then
		return
	end
	-- Rotate relative to a vertical root, preserving its position and avoiding
	-- the old absolute-yaw snap that could place the capsule inside a wall.
	local maxStep = math.rad(configNumber("Movement", "BodyTurnSpeedDegrees", 180)) * deltaTime
	local step = math.clamp(difference, -maxStep, maxStep)
	if math.abs(step) < 0.0001 then
		return
	end
	local candidate = CFrame.new(root.Position) * CFrame.Angles(0, currentYaw + step, 0)
	if not Character.HasBlockingOverlap(character, candidate) then
		root.CFrame = candidate
	end
end

local function updateMovement(player: Player, deltaTime: number)
	local character = player.Character
	local humanoid = humanoidOf(player)
	local root = rootOf(player)
	if character == nil or humanoid == nil or root == nil then
		return
	end
	local state = stateFor(player)
	local input = movementInput[player.UserId] or {}
	-- Native AutoRotate and the server body-turn controller must not both write
	-- HumanoidRootPart.  Leaving AutoRotate enabled makes walking fight the
	-- camera-relative movement basis and can produce the old-position snap.
	humanoid.AutoRotate = false
	local gameState = Workspace:GetAttribute("TunnelRatsGameState")
	if gameState ~= "Playing" and gameState ~= "Lobby" then
		if state.Crawling or state.Crouching or state.Sprinting then
			Character.ApplyPhysicalState(character, false, false)
			state.Crawling = false
			state.Crouching = false
			state.Sprinting = false
		end
		humanoid.WalkSpeed = configNumber("Movement", "WalkSpeed", 10)
		humanoid.JumpPower = 50
		humanoid.JumpHeight = 7.2
		humanoid.CameraOffset = Vector3.zero
		setAttribute(player, "TunnelRatsCrawling", false)
		setAttribute(player, "TunnelRatsCrouching", false)
		setAttribute(player, "TunnelRatsForcedCrawl", false)
		setAttribute(player, "TunnelRatsSprinting", false)
		setAttribute(player, "TunnelRatsMoveState", "Stand")
		applyLookIntent(character, input)
		return
	end
	local forcedCrawl = Character.GetCrawlZone(root) ~= nil
	local crawling = forcedCrawl or input.Crawling == true
	local crouching = input.Crouching == true and not crawling
	local previousCrawling = state.Crawling == true
	local previousCrouching = state.Crouching == true
	local moving = input.Moving == true
	local staminaMax = configNumber("Movement", "StaminaMax", 100)
	local sprinting = input.Sprinting == true and moving and not crawling and not crouching and state.Stamina > 0
	if sprinting then
		state.Stamina = math.max(0, state.Stamina - configNumber("Movement", "StaminaDrainPerSecond", 18) * deltaTime)
		if state.Stamina <= 0 then
			sprinting = false
		end
	else
		state.Stamina = math.min(staminaMax, state.Stamina + configNumber("Movement", "StaminaRegenPerSecond", 12) * deltaTime)
	end
	local moveDirection = humanoid.MoveDirection
	local physicallyMoving = input.Moving == true or (moveDirection and moveDirection.Magnitude or 0) > 0.1
	if type(input.Yaw) == "number" then
		turnBodyToward(character, root, input.Yaw, deltaTime, physicallyMoving)
	end
	-- Depenetration is reserved for explicit spawn/placement paths.  Running it
	-- every half second while walking can teleport a player through a wall or
	-- back to an older position; normal locomotion must be left to the physics
	-- engine and the client/server input intent.

	-- Environment is sampled at the head.  Swimming changes movement even
	-- while the server is enforcing the low crawl collision volume.
	local underwater, airPocket, water = Character.GetEnvironment(root)
	if not Character.ApplyPhysicalState(character, crawling, crouching) then
		-- Keep the last safe pose when a low ceiling or wall makes the requested
		-- volume invalid.  In particular, standing is rejected until the explicit
		-- overhead raycast and standing-volume checks both succeed.
		crawling = previousCrawling
		crouching = previousCrouching
	end
	if crawling then
		crouching = false
	end
	-- Advance real Motor6D crawl motion after the physical state has been
	-- accepted.  The server remains authoritative; no root-part tilt is used.
	Character.UpdateCrawlAnimation(character, deltaTime, moving and not underwater)
	sprinting = input.Sprinting == true and moving and not crawling and not crouching and state.Stamina > 0
	state.Crawling = crawling
	state.Crouching = crouching
	state.Sprinting = sprinting
	humanoid.WalkSpeed = underwater and configNumber("Movement", "SwimSpeed", 8)
		or crawling and configNumber("Movement", "CrawlSpeed", 6)
		or crouching and 6
		or sprinting and configNumber("Movement", "SprintSpeed", 15)
		or configNumber("Movement", "WalkSpeed", 10)
	humanoid.JumpPower = (crawling or underwater) and 0 or 50
	humanoid.JumpHeight = (crawling or underwater) and 0 or 7.2
	humanoid.AutoJumpEnabled = false
	-- Humanoid.CameraOffset is also useful to Roblox's native camera fallback.
	-- Client.lua smoothly interpolates this same object-space offset for its
	-- Scriptable camera, so there is no jump between the two camera paths.
	humanoid.CameraOffset = crawling and Vector3.new(0, -1.375, -0.5)
		or crouching and Vector3.new(0, -0.6, -0.2)
		or Vector3.new(0, 0, -0.45)
	applyLookIntent(character, input, physicallyMoving)
	setAttribute(player, "TunnelRatsCrawling", crawling)
	setAttribute(player, "TunnelRatsCrouching", crouching)
	setAttribute(player, "TunnelRatsForcedCrawl", forcedCrawl)
	setAttribute(player, "TunnelRatsSprinting", sprinting)
	setAttribute(player, "TunnelRatsStamina", state.Stamina)
	setAttribute(player, "TunnelRatsMoveState", crawling and "Crawl" or crouching and "Crouch" or sprinting and "Sprint" or underwater and "Swim" or "Stand")

	-- Lobby prone/crouch/sprint and flashlight previews are useful, but they
	-- must not start a mission's oxygen or battery simulation early.
	if gameState ~= "Playing" then
		setAttribute(player, "TunnelRatsStamina", state.Stamina)
		setAttribute(player, "TunnelRatsOxygen", state.Oxygen)
		setAttribute(player, "TunnelRatsUnderwater", underwater)
		setAttribute(player, "TunnelRatsAirPocket", airPocket)
		setAttribute(player, "TunnelRatsSector", underwater and "Underwater" or root.Position.Y < -5 and "Tunnels" or "Surface")
		updateFlashlightTool(player)
		return
	end

	local oxygenMax = configNumber("Oxygen", "Max", 100)
	local drainsOxygen = not underwater or water == nil or water:GetAttribute("DrainsOxygen") ~= false
	if underwater and drainsOxygen then
		state.Oxygen = math.max(0, state.Oxygen - configNumber("Oxygen", "DrainPerSecond", 5) * deltaTime)
		if state.Oxygen <= 0 then
			state.DrownDamage += deltaTime
			if state.DrownDamage >= 1 then
				local ticks = math.floor(state.DrownDamage)
				state.DrownDamage -= ticks
				local damage = configNumber("Oxygen", "DrownDamagePerSecond", 15) * ticks
				humanoid:TakeDamage(damage)
				gameEvent:FireClient(player, "PlayerHurt", damage, "Drowning")
			end
		else
			state.DrownDamage = 0
		end
	else
		state.Oxygen = math.min(oxygenMax, state.Oxygen + configNumber("Oxygen", "RegenPerSecond", 30) * deltaTime)
		state.DrownDamage = 0
	end
	setAttribute(player, "TunnelRatsOxygen", state.Oxygen)
	setAttribute(player, "TunnelRatsUnderwater", underwater)
	setAttribute(player, "TunnelRatsAirPocket", airPocket)
	local sector = underwater and "Underwater" or root.Position.Y < -5 and "Tunnels" or "Surface"
	setAttribute(player, "TunnelRatsSector", sector)
	Workspace:SetAttribute("TunnelRatsSector", sector)
	if os.clock() - state.LastOxygenPush >= 0.25 then
		state.LastOxygenPush = os.clock()
		oxygenUpdate:FireClient(player, state.Oxygen, underwater, airPocket)
	end

	local batteryBonus = tonumber(player:GetAttribute("BatteryBonus")) or 0
	if batteryBonus > 0 then
		state.Battery = math.min(configNumber("Flashlight", "MaxBattery", 100), state.Battery + batteryBonus)
		player:SetAttribute("BatteryBonus", 0)
	end
	if state.FlashlightOn then
		state.Battery = math.max(0, state.Battery - configNumber("Flashlight", "DrainPerSecond", 1.35) * deltaTime)
		if state.Battery <= 0 then
			state.FlashlightOn = false
			gameEvent:FireClient(player, "Message", "batteryEmpty")
		elseif state.Battery < configNumber("Flashlight", "FlickerBelow", 20) then
			if os.clock() >= (state.NextFlicker or 0) then
				state.NextFlicker = os.clock() + math.random() * 0.55 + 0.05
				gameEvent:FireClient(player, "FlashlightFlicker")
			end
		end
	end
	updateFlashlightTool(player)
end

local movementAccumulator = 0
RunService.Heartbeat:Connect(function(deltaTime: number)
	movementAccumulator += deltaTime
	if movementAccumulator < 0.05 then
		return
	end
	local elapsed = movementAccumulator
	movementAccumulator = 0
	for _, player in ipairs(Players:GetPlayers()) do
		watchPlayerTools(player)
		enforceSingleEquippedTool(player)
		updateMovement(player, elapsed)
	end
	recordEndingProgress()
end)

local function initializePlayer(player: Player, existing: boolean)
	configureMouse(player)
	if not existing then
		player:SetAttribute("TunnelRatsRole", "Rifleman")
		player:SetAttribute("TunnelRatsReady", false)
	else
		player:SetAttribute("TunnelRatsRole", player:GetAttribute("TunnelRatsRole") or "Rifleman")
	end
	runtimeState[player.UserId] = newRuntimeState()
	movementInput[player.UserId] = {}
	player:SetAttribute("TunnelRatsCrawling", false)
	player:SetAttribute("TunnelRatsCrouching", false)
	player:SetAttribute("TunnelRatsForcedCrawl", false)
	player:SetAttribute("TunnelRatsSprinting", false)
	player:SetAttribute("TunnelRatsMoveState", "Stand")
	player:SetAttribute("TunnelRatsUnderwater", false)
	player:SetAttribute("TunnelRatsAirPocket", false)
	player:SetAttribute("TunnelRatsStamina", 100)
	player:SetAttribute("TunnelRatsOxygen", 100)
	player:SetAttribute("TunnelRatsBattery", 100)
	player:SetAttribute("TunnelRatsAmmo", 7)
	player:SetAttribute("TunnelRatsFlashlightOn", false)
	player:SetAttribute("TunnelRatsWallMarks", 0)
	player:SetAttribute("TunnelRatsUnlockedEndings", unlockedCount(player.UserId))
	syncPlayerQuestAttributes(player)
	player.CharacterAdded:Connect(function(character: Model)
		selectedTools[player.UserId] = nil
		local humanoid = character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid:GetAttribute("TunnelRatsDeathConnected") ~= true then
			humanoid:SetAttribute("TunnelRatsDeathConnected", true)
			humanoid.Died:Connect(function()
				resetPlayerAfterDeath(player, character)
			end)
		end
		task.spawn(function()
			Character.Reset(character)
			syncPlayerQuestAttributes(player)
			giveGear(player, Workspace:GetAttribute("TunnelRatsGameState") == "Playing")
			local role = player:GetAttribute("TunnelRatsRole") or "Rifleman"
			setRole(player, role)
		end)
	end)
	task.spawn(function()
		loadUnlockedEndings(player)
		local settings, hasSaved = loadSettings(player)
		notifySettings(player, settings, hasSaved)
		if existing then
			giveGear(player, false)
		end
		broadcastLobby()
	end)
end

Players.PlayerAdded:Connect(function(player: Player)
	initializePlayer(player, false)
end)

Players.PlayerRemoving:Connect(function(player: Player)
	settingsCache[player.UserId] = nil
	savedCache[player.UserId] = nil
	revisions[player.UserId] = nil
	runtimeState[player.UserId] = nil
	movementInput[player.UserId] = nil
	manuallyUnequipped[player.UserId] = nil
	for _, mark in ipairs(wallMarks[player.UserId] or {}) do
		if mark.Parent then
			mark:Destroy()
		end
	end
	wallMarks[player.UserId] = nil
	lastMarkTime[player.UserId] = nil
	badgeRequests[player.UserId] = nil
	broadcastLobby()
end)

for _, player in ipairs(Players:GetPlayers()) do
	initializePlayer(player, true)
end

broadcastLobby()
print("[TunnelRats] Server settings/lobby/runtime initialized; DataStore=", dataStore ~= nil)
