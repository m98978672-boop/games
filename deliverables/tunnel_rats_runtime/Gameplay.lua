--!strict
-- Server-side world systems for the retained Tunnel Rats template.
-- All damage, interactions and enemy decisions are made here, never trusted from clients.
local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local CollectionService = game:GetService("CollectionService")
local RunService = game:GetService("RunService")
local PathfindingService = game:GetService("PathfindingService")
local TweenService = game:GetService("TweenService")

local Shared = require(ReplicatedStorage:WaitForChild("TunnelRatsShared"))
local Character = require(ReplicatedStorage:WaitForChild("TunnelRatsCharacter"))
local configOk, configModule = pcall(function()
	return require(ReplicatedStorage:WaitForChild("GameConfig"))
end)
local GameConfig: any = configOk and type(configModule) == "table" and configModule or {}
local Game = {}

local gameEvent: RemoteEvent
local shootRemote: RemoteEvent
local onEnding: ((Player, number) -> ())? = nil
local enemiesFolder: Folder
local started = false
local enemySerial = 0
local endingActive = false
local lastShot: { [number]: number } = {}
local lastHeal: { [number]: number } = {}
local lastEnemyShot: { [string]: number } = {}
local trapCooldown: { [string]: number } = {}
local scareCooldown: { [string]: number } = {}
local spawnedEnemies: { Model } = {}
local shootConnected = false
local terrainApplied = false
local collectedNotes: { [number]: boolean } = {}
local c4Deadline = 0
local c4Planter: Player? = nil
local extractionDeadline = 0
local helicopterArrived = false
local helicopterHome: CFrame? = nil
local helicopterHiddenPivot: CFrame? = nil
local falseExitPending = false
local pickupHomes: { [Model]: CFrame } = {}
local pickupCollision: { [Model]: { [BasePart]: boolean } } = {}
local lootInstances: { [BasePart]: Model } = {}
local trapLidHomes: { [BasePart]: CFrame } = {}
local cursedHeart: Model? = nil
local cursedHeartHome: CFrame? = nil
local cursedHeartDestroyed = false
local hatchHome: CFrame? = nil
local escapeDoorCollision: { [BasePart]: boolean } = {}
local promptEnabled: { [ProximityPrompt]: boolean } = {}
local scareEnabled: { [BasePart]: boolean } = {}
local noteReadStates: { [Model]: { Read: any } } = {}
local damageZoneCooldown: { [string]: number } = {}
local damageZoneConnected: { [BasePart]: boolean } = {}
local trapLidCollision: { [BasePart]: boolean } = {}
local secretDoorStates: { [BasePart]: { CanCollide: boolean, CanQuery: boolean, Transparency: number } } = {}
local blastStates: { [BasePart]: number } = {}
local enemyNoise: { [number]: { Position: Vector3, Time: number, Radius: number } } = {}
local rareMonsterClock = 0
local patrolWaypoints: { BasePart } = {}
local patrolWaypointsReady = false
local lifecycleSerial = 0
local worldTweens: { [Instance]: any } = {}

local function isPlaying(): boolean
	return Workspace:GetAttribute("TunnelRatsGameState") == "Playing"
end

local function configNumber(group: string, key: string, fallback: number): number
	local values = type(GameConfig) == "table" and GameConfig[group]
	local value = type(values) == "table" and tonumber(values[key])
	return value ~= nil and value or fallback
end

local function ensureFolder(parent: Instance, name: string): Folder
	local existing = parent:FindFirstChild(name)
	if existing and existing:IsA("Folder") then
		return existing :: Folder
	end
	local folder = Instance.new("Folder")
	folder.Name = name
	folder.Parent = parent
	return folder
end

local function entranceHatch(): BasePart?
	local surface = Workspace:FindFirstChild("Map_Surface")
	local entrance = surface and surface:FindFirstChild("TunnelEntrance")
	local lid = entrance and entrance:FindFirstChild("HatchLid")
	return lid and lid:IsA("BasePart") and lid or nil
end

local function captureCursedHeart(model: Model)
	if cursedHeart ~= model then
		cursedHeart = model
		cursedHeartHome = nil
		cursedHeartDestroyed = model:GetAttribute("Destroyed") == true
	end
	if cursedHeartHome == nil then
		local ok, pivot = pcall(function()
			return model:GetPivot()
		end)
		if ok then
			cursedHeartHome = pivot
		end
	end
end

local function pivotModel(model: Model, pivot: CFrame): boolean
	local ok, pivotError = pcall(function()
		if model.PrimaryPart == nil then
			model.PrimaryPart = model:FindFirstChildOfClass("BasePart")
		end
		model:PivotTo(pivot)
	end)
	if not ok then
		warn("[TunnelRats] Could not move model " .. model.Name .. ": " .. tostring(pivotError))
	end
	return ok
end

local function captureWorldState()
	for _, descendant in ipairs(Workspace:GetDescendants()) do
		if descendant:IsA("Model") and CollectionService:HasTag(descendant, "CursedHeart") then
			captureCursedHeart(descendant)
		end
		if descendant:IsA("ProximityPrompt") and promptEnabled[descendant] == nil then
			promptEnabled[descendant] = descendant.Enabled
		elseif descendant:IsA("BasePart") then
			if CollectionService:HasTag(descendant, "ScareTrigger") and scareEnabled[descendant] == nil then
				scareEnabled[descendant] = descendant:GetAttribute("Enabled") ~= false
			end
			if descendant:GetAttribute("Breakable") == true and secretDoorStates[descendant] == nil then
				secretDoorStates[descendant] = {
					CanCollide = descendant.CanCollide,
					CanQuery = descendant.CanQuery,
					Transparency = descendant.Transparency,
				}
			end
			if descendant.Name == "BlastZone" and blastStates[descendant] == nil then
				blastStates[descendant] = descendant.Transparency
			end
			if descendant:GetAttribute("OpensOnC4") == true or descendant.Name:match("^C4EscapeDoor_Plank") then
				if escapeDoorCollision[descendant] == nil then
					escapeDoorCollision[descendant] = descendant.CanCollide
				end
			end
		elseif descendant:IsA("Model") and tonumber(descendant:GetAttribute("NoteIndex")) ~= nil then
			if noteReadStates[descendant] == nil then
				noteReadStates[descendant] = { Read = descendant:GetAttribute("Read") }
			end
		end
	end
	local hatch = entranceHatch()
	if hatch and hatchHome == nil then
		hatchHome = hatch.CFrame
	end
end

local function setEscapeDoors(open: boolean)
	for _, descendant in ipairs(Workspace:GetDescendants()) do
		if descendant:IsA("BasePart") and (descendant:GetAttribute("OpensOnC4") == true or descendant.Name:match("^C4EscapeDoor_Plank")) then
			if escapeDoorCollision[descendant] == nil then
				escapeDoorCollision[descendant] = descendant.CanCollide
			end
			descendant.CanCollide = not open
		end
	end
end

local function playWorldTween(instance: Instance, tween: any)
	local previous = worldTweens[instance]
	if previous then
		pcall(function()
			previous:Cancel()
		end)
	end
	worldTweens[instance] = tween
	tween.Completed:Connect(function()
		if worldTweens[instance] == tween then
			worldTweens[instance] = nil
		end
	end)
	tween:Play()
end

local function setHelicopterHidden(helicopter: Model)
	if helicopterHome == nil then
		local ok, pivot = pcall(function()
			return helicopter:GetPivot()
		end)
		if ok then
			helicopterHome = pivot
		end
	end
	if helicopterHiddenPivot == nil and helicopterHome then
		-- Keep the authored orientation, but move the whole model below the
		-- playable map.  This pivot is also used after every lobby reset.
		helicopterHiddenPivot = helicopterHome * CFrame.new(0, -100, 0)
	end
	if helicopterHiddenPivot then
		helicopter:PivotTo(helicopterHiddenPivot)
	end
	helicopter:SetAttribute("State", "Hidden")
end

local function playerFromHit(hit: BasePart): Player?
	local model = hit:FindFirstAncestorOfClass("Model")
	return model and Players:GetPlayerFromCharacter(model) or nil
end

local function rootOf(player: Player): BasePart?
	local character = player.Character
	return character and (character:FindFirstChild("HumanoidRootPart") :: BasePart?) or nil
end

local function humanoidOf(player: Player): Humanoid?
	local character = player.Character
	return character and character:FindFirstChildOfClass("Humanoid") or nil
end

-- All player teleports go through the same root pivot and collision check.
-- surfaceCFrame is the top of the supporting floor, not a trigger's center.
local function pivotPlayerToSurface(player: Player, surfaceCFrame: CFrame): boolean
	local character = player.Character
	if not character then
		return false
	end
	return Character.PivotToRoot(character, Character.GetRootCFrameAbove(character, surfaceCFrame))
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

local function prepareTool(tool: Tool): boolean
	tool.RequiresHandle = true
	tool.CanBeDropped = false
	local handle = tool:FindFirstChild("Handle")
	if handle and not handle:IsA("BasePart") then
		handle = nil
	end
	if not handle then
		handle = Instance.new("Part")
		handle.Name = "Handle"
		handle.Size = Vector3.new(0.5, 0.5, 0.5)
		handle.Parent = tool
	end
	tool.PrimaryPart = handle
	for _, descendant in ipairs(tool:GetDescendants()) do
		if descendant:IsA("BasePart") then
			descendant.Anchored = false
			descendant.CanCollide = false
			descendant.CanTouch = false
			descendant.CanQuery = false
			descendant.Massless = true
		end
	end
	local connected: { [BasePart]: boolean } = { [handle] = true }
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

