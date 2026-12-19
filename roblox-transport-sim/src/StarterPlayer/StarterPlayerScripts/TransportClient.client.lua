--!nonstrict
-- Responsive Russian-language UI for Motor Works.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ProximityPromptService = game:GetService("ProximityPromptService")
local UserInputService = game:GetService("UserInputService")
local TweenService = game:GetService("TweenService")

local player = Players.LocalPlayer
local Catalog = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("VehicleCatalog"))
local remotes = ReplicatedStorage:WaitForChild("MotorWorksRemotes")
local actionRequest = remotes:WaitForChild("ActionRequest")
local stateUpdate = remotes:WaitForChild("StateUpdate")

local palette = {
	background = Color3.fromRGB(12, 19, 27),
	panel = Color3.fromRGB(19, 29, 39),
	panelLight = Color3.fromRGB(27, 40, 51),
	panelHover = Color3.fromRGB(36, 53, 65),
	text = Color3.fromRGB(241, 246, 247),
	muted = Color3.fromRGB(158, 179, 187),
	accent = Color3.fromRGB(64, 215, 196),	accentDark = Color3.fromRGB(24, 124, 119),
	blue = Color3.fromRGB(104, 170, 247),
	gold = Color3.fromRGB(246, 184, 87),
	red = Color3.fromRGB(245, 104, 99),
	green = Color3.fromRGB(93, 218, 155),
	stroke = Color3.fromRGB(57, 78, 89),
}

local function create(className, properties, parent)
	local object = Instance.new(className)
	for key, value in pairs(properties or {}) do
		object[key] = value
	end
	object.Parent = parent
	return object
end

local function addCorner(object, radius)
	return create("UICorner", { CornerRadius = UDim.new(0, radius or 12) }, object)
end

local function addStroke(object, color, thickness, transparency)
	return create("UIStroke", {
		Color = color or palette.stroke,
		Thickness = thickness or 1,
		Transparency = transparency or 0,
	}, object)
end

