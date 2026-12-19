--!nonstrict
-- Responsive Russian-language command console for the fictional PVO simulator.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local TweenService = game:GetService("TweenService")

local player = Players.LocalPlayer
local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("PvoConfig"))
local remotes = ReplicatedStorage:WaitForChild("PvoRemotes")
local actionRequest = remotes:WaitForChild("ActionRequest")
local stateUpdate = remotes:WaitForChild("StateUpdate")

local colors = {
	bg = Color3.fromRGB(10, 18, 27),
	panel = Color3.fromRGB(17, 29, 39),
	card = Color3.fromRGB(25, 40, 51),
	card2 = Color3.fromRGB(32, 50, 62),
	text = Color3.fromRGB(241, 247, 248),
	muted = Color3.fromRGB(155, 179, 188),
	teal = Color3.fromRGB(65, 219, 203),
	blue = Color3.fromRGB(99, 183, 255),
	gold = Color3.fromRGB(245, 183, 86),
	red = Color3.fromRGB(244, 102, 95),
	green = Color3.fromRGB(94, 219, 154),
	stroke = Color3.fromRGB(56, 80, 92),
}

local function create(className, properties, parent)
	local object = Instance.new(className)
	for key, value in pairs(properties or {}) do object[key] = value end
	object.Parent = parent
	return object
end

local function corner(object, radius)
	return create("UICorner", { CornerRadius = UDim.new(0, radius or 12) }, object)
end

local function stroke(object, tint, thickness, transparency)
	return create("UIStroke", {
		Color = tint or colors.stroke,
		Thickness = thickness or 1,
		Transparency = transparency or 0.2,
	}, object)
end

