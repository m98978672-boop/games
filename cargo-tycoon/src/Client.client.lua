-- Грузовой тайкун: интерфейс, офис, интернет-заказы, производство и дерево прокачек.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local RunService = game:GetService("RunService")
local Debris = game:GetService("Debris")
local SoundService = game:GetService("SoundService")
local Workspace = game:GetService("Workspace")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local shared = ReplicatedStorage:WaitForChild("CargoTycoon")
local Config = require(shared:WaitForChild("Config"))
local Rules = require(shared:WaitForChild("Rules"))
local World = require(shared:WaitForChild("WorldData"))
local remotes = shared:WaitForChild("Remotes")
local action = remotes:WaitForChild("Action")
local stateEvent = remotes:WaitForChild("State")
local fxEvent = remotes:WaitForChild("Fx")
local audio = shared:WaitForChild("Audio")
local palette = Config.Palette

local screen = playerGui:FindFirstChild("CargoHUD")
if not screen then
	screen = Instance.new("ScreenGui"); screen.Name = "CargoHUD"; screen.ResetOnSpawn = false; screen.IgnoreGuiInset = false; screen.ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets; screen.ZIndexBehavior = Enum.ZIndexBehavior.Sibling; screen.DisplayOrder = 20; screen.Parent = playerGui
end
screen:ClearAllChildren()
local root = Instance.new("Frame"); root.Name = "Root"; root.Size = UDim2.fromScale(1, 1); root.BackgroundTransparency = 1; root.BorderSizePixel = 0; root.Parent = screen

local function corner(parent, radius) local item = Instance.new("UICorner"); item.CornerRadius = UDim.new(0, radius or 12); item.Parent = parent; return item end
local function stroke(parent, color, thickness) local item = Instance.new("UIStroke"); item.Color = color or palette.Stroke; item.Thickness = thickness or 1; item.Transparency = 0.12; item.Parent = parent; return item end
local function frame(parent, name, size, position, color, transparency, radius)
	local item = Instance.new("Frame"); item.Name = name; item.Size = size; item.Position = position; item.BackgroundColor3 = color or palette.Panel; item.BackgroundTransparency = transparency or 0; item.BorderSizePixel = 0; item.Parent = parent; if radius then corner(item, radius) end; return item
end
local function text(parent, name, value, size, position, color, textSize, bold, align)
	local item = Instance.new("TextLabel"); item.Name = name; item.Size = size; item.Position = position; item.BackgroundTransparency = 1; item.BorderSizePixel = 0; item.Text = value; item.TextColor3 = color or palette.Text; item.TextSize = textSize or 16; item.Font = if bold then Enum.Font.ArialBold else Enum.Font.Arial; item.TextXAlignment = align or Enum.TextXAlignment.Left; item.TextYAlignment = Enum.TextYAlignment.Center; item.TextWrapped = false; item.RichText = false; item.Parent = parent; return item
end
local function button(parent, name, value, size, position, color, textColor, textSize)
	local item = Instance.new("TextButton"); item.Name = name; item.Size = size; item.Position = position; item.BackgroundColor3 = color or palette.PanelLight; item.BorderSizePixel = 0; item.Text = value; item.TextColor3 = textColor or palette.Text; item.TextSize = textSize or 14; item.Font = Enum.Font.ArialBold; item.AutoButtonColor = true; item.Parent = parent; corner(item, 10); stroke(item, palette.Stroke, 1); return item
end
local function money(value) return tostring(math.floor(value or 0)) .. " ₽" end
local function timeText(seconds) local value = math.max(0, math.ceil(seconds or 0)); return string.format("%02d:%02d", math.floor(value / 60), value % 60) end
local function activeTimeText(seconds) local value = math.max(0, math.floor(seconds or 0)); return string.format("%02d:%02d", math.floor(value / 60), value % 60) end

local brand = frame(root, "Brand", UDim2.fromOffset(240, 72), UDim2.fromOffset(16, 12), palette.Background, 0.05, 16); stroke(brand, palette.Stroke, 1)
frame(brand, "Stripe", UDim2.fromOffset(5, 44), UDim2.fromOffset(12, 14), palette.Amber, 0, 3)
text(brand, "Title", "ГРУЗОВОЙ ТАЙКУН", UDim2.fromOffset(205, 28), UDim2.fromOffset(28, 10), palette.Text, 19, true)
text(brand, "Subtitle", "ЛОГИСТИКА • 8+", UDim2.fromOffset(205, 20), UDim2.fromOffset(28, 42), palette.Muted, 11, true)
local statsFrame = frame(root, "Stats", UDim2.fromOffset(330, 72), UDim2.new(0.5, -165, 0, 12), palette.Background, 0.05, 16); stroke(statsFrame, palette.Stroke, 1)
local cashText = text(statsFrame, "Money", "1 000 ₽", UDim2.fromOffset(155, 32), UDim2.fromOffset(14, 8), palette.Amber, 26, true)
local levelText = text(statsFrame, "Level", "УРОВЕНЬ 1", UDim2.fromOffset(135, 22), UDim2.fromOffset(180, 8), palette.Teal, 14, true)
local repText = text(statsFrame, "Rep", "РЕПУТАЦИЯ 0", UDim2.fromOffset(290, 18), UDim2.fromOffset(14, 46), palette.Muted, 11, true)
local marketFrame = frame(root, "Market", UDim2.fromOffset(220, 72), UDim2.new(1, -236, 0, 12), palette.Background, 0.05, 16); stroke(marketFrame, palette.Stroke, 1)
local marketTitle = text(marketFrame, "Title", "СПРОС: ЯЩИКИ", UDim2.fromOffset(196, 25), UDim2.fromOffset(12, 8), palette.Amber, 15, true)
local marketTimer = text(marketFrame, "Timer", "+12% • 02:00", UDim2.fromOffset(196, 20), UDim2.fromOffset(12, 39), palette.Muted, 12, true)