local function formatMoney(value)
	local text = tostring(math.floor(tonumber(value) or 0))
	local result = ""
	for index = 1, #text do
		if index > 1 and ((#text - index + 1) % 3 == 0) then
			result = result .. " "
		end
		result = result .. string.sub(text, index, index)
	end
	return result
end

local function makeText(parent, text, size, color, font, properties)
	local values = {
		BackgroundTransparency = 1,
		Font = font or Enum.Font.GothamMedium,
		Text = text or "",
		TextColor3 = color or palette.text,
		TextSize = size or 16,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextYAlignment = Enum.TextYAlignment.Center,
	}
	for key, value in pairs(properties or {}) do
		values[key] = value
	end
	return create("TextLabel", values, parent)
end

local function makeActionButton(parent, title, callback, color)
	local button = create("TextButton", {
		AutoButtonColor = true,
		BackgroundColor3 = color or palette.accentDark,
		BorderSizePixel = 0,
		Font = Enum.Font.GothamBold,
		Text = title,
		TextColor3 = palette.text,
		TextSize = 15,
		TextWrapped = true,
		Active = true,
	}, parent)
	addCorner(button, 12)
	addStroke(button, color or palette.accent, 1, 0.35)
	if callback then
		button.Activated:Connect(callback)
	end
	return button
end

local screenGui = create("ScreenGui", {
	Name = "MotorWorksInterface",
	ResetOnSpawn = false,
	IgnoreGuiInset = true,
	DisplayOrder = 20,
	ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
}, player:WaitForChild("PlayerGui"))

local state = nil
local selection = {
	body = "city",
	engine = "balanced",
	chassis = "balanced",
	tires = "mixed",
}
local activeTab = "design"
local hasShownIntro = false
local jobTimerLabel = nil
local toastToken = 0

local hud = create("Frame", {
	Name = "StatusHud",
	Position = UDim2.fromOffset(16, 16),
	Size = UDim2.fromOffset(255, 80),
	BackgroundColor3 = palette.background,
	BackgroundTransparency = 0.08,
	BorderSizePixel = 0,
}, screenGui)
addCorner(hud, 16)
addStroke(hud, palette.stroke, 1.3, 0.1)

local logoMark = create("Frame", {
	Position = UDim2.fromOffset(12, 13),
	Size = UDim2.fromOffset(38, 38),
	BackgroundColor3 = palette.accent,
	BorderSizePixel = 0,
}, hud)
addCorner(logoMark, 12)
makeText(logoMark, "M", 23, palette.background, Enum.Font.GothamBlack, {
	Size = UDim2.fromScale(1, 1),
	TextXAlignment = Enum.TextXAlignment.Center,
})
makeText(hud, "МОТОРНЫЙ ЦЕХ", 12, palette.muted, Enum.Font.GothamBold, {
	Position = UDim2.fromOffset(61, 9),
	Size = UDim2.new(1, -70, 0, 18),
})
local cashHud = makeText(hud, "Загрузка...", 20, palette.text, Enum.Font.GothamBold, {
	Position = UDim2.fromOffset(61, 27),
	Size = UDim2.new(1, -70, 0, 30),
})

local openButton = makeActionButton(screenGui, "ЦЕХ  ·  B", nil, palette.accentDark)
openButton.Name = "OpenWorkshop"
openButton.AnchorPoint = Vector2.new(1, 0)
openButton.Position = UDim2.new(1, -16, 0, 16)
openButton.Size = UDim2.fromOffset(145, 46)

local marketChip = create("Frame", {
	Name = "MarketChip",
	AnchorPoint = Vector2.new(1, 0),
	Position = UDim2.new(1, -16, 0, 72),
	Size = UDim2.fromOffset(230, 48),
	BackgroundColor3 = palette.background,
	BackgroundTransparency = 0.12,
	BorderSizePixel = 0,
}, screenGui)
addCorner(marketChip, 12)
addStroke(marketChip, palette.gold, 1, 0.45)
local marketChipTitle = makeText(marketChip, "Спрос: определяется...", 12, palette.gold, Enum.Font.GothamBold, {
	Position = UDim2.fromOffset(11, 5),
	Size = UDim2.new(1, -20, 0, 18),
})
local marketChipSub = makeText(marketChip, "Открой бюро оценки", 11, palette.muted, Enum.Font.Gotham, {
	Position = UDim2.fromOffset(11, 23),
	Size = UDim2.new(1, -20, 0, 18),
})

local openHint = makeText(screenGui, "E у терминала  ·  B — открыть цех", 13, palette.muted, Enum.Font.GothamMedium, {
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -14),
	Size = UDim2.fromOffset(330, 26),
	TextXAlignment = Enum.TextXAlignment.Center,
})

local overlay = create("Frame", {
	Name = "Overlay",
	Size = UDim2.fromScale(1, 1),
	BackgroundColor3 = Color3.fromRGB(4, 8, 13),
	BackgroundTransparency = 0.35,
	BorderSizePixel = 0,
	Visible = false,
}, screenGui)

local panel = create("Frame", {
	Name = "WorkshopPanel",
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.52),
	Size = UDim2.new(0.94, 0, 0.86, 0),
	BackgroundColor3 = palette.panel,
	BorderSizePixel = 0,
	Visible = false,
}, screenGui)
addCorner(panel, 20)
addStroke(panel, palette.stroke, 1.5, 0.05)
create("UISizeConstraint", {
	MinSize = Vector2.new(320, 390),
	MaxSize = Vector2.new(1040, 760),
}, panel)

local header = create("Frame", {
	Name = "Header",
	Position = UDim2.fromOffset(18, 14),
	Size = UDim2.new(1, -36, 0, 58),
	BackgroundTransparency = 1,
}, panel)
makeText(header, "МОТОРНЫЙ ЦЕХ", 21, palette.text, Enum.Font.GothamBlack, {
	Position = UDim2.fromOffset(2, 0),
	Size = UDim2.new(1, -70, 0, 29),
})
makeText(header, "Проектируй транспорт. Доверь сборку конвейеру.", 12, palette.muted, Enum.Font.Gotham, {
	Position = UDim2.fromOffset(3, 30),
	Size = UDim2.new(1, -70, 0, 21),
})
local closeButton = makeActionButton(header, "×", nil, palette.panelLight)
closeButton.Position = UDim2.new(1, -42, 0, 4)
closeButton.Size = UDim2.fromOffset(40, 40)
closeButton.TextSize = 25

local nav = create("Frame", {
	Name = "Navigation",
	Position = UDim2.fromOffset(18, 80),
	Size = UDim2.new(1, -36, 0, 42),
	BackgroundTransparency = 1,
}, panel)
local navLayout = create("UIListLayout", {
	FillDirection = Enum.FillDirection.Horizontal,
	HorizontalAlignment = Enum.HorizontalAlignment.Left,
	VerticalAlignment = Enum.VerticalAlignment.Center,
	Padding = UDim.new(0, 8),
}, nav)

