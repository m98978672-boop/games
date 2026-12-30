-- Рисует карту из данных MapGen обычными деталями (разделы 4, 6, 7):
-- океан — плоская синяя плита, суша — склеенные прямоугольники клеток 8x8
-- со studs сверху, границы регионов тонкие чёрные, стран — толстые (этап 2+),
-- морские пути — пунктир. Карту рисует клиент по данным (раздел 22).
-- Три уровня детализации (раздел 5): далеко — только цвета и пунктир путей,
-- средне — добавляются названия регионов, близко — границы.

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local MapData = require(Shared:WaitForChild("MapData"))
local MapGen = require(Shared:WaitForChild("MapGen"))
local Types = require(Shared:WaitForChild("Types"))

type GeneratedMap = Types.GeneratedMap

local CELL = Config.Map.CellSize
local FOLDER_NAME = "WorldMap2006"

local MapRenderer = {}
MapRenderer.__index = MapRenderer

function MapRenderer.new()
	local self = setmetatable({}, MapRenderer)
	self.folder = nil :: Folder?
	self.map = nil :: GeneratedMap?
	self.partsByRegion = {} :: { [number]: { BasePart } }
	self.regionColors = {} :: { [number]: Color3 }
	self.baseColor = BrickColor.new(Config.Style.NeutralLandBrickColor).Color
	self.borderParts = {} :: { BasePart }
	self.bordersFolder = nil :: Folder?
	self.capitalsFolder = nil :: Folder?
	self.ownersSignature = ""
	self.seaDotParts = {} :: { BasePart }
	self.labelGuis = {} :: { BillboardGui }
	self.selectedRegionId = nil :: number?
	self.lodSignature = ""
	self.labelsVisible = false
	self.bordersVisible = false
	return self
end

local function makePart(name: string): Part
	local part = Instance.new("Part")
	part.Name = name
	part.Anchored = true
	part.CanCollide = false
	part.Material = Enum.Material.Plastic
	return part
end

-- Создание деталей границ в папку (используется и при первой отрисовке,
-- и при перерисовке толстых границ стран после получения состояния).
local function fillBorders(rendererSelf: any, folder: Folder, segments: { Types.BorderSegment })
	rendererSelf.borderParts = {}
	local borderColor = BrickColor.new(Config.Style.RegionBorderBrickColor)
	for _, segment in ipairs(segments) do
		local part = makePart("Border")
		local thickness = if segment.countryBorder
			then Config.Style.CountryBorderThickness
			else Config.Style.RegionBorderThickness
		if segment.horizontal then
			part.Size = Vector3.new(segment.length, Config.Style.BorderHeight, thickness)
		else
			part.Size = Vector3.new(thickness, Config.Style.BorderHeight, segment.length)
		end
		part.Position = Vector3.new(segment.x, Config.Style.BorderHeight / 2 + 0.02, segment.z)
		part.BrickColor = borderColor
		part.TopSurface = Enum.SurfaceType.Smooth
		part.Parent = folder
		table.insert(rendererSelf.borderParts, part)
	end
	for _, part in ipairs(rendererSelf.borderParts) do
		part.Transparency = if rendererSelf.bordersVisible then 0 else 1
	end
end