local mission = frame(root, "Mission", UDim2.fromOffset(250, 132), UDim2.fromOffset(16, 94), palette.Background, 0.05, 16); stroke(mission, palette.Stroke, 1)
text(mission, "Caption", "ГЛАВА 1/12", UDim2.fromOffset(220, 18), UDim2.fromOffset(14, 8), palette.Muted, 10, true)
local missionTitle = text(mission, "Title", "Первый рейс", UDim2.fromOffset(220, 28), UDim2.fromOffset(14, 29), palette.Text, 18, true)
local missionProgress = text(mission, "Progress", "0 / 2 целей • +180 ₽", UDim2.fromOffset(220, 20), UDim2.fromOffset(14, 62), palette.Teal, 13, true)
local missionTime = text(mission, "Time", "00:00 / 60:00 • активная игра", UDim2.fromOffset(220, 20), UDim2.fromOffset(14, 94), palette.Amber, 12, true)
local inventory = frame(root, "Inventory", UDim2.fromOffset(250, 90), UDim2.fromOffset(16, 238), palette.Background, 0.05, 16); stroke(inventory, palette.Stroke, 1)
local rawText = text(inventory, "Raw", "СЫРЬЁ 28/60", UDim2.fromOffset(220, 24), UDim2.fromOffset(14, 12), palette.Text, 15, true)
local goodsText = text(inventory, "Goods", "ТОВАРЫ 2/30", UDim2.fromOffset(220, 24), UDim2.fromOffset(14, 48), palette.Text, 15, true)

local toolbar = frame(root, "Toolbar", UDim2.fromOffset(760, 62), UDim2.new(0.5, -380, 1, -78), palette.Background, 0.05, 16); stroke(toolbar, palette.Stroke, 1)
local toolbarButtons = {}
local toolbarData = { {"office","ОФИС","O"}, {"online","ИНТЕРНЕТ","I"}, {"production","ЛИНИИ","P"}, {"supply","СЫРЬЁ","S"}, {"fleet","ФЛОТ","F"}, {"tech","ПРОКАЧКИ","T"}, {"goals","КАМПАНИЯ","G"}, {"help","ПОМОЩЬ","H"} }
for index, entry in ipairs(toolbarData) do
	local item = button(toolbar, entry[1], entry[2], UDim2.fromOffset(86, 42), UDim2.fromOffset(10 + (index - 1) * 94, 10), palette.PanelLight, palette.Text, 11)
	toolbarButtons[entry[1]] = item
end

local toastFrame = frame(root, "Toast", UDim2.fromOffset(440, 52), UDim2.new(0.5, -220, 0, 102), palette.Background, 0.04, 14); toastFrame.Visible = false; stroke(toastFrame, palette.Teal, 1)
local toastText = text(toastFrame, "Text", "", UDim2.fromOffset(412, 40), UDim2.fromOffset(14, 6), palette.Text, 15, true, Enum.TextXAlignment.Center); toastText.TextWrapped = true

local scrim = frame(root, "Modal", UDim2.fromScale(1, 1), UDim2.fromScale(0, 0), palette.Background, 0.45); scrim.Visible = false; scrim.Active = true; scrim.ZIndex = 10
local panels = {}
local panelSizes = {}
local function panel(name, width, height, title, subtitle)
	local item = frame(scrim, name, UDim2.fromOffset(width, height), UDim2.fromScale(0.5, 0.5), palette.Panel, 0, 18); item.AnchorPoint = Vector2.new(0.5, 0.5); item.Visible = false; item.ZIndex = 11; stroke(item, palette.Stroke, 2)
	text(item, "Title", title, UDim2.new(1, -80, 0, 32), UDim2.fromOffset(20, 14), palette.Text, 23, true)
	if subtitle then local label = text(item, "Subtitle", subtitle, UDim2.new(1, -40, 0, 22), UDim2.fromOffset(20, 50), palette.Muted, 12); label.TextWrapped = true end
	local close = button(item, "Close", "×", UDim2.fromOffset(38, 32), UDim2.new(1, -52, 0, 14), palette.PanelLight, palette.Text, 22); close.ZIndex = 12
	panels[name] = item; panelSizes[name] = { width, height }; return item, close
end

local officePanel, closeOffice = panel("office", 620, 420, "ОФИС • ПРОДАЖИ", "Продавай товары сразу. Удалённый офис открывается в дереве прокачек.")
local officeRows = {}
for index, product in ipairs(Config.ProductOrder) do
	local row = frame(officePanel, product, UDim2.new(1, -40, 0, 78), UDim2.fromOffset(20, 88 + (index - 1) * 88), palette.PanelLight, 0, 12)
	local name = text(row, "Name", Config.Products[product].Name, UDim2.new(0.48, -10, 0, 24), UDim2.fromOffset(12, 8), palette.Text, 17, true)
	local info = text(row, "Info", "0 шт. • 0 ₽", UDim2.new(0.48, -10, 0, 20), UDim2.fromOffset(12, 38), palette.Muted, 13)
	local sell1 = button(row, "Sell1", "1", UDim2.fromOffset(44, 34), UDim2.new(1, -158, 0, 22), palette.Background, palette.Text, 13)
	local sell5 = button(row, "Sell5", "5", UDim2.fromOffset(44, 34), UDim2.new(1, -108, 0, 22), palette.Background, palette.Text, 13)
	local sellAll = button(row, "SellAll", "ВСЁ", UDim2.fromOffset(54, 34), UDim2.new(1, -58, 0, 22), palette.Amber, palette.Background, 12)
	sell1.Activated:Connect(function() action:FireServer("SellOffice", { product = product, quantity = 1 }) end)
	sell5.Activated:Connect(function() action:FireServer("SellOffice", { product = product, quantity = 5 }) end)
	sellAll.Activated:Connect(function() action:FireServer("SellOffice", { product = product, quantity = 0 }) end)
	officeRows[product] = { name = name, info = info, sell1 = sell1, sell5 = sell5, sellAll = sellAll }
end
local dailyButton = button(officePanel, "Daily", "ЕЖЕДНЕВНЫЙ БОНУС +150", UDim2.new(1, -40, 0, 38), UDim2.fromOffset(20, 360), palette.Teal, palette.Background, 14); dailyButton.Activated:Connect(function() action:FireServer("Daily", {}) end)

local onlinePanel, closeOnline = panel("online", 700, 470, "ИНТЕРНЕТ • ЗАКАЗЫ", "Товар резервируется, грузовик доставляет заказ и привозит оплату.")
local orderRows = {}
for index = 1, 3 do
	local row = frame(onlinePanel, "Order" .. index, UDim2.new(1, -40, 0, 100), UDim2.fromOffset(20, 88 + (index - 1) * 110), palette.PanelLight, 0, 12)
	local title = text(row, "Title", "Заказ", UDim2.new(1, -160, 0, 25), UDim2.fromOffset(12, 8), palette.Text, 17, true)
	local detail = text(row, "Detail", "", UDim2.new(1, -160, 0, 22), UDim2.fromOffset(12, 37), palette.Muted, 13)
	local timer = text(row, "Timer", "", UDim2.new(1, -160, 0, 20), UDim2.fromOffset(12, 64), palette.Teal, 12, true)
	local ship = button(row, "Ship", "ОТПРАВИТЬ", UDim2.fromOffset(120, 42), UDim2.new(1, -132, 0, 30), palette.Teal, palette.Background, 13)
	orderRows[index] = { row = row, title = title, detail = detail, timer = timer, ship = ship }