local function money(value)
	local text = tostring(math.floor(tonumber(value) or 0))
	local result = ""
	for index = 1, #text do
		if index > 1 and ((#text - index + 1) % 3 == 0) then result = result .. " " end
		result = result .. string.sub(text, index, index)
	end
	return result
end

local function textLabel(parent, text, size, tint, font, properties)
	local values = {
		BackgroundTransparency = 1,
		Font = font or Enum.Font.GothamMedium,
		Text = text or "",
		TextColor3 = tint or colors.text,
		TextSize = size or 14,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextYAlignment = Enum.TextYAlignment.Center,
	}
	for key, value in pairs(properties or {}) do values[key] = value end
	return create("TextLabel", values, parent)
end

local function actionButton(parent, title, callback, tint)
	local button = create("TextButton", {
		AutoButtonColor = true,
		Active = true,
		BackgroundColor3 = tint or Color3.fromRGB(24, 123, 119),
		BorderSizePixel = 0,
		Font = Enum.Font.GothamBold,
		Text = title,
		TextColor3 = colors.text,
		TextSize = 13,
		TextWrapped = true,
	}, parent)
	corner(button, 12)
	stroke(button, tint or colors.teal, 1, 0.32)
	if callback then button.Activated:Connect(callback) end
	return button
end

local gui = create("ScreenGui", {
	Name = "NeboshitCommandUI",
	ResetOnSpawn = false,
	IgnoreGuiInset = true,
	DisplayOrder = 30,
	ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
}, player:WaitForChild("PlayerGui"))

local state = nil
local activeTab = "defense"
local selectedThreatId = nil
local introShown = false
local toastToken = 0
local deliveryTimer = nil
local pageRenderer

local hud = create("Frame", {
	Name = "Hud",
	Position = UDim2.fromOffset(14, 14),
	Size = UDim2.fromOffset(274, 91),
	BackgroundColor3 = colors.bg,
	BackgroundTransparency = 0.06,
	BorderSizePixel = 0,
}, gui)
corner(hud, 15)
stroke(hud, colors.stroke, 1.2, 0.1)
local mark = create("Frame", {
	Position = UDim2.fromOffset(12, 12),
	Size = UDim2.fromOffset(39, 39),
	BackgroundColor3 = colors.teal,
	BorderSizePixel = 0,
}, hud)
corner(mark, 12)
textLabel(mark, "Щ", 24, colors.bg, Enum.Font.GothamBlack, {
	Size = UDim2.fromScale(1, 1),
	TextXAlignment = Enum.TextXAlignment.Center,
})
textLabel(hud, "НЕБОЩИТ  ·  КОМАНДНЫЙ ШТАБ", 11, colors.muted, Enum.Font.GothamBold, {
	Position = UDim2.fromOffset(60, 10),
	Size = UDim2.new(1, -70, 0, 18),
})
local creditsHud = textLabel(hud, "₡ —", 18, colors.text, Enum.Font.GothamBlack, {
	Position = UDim2.fromOffset(60, 28),
	Size = UDim2.new(1, -70, 0, 25),
})
local resourcesHud = textLabel(hud, "Ракеты —   ·   Техпункты —", 10, colors.muted, Enum.Font.GothamMedium, {
	Position = UDim2.fromOffset(60, 56),
	Size = UDim2.new(1, -70, 0, 18),
})

local openButton = actionButton(gui, "ШТАБ  ·  B", nil, Color3.fromRGB(23, 119, 119))
openButton.Name = "OpenCommand"
openButton.AnchorPoint = Vector2.new(1, 0)
openButton.Position = UDim2.new(1, -15, 0, 14)
openButton.Size = UDim2.fromOffset(140, 44)

local healthChip = create("Frame", {
	Name = "BaseHealth",
	AnchorPoint = Vector2.new(1, 0),
	Position = UDim2.new(1, -15, 0, 67),
	Size = UDim2.fromOffset(220, 42),
	BackgroundColor3 = colors.bg,
	BackgroundTransparency = 0.08,
	BorderSizePixel = 0,
}, gui)
corner(healthChip, 11)
stroke(healthChip, colors.green, 1, 0.35)
local healthText = textLabel(healthChip, "ШТАБ  ·  —%", 12, colors.green, Enum.Font.GothamBold, {
	Position = UDim2.fromOffset(10, 3),
	Size = UDim2.new(1, -20, 0, 17),
})
local healthBack = create("Frame", {
	Position = UDim2.fromOffset(10, 25),
	Size = UDim2.new(1, -20, 0, 8),
	BackgroundColor3 = Color3.fromRGB(10, 17, 24),
	BorderSizePixel = 0,
}, healthChip)
corner(healthBack, 4)
local healthFill = create("Frame", {
	Size = UDim2.new(1, 0, 1, 0),
	BackgroundColor3 = colors.green,
	BorderSizePixel = 0,
}, healthBack)
corner(healthFill, 4)

local hint = textLabel(gui, "E у терминалов  ·  B — открыть штаб", 12, colors.muted, Enum.Font.GothamMedium, {
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -12),
	Size = UDim2.fromOffset(350, 24),
	TextXAlignment = Enum.TextXAlignment.Center,
})

local overlay = create("Frame", {
	Name = "Dimmer",
	Size = UDim2.fromScale(1, 1),
	BackgroundColor3 = Color3.fromRGB(3, 7, 11),
	BackgroundTransparency = 0.35,
	BorderSizePixel = 0,
	Visible = false,
}, gui)
local panel = create("Frame", {
	Name = "CommandPanel",
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.52),
	Size = UDim2.new(0.94, 0, 0.87, 0),
	BackgroundColor3 = colors.panel,
	BorderSizePixel = 0,
	Visible = false,
}, gui)
corner(panel, 20)
stroke(panel, colors.stroke, 1.4, 0.08)
create("UISizeConstraint", { MinSize = Vector2.new(320, 390), MaxSize = Vector2.new(1000, 740) }, panel)

local header = create("Frame", {
	Position = UDim2.fromOffset(17, 13),
	Size = UDim2.new(1, -34, 0, 60),
	BackgroundTransparency = 1,
}, panel)
textLabel(header, "КОМАНДНЫЙ ШТАБ «НЕБОЩИТ»", 19, colors.text, Enum.Font.GothamBlack, {
	Position = UDim2.fromOffset(0, 0),
	Size = UDim2.new(1, -58, 0, 28),
})
textLabel(header, "Учебная оборона · снабжение · промышленная ветка", 11, colors.muted, Enum.Font.Gotham, {
	Position = UDim2.fromOffset(1, 30),
	Size = UDim2.new(1, -58, 0, 20),
})
local closeButton = actionButton(header, "×", nil, colors.card)
closeButton.Position = UDim2.new(1, -42, 0, 4)
closeButton.Size = UDim2.fromOffset(40, 40)
closeButton.TextSize = 25

