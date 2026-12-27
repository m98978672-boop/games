--!strict
--[[
	MapGenerator — точка входа для LobbyManager/MatchService.

	Основной авторский генератор — src/data/builder.lua (три сектора,surface, underwater,
	пять концовок). GenerateDungeon не пересоздаёт и не стирает его: если карта уже
	есть, модуль просто возвращает Map_Tunnels. Fallback нужен только для пустого
	плейса, чтобы Studio не телепортировала игроков в пустоту.

	Вызов: MapGenerator:GenerateDungeon()
]]

local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")

local TrapModels = require(script.Parent:WaitForChild("TrapModels"))

local MapGenerator = {}

local function tag(instance: Instance, name: string): ()
	CollectionService:AddTag(instance, name)
end

local function attrs(instance: Instance, values: { [string]: any }): ()
	for key, value in pairs(values) do
		instance:SetAttribute(key, value)
	end
end

local function folder(parent: Instance, name: string): Folder
	local existing = parent:FindFirstChild(name)
	if existing ~= nil and existing:IsA("Folder") then
		return existing
	end
	local created = Instance.new("Folder")
	created.Name = name
	created.Parent = parent
	return created
end

local function part(parent: Instance, name: string, size: Vector3, position: Vector3, color: Color3, material: Enum.Material, options: { [string]: any }?): BasePart
	local created = Instance.new("Part")
	created.Name = name
	created.Size = size
	created.Position = position
	created.Color = color
	created.Material = material
	created.Anchored = true
	if options ~= nil then
		for key, value in pairs(options) do
			(created :: any)[key] = value
		end
	end
	created.Parent = parent
	return created
end

local function zone(parent: Instance, name: string, size: Vector3, position: Vector3): Part
	return part(parent, name, size, position, Color3.fromRGB(255, 255, 255), Enum.Material.SmoothPlastic, {
		Transparency = 1,
		CanCollide = false,
		CanQuery = false,
		CanTouch = true,
		CastShadow = false,
	})
end

local function prompt(parent: Instance, action: string, object: string, hold: number?): ProximityPrompt
	local created = Instance.new("ProximityPrompt")
	created.Name = "Prompt"
	created.ActionText = action
	created.ObjectText = object
	created.HoldDuration = hold or 0.5
	created.MaxActivationDistance = 10
	created.RequiresLineOfSight = false
	created.Parent = parent
	return created
end

local function ensureSurface(): Folder
	local existing = Workspace:FindFirstChild("Map_Surface")
	if existing ~= nil and existing:IsA("Folder") then
		return existing
	end
	local map = folder(Workspace, "Map_Surface")
	attrs(map, { MapRole = "Surface", Generator = "MapGeneratorFallback" })
	part(map, "Ground", Vector3.new(160, 4, 160), Vector3.new(0, -2, 0), Color3.fromRGB( 54, 82, 48), Enum.Material.Grass)
	local entrance = Instance.new("Model")
	entrance.Name = "TunnelEntrance"
	entrance.Parent = map
	local lid = part(entrance, "HatchLid", Vector3.new(6, 0.4, 8), Vector3.new(0, 0.3, 0), Color3.fromRGB(82, 60, 38), Enum.Material.Wood)
	prompt(lid, "Открыть люк", "Вход в туннель", 1)
	tag(entrance, "TunnelEntrance")
	attrs(entrance, { LeadsTo = "Map_Tunnels/Sector_1", Depth = 30 })
	for index = 1, 4 do
		local spawn = Instance.new("SpawnLocation")
		spawn.Name = "SurfaceSpawn_" .. index
		spawn.Size = Vector3.new(4, 0.3, 4)
		spawn.Position = Vector3.new(-6 + (index - 1) * 4, 0.2, 8)
		spawn.Neutral = true
		spawn.Duration = 0
		spawn.Enabled = false
		spawn.Parent = map
		tag(spawn, "SurfaceSpawn")
		attrs(spawn, { SlotIndex = index })
	end
	return map
end