local function giveTool(player: Player, name: string)
	if name == "OldPaperMap" and player:GetAttribute("HasOldMap") ~= true then
		return
	end
	if findTool(player, name) then
		return
	end
	local template = ReplicatedStorage:FindFirstChild("Assets")
		and ReplicatedStorage:FindFirstChild("Assets"):FindFirstChild("Tools")
		and ReplicatedStorage:FindFirstChild("Assets"):FindFirstChild("Tools"):FindFirstChild(name)
	if not template or not template:IsA("Tool") then
		return
	end
	task.spawn(function()
		local backpack = player:FindFirstChildOfClass("Backpack") or player:WaitForChild("Backpack", 5)
		if not backpack or findTool(player, name) then
			return
		end
		if name == "OldPaperMap" and player:GetAttribute("HasOldMap") ~= true then
			return
		end
		local tool = template:Clone()
		tool.Name = name
		if not prepareTool(tool) then
			tool:Destroy()
			return
		end
		tool:SetAttribute("TunnelRatsGear", name)
		tool.Parent = backpack
	end)
end

local function setTeamAttribute(key: string, value: any)
	Workspace:SetAttribute("TunnelRatsTeam_" .. key, value)
	for _, player in ipairs(Players:GetPlayers()) do
		player:SetAttribute(key, value)
	end
	if gameEvent then
		gameEvent:FireAllClients("InventoryChanged", key, value)
	end
end

local function syncNotes()
	local count = 0
	for index = 1, 3 do
		local owned = collectedNotes[index] == true
		if owned then
			count += 1
		end
		setTeamAttribute("RitualNote_" .. index, owned)
	end
	setTeamAttribute("RitualNotes", count)
end

local function nearestPlayer(position: Vector3, maxDistance: number): (Player?, BasePart?, number)
	local bestPlayer: Player? = nil
	local bestRoot: BasePart? = nil
	local bestDistance = maxDistance
	for _, player in ipairs(Players:GetPlayers()) do
		local root = rootOf(player)
		local humanoid = humanoidOf(player)
		if root and humanoid and humanoid.Health > 0 then
			local distance = (root.Position - position).Magnitude
			if distance <= bestDistance then
				bestPlayer, bestRoot, bestDistance = player, root, distance
			end
		end
	end
	return bestPlayer, bestRoot, bestDistance
end

local function damagePlayer(player: Player, amount: number, source: string)
	if not isPlaying() then
		return
	end
	if type(amount) ~= "number" or amount ~= amount or amount <= 0 then
		return
	end
	local humanoid = humanoidOf(player)
	if humanoid == nil or humanoid.Health <= 0 then
		return
	end
	humanoid:TakeDamage(math.min(amount, 100))
	if gameEvent then
		gameEvent:FireClient(player, "PlayerHurt", amount, source)
	end
end

local function disablePromptsUnder(model: Model)
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("ProximityPrompt") then
			descendant.Enabled = false
		end
	end
end

local function findTaggedAncestor(instance: Instance?, tag: string): Instance?
	local current = instance
	while current do
		if CollectionService:HasTag(current, tag) then
			return current
		end
		current = current.Parent
	end
	return nil
end

local function breakSecretDoor(door: BasePart, player: Player)
	if not door.Parent or door:GetAttribute("Breakable") ~= true or door:GetAttribute("Broken") == true then
		return
	end
	local hits = (tonumber(door:GetAttribute("Hits")) or 0) + 1
	door:SetAttribute("Hits", hits)
	if hits < (tonumber(door:GetAttribute("HitsToBreak")) or 1) then
		return
	end
	door:SetAttribute("Broken", true)
	door.CanCollide = false
	door.CanQuery = false
	door.Transparency = 1
	local owner = door:FindFirstAncestorOfClass("Model")
	if owner then
		owner:SetAttribute("Broken", true)
	end
	for _, descendant in ipairs(door:GetDescendants()) do
		if descendant:IsA("ProximityPrompt") then
			descendant.Enabled = false
		end
	end
	if gameEvent then
		gameEvent:FireAllClients("SecretDoorBroken", door.Name, player.UserId)
	end
end

local function setRescuePrompt(model: Model?, enabled: boolean)
	if not model then
		return
	end
	local anchor = model:FindFirstChild("RescueAnchor", true)
	if not anchor then
		return
	end
	for _, descendant in ipairs(anchor:GetDescendants()) do
		if descendant:IsA("ProximityPrompt") then
			descendant.Enabled = enabled
			descendant.HoldDuration = 2
		end
	end
	if not enabled then
		-- A rescued pit is no longer a rescue objective.
		model:SetAttribute("RescueAvailable", false)
	end
end

local function pitVictim(model: Model, rescuer: Player): (Player?, BasePart?, Humanoid?)
	local zone = model:FindFirstChild("DamageZone", true)
	if not zone or not zone:IsA("BasePart") then
		return nil, nil, nil
	end
	local radius = math.max(zone.Size.X, zone.Size.Z) * 0.75 + 2
	for _, player in ipairs(Players:GetPlayers()) do
		if player ~= rescuer then
			local root = rootOf(player)
			local humanoid = humanoidOf(player)
			if root and humanoid and humanoid.Health > 0
				and (root.Position - zone.Position).Magnitude <= radius
				and math.abs(root.Position.Y - zone.Position.Y) <= zone.Size.Y + 4 then
				return player, root, humanoid
			end
		end
	end
	return nil, nil, nil
end

local function damageZoneTouch(zone: BasePart, hit: BasePart)
	if not isPlaying() then
		return
	end
	local model = zone:FindFirstAncestorOfClass("Model")
	if not model or model:GetAttribute("TrapType") ~= "PunjiPit" or model:GetAttribute("Armed") ~= false then
		return
	end
	if zone.Parent == nil then
		return
	end
	local player = playerFromHit(hit)
	if not player then
		return
	end
	local key = zone.Name .. ":" .. player.UserId
	local now = os.clock()
	if now - (damageZoneCooldown[key] or 0) < 1 then
		return
	end
	damageZoneCooldown[key] = now
	local amount = tonumber(zone:GetAttribute("Damage")) or tonumber(model:GetAttribute("Damage")) or 60
	damagePlayer(player, amount, "PunjiPit")
end

local function animateTrapLid(model: Model, opening: boolean)
	local lid = model:FindFirstChild("Lid", true) or model:FindFirstChild("TrapLid", true) or model:FindFirstChild("HatchLid", true)
	if lid and lid:IsA("BasePart") then
		if trapLidHomes[lid] == nil then
			trapLidHomes[lid] = lid.CFrame
			trapLidCollision[lid] = lid.CanCollide
		end
		local home = trapLidHomes[lid]
		-- Opening a pit must remove its floor collision.  Merely moving the
		-- lid upwards leaves an invisible ceiling above the player's head.
		lid.CanCollide = not opening and trapLidCollision[lid] or false
		local target = opening and (home + Vector3.new(0, 2.5, 0)) or home
		local tween = TweenService:Create(lid, TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
			CFrame = target,
		})
		playWorldTween(lid, tween)
	end
end

