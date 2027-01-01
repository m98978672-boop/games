-- Server-authoritative melee, castle gate damage and gate repair.
-- The client sends only a tool name; all targets and damage stay on the server.
-- Started by CastleBarbariansPlayBootstrap after CastleGameServer.start().

local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

return function(core)
	local Config = core.Config
	local shared = ReplicatedStorage:FindFirstChild("CastleGame")
	local remotes = shared and shared:FindFirstChild("Remotes")
	if not remotes then
		error("CastleGame remotes are required by CastleGameCombat.")
	end

	local function ensureRemote(className, name)
		local remote = remotes:FindFirstChild(name)
		if remote then
			assert(remote:IsA(className), "Remotes/" .. name .. " has the wrong class.")
			return remote
		end
		remote = Instance.new(className)
		remote.Name = name
		remote.Parent = remotes
		return remote
	end
	local attackRemote = ensureRemote("RemoteEvent", "CastleAttack")
	local repairRemote = ensureRemote("RemoteFunction", "RepairGate")

	local gateParts = {}
	local gateDoors = {}
	local gateHealth = Config.Combat.Gate.MaxHealth
	local lastAttack = {}
	local lastRepair = {}
	local started = false

	local function fail(message)
		return { Ok = false, Message = message }
	end

	local function sideOf(actor)
		if actor:IsA("Player") then
			local state = core.getState(actor)
			return state and state.Side or nil
		end
		return actor:GetAttribute("CastleSide")
	end

	local function classOf(actor)
		if actor:IsA("Player") then
			local state = core.getState(actor)
			return state and state.ClassName or nil
		end
		return actor:GetAttribute("CastleClass")
	end

	local function isActiveActor(actor)
		if not actor or not actor.Parent then
			return false
		end
		local character = core.getCharacter(actor)
		local humanoid = core.getHumanoid(actor)
		return character ~= nil and character.Parent ~= nil
			and humanoid ~= nil and (humanoid.Health or 0) > 0
	end

	local function isClassTool(className, toolName)
		local class = Config.Classes[className]
		if not class then
			return false
		end
		for _, name in ipairs(class.Tools) do
			if name == toolName then
				return true
			end
		end
		return false
	end

	-- Players must have the actual managed Tool equipped in Character. NPC bots
	-- keep their managed Tools in the model Backpack and weld the Handle to R6.
	local function hasManagedTool(actor, toolName)
		if actor:IsA("Player") then
			local character = actor.Character
			if not character then
				return false
			end
			for _, child in ipairs(character:GetChildren()) do
				if child:IsA("Tool") and child.Name == toolName
					and child:GetAttribute("CastleGameManaged") then
					return true
				end
			end
			return false
		end
		for _, descendant in ipairs(actor:GetDescendants()) do
			if descendant:IsA("Tool") and descendant.Name == toolName
				and descendant:GetAttribute("CastleGameManaged") then
				return true
			end
		end
		return false
	end

	local function allActors()
		local result = {}
		for _, player in ipairs(Players:GetPlayers()) do
			local humanoid = core.getHumanoid(player)
			if player.Character and humanoid and humanoid.Health > 0 then
				table.insert(result, player)
			end
		end
		for _, descendant in ipairs(Workspace:GetDescendants()) do
			local humanoid = descendant:IsA("Model") and core.getHumanoid(descendant) or nil
			if descendant:IsA("Model")
				and descendant.Parent
				and descendant:GetAttribute("CastleNPC")
				and humanoid
				and humanoid.Health > 0 then
				table.insert(result, descendant)
			end
		end
		return result
	end

	local setGateHealth

	local function initializeGate()
		gateParts = {}
		gateDoors = {}
		local map = core.getMap()
		for _, name in ipairs({ "MainGate", "MainGateLeftDoor", "MainGateRightDoor" }) do
			local part = map and core.findPath(map, "Castle/Gate/" .. name)
			if part and part:IsA("BasePart") then
				table.insert(gateParts, part)
				if name ~= "MainGate" then
					gateDoors[part] = { CanCollide = part.CanCollide, Transparency = part.Transparency }
				end
			else
				warn("[CastleGameCombat] Missing gate object: Castle/Gate/" .. name)
			end
		end
		setGateHealth(Config.Combat.Gate.MaxHealth)
	end

	setGateHealth = function(value)
		gateHealth = math.max(0, math.min(Config.Combat.Gate.MaxHealth, value))
		for _, part in ipairs(gateParts) do
			part:SetAttribute("CastleGateHealth", gateHealth)
			part:SetAttribute("CastleGateMaxHealth", Config.Combat.Gate.MaxHealth)
		end
		local broken = gateHealth <= 0
		for door, original in pairs(gateDoors) do
			door.CanCollide = broken and false or original.CanCollide
			door.Transparency = broken and 1 or original.Transparency
		end
	end

	local function damageGate(amount)
		local previous = gateHealth
		setGateHealth(gateHealth - amount)
		if previous > 0 and gateHealth <= 0 then
			for _, player in ipairs(Players:GetPlayers()) do
				core.sendNotice(player, "The castle gate is broken!")
			end
		end
	end

	local function findMeleeTarget(attacker)
		local attackerRoot = core.getRoot(attacker)
		if not attackerRoot then
			return nil
		end
		local side = sideOf(attacker)
		local look = attackerRoot.CFrame.LookVector
		local best, bestDistance
		for _, target in ipairs(allActors()) do
			if target ~= attacker and sideOf(target) ~= side then
				local root = core.getRoot(target)
				if root then
					local delta = root.Position - attackerRoot.Position
					local distance = delta.Magnitude
					if distance > 0.01 and distance <= Config.Combat.MeleeRange then
						local dot = delta.Unit:Dot(look)
						if dot >= Config.Combat.MinDot and distance < (bestDistance or math.huge) then
							best, bestDistance = { Kind = "Character", Actor = target }, distance
						end
					end
				end
			end
		end
		if side == "Barbarians" and gateHealth > 0 then
			for _, part in ipairs(gateParts) do
				local delta = part.Position - attackerRoot.Position
				local distance = delta.Magnitude
				if distance > 0.01 and distance <= Config.Combat.MeleeRange then
					local dot = delta.Unit:Dot(look)
					if dot >= Config.Combat.MinDot and distance < (bestDistance or math.huge) then
						best, bestDistance = { Kind = "Gate", Part = part }, distance
					end
				end
			end
		end
		return best
	end

	local function attackActor(actor, toolName)
		if type(toolName) ~= "string" then
			return fail("Invalid tool.")
		end
		if not isActiveActor(actor) then
			return fail("You are dead or not in an active character.")
		end
		local className = classOf(actor)
		local damage = Config.Combat.ToolDamage[toolName]
		if not className or not damage or not isClassTool(className, toolName) then
			return fail("This class cannot use that tool.")
		end
		if not hasManagedTool(actor, toolName) then
			return fail("Equip the managed tool in your hand first.")
		end
		local now = os.clock()
		local previous = lastAttack[actor]
		if previous and now - previous < Config.Combat.AttackCooldown then
			return fail("Attack is still cooling down.")
		end
		local target = findMeleeTarget(actor)
		if not target then
			return fail("No enemy is in melee range.")
		end
		if target.Kind == "Gate" and sideOf(actor) ~= "Barbarians" then
			return fail("Only Barbarians can damage the castle gate.")
		end
		lastAttack[actor] = now
		if core.playSound then
			core.playSound(actor, "Swing")
		end
		if target.Kind == "Gate" then
			damageGate(damage)
			if core.playSound then
				core.playSound(actor, "Gate")
			end
			return { Ok = true, Gate = true, Damage = damage, GateHealth = gateHealth }
		end
		local humanoid = core.getHumanoid(target.Actor)
		if not humanoid or humanoid.Health <= 0 then
			return fail("The target is already dead.")
		end
		if humanoid.TakeDamage then
			humanoid:TakeDamage(damage)
		else
			humanoid.Health = math.max(0, humanoid.Health - damage)
		end
		if core.playSound then
			core.playSound(target.Actor, "Hit")
		end
		return { Ok = true, Target = target.Actor.Name, Damage = damage }
	end

	local function repair(player)
		if not isActiveActor(player) then
			return fail("You are dead or not in an active character.")
		end
		local state = core.getState(player)
		if not state or state.Side ~= "Kingdom" then
			return fail("Only Kingdom players can repair the gate.")
		end
		local class = Config.Classes[state.ClassName]
		local canRepair = class and (class.Tools[1] == "Hoe" or class.Tools[1] == "Sickle"
			or class.Tools[2] == "Hoe" or class.Tools[2] == "Sickle")
		if not canRepair then
			return fail("A Hoe or Sickle is required for repairs.")
		end
		if not hasManagedTool(player, "Hoe") and not hasManagedTool(player, "Sickle") then
			return fail("Equip a managed Hoe or Sickle first.")
		end
		local root = core.getRoot(player)
		local nearest, nearestDistance
		if root then
			for _, part in ipairs(gateParts) do
				local distance = (root.Position - part.Position).Magnitude
				if distance < (nearestDistance or math.huge) then
					nearest, nearestDistance = part, distance
				end
			end
		end
		if not nearest or nearestDistance > Config.Combat.Gate.RepairRange then
			return fail("Stand next to the castle gate.")
		end
		if gateHealth >= Config.Combat.Gate.MaxHealth then
			return fail("The gate is already at full health.")
		end
		local now = os.clock()
		local previous = lastRepair[player]
		if previous and now - previous < Config.Combat.Gate.RepairCooldown then
			return fail("Repair is still cooling down.")
		end
		lastRepair[player] = now
		setGateHealth(gateHealth + Config.Combat.Gate.RepairAmount)
		if core.playSound then
			core.playSound(player, "Work")
		end
		core.sendNotice(player, "Gate repaired.")
		return { Ok = true, GateHealth = gateHealth }
	end

	local function start()
		if started then
			return
		end
		initializeGate()
		-- Tool.Activated is observed by the client LocalScript. The server never
		-- trusts a client-supplied target, damage value, or Tool instance.
		attackRemote.OnServerEvent = function(player, toolName)
			attackActor(player, toolName)
		end
		repairRemote.OnServerInvoke = function(player)
			return repair(player)
		end
		started = true
	end

	return {
		start = start,
		attack = attackActor,
		repair = repair,
		getGateHealth = function() return gateHealth end,
	}
end
