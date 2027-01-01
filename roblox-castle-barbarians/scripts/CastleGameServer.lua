-- Server-side classes, sides, spawning, economy, decrees and dungeon.
-- Required by CastleBarbariansPlayBootstrap after the map generator finishes.

local Players = game:GetService("Players")
local Teams = game:GetService("Teams")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local RunService = game:GetService("RunService")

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
local lastAction = {}
local kingOccupants = { Kingdom = nil, Barbarians = nil }
local runtimeSpawns = {}
local teams = {}
local resources = { Kingdom = 0, Barbarians = 0 }
local fields = {}
local prisoners = {}
local decrees = { Kingdom = nil, Barbarians = nil }
local cellDoors = {}
local bots = {}
local started = false
local soundPlayer
local soundWarningShown = false

local function playSound(actor, eventName, options)
	if not soundPlayer then
		return false
	end
	-- Audio is optional presentation. A failed Sound/RemoteEvent must not roll
	-- back or error the gameplay action which already changed server state.
	local ok, result = pcall(soundPlayer, actor, eventName, options)
	if not ok then
		if not soundWarningShown then
			soundWarningShown = true
			warn("[CastleGame] Sound hook failed: " .. tostring(result))
		end
		return false
	end
	return result
end

local remoteFunctions = {}
local remoteEvents = {}

local releasePrisoner
local handlePlayerDeath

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

local function getMap()
	return Workspace:FindFirstChild(Config.MapName)
end

local function getCharacter(actor)
	if not actor then
		return nil
	end
	if actor.Character then
		return actor.Character
	end
	if actor:IsA("Model") then
		return actor
	end
	return nil
end

local function getRoot(actor)
	local character = getCharacter(actor)
	if not character then
		return nil
	end
	return character:FindFirstChild("HumanoidRootPart") or character:FindFirstChild("Torso")
end

local function getHumanoid(actor)
	local character = getCharacter(actor)
	return character and character:FindFirstChild("Humanoid") or nil
end

local function isActivePlayer(player)
	if not player or not player.Parent then
		return false
	end
	local character = getCharacter(player)
	local humanoid = getHumanoid(player)
	return character ~= nil and character.Parent ~= nil
		and humanoid ~= nil and (humanoid.Health or 0) > 0
end

local function distanceToMarker(actor, marker)
	local root = getRoot(actor)
	if not root or not marker or not marker:IsA("BasePart") then
		return math.huge
	end
	return (root.Position - marker.Position).Magnitude
end

local function occupantName(occupant)
	return occupant and occupant.Name or nil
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

	for _, name in ipairs({ "SelectClass", "GetState", "Work", "Deposit", "IssueDecree", "Arrest", "Release" }) do
		remoteFunctions[name] = ensureRemote("RemoteFunction", name)
	end
	for _, name in ipairs({ "ClassChanged", "Notice", "CastleAudio" }) do
		remoteEvents[name] = ensureRemote("RemoteEvent", name)
	end
end

local function publicState(player)
	local state = states[player]
	local now = os.clock()
	local fieldState = {}
	for name, field in pairs(fields) do
		fieldState[name] = now >= field.ReadyAt
	end
	return {
		ClassName = state and state.ClassName or Config.DefaultClass,
		Side = state and state.Side or Config.Classes[Config.DefaultClass].Side,
		KingdomKing = occupantName(kingOccupants.Kingdom),
		BarbarianKing = occupantName(kingOccupants.Barbarians),
		CarriedHarvest = state and state.CarriedHarvest or 0,
		Resources = { Kingdom = resources.Kingdom, Barbarians = resources.Barbarians },
		Decrees = {
			Kingdom = decrees.Kingdom and decrees.Kingdom.Name or nil,
			Barbarians = decrees.Barbarians and decrees.Barbarians.Name or nil,
		},
		PrisonerCell = prisoners[player] and prisoners[player].CellName or nil,
		Fields = fieldState,
	}
end

local function notify(player)
	if remoteEvents.ClassChanged and player.Parent and player:IsA("Player") then
		remoteEvents.ClassChanged:FireClient(player, publicState(player))
	end
end

local function broadcast()
	for _, player in ipairs(Players:GetPlayers()) do
		notify(player)
	end
end

