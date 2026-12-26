-- Controller: клиентский интерфейс «Транспортного Тайкуна» (Roblox).
-- HUD + панели: Заказы / Салон / Гараж / Тюнинг / Офис / Помощь.
-- Серверная логика — GameServer (ремоты TT_*), каталог общий с браузерной игрой.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local player = Players.LocalPlayer

local Catalog = require(RS:WaitForChild("TT_Shared"):WaitForChild("Catalog"))
local remotes = RS:WaitForChild("TT_Remotes")
local function ev(name) return remotes:WaitForChild(name) end
local fnGetData = ev("TT_GetData")
local fnGetBoard = ev("TT_GetBoard")
local evAccept = ev("TT_AcceptOrder")
local evBuyVehicle = ev("TT_BuyVehicle")
local evSelectVehicle = ev("TT_SelectVehicle")
local evSellVehicle = ev("TT_SellVehicle")
local evBuyTrailer = ev("TT_BuyTrailer")
local evEquipTrailer = ev("TT_EquipTrailer")
local evBuyWheel = ev("TT_BuyWheel")
local evToggleAcc = ev("TT_ToggleAcc")
local evRepaint = ev("TT_Repaint")
local evOffice = ev("TT_OfficeUpgrade")
local evTow = ev("TT_Tow")
local evNotify = ev("TT_Notify")

local COL = {
	bg = Color3.fromRGB(13, 20, 27),
	card = Color3.fromRGB(28, 38, 48),
	gold = Color3.fromRGB(242, 181, 68),
	green = Color3.fromRGB(87, 217, 119),
	red = Color3.fromRGB(216, 67, 43),
	text = Color3.fromRGB(238, 242, 245),
	dim = Color3.fromRGB(159, 180, 196),
}
local function fmt(n) return tostring(math.floor(n)):gsub("(%d)(%d%d%d)$", "%1,%2"):gsub("(%d)(%d%d%d),", "%1,%2,") .. " ₽" end
local function colr(hex)
	hex = tonumber(hex) or 0xffffff
	return Color3.fromRGB(bit32.extract(hex, 16, 8), bit32.extract(hex, 8, 8), bit32.extract(hex, 0, 8))
end

local gui = Instance.new("ScreenGui")
gui.Name = "TTGui"; gui.ResetOnSpawn = false; gui.DisplayOrder = 5; gui.Parent = player:WaitForChild("PlayerGui")

local function mk(cls, props, parent)
	local o = Instance.new(cls)
	for k, v in pairs(props or {}) do o[k] = v end
	if parent then o.Parent = parent end
	return o
end
local function corner(o, r)
	local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(0, r or 10); c.Parent = o; return c
end
local function addText(parent, text, size, color, bold)
	local l = mk("TextLabel", {
		Text = text, Size = UDim2.new(1, -8, 0, 0), AutomaticSize = Enum.AutomaticSize.Y,
		BackgroundTransparency = 1, TextColor3 = color or COL.text,
		Font = bold and Enum.Font.GothamBold or Enum.Font.Gotham,
		TextSize = size or 14, TextXAlignment = Enum.TextXAlignment.Left,
	}, parent)
	return l
end
local function addButton(parent, text, color, cb)
	local b = mk("TextButton", {
		Text = text, Size = UDim2.new(1, -8, 0, 36), BackgroundColor3 = color or COL.gold,
		TextColor3 = Color3.fromRGB(20, 16, 8), Font = Enum.Font.GothamBold, TextSize = 14,
		AutoButtonColor = true,
	}, parent)
	corner(b, 9)
	if cb then b.MouseButton1Click:Connect(cb) end
	return b
end
local function makeCard(parent)
	local f = mk("Frame", {
		Size = UDim2.new(1, -16, 0, 0), AutomaticSize = Enum.AutomaticSize.Y,
		BackgroundColor3 = COL.card, BorderSizePixel = 0,
	}, parent)
	corner(f, 12)
	local pad = Instance.new("UIPadding")
	pad.PaddingLeft = UDim.new(0, 10); pad.PaddingRight = UDim.new(0, 10)
	pad.PaddingTop = UDim.new(0, 9); pad.PaddingBottom = UDim.new(0, 9); pad.Parent = f
	local lay = Instance.new("UIListLayout")
	lay.FillDirection = Enum.FillDirection.Vertical; lay.Padding = UDim.new(0, 5); lay.Parent = f
	return f
