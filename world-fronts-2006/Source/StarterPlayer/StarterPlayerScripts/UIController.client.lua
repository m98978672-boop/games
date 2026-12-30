--!strict
-- World Fronts: 2006 — StarterPlayerScripts/UIController.client.lua
-- Основной HUD и общие панели (карта, территория, журнал, главное меню), стиль 2006.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local Formatters = require(ReplicatedStorage.Shared.Formatters)
local StateStore = require(script.Parent:WaitForChild("StateStore"))
local UIBuilder = require(script.Parent:WaitForChild("UIBuilder"))

local Theme = UIBuilder.Theme
local player = Players.LocalPlayer
local root = UIBuilder.ensureRoot()

local RESOURCE_ORDER = Config.RESOURCES
local RESOURCE_ICONS = {
	Gold = "¤", Food = "≈", Materials = "▤", Fuel = "⛽", Energy = "⚡", Oil = "◍", RareMetals = "♦",
}

-- Контейнеры HUD могут прийти из .rbxlx: переиспользуем, очищая динамических детей
local function hudContainer(name: string, size: UDim2, pos: UDim2): Frame
	local existing = root:FindFirstChild(name)
	if existing ~= nil and existing:IsA("Frame") then
		for _, child in ipairs(existing:GetChildren()) do
			child:Destroy()
		end
		existing.Size = size
		existing.Position = pos
		existing.BackgroundColor3 = Theme.bg
		existing.BorderSizePixel = 0
		existing.Visible = true
		existing.ZIndex = 1
		return existing
	end
	local created = UIBuilder.frame(root, name, size, pos, Theme.bg)
	created.BorderSizePixel = 0
	return created
end

-- ============================ ВЕРХНЯЯ ПАНЕЛЬ ============================
local topBar = hudContainer("TopBar", UDim2.new(1, 0, 0, 56), UDim2.new(0, 0, 0, 0))

local nationLabel = UIBuilder.label(topBar, "—", UDim2.new(0, 280, 0, 20), UDim2.new(0, 10, 0, 6), 16)
nationLabel.Font = Theme.fontBold
nationLabel.TextColor3 = Theme.accent

local swatch = Instance.new("Frame")
swatch.Name = "Swatch"
swatch.Size = UDim2.new(0, 12, 0, 12)
swatch.Position = UDim2.new(0, 292, 0, 10)
swatch.BackgroundColor3 = Color3.fromRGB(140, 140, 140)
swatch.BorderSizePixel = 1
swatch.BorderColor3 = Theme.border
swatch.Parent = topBar

local stateLabel = UIBuilder.label(topBar, "", UDim2.new(0, 320, 0, 18), UDim2.new(0, 10, 0, 28), 13)
stateLabel.TextColor3 = Theme.textDim

-- Полоса ресурсов
local resourceBar = Instance.new("Frame")
resourceBar.Name = "ResourceBar"
resourceBar.BackgroundTransparency = 1
resourceBar.Size = UDim2.new(1, -680, 0, 22)
resourceBar.Position = UDim2.new(0, 330, 0, 4)
resourceBar.Parent = topBar
local resourceLayout = Instance.new("UIListLayout")
resourceLayout.FillDirection = Enum.FillDirection.Horizontal
resourceLayout.Padding = UDim.new(0, 10)
resourceLayout.Parent = resourceBar

local resourceLabels: { [string]: TextLabel } = {}
for _, key in ipairs(RESOURCE_ORDER) do
	local cell = Instance.new("Frame")
	cell.BackgroundTransparency = 1
	cell.Size = UDim2.new(0, 92, 0, 22)
	cell.Parent = resourceBar
	local lbl = UIBuilder.label(cell, (RESOURCE_ICONS[key] or "•") .. " 0", UDim2.new(1, 0, 1, 0), UDim2.new(0, 0, 0, 0), 13)
	lbl.Font = Theme.fontBold
	resourceLabels[key] = lbl
	local delta = UIBuilder.label(cell, "+0", UDim2.new(0, 40, 0, 14), UDim2.new(0, 0, 0, 8), 11)
	delta.Name = "Delta"
	delta.TextColor3 = Theme.good
	lbl.TextYAlignment = Enum.TextYAlignment.Top