local nav = create("Frame", {
	Position = UDim2.fromOffset(17, 78),
	Size = UDim2.new(1, -34, 0, 42),
	BackgroundTransparency = 1,
}, panel)
create("UIListLayout", {
	FillDirection = Enum.FillDirection.Horizontal,
	HorizontalAlignment = Enum.HorizontalAlignment.Left,
	VerticalAlignment = Enum.VerticalAlignment.Center,
	Padding = UDim.new(0, 7),
}, nav)
local scroll = create("ScrollingFrame", {
	Name = "Page",
	Position = UDim2.fromOffset(17, 130),
	Size = UDim2.new(1, -34, 1, -162),
	BackgroundTransparency = 1,
	BorderSizePixel = 0,
	CanvasSize = UDim2.new(0, 0, 0, 0),
	AutomaticCanvasSize = Enum.AutomaticSize.Y,
	ScrollBarThickness = 5,
	ScrollBarImageColor3 = colors.teal,
	ScrollingDirection = Enum.ScrollingDirection.Y,
}, panel)
create("UIPadding", {
	PaddingLeft = UDim.new(0, 2),
	PaddingRight = UDim.new(0, 7),
	PaddingTop = UDim.new(0, 3),
	PaddingBottom = UDim.new(0, 16),
}, scroll)
create("UIListLayout", {
	FillDirection = Enum.FillDirection.Vertical,
	HorizontalAlignment = Enum.HorizontalAlignment.Left,
	SortOrder = Enum.SortOrder.LayoutOrder,
	Padding = UDim.new(0, 10),
}, scroll)
textLabel(panel, "Учебный симулятор: все цели и установки вымышлены.", 10, colors.muted, Enum.Font.Gotham, {
	Position = UDim2.new(0, 20, 1, -25),
	Size = UDim2.new(1, -40, 0, 16),
	TextXAlignment = Enum.TextXAlignment.Center,
})

local toast = create("Frame", {
	Name = "Toast",
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -48),
	Size = UDim2.new(0.84, 0, 0, 50),
	BackgroundColor3 = Color3.fromRGB(13, 27, 36),
	BorderSizePixel = 0,
	Visible = false,
	ZIndex = 50,
}, gui)
corner(toast, 13)
stroke(toast, colors.teal, 1.2, 0.18)
local toastLabel = textLabel(toast, "", 13, colors.text, Enum.Font.GothamMedium, {
	Position = UDim2.fromOffset(12, 4),
	Size = UDim2.new(1, -24, 1, -8),
	TextXAlignment = Enum.TextXAlignment.Center,
	ZIndex = 51,
})

local tabs = {}
local function addTab(key, title)
	local button = create("TextButton", {
		Name = key,
		BackgroundColor3 = colors.card,
		BorderSizePixel = 0,
		AutoButtonColor = true,
		Size = UDim2.new(0.333, -5, 1, 0),
		Font = Enum.Font.GothamBold,
		Text = title,
		TextColor3 = colors.muted,
		TextSize = 12,
	}, nav)
	corner(button, 10)
	local outline = stroke(button, colors.stroke, 1, 0.48)
	tabs[key] = { button = button, outline = outline }
	button.Activated:Connect(function()
		activeTab = key
		if pageRenderer then pageRenderer(false) end
	end)
end
addTab("defense", "ОБОРОНА")
addTab("supply", "СНАБЖЕНИЕ")
addTab("development", "РАЗВИТИЕ")

local function showToast(message)
	if type(message) ~= "string" or message == "" then return end
	toastToken = toastToken + 1
	local token = toastToken
	toastLabel.Text = message
	toast.Visible = true
	toast.BackgroundTransparency = 0.04
	toastLabel.TextTransparency = 0
	task.delay(3.8, function()
		if toastToken ~= token then return end
		local fade = TweenService:Create(toast, TweenInfo.new(0.2), { BackgroundTransparency = 1 })
		local fadeText = TweenService:Create(toastLabel, TweenInfo.new(0.2), { TextTransparency = 1 })
		fade:Play()
		fadeText:Play()
		fade.Completed:Wait()
		if toastToken == token then toast.Visible = false end
	end)
end

local function setPanel(open)
	overlay.Visible = open
	panel.Visible = open
end

local function clearPage()
	for _, child in ipairs(scroll:GetChildren()) do
		if not child:IsA("UIListLayout") and not child:IsA("UIPadding") then child:Destroy() end
	end
	deliveryTimer = nil
end