local function buildSector(parent: Instance, index: number, centerX: number): Model
	local model = Instance.new("Model")
	model.Name = "Sector_" .. index
	model.Parent = parent
	local y = -30
	local floor = part(model, "Floor", Vector3.new(48, 2, 14), Vector3.new(centerX, y - 1, 0), Color3.fromRGB( 60, 48, 34), Enum.Material.Mud)
	part(model, "Ceiling", Vector3.new(48, 2, 14), Vector3.new(centerX, y + 7, 0), Color3.fromRGB(38, 30, 24), Enum.Material.Ground)
	part(model, "Wall_N", Vector3.new(48, 6, 2), Vector3.new(centerX, y + 3, -8), Color3.fromRGB( 60, 48, 34), Enum.Material.Ground)
	part(model, "Wall_S", Vector3.new(48, 6, 2), Vector3.new(centerX, y + 3, 8), Color3.fromRGB( 60, 48, 34), Enum.Material.Ground)
	part(model, "Wall_W", Vector3.new(2, 6, 14), Vector3.new(centerX - 25, y + 3, 0), Color3.fromRGB( 60, 48, 34), Enum.Material.Ground)
	part(model, "Wall_E", Vector3.new(2, 6, 14), Vector3.new(centerX + 25, y + 3, 0), Color3.fromRGB( 60, 48, 34), Enum.Material.Ground)
	tag(model, "TunnelSection")
	tag(model, "Sector_" .. index)
	attrs(model, { SectorIndex = index, Width = 48, Height = 6, Length = 14, Links = if index < 3 then "Sector_" .. (index + 1) else "" })
	model.PrimaryPart = floor
	return model
end

local function buildConnector(parent: Instance, centerX: number): ()
	local y = -30
	local floor = part(parent, "ConnectorFloor", Vector3.new(12, 2, 14), Vector3.new(centerX, y - 1, 0), Color3.fromRGB(60, 48, 34), Enum.Material.Mud)
	part(parent, "ConnectorCeiling", Vector3.new(12, 2, 14), Vector3.new(centerX, y + 7, 0), Color3.fromRGB(38, 30, 24), Enum.Material.Ground)
	part(parent, "ConnectorWall_N", Vector3.new(12, 6, 2), Vector3.new(centerX, y + 3, -8), Color3.fromRGB(60, 48, 34), Enum.Material.Ground)
	part(parent, "ConnectorWall_S", Vector3.new(12, 6, 2), Vector3.new(centerX, y + 3, 8), Color3.fromRGB(60, 48, 34), Enum.Material.Ground)
	floor.Name = "ConnectorFloor_" .. tostring(centerX)
	tag(floor, "TunnelSection")
end

local function questModel(parent: Instance, name: string, itemId: string, endingLink: number, position: Vector3, noteIndex: number?): Model
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent
	local body = part(model, "Body", Vector3.new(1.5, 0.2, 2), position, Color3.fromRGB(190, 174, 132), Enum.Material.Fabric)
	prompt(body, "Подобрать", itemId, 0.5)
	tag(model, "QuestItem")
	tag(model, "Pickup")
	attrs(model, { ItemId = itemId, EndingLink = endingLink, TeamItem = true, NoteIndex = noteIndex or 0, NoteText = if noteIndex ~= nil then "Записка ритуала " .. noteIndex else "" })
	return model
end

