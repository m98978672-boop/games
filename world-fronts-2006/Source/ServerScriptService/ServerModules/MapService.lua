--!strict
-- World Fronts: 2006 — ServerModules/MapService.lua
-- Детерминированная карта: 40 территорий, граф соседей, визуал в Workspace.World.
-- Сервер строит визуал один раз; клиенты получают репликацию автоматически.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)

local MapService = {}

MapService.territories = {} :: { [number]: any } -- territoryId -> TerritoryState
MapService.graph = {} :: { [number]: { number } }
MapService.parts = {} :: { [number]: BasePart }
MapService.labels = {} :: { [number]: BillboardGui }
MapService.seaEdges = {} :: { [string]: boolean }

local TERRITORY_COLORS = {
	CoastalCity = Color3.fromRGB(120, 140, 110),
	Industrial = Color3.fromRGB(110, 110, 115),
	Farming = Color3.fromRGB(140, 160, 90),
	OilField = Color3.fromRGB(90, 85, 80),
	Mining = Color3.fromRGB(130, 120, 100),
	MountainFortress = Color3.fromRGB(120, 120, 125),
	Port = Color3.fromRGB(100, 130, 140),
	Capital = Color3.fromRGB(160, 150, 110),
	Rural = Color3.fromRGB(150, 165, 120),
	SupplyBase = Color3.fromRGB(135, 145, 100),
}

-- Соседи: сухопутные связи внутри континента + морские маршруты между континентами.
-- Морской маршрут требует Bridge на территории отправления (см. ArmyService.orderMove).
function MapService.buildGraph()
	MapService.graph = {}
	MapService.seaEdges = {}
	for _, t in ipairs(Config.MAP) do
		MapService.graph[t.id] = {}
	end
	local SEA_LINK = 90 -- максимальная дистанция морского маршрута (studs)
	for i, a in ipairs(Config.MAP) do
		for j = i + 1, #Config.MAP do
			local b = Config.MAP[j]
			local d = math.sqrt((a.x - b.x) ^ 2 + (a.z - b.z) ^ 2)
			local sameContinent = (a.continent == b.continent)
			local link = false
			if sameContinent and d <= Config.NEIGHBOR_RADIUS then
				link = true
			elseif (not sameContinent) and d <= SEA_LINK then
				link = true
				MapService.seaEdges[a.id .. "_" .. b.id] = true
			end
			if link then
				table.insert(MapService.graph[a.id], b.id)
				table.insert(MapService.graph[b.id], a.id)
			end
		end
	end
	for _, list in pairs(MapService.graph) do
		table.sort(list)
	end
	-- Гарантия глобальной связности: соединяем компоненты ближайшими парами (морской маршрут)
	local visited: { [number]: boolean } = {}
	local components: { { number } } = {}
	for _, t in ipairs(Config.MAP) do
		if not visited[t.id] then
			local comp: { number } = {}
			local queue = { t.id }
			visited[t.id] = true
			local head = 1
			while head <= #queue do
				local cur = queue[head]
				head += 1
				table.insert(comp, cur)
				for _, n in ipairs(MapService.graph[cur] or {}) do
					if not visited[n] then
						visited[n] = true
						table.insert(queue, n)
					end
				end
			end
			table.insert(components, comp)
		end
	end
	if #components > 1 then
		local byId: { [number]: any } = {}
		for _, t in ipairs(Config.MAP) do byId[t.id] = t end
		for c = 2, #components do
			local bestA, bestB, bestD = nil, nil, math.huge
			for _, aId in ipairs(components[c]) do
				for _, bId in ipairs(components[1]) do
					local a, b = byId[aId], byId[bId]
					local d = math.sqrt((a.x - b.x) ^ 2 + (a.z - b.z) ^ 2)
					if d < bestD then bestD = d; bestA = aId; bestB = bId end
				end
			end
			if bestA ~= nil and bestB ~= nil then
				table.insert(MapService.graph[bestA], bestB)
				table.insert(MapService.graph[bestB], bestA)
				table.sort(MapService.graph[bestA])
				table.sort(MapService.graph[bestB])
				MapService.seaEdges[bestA .. "_" .. bestB] = true
				for _, id in ipairs(components[c]) do
					table.insert(components[1], id)
				end
			end
		end
	end