local function sectionTitle(title, detail, order)
	local frame = create("Frame", {
		BackgroundTransparency = 1,
		Size = UDim2.new(1, 0, 0, detail and 46 or 28),
		LayoutOrder = order or 1,
	}, scroll)
	textLabel(frame, title, 16, colors.text, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(0, 0),
		Size = UDim2.new(1, -3, 0, 25),
	})
	if detail then
		textLabel(frame, detail, 10, colors.muted, Enum.Font.Gotham, {
			Position = UDim2.fromOffset(1, 25),
			Size = UDim2.new(1, -5, 0, 18),
		})
	end
	return frame
end

local function card(height, order)
	local frame = create("Frame", {
		BackgroundColor3 = colors.card,
		BorderSizePixel = 0,
		Size = UDim2.new(1, -2, 0, height),
		LayoutOrder = order or 1,
	}, scroll)
	corner(frame, 14)
	stroke(frame, colors.stroke, 1, 0.4)
	return frame
end

local function setEnabled(button, enabled)
	button.Active = enabled
	button.AutoButtonColor = enabled
	if not enabled then
		button.BackgroundColor3 = Color3.fromRGB(42, 52, 60)
		button.TextColor3 = Color3.fromRGB(139, 154, 161)
	end
end

local function updateTabs()
	for key, item in pairs(tabs) do
		local selected = key == activeTab
		item.button.BackgroundColor3 = selected and Color3.fromRGB(25, 75, 75) or colors.card
		item.button.TextColor3 = selected and colors.teal or colors.muted
		item.outline.Color = selected and colors.teal or colors.stroke
		item.outline.Transparency = selected and 0.12 or 0.48
	end
end

local function updateHud()
	if not state then return end
	creditsHud.Text = "₡ " .. money(state.credits or 0)
	resourcesHud.Text = "Ракеты " .. tostring(state.ammo or 0) .. " / " .. tostring(state.maxAmmo or 0) .. "   ·   Техпункты " .. tostring(state.tech or 0)
	local health = math.clamp((state.baseHealth or 0) / math.max(1, state.maxBaseHealth or 100), 0, 1)
	healthText.Text = "ШТАБ  ·  " .. tostring(state.baseHealth or 0) .. "%   ·   ВОЛНА " .. tostring(state.wave or 0)
	healthFill.Size = UDim2.new(health, 0, 1, 0)
	healthFill.BackgroundColor3 = health > 0.55 and colors.green or (health > 0.25 and colors.gold or colors.red)
	healthText.TextColor3 = health > 0.55 and colors.green or (health > 0.25 and colors.gold or colors.red)
end

