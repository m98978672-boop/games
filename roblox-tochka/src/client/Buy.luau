-- Закупка на B: шесть разделов с моделями предметов, сначала цифра раздела, потом цифра предмета. Мышь тоже работает.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Weapons = require(Shared.Weapons)
local Config = require(Shared.Config)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local Preview = require(script.Parent.Preview)

local Lang = require(Shared.Lang)

local Buy = {}
local C, F = UI.C, UI.F
local root, screen, frame, money, hint, refund
local columns = {}
local cat: number? = nil
local openedAt = 0

local function owned(id: string): boolean
	if id == "BANDAGE" then
		return State.bandages >= Weapons.get(id).Carry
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

local function purchase(id: string)
	Net.send("Buy", id)
	Audio.ui("buy")
end

local detail: any = {}

-- Нижняя панель: крупная модель, которая вращается, и характеристики
local function inspect(id: string)
	if detail.id == id then
		return
	end
	detail.id = id
	local def = Weapons.any(id)
	Preview.show(detail.view, id, State.team() or "T")
	detail.name.Text = Lang.t(def.Name)
	detail.info.Text = Lang.t(def.Info)
	if def.IsVest then
		detail.spec.Text = Lang.f("Гасит %d%% урона · прочность %d · скорость %d%%%s", def.Absorb * 100, def.Armor, def.Weight * 100, if def.Helmet then " · шлем" else "")
	elseif def.Class == "Grenade" then
		detail.spec.Text = Lang.f("Запал %.1f с · радиус %d · можно нести %d", def.Fuse, def.Radius, def.Carry)
	elseif def.Class == "Medic" then
		detail.spec.Text = Lang.f("Можно нести %d", def.Carry)
	elseif def.Pellets then
		detail.spec.Text = Lang.f("Дробь %d×%d · %d выстр./мин · в магазине %d · запас %d · %s", def.Pellets, def.Damage, def.Rpm, def.Mag, def.Reserve, def.Caliber)
	else
		detail.spec.Text = Lang.f("Урон %d · %d выстр./мин · магазин %d · запас %d · %s", def.Damage, def.Rpm, def.Mag, def.Reserve, def.Caliber)
	end
end

table.insert(Lang.changed, function()
	local id = detail.id
	if id then
		detail.id = nil
		inspect(id)
	end
end)

local function build(team: string)
	for _, column in columns do
		column.frame:Destroy()
	end
	table.clear(columns)
	for i, info in Weapons.Categories do
		local column = UI.box(frame, 30 + (i - 1) * 238, 92, 230, 640, { BackgroundTransparency = 1 })
		local head = UI.box(column, 0, 0, 230, 42, { BackgroundColor3 = C.raised })
		UI.text(head, 12, 0, 24, 42, tostring(i), 20, { FontFace = F.bold })
		UI.text(head, 40, 0, 182, 42, info.Short, 20, { FontFace = F.bold })
		local items = {}
		for n, id in Weapons.Order[team][i] do
			local def = Weapons.any(id)
			local b = UI.new("TextButton", { Position = UDim2.fromOffset(0, 48 + (n - 1) * 98), Size = UDim2.fromOffset(230, 92), BackgroundTransparency = 0, BackgroundColor3 = C.panel, Parent = column })
			local view = Preview.new(b, 26, 26, 200, 64)
			Preview.show(view, id, team)
			UI.text(b, 12, 4, if UI.compact then 122 else 150, 24, def.Name, 18, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
			local price = UI.text(b, 130, 4, 90, 24, "", 18, { TextXAlignment = Enum.TextXAlignment.Right })
			UI.text(b, 12, 60, 24, 26, tostring(n), 18, { TextColor3 = C.dim })
			b.MouseEnter:Connect(function()
				inspect(id)
			end)
			b.Activated:Connect(function()
				inspect(id)
				purchase(id)
			end)
			items[n] = { id = id, b = b, price = price, def = def }
		end
		columns[i] = { frame = column, head = head, items = items }
	end
	detail.id = nil
	inspect(Weapons.Order[team][1][1])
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
	cat = nil
	openedAt = os.clock()
	Audio.ui("soft")
	if on then
		build(State.team() or "T")
	end
end

function Buy.refund()
	if State.refund then
		Net.send("Refund")
		Audio.ui("click")
	end
end

function Buy.toggle()
	Buy.open(not State.buy)
end

-- true, если цифра потрачена на меню
function Buy.digit(n: number): boolean
	if not State.buy then
		return false
	end
	if not cat then
		if columns[n] then
			cat = n
			inspect(columns[n].items[1].id)
			Audio.ui("soft")
		end
	else
		local item = columns[cat].items[n]
		if item then
			inspect(item.id)
			purchase(item.id)
			cat = nil
		end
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
	hint.Text = if cat then Lang.f("Цифра — предмет из раздела «%s»", Weapons.Categories[cat].Short) else Lang.t("Цифра — раздел, затем предмет. B закрывает.")
	local back = State.refund
	refund.Visible = back ~= nil
	if back then
		refund.Text = Lang.f("R — вернуть %s: +%d $", Weapons.any(back.id).Name, back.price)
	end
	for i, column in columns do
		column.head.BackgroundColor3 = if cat == i then C.T else C.raised
		for _, item in column.items do
			local has = owned(item.id)
			local can = State.money >= item.def.Price
			item.b.BackgroundColor3 = if has then Color3.fromRGB(58, 62, 44) else C.panel
			item.b.BackgroundTransparency = if can or has then 0 else 0.5
			item.price.TextColor3 = if has then C.good elseif can then C.text else C.red
			if has then
				item.price.Text = Lang.t("есть")
			else
				item.price.Text = if item.def.Price == 0 then "0 $" else item.def.Price .. " $"
			end
		end
	end
end

function Buy.start()
	root, screen = UI.screen("Buy", 15, 985)
	screen.Enabled = false
	frame = UI.new("Frame", { Size = UDim2.fromOffset(1480, 960), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = C.back, BackgroundTransparency = 0.06, Parent = root })
	UI.text(frame, 30, 22, 400, 50, "Закупка", 38, { FontFace = F.bold })
	money = UI.text(frame, 1050, 22, 400, 50, "", 38, { FontFace = F.bold, TextXAlignment = Enum.TextXAlignment.Right, TextColor3 = C.good })
	hint = UI.text(frame, 224, 30, 820, 40, "", 20, { TextColor3 = C.dim })
	local box = UI.box(frame, 30, 744, 1420, 190, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.2 })
	detail.view = Preview.new(box, 10, 5, 520, 180)
	refund = UI.new("TextButton", { Position = UDim2.fromOffset(1000, 16), Size = UDim2.fromOffset(400, 48), BackgroundTransparency = 0, BackgroundColor3 = C.line, TextSize = 22, FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd, Visible = false, Parent = box })
	refund.Activated:Connect(Buy.refund)
	detail.name = UI.text(box, 560, 18, 430, 44, "", 36, { FontFace = F.bold })
	detail.spec = UI.text(box, 560, 66, 830, 28, "", 21, { TextColor3 = C.T })
	detail.info = UI.text(box, 560, 100, 830, 76, "", 21, { TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top, TextColor3 = C.dim })
	if UI.compact then
		UI.larger(frame, 1.35)
	end
end

Buy.openedAt = openedAt

return Buy
