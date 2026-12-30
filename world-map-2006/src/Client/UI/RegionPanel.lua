-- Панель региона (раздел 20): название, владелец, местность, ресурсы,
-- население, снабжение, постройки и соседи; для своего региона во время
-- фазы приказов — кнопки строительства, дорог, найма войск и похода.
-- Все решения принимает сервер (разделы 3, 9, 10): кнопки лишь шлют
-- действия, недоступные варианты подсвечены тёмным и не кликабельны.

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Style = require("./Style")

local RegionPanel = {}
RegionPanel.__index = RegionPanel

export type BuildOption = {
	key: string,
	name: string,
	level: number,
	maxed: boolean,
	busy: boolean,
	price: number,
}

export type RoadOption = {
	neighborId: number,
	name: string,
	hasRoad: boolean,
	workTurns: number, -- 0 = не строится
}

export type AttackOption = {
	targetId: number,
	name: string,
	ownerName: string,
}

export type RecruitOption = {
	kind: string,
	name: string,
	priceText: string,
	turns: number,
	note: string, -- "" = доступно, иначе короткая причина
}

export type RegionInfo = {
	ownerName: string,
	isCapital: boolean,
	population: number,
	buildingsText: string,
	terrain: string,
	foodStat: number,
	metalStat: number,
	oilStat: number,
	neighborCount: number,
	supplyText: string,
	constructionText: string,
	queueText: string,
	armiesText: string,
	canControl: boolean, -- свой регион и фаза приказов
	canMove: boolean, -- есть свои войска для похода
	moveActive: boolean, -- сейчас выбирается цель похода
	moveButtonText: string,
	canAttack: boolean, -- есть свои войска для атаки/прогноза
	attackActive: boolean, -- сейчас выбирается цель атаки
	attackButtonText: string,
	forecastActive: boolean, -- сейчас выбирается цель прогноза
	forecastButtonText: string,
	attackOptions: { AttackOption },
	buildOptions: { BuildOption },
	roadOptions: { RoadOption },
	recruitOptions: { RecruitOption },
}

export type Callbacks = {
	onBuild: (buildingKey: string) -> (),
	onBuildRoad: (neighborId: number) -> (),
	onRecruit: (kind: string, count: number) -> (),
	onMoveToggle: () -> (),
	onAttackToggle: () -> (),
	onForecastToggle: () -> (),
	onQuickAttack: (targetId: number) -> (),
}

local GREY_DARK = BrickColor.new("Dark stone grey").Color
local YELLOW = BrickColor.new("Bright yellow").Color

function RegionPanel.new(playerGui: PlayerGui, onClose: () -> (), callbacks: Callbacks)
	local self = setmetatable({}, RegionPanel)
	self.callbacks = callbacks
	self.recruitCount = 1
	self.lastInfo = nil :: RegionInfo?
	local gui = playerGui:FindFirstChild("WorldMap2006Gui")
	assert(gui, "RegionPanel требует ScreenGui WorldMap2006Gui (создаётся TopBar)")
	local panel, content = Style.makeWindow(gui, "Регион", UDim2.new(0, 340, 0, 524), function()
		self:hide()
		onClose()
	end)
	panel.AnchorPoint = Vector2.new(0, 1)
	panel.Position = UDim2.new(0, 8, 1, -8)
	panel.Visible = false
	self.panel = panel

	self.nameLabel = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 24), true, 18)
	self.infoLabel = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 104), false, 13)
	self.infoLabel.Position = UDim2.new(0, 0, 0, 26)
	self.constructionLabel = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 18), true, 13)
	self.constructionLabel.Position = UDim2.new(0, 0, 0, 132)
	self.queueLabel = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 18), false, 13)
	self.queueLabel.Position = UDim2.new(0, 0, 0, 150)
	self.armiesLabel = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 50), false, 13)
	self.armiesLabel.Position = UDim2.new(0, 0, 0, 170)

	self.moveButton = Style.makeButton(content, "В поход", UDim2.new(1, 0, 0, 32), function()
		callbacks.onMoveToggle()
	end)
	self.moveButton.Position = UDim2.new(0, 0, 0, 224)
	self.moveButton.Visible = false

	self.attackButton = Style.makeButton(content, "Атаковать цель…", UDim2.new(1, 0, 0, 32), function()
		callbacks.onAttackToggle()
	end)
	self.attackButton.Position = UDim2.new(0, 0, 0, 260)
	self.attackButton.Visible = false

	self.forecastButton = Style.makeButton(content, "Прогноз боя…", UDim2.new(1, 0, 0, 28), function()
		callbacks.onForecastToggle()
	end)
	self.forecastButton.Position = UDim2.new(0, 0, 0, 296)
	self.forecastButton.Visible = false

	local scroll = Instance.new("ScrollingFrame")
	scroll.Name = "ActionsScroll"
	scroll.Size = UDim2.new(1, 0, 1, -340)
	scroll.Position = UDim2.new(0, 0, 0, 332)
	scroll.BackgroundTransparency = 1
	scroll.BorderSizePixel = 0
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
	scroll.CanvasSize = UDim2.new(0, 0, 0, 0)
	scroll.ScrollBarThickness = 10
	scroll.Parent = content

	local holder = Instance.new("Frame")
	holder.Name = "Actions"
	holder.Size = UDim2.new(1, -14, 0, 0)
	holder.AutomaticSize = Enum.AutomaticSize.Y
	holder.BackgroundTransparency = 1
	holder.Parent = scroll
	local layout = Instance.new("UIListLayout")
	layout.FillDirection = Enum.FillDirection.Vertical
	layout.Padding = UDim.new(0, 4)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = holder
	self.holder = holder

	self.currentRegionId = nil :: number?
	return self