local function renderDefense()
	if not state then
		sectionTitle("Подключаем радар…", "Ожидаем связь с командным штабом.", 1)
		return
	end
	local threats = state.threats or {}
	sectionTitle("Управление перехватом", "Выбери обнаруженную учебную цель и отдай команду на запуск.", 1)

	local overview = card(92, 2)
	textLabel(overview, "ОБОРОНОСПОСОБНОСТЬ ШТАБА", 11, colors.teal, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(14, 9),
		Size = UDim2.new(1, -28, 0, 18),
	})
	textLabel(overview, "Пусковая " .. tostring(state.launcherLevel or 1) .. "  ·  Радар " .. tostring(state.radarLevel or 1), 16, colors.text, Enum.Font.GothamBlack, {
		Position = UDim2.fromOffset(14, 30),
		Size = UDim2.new(0.52, -10, 0, 28),
	})
	textLabel(overview, tostring(#threats) .. " целей в секторе", 12, #threats > 0 and colors.gold or colors.muted, Enum.Font.GothamBold, {
		AnchorPoint = Vector2.new(1, 0),
		Position = UDim2.new(1, -14, 0, 34),
		Size = UDim2.new(0.42, 0, 0, 22),
		TextXAlignment = Enum.TextXAlignment.Right,
	})
	textLabel(overview, "Радар сопровождает цели автоматически. Пуск расходует 1 перехватчик.", 10, colors.muted, Enum.Font.Gotham, {
		Position = UDim2.fromOffset(14, 63),
		Size = UDim2.new(1, -28, 0, 18),
	})

	sectionTitle("Обнаруженные цели", "Ближайшая к штабу цель отображается первой.", 3)
	if #threats == 0 then
		local empty = card(82, 4)
		textLabel(empty, "НЕБО ЧИСТОЕ", 15, colors.green, Enum.Font.GothamBlack, {
			Position = UDim2.fromOffset(15, 13),
			Size = UDim2.new(1, -30, 0, 23),
		})
		textLabel(empty, "Следующая учебная волна появится автоматически. Пока можно заказать ракеты или изучить развитие.", 10, colors.muted, Enum.Font.Gotham, {
			Position = UDim2.fromOffset(15, 39),
			Size = UDim2.new(1, -30, 0, 30),
			TextYAlignment = Enum.TextYAlignment.Top,
		})
	else
		if not selectedThreatId then selectedThreatId = threats[1].id end
		local found = false
		for index, threat in ipairs(threats) do
			if threat.id == selectedThreatId then found = true end
			local selected = threat.id == selectedThreatId
			local targetCard = create("TextButton", {
				AutoButtonColor = true,
				BackgroundColor3 = selected and Color3.fromRGB(70, 47, 49) or colors.card,
				BorderSizePixel = 0,
				Size = UDim2.new(1, -2, 0, 78),
				Text = "",
				LayoutOrder = 3 + index,
			}, scroll)
			corner(targetCard, 13)
			stroke(targetCard, selected and colors.red or colors.stroke, selected and 1.5 or 1, selected and 0.08 or 0.4)
			textLabel(targetCard, threat.name, 13, colors.text, Enum.Font.GothamBold, {
				Position = UDim2.fromOffset(13, 7),
				Size = UDim2.new(0.57, -10, 0, 22),
			})
			textLabel(targetCard, "Волна " .. tostring(threat.wave) .. " · прочность " .. tostring(threat.health) .. "/" .. tostring(threat.maxHealth), 10, colors.muted, Enum.Font.Gotham, {
				Position = UDim2.fromOffset(13, 33),
				Size = UDim2.new(0.65, -12, 0, 18),
			})
			textLabel(targetCard, tostring(threat.distance) .. " м", 14, selected and colors.gold or colors.blue, Enum.Font.GothamBlack, {
				AnchorPoint = Vector2.new(1, 0),
				Position = UDim2.new(1, -13, 0, 9),
				Size = UDim2.new(0.3, 0, 0, 21),
				TextXAlignment = Enum.TextXAlignment.Right,
			})
			textLabel(targetCard, "до штаба · " .. tostring(threat.eta) .. " сек.", 10, colors.muted, Enum.Font.GothamMedium, {
				AnchorPoint = Vector2.new(1, 0),
				Position = UDim2.new(1, -13, 0, 35),
				Size = UDim2.new(0.42, 0, 0, 17),
				TextXAlignment = Enum.TextXAlignment.Right,
			})
			local targetId = threat.id
			targetCard.Activated:Connect(function()
				selectedThreatId = targetId
				if pageRenderer then pageRenderer(false) end
			end)
		end
		if not found then selectedThreatId = threats[1].id end

		local selectedThreat
		for _, threat in ipairs(threats) do
			if threat.id == selectedThreatId then selectedThreat = threat break end
		end
		local fireCard = card(92, 10)
		local chance = math.clamp(91 + ((state.launcherLevel or 1) - 1) * 4 + ((state.radarLevel or 1) - 1) * 3, 55, 99)
		textLabel(fireCard, selectedThreat and ("ЗАХВАТ: " .. selectedThreat.name) or "ВЫБЕРИ ЦЕЛЬ", 11, colors.muted, Enum.Font.GothamBold, {
			Position = UDim2.fromOffset(14, 9),
			Size = UDim2.new(0.5, -10, 0, 18),
		})
		textLabel(fireCard, "Шанс перехвата ≈ " .. tostring(chance) .. "%", 11, colors.teal, Enum.Font.GothamBold, {
			Position = UDim2.fromOffset(14, 36),
			Size = UDim2.new(0.5, -10, 0, 18),
		})
		local fire = actionButton(fireCard, "ЗАПУСТИТЬ  ·  1 РАКЕТА", function()
			if selectedThreatId then actionRequest:FireServer("Fire", { id = selectedThreatId }) end
		end, Color3.fromRGB(27, 116, 112))
		fire.AnchorPoint = Vector2.new(1, 0.5)
		fire.Position = UDim2.new(1, -12, 0.5, 0)
		fire.Size = UDim2.new(0.43, -6, 0, 56)
		fire.TextSize = 11
		setEnabled(fire, (state.ammo or 0) > 0 and selectedThreat ~= nil)
	end