end
local orderRefreshText = text(onlinePanel, "Refresh", "Обновление заказов: 01:15", UDim2.new(1, -40, 0, 20), UDim2.fromOffset(20, 430), palette.Muted, 12, true)

local productionPanel, closeProduction = panel("production", 700, 470, "ПРОИЗВОДСТВО", "Сырьё списывается при постановке в очередь; готовый товар попадает на склад.")
local productionRows = {}
for index, product in ipairs(Config.ProductOrder) do
	local row = frame(productionPanel, product, UDim2.new(1, -40, 0, 100), UDim2.fromOffset(20, 88 + (index - 1) * 110), palette.PanelLight, 0, 12)
	local title = text(row, "Title", Config.Products[product].Name, UDim2.new(0.55, -10, 0, 24), UDim2.fromOffset(12, 8), palette.Text, 17, true)
	local recipe = text(row, "Recipe", "", UDim2.new(0.72, -10, 0, 22), UDim2.fromOffset(12, 35), palette.Muted, 12); recipe.TextWrapped = true
	local status = text(row, "Status", "", UDim2.new(0.72, -10, 0, 20), UDim2.fromOffset(12, 66), palette.Teal, 12, true)
	local bar = frame(row, "Bar", UDim2.new(0.40, 0, 0, 5), UDim2.fromOffset(12, 89), palette.Background, 0, 3)
	local fill = frame(bar, "Fill", UDim2.fromScale(0, 1), UDim2.fromScale(0, 0), palette.Amber, 0, 3)
	local plus1 = button(row, "Plus1", "+1", UDim2.fromOffset(52, 34), UDim2.new(1, -126, 0, 30), palette.Background, palette.Text, 13)
	local plus5 = button(row, "Plus5", "+5", UDim2.fromOffset(52, 34), UDim2.new(1, -64, 0, 30), palette.Amber, palette.Background, 13)
	plus1.Activated:Connect(function() action:FireServer("Produce", { product = product, quantity = 1 }) end)
	plus5.Activated:Connect(function() action:FireServer("Produce", { product = product, quantity = 5 }) end)
	productionRows[product] = { title = title, recipe = recipe, status = status, fill = fill, plus1 = plus1, plus5 = plus5 }
end
local autoProduction = button(productionPanel, "Auto", "АВТОПРОИЗВОДСТВО: ЗАКРЫТО", UDim2.new(1, -40, 0, 36), UDim2.fromOffset(20, 420), palette.PanelLight, palette.Muted, 13); autoProduction.Activated:Connect(function() action:FireServer("AutoProduction", {}) end)

local supplyPanel, closeSupply = panel("supply", 620, 420, "СЫРЬЁ • ЗАКУПКИ", "Грузовик едет к поставщику и возвращает сырьё на склад. Цена включает доставку.")
local supplyRows = {}
for index, resource in ipairs(Config.RawOrder) do
	local row = frame(supplyPanel, resource, UDim2.new(1, -40, 0, 78), UDim2.fromOffset(20, 88 + (index - 1) * 88), palette.PanelLight, 0, 12)
	local title = text(row, "Title", Config.Raw[resource].Name, UDim2.new(0.48, -10, 0, 24), UDim2.fromOffset(12, 8), palette.Text, 17, true)
	local info = text(row, "Info", "", UDim2.new(0.48, -10, 0, 20), UDim2.fromOffset(12, 38), palette.Muted, 13)
	local buttons = {}
	for j, quantity in ipairs({8,16,24}) do
		local item = button(row, "Buy" .. quantity, tostring(quantity), UDim2.fromOffset(48, 34), UDim2.new(1, -168 + (j - 1) * 56, 0, 22), palette.Background, palette.Text, 13)
		item.Activated:Connect(function() action:FireServer("Supply", { resource = resource, quantity = quantity }) end); buttons[quantity] = item
	end
	supplyRows[resource] = { title = title, info = info, buttons = buttons }
end
local autoSupply = button(supplyPanel, "Auto", "АВТОЗАКУПКА: ЗАКРЫТО", UDim2.new(1, -40, 0, 38), UDim2.fromOffset(20, 360), palette.PanelLight, palette.Muted, 13); autoSupply.Activated:Connect(function() action:FireServer("AutoSupply", {}) end)

local fleetPanel, closeFleet = panel("fleet", 700, 470, "ФЛОТ • ГРУЗОВИКИ", "Грузовики перевозят сырьё и интернет-заказы. В свободной машине можно сесть и ездить.")
local fleetRows = {}
for index = 1, 3 do
	local row = frame(fleetPanel, "Truck" .. index, UDim2.new(1, -40, 0, 100), UDim2.fromOffset(20, 88 + (index - 1) * 110), palette.PanelLight, 0, 12)
	local title = text(row, "Title", "Грузовик " .. index, UDim2.new(1, -190, 0, 25), UDim2.fromOffset(12, 8), palette.Text, 17, true)
	local status = text(row, "Status", "", UDim2.new(1, -190, 0, 22), UDim2.fromOffset(12, 40), palette.Muted, 13)
	local drive = button(row, "Drive", "СЕСТЬ", UDim2.fromOffset(76, 34), UDim2.new(1, -168, 0, 32), palette.Teal, palette.Background, 12)
	local back = button(row, "Back", "ВЕРНУТЬ", UDim2.fromOffset(76, 34), UDim2.new(1, -84, 0, 32), palette.Background, palette.Text, 11)
	drive.Activated:Connect(function() action:FireServer("Drive", { id = index }) end); back.Activated:Connect(function() action:FireServer("ReturnTruck", { id = index }) end)
	fleetRows[index] = { title = title, status = status, drive = drive, back = back }
end
local fleetHint = text(fleetPanel, "Hint", "Второй и третий грузовики открываются в дереве прокачек.", UDim2.new(1, -40, 0, 20), UDim2.fromOffset(20, 430), palette.Muted, 12, true)