local pageScroll = create("ScrollingFrame", {
	Name = "PageScroll",
	Position = UDim2.fromOffset(18, 132),
	Size = UDim2.new(1, -36, 1, -166),
	BackgroundTransparency = 1,
	BorderSizePixel = 0,
	CanvasSize = UDim2.new(0, 0, 0, 0),
	AutomaticCanvasSize = Enum.AutomaticSize.Y,
	ScrollBarThickness = 5,
	ScrollBarImageColor3 = palette.accent,
	ScrollingDirection = Enum.ScrollingDirection.Y,
}, panel)
create("UIPadding", {
	PaddingLeft = UDim.new(0, 2),
	PaddingRight = UDim.new(0, 7),
	PaddingTop = UDim.new(0, 4),
	PaddingBottom = UDim.new(0, 18),
}, pageScroll)
local pageLayout = create("UIListLayout", {
	FillDirection = Enum.FillDirection.Vertical,
	HorizontalAlignment = Enum.HorizontalAlignment.Left,
	SortOrder = Enum.SortOrder.LayoutOrder,
	Padding = UDim.new(0, 11),
}, pageScroll)

local footer = makeText(panel, "Автоматическая сборка  ·  испытательный полигон  ·  оценка рынка", 10, palette.muted, Enum.Font.Gotham, {
	Position = UDim2.new(0, 22, 1, -26),
	Size = UDim2.new(1, -44, 0, 18),
	TextXAlignment = Enum.TextXAlignment.Center,
})

local toast = create("Frame", {
	Name = "Toast",
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -54),
	Size = UDim2.new(0.84, 0, 0, 54),
	BackgroundColor3 = Color3.fromRGB(14, 27, 36),
	BorderSizePixel = 0,
	Visible = false,
	ZIndex = 40,
}, screenGui)
addCorner(toast, 14)
addStroke(toast, palette.accent, 1.2, 0.2)
local toastText = makeText(toast, "", 14, palette.text, Enum.Font.GothamMedium, {
	Position = UDim2.fromOffset(14, 5),
	Size = UDim2.new(1, -28, 1, -10),
	TextXAlignment = Enum.TextXAlignment.Center,
	ZIndex = 41,
})

local function showToast(message)
	if type(message) ~= "string" or message == "" then
		return
	end
	toastToken = toastToken + 1
	local token = toastToken
	toastText.Text = message
	toast.Visible = true
	toast.BackgroundTransparency = 0.04
	toastText.TextTransparency = 0
	task.delay(4.1, function()
		if toastToken ~= token then
			return
		end
		local tween = TweenService:Create(toast, TweenInfo.new(0.22), { BackgroundTransparency = 1 })
		local textTween = TweenService:Create(toastText, TweenInfo.new(0.22), { TextTransparency = 1 })
		tween:Play()
		textTween:Play()
		tween.Completed:Wait()
		if toastToken == token then
			toast.Visible = false
		end
	end)
end

local function setPanelVisible(visible)
	overlay.Visible = visible
	panel.Visible = visible
	if visible then
		panel.Position = UDim2.fromScale(0.5, 0.52)
	end
end

local function makePageCard(parent, height, order)
	local card = create("Frame", {
		BackgroundColor3 = palette.panelLight,
		BorderSizePixel = 0,
		Size = UDim2.new(1, -2, 0, height),
		LayoutOrder = order or 1,
	}, parent)
	addCorner(card, 14)
	addStroke(card, palette.stroke, 1, 0.38)
	return card
end

local function sectionTitle(parent, title, subtitle, order)
	local section = create("Frame", {
		BackgroundTransparency = 1,
		Size = UDim2.new(1, 0, 0, subtitle and 48 or 30),
		LayoutOrder = order or 1,
	}, parent)
	makeText(section, title, 17, palette.text, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(1, 0),
		Size = UDim2.new(1, -2, 0, 27),
	})
	if subtitle then
		makeText(section, subtitle, 11, palette.muted, Enum.Font.Gotham, {
			Position = UDim2.fromOffset(2, 27),
			Size = UDim2.new(1, -4, 0, 18),
		})
	end
	return section
end