local function sendNotice(player, message)
	if remoteEvents.Notice and player.Parent and player:IsA("Player") then
		remoteEvents.Notice:FireClient(player, message)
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
	local map = getMap()
	if not map then
		warn("[CastleGame] Map is missing; class spawns cannot be created.")
		return
	end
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

local function clearKing(occupant)
	for side, current in pairs(kingOccupants) do
		if current == occupant then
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

local function teleportToMarker(character, marker)
	if not character or not marker or not marker:IsA("BasePart") then
		return false
	end
	local destination = CFrame.new(marker.Position.X, 3, marker.Position.Z)
	local root = character:FindFirstChild("HumanoidRootPart")
	if root then
		root.CFrame = destination
	elseif character.PivotTo then
		character:PivotTo(destination)
	else
		return false
	end
	return true
end

local function isCellOccupied(cellName)
	for _, prison in pairs(prisoners) do
		if prison.CellName == cellName then
			return true
		end
	end
	return false
end

local function openCell(cellName)
	local door = cellDoors[cellName]
	if door then
		door.CanCollide = false
		door.Transparency = 0.65
	end
end

local function closeCell(cellName)
	local door = cellDoors[cellName]
	if door then
		door.CanCollide = true
		door.Transparency = 0.15
	end
end

local function initializeWorld()
	fields = {}
	local map = getMap()
	local fieldFolder = map and findPath(map, "Castle/Fields")
	if fieldFolder then
		for _, field in ipairs(fieldFolder:GetChildren()) do
			if field:IsA("Folder") then
				fields[field.Name] = { ReadyAt = 0 }
			end
		end
	end
	for _, name in ipairs({ "Field1", "Field2" }) do
		if not fields[name] then
			fields[name] = { ReadyAt = 0 }
			warn("[CastleGame] Missing field folder: Castle/Fields/" .. name)
		end
	end

	cellDoors = {}
	for _, cellName in ipairs({ "Cell1", "Cell2" }) do
		local door = map and findPath(map, "Castle/Dungeon/Cells/" .. cellName .. "/" .. cellName .. "Door")
		cellDoors[cellName] = door
		if not door then
			warn("[CastleGame] Missing cell door: " .. cellName .. "Door")
		else
			openCell(cellName)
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
		-- CharacterAdded can fire before Roblox parents the new character to
		-- Workspace. The character is still current, so initialize it now rather
		-- than skipping class stats, tools, and the death handler permanently.
		if not ok or not humanoid or player.Character ~= character then
			return
		end
		local current = states[player]
		if not current or current.ClassName ~= className then
			return
		end
		humanoid.MaxHealth = class.Health
		humanoid.Health = class.Health
		humanoid.WalkSpeed = class.WalkSpeed
		if prisoners[player] then
			local prison = prisoners[player]
			local inside = getMap() and findPath(getMap(), "Points/Dungeon/" .. prison.CellName .. "Inside")
			if inside then
				teleportToMarker(character, inside)
			end
			humanoid.WalkSpeed = 0
		end
		humanoid.JumpPower = class.JumpPower
		humanoid.DisplayName = player.Name .. " · " .. className
		character:SetAttribute("CastleClass", className)
		character:SetAttribute("CastleSide", class.Side)
		character:SetAttribute("CastleNPC", false)
		if humanoid.Died and not humanoid:GetAttribute("CastleGameDeathConnected") then
			humanoid:SetAttribute("CastleGameDeathConnected", true)
			humanoid.Died:Connect(function()
				handlePlayerDeath(player)
			end)
		end

		local backpackOk, backpack = pcall(function()
			return player:WaitForChild("Backpack")
		end)
		if not backpackOk or not backpack or not player.Parent then
			return
		end
		current = states[player]
		if not current or current.ClassName ~= className or player.Character ~= character then
			return
		end
		applyTools(player, character, backpack, className)
		playSound(player, "Equip")
		notify(player)
	end)
end

