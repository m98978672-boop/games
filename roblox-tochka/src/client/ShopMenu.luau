--[[
	Вкладка «Магазин»: облики оружия, форма бойцов, кейсы и аукцион.
	Здесь только показ и просьбы к серверу: считает и выдаёт всё сервер.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Weapons = require(Shared.Weapons)
local Skins = require(Shared.Skins)
local Classes = require(Shared.Classes)
local Money = require(Shared.Money)
local Lang = require(Shared.Lang)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local Preview = require(script.Parent.Preview)

local ShopMenu = {}
local C, F = UI.C, UI.F
local RIGHT, MID = Enum.TextXAlignment.Right, Enum.TextXAlignment.Center

local page, coins, note
local data: any = { coins = 0, skins = {}, wear = {}, outfits = {}, outfit = {}, bids = {}, sales = {}, class = "Assault", classes = {}, jammer = 1 }
local tabs, pages, current = {}, {}, "Skin"
local gunAt, team = 1, "T"
local shown: string? = nil
local lots, lotsAt = {} :: { any }, 0
local prices: { [string]: number } = {}
local market: any = { level = 1, week = 0, fund = 0, worth = {} } -- присылает сервер вместе с лотами
local selling: string? = nil -- этот облик игрок только что понёс на торги
local noteTill = 0
local rolling = false

local function button(parent, x, y, w, h, text, size, props, fn)
	props = props or {}
	props.Position, props.Size, props.Text, props.TextSize, props.Parent = UDim2.fromOffset(x, y), UDim2.fromOffset(w, h), text, size, parent
	props.BackgroundTransparency = props.BackgroundTransparency or 0
	props.BackgroundColor3 = props.BackgroundColor3 or C.raised
	local b = UI.new("TextButton", props)
	b.Activated:Connect(function()
		Audio.ui("click")
		fn(b)
	end)
	return b
end

local function skinName(skin: string): (string, string, any)
	if skin == Classes.Lot then
		return Lang.t("Класс"), Lang.t("Камикадзе"), Skins.Rarity.Relic
	end
	local gun, finish = Skins.parse(skin)
	if not gun then
		return "—", "", Skins.Rarity.Common
	end
	return Lang.t(Weapons.any(gun).Name), Lang.t(finish[1]), Skins.Rarity[finish[2]]
end

local function money(n: number): string
	local s = tostring(math.floor(n))
	repeat
		local k
		s, k = s:gsub("^(%d+)(%d%d%d)", "%1 %2")
	until k == 0
	return s
end

local function clean(list)
	for _, row in list do
		row:Destroy()
	end
	table.clear(list)
end

local ACT = { FontFace = F.bold }
local function act(parent, x, y, w, h, text, on: boolean, fn)
	local props = table.clone(ACT)
	props.BackgroundColor3 = if on then C.T else C.line
	props.TextColor3 = if on then Color3.fromRGB(24, 18, 12) else C.text
	return button(parent, x, y, w, h, text, 18, props, fn)
end

-- Облики оружия -------------------------------------------------------------------------------

-- Цена сейчас против обычной и куда она идёт до конца дня: ↑ дорожает, ↓ дешевеет, = простой
local function swing(row, id: string, y: number)
	local k, way = Skins.swing(id)
	local off = math.floor(math.abs(k - 1) * 100 + 0.5)
	local text = if off == 0 then "" elseif k > 1 then `+{off}%` else `−{off}%`
	UI.text(row, 340, 0, 66, y, text, 18, { Raw = true, FontFace = F.bold, TextXAlignment = RIGHT, TextColor3 = if k > 1 then C.red else C.good })
	UI.text(row, 408, 0, 24, y, if way > 0 then "↑" elseif way < 0 then "↓" else "=", 20, { Raw = true, FontFace = F.bold, TextXAlignment = MID, TextColor3 = if way > 0 then C.red elseif way < 0 then C.good else C.dim })
end

local function news(label)
	local W = Config.Shop.Swing
	local now = workspace:GetServerTimeNow()
	local left = W.Time - now % W.Time
	label.Text = Lang.f("↑ дорожает, ↓ дешевеет, = простой. Сдвиг через %d мин, конец дня через %d ч %d мин", math.ceil((W.Step - now % W.Step) / 60), left // 3600, left % 3600 // 60)
end

local skinTab = { rows = {} }
local function drawSkins()
	local gun = Skins.Guns[gunAt]
	skinTab.gun.Text = Lang.t(Weapons.any(gun).Name)
	news(skinTab.news)
	clean(skinTab.rows)
	local list = Skins.Of[gun]
	if not shown or not table.find(list, shown) then
		shown = data.wear[gun] or list[1]
	end
	Preview.gun(skinTab.view, gun, shown)
	skinTab.list.CanvasSize = UDim2.fromOffset(0, #list * 50)
	for i, skin in list do
		local _, name, rarity = skinName(skin)
		local own, worn = (data.skins[skin] or 0) > 0, data.wear[gun] == skin
		local row = button(skinTab.list, 0, (i - 1) * 50, 640, 45, "", 1, { BackgroundTransparency = if skin == shown then 0 else 0.3, BackgroundColor3 = if skin == shown then Color3.fromRGB(62, 58, 48) else C.raised }, function()
			shown = skin
			drawSkins()
		end)
		UI.box(row, 0, 0, 6, 45, { BackgroundColor3 = rarity.Color })
		UI.text(row, 20, 0, 230, 45, name, 21, { Raw = true, FontFace = F.bold })
		UI.text(row, 250, 0, 160, 45, rarity.Name, 17, { TextColor3 = rarity.Color })
		local kills = data.tally and data.tally[skin]
		if kills then
			UI.text(row, 370, 0, 66, 45, "×" .. kills, 17, { Raw = true, FontFace = F.mono, TextXAlignment = RIGHT, TextColor3 = C.dim })
		end
		if own then
			act(row, 440, 5, 92, 35, if worn then "Снять" else "Надеть", not worn, function()
				Net.send("Shop", "Wear", skin)
			end)
			act(row, 538, 5, 92, 35, "Продать", false, function() -- сразу к торгам: облик уже первым в списке
				selling = skin
				ShopMenu.open("Sale")
			end)
		elseif Skins.rare(skin) then
			UI.text(row, 420, 0, 210, 45, "только аукцион", 17, { TextXAlignment = RIGHT, TextColor3 = C.dim })
		else
			local price = Skins.cost(skin)
			swing(row, skin, 45)
			act(row, 440, 5, 190, 35, Lang.f("Купить: %s", money(price)), data.coins >= price, function()
				Net.send("Shop", "Skin", skin, price)
			end)
		end
		table.insert(skinTab.rows, row)
	end
end

local function buildSkins(p)
	skinTab.view = Preview.new(p, 0, 50, 640, 230)
	button(p, 0, 0, 60, 46, "<", 28, {}, function()
		gunAt = (gunAt - 2) % #Skins.Guns + 1
		drawSkins()
	end)
	button(p, 580, 0, 60, 46, ">", 28, {}, function()
		gunAt = gunAt % #Skins.Guns + 1
		drawSkins()
	end)
	skinTab.gun = UI.text(p, 70, 0, 500, 46, "", 28, { FontFace = F.bold, TextXAlignment = MID })
	skinTab.news = UI.text(p, 0, 284, 640, 24, "", 17, { TextColor3 = C.dim, TextXAlignment = MID })
	skinTab.list = UI.new("ScrollingFrame", { Position = UDim2.fromOffset(0, 312), Size = UDim2.fromOffset(652, 488), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 6, CanvasSize = UDim2.fromOffset(0, 500), Parent = p })
end

-- Форма бойцов ----------------------------------------------------------------------------------

local wearTab = { rows = {}, teams = {}, shown = nil :: string? }
local function drawWear()
	clean(wearTab.rows)
	for id, b in wearTab.teams do
		b.BackgroundTransparency = if id == team then 0 else 0.6
	end
	local list = {}
	for _, o in Skins.Outfits do
		if o.Team == team then
			table.insert(list, o)
		end
	end
	local see = Skins.outfit(wearTab.shown)
	if not see or see.Team ~= team then
		wearTab.shown = data.outfit[team]
	end
	Preview.outfit(wearTab.view, team, wearTab.shown)
	for i, o in list do
		local rarity = Skins.Rarity[o.Rarity]
		local own, worn = data.outfits[o.Id], data.outfit[team] == o.Id
		local row = button(wearTab.list, 0, (i - 1) * 56, 640, 50, "", 1, { BackgroundTransparency = if o.Id == wearTab.shown then 0 else 0.3, BackgroundColor3 = if o.Id == wearTab.shown then Color3.fromRGB(62, 58, 48) else C.raised }, function()
			wearTab.shown = o.Id
			drawWear()
		end)
		UI.box(row, 0, 0, 6, 50, { BackgroundColor3 = rarity.Color })
		UI.text(row, 20, 0, 250, 50, o.Name, 21, { FontFace = F.bold })
		UI.text(row, 270, 0, 150, 50, rarity.Name, 17, { TextColor3 = rarity.Color })
		local price = Skins.outfitCost(o)
		if not own then
			swing(row, o.Id, 50)
		end
		act(row, 440, 7, 190, 36, if worn then "Снять" elseif own then "Надеть" else Lang.f("Купить: %s", money(price)), if own then not worn else data.coins >= price, function()
			Net.send("Shop", "Outfit", o.Id, if own then 0 else price)
		end)
		table.insert(wearTab.rows, row)
	end
end

local function buildWear(p)
	for i, id in { "T", "G" } do
		wearTab.teams[id] = button(p, (i - 1) * 324, 0, 316, 46, Config.Teams[id].Name, 21, { FontFace = F.bold, TextColor3 = if id == "T" then C.T else C.G }, function()
			team = id
			drawWear()
		end)
	end
	wearTab.view = Preview.new(p, 120, 54, 400, 372)
	UI.text(p, 0, 430, 640, 26, "Форма видна всем и надевается, когда вы играете за эту сторону", 18, { TextColor3 = C.dim, TextXAlignment = MID })
	wearTab.list = UI.box(p, 0, 464, 640, 340, { BackgroundTransparency = 1 })
end

-- Классы -----------------------------------------------------------------------------------------

local classTab = { rows = {}, shown = nil :: string? }
local function drawClasses()
	clean(classTab.rows)
	local see = classTab.shown or data.class
	Preview.outfit(classTab.view, team, data.outfit[team], see, data.jammer)
	for i, class in Classes.List do
		local own, worn = class.Price == 0 or data.classes[class.Id], data.class == class.Id
		local row = button(classTab.list, 0, (i - 1) * 134, 640, 126, "", 1, { BackgroundTransparency = if class.Id == see then 0 else 0.3, BackgroundColor3 = if class.Id == see then Color3.fromRGB(62, 58, 48) else C.raised }, function()
			classTab.shown = class.Id
			drawClasses()
		end)
		UI.box(row, 0, 0, 6, 126, { BackgroundColor3 = class.Color })
		UI.text(row, 20, 6, 400, 30, class.Name, 23, { FontFace = F.bold })
		local more = class.Id == "Jammer" and own
		UI.text(row, 20, 38, if more then 400 else 606, 84, if more then class.Info2 else class.Info, 18, { TextColor3 = C.dim, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top })
		if worn then
			UI.text(row, 440, 6, 190, 30, "Выбран", 19, { FontFace = F.bold, TextColor3 = C.good, TextXAlignment = RIGHT })
		else
			act(row, 440, 5, 190, 32, if own then "Выбрать" elseif class.Rare then "На аукционе" else Lang.f("Купить: %s", money(Money.price(class.Price))), own or (not class.Rare and data.coins >= Money.price(class.Price)), function()
				classTab.shown = class.Id
				Net.send("Shop", "Class", class.Id)
			end)
		end
		if more then
			if data.jammer >= 2 then
				UI.text(row, 440, 80, 190, 34, "Очки 2 уровня", 18, { TextColor3 = C.good, TextXAlignment = RIGHT })
			else
				act(row, 440, 82, 190, 34, Lang.f("Очки 2: %s", money(Money.price(class.Price2))), data.coins >= Money.price(class.Price2), function()
					Net.send("Shop", "Class", "Jammer", 2)
				end)
			end
		end
		table.insert(classTab.rows, row)
	end
end

local function buildClasses(p)
	classTab.view = Preview.new(p, 160, 0, 320, 250)
	classTab.list = UI.new("ScrollingFrame", { Position = UDim2.fromOffset(0, 260), Size = UDim2.fromOffset(652, 540), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 6, CanvasSize = UDim2.fromOffset(0, #Classes.List * 134), Parent = p })
end

-- Кейсы -------------------------------------------------------------------------------------------

local caseTab = {} :: any
local function drawCases()
	for i, case in Skins.Cases do
		caseTab.buy[i].BackgroundColor3 = if data.coins >= Money.price(case.Price) and not rolling then C.T else C.line
		caseTab.buy[i].Text = Lang.f("Открыть: %s", money(Money.price(case.Price))) -- язык мог смениться после сборки
	end
end

local function card(parent, x: number, skin: string)
	local gun, name, rarity = skinName(skin)
	local f = UI.box(parent, x, 8, 150, 104, { BackgroundColor3 = C.panel })
	UI.box(f, 0, 98, 150, 6, { BackgroundColor3 = rarity.Color })
	UI.text(f, 8, 18, 134, 30, gun, 20, { Raw = true, FontFace = F.bold, TextXAlignment = MID, TextTruncate = Enum.TextTruncate.AtEnd })
	UI.text(f, 8, 50, 134, 26, name, 17, { Raw = true, TextColor3 = rarity.Color, TextXAlignment = MID, TextTruncate = Enum.TextTruncate.AtEnd })
	return f
end

-- Лента кейса: сервер уже выбрал облик, лента только доезжает до него
local function spin(skin: string, id: string)
	local case = Skins.case(id)
	if not case then
		return
	end
	rolling = true
	drawCases()
	caseTab.result.Visible = false
	caseTab.view.frame.Visible = false
	if caseTab.strip then
		caseTab.strip:Destroy()
	end
	local strip = UI.box(caseTab.window, 0, 0, 160 * 40, 120, { BackgroundTransparency = 1 })
	caseTab.strip = strip
	local rng = Random.new()
	for i = 1, 34 do
		card(strip, (i - 1) * 160, if i == 30 then skin else Skins.roll(case, rng))
	end
	local stop = -((30 - 1) * 160 + 75 - 320 + rng:NextInteger(-55, 55))
	UI.tween(strip, 5.2, { Position = UDim2.fromOffset(stop, 0) }, Enum.EasingStyle.Quint)
	task.spawn(function()
		local last = 0
		local t = os.clock()
		while os.clock() - t < 5.2 and strip.Parent do -- щелчок на каждой карточке
			local n = math.floor(-strip.Position.X.Offset / 160)
			if n ~= last then
				last = n
				Audio.ui("hover")
			end
			task.wait()
		end
		rolling = false
		if not strip.Parent then
			return
		end
		local gun, name, rarity = skinName(skin)
		Audio.ui("confirm")
		caseTab.result.Visible = true
		caseTab.result.Text = `{gun} · {name}`
		caseTab.result.TextColor3 = rarity.Color
		caseTab.view.frame.Visible = true
		Preview.gun(caseTab.view, (Skins.parse(skin)) :: string, skin)
		ShopMenu.draw()
	end)
end

local function buildCases(p)
	caseTab.buy = {}
	for i, case in Skins.Cases do
		local f = UI.box(p, (i - 1) * 216, 0, 208, 330, { BackgroundColor3 = C.raised })
		-- сундучок из прямоугольников
		UI.box(f, 34, 26, 140, 34, { BackgroundColor3 = case.Color:Lerp(Color3.new(1, 1, 1), 0.12) })
		UI.box(f, 28, 60, 152, 62, { BackgroundColor3 = case.Color })
		UI.box(f, 94, 52, 20, 24, { BackgroundColor3 = Color3.fromRGB(214, 172, 86) })
		UI.box(f, 28, 86, 152, 4, { BackgroundColor3 = case.Color:Lerp(Color3.new(), 0.4) })
		UI.text(f, 8, 132, 192, 28, case.Name, 20, { FontFace = F.bold, TextXAlignment = MID })
		local y = 164
		for _, id in Skins.Order do
			local odds = case.Odds[id]
			if odds and odds > 0 then
				UI.text(f, 16, y, 120, 22, Skins.Rarity[id].Name, 17, { TextColor3 = Skins.Rarity[id].Color })
				UI.text(f, 120, y, 72, 22, (if odds % 1 == 0 then "%d%%" else "%.1f%%"):format(odds), 17, { Raw = true, FontFace = F.mono, TextXAlignment = RIGHT })
				y += 24
			end
		end
		caseTab.buy[i] = button(f, 12, 276, 184, 42, Lang.f("Открыть: %s", money(Money.price(case.Price))), 19, { FontFace = F.bold, TextColor3 = Color3.fromRGB(24, 18, 12) }, function()
			if rolling then
				return
			elseif data.coins < Money.price(case.Price) then
				ShopMenu.say("Не хватает жетонов", false)
			else
				Net.send("Shop", "Case", case.Id)
			end
		end)
	end
	caseTab.window = UI.box(p, 0, 350, 640, 120, { BackgroundColor3 = C.back, ClipsDescendants = true })
	UI.box(p, 318, 344, 4, 132, { BackgroundColor3 = C.T, ZIndex = 6 })
	caseTab.view = Preview.new(p, 0, 486, 640, 220)
	caseTab.view.frame.Visible = false
	caseTab.result = UI.text(p, 0, 706, 640, 40, "", 28, { FontFace = F.bold, TextXAlignment = MID, Visible = false })
	UI.text(p, 0, 750, 640, 48, "Жетоны даются за бой и не продаются. Реликвий в кейсах нет: они бывают только на аукционе.", 18, { TextColor3 = C.dim, TextWrapped = true, TextXAlignment = MID })
end

-- Аукцион --------------------------------------------------------------------------------------------

local saleTab = { rows = {}, mine = {} }
local function left(sec: number): string
	if sec <= 0 then
		return Lang.t("завершён")
	elseif sec >= 3600 then
		return Lang.f("%d ч %d мин", sec // 3600, sec % 3600 // 60)
	end
	return Lang.f("%d мин %d с", sec // 60, sec % 60)
end

local function drawLots()
	clean(saleTab.rows)
	saleTab.empty.Visible = #lots == 0
	local gone = os.clock() - lotsAt
	saleTab.lots.CanvasSize = UDim2.fromOffset(0, #lots * 62)
	for i, lot in lots do
		local gun, name, rarity = skinName(lot.skin)
		local mine = lot.who == State.player.UserId
		local row = button(saleTab.lots, 0, (i - 1) * 62, 624, 56, "", 1, { BackgroundTransparency = 0.25 }, function()
			if lot.skin == Classes.Lot then
				Preview.outfit(saleTab.view, team, data.outfit[team], "Kamikaze", 1)
			else
				Preview.gun(saleTab.view, (Skins.parse(lot.skin)) :: string, lot.skin)
			end
		end)
		UI.box(row, 0, 0, 6, 56, { BackgroundColor3 = rarity.Color })
		UI.text(row, 18, 4, 280, 28, `{gun} · {name}`, 19, { Raw = true, FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
		UI.text(row, 18, 30, 280, 22, if lot.seller == 0 then Lang.t("от игры") else lot.name or "", 16, { Raw = true, TextColor3 = C.dim, TextTruncate = Enum.TextTruncate.AtEnd })
		UI.text(row, 300, 4, 140, 28, if lot.top then money(lot.top) else "—", 19, { Raw = true, FontFace = F.mono, TextXAlignment = RIGHT })
		UI.text(row, 270, 30, 170, 22, left(math.floor(lot.left - gone)), 16, { Raw = true, TextXAlignment = RIGHT, TextColor3 = C.dim })
		if lot.seller == State.player.UserId then
			UI.text(row, 450, 0, 164, 56, "ваш лот", 18, { TextXAlignment = MID, TextColor3 = C.dim })
		elseif mine then
			UI.text(row, 450, 0, 164, 56, "вы лидируете", 18, { TextXAlignment = MID, TextColor3 = C.T })
		else
			act(row, 450, 8, 164, 40, Lang.f("Ставка %s", money(lot.next)), not data.dev and data.coins + (data.bids[lot.id] or 0) >= lot.next, function()
				Net.send("Shop", "Bid", lot.id, lot.next)
			end)
		end
		table.insert(saleTab.rows, row)
	end
end

local function drawMine()
	clean(saleTab.mine)
	local list = {}
	for skin, n in data.skins do
		table.insert(list, { skin, n })
	end
	table.sort(list, function(a, b)
		if (a[1] == selling) ~= (b[1] == selling) then
			return a[1] == selling
		end
		local pa, pb = Skins.price(a[1]), Skins.price(b[1])
		return if pa == pb then a[1] < b[1] else pa > pb
	end)
	saleTab.own.CanvasSize = UDim2.fromOffset(0, #list * 48)
	for i, item in list do
		local skin = item[1]
		local gun, name, rarity = skinName(skin)
		local base = Skins.price(skin)
		local worth = math.max(base, if Skins.rare(skin) then market.worth[skin] or 0 else 0)
		local cost = if Skins.rare(skin) then worth else Skins.cost(skin)
		local least = math.floor(math.min(worth, cost) * Config.Shop.Market.Floor / 10) * 10 -- дешевле сервер не примет
		prices[skin] = math.max(prices[skin] or (if Skins.rare(skin) then worth else math.floor(cost * Config.Shop.Market.Floor / 10) * 10), least)
		local row = button(saleTab.own, 0, (i - 1) * 48, 624, 44, "", 1, { BackgroundTransparency = 0.25 }, function()
			Preview.gun(saleTab.view, (Skins.parse(skin)) :: string, skin)
		end)
		UI.box(row, 0, 0, 6, 44, { BackgroundColor3 = rarity.Color })
		UI.text(row, 16, 0, 216, 44, `{gun} · {name}` .. (if item[2] > 1 then ` ×{item[2]}` else ""), 17, { Raw = true, FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
		act(row, 234, 5, 112, 34, Lang.f("Сдать %s", money(Skins.scrap(skin))), false, function()
			Net.send("Shop", "Scrap", skin)
		end)
		for j, d in { -1, 1 } do
			button(row, 352 + (j - 1) * 118, 5, 30, 34, if d < 0 then "−" else "+", 22, { BackgroundColor3 = C.line }, function()
				prices[skin] = math.clamp(math.floor(prices[skin] * (if d < 0 then 0.8 else 1.25)), least, 10 ^ 9)
				drawMine()
			end)
		end
		UI.text(row, 384, 0, 84, 44, money(prices[skin]), 17, { Raw = true, FontFace = F.mono, TextXAlignment = MID })
		act(row, 508, 5, 112, 34, "На торги", true, function()
			Net.send("Shop", "Sell", skin, prices[skin])
		end)
		table.insert(saleTab.mine, row)
	end
	saleTab.none.Text = Lang.t("Пока пусто: купите облик или откройте кейс")
	saleTab.none.Visible = #list == 0
end

local function scroll(p, y, h)
	return UI.new("ScrollingFrame", { Position = UDim2.fromOffset(0, y), Size = UDim2.fromOffset(640, h), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 6, CanvasSize = UDim2.fromOffset(0, 0), Parent = p })
end

local function buildSale(p)
	saleTab.view = Preview.new(p, 0, 0, 640, 170)
	saleTab.market = UI.text(p, 0, 456, 640, 24, "", 17, { TextColor3 = C.good, TextXAlignment = MID })
	saleTab.lots = scroll(p, 180, 272)
	saleTab.empty = UI.text(p, 0, 300, 640, 40, "Лотов пока нет или аукцион недоступен", 20, { TextColor3 = C.dim, TextXAlignment = MID })
	UI.text(p, 0, 512, 640, 28, "Мои облики", 22, { FontFace = F.bold })
	saleTab.season = UI.text(p, 0, 480, 640, 24, "", 17, { TextColor3 = Skins.Rarity.Season.Color, TextXAlignment = MID })
	saleTab.fee = UI.text(p, 200, 514, 440, 26, "", 17, { TextColor3 = C.dim, TextXAlignment = RIGHT })
	saleTab.own = scroll(p, 546, 240)
	saleTab.none = UI.text(p, 0, 620, 640, 40, "Пока пусто: купите облик или откройте кейс", 20, { TextColor3 = C.dim, TextXAlignment = MID })
end

-- Каркас ------------------------------------------------------------------------------------------------

function ShopMenu.draw()
	if not page or not page.Visible then
		return
	end
	coins.Text = Lang.f("Жетоны: %s", money(data.coins))
	if current == "Skin" then
		drawSkins()
	elseif current == "Wear" then
		drawWear()
	elseif current == "Class" then
		drawClasses()
	elseif current == "Case" then
		drawCases()
	else
		saleTab.fee.Text = Lang.f("комиссия торгов %d%%", Config.Shop.Auction.Fee * 100)
		local days = math.ceil((Config.Shop.Season.Till - workspace:GetServerTimeNow()) / 86400)
		saleTab.season.Text = if days > 0 then Lang.f("Лимитированная серия: 100 обликов, ещё %d дней, по одному лоту каждые 8 часов", days) else ""
		saleTab.market.Text = Lang.f("Индекс рынка %s (+%s%% за неделю) · фонд выкупа %s", ("%.3f"):format(market.level), ("%.1f"):format(math.max(0, market.week) * 100), money(market.fund))
		drawLots()
		drawMine()
	end
end

function ShopMenu.say(text: string, ok: boolean)
	note.Text = Lang.t(text)
	note.TextColor3 = if ok then C.T else C.red
	noteTill = os.clock() + 3.5
	Audio.ui(if ok then "confirm" else "deny")
end

local function choose(id: string)
	current = id
	for name, p in pages do
		p.Visible = name == id
	end
	for name, b in tabs do
		b.BackgroundColor3 = if name == id then Color3.fromRGB(62, 58, 48) else C.raised
	end
	if id == "Sale" then
		Net.send("Shop", "Lots")
	end
	ShopMenu.draw()
end

function ShopMenu.open(tab: string?)
	team = State.team() or team -- форма той стороны, за которую сейчас играют
	choose(tab or current)
end

local angle = 0
local turned = 0
function ShopMenu.step(dt: number)
	if not page or not page.Visible or not State.menu then
		return
	end
	angle += dt * 0.5
	local view = if current == "Skin" then skinTab.view elseif current == "Wear" then wearTab.view elseif current == "Class" then classTab.view elseif current == "Case" then caseTab.view else saleTab.view
	turned += dt
	if view.model and turned > 1 / 32 then -- окно с моделью рисуется заново при каждом повороте
		turned = 0
		Preview.look(view, if current == "Wear" or current == "Class" then math.sin(angle) * 0.7 else math.sin(angle) * 0.5)
	end
	if noteTill > 0 and os.clock() > noteTill then
		note.Text, noteTill = "", 0
	end
end

function ShopMenu.build(p)
	page = p
	coins = UI.text(p, 0, 0, 330, 40, "", 28, { FontFace = F.bold, TextColor3 = C.T })
	note = UI.text(p, 300, 0, 340, 40, "", 19, { TextXAlignment = RIGHT, TextWrapped = true })
	for i, t in { { "Skin", "Оружие" }, { "Wear", "Бойцы" }, { "Class", "Классы" }, { "Case", "Кейсы" }, { "Sale", "Аукцион" } } do
		tabs[t[1]] = button(p, (i - 1) * 129, 48, 124, 46, t[2], 19, { FontFace = F.bold }, function()
			choose(t[1])
		end)
		pages[t[1]] = UI.box(p, 0, 108, 640, 810, { BackgroundTransparency = 1, Visible = false })
	end
	buildSkins(pages.Skin)
	buildWear(pages.Wear)
	buildClasses(pages.Class)
	buildCases(pages.Case)
	buildSale(pages.Sale)
	table.insert(Lang.changed, ShopMenu.draw)
	for _, name in { "Market", "MarketStep" } do
		ReplicatedStorage:GetAttributeChangedSignal(name):Connect(function()
			if page and page.Visible then -- раз в полчаса; спрятанную вкладку не перерисовываем, её рисует open
				ShopMenu.draw()
			end
		end)
	end
	Net.on("Profile", function(new)
		data = new
		ShopMenu.draw()
	end)
	Net.on("Shop", function(what: string, a: any, b: any)
		if what == "Say" then
			ShopMenu.say(a, b)
		elseif what == "Case" then
			spin(a, b)
		elseif what == "Lots" then
			lots, lotsAt = a, os.clock()
			market = b or market
			ShopMenu.draw()
		end
	end)
end

return ShopMenu
