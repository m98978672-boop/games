--!nonstrict
-- Motor Works: server-authoritative vehicle design, factory line, driving and appraisal.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local DataStoreService = game:GetService("DataStoreService")
local Lighting = game:GetService("Lighting")
local Workspace = game:GetService("Workspace")

local Catalog = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("VehicleCatalog"))
local STARTING_CASH = 35000
local MARKET_CYCLE_SECONDS = 420
local SAVE_NAME = "MotorWorks_PlayerData_v1"
local appraisalRandom = Random.new()

local profileStore
local storeReady, storeResult = pcall(function()
	return DataStoreService:GetDataStore(SAVE_NAME)
end)
if storeReady then
	profileStore = storeResult
end

local profiles = {}
local buildJobs = {}
local activeVehicles = {}

local function makeFolder(parent, name)
	local folder = Instance.new("Folder")
	folder.Name = name
	folder.Parent = parent
	return folder
end

local remotes = ReplicatedStorage:FindFirstChild("MotorWorksRemotes")
if remotes then
	remotes:Destroy()
end
remotes = makeFolder(ReplicatedStorage, "MotorWorksRemotes")

local actionRequest = Instance.new("RemoteEvent")
actionRequest.Name = "ActionRequest"
actionRequest.Parent = remotes

local stateUpdate = Instance.new("RemoteEvent")
stateUpdate.Name = "StateUpdate"
stateUpdate.Parent = remotes

local function makePart(parent, name, size, cframe, color, material, anchored, canCollide, transparency)
	local part = Instance.new("Part")
	part.Name = name
	part.Size = size
	part.CFrame = cframe
	part.Color = color or Color3.fromRGB(70, 82, 92)
	part.Material = material or Enum.Material.SmoothPlastic
	part.Anchored = anchored ~= false
	part.CanCollide = canCollide ~= false
	part.Transparency = transparency or 0
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.CastShadow = part.Transparency < 1
	part.Parent = parent
	return part
end

local function makeBillboard(part, title, subtitle, accent)
	local billboard = Instance.new("BillboardGui")
	billboard.Name = "WorldLabel"
	billboard.Size = UDim2.fromOffset(320, 90)
	billboard.StudsOffsetWorldSpace = Vector3.new(0, 4.2, 0)
	billboard.AlwaysOnTop = true
	billboard.LightInfluence = 0
	billboard.MaxDistance = 230
	billboard.Adornee = part
	billboard.Parent = part

	local frame = Instance.new("Frame")
	frame.BackgroundColor3 = Color3.fromRGB(13, 23, 32)
	frame.BackgroundTransparency = 0.08
	frame.Size = UDim2.fromScale(1, 1)
	frame.Parent = billboard
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 12)
	corner.Parent = frame
	local stroke = Instance.new("UIStroke")
	stroke.Color = accent or Color3.fromRGB(59, 207, 198)
	stroke.Thickness = 1.5
	stroke.Transparency = 0.15
	stroke.Parent = frame

	local heading = Instance.new("TextLabel")
	heading.BackgroundTransparency = 1
	heading.Position = UDim2.fromOffset(12, 10)
	heading.Size = UDim2.new(1, -24, 0, 35)
	heading.Font = Enum.Font.GothamBold
	heading.Text = title
	heading.TextColor3 = Color3.fromRGB(246, 249, 250)
	heading.TextScaled = true
	heading.Parent = frame

	local detail = Instance.new("TextLabel")
	detail.BackgroundTransparency = 1
	detail.Position = UDim2.fromOffset(14, 48)
	detail.Size = UDim2.new(1, -28, 0, 25)
	detail.Font = Enum.Font.GothamMedium
	detail.Text = subtitle
	detail.TextColor3 = Color3.fromRGB(175, 195, 202)
	detail.TextScaled = true
	detail.Parent = frame
	return billboard
end

local function makePrompt(parent, actionText, objectText, openPage)
	local prompt = Instance.new("ProximityPrompt")
	local pagePromptNames = { design = "DesignPrompt", automation = "AutomationPrompt", market = "MarketPrompt" }
	prompt.Name = openPage and (pagePromptNames[openPage] or "OpenPagePrompt") or "VehiclePrompt"
	prompt.ActionText = actionText
	prompt.ObjectText = objectText
	prompt.HoldDuration = 0
	prompt.MaxActivationDistance = 12
	prompt.RequiresLineOfSight = false
	prompt.KeyboardKeyCode = Enum.KeyCode.E
	prompt.GamepadKeyCode = Enum.KeyCode.ButtonX
	if openPage then
		prompt:SetAttribute("OpenPage", openPage)
	end
	prompt.Parent = parent
	return prompt
end

local function makeTerminal(parent, name, position, accent, page, promptText, subtitle)
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent

	local base = makePart(model, "TerminalBase", Vector3.new(5, 3, 4), CFrame.new(position + Vector3.new(0, 1.5, 0)), Color3.fromRGB(31, 46, 57), Enum.Material.Metal, true, true)
	local face = makePart(model, "Screen", Vector3.new(3.4, 1.8, 0.24), CFrame.new(position + Vector3.new(0, 3.3, -1.35)), Color3.fromRGB(10, 25, 33), Enum.Material.SmoothPlastic, true, false)
	makePart(model, "ScreenGlow", Vector3.new(2.8, 1.3, 0.08), CFrame.new(position + Vector3.new(0, 3.32, -1.51)), accent, Enum.Material.Neon, true, false, 0.18)
	makePart(model, "StatusLight", Vector3.new(0.34, 0.34, 0.16), CFrame.new(position + Vector3.new(1.55, 2.05, -1.42)), accent, Enum.Material.Neon, true, false)
	makeBillboard(base, name, subtitle, accent)
	makePrompt(face, promptText, name, page)
	return model
end

