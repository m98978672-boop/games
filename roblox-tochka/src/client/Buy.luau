--[[
	Закупка на B. Слева разделы, в середине крупные карточки, справа характеристики рядом с тем, что уже в руках,
	внизу снаряжение и две быстрые кнопки. С клавиатуры: цифра раздела, потом цифра предмета, 9 — повторить прошлую закупку.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Weapons = require(Shared.Weapons)
local Config = require(Shared.Config)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local Preview = require(script.Parent.Preview)

local Maps = require(Shared.Maps)
local Lang = require(Shared.Lang)

local Buy = {}
local C, F = UI.C, UI.F
local DARK = Color3.fromRGB(18, 20, 17)
local OWN = Color3.fromRGB(58, 62, 44)
local screen, root, frame, money, clock, hint, refund, again
local tabs, cards, kit, bars = {}, {}, {}, {}
local detail: any = {}
local tab = 4 -- автоматы
local armed = false -- раздел уже назван цифрой, следующая цифра — предмет
local side = "T"
local bought, last, lastRound = {}, {}, 0

-- Разделы удобнее, чем в арсенале: у каждого вида оружия свой
local SECTIONS = {
	{ name = "Пистолеты", cat = 4, class = "Pistol" },
	{ name = "ПП", cat = 1, class = "SMG" },
	{ name = "Дробовики", cat = 1, class = "Shotgun" },
	{ name = "Автоматы", cat = 2 },
	{ name = "Винтовки", cat = 3 },
	{ name = "Пулемёты", cat = 4, class = "MG" },
	{ name = "Броня и бинты", cat = 5 },
	{ name = "Гранаты", cat = 6 },
}

local function arms(): { string }?
	local map = Maps.get(State.match:GetAttribute("Map"))
	return map and map.Arms
end

local function goods(n: number): { string }
	local section = SECTIONS[n]
	local out = {}
	for _, id in Weapons.shelf(side, arms())[section.cat] do
		local def = Weapons.any(id)
		if not section.class or def.Class == section.class then
			table.insert(out, id)
		end
	end
	return out
end

local function owned(id: string): boolean
	if id == "BANDAGE" then
		return State.bandages > 0
	end
	if id == "KIT" then
		return State.kit == true
	end
	if State.vest == id then
		return true
	end
	for _, w in State.slots do
		if w and w.id == id then
			return true
		end
	end
	return false
end

local function full(id: string): boolean
	local def = Weapons.any(id)
	if id == "BANDAGE" then
		return State.bandages >= def.Carry
	elseif def.Class == "Grenade" then
		local w = State.slots[def.Slot]
		return w and w.id == id and (w.mag or 1) >= def.Carry
	end
	return owned(id)
end

local function purchase(id: string)
	if full(id) or State.money < Weapons.any(id).Price then
		Audio.ui("soft")
		return
	end
	table.insert(bought, id)
	Net.send("Buy", id)
	Audio.ui("buy")
end

-- Чем похвастается ствол: доли от лучшего значения в игре
local function rate(def): { number }
	return {
		math.min(1, def.Damage * (def.Pellets or 1) / 130),
		math.min(1, def.Rpm / 1100),
		math.clamp(1 - def.Aim / 1.1, 0.04, 1),
		math.clamp(1 - (def.Kick[1] + def.Kick[2]) / 5, 0.04, 1),
		math.min(1, def.Pen / 1.6),
		math.clamp((def.Weight - 0.7) / 0.3, 0.04, 1),
	}
end
local BARS = { "Урон", "Темп стрельбы", "Кучность", "Удержание", "Пробитие", "Подвижность" }

local function inspect(id: string)
	if detail.id == id then
		return
	end
	detail.id = id
	local def = Weapons.any(id)
	Preview.show(detail.view, id, side)
	detail.name.Text = Lang.t(def.Name)
	detail.info.Text = Lang.t(def.Info)
	local gun = not def.IsVest and def.Class ~= "Grenade" and def.Class ~= "Medic"
	if def.IsVest then
		detail.spec.Text = Lang.f("Держит спереди: %s · со спины: %s%s", Lang.t(Weapons.HOLDS[Weapons.holds(def.Plate)]), Lang.t(Weapons.HOLDS[Weapons.holds(def.Back)]), if def.Helm then Lang.t(" · каска") else "")
	elseif def.Class == "Grenade" then
		detail.spec.Text = Lang.f("Запал %.1f с · радиус %d · можно нести %d", def.Fuse, def.Radius, def.Carry)
	elseif def.Kit then
		detail.spec.Text = Lang.f("Разминирование: %.1f с вместо %d", Config.Match.DefuseTime * Config.Match.KitTime, Config.Match.DefuseTime)
	elseif def.Class == "Medic" then
		detail.spec.Text = Lang.f("Можно нести %d", def.Carry)
	else
		detail.spec.Text = Lang.f("Магазин %d · запас %d · %s", def.Mag, def.Reserve, def.Caliber)
	end
	local mine = nil
	if gun then
		local w = State.slots[if Weapons.isPistol(def) then 2 else 1]
		mine = w and w.id ~= id and Weapons.get(w.id) or nil
	end
	detail.versus.Text = if mine then Lang.f("Белая черта — ваш %s", mine.Name) else ""
	local new, old = if gun then rate(def) else {}, if mine then rate(mine) else {}
	for i, bar in bars do
		bar.box.Visible = gun
		if gun then
			UI.tween(bar.fill, 0.18, { Size = UDim2.fromScale(new[i], 1) })
			bar.fill.BackgroundColor3 = if not mine or math.abs(new[i] - old[i]) < 0.02 then C.T elseif new[i] > old[i] then C.good else C.red
			bar.mark.Visible = mine ~= nil and mine ~= false
			if mine then
				bar.mark.Position = UDim2.fromScale(old[i], 0.5)
			end
		end
	end
end

table.insert(Lang.changed, function()
	local id = detail.id
	if id then
		detail.id = nil
		inspect(id)
	end
end)

-- Карточки раздела: две в ряд, крупно
local function show(n: number)
	tab = n
	for _, card in cards do
		card.b:Destroy()
	end
	table.clear(cards)
	local list = goods(n)
	for i, id in list do
		local def = Weapons.any(id)
		local x, y = (i - 1) % 2 * 382, (i - 1) // 2 * 226
		local b = UI.new("TextButton", { Position = UDim2.fromOffset(300 + x, 100 + y), Size = UDim2.fromOffset(370, 214), BackgroundTransparency = 0, BackgroundColor3 = C.panel, Stroke = { C.line, 2 }, Parent = frame })
		local view = Preview.new(b, 8, 40, 354, 128)
		Preview.show(view, id, side)
		UI.text(b, 14, 8, 30, 30, tostring(i), 22, { TextColor3 = C.dim, FontFace = F.bold })
		UI.text(b, 42, 8, 314, 30, def.Name, 24, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
		local price = UI.text(b, 14, 174, 200, 32, "", 24, { FontFace = F.bold })
		local note = UI.text(b, 150, 174, 206, 32, "", 19, { TextColor3 = C.dim, TextXAlignment = Enum.TextXAlignment.Right })
		b.MouseEnter:Connect(function()
			inspect(id)
		end)
		b.Activated:Connect(function()
			inspect(id)
			purchase(id)
		end)
		cards[i] = { id = id, b = b, price = price, note = note, def = def }
	end
	local focus = list[1]
	for _, id in list do
		if owned(id) then
			focus = id
		end
	end
	if focus then
		detail.id = nil
		inspect(focus)
	end
end

function Buy.canOpen(): boolean
	local phase = State.current()
	if not State.alive then
		return false
	end
	if phase == "Freeze" then
		return true
	end
	local card = State.card()
	local till = math.max(State.match:GetAttribute("BuyTill") or 0, card and card:GetAttribute("BuyTill") or 0)
	return phase == "Live" and State.now() < till
end

function Buy.open(on: boolean)
	if on and not Buy.canOpen() then
		return
	end
	if on == State.buy then
		return
	end
	State.buy = on
	screen.Enabled = on
	armed = false
	Audio.ui("soft")
	if on then
		side = State.team() or "T"
		local round = State.match:GetAttribute("Round") or 0
		if round ~= lastRound then
			lastRound = round
			if #bought > 0 then
				last, bought = bought, {}
			end
		end
		show(if #goods(tab) > 0 then tab else 4)
	end
end

function Buy.refund()
	if State.refund then
		local at = table.find(bought, State.refund.id)
		if at then
			table.remove(bought, at)
		end
		Net.send("Refund")
		Audio.ui("click")
	end
end

-- Прошлая закупка: сколько стоит то, чего сейчас не хватает
local function missing(): ({ string }, number)
	local list, sum = {}, 0
	for _, id in last do
		if Weapons.sold(id, side, arms()) and not full(id) then
			table.insert(list, id)
			sum += Weapons.any(id).Price
		end
	end
	return list, sum
end

function Buy.again()
	for _, id in missing() do
		if State.money >= Weapons.any(id).Price then
			table.insert(bought, id)
			Net.send("Buy", id)
		end
	end
	Audio.ui("buy")
end

function Buy.toggle()
	Buy.open(not State.buy)
end

-- true, если цифра потрачена на меню
function Buy.digit(n: number): boolean
	if not State.buy then
		return false
	end
	if n == 9 then
		Buy.again()
	elseif armed then
		local item = cards[n]
		if item then
			inspect(item.id)
			purchase(item.id)
			armed = false
		end
	elseif SECTIONS[n] and #goods(n) > 0 then
		armed = true
		show(n)
		Audio.ui("soft")
	end
	return true
end

function Buy.step()
	if not State.buy then
		return
	end
	if not Buy.canOpen() then
		Buy.open(false)
		return
	end
	Preview.look(detail.view, math.sin(os.clock() * 0.6) * 0.75)
	money.Text = State.money .. " $"
	local card = State.card()
	local till = math.max(State.match:GetAttribute("BuyTill") or 0, card and card:GetAttribute("BuyTill") or 0)
	clock.Text = UI.clock(till - State.now())
	hint.Text = if UI.compact then "" elseif armed then Lang.f("Цифра — предмет из раздела «%s»", SECTIONS[tab].name) else Lang.t("Цифра — раздел, затем предмет. B закрывает.")
	local back = State.refund
	refund.Visible = back ~= nil
	if back then
		refund.Text = Lang.f("R — вернуть %s: +%d $", Weapons.any(back.id).Name, back.price)
	end
	local list, sum = missing()
	again.Visible = #list > 0
	if again.Visible then
		again.Text = Lang.f("9 — как в прошлый раз: %d $", sum)
		again.TextColor3 = if State.money >= sum then C.text else C.red
	end
	for i, t in tabs do
		local on = i == tab
		t.b.BackgroundColor3 = if on then C.T else C.raised
		t.name.TextColor3 = if on then DARK else C.text
		t.num.TextColor3 = if on then DARK else C.dim
		local have = ""
		for _, id in goods(i) do
			if owned(id) then
				have = Lang.t(Weapons.any(id).Name)
			end
		end
		t.have.Text = have
		t.have.TextColor3 = if on then DARK else C.good
	end
	for _, item in cards do
		local has, max = owned(item.id), full(item.id)
		local can = State.money >= item.def.Price
		item.b.BackgroundColor3 = if has then OWN elseif detail.id == item.id then C.raised else C.panel
		item.b.BackgroundTransparency = if can or has then 0 else 0.5
		item.price.TextColor3 = if max then C.good elseif can then C.text else C.red
		item.price.Text = if max then Lang.t("есть") else item.def.Price .. " $"
		item.note.Text = if not max and not can then Lang.f("не хватает %d $", item.def.Price - State.money) else ""
	end
	-- снаряжение: что уже на бойце
	local vest = State.vest and Weapons.any(State.vest)
	local nades = 0
	for slot = 4, 6 do
		local w = State.slots[slot]
		nades += if w then w.mag or 1 else 0
	end
	for i, value in { State.slots[1] and Lang.t(Weapons.get(State.slots[1].id).Name) or "—", State.slots[2] and Lang.t(Weapons.get(State.slots[2].id).Name) or "—", vest and Lang.t(vest.Name) or "—", Lang.f("бинты %d · гранаты %d", State.bandages, nades) .. (if State.kit then Lang.t("  ·  набор сапёра") else "") } do
		kit[i].Text = value
	end
end

function Buy.start()
	root, screen = UI.screen("Buy", 15, 985)
	screen.Enabled = false
	frame = UI.new("Frame", { Size = UDim2.fromOffset(1480, 940), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = C.back, BackgroundTransparency = 0.06, Parent = root })
	UI.text(frame, 30, 20, 240, 50, "Закупка", 38, { FontFace = F.bold })
	hint = UI.text(frame, 300, 28, 550, 40, "", 20, { TextColor3 = C.dim })
	-- пальцем окно больше ничем не закрыть
	local shut = UI.new("TextButton", { Name = "Close", Position = UDim2.fromOffset(1382, 10), Size = UDim2.fromOffset(84, 78), Text = "×", Raw = true, TextSize = 52, FontFace = F.bold, BackgroundTransparency = 0, BackgroundColor3 = C.line, Parent = frame })
	shut.Activated:Connect(function()
		Buy.open(false)
	end)
	clock = UI.text(frame, 860, 20, 120, 50, "", 30, { FontFace = F.bold, TextXAlignment = Enum.TextXAlignment.Right, TextColor3 = C.dim })
	money = UI.text(frame, 1000, 20, 360, 50, "", 38, { FontFace = F.bold, TextXAlignment = Enum.TextXAlignment.Right, TextColor3 = C.good })
	for i, section in SECTIONS do
		local b = UI.new("TextButton", { Position = UDim2.fromOffset(30, 100 + (i - 1) * 84), Size = UDim2.fromOffset(254, 76), BackgroundTransparency = 0, BackgroundColor3 = C.raised, Parent = frame })
		local num = UI.text(b, 14, 0, 24, 76, tostring(i), 24, { FontFace = F.bold, TextColor3 = C.dim })
		local name = UI.text(b, 44, 10, 202, 30, section.name, 22, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
		local have = UI.text(b, 44, 40, 202, 26, "", 18, { TextTruncate = Enum.TextTruncate.AtEnd })
		b.Activated:Connect(function()
			armed = false
			show(i)
			Audio.ui("soft")
		end)
		tabs[i] = { b = b, num = num, name = name, have = have }
	end
	local box = UI.box(frame, 1066, 100, 384, 664, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.2 })
	detail.view = Preview.new(box, 12, 10, 360, 176)
	detail.name = UI.text(box, 20, 192, 344, 40, "", 32, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
	detail.spec = UI.text(box, 20, 232, 344, 50, "", 20, { TextColor3 = C.T, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top })
	for i, name in BARS do
		local row = UI.box(box, 20, 286 + (i - 1) * 36, 344, 32, { BackgroundTransparency = 1 })
		UI.text(row, 0, 0, 170, 32, name, 19, { TextColor3 = C.dim, TextTruncate = Enum.TextTruncate.AtEnd })
		local track = UI.box(row, 176, 11, 168, 10, { BackgroundColor3 = C.back })
		local fill = UI.box(track, 0, 0, 0, 10, { BackgroundColor3 = C.T, Size = UDim2.fromScale(0, 1) })
		local mark = UI.box(track, 0, 0, 3, 20, { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = C.text, ZIndex = 3 })
		bars[i] = { box = row, fill = fill, mark = mark }
	end
	detail.versus = UI.text(box, 20, 504, 344, 26, "", 17, { TextColor3 = C.dim, TextTruncate = Enum.TextTruncate.AtEnd })
	detail.info = UI.text(box, 20, 536, 344, 118, "", 20, { TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top })
	-- нижняя полоса
	local low = UI.box(frame, 30, 788, 1420, 122, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.2 })
	for i, name in { "Основное", "Пистолет", "Броня", "Подсумок" } do
		local x = 20 + (i - 1) * 236
		UI.text(low, x, 18, 224, 26, name, 18, { TextColor3 = C.dim })
		kit[i] = UI.text(low, x, 46, 224, 50, "—", 24, { FontFace = F.bold, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top })
	end
	local function wide(y: number, fn): any
		local b = UI.new("TextButton", { Position = UDim2.fromOffset(980, y), Size = UDim2.fromOffset(424, 48), BackgroundTransparency = 0, BackgroundColor3 = C.line, TextSize = 22, FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd, Visible = false, Parent = low })
		b.Activated:Connect(fn)
		return b
	end
	again = wide(9, Buy.again)
	refund = wide(65, Buy.refund)
	if UI.compact then
		UI.larger(frame, 1.25)
	end
end

return Buy