local function ensureQuestObjects(tunnels: Folder): ()
	local exits = folder(tunnels, "Exits")
	local trueExit = zone(exits, "Exit_True", Vector3.new(8, 6, 8), Vector3.new(142, -27, 0))
	tag(trueExit, "ExitTrigger")
	attrs(trueExit, { ExitType = "True", EndingIds = "1,4", LeadsTo = "Map_Extraction", ShownOnOldMap = true })
	local falseExit = zone(exits, "Exit_False", Vector3.new(8, 6, 8), Vector3.new(142, -27, 18))
	tag(falseExit, "ExitTrigger")
	attrs(falseExit, { ExitType = "False", EndingIds = "5", LeadsTo = "AmbushClearing", ScareSound = "Scare_Ending5Stinger" })

	local items = folder(tunnels, "QuestItems")
	questModel(items, "OldPaperMap_Pickup", "OldPaperMap_Pickup", 1, Vector3.new(0, -27, 0))
	questModel(items, "Intel_Documents", "Intel_Documents", 1, Vector3.new(48, -27, 0))
	questModel(items, "Explosives_C4", "Explosives_C4", 2, Vector3.new(96, -27, 0))
	for index = 1, 3 do
		questModel(items, "RitualNote_" .. index, "RitualNote_" .. index, 3, Vector3.new(24 * index, -27, 4), index)
	end

	local heart = Instance.new("Model")
	heart.Name = "CursedHeart"
	heart.Parent = items
	local heartPart = part(heart, "Heart", Vector3.new(3, 3, 2), Vector3.new(120, -26, 0), Color3.fromRGB(120, 20, 20), Enum.Material.Slate)
	-- Health намеренно нет: TeamService выдаёт его только после трёх записок.
	tag(heart, "CursedHeart")
	tag(heart, "QuestTarget")
	tag(heart, "Shootable")
	attrs(heart, { RequiresNotes = 3, EndingLink = 3 })
	heart.PrimaryPart = heartPart

	local anchor = part(items, "Blast_Anchor", Vector3.new(2, 2, 0.4), Vector3.new(96, -26, -4), Color3.fromRGB(220, 180, 60), Enum.Material.Neon, { CanCollide = false })
	tag(anchor, "BlastAnchor")
	tag(anchor, "QuestTarget")
	attrs(anchor, { RequiresItem = "Explosives_C4", EndingLink = 2, Timer = 45, Planted = false })
	local door = part(items, "C4EscapeDoor", Vector3.new(1, 5, 5), Vector3.new(112, -27, 0), Color3.fromRGB(70, 48, 30), Enum.Material.Wood)
	tag(door, "C4EscapeDoor")
	attrs(door, { OpensOnC4 = true })

	local extraction = folder(Workspace, "Map_Extraction")
	attrs(extraction, { MapRole = "Extraction" })
	part(extraction, "Ground", Vector3.new(80, 4, 80), Vector3.new(160, -2, 0), Color3.fromRGB(54, 82, 48), Enum.Material.Grass)
	local extractionZone = zone(extraction, "ExtractionZone", Vector3.new(70, 20, 70), Vector3.new(160, 10, 0))
	tag(extractionZone, "ExtractionZone")
	local radio = Instance.new("Model")
	radio.Name = "ExtractionRadio"
	radio.Parent = extraction
	local radioBody = part(radio, "Body", Vector3.new(2, 2, 1), Vector3.new(150, 1, 0), Color3.fromRGB( 60,  90,  50), Enum.Material.Metal)
	prompt(radioBody, "Вызвать эвакуацию", "Рация PRC-25", 2)
	tag(radio, "ExtractionRadio")
	tag(radio, "QuestTarget")
	attrs(radio, { RequiresItem = "Intel_Documents", EndingLink = 1, Called = false })
	radio.PrimaryPart = radioBody
end

function MapGenerator:GenerateDungeon(): Instance?
	ensureSurface()
	local tunnels = Workspace:FindFirstChild("Map_Tunnels")
	if tunnels == nil or not tunnels:IsA("Folder") then
		tunnels = folder(Workspace, "Map_Tunnels")
		attrs(tunnels, { MapRole = "Tunnels", FloorY = -30, Generator = "MapGeneratorFallback", Sectors = 3 })
		local sectorFolder = folder(tunnels, "Sectors")
		buildSector(sectorFolder, 1, 0)
		buildSector(sectorFolder, 2, 60)
		buildSector(sectorFolder, 3, 120)
		buildConnector(sectorFolder, 30)
		buildConnector(sectorFolder, 90)
		ensureQuestObjects(tunnels)
	end
	-- Ловушки живут отдельной папкой Workspace/Traps и не перезаписывают
	-- authored-карту из src/data/builder.lua. ensureModels идемпотентно.
	local ok, err = pcall(TrapModels.ensureModels)
	if not ok then warn("[MapGenerator] TrapModels: " .. tostring(err)) end
	return tunnels
end

function MapGenerator.GetSectorCount(): number
	local tunnels = Workspace:FindFirstChild("Map_Tunnels")
	if tunnels == nil then
		return 0
	end
	local count = 0
	for _, child in ipairs(tunnels:GetDescendants()) do
		if child:IsA("Model") and child:GetAttribute("SectorIndex") ~= nil then
			count += 1
		end
	end
	return count
end

return MapGenerator