function MapRenderer:render(map: GeneratedMap)
	local existing = workspace:FindFirstChild(FOLDER_NAME)
	if existing then
		existing:Destroy()
	end
	local folder = Instance.new("Folder")
	folder.Name = FOLDER_NAME
	folder.Parent = workspace
	self.folder = folder
	self.map = map
	self.partsByRegion = {}
	self.regionColors = {}
	self.borderParts = {}
	self.seaDotParts = {}
	self.labelGuis = {}
	self.selectedRegionId = nil
	self.ownersSignature = ""

	local yieldCounter = 0
	local function maybeYield()
		yieldCounter += 1
		if yieldCounter % 400 == 0 then
			task.wait()
		end
	end

	-- Океан: плоская плита на всю карту с запасом.
	local ocean = makePart("Ocean")
	ocean.Size = Vector3.new(
		Config.Map.WidthStuds + 400,
		Config.Style.OceanHeight,
		Config.Map.HeightStuds + 400
	)
	ocean.Position = Vector3.new(0, -Config.Style.OceanHeight / 2, 0)
	ocean.BrickColor = BrickColor.new(Config.Style.OceanBrickColor)
	ocean.TopSurface = Enum.SurfaceType.Smooth
	ocean.Parent = folder

	-- Суша: прямоугольники из MapGen. Небольшой зазор между деталями не нужен:
	-- границы рисуются отдельными отрезками поверх.
	local landColor = BrickColor.new(Config.Style.NeutralLandBrickColor)
	for _, rect in ipairs(map.rects) do
		local part = makePart("RegionPart")
		local sizeX = rect.width * CELL
		local sizeZ = rect.height * CELL
		local x0, z0 = MapGen.cellTopLeftWorld(rect.col, rect.row)
		part.Size = Vector3.new(sizeX, Config.Style.LandHeight, sizeZ)
		part.Position = Vector3.new(
			x0 + rect.width * CELL / 2,
			Config.Style.LandHeight / 2,
			z0 + rect.height * CELL / 2
		)
		part.BrickColor = landColor
		part.TopSurface = Enum.SurfaceType.Studs
		part:SetAttribute("RegionId", rect.regionId)
		local regionDef = MapData.Regions[rect.regionId]
		if regionDef then
			part:SetAttribute("RegionName", regionDef.name)
		end
		part.Parent = folder
		local list = self.partsByRegion[rect.regionId]
		if not list then
			list = {}
			self.partsByRegion[rect.regionId] = list
			self.regionColors[rect.regionId] = self.baseColor
		end
		table.insert(list, part)
		maybeYield()
	end

	-- Границы: тонкие между регионами, толстые между странами (этап 2+).
	local bordersFolder = Instance.new("Folder")
	bordersFolder.Name = "Borders"
	bordersFolder.Parent = folder
	self.bordersFolder = bordersFolder
	fillBorders(self, bordersFolder, map.borders)

	-- Подпись владельцев «все нейтральные»: свежие границы уже такие,
	-- первую пересборку после снимка не делаем (см. refreshCountryBorders).
	local zeroParts: { string } = {}
	for _ = 1, #map.regionCells do
		table.insert(zeroParts, "0")
	end
	self.ownersSignature = table.concat(zeroParts, ",")

	-- Маркеры столиц (полная моделька столицы — этап 3; здесь флаг страны).
	local capitalsFolder = Instance.new("Folder")
	capitalsFolder.Name = "Capitals"
	capitalsFolder.Parent = folder
	self.capitalsFolder = capitalsFolder

	-- Пунктир морских путей между центрами регионов.
	local dotsFolder = Instance.new("Folder")
	dotsFolder.Name = "SeaRoutes"
	dotsFolder.Parent = folder
	local dotColor = BrickColor.new(Config.Style.SeaRouteDotBrickColor)
	local dotSize = Config.Style.SeaRouteDotSize
	for _, link in ipairs(map.seaLinks) do
		local ra = MapData.RegionByName[link.a]
		local rb = MapData.RegionByName[link.b]
		if ra and rb then
			local ca = map.regionCentroids[ra.id]
			local cb = map.regionCentroids[rb.id]
			if ca and cb then
				local dx, dz = cb.x - ca.x, cb.z - ca.z
				local dist = math.sqrt(dx * dx + dz * dz)
				local steps = math.max(math.floor(dist / Config.Style.SeaRouteDotSpacing), 1)
				for step = 1, steps - 1 do
					local t = step / steps
					local part = makePart("SeaRouteDot")
					part.Size = Vector3.new(dotSize, 0.3, dotSize)
					part.Position = Vector3.new(
						ca.x + dx * t,
						0.16,
						ca.z + dz * t
					)
					part.BrickColor = dotColor
					part.TopSurface = Enum.SurfaceType.Smooth
					part.Parent = dotsFolder
					table.insert(self.seaDotParts, part)
					maybeYield()
				end
			end
		end
	end

	-- Названия регионов (средний уровень детализации).
	for _, region in ipairs(MapData.Regions) do
		local centroid = map.regionCentroids[region.id]
		if centroid then
			local anchor = makePart("RegionLabelAnchor")
			anchor.Size = Vector3.new(0.5, 0.5, 0.5)
			anchor.Position = Vector3.new(centroid.x, 2.5, centroid.z)
			anchor.Transparency = 1
			anchor.TopSurface = Enum.SurfaceType.Smooth
			local gui = Instance.new("BillboardGui")
			gui.Name = "RegionLabel"
			gui.Size = UDim2.new(11, 0, 2.2, 0) -- размер в stud
			gui.MaxDistance = 12000
			gui.AlwaysOnTop = false
			gui.Adornee = anchor
			local label = Instance.new("TextLabel")
			label.Name = "Text"
			label.Size = UDim2.fromScale(1, 1)
			label.BackgroundTransparency = 1
			label.Font = Enum.Font.ArialBold
			label.TextScaled = true
			label.TextColor3 = Color3.fromRGB(30, 30, 30)
			label.TextStrokeTransparency = 0.35
			label.Text = region.name
			label.Parent = gui
			gui.Parent = anchor
			anchor.Parent = folder
			table.insert(self.labelGuis, gui)
			maybeYield()
		end
	end
	self.lodSignature = ""
	self:setLOD(6000, true)
	return folder