local function proceduralizeMap()
	-- Keep the reliable authored geometry. Procedural variation is deliberately
	-- limited to non-colliding debris, loot odds and encounter placement so a bad
	-- seed cannot make the tunnel unreadable or trap the players inside a wall.
	local seed = Workspace:GetAttribute("TunnelRatsMapSeed")
	if type(seed) ~= "number" then
		seed = math.random(1, 2147483646)
		Workspace:SetAttribute("TunnelRatsMapSeed", seed)
	end
	Workspace:SetAttribute("TunnelRatsSectorCount", 3)
	Workspace:SetAttribute("TunnelRatsMapGeneration", "ThreeSector-Stable-v1")
	local rng = Random.new(seed)
	local roots = {
		Workspace:FindFirstChild("Map_Tunnels"),
		Workspace:FindFirstChild("Map_Underwater"),
		Workspace:FindFirstChild("Map_Extraction"),
	}
	for sectorIndex, root in ipairs(roots) do
		if root then
			root:SetAttribute("ProceduralSeed", rng:NextInteger(1, 2147483646))
			root:SetAttribute("SectorIndex", sectorIndex)
			local oldDetails = root:FindFirstChild("ProceduralDetails")
			if oldDetails then
				oldDetails:Destroy()
			end
			local details = ensureFolder(root, "ProceduralDetails")
			local candidates: { BasePart } = {}
			for _, descendant in ipairs(root:GetDescendants()) do
				if descendant:IsA("BasePart") and descendant.Anchored and descendant.Size.Y >= 1 then
					table.insert(candidates, descendant)
				end
			end
			if #candidates > 0 then
				for index = 1, 8 do
					local anchor = candidates[rng:NextInteger(1, #candidates)]
					local debris = Instance.new("Part")
					debris.Name = "Debris_" .. index
					debris.Size = Vector3.new(rng:NextNumber() * 0.5 + 0.2, 0.12, rng:NextNumber() * 0.7 + 0.25)
					debris.CFrame = anchor.CFrame * CFrame.new(
						rng:NextNumber() * 2 - 1,
						anchor.Size.Y * 0.5 + 0.08,
						rng:NextNumber() * 2 - 1
					)
					debris.Color = Color3.fromRGB(70, 58, 42)
					debris.Material = Enum.Material.Ground
					debris.Anchored = true
					debris.CanCollide = false
					debris.CanQuery = false
					debris.CastShadow = false
					debris.Parent = details
				end
			end
		end
	end
	for _, loot in ipairs(CollectionService:GetTagged("LootSpawn")) do
		loot:SetAttribute("ProceduralChance", rng:NextNumber())
	end
end

local LOOT_TEMPLATES = {
	Ammo = "AmmoBox",
	Battery = "BatteryPickup",
	Medkit = "MedkitPickup",
	OldPaperMap = "OldPaperMap_Pickup",
}

local function setupLoot()
	local assets = ReplicatedStorage:FindFirstChild("Assets")
	local pickups = assets and assets:FindFirstChild("Pickups")
	if not pickups or not pickups:IsA("Folder") then
		warn("[TunnelRats] Pickup templates are unavailable; authored loot markers will remain empty")
		return
	end
	for _, marker in ipairs(CollectionService:GetTagged("LootSpawn")) do
		if marker:IsA("BasePart") and marker.Parent and lootInstances[marker] == nil then
			local lootType = marker:GetAttribute("LootType")
			local templateName = type(lootType) == "string" and LOOT_TEMPLATES[lootType] or nil
			local template = templateName and pickups:FindFirstChild(templateName)
			local chance = tonumber(marker:GetAttribute("Chance")) or 1
			local roll = tonumber(marker:GetAttribute("ProceduralChance"))
			if template and template:IsA("Model") and (roll == nil or roll <= chance) then
				local pickup = template:Clone() :: Model
				pickup.Name = template.Name
				pickup.Parent = marker
				pickup:SetAttribute("LootSpawn", marker.Name)
				if pivotModel(pickup, marker.CFrame) then
					-- The source templates contain a mixture of anchored and
					-- welded parts.  Anchor the complete clone after pivoting so
					-- it cannot drift away from its authored spawn marker.
					for _, descendant in ipairs(pickup:GetDescendants()) do
						if descendant:IsA("BasePart") then
							descendant.Anchored = true
						end
					end
					lootInstances[marker] = pickup
					marker:SetAttribute("LootSpawned", true)
				else
					pickup:Destroy()
					warn("[TunnelRats] Could not place loot from marker " .. marker.Name)
				end
			end
		end
	end
end

local function ensureTraps()
	local traps = Workspace:FindFirstChild("Traps")
	if traps == nil then
		return
	end
	local existing: { Model } = {}
	for _, child in ipairs(traps:GetChildren()) do
		if child:IsA("Model") and CollectionService:HasTag(child, "Trap") then
			table.insert(existing, child)
		end
	end
	local positions = {
		CFrame.new(160, -28.75, 0),
		CFrame.new(330, -28.75, 0),
	}
	local templates = { "Trap_Tripwire_1", "Trap_PunjiPit_1" }
	local added = 0
	for index = #existing + 1, 8 do
		added += 1
		local template = traps:FindFirstChild(templates[added] or "Trap_Tripwire_1")
		local position = positions[added] or positions[1]
		if template and template:IsA("Model") then
			local clone = template:Clone() :: Model
			clone.Name = "Trap_Procedural_" .. index
			local reference = clone:FindFirstChild("TouchTrigger", true)
			local delta = reference and (position.Position - reference.CFrame.Position) or Vector3.zero
			for _, descendant in ipairs(clone:GetDescendants()) do
				if descendant:IsA("BasePart") then
					descendant.CFrame += delta
					if descendant.Name == "TouchTrigger" then
						descendant.Anchored = true
						CollectionService:AddTag(descendant, "TrapTrigger")
					elseif descendant.Name == "DamageZone" then
						CollectionService:AddTag(descendant, "DamageZone")
					elseif descendant.Name == "Grenade_Body" then
						CollectionService:AddTag(descendant, "DefusePoint")
					end
				end
			end
			clone.Parent = traps
			CollectionService:AddTag(clone, "Trap")
			clone:SetAttribute("TrapId", clone.Name)
			table.insert(existing, clone)
		end
	end
	for index, model in ipairs(existing) do
		for _, descendant in ipairs(model:GetDescendants()) do
			if descendant:IsA("BasePart") then
				descendant.Anchored = true
			end
		end
		model:SetAttribute("TrapId", model:GetAttribute("TrapId") or model.Name)
		if model:GetAttribute("Armed") == nil then
			model:SetAttribute("Armed", true)
		end
		if model:GetAttribute("Damage") == nil then
			model:SetAttribute("Damage", 40)
		end
		model:SetAttribute("TrapIndex", index)
	end
	Workspace:SetAttribute("TunnelRatsTrapCount", #existing)
end

local enemyBrain: (Model, Humanoid, BasePart, BasePart) -> () = function() end
local enemyShoot: (Model, BasePart, Player, BasePart) -> () = function() end

local function spawnEnemyAt(spawn: BasePart, forcedType: string?): Model?
	if not isPlaying() then
		return nil
	end
	local templateName = forcedType or spawn:GetAttribute("EnemyType") or "NPC_Vietcong"
	local enemies = ServerStorage:FindFirstChild("Enemies")
	local template = enemies and enemies:FindFirstChild(templateName)
	if template == nil or not template:IsA("Model") then
		return nil
	end
	enemySerial += 1
	local model = template:Clone() :: Model
	model.Name = templateName .. "_" .. enemySerial
	model.PrimaryPart = model:FindFirstChild("HumanoidRootPart")
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("BasePart") then
			descendant.Anchored = false
			descendant.CanCollide = descendant == model.PrimaryPart
		end
	end
	local humanoid = model:FindFirstChildOfClass("Humanoid")
	local root = model.PrimaryPart
	if humanoid == nil or root == nil then
		model:Destroy()
		return nil
	end
	local monster = templateName == "Monster_TunnelHorror"
	humanoid.MaxHealth = monster and configNumber("Monster", "Health", 100000) or configNumber("Vietcong", "Health", 100)
	humanoid.Health = humanoid.MaxHealth
	humanoid.WalkSpeed = monster and configNumber("Monster", "ChaseSpeed", 19) or configNumber("Vietcong", "WalkSpeed", 9)
	humanoid.JumpPower = 0
	humanoid.AutoJumpEnabled = false
	model.Parent = ensureFolder(Workspace, "Enemies")
	if not Character.PivotToSpawn(model, spawn) then
		model:Destroy()
		return nil
	end
	model:SetAttribute("TunnelRatsEnemy", true)
	-- The authored Animation IDs are empty in this template. Default R6
	-- locomotion is the explicit fallback; no empty animation is played.
	model:SetAttribute("TunnelRatsAnimationFallback", "DefaultR6Locomotion")
	model:SetAttribute("EnemyType", templateName)
	model:SetAttribute("EnemyId", enemySerial)
	table.insert(spawnedEnemies, model)
	lastEnemyShot[model.Name] = 0
	model:SetAttribute("StunnedUntil", 0)
	model:SetAttribute("FlashlightStunCooldown", 0)
	if gameEvent then
		gameEvent:FireAllClients("MonsterEvent", monster and "Spawn" or "EnemySpawn", model.Name)
	end
	humanoid.Died:Connect(function()
		if gameEvent then
			gameEvent:FireAllClients("EnemyDied", model.Name, templateName)
		end
		task.delay(5, function()
			if model.Parent then
				model:Destroy()
			end
		end)
	end)
	task.spawn(function()
		enemyBrain(model, humanoid, root, spawn)
	end)
	return model
end

local function patrolPoints(): { BasePart }
	if not patrolWaypointsReady then
		patrolWaypointsReady = true
		for _, point in ipairs(CollectionService:GetTagged("PatrolWaypoint")) do
			if point:IsA("BasePart") then
				table.insert(patrolWaypoints, point)
			end
		end
	end
	return patrolWaypoints
end

local function nextPatrolDestination(model: Model, root: BasePart, spawn: BasePart): Vector3
	local points = patrolPoints()
	if #points == 0 then
		return spawn.Position + Vector3.new(0, 3, 0)
	end
	local targetName = model:GetAttribute("PatrolTarget")
	local target: BasePart? = nil
	if type(targetName) == "string" then
		for _, point in ipairs(points) do
			if point.Name == targetName then
				target = point
				break
			end
		end
	end
	if target and (root.Position - target.Position).Magnitude > 3 then
		return target.Position + Vector3.new(0, 3, 0)
	end
	local nearest: BasePart? = nil
	local nearestDistance = math.huge
	for _, point in ipairs(points) do
		local distance = (root.Position - point.Position).Magnitude
		if distance < nearestDistance then
			nearest, nearestDistance = point, distance
		end
	end
	if not nearest then
		return spawn.Position + Vector3.new(0, 3, 0)
	end
	if nearestDistance > 3 and not target then
		model:SetAttribute("PatrolTarget", nearest.Name)
		return nearest.Position + Vector3.new(0, 3, 0)
	end
	-- Follow the authored waypoint graph instead of walking through walls.
	local links = tostring(nearest:GetAttribute("Links") or "")
	local candidates: { BasePart } = {}
	for nodeName in string.gmatch(links, "[^,]+") do
		for _, point in ipairs(points) do
			if point:GetAttribute("Node") == nodeName and point ~= nearest then
				table.insert(candidates, point)
			end
		end
	end
	local nextPoint = target
	if #candidates > 0 then
		nextPoint = candidates[math.random(#candidates)]
	elseif #points > 1 then
		nextPoint = points[math.random(#points)]
	end
	if nextPoint then
		model:SetAttribute("PatrolTarget", nextPoint.Name)
		return nextPoint.Position + Vector3.new(0, 3, 0)
	end
	return nearest.Position + Vector3.new(0, 3, 0)
end

local function enemyHasLineOfSight(model: Model, root: BasePart, target: Player, targetRoot: BasePart): boolean
	local origin = root.Position + Vector3.new(0, 2, 0)
	local destination = targetRoot.Position + Vector3.new(0, 1.5, 0)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { model, target.Character }
	params.IgnoreWater = true
	local ok, hit = pcall(function()
		return Workspace:Raycast(origin, (destination - origin).Unit * (destination - origin).Magnitude, params)
	end)
	if not ok or not hit or not hit.Instance then
		-- The mock and some terrain configurations do not expose a raycast;
		-- distance/perception still works there, while a real obstruction wins.
		return not ok or hit == nil
	end
	if hit.Instance == targetRoot or hit.Instance:IsDescendantOf(targetRoot) then
		return true
	end
	if target.Character and hit.Instance:IsDescendantOf(target.Character) then
		return true
	end
	return false
end

local function findEnemyTarget(model: Model, root: BasePart): (Player?, BasePart?, number)
	local monster = model:GetAttribute("EnemyType") == "Monster_TunnelHorror"
	local bestPlayer: Player? = nil
	local bestRoot: BasePart? = nil
	local bestDistance = math.huge
	for _, player in ipairs(Players:GetPlayers()) do
		local targetRoot = rootOf(player)
		local humanoid = humanoidOf(player)
		if targetRoot and humanoid and humanoid.Health > 0 then
			local distance = (targetRoot.Position - root.Position).Magnitude
			local vision = monster and 42 or configNumber("Vietcong", "VisionRange", 45)
			if player:GetAttribute("TunnelRatsFlashlightOn") == true then
				vision += monster and 28 or 10
			end
			if distance <= vision and enemyHasLineOfSight(model, root, player, targetRoot) then
				if distance < bestDistance then
					bestPlayer, bestRoot, bestDistance = player, targetRoot, distance
				end
			end
		end
	end
	return bestPlayer, bestRoot, bestDistance
end

local function findNoiseDestination(root: BasePart, monster: boolean): Vector3?
	local now = os.clock()
	local hearing = monster and 55 or configNumber("Vietcong", "HearingRange", 30)
	local best: Vector3? = nil
	local bestDistance = hearing
	for _userId, noise in pairs(enemyNoise) do
		if now - noise.Time <= 8 and (noise.Position - root.Position).Magnitude <= math.min(hearing, noise.Radius) then
			local distance = (noise.Position - root.Position).Magnitude
			if distance < bestDistance then
				best, bestDistance = noise.Position, distance
			end
		end
	end
	return best
end

local function livingMonster(): boolean
	for _, model in ipairs(spawnedEnemies) do
		if model.Parent and model:GetAttribute("EnemyType") == "Monster_TunnelHorror" then
			local humanoid = model:FindFirstChildOfClass("Humanoid")
			if humanoid and humanoid.Health > 0 then
				return true
			end
		end
	end
	return false
end

local function spawnRareMonster()
	if livingMonster() then
		return nil
	end
	local candidates: { BasePart } = {}
	for _, spawn in ipairs(CollectionService:GetTagged("EnemySpawn")) do
		if spawn:IsA("BasePart") and spawn:GetAttribute("EnemyType") == "Monster_TunnelHorror"
			and spawn:GetAttribute("OnlyAfterC4") ~= true and spawn:GetAttribute("Active") ~= false then
			table.insert(candidates, spawn)
		end
	end
	if #candidates == 0 then
		return nil
	end
	return spawnEnemyAt(candidates[math.random(#candidates)], "Monster_TunnelHorror")
end

enemyBrain = function(model: Model, humanoid: Humanoid, root: BasePart, spawn: BasePart)
	local lastPath = 0
	local destination: Vector3? = nil
	while model.Parent and humanoid.Health > 0 and isPlaying() do
		local now = os.clock()
		local monster = model:GetAttribute("EnemyType") == "Monster_TunnelHorror"
		local stunnedUntil = tonumber(model:GetAttribute("StunnedUntil")) or 0
		if now < stunnedUntil then
			humanoid.WalkSpeed = 0
			humanoid:MoveTo(root.Position)
			task.wait(0.2)
			continue
		end
		humanoid.WalkSpeed = monster and configNumber("Monster", "ChaseSpeed", 19) or configNumber("Vietcong", "WalkSpeed", 9)
		local target, targetRoot, distance = findEnemyTarget(model, root)
		if monster and target and targetRoot and target:GetAttribute("TunnelRatsFlashlightOn") == true
			and distance <= 42 and now >= (tonumber(model:GetAttribute("FlashlightStunCooldown")) or 0)
			and enemyHasLineOfSight(model, root, target, targetRoot) then
			local stunTime = configNumber("Monster", "FlashlightStunTime", 2.5)
			model:SetAttribute("StunnedUntil", now + stunTime)
			model:SetAttribute("FlashlightStunCooldown", now + stunTime + 4)
			humanoid.WalkSpeed = 0
			if gameEvent then
				gameEvent:FireAllClients("MonsterEvent", "Stunned", target.UserId, model.Name)
			end
			task.wait(0.2)
			continue
		end
		if target and targetRoot then
			model:SetAttribute("AIState", "Chase")
			local stopDistance = monster and configNumber("Monster", "KillDistance", 4) or 10
			if distance > stopDistance then
				if now - lastPath > 1.5 or destination == nil then
					lastPath = now
					destination = targetRoot.Position
					local ok, path = pcall(function()
						if PathfindingService.FindPathAsync ~= nil then
							return PathfindingService:FindPathAsync(root.Position, targetRoot.Position)
						elseif PathfindingService.GetPathAsync ~= nil then
							return PathfindingService:GetPathAsync(root.Position, targetRoot.Position)
						end
						return nil
					end)
					if ok and path and path.Status == Enum.PathStatus.Success then
						local waypoints = path:GetWaypoints()
						if #waypoints > 1 then
							destination = waypoints[2].Position
						end
					end
				end
				if destination then
					humanoid:MoveTo(destination)
				end
			else
				humanoid:MoveTo(root.Position)
				local key = model.Name
				local cooldown = monster and 1.1 or configNumber("Vietcong", "FireCooldown", 1.6)
				if now - (lastEnemyShot[key] or 0) >= cooldown then
					lastEnemyShot[key] = now
					enemyShoot(model, root, target, targetRoot)
				end
			end
		else
			local noise = findNoiseDestination(root, monster)
			if noise then
				model:SetAttribute("AIState", "Investigate")
				humanoid:MoveTo(noise)
			else
				model:SetAttribute("AIState", "Patrol")
				destination = nextPatrolDestination(model, root, spawn)
				humanoid:MoveTo(destination)
			end
		end
		task.wait(0.25)
	end
end

enemyShoot = function(model: Model, root: BasePart, target: Player, targetRoot: BasePart)
	local direction = targetRoot.Position - root.Position
	local distance = direction.Magnitude
	if distance <= 0 then
		return
	end
	local monster = model:GetAttribute("EnemyType") == "Monster_TunnelHorror"
	if monster then
		if distance > configNumber("Monster", "KillDistance", 4) + 1 then
			return
		end
		damagePlayer(target, 22, "Monster")
		if gameEvent then
			gameEvent:FireAllClients("MonsterEvent", "Attack", target.UserId, model.Name, root.Position)
		end
		return
	end
	if distance > 45 then
		return
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { model, target.Character }
	params.IgnoreWater = true
	local hit = Workspace:Raycast(root.Position, direction.Unit * distance, params)
	if hit and hit.Instance ~= targetRoot and not hit.Instance:IsDescendantOf(targetRoot) then
		return
	end
	damagePlayer(target, configNumber("Vietcong", "Damage", 25), "Enemy")
	if gameEvent then
		gameEvent:FireAllClients("EnemyShot", root.Position, target.UserId)
	end
end

local function damagePlayersInRadius(center: Vector3, radius: number, amount: number, source: string)
	for _, player in ipairs(Players:GetPlayers()) do
		local root = rootOf(player)
		if root and (root.Position - center).Magnitude <= radius then
			-- Keep the close-range hit dangerous without making the explosion
			-- twice as strong as the authored trap damage.
			local distance = (root.Position - center).Magnitude
			local falloff = math.clamp(1 - (distance / math.max(1, radius)) * 0.35, 0.65, 1)
			damagePlayer(player, amount * falloff, source)
		end
	end
end

local function onTrapTouch(trigger: BasePart, hit: BasePart)
	if not isPlaying() then
		return
	end
	local model = trigger:FindFirstAncestorOfClass("Model")
	if model == nil or not CollectionService:HasTag(model, "Trap") then
		return
	end
	if model:GetAttribute("Armed") == false or model:GetAttribute("Defused") == true then
		return
	end
	local player = playerFromHit(hit)
	if player == nil then
		return
	end
	local key = trigger.Name .. ":" .. player.UserId
	if os.clock() - (trapCooldown[key] or 0) < 2 then
		return
	end
	trapCooldown[key] = os.clock()
	model:SetAttribute("Triggered", true)
	local trapType = model:GetAttribute("TrapType") or "Trap"
	local damage = tonumber(model:GetAttribute("Damage")) or 40
	if trapType == "Tripwire" then
		model:SetAttribute("Armed", false)
		model:SetAttribute("Defused", true)
		disablePromptsUnder(model)
		local blast = model:FindFirstChild("BlastZone", true)
		local radius = tonumber(model:GetAttribute("BlastRadius"))
			or (blast and tonumber(blast:GetAttribute("Radius"))) or 10
		local blastDamage = blast and tonumber(blast:GetAttribute("Damage")) or damage
		damagePlayersInRadius(trigger.Position, radius, blastDamage, "Explosion")
		if blast and blast:IsA("BasePart") then
			-- A short visible flash makes the server-authored area effect
			-- readable even when the template's audio IDs are empty.
			if blastStates[blast] == nil then
				blastStates[blast] = blast.Transparency
			end
			blast.Transparency = 0
			local tween = TweenService:Create(blast, TweenInfo.new(0.45), { Transparency = 0.85 })
			playWorldTween(blast, tween)
		end
	elseif trapType == "PunjiPit" then
		-- The TouchTrigger opens the pit; DamageZone, rather than this
		-- trigger, applies the falling/bleeding damage.
		model:SetAttribute("Armed", false)
		model:SetAttribute("RescueAvailable", true)
		animateTrapLid(model, true)
		setRescuePrompt(model, true)
	elseif trapType == "SpiderHole" then
		damagePlayer(player, damage, "Trap")
		model:SetAttribute("Armed", false)
		animateTrapLid(model, true)
		local ambush = model:FindFirstChild("AmbushSpawn", true)
		if ambush and ambush:IsA("BasePart") then
			spawnEnemyAt(ambush, "NPC_Vietcong")
		end
	else
		damagePlayer(player, damage, "Trap")
	end
	if gameEvent then
		gameEvent:FireAllClients("TrapTriggered", model.Name, player.UserId, trapType, trigger.Position)
	end
end

local function setupTraps()
	ensureTraps()
	for _, trigger in ipairs(CollectionService:GetTagged("TrapTrigger")) do
		if trigger:IsA("BasePart") and not trigger:GetAttribute("TunnelRatsTrapConnected") then
			-- CanQuery controls queries/raycasts, not Touched.  Keep the
			-- authored CanQuery=false value and explicitly enable touch so
			-- trigger zones work even if a template exports CanTouch=false.
			trigger.CanTouch = true
			trigger:SetAttribute("TunnelRatsTrapConnected", true)
			trigger.Touched:Connect(function(hit)
				onTrapTouch(trigger, hit)
			end)
		end
	end
	for _, zone in ipairs(CollectionService:GetTagged("DamageZone")) do
		if zone:IsA("BasePart") and not damageZoneConnected[zone] then
			damageZoneConnected[zone] = true
			zone.CanTouch = true
			zone.CanCollide = false
			zone.Touched:Connect(function(hit)
				damageZoneTouch(zone, hit)
			end)
		end
	end
end

local function triggerScare(trigger: BasePart, player: Player)
	if not isPlaying() or trigger:GetAttribute("Enabled") == false then
		return
	end
	local oxygenThreshold = tonumber(trigger:GetAttribute("OxygenThreshold"))
	if oxygenThreshold then
		local oxygen = (tonumber(player:GetAttribute("TunnelRatsOxygen")) or 100) / 100
		if oxygen > oxygenThreshold then
			return
		end
	end
	local chance = tonumber(trigger:GetAttribute("Chance")) or 1
	if chance < 1 and math.random() > chance then
		return
	end
	local key = trigger.Name .. ":" .. player.UserId
	local cooldown = tonumber(trigger:GetAttribute("Cooldown")) or 0
	if os.clock() - (scareCooldown[key] or 0) < cooldown then
		return
	end
	if trigger:GetAttribute("OneShot") == true then
		trigger:SetAttribute("Enabled", false)
	end
	scareCooldown[key] = os.clock()
	local id = tonumber(trigger:GetAttribute("ScareId")) or 1
	local defaultSounds = {
		[1] = "Scare_1_MonsterJumpscare",
		[2] = "Scare_2_Hallucination",
		[3] = "Scare_3_VietcongAmbush",
		[4] = "Scare_4_UnderwaterGhost",
		[5] = "Scare_5_LightsFlicker",
	}
	local soundName = trigger:GetAttribute("Sound") or defaultSounds[id] or ""
	local scareType = trigger:GetAttribute("ScareType") or "Scare"
	if gameEvent then
		gameEvent:FireClient(player, "Scare", id, soundName, scareType)
	end
	if id == 1 then
		if not livingMonster() then
			local spawn = Workspace:FindFirstChild("Monster_Spawn_Torture", true)
			if spawn and spawn:IsA("BasePart") then
				spawnEnemyAt(spawn, "Monster_TunnelHorror")
			end
		elseif gameEvent then
			gameEvent:FireAllClients("MonsterEvent", "Attack", player.UserId, "Monster_TunnelHorror", rootOf(player) and rootOf(player).Position or Vector3.zero)
		end
	elseif id == 3 then
		local spawn = Workspace:FindFirstChild("Scare3_AmbushSpawn", true)
		if spawn and spawn:IsA("BasePart") then
			spawnEnemyAt(spawn, "NPC_Vietcong")
		end
	elseif id == 5 and gameEvent then
		local duration = tonumber(trigger:GetAttribute("FlickerDuration")) or 3.5
		gameEvent:FireAllClients("LightsFlicker", duration)
	end
end

local function setupScares()
	for _, trigger in ipairs(CollectionService:GetTagged("ScareTrigger")) do
		if trigger:IsA("BasePart") and not trigger:GetAttribute("TunnelRatsScareConnected") then
			trigger.CanTouch = true
			trigger:SetAttribute("TunnelRatsScareConnected", true)
			trigger.Touched:Connect(function(hit)
				local player = playerFromHit(hit)
				if player then
					triggerScare(trigger, player)
				end
			end)
		end
	end
end

local function finishEnding(player: Player, endingId: number)
	if not started or not isPlaying() then
		return
	end
	if endingId < 1 or endingId > 5 or endingId % 1 ~= 0 then
		return
	end
	if endingActive then
		return
	end
	endingActive = true
	c4Deadline = 0
	extractionDeadline = 0
	Workspace:SetAttribute("TunnelRatsC4Remaining", 0)
	Workspace:SetAttribute("TunnelRatsExtractionRemaining", 0)
	Workspace:SetAttribute("TunnelRatsLastEnding", endingId)
	Workspace:SetAttribute("TunnelRatsLastEndingPlayer", player.UserId)
	Workspace:SetAttribute("TunnelRatsGameState", "Ending")
	local survivors = 0
	if endingId ~= 4 and endingId ~= 5 then
		for _, teammate in ipairs(Players:GetPlayers()) do
			local humanoid = humanoidOf(teammate)
			if humanoid and humanoid.Health > 0 then
				survivors += 1
			end
		end
	elseif endingId == 4 then
		survivors = 1
	end
	if endingId == 2 and Workspace:GetAttribute("TunnelRatsEndingOutcome") == "Collapsed" then
		survivors = 0
	end
	local startedAt = tonumber(Workspace:GetAttribute("TunnelRatsMatchStartedAt")) or os.clock()
	local elapsed = os.clock() - startedAt
	Workspace:SetAttribute("TunnelRatsLastSurvivors", survivors)
	Workspace:SetAttribute("TunnelRatsLastElapsed", elapsed)
	if onEnding then
		local callbackOk, callbackError = pcall(onEnding, player, endingId)
		if not callbackOk then
			warn("[TunnelRats] Ending progress callback failed: " .. tostring(callbackError))
		end
	end
	local unlocked = player:GetAttribute("TunnelRatsUnlockedEndings") or 0
	Workspace:SetAttribute("TunnelRatsLastUnlocked", unlocked)
	if gameEvent then
		gameEvent:FireAllClients("Ending", endingId, player.UserId, survivors, elapsed, unlocked)
	end
end

local function teamHas(player: Player, key: string): boolean
	return player:GetAttribute(key) == true or Workspace:GetAttribute("TunnelRatsTeam_" .. key) == true
end

local function livingTeammatesBelow(player: Player): number
	local count = 0
	for _, teammate in ipairs(Players:GetPlayers()) do
		if teammate ~= player then
			local root = rootOf(teammate)
			local humanoid = humanoidOf(teammate)
			if root and humanoid and humanoid.Health > 0 and root.Position.Y < 0 then
				count += 1
			end
		end
	end
	return count
end

local function playerInsideZone(player: Player, zone: BasePart): boolean
	local root = rootOf(player)
	if not root then
		return false
	end
	local radius = math.max(zone.Size.X, zone.Size.Z) * 0.75 + 2
	return (root.Position - zone.Position).Magnitude <= radius
		and math.abs(root.Position.Y - zone.Position.Y) <= zone.Size.Y + 3
end

local function allLivingPlayersInZone(zone: BasePart): boolean
	for _, player in ipairs(Players:GetPlayers()) do
		local humanoid = humanoidOf(player)
		if humanoid and humanoid.Health > 0 and not playerInsideZone(player, zone) then
			return false
		end
	end
	return true
end

local function attemptEnding(player: Player, endingId: number)
	if not isPlaying() then
		return
	end
	if endingId == 2 and player:GetAttribute("C4Planted") == true then
		finishEnding(player, 2)
		return
	end
	if endingId == 1 then
		if not teamHas(player, "Intel_Documents") and not teamHas(player, "Documents") then
			gameEvent:FireClient(player, "Message", "documentsRequired")
			return
		end
		if not teamHas(player, "ExtractionCalled") then
			gameEvent:FireClient(player, "Message", "extractionRequired")
			return
		end
		if not helicopterArrived then
			gameEvent:FireClient(player, "Message", "extractionRequired")
			return
		end
	end
	finishEnding(player, endingId)
end

local function triggerFalseExit(player: Player)
	if falseExitPending or not isPlaying() or endingActive then
		return
	end
	falseExitPending = true
	local scheduledLifecycle = lifecycleSerial
	local clearing = Workspace:FindFirstChild("AmbushClearing", true)
	local floodlight = clearing and clearing:FindFirstChild("AmbushFloodlight", true)
	if floodlight then
		for _, descendant in ipairs(floodlight:GetDescendants()) do
			if descendant:IsA("Light") then
				descendant.Enabled = true
			end
		end
	end
	local ambushZone = clearing and clearing:FindFirstChild("Ending5_AmbushZone", true)
	local playerCharacter = player.Character
	if ambushZone and ambushZone:IsA("BasePart") and playerCharacter then
		-- This zone is a trigger volume, not a floor.  Find the actual ground
		-- below it instead of assuming a map-specific Y coordinate.
		local surface = Character.FindSupportingSurface(playerCharacter, ambushZone, math.max(4, ambushZone.Size.Y * 0.5 + 2))
		if surface then
			pivotPlayerToSurface(player, surface)
		end
	end
	if gameEvent then
		gameEvent:FireAllClients("Ending5Ambush")
	end
	for _, spawn in ipairs(CollectionService:GetTagged("EnemySpawn")) do
		if spawn:IsA("BasePart") and spawn:GetAttribute("EndingLink") == 5 then
			spawnEnemyAt(spawn)
		end
	end
	task.delay(2.5, function()
		if scheduledLifecycle ~= lifecycleSerial then
			return
		end
		falseExitPending = false
		if isPlaying() and not endingActive then
			finishEnding(player, 5)
		end
	end)
end

local function setupExits()
	for _, trigger in ipairs(CollectionService:GetTagged("ExitTrigger")) do
		if trigger:IsA("BasePart") and not trigger:GetAttribute("TunnelRatsExitConnected") then
			trigger.CanTouch = true
			trigger:SetAttribute("TunnelRatsExitConnected", true)
			trigger.Touched:Connect(function(hit)
				local player = playerFromHit(hit)
				if player then
					if trigger:GetAttribute("ExitType") == "False" then
						triggerFalseExit(player)
					elseif c4Deadline > 0 and teamHas(player, "C4Planted") then
						Workspace:SetAttribute("TunnelRatsC4Escaped", true)
						Workspace:SetAttribute("TunnelRatsEndingOutcome", "Escaped")
						finishEnding(player, 2)
					else
						attemptEnding(player, 1)
					end
				end
			end)
		end
	end
	for _, trigger in ipairs(CollectionService:GetTagged("HeliBoardZone")) do
		if trigger:IsA("BasePart") and not trigger:GetAttribute("TunnelRatsBoardConnected") then
			trigger.CanTouch = true
			trigger:SetAttribute("TunnelRatsBoardConnected", true)
			trigger.Touched:Connect(function(hit)
				local player = playerFromHit(hit)
				if player and helicopterArrived then
					if not allLivingPlayersInZone(trigger) then
						gameEvent:FireClient(player, "Message", "teamRequired")
						return
					end
					attemptEnding(player, 1)
				end
			end)
		end
	end
end

local function interactionKey(action: any): string
	if type(action) ~= "string" then
		return ""
	end
	return Shared.KeyForPrompt(action) or action
end

local function consumeInteraction(prompt: ProximityPrompt, model: Model?, removeModel: boolean?)
	prompt.Enabled = false
	if removeModel and model and model.Parent then
		if pickupHomes[model] == nil then
			local ok, pivot = pcall(function()
				return model:GetPivot()
			end)
			if ok then
				pickupHomes[model] = pivot
			end
			local collision: { [BasePart]: boolean } = {}
			for _, descendant in ipairs(model:GetDescendants()) do
				if descendant:IsA("BasePart") then
					collision[descendant] = descendant.CanCollide
					descendant.CanCollide = false
				end
			end
			pickupCollision[model] = collision
		end
		model:SetAttribute("Collected", true)
		if pickupHomes[model] then
			model:PivotTo(CFrame.new(0, -1000, 0))
		end
	end
end

local function onInteraction(prompt: ProximityPrompt, player: Player)
	local owner = prompt.Parent
	if owner and owner:IsA("BasePart") then
		local root = rootOf(player)
		if root and (root.Position - owner.Position).Magnitude > prompt.MaxActivationDistance + 3 then
			return
		end
	end
	local key = interactionKey(prompt.ActionText)
	local isModeInteraction = key == "selectFriends" or key == "selectPublic"
	if not isPlaying() and not (isModeInteraction and Workspace:GetAttribute("TunnelRatsGameState") == "Lobby") then
		return
	end
	local model = prompt:FindFirstAncestorOfClass("Model")
	if key == "openHatch" then
		setTeamAttribute("HatchOpen", true)
		local lid = entranceHatch()
		if lid then
			lid:SetAttribute("IsOpen", true)
			if hatchHome == nil then
				hatchHome = lid.CFrame
			end
			local tween = TweenService:Create(lid, TweenInfo.new(0.9), { CFrame = hatchHome * CFrame.Angles(0, 0, math.rad(-105)) })
			playWorldTween(lid, tween)
		end
		local tunnels = Workspace:FindFirstChild("Map_Tunnels")
		local junctions = tunnels and tunnels:FindFirstChild("Junctions", true)
		local entry = junctions and junctions:FindFirstChild("N_Entry", true)
		local floor = entry and entry:FindFirstChild("Floor", true)
		local surface = CFrame.new(30, -30, 0)
		if floor and floor:IsA("BasePart") then
			surface = floor.CFrame * CFrame.new(0, floor.Size.Y * 0.5, 0)
		end
		pivotPlayerToSurface(player, surface)
	elseif key == "takeMap" then
		setTeamAttribute("HasOldMap", true)
		for _, teammate in ipairs(Players:GetPlayers()) do
			giveTool(teammate, "OldPaperMap")
		end
		consumeInteraction(prompt, model, true)
	elseif key == "takeDocuments" then
		setTeamAttribute("Intel_Documents", true)
		setTeamAttribute("Documents", true)
		consumeInteraction(prompt, model, true)
	elseif key == "takeC4" then
		setTeamAttribute("HasC4", true)
		consumeInteraction(prompt, model, true)
	elseif key == "readNote" then
		local noteIndex = model and tonumber(model:GetAttribute("NoteIndex")) or 0
		if noteIndex < 1 or noteIndex > 3 then
			return
		end
		if not collectedNotes[noteIndex] then
			collectedNotes[noteIndex] = true
			syncNotes()
			if gameEvent then
				gameEvent:FireAllClients("NoteRead", model:GetAttribute("NoteText") or "", noteIndex)
			end
		end
		if model then
			model:SetAttribute("Read", true)
		end
		consumeInteraction(prompt, model, false)
	elseif key == "takeAmmo" then
		local pistol = findTool(player, "Pistol")
		if pistol == nil then
			return
		end
		local current = tonumber(pistol:GetAttribute("Ammo")) or 0
		local maximum = tonumber(pistol:GetAttribute("MaxAmmo")) or 7
		if current >= maximum then
			gameEvent:FireClient(player, "Message", "ammoFull")
			return
		end
		local amount = model and tonumber(model:GetAttribute("Amount")) or 2
		local updatedAmmo = math.min(maximum, current + amount)
		pistol:SetAttribute("Ammo", updatedAmmo)
		player:SetAttribute("TunnelRatsAmmo", updatedAmmo)
		player:SetAttribute("AmmoBonus", 0)
		consumeInteraction(prompt, model, true)
	elseif key == "takeBattery" then
		local currentBattery = tonumber(player:GetAttribute("TunnelRatsBattery")) or 100
		if currentBattery >= 100 then
			gameEvent:FireClient(player, "Message", "batteryFull")
			return
		end
		local charge = model and tonumber(model:GetAttribute("Charge")) or 35
		player:SetAttribute("BatteryBonus", (tonumber(player:GetAttribute("BatteryBonus")) or 0) + charge)
		consumeInteraction(prompt, model, true)
	elseif key == "takeMedkit" then
		local humanoid = humanoidOf(player)
		if humanoid == nil or humanoid.Health >= humanoid.MaxHealth then
			return
		end
		humanoid.Health = math.min(humanoid.MaxHealth, humanoid.Health + 50)
		consumeInteraction(prompt, model, true)
	elseif key == "breakPlanks" then
		local door = prompt.Parent
		if door and door:IsA("BasePart") then
			breakSecretDoor(door, player)
		end
	elseif key == "defuse" and model then
		model:SetAttribute("Armed", false)
		model:SetAttribute("Defused", true)
		disablePromptsUnder(model)
	elseif key == "rescue" then
		local pit = model and model:GetAttribute("TrapType") == "PunjiPit" and model or nil
		if pit then
			if pit:GetAttribute("RescueAvailable") ~= true then
				return
			end
			local victim, victimRoot, victimHumanoid = pitVictim(pit, player)
			if not victim or not victimRoot or not victimHumanoid then
				if gameEvent then
					gameEvent:FireClient(player, "Message", "rescueRequired")
				end
				return
			end
			victimHumanoid.Health = math.min(victimHumanoid.MaxHealth, math.max(victimHumanoid.Health, 50))
			local anchor = pit:FindFirstChild("RescueAnchor", true)
			if anchor and anchor:IsA("BasePart") and victim.Character then
				-- RescueAnchor is a non-collidable marker.  Use the floor beneath
				-- it (the adjacent tunnel floor), not the marker's own top.
				local surface = Character.FindSupportingSurface(victim.Character, anchor, 4)
				if surface then
					pivotPlayerToSurface(victim, surface)
				end
			end
			pit:SetAttribute("RescueAvailable", false)
			setRescuePrompt(pit, false)
			animateTrapLid(pit, false)
			if gameEvent then
				gameEvent:FireClient(victim, "Healed", victimHumanoid.Health)
				gameEvent:FireAllClients("Rescued", pit.Name, victim.UserId, player.UserId)
			end
		else
			-- Keep the original teammate-rescue interaction for any other
			-- authored rescue prompt, while pit prompts use the rules above.
			for _, other in ipairs(Players:GetPlayers()) do
				local otherRoot = rootOf(other)
				local root = rootOf(player)
				local humanoid = humanoidOf(other)
				if otherRoot and root and humanoid and (otherRoot.Position - root.Position).Magnitude <= 12 and humanoid.Health < humanoid.MaxHealth then
					humanoid.Health = math.min(humanoid.MaxHealth, math.max(humanoid.Health, 50))
					if gameEvent then
						gameEvent:FireClient(other, "Healed", humanoid.Health)
					end
					break
				end
			end
		end
	elseif key == "listenRadio" then
		gameEvent:FireClient(player, "RadioPlayed", "Amb_Whisper")
	elseif key == "callExtraction" then
		if not player:GetAttribute("Intel_Documents") and not player:GetAttribute("Documents") then
			gameEvent:FireClient(player, "Message", "documentsRequired")
			return
		end
		if extractionDeadline > 0 or helicopterArrived then
			return
		end
		setTeamAttribute("ExtractionCalled", true)
		if model then
			model:SetAttribute("Called", true)
		end
		local helicopterETA = model and tonumber(model:GetAttribute("HelicopterETA")) or 30
		extractionDeadline = os.clock() + helicopterETA
		helicopterArrived = false
		Workspace:SetAttribute("TunnelRatsExtractionRemaining", helicopterETA)
		Workspace:SetAttribute("TunnelRatsHelicopterArrived", false)
		local helicopter = Workspace:FindFirstChild("Helicopter_UH1", true)
		if helicopter and helicopter:IsA("Model") and helicopterHome then
			setHelicopterHidden(helicopter)
			helicopter:SetAttribute("State", "Incoming")
		end
		consumeInteraction(prompt, model, false)
		gameEvent:FireAllClients("ExtractionCalled", helicopterETA)
	elseif key == "leaveImmediately" then
		if not helicopterArrived then
			gameEvent:FireClient(player, "Message", "extractionRequired")
			return
		end
		if livingTeammatesBelow(player) == 0 then
			gameEvent:FireClient(player, "Message", "teammatesRequired")
			return
		end
		finishEnding(player, 4)
	elseif key == "plantC4" then
		if c4Deadline > 0 then
			return
		end
		if prompt.Parent == nil or prompt.Parent.Name ~= "Blast_Anchor" then
			return
		end
		if not teamHas(player, "HasC4") then
			gameEvent:FireClient(player, "Message", "c4Required")
			return
		end
		prompt.Parent:SetAttribute("Planted", true)
		setTeamAttribute("C4Planted", true)
		Workspace:SetAttribute("TunnelRatsC4Escaped", false)
		c4Planter = player
		local c4Timer = tonumber(prompt.Parent:GetAttribute("Timer")) or configNumber("C4", "Timer", 45)
		c4Deadline = os.clock() + c4Timer
		Workspace:SetAttribute("TunnelRatsC4Remaining", c4Timer)
		consumeInteraction(prompt, model, false)
		setEscapeDoors(true)
		for _, spawn in ipairs(CollectionService:GetTagged("EnemySpawn")) do
			if spawn:GetAttribute("OnlyAfterC4") then
				spawnEnemyAt(spawn)
			end
		end
		gameEvent:FireAllClients("C4Planted", c4Timer)
	elseif isModeInteraction then
		player:SetAttribute("TunnelRatsGameMode", key == "selectPublic" and "Public" or "Friends")
	end
	if gameEvent then
		gameEvent:FireClient(player, "Interacted", key)
	end
end

local function setupInteractions()
	local door = Workspace:FindFirstChild("SecretDoor_RottenPlanks", true)
	if door and door:IsA("BasePart") and not door:FindFirstChild("Prompt", true) then
		local prompt = Instance.new("ProximityPrompt")
		prompt.Name = "Prompt"
		prompt.Enabled = true
		prompt.ActionText = "Break rotten planks"
		prompt.ObjectText = "Rotten planks"
		prompt.HoldDuration = 1.2
		prompt.MaxActivationDistance = 5
		prompt.RequiresLineOfSight = false
		prompt.Parent = door
		promptEnabled[prompt] = true
	end
	for _, descendant in ipairs(Workspace:GetDescendants()) do
		if descendant:IsA("ProximityPrompt") and not descendant:GetAttribute("TunnelRatsInteractionConnected") then
			descendant:SetAttribute("TunnelRatsInteractionConnected", true)
			descendant.Triggered:Connect(function(player)
				onInteraction(descendant, player)
			end)
		end
	end
end

function Game.Heal(player: Player)
	if not started or not isPlaying() then
		return
	end
	if player:GetAttribute("TunnelRatsRole") ~= "Medic" then
		if gameEvent then
			gameEvent:FireClient(player, "Message", "medicRequired")
		end
		return
	end
	if os.clock() - (lastHeal[player.UserId] or 0) < 20 then
		return
	end
	local root = rootOf(player)
	if root == nil then
		return
	end
	local best: Player? = nil
	local bestMissing = 0
	for _, other in ipairs(Players:GetPlayers()) do
		local otherRoot = rootOf(other)
		local humanoid = humanoidOf(other)
		if otherRoot and humanoid and (otherRoot.Position - root.Position).Magnitude <= 8 then
			local missing = humanoid.MaxHealth - humanoid.Health
			if missing > bestMissing then
				best, bestMissing = other, missing
			end
		end
	end
	if best then
		lastHeal[player.UserId] = os.clock()
		local humanoid = humanoidOf(best)
		if humanoid then
			humanoid.Health = math.min(humanoid.MaxHealth, humanoid.Health + 35)
			if gameEvent then
				gameEvent:FireClient(best, "Healed", 35)
			end
		end
	end
end

function Game.Shoot(player: Player, origin: any, direction: any)
	if not started or not isPlaying() or type(origin) ~= "Instance" or not origin:IsA("BasePart") or type(direction) ~= "Vector3" then
		return
	end
	local character = player.Character
	local root = rootOf(player)
	if character == nil or root == nil or not origin:IsDescendantOf(character) then
		return
	end
	if (origin.Position - root.Position).Magnitude > 12 or direction.Magnitude < 0.1 or direction.Magnitude > 3 then
		return
	end
	local tool = character:FindFirstChild("Pistol")
	if tool == nil or not tool:IsA("Tool") then
		return
	end
	local now = os.clock()
	if now - (lastShot[player.UserId] or 0) < configNumber("Pistol", "FireCooldown", 0.35) then
		return
	end
	local ammo = tonumber(tool:GetAttribute("Ammo")) or 0
	if ammo <= 0 then
		if gameEvent then
			gameEvent:FireClient(player, "Message", "emptyWeapon")
			gameEvent:FireClient(player, "WeaponEmpty")
		end
		return
	end
	lastShot[player.UserId] = now
	tool:SetAttribute("Ammo", ammo - 1)
	player:SetAttribute("TunnelRatsAmmo", ammo - 1)
	-- Gunfire is a noise event for the AI, not just a client visual effect.
	enemyNoise[player.UserId] = { Position = root.Position, Time = now, Radius = 55 }
	local unitDirection = direction.Unit
	local rayOrigin = origin.Position
	local muzzle = origin:FindFirstChild("MuzzleAttachment", true)
	if muzzle and muzzle:IsA("Attachment") and muzzle.WorldPosition then
		rayOrigin = muzzle.WorldPosition
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { character }
	params.IgnoreWater = true
	local hit = Workspace:Raycast(rayOrigin, unitDirection * configNumber("Pistol", "Range", 200), params)
	if hit and hit.Instance then
		local model = hit.Instance:FindFirstAncestorOfClass("Model")
		local shootable = findTaggedAncestor(hit.Instance, "Shootable")
		if model and model:GetAttribute("TunnelRatsEnemy") then
			local humanoid = model:FindFirstChildOfClass("Humanoid")
			if model:GetAttribute("EnemyType") == "Monster_TunnelHorror" then
				-- The monster is a light/darkness encounter, not a normal
				-- health-bar enemy.  Pistol fire alerts it but cannot kill it.
				if gameEvent then
					gameEvent:FireAllClients("MonsterEvent", "Shot", model.Name, player.UserId)
				end
			elseif humanoid then
				local damage = player:GetAttribute("TunnelRatsRole") == "Rifleman" and 55 or 40
				humanoid:TakeDamage(damage)
				if gameEvent then
					gameEvent:FireAllClients("HitConfirmed", model.Name, damage)
				end
			end
		elseif model and CollectionService:HasTag(model, "CursedHeart") then
			if (tonumber(player:GetAttribute("RitualNotes")) or 0) >= 3 then
				captureCursedHeart(model)
				model:SetAttribute("Destroyed", true)
				disablePromptsUnder(model)
				pivotModel(model, CFrame.new(0, -1000, 0))
				for _, enemy in ipairs(spawnedEnemies) do
					if enemy.Parent and enemy:GetAttribute("EnemyType") == "Monster_TunnelHorror" then
						enemy:SetAttribute("Destroyed", true)
						enemy:Destroy()
					end
				end
				if gameEvent then
					gameEvent:FireAllClients("MonsterEvent", "Banished", model.Name)
				end
				finishEnding(player, 3)
			elseif gameEvent then
				gameEvent:FireClient(player, "Message", "notesRequired")
			end
		elseif shootable and shootable:IsA("BasePart") and shootable:GetAttribute("Breakable") == true then
			breakSecretDoor(shootable, player)
		end
	end
	if gameEvent then
		gameEvent:FireAllClients("ShotFired", rayOrigin, unitDirection)
	end
end

local function spawnInitialEnemies()
	for _, spawn in ipairs(CollectionService:GetTagged("EnemySpawn")) do
		if spawn:IsA("BasePart") and not spawn:GetAttribute("OnlyAfterC4")
			and spawn:GetAttribute("Ambush") ~= true and spawn:GetAttribute("Active") ~= false then
			local enemyType = spawn:GetAttribute("EnemyType") or "NPC_Vietcong"
			-- Monster spawns are reserved for scripted scares and the rare
			-- spawn timer; ordinary Vietcong patrols are present at match start.
			if enemyType ~= "Monster_TunnelHorror" then
				spawnEnemyAt(spawn, enemyType)
			end
		end
	end
end

local timerPush = 0

local function setupHelicopter()
	local helicopter = Workspace:FindFirstChild("Helicopter_UH1", true)
	if helicopter and helicopter:IsA("Model") then
		setHelicopterHidden(helicopter)
	end
	helicopterArrived = false
	Workspace:SetAttribute("TunnelRatsHelicopterArrived", false)
end

local function updateTimers()
	if not started or not isPlaying() then
		return
	end
	local now = os.clock()
	if now - rareMonsterClock >= 60 then
		rareMonsterClock = now
		local chance = configNumber("Monster", "SpawnChancePerMinute", 0.18)
		if #Players:GetPlayers() > 0 and math.random() < chance then
			spawnRareMonster()
		end
	end
	if c4Deadline > 0 then
		local remaining = math.max(0, c4Deadline - now)
		Workspace:SetAttribute("TunnelRatsC4Remaining", remaining)
		if remaining <= 0 then
			c4Deadline = 0
			Workspace:SetAttribute("TunnelRatsC4Remaining", 0)
			local escaped = Workspace:GetAttribute("TunnelRatsC4Escaped") == true
			Workspace:SetAttribute("TunnelRatsEndingOutcome", escaped and "Escaped" or "Collapsed")
			gameEvent:FireAllClients("C4Exploded")
			local planter = c4Planter
			c4Planter = nil
			if planter then
				finishEnding(planter, 2)
			end
		end
	end
	if endingActive then
		return
	end
	if extractionDeadline > 0 then
		local remaining = math.max(0, extractionDeadline - now)
		Workspace:SetAttribute("TunnelRatsExtractionRemaining", remaining)
		if remaining <= 0 then
			extractionDeadline = 0
			helicopterArrived = true
			Workspace:SetAttribute("TunnelRatsExtractionRemaining", 0)
			Workspace:SetAttribute("TunnelRatsHelicopterArrived", true)
			local helicopter = Workspace:FindFirstChild("Helicopter_UH1", true)
			if helicopter and helicopter:IsA("Model") and helicopterHome then
				helicopter:PivotTo(helicopterHome)
				helicopter:SetAttribute("State", "Landed")
			end
			gameEvent:FireAllClients("HelicopterArrived")
		end
	end
	if now - timerPush >= 0.1 then
		timerPush = now
		if c4Deadline > 0 then
			Workspace:SetAttribute("TunnelRatsC4Remaining", math.max(0, c4Deadline - now))
		end
		if extractionDeadline > 0 then
			Workspace:SetAttribute("TunnelRatsExtractionRemaining", math.max(0, extractionDeadline - now))
		end
	end
end

RunService.Heartbeat:Connect(updateTimers)

local function applyTerrainOperations()
	if terrainApplied then
		return
	end
	local ok, operations = pcall(function()
		return require(ServerStorage:WaitForChild("TerrainFillOperations"))
	end)
	if not ok or type(operations) ~= "table" or type(operations.Apply) ~= "function" then
		warn("[TunnelRats] Terrain operations module is unavailable; retaining WaterVolume parts")
		return
	end
	local applyOk, applyError = pcall(operations.Apply)
	terrainApplied = applyOk
	Workspace:SetAttribute("TunnelRatsTerrainReady", applyOk)
	if not applyOk then
		warn("[TunnelRats] Terrain fill failed: " .. tostring(applyError))
	end
end

function Game.Start(remotes: any)
	if started then
		return
	end
	if type(remotes) ~= "table" then
		error("Gameplay.Start requires the server remotes table")
	end
	started = true
	lifecycleSerial += 1
	rareMonsterClock = os.clock()
	Workspace:SetAttribute("TunnelRatsC4Remaining", 0)
	Workspace:SetAttribute("TunnelRatsExtractionRemaining", 0)
	Workspace:SetAttribute("TunnelRatsHelicopterArrived", false)
	gameEvent = remotes.GameEvent
	shootRemote = remotes.Shoot
	onEnding = type(remotes.OnEnding) == "function" and remotes.OnEnding or nil
	local ok, startError = pcall(function()
		captureWorldState()
		proceduralizeMap()
		applyTerrainOperations()
		setupHelicopter()
		setupTraps()
		setupScares()
		setupExits()
		setupLoot()
		setupInteractions()
		spawnInitialEnemies()
	end)
	if not ok then
		pcall(Game.Reset)
		error(startError)
	end
	if shootRemote and not shootConnected then
		shootConnected = true
		shootRemote.OnServerEvent:Connect(Game.Shoot)
	end
	Workspace:SetAttribute("TunnelRatsGameplayReady", true)
	local trapCount = tonumber(Workspace:GetAttribute("TunnelRatsTrapCount")) or 0
	print("[TunnelRats] Gameplay started: 3 sectors, " .. trapCount .. " traps, 5 scare triggers, 5 endings")
end

function Game.Reset()
	lifecycleSerial += 1
	endingActive = false
	started = false
	c4Deadline = 0
	extractionDeadline = 0
	c4Planter = nil
	helicopterArrived = false
	falseExitPending = false
	onEnding = nil
	collectedNotes = {}
	timerPush = 0
	for _, model in ipairs(spawnedEnemies) do
		if model.Parent then
			model:Destroy()
		end
	end
	spawnedEnemies = {}
	lastShot = {}
	lastHeal = {}
	lastEnemyShot = {}
	trapCooldown = {}
	damageZoneCooldown = {}
	enemyNoise = {}
	rareMonsterClock = 0
	scareCooldown = {}
	for model, pivot in pairs(pickupHomes) do
		if model.Parent then
			model:PivotTo(pivot)
			model:SetAttribute("Collected", nil)
		end
	end
	for model, collision in pairs(pickupCollision) do
		for part, canCollide in pairs(collision) do
			if part.Parent then
				part.CanCollide = canCollide
			end
		end
	end
	pickupHomes = {}
	pickupCollision = {}
	for marker, pickup in pairs(lootInstances) do
		if pickup.Parent then
			pickup:Destroy()
		end
		if marker.Parent then
			marker:SetAttribute("LootSpawned", nil)
		end
	end
	lootInstances = {}
	for _, model in ipairs(CollectionService:GetTagged("Trap")) do
		if model:IsA("Model") then
			model:SetAttribute("Armed", true)
			model:SetAttribute("Defused", false)
			model:SetAttribute("Triggered", nil)
			model:SetAttribute("RescueAvailable", nil)
			setRescuePrompt(model, false)
			model:SetAttribute("RescueAvailable", nil)
		end
	end
	for prompt, enabled in pairs(promptEnabled) do
		if prompt.Parent then
			prompt.Enabled = enabled
		end
	end
	promptEnabled = {}
	for trigger, enabled in pairs(scareEnabled) do
		if trigger.Parent then
			trigger:SetAttribute("Enabled", enabled)
		end
	end
	scareEnabled = {}
	for model, state in pairs(noteReadStates) do
		if model.Parent then
			model:SetAttribute("Read", state.Read)
		end
	end
	noteReadStates = {}
	for _instance, tween in pairs(worldTweens) do
		pcall(function()
			tween:Cancel()
		end)
	end
	worldTweens = {}
	for lid, home in pairs(trapLidHomes) do
		if lid.Parent then
			lid.CFrame = home
			lid.CanCollide = trapLidCollision[lid] == true
		end
	end
	trapLidHomes = {}
	trapLidCollision = {}
	if cursedHeart and cursedHeart.Parent then
		if cursedHeartHome then
			pivotModel(cursedHeart, cursedHeartHome)
		end
		cursedHeart:SetAttribute("Destroyed", cursedHeartDestroyed)
	end
	cursedHeart = nil
	cursedHeartHome = nil
	cursedHeartDestroyed = false
	for part, canCollide in pairs(escapeDoorCollision) do
		if part.Parent then
			part.CanCollide = canCollide
		end
	end
	escapeDoorCollision = {}
	for part, state in pairs(secretDoorStates) do
		if part.Parent then
			part.CanCollide = state.CanCollide
			part.CanQuery = state.CanQuery
			part.Transparency = state.Transparency
			part:SetAttribute("Broken", nil)
			part:SetAttribute("Hits", nil)
		end
	end
	secretDoorStates = {}
	for part, transparency in pairs(blastStates) do
		if part.Parent then
			part.Transparency = transparency
		end
	end
	blastStates = {}
	for _, descendant in ipairs(Workspace:GetDescendants()) do
		if descendant.Name == "Blast_Anchor" then
			descendant:SetAttribute("Planted", false)
		elseif descendant.Name == "ExtractionRadio" then
			descendant:SetAttribute("Called", false)
		elseif descendant.Name == "AmbushFloodlight" then
			for _, light in ipairs(descendant:GetDescendants()) do
				if light:IsA("Light") then
					light.Enabled = false
				end
			end
		end
	end
	Workspace:SetAttribute("TunnelRatsC4Escaped", false)
	Workspace:SetAttribute("TunnelRatsEndingOutcome", nil)
	local lid = entranceHatch()
	if lid then
		lid.CFrame = hatchHome or CFrame.new(31.4, 0.8, 0)
		lid:SetAttribute("IsOpen", false)
	end
	local helicopter = Workspace:FindFirstChild("Helicopter_UH1", true)
	if helicopter and helicopter:IsA("Model") then
		setHelicopterHidden(helicopter)
	end
	for _, key in ipairs({ "Intel_Documents", "Documents", "HasC4", "C4Planted", "ExtractionCalled", "HatchOpen", "HasOldMap", "RitualNotes", "RitualNote_1", "RitualNote_2", "RitualNote_3" }) do
		Workspace:SetAttribute("TunnelRatsTeam_" .. key, nil)
	end
	for _, player in ipairs(Players:GetPlayers()) do
		for _, key in ipairs({ "Intel_Documents", "Documents", "HasC4", "C4Planted", "ExtractionCalled", "HatchOpen", "HasOldMap" }) do
			player:SetAttribute(key, nil)
		end
		player:SetAttribute("RitualNotes", 0)
		for noteIndex = 1, 3 do
			player:SetAttribute("RitualNote_" .. noteIndex, nil)
		end
	end
	Workspace:SetAttribute("TunnelRatsC4Remaining", 0)
	Workspace:SetAttribute("TunnelRatsExtractionRemaining", 0)
	Workspace:SetAttribute("TunnelRatsHelicopterArrived", false)
	Workspace:SetAttribute("TunnelRatsLastEnding", nil)
	Workspace:SetAttribute("TunnelRatsLastEndingPlayer", nil)
	Workspace:SetAttribute("TunnelRatsLastSurvivors", nil)
	Workspace:SetAttribute("TunnelRatsLastElapsed", nil)
	Workspace:SetAttribute("TunnelRatsLastUnlocked", nil)
	Workspace:SetAttribute("TunnelRatsGameplayReady", false)
end

return Game