local function makeOffice(parent)
	local office = Instance.new("Model")
	office.Name = "Офис владельца"
	office.Parent = parent
	local wall = Color3.fromRGB(42, 61, 72)
	local dark = Color3.fromRGB(23, 35, 44)
	local teal = Color3.fromRGB(64, 215, 196)
	local wood = Color3.fromRGB(126, 91, 63)

	makePart(office, "OfficeFloor", Vector3.new(28, 0.2, 22), CFrame.new(32, 0.6, -27), Color3.fromRGB(42, 55, 64), Enum.Material.Concrete, true, true)
	makePart(office, "OfficeBackWall", Vector3.new(28, 9, 0.7), CFrame.new(32, 5.2, -38), wall, Enum.Material.Metal, true, true)
	makePart(office, "OfficeLeftWall", Vector3.new(0.7, 9, 22), CFrame.new(18, 5.2, -27), wall, Enum.Material.Metal, true, true)
	makePart(office, "OfficeRightWall", Vector3.new(0.7, 9, 22), CFrame.new(46, 5.2, -27), wall, Enum.Material.Metal, true, true)
	makePart(office, "OfficeFrontWallLeft", Vector3.new(8, 3.2, 0.7), CFrame.new(22, 2.3, -16), wall, Enum.Material.Metal, true, true)
	makePart(office, "OfficeFrontWallRight", Vector3.new(8, 3.2, 0.7), CFrame.new(42, 2.3, -16), wall, Enum.Material.Metal, true, true)
	makePart(office, "OfficeFrontWindowLeft", Vector3.new(8, 4.7, 0.28), CFrame.new(22, 6.25, -16), Color3.fromRGB(108, 187, 198), Enum.Material.Glass, true, false, 0.38)
	makePart(office, "OfficeFrontWindowRight", Vector3.new(8, 4.7, 0.28), CFrame.new(42, 6.25, -16), Color3.fromRGB(108, 187, 198), Enum.Material.Glass, true, false, 0.38)
	makePart(office, "OfficeDoorLeft", Vector3.new(0.25, 7.8, 0.5), CFrame.new(27, 4.8, -16), teal, Enum.Material.Neon, true, false, 0.18)
	makePart(office, "OfficeDoorRight", Vector3.new(0.25, 7.8, 0.5), CFrame.new(37, 4.8, -16), teal, Enum.Material.Neon, true, false, 0.18)
	makePart(office, "OfficeRoof", Vector3.new(29, 0.8, 23), CFrame.new(32, 10.1, -27), dark, Enum.Material.Metal, true, true)
	makePart(office, "OfficeRoofGlow", Vector3.new(22, 0.12, 0.22), CFrame.new(32, 9.62, -16), teal, Enum.Material.Neon, true, false)

	makePart(office, "DeskTop", Vector3.new(9, 0.38, 3.2), CFrame.new(33, 1.35, -30), wood, Enum.Material.WoodPlanks, true, true)
	for _, x in ipairs({ 29.2, 36.8 }) do
		makePart(office, "DeskLeg", Vector3.new(0.35, 1.2, 0.35), CFrame.new(x, 0.78, -30), dark, Enum.Material.Metal, true, true)
	end
	makePart(office, "MonitorStand", Vector3.new(0.35, 0.8, 0.35), CFrame.new(33, 1.88, -31), Color3.fromRGB(105, 124, 135), Enum.Material.Metal, true, true)
	makePart(office, "Monitor", Vector3.new(3.4, 2, 0.24), CFrame.new(33, 3.16, -31), Color3.fromRGB(18, 40, 50), Enum.Material.SmoothPlastic, true, true)
	makePart(office, "MonitorScreen", Vector3.new(2.9, 1.5, 0.08), CFrame.new(33, 3.18, -31.18), teal, Enum.Material.Neon, true, false, 0.12)
	makePart(office, "Keyboard", Vector3.new(2.4, 0.12, 0.72), CFrame.new(33, 1.62, -28.7), Color3.fromRGB(38, 52, 60), Enum.Material.SmoothPlastic, true, true)
	makePart(office, "OfficeChairSeat", Vector3.new(2.2, 0.35, 2), CFrame.new(33, 1.25, -26.2), Color3.fromRGB(32, 42, 49), Enum.Material.SmoothPlastic, true, true)
	makePart(office, "OfficeChairBack", Vector3.new(2.2, 2.4, 0.35), CFrame.new(33, 2.5, -25.4), Color3.fromRGB(32, 42, 49), Enum.Material.SmoothPlastic, true, true)
	makePart(office, "OfficeChairStem", Vector3.new(0.35, 1, 0.35), CFrame.new(33, 0.72, -26.2), Color3.fromRGB(116, 131, 140), Enum.Material.Metal, true, true)
	makePart(office, "MeetingTable", Vector3.new(6.5, 0.35, 2.8), CFrame.new(24, 1.3, -23), wood, Enum.Material.WoodPlanks, true, true)
	makePart(office, "PlanningBoard", Vector3.new(10, 3.6, 0.28), CFrame.new(32, 6.25, -37.4), Color3.fromRGB(210, 224, 224), Enum.Material.SmoothPlastic, true, false)
	makePart(office, "BoardHeader", Vector3.new(8, 0.25, 0.1), CFrame.new(32, 7.2, -37.2), teal, Enum.Material.Neon, true, false)
	makePart(office, "FileCabinet", Vector3.new(2.4, 4.2, 2), CFrame.new(43.3, 2.8, -21.5), Color3.fromRGB(55, 70, 78), Enum.Material.Metal, true, true)
	for _, y in ipairs({ 1.8, 2.8, 3.8 }) do
		makePart(office, "CabinetHandle", Vector3.new(1, 0.08, 0.08), CFrame.new(43.3, y, -20.45), Color3.fromRGB(156, 176, 181), Enum.Material.Metal, true, false)
	end
	makePart(office, "DocumentShelf", Vector3.new(2.2, 5.7, 1.5), CFrame.new(20.5, 3.55, -34.7), Color3.fromRGB(47, 63, 72), Enum.Material.Metal, true, true)
	for _, y in ipairs({ 1.5, 2.8, 4.1, 5.4 }) do
		makePart(office, "ShelfBoard", Vector3.new(2.4, 0.14, 1.7), CFrame.new(20.5, y, -34.7), Color3.fromRGB(120, 145, 151), Enum.Material.Metal, true, true)
	end
	local plant = makePart(office, "OfficePlant", Vector3.new(2.1, 3.3, 2.1), CFrame.new(19.8, 3.75, -19), Color3.fromRGB(75, 158, 110), Enum.Material.LeafyGrass, true, false)
	plant.Shape = Enum.PartType.Ball
	makePart(office, "OfficePlantPot", Vector3.new(1.4, 1.5, 1.4), CFrame.new(19.8, 1.55, -19), Color3.fromRGB(181, 124, 77), Enum.Material.Concrete, true, true)
	local signAnchor = makePart(office, "OfficeSignAnchor", Vector3.new(0.6, 0.6, 0.6), CFrame.new(32, 8, -15.2), dark, Enum.Material.SmoothPlastic, true, false, 1)
	makeBillboard(signAnchor, "ВАШ ОФИС", "Планирование · контроль производства · продажи", teal)