end

-- Покраска регионов в цвета стран (политическая карта, этап 2).
-- Регионы, которых нет в таблице, красятся нейтральным бежевым.
function MapRenderer:setRegionColors(colorByRegion: { [number]: Color3 })
	for regionId, parts in pairs(self.partsByRegion) do
		local color = colorByRegion[regionId] or self.baseColor
		self.regionColors[regionId] = color
		if self.selectedRegionId ~= regionId then
			for _, part in ipairs(parts) do
				part.Color = color
			end
		end
	end
end

-- Флаги столиц: древко, основание и полотнище цвета страны над центром региона.
function MapRenderer:setCapitals(capitals: { [number]: Color3 })
	local folder = self.capitalsFolder
	if not folder or not self.map then
		return
	end
	for _, child in ipairs(folder:GetChildren()) do
		child:Destroy()
	end
	for regionId, color in pairs(capitals) do
		local centroid = self.map.regionCentroids[regionId]
		if centroid then
			local pole = makePart("CapitalPole")
			pole.Size = Vector3.new(0.6, 14, 0.6)
			pole.Position = Vector3.new(centroid.x, 7, centroid.z)
			pole.BrickColor = BrickColor.new("Medium stone grey")
			pole.TopSurface = Enum.SurfaceType.Smooth
			pole.Parent = folder

			local base = makePart("CapitalBase")
			base.Size = Vector3.new(5, 1, 5)
			base.Position = Vector3.new(centroid.x, 0.5, centroid.z)
			base.Color = color
			base.TopSurface = Enum.SurfaceType.Studs
			base.Parent = folder

			local flag = makePart("CapitalFlag")
			flag.Size = Vector3.new(5.5, 2.8, 0.3)
			flag.Position = Vector3.new(centroid.x + 3, 12.2, centroid.z)
			flag.Color = color
			flag.TopSurface = Enum.SurfaceType.Smooth
			flag.Parent = folder
		end
	end
end

-- Перерисовка границ с учётом владельцев: между странами — толстые (этап 2).
-- Чтобы не пересобирать детали на каждое событие, сравниваем подпись владельцев.
function MapRenderer:refreshCountryBorders(ownerByRegion: { [number]: number })
	if not self.map or not self.bordersFolder then
		return
	end
	local parts: { string } = {}
	for regionId = 1, #self.map.regionCells do
		table.insert(parts, tostring(ownerByRegion[regionId] or 0))
	end
	local signature = table.concat(parts, ",")
	if signature == self.ownersSignature then
		return
	end
	self.ownersSignature = signature
	for _, child in ipairs(self.bordersFolder:GetChildren()) do
		child:Destroy()
	end
	local segments = MapGen.computeBorders(self.map.cells, ownerByRegion)
	fillBorders(self, self.bordersFolder, segments)
end

-- Подсветка выбранного региона высветлением его деталей (стиль 2006:
-- без полупрозрачности и свечения). Восстанавливается цвет страны региона.
function MapRenderer:setSelected(regionId: number?)
	if self.selectedRegionId then
		local previousId = self.selectedRegionId
		local previous = self.partsByRegion[previousId]
		if previous then
			local previousColor = self.regionColors[previousId] or self.baseColor
			for _, part in ipairs(previous) do
				part.Color = previousColor
			end
		end
	end
	self.selectedRegionId = regionId
	if regionId then
		local parts = self.partsByRegion[regionId]
		if parts then
			local base = self.regionColors[regionId] or self.baseColor
			local highlighted = base:Lerp(
				Color3.fromRGB(255, 255, 255),
				Config.Style.SelectedLighten
			)
			for _, part in ipairs(parts) do
				part.Color = highlighted
			end
		end
	end
end

-- Детализация по высоте камеры (раздел 5): названия включаются ближе,
-- а границы — намного раньше. Пороги специально подняты: при обычном
-- «Вся карта» границы уже видны, и не нужно сильно приближаться,
-- чтобы верх карты выглядел полностью отрисованным.
function MapRenderer:setLOD(height: number, force: boolean?)
	local labelsVisible = height < 4800
	local bordersVisible = height < 9200
	local signature = (if labelsVisible then "L" else "-") .. (if bordersVisible then "B" else "-")
	if not force and signature == self.lodSignature then
		return
	end
	self.lodSignature = signature
	self.labelsVisible = labelsVisible
	self.bordersVisible = bordersVisible
	for _, gui in ipairs(self.labelGuis) do
		gui.Enabled = labelsVisible
	end
	for _, part in ipairs(self.borderParts) do
		part.Transparency = if bordersVisible then 0 else 1
	end
end

return MapRenderer
