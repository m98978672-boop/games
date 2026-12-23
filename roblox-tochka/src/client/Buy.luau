-- Закупка на B: пять разделов, сначала цифра раздела, потом цифра предмета. Мышь тоже работает.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Weapons = require(Shared.Weapons)
local Config = require(Shared.Config)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)

local Buy = {}
local C, F = UI.C, UI.F
local root, screen, frame, money, hint
local columns = {}
local cat: number? = nil
local openedAt = 0

local function owned(id: string): boolean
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

local function build(team: string)
	for _, column in columns do
		column.frame:Destroy()
	end
	table.clear(columns)
	for i, info in Weapons.Categories do
		local column = UI.box(frame, 36 + (i - 1) * 296, 104, 284, 560, { BackgroundTransparency = 1 })
		local head = UI.box(column, 0, 0, 284, 44, { BackgroundColor3 = C.raised })
		UI.text(head, 14, 0, 260, 44, i .. "   " .. info.Short, 21, { FontFace = F.bold })
		local items = {}
		for n, id in Weapons.Order[team][i] do
			local def = Weapons.any(id)
			local b = UI.new("TextButton", { Position = UDim2.fromOffset(0, 50 + (n - 1) * 84), Size = UDim2.fromOffset(284, 78), BackgroundTransparency = 0, BackgroundColor3 = C.panel, Parent = column })
			UI.text(b, 14, 8, 200, 28, def.Name, 21, { FontFace = F.bold })
			local price = UI.text(b, 150, 8, 120, 28, if def.Price == 0 then "есть" else def.Price .. " $", 20, { TextXAlignment = Enum.TextXAlignment.Right })
			local note = if def.IsVest then ("гасит %d%% урона"):format(def.Absorb * 100) else ("урон %d · %d в минуту"):format(def.Damage, def.Rpm)
			UI.text(b, 14, 40, 256, 24, n .. "   " .. note, 17, { TextColor3 = C.dim })
			b.Activated:Connect(function()
				purchase(id)
			end)
			items[n] = { id = id, b = b, price = price, def = def }
		end
		columns[i] = { frame = column, head = head, items = items }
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
	local ends = State.match:GetAttribute("EndsAt") or 0
	return phase == "Live" and ends - State.now() > Config.Match.RoundTime - 14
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
			Audio.ui("soft")
		end
	else
		local item = columns[cat].items[n]
		if item then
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
	money.Text = State.money .. " $"
	hint.Text = if cat then "Цифра — предмет из раздела «" .. Weapons.Categories[cat].Short .. "»" else "Цифра — раздел, затем предмет. B закрывает."
	for i, column in columns do
		column.head.BackgroundColor3 = if cat == i then C.T else C.raised
		for _, item in column.items do
			local has = owned(item.id)
			local can = State.money >= item.def.Price
			item.b.BackgroundColor3 = if has then Color3.fromRGB(58, 62, 44) else C.panel
			item.b.BackgroundTransparency = if can or has then 0 else 0.5
			item.price.TextColor3 = if has then C.good elseif can then C.text else C.red
			if has then
				item.price.Text = "есть"
			else
				item.price.Text = if item.def.Price == 0 then "0 $" else item.def.Price .. " $"
			end
		end
	end
end

function Buy.start()
	root, screen = UI.screen("Buy", 15)
	screen.Enabled = false
	frame = UI.new("Frame", { Size = UDim2.fromOffset(1540, 700), Position = UDim2.fromScale(0.5, 0.52), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = C.back, BackgroundTransparency = 0.06, Parent = root })
	UI.text(frame, 36, 26, 400, 50, "Закупка", 38, { FontFace = F.bold })
	money = UI.text(frame, 1104, 26, 400, 50, "", 38, { FontFace = F.bold, TextXAlignment = Enum.TextXAlignment.Right, TextColor3 = C.good })
	hint = UI.text(frame, 230, 34, 860, 40, "", 20, { TextColor3 = C.dim })
end

Buy.openedAt = openedAt

return Buy