end

local function buildWorld()
	Lighting.ClockTime = 14.2
	Lighting.Brightness = 2.1
	Lighting.Ambient = Color3.fromRGB(109, 127, 141)
	Lighting.OutdoorAmbient = Color3.fromRGB(151, 171, 183)
	Lighting.EnvironmentDiffuseScale = 0.55
	Lighting.EnvironmentSpecularScale = 0.42
	Lighting.FogEnd = 1100
	Lighting.GlobalShadows = true
	Workspace.Gravity = 196.2

	local existingWorld = Workspace:FindFirstChild("MotorWorksWorld")
	local existingVehicles = Workspace:FindFirstChild("PlayerVehicles")
	if existingWorld then
		if not existingVehicles then
			existingVehicles = makeFolder(Workspace, "PlayerVehicles")
		end
		return existingWorld, existingVehicles
	end
	if existingVehicles then
		existingVehicles:Destroy()
	end
	local world = makeFolder(Workspace, "MotorWorksWorld")
	local vehiclesFolder = makeFolder(Workspace, "PlayerVehicles")

	makePart(world, "Island", Vector3.new(430, 4, 430), CFrame.new(0, -3, 0), Color3.fromRGB(49, 64, 69), Enum.Material.Concrete, true, true)
	makePart(world, "FactoryFloor", Vector3.new(120, 1, 86), CFrame.new(0, 0, 0), Color3.fromRGB(37, 47, 55), Enum.Material.Concrete, true, true)

	local wall = Color3.fromRGB(33, 48, 59)
	local trim = Color3.fromRGB(56, 78, 89)
	makePart(world, "NorthWall", Vector3.new(120, 18, 2), CFrame.new(0, 9.5, -43), wall, Enum.Material.Metal, true, true)
	makePart(world, "WestWall", Vector3.new(2, 18, 86), CFrame.new(-59, 9.5, 0), wall, Enum.Material.Metal, true, true)
	makePart(world, "EastWall", Vector3.new(2, 18, 86), CFrame.new(59, 9.5, 0), wall, Enum.Material.Metal, true, true)
	makePart(world, "SouthWallLeft", Vector3.new(39, 18, 2), CFrame.new(-40.5, 9.5, 43), wall, Enum.Material.Metal, true, true)
	makePart(world, "SouthWallRight", Vector3.new(39, 18, 2), CFrame.new(40.5, 9.5, 43), wall, Enum.Material.Metal, true, true)

	for _, x in ipairs({ -54, -42, -30, 30, 42, 54 }) do
		makePart(world, "WallRib", Vector3.new(0.55, 17, 1), CFrame.new(x, 9.5, 41.8), trim, Enum.Material.Metal, true, true)
	end
	for _, z in ipairs({ -31, -9, 13, 35 }) do
		makePart(world, "RoofTruss", Vector3.new(120, 0.9, 1.1), CFrame.new(0, 17.6, z), trim, Enum.Material.Metal, true, true)
	end
	for _, x in ipairs({ -37, -12, 13, 38 }) do
		makePart(world, "CeilingLight", Vector3.new(0.35, 0.15, 17), CFrame.new(x, 16.8, 0), Color3.fromRGB(90, 232, 217), Enum.Material.Neon, true, false, 0.08)
	end
	makePart(world, "FactorySignPanel", Vector3.new(42, 5, 0.8), CFrame.new(0, 13.4, 41.7), Color3.fromRGB(16, 29, 38), Enum.Material.Metal, true, false)
	local signPart = makePart(world, "FactorySignAnchor", Vector3.new(1, 1, 1), CFrame.new(0, 13.4, 40.9), Color3.fromRGB(16, 29, 38), Enum.Material.SmoothPlastic, true, false, 1)
	makeBillboard(signPart, "МОТОРНЫЙ ЦЕХ", "Инженерия · производство · испытания", Color3.fromRGB(62, 217, 198))

	-- The open asphalt loop connects directly to the factory's wide south gate.
	local asphalt = Color3.fromRGB(34, 43, 50)
	local lane = Color3.fromRGB(233, 198, 101)
	makePart(world, "TrackExit", Vector3.new(24, 0.6, 75), CFrame.new(0, -0.15, 70), asphalt, Enum.Material.Asphalt, true, true)
	makePart(world, "TrackSouth", Vector3.new(220, 0.6, 21), CFrame.new(0, -0.15, 101), asphalt, Enum.Material.Asphalt, true, true)
	makePart(world, "TrackNorth", Vector3.new(220, 0.6, 21), CFrame.new(0, -0.15, -101), asphalt, Enum.Material.Asphalt, true, true)
	makePart(world, "TrackWest", Vector3.new(21, 0.6, 202), CFrame.new(-99.5, -0.15, 0), asphalt, Enum.Material.Asphalt, true, true)
	makePart(world, "TrackEast", Vector3.new(21, 0.6, 202), CFrame.new(99.5, -0.15, 0), asphalt, Enum.Material.Asphalt, true, true)
	for z = 45, 92, 16 do
		makePart(world, "ExitLine", Vector3.new(0.6, 0.08, 7), CFrame.new(0, 0.22, z), lane, Enum.Material.Neon, true, false)
	end
	for x = -90, 90, 18 do
		makePart(world, "TrackMarker", Vector3.new(7, 0.08, 0.45), CFrame.new(x, 0.22, 101), Color3.fromRGB(111, 194, 192), Enum.Material.Neon, true, false)
	end
	for _, position in ipairs({ Vector3.new(-99.5, 1, -58), Vector3.new(99.5, 1, 58), Vector3.new(52, 1, 101), Vector3.new(-52, 1, -101) }) do
		local pylon = makePart(world, "TrackPylon", Vector3.new(2.2, 2.2, 2.2), CFrame.new(position), Color3.fromRGB(245, 180, 77), Enum.Material.Neon, true, false)
		pylon.Shape = Enum.PartType.Ball
	end
	local trackSign = makePart(world, "TrackSignAnchor", Vector3.new(1, 1, 1), CFrame.new(17, 7, 60), Color3.fromRGB(34, 43, 50), Enum.Material.SmoothPlastic, true, false, 1)
	makeBillboard(trackSign, "ИСПЫТАТЕЛЬНЫЙ КОНТУР", "Проедь 120 м, чтобы получить бонус к оценке", Color3.fromRGB(239, 181, 84))

	-- Industrial assembly line: belts, rollers and simple robotic work cells.
	makePart(world, "LineBase", Vector3.new(12, 0.8, 31), CFrame.new(0, 0.95, -8), Color3.fromRGB(23, 34, 42), Enum.Material.Metal, true, true)
	makePart(world, "ConveyorBelt", Vector3.new(9.5, 0.25, 27), CFrame.new(0, 1.48, -8), Color3.fromRGB(25, 37, 43), Enum.Material.DiamondPlate, true, true)
	for z = -20, 4, 4 do
		local roller = makePart(world, "ConveyorRoller", Vector3.new(10, 0.48, 0.48), CFrame.new(0, 1.36, z), Color3.fromRGB(82, 105, 111), Enum.Material.Metal, true, true)
		roller.Shape = Enum.PartType.Cylinder
		roller.CFrame = CFrame.new(0, 1.36, z) * CFrame.Angles(0, 0, math.rad(90))
	end
	for _, x in ipairs({ -7.5, 7.5 }) do
		makePart(world, "LineStatusPost", Vector3.new(0.7, 8, 0.7), CFrame.new(x, 4.4, -8), Color3.fromRGB(46, 63, 72), Enum.Material.Metal, true, true)
		makePart(world, "LineStatusLight", Vector3.new(0.9, 0.9, 0.9), CFrame.new(x, 8.6, -8), Color3.fromRGB(53, 221, 184), Enum.Material.Neon, true, false)
	end
	makePart(world, "RobotBase", Vector3.new(3.2, 1.1, 3.2), CFrame.new(-16, 0.8, -12), Color3.fromRGB(47, 67, 77), Enum.Material.Metal, true, true)
	makePart(world, "RobotArmLower", Vector3.new(1.1, 7, 1.1), CFrame.new(-16, 4.4, -12), Color3.fromRGB(63, 197, 185), Enum.Material.Metal, true, true)
	makePart(world, "RobotArmUpper", Vector3.new(7, 1, 1), CFrame.new(-12.2, 7.6, -12), Color3.fromRGB(63, 197, 185), Enum.Material.Metal, true, true)
	makePart(world, "RobotTool", Vector3.new(1, 2.4, 1), CFrame.new(-8.8, 6.4, -12), Color3.fromRGB(245, 180, 77), Enum.Material.Metal, true, true)
	makePart(world, "RobotBase2", Vector3.new(3.2, 1.1, 3.2), CFrame.new(16, 0.8, -4), Color3.fromRGB(47, 67, 77), Enum.Material.Metal, true, true)
	makePart(world, "RobotArmLower2", Vector3.new(1.1, 7, 1.1), CFrame.new(16, 4.4, -4), Color3.fromRGB(63, 197, 185), Enum.Material.Metal, true, true)
	makePart(world, "RobotArmUpper2", Vector3.new(7, 1, 1), CFrame.new(12.2, 7.6, -4), Color3.fromRGB(63, 197, 185), Enum.Material.Metal, true, true)
	makePart(world, "RobotTool2", Vector3.new(1, 2.4, 1), CFrame.new(8.8, 6.4, -4), Color3.fromRGB(245, 180, 77), Enum.Material.Metal, true, true)

	makeOffice(world)
	makeTerminal(world, "КОНСТРУКТОР", Vector3.new(-43, 0.5, 1), Color3.fromRGB(67, 213, 198), "design", "Открыть проектирование", "Выбери кузов и комплектующие")
	makeTerminal(world, "АВТОЦЕХ", Vector3.new(0, 0.5, -30), Color3.fromRGB(96, 174, 255), "automation", "Улучшить линию", "Автоматическая сборка")
	makeTerminal(world, "БЮРО ОЦЕНКИ", Vector3.new(43, 0.5, 1), Color3.fromRGB(240, 177, 81), "market", "Оценить или продать", "Спрос меняется со временем")

	local spawn = Instance.new("SpawnLocation")
	spawn.Name = "WorkshopSpawn"
	spawn.Size = Vector3.new(9, 1, 9)
	spawn.CFrame = CFrame.new(-44, 0.9, 24)
	spawn.Color = Color3.fromRGB(58, 199, 183)
	spawn.Material = Enum.Material.Neon
	spawn.Transparency = 0.2
	spawn.Anchored = true
	spawn.CanCollide = true
	spawn.Neutral = true
	spawn.Duration = 0
	spawn.Parent = world

	local entranceLabel = makePart(world, "EntranceLabelAnchor", Vector3.new(1, 1, 1), CFrame.new(0, 8, 50), Color3.fromRGB(37, 48, 55), Enum.Material.SmoothPlastic, true, false, 1)
	makeBillboard(entranceLabel, "ВЫЕЗД НА ПОЛИГОН", "Собери машину · нажми E у терминала · испытай её", Color3.fromRGB(239, 181, 84))
	return world, vehiclesFolder