end

local function sectionTitle(holder: Frame, text: string): TextLabel
	local label = Style.makeLabel(holder, text, UDim2.new(1, 0, 0, 20), true, 13)
	label.LayoutOrder = #holder:GetChildren()
	return label
end

local function actionButton(holder: Frame, text: string, width: number, enabled: boolean, onClick: () -> ()): TextButton
	local button = Style.makeButton(holder, text, UDim2.new(0, width, 0, 26), function()
		if enabled then
			onClick()
		end
	end)
	button.TextSize = 13
	button.LayoutOrder = #holder:GetChildren()
	if not enabled then
		button.BackgroundColor3 = GREY_DARK
	end
	return button
end

function RegionPanel:rebuildActions(info: RegionInfo)
	local holder = self.holder
	for _, child in ipairs(holder:GetChildren()) do
		if child:IsA("GuiObject") then
			child:Destroy()
		end
	end
	if not info.canControl then
		local hint = Style.makeLabel(
			holder,
			"Приказы — только в своём регионе во время фазы приказов.",
			UDim2.new(1, 0, 0, 36),
			false,
			13
		)
		hint.LayoutOrder = 0
		return
	end

	-- Быстрая атака: один клик по кнопке сразу приказывает атаку соседнего
	-- региона. Сервер всё равно перепроверит путь, союз и войска.
	if info.attackOptions and #info.attackOptions > 0 then
		sectionTitle(holder, "Быстрая атака:")
		for _, option in ipairs(info.attackOptions) do
			local targetId = option.targetId
			actionButton(holder, "Атака → " .. option.name .. " (" .. option.ownerName .. ")", 314, true, function()
				self.callbacks.onQuickAttack(targetId)
			end)
		end
	end

	-- Строительство (раздел 9): сетка 2 колонки по 5 построек.
	sectionTitle(holder, "Строительство:")
	local rowFrames: { Frame } = {}
	local row: Frame? = nil
	for i, option in ipairs(info.buildOptions) do
		if (i - 1) % 2 == 0 then
			local newRow = Instance.new("Frame")
			newRow.Name = "BuildRow"
			newRow.Size = UDim2.new(1, 0, 0, 26)
			newRow.BackgroundTransparency = 1
			newRow.LayoutOrder = #rowFrames + 1
			table.insert(rowFrames, newRow)
			local rowLayout = Instance.new("UIListLayout")
			rowLayout.FillDirection = Enum.FillDirection.Horizontal
			rowLayout.Padding = UDim.new(0, 4)
			rowLayout.SortOrder = Enum.SortOrder.LayoutOrder
			rowLayout.Parent = newRow
			newRow.Parent = holder
			row = newRow
		end
		local enabled = not option.maxed and not option.busy
		local text = option.name
		if option.maxed then
			text = option.name .. " ур.3"
		elseif option.busy then
			text = option.name .. " — занято"
		else
			text = option.name .. " " .. tostring(option.price) .. "$"
		end
		local key = option.key
		local button = actionButton(row :: Frame, text, 152, enabled, function()
			self.callbacks.onBuild(key)
		end)
		button.LayoutOrder = (i - 1) % 2
	end

	-- Дороги к своим соседям (разделы 9, 12).
	if #info.roadOptions > 0 then
		sectionTitle(holder, "Дороги:")
		for _, option in ipairs(info.roadOptions) do
			local text: string
			local enabled = true
			if option.hasRoad then
				text = "→ " .. option.name .. " — дорога есть"
				enabled = false
			elseif option.workTurns > 0 then
				text = "→ " .. option.name .. " — строится (" .. tostring(option.workTurns) .. " х.)"
				enabled = false
			else
				local price = Config.Buildings.RoadPrice
				text = "→ " .. option.name .. " — " .. tostring(price.money) .. "$ + "
					.. tostring(price.metal) .. " мет. (" .. tostring(Config.Buildings.RoadTurns) .. " х.)"
			end
			local neighborId = option.neighborId
			actionButton(holder, text, 314, enabled, function()
				self.callbacks.onBuildRoad(neighborId)
			end)
		end
	end

	-- Найм войск (раздел 10): сначала число отрядов, потом вид войск.
	sectionTitle(holder, "Найм войск:")
	local toggleRow = Instance.new("Frame")
	toggleRow.Name = "CountRow"
	toggleRow.Size = UDim2.new(1, 0, 0, 26)
	toggleRow.BackgroundTransparency = 1
	toggleRow.LayoutOrder = 900
	local toggleLayout = Instance.new("UIListLayout")
	toggleLayout.FillDirection = Enum.FillDirection.Horizontal
	toggleLayout.Padding = UDim.new(0, 4)
	toggleLayout.SortOrder = Enum.SortOrder.LayoutOrder
	toggleLayout.Parent = toggleRow
	toggleRow.Parent = holder
	for idx, countOption in ipairs({ 1, 5, 10 }) do
		local countValue = countOption
		local button = actionButton(toggleRow, "×" .. tostring(countValue), 100, true, function()
			self.recruitCount = countValue
			if self.lastInfo then
				self:rebuildActions(self.lastInfo)
			end
		end)
		button.LayoutOrder = idx
		if self.recruitCount == countValue then
			button.BackgroundColor3 = YELLOW
		end
	end
	for _, option in ipairs(info.recruitOptions) do
		local kind = option.kind
		local text = option.name .. " — " .. option.priceText .. " (" .. tostring(option.turns) .. " х.)"
		if option.note ~= "" then
			text ..= " · " .. option.note
		end
		actionButton(holder, text, 314, option.note == "", function()
			self.callbacks.onRecruit(kind, self.recruitCount)
		end)
	end
	local note = Style.makeLabel(
		holder,
		"Цена — за 1 отряд. Сервер проверит ресурсы и постройки.",
		UDim2.new(1, 0, 0, 32),
		false,
		12
	)
	note.LayoutOrder = 2000

	-- Порядок элементов — по фактическому порядку создания: заголовки
	-- секций, сетка строительства, дороги и найм идут сверху вниз.
	local order = 0
	for _, child in ipairs(holder:GetChildren()) do
		if child:IsA("GuiObject") then
			order += 1
			child.LayoutOrder = order
		end
	end
	for _, rowFrame in ipairs(rowFrames) do
		local innerOrder = 0
		for _, child in ipairs(rowFrame:GetChildren()) do
			if child:IsA("GuiObject") then
				innerOrder += 1
				child.LayoutOrder = innerOrder
			end
		end
	end
