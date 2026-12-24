-- Телефоны и геймпады: кнопки на экране, взгляд пальцем и правым стиком.
local UserInputService = game:GetService("UserInputService")
local Net = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Net)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Cam = require(script.Parent.Cam)
local Gun = require(script.Parent.Gun)
local Movement = require(script.Parent.Movement)
local Carry = require(script.Parent.Carry)
local Drone = require(script.Parent.Drone)
local Yield = require(script.Parent.Yield)

local Touch = {}
local screen
local stick = Vector2.zero
local shown: { any } = {}
local lookAt = 0

function Touch.start(actions: { [string]: (boolean) -> () })
	UserInputService.InputChanged:Connect(function(input, processed)
		if input.KeyCode == Enum.KeyCode.Thumbstick2 then
			stick = Vector2.new(input.Position.X, input.Position.Y)
		elseif input.UserInputType == Enum.UserInputType.Touch and not processed then
			local view = workspace.CurrentCamera.ViewportSize
			if input.Position.X > view.X * 0.4 then
				Cam.extra += Vector2.new(input.Delta.X, input.Delta.Y) * 2.2
			end
		end
	end)

	if not UserInputService.TouchEnabled or UserInputService.KeyboardEnabled then
		return
	end
	local root
	root, screen = UI.screen("Touch", 12, 640)
	local small = UI.compact
	-- x и y — центр кнопки от правого нижнего угла; w — ширина экрана, в которой это нарисовано
	local function key(text: string, x: number, y: number, size: number, down: (boolean) -> (), when: (() -> boolean)?, left: boolean?)
		local b = UI.new("TextButton", {
			Size = UDim2.fromOffset(size, size), Position = UDim2.new(if left then 0 else 1, x, if left then 0 else 1, y), AnchorPoint = Vector2.new(0.5, 0.5),
			BackgroundTransparency = 0.45, BackgroundColor3 = UI.C.raised, Text = text, TextSize = math.clamp(size * 0.24, 17, 34), FontFace = UI.F.bold, Corner = size / 2, Parent = root,
			Stroke = { UI.C.text, 1.5, 0.7 }, TextWrapped = true,
		})
		-- палец мог уехать с кнопки: отпускание ловим у самого касания
		b.InputBegan:Connect(function(input)
			if input.UserInputType == Enum.UserInputType.Touch then
				b.BackgroundTransparency = 0.15
				down(true)
				local done
				done = input.Changed:Connect(function()
					if input.UserInputState == Enum.UserInputState.End or input.UserInputState == Enum.UserInputState.Cancel then
						done:Disconnect()
						b.BackgroundTransparency = 0.45
						down(false)
					end
				end)
			end
		end)
		if when then
			table.insert(shown, { b = b, when = when })
		end
	end
	-- на телефоне кнопки стоят дугой вокруг большого пальца, на планшете — той же дугой, но просторнее
	key("Огонь", -120, -232, 128, function(on)
		if on and State.pilot then
			Drone.fire()
		elseif on then
			Gun.press()
		else
			Gun.release()
		end
	end)
	key("Прицел", -262, -196, 104, function(on)
		if Carry.busy() then
			Carry.shield(on)
		elseif State.weapon and State.weapon.Class == "Grenade" then
			Gun.aim(on) -- держит, пока палец на кнопке
		elseif on then
			Gun.aim(not Gun.isAiming())
		end
	end)
	key("Сесть", -222, -80, 86, function(on)
		if on then
			Movement.toggleCrouch()
		end
	end)
	key("Лечь", -318, -80, 80, function(on)
		if on then
			Movement.toggleProne()
		end
	end)
	key("Бег", -376, -178, 88, function(on)
		Movement.touchSprint = on
	end)
	key("Заряд. (R)", -84, -356, 86, function(on)
		if on then
			Gun.reload()
		end
	end)
	key("Смена", -190, -346, 84, function(on)
		if on then
			Gun.swap()
		end
	end)
	key("›", -290, -306, 72, function(on)
		Movement.touchLean = if on then 1 else 0
	end)
	key("‹", -376, -290, 72, function(on)
		Movement.touchLean = if on then -1 else 0
	end)
	key("F", -424, -80, 88, function(on)
		actions.Use(on)
	end)
	key("Взять", -476, -186, 78, function(on)
		actions.Grab(on)
	end, function()
		return Carry.busy() or Carry.target() ~= nil
	end)
	key("Бинт", -522, -80, 78, function(on)
		actions.Heal(on)
	end, function()
		return if State.attr("Out") > 0 then State.char:GetAttribute("Stable") ~= true else State.bandages > 0 and State.attr("HP") < 95
	end)
	key("Сошки", -196, -446, 78, function(on)
		actions.Bipod(on)
	end, function()
		return State.restable or State.legs
	end)
	key("Сдаться", -566, -178, 82, function(on)
		actions.Yield(on)
	end, Yield.ready)
	key("Тротил", -566, -282, 72, function(on)
		actions.Tnt(on)
	end, function()
		return State.attr("Tnt") == 1
	end)
	key("Растяжка", -646, -282, 72, function(on)
		actions.Wire(on)
	end, function()
		return State.attr("Tnt") > 0 and State.attr("Wires") > 0
	end)
	key("Бросить", -470, -282, 72, function(on)
		if on then
			Net.send("Drop")
		end
	end)
	local top = if small then 42 else 96
	for i, extra in { { "Меню", "Menu" }, { "Чат", "Chat" }, { "Купить", "Buy" }, { "Свет", "Torch" } } do
		key(extra[1], 136 + (i - 1) * 78, top, 68, function(on)
			actions[extra[2]](on)
		end, nil, true)
	end
end

function Touch.step(dt: number)
	if stick.Magnitude > 0.15 then
		Cam.extra += Vector2.new(stick.X, -stick.Y) * stick.Magnitude * 1500 * dt
	end
	if screen then
		screen.Enabled = not State.menu and not State.buy and not State.free
		if os.clock() > lookAt then -- лишние кнопки прячутся, пока не нужны
			lookAt = os.clock() + 0.2
			for _, item in shown do
				item.b.Visible = State.alive and item.when()
			end
		end
	end
end

return Touch