end

local world, vehiclesFolder = buildWorld()

local function getMarketSlot()
	return math.floor(os.time() / MARKET_CYCLE_SECONDS)
end

local function marketSnapshot()
	local profile = Catalog.GetMarketProfile(getMarketSlot())
	return {
		id = profile.id,
		title = profile.title,
		buyer = profile.buyer,
		focus = profile.focus,
		description = profile.description,
		weights = profile.weights,
	}
end

local function newProfile()
	return { cash = STARTING_CASH, lineLevel = 1 }
end

local function createLeaderstats(player, profile)
	local existing = player:FindFirstChild("leaderstats")
	if existing then
		existing:Destroy()
	end
	local leaderstats = Instance.new("Folder")
	leaderstats.Name = "leaderstats"
	leaderstats.Parent = player

	local cash = Instance.new("IntValue")
	cash.Name = "Рубли"
	cash.Value = profile.cash
	cash.Parent = leaderstats

	local level = Instance.new("IntValue")
	level.Name = "Линия"
	level.Value = profile.lineLevel
	level.Parent = leaderstats
end

local function syncLeaderstats(player)
	local profile = profiles[player.UserId]
	if not profile then
		return
	end
	local leaderstats = player:FindFirstChild("leaderstats")
	if not leaderstats then
		createLeaderstats(player, profile)
		return
	end
	local cash = leaderstats:FindFirstChild("Рубли")
	local level = leaderstats:FindFirstChild("Линия")
	if cash then
		cash.Value = profile.cash
	end
	if level then
		level.Value = profile.lineLevel
	end
