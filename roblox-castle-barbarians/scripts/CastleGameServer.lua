-- Server-side classes, sides, spawning, statistics and tool distribution.
-- Required by CastleBarbariansPlayBootstrap after the map generator finishes.

local Players = game:GetService("Players")
local Teams = game:GetService("Teams")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")

local shared = ReplicatedStorage:FindFirstChild("CastleGame")
if not shared or not shared:IsA("Folder") then
	error("ReplicatedStorage.CastleGame folder is required.")
end
local configModule = shared:FindFirstChild("Config")
if not configModule then
	error("ReplicatedStorage.CastleGame.Config ModuleScript is required.")
end
local Config = require(configModule)

local states = {}
local initializedPlayers = {}
local lastClassChange = {}
local kingOccupants = { Kingdom = nil, Barbarians = nil }
local runtimeSpawns = {}
local teams = {}
local started = false

local selectClassRemote
local getStateRemote
local classChangedRemote
local noticeRemote

local function fail(message)
	return { Ok = false, Message = message }
end

local function findPath(root, path)
	local current = root
	for segment in string.gmatch(path, "[^/]+") do
		if not current then
			return nil
		end
		current = current:FindFirstChild(segment)
	end
	return current
end

local function setupRemotes()
	local remotes = shared:FindFirstChild("Remotes")
	if not remotes then
		remotes = Instance.new("Folder")
		remotes.Name = "Remotes"
		remotes.Parent = shared
	elseif not remotes:IsA("Folder") then
		error("ReplicatedStorage.CastleGame.Remotes must be a Folder.")
	end

	local function ensureRemote(className, name)
		local remote = remotes:FindFirstChild(name)
		if remote then
			if not remote:IsA(className) then
				error("Remotes/" .. name .. " has the wrong class.")
			end
			return remote
		end
		remote = Instance.new(className)
		remote.Name = name
		remote.Parent = remotes
		return remote
	end

	selectClassRemote = ensureRemote("RemoteFunction", "SelectClass")
	getStateRemote = ensureRemote("RemoteFunction", "GetState")
	classChangedRemote = ensureRemote("RemoteEvent", "ClassChanged")
	noticeRemote = ensureRemote("RemoteEvent", "Notice")
end

local function publicState(player)
	local state = states[player]
	return {
		ClassName = state and state.ClassName or Config.DefaultClass,
		Side = state and state.Side or Config.Classes[Config.DefaultClass].Side,
		KingdomKing = kingOccupants.Kingdom and kingOccupants.Kingdom.Name or nil,
		BarbarianKing = kingOccupants.Barbarians and kingOccupants.Barbarians.Name or nil,
	}
end

local function notify(player)
	if classChangedRemote and player.Parent then
		classChangedRemote:FireClient(player, publicState(player))
	end
end

local function sendNotice(player, message)
	if noticeRemote and player.Parent then
		noticeRemote:FireClient(player, message)
	end
end

local function ensureTeams()
	for side, sideConfig in pairs(Config.Sides) do
		local team = Teams:FindFirstChild(sideConfig.TeamName)
		if not team then
			team = Instance.new("Team")
			team.Name = sideConfig.TeamName
			team.Parent = Teams
		elseif not team:IsA("Team") then
			error("Teams/" .. sideConfig.TeamName .. " has the wrong class.")
		end
		team.AutoAssignable = false
		team.TeamColor = BrickColor.new(sideConfig.TeamColor)
		teams[side] = team
	end
end

local function setPlayerSide(player, side)
	local team = teams[side]
	if team then
		player.Team = team
		player.Neutral = false
	end
	player:SetAttribute("CastleSide", side)
end

local function ensureRuntimeFolder()
	local runtime = Workspace:FindFirstChild(Config.RuntimeFolderName)
	if not runtime then
		runtime = Instance.new("Folder")
		runtime.Name = Config.RuntimeFolderName
		runtime:SetAttribute("CastleGameRuntime", true)
		runtime.Parent = Workspace
	elseif not runtime:IsA("Folder") or not runtime:GetAttribute("CastleGameRuntime") then
		error("Workspace." .. Config.RuntimeFolderName .. " is not a game-owned folder.")
	end
	return runtime