local function addChoiceRow(title, options, selectedId, onSelect, order)
	local optionList = {}
	for _, option in pairs(options) do
		table.insert(optionList, option)
	end
	table.sort(optionList, function(a, b)
		return a.id < b.id
	end)
	local wrapper = create("Frame", {
		BackgroundTransparency = 1,
		Size = UDim2.new(1, 0, 0, 118),
		LayoutOrder = order or 1,
	}, pageScroll)
	makeText(wrapper, title, 14, palette.text, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(1, 0),
		Size = UDim2.new(1, -2, 0, 25),
	})
	local row = create("ScrollingFrame", {
		Position = UDim2.fromOffset(0, 30),
		Size = UDim2.new(1, 0, 0, 84),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		CanvasSize = UDim2.new(0, #optionList * 222, 0, 0),
		ScrollBarThickness = 3,
		ScrollBarImageColor3 = palette.accent,
		ScrollingDirection = Enum.ScrollingDirection.X,
	}, wrapper)
	local layout = create("UIListLayout", {
		FillDirection = Enum.FillDirection.Horizontal,
		HorizontalAlignment = Enum.HorizontalAlignment.Left,
		VerticalAlignment = Enum.VerticalAlignment.Center,
		Padding = UDim.new(0, 8),
	}, row)
	create("UIPadding", { PaddingRight = UDim.new(0, 5) }, row)

	for _, option in ipairs(optionList) do
		local isSelected = option.id == selectedId
		local card = create("TextButton", {
			AutoButtonColor = true,
			BackgroundColor3 = isSelected and Color3.fromRGB(27, 76, 76) or palette.panel,
			BorderSizePixel = 0,
			Size = UDim2.fromOffset(214, 78),
			Text = "",
			LayoutOrder = 1,
		}, row)
		addCorner(card, 12)
		addStroke(card, isSelected and palette.accent or palette.stroke, isSelected and 1.6 or 1, isSelected and 0.05 or 0.38)
		makeText(card, option.name, 13, palette.text, Enum.Font.GothamBold, {
			Position = UDim2.fromOffset(11, 7),
			Size = UDim2.new(1, -22, 0, 21),
		})
		makeText(card, option.description, 10, palette.muted, Enum.Font.Gotham, {
			Position = UDim2.fromOffset(11, 29),
			Size = UDim2.new(1, -22, 0, 28),
			TextYAlignment = Enum.TextYAlignment.Top,
		})
		makeText(card, "₽ " .. formatMoney(option.cost), 11, isSelected and palette.accent or palette.gold, Enum.Font.GothamBold, {
			Position = UDim2.fromOffset(11, 57),
			Size = UDim2.new(1, -22, 0, 16),
		})
		card.Activated:Connect(function()
			onSelect(option.id)
		end)
	end
	return wrapper
end

local function buildStatsCard(build, order)
	local card = makePageCard(pageScroll, 175, order)
	makeText(card, "ПРОГНОЗ ПРОЕКТА", 12, palette.accent, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(15, 11),
		Size = UDim2.new(1, -30, 0, 19),
	})
	makeText(card, "Комплектующие: " .. build.name .. " / " .. build.engine.name, 11, palette.muted, Enum.Font.Gotham, {
		Position = UDim2.fromOffset(15, 32),
		Size = UDim2.new(1, -30, 0, 18),
	})
	for index, metric in ipairs(Catalog.Metrics) do
		local column = (index - 1) % 3
		local row = math.floor((index - 1) / 3)
		local x = 0.04 + column * 0.32
		local y = 61 + row * 50
		makeText(card, metric.short, 10, palette.muted, Enum.Font.GothamMedium, {
			Position = UDim2.new(x, 0, 0, y),
			Size = UDim2.new(0.22, 0, 0, 16),
			TextTruncate = Enum.TextTruncate.AtEnd,
		})
		local bar = create("Frame", {
			Position = UDim2.new(x, 0, 0, y + 22),
			Size = UDim2.new(0.28, 0, 0, 7),
			BackgroundColor3 = Color3.fromRGB(13, 22, 30),
			BorderSizePixel = 0,
		}, card)
		addCorner(bar, 4)
		local fill = create("Frame", {
			Size = UDim2.new((build.stats[metric.key] or 0) / 100, 0, 1, 0),
			BackgroundColor3 = (build.stats[metric.key] or 0) >= 78 and palette.accent or palette.blue,
			BorderSizePixel = 0,
		}, bar)
		addCorner(fill, 4)
		makeText(card, tostring(build.stats[metric.key] or 0), 9, palette.text, Enum.Font.GothamBold, {
			Position = UDim2.new(x + 0.22, 0, 0, y),
			Size = UDim2.new(0.06, 0, 0, 16),
			TextXAlignment = Enum.TextXAlignment.Right,
		})
	end
	return card
end

local navButtons = {}
local pageRenderer
local function makeNavButton(key, title)
	local button = create("TextButton", {
		Name = key,
		BackgroundColor3 = palette.panelLight,
		BorderSizePixel = 0,
		AutoButtonColor = true,
		Size = UDim2.new(0.333, -6, 1, 0),
		Font = Enum.Font.GothamBold,
		Text = title,
		TextColor3 = palette.muted,
		TextSize = 13,
	}, nav)
	addCorner(button, 11)
	local stroke = addStroke(button, palette.stroke, 1, 0.5)
	navButtons[key] = { button = button, stroke = stroke }
	button.Activated:Connect(function()
		activeTab = key
		if activeTab == "market" then
			actionRequest:FireServer("Sync")
		end
		-- The page renderer is assigned below.
		if pageRenderer then
			pageRenderer()
		end
	end)
	return button
end

makeNavButton("design", "КОНСТРУКТОР")
makeNavButton("automation", "АВТОЦЕХ")
makeNavButton("market", "РЫНОК")