end

-- Сводка
local summaryLabel = UIBuilder.label(topBar, "", UDim2.new(1, -340, 0, 20), UDim2.new(1, -340, 0, 6), 13)
summaryLabel.TextXAlignment = Enum.TextXAlignment.Right

local balanceLabel = UIBuilder.label(topBar, "", UDim2.new(1, -340, 0, 18), UDim2.new(1, -340, 0, 28), 13)
balanceLabel.TextXAlignment = Enum.TextXAlignment.Right
balanceLabel.TextColor3 = Theme.textDim

-- ============================ ЛЕВАЯ ПАНЕЛЬ КНОПОК ============================
local tabBar = hudContainer("TabBar", UDim2.new(0, 96, 0, 250), UDim2.new(0, 10, 0, 66))

local TABS = {
	{ key = "map", title = "MAP" },
	{ key = "army", title = "ARMY" },
	{ key = "build", title = "BUILD" },
	{ key = "diplo", title = "DIPLO" },
	{ key = "proposals", title = "ORDERS" },
	{ key = "advisor", title = "ADVISOR" },
	{ key = "log", title = "LOG" },
}

for i, tab in ipairs(TABS) do
	local btn = UIBuilder.button(tabBar, tab.title, UDim2.new(1, -8, 0, 30), UDim2.new(0, 4, 0, (i - 1) * 34), function()
		UIBuilder.togglePanel(tab.key)
	end)
	btn.TextXAlignment = Enum.TextXAlignment.Center
end

-- Подсказка внизу
local hintBar = hudContainer("HintBar", UDim2.new(0, 520, 0, 24), UDim2.new(0, 112, 1, -34))
local hintLabel = UIBuilder.label(hintBar, "ЛКМ — выбрать территорию · ПКМ — панорамирование · колесо — зум · WASD/QE — камера", UDim2.new(1, -10, 1, 0), UDim2.new(0, 8, 0, 0), 12)
hintLabel.TextColor3 = Theme.textDim

local function hint(text: string, bad: boolean?)
	hintLabel.Text = text
	hintLabel.TextColor3 = bad and Theme.bad or Theme.textDim
end
UIBuilder.hint = hint

-- Позиция территории по серверной модели в Workspace (клиент не владеет данными)
local function territoryPosition(id: number): Vector3?
	local workspace = game:GetService("Workspace")
	local world = workspace:FindFirstChild("World")
	if world == nil then return nil end
	local folder = world:FindFirstChild("Territories")
	if folder == nil then return nil end
	local part = folder:FindFirstChild("Territory_" .. tostring(id))
	if part ~= nil and part:IsA("BasePart") then return part.Position end
	return nil
end

-- ============================ ПАНЕЛЬ КАРТЫ ============================
local mapPanel = UIBuilder.panel("WORLD MAP — 2006", "map", UDim2.new(0, 420, 0, 400))
mapPanel.Position = UDim2.new(0, 112, 0, 66)
local mapBody = mapPanel:FindFirstChild("Body") :: Frame
local mapScroller = UIBuilder.scroller(mapBody, "Territories", UDim2.new(1, 0, 1, -70), UDim2.new(0, 0, 0, 0))
local mapHint = UIBuilder.label(mapBody, "Клик по территории на карте или в списке ниже.", UDim2.new(1, 0, 0, 18), UDim2.new(0, 0, 1, -66), 12)
mapHint.TextColor3 = Theme.textDim
UIBuilder.button(mapBody, "Центр на моей столице", UDim2.new(0, 190, 0, 24), UDim2.new(0, 0, 1, -40), function()
	local me = StateStore.me()
	if me == nil or me.territories == nil or #me.territories == 0 then
		hint("Нет территорий", true)
		return
	end
	local id = me.territories[1]
	UIBuilder.fire("RequestFocusTerritory", id)
	local pos = territoryPosition(id)
	if pos ~= nil then
		require(script.Parent:WaitForChild("RtsCamera")).focusOn(pos, 220)
	end
end)
UIBuilder.button(mapBody, "Показать всё", UDim2.new(0, 120, 0, 24), UDim2.new(0, 198, 1, -40), function()
	local RtsCamera = require(script.Parent:WaitForChild("RtsCamera"))
	RtsCamera.focus = Vector3.new(-20, 0, -20)
	RtsCamera.distance = 480
end)