end

function MapService.initTerritories()
	MapService.territories = {}
	for _, t in ipairs(Config.MAP) do
		local pos = Vector3.new(t.x, 1, t.z)
		MapService.territories[t.id] = {
			id = t.id,
			name = t.name,
			region = t.region,
			continent = t.continent,
			terrType = t.type,
			position = pos,
			size = Config.TERRITORY_SIZE,
			ownerId = nil,
			status = "Normal",
			garrison = {},
			defenseLevel = 0,
			devLevel = 1,
			buildings = {},
			neighbors = MapService.graph[t.id] or {},
			supplyRoutes = {},
			income = {},
			upkeep = 0,
			damage = 0,
			siegeArmyId = nil,
			lastChanged = os.time(),
		}
	end
end

local function makePart(name: string, size: Vector3, cf: CFrame, color: Color3, parent: Instance): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Anchored = true
	p.CanCollide = false
	p.Parent = parent
	return p
end

function MapService.buildVisuals()
	local world = Workspace:FindFirstChild("World")
	if world == nil then
		world = Instance.new("Folder")
		world.Name = "World"
		world.Parent = Workspace
	end
	local terrFolder = world:FindFirstChild("Territories")
	if terrFolder == nil then
		terrFolder = Instance.new("Folder")
		terrFolder.Name = "Territories"
		terrFolder.Parent = world
	end
	local roadsFolder = world:FindFirstChild("Roads")
	if roadsFolder == nil then
		roadsFolder = Instance.new("Folder")
		roadsFolder.Name = "Roads"
		roadsFolder.Parent = world
	end
	local infraFolder = world:FindFirstChild("Infrastructure")
	if infraFolder == nil then
		infraFolder = Instance.new("Folder")
		infraFolder.Name = "Infrastructure"
		infraFolder.Parent = world
	end
	local decorFolder = world:FindFirstChild("Decor")
	if decorFolder == nil then
		decorFolder = Instance.new("Folder")
		decorFolder.Name = "Decor"
		decorFolder.Parent = world
	end

	-- Земля-основание
	local base = world:FindFirstChild("Ground")
	if base == nil then
		base = makePart("Ground", Vector3.new(420, 2, 420), CFrame.new(0, -1, 0), Color3.fromRGB(105, 125, 95), world)
		base.Material = Enum.Material.Grass
		base.CanCollide = true -- персонажи стоят на карте
	end

	-- Вода между континентами (декор)
	local water = world:FindFirstChild("Water")
	if water == nil then
		water = makePart("Water", Vector3.new(420, 1, 420), CFrame.new(0, -2.5, 0), Color3.fromRGB(90, 120, 140), world)
		water.Material = Enum.Material.Water
		water.Transparency = 0.3
	end

	for _, t in ipairs(Config.MAP) do
		local state = MapService.territories[t.id]
		local color = TERRITORY_COLORS[t.type] or Color3.fromRGB(130, 130, 130)
		local part = makePart("Territory_" .. tostring(t.id), Config.TERRITORY_SIZE, CFrame.new(t.x, 1, t.z), color, terrFolder)
		part:SetAttribute("TerritoryId", t.id)
		MapService.parts[t.id] = part

		-- Контур границы
		local outline = makePart("Outline_" .. tostring(t.id), Vector3.new(37, 0.4, 37), CFrame.new(t.x, 2.2, t.z), Color3.fromRGB(60, 60, 60), terrFolder)
		outline.Transparency = 0.6
		outline.CanCollide = false

		-- Здание по типу
		local bColor = Color3.fromRGB(150, 145, 130)
		if t.type == "Capital" then bColor = Color3.fromRGB(180, 160, 100) end
		if t.type == "MountainFortress" then bColor = Color3.fromRGB(110, 110, 115) end
		if t.type == "Port" then bColor = Color3.fromRGB(110, 140, 150) end
		local h = 6
		if t.type == "Capital" then h = 12 end
		if t.type == "CoastalCity" then h = 10 end
		local building = makePart("Building_" .. tostring(t.id), Vector3.new(8, h, 8), CFrame.new(t.x, 2 + h / 2, t.z), bColor, infraFolder)
		building:SetAttribute("TerritoryId", t.id)

		-- Подпись
		local gui = Instance.new("BillboardGui")
		gui.Name = "Label_" .. tostring(t.id)
		gui.Size = UDim2.new(0, 120, 0, 30)
		gui.StudsOffset = Vector3.new(0, 10, 0)
		gui.AlwaysOnTop = false
		local lbl = Instance.new("TextLabel")
		lbl.Size = UDim2.new(1, 0, 1, 0)
		lbl.BackgroundTransparency = 1
		lbl.TextScaled = true
		lbl.Font = Enum.Font.GothamBold
		lbl.TextColor3 = Color3.fromRGB(255, 255, 255)
		lbl.TextStrokeTransparency = 0.3
		lbl.Text = t.name
		lbl.Parent = gui
		gui.Parent = part
		MapService.labels[t.id] = gui
	end

	-- Дороги между соседями (один раз на пару)
	local drawn: { [string]: boolean } = {}
	for _, a in ipairs(Config.MAP) do
		for _, bid in ipairs(MapService.graph[a.id]) do
			local key = tostring(math.min(a.id, bid)) .. "_" .. tostring(math.max(a.id, bid))
			if not drawn[key] then
				drawn[key] = true
				local b = MapService.territories[bid]
				local pa = Vector3.new(a.x, 2.1, a.z)
				local pb = Vector3.new(b.position.X, 2.1, b.position.Z)
				local mid = (pa + pb) / 2
				local len = Utilities.distance2D(pa, pb)
				local road = makePart("Road_" .. key, Vector3.new(4, 0.3, len), CFrame.lookAt(mid, pb), Color3.fromRGB(90, 85, 75), roadsFolder)
				road.Transparency = 0.4
			end
		end
	end

	-- Декор: деревья/холмы
	local rng = Random.new(2006)
	for i = 1, 60 do
		local x = rng:NextNumber(-200, 200)
		local z = rng:NextNumber(-200, 200)
		local tree = makePart("Tree_" .. tostring(i), Vector3.new(2, 6, 2), CFrame.new(x, 5, z), Color3.fromRGB(80, 110, 70), decorFolder)
		tree.Shape = Enum.PartType.Ball
	end