end

local function saveProfile(player)
	local profile = profiles[player.UserId]
	if not profile or not profileStore then
		return
	end
	local payload = {
		cash = profile.cash,
		lineLevel = profile.lineLevel,
	}
	local ok, err = pcall(function()
		profileStore:SetAsync("player_" .. tostring(player.UserId), payload)
	end)
	if not ok then
		warn("Motor Works: сохранение не удалось для " .. player.Name .. ": " .. tostring(err))
	end
end

local function loadProfile(player)
	local profile = newProfile()
	if profileStore then
		local ok, saved = pcall(function()
			return profileStore:GetAsync("player_" .. tostring(player.UserId))
		end)
		if ok and type(saved) == "table" then
			local savedCash = tonumber(saved.cash)
			local savedLevel = tonumber(saved.lineLevel)
			if savedCash then
				profile.cash = math.clamp(math.floor(savedCash), 0, 2000000000)
			end
			if savedLevel then
				profile.lineLevel = math.clamp(math.floor(savedLevel), 1, Catalog.MaxLineLevel)
			end
		elseif not ok then
			warn("Motor Works: не удалось загрузить сохранение для " .. player.Name .. ": " .. tostring(saved))
		end
	end
	profiles[player.UserId] = profile
	createLeaderstats(player, profile)
end

local function serializeActive(record)
	if not record or not record.model or not record.model.Parent then
		return nil
	end
	local appraisal
	if record.quote then
		appraisal = {
			score = record.quote.score,
			offer = record.quote.offer,
			report = record.quote.report,
			buyer = record.quote.buyer,
			marketTitle = record.quote.marketTitle,
			testedBonus = record.quote.testedBonus,
		}
	end
	return {
		name = record.build.name,
		bodyId = record.build.body.id,
		engineId = record.build.engine.id,
		chassisId = record.build.chassis.id,
		tiresId = record.build.tires.id,
		cost = record.build.cost,
		stats = record.build.stats,
		tested = record.tested,
		appraisal = appraisal,
	}
end

local function stateSnapshot(player)
	local profile = profiles[player.UserId]
	if not profile then
		return nil
	end
	local job = buildJobs[player.UserId]
	local jobInfo
	if job then
		jobInfo = {
			name = job.build.name,
			finishAt = job.finishAt,
			seconds = job.seconds,
		}
	end
	return {
		cash = profile.cash,
		lineLevel = profile.lineLevel,
		maxLineLevel = Catalog.MaxLineLevel,
		job = jobInfo,
		active = serializeActive(activeVehicles[player.UserId]),
		market = marketSnapshot(),
	}
end

local function pushState(player, notice)
	if not player or not player.Parent then
		return
	end
	local snapshot = stateSnapshot(player)
	if not snapshot then
		return
	end
	syncLeaderstats(player)
	stateUpdate:FireClient(player, {
		state = snapshot,
		toast = notice,
	})
end

local function createWeldedPart(model, chassis, name, size, baseCFrame, localCFrame, color, material, shape, transparency)
	local part = Instance.new("Part")
	part.Name = name
	part.Size = size
	part.CFrame = baseCFrame * localCFrame
	part.Color = color
	part.Material = material or Enum.Material.SmoothPlastic
	part.Shape = shape or Enum.PartType.Block
	part.Anchored = false
	part.CanCollide = false
	part.CanTouch = false
	part.Massless = true
	part.Transparency = transparency or 0
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Parent = model

	local weld = Instance.new("WeldConstraint")
	weld.Name = "VehicleWeld"
	weld.Part0 = chassis
	weld.Part1 = part
	weld.Parent = part
	return part
end