-- ============================ ПАНЕЛЬ ТЕРРИТОРИИ ============================
local territoryPanel = UIBuilder.panel("TERRITORY", "territory", UDim2.new(0, 470, 0, 430))
territoryPanel.Position = UDim2.new(1, -482, 0, 66)
local terrBody = territoryPanel:FindFirstChild("Body") :: Frame
local terrTitle = UIBuilder.label(terrBody, "Территория не выбрана", UDim2.new(1, 0, 0, 22), UDim2.new(0, 0, 0, 0), 15)
terrTitle.Font = Theme.fontBold
local terrInfo = UIBuilder.label(terrBody, "", UDim2.new(1, 0, 1, -110), UDim2.new(0, 0, 0, 26), 13)
terrInfo.TextYAlignment = Enum.TextYAlignment.Top
terrInfo.TextWrapped = true
local terrActions = Instance.new("Frame")
terrActions.Name = "Actions"
terrActions.BackgroundTransparency = 1
terrActions.Size = UDim2.new(1, 0, 0, 76)
terrActions.Position = UDim2.new(0, 0, 1, -78)
terrActions.Parent = terrBody

local attackBtn = UIBuilder.button(terrActions, "АТАКОВАТЬ ближайшей армией", UDim2.new(0, 230, 0, 26), UDim2.new(0, 0, 0, 0), function()
	local id = UIBuilder.selectedId
	local me = StateStore.me()
	if id == nil or me == nil or me.armies == nil or #me.armies == 0 then
		hint("Нет армии для атаки", true)
		return
	end
	UIBuilder.fire("ArmyOrder", me.armies[1].id, id, "Attack")
end)
attackBtn.TextColor3 = Theme.warn

local moveBtn = UIBuilder.button(terrActions, "ПЕРЕМЕСТИТЬ армию", UDim2.new(0, 200, 0, 26), UDim2.new(0, 0, 0, 32), function()
	local id = UIBuilder.selectedId
	local me = StateStore.me()
	if id == nil or me == nil or me.armies == nil or #me.armies == 0 then
		hint("Нет армии для перемещения", true)
		return
	end
	UIBuilder.fire("ArmyOrder", me.armies[1].id, id, "Move")
end)

local focusBtn = UIBuilder.button(terrActions, "К АРМИИ", UDim2.new(0, 190, 0, 26), UDim2.new(0, 0, 0, 64), function()
	local id = UIBuilder.selectedId
	if id == nil then return end
	UIBuilder.fire("RequestFocusTerritory", id)
	UIBuilder.togglePanel("army")
end)

-- ============================ ЖУРНАЛ СОБЫТИЙ ============================
local logPanel = UIBuilder.panel("EVENT LOG", "log", UDim2.new(0, 470, 0, 400))
logPanel.Position = UDim2.new(0.5, -235, 1, -440)
local logBody = logPanel:FindFirstChild("Body") :: Frame
local logScroller = UIBuilder.scroller(logBody, "Events", UDim2.new(1, 0, 1, 0), UDim2.new(0, 0, 0, 0))