local function clearPage()
	for _, child in ipairs(pageScroll:GetChildren()) do
		if not child:IsA("UIListLayout") and not child:IsA("UIPadding") then
			child:Destroy()
		end
	end
	jobTimerLabel = nil
end

local function updateNavigation()
	for key, item in pairs(navButtons) do
		local selectedTab = key == activeTab
		item.button.BackgroundColor3 = selectedTab and Color3.fromRGB(27, 76, 76) or palette.panelLight
		item.button.TextColor3 = selectedTab and palette.accent or palette.muted
		item.stroke.Color = selectedTab and palette.accent or palette.stroke
		item.stroke.Transparency = selectedTab and 0.12 or 0.5
	end
end

local function addJobCard(order)
	if not state or not state.job then
		return
	end
	local card = makePageCard(pageScroll, 78, order)
	makeText(card, "КОНВЕЙЕР РАБОТАЕТ", 12, palette.accent, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(14, 10),
		Size = UDim2.new(1, -28, 0, 20),
	})
	makeText(card, "Собирается: " .. state.job.name, 12, palette.text, Enum.Font.GothamMedium, {
		Position = UDim2.fromOffset(14, 32),
		Size = UDim2.new(0.7, -20, 0, 23),
	})
	jobTimerLabel = makeText(card, "", 12, palette.gold, Enum.Font.GothamBold, {
		Position = UDim2.new(0.7, 0, 0, 32),
		Size = UDim2.new(0.28, -12, 0, 23),
		TextXAlignment = Enum.TextXAlignment.Right,
	})
end

local function renderDesignPage()
	if not state then
		sectionTitle(pageScroll, "Подключаем производственную линию…", "Загружаем рынок и баланс.", 1)
		return
	end
	local build = Catalog.GetBuild(selection)
	if not build then
		sectionTitle(pageScroll, "Не удалось загрузить каталог", "Перезапусти интерфейс кнопкой «ЦЕХ».", 1)
		return
	end
	sectionTitle(pageScroll, "Сконфигурируй транспорт", "Выбери назначение и комплектующие. Производство выполнит конвейер автоматически.", 1)
	addChoiceRow("01  ·  Кузов", Catalog.Bodies, selection.body, function(id)
		selection.body = id
		if pageRenderer then pageRenderer() end
	end, 2)
	addChoiceRow("02  ·  Силовой агрегат", Catalog.Engines, selection.engine, function(id)
		selection.engine = id
		if pageRenderer then pageRenderer() end
	end, 3)
	addChoiceRow("03  ·  Шасси", Catalog.Chassis, selection.chassis, function(id)
		selection.chassis = id
		if pageRenderer then pageRenderer() end
	end, 4)
	addChoiceRow("04  ·  Шины", Catalog.Tires, selection.tires, function(id)
		selection.tires = id
		if pageRenderer then pageRenderer() end
	end, 5)
	buildStatsCard(build, 6)
	addJobCard(7)

	local active = state.active ~= nil
	local enoughCash = state.cash >= build.cost
	local canBuild = not state.job and not active and enoughCash
	local summary = makePageCard(pageScroll, 92, 8)
	makeText(summary, "СТОИМОСТЬ ПРОЕКТА", 11, palette.muted, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(15, 12),
		Size = UDim2.new(0.48, 0, 0, 18),
	})
	makeText(summary, "₽ " .. formatMoney(build.cost), 22, palette.text, Enum.Font.GothamBlack, {
		Position = UDim2.fromOffset(15, 32),
		Size = UDim2.new(0.48, 0, 0, 34),
	})
	local buildButtonText = "ЗАПУСТИТЬ СБОРКУ"
	if state.job then
		buildButtonText = "КОНВЕЙЕР ЗАНЯТ"
	elseif active then
		buildButtonText = "СНАЧАЛА ПРОДАЙ ТЕКУЩЕЕ АВТО"
	elseif not enoughCash then
		buildButtonText = "НЕДОСТАТОЧНО СРЕДСТВ"
	end
	local buildButton = makeActionButton(summary, buildButtonText, function()
		actionRequest:FireServer("Build", selection)
	end, canBuild and palette.accentDark or palette.panel)
	buildButton.AnchorPoint = Vector2.new(1, 0.5)
	buildButton.Position = UDim2.new(1, -12, 0.5, 0)
	buildButton.Size = UDim2.new(0.48, -14, 0, 56)
	buildButton.TextSize = 12
	buildButton.Active = canBuild
	buildButton.AutoButtonColor = canBuild
end

