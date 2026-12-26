--!nocheck
-- Клиент: управление машиной, трафик из 700 моделей, рейсы водителей, интерфейс.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UIS = game:GetService("UserInputService")

local me = Players.LocalPlayer
local Shared = RS:WaitForChild("Shared")
local Data = require(Shared:WaitForChild("Data"))
local Rules = require(Shared:WaitForChild("Rules"))
local B = require(Shared:WaitForChild("Builder"))
local remotes = RS:WaitForChild("Remotes")
local Act, StateEv = remotes:WaitForChild("Act"), remotes:WaitForChild("State")
local S = B.S

local state, companies = nil, {}
local render -- обновление интерфейса, объявлено ниже

-- ---------- интерфейс ----------
local GREEN, YELLOW, INK, PAPER = Color3.fromHex("1f6b4a"), Color3.fromHex("ffcc1f"), Color3.fromHex("1d2224"), Color3.fromHex("f5f6f3")
local MUTE, RED, WHITE, LINE = Color3.fromHex("5b6365"), Color3.fromHex("b93024"), Color3.new(1, 1, 1), Color3.fromHex("d3d7d2")

local function new(class, props, parent)
	local o = Instance.new(class)
	for k, v in props do o[k] = v end
	if o:IsA("GuiObject") then o.BorderSizePixel = 0 end
	o.Parent = parent
	return o
end
local function round(o, r)
	new("UICorner", { CornerRadius = UDim.new(0, r or 6) }, o)
	return o
end
local function stack(o, gap) new("UIListLayout", { Padding = UDim.new(0, gap), SortOrder = Enum.SortOrder.LayoutOrder }, o) end
local function pad(o, x, y) new("UIPadding", { PaddingLeft = UDim.new(0, x), PaddingRight = UDim.new(0, x), PaddingTop = UDim.new(0, y), PaddingBottom = UDim.new(0, y) }, o) end
local function label(parent, text, size, color, bold)
	return new("TextLabel", {
		BackgroundTransparency = 1, Text = text, TextSize = size, TextColor3 = color, Font = if bold then Enum.Font.GothamBold else Enum.Font.GothamMedium,
		TextXAlignment = Enum.TextXAlignment.Left, TextWrapped = true, AutomaticSize = Enum.AutomaticSize.Y, Size = UDim2.new(1, 0, 0, 0),
	}, parent)
end
local function button(parent, text, cb, off, line)
	local b = round(new("TextButton", {
		Text = text, TextSize = 14, Font = Enum.Font.GothamBold, TextColor3 = if off then MUTE else INK, AutoButtonColor = not off, TextWrapped = true,
		BackgroundColor3 = if off then Color3.fromHex("dfe2dd") elseif line then WHITE else YELLOW, Size = UDim2.new(1, 0, 0, 36),
	}, parent))
	if line and not off then new("UIStroke", { Color = Color3.fromHex("9aa3a1"), Thickness = 1.5, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }, b) end
	if not off then b.Activated:Connect(cb) end
	return b
end

local gui = new("ScreenGui", { Name = "Cargo", ResetOnSpawn = false }, me:WaitForChild("PlayerGui"))
local sign = round(new("Frame", { BackgroundColor3 = GREEN, Position = UDim2.fromOffset(12, 12), Size = UDim2.fromOffset(320, 116) }, gui), 10)
local inner = round(new("Frame", { BackgroundTransparency = 1, Position = UDim2.fromOffset(6, 6), Size = UDim2.new(1, -12, 1, -12) }, sign), 7)
new("UIStroke", { Color = WHITE, Thickness = 2 }, inner)
pad(inner, 10, 8)
stack(inner, 2)
local lName, lMoney, lGoal = label(inner, "Строим города…", 15, WHITE, true), label(inner, "", 26, WHITE, true), label(inner, "Подождите немного", 13, WHITE)

local toast = round(new("TextLabel", { Visible = false, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 12), Size = UDim2.fromOffset(360, 42), Font = Enum.Font.GothamBold, TextSize = 14, TextWrapped = true, ZIndex = 20 }, gui))
local toastId = 0
local function say(text, bad)
	toastId += 1
	local id = toastId
	toast.Text, toast.Visible = text, true
	toast.BackgroundColor3, toast.TextColor3 = if bad then RED else YELLOW, if bad then WHITE else INK
	task.delay(4, function()
		if id == toastId then toast.Visible = false end
	end)
end

local acting = false
local function act(a)
	if acting then return end
	acting = true
	local ok, r = pcall(function() return Act:InvokeServer(a) end)
	acting = false
	if not ok then
		say("Нет связи с сервером", true)
	elseif r.error then
		say(r.error, true)
	elseif r.ok then
		say(r.ok)
	end
end