end

-- HUD сверху
local hud = mk("Frame", { Size = UDim2.new(0, 430, 0, 44), Position = UDim2.new(0.5, -215, 0, 8), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.15, BorderSizePixel = 0 }, gui)
corner(hud, 12)
local hudMoney = mk("TextLabel", { Text = "—", Size = UDim2.new(0.4, 0, 1, 0), Position = UDim2.new(0, 10, 0, 0), BackgroundTransparency = 1, TextColor3 = COL.green, Font = Enum.Font.GothamBold, TextSize = 17, TextXAlignment = Enum.TextXAlignment.Left }, hud)
local hudRep = mk("TextLabel", { Text = "—", Size = UDim2.new(0.35, 0, 1, 0), Position = UDim2.new(0.4, 0, 0, 0), BackgroundTransparency = 1, TextColor3 = COL.text, Font = Enum.Font.GothamBold, TextSize = 15, TextXAlignment = Enum.TextXAlignment.Left }, hud)
local hudLvl = mk("TextLabel", { Text = "—", Size = UDim2.new(0.25, -6, 1, 0), Position = UDim2.new(0.75, 0, 0, 0), BackgroundTransparency = 1, TextColor3 = COL.gold, Font = Enum.Font.GothamBold, TextSize = 15, TextXAlignment = Enum.TextXAlignment.Right }, hud)

-- трекер заказа
local tracker = mk("Frame", { Size = UDim2.new(0, 460, 0, 54), Position = UDim2.new(0.5, -230, 0, 60), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.2, BorderSizePixel = 0, Visible = false }, gui)
corner(tracker, 12)
local trTitle = mk("TextLabel", { Text = "", Size = UDim2.new(1, -12, 0, 22), Position = UDim2.new(0, 6, 0, 2), BackgroundTransparency = 1, TextColor3 = COL.gold, Font = Enum.Font.GothamBold, TextSize = 15 }, tracker)
local trLine = mk("TextLabel", { Text = "", Size = UDim2.new(1, -12, 0, 22), Position = UDim2.new(0, 6, 0, 26), BackgroundTransparency = 1, TextColor3 = COL.text, Font = Enum.Font.Gotham, TextSize = 14 }, tracker)

-- нижняя панель кнопок
local bar = mk("Frame", { Size = UDim2.new(0, 560, 0, 52), Position = UDim2.new(0.5, -280, 1, -62), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.15, BorderSizePixel = 0 }, gui)
corner(bar, 14)
local barLay = Instance.new("UIListLayout")
barLay.FillDirection = Enum.FillDirection.Horizontal; barLay.Padding = UDim.new(0, 6)
barLay.HorizontalAlignment = Enum.HorizontalAlignment.Center; barLay.VerticalAlignment = Enum.VerticalAlignment.Center; barLay.Parent = bar
local barPad = Instance.new("UIPadding"); barPad.PaddingLeft = UDim.new(0, 8); barPad.PaddingRight = UDim.new(0, 8); barPad.Parent = bar

-- панель справа
local panel = mk("Frame", { Size = UDim2.new(0, 410, 1, -150), Position = UDim2.new(1, -422, 0, 64), BackgroundColor3 = COL.bg, BorderSizePixel = 0, Visible = false }, gui)
corner(panel, 14)
local panelTitle = mk("TextLabel", { Text = "", Size = UDim2.new(1, -50, 0, 40), Position = UDim2.new(0, 12, 0, 0), BackgroundTransparency = 1, TextColor3 = COL.text, Font = Enum.Font.GothamBold, TextSize = 17, TextXAlignment = Enum.TextXAlignment.Left }, panel)
local closeBtn = mk("TextButton", { Text = "✕", Size = UDim2.new(0, 34, 0, 34), Position = UDim2.new(1, -42, 0, 5), BackgroundColor3 = COL.card, TextColor3 = COL.text, Font = Enum.Font.GothamBold, TextSize = 16 }, panel)
corner(closeBtn, 9)
local scroll = mk("ScrollingFrame", { Size = UDim2.new(1, -8, 1, -48), Position = UDim2.new(0, 4, 0, 46), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 6, CanvasSize = UDim2.new(0, 0, 0, 0) }, panel)
local scrollLay = Instance.new("UIListLayout")
scrollLay.FillDirection = Enum.FillDirection.Vertical; scrollLay.Padding = UDim.new(0, 8); scrollLay.Parent = scroll
scroll:GetPropertyChangedSignal("AbsoluteContentSize"):Connect(function()
	scroll.CanvasSize = UDim2.new(0, 0, 0, scroll.AbsoluteContentSize.Y + 10)
end)