local function renderAutomationPage()
	if not state then
		sectionTitle(pageScroll, "Загружаем цех…", nil, 1)
		return
	end
	local level = state.lineLevel or 1
	local nextLevel = level + 1
	local nextCost = Catalog.LineUpgradeCosts[nextLevel]
	local seconds = math.max(6, Catalog.BaseBuildSeconds - ((level - 1) * 4))
	sectionTitle(pageScroll, "Автоматизация производства", "Улучшение линии сокращает ожидание сборки. Никакие детали вручную расставлять не нужно.", 1)

	local status = makePageCard(pageScroll, 154, 2)
	makeText(status, "СБОРОЧНАЯ ЛИНИЯ", 12, palette.accent, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(16, 12),
		Size = UDim2.new(1, -32, 0, 20),
	})
	makeText(status, "УРОВЕНЬ  " .. tostring(level) .. " / " .. tostring(Catalog.MaxLineLevel), 25, palette.text, Enum.Font.GothamBlack, {
		Position = UDim2.fromOffset(16, 38),
		Size = UDim2.new(0.52, -16, 0, 34),
	})
	makeText(status, "Примерное время одного заказа: " .. tostring(seconds) .. " сек.", 12, palette.muted, Enum.Font.GothamMedium, {
		Position = UDim2.fromOffset(16, 78),
		Size = UDim2.new(0.58, -16, 0, 25),
	})
	local progressBack = create("Frame", {
		Position = UDim2.fromOffset(16, 116),
		Size = UDim2.new(0.56, -16, 0, 10),
		BackgroundColor3 = Color3.fromRGB(12, 20, 28),
		BorderSizePixel = 0,
	}, status)
	addCorner(progressBack, 5)
	local progress = create("Frame", {
		Size = UDim2.new(level / Catalog.MaxLineLevel, 0, 1, 0),
		BackgroundColor3 = palette.accent,
		BorderSizePixel = 0,
	}, progressBack)
	addCorner(progress, 5)
	if nextCost then
		local button = makeActionButton(status, "УЛУЧШИТЬ · ₽ " .. formatMoney(nextCost), function()
			actionRequest:FireServer("Upgrade")
		end, palette.accentDark)
		button.AnchorPoint = Vector2.new(1, 0.5)
		button.Position = UDim2.new(1, -14, 0.5, 0)
		button.Size = UDim2.new(0.38, -12, 0, 58)
		button.TextSize = 12
		local canUpgrade = not state.job and state.cash >= nextCost
		button.Active = canUpgrade
		button.AutoButtonColor = canUpgrade
		if not canUpgrade then
			button.BackgroundColor3 = palette.panel
		end
	else
		local maxLabel = makeText(status, "МАКСИМУМ", 15, palette.gold, Enum.Font.GothamBlack, {
			AnchorPoint = Vector2.new(1, 0.5),
			Position = UDim2.new(1, -18, 0.5, 0),
			Size = UDim2.new(0.36, -12, 0, 40),
			TextXAlignment = Enum.TextXAlignment.Center,
		})
	end
	addJobCard(3)

	sectionTitle(pageScroll, "Этапы модернизации", "Каждый уровень — быстрее выпуск, а не ручная сборка автомобиля.", 4)
	for levelIndex = 1, Catalog.MaxLineLevel do
		local card = makePageCard(pageScroll, 62, 4 + levelIndex)
		local buildSeconds = math.max(6, Catalog.BaseBuildSeconds - ((levelIndex - 1) * 4))
		local detail = levelIndex == 1 and "Базовая автоматическая линия" or ("Сборка примерно за " .. tostring(buildSeconds) .. " сек.")
		local badgeText = levelIndex < level and "ПОЛУЧЕН" or (levelIndex == level and "ТЕКУЩИЙ" or ("₽ " .. formatMoney(Catalog.LineUpgradeCosts[levelIndex] or 0)))
		local badgeColor = levelIndex <= level and palette.accent or palette.gold
		makeText(card, "УРОВЕНЬ " .. tostring(levelIndex), 13, palette.text, Enum.Font.GothamBold, {
			Position = UDim2.fromOffset(14, 9),
			Size = UDim2.new(0.42, -10, 0, 20),
		})
		makeText(card, detail, 10, palette.muted, Enum.Font.Gotham, {
			Position = UDim2.fromOffset(14, 31),
			Size = UDim2.new(0.62, -14, 0, 18),
		})
		makeText(card, badgeText, 11, badgeColor, Enum.Font.GothamBold, {
			AnchorPoint = Vector2.new(1, 0.5),
			Position = UDim2.new(1, -14, 0.5, 0),
			Size = UDim2.new(0.34, -10, 0, 22),
			TextXAlignment = Enum.TextXAlignment.Right,
		})
	end
end