local function createVehicle(player, build)
	local slot = (player.UserId % 3) - 1
	local baseCFrame = CFrame.new(slot * 15, 1.72, 21) * CFrame.Angles(0, math.pi, 0)
	local model = Instance.new("Model")
	model.Name = build.name .. " — " .. player.Name
	model:SetAttribute("OwnerUserId", player.UserId)
	model:SetAttribute("VehicleName", build.name)
	model:SetAttribute("BuildCost", build.cost)
	model:SetAttribute("BodyId", build.body.id)
	model:SetAttribute("Power", build.stats.power)

	local chassis = Instance.new("Part")
	chassis.Name = "Chassis"
	chassis.Size = Vector3.new(8.2, 0.78, 4.6)
	chassis.CFrame = baseCFrame
	chassis.Color = Color3.fromRGB(47, 57, 63)
	chassis.Material = Enum.Material.Metal
	chassis.Anchored = false
	chassis.CanCollide = true
	chassis.CanTouch = true
	chassis.Massless = false
	chassis.CustomPhysicalProperties = PhysicalProperties.new(1.2, 0.65, 0.05, 1, 1)
	chassis.TopSurface = Enum.SurfaceType.Smooth
	chassis.BottomSurface = Enum.SurfaceType.Smooth
	chassis.Parent = model
	model.PrimaryPart = chassis

	local paint = build.body.color
	local dark = Color3.fromRGB(30, 38, 44)
	local glass = Color3.fromRGB(117, 195, 207)
	local trimColor = Color3.fromRGB(187, 204, 207)
	local bodyName = build.body.id
	local isVan = bodyName == "van"
	local isPickup = bodyName == "pickup"

	createWeldedPart(model, chassis, "LowerBody", Vector3.new(7.8, 1.05, 4.7), baseCFrame, CFrame.new(0, 0.48, 0), paint, Enum.Material.Metal)
	createWeldedPart(model, chassis, "FrontHood", Vector3.new(7.6, 0.72, 2.35), baseCFrame, CFrame.new(0, 0.66, -2.62), paint, Enum.Material.SmoothPlastic)
	createWeldedPart(model, chassis, "RearBody", Vector3.new(isVan and 7.7 or 7.2, isVan and 2.25 or 0.95, isVan and 2.8 or 2.0), baseCFrame, CFrame.new(0, isVan and 1.06 or 0.57, 2.45), paint, Enum.Material.Metal)

	local cabinLength = isVan and 3.9 or 3.15
	local roofHeight = isVan and 2.12 or 1.83
	createWeldedPart(model, chassis, "CabinRoof", Vector3.new(isVan and 7.3 or 4.5, 0.65, cabinLength), baseCFrame, CFrame.new(0, roofHeight, -0.15), paint, Enum.Material.Metal)
	createWeldedPart(model, chassis, "Windshield", Vector3.new(isVan and 6.3 or 3.65, 1.05, 0.14), baseCFrame, CFrame.new(0, 1.52, -1.72) * CFrame.Angles(math.rad(-17), 0, 0), glass, Enum.Material.Glass, nil, 0.32)
	createWeldedPart(model, chassis, "RearGlass", Vector3.new(isVan and 6.1 or 3.5, 0.85, 0.14), baseCFrame, CFrame.new(0, 1.45, 1.65) * CFrame.Angles(math.rad(15), 0, 0), glass, Enum.Material.Glass, nil, 0.38)
	createWeldedPart(model, chassis, "SideWindowLeft", Vector3.new(0.13, 0.93, isVan and 2.75 or 2.15), baseCFrame, CFrame.new(-2.06, 1.48, -0.13), glass, Enum.Material.Glass, nil, 0.35)
	createWeldedPart(model, chassis, "SideWindowRight", Vector3.new(0.13, 0.93, isVan and 2.75 or 2.15), baseCFrame, CFrame.new(2.06, 1.48, -0.13), glass, Enum.Material.Glass, nil, 0.35)

	if isPickup then
		createWeldedPart(model, chassis, "CargoBedFloor", Vector3.new(7.2, 0.22, 2.15), baseCFrame, CFrame.new(0, 1.2, 2.35), dark, Enum.Material.DiamondPlate)
		createWeldedPart(model, chassis, "BedSideLeft", Vector3.new(0.3, 0.9, 2.6), baseCFrame, CFrame.new(-3.45, 1.55, 2.35), paint, Enum.Material.Metal)
		createWeldedPart(model, chassis, "BedSideRight", Vector3.new(0.3, 0.9, 2.6), baseCFrame, CFrame.new(3.45, 1.55, 2.35), paint, Enum.Material.Metal)
	end

	local seat = Instance.new("VehicleSeat")
	seat.Name = "DriverSeat"
	seat.Size = Vector3.new(2.2, 0.75, 2.2)
	seat.CFrame = baseCFrame * CFrame.new(0, 1.18, 0.05)
	seat.Color = Color3.fromRGB(25, 31, 36)
	seat.Material = Enum.Material.SmoothPlastic
	seat.Anchored = false
	seat.CanCollide = false
	seat.CanTouch = false
	seat.Massless = true
	seat.MaxSpeed = 60
	seat.Torque = 5000
	seat.TurnSpeed = 1.6
	seat.Parent = model
	local seatWeld = Instance.new("WeldConstraint")
	seatWeld.Part0 = chassis
	seatWeld.Part1 = seat
	seatWeld.Parent = seat

	for _, x in ipairs({ -4.2, 4.2 }) do
		for _, z in ipairs({ -1.62, 1.62 }) do
			local tire = createWeldedPart(model, chassis, "AlloyTire", Vector3.new(0.62, 1.55, 1.55), baseCFrame, CFrame.new(x, -0.43, z), Color3.fromRGB(27, 31, 34), Enum.Material.Rubber, Enum.PartType.Cylinder)
			tire.CanCollide = true
			local hubOffset = x < 0 and -0.35 or 0.35
			createWeldedPart(model, chassis, "WheelHub", Vector3.new(0.08, 0.76, 0.76), baseCFrame, CFrame.new(x + hubOffset, -0.43, z), trimColor, Enum.Material.Metal, Enum.PartType.Cylinder)
			tire:SetAttribute("Decorative", true)
		end
	end
	for _, x in ipairs({ -2.9, 2.9 }) do
		createWeldedPart(model, chassis, "Headlamp", Vector3.new(0.95, 0.26, 0.12), baseCFrame, CFrame.new(x, 0.56, -3.79), Color3.fromRGB(227, 242, 207), Enum.Material.Neon)
		createWeldedPart(model, chassis, "TailLamp", Vector3.new(0.8, 0.32, 0.12), baseCFrame, CFrame.new(x, 0.56, 3.25), Color3.fromRGB(239, 83, 74), Enum.Material.Neon)
	end
	createWeldedPart(model, chassis, "SideAccent", Vector3.new(0.08, 0.16, 5.2), baseCFrame, CFrame.new(-4.47, 0.43, 0), Color3.fromRGB(82, 223, 208), Enum.Material.Neon)
	createWeldedPart(model, chassis, "SideAccentRight", Vector3.new(0.08, 0.16, 5.2), baseCFrame, CFrame.new(4.47, 0.43, 0), Color3.fromRGB(82, 223, 208), Enum.Material.Neon)

	model.Parent = vehiclesFolder
	local prompt = makePrompt(seat, "Сесть за руль", build.name, nil)
	prompt.MaxActivationDistance = 9
	prompt.Triggered:Connect(function(triggeringPlayer)
		if triggeringPlayer.UserId ~= player.UserId then
			return
		end
		local character = triggeringPlayer.Character
		local humanoid = character and character:FindFirstChildOfClass("Humanoid")
		if humanoid and not seat.Occupant then
			seat:Sit(humanoid)
		end
	end)

	pcall(function()
		chassis:SetNetworkOwner(nil)
	end)
	return model, seat, chassis