end

local function renderSupply()
	if not state then
		sectionTitle("Загрузка склада…", nil, 1)
		return
	end
	sectionTitle("Снабжение перехватчиками", "Боезапас можно заказать или производить на собственном заводе.", 1)
	local stock = card(130, 2)
	textLabel(stock, "СКЛАД ШТАБА", 11, colors.blue, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(15, 10),
		Size = UDim2.new(1, -30, 0, 18),
	})
	textLabel(stock, tostring(state.ammo or 0) .. " / " .. tostring(state.maxAmmo or Config.MaxAmmo) .. " перехватчиков", 21, colors.text, Enum.Font.GothamBlack, {
		Position = UDim2.fromOffset(15, 31),
		Size = UDim2.new(1, -30, 0, 32),
	})
	local ratio = math.clamp((state.ammo or 0) / math.max(1, state.maxAmmo or Config.MaxAmmo), 0, 1)
	local bar = create("Frame", {
		Position = UDim2.fromOffset(15, 72),
		Size = UDim2.new(1, -30, 0, 10),
		BackgroundColor3 = Color3.fromRGB(11, 18, 25),
		BorderSizePixel = 0,
	}, stock)
	corner(bar, 5)
	local fill = create("Frame", {
		Size = UDim2.new(ratio, 0, 1, 0),
		BackgroundColor3 = colors.blue,
		BorderSizePixel = 0,
	}, bar)
	corner(fill, 5)
	local status = state.delivery and "ГРУЗ В ПУТИ" or ((state.factoryLevel or 0) > 0 and ("Завод уровня " .. tostring(state.factoryLevel)) or "Автоматический завод ещё не открыт")
	textLabel(stock, status, 10, state.delivery and colors.gold or colors.muted, Enum.Font.GothamMedium, {
		Position = UDim2.fromOffset(15, 91),
		Size = UDim2.new(1, -30, 0, 22),
	})

	local delivery = card(125, 3)
	textLabel(delivery, "ЗАКАЗАТЬ ДОСТАВКУ", 12, colors.text, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(15, 10),
		Size = UDim2.new(0.52, -10, 0, 22),
	})
	textLabel(delivery, "+" .. tostring(Config.Delivery.ammo) .. " ракет  ·  ₽ " .. money(Config.Delivery.credits), 13, colors.blue, Enum.Font.GothamBlack, {
		Position = UDim2.fromOffset(15, 37),
		Size = UDim2.new(0.55, -10, 0, 23),
	})
	textLabel(delivery, "Грузовой дрон доставит заказ на площадку за " .. tostring(Config.Delivery.seconds) .. " сек.", 10, colors.muted, Enum.Font.Gotham, {
		Position = UDim2.fromOffset(15, 67),
		Size = UDim2.new(0.57, -12, 0, 38),
		TextYAlignment = Enum.TextYAlignment.Top,
	})
	local order = actionButton(delivery, state.delivery and "ДОСТАВКА В ПУТИ" or "ЗАКАЗАТЬ", function()
		actionRequest:FireServer("OrderDelivery")
	end, Color3.fromRGB(37, 94, 143))
	order.AnchorPoint = Vector2.new(1, 0.5)
	order.Position = UDim2.new(1, -13, 0.5, 0)
	order.Size = UDim2.new(0.34, -8, 0, 53)
	order.TextSize = 12
	setEnabled(order, not state.delivery and (state.ammo or 0) < (state.maxAmmo or Config.MaxAmmo) and (state.credits or 0) >= Config.Delivery.credits)

	if state.delivery then
		local timer = card(58, 4)
		textLabel(timer, "Поставка: " .. tostring(state.delivery.ammo) .. " перехватчиков", 11, colors.gold, Enum.Font.GothamBold, {
			Position = UDim2.fromOffset(14, 8),
			Size = UDim2.new(0.62, -10, 0, 18),
		})
		deliveryTimer = textLabel(timer, "", 14, colors.gold, Enum.Font.GothamBlack, {
			AnchorPoint = Vector2.new(1, 0),
			Position = UDim2.new(1, -14, 0, 8),
			Size = UDim2.new(0.3, 0, 0, 20),
			TextXAlignment = Enum.TextXAlignment.Right,
		})
		textLabel(timer, "Грузовая капсула приземлится на синюю площадку у штаба.", 10, colors.muted, Enum.Font.Gotham, {
			Position = UDim2.fromOffset(14, 29),
			Size = UDim2.new(1, -28, 0, 18),
		})
	end