end

function MapService.setOwnerVisual(territoryId: number, color: Color3?)
	local part = MapService.parts[territoryId]
	if part == nil then return end
	if color ~= nil then
		part.Color = color
	else
		local t = MapService.territories[territoryId]
		local base = TERRITORY_COLORS[t.terrType] or Color3.fromRGB(130, 130, 130)
		part.Color = base
	end
end

function MapService.setSiegeVisual(territoryId: number, besieged: boolean)
	local part = MapService.parts[territoryId]
	if part == nil then return end
	part.Material = besieged and Enum.Material.Neon or Enum.Material.SmoothPlastic
end

function MapService.getTerritory(id: number): any
	return MapService.territories[id]
end

function MapService.allTerritories(): { any }
	local out: { any } = {}
	for _, t in pairs(MapService.territories) do
		table.insert(out, t)
	end
	table.sort(out, function(a, b) return a.id < b.id end)
	return out
end

function MapService.findPath(from: number, to: number): { number }
	return Utilities.findPath(MapService.graph, from, to)
end

function MapService.isNeighbor(a: number, b: number): boolean
	return Utilities.isNeighbor(MapService.graph, a, b)
end

-- Морской маршрут (между континентами) требует Bridge на территории отправления.
function MapService.needsBridge(a: number, b: number): boolean
	if MapService.seaEdges ~= nil then
		if MapService.seaEdges[a .. "_" .. b] or MapService.seaEdges[b .. "_" .. a] then
			return true
		end
	end
	local ta = MapService.territories[a]
	local tb = MapService.territories[b]
	if ta == nil or tb == nil then return false end
	return Utilities.distance2D(ta.position, tb.position) > Config.WATER_GAP
end

return MapService