-- ============================ ГЛАВНОЕ МЕНЮ / РЕЗУЛЬТАТЫ ============================
local menu = hudContainer("MainMenu", UDim2.new(0, 460, 0, 240), UDim2.new(0.5, -230, 0.5, -120))
menu.Visible = false
local menuTitle = UIBuilder.label(menu, Config.GAME_NAME, UDim2.new(1, -20, 0, 30), UDim2.new(0, 10, 0, 12), 22)
menuTitle.Font = Theme.fontBold
menuTitle.TextXAlignment = Enum.TextXAlignment.Center
menuTitle.TextColor3 = Theme.accent
local menuText = UIBuilder.label(menu, "", UDim2.new(1, -24, 1, -100), UDim2.new(0, 12, 0, 48), 14)
menuText.TextWrapped = true
menuText.TextYAlignment = Enum.TextYAlignment.Top
local menuBtn = UIBuilder.button(menu, "В БОЙ", UDim2.new(0, 160, 0, 30), UDim2.new(0.5, -80, 1, -44), function()
	menu.Visible = false
end)

-- ============================ ОБНОВЛЕНИЕ ============================
local lastLogId = nil

local function paintDelta(label: TextLabel, value: number)
	label.Text = (value >= 0 and "+" or "") .. tostring(value)
	label.TextColor3 = value >= 0 and Theme.good or Theme.bad
end