end

local function upgradeCard(branch, title, level, maxLevel, detail, nextUpgrade, order, requirementText)
	local frame = card(requirementText and 144 or 132, order)
	textLabel(frame, title, 14, colors.text, Enum.Font.GothamBlack, {
		Position = UDim2.fromOffset(14, 9),
		Size = UDim2.new(0.57, -8, 0, 23),
	})
	textLabel(frame, "Уровень " .. tostring(level) .. " / " .. tostring(maxLevel), 11, colors.teal, Enum.Font.GothamBold, {
		Position = UDim2.fromOffset(14, 34),
		Size = UDim2.new(0.55, -8, 0, 18),
	})
	textLabel(frame, detail, 10, colors.muted, Enum.Font.Gotham, {
		Position = UDim2.fromOffset(14, 56),
		Size = UDim2.new(0.56, -8, 0, 33),
		TextYAlignment = Enum.TextYAlignment.Top,
	})
	if requirementText then
		textLabel(frame, requirementText, 9, colors.gold, Enum.Font.GothamMedium, {
			Position = UDim2.fromOffset(14, 96),
			Size = UDim2.new(0.56, -8, 0, 34),
			TextYAlignment = Enum.TextYAlignment.Top,
		})
	end
	if nextUpgrade then
		local buttonText = nextUpgrade.label .. "\n₡ " .. money(nextUpgrade.credits) .. "  ·  " .. tostring(nextUpgrade.tech) .. " тех."
		local button = actionButton(frame, buttonText, function()
			actionRequest:FireServer("Upgrade", { branch = branch })
		end, branch == "factory" and Color3.fromRGB(37, 101, 86) or Color3.fromRGB(28, 94, 106))
		button.AnchorPoint = Vector2.new(1, 0.5)
		button.Position = UDim2.new(1, -12, 0.5, 0)
		button.Size = UDim2.new(0.4, -7, 0, 68)
		button.TextSize = 10
		local canBuy = (state.credits or 0) >= nextUpgrade.credits and (state.tech or 0) >= nextUpgrade.tech
		if branch == "factory" and level == 0 then
			canBuy = canBuy and (state.launcherLevel or 1) >= (nextUpgrade.requiredLauncher or 99) and (state.radarLevel or 1) >= (nextUpgrade.requiredRadar or 99)
		end
		setEnabled(button, canBuy)
	else
		textLabel(frame, "МАКСИМАЛЬНЫЙ УРОВЕНЬ", 10, colors.gold, Enum.Font.GothamBlack, {
			AnchorPoint = Vector2.new(1, 0.5),
			Position = UDim2.new(1, -12, 0.5, 0),
			Size = UDim2.new(0.4, -7, 0, 38),
			TextXAlignment = Enum.TextXAlignment.Center,
		})
	end
	return frame
end