local function work(player)
	if not isActivePlayer(player) then
		return fail("You are dead or not in an active character.")
	end
	local state = states[player]
	if not state or state.ClassName ~= "Worker" then
		return fail("Only Workers can work the fields.")
	end
	if state.CarriedHarvest >= Config.Economy.CarryCapacity then
		return fail("Your harvest backpack is full. Deposit it first.")
	end
	local map = getMap()
	local workFolder = map and findPath(map, "Points/Work")
	if not workFolder then
		return fail("Work points are missing.")
	end
	local now = os.clock()
	local previous = lastAction[player] and lastAction[player].Work
	if previous and now - previous < Config.Economy.WorkCooldown then
		return fail("Please wait before working again.")
	end
	local bestMarker, bestField, bestDistance
	for _, marker in ipairs(workFolder:GetChildren()) do
		local fieldName = marker:GetAttribute("Field")
		if fieldName and fields[fieldName] then
			local distance = distanceToMarker(player, marker)
			if distance < (bestDistance or math.huge) then
				bestMarker, bestField, bestDistance = marker, fieldName, distance
			end
		end
	end
	if not bestMarker or bestDistance > Config.Economy.WorkRange then
		return fail("Stand next to a field work point.")
	end
	if now < fields[bestField].ReadyAt then
		return fail("This field is still growing.")
	end

	state.CarriedHarvest += Config.Economy.HarvestPerWork
	fields[bestField].ReadyAt = now + Config.Economy.GrowthDuration
	lastAction[player] = lastAction[player] or {}
	lastAction[player].Work = now
	playSound(player, "Work")
	notify(player)
	broadcast()
	return { Ok = true, Message = "Harvest collected.", CarriedHarvest = state.CarriedHarvest }
end

local function deposit(player)
	if not isActivePlayer(player) then
		return fail("You are dead or not in an active character.")
	end
	local state = states[player]
	if not state or state.ClassName ~= "Worker" then
		return fail("Only Workers can deposit harvest.")
	end
	if state.CarriedHarvest <= 0 then
		return fail("You have no harvest to deposit.")
	end
	local map = getMap()
	local marker = map and findPath(map, "Points/Work/HarvestDropoff")
	if not marker or distanceToMarker(player, marker) > Config.Economy.DepositRange then
		return fail("Stand next to the harvest dropoff.")
	end
	local now = os.clock()
	local previous = lastAction[player] and lastAction[player].Deposit
	if previous and now - previous < Config.Economy.DepositCooldown then
		return fail("Please wait before depositing again.")
	end
	local amount = state.CarriedHarvest
	state.CarriedHarvest = 0
	state.HarvestContributed = (state.HarvestContributed or 0) + amount
	resources.Kingdom += amount
	lastAction[player] = lastAction[player] or {}
	lastAction[player].Deposit = now
	playSound(player, "Deposit")
	broadcast()
	return { Ok = true, Message = "Harvest deposited.", Amount = amount, Resources = resources.Kingdom }
end

local function releaseAllPrisoners()
	local due = {}
	for player in pairs(prisoners) do
		table.insert(due, player)
	end
	for _, player in ipairs(due) do
		releasePrisoner(player, false)
	end
end

local function setDecreeForSide(side, decreeName)
	local decree = type(decreeName) == "string" and Config.Decrees.Types[decreeName] or nil
	if not decree or decree.Side ~= side then
		return false
	end
	decrees[side] = { Name = decreeName, ExpiresAt = os.clock() + decree.Duration }
	if decree.Effect == "Release" then
		releaseAllPrisoners()
	end
	return true
end

local function issueDecree(player, decreeName)
	if not isActivePlayer(player) then
		return fail("You are dead or not in an active character.")
	end
	local state = states[player]
	if not state then
		return fail("Player state is not initialized.")
	end
	local class = Config.Classes[state.ClassName]
	if not class.KingRole or class.KingRole ~= state.Side then
		return fail("Only a side king can issue decrees.")
	end
	local decree = type(decreeName) == "string" and Config.Decrees.Types[decreeName] or nil
	if not decree or decree.Side ~= state.Side then
		return fail("Unknown decree for this side.")
	end
	local markerPath = state.Side == "Kingdom" and "Points/Castle/DecreeBoardPlace" or "Points/Camp/BarbarianKingPlace"
	local marker = getMap() and findPath(getMap(), markerPath)
	if not marker or distanceToMarker(player, marker) > Config.Decrees.Range then
		return fail("Stand next to your decree board.")
	end
	local now = os.clock()
	local previous = lastAction[player] and lastAction[player].Decree
	if previous and now - previous < Config.Decrees.Cooldown then
		return fail("Please wait before issuing another decree.")
	end
	if not setDecreeForSide(state.Side, decreeName) then
		return fail("Unknown decree for this side.")
	end
	lastAction[player] = lastAction[player] or {}
	lastAction[player].Decree = now
	playSound(player, "Notice")
	broadcast()
	sendNotice(player, "Decree issued: " .. decree.Label)
	return { Ok = true, Message = decree.Label, Decree = decreeName }