local tab, search, shown, openTruck = nil, "", 30, nil
local TABS = { { "orders", "Заказы" }, { "dealer", "Автосалон" }, { "garage", "Гараж" }, { "drivers", "Водители" }, { "base", "База" }, { "players", "Игроки" } }
local nav = round(new("Frame", { BackgroundColor3 = PAPER, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -10), Size = UDim2.new(0, #TABS * 98, 0, 42) }, gui), 8)
new("UISizeConstraint", { MaxSize = Vector2.new(#TABS * 98, 42) }, nav)
nav.Size = UDim2.new(1, -20, 0, 42)
local panel = round(new("Frame", { Visible = false, BackgroundColor3 = PAPER, Position = UDim2.fromOffset(12, 138), Size = UDim2.new(0, 320, 1, -204) }, gui), 8)
local pTitle = label(panel, "", 20, INK, true)
pTitle.Position, pTitle.Size = UDim2.fromOffset(14, 12), UDim2.new(1, -120, 0, 24)
local close = button(panel, "Закрыть", function()
	tab = nil
	render(true)
end, false, true)
close.Size, close.Position = UDim2.fromOffset(88, 30), UDim2.new(1, -100, 0, 10)
local list = new("ScrollingFrame", { BackgroundTransparency = 1, Position = UDim2.fromOffset(0, 50), Size = UDim2.new(1, 0, 1, -56), CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y, ScrollBarThickness = 6, ScrollBarImageColor3 = MUTE }, panel)
pad(list, 14, 4)
stack(list, 10)
local navB = {}
for i, t in TABS do
	local b = round(new("TextButton", { Text = t[2], Font = Enum.Font.GothamBold, TextSize = 14, TextColor3 = INK, BackgroundColor3 = INK, BackgroundTransparency = 1, Position = UDim2.fromScale((i - 1) / #TABS, 0), Size = UDim2.fromScale(1 / #TABS, 1) }, nav), 8)
	navB[t[1]] = b
	b.Activated:Connect(function()
		tab = if tab == t[1] then nil else t[1]
		render(true)
	end)
end

--- Строка списка: заголовок, пояснение и кнопки { текст, действие, выключена, контурная }
local function row(title, sub, buttons)
	local f = new("Frame", { BackgroundTransparency = 1, AutomaticSize = Enum.AutomaticSize.Y, Size = UDim2.new(1, 0, 0, 0) }, list)
	stack(f, 5)
	label(f, title, 15, INK, true)
	if sub then label(f, sub, 13, MUTE) end
	for _, b in buttons or {} do button(f, b[1], b[2], b[3], b[4]) end
	new("Frame", { BackgroundColor3 = LINE, Size = UDim2.new(1, 0, 0, 1) }, f)
end
local function num(n) return (string.format("%.1f", n):gsub("%.0$", ""):gsub("%.", ",")) end

local pages = {}
function pages.orders()
	local t = Rules.find(state.fleet, "uid", state.active)
	local st = Rules.stats(t)
	label(list, "Вы за рулём: " .. Data.MODELS[t.model].name .. ". Кузов: " .. Data.CLASS[st.cls] .. ", до " .. num(st.cap) .. " т", 13, MUTE)
	if state.job then label(list, "Сначала завершите текущий рейс", 13, INK) end
	for _, o in state.offers do
		local c = Rules.cargo[o.cargo]
		local why = if c.cls ~= st.cls then "Нужен кузов: " .. Data.CLASS[c.cls] elseif st.cap < o.mass then "Груз слишком тяжёлый" else nil
		row(c.name .. ", " .. num(o.mass) .. " т: " .. Rules.rub(o.pay),
			Rules.site[o.from].name .. " → " .. Rules.site[o.to].name .. "\n" .. num(Rules.km(o.from, o.to)) .. " км, бонус до " .. o.limit .. " с" .. (if o.fragile then ", хрупкий" else ""),
			{ { why or "Взять", function() act({ type = "accept", id = o.id }) end, why ~= nil or state.job ~= nil } })
	end
	button(list, "Другие заказы, 300 ₽", function() act({ type = "refresh" }) end, false, true)
end
function pages.dealer()
	local box = round(new("TextBox", { Text = search, PlaceholderText = "Марка или кузов, например Титан", ClearTextOnFocus = false, Font = Enum.Font.GothamMedium, TextSize = 14, TextColor3 = INK, BackgroundColor3 = WHITE, Size = UDim2.new(1, 0, 0, 36) }, list))
	box.FocusLost:Connect(function()
		if box.Text == search then return end
		search, shown = box.Text, 30
		render(true)
	end)
	local lvl, found = Rules.level(state.xp), {}
	for i, m in Data.MODELS do
		if search == "" or string.find(m.name .. " " .. m.body, search, 1, true) then table.insert(found, i) end
	end
	table.sort(found, function(a, b) return Data.MODELS[a].price < Data.MODELS[b].price end)
	label(list, if #found > 0 then "Найдено: " .. #found .. " из " .. #Data.MODELS else "Ничего не найдено. Начните название с большой буквы.", 13, MUTE)
	for k = 1, math.min(shown, #found) do
		local i = found[k]
		local m = Data.MODELS[i]
		local why = if m.level > lvl then "Нужен уровень " .. m.level elseif m.price > state.money then "Не хватает " .. Rules.rub(m.price - state.money) else nil
		row(m.name .. ": " .. Rules.rub(m.price), m.body .. ", " .. num(m.cap) .. " т, " .. m.kmh .. " км/ч", { { why or "Купить", function() act({ type = "buy", model = i }) end, why ~= nil } })
	end
	if #found > shown then
		button(list, "Показать ещё", function()
			shown += 30
			render(true)
		end, false, true)
	end
end
function pages.garage()
	label(list, "Занято мест: " .. #state.fleet .. " из " .. Rules.GARAGE[state.base.garage], 13, MUTE)
	for _, t in state.fleet do
		local st, on, d = Rules.stats(t), t.uid == state.active, t.driver and Rules.find(state.staff, "id", t.driver)
		local bs = {}
		if not on and not d then table.insert(bs, { "Сесть за руль", function() act({ type = "select", uid = t.uid }) end, state.job ~= nil }) end
		table.insert(bs, { if openTruck == t.uid then "Свернуть" else "Обслуживание", function()
			openTruck = if openTruck == t.uid then nil else t.uid
			render(true)
		end, false, true })
		if openTruck == t.uid then
			if not d then table.insert(bs, { "Заправить", function() act({ type = "refuel", uid = t.uid }) end, st.tank - t.fuel < 0.5, true }) end
			table.insert(bs, { if t.cond > 99 then "Исправна" else "Ремонт, " .. Rules.rub(Rules.repairPrice(state, t)), function() act({ type = "repair", uid = t.uid }) end, t.cond > 99, true })
			for _, k in Rules.UP_ORDER do
				local c = Rules.upCost(t, k)
				table.insert(bs, { Rules.UP[k] .. " " .. t.up[k] .. "/5: " .. (if t.up[k] >= 5 then "максимум" else Rules.rub(c)), function() act({ type = "upgrade", uid = t.uid, key = k }) end, t.up[k] >= 5 or state.money < c, true })
			end
			if not on and not d then table.insert(bs, { "Продать, " .. Rules.rub(Rules.sellPrice(t)), function() act({ type = "sell", uid = t.uid }) end, false, true }) end
		end
		row(Data.MODELS[t.model].name .. (if on then " (вы за рулём)" elseif d then " (" .. d.name .. ")" else ""),
			Data.MODELS[t.model].body .. ", " .. num(st.cap) .. " т\nТопливо " .. Rules.round(t.fuel) .. " из " .. st.tank .. " л, состояние " .. Rules.round(t.cond) .. "%", bs)
	end
end
function pages.drivers()
	label(list, "Водители сами берут рейсы, заправляются и чинят машины. Работают и пока вас нет (до 8 часов).", 13, MUTE)
	label(list, "В штате: " .. #state.staff .. " из " .. Rules.OFFICE[state.base.office], 15, INK, true)
	for _, d in state.staff do
		local t = Rules.find(state.fleet, "driver", d.id)
		local bs = {}
		if t then
			table.insert(bs, { "Снять с машины", function() act({ type = "assign", id = d.id }) end, false, true })
		else
			for _, q in state.fleet do
				if q.uid ~= state.active and not q.driver then table.insert(bs, { "Отправить на " .. Data.MODELS[q.model].name, function() act({ type = "assign", id = d.id, uid = q.uid }) end }) end
			end
			if #bs == 0 then table.insert(bs, { "Нет свободной машины", nil, true }) end
		end
		table.insert(bs, { "Уволить", function() act({ type = "fire", id = d.id }) end, false, true })
		row(d.name .. ", опыт " .. d.skill .. " из 5", if t and t.trip then Data.MODELS[t.model].name .. " → " .. Rules.stopName(t.trip.to) .. ". Рейсов: " .. d.runs else "Без машины", bs)
	end
	label(list, "Кандидаты", 15, INK, true)
	local full = #state.staff >= Rules.OFFICE[state.base.office]
	for _, d in state.pool do
		local c = Rules.hireCost(d)
		row(d.name .. ", опыт " .. d.skill .. " из 5", nil, { { if full then "Расширьте офис" else "Нанять, " .. Rules.rub(c), function() act({ type = "hire", id = d.id }) end, full or state.money < c } })
	end
end
function pages.base()
	for _, k in Rules.BASE_ORDER do
		local l = state.base[k]
		local max, c = l >= Rules.MAX_LEVEL, Rules.baseCost(k, l)
		row(Rules.BASE[k].name .. " " .. l .. "/" .. Rules.MAX_LEVEL, Rules.BASE[k].text(l) .. (if max then "" else "\nДальше: " .. Rules.BASE[k].text(l + 1)),
			{ { if max then "Построено полностью" else "Улучшить, " .. Rules.rub(c), function() act({ type = "base", key = k }) end, max or state.money < c } })
	end
end
function pages.players()
	table.sort(companies, function(a, b) return a.earned > b.earned end)
	for _, c in companies do
		row(c.name .. (if c.user == me.UserId then " (вы)" else ""), "Уровень " .. c.level .. ", машин " .. #c.fleet .. ", водителей " .. c.staff .. "\nЗаработано " .. Rules.rub(c.earned))
	end
	label(list, "Свободно мест: " .. (5 - #companies), 13, MUTE)
end

-- приборы и карточка рейса
local dash = round(new("Frame", { BackgroundColor3 = INK, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -62), Size = UDim2.fromOffset(390, 50) }, gui), 8)
local lDash = label(dash, "", 15, WHITE, true)
lDash.AutomaticSize = Enum.AutomaticSize.None
lDash.Position, lDash.Size = UDim2.fromOffset(16, 0), UDim2.new(1, -136, 1, 0)
local bHome = button(dash, "На базу", function() act({ type = "recover" }) end)
bHome.Size, bHome.Position = UDim2.fromOffset(104, 34), UDim2.new(1, -112, 0, 8)
local jobCard = round(new("Frame", { Visible = false, BackgroundColor3 = PAPER, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -12, 0, 60), Size = UDim2.fromOffset(240, 0), AutomaticSize = Enum.AutomaticSize.Y }, gui), 8)
pad(jobCard, 12, 10)
stack(jobCard, 6)
local lJob, lJob2 = label(jobCard, "", 15, INK, true), label(jobCard, "", 13, MUTE)
button(jobCard, "Отказаться", function() act({ type = "cancel" }) end, false, true)
local bLoad = button(gui, "", function() end)
bLoad.AnchorPoint, bLoad.Position, bLoad.Size, bLoad.TextSize, bLoad.Visible = Vector2.new(0.5, 1), UDim2.new(0.5, 0, 1, -122), UDim2.fromOffset(220, 46), 18, false

local function goal()
	if state.job then return if state.job.stage == "pickup" then "Езжайте к жёлтому столбу на погрузку" else "Доставьте груз к жёлтому столбу" end
	if state.stats.own == 0 then return "Откройте «Заказы» и возьмите рейс" end
	if #state.fleet < 2 then return "Накопите на вторую машину" end
	if #state.staff == 0 then return "Наймите первого водителя" end
	local r = Rules.rate(state)
	return if r > 0 then "Водители приносят " .. Rules.rub(r) .. "/мин" else "Назначьте водителям машины"
end

local lastKey = ""
function render(force)
	if not state then return end
	lName.Text = state.company .. ", уровень " .. Rules.level(state.xp)
	lMoney.Text, lGoal.Text = Rules.rub(state.money), goal()
	for k, b in navB do
		b.BackgroundTransparency = if k == tab then 0 else 1
		b.TextColor3 = if k == tab then WHITE else INK
	end
	panel.Visible = tab ~= nil
	if not tab then return end
	-- список перестраиваем, только если изменилось то, что в нём показано
	local parts = { tab, Rules.level(state.xp), #state.staff, tostring(state.job ~= nil), state.active, #companies }
	for _, t in state.fleet do
		table.insert(parts, tostring(t.driver) .. tostring(t.trip and t.trip.to) .. t.up.engine .. t.up.tank .. t.up.cargo .. "f" .. Rules.round(t.fuel, 5) .. "c" .. Rules.round(t.cond, 2))
	end
	for _, k in Rules.BASE_ORDER do table.insert(parts, state.base[k]) end
	if state.offers[1] then table.insert(parts, state.offers[1].id .. "n" .. #state.offers) end
	for _, d in state.pool do table.insert(parts, d.id) end
	if tab ~= "orders" and tab ~= "players" then table.insert(parts, state.money // 1000) end
	local key = table.concat(parts, "|")
	if not force and (key == lastKey or UIS:GetFocusedTextBox()) then return end
	local same, y = lastKey:match("^[^|]*") == tab, list.CanvasPosition
	lastKey = key
	for _, o in list:GetChildren() do
		if o:IsA("GuiObject") then o:Destroy() end
	end
	for _, t in TABS do
		if t[1] == tab then pTitle.Text = t[2] end
	end
	pages[tab]()
	list.CanvasPosition = if same then y else Vector2.zero
end

-- ---------- цель ----------
local GHOST = { Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false }
local function ghost(class, props, parent)
	local o = new(class, GHOST, nil)
	for k, v in props do o[k] = v end
	o.Parent = parent
	return o
end
local folder = new("Folder", { Name = "Traffic" }, workspace)
local marker = ghost("Part", { Material = Enum.Material.Neon, Color = YELLOW, Transparency = 0.6, Size = Vector3.new(5, 260, 5) }, nil)
local bb = new("BillboardGui", { AlwaysOnTop = true, Size = UDim2.fromOffset(190, 40), LightInfluence = 0, StudsOffsetWorldSpace = Vector3.new(0, -100, 0) }, marker)
local bl = round(new("TextLabel", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = YELLOW, TextColor3 = INK, Font = Enum.Font.GothamBold, TextSize = 14, TextWrapped = true }, bb))
local arrows = {}
for i = 1, 40 do arrows[i] = ghost("WedgePart", { Material = Enum.Material.Neon, Color = YELLOW, Size = Vector3.new(2.6, 0.3, 4) }, nil) end
local paths = {}
local function pathOf(key)
	local p = paths[key]
	if not p and Data.PATHS[key] then
		p = B.path(Data.PATHS[key])
		paths[key] = p
	end
	return p
end
local function target()
	local j = state and state.job
	if not j then return nil end
	return if j.stage == "pickup" then j.offer.from else j.offer.to
end

-- ---------- управление ----------
local drive = { v = 0, yaw = 0, steer = 0, stuck = 0, model = nil }
local working = false
local function myTruck()
	local m = workspace:FindFirstChild("Truck_" .. me.UserId)
	local root = m and m:FindFirstChild("Root")
	return if root and root:FindFirstChild("Move") and root:FindFirstChild("Turn") and m:FindFirstChild("Seat") then m else nil
end
local function atStop(m)
	local id = target()
	if not id or not m then return false end
	local q, p = Data.STOPS[id], m.Root.Position
	return (Vector3.new(q.x * S, 0, q.z * S) - Vector3.new(p.X, 0, p.Z)).Magnitude < 14 * S and math.abs(drive.v) < 1.5
end
local function interact()
	local m = myTruck()
	if working or not atStop(m) then return end
	working = true
	local pick = state.job.stage == "pickup"
	bLoad.Text = if pick then "Грузим…" else "Разгружаем…"
	-- ящики перелетают между площадкой и кузовом
	local info = Data.MODELS[m:GetAttribute("Model")]
	local back = m.Root.CFrame * CFrame.new(0, 3, -(info.l / 2 + (info.trailer or 0)) * S)
	for i = 1, 6 do
		task.delay(i * 0.2, function()
			local c = ghost("Part", { Size = Vector3.one * 2.6, Color = Color3.fromHex("c79a5f"), Material = Enum.Material.SmoothPlastic }, folder)
			local a, b = back * CFrame.new((i - 3.5) * 3, -1.5, -16), back
			if not pick then a, b = b, a end
			for k = 0, 1, 0.04 do
				c.CFrame = a:Lerp(b, k) * CFrame.new(0, math.sin(k * math.pi) * 6, 0)
				task.wait()
			end
			c:Destroy()
		end)
	end
	task.wait(2.2)
	act({ type = if pick then "pickup" else "deliver" })
	working = false
end
bLoad.Activated:Connect(interact)
UIS.InputBegan:Connect(function(i, busy)
	if not busy and i.KeyCode == Enum.KeyCode.E then interact() end
end)

local function wrap(a) return math.atan2(math.sin(a), math.cos(a)) end

-- звук двигателя из Creator Store (тот же ассет, что в Builder): тон от скорости, громкость — по расстоянию (RollOff)
local function engineSound(parent)
	local s = parent:FindFirstChild("EngineSound")
	if s then return s end
	s = Instance.new("Sound")
	s.Name, s.SoundId, s.Looped, s.Volume = "EngineSound", "rbxassetid://6667206432", true, 0
	s.RollOffMinDistance, s.RollOffMaxDistance = 8, 220
	s.RollOffMode = Enum.RollOffMode.Linear
	s.Parent = parent
	return s
end
local function setEngine(sound, vol, speed)
	if not sound then return end
	sound.Volume = vol
	sound.PlaybackSpeed = math.clamp(speed, 0.6, 2)
	if vol > 0.01 then if not sound.IsPlaying then sound:Play() end elseif sound.IsPlaying then sound:Stop() end
end

local rigOf = setmetatable({}, { __mode = "k" }) -- детали физических машин для анимации
local function describe(m)
	local r = rigOf[m]
	if r then return r end
	local root, model = m:FindFirstChild("Root"), m:GetAttribute("Model")
	if not root or not model then return nil end
	r = { root = root, last = root.Position, wheels = {}, spin = 0, info = Data.MODELS[model], sound = engineSound(root) }
	for _, p in m:GetChildren() do
		local w = p:FindFirstChildOfClass("Weld")
		if p.Name == "Trailer" and w then r.trailerWeld, r.c0 = w, w.C0 end
		if p.ClassName == "Part" and p.Shape == Enum.PartType.Cylinder and w then table.insert(r.wheels, { joint = w, at = w.C0, r = p.Size.Y / 2 }) end
	end
	if #r.wheels < 3 then return nil end -- ещё не дошла по сети
	local maxZ, minZ = -math.huge, math.huge
	for _, w in r.wheels do
		if w.joint.Part0 == root then maxZ = math.max(maxZ, w.at.Z); minZ = math.min(minZ, w.at.Z) end
	end
	for _, w in r.wheels do w.front = w.joint.Part0 == root and w.at.Z >= maxZ - 0.01 end
	r.wb = math.max(1.2, maxZ - minZ)
	rigOf[m] = r
	return r
end

--- Колёса и прицепы физических машин всех игроков
local function animateTrucks()
	for _, c in companies do
		local m = workspace:FindFirstChild("Truck_" .. c.user)
		local r = m and describe(m)
		if not r or not r.root.Parent then continue end
		local look = r.root.CFrame.ZVector
		local d = (r.root.Position - r.last):Dot(look)
		r.last = r.root.Position
		if math.abs(d) > 30 then continue end
		local h = math.atan2(look.X, look.Z)
		r.ph = r.ph or h
		local dh = wrap(h - r.ph)
		r.ph = h
		r.steer = r.steer or 0
		local target = 0
		if math.abs(d) > 0.02 and math.abs(dh) < 0.6 then target = math.clamp(math.atan((r.wb or 3) * dh / d), -0.55, 0.55) end
		r.steer += (target - r.steer) * 0.35
		B.spinWheels(r, d, r.steer)
		local spd = math.abs(d) * 60 / S
		setEngine(r.sound, if c.user == me.UserId then (if spd > 0.5 then 0.5 else 0.22) else (if spd > 0.5 then 0.22 else 0.05), 0.8 + math.min(1, spd / 28) * 0.9)
		if r.trailerWeld then
			r.th = r.th or h
			r.th += d * math.sin(h - r.th) / ((r.info.trailer - 2.4) * S)
			r.th = h - math.clamp(wrap(h - r.th), -1.1, 1.1)
			r.trailerWeld.C0 = r.c0 * CFrame.Angles(0, r.th - h, 0)
		end
	end
end

local function control(dt)
	local m = myTruck()
	local t = state and Rules.find(state.fleet, "uid", state.active)
	if not m or not t then return end
	local root, seat = m.Root, m.Seat
	local hum = me.Character and me.Character:FindFirstChildOfClass("Humanoid")
	if drive.model ~= m then
		local z = root.CFrame.ZVector
		drive.model, drive.v, drive.steer, drive.stuck, drive.yaw = m, 0, 0, 0, math.atan2(z.X, z.Z)
	end
	local active = hum and seat.Occupant == hum and not working
	local gas = if active then seat.ThrottleFloat else 0
	local steer = if active then -seat.SteerFloat else 0
	local st, info, v = Rules.stats(t), Data.MODELS[t.model], drive.v
	local max = if t.fuel <= 0 then 6 else st.speed
	if not active then
		v -= math.sign(v) * math.min(math.abs(v), 14 * dt)
	elseif gas > 0 then
		v += (if v < 0 then 12 else st.accel * math.max(0, 1 - (v / max) ^ 2)) * dt * gas
	elseif gas < 0 then
		v = if v > 0.5 then v - 13 * dt else math.max(-6, v - 4 * dt)
	else
		v -= math.sign(v) * math.min(math.abs(v), 1.4 * dt)
	end
	-- упёрлись в препятствие
	local real = root.AssemblyLinearVelocity:Dot(root.CFrame.ZVector) / S
	drive.stuck = if math.abs(v) > 3 and math.abs(real) < math.abs(v) * 0.35 then drive.stuck + dt else 0
	if drive.stuck > 0.15 then v, drive.stuck = real, 0 end
	drive.v = v
	drive.steer += math.clamp(steer - drive.steer, -4 * dt, 4 * dt)
	drive.yaw += v * math.tan(drive.steer * 0.62 / (1 + math.abs(v) * 0.075)) / (info.l * 0.6) * dt
	root.Turn.CFrame = CFrame.Angles(0, drive.yaw, 0)
	-- машина держится на постоянной высоте: карта у дорог плоская
	root.Move.VectorVelocity = Vector3.new(math.sin(drive.yaw) * v * S, math.clamp((0.2 - root.Position.Y) * 8, -30, 30), math.cos(drive.yaw) * v * S)
end

-- ---------- трафик: 700 моделей, позиции считаются по времени сервера ----------
local loops = {}
for i, l in Data.LOOPS do
	loops[i] = B.path(l.pts)
	loops[i].speed = l.speed * S
end
local cars = {}
for i, c in Data.TRAFFIC do cars[i] = { model = c[1], loop = c[2], s = c[3] * S, x = c[4] * S, z = c[5] * S, h = c[6], seed = i } end
local NEAR, FAR = 420, 500 -- стады: ближе создаём модель, дальше убираем

local function setPose(c, front, back, trailerBack, near)
	local mid, d = (front + back) / 2, front - back
	if d.Magnitude < 0.01 then return end
	local h = math.atan2(d.X, d.Z)
	local cf = CFrame.new(mid.X, 0.2, mid.Z) * CFrame.Angles(0, h, 0)
	c.rig.root.CFrame = cf
	if c.rig.trailerWeld and trailerBack then
		local pin = (cf * CFrame.new(0, 0, c.rig.hitch)).Position
		c.rig.trailerWeld.C0 = CFrame.new(0, 0, c.rig.hitch) * CFrame.Angles(0, math.atan2(pin.X - trailerBack.X, pin.Z - trailerBack.Z) - h, 0)
	end
	if near then
		if c.lastPos then
			local dist = (mid - c.lastPos).Magnitude
			c.ph = c.ph or h
			local dh = wrap(h - c.ph)
			c.ph = h
			c.steer = c.steer or 0
			local target = 0
			if dist > 0.02 and math.abs(dh) < 0.6 then target = math.clamp(math.atan((c.rig.wb or 3) * dh / dist), -0.55, 0.55) end
			c.steer += (target - c.steer) * 0.35
			B.spinWheels(c.rig, math.min(10, dist), c.steer)
		end
		B.animatePart(c.rig, os.clock() + c.seed, 0)
	end
	c.lastPos = mid
end
local function drop(c)
	if c.rig then c.rig.model:Destroy() end
	c.rig, c.lastPos = nil, nil
end

local function updateTraffic(now, focus)
	local budget = 2 -- не больше двух новых моделей за кадр
	for _, c in cars do
		local m = Data.MODELS[c.model] or Data.PASSENGER[c.model - #Data.MODELS] -- легковые/автобусы после грузовых
		local L, path, s, p = m.l * S, loops[c.loop], 0, nil
		if path then
			s = (c.s + now % 1e6 * path.speed) % path.len
			p = B.sample(path, s)
		else
			p = Vector3.new(c.x, 0, c.z)
		end
		local d = (p - focus).Magnitude
		if c.rig then
			if d > FAR then
				drop(c)
				continue
			end
		elseif d < NEAR and budget > 0 then
			budget -= 1
			c.rig = B.vehicle(c.model, true)
			c.rig.root.CFrame = CFrame.new(p.X, 0.25, p.Z) * CFrame.Angles(0, c.h, 0)
			c.rig.model.Parent = folder
		else
			continue
		end
		if path then
			local function at(q) return B.sample(path, q % path.len) end
			setPose(c, at(s - L * 0.17), at(s - L * 0.83), m.trailer and at(s - L - (m.trailer - 2.6) * S), d < 200)
		elseif d < 200 then
			B.animatePart(c.rig, os.clock() + c.seed, math.clamp((0.5 - 0.5 * math.cos(os.clock() * 0.45 + c.seed)) * 1.6 - 0.4, 0, 1))
		end
		if c.rig.sound then
			if path then setEngine(c.rig.sound, if d < 160 then 0.16 else 0, 0.85 + math.min(1, path.speed / (28 * S)) * 0.85)
			else setEngine(c.rig.sound, 0, 1) end
		end
	end
end

-- ---------- горожане: ходят по тротуарам вокруг кварталов (как на сайте) ----------
local PED_N, PED_HALF = 44, 24 * S
local PED_PERIM = 8 * PED_HALF
local pedShirts = { "c94f42", "3f6fb5", "3f9160", "e0a52e", "7a4fa3", "d9732f", "2f8f83", "d8d3c3", "44546a", "b54f6e" }
local pedPants = { "2b3440", "3a4a63", "1d2024", "6b5a43", "4a4f55", "71453a" }
local pedSkin = { "f2c89b", "e0ac83", "c68642", "8d5524", "ffdbac" }
local pedHair = { "2b2118", "4a3220", "b08d57", "d9d9d9", "141414", "7a4a26" }
local peds = {}
for i = 1, PED_N do
	local b = Data.BLOCKS[(i * 13) % #Data.BLOCKS + 1]
	peds[i] = {
		cx = b[1] * S, cz = b[2] * S, s0 = (i * 7919) % PED_PERIM,
		dir = if i % 2 == 0 then 1 else -1,
		speed = (1.05 + (i * 29 % 10) / 16) * S,
		shirt = Color3.fromHex(pedShirts[i % #pedShirts + 1]),
		pants = Color3.fromHex(pedPants[i % #pedPants + 1]),
		skin = Color3.fromHex(pedSkin[i % #pedSkin + 1]),
		hair = Color3.fromHex(pedHair[i % #pedHair + 1]),
	}
end
local function pedPart(size, color, parent)
	local p = Instance.new("Part")
	p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery = true, false, false, false
	p.Material = Enum.Material.SmoothPlastic
	p.Size, p.Color = size, color
	p.Parent = parent
	return p
end
local function makePed(p)
	local g = Instance.new("Folder")
	g.Parent = folder
	return {
		g = g,
		torso = pedPart(Vector3.new(0.52, 0.62, 0.28) * S, p.shirt, g),
		head = pedPart(Vector3.new(0.3, 0.32, 0.3) * S, p.skin, g),
		hair = pedPart(Vector3.new(0.34, 0.1, 0.34) * S, p.hair, g),
		legL = pedPart(Vector3.new(0.16, 0.8, 0.18) * S, p.pants, g),
		legR = pedPart(Vector3.new(0.16, 0.8, 0.18) * S, p.pants, g),
		armL = pedPart(Vector3.new(0.13, 0.62, 0.15) * S, p.shirt, g),
		armR = pedPart(Vector3.new(0.13, 0.62, 0.15) * S, p.shirt, g),
	}
end
local function updatePeds(now, focus)
	local budget = 3 -- не больше трёх новых человечков за кадр
	for _, p in peds do
		local per = (p.s0 + now * p.speed * p.dir) % PED_PERIM
		if per < 0 then per += PED_PERIM end
		local seg = math.floor(per / (2 * PED_HALF)) % 4
		local t = per % (2 * PED_HALF) - PED_HALF
		local x, z, dx, dz = 0, 0, 0, 0
		if seg == 0 then x, z, dx = t, -PED_HALF, 1
		elseif seg == 1 then x, z, dz = PED_HALF, t, 1
		elseif seg == 2 then x, z, dx = -t, PED_HALF, -1
		else x, z, dz = -PED_HALF, -t, -1 end
		local pos = Vector3.new(p.cx + x, 0, p.cz + z)
		local d = (pos - focus).Magnitude
		if p.rig then
			if d > 500 then
				p.rig.g:Destroy()
				p.rig = nil
				continue
			end
		elseif d < 420 and budget > 0 then
			budget -= 1
			p.rig = makePed(p)
		else
			continue
		end
		local h = math.atan2(dx * p.dir, dz * p.dir)
		local phase = per * 1.5
		local bob = math.abs(math.sin(phase)) * 0.05 * S
		local root = CFrame.new(pos.X, 0, pos.Z) * CFrame.Angles(0, h, 0)
		local r = p.rig
		r.torso.CFrame = root * CFrame.new(0, 1.11 * S + bob, 0)
		r.head.CFrame = root * CFrame.new(0, 1.58 * S + bob, 0)
		r.hair.CFrame = root * CFrame.new(0, 1.76 * S + bob, 0)
		local swing = math.sin(phase) * 0.6
		r.legL.CFrame = root * CFrame.new(0.11 * S, 0.8 * S, 0) * CFrame.Angles(swing, 0, 0) * CFrame.new(0, -0.4 * S, 0)
		r.legR.CFrame = root * CFrame.new(-0.11 * S, 0.8 * S, 0) * CFrame.Angles(-swing, 0, 0) * CFrame.new(0, -0.4 * S, 0)
		r.armL.CFrame = root * CFrame.new(0.36 * S, 1.36 * S, 0) * CFrame.Angles(-swing * 0.7, 0, 0) * CFrame.new(0, -0.31 * S, 0)
		r.armR.CFrame = root * CFrame.new(-0.36 * S, 1.36 * S, 0) * CFrame.Angles(swing * 0.7, 0, 0) * CFrame.new(0, -0.31 * S, 0)
	end
end

-- ---------- машины сотрудников ----------
local workers = {}
local function updateWorkers(now, focus)
	local seen = {}
	for _, co in companies do
		local slot = 0
		for _, t in co.fleet do
			if t.active then continue end
			local key = co.user .. t.uid
			seen[key] = true
			local c = workers[key]
			if not c then
				c = { seed = #key }
				workers[key] = c
			end
			local m = Data.MODELS[t.model]
			local L, path, s, p = m.l * S, nil, 0, nil
			if t.trip then
				path = pathOf(t.trip.from .. ">" .. t.trip.to)
				if not path then continue end
				local u, e = math.clamp((now - t.trip.start) / t.trip.dur, 0, 1), 0.04
				local w = if u < e then u * u / (2 * e) elseif u > 1 - e then 1 - e - (1 - u) ^ 2 / (2 * e) else u - e / 2
				s = w / (1 - e) * path.len
				p = B.sample(path, s)
			else
				local b, col = Data.STOPS["b" .. co.seat], slot % 9
				p = Vector3.new((b.x - 36 + col * 9) * S, 0, (b.z - (if m.trailer then 2 else 9) - (if col == 4 then 5 else 0) - slot // 9 * 7) * S)
				slot += 1
			end
			local d = (p - focus).Magnitude
			if d > FAR then drop(c) end
			if not c.rig and d < NEAR then
				c.rig = B.vehicle(t.model, true)
				c.rig.model.Parent = folder
			end
			if c.rig and path then
				setPose(c, B.sample(path, math.min(path.len, s + L * 0.33)), B.sample(path, math.min(path.len - L * 0.66, s - L * 0.33)), m.trailer and B.sample(path, s - L / 2 - (m.trailer - 2) * S), d < 200)
			elseif c.rig then
				c.rig.root.CFrame = CFrame.new(p.X, 0.2, p.Z)
			end
			if c.rig and c.rig.sound then
				if path and t.trip then setEngine(c.rig.sound, if d < 200 then 0.2 else 0, 0.8 + math.min(1, (path.len / math.max(1, t.trip.dur)) / (28 * S)) * 0.9)
				else setEngine(c.rig.sound, 0, 1) end
			end
		end
	end
	for k, c in table.clone(workers) do
		if not seen[k] then
			drop(c)
			workers[k] = nil
		end
	end
end

-- ---------- ветряки ----------
local mills = {}
for i, q in Data.MILLS do
	local cf, blades = CFrame.new(q[1] * S, q[2] * S, q[3] * S), {}
	ghost("Part", { Size = Vector3.new(5, 5, 4), Color = Color3.fromHex("e4e2da"), CFrame = cf }, folder)
	for k = 1, 3 do blades[k] = ghost("Part", { Size = Vector3.new(3, 42, 0.8), Color = Color3.fromHex("f4f2ea"), Material = Enum.Material.SmoothPlastic }, folder) end
	mills[i] = { cf = cf, blades = blades }
end

-- ---------- обновление цели и приборов ----------
local function updateHud(now, focus)
	local m = myTruck()
	local t = Rules.find(state.fleet, "uid", state.active)
	if t then lDash.Text = Rules.round(math.abs(drive.v) * 3.6) .. " км/ч    " .. Rules.round(t.fuel) .. " л    " .. Rules.round(t.cond) .. "%" end
	bHome.Text = if state.job and state.job.stage == "deliver" then "На дорогу" else "На базу"
	local id = target()
	jobCard.Visible = id ~= nil
	marker.Parent = if id then folder else nil
	bLoad.Visible = atStop(m)
	if bLoad.Visible and not working then bLoad.Text = if state.job.stage == "pickup" then "Загрузить (E)" else "Разгрузить (E)" end
	local used = 0
	if id then
		local q, o = Data.STOPS[id], state.job.offer
		local goalPos = Vector3.new(q.x * S, 0, q.z * S)
		marker.Position = goalPos + Vector3.new(0, 130, 0)
		local from = if m then Vector3.new(m.Root.Position.X, 0, m.Root.Position.Z) else focus
		bl.Text = Rules.stopName(id) .. ", " .. Rules.round((goalPos - from).Magnitude / S, 10) .. " м"
		lJob.Text = (if state.job.stage == "pickup" then "Погрузка: " else "Доставка: ") .. Rules.stopName(id)
		local left = if state.job.loaded then math.ceil(o.limit - (now - state.job.loaded)) else nil
		lJob2.Text = Rules.cargo[o.cargo].name .. ", " .. num(o.mass) .. " т, " .. Rules.rub(o.pay) .. (if not left then "" elseif left > 0 then "\nБонус ещё " .. left .. " с" else "\nБез бонуса")
		-- стрелки по дороге: на доставке от погрузки, на погрузке от базы
		local path = pathOf((if state.job.stage == "deliver" then o.from else "b" .. state.seat) .. ">" .. id)
		if path then
			local best, bd = 0, math.huge
			for k = 0, path.len, 40 do
				local r = (B.sample(path, k) - from).Magnitude
				if r < bd then best, bd = k, r end
			end
			if bd < 250 then
				for k = best + 30 + now * 18 % 27, path.len - 10, 27 do
					if used >= #arrows then break end
					used += 1
					local a, b = B.sample(path, k), B.sample(path, k + 2)
					arrows[used].CFrame = CFrame.lookAt(a + Vector3.new(0, 0.45, 0), b + Vector3.new(0, 0.45, 0))
					arrows[used].Parent = folder
				end
			end
		end
	end
	for k = used + 1, #arrows do arrows[k].Parent = nil end
end

StateEv.OnClientEvent:Connect(function(s, pub)
	state, companies = s, pub
	render(false)
end)
RunService.Heartbeat:Connect(control)
RunService.RenderStepped:Connect(function()
	local cam = workspace.CurrentCamera.CFrame
	local focus, now = Vector3.new(cam.X, 0, cam.Z), workspace:GetServerTimeNow()
	updateTraffic(now, focus)
	updatePeds(now, focus)
	updateWorkers(now, focus)
	animateTrucks()
	for i, m in mills do
		for k, b in m.blades do b.CFrame = m.cf * CFrame.Angles(0, 0, now % 1e4 * 0.8 + i + k * math.pi * 2 / 3) * CFrame.new(0, 21, 0) end
	end
	if state then updateHud(now, focus) end
end)