local function renderDevelopment()
	if not state then
		sectionTitle("Подключаем центр развития…", nil, 1)
		return
	end
	sectionTitle("Ветка развития", "Перехваты дают техпункты. Выбери специализацию и постепенно построй собственный завод.", 1)
	local summary = card(78, 2)
	textLabel(summary, "ТЕХПУНКТЫ  ·  " .. tostring(state.tech or 0), 18, colors.gold, Enum.Font.GothamBlack, {
		Position = UDim2.fromOffset(15, 12),
		Size = UDim2.new(0.54, -12, 0, 28),
	})
	textLabel(summary, "Каждый успешный перехват даёт 1 техпункт.", 10, colors.muted, Enum.Font.Gotham, {
		Position = UDim2.fromOffset(15, 43),
		Size = UDim2.new(0.6, -12, 0, 18),
	})
	textLabel(summary, "ВОЛНА " .. tostring(state.wave or 0), 13, colors.teal, Enum.Font.GothamBlack, {
		AnchorPoint = Vector2.new(1, 0.5),
		Position = UDim2.new(1, -15, 0.5, 0),
		Size = UDim2.new(0.28, 0, 0, 24),
		TextXAlignment = Enum.TextXAlignment.Right,
	})

	sectionTitle("Ветка «Пусковая»", "Точность и скорость перезарядки перехватчиков.", 3)
	local launcherNext = Config.Upgrades.launcher[(state.launcherLevel or 1) + 1]
	upgradeCard("launcher", "Пусковой комплекс", state.launcherLevel or 1, 3, "Улучшение повышает вероятность успешного перехвата и уменьшает задержку между пусками.", launcherNext, 4)

	sectionTitle("Ветка «Радар»", "Раньше обнаруживает цели и улучшает сопровождение.", 5)
	local radarNext = Config.Upgrades.radar[(state.radarLevel or 1) + 1]
	upgradeCard("radar", "Радарный пост", state.radarLevel or 1, 3, "Уровень радара увеличивает дальность сопровождения и помогает установке вести быстрые цели.", radarNext, 6)

	sectionTitle("Ветка «Промышленность»", "Открой площадку, построй завод и развивай автоматический выпуск боезапаса.", 7)
	local factoryLevel = state.factoryLevel or 0
	local factoryNext = Config.Upgrades.factory[factoryLevel + 1]
	local factoryDescription
	local requirement
	if factoryLevel == 0 then
		factoryDescription = "Завод будет выпускать один перехватчик автоматически через заданный интервал."
		requirement = "Нужно: пусковая II, радар II, кредиты и техпункты."
	else
		factoryDescription = "Текущий выпуск: 1 перехватчик примерно раз в " .. tostring(state.factoryProduction or 45) .. " сек."
	end
	upgradeCard("factory", "Автозавод перехватчиков", factoryLevel, 3, factoryDescription, factoryNext, 8, requirement)
end

pageRenderer = function(preserveScroll)
	local oldY = preserveScroll and scroll.CanvasPosition.Y or 0
	clearPage()
	updateTabs()
	if activeTab == "defense" then
		renderDefense()
	elseif activeTab == "supply" then
		renderSupply()
	else
		renderDevelopment()
	end
	task.defer(function()
		if scroll.Parent then scroll.CanvasPosition = Vector2.new(0, oldY) end
	end)
end

local function openPanel(tab)
	if tab == "defense" or tab == "supply" or tab == "development" then activeTab = tab end
	setPanel(true)
	if pageRenderer then pageRenderer(false) end
end

openButton.Activated:Connect(function()
	setPanel(not panel.Visible)
	if panel.Visible and pageRenderer then pageRenderer(true) end
end)
closeButton.Activated:Connect(function() setPanel(false) end)

local promptPages = {
	DefensePrompt = "defense",
	SupplyPrompt = "supply",
	ResearchPrompt = "development",
	CommandPrompt = "defense",
}
local function handlePrompt(descendant)
	if descendant:IsA("ProximityPrompt") then
		local page = descendant:GetAttribute("OpenPage") or promptPages[descendant.Name]
		if page then descendant.Triggered:Connect(function() openPanel(page) end) end
	end
end
for _, descendant in ipairs(workspace:GetDescendants()) do handlePrompt(descendant) end
workspace.DescendantAdded:Connect(handlePrompt)

UserInputService.InputBegan:Connect(function(input, processed)
	if processed or UserInputService:GetFocusedTextBox() then return end
	if input.KeyCode == Enum.KeyCode.B then
		setPanel(not panel.Visible)
		if panel.Visible and pageRenderer then pageRenderer(true) end
	elseif input.KeyCode == Enum.KeyCode.Escape and panel.Visible then
		setPanel(false)
	end
end)

stateUpdate.OnClientEvent:Connect(function(payload)
	if type(payload) ~= "table" then return end
	if type(payload.state) == "table" then
		state = payload.state
		updateHud()
		local threats = state.threats or {}
		local selectedStillExists = false
		for _, threat in ipairs(threats) do
			if threat.id == selectedThreatId then selectedStillExists = true break end
		end
		if not selectedStillExists then selectedThreatId = threats[1] and threats[1].id or nil end
		if pageRenderer then pageRenderer(true) end
		if not introShown then
			introShown = true
			activeTab = "defense"
			setPanel(true)
			if pageRenderer then pageRenderer(false) end
		end
	end
	if payload.toast then showToast(payload.toast) end
end)

task.spawn(function()
	while gui.Parent do
		task.wait(1)
		if deliveryTimer and state and state.delivery then
			local remaining = math.max(0, (state.delivery.finishAt or os.time()) - os.time())
			deliveryTimer.Text = "Осталось " .. tostring(remaining) .. " сек."
		end
	end
end)

actionRequest:FireServer("Sync")
