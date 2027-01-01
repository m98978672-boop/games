-- Castle & Barbarians: complete Roblox Studio world generator.
-- Insert as a ModuleScript named CastleBarbariansGenerator in ServerScriptService.
-- Run from Studio's Command Bar:
-- require(game:GetService("ServerScriptService").CastleBarbariansGenerator)()
--
-- Only built-in Roblox instances and native materials are used: no external
-- asset IDs, meshes, texture files, Toolbox content, or third-party libraries.

local Workspace = game:GetService("Workspace")
local ServerStorage = game:GetService("ServerStorage")

local OWNED_ATTRIBUTE = "CastleBarbariansOwned"
local GENERATOR_NAME = "CastleBarbariansGenerator"
local MAP_NAME = "CastleBarbariansMap"
local ASSETS_NAME = "CastleBarbariansAssets"
-- Authoring coordinates describe the original 900 x 900 layout. The finished
-- world is proportionally normalized to 180 x 180 so a standard R6 character
-- remains a normal size relative to buildings, fields and paths.
local MAP_WIDTH = 900
local MAP_DEPTH = 900
local MAP_SCALE = 0.2
local WORLD_MAP_WIDTH = MAP_WIDTH * MAP_SCALE
local WORLD_MAP_DEPTH = MAP_DEPTH * MAP_SCALE

-- The layout helpers below use a readable Z-up authoring convention:
-- X/Y are the ground plane and Z is height. Roblox itself is Y-up.
-- Conjugating by this rotation converts both position and orientation while
-- preserving the intended shape of rotated layout parts.
local LAYOUT_TO_WORLD = CFrame.Angles(-math.pi / 2, 0, 0)
local WORLD_TO_LAYOUT = LAYOUT_TO_WORLD:Inverse()

local function layoutCFrame(cf)
	return LAYOUT_TO_WORLD * cf * WORLD_TO_LAYOUT
end

local function layoutSize(size)
	-- Sizes are positive dimensions; the signed axis permutation is irrelevant
	-- for a box's extents. This converts (X, Y, Z) to Roblox (X, Z, Y).
	return Vector3.new(size.X, size.Z, size.Y)
end

local C = {
	Grass = Color3.fromRGB(76, 174, 82),
	GrassDark = Color3.fromRGB(54, 143, 67),
	Dirt = Color3.fromRGB(151, 105, 61),
	Soil = Color3.fromRGB(112, 72, 43),
	Row = Color3.fromRGB(132, 86, 45),
	CropStem = Color3.fromRGB(46, 125, 50),
	CropLeaf = Color3.fromRGB(87, 190, 74),
	Leaf = Color3.fromRGB(55, 155, 67),
	LeafDark = Color3.fromRGB(37, 125, 57),
	Wood = Color3.fromRGB(145, 91, 46),
	WoodDark = Color3.fromRGB(94, 59, 35),
	Stone = Color3.fromRGB(157, 157, 145),
	StoneDark = Color3.fromRGB(111, 116, 112),
	Brick = Color3.fromRGB(177, 111, 77),
	BrickAlt = Color3.fromRGB(151, 91, 67),
	Path = Color3.fromRGB(190, 177, 145),
	Iron = Color3.fromRGB(143, 155, 165),
	IronDark = Color3.fromRGB(85, 96, 108),
	Skin = Color3.fromRGB(238, 184, 137),
	FaceDark = Color3.fromRGB(35, 25, 25),
	Mouth = Color3.fromRGB(105, 45, 40),
	WorkerShirt = Color3.fromRGB(65, 115, 170),
	GuardArmor = Color3.fromRGB(112, 132, 150),
	KingCloth = Color3.fromRGB(137, 60, 145),
	KingTrim = Color3.fromRGB(239, 193, 65),
	BarbarianCloth = Color3.fromRGB(139, 82, 50),
	BarbarianKingCloth = Color3.fromRGB(105, 45, 35),
	Gold = Color3.fromRGB(247, 205, 65),
	Flame = Color3.fromRGB(255, 126, 35),
	TentRed = Color3.new(0.70, 0.12, 0.10),
	TentBlue = Color3.new(0.15, 0.35, 0.70),
	Mountain = Color3.new(0.48, 0.50, 0.48),
	MountainDark = Color3.new(0.34, 0.36, 0.35),
	White = Color3.new(1, 1, 1),
}