end

local function makeAppraisal(record)
	local market = marketSnapshot()
	local weightedScore = 0
	for key, weight in pairs(market.weights) do
		weightedScore = weightedScore + (record.build.stats[key] or 50) * weight
	end
	local score = math.clamp(math.floor(weightedScore + 0.5) + appraisalRandom:NextInteger(-2, 2), 35, 99)
	local testedBonus = record.tested and 2800 or 0
	local variation = appraisalRandom:NextInteger(-450, 650)
	local premium = math.max(2800, math.floor(4800 + (score - 50) * 155 + testedBonus + variation))
	local offer = math.max(record.build.cost + 1200, record.build.cost + premium)

	local report
	if score >= 86 then
		report = "Сильная комплектация: параметры хорошо подходят запросу покупателя. При испытании автомобиль подтвердил заявленный потенциал."
	elseif score >= 73 then
		report = "Удачный проект с понятным назначением. Несколько характеристик можно улучшить, но предложение выглядит конкурентоспособно."
	elseif score >= 59 then
		report = "Машина рабочая, но комплектующие спорят между собой. Покупатель готов сделать предложение с учётом этих компромиссов."
	else
		report = "Покупатель видит несбалансированную конфигурацию. Стоит пересмотреть характеристики под текущий спрос и провести дорожное испытание."
	end
	if not record.tested then
		report = report .. " Испытательный заезд добавит бонус к предложению."
	end

	return {
		score = score,
		offer = offer,
		report = report,
		buyer = market.buyer,
		marketTitle = market.title,
		testedBonus = testedBonus,
	}
end

local function notifyAndPush(player, text)
	pushState(player, text)
end

local function isVehicleOccupiedByOwner(record, player)
	if not record or not record.seat or not record.seat.Occupant then
		return false
	end
	local character = record.seat.Occupant.Parent
	local occupantPlayer = character and Players:GetPlayerFromCharacter(character)
	return occupantPlayer == player
end

local function handleBuild(player, selection)
	local profile = profiles[player.UserId]
	if not profile then
		return
	end
	if buildJobs[player.UserId] then
		notifyAndPush(player, "Сборочная линия уже занята.")
		return
	end
	local existing = activeVehicles[player.UserId]
	if existing and existing.model and existing.model.Parent then
		notifyAndPush(player, "Сначала оцени и продай текущую машину.")
		return
	end
	local build = Catalog.GetBuild(selection)
	if not build then
		notifyAndPush(player, "В проекте есть неизвестная деталь. Обнови окно и попробуй ещё раз.")
		return
	end
	if profile.cash < build.cost then
		notifyAndPush(player, "Не хватает средств на выбранную комплектацию.")
		return
	end

	profile.cash = profile.cash - build.cost
	local seconds = math.max(6, Catalog.BaseBuildSeconds - ((profile.lineLevel - 1) * 4))
	local job = {
		build = build,
		seconds = seconds,
		finishAt = os.time() + seconds,
	}
	buildJobs[player.UserId] = job
	syncLeaderstats(player)
	saveProfile(player)
	notifyAndPush(player, "Проект принят: конвейер автоматически соберёт " .. build.name .. ".")

	task.delay(seconds, function()
		if buildJobs[player.UserId] ~= job then
			return
		end
		buildJobs[player.UserId] = nil
		if not player.Parent then
			profile.cash = profile.cash + build.cost
			return
		end
		local ok, model, seat, chassis = pcall(function()
			return createVehicle(player, build)
		end)
		if not ok then
			warn("Motor Works: не удалось создать автомобиль: " .. tostring(model))
			profile.cash = profile.cash + build.cost
			syncLeaderstats(player)
			saveProfile(player)
			notifyAndPush(player, "Сборка не завершилась. Стоимость проекта возвращена.")
			return
		end
		activeVehicles[player.UserId] = {
			model = model,
			seat = seat,
			chassis = chassis,
			build = build,
			tested = false,
			driveDistance = 0,
			lastPosition = chassis.Position,
			quote = nil,
		}
		notifyAndPush(player, "Машина готова. Сядь за руль и проедь по контуру для бонуса.")
	end)
end

local function handleAppraise(player)
	local record = activeVehicles[player.UserId]
	if not record or not record.model or not record.model.Parent then
		notifyAndPush(player, "Сначала собери автомобиль на конвейере.")
		return
	end
	if isVehicleOccupiedByOwner(record, player) then
		notifyAndPush(player, "Выйди из машины перед оценкой.")
		return
	end
	if not record.quote then
		record.quote = makeAppraisal(record)
	end
	notifyAndPush(player, "АСЯ оценила автомобиль: " .. tostring(record.quote.score) .. "/100. Предложение: " .. tostring(record.quote.offer) .. " ₽.")