end

function RegionPanel:show(regionId: number, regionName: string, info: RegionInfo)
	self.currentRegionId = regionId
	self.lastInfo = info
	self.nameLabel.Text = regionName .. (if info.isCapital then "  [столица]" else "")
	self.infoLabel.Text = string.format(
		"Владелец: %s\nМестность: %s\nЕда: %d · Металл: %d · Нефть: %d\nНаселение: %s тыс. · Соседей: %d\n%s",
		info.ownerName,
		info.terrain,
		info.foodStat,
		info.metalStat,
		info.oilStat,
		FormatInt(info.population / 1000),
		info.neighborCount,
		info.supplyText
	)
	self.constructionLabel.Text = info.constructionText
	self.queueLabel.Text = info.queueText
	self.armiesLabel.Text = info.armiesText
	self.moveButton.Visible = info.canMove
	self.moveButton.Text = info.moveButtonText
	self.moveButton.BackgroundColor3 = if info.moveActive then YELLOW else BrickColor.new("Medium stone grey").Color
	self.attackButton.Visible = info.canAttack
	self.attackButton.Text = info.attackButtonText
	self.attackButton.BackgroundColor3 = if info.attackActive then YELLOW else BrickColor.new("Medium stone grey").Color
	self.forecastButton.Visible = info.canAttack
	self.forecastButton.Text = info.forecastButtonText
	self.forecastButton.BackgroundColor3 = if info.forecastActive then YELLOW else BrickColor.new("Medium stone grey").Color
	self:rebuildActions(info)
	self.panel.Visible = true
end

function FormatInt(value: number): string
	local rounded = math.floor(value + 0.5)
	local sign = ""
	if rounded < 0 then
		sign = "-"
		rounded = -rounded
	end
	local digits = tostring(rounded)
	local parts: { string } = {}
	while #digits > 3 do
		table.insert(parts, 1, string.sub(digits, -3))
		digits = string.sub(digits, 1, #digits - 3)
	end
	table.insert(parts, 1, digits)
	return sign .. table.concat(parts, " ")
end

function RegionPanel:hide()
	self.panel.Visible = false
	self.currentRegionId = nil
	self.lastInfo = nil
end

function RegionPanel:isVisible(): boolean
	return self.panel.Visible
end

-- Справочник для подписи местности по коду из состояния (с шаблоном столицы).
function RegionPanel.terrainName(code: string): string
	return Config.TerrainNames[code] or code
end

return RegionPanel