end

local function ensureRuntimeSpawns()
	local map = Workspace:FindFirstChild(Config.MapName)
	if not map then
		warn("[CastleGame] Map is missing; class spawns cannot be created.")
		return
	end
	-- CastleGame owns team assignment. The old neutral spawn must not clear
	-- a player's side when it is touched during Playtest.
	local defaultSpawn = findPath(map, "Points/Spawns/PlayerSpawn")
	if defaultSpawn and defaultSpawn:IsA("SpawnLocation") then
		defaultSpawn.AllowTeamChangeOnTouch = false
	end

	local runtime = ensureRuntimeFolder()
	for _, className in ipairs(Config.ClassOrder) do
		local class = Config.Classes[className]
		local marker = findPath(map, "Points/Spawns/" .. class.Spawn)
		if not marker or not marker:IsA("BasePart") then
			runtimeSpawns[className] = nil
			warn("[CastleGame] Missing spawn marker: Points/Spawns/" .. class.Spawn)
		else
			local spawnName = className .. "Spawn"
			local spawn = runtime:FindFirstChild(spawnName)
			if spawn and (not spawn:IsA("SpawnLocation") or not spawn:GetAttribute("CastleGameRuntime")) then
				error("Workspace." .. Config.RuntimeFolderName .. "/" .. spawnName .. " is not game-owned.")
			end
			if not spawn then
				spawn = Instance.new("SpawnLocation")
				spawn.Name = spawnName
			end
			spawn.Size = Vector3.new(4, 1, 4)
			-- Markers are interaction points at head height. Runtime spawns use
			-- their X/Z but sit on the ground like the existing PlayerSpawn.
			spawn.CFrame = CFrame.new(marker.Position.X, 0.5, marker.Position.Z)
			spawn.Anchored = true
			spawn.Transparency = 1
			spawn.CanCollide = false
			spawn.CanQuery = false
			spawn.CanTouch = false
			spawn.Neutral = true
			spawn.Enabled = true
			spawn.Duration = 0
			spawn.AllowTeamChangeOnTouch = false
			spawn:SetAttribute("CastleGameRuntime", true)
			spawn:SetAttribute("CastleGameClass", className)
			spawn.Parent = runtime
			runtimeSpawns[className] = spawn
		end
	end
end

local function clearKing(player)
	for side, occupant in pairs(kingOccupants) do
		if occupant == player then
			kingOccupants[side] = nil
		end
	end
end

local function clearKnownTools(container)
	if not container then
		return
	end
	for _, child in ipairs(container:GetChildren()) do
		if child:IsA("Tool") and (Config.ToolNames[child.Name] or child:GetAttribute("CastleGameManaged")) then
			child:Destroy()
		end
	end
end

local function applyTools(player, character, backpack, className)
	clearKnownTools(backpack)
	clearKnownTools(character)
	local templates = findPath(ServerStorage, Config.AssetsName .. "/Tools")
	if not templates then
		warn("[CastleGame] Missing tool templates for " .. player.Name)
		return
	end
	for _, toolName in ipairs(Config.Classes[className].Tools) do
		local template = templates:FindFirstChild(toolName)
		if template and template:IsA("Tool") then
			local tool = template:Clone()
			tool.Name = toolName
			tool:SetAttribute("CastleGameManaged", true)
			tool:SetAttribute("CastleGameClass", className)
			tool.Parent = backpack
		else
			warn("[CastleGame] Missing Tool template: " .. toolName)
		end
	end
end