end

local function handleSell(player)
	local profile = profiles[player.UserId]
	local record = activeVehicles[player.UserId]
	if not profile or not record or not record.model or not record.model.Parent then
		notifyAndPush(player, "На продажу пока нечего выставить.")
		return
	end
	if isVehicleOccupiedByOwner(record, player) or record.seat.Occupant then
		notifyAndPush(player, "Попроси водителя выйти из автомобиля, затем продавай.")
		return
	end
	if not record.quote then
		record.quote = makeAppraisal(record)
	end
	local offer = record.quote.offer
	local soldName = record.build.name
	profile.cash = math.min(profile.cash + offer, 2000000000)
	record.model:Destroy()
	activeVehicles[player.UserId] = nil
	syncLeaderstats(player)
	saveProfile(player)
	notifyAndPush(player, "Продано: " .. soldName .. " за " .. tostring(offer) .. " ₽. Можно проектировать следующую машину.")
end

local function handleUpgrade(player)
	local profile = profiles[player.UserId]
	if not profile then
		return
	end
	if buildJobs[player.UserId] then
		notifyAndPush(player, "Дождись завершения текущей сборки перед модернизацией.")
		return
	end
	local nextLevel = profile.lineLevel + 1
	local price = Catalog.LineUpgradeCosts[nextLevel]
	if not price then
		notifyAndPush(player, "Линия уже достигла максимального уровня.")
		return
	end
	if profile.cash < price then
		notifyAndPush(player, "Не хватает средств на улучшение автоматизации.")
		return
	end
	profile.cash = profile.cash - price
	profile.lineLevel = nextLevel
	syncLeaderstats(player)
	saveProfile(player)
	notifyAndPush(player, "Автоматизация улучшена до уровня " .. tostring(nextLevel) .. ". Сборка станет быстрее.")
end

actionRequest.OnServerEvent:Connect(function(player, action, payload)
	if type(action) ~= "string" then
		return
	end
	if action == "Sync" then
		pushState(player)
	elseif action == "Build" then
		handleBuild(player, payload)
	elseif action == "Appraise" then
		handleAppraise(player)
	elseif action == "Sell" then
		handleSell(player)
	elseif action == "Upgrade" then
		handleUpgrade(player)
	end
end)

Players.PlayerAdded:Connect(function(player)
	loadProfile(player)
	pushState(player, "Добро пожаловать в Моторный цех. Открой конструктор у терминала или кнопкой «ЦЕХ».")
end)

Players.PlayerRemoving:Connect(function(player)
	local job = buildJobs[player.UserId]
	if job then
		local profile = profiles[player.UserId]
		if profile then
			profile.cash = profile.cash + job.build.cost
		end
		buildJobs[player.UserId] = nil
	end
	local record = activeVehicles[player.UserId]
	if record and record.model and record.model.Parent then
		record.model:Destroy()
	end
	activeVehicles[player.UserId] = nil
	saveProfile(player)
	profiles[player.UserId] = nil
end)

for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(function()
		loadProfile(player)
		pushState(player, "Добро пожаловать в Моторный цех.")
	end)
end

RunService.Heartbeat:Connect(function(deltaTime)
	for userId, record in pairs(activeVehicles) do
		if not record.model or not record.model.Parent or not record.chassis or not record.chassis.Parent then
			activeVehicles[userId] = nil
		else
			local root = record.chassis
			local ownerDriving = false
			local occupant = record.seat and record.seat.Occupant
			if occupant then
				local character = occupant.Parent
				local driver = character and Players:GetPlayerFromCharacter(character)
				if driver and driver.UserId == userId then
					ownerDriving = true
					local throttle = record.seat.ThrottleFloat
					local steer = record.seat.SteerFloat
					local velocity = root.AssemblyLinearVelocity
					local forward = root.CFrame.LookVector
					local speed = velocity:Dot(forward)
					local power = record.build.stats.power or 60
					local acceleration = 13 + (power * 0.12)
					local maxSpeed = 33 + (power * 0.21)

					if math.abs(throttle) > 0.02 then
						speed = speed + (throttle * acceleration * deltaTime)
					else
					local braking = 7 * deltaTime
					if math.abs(speed) <= braking then
						speed = 0
					else
						local direction = speed > 0 and 1 or -1
						speed = speed - (direction * braking)
					end
					end
					speed = math.clamp(speed, -maxSpeed * 0.3, maxSpeed)

					local turnStrength = math.clamp(math.abs(speed) / 12, 0, 1)
					local turnDirection = speed < 0 and -1 or 1
					local yaw = steer * turnDirection * 1.35 * turnStrength * deltaTime
					local oldPosition = root.Position
					local rotated = root.CFrame * CFrame.Angles(0, yaw, 0)
					root.CFrame = CFrame.new(oldPosition) * (rotated - rotated.Position)
					local newForward = root.CFrame.LookVector
					root.AssemblyLinearVelocity = Vector3.new(newForward.X * speed, velocity.Y, newForward.Z * speed)
				end
			end

			local position = root.Position
			if ownerDriving and record.lastPosition then
				record.driveDistance = record.driveDistance + (position - record.lastPosition).Magnitude
			end
			record.lastPosition = position
			if ownerDriving and not record.tested and record.driveDistance >= 120 then
				record.tested = true
				record.quote = nil
				local owner = Players:GetPlayerByUserId(userId)
				if owner then
					pushState(owner, "Испытательный круг пройден. АСЯ добавит бонус при продаже.")
				end
			end
		end
	end
end)

task.spawn(function()
	local currentSlot = getMarketSlot()
	while true do
		task.wait(8)
		local nextSlot = getMarketSlot()
		if nextSlot ~= currentSlot then
			currentSlot = nextSlot
			for _, player in ipairs(Players:GetPlayers()) do
				pushState(player, "Спрос рынка сменился: " .. marketSnapshot().title .. ".")
			end
		end
	end
end)

game:BindToClose(function()
	for _, player in ipairs(Players:GetPlayers()) do
		saveProfile(player)
	end
end)