local function renderMarketPage()
	if not state then
		sectionTitle(pageScroll, "Загружаем рынок…", nil, 1)
		return
	end
	local market = state.market or {}
	sectionTitle(pageScroll, "Бюро оценки АСЯ", "Серверный автооценщик анализирует комплектующие и актуальный спрос.", 1)

	local marketCard = makePageCard(pageScroll, 116, 2)
	makeText(marketCard, "АКТУАЛЬНЫЙ ПОКУПАТЕЛЬ", 11, palette.gold, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(15, 10),
		Size = UDim2.new(1, -30, 0, 18),
	})
	makeText(marketCard, market.title or "Рынок обновляется", 19, palette.text, Enum.Font.GothamBlack, {
		Position = UDim2.fromOffset(15, 31),
		Size = UDim2.new(1, -30, 0, 28),
	})
	makeText(market.buyer or "", 11, palette.accent, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(15, 62),
		Size = UDim2.new(1, -30, 0, 18),
	})
	makeText(market.description or "", 10, palette.muted, Enum.Font.Gotham, {
		Position = UDim2.fromOffset(15, 82),
		Size = UDim2.new(1, -30, 0, 25),
		TextYAlignment = Enum.TextYAlignment.Top,
	})

	local active = state.active
	if not active then
		local empty = makePageCard(pageScroll, 112, 3)
		makeText(empty, "ПОКА НЕТ МАШИНЫ ДЛЯ ПРОДАЖИ", 14, palette.text, Enum.Font.GothamBold, {
			Position = UDim2.fromOffset(16, 15),
			Size = UDim2.new(1, -32, 0, 24),
		})
		makeText(empty, "Собери проект в конструкторе. После сборки при желании испытай его на контуре и запроси оценку.", 11, palette.muted, Enum.Font.Gotham, {
			Position = UDim2.fromOffset(16, 43),
			Size = UDim2.new(1, -32, 0, 42),
			TextYAlignment = Enum.TextYAlignment.Top,
		})
		local goButton = makeActionButton(empty, "ОТКРЫТЬ КОНСТРУКТОР", function()
			activeTab = "design"
			if pageRenderer then pageRenderer() end
		end, palette.accentDark)
		goButton.Position = UDim2.new(1, -190, 1, -42)
		goButton.Size = UDim2.fromOffset(176, 31)
		goButton.TextSize = 10
		return
	end

	local vehicleCard = makePageCard(pageScroll, 132, 3)
	makeText(vehicleCard, active.name, 17, palette.text, Enum.Font.GothamBlack, {
		Position = UDim2.fromOffset(15, 11),
		Size = UDim2.new(1, -30, 0, 27),
	})
	makeText(vehicleCard, "Себестоимость: ₽ " .. formatMoney(active.cost) .. "     ·     Испытания: " .. (active.tested and "пройдены" or "не пройдены"), 11, active.tested and palette.accent or palette.gold, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(15, 42),
		Size = UDim2.new(1, -30, 0, 20),
	})
	local summary = "Параметры: тяга " .. tostring(active.stats.power or 0) .. "  ·  расход " .. tostring(active.stats.efficiency or 0) .. "  ·  ресурс " .. tostring(active.stats.durability or 0)
	makeText(vehicleCard, summary, 10, palette.muted, Enum.Font.Gotham, {
		Position = UDim2.fromOffset(15, 68),
		Size = UDim2.new(1, -30, 0, 22),
	})
	makeText(vehicleCard, active.tested and "Бонус за испытания учтён в оценке." or "Проедь не менее 120 м на машине: это улучшит предложение покупателя.", 10, palette.muted, Enum.Font.Gotham, {
		Position = UDim2.fromOffset(15, 94),
		Size = UDim2.new(1, -30, 0, 23),
	})

	if not active.appraisal then
		local appraiseCard = makePageCard(pageScroll, 74, 4)
		makeText(appraiseCard, "АСЯ сравнит характеристики автомобиля с текущим спросом.", 11, palette.muted, Enum.Font.Gotham, {
			Position = UDim2.fromOffset(14, 10),
			Size = UDim2.new(0.58, -12, 1, -20),
		})
		local appraiseButton = makeActionButton(appraiseCard, "ОЦЕНИТЬ АВТО", function()
			actionRequest:FireServer("Appraise")
		end, palette.accentDark)
		appraiseButton.AnchorPoint = Vector2.new(1, 0.5)
		appraiseButton.Position = UDim2.new(1, -12, 0.5, 0)
		appraiseButton.Size = UDim2.new(0.36, -8, 0, 48)
		appraiseButton.TextSize = 12
	else
		local quote = active.appraisal
		local quoteCard = makePageCard(pageScroll, 194, 4)
		makeText(quoteCard, "ОТЧЁТ АСИ  ·  " .. tostring(quote.score) .. "/100", 14, quote.score >= 75 and palette.accent or palette.gold, Enum.Font.GothamBlack, {
			Position = UDim2.fromOffset(15, 10),
			Size = UDim2.new(1, -30, 0, 23),
		})
		makeText(quote.buyer or market.buyer or "Покупатель", 10, palette.muted, Enum.Font.GothamBold, {
			Position = UDim2.fromOffset(15, 36),
			Size = UDim2.new(1, -30, 0, 18),
		})
		makeText(quote.report or "Оценка готова.", 11, palette.text, Enum.Font.Gotham, {
			Position = UDim2.fromOffset(15, 58),
			Size = UDim2.new(1, -30, 0, 50),
			TextYAlignment = Enum.TextYAlignment.Top,
		})
		makeText(quote.testedBonus and quote.testedBonus > 0 and "Учтён бонус испытаний" or "Испытание ещё можно пройти", 10, palette.accent, Enum.Font.GothamBold, {
			Position = UDim2.fromOffset(15, 111),
			Size = UDim2.new(0.48, -8, 0, 18),
		})
		makeText("Предложение: ₽ " .. formatMoney(quote.offer), 17, palette.gold, Enum.Font.GothamBlack, {
			Position = UDim2.new(0.5, 0, 0, 108),
			Size = UDim2.new(0.47, -12, 0, 27),
			TextXAlignment = Enum.TextXAlignment.Right,
		})
		local sellButton = makeActionButton(quoteCard, "ПРОДАТЬ ЗА ₽ " .. formatMoney(quote.offer), function()
			actionRequest:FireServer("Sell")
		end, palette.accentDark)
		sellButton.Position = UDim2.new(0, 14, 1, -43)
		sellButton.Size = UDim2.new(1, -28, 0, 32)
		sellButton.TextSize = 11
	end