return function()
	local serial = 0

	local function own(instance)
		instance:SetAttribute(OWNED_ATTRIBUTE, true)
		return instance
	end

	local function make(className, name, parent)
		local object = Instance.new(className)
		object.Name = name
		own(object)
		if parent then
			object.Parent = parent
		end
		return object
	end

	local function uniqueName(prefix)
		serial += 1
		return string.format("%s_%04d", prefix, serial)
	end

	-- Refuse to delete a same-named folder that this generator does not own.
	-- If a user added an unmarked object inside an owned root, stop as well.
	local function inspectRoot(service, name)
		local existing = service:FindFirstChild(name)
		if not existing then
			return nil
		end
		if not existing:IsA("Folder") or not existing:GetAttribute(OWNED_ATTRIBUTE) then
			error(string.format("Cannot replace %s: a different object already uses that name.", name))
		end
		for _, descendant in ipairs(existing:GetDescendants()) do
			-- Roblox can create this internal object when a SpawnLocation listens
			-- for touches (including AllowTeamChangeOnTouch). It is not user content.
			local parent = descendant.Parent
			local engineTouchInterest = descendant:IsA("TouchInterest")
				and parent
				and parent:IsA("SpawnLocation")
				and parent.AllowTeamChangeOnTouch == true
			if not descendant:GetAttribute(OWNED_ATTRIBUTE) and not engineTouchInterest then
				error(string.format("Cannot replace %s: unmarked user object %s was preserved.", name, descendant:GetFullName()))
			end
		end
		return existing
	end

	local oldMap = inspectRoot(Workspace, MAP_NAME)
	local oldAssets = inspectRoot(ServerStorage, ASSETS_NAME)
	if oldMap then
		oldMap:Destroy()
	end
	if oldAssets then
		oldAssets:Destroy()
	end

	local map = make("Folder", MAP_NAME, Workspace)
	map:SetAttribute("Generator", GENERATOR_NAME)
	map:SetAttribute("MapWidth", WORLD_MAP_WIDTH)
	map:SetAttribute("MapDepth", WORLD_MAP_DEPTH)
	map:SetAttribute("AuthoringMapWidth", MAP_WIDTH)
	map:SetAttribute("AuthoringMapDepth", MAP_DEPTH)
	map:SetAttribute("MapScale", MAP_SCALE)
	map:SetAttribute("CastleInteriorWidth", 348 * MAP_SCALE)
	map:SetAttribute("CastleInteriorDepth", 348 * MAP_SCALE)
	map:SetAttribute("CastleOuterWidth", 380 * MAP_SCALE)
	map:SetAttribute("CastleOuterDepth", 380 * MAP_SCALE)
	map:SetAttribute("WallHeight", 48 * MAP_SCALE)
	map:SetAttribute("GateWidth", 48 * MAP_SCALE)

	local assets = make("Folder", ASSETS_NAME, ServerStorage)
	assets:SetAttribute("Generator", GENERATOR_NAME)

	local function part(parent, name, cf, size, color, options)
		options = options or {}
		local p = make("Part", name)
		p.Shape = options.shape or Enum.PartType.Block
		p.Size = size
		p.CFrame = cf
		p.Color = color
		p.Material = options.material or Enum.Material.SmoothPlastic
		p.Transparency = options.transparency or 0
		p.Anchored = options.anchored ~= false
		p.CanCollide = options.canCollide ~= false
		p.CanQuery = options.canQuery ~= false
		p.CanTouch = options.canTouch ~= false
		p.CastShadow = options.castShadow ~= false
		p.TopSurface = Enum.SurfaceType.Smooth
		p.BottomSurface = Enum.SurfaceType.Smooth
		-- Parent last so Studio does not replicate a default part at the origin.
		p.Parent = parent
		return p
	end

	local function mapPart(parent, name, cf, size, color, options)
		return part(parent, name, layoutCFrame(cf), layoutSize(size), color, options)
	end

	local function boxAt(parent, name, x, y, z, sx, sy, sz, color, options)
		return mapPart(parent, name, CFrame.new(x, y, z), Vector3.new(sx, sy, sz), color, options)
	end

	local function pathPart(parent, name, x, y, sx, sy, color)
		return boxAt(parent, name, x, y, 0.12, sx, sy, 0.24, color or C.Path, {
			canCollide = false,
			canQuery = false,
			canTouch = false,
			castShadow = false,
		})
	end

	local function point(parent, name, x, y, z, attributes)
		local p = boxAt(parent, name, x, y, z, 4, 4, 4, C.White, {
			transparency = 1,
			canCollide = false,
			canQuery = false,
			canTouch = false,
			castShadow = false,
		})
		p:SetAttribute("PointType", name)
		for key, value in pairs(attributes or {}) do
			p:SetAttribute(key, value)
		end
		return p
	end

	local function lightOn(basePart, name, color, brightness, range)
		-- PointLight must be a direct child of a BasePart in Workspace.
		local light = make("PointLight", name)
		light.Color = color
		light.Brightness = brightness
		light.Range = range
		light.Shadows = false
		light.Parent = basePart
		return light
	end

	local function lightAt(parent, name, x, y, z, color, brightness, range)
		local anchor = boxAt(parent, name .. "Anchor", x, y, z, 1, 1, 1, C.White, {
			transparency = 1,
			canCollide = false,
			canQuery = false,
			canTouch = false,
			castShadow = false,
		})
		lightOn(anchor, name, color, brightness, range)
		return anchor
	end

	local function torch(parent, name, x, y)
		boxAt(parent, name .. "Post", x, y, 8, 4, 4, 16, C.WoodDark)
		local flame = boxAt(parent, name .. "Flame", x, y, 18, 5, 5, 8, C.Flame, {
			material = Enum.Material.Neon,
			canCollide = false,
			canQuery = false,
			canTouch = false,
		})
		lightOn(flame, name .. "Light", Color3.new(1, 0.55, 0.20), 1.4, 48)
	end

	local function wallXWithDoor(parent, prefix, y, x1, x2, doorCenter, doorWidth, height, thickness, color)
		local left = doorCenter - doorWidth / 2
		local right = doorCenter + doorWidth / 2
		if left > x1 then
			boxAt(parent, uniqueName(prefix), (x1 + left) / 2, y, height / 2, left - x1, thickness, height, color)
		end
		if right < x2 then
			boxAt(parent, uniqueName(prefix), (right + x2) / 2, y, height / 2, x2 - right, thickness, height, color)
		end
	end

	local function brickWallX(parent, prefix, y, x1, x2, height)
		for course = 0, math.ceil(height / 8) - 1 do
			local z = course * 8 + 4
			local offset = (course % 2) * 8
			local cursor = x1 - offset
			while cursor < x2 do
				local a = math.max(x1, cursor)
				local b = math.min(x2, cursor + 16)
				if b - a > 0.3 then
					boxAt(parent, uniqueName(prefix), (a + b) / 2, y, z, b - a - 0.2, 16, 7.7,
						(course % 2 == 0) and C.Brick or C.BrickAlt)
				end
				cursor += 16
			end
		end
	end

	local function brickWallY(parent, prefix, x, y1, y2, height)
		for course = 0, math.ceil(height / 8) - 1 do
			local z = course * 8 + 4
			local offset = (course % 2) * 8
			local cursor = y1 - offset
			while cursor < y2 do
				local a = math.max(y1, cursor)
				local b = math.min(y2, cursor + 16)
				if b - a > 0.3 then
					boxAt(parent, uniqueName(prefix), x, (a + b) / 2, z, 16, b - a - 0.2, 7.7,
						(course % 2 == 0) and C.Brick or C.BrickAlt)
				end
				cursor += 16
			end
		end
	end

	-- Ground and the invisible outer boundary.
	boxAt(map, "Ground", 0, 0, -2, MAP_WIDTH, MAP_DEPTH, 4, C.Grass)
	local boundaries = make("Folder", "Boundaries", map)
	local boundaryOptions = {
		transparency = 1,
		canQuery = false,
		canTouch = false,
		castShadow = false,
	}
	boxAt(boundaries, "NorthBoundary", 0, 454, 50, 920, 8, 100, C.White, boundaryOptions)
	boxAt(boundaries, "SouthBoundary", 0, -454, 50, 920, 8, 100, C.White, boundaryOptions)
	boxAt(boundaries, "EastBoundary", 454, 0, 50, 8, 920, 100, C.White, boundaryOptions)
	boxAt(boundaries, "WestBoundary", -454, 0, 50, 8, 920, 100, C.White, boundaryOptions)

	local castle = make("Folder", "Castle", map)
	local walls = make("Folder", "Walls", castle)
	-- Outer castle: 380 x 380. Inner clear space: 348 x 348.
	brickWallY(walls, "WestBrick", -412, -190, 190, 48)
	brickWallX(walls, "NorthBrick", 182, -420, -40, 48)
	brickWallX(walls, "SouthBrick", -182, -420, -40, 48)
	-- The east wall has a 48-stud opening toward the forest.
	brickWallY(walls, "EastSouthBrick", -48, -190, -24, 48)
	brickWallY(walls, "EastNorthBrick", -48, 24, 190, 48)

	local gate = make("Folder", "Gate", castle)
	boxAt(gate, "MainGateArch", -48, 0, 44, 16, 48, 8, C.BrickAlt)
	local mainGate = point(gate, "MainGate", -48, 0, 20, { PointKind = "CastleGate" })
	mainGate.Size = layoutSize(Vector3.new(8, 48, 40))
	-- Open door leaves keep the prototype route walkable. Future scripts can rotate them.
	boxAt(gate, "MainGateLeftDoor", -60, -30, 18, 24, 4, 36, C.WoodDark)
	boxAt(gate, "MainGateRightDoor", -36, 30, 18, 24, 4, 36, C.WoodDark)

	local castlePaths = make("Folder", "Paths", castle)
	pathPart(castlePaths, "GateToCourtyard", -230, 0, 348, 16)
	pathPart(castlePaths, "ArmoryPath", -135, 25, 24, 50)
	pathPart(castlePaths, "DungeonPath", -135, -20, 24, 40)
	pathPart(castlePaths, "FieldEdgePath", -240, 55, 12, 110, C.Dirt)
	pathPart(castlePaths, "BarnPath", -280, 110, 80, 12, C.Dirt)
	pathPart(castlePaths, "Field1Aisle", -320, 55, 140, 8, C.Dirt)
	pathPart(castlePaths, "Field2Aisle", -320, -55, 140, 8, C.Dirt)

	-- Two large fields, each exactly 140 x 90 studs, inside the castle walls.
	local fields = make("Folder", "Fields", castle)
	local function makeField(name, cx, cy)
		local field = make("Folder", name, fields)
		field:SetAttribute("Width", 140 * MAP_SCALE)
		field:SetAttribute("Depth", 90 * MAP_SCALE)
		field:SetAttribute("AuthoringWidth", 140)
		field:SetAttribute("AuthoringDepth", 90)
		boxAt(field, name .. "_Soil", cx, cy, 0.3, 140, 90, 0.6, C.Soil, {
			canCollide = false,
			canQuery = false,
			canTouch = false,
		})
		for _, offset in ipairs({ -30, -10, 10, 30 }) do
			local rowY = cy + offset
			boxAt(field, uniqueName("CropRow"), cx, rowY, 0.75, 120, 6, 0.5, C.Row, {
				canCollide = false,
				canQuery = false,
				canTouch = false,
			})
			for _, dx in ipairs({ -45, -15, 15, 45 }) do
				local x = cx + dx
				boxAt(field, uniqueName("CropStem"), x, rowY, 2.2, 2, 2, 3, C.CropStem, {
					canCollide = false,
					canQuery = false,
					canTouch = false,
				})
				boxAt(field, uniqueName("CropLeaves"), x, rowY, 4, 5, 4, 2, C.CropLeaf, {
					canCollide = false,
					canQuery = false,
					canTouch = false,
				})
			end
		end
		return field
	end
	makeField("Field1", -320, 55)
	makeField("Field2", -320, -55)

	-- Barn / harvest warehouse, north of the fields.
	local barn = make("Folder", "Barn", castle)
	local barnBuilding = make("Folder", "Building", barn)
	boxAt(barnBuilding, "Floor", -320, 140, 0.1, 120, 50, 0.2, C.WoodDark, {
		canCollide = false,
		canQuery = false,
		canTouch = false,
	})
	wallXWithDoor(barnBuilding, "BarnSouthWall", 115, -380, -260, -320, 32, 28, 4, C.Wood)
	boxAt(barnBuilding, "BarnNorthWall", -320, 165, 14, 120, 4, 28, C.Wood)
	boxAt(barnBuilding, "BarnWestWall", -380, 140, 14, 4, 50, 28, C.Wood)
	boxAt(barnBuilding, "BarnEastWall", -260, 140, 14, 4, 50, 28, C.Wood)
	boxAt(barnBuilding, "BarnRoof", -320, 140, 30, 124, 54, 4, C.WoodDark)
	boxAt(barnBuilding, "BarnDoorLeftPost", -336, 115, 14, 4, 4, 28, C.WoodDark)
	boxAt(barnBuilding, "BarnDoorRightPost", -304, 115, 14, 4, 4, 28, C.WoodDark)
	local barnFurniture = make("Folder", "Furniture", barn)
	boxAt(barnFurniture, "HarvestDropoffPad", -320, 130, 0.3, 16, 16, 0.6, C.CropLeaf, {
		transparency = 0.35,
		canCollide = false,
		canQuery = false,
		canTouch = false,
	})
	boxAt(barnFurniture, "HarvestCounter", -320, 155, 3.2, 30, 8, 6, C.Wood)
	boxAt(barnFurniture, "BarnCrate1", -365, 155, 4, 8, 8, 8, C.Wood)
	boxAt(barnFurniture, "BarnCrate2", -350, 155, 4, 8, 8, 8, C.WoodDark)

	-- Armory: king, decree board, guard furniture and weapon racks.
	local armory = make("Folder", "Armory", castle)
	local armoryBuilding = make("Folder", "Building", armory)
	boxAt(armoryBuilding, "Floor", -135, 105, 0.1, 130, 110, 0.2, C.StoneDark, {
		canCollide = false,
		canQuery = false,
		canTouch = false,
	})
	wallXWithDoor(armoryBuilding, "ArmorySouthWall", 50, -200, -70, -135, 32, 32, 4, C.Stone)
	boxAt(armoryBuilding, "ArmoryNorthWall", -135, 160, 16, 130, 4, 32, C.Stone)
	boxAt(armoryBuilding, "ArmoryWestWall", -200, 105, 16, 4, 110, 32, C.Stone)
	boxAt(armoryBuilding, "ArmoryEastWall", -70, 105, 16, 4, 110, 32, C.Stone)
	boxAt(armoryBuilding, "ArmoryRoof", -135, 105, 34, 134, 114, 4, C.BrickAlt)
	boxAt(armoryBuilding, "ArmoryDoor", -155, 45, 16, 4, 20, 32, C.WoodDark)
	boxAt(armoryBuilding, "ArmoryDoorLeftPost", -151, 50, 16, 4, 4, 32, C.StoneDark)
	boxAt(armoryBuilding, "ArmoryDoorRightPost", -119, 50, 16, 4, 4, 32, C.StoneDark)

	local armoryFurniture = make("Folder", "Furniture", armory)
	boxAt(armoryFurniture, "KingThrone", -175, 140, 2.2, 14, 14, 4, C.Gold)
	boxAt(armoryFurniture, "KingThroneSeat", -175, 140, 5.2, 14, 12, 4, C.KingCloth)
	boxAt(armoryFurniture, "KingThroneBack", -175, 147, 11.2, 14, 4, 16, C.KingCloth)
	boxAt(armoryFurniture, "DecreeBoard", -145, 156, 16.2, 26, 2, 18, C.WoodDark)
	boxAt(armoryFurniture, "DecreePaper1", -151, 154.8, 17, 8, 0.3, 10, C.White, { canCollide = false })
	boxAt(armoryFurniture, "DecreePaper2", -139, 154.8, 17, 8, 0.3, 10, C.White, { canCollide = false })
	boxAt(armoryFurniture, "GuardBench1", -100, 140, 2.2, 20, 6, 4, C.Wood)
	boxAt(armoryFurniture, "GuardBench2", -100, 120, 2.2, 20, 6, 4, C.Wood)
	boxAt(armoryFurniture, "WeaponRackLeft", -190, 90, 8.2, 4, 24, 16, C.WoodDark)
	boxAt(armoryFurniture, "WeaponRackRight", -80, 90, 8.2, 4, 24, 16, C.WoodDark)
	boxAt(armoryFurniture, "RackSwordLeft", -190, 90, 12, 1, 1, 12, C.Iron, { canCollide = false })
	boxAt(armoryFurniture, "RackSwordRight", -80, 90, 12, 1, 1, 12, C.Iron, { canCollide = false })
	boxAt(armoryFurniture, "ArmoryTableTop", -135, 100, 4.2, 30, 16, 4, C.Wood)
	boxAt(armoryFurniture, "ArmoryTableLeg1", -146, 94, 1.2, 3, 3, 2, C.WoodDark)
	boxAt(armoryFurniture, "ArmoryTableLeg2", -124, 94, 1.2, 3, 3, 2, C.WoodDark)
	boxAt(armoryFurniture, "ArmoryTableLeg3", -146, 106, 1.2, 3, 3, 2, C.WoodDark)
	boxAt(armoryFurniture, "ArmoryTableLeg4", -124, 106, 1.2, 3, 3, 2, C.WoodDark)
	boxAt(armoryFurniture, "ArmoryShield", -198, 125, 16, 2, 12, 16, C.GuardArmor)
	boxAt(armoryFurniture, "ArmoryCrate", -85, 150, 4, 8, 8, 8, C.Wood)
	lightAt(armoryBuilding, "ArmoryLight", -135, 105, 27, Color3.new(1, 0.85, 0.55), 1.2, 75)

	-- Dungeon: two separate cells, a guard corridor and open prototype doors.
	local dungeon = make("Folder", "Dungeon", castle)
	local dungeonBuilding = make("Folder", "Building", dungeon)
	boxAt(dungeonBuilding, "Floor", -135, -100, 0.1, 150, 120, 0.2, C.StoneDark, {
		canCollide = false,
		canQuery = false,
		canTouch = false,
	})
	wallXWithDoor(dungeonBuilding, "DungeonNorthWall", -40, -210, -60, -135, 32, 32, 4, C.StoneDark)
	boxAt(dungeonBuilding, "DungeonSouthWall", -135, -160, 16, 150, 4, 32, C.StoneDark)
	boxAt(dungeonBuilding, "DungeonWestWall", -210, -100, 16, 4, 120, 32, C.StoneDark)
	boxAt(dungeonBuilding, "DungeonEastWall", -60, -100, 16, 4, 120, 32, C.StoneDark)
	boxAt(dungeonBuilding, "DungeonRoof", -135, -100, 34, 154, 124, 4, C.StoneDark)
	boxAt(dungeonBuilding, "DungeonDoor", -155, -35, 16, 4, 20, 32, C.IronDark)
	boxAt(dungeonBuilding, "CellPartition", -135, -118, 14, 8, 76, 28, C.StoneDark)

	local cells = make("Folder", "Cells", dungeon)
	local function makeCell(cellName, cx, xMin, xMax)
		local cell = make("Folder", cellName, cells)
		local bars = make("Folder", "Bars", cell)
		local doorHalf = 8
		local x = xMin + 2
		while x <= xMax - 2 do
			if math.abs(x - cx) > doorHalf then
				-- Extend below the floor as well: no one-stud gap under the bars.
				boxAt(bars, uniqueName(cellName .. "Bar"), x, -80, 12, 1, 2, 26, C.Iron)
			end
			x += 2
		end
		local segments = {
			{ xMin + 2, cx - doorHalf },
			{ cx + doorHalf, xMax - 2 },
		}
		for _, segment in ipairs(segments) do
			local a, b = segment[1], segment[2]
			if b > a then
				boxAt(bars, uniqueName(cellName .. "Rail"), (a + b) / 2, -80, 1, b - a, 2, 2, C.IronDark)
				boxAt(bars, uniqueName(cellName .. "Rail"), (a + b) / 2, -80, 24, b - a, 2, 2, C.IronDark)
			end
		end
		-- The door is open into the cell, leaving the 16-stud doorway clear.
		boxAt(cell, cellName .. "Door", cx - 20, -88, 12, 2, 16, 26, C.Iron, { transparency = 0.15 })
		return cell
	end
	-- Runtime door names are Cell1Door and Cell2Door.
	makeCell("Cell1", -172.5, -206, -139)
	makeCell("Cell2", -97.5, -131, -64)
	-- lightAt creates the named Anchor parts, including DungeonCorridorLightAnchor.
	lightAt(dungeonBuilding, "DungeonLight1", -172.5, -116, 27, Color3.new(1, 0.65, 0.30), 1.5, 48)
	lightAt(dungeonBuilding, "DungeonLight2", -97.5, -116, 27, Color3.new(1, 0.65, 0.30), 1.5, 48)
	lightAt(dungeonBuilding, "DungeonCorridorLight", -135, -58, 27, Color3.new(1, 0.75, 0.40), 1.2, 55)

	local castleDecor = make("Folder", "Decorations", castle)
	boxAt(castleDecor, "CourtyardCrate1", -95, 35, 4, 8, 8, 8, C.Wood)
	boxAt(castleDecor, "CourtyardCrate2", -205, 30, 4, 8, 8, 8, C.WoodDark)
	-- Keep the barrel blocky as well; a Roblox Cylinder's local axis is Y,
	-- which would otherwise need a separate rotation in the Z-up layout.
	mapPart(castleDecor, "CourtyardBarrel1", CFrame.new(-95, -35, 6), Vector3.new(8, 8, 12), C.Wood)
	torch(castleDecor, "Torch1", -80, 35)
	torch(castleDecor, "Torch2", -80, -35)
	torch(castleDecor, "Torch3", -220, 30)
	torch(castleDecor, "Torch4", -220, -30)

	-- Forest between the castle and the barbarian camp.
	local forest = make("Folder", "Forest", map)
	local forestPaths = make("Folder", "Paths", forest)
	pathPart(forestPaths, "MainRoad", 155, 0, 390, 32, C.Dirt)
	pathPart(forestPaths, "SidePathNorth", 85, 120, 190, 16, C.Dirt)
	pathPart(forestPaths, "SidePathSouth", 85, -120, 190, 16, C.Dirt)
	pathPart(forestPaths, "SidePathNorthConnector", 20, 60, 12, 120, C.Dirt)
	pathPart(forestPaths, "SidePathSouthConnector", 20, -60, 12, 120, C.Dirt)
	local trees = make("Folder", "Trees", forest)
	for _, x in ipairs({ 0, 35, 70, 105, 140, 175 }) do
		for _, y in ipairs({ -220, -180, -140, -100, -60, -20, 20, 60, 100, 140, 180, 220 }) do
			local clearOfMainRoad = math.abs(y) > 30
			local clearOfSideRoads = math.abs(math.abs(y) - 120) > 30
			if clearOfMainRoad and clearOfSideRoads then
				boxAt(trees, uniqueName("TreeTrunk"), x, y, 12, 8, 8, 24, C.WoodDark)
				boxAt(trees, uniqueName("TreeCrown"), x, y, 32, 26, 26, 20, C.Leaf, { canCollide = false })
				boxAt(trees, uniqueName("TreeCrownTop"), x, y, 46, 16, 16, 12, C.LeafDark, { canCollide = false })
			end
		end
	end
	local bushes = make("Folder", "Bushes", forest)
	for _, position in ipairs({
		{ 10, -80 }, { 50, 80 }, { 90, -180 }, { 130, 80 }, { 165, -60 }, { 30, 200 },
	}) do
		boxAt(bushes, uniqueName("Bush"), position[1], position[2], 4, 10, 10, 8, C.LeafDark, { canCollide = false })
	end
	local rocks = make("Folder", "Rocks", forest)
	for _, position in ipairs({
		{ 20, -200 }, { 60, -60 }, { 110, 180 }, { 150, -180 }, { 170, 60 },
	}) do
		boxAt(rocks, uniqueName("Rock"), position[1], position[2], 4, 12, 10, 8, C.StoneDark)
	end
	local logs = make("Folder", "Logs", forest)
	mapPart(logs, "Log1", CFrame.new(45, 200, 4) * CFrame.Angles(0, 0, math.rad(25)), Vector3.new(30, 8, 8), C.Wood)
	mapPart(logs, "Log2", CFrame.new(135, -200, 4) * CFrame.Angles(0, 0, math.rad(-20)), Vector3.new(30, 8, 8), C.WoodDark)

	-- Barbarian camp on the opposite side of the forest.
	local camp = make("Folder", "Camp", map)
	boxAt(camp, "CampGround", 300, 0, 0.1, 220, 220, 0.2, C.Dirt, {
		canCollide = false,
		canQuery = false,
		canTouch = false,
	})
	local tents = make("Folder", "Tents", camp)
	local function makeTent(name, cx, cy, color)
		local tent = make("Folder", name, tents)
		boxAt(tent, name .. "Floor", cx, cy, 0.1, 56, 44, 0.2, C.WoodDark, { canCollide = false })
		boxAt(tent, name .. "Back", cx, cy - 21, 13, 56, 2, 24, color)
		boxAt(tent, name .. "Left", cx - 27, cy, 13, 2, 44, 24, color)
		boxAt(tent, name .. "Right", cx + 27, cy, 13, 2, 44, 24, color)
		boxAt(tent, name .. "FrontLeft", cx - 20, cy + 21, 13, 16, 2, 24, color)
		boxAt(tent, name .. "FrontRight", cx + 20, cy + 21, 13, 16, 2, 24, color)
		boxAt(tent, name .. "Roof", cx, cy, 27, 60, 48, 3, C.WoodDark)
		return tent
	end
	makeTent("Tent1", 260, -70, C.TentRed)
	makeTent("Tent2", 350, -70, C.TentBlue)
	makeTent("Tent3", 260, 70, C.TentRed)

	local campfire = make("Folder", "Campfire", camp)
	for index = 0, 7 do
		local angle = index * math.pi / 4
		boxAt(campfire, uniqueName("FireStone"), 300 + math.cos(angle) * 10, 35 + math.sin(angle) * 10, 1.5,
			4, 4, 3, C.StoneDark)
	end
	mapPart(campfire, "FireLog1", CFrame.new(300, 35, 3) * CFrame.Angles(0, 0, math.rad(45)), Vector3.new(16, 4, 4), C.WoodDark)
	mapPart(campfire, "FireLog2", CFrame.new(300, 35, 3) * CFrame.Angles(0, 0, math.rad(-45)), Vector3.new(16, 4, 4), C.Wood)
	local fireFlame = boxAt(campfire, "FireFlame", 300, 35, 8, 6, 6, 10, C.Flame, {
		material = Enum.Material.Neon,
		canCollide = false,
		canQuery = false,
		canTouch = false,
	})
	lightOn(fireFlame, "CampfireLight", Color3.new(1, 0.45, 0.12), 2, 65)

	local barbarianThrone = make("Folder", "BarbarianKingThroneArea", camp)
	boxAt(barbarianThrone, "BarbarianKingThrone", 380, 60, 2, 16, 16, 4, C.WoodDark)
	boxAt(barbarianThrone, "BarbarianKingThroneSeat", 380, 60, 5, 16, 14, 4, C.BarbarianKingCloth)
	boxAt(barbarianThrone, "BarbarianKingThroneBack", 380, 68, 11, 16, 4, 18, C.BarbarianKingCloth)
	boxAt(barbarianThrone, "BarbarianKingHornLeft", 372, 68, 22, 3, 3, 10, C.White)
	boxAt(barbarianThrone, "BarbarianKingHornRight", 388, 68, 22, 3, 3, 10, C.White)
	local campDecor = make("Folder", "Decorations", camp)
	boxAt(campDecor, "CampCrate1", 220, -80, 4, 10, 10, 10, C.Wood)
	boxAt(campDecor, "CampCrate2", 390, -30, 4, 10, 10, 10, C.WoodDark)
	mapPart(campDecor, "CampLog", CFrame.new(330, 90, 4) * CFrame.Angles(0, 0, math.rad(90)), Vector3.new(26, 8, 8), C.Wood)

	-- Mountains form a varied, blocky border without covering the playable zones.
	local mountains = make("Folder", "Mountains", map)
	local function mountain(name, x, y, scale)
		local m = make("Folder", name, mountains)
		boxAt(m, name .. "Base", x, y, 10 * scale, 50 * scale, 50 * scale, 20 * scale, C.MountainDark)
		boxAt(m, name .. "Middle", x, y, 25 * scale, 36 * scale, 36 * scale, 30 * scale, C.Mountain)
		boxAt(m, name .. "Top", x + 4 * scale, y - 3 * scale, 50 * scale, 20 * scale, 20 * scale, 20 * scale, C.MountainDark)
	end
	local mountainData = {
		{ -435, -360, 1.1 }, { -435, -260, 0.8 }, { -435, 260, 1.0 }, { -435, 360, 1.25 },
		{ 435, -360, 1.0 }, { 435, -260, 1.2 }, { 435, 260, 0.9 }, { 435, 360, 1.1 },
		{ -350, 435, 1.0 }, { -200, 435, 1.2 }, { -50, 435, 0.8 }, { 100, 435, 1.1 },
		{ 250, 435, 0.9 }, { 400, 435, 1.2 },
		{ -350, -435, 1.2 }, { -200, -435, 0.9 }, { -50, -435, 1.1 }, { 100, -435, 1.0 },
		{ 250, -435, 1.2 }, { 400, -435, 0.8 },
	}
	for index, data in ipairs(mountainData) do
		mountain("Mountain" .. index, data[1], data[2], data[3])
	end

	-- All future-mechanics markers live under one predictable folder.
	local points = make("Folder", "Points", map)
	local spawns = make("Folder", "Spawns", points)
	local workPoints = make("Folder", "Work", points)
	local castlePoints = make("Folder", "Castle", points)
	local dungeonPoints = make("Folder", "Dungeon", points)
	local forestPoints = make("Folder", "Forest", points)
	local campPoints = make("Folder", "Camp", points)
	local routePoints = make("Folder", "Path", points)

	point(spawns, "WorkerSpawn", -230, 0, 3, { ClassName = "Worker" })
	point(spawns, "GuardSpawn", -100, 90, 3, { ClassName = "Guard" })
	point(spawns, "KingSpawn", -160, 120, 3, { ClassName = "King" })
	point(spawns, "BarbarianSpawn", 230, -30, 3, { ClassName = "Barbarian" })
	point(spawns, "BarbarianKingSpawn", 340, 0, 3, { ClassName = "BarbarianKing" })
	local playerSpawn = make("SpawnLocation", "PlayerSpawn")
	-- A 1-stud-high SpawnLocation sits on the ground (top at Y=1).
	playerSpawn.Size = layoutSize(Vector3.new(4, 4, 1))
	playerSpawn.CFrame = layoutCFrame(CFrame.new(0, 0, 0.5))
	playerSpawn.Transparency = 1
	playerSpawn.CanCollide = false
	playerSpawn.CanQuery = false
	playerSpawn.Neutral = true
	playerSpawn.AllowTeamChangeOnTouch = true
	playerSpawn:SetAttribute("PointType", "PlayerSpawn")
	playerSpawn.Parent = spawns

	point(workPoints, "FieldWork1", -350, 55, 1, { Field = "Field1" })
	point(workPoints, "FieldWork2", -290, 55, 1, { Field = "Field1" })
	point(workPoints, "FieldWork3", -350, -55, 1, { Field = "Field2" })
	point(workPoints, "FieldWork4", -290, -55, 1, { Field = "Field2" })
	point(workPoints, "HarvestDropoff", -320, 130, 1, { PointKind = "HarvestDropoff" })
	point(castlePoints, "DungeonEntrance", -135, -30, 1, { PointKind = "DungeonEntrance" })
	point(castlePoints, "KingThronePlace", -160, 130, 1, { PointKind = "KingThrone" })
	point(castlePoints, "DecreeBoardPlace", -145, 145, 1, { PointKind = "DecreeBoard" })

	point(dungeonPoints, "Cell1Front", -172.5, -68, 1, { Cell = "Cell1" })
	point(dungeonPoints, "Cell1Inside", -172.5, -116, 1, { Cell = "Cell1" })
	point(dungeonPoints, "Cell2Front", -97.5, -68, 1, { Cell = "Cell2" })
	point(dungeonPoints, "Cell2Inside", -97.5, -116, 1, { Cell = "Cell2" })
	point(dungeonPoints, "GuardSpot", -135, -58, 1, { PointKind = "DungeonGuard" })

	point(forestPoints, "Patrol1", 40, 80, 1, { PointKind = "GuardPatrol" })
	point(forestPoints, "Patrol2", 100, 120, 1, { PointKind = "GuardPatrol" })
	point(forestPoints, "Patrol3", 150, -120, 1, { PointKind = "GuardPatrol" })
	point(forestPoints, "Patrol4", 80, -60, 1, { PointKind = "GuardPatrol" })
	point(forestPoints, "BarbarianGather1", 60, 40, 1, { PointKind = "BarbarianGather" })
	point(forestPoints, "BarbarianGather2", 140, -40, 1, { PointKind = "BarbarianGather" })

	point(campPoints, "BarbarianGather1", 230, 30, 1, { PointKind = "BarbarianGather" })
	point(campPoints, "BarbarianGather2", 330, -30, 1, { PointKind = "BarbarianGather" })
	point(campPoints, "BarbarianGather3", 350, 30, 1, { PointKind = "BarbarianGather" })
	point(campPoints, "BarbarianRally", 220, 0, 1, { PointKind = "AttackStart" })
	point(campPoints, "BarbarianKingPlace", 355, 60, 1, { PointKind = "BarbarianKing" })

	for index, x in ipairs({ 340, 280, 180, 80, -20 }) do
		point(routePoints, "CampToCastle" .. index, x, 0, 1, { PointKind = "CampToCastlePath", Order = index })
	end

	local characters = make("Folder", "Characters", assets)
	local toolsFolder = make("Folder", "Tools", assets)

	-- Blocky R6 templates use Roblox's native Y-up coordinates. The root is at
	-- torso height (Y=3); feet are three studs below the model pivot. Forward
	-- is -Z, so future spawn and interaction scripts can use CFrame directly.
	local function rigPart(parent, name, worldCFrame, size, color, options)
		options = options or {}
		return part(parent, name, worldCFrame, size, color, {
			anchored = true,
			canCollide = options.canCollide,
			canQuery = options.canQuery,
			canTouch = options.canTouch,
			castShadow = options.castShadow,
			transparency = options.transparency,
		})
	end

	local function weldTo(basePart, weldedPart, name)
		local weld = make("WeldConstraint", name)
		weld.Part0 = basePart
		weld.Part1 = weldedPart
		-- Set both references before parenting; WeldConstraint is inactive outside Workspace.
		weld.Parent = basePart
		return weld
	end

	local function motor(parent, name, part0, part1, jointWorldCFrame)
		local joint = make("Motor6D", name)
		local c0 = part0:GetPivot():ToObjectSpace(jointWorldCFrame)
		local c1 = part1:GetPivot():ToObjectSpace(jointWorldCFrame)
		joint.Part0 = part0
		joint.Part1 = part1
		-- Assign the offsets after linking, then parent last to avoid transient poses.
		joint.C0 = c0
		joint.C1 = c1
		joint.MaxVelocity = 0.1
		joint.Parent = parent
		return joint
	end

	local function attachment(parent, name, position, orientation)
		local a = make("Attachment", name)
		a.Position = position
		a.Orientation = orientation or Vector3.new(0, 0, 0)
		a.Parent = parent
		return a
	end

	local function accessory(parent, basePart, name, localCFrame, size, color)
		-- Accessory offsets use the same native Y-up convention as the body.
		local world = basePart:GetPivot() * localCFrame
		local p = rigPart(parent, name, world, size, color, {
			canCollide = false,
			canQuery = false,
			canTouch = false,
			castShadow = false,
		})
		p.Massless = true
		weldTo(basePart, p, name .. "Weld")
		return p
	end

	local function makeCharacter(className, shirt, pants, armColor)
		local model = make("Model", className, characters)
		model:SetAttribute("ClassName", className)
		model:SetAttribute("RigType", "R6")
		model:SetAttribute("RootHeight", 3)
		local humanoid = make("Humanoid", "Humanoid")
		humanoid.RigType = Enum.HumanoidRigType.R6
		humanoid.MaxHealth = 100
		humanoid.Health = 100
		humanoid.WalkSpeed = 16
		humanoid.JumpPower = 50
		humanoid.DisplayName = className
		humanoid.Parent = model

		local hrp = rigPart(model, "HumanoidRootPart", CFrame.new(0, 3, 0), Vector3.new(2, 2, 1), C.Skin)
		hrp.Transparency = 1
		hrp.CanCollide = false
		hrp.CanQuery = false
		hrp.CanTouch = false
		local torso = rigPart(model, "Torso", CFrame.new(0, 3, 0), Vector3.new(2, 2, 1), shirt)
		local head = rigPart(model, "Head", CFrame.new(0, 4.5, 0), Vector3.new(2, 1, 1), C.Skin)
		local leftArm = rigPart(model, "Left Arm", CFrame.new(-1.5, 3, 0), Vector3.new(1, 2, 1), armColor, { canCollide = false })
		local rightArm = rigPart(model, "Right Arm", CFrame.new(1.5, 3, 0), Vector3.new(1, 2, 1), armColor, { canCollide = false })
		local leftLeg = rigPart(model, "Left Leg", CFrame.new(-0.5, 1, 0), Vector3.new(1, 2, 1), pants, { canCollide = false })
		local rightLeg = rigPart(model, "Right Leg", CFrame.new(0.5, 1, 0), Vector3.new(1, 2, 1), pants, { canCollide = false })

		-- These are the classic R6 joint frames. C1 is calculated from the
		-- actual part pivots, keeping the initial pose free of overlaps.
		local rootRotation = CFrame.Angles(-math.pi / 2, 0, math.pi)
		motor(hrp, "RootJoint", hrp, torso, hrp:GetPivot() * rootRotation)
		motor(torso, "Neck", torso, head,
			torso:GetPivot() * CFrame.new(0, 1, 0) * rootRotation)
		motor(torso, "Left Shoulder", torso, leftArm,
			torso:GetPivot() * CFrame.new(-1, 0.5, 0) * CFrame.Angles(0, -math.pi / 2, 0))
		motor(torso, "Right Shoulder", torso, rightArm,
			torso:GetPivot() * CFrame.new(1, 0.5, 0) * CFrame.Angles(0, math.pi / 2, 0))
		motor(torso, "Left Hip", torso, leftLeg,
			torso:GetPivot() * CFrame.new(-1, -1, 0) * CFrame.Angles(0, -math.pi / 2, 0))
		motor(torso, "Right Hip", torso, rightLeg,
			torso:GetPivot() * CFrame.new(1, -1, 0) * CFrame.Angles(0, math.pi / 2, 0))

		attachment(hrp, "RootAttachment", Vector3.new(0, 0, 0))
		attachment(torso, "NeckAttachment", Vector3.new(0, 1, 0))
		attachment(torso, "BodyFrontAttachment", Vector3.new(0, 0, -0.5))
		attachment(torso, "BodyBackAttachment", Vector3.new(0, 0, 0.5))
		attachment(torso, "LeftCollarAttachment", Vector3.new(-1, 1, 0))
		attachment(torso, "RightCollarAttachment", Vector3.new(1, 1, 0))
		attachment(torso, "WaistFrontAttachment", Vector3.new(0, -1, -0.5))
		attachment(torso, "WaistCenterAttachment", Vector3.new(0, -1, 0))
		attachment(torso, "WaistBackAttachment", Vector3.new(0, -1, 0.5))
		-- Classic R6 grip attachments have identity rotation. The -90 degree
		-- X rotation belongs to R15 grips and must not be copied to R6.
		attachment(leftArm, "LeftGripAttachment", Vector3.new(0, -1, 0))
		attachment(rightArm, "RightGripAttachment", Vector3.new(0, -1, 0))
		attachment(leftArm, "LeftShoulderAttachment", Vector3.new(0, 1, 0))
		attachment(rightArm, "RightShoulderAttachment", Vector3.new(0, 1, 0))
		attachment(leftLeg, "LeftFootAttachment", Vector3.new(0, -1, 0))
		attachment(rightLeg, "RightFootAttachment", Vector3.new(0, -1, 0))
		attachment(head, "FaceCenterAttachment", Vector3.new(0, 0, 0))
		attachment(head, "FaceFrontAttachment", Vector3.new(0, 0, -0.6))
		attachment(head, "HairAttachment", Vector3.new(0, 0.6, 0))
		attachment(head, "HatAttachment", Vector3.new(0, 0.6, 0))

		-- Classic R6 block heads do not support dynamic-head facial animation.
		-- Use simple welded facial parts instead: no texture or invented asset ID.
		-- CastleBarbariansPlayBootstrap animates these parts (blinking and mouth).
		local face = make("Folder", "CastleFace", head)
		face:SetAttribute("CastleBarbariansFace", true)
		local headSize = head.Size
		local frontZ = -(headSize.Z * 0.5) - 0.03
		local eyeSize = Vector3.new(headSize.X * 0.12, headSize.Y * 0.22, 0.06)
		accessory(face, head, "FaceEyeLeft",
			CFrame.new(-headSize.X * 0.22, headSize.Y * 0.16, frontZ), eyeSize, C.FaceDark)
		accessory(face, head, "FaceEyeRight",
			CFrame.new(headSize.X * 0.22, headSize.Y * 0.16, frontZ), eyeSize, C.FaceDark)
		accessory(face, head, "FaceMouth",
			CFrame.new(0, -headSize.Y * 0.22, frontZ),
			Vector3.new(headSize.X * 0.36, headSize.Y * 0.10, 0.06), C.Mouth)

		if className == "Worker" then
			accessory(torso, torso, "WorkerBelt", CFrame.new(0, -0.35, -0.55), Vector3.new(1.8, 0.4, 0.2), C.WoodDark)
		elseif className == "Guard" then
			accessory(head, head, "Helmet", CFrame.new(0, 0.65, 0), Vector3.new(2.2, 0.5, 2.2), C.GuardArmor)
			accessory(head, head, "HelmetVisor", CFrame.new(0, 0.25, -1.05), Vector3.new(1.8, 0.4, 0.2), C.IronDark)
			accessory(leftArm, leftArm, "GuardShield", CFrame.new(-0.6, 0, 0), Vector3.new(0.2, 1.6, 1.4), C.GuardArmor)
		elseif className == "King" then
			accessory(head, head, "CrownBase", CFrame.new(0, 0.65, 0), Vector3.new(2.2, 0.35, 2.2), C.Gold)
			for index, x in ipairs({ -0.7, 0, 0.7 }) do
				accessory(head, head, "CrownSpike" .. index, CFrame.new(x, 1.1, 0), Vector3.new(0.35, 0.8, 0.35), C.Gold)
			end
			accessory(torso, torso, "KingCape", CFrame.new(0, 0, 1.1), Vector3.new(1.8, 2.2, 0.2), C.KingCloth)
		elseif className == "Barbarian" then
			accessory(head, head, "BarbarianHair", CFrame.new(0, 0.55, 0), Vector3.new(2.1, 0.35, 2.1), C.WoodDark)
			accessory(torso, torso, "BarbarianFurLeft", CFrame.new(-1, 0.8, 0), Vector3.new(0.6, 0.5, 1.4), C.WoodDark)
			accessory(torso, torso, "BarbarianFurRight", CFrame.new(1, 0.8, 0), Vector3.new(0.6, 0.5, 1.4), C.WoodDark)
		elseif className == "BarbarianKing" then
			accessory(head, head, "BarbarianKingHeaddress", CFrame.new(0, 0.65, 0), Vector3.new(2.3, 0.4, 2.3), C.BarbarianKingCloth)
			accessory(head, head, "BarbarianKingHornLeft", CFrame.new(-1.1, 1.1, 0), Vector3.new(0.4, 1.4, 0.4), C.White)
			accessory(head, head, "BarbarianKingHornRight", CFrame.new(1.1, 1.1, 0), Vector3.new(0.4, 1.4, 0.4), C.White)
			accessory(torso, torso, "BarbarianKingCape", CFrame.new(0, 0, 1.1), Vector3.new(1.9, 2.3, 0.2), C.KingTrim)
		end

		for _, descendant in ipairs(model:GetDescendants()) do
			if descendant:IsA("BasePart") then
				local name = descendant.Name:lower()
				local material, style
				if string.find(name, "helmet", 1, true) or string.find(name, "shield", 1, true)
					or string.find(name, "crown", 1, true) or string.find(name, "horn", 1, true) then
					material, style = Enum.Material.Metal, "Class metal accessory"
				elseif string.find(name, "belt", 1, true) or string.find(name, "cape", 1, true)
					or string.find(name, "fur", 1, true) or string.find(name, "hair", 1, true)
					or string.find(name, "headdress", 1, true) then
					material, style = Enum.Material.Fabric, "Woven R6 accessory"
				end
				if material then
					descendant.Material = material
					descendant:SetAttribute("CastleTextureStyle", style)
				end
			end
		end

		model.PrimaryPart = hrp
		model:PivotTo(hrp:GetPivot())
		for _, descendant in ipairs(model:GetDescendants()) do
			if descendant:IsA("BasePart") then
				descendant.Anchored = false
			end
		end
		return model
	end

	makeCharacter("Worker", C.WorkerShirt, C.WoodDark, C.Skin)
	makeCharacter("Guard", C.GuardArmor, C.IronDark, C.GuardArmor)
	makeCharacter("King", C.KingCloth, C.KingTrim, C.Skin)
	makeCharacter("Barbarian", C.BarbarianCloth, C.WoodDark, C.Skin)
	makeCharacter("BarbarianKing", C.BarbarianKingCloth, C.WoodDark, C.Skin)

	-- Seven real Tools. Visible pieces are welded to one invisible Handle.
	-- Models extend along the handle's local +Y axis. Grip remains the Roblox
	-- default identity; its visual angle must be checked in an R6 playtest.
	local function toolPart(handle, name, x, y, z, sx, sy, sz, color, rotation)
		local cf = CFrame.new(x, y, z)
		if rotation then
			cf *= rotation
		end
		local world = handle:GetPivot() * cf
		local p = rigPart(handle, name, world, Vector3.new(sx, sy, sz), color, {
			canCollide = false,
			canQuery = false,
			canTouch = false,
			castShadow = false,
		})
		weldTo(handle, p, name .. "Weld")
		return p
	end

	local function makeTool(name)
		local tool = make("Tool", name)
		tool.RequiresHandle = true
		tool.CanBeDropped = true
		tool.ToolTip = name
		tool.Grip = CFrame.new(0, 0, 0)
		local handle = part(tool, "Handle", CFrame.new(0, 0, 0), Vector3.new(1, 1, 1), C.White, {
			transparency = 1,
			anchored = false,
			canCollide = false,
			canQuery = true,
			canTouch = true,
			castShadow = false,
		})
		handle.Massless = true
		tool:SetAttribute("ToolKind", name)
		tool.Parent = toolsFolder
		return tool, handle
	end

	local function finishTool(handle)
		for _, descendant in ipairs(handle:GetDescendants()) do
			if descendant:IsA("BasePart") then
				descendant.Anchored = false
				descendant.Massless = true
			end
		end
		handle.Anchored = false
	end

	do
		local tool, handle = makeTool("Sword")
		toolPart(handle, "SwordGrip", 0, 0, 0, 1.2, 2, 1.2, C.WoodDark)
		toolPart(handle, "SwordGuard", 0, 1.2, 0, 4, 0.5, 1, C.Gold)
		toolPart(handle, "SwordBlade", 0, 4.5, 0, 1, 6, 0.5, C.Iron)
		toolPart(handle, "SwordTip", 0, 8, 0, 0.6, 1, 0.5, C.Iron)
		finishTool(handle)
	end
	do
		local tool, handle = makeTool("Spear")
		toolPart(handle, "SpearShaft", 0, 5, 0, 1, 12, 1, C.Wood)
		toolPart(handle, "SpearTip", 0, 12, 0, 1.5, 2, 1, C.Iron)
		toolPart(handle, "SpearBinding", 0, 1, 0, 1.4, 1, 1.4, C.WoodDark)
		finishTool(handle)
	end
	do
		local tool, handle = makeTool("BattleAxe")
		toolPart(handle, "AxeShaft", 0, 4, 0, 1, 10, 1, C.WoodDark)
		toolPart(handle, "AxeHead", 2, 8, 0, 5, 4, 1, C.Iron)
		toolPart(handle, "AxeBlade", 4.5, 8, 0, 1, 5, 1, C.IronDark)
		finishTool(handle)
	end
	do
		local tool, handle = makeTool("Club")
		toolPart(handle, "ClubShaft", 0, 3, 0, 1.5, 7, 1.5, C.Wood)
		toolPart(handle, "ClubHead", 0, 7, 0, 3, 4, 3, C.WoodDark)
		toolPart(handle, "ClubBand", 0, 5.5, 0, 2, 0.5, 2, C.IronDark)
		finishTool(handle)
	end
	do
		local tool, handle = makeTool("Dagger")
		toolPart(handle, "DaggerGrip", 0, 0, 0, 1, 1.5, 1, C.WoodDark)
		toolPart(handle, "DaggerGuard", 0, 0.9, 0, 2.5, 0.4, 0.8, C.Gold)
		toolPart(handle, "DaggerBlade", 0, 3, 0, 0.8, 4, 0.4, C.Iron)
		toolPart(handle, "DaggerTip", 0, 5.3, 0, 0.5, 0.8, 0.4, C.Iron)
		finishTool(handle)
	end
	do
		local tool, handle = makeTool("Hoe")
		toolPart(handle, "HoeShaft", 0, 4, 0, 1, 10, 1, C.Wood)
		toolPart(handle, "HoeBlade", 2, 9, 0, 5, 1, 1, C.IronDark)
		toolPart(handle, "HoeGrip", 0, 0, 0, 1.3, 2, 1.3, C.WoodDark)
		finishTool(handle)
	end
	do
		local tool, handle = makeTool("Sickle")
		toolPart(handle, "SickleShaft", 0, 3, 0, 1, 7, 1, C.WoodDark)
		toolPart(handle, "SickleBlade1", 1.5, 7, 0, 3, 1, 1, C.Iron, CFrame.Angles(0, 0, math.rad(35)))
		toolPart(handle, "SickleBlade2", 3, 8, 0, 3, 1, 1, C.Iron, CFrame.Angles(0, 0, math.rad(-25)))
		toolPart(handle, "SickleBlade3", 4, 7.5, 0, 2, 1, 1, C.IronDark, CFrame.Angles(0, 0, math.rad(45)))
		finishTool(handle)
	end

	-- Native material detail keeps the classic blocky look without introducing
	-- a new map, external texture files, Decal instances, or invented asset IDs.
	-- The attribute makes the intended texture recipe inspectable in Studio.
	local function applyMapMaterialDetail()
		for _, descendant in ipairs(map:GetDescendants()) do
			if descendant:IsA("BasePart") then
				local name = descendant.Name:lower()
				local material, style
				if string.find(name, "flame", 1, true) then
					material, style = Enum.Material.Neon, "Emissive flame"
				elseif string.find(name, "soil", 1, true) or string.find(name, "row", 1, true) then
					material, style = Enum.Material.Mud, "Dark tilled soil and rows"
				elseif name == "ground" then
					material, style = Enum.Material.Grass, "Grass field"
				elseif string.find(name, "ground", 1, true) then
					material, style = Enum.Material.Ground, "Packed camp earth"
				elseif string.find(name, "path", 1, true) or string.find(name, "road", 1, true)
					or string.find(name, "aisle", 1, true) or string.find(name, "courtyard", 1, true) then
					material, style = Enum.Material.Sand, "Packed earth path"
				elseif string.find(name, "brick", 1, true) or string.find(name, "wall", 1, true)
					or string.find(name, "arch", 1, true) then
					material, style = Enum.Material.Brick, "Individual brick courses"
				elseif string.find(name, "stone", 1, true) or string.find(name, "rock", 1, true)
					or string.find(name, "mountain", 1, true) then
					material, style = Enum.Material.Cobblestone, "Rough stone blocks"
				elseif string.find(name, "wood", 1, true) or string.find(name, "trunk", 1, true)
					or string.find(name, "log", 1, true) or string.find(name, "crate", 1, true)
					or string.find(name, "barrel", 1, true) or string.find(name, "roof", 1, true)
					or string.find(name, "counter", 1, true) or string.find(name, "board", 1, true)
					or string.find(name, "bench", 1, true) or string.find(name, "throne", 1, true)
					or string.find(name, "post", 1, true) or string.find(name, "rack", 1, true) then
					material, style = Enum.Material.WoodPlanks, "Wood grain and planks"
				elseif string.find(name, "door", 1, true) then
					if string.find(name, "dungeon", 1, true) or string.find(name, "cell", 1, true) then
						material, style = Enum.Material.Metal, "Iron cell door"
					else
						material, style = Enum.Material.WoodPlanks, "Wooden gate and building door"
					end
				elseif string.find(name, "bar", 1, true) or string.find(name, "gate", 1, true)
					or string.find(name, "iron", 1, true) then
					material, style = Enum.Material.Metal, "Iron bars and fittings"
				elseif string.find(name, "tent", 1, true) or string.find(name, "cape", 1, true) then
					material, style = Enum.Material.Fabric, "Woven cloth"
				elseif string.find(name, "leaf", 1, true) or string.find(name, "crown", 1, true)
					or string.find(name, "bush", 1, true) then
					material, style = Enum.Material.Grass, "Blocky foliage"
				end
				if material then
					descendant.Material = material
					descendant:SetAttribute("CastleTextureStyle", style)
				end
			end
		end
	end

	local function applyToolMaterialDetail()
		for _, tool in ipairs(toolsFolder:GetChildren()) do
			for _, descendant in ipairs(tool:GetDescendants()) do
				if descendant:IsA("BasePart") and descendant.Name ~= "Handle" then
					local name = descendant.Name:lower()
					local material, style
					if string.find(name, "band", 1, true) or string.find(name, "blade", 1, true)
						or string.find(name, "guard", 1, true) or string.find(name, "tip", 1, true)
						or (string.find(name, "head", 1, true) and not string.find(name, "club", 1, true)) then
						material, style = Enum.Material.Metal, "Forged metal edge"
					elseif string.find(name, "grip", 1, true) or string.find(name, "shaft", 1, true)
						or string.find(name, "club", 1, true) or string.find(name, "binding", 1, true) then
						material, style = Enum.Material.WoodPlanks, "Wood handle and grip"
					end
					if material then
						descendant.Material = material
						descendant:SetAttribute("CastleTextureStyle", style)
					end
				end
			end
		end
	end

	applyMapMaterialDetail()
	applyToolMaterialDetail()
	map:SetAttribute("TextureDetail", "Native Roblox materials; no external Decal or texture ID")

	-- Normalize only the environment. R6 templates and Tools were built at
	-- standard character scale and must not be shrunk with the map. SpawnLocation
	-- volumes are gameplay objects too, so keep PlayerSpawn usable at ground level.
	local function normalizeMapScale(root, scale)
		for _, descendant in ipairs(root:GetDescendants()) do
			if descendant:IsA("SpawnLocation") then
				-- PlayerSpawn is at the origin and intentionally keeps its standard
				-- 4 x 1 x 4 volume; class spawns are created at the same scale later.
			elseif descendant:IsA("BasePart") then
				local cf = descendant.CFrame
				local oldPosition = cf.Position
				local rotation = CFrame.new(oldPosition):Inverse() * cf
				descendant.CFrame = CFrame.new(oldPosition * scale) * rotation
				descendant.Size = descendant.Size * scale
			elseif descendant:IsA("Attachment") then
				descendant.Position = descendant.Position * scale
			elseif descendant:IsA("PointLight") then
				descendant.Range = descendant.Range * scale
			end
		end
	end
	normalizeMapScale(map, MAP_SCALE)

	print(string.format(
		"[CastleBarbarians] Generated %s (%gx%g) and %s with 5 R6 templates and 7 Tools.",
		MAP_NAME, WORLD_MAP_WIDTH, WORLD_MAP_DEPTH, ASSETS_NAME
	))
	print("[CastleBarbarians] Save the place in Studio after generation. Run CastleBarbariansDiagnostics to verify it.")
end