local techPanel, closeTech = panel("tech", 860, 620, "ДЕРЕВО ПРОКАЧЕК", "Выбери улучшение, чтобы увидеть эффект и требования.")
local techScroll = Instance.new("ScrollingFrame"); techScroll.Name = "Tree"; techScroll.Size = UDim2.fromOffset(560, 500); techScroll.Position = UDim2.fromOffset(20, 88); techScroll.BackgroundColor3 = palette.Background; techScroll.BackgroundTransparency = 0.1; techScroll.BorderSizePixel = 0; techScroll.ScrollBarThickness = 6; techScroll.CanvasSize = UDim2.fromOffset(550, 520); techScroll.Parent = techPanel; corner(techScroll, 12); stroke(techScroll, palette.Stroke, 1)
local techDetail = frame(techPanel, "Detail", UDim2.fromOffset(240, 500), UDim2.fromOffset(600, 88), palette.PanelLight, 0, 12)
local techDetailName = text(techDetail, "Name", "Склад I", UDim2.fromOffset(212, 28), UDim2.fromOffset(14, 14), palette.Text, 19, true); techDetailName.TextWrapped = true
local techDetailDesc = text(techDetail, "Description", "", UDim2.fromOffset(212, 140), UDim2.fromOffset(14, 58), palette.Muted, 14); techDetailDesc.TextWrapped = true; techDetailDesc.TextYAlignment = Enum.TextYAlignment.Top
local techDetailReq = text(techDetail, "Requirements", "", UDim2.fromOffset(212, 90), UDim2.fromOffset(14, 210), palette.Muted, 13); techDetailReq.TextWrapped = true; techDetailReq.TextYAlignment = Enum.TextYAlignment.Top
local techDetailCost = text(techDetail, "Cost", "", UDim2.fromOffset(212, 28), UDim2.fromOffset(14, 320), palette.Amber, 18, true)
local techBuy = button(techDetail, "Buy", "КУПИТЬ", UDim2.fromOffset(212, 44), UDim2.fromOffset(14, 368), palette.Teal, palette.Background, 15)
local selectedTech = "warehouse1"
local techNodes = {}
local techLines = {}
local function line(parent, name, a, b, color)
	local dx, dy = b.X - a.X, b.Y - a.Y; local length = math.sqrt(dx * dx + dy * dy)
	local item = frame(parent, name, UDim2.fromOffset(length, 3), UDim2.fromOffset((a.X + b.X) / 2, (a.Y + b.Y) / 2), color, 0.15, 2); item.AnchorPoint = Vector2.new(0.5, 0.5); item.Rotation = math.deg(math.atan2(dy, dx)); item.ZIndex = 1; return item
end
for _, entry in ipairs(Config.Tech) do
	local node = button(techScroll, entry.Id, entry.Name, UDim2.fromOffset(160, 64), UDim2.fromOffset(10 + entry.X * 180, 10 + entry.Y * 78), palette.PanelLight, palette.Text, 13); node.ZIndex = 2
	node.Activated:Connect(function() selectedTech = entry.Id end)
	techNodes[entry.Id] = node