end

pageRenderer = function()
	clearPage()
	updateNavigation()
	if activeTab == "design" then
		renderDesignPage()
	elseif activeTab == "automation" then
		renderAutomationPage()
	else
		renderMarketPage()
	end
	pageScroll.CanvasPosition = Vector2.new(0, 0)
end

openButton.Activated:Connect(function()
	activeTab = activeTab or "design"
	setPanelVisible(true)
	if pageRenderer then pageRenderer() end
end)
closeButton.Activated:Connect(function()
	setPanelVisible(false)
end)

local function openAtPage(pageName)
	if pageName == "automation" or pageName == "market" or pageName == "design" then
		activeTab = pageName
	end
	setPanelVisible(true)
	if pageRenderer then pageRenderer() end
end

local promptPages = {
	DesignPrompt = "design",
	AutomationPrompt = "automation",
	MarketPrompt = "market",
}
local function getOpenPage(prompt)
	return prompt:GetAttribute("OpenPage") or promptPages[prompt.Name]
end
local function attachTerminalPrompt(descendant)
	if descendant:IsA("ProximityPrompt") and getOpenPage(descendant) then
		descendant.Triggered:Connect(function()
			openAtPage(getOpenPage(descendant))
		end)
	end
end
for _, descendant in ipairs(workspace:GetDescendants()) do
	attachTerminalPrompt(descendant)
end
workspace.DescendantAdded:Connect(attachTerminalPrompt)

UserInputService.InputBegan:Connect(function(input, processed)
	if processed or UserInputService:GetFocusedTextBox() then
		return
	end
	if input.KeyCode == Enum.KeyCode.B then
		setPanelVisible(not panel.Visible)
		if panel.Visible and pageRenderer then pageRenderer() end
	elseif input.KeyCode == Enum.KeyCode.Escape and panel.Visible then
		setPanelVisible(false)
	end
end)

stateUpdate.OnClientEvent:Connect(function(payload)
	if type(payload) ~= "table" then
		return
	end
	if type(payload.state) == "table" then
		state = payload.state
		cashHud.Text = "₽ " .. formatMoney(state.cash or 0)
		if state.market then
			marketChipTitle.Text = "Спрос: " .. (state.market.title or "обновляется")
			marketChipSub.Text = state.market.focus or "Открой бюро оценки"
		end
		if pageRenderer then pageRenderer() end
		if not hasShownIntro then
			hasShownIntro = true
			activeTab = "design"
			setPanelVisible(true)
			if pageRenderer then pageRenderer() end
		end
	end
	if payload.toast then
		showToast(payload.toast)
	end
end)

task.spawn(function()
	while screenGui.Parent do
		task.wait(1)
		if jobTimerLabel and state and state.job then
			local remaining = math.max(0, (state.job.finishAt or os.time()) - os.time())
			jobTimerLabel.Text = "Осталось " .. tostring(remaining) .. " сек."
		end
	end
end)

actionRequest:FireServer("Sync")
