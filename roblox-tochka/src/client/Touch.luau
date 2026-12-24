-- Телефоны и геймпады: кнопки на экране, взгляд пальцем и правым стиком.
local UserInputService = game:GetService("UserInputService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Net = require(Shared.Net)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Cam = require(script.Parent.Cam)
local Gun = require(script.Parent.Gun)
local Movement = require(script.Parent.Movement)
local Carry = require(script.Parent.Carry)
local Drone = require(script.Parent.Drone)
local Yield = require(script.Parent.Yield)
local Buy = require(script.Parent.Buy)
local HUD = require(script.Parent.HUD)
local Lang = require(Shared.Lang)
local Weapons = require(Shared.Weapons)

local Touch = {}
local screen
local stick = Vector2.zero
local shown: { any } = {}
local lookAt = 0
local looks: { [any]: boolean } = {} -- пальцы, которые ведут взгляд
local strip: any
local cells: { any } = {}
local jumpAt, jumping, idleAt = 0, false, 0
local breath = false

-- Ряд оружия внизу: тот же порядок, что у колеса мыши
local ORDER = { 1, 2, 4, 5, 6, 3, 7 }
local CLUSTER = 438 -- столько места справа занимают кнопки, которые видны всегда

local function drawStrip(k: number)
	local n = 0
	for i, cell in cells do
		local w = State.slots[ORDER[i]]
		cell.b.Visible = State.alive and not State.pilot and w and true or false -- пустое место приходит как false
		if w then
			n += 1
			local on = ORDER[i] == (Gun.picking() or State.slot)
			cell.b.Text = `{ORDER[i]} {Lang.t(Weapons.get(w.id).Name)}` -- номер нужен подсказкам: «7 и ЛКМ»
			cell.b.BackgroundColor3 = if on then UI.C.T else UI.C.raised
			cell.b.TextColor3 = if on then Color3.fromRGB(24, 18, 12) else UI.C.text
		end
	end
	local wide = workspace.CurrentCamera.ViewportSize.X / math.max(UI.scale(strip.Parent), 0.01)
	local one = if n > 5 then 66 else 78
	for _, cell in cells do
		cell.b.Size = UDim2.fromOffset(one - 5, 56)
	end
	strip.Position = UDim2.new(0, math.min(wide / 2 - 40, wide - CLUSTER * k - n * one / 2), 1, -10)
end

function Touch.start(actions: { [string]: (boolean) -> () })
	UserInputService.InputBegan:Connect(function(input, processed)
		if input.UserInputType == Enum.UserInputType.Touch and not processed and input.Position.X > workspace.CurrentCamera.ViewportSize.X * 0.4 then
			looks[input] = true
		end
	end)
	UserInputService.InputEnded:Connect(function(input)
		looks[input] = nil
	end)
	UserInputService.InputChanged:Connect(function(input)
		if input.KeyCode == Enum.KeyCode.Thumbstick2 then
			stick = Vector2.new(input.Position.X, input.Position.Y)
		elseif looks[input] then
			Cam.extra += Vector2.new(input.Delta.X, input.Delta.Y) * 2.2
		end
	end)

	if not UserInputService.TouchEnabled or UserInputService.KeyboardEnabled then
		return
	end
	local root
	root, screen = UI.screen("Touch", 12, 640)
	-- правая гроздь растёт из угла: её размер — в настройках
	local hand = UI.new("Frame", { Name = "Hand", Size = UDim2.fromOffset(10, 10), Position = UDim2.fromScale(1, 1), AnchorPoint = Vector2.new(1, 1), BackgroundTransparency = 1, Parent = root })
	local grow = Instance.new("UIScale")
	grow.Parent = hand
	local function resize()
		grow.Scale = math.clamp(State.settings.touch or 1, 0.8, 1.2)
	end
	resize()
	State.Settings:Connect(resize)

	--[[
		x и y — центр от правого нижнего угла. mark — клавиша, которой кнопка соответствует: подсказки говорят
		«держите F», и видно, что нажать. when — когда показывать, on — горит, пока включено, drag — палец на
		кнопке продолжает вести взгляд.
	]]
	local function key(text: string, mark: string?, x: number, y: number, size: number, down: (boolean) -> (), o: any)
		o = o or {}
		local b = UI.new("TextButton", {
			Name = text, Size = UDim2.fromOffset(size, size), Position = if o.top then UDim2.fromOffset(x, y) else UDim2.new(1, x, 1, y), AnchorPoint = Vector2.new(0.5, 0.5),
			BackgroundTransparency = 0.45, BackgroundColor3 = UI.C.raised, Text = text, TextSize = math.clamp(size * 0.23, 16, 32), FontFace = UI.F.bold, Corner = size / 2, Parent = if o.top then root else hand,
			Stroke = { UI.C.text, 1.5, 0.7 }, TextWrapped = true,
		})
		if mark then
			UI.text(b, 0, 0, size, size * 0.2, mark, math.clamp(size * 0.15, 12, 18), { Position = UDim2.fromScale(0, 0.72), TextXAlignment = Enum.TextXAlignment.Center, TextColor3 = UI.C.dim })
		end
		-- палец мог уехать с кнопки: отпускание ловим у самого касания
		b.InputBegan:Connect(function(input)
			if input.UserInputType == Enum.UserInputType.Touch then
				b.BackgroundTransparency = 0.15
				if o.drag then
					looks[input] = true
				end
				down(true)
				local done
				done = input.Changed:Connect(function()
					if input.UserInputState == Enum.UserInputState.End or input.UserInputState == Enum.UserInputState.Cancel then
						done:Disconnect()
						looks[input] = nil
						b.BackgroundTransparency = 0.45
						down(false)
					end
				end)
			end
		end)
		table.insert(shown, { b = b, when = o.when, on = o.on, always = o.always })
	end
	local function tap(fn: () -> ()): (boolean) -> ()
		return function(on)
			if on then
				fn()
			end
		end
	end

	-- Дуга большого пальца: огонь под ним, прицел и прыжок рядом, остальное по краю
	key("Огонь", "ЛКМ", -132, -214, 136, function(on)
		if on and State.pilot then
			Drone.fire()
		elseif on and not State.alive then
			if not Cam.isDying() then
				Cam.nextTarget()
			end
		elseif on then
			Movement.touchSprint = false -- на бегу не стреляют
			Gun.press()
		else
			Gun.release()
		end
	end, { drag = true, always = true })
	key("Прицел", "ПКМ", -276, -236, 104, function(on)
		if Carry.busy() then
			Carry.shield(on)
		elseif State.weapon and State.weapon.Class == "Grenade" then
			Gun.aim(on) -- держит, пока палец на кнопке
		elseif on then
			Movement.touchSprint = false
			Gun.aim(not Gun.isAiming())
		end
	end, { drag = true, on = Gun.isAiming })
	key("Прыжок", nil, -84, -78, 90, function(on)
		jumping = on
		if State.pilot then
			Drone.lift = if on then 1 else 0
		elseif on then
			jumpAt = os.clock() + 0.15 -- короткое касание тоже должно сработать
			Movement.rise()
		end
	end)
	key("Сесть", nil, -190, -78, 88, function(on)
		if State.pilot then
			Drone.lift = if on then -1 else 0
		elseif on then
			Movement.toggleCrouch()
		end
	end, { on = function()
		return State.crouch
	end })
	key("Лечь", nil, -288, -88, 80, tap(Movement.toggleProne), { on = function()
		return State.prone
	end })
	-- бег включается касанием: палец нужен, чтобы смотреть
	key("Бег", nil, -386, -196, 86, tap(function()
		Movement.touchSprint = not Movement.touchSprint
		if Movement.touchSprint then
			Gun.aim(false)
		end
	end), { on = function()
		return Movement.touchSprint
	end })
	key("Заряд. (R)", nil, -84, -346, 88, tap(Gun.reload))
	key("Смена", nil, -196, -352, 84, tap(Gun.swap))
	-- наклон тоже остаётся сам: из-за угла надо ещё и стрелять
	key("›", nil, -300, -362, 76, tap(function()
		Movement.touchLean = if Movement.touchLean == 1 then 0 else 1
	end), { on = function()
		return Movement.touchLean == 1
	end })
	key("‹", nil, -392, -316, 76, tap(function()
		Movement.touchLean = if Movement.touchLean == -1 then 0 else -1
	end), { on = function()
		return Movement.touchLean == -1
	end })
	key("F", nil, -386, -88, 92, actions.Use)
	-- по случаю
	key("Взять", "X", -484, -126, 82, actions.Grab, { when = function()
		return Carry.busy() or Carry.target() ~= nil
	end })
	key("Бинт", "H", -482, -224, 80, actions.Heal, { when = function()
		return if State.attr("Out") > 0 then State.char:GetAttribute("Stable") ~= true else State.bandages > 0 and State.attr("HP") < 95
	end })
	key("Сошки", "L", -482, -322, 74, actions.Bipod, { when = function()
		return State.restable or State.legs
	end, on = function()
		return State.legs
	end })
	key("Купить", "B", -482, -416, 84, actions.Buy, { when = Buy.canOpen })
	key("Оптика", "T", -196, -450, 74, tap(Gun.optic), { when = function()
		return State.weapon ~= nil and State.weapon.Optic ~= nil
	end })
	key("Дыхание", "Alt", -296, -456, 74, tap(function()
		breath = not breath
	end), { when = function()
		return State.aimK > 0.7 and State.winded <= 0
	end, on = function()
		return breath
	end })
	key("Дрон", "N", -390, -412, 74, tap(Drone.launch), { when = Drone.ready })
	key("Бросить", "G", -84, -450, 74, tap(function()
		if not State.blocked() then
			Net.send("Drop")
		end
	end))
	key("Сдаться", "U", -580, -150, 82, actions.Yield, { when = Yield.ready })
	key("Тротил", "K", -580, -246, 76, actions.Tnt, { when = function()
		return State.attr("Tnt") == 1
	end })
	key("Растяжка", "Y", -580, -336, 76, actions.Wire, { when = function()
		return State.attr("Tnt") > 0 and State.attr("Wires") > 0
	end })

	-- Верхний ряд. Значки самого Roblox занимают левый угол: начинаем за ними
	local top, left = if UI.compact then 42 else 118, 100
	pcall(function()
		left = math.max(left, game:GetService("GuiService").TopbarInset.Min.X / UI.scale(root) + 8)
	end)
	if not UI.compact then
		left = 60
	end
	for i, extra in { { "Меню", "Menu", "M" }, { "Чат", "Chat", "V" }, { "Свет", "Torch", "J" }, { "Счёт", "" } } do
		key(extra[1], extra[3], left + 34 + (i - 1) * 72, top, 66, if extra[2] == "" then function(on)
			HUD.board = on
		end else actions[extra[2]], { top = true, always = extra[2] ~= "Torch" })
	end

	strip = UI.new("Frame", { Name = "Strip", Size = UDim2.fromOffset(560, 56), AnchorPoint = Vector2.new(0.5, 1), BackgroundTransparency = 1, List = { "x", 5, "center" }, Parent = root })
	for i, slot in ORDER do
		local b = UI.new("TextButton", { Name = "Slot" .. slot, Size = UDim2.fromOffset(73, 56), LayoutOrder = i, BackgroundTransparency = 0.35, BackgroundColor3 = UI.C.raised, Text = "", Raw = true, TextSize = 16, TextWrapped = true, FontFace = UI.F.bold, Corner = 8, Visible = false, Parent = strip })
		b.Activated:Connect(function()
			if not State.blocked() then
				Gun.equip(slot)
			end
		end)
		cells[i] = { b = b }
	end
	State.Died:Connect(function()
		Movement.touchSprint, Movement.touchLean, breath, jumping = false, 0, false, false
		Drone.lift = 0
	end)
end

-- Своя кнопка прыжка у Roblox стоит в том же углу и накрывает наши
local function hideJump()
	local gui = State.player:FindFirstChild("PlayerGui")
	local own = gui and gui:FindFirstChild("TouchGui")
	local frame = own and own:FindFirstChild("TouchControlFrame")
	local b = frame and frame:FindFirstChild("JumpButton") :: any
	if b then
		b.Visible = false
	end
end

function Touch.step(dt: number)
	if stick.Magnitude > 0.15 then
		Cam.extra += Vector2.new(stick.X, -stick.Y) * stick.Magnitude * 1500 * dt
	end
	if not screen then
		return
	end
	screen.Enabled = not State.menu and not State.buy and not State.free
	local now = os.clock()
	if State.hum and State.alive and not State.pilot and not State.blocked() and (jumping or now < jumpAt) then
		State.hum.Jump = true -- управление Roblox каждый кадр ставит своё, поэтому повторяем
	end
	-- встал — бег выключился, выдохся — дыхание тоже
	if State.speed > 1 then
		idleAt = now
	elseif now - idleAt > 1.2 then
		Movement.touchSprint = false
	end
	if State.sprint then
		Movement.touchLean = 0
	end
	breath = breath and State.aimK > 0.5 and State.winded <= 0
	Movement.touchBreath = breath
	if now > lookAt then -- лишние кнопки прячутся, пока не нужны
		lookAt = now + 0.1
		hideJump()
		for _, item in shown do
			item.b.Visible = item.always or State.alive and (not item.when or item.when() == true)
			if item.on then
				local on = item.on() == true
				item.b.BackgroundColor3 = if on then UI.C.T else UI.C.raised
			end
		end
		drawStrip(math.clamp(State.settings.touch or 1, 0.8, 1.2))
	end
end

return Touch
