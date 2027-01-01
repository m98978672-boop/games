-- Castle & Barbarians diagnostics.
-- Insert as a ModuleScript named CastleBarbariansDiagnostics in ServerScriptService.
-- Run from Studio's Command Bar:
-- require(game:GetService("ServerScriptService").CastleBarbariansDiagnostics)()

local Workspace = game:GetService("Workspace")
local ServerStorage = game:GetService("ServerStorage")

return function()
	local map = Workspace:FindFirstChild("CastleBarbariansMap")
	local assets = ServerStorage:FindFirstChild("CastleBarbariansAssets")
	local mapScale = map and map:GetAttribute("MapScale") or 1
	local missing = {}

	local function fail(path)
		table.insert(missing, path)
		warn("[CastleBarbarians] MISSING: " .. path)
	end

	local function findRelative(root, relative)
		if not root then
			return nil
		end
		local current = root
		for segment in string.gmatch(relative, "[^/]+") do
			if not current then
				return nil
			end
			current = current:FindFirstChild(segment)
		end
		return current
	end

	local function cFrameClose(actual, expected)
		return (actual.Position - expected.Position).Magnitude < 0.01
			and (actual.RightVector - expected.RightVector).Magnitude < 0.01
			and (actual.UpVector - expected.UpVector).Magnitude < 0.01
			and (actual.LookVector - expected.LookVector).Magnitude < 0.01
	end

	local function isWithin(root, object)
		local current = object
		while current do
			if current == root then
				return true
			end
			current = current.Parent
		end
		return false
	end

	local function checkMap(relative)
		local object = findRelative(map, relative)
		if not object then
			fail("Workspace.CastleBarbariansMap/" .. relative)
		end
		return object
	end

	local function checkAsset(relative)
		local object = findRelative(assets, relative)
		if not object then
			fail("ServerStorage.CastleBarbariansAssets/" .. relative)
		end
		return object
	end

	if not map then
		fail("Workspace.CastleBarbariansMap")
	end
	if not assets then
		fail("ServerStorage.CastleBarbariansAssets")
	end

	local detailedParts = 0
	if map then
		for _, descendant in ipairs(map:GetDescendants()) do
			if descendant:IsA("BasePart") and descendant:GetAttribute("CastleTextureStyle") then
				detailedParts += 1
			end
		end
		if detailedParts < 20 then
			fail("Workspace.CastleBarbariansMap (native material detail is missing)")
		end
	end

	local requiredMap = {
		"Ground",
		"Boundaries",
		"Mountains",
		"Castle/Walls",
		"Castle/Gate/MainGate",
		"Castle/Gate/MainGateArch",
		"Castle/Gate/MainGateLeftDoor",
		"Castle/Gate/MainGateRightDoor",
		"Castle/Fields/Field1",
		"Castle/Fields/Field2",
		"Castle/Barn/Building/Floor",
		"Castle/Barn/Furniture/HarvestCounter",
		"Castle/Barn/Furniture/HarvestDropoffPad",
		"Castle/Armory/Building/Floor",
		"Castle/Armory/Furniture/KingThrone",
		"Castle/Armory/Furniture/DecreeBoard",
		"Castle/Armory/Furniture/GuardBench1",
		"Castle/Armory/Furniture/WeaponRackLeft",
		"Castle/Dungeon/Cells/Cell1/Bars",
		"Castle/Dungeon/Cells/Cell1/Cell1Door",
		"Castle/Dungeon/Cells/Cell2/Bars",
		"Castle/Dungeon/Cells/Cell2/Cell2Door",
		"Castle/Dungeon/Building/DungeonCorridorLightAnchor",
		"Forest/Paths/MainRoad",
		"Forest/Paths/SidePathNorth",
		"Forest/Paths/SidePathSouth",
		"Forest/Trees",
		"Forest/Rocks",
		"Forest/Logs",
		"Camp/Tents/Tent1",
		"Camp/Tents/Tent2",
		"Camp/Tents/Tent3",
		"Camp/Campfire/FireFlame",
		"Camp/BarbarianKingThroneArea/BarbarianKingThrone",
		"Points/Spawns/WorkerSpawn",
		"Points/Spawns/GuardSpawn",
		"Points/Spawns/KingSpawn",
		"Points/Spawns/BarbarianSpawn",
		"Points/Spawns/BarbarianKingSpawn",
		"Points/Spawns/PlayerSpawn",
		"Points/Work/FieldWork1",
		"Points/Work/FieldWork2",
		"Points/Work/FieldWork3",
		"Points/Work/FieldWork4",
		"Points/Work/HarvestDropoff",
		"Points/Castle/DungeonEntrance",
		"Points/Castle/KingThronePlace",
		"Points/Castle/DecreeBoardPlace",
		"Points/Dungeon/Cell1Front",
		"Points/Dungeon/Cell1Inside",
		"Points/Dungeon/Cell2Front",
		"Points/Dungeon/Cell2Inside",
		"Points/Dungeon/GuardSpot",
		"Points/Forest/Patrol1",
		"Points/Forest/Patrol2",
		"Points/Forest/Patrol3",
		"Points/Forest/Patrol4",
		"Points/Forest/BarbarianGather1",
		"Points/Forest/BarbarianGather2",
		"Points/Camp/BarbarianGather1",
		"Points/Camp/BarbarianGather2",
		"Points/Camp/BarbarianGather3",
		"Points/Camp/BarbarianRally",
		"Points/Camp/BarbarianKingPlace",
		"Points/Path/CampToCastle1",
		"Points/Path/CampToCastle2",
		"Points/Path/CampToCastle3",
		"Points/Path/CampToCastle4",
		"Points/Path/CampToCastle5",
	}
	for _, relative in ipairs(requiredMap) do
		checkMap(relative)
	end

	local requiredAssets = {
		"Characters/Worker",
		"Characters/Guard",
		"Characters/King",
		"Characters/Barbarian",
		"Characters/BarbarianKing",
		"Tools/Sword",
		"Tools/Spear",
		"Tools/BattleAxe",
		"Tools/Club",
		"Tools/Dagger",
		"Tools/Hoe",
		"Tools/Sickle",
	}
	for _, relative in ipairs(requiredAssets) do
		checkAsset(relative)
	end

	-- Check the actual world-space field dimensions. Soil is a horizontal
	-- X/Z plane in Roblox, so its second dimension is Y (thickness), not depth.
	for _, fieldName in ipairs({ "Field1", "Field2" }) do
		local field = findRelative(map, "Castle/Fields/" .. fieldName)
		local soil = field and field:FindFirstChild(fieldName .. "_Soil")
		if soil and soil:IsA("BasePart") then
			if soil.Size.X + 0.01 < 140 * mapScale or soil.Size.Z + 0.01 < 90 * mapScale then
				fail(string.format("Workspace.CastleBarbariansMap/Castle/Fields/%s/%s_Soil (expected at least %g x %g on X/Z, got %s)",
					fieldName, fieldName, 140 * mapScale, 90 * mapScale, tostring(soil.Size)))
			end
		elseif field then
			fail("Workspace.CastleBarbariansMap/Castle/Fields/" .. fieldName .. "/" .. fieldName .. "_Soil")
		end
	end

	-- Catch the former Z-up ground regression as well as a missing Ground.
	local ground = findRelative(map, "Ground")
	if ground and ground:IsA("BasePart") then
		if math.abs(ground.Size.X - 900 * mapScale) > 0.01
			or math.abs(ground.Size.Y - 4 * mapScale) > 0.01
			or math.abs(ground.Size.Z - 900 * mapScale) > 0.01 then
			fail("Workspace.CastleBarbariansMap/Ground (expected a " .. tostring(900 * mapScale) .. " x "
				.. tostring(4 * mapScale) .. " x " .. tostring(900 * mapScale) .. " Y-up ground part, got "
				.. tostring(ground.Size) .. ")")
		end
		local groundPosition = ground.CFrame.Position
		if math.abs(groundPosition.X) > 0.01 or math.abs(groundPosition.Y + 2 * mapScale) > 0.01 or math.abs(groundPosition.Z) > 0.01 then
			fail("Workspace.CastleBarbariansMap/Ground (expected center (0, " .. tostring(-2 * mapScale) .. ", 0), got "
				.. tostring(groundPosition) .. ")")
		end
	end
	local playerSpawn = findRelative(map, "Points/Spawns/PlayerSpawn")
	if playerSpawn and playerSpawn:IsA("BasePart") then
		local spawnPosition = playerSpawn.CFrame.Position
		if math.abs(spawnPosition.Y - 0.5) > 0.01 or math.abs(spawnPosition.X) > 0.01 or math.abs(spawnPosition.Z) > 0.01 then
			fail("Workspace.CastleBarbariansMap/Points/Spawns/PlayerSpawn (expected ground-level center (0, 0.5, 0), got " .. tostring(spawnPosition) .. ")")
		end
	end

	-- Check that each character template has the standard R6 parts, joints,
	-- and the grip attachments needed by physical Tools. These are structural
	-- checks; Studio Playtest is still required for physics and animation.
	for _, className in ipairs({ "Worker", "Guard", "King", "Barbarian", "BarbarianKing" }) do
		local model = findRelative(assets, "Characters/" .. className)
		if model then
			local assetPath = "ServerStorage.CastleBarbariansAssets/Characters/" .. className
			for _, partName in ipairs({
				"Humanoid", "HumanoidRootPart", "Torso", "Head",
				"Left Arm", "Right Arm", "Left Leg", "Right Leg",
				"RootJoint", "Neck", "Left Shoulder", "Right Shoulder", "Left Hip", "Right Hip",
				"RootAttachment", "NeckAttachment", "BodyFrontAttachment", "BodyBackAttachment",
				"LeftCollarAttachment", "RightCollarAttachment", "WaistFrontAttachment", "WaistCenterAttachment", "WaistBackAttachment",
				"LeftGripAttachment", "RightGripAttachment",
				"CastleFace", "FaceEyeLeft", "FaceEyeRight", "FaceMouth",
			}) do
				if not model:FindFirstChild(partName, true) then
					fail(assetPath .. "/" .. partName)
				end
			end
			local humanoid = model:FindFirstChild("Humanoid")
			if humanoid and humanoid.RigType ~= Enum.HumanoidRigType.R6 then
				fail(assetPath .. "/Humanoid (RigType must be R6)")
			end

			local hrp = model:FindFirstChild("HumanoidRootPart")
			local torso = model:FindFirstChild("Torso")
			local head = model:FindFirstChild("Head")
			local leftArm = model:FindFirstChild("Left Arm")
			local rightArm = model:FindFirstChild("Right Arm")
			local leftLeg = model:FindFirstChild("Left Leg")
			local rightLeg = model:FindFirstChild("Right Leg")
			if hrp and torso and head and leftArm and rightArm and leftLeg and rightLeg then
				local expectedParts = {
					{ hrp, Vector3.new(2, 2, 1), Vector3.new(0, 0, 0) },
					{ torso, Vector3.new(2, 2, 1), Vector3.new(0, 0, 0) },
					{ head, Vector3.new(2, 1, 1), Vector3.new(0, 1.5, 0) },
					{ leftArm, Vector3.new(1, 2, 1), Vector3.new(-1.5, 0, 0) },
					{ rightArm, Vector3.new(1, 2, 1), Vector3.new(1.5, 0, 0) },
					{ leftLeg, Vector3.new(1, 2, 1), Vector3.new(-0.5, -2, 0) },
					{ rightLeg, Vector3.new(1, 2, 1), Vector3.new(0.5, -2, 0) },
				}
				for _, expected in ipairs(expectedParts) do
					local bodyPart, expectedSize, expectedOffset = expected[1], expected[2], expected[3]
					local actualOffset = hrp.CFrame:ToObjectSpace(bodyPart.CFrame).Position
					if (bodyPart.Size - expectedSize).Magnitude > 0.01 or (actualOffset - expectedOffset).Magnitude > 0.01 then
						fail(assetPath .. "/" .. bodyPart.Name .. " (expected Y-up size/offset " .. tostring(expectedSize) .. " / " .. tostring(expectedOffset) .. ")")
					end
				end
			end

			if hrp and torso and head and leftArm and rightArm and leftLeg and rightLeg then
				local rootRotation = CFrame.Angles(-math.pi / 2, 0, math.pi)
				local expectedJoints = {
				["RootJoint"] = { hrp, torso, CFrame.new(0, 0, 0), CFrame.new(0, 0, 0), rootRotation },
				["Neck"] = { torso, head, CFrame.new(0, 1, 0), CFrame.new(0, -0.5, 0), rootRotation },
				["Left Shoulder"] = { torso, leftArm, CFrame.new(-1, 0.5, 0), CFrame.new(0.5, 0.5, 0), CFrame.Angles(0, -math.pi / 2, 0) },
				["Right Shoulder"] = { torso, rightArm, CFrame.new(1, 0.5, 0), CFrame.new(-0.5, 0.5, 0), CFrame.Angles(0, math.pi / 2, 0) },
				["Left Hip"] = { torso, leftLeg, CFrame.new(-1, -1, 0), CFrame.new(-0.5, 1, 0), CFrame.Angles(0, -math.pi / 2, 0) },
				["Right Hip"] = { torso, rightLeg, CFrame.new(1, -1, 0), CFrame.new(0.5, 1, 0), CFrame.Angles(0, math.pi / 2, 0) },
			}
			for jointName, expected in pairs(expectedJoints) do
				local joint = model:FindFirstChild(jointName, true)
				if joint and (not joint:IsA("Motor6D") or not joint.Part0 or not joint.Part1
					or not joint.Part0:IsA("BasePart") or not joint.Part1:IsA("BasePart")) then
					fail(assetPath .. "/" .. jointName .. " (invalid Motor6D links)")
				elseif joint then
					local part0Frame = joint.Part0.CFrame * joint.C0
					local part1Frame = joint.Part1.CFrame * joint.C1
					if not cFrameClose(part0Frame, part1Frame) then
						fail(assetPath .. "/" .. jointName .. " (C0/C1 do not preserve the initial pose)")
					end
					if joint.MaxVelocity ~= 0.1 then
						fail(assetPath .. "/" .. jointName .. " (MaxVelocity must be 0.1 for the classic R6 rig)")
					end
					if joint.Part0 ~= expected[1] or joint.Part1 ~= expected[2]
						or not cFrameClose(joint.C0, expected[3] * expected[5])
						or not cFrameClose(joint.C1, expected[4] * expected[5]) then
						fail(assetPath .. "/" .. jointName .. " (does not match the classic R6 joint frames)")
					end
				end
			end
			for _, gripInfo in ipairs({
				{ "LeftGripAttachment", leftArm },
				{ "RightGripAttachment", rightArm },
			}) do
				local attachmentName, expectedParent = gripInfo[1], gripInfo[2]
				local grip = model:FindFirstChild(attachmentName, true)
				if grip and not grip:IsA("Attachment") then
					fail(assetPath .. "/" .. attachmentName .. " (expected an Attachment)")
				elseif grip and (grip.Parent ~= expectedParent or (grip.Position - Vector3.new(0, -1, 0)).Magnitude > 0.01) then
					fail(assetPath .. "/" .. attachmentName .. " (expected the standard R6 hand position)")
				elseif grip and grip.Orientation.Magnitude > 0.01 then
					fail(assetPath .. "/" .. attachmentName .. " (classic R6 grips use identity rotation, not the R15 -90 degree X turn)")
				end
			end
			end
		end
	end

	-- Check that every Tool has exactly one direct Handle and that every
	-- visible model piece is welded to that Handle.
	for _, toolName in ipairs({ "Sword", "Spear", "BattleAxe", "Club", "Dagger", "Hoe", "Sickle" }) do
		local tool = findRelative(assets, "Tools/" .. toolName)
		if tool then
			if not tool:IsA("Tool") then
				fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. " (expected a Tool)")
			else
				local handles = {}
				for _, child in ipairs(tool:GetChildren()) do
					if child.Name == "Handle" then
						table.insert(handles, child)
					end
				end
				local handle = handles[1]
				if #handles ~= 1 or not handle or not handle:IsA("BasePart") then
					fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. " (expected exactly one direct BasePart Handle)")
				elseif handle.Anchored then
					fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. "/Handle (Anchored must be false)")
				elseif handle.CanCollide then
					fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. "/Handle (CanCollide must be false)")
				end
				if not tool.RequiresHandle then
					fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. " (RequiresHandle must be true)")
				end
				local visibleParts = {}
				local visiblePartCount = 0
				local welds = {}
				for _, descendant in ipairs(tool:GetDescendants()) do
					if descendant:IsA("BasePart") then
						if descendant.Anchored then
							fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. "/" .. descendant.Name .. " (Anchored must be false)")
						end
						if descendant.CanCollide then
							fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. "/" .. descendant.Name .. " (CanCollide must be false)")
						end
						if descendant.Name ~= "Handle" and descendant.Transparency < 1 then
							visibleParts[descendant] = true
							visiblePartCount += 1
						end
					elseif descendant:IsA("WeldConstraint") or descendant:IsA("Weld") then
						table.insert(welds, descendant)
					end
				end
				if visiblePartCount == 0 then
					fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. " (no visible model parts)")
				end

				if handle and handle:IsA("BasePart") then
					local adjacent = {}
					for _, weld in ipairs(welds) do
						local part0, part1 = weld.Part0, weld.Part1
						if not part0 or not part1 or not part0:IsA("BasePart") or not part1:IsA("BasePart") then
							fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. "/" .. weld.Name .. " (invalid Part0/Part1)")
						elseif not isWithin(tool, part0) or not isWithin(tool, part1) then
							fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. "/" .. weld.Name .. " (references a part outside this Tool)")
						else
							adjacent[part0] = adjacent[part0] or {}
							table.insert(adjacent[part0], part1)
							adjacent[part1] = adjacent[part1] or {}
							table.insert(adjacent[part1], part0)
						end
					end

					-- Breadth-first search verifies the actual weld graph, not just a weld count.
					local reached = { [handle] = true }
					local queue = { handle }
					local queueIndex = 1
					while queueIndex <= #queue do
						local current = queue[queueIndex]
						queueIndex += 1
						for _, nextPart in ipairs(adjacent[current] or {}) do
							if not reached[nextPart] then
								reached[nextPart] = true
								table.insert(queue, nextPart)
							end
						end
					end
					for visiblePart in pairs(visibleParts) do
						if not reached[visiblePart] then
							fail("ServerStorage.CastleBarbariansAssets/Tools/" .. toolName .. "/" .. visiblePart.Name .. " (not connected to Handle by a weld)")
						end
					end
				end
			end
		end
	end

	if #missing == 0 then
		print("[CastleBarbarians] DIAGNOSTICS OK: structure, Y-up dimensions, R6 links and Tool handles are present.")
		print("[CastleBarbarians] Playtest is still required to verify physics, animation and R6 grip visibility.")
	else
		warn(string.format("[CastleBarbarians] DIAGNOSTICS FAILED: %d missing or invalid item(s).", #missing))
	end
	return missing
end