local toasts = mk("Frame", { Size = UDim2.new(0, 380, 0, 300), Position = UDim2.new(0, 10, 1, -320), BackgroundTransparency = 1, BorderSizePixel = 0 }, gui)
local toastLay = Instance.new("UIListLayout"); toastLay.FillDirection = Enum.FillDirection.Vertical; toastLay.Padding = UDim.new(0, 8); toastLay.VerticalAlignment = Enum.VerticalAlignment.Bottom; toastLay.Parent = toasts

local hintLbl = mk("TextLabel", { Text = "", Size = UDim2.new(0, 560, 0, 34), Position = UDim2.new(0.5, -280, 1, -108), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.25, BorderSizePixel = 0, TextColor3 = COL.text, Font = Enum.Font.GothamBold, TextSize = 14, Visible = false }, gui)
corner(hintLbl, 10)

local function toast(text, kind)
	local col = kind == "good" and COL.green or (kind == "bad" and COL.red or COL.gold)
	local f = mk("Frame", { Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundColor3 = COL.bg, BorderSizePixel = 0 }, toasts)
	corner(f, 10)
	local strip = mk("Frame", { Size = UDim2.new(0, 5, 1, 0), BackgroundColor3 = col, BorderSizePixel = 0 }, f)
	local l = mk("TextLabel", { Text = text, Size = UDim2.new(1, -16, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, Position = UDim2.new(0, 12, 0, 6), BackgroundTransparency = 1, TextColor3 = COL.text, Font = Enum.Font.Gotham, TextSize = 14, TextXAlignment = Enum.TextXAlignment.Left }, f)
	task.delay(5.5, function() if f.Parent then f:Destroy() end end)
end
evNotify.OnClientEvent:Connect(toast)

local DATA = nil
local currentPanel = nil
local salonTab = "truck"

local function fetchData()
	local ok, res = pcall(function() return fnGetData:InvokeServer() end)
	if ok then DATA = res end
	if DATA then
		hudMoney.Text = fmt(DATA.money)
		hudRep.Text = "⭐ " .. DATA.rep
		hudLvl.Text = "Ур. " .. DATA.level
	end
	return DATA
end

local function specOf(id) for _, v in ipairs(Catalog.vehicles) do if v.id == id then return v end end return nil end
local function cargoOf(id) for _, c in ipairs(Catalog.cargo) do if c.id == id then return c end end return nil end
local function ownedOf(specId)
	if not DATA then return nil end
	for _, e in ipairs(DATA.vehicles) do if e.specId == specId then return e end end
	return nil
end
local function selectedEntry()
	if not DATA then return nil end
	return ownedOf(DATA.selected)
end

local function clearScroll()
	for _, ch in ipairs(scroll:GetChildren()) do
		if ch:IsA("GuiObject") and ch ~= scrollLay then ch:Destroy() end
	end
end

local renderers = {}
function renderers.orders()
	panelTitle.Text = "📋 Заказы между городами"
	local ok, board = pcall(function() return fnGetBoard:InvokeServer() end)
	if not ok or type(board) ~= "table" then addText(scroll, "Не удалось получить заказы. Попробуйте позже.", 14, COL.red, true) return end
	local sel = selectedEntry()
	addText(scroll, "Машина для заказов: " .. (sel and specOf(sel.specId) and specOf(sel.specId).name or "—") .. " (меняется в «Гараж»)", 13, COL.dim)
	local rb = addButton(scroll, "↻ Новые заказы (под выбранную машину)", COL.card, function()
		-- сервер сам регенерирует после завершения; здесь просто перечитываем
		clearScroll(); renderers.orders()
		if rb then rb.Text = "↻ Обновлено" end
	end)
	rb.TextColor3 = COL.text
	for _, o in ipairs(board) do
		local cargo = cargoOf(o.cargoId)
		local card = makeCard(scroll)
		addText(card, (cargo and cargo.name or "?") .. " · " .. (cargo and cargo.mass or 0) .. " т", 15, COL.text, true)
		local from = Catalog.cities[1]; local to = Catalog.cities[1]
		for _, c in ipairs(Catalog.cities) do if c.id == o.from then from = c end if c.id == o.to then to = c end end
		addText(card, from.name .. " → " .. to.name .. " · " .. o.distKm .. " км · " .. math.floor(o.deadlineSec / 60) .. " мин", 13, COL.dim)
		addText(card, "Оплата: " .. fmt(o.pay), 15, COL.green, true)
		local b = addButton(card, DATA.activeOrder and "Есть активный заказ" or "Взять заказ", COL.gold, function()
			evAccept:FireServer(o.id)
			task.wait(0.25); fetchData(); closePanel()
		end)
		if DATA.activeOrder then b.AutoButtonColor = false; b.BackgroundColor3 = COL.card; b.TextColor3 = COL.dim end
	end
	addText(scroll, "Погрузка — на складе города отправления (зелёная зона): остановитесь в зоне на выбранной машине. Разгрузка — так же в городе назначения.", 12, COL.dim)
end

function renderers.salon()
	panelTitle.Text = "🚗 Салон — 112 машин"
	local tabs = mk("Frame", { Size = UDim2.new(1, -16, 0, 38), BackgroundTransparency = 1 }, scroll)
	local tl = Instance.new("UIListLayout"); tl.FillDirection = Enum.FillDirection.Horizontal; tl.Padding = UDim.new(0, 6); tl.Parent = tabs
	for _, cls in ipairs({ "truck", "pickup", "gazelle", "car" }) do
		local on = salonTab == cls
		local b = mk("TextButton", { Text = Catalog.classes[cls].label, Size = UDim2.new(0, 92, 0, 34), BackgroundColor3 = on and COL.gold or COL.card, TextColor3 = on and Color3.fromRGB(20, 16, 8) or COL.text, Font = Enum.Font.GothamBold, TextSize = 13 }, tabs)
		corner(b, 17)
		b.MouseButton1Click:Connect(function()
			salonTab = cls; clearScroll(); renderers.salon()
		end)
	end
	local slotsLeft = (Catalog.office[DATA.office + 1] and Catalog.office[DATA.office + 1].slots or 1) - #DATA.vehicles
	addText(scroll, "В гараже свободно мест: " .. slotsLeft .. ". Все 112 моделей также стоят на выставке отдельно от карты (юго-запад, жёлтая табличка).", 12, COL.dim)
	for _, v in ipairs(Catalog.vehicles) do
		if v.cls ~= salonTab then continue end
		local owned = ownedOf(v.id)
		local card = makeCard(scroll)
		local sw = mk("Frame", { Size = UDim2.new(0, 18, 0, 18), BackgroundColor3 = colr(owned and owned.paint or v.paint), BorderSizePixel = 0 }, card)
		corner(sw, 5)
		addText(card, v.name .. (owned and "  ✓ ваша" or ""), 15, COL.text, true)
		addText(card, "Груз " .. v.capacity .. " т · бак " .. v.tank .. " л · " .. v.cons .. " л/100 км · макс " .. v.top .. " км/ч" .. (v.trailer and " · прицеп да" or ""), 12, COL.dim)
		if owned then
			addButton(card, DATA.selected == v.id and "Выбрана" or "Выбрать эту машину", COL.card, function()
				evSelectVehicle:FireServer(v.id); task.wait(0.2); fetchData(); clearScroll(); renderers.salon()
			end).TextColor3 = COL.text
		else
			local b = addButton(card, "Купить · " .. fmt(v.price), COL.gold, function()
				evBuyVehicle:FireServer(v.id); task.wait(0.3); fetchData(); clearScroll(); renderers.salon()
			end)
			if DATA.money < v.price or slotsLeft <= 0 then
				b.BackgroundColor3 = COL.card; b.TextColor3 = COL.dim; b.AutoButtonColor = false
			end
		end
	end
end

function renderers.garage()
	panelTitle.Text = "🔧 Гараж и прицепы"
	addText(scroll, "Машин: " .. #DATA.vehicles .. " из " .. Catalog.office[DATA.office + 1].slots .. " мест", 13, COL.dim)
	for _, e in ipairs(DATA.vehicles) do
		local v = specOf(e.specId)
		local card = makeCard(scroll)
		addText(card, v.name .. (DATA.selected == e.specId and "  ★ выбрана" or ""), 15, COL.text, true)
		addText(card, "Топливо " .. math.floor(e.fuel or 0) .. "/" .. v.tank .. " л · состояние " .. math.floor(100 - (e.damage or 0)) .. "%" .. (e.trailerId and " · прицеп: " .. e.trailerId or ""), 12, COL.dim)
		if DATA.selected ~= e.specId then
			addButton(card, "Выбрать для заказов", COL.gold, function()
				evSelectVehicle:FireServer(e.specId); task.wait(0.2); fetchData(); clearScroll(); renderers.garage()
			end)
		end
		local sb = addButton(card, "Продать за " .. fmt(v.price * 0.6), COL.card, function()
			evSellVehicle:FireServer(e.specId); task.wait(0.25); fetchData(); clearScroll(); renderers.garage()
		end)
		sb.TextColor3 = COL.text
	end
	addText(scroll, "Прицепы в собственности: " .. #(DATA.trailersOwned or {}) .. " (покупаются в «Тюнинг»)", 13, COL.dim, true)
	for _, tid in ipairs(DATA.trailersOwned or {}) do
		local tr = nil
		for _, t in ipairs(Catalog.trailers) do if t.id == tid then tr = t end end
		if tr then addText(scroll, "• " .. tr.name .. " — " .. tr.cap .. " т", 13, COL.text) end
	end
	local tb = addButton(scroll, "🚨 Эвакуатор на АЗС — 3 000 ₽", COL.red, function()
		evTow:FireServer(); task.wait(0.25); fetchData()
	end)
	tb.TextColor3 = Color3.new(1, 1, 1)
end

function renderers.tuning()
	panelTitle.Text = "🛞 Тюнинг"
	local e = selectedEntry()
	if not e then addText(scroll, "Нет выбранной машины.", 14, COL.red, true) return end
	local v = specOf(e.specId)
	addText(scroll, "Машина: " .. v.name, 15, COL.gold, true)
	-- краска
	local card = makeCard(scroll)
	addText(card, "🎨 Цвет кузова (перекраска 5 000 ₽)", 14, COL.text, true)
	local pal = mk("Frame", { Size = UDim2.new(1, -8, 0, 38), BackgroundTransparency = 1 }, card)
	local pl = Instance.new("UIListLayout"); pl.FillDirection = Enum.FillDirection.Horizontal; pl.Padding = UDim.new(0, 6); pl.Parent = pal
	for _, phex in ipairs({ 0xb33a2b, 0x2b5fb3, 0xe8e8e6, 0x22252a, 0x3f7a3a, 0xe0a41c, 0x707880, 0x7a3a6b, 0x1f7a7a, 0xc0c4c8, 0xd8432b, 0x27435e }) do
		local b = mk("TextButton", { Text = e.paint == phex and "✓" or "", Size = UDim2.new(0, 30, 0, 30), BackgroundColor3 = colr(phex), TextColor3 = Color3.new(1, 1, 1), Font = Enum.Font.GothamBold, TextSize = 14, BorderSizePixel = 0 }, pal)
		corner(b, 8)
		b.MouseButton1Click:Connect(function()
			evRepaint:FireServer(phex); task.wait(0.3); fetchData(); clearScroll(); renderers.tuning()
		end)
	end
	-- колёса
	addText(scroll, "🛞 Колёса (12 моделей)", 15, COL.gold, true)
	for _, w in ipairs(Catalog.wheels) do
		local card2 = makeCard(scroll)
		local installed = e.wheelsId == w.id
		local ownedW = table.find(DATA.wheelsOwned or {}, w.id)
		addText(card2, w.name .. (installed and "  ✓ установлено" or ""), 14, COL.text, true)
		addText(card2, "R" .. w.size .. " · сцепление ×" .. w.grip .. " · скорость ×" .. w.speed, 12, COL.dim)
		if not installed then
			addButton(card2, ownedW and "Установить" or ("Купить · " .. fmt(w.price)), COL.gold, function()
				evBuyWheel:FireServer(w.id); task.wait(0.3); fetchData(); clearScroll(); renderers.tuning()
			end)
		end
	end
	-- аксессуары
	addText(scroll, "🧰 Аксессуары (16)", 15, COL.gold, true)
	for _, a in ipairs(Catalog.accessories) do
		local card3 = makeCard(scroll)
		local has = table.find(e.acc or {}, a.id)
		addText(card3, a.name .. (has and "  ✓ есть" or ""), 14, COL.text, true)
		addText(card3, a.effect, 12, COL.dim)
		addButton(card3, has and "Снять" or ("Купить · " .. fmt(a.price)), has and COL.card or COL.gold, function()
			evToggleAcc:FireServer(a.id); task.wait(0.3); fetchData(); clearScroll(); renderers.tuning()
		end)
	end
	-- прицепы
	addText(scroll, "🚛 Прицепы (12)", 15, COL.gold, true)
	for _, tr in ipairs(Catalog.trailers) do
		local card4 = makeCard(scroll)
		local ownedT = table.find(DATA.trailersOwned or {}, tr.id)
		local eq = e.trailerId == tr.id
		addText(card4, tr.name .. (eq and "  ✓ прицеплен" or (ownedT and "  (куплен)" or "")), 14, COL.text, true)
		addText(card4, "Груз " .. tr.cap .. " т", 12, COL.dim)
		if eq then
			addButton(card4, "Отцепить", COL.card, function()
				evEquipTrailer:FireServer(nil); task.wait(0.25); fetchData(); clearScroll(); renderers.tuning()
			end).TextColor3 = COL.text
		elseif ownedT then
			addButton(card4, "Прицепить", COL.gold, function()
				evEquipTrailer:FireServer(tr.id); task.wait(0.25); fetchData(); clearScroll(); renderers.tuning()
			end)
		else
			addButton(card4, "Купить · " .. fmt(tr.price), COL.gold, function()
				evBuyTrailer:FireServer(tr.id); task.wait(0.3); fetchData(); clearScroll(); renderers.tuning()
			end)
		end
	end
end

function renderers.office()
	panelTitle.Text = "🏢 Офис компании"
	local cur = Catalog.office[DATA.office + 1]
	local card = makeCard(scroll)
	addText(card, cur.name .. " (уровень " .. cur.level .. "/5)", 16, COL.gold, true)
	addText(card, cur.desc, 13, COL.dim)
	addText(card, "Гараж: " .. cur.slots .. " машин · бонус к заказам +" .. math.floor(cur.payBonus * 100) .. "% · дальность до " .. (cur.maxKm > 9000 and "вся карта" or cur.maxKm .. " км"), 13, COL.text)
	local nxt = Catalog.office[DATA.office + 2]
	if nxt then
		local card2 = makeCard(scroll)
		addText(card2, "Следующий: " .. nxt.name, 15, COL.text, true)
		addText(card2, nxt.desc .. " Гараж: " .. nxt.slots .. " машин.", 12, COL.dim)
		addText(card2, "Цена: " .. fmt(nxt.cost), 14, COL.green, true)
		addButton(card2, "Улучшить офис", COL.gold, function()
			evOffice:FireServer(); task.wait(0.3); fetchData(); clearScroll(); renderers.office()
		end)
	else
		addText(card, "🏆 Штаб-квартира построена!", 15, COL.green, true)
	end
	local card3 = makeCard(scroll)
	addText(card3, "Статистика", 15, COL.text, true)
	addText(card3, "Доставлено грузов: " .. DATA.delivered .. " · репутация " .. DATA.rep .. " · уровень " .. DATA.level .. " · машин " .. #DATA.vehicles, 13, COL.dim)
	addText(scroll, "Все 6 уровней офиса можно посмотреть макетами на выставке техники.", 12, COL.dim)
end

function renderers.help()
	panelTitle.Text = "❔ Помощь"
	local card = makeCard(scroll)
	addText(card, "🎮 Как играть", 15, COL.gold, true)
	addText(card, "WASD — идти/ехать. E — сесть за руль (VehicleSeat машины). Заказы берите в панели «Заказы», груз сам погрузится на складе, когда остановитесь в зелёной зоне на нужной машине. Заправка — у синих зон АЗС (ProximityPrompt), ремонт — у жёлтых зон СТО.", 13, COL.text)
	local card2 = makeCard(scroll)
	addText(card2, "👥 Мультиплеер", 15, COL.gold, true)
	addText(card2, "Сервер до 12 игроков (Place Settings → Players → Max Players). У каждого свой участок у Волжска, машины спавнятся на слотах участка. Прогресс — DataStore (включите Studio Access to API Services).", 13, COL.text)
	local card3 = makeCard(scroll)
	addText(card3, "🏗 Что построено", 15, COL.gold, true)
	addText(card3, "Карта 6 городов + дороги, выставка 112 машин, 48 граждан R15, 20 грузов, 12 прицепов, 12 колёс, 16 аксессуаров и макеты 6 офисов — всё отдельным комплексом на юго-западе карты. Граждане ходят по городам.", 13, COL.text)
end

local function closePanel()
	currentPanel = nil
	panel.Visible = false
end
closeBtn.MouseButton1Click:Connect(closePanel)

local function openPanel(name)
	fetchData()
	if not DATA then toast("Сервер ещё не ответил — подождите секунду и попробуйте снова.", "bad") return end
	if currentPanel == name then closePanel() return end
	currentPanel = name
	panel.Visible = true
	clearScroll()
	local fn = renderers[name]
	if fn then fn() end
end

local buttons = {
	{ id = "orders", text = "📋 Заказы" },
	{ id = "salon", text = "🚗 Салон" },
	{ id = "garage", text = "🔧 Гараж" },
	{ id = "tuning", text = "🛞 Тюнинг" },
	{ id = "office", text = "🏢 Офис" },
	{ id = "help", text = "❔ Помощь" },
}
for _, b in ipairs(buttons) do
	local btn = mk("TextButton", { Text = b.text, Size = UDim2.new(0, 86, 0, 38), BackgroundColor3 = COL.card, TextColor3 = COL.text, Font = Enum.Font.GothamBold, TextSize = 13 }, bar)
	corner(btn, 10)
	btn.MouseButton1Click:Connect(function() openPanel(b.id) end)
end

-- трекер заказа + подсказки по зонам
local function zonePart(cityId)
	local map = workspace:FindFirstChild("TT_Map")
	if not map then return nil end
	return map:FindFirstChild("DeliveryZone_" .. cityId)
end
local acc = 0
game:GetService("RunService").Heartbeat:Connect(function(dt)
	acc = acc + dt
	if acc < 0.3 then return end
	acc = 0
	if not DATA then fetchData() if not DATA then return end end
	local order = DATA.activeOrder
	tracker.Visible = order ~= nil
	if order then
		local cargo = cargoOf(order.cargoId)
		local targetId = order.state == "pickup" and order.from or order.to
		local cityName = targetId
		for _, c in ipairs(Catalog.cities) do if c.id == targetId then cityName = c.name end end
		trTitle.Text = (order.state == "pickup" and "📦 Погрузка: " or "🚚 Доставка: ") .. (cargo and cargo.name or "")
		local zp = zonePart(targetId)
		local char = player.Character
		local root = char and char:FindFirstChild("HumanoidRootPart")
		local distTxt = ""
		if zp and root then
			local d = (zp.Position - root.Position).Magnitude
			distTxt = " · " .. math.floor(d / 17) .. " км"
			if d < 60 then
				hintLbl.Visible = true
				hintLbl.Text = order.state == "pickup" and "📦 Остановитесь в зелёной зоне — погрузка автоматически" or "📦 Остановитесь в зелёной зоне — разгрузка и оплата"
			else
				hintLbl.Visible = false
			end
		end
		local mm = math.floor(math.max(0, order.timeLeft or 0) / 60)
		local ss = math.floor(math.max(0, order.timeLeft or 0) % 60)
		trLine.Text = cityName .. distTxt .. " · осталось " .. mm .. ":" .. string.format("%02d", ss) .. " · " .. fmt(order.pay)
	else
		hintLbl.Visible = false
	end
end)

-- периодическое обновление HUD (деньги/репутация с сервера)
task.spawn(function()
	while true do
		task.wait(6)
		fetchData()
	end
end)

fetchData()
toast("Добро пожаловать! Откройте «📋 Заказы» и садитесь за руль машины на участке.", "info")
