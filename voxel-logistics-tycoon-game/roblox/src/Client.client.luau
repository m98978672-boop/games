--!nocheck
-- Клиент: управление машиной, трафик из 700 моделей, рейсы водителей, интерфейс.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UIS = game:GetService("UserInputService")
local Lighting = game:GetService("Lighting")

local me = Players.LocalPlayer
local Shared = RS:WaitForChild("Shared")
local Data = require(Shared:WaitForChild("Data"))
local Rules = require(Shared:WaitForChild("Rules"))
local B = require(Shared:WaitForChild("Builder"))
local remotes = RS:WaitForChild("Remotes")
local Act, StateEv = remotes:WaitForChild("Act"), remotes:WaitForChild("State")
local SyncEv = remotes:WaitForChild("Sync")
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
-- тихая мелодичная фоновая музыка: Morning Mood (APMOfficial) из Creator Store
local music = Instance.new("Sound")
music.Name, music.SoundId, music.Looped, music.Volume = "Music", "rbxassetid://1846088038", true, 0.16
music.Parent = gui
music:Play()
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
	label(list, "Компания сама подберёт свободную машину под каждый заказ. Рейс ведёт бот — вы наблюдаете за ним в камере слежки.", 13, MUTE)
	label(list, "Репутация компании: " .. Rules.round(state.rep or 50) .. "/100 · сегодня спрос: " .. ((Rules.cargo[Rules.hotCargo(os.time())] or {}).name or ""), 13, MUTE)
	if state.job then label(list, "Машина уже в рейсе: " .. Data.MODELS[(Rules.find(state.fleet, "uid", state.job.uid) or state.fleet[1]).model].name, 13, INK) end
	for _, o in state.offers do
		local c = Rules.cargo[o.cargo]
		local free, fit = {}, nil
		for _, q in state.fleet do
			if not q.driver and not q.trip then
				table.insert(free, q)
				local st = Rules.stats(q)
				if st.cls == c.cls and st.cap >= o.mass then fit = q end
			end
		end
		local why
		if not fit then
			if #free == 0 then why = "Нет свободной машины"
			elseif Rules.stats(free[1]).cls ~= c.cls then why = "Нужен кузов: " .. Data.CLASS[c.cls]
			else why = "Груз слишком тяжёлый" end
		end
		row(c.name .. ", " .. num(o.mass) .. " т: " .. Rules.rub(o.pay),
			Rules.site[o.from].name .. " → " .. Rules.site[o.to].name .. "\n" .. num(Rules.km(o.from, o.to)) .. " км, бонус до " .. o.limit .. " с" .. (if o.fragile then ", хрупкий" else "") .. (if o.chain and o.chain > 1 then ", цепочка ×" .. o.chain else "") .. (if Rules.km(o.from, o.to) > 650 then ", дальний рейс" else ""),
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
		local st, d = Rules.stats(t), t.driver and Rules.find(state.staff, "id", t.driver)
		local onJob = t.trip ~= nil or (state.job and state.job.uid == t.uid)
		local bs = {}
		if t.uid ~= state.active then table.insert(bs, { "Слежка", function() act({ type = "select", uid = t.uid }) end }) end
		table.insert(bs, { if openTruck == t.uid then "Свернуть" else "Обслуживание", function()
			openTruck = if openTruck == t.uid then nil else t.uid
			render(true)
		end, false, true })
		if openTruck == t.uid then
			table.insert(bs, { "Заправить", function() act({ type = "refuel", uid = t.uid }) end, st.tank - t.fuel < 0.5, true })
			table.insert(bs, { if t.cond > 99 then "Исправна" else "Ремонт, " .. Rules.rub(Rules.repairPrice(state, t)), function() act({ type = "repair", uid = t.uid }) end, t.cond > 99, true })
			for _, k in Rules.UP_ORDER do
				local c = Rules.upCost(t, k)
				table.insert(bs, { Rules.UP[k] .. " " .. t.up[k] .. "/5: " .. (if t.up[k] >= 5 then "максимум" else Rules.rub(c)), function() act({ type = "upgrade", uid = t.uid, key = k }) end, t.up[k] >= 5 or state.money < c, true })
			end
			if not d and not onJob then table.insert(bs, { "Продать, " .. Rules.rub(Rules.sellPrice(t)), function() act({ type = "sell", uid = t.uid }) end, #state.fleet < 2, true }) end
		end
		local tag = if d then " (" .. d.name .. ")" elseif onJob then " (на заказе)" elseif t.uid == state.active then " (слежка)" else ""
		row(Data.MODELS[t.model].name .. tag,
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
				if not q.driver and not q.trip then table.insert(bs, { "Отправить на " .. Data.MODELS[q.model].name, function() act({ type = "assign", id = d.id, uid = q.uid }) end }) end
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
local followUid, camMode = nil, "follow" -- камера следует за ботом; followUid = наблюдаемая машина
local dash = round(new("Frame", { BackgroundColor3 = INK, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -62), Size = UDim2.fromOffset(440, 50) }, gui), 8)
local lDash = label(dash, "", 15, WHITE, true)
lDash.AutomaticSize = Enum.AutomaticSize.None
lDash.Position, lDash.Size = UDim2.fromOffset(16, 0), UDim2.new(1, -252, 1, 0)
local bPrev = button(dash, "‹", function() end)
bPrev.Size, bPrev.Position = UDim2.fromOffset(34, 34), UDim2.new(1, -244, 0, 8)
local bNext = button(dash, "›", function() end)
bNext.Size, bNext.Position = UDim2.fromOffset(34, 34), UDim2.new(1, -206, 0, 8)
local bCam = button(dash, "Камера: слежка", function() end)
bCam.Size, bCam.Position = UDim2.fromOffset(96, 34), UDim2.new(1, -166, 0, 8)
local bFuel = button(dash, "Заправить", function() end)
bFuel.Size, bFuel.Position = UDim2.fromOffset(84, 34), UDim2.new(1, -92, 0, 8)
local function cycleFollow(step)
	if not state then return end
	local i = 1
	for k, t in state.fleet do if t.uid == followUid then i = k end end
	i = (i - 1 + step) % #state.fleet + 1
	followUid = state.fleet[i].uid
	camMode = "follow"
end
bPrev.Activated:Connect(function() cycleFollow(-1) end)
bNext.Activated:Connect(function() cycleFollow(1) end)
local function toggleCam()
	camMode = if camMode == "follow" then "free" else "follow"
	bCam.Text = if camMode == "follow" then "Камера: слежка" else "Камера: свободная"
	if camMode == "free" then workspace.CurrentCamera.CameraType = Enum.CameraType.Custom end
end
bCam.Activated:Connect(toggleCam)
bFuel.Activated:Connect(function()
	if followUid then act({ type = "refuel", uid = followUid }) end
end)
local jobCard = round(new("Frame", { Visible = false, BackgroundColor3 = PAPER, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -12, 0, 60), Size = UDim2.fromOffset(240, 0), AutomaticSize = Enum.AutomaticSize.Y }, gui), 8)
pad(jobCard, 12, 10)
stack(jobCard, 6)
local lJob, lJob2 = label(jobCard, "", 15, INK, true), label(jobCard, "", 13, MUTE)
button(jobCard, "Отказаться", function() act({ type = "cancel" }) end, false, true)

local function goal()
	if state.job then return if state.job.stage == "pickup" then "Бот едет на погрузку к жёлтому столбу" else "Бот везёт груз к жёлтому столбу" end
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

-- ---------- трафик: 700 моделей, позиции считаются по времени сервера ----------
local loops = {}
for i, l in Data.LOOPS do
	loops[i] = B.path(l.pts)
	loops[i].speed = l.speed * S
end
local cars = {}
for i, c in Data.TRAFFIC do cars[i] = { model = c[1], loop = c[2], s = c[3] * S, x = c[4] * S, z = c[5] * S, h = c[6], seed = i } end
local NEAR, FAR = 650, 820 -- стады: ближе создаём модель, дальше убираем

local function setPose(c, front, back, trailerBack, near, yawOff)
	local mid, d = (front + back) / 2, front - back
	if d.Magnitude < 0.01 then return end
	local h = math.atan2(d.X, d.Z)
	local cf = CFrame.new(mid.X, 0.2, mid.Z) * CFrame.Angles(0, h + (yawOff or 0), 0)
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

-- ---------- общая симуляция: все машины — боты с состоянием (скорость, полоса, лампы) ----------
local OT = 5.5 * S -- смещение полосы обгона, стады
-- сетка зданий (solids): боты не должны проезжать сквозь постройки
local solidGrid = {}
do
	local cell = 32 * S
	for _, sd in Data.SOLIDS or {} do
		for ci = math.floor(sd[1] * S / cell), math.floor(sd[3] * S / cell) do
			for cj = math.floor(sd[2] * S / cell), math.floor(sd[4] * S / cell) do
				local k = ci .. "," .. cj
				local arr = solidGrid[k]
				if not arr then arr = {}; solidGrid[k] = arr end
				table.insert(arr, sd)
			end
		end
	end
end
local function solidAt(px, pz, r)
	local cell = 32 * S
	local ci, cj = math.floor(px / cell), math.floor(pz / cell)
	for di = -1, 1 do
		for dj = -1, 1 do
			local arr = solidGrid[(ci + di) .. "," .. (cj + dj)]
			if arr then
				for _, sd in arr do
					if px > sd[1] * S - r and px < sd[3] * S + r and pz > sd[2] * S - r and pz < sd[4] * S + r then return true end
				end
			end
		end
	end
	return false
end
local function botSolid(pos, head, lenS, widS)
	if not pos or not head then return false end
	local left = Vector3.new(head.Z, 0, -head.X)
	local hl, hw, m = lenS / 2, widS / 2, 0.12 * S
	if solidAt(pos.X, pos.Z, m) then return true end
	for _, sf in { -1, 1 } do
		for _, sw in { -1, 1 } do
			local px, pz = pos + head * (hl * sf) + left * (hw * sw)
			if solidAt(px.X, px.Z, m) then return true end
		end
	end
	return false
end
local ents, incidents, pendingInc, crashCool = {}, {}, {}, {}
local followedPos, followedHead, followedSpeed, jobBotPos, jobBot = nil, nil, 0, nil, nil
local shakeT, nightNowVal = 0, false
local function approachV(cur, target, dt, accel, brake)
	if target > cur then return math.min(target, cur + accel * dt) end
	return math.max(target, cur - brake * dt)
end
local function leftOf(dir) return Vector3.new(dir.Z, 0, -dir.X) end
local function pathFrame(path, sq, laneLat, wrap)
	local function at(q)
		if wrap then return B.sample(path, q % path.len) end
		return B.sample(path, math.clamp(q, 0, path.len))
	end
	local f0, b0 = at(sq + 8), at(sq - 8)
	local dir = f0 - b0
	if dir.Magnitude < 0.05 then return f0, b0, at(sq), nil, nil end
	dir = dir.Unit
	local off = leftOf(dir) * laneLat
	return f0 + off, b0 + off, at(sq) + off, dir, leftOf(dir)
end
local function stepSignals(e, dt)
	if e.sigT and e.sigT > 0 then
		e.sigT -= dt
		if e.sigT <= 0 then
			if e.sigSide == "L" and e.otPending then e.ot, e.laneT = true, (e.baseLane or 0) + OT end
			if e.sigSide == "R" then e.ot, e.otPending, e.laneT = false, false, e.baseLane or 0 end
			e.sigSide, e.otPending = nil, false
		end
	end
end
local function lampsFor(e)
	local hazard = (e.crashT or 0) > 0
	local blink = (os.clock() * 1.4) % 1 < 0.55
	return { head = nightNowVal, brake = e.brake or hazard, hazard = hazard,
		left = hazard or (e.sigSide == "L" and blink), right = hazard or (e.sigSide == "R" and blink) }
end

local function prepTraffic(focus)
	for i = #ents, 1, -1 do ents[i] = nil end
	local budget = 3 -- не больше трёх новых моделей за кадр
	for _, c in cars do
		local m = Data.MODELS[c.model] or Data.PASSENGER[c.model - #Data.MODELS]
		local path = loops[c.loop]
		c.lenS, c.widS, c.baseLane, c.keyStr, c.isOwnFleet = m.l * S, m.w * S, 0, "c" .. c.seed, false
		if path then
			if c.sState == nil then
				c.sState, c.v, c.laneLat, c.laneT, c.crashT, c.sigT, c.prevV = c.s % path.len, path.speed, 0, 0, 0, 0, path.speed
			end
			c.desired = path.speed
			local f, b, mid, dir, left = pathFrame(path, c.sState, c.laneLat or 0, true)
			c.frontPt, c.backPt, c.pos = f, b, mid
			if dir then c.head, c.left = dir, left end
		else
			c.pos = Vector3.new(c.x, 0, c.z)
			c.head, c.left = Vector3.new(math.sin(c.h), 0, math.cos(c.h)), leftOf(Vector3.new(math.sin(c.h), 0, math.cos(c.h)))
			c.v, c.desired, c.laneLat, c.crashT = 0, 0, 0, 0
		end
		local d = (c.pos - focus).Magnitude
		if c.rig then
			if d > FAR then
				drop(c)
				continue
			end
		elseif d < NEAR and budget > 0 then
			budget -= 1
			c.rig = B.vehicle(c.model, true)
			c.rig.root.CFrame = CFrame.new(c.pos.X, 0.25, c.pos.Z) * CFrame.Angles(0, c.h, 0)
			c.rig.model.Parent = folder
		end
		if c.rig and path then table.insert(ents, c) end
	end
end

local function moveTraffic(dt, focus)
	for _, c in cars do
		local path = loops[c.loop]
		if path and c.sState ~= nil then
			c.prevV = c.v
			local target = c.vDes or c.desired or path.speed
			if (c.crashT or 0) > 0 then c.crashT -= dt; target = 0 end
			c.v = approachV(c.v, target, dt, 4.5 * S, 8 * S)
			stepSignals(c, dt)
			c.laneLat += math.clamp((c.laneT or 0) - (c.laneLat or 0), -1.3 * S * dt, 1.3 * S * dt)
			c.sState = (c.sState + c.v * dt) % path.len
			if c.rig then
				local m = Data.MODELS[c.model] or Data.PASSENGER[c.model - #Data.MODELS]
				local f, b, mid, dir, left = pathFrame(path, c.sState, c.laneLat, true)
				if dir then c.head, c.left = dir, left end
				c.pos = mid
				local d = (mid - focus).Magnitude
				local tBack
				if m.trailer then tBack = B.sample(path, (c.sState - m.l * S * 0.5 - (m.trailer - 2.6) * S) % path.len) + (c.left or Vector3.new(1, 0, 0)) * c.laneLat end
				setPose(c, f, b, tBack, d < 200, if (c.crashT or 0) > 0 then c.yawOff or 0 else 0)
				B.lamps(c.rig, lampsFor(c))
				if c.rig.sound then setEngine(c.rig.sound, if d < 170 then 0.15 else 0, 0.85 + math.min(1, c.v / (28 * S)) * 0.85) end
			end
		elseif c.rig then
			B.animatePart(c.rig, os.clock() + c.seed, math.clamp((0.5 - 0.5 * math.cos(os.clock() * 0.45 + c.seed)) * 1.6 - 0.4, 0, 1))
			B.lamps(c.rig, { head = nightNowVal })
			if c.rig.sound then setEngine(c.rig.sound, 0, 1) end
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

-- ---------- машины компаний: все флотные фуры — боты по рейсам состояния ----------
local bots = {}
local function followKeyStr() return me.UserId .. ":" .. (followUid or "") end

local function prepFleet(now, focus)
	followedPos, jobBotPos, jobBot = nil, nil, nil
	local seen, fk = {}, followKeyStr()
	for _, co in companies do
		local slot = 0
		for _, t in co.fleet do
			local key = co.user .. ":" .. t.uid
			seen[key] = true
			local b = bots[key]
			if not b then b = { seed = #key }; bots[key] = b end
			local m = Data.MODELS[t.model]
			b.user, b.uid, b.model, b.keyStr = co.user, t.uid, t.model, key
			b.isOwnFleet = co.user == me.UserId
			b.isOwnJob = b.isOwnFleet and state ~= nil and state.job ~= nil and state.job.uid == t.uid
			if t.trip then
				local path = pathOf(t.trip.from .. ">" .. t.trip.to)
				if not path then continue end
				local sig = t.trip.from .. ">" .. t.trip.to .. "@" .. t.trip.start
				if b.sig ~= sig then
					b.sig, b.path = sig, path
					local u = math.clamp((now - t.trip.start - (t.trip.lag or 0)) / math.max(1, t.trip.dur), 0, 1)
					b.s, b.v, b.laneLat, b.laneT, b.crashT = u * path.len, 0, 0, 0, 0
					b.ot, b.otPending, b.sigSide, b.sigT, b.yawOff, b.lagAcc, b.prevV = false, false, nil, 0, 0, 0, 0
				end
				b.path = path
				b.lenS, b.widS, b.baseLane = m.l * S, m.w * S, 0
				local f, bk, mid, dir, left = pathFrame(path, b.s or 0, b.laneLat or 0, false)
				b.frontPt, b.backPt, b.pos = f, bk, mid
				if dir then b.head, b.left = dir, left end
				local endT = t.trip.start + t.trip.dur + (if b.isOwnJob then b.lagAcc or 0 else t.trip.lag or 0)
				local rem, maxV = endT - now, m.kmh / 3.6 * S
				b.desired = if rem > 0 then math.clamp(path.len / rem, 0, maxV * 1.12) else 0
				if b.isOwnJob then jobBot, jobBotPos = b, b.pos end
				local d = (b.pos - focus).Magnitude
				local wantRig = d < NEAR or key == fk
				if b.rig then
					if d > FAR and not wantRig then drop(b) end
				elseif wantRig then
					b.rig = B.vehicle(t.model, true)
					b.rig.model.Parent = folder
				end
				if b.rig then table.insert(ents, b) end
				if key == fk then followedPos, followedHead, followedSpeed = b.pos, b.head, b.v or 0 end
			else
				b.path = nil
				local bb, col = Data.STOPS["b" .. co.seat], slot % 9
				b.pos = Vector3.new((bb.x - 36 + col * 9) * S, 0, (bb.z - (if m.trailer then 2 else 9) - (if col == 4 then 5 else 0) - slot // 9 * 7) * S)
				b.head, b.left, b.v, b.desired, b.crashT = Vector3.new(0, 0, 1), Vector3.new(1, 0, 0), 0, 0, 0
				b.lenS, b.widS, b.laneLat = m.l * S, m.w * S, 0
				slot += 1
				local d = (b.pos - focus).Magnitude
				if b.rig then
					if d > FAR and key ~= fk then drop(b) end
				elseif d < NEAR or key == fk then
					b.rig = B.vehicle(t.model, true)
					b.rig.model.Parent = folder
				end
				if key == fk then followedPos, followedHead, followedSpeed = b.pos, b.head, 0 end
			end
		end
	end
	for k, b in table.clone(bots) do
		if not seen[k] then
			drop(b)
			bots[k] = nil
		end
	end
end

local function moveFleet(dt, focus)
	local fk = followKeyStr()
	for key, b in bots do
		if not b.rig then continue end
		if b.path then
			b.prevV, b.holdT = b.v, nil
			local target = b.vDes or b.desired or 0
			if (b.crashT or 0) > 0 then b.crashT -= dt; target = 0 end
			local mm = Data.MODELS[b.model]
			b.v = approachV(b.v, target, dt, (mm.accel or 4) * S, 8 * S)
			stepSignals(b, dt)
			b.laneLat += math.clamp((b.laneT or 0) - (b.laneLat or 0), -1.3 * S * dt, 1.3 * S * dt)
			if b.isOwnJob and b.s < b.path.len - 2 * S and b.v < 0.4 * S and ((b.crashT or 0) > 0 or b.holdT or (b.vDes or 1) == 0) then
				b.lagAcc = (b.lagAcc or 0) + dt
			end
			local ns = math.clamp((b.s or 0) + b.v * dt, 0, b.path.len)
			local f, bk, mid, dir, left = pathFrame(b.path, ns, b.laneLat, false)
			if dir and botSolid(mid, dir, b.lenS or 6 * S, b.widS or 2.5 * S) then
				local ok = false
				for _, off in { -1.5 * S, 1.5 * S, -3 * S, 3 * S, -4.5 * S, 4.5 * S } do
					local f2, bk2, mid2 = pathFrame(b.path, ns, (b.laneLat or 0) + off, false)
					if not botSolid(mid2, dir, b.lenS or 6 * S, b.widS or 2.5 * S) then
						f, bk, mid, b.laneLat, ok = f2, bk2, mid2, (b.laneLat or 0) + off, true
						break
					end
				end
				if not ok then
					ns, b.v, b.holdT = b.s or 0, 0, true
					f, bk, mid, dir, left = pathFrame(b.path, ns, b.laneLat, false)
				end
			end
			b.s = ns
			if dir then b.head, b.left = dir, left end
			b.pos, b.frontPt, b.backPt = mid, f, bk
			local tBack
			if mm.trailer then tBack = B.sample(b.path, math.max(0, b.s - (b.lenS or mm.l * S) / 2 - (mm.trailer - 2.6) * S)) + (b.left or Vector3.new(1, 0, 0)) * (b.laneLat or 0) end
			local d = (mid - focus).Magnitude
			setPose(b, f, bk, tBack, d < 260, if (b.crashT or 0) > 0 then b.yawOff or 0 else 0)
			B.lamps(b.rig, lampsFor(b))
			if b.rig.sound then setEngine(b.rig.sound, if d < 220 then 0.2 else 0, 0.8 + math.min(1, b.v / (28 * S)) * 0.9) end
			if key == fk then followedPos, followedHead, followedSpeed = mid, b.head, b.v end
			if b.isOwnJob then jobBot, jobBotPos = b, mid end
		else
			b.rig.root.CFrame = CFrame.new(b.pos.X, 0.2, b.pos.Z)
			B.lamps(b.rig, { head = nightNowVal })
			if b.rig.sound then setEngine(b.rig.sound, 0, 1) end
			if key == fk then followedPos, followedHead, followedSpeed = b.pos, b.head, 0 end
		end
	end
end

-- ---------- взаимодействия: следование, обгон с поворотником, ДТП ----------
local function passClear(e)
	for _, o in ents do
		if o ~= e and o.pos then
			local rel = o.pos - e.pos
			local lon, lat = rel:Dot(e.head), rel:Dot(e.left)
			if math.abs(lat - OT) < (e.widS + o.widS) / 2 + 1.2 * S and lon > -15 * S and lon < 50 * S then return false end
		end
	end
	return true
end
local function followSpeed(e, leader, gapM)
	if gapM < 1.3 then e.brake = true; return 0 end
	local v = leader.v
	if gapM < 7 then v = math.min(v, (gapM - 1.3) * 0.7 * S) end
	if v < e.v - 0.8 * S then e.brake = true end
	return math.min(e.desired, v)
end
local function registerCrash(e, o, closingMS)
	local key = e.keyStr .. "|" .. o.keyStr
	if (crashCool[key] or -9) > os.clock() then return end
	crashCool[key] = os.clock() + 6
	local sev = math.max(1, math.min(4, Rules.round(closingMS / 4)))
	local dur = 16 + sev * 7
	for _, ref in { e, o } do
		ref.crashT = math.max(ref.crashT or 0, dur)
		ref.v, ref.ot, ref.otPending, ref.sigSide = 0, false, false, nil
		ref.laneT = ref.laneLat or 0
		ref.yawOff = (if (ref.seed or 1) % 2 == 0 then 1 else -1) * (0.12 + ((ref.seed or 3) % 5) * 0.04)
	end
	local pos, head = (e.pos + o.pos) / 2, e.head
	local found
	for _, inc in incidents do
		if (inc.pos - pos).Magnitude < 35 * S and inc.phase == "work" then found = inc end
	end
	if found then
		found.dur = math.max(found.dur, found.t + dur)
		found.sev = math.max(found.sev, sev)
	else
		table.insert(incidents, { pos = pos, head = head, left = leftOf(head), t = 0, dur = dur, sev = sev, phase = "work", dps = nil, smoke = nil })
	end
	local own
	for _, ref in { e, o } do
		if ref.isOwnFleet then
			own = ref
			local other = if ref == e then o else e
			local fault = (ref.prevV or 0) >= (other.prevV or 0) - S or (other.crashT or 0) > 0
			table.insert(pendingInc, { uid = ref.uid, sev = sev, fault = fault })
		end
	end
	if own then
		shakeT = 0.45
		say("ДТП с вашей машиной! Есть повреждения, ДПС уже на месте", true)
	end
end
local function interact()
	for _, e in ents do e.vDes, e.brake = e.desired, false end
	for _, e in ents do
		if (e.crashT or 0) > 0 then e.vDes, e.brake = 0, true; continue end
		if not e.head or not e.pos then continue end
		local leader, leadGap = nil, math.huge
		for _, o in ents do
			if o == e or not o.pos or not o.head then continue end
			local rel = o.pos - e.pos
			local lon, lat = rel:Dot(e.head), rel:Dot(e.left)
			if lon <= 0 then continue end
			local gap = lon - (e.lenS + o.lenS) / 2
			local sameLane = math.abs(lat) < (e.widS + o.widS) / 2 + 1.0 * S
			if lon > 3 * S and lon < 30 * S and math.abs(lat) < 7 * S and math.abs(lat) < lon and math.abs(e.head:Dot(o.head)) < 0.5 and (o.v or 0) > 0.4 * S then
				e.vDes = math.min(e.vDes, e.v * 0.35)
			end
			if sameLane and gap < 16 * S and gap < leadGap then leader, leadGap = o, gap end
			if sameLane and gap < 0.7 * S and (o.crashT or 0) <= 0 then
				local closing = (e.prevV or 0) - (o.prevV or 0)
				if closing > 2.5 * S then registerCrash(e, o, closing / S) end
			end
		end
		for _, inc in incidents do
			if inc.phase ~= "work" then continue end
			local rel = inc.pos - e.pos
			local lon, lat = rel:Dot(e.head), rel:Dot(e.left)
			if lon > 0 and lon < 38 * S and math.abs(lat) < 5 * S then
				if lon < 9 * S then e.vDes, e.brake = 0, true
				else e.vDes = math.min(e.vDes, math.max(1.5 * S, (lon - 9 * S) * 0.25)) end
			end
		end
		if leader and (e.crashT or 0) <= 0 then
			local gapM = leadGap / S
			local slow = (leader.crashT or 0) > 0 or leader.v < e.desired * 0.72
			if e.ot then
				e.vDes = math.max(e.vDes, e.desired * 1.12)
				local rel = leader.pos - e.pos
				if rel:Dot(e.head) < -(e.lenS + leader.lenS) / 2 - 2 * S and not e.sigSide then e.sigSide, e.sigT = "R", 0.4 end
			elseif slow and gapM < 15 and e.desired > 1 then
				if not e.sigSide then
					if passClear(e) then e.sigSide, e.sigT, e.otPending = "L", 0.5, true
					else e.vDes = followSpeed(e, leader, gapM) end
				end
			else
				e.vDes = followSpeed(e, leader, gapM)
			end
		end
	end
end

-- ---------- ДПС: машина с мигалками, офицер и конусы у места ДТП ----------
local function weldTo(p0, p1, cf)
	local w = Instance.new("Weld")
	w.Part0, w.Part1, w.C0 = p0, p1, cf
	w.Parent = p1
	return w
end
local function rigPart(root, size, color, cf, mat)
	local pt = ghost("Part", { Size = size, Color = color, Material = mat or Enum.Material.SmoothPlastic }, nil)
	pt.Anchored = false
	weldTo(root, pt, cf)
	return pt
end
local function makePoliceRig()
	local model = Instance.new("Model")
	model.Name = "DPS"
	local root = ghost("Part", { Size = Vector3.one, Transparency = 1 }, nil)
	root.Name = "Root"
	root.Parent = model
	model.PrimaryPart = root
	local white, dark, glass = Color3.fromHex("f2f3f0"), Color3.fromHex("1d2224"), Color3.fromHex("22303a")
	local blue = Color3.fromHex("2456c8")
	rigPart(root, Vector3.new(5.7, 1.8, 13.2), white, CFrame.new(0, 2.2, 0))
	rigPart(root, Vector3.new(5.85, 0.9, 13.3), dark, CFrame.new(0, 1.25, 0))
	rigPart(root, Vector3.new(5.1, 1.7, 6), glass, CFrame.new(0, 3.9, -0.6))
	rigPart(root, Vector3.new(5.3, 0.5, 5.4), white, CFrame.new(0, 4.95, -0.6))
	rigPart(root, Vector3.new(0.18, 0.7, 12), blue, CFrame.new(-2.95, 2.3, 0))
	rigPart(root, Vector3.new(0.18, 0.7, 12), blue, CFrame.new(2.95, 2.3, 0))
	for _, sx in { -1, 1 } do
		for _, sz in { -1, 1 } do
			local wp = ghost("Part", { Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.9, 2.5, 2.5), Color = Color3.fromHex("26282a") }, nil)
			wp.Anchored = false
			weldTo(root, wp, CFrame.new(sx * 2.85, 1.25, sz * 4.2))
		end
		rigPart(root, Vector3.new(1.4, 0.7, 0.3), Color3.fromHex("ffe9a8"), CFrame.new(sx * 1.9, 2.4, 6.65), Enum.Material.Neon)
		rigPart(root, Vector3.new(1.4, 0.7, 0.3), Color3.fromHex("c4170d"), CFrame.new(sx * 1.9, 2.4, -6.65), Enum.Material.Neon)
	end
	rigPart(root, Vector3.new(4.6, 0.5, 1.6), dark, CFrame.new(0, 5.4, -0.6))
	local lampR = rigPart(root, Vector3.new(2.1, 0.8, 1.4), Color3.fromHex("ff2a18"), CFrame.new(-1.15, 5.95, -0.6), Enum.Material.Neon)
	local lampB = rigPart(root, Vector3.new(2.1, 0.8, 1.4), Color3.fromHex("2a6bff"), CFrame.new(1.15, 5.95, -0.6), Enum.Material.Neon)
	local lightR = Instance.new("PointLight")
	lightR.Color, lightR.Range, lightR.Brightness = Color3.fromHex("ff2a18"), 34, 0
	lightR.Parent = lampR
	local lightB = Instance.new("PointLight")
	lightB.Color, lightB.Range, lightB.Brightness = Color3.fromHex("2a6bff"), 34, 0
	lightB.Parent = lampB
	-- офицер
	local oroot = ghost("Part", { Size = Vector3.one, Transparency = 1 }, nil)
	oroot.Name = "Officer"
	local navy, shirt, skin = Color3.fromHex("22304f"), Color3.fromHex("7fb2d9"), Color3.fromHex("c9997a")
	rigPart(oroot, Vector3.new(0.55, 1.9, 0.6), navy, CFrame.new(-0.35, 0.95, 0))
	rigPart(oroot, Vector3.new(0.55, 1.9, 0.6), navy, CFrame.new(0.35, 0.95, 0))
	rigPart(oroot, Vector3.new(1.5, 1.9, 0.8), shirt, CFrame.new(0, 2.85, 0))
	rigPart(oroot, Vector3.new(1.6, 0.45, 0.9), Color3.fromHex("d8e6c8"), CFrame.new(0, 3.15, 0), Enum.Material.Neon)
	rigPart(oroot, Vector3.new(0.45, 1.7, 0.5), shirt, CFrame.new(-1.05, 2.8, 0))
	rigPart(oroot, Vector3.new(0.45, 1.7, 0.5), shirt, CFrame.new(1.05, 2.8, 0))
	rigPart(oroot, Vector3.new(0.95, 1, 0.95), skin, CFrame.new(0, 4.35, 0))
	rigPart(oroot, Vector3.new(1.05, 0.35, 1.05), navy, CFrame.new(0, 4.95, 0))
	rigPart(oroot, Vector3.new(1.05, 0.18, 0.7), navy, CFrame.new(0, 4.8, 0.8))
	-- конусы
	local cones = {}
	for k = 1, 4 do
		local cr = ghost("Part", { Size = Vector3.one, Transparency = 1 }, nil)
		cr.Name = "Cone" .. k
		local orange = Color3.fromHex("e8641b")
		rigPart(cr, Vector3.new(1.7, 0.25, 1.7), orange, CFrame.new(0, 0.12, 0))
		rigPart(cr, Vector3.new(1.2, 1.1, 1.2), orange, CFrame.new(0, 0.8, 0))
		rigPart(cr, Vector3.new(1.3, 0.35, 1.3), Color3.fromHex("f5f6f3"), CFrame.new(0, 1.15, 0))
		rigPart(cr, Vector3.new(0.7, 0.7, 0.7), orange, CFrame.new(0, 1.65, 0))
		table.insert(cones, cr)
	end
	return { model = model, root = root, lampR = lampR, lampB = lampB, lightR = lightR, lightB = lightB,
		officer = oroot, cones = cones, inc = nil, t = 0 }
end
-- ---------- погрузчики (вилочные): анимация погрузки/разгрузки у каждой точки ----------
local loaders = {}
local function buildLoaders()
	local folderL = Instance.new("Folder")
	folderL.Name = "Loaders"
	folderL.Parent = workspace
	local idx = 0
	for id, st in Data.STOPS do
		if id:sub(1, 1) ~= "s" and id:sub(1, 1) ~= "b" then continue end
		local model = Instance.new("Model")
		model.Name = "Loader"
		local root = ghost("Part", { Size = Vector3.one, Transparency = 1 }, nil)
		root.Name = "Root"
		root.Parent = model
		model.PrimaryPart = root
		local yellow, dark = Color3.fromHex("e5a823"), Color3.fromHex("2f3336")
		rigPart(root, Vector3.new(4.5, 2.7, 8.1), yellow, CFrame.new(0, 1.95, -0.6))
		rigPart(root, Vector3.new(0.42, 8.7, 0.42), dark, CFrame.new(-1.86, 4.5, 3.75))
		rigPart(root, Vector3.new(0.42, 8.7, 0.42), dark, CFrame.new(1.86, 4.5, 3.75))
		rigPart(root, Vector3.new(4.2, 0.42, 0.42), dark, CFrame.new(0, 8.85, 3.75))
		local forks = ghost("Part", { Size = Vector3.one, Transparency = 1 }, nil)
		forks.Name = "Forks"
		forks.Parent = model
		local fw = weldTo(root, forks, CFrame.new(0, 0.36, 4.05))
		rigPart(forks, Vector3.new(3.3, 0.24, 3.9), Color3.fromHex("8f9698"), CFrame.new(0, 0, 1.65))
		rigPart(forks, Vector3.new(3.3, 3.3, 0.3), Color3.fromHex("8f9698"), CFrame.new(0, 1.65, -0.15))
		local box = rigPart(forks, Vector3.new(3.15, 2.7, 3), Color3.fromHex("b98a50"), CFrame.new(0, 1.47, 0.45))
		for _, sx in { -1, 1 } do
			for _, sz in { -1, 1 } do
				local wp = ghost("Part", { Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.66, 1.92, 1.92), Color = Color3.fromHex("1d1f20") }, nil)
				wp.Anchored = false
				weldTo(root, wp, CFrame.new(sx * 2.16, 0.96, if sz < 0 then -2.85 else 2.55))
			end
		end
		model.Parent = folderL
		local pile = Vector3.new((st.x + 7) * S, 0, (st.z - 5) * S)
		model:PivotTo(CFrame.new(pile))
		table.insert(loaders, { model = model, forksWeld = fw, box = box, stop = Vector3.new(st.x * S, 0, st.z * S), pile = pile, phase = idx * 1.37 })
		idx += 1
	end
end
local function updateLoaders()
	local nowC = os.clock()
	for _, L in loaders do
		local target
		for _, b in bots do
			if b.path and b.pos and b.head and (b.isOwnFleet or b.s) then
				local nearEnd = (b.s or 0) < 6 * S or b.s > b.path.len - 6 * S
				if nearEnd and ((b.v or 0) < 1.2 * S or b.s > b.path.len - 6 * S) and (b.pos - L.stop).Magnitude < 16 * S then
					target = b
					break
				end
			end
		end
		if not target then
			L.model:PivotTo(CFrame.new(L.pile))
			L.box.Transparency = 0
			continue
		end
		local rear = target.pos - target.head * ((target.lenS or 8 * S) / 2 + 2 * S)
		local load = (target.s or 0) < target.path.len / 2
		local p0 = if load then L.pile else rear
		local p1 = if load then rear else L.pile
		local ph = ((nowC + L.phase) % 7) / 7
		local pos, liftY, carry = p0, 0.36, true
		if ph < 0.4 then
			local k = ph / 0.4
			k = k * k * (3 - 2 * k)
			pos, liftY = p0:Lerp(p1, k), 1.5
		elseif ph < 0.52 then
			local k = (ph - 0.4) / 0.12
			pos, liftY, carry = p1, 1.5 + 3.6 * k, k < 0.7
		elseif ph < 0.92 then
			local k = (ph - 0.52) / 0.4
			k = k * k * (3 - 2 * k)
			pos, liftY, carry = p1:Lerp(p0, k), 0.36, false
		else
			local k = (ph - 0.92) / 0.08
			pos, liftY, carry = p0, 0.36 + 1.14 * k, k > 0.3
		end
		local dirv = p1 - p0
		local posV = Vector3.new(pos.X, 0, pos.Z)
		if dirv.Magnitude > 0.1 then
			L.model:PivotTo(CFrame.lookAt(posV, posV + dirv))
		else
			L.model:PivotTo(CFrame.new(posV))
		end
		L.forksWeld.C0 = CFrame.new(0, liftY, 4.05)
		L.box.Transparency = if carry then 0 else 1
	end
end
buildLoaders()
-- ---------- стационарные посты ДПС на шоссе у баз ----------
local dpsPosts = {}
local function buildDpsPosts()
	local folderP = Instance.new("Folder")
	folderP.Name = "DpsPosts"
	folderP.Parent = workspace
	for i, bx in Data.BASE_X do
		local east = i % 2 == 0
		local cf = CFrame.new((bx + (if east then -58 else 58)) * S, 0, (Data.BASE_Z + 28) * S) * CFrame.Angles(0, if east then math.pi / 2 else -math.pi / 2, 0)
		local u = makePoliceRig()
		u.model.Parent = folderP
		u.officer.Parent = folderP
		for _, cr in u.cones do cr.Parent = folderP end
		u.root.CFrame = cf
		u.officer.CFrame = cf * CFrame.new(7, 0, 5)
		for j, cr in u.cones do
			cr.CFrame = cf * CFrame.new((j - 2) * 7, 0, -30 - j * 6)
		end
		local bb = new("BillboardGui", { AlwaysOnTop = true, Size = UDim2.fromOffset(110, 44), StudsOffsetWorldSpace = Vector3.new(0, 11, 0) }, u.root)
		new("TextLabel", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = YELLOW, TextColor3 = INK, Font = Enum.Font.GothamBold, TextSize = 18, Text = "ДПС" }, bb)
		table.insert(dpsPosts, u)
	end
end
local function updateDpsPosts()
	local ph = (os.clock() * 2.4) % 1 < 0.5
	for _, u in dpsPosts do
		u.lampR.Transparency = if ph then 0 else 1
		u.lampB.Transparency = if ph then 1 else 0
		u.lightR.Brightness = if ph then 2.5 else 0
		u.lightB.Brightness = if ph then 0 else 2.5
	end
end
buildDpsPosts()
local dpsUnits = {}
local function dpsSetParent(u, parent)
	u.model.Parent = parent
	u.officer.Parent = parent
	for _, cr in u.cones do cr.Parent = parent end
end
local function updateIncidents(dt, focus)
	for i = #incidents, 1, -1 do
		local inc = incidents[i]
		if inc.phase == "work" then
			inc.t += dt
			if inc.t >= inc.dur then
				inc.phase, inc.lt = "leave", 0
				if inc.dps then inc.dps.t = 0 end
			end
		elseif inc.phase == "leave" then
			inc.lt += dt
			if inc.lt > 3.2 then
				if inc.smoke then inc.smoke:Destroy() end
				table.remove(incidents, i)
				continue
			end
		end
		if not inc.smoke and (inc.pos - focus).Magnitude < 450 then
			local sp = ghost("Part", { Size = Vector3.one * 2, Transparency = 1, Position = inc.pos + Vector3.new(0, 4, 0) }, folder)
			local em = Instance.new("ParticleEmitter")
			em.Rate, em.Lifetime, em.Speed = 9, NumberRange.new(1.6, 3.2), NumberRange.new(2, 4)
			em.Size, em.Transparency = NumberSequence.new(3, 9), NumberSequence.new(0.35, 1)
			em.Color = Color3.fromHex("3a3a3a")
			em.Parent = sp
			inc.smoke = sp
		end
		if inc.phase == "work" and not inc.dps and (inc.pos - focus).Magnitude < 750 then
			local u
			for _, q in dpsUnits do
				if not q.inc then u = q; break end
			end
			if not u and #dpsUnits < 3 then
				u = makePoliceRig()
				table.insert(dpsUnits, u)
			end
			if u then
				inc.dps, u.inc, u.t = u, inc, 0
				u.parkPos = inc.pos - inc.head * (14 * S) + inc.left * (2 * S)
				u.fromPos = u.parkPos - inc.head * (32 * S)
				dpsSetParent(u, folder)
			end
		end
	end
	for _, u in dpsUnits do
		local inc = u.inc
		if not inc then continue end
		u.t += dt
		local a = math.clamp(u.t / 3, 0, 1)
		a = a * a * (3 - 2 * a)
		local pos, arrived
		if inc.phase == "work" then
			pos = u.fromPos:Lerp(u.parkPos, a)
			arrived = a >= 1
		else
			pos = u.parkPos:Lerp(inc.pos + inc.head * (48 * S), a)
			arrived = false
			if a >= 1 then
				u.inc = nil
				dpsSetParent(u, nil)
				continue
			end
		end
		local hy = math.atan2(inc.head.X, inc.head.Z)
		u.root.CFrame = CFrame.new(pos.X, 0.2, pos.Z) * CFrame.Angles(0, hy, 0)
		u.officer.Parent = if arrived then folder else nil
		if arrived then
			local op = inc.pos + inc.left * (4.5 * S) + inc.head * (2 * S)
			u.officer.CFrame = CFrame.new(op.X, 0, op.Z) * CFrame.Angles(0, math.atan2(-inc.left.X, -inc.left.Z), 0)
		end
		for k, cr in u.cones do
			cr.Parent = if arrived then folder else nil
			if arrived then
				local cp = inc.pos - inc.head * ((10 + k * 3.5) * S) + inc.left * (1 * S)
				cr.CFrame = CFrame.new(cp.X, 0, cp.Z) * CFrame.Angles(0, hy, 0)
			end
		end
		local ph = (os.clock() * 2.4) % 1
		local redOn = ph < 0.5
		u.lampR.Color, u.lightR.Brightness = if redOn then Color3.fromHex("ff2a18") else Color3.fromHex("571109"), if redOn then 2.4 else 0
		u.lampB.Color, u.lightB.Brightness = if redOn then Color3.fromHex("123066") else Color3.fromHex("2a6bff"), if redOn then 0 else 2.4
		setEngine(u.sound, if (pos - focus).Magnitude < 280 then 0.22 else 0, 1.15 + 0.45 * math.sin(os.clock() * 5.5))
	end
end

-- ---------- камера слежки и синк ботов ----------
local camPos, syncAcc = nil, 0
local function updateCamera(dt)
	local cam = workspace.CurrentCamera
	if camMode == "follow" and followedPos and followedHead then
		cam.CameraType = Enum.CameraType.Scriptable
		local want = CFrame.lookAt(followedPos - followedHead * (16 * S) + Vector3.new(0, 7 * S, 0), followedPos + followedHead * (6 * S) + Vector3.new(0, 2 * S, 0))
		if shakeT > 0 then
			shakeT -= dt
			want = want * CFrame.new((math.random() - 0.5) * 1.4, (math.random() - 0.5) * 1.4, 0)
		end
		camPos = (camPos or want):Lerp(want, math.clamp(dt * 4, 0, 1))
		cam.CFrame = camPos
	else
		camPos = nil
		if cam.CameraType ~= Enum.CameraType.Custom then cam.CameraType = Enum.CameraType.Custom end
	end
end
UIS.InputBegan:Connect(function(i, busy)
	if busy then return end
	if i.KeyCode == Enum.KeyCode.C then cycleFollow(1)
	elseif i.KeyCode == Enum.KeyCode.F then toggleCam() end
end)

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
	local t = if state and followUid then Rules.find(state.fleet, "uid", followUid) else nil
	if t then
		lDash.Text = Data.MODELS[t.model].name .. "  " .. Rules.round(followedSpeed / S * 3.6) .. " км/ч  " .. Rules.round(t.fuel) .. " л  " .. Rules.round(t.cond) .. "%"
	end
	local id = target()
	jobCard.Visible = id ~= nil
	marker.Parent = if id then folder else nil
	local used = 0
	if id then
		local q, o = Data.STOPS[id], state.job.offer
		local goalPos = Vector3.new(q.x * S, 0, q.z * S)
		marker.Position = goalPos + Vector3.new(0, 130, 0)
		local from = jobBotPos or followedPos or focus
		bl.Text = Rules.stopName(id) .. ", " .. Rules.round((goalPos - from).Magnitude / S, 10) .. " м"
		local atEnd = jobBot and jobBot.path and (jobBot.s or 0) >= jobBot.path.len - 1
		lJob.Text = (if state.job.stage == "pickup" then "Погрузка: " else "Доставка: ") .. Rules.stopName(id)
		local left = if state.job.loaded then math.ceil(o.limit - (now - state.job.loaded)) else nil
		local tail = ""
		if atEnd then tail = "\nМашина на месте: идёт " .. (if state.job.stage == "pickup" then "погрузка" else "разгрузка") .. "…"
		elseif left then tail = if left > 0 then "\nБонус ещё " .. left .. " с" else "\nБез бонуса" end
		lJob2.Text = Rules.cargo[o.cargo].name .. ", " .. num(o.mass) .. " т, " .. Rules.rub(o.pay) .. tail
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
					local a, b2 = B.sample(path, k), B.sample(path, k + 2)
					arrows[used].CFrame = CFrame.lookAt(a + Vector3.new(0, 0.45, 0), b2 + Vector3.new(0, 0.45, 0))
					arrows[used].Parent = folder
				end
			end
		end
	end
	for k = used + 1, #arrows do arrows[k].Parent = nil end
end

StateEv.OnClientEvent:Connect(function(s, pub)
	local prevJobUid = state and state.job and state.job.uid or nil
	local prevActive = state and state.active or nil
	state, companies = s, pub
	if s.active ~= prevActive then followUid = s.active end
	if s.job and s.job.uid ~= prevJobUid then
		followUid, camMode = s.job.uid, "follow"
		bCam.Text = "Камера: слежка"
	end
	if not followUid or not Rules.find(s.fleet, "uid", followUid) then
		followUid = if s.job then s.job.uid else s.active
	end
	render(false)
end)

RunService.RenderStepped:Connect(function(dt)
	dt = math.min(dt, 0.05)
	local now = workspace:GetServerTimeNow()
	nightNowVal = Lighting.ClockTime >= 18.2 or Lighting.ClockTime <= 7.6
	local cam = workspace.CurrentCamera.CFrame
	local focus = followedPos or Vector3.new(cam.X, 0, cam.Z)
	prepTraffic(focus)
	if state then prepFleet(now, focus) end
	interact()
	moveTraffic(dt, focus)
	if state then moveFleet(dt, focus) end
	updateLoaders()
	updateDpsPosts()
	updateIncidents(dt, focus)
	updatePeds(now, focus)
	for i, m in mills do
		for k, b in m.blades do b.CFrame = m.cf * CFrame.Angles(0, 0, now % 1e4 * 0.8 + i + k * math.pi * 2 / 3) * CFrame.new(0, 21, 0) end
	end
	updateCamera(dt)
	syncAcc += dt
	if syncAcc >= 1 then
		syncAcc = 0
		local jp = jobBotPos
		SyncEv:FireServer({ x = if jp then jp.X / S else 0, z = if jp then jp.Z / S else 0, jobLag = if jobBot then jobBot.lagAcc or 0 else 0, inc = pendingInc })
		pendingInc = {}
	end
	if state then updateHud(now, focus) end
end)
