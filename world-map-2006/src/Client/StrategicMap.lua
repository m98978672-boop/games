--!strict
-- Стратегическая карта (2D-оверлей на весь экран).
--
-- Зачем: на низкой графике Roblox не рисует далёкие Part'ы — при
-- сильном отдалении 3D-карта «исчезала», оставались одни таблички.
-- Элементы GUI дистантному отсечению не подвержены и рисуются
-- всегда. Поэтому при большой высоте камеры (или по кнопке «Вид»)
-- поверх экрана рисуется плоская карта мира из тех же самых
-- прямоугольников регионов: цвета стран (свои светлее), столицы,
-- точки армий и кресты боёв. Клик по ней — тот же выбор региона
-- и приказы, что и клик по 3D-карте. Пока оверлей виден, папка
-- 3D-карты скрывается (MapRenderer:setVisible) — на слабых
-- машинах это ещё и разгружает рендер именно тогда, когда 3D
-- всё равно не видно.

local Players = game:GetService("Players")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Style = require("./UI/Style")

-- Выше этой высоты камеры 2D-карта включается сама (если не выключена кнопкой).
local AUTO_HEIGHT = 3000
local BATTLE_LIFETIME = 5 -- секунд живёт крест боя, как в 3D BattleFx
local MAP_ASPECT = Config.Map.WidthStuds / Config.Map.HeightStuds

local HALF_W = Config.Map.WidthStuds / 2
local HALF_H = Config.Map.HeightStuds / 2

local OCEAN_COLOR = BrickColor.new(Config.Style.OceanBrickColor).Color
local NEUTRAL_COLOR = BrickColor.new(Config.Style.NeutralLandBrickColor).Color
local WHITE = BrickColor.new("White").Color
local BLACK = BrickColor.new("Black").Color
local RED = BrickColor.new("Really red").Color
local YELLOW = BrickColor.new("Bright yellow").Color

local StrategicMap = {}
StrategicMap.__index = StrategicMap

export type ArmyDot = { x: number, z: number, color: Color3 }

-- Мировые координаты -> нормированные координаты карты (север -Z сверху,
-- как у нашей камеры строго вниз: поворот Angles(-90°, 0, 0)).
local function worldToUv(x: number, z: number): (number, number)
	return (x + HALF_W) / Config.Map.WidthStuds, (z + HALF_H) / Config.Map.HeightStuds
end

local function makeLayer(name: string, parent: GuiObject): Frame
	local layer = Instance.new("Frame")
	layer.Name = name
	layer.Size = UDim2.fromScale(1, 1)
	layer.BackgroundTransparency = 1
	layer.BorderSizePixel = 0
	layer.Parent = parent
	return layer
end

local function makeStroke(parent: GuiObject, color: Color3, thickness: number)
	local stroke = Instance.new("UIStroke")
	stroke.Color = color
	stroke.Thickness = thickness
	stroke.Parent = parent
end