end

local function nearestCellFront(player, range)
	local map = getMap()
	local bestName, bestMarker, bestDistance
	for _, cellName in ipairs({ "Cell1", "Cell2" }) do
		local marker = map and findPath(map, "Points/Dungeon/" .. cellName .. "Front")
		if marker then
			local distance = distanceToMarker(player, marker)
			if distance < (bestDistance or math.huge) then
				bestName, bestMarker, bestDistance = cellName, marker, distance
			end
		end
	end
	if bestDistance and bestDistance <= range then
		return bestName, bestMarker, bestDistance
	end
	return nil
end

local function findArrestTarget(cellMarker, guard)
	local bestTarget, bestDistance
	for _, target in ipairs(Players:GetPlayers()) do
		local state = states[target]
		if target ~= guard and state and state.Side == "Barbarians" and not prisoners[target] then
			local distance = distanceToMarker(target, cellMarker)
			if distance <= Config.Dungeon.TargetRange and distance < (bestDistance or math.huge) then
				bestTarget, bestDistance = target, distance
			end
		end
	end
	return bestTarget
end

local function arrestPlayer(target, cellName)
	if prisoners[target] then
		return false
	end
	local map = getMap()
	local inside = map and findPath(map, "Points/Dungeon/" .. cellName .. "Inside")
	if not inside then
		return false
	end
	prisoners[target] = {
		CellName = cellName,
		ReleasedAt = os.clock() + Config.Dungeon.SentenceDuration,
	}
	clearKing(target)
	teleportToMarker(getCharacter(target), inside)
	local humanoid = getHumanoid(target)
	if humanoid then
		humanoid.WalkSpeed = 0
	end
	closeCell(cellName)
	sendNotice(target, "You were arrested and placed in " .. cellName .. ".")
	broadcast()
	return true
end

local function arrest(player)
	if not isActivePlayer(player) then
		return fail("You are dead or not in an active character.")
	end
	local state = states[player]
	if not state or state.ClassName ~= "Guard" then
		return fail("Only Guards can arrest players.")
	end
	local cellName, marker = nearestCellFront(player, Config.Dungeon.ArrestRange)
	if not cellName then
		return fail("Stand next to a cell entrance.")
	end
	local target = findArrestTarget(marker, player)
	if not target then
		return fail("No eligible player is near this cell.")
	end
	if not arrestPlayer(target, cellName) then
		return fail("The arrest could not be completed.")
	end
	playSound(player, "Door")
	return { Ok = true, Message = "Player arrested.", Cell = cellName }
end

releasePrisoner = function(player, automatic)
	local prison = prisoners[player]
	if not prison then
		return false
	end
	prisoners[player] = nil
	local map = getMap()
	local front = map and findPath(map, "Points/Dungeon/" .. prison.CellName .. "Front")
	if player.Parent and player.Character then
		teleportToMarker(player.Character, front)
	end
	local state = states[player]
	local humanoid = getHumanoid(player)
	if state and humanoid then
		humanoid.WalkSpeed = Config.Classes[state.ClassName].WalkSpeed
	end
	if not isCellOccupied(prison.CellName) then
		openCell(prison.CellName)
	end
	if not automatic then
		sendNotice(player, "You were released from " .. prison.CellName .. ".")
	end
	playSound(player, "Door")
	broadcast()
	return true
end

local function release(player)
	if not isActivePlayer(player) then
		return fail("You are dead or not in an active character.")
	end
	local state = states[player]
	if not state or state.ClassName ~= "Guard" then
		return fail("Only Guards can release prisoners.")
	end
	local cellName = nearestCellFront(player, Config.Dungeon.ReleaseRange)
	if not cellName then
		return fail("Stand next to a cell entrance.")
	end
	for target, prison in pairs(prisoners) do
		if prison.CellName == cellName then
			releasePrisoner(target, false)
			return { Ok = true, Message = "Prisoner released.", Cell = cellName }
		end
	end
	return fail("There is no prisoner in this cell.")
end