local function refreshHUD(snapshot: any)
	local me = snapshot ~= nil and snapshot.me or nil
	if me == nil then
		nationLabel.Text = "Подключение к серверу..."
		return
	end
	nationLabel.Text = me.name
	swatch.BackgroundColor3 = me.color
	local worldState = snapshot.state ~= nil and snapshot.state.state or "?"
	stateLabel.Text = string.format("State: %s · Influence: %d · Rep: %d · Territories: %d · Army: %d/%d",
		tostring(worldState), me.influence or 0, me.reputation or 0, #(me.territories or {}), me.armyCount or 0, me.armyLimit or 0)
	for _, key in ipairs(RESOURCE_ORDER) do
		local lbl = resourceLabels[key]
		local amount = (me.resources or {})[key] or 0
		local delta = me.income ~= nil and (me.income[key] or 0) or 0
		lbl.Text = string.format("%s %d", RESOURCE_ICONS[key] or "•", amount)
		local deltaLbl = lbl.Parent:FindFirstChild("Delta")
		if deltaLbl ~= nil and deltaLbl:IsA("TextLabel") then
			paintDelta(deltaLbl, delta)
		end
	end
	local netGold = me.income ~= nil and (me.income.Gold or 0) or 0
	local upkeep = me.upkeep or 0
	summaryLabel.Text = string.format("Содержание: %d Gold", upkeep)
	summaryLabel.TextColor3 = (me.deficit and Theme.bad or Theme.text)
	balanceLabel.Text = string.format("Баланс Gold: %d  (%s%d/тик)", (me.resources or {}).Gold or 0, netGold >= 0 and "+" or "", netGold)
end

local function refreshTerritory()
	local id = UIBuilder.selectedId
	local t = id ~= nil and StateStore.territory(id) or nil
	if t == nil then
		terrTitle.Text = "Территория не выбрана"
		terrInfo.Text = "Кликните по территории на карте."
		return
	end
	local snapshot = StateStore.get()
	local owner = nil
	if t.ownerId ~= nil and snapshot ~= nil then
		for _, n in ipairs(snapshot.nations) do
			if n.id == t.ownerId then owner = n end
		end
	end
	terrTitle.Text = string.format("%s %s", UIBuilder.icon(t.type), t.name)
	local lines = {
		"Тип: " .. tostring(t.type) .. "   Регион: " .. tostring(t.region),
		"Владелец: " .. (owner ~= nil and owner.name or "нейтральная"),
		"Статус: " .. tostring(t.status) .. "   Урон: " .. tostring(t.damage or 0) .. "%",
		"Гарнизон: " .. Formatters.resourceLine(t.garrison or {}),
		"Соседи: " .. tostring(#(t.neighbors or {})),
	}
	if t.buildings ~= nil and next(t.buildings) ~= nil then
		local parts = {}
		for b, lvl in pairs(t.buildings) do
			table.insert(parts, b .. " L" .. tostring(lvl))
		end
		table.sort(parts)
		table.insert(lines, "Инфраструктура: " .. table.concat(parts, ", "))
	end
	if t.income ~= nil and next(t.income) ~= nil then
		table.insert(lines, "Доход: " .. Formatters.resourceLine(t.income))
	end
	terrInfo.Text = table.concat(lines, "\n")
end

local function refreshMapList(snapshot: any)
	if snapshot == nil then return end
	UIBuilder.clear(mapScroller)
	local me = snapshot.me
	local myTerritories: { [number]: boolean } = {}
	if me ~= nil then
		for _, tid in ipairs(me.territories or {}) do myTerritories[tid] = true end
	end
	for _, t in ipairs(snapshot.territories or {}) do
		local row = UIBuilder.button(mapScroller, string.format("%s %d. %s", UIBuilder.icon(t.type), t.id, t.name),
			UDim2.new(1, -8, 0, 22), UDim2.new(0, 0, 0, 0), function()
				UIBuilder.select(t.id)
				UIBuilder.fire("RequestFocusTerritory", t.id)
			end)
		row.TextXAlignment = Enum.TextXAlignment.Left
		row.TextSize = 13
		if myTerritories[t.id] then
			row.TextColor3 = Theme.good
		elseif t.ownerId ~= nil then
			row.TextColor3 = Theme.text
		else
			row.TextColor3 = Theme.textDim
		end
	end
end

local function refreshLog(snapshot: any)
	if snapshot == nil or snapshot.events == nil then return end
	local newest = snapshot.events[1]
	local newestId = if newest ~= nil then newest.time else nil
	if newestId ~= nil and newestId == lastLogId then return end
	lastLogId = newestId
	UIBuilder.clear(logScroller)
	for i, ev in ipairs(snapshot.events) do
		if i > 40 then break end
		local row = Instance.new("TextLabel")
		row.Size = UDim2.new(1, -8, 0, 20)
		row.BackgroundTransparency = 1
		row.Font = Theme.font
		row.TextSize = 12
		row.TextXAlignment = Enum.TextXAlignment.Left
		row.TextColor3 = (ev.category == "war" and Theme.bad)
			or (ev.category == "economy" and Theme.warn)
			or (ev.category == "system" and Theme.textDim)
			or Theme.text
		row.Text = string.format("[%s] %s", tostring(ev.category), tostring(ev.text))
		row.Parent = logScroller
	end
end

local function refreshMenu(snapshot: any)
	if snapshot == nil or snapshot.state == nil then return end
	local st = snapshot.state.state
	if st == "Preparing" then
		menu.Visible = true
		menuText.Text = "Кампания готовится. Государства разворачивают первые дивизии.\n\n"
			.. "Нанимайте войска, стройте дороги и захватывайте нейтральные земли. "
			.. "AI-государства действуют независимо."
	elseif st == "GameOver" then
		menu.Visible = true
		local winner = snapshot.state.winnerName or "—"
		menuText.Text = "Кампания завершена. Победитель: " .. tostring(winner) .. "\n\n"
			.. (snapshot.state.summary or "")
		menuBtn.Text = "ЗАКРЫТЬ"
	else
		menu.Visible = false
	end
end

StateStore.subscribe(function(snapshot)
	refreshHUD(snapshot)
	refreshTerritory()
	refreshMapList(snapshot)
	refreshLog(snapshot)
	refreshMenu(snapshot)
end)

UIBuilder.onSelect(function()
	refreshTerritory()
end)

-- Периодическое обновление HUD (баланс) между снапшотами
task.spawn(function()
	while true do
		task.wait(1)
		local snapshot = StateStore.get()
		if snapshot ~= nil then
			refreshHUD(snapshot)
			refreshTerritory()
		end
	end
end)

print("[WorldFronts2006] UI ready for " .. player.Name)