local function applyCharacter(player, character)
	local state = states[player]
	if not state then
		return
	end
	local className = state.ClassName
	local class = Config.Classes[className]
	task.spawn(function()
		local ok, humanoid = pcall(function()
			return character:WaitForChild("Humanoid")
		end)
		if not ok or not humanoid or not character.Parent then
			return
		end
		local current = states[player]
		if not current or current.ClassName ~= className then
			return
		end
		humanoid.MaxHealth = class.Health
		humanoid.Health = class.Health
		humanoid.WalkSpeed = class.WalkSpeed
		humanoid.JumpPower = class.JumpPower
		humanoid.DisplayName = player.Name .. " · " .. className
		character:SetAttribute("CastleClass", className)
		character:SetAttribute("CastleSide", class.Side)
		character:SetAttribute("CastleNPC", false)

		local backpackOk, backpack = pcall(function()
			return player:WaitForChild("Backpack")
		end)
		if not backpackOk or not backpack or not player.Parent then
			return
		end
		current = states[player]
		if not current or current.ClassName ~= className then
			return
		end
		applyTools(player, character, backpack, className)
		notify(player)
	end)
end

local function selectClass(player, className)
	if not player.Parent then
		return fail("Player is no longer connected.")
	end
	if type(className) ~= "string" then
		return fail("Invalid class name.")
	end
	local class = Config.Classes[className]
	if not class then
		return fail("Unknown class.")
	end
	local spawn = runtimeSpawns[className]
	if not spawn then
		return fail("Spawn point for " .. className .. " is missing.")
	end
	local now = os.clock()
	if lastClassChange[player] and now - lastClassChange[player] < Config.ClassChangeCooldown then
		return fail("Please wait before changing class again.")
	end
	if class.KingRole then
		local occupant = kingOccupants[class.KingRole]
		if occupant and occupant ~= player then
			return fail("This king role is already occupied.")
		end
	end

	local ok, err = pcall(function()
		player.RespawnLocation = spawn
	end)
	if not ok then
		return fail("Could not set class spawn: " .. tostring(err))
	end

	local previous = states[player]
	if previous and previous.ClassName ~= className then
		clearKing(player)
	end
	states[player] = { ClassName = className, Side = class.Side }
	player:SetAttribute("CastleClass", className)
	setPlayerSide(player, class.Side)
	if class.KingRole then
		kingOccupants[class.KingRole] = player
	end
	lastClassChange[player] = now
	notify(player)
	sendNotice(player, "Class selected: " .. className)

	-- Loading is asynchronous so a slow character load does not block the
	-- RemoteFunction response. CharacterAdded applies stats and tools.
	task.spawn(function()
		local loadOk, loadError = pcall(function()
			player:LoadCharacterAsync()
		end)
		if not loadOk then
			warn("[CastleGame] Could not reload " .. player.Name .. ": " .. tostring(loadError))
		end
	end)
	return { Ok = true, ClassName = className, Side = class.Side }
end

local function initializePlayer(player)
	if initializedPlayers[player] then
		return
	end
	initializedPlayers[player] = true
	local className = Config.DefaultClass
	local class = Config.Classes[className]
	states[player] = { ClassName = className, Side = class.Side }
	player:SetAttribute("CastleClass", className)
	setPlayerSide(player, class.Side)
	local spawn = runtimeSpawns[className]
	if spawn then
		player.RespawnLocation = spawn
	end
	player.CharacterAdded:Connect(function(character)
		applyCharacter(player, character)
	end)
	if player.Character then
		applyCharacter(player, player.Character)
	end
	notify(player)
end

local function start()
	if started then
		return
	end
	setupRemotes()
	ensureTeams()
	ensureRuntimeSpawns()

	selectClassRemote.OnServerInvoke = function(player, className)
		if not states[player] then
			initializePlayer(player)
		end
		return selectClass(player, className)
	end
	getStateRemote.OnServerInvoke = function(player)
		return publicState(player)
	end

	Players.PlayerAdded:Connect(initializePlayer)
	Players.PlayerRemoving:Connect(function(player)
		clearKing(player)
		states[player] = nil
		initializedPlayers[player] = nil
		lastClassChange[player] = nil
	end)
	for _, player in ipairs(Players:GetPlayers()) do
		initializePlayer(player)
	end
	started = true
end

return {
	start = start,
	selectClass = selectClass,
	getState = publicState,
}