handlePlayerDeath = function(player)
	if prisoners[player] then
		releasePrisoner(player, true)
	end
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
	if prisoners[player] then
		return fail("You must be released before changing class.")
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
			if occupant:GetAttribute("CastleNPC") and occupant:GetAttribute("CastleBot") then
				-- A real player takes over the role from a bot. The bot module
				-- observes the destroyed model and does not respawn that king.
				occupant:SetAttribute("CastleKingTakenOver", true)
				clearKing(occupant)
				occupant:Destroy()
			else
				return fail("This king role is already occupied.")
			end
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
	states[player] = {
		ClassName = className,
		Side = class.Side,
		CarriedHarvest = previous and previous.CarriedHarvest or 0,
		HarvestContributed = previous and previous.HarvestContributed or 0,
	}
	player:SetAttribute("CastleClass", className)
	setPlayerSide(player, class.Side)
	if class.KingRole then
		kingOccupants[class.KingRole] = player
	end
	lastClassChange[player] = now
	notify(player)
	sendNotice(player, "Class selected: " .. className)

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
	states[player] = { ClassName = className, Side = class.Side, CarriedHarvest = 0, HarvestContributed = 0 }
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

local function updateTimers()
	local now = os.clock()
	local duePrisoners = {}
	for player, prison in pairs(prisoners) do
		if now >= prison.ReleasedAt then
			table.insert(duePrisoners, player)
		end
	end
	for _, player in ipairs(duePrisoners) do
		releasePrisoner(player, true)
	end
	local decreeChanged = false
	for side, decree in pairs(decrees) do
		if decree and now >= decree.ExpiresAt then
			decrees[side] = nil
			decreeChanged = true
		end
	end
	if decreeChanged then
		broadcast()
	end
end

local function start()
	if started then
		return
	end
	setupRemotes()
	ensureTeams()
	ensureRuntimeSpawns()
	initializeWorld()

	remoteFunctions.SelectClass.OnServerInvoke = function(player, className)
		if not states[player] then
			initializePlayer(player)
		end
		return selectClass(player, className)
	end
	remoteFunctions.GetState.OnServerInvoke = function(player)
		return publicState(player)
	end
	remoteFunctions.Work.OnServerInvoke = function(player)
		if not states[player] then initializePlayer(player) end
		return work(player)
	end
	remoteFunctions.Deposit.OnServerInvoke = function(player)
		if not states[player] then initializePlayer(player) end
		return deposit(player)
	end
	remoteFunctions.IssueDecree.OnServerInvoke = function(player, decreeName)
		if not states[player] then initializePlayer(player) end
		return issueDecree(player, decreeName)
	end
	remoteFunctions.Arrest.OnServerInvoke = function(player)
		if not states[player] then initializePlayer(player) end
		return arrest(player)
	end
	remoteFunctions.Release.OnServerInvoke = function(player)
		if not states[player] then initializePlayer(player) end
		return release(player)
	end

	Players.PlayerAdded:Connect(initializePlayer)
	Players.PlayerRemoving:Connect(function(player)
		clearKing(player)
		if prisoners[player] then
			local cellName = prisoners[player].CellName
			prisoners[player] = nil
			if not isCellOccupied(cellName) then
				openCell(cellName)
			end
		end
		states[player] = nil
		initializedPlayers[player] = nil
		lastClassChange[player] = nil
		lastAction[player] = nil
	end)
	for _, player in ipairs(Players:GetPlayers()) do
		initializePlayer(player)
	end
	RunService.Heartbeat:Connect(updateTimers)
	started = true
end

return {
	start = start,
	selectClass = selectClass,
	getState = publicState,
	work = work,
	deposit = deposit,
	issueDecree = issueDecree,
	arrest = arrest,
	release = release,
	-- Server-only API used by the combat and bot modules. None of these
	-- functions or tables are exposed to clients.
	Config = Config,
	kingOccupants = kingOccupants,
	getMap = getMap,
	getFields = function() return fields end,
	getResources = function() return resources end,
	getDecrees = function() return decrees end,
	findPath = findPath,
	getRoot = getRoot,
	getCharacter = getCharacter,
	getHumanoid = getHumanoid,
	distanceToMarker = distanceToMarker,
	teleportToMarker = teleportToMarker,
	broadcast = broadcast,
	sendNotice = sendNotice,
	clearKing = clearKing,
	setDecreeForSide = setDecreeForSide,
	playSound = playSound,
	setSoundPlayer = function(handler)
		soundPlayer = handler
		soundWarningShown = false
	end,
}