end
for _, entry in ipairs(Config.Tech) do
	for _, prerequisite in ipairs(entry.Requires) do
		local parent = Config.TechById[prerequisite]
		if parent then techLines[#techLines + 1] = { parent = parent, child = entry, item = line(techScroll, "Line_" .. prerequisite .. "_" .. entry.Id, Vector2.new(10 + parent.X * 180 + 80, 10 + parent.Y * 78 + 32), Vector2.new(10 + entry.X * 180 + 80, 10 + entry.Y * 78 + 32), palette.Stroke) } end
	end
end
techBuy.Activated:Connect(function() action:FireServer("BuyTech", { id = selectedTech }) end)

local goalsPanel, closeGoals = panel("goals", 700, 570, "КАМПАНИЯ • 12 ГЛАВ", "Цели выполняются автоматически; награда начисляется после главы.")
local campaignSummary = text(goalsPanel, "CampaignSummary", "Глава 1/12 • Первый рейс", UDim2.new(1, -40, 0, 24), UDim2.fromOffset(20, 80), palette.Amber, 16, true)
local chapterScroll = Instance.new("ScrollingFrame"); chapterScroll.Name = "Chapters"; chapterScroll.Size = UDim2.new(1, -40, 0, 372); chapterScroll.Position = UDim2.fromOffset(20, 114); chapterScroll.BackgroundColor3 = palette.Background; chapterScroll.BackgroundTransparency = 0.1; chapterScroll.BorderSizePixel = 0; chapterScroll.ScrollBarThickness = 6; chapterScroll.CanvasSize = UDim2.fromOffset(0, #Config.Chapters * 116); chapterScroll.Parent = goalsPanel; corner(chapterScroll, 12); stroke(chapterScroll, palette.Stroke, 1)
local chapterRows = {}
for index, chapter in ipairs(Config.Chapters) do
	local row = frame(chapterScroll, "Chapter" .. index, UDim2.new(1, -12, 0, 108), UDim2.fromOffset(6, 6 + (index - 1) * 116), palette.PanelLight, 0, 10)
	local title = text(row, "Title", tostring(index) .. ". " .. chapter.Name, UDim2.new(1, -115, 0, 23), UDim2.fromOffset(10, 3), palette.Text, 14, true)
	local reward = text(row, "Reward", "+" .. tostring(chapter.Reward) .. " ₽", UDim2.fromOffset(82, 23), UDim2.new(1, -92, 0, 3), palette.Amber, 12, true, Enum.TextXAlignment.Right)
	local goals = {}
	for goalIndex, goal in ipairs(chapter.Goals) do
		local label = text(row, "Goal" .. goalIndex, goal.Label, UDim2.new(1, -93, 0, 24), UDim2.fromOffset(10, 29 + (goalIndex - 1) * 24), palette.Muted, 12); label.TextWrapped = true
		local progress = text(row, "Progress" .. goalIndex, "0 / " .. tostring(goal.Target or 1), UDim2.fromOffset(64, 24), UDim2.new(1, -74, 0, 29 + (goalIndex - 1) * 24), palette.Muted, 11, true, Enum.TextXAlignment.Right)
		goals[goalIndex] = { label = label, progress = progress }
	end
	chapterRows[index] = { row = row, title = title, reward = reward, goals = goals }
end
local pauseButton = button(goalsPanel, "Pause", "ПАУЗА (Q)", UDim2.fromOffset(140, 36), UDim2.fromOffset(20, 506), palette.Amber, palette.Background, 13)
local campaignTime = text(goalsPanel, "Time", "00:00 / 60:00", UDim2.new(1, -190, 0, 36), UDim2.fromOffset(170, 506), palette.Teal, 14, true, Enum.TextXAlignment.Right)

local helpPanel, closeHelp = panel("help", 650, 450, "КАК ИГРАТЬ", "Цель: пройти 12 глав и построить логистическую компанию.")
local helpText = text(helpPanel, "Body", "1. В офисе продавай стартовые ящики или поставь их в очередь на линии.\n2. Закажи сырьё в меню «Сырьё»: грузовик привезёт его со склада поставщика.\n3. Производи ящики, мебель и электронику; сырьё расходуется при постановке в очередь.\n4. В офисе продавай сразу, а в интернете отправляй выгодные заказы грузовиками.\n5. Покупай улучшения: склад, новые линии, второй и третий грузовики, автоматизацию и контракты.\n6. В свободный грузовик можно сесть у парковки: WASD — движение, пробел — выйти.\n7. Кампания: 12 глав и минимум 60 минут активной игры. Пауза и потеря фокуса не считаются.\n\nКлавиши: O — офис, I — интернет, P — линии, S — сырьё, F — флот, T — прокачки, G — кампания, Q — пауза, H — помощь.", UDim2.new(1, -40, 0, 330), UDim2.fromOffset(20, 88), palette.Text, 15); helpText.TextWrapped = true; helpText.TextYAlignment = Enum.TextYAlignment.Top

local currentPanel = nil
local function openPanel(name)
	currentPanel = name
	for key, item in pairs(panels) do item.Visible = key == name end
	scrim.Visible = name ~= nil
end
for key, item in pairs(toolbarButtons) do item.Activated:Connect(function() openPanel(key) end) end
for _, close in ipairs({closeOffice,closeOnline,closeProduction,closeSupply,closeFleet,closeTech,closeGoals,closeHelp}) do close.Activated:Connect(function() openPanel(nil) end) end

local state = Rules.sanitizeProfile(nil, Config)
state.ready = false; state.plot = 1; state.level = 1; state.rawCap = Config.RawCapacity; state.goodsCap = Config.GoodsCapacity; state.dailyClaimed = false; state.orders = {}; state.orderRefresh = 0; state.market = {hot="crates",ends=0}; state.trucks = {}; state.active = true
local compact = false
local toastToken = 0
local soundOn = true
local focused = true
local paused = false
local lastViewedChapter = 0
local refreshUI

local function setActivity()
	local active = focused and not paused
	state.active = active
	action:FireServer("Activity", { active = active })
	if refreshUI then refreshUI() end
end
local function togglePause()
	paused = not paused
	setActivity()
end
pauseButton.Activated:Connect(togglePause)

local function playSound(name)
	if not soundOn then return end
	local template = audio:FindFirstChild(name)
	if not template then return end
	local sound = template:Clone(); sound.Parent = SoundService; sound:Play(); Debris:AddItem(sound, 3)
end
local function toast(message, kind)
	toastToken += 1; local token = toastToken; toastText.Text = message; toastFrame.Visible = true; toastFrame:FindFirstChildOfClass("UIStroke").Color = if kind == "warning" then palette.Red elseif kind == "success" then palette.Teal else palette.Amber
	task.delay(4, function() if token == toastToken then toastFrame.Visible = false end end)
end

local function recipeText(product)
	local parts = {}
	for _, resource in ipairs(Config.RawOrder) do local amount = Config.Products[product].Recipe[resource]; if amount then parts[#parts + 1] = tostring(amount) .. " " .. Config.Raw[resource].Name end end
	return table.concat(parts, " + ")
end

refreshUI = function()
	cashText.Text = money(state.money)
	levelText.Text = "УРОВЕНЬ " .. tostring(state.level)
	repText.Text = "РЕПУТАЦИЯ " .. tostring(state.rep) .. " • БАЗА " .. tostring(state.plot)
	local hot = Config.Products[state.market.hot] and Config.Products[state.market.hot].Name or "ЯЩИКИ"
	marketTitle.Text = "СПРОС: " .. string.upper(hot)
	marketTimer.Text = "+12% • " .. timeText(state.market.ends - Workspace:GetServerTimeNow())
	local rawTotal, goodsTotal = 0, 0
	for _, id in ipairs(Config.RawOrder) do rawTotal += state.raw[id] or 0 end
	for _, id in ipairs(Config.ProductOrder) do goodsTotal += state.goods[id] or 0 end
	rawText.Text = "СЫРЬЁ " .. tostring(rawTotal) .. "/" .. tostring(state.rawCap)
	goodsText.Text = "ТОВАРЫ " .. tostring(goodsTotal) .. "/" .. tostring(state.goodsCap)
	local chapter = Config.Chapters[state.chapter] or Config.Chapters[1]
	local done = 0
	for _, goal in ipairs(chapter.Goals) do if Rules.goalProgress(state, goal, Config) >= (goal.Target or 1) then done += 1 end end
	mission.Caption.Text = if state.finished then "КАМПАНИЯ ПРОЙДЕНА" else "ГЛАВА " .. tostring(state.chapter) .. "/" .. tostring(#Config.Chapters)
	missionTitle.Text = if state.finished then "Логистика: завершено!" else chapter.Name
	missionProgress.Text = if state.finished then (if compact then "Свободная игра" else "Можно продолжать свободную игру") else tostring(done) .. "/" .. tostring(#chapter.Goals) .. " целей • +" .. tostring(chapter.Reward) .. " ₽"
	local clock = activeTimeText(state.playTime) .. " / " .. activeTimeText(Config.CampaignSeconds)
	missionTime.Text = if state.finished then clock .. " • завершено" elseif not state.active then clock .. " • пауза" else clock .. " • активная игра"
	campaignSummary.Text = if state.finished then "Кампания пройдена • свободная игра" else "Глава " .. tostring(state.chapter) .. "/" .. tostring(#Config.Chapters) .. " • " .. chapter.Name
	campaignTime.Text = clock .. (if state.finished then " • готово" elseif not state.active then " • пауза" else "")
	pauseButton.Text = if state.active then "ПАУЗА (Q)" else "ПРОДОЛЖИТЬ (Q)"
	pauseButton.BackgroundColor3 = if state.active then palette.Amber else palette.Teal
	for _, product in ipairs(Config.ProductOrder) do
		local row = officeRows[product]; local stock = state.goods[product] or 0
		row.info.Text = tostring(stock) .. " шт. • " .. money(Rules.officePrice(state, product, state.market, Config)) .. " за шт."
		row.sell1.AutoButtonColor = stock >= 1; row.sell5.AutoButtonColor = stock >= 5; row.sellAll.AutoButtonColor = stock > 0
		local production = productionRows[product]; local line = state.production[product] or {queue=0,progress=0}
		production.recipe.Text = recipeText(product) .. " • " .. tostring(Config.Products[product].Time) .. "с"
		local unlocked = Rules.productUnlocked(state, product)
		production.status.Text = if not unlocked then "ЗАКРЫТО • открой в дереве" else "Очередь: " .. tostring(line.queue) .. " • готово: " .. tostring(stock)
		production.fill.Size = UDim2.fromScale(math.clamp(line.progress / Rules.cycleTime(state, product, Config), 0, 1), 1)
		production.plus1.AutoButtonColor = unlocked; production.plus5.AutoButtonColor = unlocked
	end
	dailyButton.Text = if state.dailyClaimed then "БОНУС ПОЛУЧЕН" else "ЕЖЕДНЕВНЫЙ БОНУС +150"
	dailyButton.BackgroundColor3 = if state.dailyClaimed then palette.PanelLight else palette.Teal
	for index, row in ipairs(orderRows) do
		local order = state.orders[index]
		if order then
			row.title.Text = Config.Products[order.product].Name .. " ×" .. tostring(order.quantity) .. (if order.premium then " • ПРЕМИУМ" else "")
			row.detail.Text = (Config.CityNames[order.city] or "Центральный") .. " • " .. money(order.price) .. " • на складе: " .. tostring(state.goods[order.product] or 0)
			row.timer.Text = if order.taken then "УЖЕ ОТПРАВЛЕН" else "Осталось: " .. timeText(order.expires - Workspace:GetServerTimeNow())
			row.ship.Text = if order.taken then "В РЕЙСЕ" else "ОТПРАВИТЬ"
			row.ship.AutoButtonColor = not order.taken and (state.goods[order.product] or 0) >= order.quantity
			if not row.connected then row.connected = true; row.ship.Activated:Connect(function() local current = state.orders[index]; if current and not current.taken then action:FireServer("ShipOrder", { id = current.id }) end end) end
		else row.title.Text = "Заказ появится"; row.detail.Text = "Обновление каждые 75 секунд"; row.timer.Text = ""; row.ship.AutoButtonColor = false end
	end
	orderRefreshText.Text = "Обновление заказов: " .. timeText(state.orderRefresh - Workspace:GetServerTimeNow())
	for _, resource in ipairs(Config.RawOrder) do
		local row = supplyRows[resource]
		row.info.Text = tostring(state.raw[resource] or 0) .. " шт. • " .. money(Config.Raw[resource].Price) .. "/шт. +15 доставка"
		for quantity, item in pairs(row.buttons) do item.AutoButtonColor = quantity <= Rules.truckCapacity(state, Config) end
	end
	autoProduction.Text = if Rules.has(state, "automation") then (if state.settings.autoProduction then "АВТОПРОИЗВОДСТВО: ВКЛ" else "АВТОПРОИЗВОДСТВО: ВЫКЛ") else "АВТОПРОИЗВОДСТВО: ЗАКРЫТО"
	autoSupply.Text = if Rules.has(state, "autoSupply") then (if state.settings.autoSupply then "АВТОЗАКУПКА: ВКЛ" else "АВТОЗАКУПКА: ВЫКЛ") else "АВТОЗАКУПКА: ЗАКРЫТО"
	for index, row in ipairs(fleetRows) do
		local truck = state.trucks[index]
		if not truck or not truck.owned then row.status.Text = "ЗАКРЫТО • купи в дереве прокачек"; row.drive.AutoButtonColor = false; row.back.AutoButtonColor = false
		else
			local status = truck.status
			if status == "idle" then row.status.Text = "НА БАЗЕ • свободен" elseif status == "manual" then row.status.Text = "УПРАВЛЕНИЕ ИГРОКОМ" elseif string.sub(status,1,6) == "supply" then row.status.Text = "СЫРЬЁ • " .. (if truck.job and truck.job.resource then Config.Raw[truck.job.resource].Name else "в пути") elseif string.sub(status,1,6) == "online" then row.status.Text = "ИНТЕРНЕТ • " .. (if truck.job and truck.job.city then Config.CityNames[truck.job.city] or "в пути" else "в пути") else row.status.Text = status end
			row.drive.AutoButtonColor = status == "idle"; row.back.AutoButtonColor = status == "idle" or status == "manual"
		end
	end
	for _, entry in ipairs(Config.Tech) do
		local node = techNodes[entry.Id]
		local owned = Rules.has(state, entry.Id)
		local available = true
		for _, prerequisite in ipairs(entry.Requires) do if not Rules.has(state, prerequisite) then available = false; break end end
		node.Text = entry.Name .. "\n" .. (if owned then "КУПЛЕНО" else money(entry.Cost))
		node.BackgroundColor3 = if owned then palette.Teal elseif available then palette.PanelLight else palette.Background
		node.TextColor3 = if owned then palette.Background elseif available then palette.Text else palette.Muted
		if entry.Id == selectedTech then node.BackgroundColor3 = palette.Amber; node.TextColor3 = palette.Background end
	end
	local selected = Config.TechById[selectedTech]
	if selected then
		techDetailName.Text = selected.Name; techDetailDesc.Text = selected.Description; techDetailCost.Text = money(selected.Cost)
		local requirements = {}
		for _, id in ipairs(selected.Requires) do requirements[#requirements + 1] = Config.TechById[id].Name end
		techDetailReq.Text = if #requirements == 0 then "Требований нет." else "Требуется: " .. table.concat(requirements, ", ")
		local ok, message = Rules.techStatus(state, selectedTech, Config)
		techBuy.Text = if Rules.has(state, selectedTech) then "КУПЛЕНО" elseif ok then "КУПИТЬ" else string.upper(message)
		techBuy.BackgroundColor3 = if ok then palette.Teal else palette.PanelLight
		techBuy.TextColor3 = if ok then palette.Background else palette.Muted
		techBuy.AutoButtonColor = ok
	end
	for index, entry in ipairs(Config.Chapters) do
		local row = chapterRows[index]; local complete = state.finished or index < state.chapter; local current = index == state.chapter and not state.finished
		row.row.BackgroundColor3 = if current then palette.PanelLight else palette.Background
		row.title.TextColor3 = if complete then palette.Teal elseif current then palette.Amber else palette.Muted
		row.reward.Text = if complete then "✓ " .. tostring(entry.Reward) .. " ₽" else "+" .. tostring(entry.Reward) .. " ₽"
		for goalIndex, goal in ipairs(entry.Goals) do
			local item = row.goals[goalIndex]; local value = if complete then (goal.Target or 1) elseif current or goal.Type == "time" then Rules.goalProgress(state, goal, Config) else 0
			local met = value >= (goal.Target or 1)
			local progress = if goal.Type == "tech" then (if met then "✓" else "—") elseif goal.Type == "time" then activeTimeText(value) .. "/" .. activeTimeText(goal.Target) else tostring(math.floor(value)) .. "/" .. tostring(goal.Target)
			item.progress.Text = progress; item.label.TextColor3 = if met then palette.Teal elseif current then palette.Text else palette.Muted; item.progress.TextColor3 = if met then palette.Teal elseif current then palette.Amber else palette.Muted
		end
	end
	if lastViewedChapter ~= state.chapter then
		lastViewedChapter = state.chapter
		chapterScroll.CanvasPosition = Vector2.new(0, math.max(0, (state.chapter - 1) * 116))
	end
end

local function layout()
	local camera = Workspace.CurrentCamera
	local size = if camera then camera.ViewportSize else Vector2.new(1280,720)
	compact = size.X < 850
	if compact then
		local brandWidth = math.min(180, (size.X - 24) / 2); local statsWidth = math.min(170, (size.X - 24) / 2)
		brand.Size = UDim2.fromOffset(brandWidth, 62); brand.Position = UDim2.fromOffset(10, 8); brand.Title.Size = UDim2.fromOffset(brandWidth - 38, 26); brand.Title.TextSize = if size.X < 360 then 12 else 15; brand.Subtitle.Size = UDim2.fromOffset(brandWidth - 38, 18); brand.Subtitle.TextSize = 9
		statsFrame.Size = UDim2.fromOffset(statsWidth, 62); statsFrame.Position = UDim2.new(1, -statsWidth - 10, 0, 8); cashText.Size = UDim2.fromOffset(statsWidth - 28, 28); cashText.TextSize = 21; levelText.Position = UDim2.fromOffset(14, 38); levelText.Size = UDim2.fromOffset(statsWidth - 28, 16); levelText.TextSize = 10; repText.Visible = false
		marketFrame.Visible = false; mission.Visible = true; inventory.Visible = false
		local missionWidth = math.min(360, size.X - 20); mission.Size = UDim2.fromOffset(missionWidth, 58); mission.Position = UDim2.new(0.5, -missionWidth / 2, 0, 78); mission.Caption.Visible = false
		missionTitle.Size = UDim2.fromOffset(missionWidth - 20, 22); missionTitle.Position = UDim2.fromOffset(10, 4); missionTitle.TextSize = 13
		missionProgress.Size = UDim2.fromOffset(missionWidth / 2 - 15, 18); missionProgress.Position = UDim2.fromOffset(10, 30); missionProgress.TextSize = 10
		missionTime.Size = UDim2.fromOffset(missionWidth / 2 - 15, 18); missionTime.Position = UDim2.fromOffset(missionWidth / 2 + 4, 30); missionTime.TextSize = 10; missionTime.TextXAlignment = Enum.TextXAlignment.Right
		local toolbarWidth = math.min(360, size.X - 20); local buttonWidth = (toolbarWidth - 44) / 4
		toolbar.Size = UDim2.fromOffset(toolbarWidth, 108); toolbar.Position = UDim2.new(0.5, -toolbarWidth / 2, 1, -120)
		for index, entry in ipairs(toolbarData) do local item = toolbarButtons[entry[1]]; local col=(index-1)%4; local row=math.floor((index-1)/4); item.Size=UDim2.fromOffset(buttonWidth,40); item.Position=UDim2.fromOffset(10+col*(buttonWidth+8),10+row*48); item.TextSize=10 end
		local toastWidth = math.min(340, size.X - 20); toastFrame.Size=UDim2.fromOffset(toastWidth,48); toastFrame.Position=UDim2.new(0.5,-toastWidth/2,0,144); toastText.Size=UDim2.fromOffset(toastWidth-28,36); toastText.TextSize=13
	else
		brand.Size=UDim2.fromOffset(240,72); brand.Position=UDim2.fromOffset(16,12); brand.Title.Size=UDim2.fromOffset(205,28); brand.Title.TextSize=19; brand.Subtitle.Size=UDim2.fromOffset(205,20); brand.Subtitle.TextSize=11
		statsFrame.Size=UDim2.fromOffset(330,72); statsFrame.Position=UDim2.new(0.5,-165,0,12); cashText.Size=UDim2.fromOffset(155,32); cashText.TextSize=26; levelText.Position=UDim2.fromOffset(180,8); levelText.Size=UDim2.fromOffset(135,22); levelText.TextSize=14; repText.Visible=true
		marketFrame.Visible=true; mission.Visible=true; inventory.Visible=true
		mission.Size=UDim2.fromOffset(250,132); mission.Position=UDim2.fromOffset(16,94); mission.Caption.Visible=true
		missionTitle.Size=UDim2.fromOffset(220,28); missionTitle.Position=UDim2.fromOffset(14,29); missionTitle.TextSize=18
		missionProgress.Size=UDim2.fromOffset(220,20); missionProgress.Position=UDim2.fromOffset(14,62); missionProgress.TextSize=13
		missionTime.Size=UDim2.fromOffset(220,20); missionTime.Position=UDim2.fromOffset(14,94); missionTime.TextSize=12; missionTime.TextXAlignment=Enum.TextXAlignment.Left
		toolbar.Size=UDim2.fromOffset(760,62); toolbar.Position=UDim2.new(0.5,-380,1,-78)
		for index, entry in ipairs(toolbarData) do local item=toolbarButtons[entry[1]]; item.Size=UDim2.fromOffset(86,42); item.Position=UDim2.fromOffset(10+(index-1)*94,10); item.TextSize=11 end
		toastFrame.Size=UDim2.fromOffset(440,52); toastFrame.Position=UDim2.new(0.5,-220,0,102); toastText.Size=UDim2.fromOffset(412,40); toastText.TextSize=15
	end
	for name, item in pairs(panels) do
		local base = panelSizes[name]; local width = if compact then 360 else base[1]; local height = base[2]
		item.Size=UDim2.fromOffset(width,height); item.Position=UDim2.fromScale(0.5,0.5)
		local scale = item:FindFirstChildOfClass("UIScale") or Instance.new("UIScale"); scale.Parent=item; scale.Scale=math.min(1,(size.Y-70)/height,(size.X-24)/width)
	end
	for _, row in ipairs(chapterRows) do
		row.title.TextSize = if compact then 12 else 14
		for _, item in ipairs(row.goals) do item.label.TextSize = if compact then 11 else 12 end
	end
	campaignSummary.TextSize = if compact then 13 else 16
	campaignTime.TextSize = if compact then 11 else 14
	if compact then
		techScroll.Size=UDim2.fromOffset(320,340); techScroll.Position=UDim2.fromOffset(20,88); techScroll.CanvasSize=UDim2.fromOffset(330,520)
		techDetail.Size=UDim2.fromOffset(320,150); techDetail.Position=UDim2.fromOffset(20,440)
		techDetailName.Size=UDim2.fromOffset(292,24); techDetailName.Position=UDim2.fromOffset(14,8); techDetailName.TextSize=16
		techDetailDesc.Size=UDim2.fromOffset(292,52); techDetailDesc.Position=UDim2.fromOffset(14,36); techDetailDesc.TextSize=12
		techDetailReq.Visible=false; techDetailCost.Position=UDim2.fromOffset(14,94); techDetailCost.Size=UDim2.fromOffset(130,24); techDetailCost.TextSize=15
		techBuy.Position=UDim2.fromOffset(160,88); techBuy.Size=UDim2.fromOffset(146,38); techBuy.TextSize=12
		for _, entry in ipairs(Config.Tech) do local node=techNodes[entry.Id]; node.Size=UDim2.fromOffset(100,64); node.Position=UDim2.fromOffset(8+entry.X*108,10+entry.Y*78); node.TextSize=11 end
		for _, connection in ipairs(techLines) do local a,b=connection.parent,connection.child; local dx=(8+b.X*108+50)-(8+a.X*108+50); local dy=(10+b.Y*78+32)-(10+a.Y*78+32); connection.item.Size=UDim2.fromOffset(math.sqrt(dx*dx+dy*dy),3); connection.item.Position=UDim2.fromOffset((8+a.X*108+50)+(dx/2),(10+a.Y*78+32)+(dy/2)); connection.item.Rotation=math.deg(math.atan2(dy,dx)) end
	else
		techScroll.Size=UDim2.fromOffset(560,500); techScroll.Position=UDim2.fromOffset(20,88); techScroll.CanvasSize=UDim2.fromOffset(550,520)
		techDetail.Size=UDim2.fromOffset(240,500); techDetail.Position=UDim2.fromOffset(600,88)
		techDetailName.Size=UDim2.fromOffset(212,28); techDetailName.Position=UDim2.fromOffset(14,14); techDetailName.TextSize=19
		techDetailDesc.Size=UDim2.fromOffset(212,140); techDetailDesc.Position=UDim2.fromOffset(14,58); techDetailDesc.TextSize=14
		techDetailReq.Visible=true; techDetailReq.Position=UDim2.fromOffset(14,210); techDetailReq.Size=UDim2.fromOffset(212,90)
		techDetailCost.Position=UDim2.fromOffset(14,320); techDetailCost.Size=UDim2.fromOffset(212,28); techDetailCost.TextSize=18
		techBuy.Position=UDim2.fromOffset(14,368); techBuy.Size=UDim2.fromOffset(212,44); techBuy.TextSize=15
		for _, entry in ipairs(Config.Tech) do local node=techNodes[entry.Id]; node.Size=UDim2.fromOffset(160,64); node.Position=UDim2.fromOffset(10+entry.X*180,10+entry.Y*78); node.TextSize=13 end
		for _, connection in ipairs(techLines) do local a,b=connection.parent,connection.child; local dx=(10+b.X*180+80)-(10+a.X*180+80); local dy=(10+b.Y*78+32)-(10+a.Y*78+32); connection.item.Size=UDim2.fromOffset(math.sqrt(dx*dx+dy*dy),3); connection.item.Position=UDim2.fromOffset((10+a.X*180+80)+(dx/2),(10+a.Y*78+32)+(dy/2)); connection.item.Rotation=math.deg(math.atan2(dy,dx)) end
	end
	refreshUI()
end

stateEvent.OnClientEvent:Connect(function(data) if type(data)=="table" then for key,value in pairs(data) do state[key]=value end; refreshUI() end end)
fxEvent.OnClientEvent:Connect(function(kind,data)
	if kind=="Toast" then toast(data.text,data.kind)
	elseif kind=="Open" then openPanel(data.panel)
	elseif kind=="Sale" then playSound("Sale")
	elseif kind=="Dispatch" then playSound("Dispatch")
	elseif kind=="Upgrade" then playSound("Upgrade")
	elseif kind=="Produced" then playSound("Click") end
end)

UserInputService.InputBegan:Connect(function(input,processed)
	if processed then return end
	local key=input.KeyCode
	if key==Enum.KeyCode.Escape then openPanel(nil)
	elseif key==Enum.KeyCode.O then openPanel("office")
	elseif key==Enum.KeyCode.I then openPanel("online")
	elseif key==Enum.KeyCode.P then openPanel("production")
	elseif key==Enum.KeyCode.S then openPanel("supply")
	elseif key==Enum.KeyCode.F then openPanel("fleet")
	elseif key==Enum.KeyCode.T then openPanel("tech")
	elseif key==Enum.KeyCode.G then openPanel("goals")
	elseif key==Enum.KeyCode.Q then togglePause()
	elseif key==Enum.KeyCode.H then openPanel("help") end
end)
UserInputService.WindowFocusReleased:Connect(function() focused = false; setActivity() end)
UserInputService.WindowFocused:Connect(function() focused = true; setActivity() end)

local uiTimer=0
RunService.RenderStepped:Connect(function(dt)
	uiTimer+=dt
	if uiTimer>=0.5 then uiTimer=0; if state.ready then refreshUI() end end
end)
local camera=Workspace.CurrentCamera
if camera then camera:GetPropertyChangedSignal("ViewportSize"):Connect(layout) end
layout(); action:FireServer("Sync",{})
