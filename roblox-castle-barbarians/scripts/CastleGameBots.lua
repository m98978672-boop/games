-- Server-side R6 bots with PathfindingService movement and simple roles.
-- Started by CastleBarbariansPlayBootstrap after combat is initialized.

local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")
local ServerStorage = game:GetService("ServerStorage")
local PathfindingService = game:GetService("PathfindingService")
local RunService = game:GetService("RunService")

return function(core, combat)
	local Config = core.Config
	if not Config.Bots.Enabled then
		return { start = function() end }
	end
	local runtime = Workspace:FindFirstChild(Config.RuntimeFolderName)
	if not runtime then
		error("CastleGameRuntime is required by CastleGameBots.")
	end
	local botsFolder = runtime:FindFirstChild("Bots")
	if not botsFolder then
		botsFolder = Instance.new("Folder")
		botsFolder.Name = "Bots"
		botsFolder:SetAttribute("CastleGameBots", true)
		botsFolder.Parent = runtime
	elseif not botsFolder:IsA("Folder") or not botsFolder:GetAttribute("CastleGameBots") then
		error("Workspace.CastleGameRuntime/Bots is not game-owned.")
	end

	local entries = {}
	local pendingRespawns = {}
	local kingPending = { Kingdom = false, Barbarians = false }
	local serial = 0
	local started = false

	local function realKingExists(className, side)
		for _, player in ipairs(Players:GetPlayers()) do
			local state = core.getState(player)
			if state and state.ClassName == className and state.Side == side then
				return true
			end
		end
		return false
	end

	local function marker(path)
		return core.findPath(core.getMap(), path)
	end

	local function removeEntry(entry)
		for index = #entries, 1, -1 do
			if entries[index] == entry then
				table.remove(entries, index)
			end
		end
	end

	local function queueRespawn(className)
		table.insert(pendingRespawns, {
			ClassName = className,
			At = os.clock() + Config.Bots.RespawnDelay,
		})
	end

	local spawnBot
	spawnBot = function(className)
		local class = Config.Classes[className]
		if not class then
			return nil
		end
		if class.KingRole then
			if realKingExists(className, class.Side) then
				kingPending[class.Side] = false
				return nil
			end
			local occupant = core.kingOccupants[class.KingRole]
			if occupant then
				return nil
			end
		end
		local template = core.findPath(ServerStorage, Config.AssetsName .. "/Characters/" .. class.Template)
		local spawnMarker = marker("Points/Spawns/" .. class.Spawn)
		if not template or not spawnMarker then
			warn("[CastleGameBots] Missing template or spawn for " .. className)
			return nil
		end
		serial += 1
		local model = template:Clone()
		model.Name = string.format("Bot_%s_%03d", className, serial)
		model.Parent = botsFolder
		model:SetAttribute("CastleNPC", true)
		model:SetAttribute("CastleBot", true)
		model:SetAttribute("CastleClass", className)
		model:SetAttribute("CastleSide", class.Side)
		model:SetAttribute("CastleBotRole", class.KingRole or className)
		model:PivotTo(CFrame.new(spawnMarker.Position.X, 3, spawnMarker.Position.Z))
		local humanoid = model:FindFirstChild("Humanoid")
		if not humanoid then
			model:Destroy()
			return nil
		end
		humanoid.MaxHealth = class.Health
		humanoid.Health = class.Health
		humanoid.WalkSpeed = class.WalkSpeed
		humanoid.JumpPower = class.JumpPower
		humanoid.DisplayName = "Bot · " .. className

		-- Keep real Tool instances in the NPC backpack without creating a
		-- floating grip. Bot attacks use the same server-side damage table.
		local backpack = Instance.new("Folder")
		backpack.Name = "Backpack"
		backpack.Parent = model
		local toolTemplates = core.findPath(ServerStorage, Config.AssetsName .. "/Tools")
		for _, toolName in ipairs(class.Tools) do
			local templateTool = toolTemplates and toolTemplates:FindFirstChild(toolName)
			if templateTool then
				local tool = templateTool:Clone()
				tool:SetAttribute("CastleNPC", true)
				tool:SetAttribute("CastleBot", true)
				tool:SetAttribute("CastleGameManaged", true)
				tool.CanBeDropped = false
				tool.Parent = backpack
				local handle = tool:FindFirstChild("Handle")
				local rightArm = model:FindFirstChild("Right Arm")
				if handle and rightArm then
					handle.CFrame = rightArm.CFrame * CFrame.new(0, -1, 0)
					local grip = Instance.new("WeldConstraint")
					grip.Name = "CastleBotGrip"
					grip.Part0 = handle
					grip.Part1 = rightArm
					grip.Parent = handle
				end
			end
		end

		local entry = {
			Model = model,
			ClassName = className,
			Side = class.Side,
			Role = class.KingRole or className,
			Carried = 0,
			NextThink = 0,
			NextAction = 0,
			NextDeposit = 0,
			NextPatrol = 0,
			NextDecree = os.clock() + Config.Bots.KingDecreeInterval,
			PatrolIndex = 1,
			RouteIndex = 1,
			Path = nil,
			PathIndex = 1,
			Goal = nil,
			NextPathAt = 0,
			Dead = false,
		}
		if humanoid.Died then
			humanoid.Died:Connect(function()
				entry.Dead = true
				entry.RespawnAt = os.clock() + Config.Bots.RespawnDelay
				if class.KingRole then
					core.clearKing(model)
					kingPending[class.Side] = true
				end
			end)
		end
		table.insert(entries, entry)
		if class.KingRole then
			core.kingOccupants[class.KingRole] = model
			kingPending[class.Side] = false
		end
		return entry
	end

	local function moveTo(entry, destination)
		if not destination or not destination:IsA("BasePart") then
			return math.huge
		end
		if not entry.Model.Parent or entry.Dead then
			return math.huge
		end
		local root = core.getRoot(entry.Model)
		if not root then
			return math.huge
		end
		local humanoid = core.getHumanoid(entry.Model)
		if not humanoid or (humanoid.Health and humanoid.Health <= 0) then
			return math.huge
		end
		local goal = destination.Position
		local function walkTo(position)
			-- Humanoids walk through Humanoid:MoveTo. Assigning a BasePart's
			-- CFrame teleports the whole character and bypasses pathfinding.
			if humanoid and humanoid.MoveTo then
				humanoid:MoveTo(position)
			elseif root.MoveTo then
				root:MoveTo(position)
			else
				root.CFrame = CFrame.new(position.X, root.Position.Y, position.Z)
			end
		end
		local now = os.clock()
		if not entry.Path or not entry.Goal
			or (entry.Goal - goal).Magnitude > 1
			or now >= entry.NextPathAt then
			entry.Goal = goal
			entry.NextPathAt = now + Config.Bots.PathRecalculate
			local pathOk, path = pcall(function()
				local newPath = PathfindingService:CreatePath()
				newPath:ComputeAsync(root.Position, goal)
				return newPath
			end)
			-- ComputeAsync can yield. Re-check the actor before using any
			-- references captured before the yield.
			if not entry.Model.Parent or entry.Dead or not root.Parent then
				return math.huge
			end
			humanoid = core.getHumanoid(entry.Model)
			if not humanoid or (humanoid.Health and humanoid.Health <= 0) then
				return math.huge
			end
			if pathOk and path and path.Status == Enum.PathStatus.Success then
				entry.Path = path
				entry.PathIndex = 1
			else
				entry.Path = nil
			end
		end
		if not root.Parent then
			return math.huge
		end
		if entry.Path then
			local waypoints = entry.Path:GetWaypoints()
			local waypoint = waypoints[entry.PathIndex]
			if waypoint then
				walkTo(waypoint.Position)
				if (root.Position - waypoint.Position).Magnitude < 1 then
					entry.PathIndex += 1
				end
			else
				entry.Path = nil
			end
		else
			walkTo(goal)
		end
		return (root.Position - goal).Magnitude
	end

	local function nearestMarker(entry, paths, predicate)
		local root = core.getRoot(entry.Model)
		local best, bestDistance
		if not root then
			return nil
		end
		for _, path in ipairs(paths) do
			local object = marker(path)
			if object and (not predicate or predicate(object)) then
				local distance = (root.Position - object.Position).Magnitude
				if distance < (bestDistance or math.huge) then
					best, bestDistance = object, distance
				end
			end
		end
		return best
	end

	local function doWorker(entry, now)
		local fields = core.getFields()
		local resources = core.getResources()
		local capacity = Config.Economy.CarryCapacity
		local shouldDeposit = entry.Carried >= capacity
			or (entry.Carried > 0 and now >= entry.NextDeposit)
		if shouldDeposit then
			local dropoff = marker("Points/Work/HarvestDropoff")
			local distance = moveTo(entry, dropoff)
			if distance <= Config.Economy.DepositRange and entry.Carried > 0 and now >= entry.NextDeposit then
				resources.Kingdom += entry.Carried
				entry.Carried = 0
				entry.NextDeposit = now + Config.Bots.DepositInterval
				if core.playSound then
					core.playSound(entry.Model, "Deposit")
				end
				core.broadcast()
			end
			return
		end
		local workPoint = nearestMarker(entry, {
			"Points/Work/FieldWork1", "Points/Work/FieldWork2",
			"Points/Work/FieldWork3", "Points/Work/FieldWork4",
		}, function(candidate)
			local fieldName = candidate:GetAttribute("Field")
			return fieldName and fields[fieldName] and now >= fields[fieldName].ReadyAt
		end)
		local distance = moveTo(entry, workPoint)
		if workPoint and distance <= Config.Economy.WorkRange and now >= entry.NextAction then
			local fieldName = workPoint:GetAttribute("Field")
			if fieldName and fields[fieldName] and now >= fields[fieldName].ReadyAt then
				entry.Carried += Config.Economy.HarvestPerWork
				fields[fieldName].ReadyAt = now + Config.Economy.GrowthDuration
				entry.NextAction = now + Config.Bots.WorkInterval
				if core.playSound then
					core.playSound(entry.Model, "Work")
				end
				core.broadcast()
			end
		end
	end

	local function doGuard(entry, now, decree)
		local destination
		if decree and decree.Name == "Defense" then
			destination = marker("Castle/Gate/MainGate")
		else
			if now >= entry.NextPatrol then
				entry.PatrolIndex = (entry.PatrolIndex % 4) + 1
				entry.NextPatrol = now + Config.Bots.PatrolInterval
			end
			destination = marker("Points/Forest/Patrol" .. entry.PatrolIndex)
		end
		moveTo(entry, destination)
		combat.attack(entry.Model, "Sword")
	end

	local function doBarbarian(entry, now, decree)
		local destination
		if decree and decree.Name == "Rally" then
			if entry.RouteIndex <= 5 then
				destination = marker("Points/Path/CampToCastle" .. entry.RouteIndex)
				local root = core.getRoot(entry.Model)
				if destination and root and (root.Position - destination.Position).Magnitude < 3 then
					entry.RouteIndex += 1
				end
			else
				destination = marker("Castle/Gate/MainGate")
			end
		else
			destination = nearestMarker(entry, {
				"Points/Camp/BarbarianGather1", "Points/Camp/BarbarianGather2", "Points/Camp/BarbarianGather3",
				"Points/Forest/BarbarianGather1", "Points/Forest/BarbarianGather2",
			})
		end
		moveTo(entry, destination)
		combat.attack(entry.Model, "Club")
	end

	local function doKing(entry, now)
		local destination = entry.ClassName == "King"
			and marker("Points/Castle/KingThronePlace")
			or marker("Points/Camp/BarbarianKingPlace")
		moveTo(entry, destination)
		if entry.Dead or not entry.Model.Parent then
			return
		end
		local humanoid = core.getHumanoid(entry.Model)
		if not humanoid or (humanoid.Health and humanoid.Health <= 0) then
			return
		end
		if now >= entry.NextDecree then
			local decreeName
			if entry.Side == "Kingdom" then
				decreeName = "Defense"
			else
				decreeName = "Rally"
			end
			if core.setDecreeForSide(entry.Side, decreeName) then
				if core.playSound then
					core.playSound(entry.Model, "Notice")
				end
				core.broadcast()
			end
			entry.NextDecree = now + Config.Bots.KingDecreeInterval
		end
		combat.attack(entry.Model, "BattleAxe")
	end

	local function think(entry, now)
		if now < entry.NextThink then
			return
		end
		entry.NextThink = now + Config.Bots.ThinkInterval
		local decree = core.getDecrees()[entry.Side]
		if entry.ClassName == "Worker" then
			doWorker(entry, now)
		elseif entry.ClassName == "Guard" then
			doGuard(entry, now, decree)
		elseif entry.ClassName == "Barbarian" then
			doBarbarian(entry, now, decree)
		else
			doKing(entry, now)
		end
	end

	local function ensureKingBots()
		for side, className in pairs({ Kingdom = "King", Barbarians = "BarbarianKing" }) do
			if not core.kingOccupants[side] and not realKingExists(className, side) and not kingPending[side] then
				local exists = false
				for _, entry in ipairs(entries) do
					if entry.ClassName == className and entry.Model.Parent and not entry.Dead then
						exists = true
					end
				end
				if not exists then
					spawnBot(className)
				end
			end
		end
	end

	local function update()
		local now = os.clock()
		for index = #entries, 1, -1 do
			local entry = entries[index]
			local model = entry.Model
			if not model.Parent then
				local takenOver = model:GetAttribute("CastleKingTakenOver")
				if core.kingOccupants[entry.Role] == model then
					core.clearKing(model)
				end
				removeEntry(entry)
				if takenOver then
					kingPending[entry.Side] = false
				else
					if Config.Classes[entry.ClassName].KingRole then
						kingPending[entry.Side] = true
					end
					queueRespawn(entry.ClassName)
				end
			elseif entry.Dead or (core.getHumanoid(model) and core.getHumanoid(model).Health <= 0) then
				if not entry.Dead then
					entry.Dead = true
					entry.RespawnAt = now + Config.Bots.RespawnDelay
					if Config.Classes[entry.ClassName].KingRole then
						core.clearKing(model)
						kingPending[entry.Side] = true
					end
				end
				if now >= entry.RespawnAt then
					local className = entry.ClassName
					model:Destroy()
					removeEntry(entry)
					spawnBot(className)
				end
			else
				think(entry, now)
			end
		end
		for index = #pendingRespawns, 1, -1 do
			local pending = pendingRespawns[index]
			if now >= pending.At then
				table.remove(pendingRespawns, index)
				spawnBot(pending.ClassName)
			end
		end
		ensureKingBots()
	end

	local function start()
		if started then
			return
		end
		for className, count in pairs(Config.Bots.Counts) do
			for _ = 1, count do
				spawnBot(className)
			end
		end
		RunService.Heartbeat:Connect(update)
		started = true
	end

	return {
		start = start,
		update = update,
		spawn = spawnBot,
		getEntries = function() return entries end,
	}
end