function StrategicMap.new(map: any, onPick: (regionId: number) -> ())
	local self = setmetatable({}, StrategicMap)
	self.map = map
	self.onPick = onPick
	self.mode = "auto" -- "auto" | "on" | "off" (кнопка «Вид»)
	self.visible = false
	self.regionCount = #map.regionCentroids
	self.ownersSignature = ""
	self.capitalsSignature = ""
	self.rectsByRegion = {} -- [regionId] = {Frame}
	self.capitalMarkers = {} -- {Frame} (всеmarker'ы одним списком — перестройка целиком)
	self.battles = {} -- [regionId] = {root, expires}
	self.dots = {} -- пул точек армий {Frame}

	local playerGui = Players.LocalPlayer:WaitForChild("PlayerGui")

	-- Экранный слой оверлея (поверх игрового интерфейса: у оверлея свой
	-- слой подсказок, а кнопка «Вид» живёт ещё выше и доступна всегда).
	local gui = Instance.new("ScreenGui")
	gui.Name = "StrategicMapGui"
	gui.DisplayOrder = 3
	gui.Parent = playerGui

	local root = Instance.new("Frame")
	root.Name = "StrategicRoot"
	root.Size = UDim2.fromScale(1, 1)
	root.BackgroundColor3 = OCEAN_COLOR:Lerp(BLACK, 0.3)
	root.BorderSizePixel = 0
	root.Visible = false
	root.Parent = gui
	self.root = root

	-- Контейнер карты: строго 2:1 по центру экрана (letterbox по краям).
	local container = Instance.new("Frame")
	container.Name = "MapContainer"
	container.AnchorPoint = Vector2.new(0.5, 0.5)
	container.Position = UDim2.fromScale(0.5, 0.5)
	container.BackgroundColor3 = OCEAN_COLOR
	container.BorderSizePixel = 0
	container.ClipsDescendants = true
	container.Parent = root
	makeStroke(container, BLACK, 2)
	self.container = container

	local function layout()
		local size = root.AbsoluteSize
		if size.X <= 0 or size.Y <= 0 then
			return
		end
		local w = math.min(size.X, size.Y * MAP_ASPECT)
		local h = w / MAP_ASPECT
		container.Size = UDim2.fromOffset(math.floor(w), math.floor(h))
	end
	root:GetPropertyChangedSignal("AbsoluteSize"):Connect(layout)
	task.defer(layout)

	-- Суша: те же прямоугольники, что строит 3D-карта (map.rects в клетках).
	-- Крошечный допуск размеров прячет швы округления между соседними деталями.
	local cols: number = map.cols
	local rows: number = map.rows
	local EPS = 0.0004
	for _, rect in ipairs(map.rects or {}) do
		local frame = Instance.new("Frame")
		frame.Name = "LandRect"
		frame.Position = UDim2.fromScale(rect.col / cols - EPS, rect.row / rows - EPS)
		frame.Size = UDim2.fromScale(rect.width / cols + EPS * 2, rect.height / rows + EPS * 2)
		frame.BackgroundColor3 = NEUTRAL_COLOR
		frame.BorderSizePixel = 0
		frame.Parent = container
		local list = self.rectsByRegion[rect.regionId]
		if not list then
			list = {}
			self.rectsByRegion[rect.regionId] = list
		end
		table.insert(list, frame)
	end

	-- Слои поверх суши (порядок создания = порядок на экране).
	self.capitalsLayer = makeLayer("CapitalsLayer", container)
	self.battlesLayer = makeLayer("BattlesLayer", container)
	self.dotsLayer = makeLayer("DotsLayer", container)

	-- Ловец кликов сверху карты: прозрачная активная рамка на весь контейнер.
	local catcher = Instance.new("Frame")
	catcher.Name = "ClickCatcher"
	catcher.Size = UDim2.fromScale(1, 1)
	catcher.BackgroundTransparency = 1
	catcher.BorderSizePixel = 0
	catcher.Active = true
	catcher.Parent = container
	catcher.InputBegan:Connect(function(input: InputObject)
		if input.UserInputType ~= Enum.UserInputType.MouseButton1
			and input.UserInputType ~= Enum.UserInputType.Touch then
			return
		end
		local cpos = container.AbsolutePosition
		local csize = container.AbsoluteSize
		if csize.X <= 0 or csize.Y <= 0 then
			return
		end
		local u = (input.Position.X - cpos.X) / csize.X
		local v = (input.Position.Y - cpos.Y) / csize.Y
		if u < 0 or u > 1 or v < 0 or v > 1 then
			return
		end
		local col = math.clamp(math.floor(u * cols), 0, cols - 1)
		local row = math.clamp(math.floor(v * rows), 0, rows - 1)
		local regionId: number = map.cells[row * cols + col + 1] or 0
		if regionId ~= 0 then
			self.onPick(regionId)
		end
	end)

	-- Подсказка внизу оверлея (игровая подсказка сверху перекрыта оверлеем).
	local hint = Instance.new("TextLabel")
	hint.Name = "Hint"
	hint.AnchorPoint = Vector2.new(0.5, 1)
	hint.Position = UDim2.new(0.5, 0, 1, -6)
	hint.Size = UDim2.new(1, -12, 0, 22)
	hint.BackgroundColor3 = BLACK
	hint.BackgroundTransparency = 0.35
	hint.BorderSizePixel = 0
	hint.Font = Enum.Font.ArialBold
	hint.TextSize = 14
	hint.TextColor3 = WHITE
	hint.Text = "Стратегическая карта: клик по региону — выбрать регион / отдать приказ. Колесо мыши — вернуться к 3D-виду, кнопка справа внизу — переключить вид."
	hint.Parent = root

	-- Кнопка «Вид» в отдельном ScreenGui выше оверлея: доступна всегда.
	local buttonGui = Instance.new("ScreenGui")
	buttonGui.Name = "StrategicToggleGui"
	buttonGui.DisplayOrder = 4
	buttonGui.Parent = playerGui
	local holder = Instance.new("Frame")
	holder.Name = "ToggleHolder"
	holder.AnchorPoint = Vector2.new(1, 1)
	holder.Position = UDim2.new(1, -10, 1, -10)
	holder.Size = UDim2.fromOffset(96, 30)
	holder.BackgroundTransparency = 1
	holder.BorderSizePixel = 0
	holder.Parent = buttonGui
	local toggle = Style.makeButton(holder, "Вид: 2D", UDim2.fromScale(1, 1), function()
		self.mode = if self.visible then "off" else "on"
		self:setVisible(self.mode == "on")
	end)
	self.toggleButton = toggle

	return self
end

function StrategicMap:setVisible(visible: boolean)
	if self.visible == visible then
		return
	end
	self.visible = visible
	self.root.Visible = visible
	if self.toggleButton then
		self.toggleButton.Text = if visible then "Вид: 3D" else "Вид: 2D"
	end
end

function StrategicMap:isVisible(): boolean
	return self.visible
end

-- Цвета регионов: те же данные, что у 3D-карты (Main считает один раз).
-- Своя страна подсвечивается так же, как в 3D (Lerp к белому 22%).
function StrategicMap:setRegionColors(
	colorByRegion: { [number]: Color3 },
	ownerByRegion: { [number]: number },
	myCountryId: number
)
	local parts: { string } = {}
	for regionId = 1, self.regionCount do
		table.insert(parts, tostring(ownerByRegion[regionId] or 0))
	end
	local signature = table.concat(parts, ",") .. "|" .. tostring(myCountryId)
	if signature == self.ownersSignature then
		return
	end
	self.ownersSignature = signature
	for regionId, frames in pairs(self.rectsByRegion) do
		local owner = ownerByRegion[regionId] or 0
		local color = colorByRegion[regionId]
		if color == nil then
			color = NEUTRAL_COLOR
		elseif owner ~= 0 and owner == myCountryId then
			color = color:Lerp(WHITE, 0.22)
		end
		for _, frame in ipairs(frames) do
			frame.BackgroundColor3 = color
		end
	end
end

-- Столицы: маленькие квадраты в центрах регионов, цвет — цвет страны.
function StrategicMap:setCapitals(capitals: { [number]: Color3 })
	local keys: { number } = {}
	for regionId in pairs(capitals) do
		table.insert(keys, regionId)
	end
	table.sort(keys)
	local signature = table.concat(keys, ",")
	if signature == self.capitalsSignature then
		return
	end
	self.capitalsSignature = signature
	for _, marker in ipairs(self.capitalMarkers) do
		marker:Destroy()
	end
	self.capitalMarkers = {}
	for _, regionId in ipairs(keys) do
		local centroid = self.map.regionCentroids[regionId]
		if centroid then
			local u, v = worldToUv(centroid.x, centroid.z)
			local marker = Instance.new("Frame")
			marker.Name = "Capital"
			marker.AnchorPoint = Vector2.new(0.5, 0.5)
			marker.Position = UDim2.fromScale(u, v)
			marker.Size = UDim2.fromScale(0.011, 0.022)
			marker.BackgroundColor3 = capitals[regionId]
			marker.BorderSizePixel = 0
			marker.Parent = self.capitalsLayer
			makeStroke(marker, BLACK, 1.5)
			table.insert(self.capitalMarkers, marker)
		end
	end
end

local function destroyBattle(self: any, regionId: number)
	local battle = self.battles[regionId]
	if battle then
		battle.root:Destroy()
		self.battles[regionId] = nil
	end
end

-- Крест боя (как 3D BattleFx): чёрная подложка, красные плашки,
-- ядро жёлтое при захвате, красное — если атака отбита.
function StrategicMap:showBattle(regionId: number, captured: boolean)
	local centroid = self.map.regionCentroids[regionId]
	if not centroid then
		return
	end
	destroyBattle(self, regionId)
	local u, v = worldToUv(centroid.x, centroid.z)
	local root = Instance.new("Frame")
	root.Name = "BattleMarker"
	root.AnchorPoint = Vector2.new(0.5, 0.5)
	root.Position = UDim2.fromScale(u, v)
	root.Size = UDim2.fromScale(0.032, 0.064)
	root.BackgroundTransparency = 1
	root.BorderSizePixel = 0
	root.Parent = self.battlesLayer
	local function bar(size: UDim2, rotation: number, color: Color3)
		local frame = Instance.new("Frame")
		frame.Name = "BattleBar"
		frame.AnchorPoint = Vector2.new(0.5, 0.5)
		frame.Position = UDim2.fromScale(0.5, 0.5)
		frame.Size = size
		frame.Rotation = rotation
		frame.BackgroundColor3 = color
		frame.BorderSizePixel = 0
		frame.Parent = root
	end
	bar(UDim2.fromScale(1, 0.24), 45, BLACK)
	bar(UDim2.fromScale(1, 0.24), -45, BLACK)
	bar(UDim2.fromScale(0.86, 0.17), 45, RED)
	bar(UDim2.fromScale(0.86, 0.17), -45, RED)
	local core = Instance.new("Frame")
	core.Name = "BattleCore"
	core.AnchorPoint = Vector2.new(0.5, 0.5)
	core.Position = UDim2.fromScale(0.5, 0.5)
	core.Size = UDim2.fromScale(0.34, 0.34)
	core.BackgroundColor3 = if captured then YELLOW else RED
	core.BorderSizePixel = 0
	core.Parent = root
	makeStroke(core, BLACK, 1.5)
	self.battles[regionId] = { root = root, expires = os.clock() + BATTLE_LIFETIME }
end

-- Покадальное обновление: видимость по высоте/режиму, пульс крестов боёв,
-- точки армий по интерполированным позициям UnitRenderer.
function StrategicMap:update(dt: number, height: number, positions: { ArmyDot }, autoAllowed: boolean)
	local shouldShow = false
	if self.mode == "on" then
		shouldShow = true
	elseif self.mode == "off" then
		shouldShow = false
	elseif autoAllowed then
		shouldShow = height >= AUTO_HEIGHT
	end
	self:setVisible(shouldShow)
	if not self.visible then
		return
	end

	local now = os.clock()
	local pulse = 1 + 0.18 * math.sin(now * 9)
	local expired: { number } = {}
	for regionId, battle in pairs(self.battles) do
		if battle.expires <= now then
			table.insert(expired, regionId)
		else
			battle.root.Size = UDim2.fromScale(0.032 * pulse, 0.064 * pulse)
		end
	end
	for _, regionId in ipairs(expired) do
		destroyBattle(self, regionId)
	end

	-- Точки армий: пул рамок, размер добивается по числу армий.
	while #self.dots < #positions do
		local dot = Instance.new("Frame")
		dot.Name = "ArmyDot"
		dot.AnchorPoint = Vector2.new(0.5, 0.5)
		dot.Size = UDim2.fromScale(0.007, 0.014)
		dot.BackgroundColor3 = WHITE
		dot.BorderSizePixel = 0
		dot.Visible = false
		dot.Parent = self.dotsLayer
		makeStroke(dot, BLACK, 1)
		table.insert(self.dots, dot)
	end
	for i, dot in ipairs(self.dots) do
		local pos = positions[i]
		if pos then
			local u, v = worldToUv(pos.x, pos.z)
			dot.Position = UDim2.fromScale(u, v)
			if dot.BackgroundColor3 ~= pos.color then
				dot.BackgroundColor3 = pos.color
			end
			dot.Visible = true
		else
			dot.Visible = false
		end
	end
end

return StrategicMap
