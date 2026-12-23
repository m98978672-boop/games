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

local Touch = {}
local screen
local stick = Vector2.zero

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
	root, screen = UI.screen("Touch", 12)
	local function key(text: string, x: number, y: number, size: number, down: (boolean) -> ())
		local b = UI.new("TextButton", {
			Size = UDim2.fromOffset(size, size), Position = UDim2.new(1, x, 1, y), AnchorPoint = Vector2.new(0.5, 0.5),
			BackgroundTransparency = 0.45, BackgroundColor3 = UI.C.raised, Text = text, TextSize = size * 0.24, FontFace = UI.F.bold, Corner = 14, Parent = root,
		})
		b.InputBegan:Connect(function(input)
			if input.UserInputType == Enum.UserInputType.Touch then
				down(true)
			end
		end)
		b.InputEnded:Connect(function(input)
			if input.UserInputType == Enum.UserInputType.Touch then
				down(false)
			end
		end)
	end
	key("Взять", -830, -120, 100, function(on)
		actions.Grab(on)
	end)
	key("Бинт", -590, -240, 100, function(on)
		actions.Heal(on)
	end)
	key("Сдаться", -710, -240, 100, function(on)
		actions.Yield(on)
	end)
	key("Огонь", -170, -330, 150, function(on)
		if on and State.pilot then
			Drone.fire()
		elseif on then
			Gun.press()
		else
			Gun.release()
		end
	end)
	key("Прицел", -340, -250, 116, function(on)
		if Carry.busy() then
			Carry.shield(on)
		elseif State.weapon and State.weapon.Class == "Grenade" then
			Gun.aim(on) -- держит, пока палец на кнопке
		elseif on then
			Gun.aim(not Gun.isAiming())
		end
	end)
	key("Заряд. (R)", -470, -120, 100, function(on)
		if on then
			Gun.reload()
		end
	end)
	key("Сесть", -120, -520, 100, function(on)
		if on then
			Movement.toggleCrouch()
		end
	end)
	key("Лечь", -120, -630, 96, function(on)
		if on then
			Movement.toggleProne()
		end
	end)
	key("‹", -400, -590, 84, function(on)
		Movement.touchLean = if on then -1 else 0
	end)
	key("›", -300, -590, 84, function(on)
		Movement.touchLean = if on then 1 else 0
	end)
	key("Бег", -270, -480, 100, function(on)
		Movement.touchSprint = on
	end)
	key("Смена", -590, -120, 100, function(on)
		if on then
			Gun.swap()
		end
	end)
	key("Бросить", -710, -120, 100, function(on)
		if on then
			Net.send("Drop")
		end
	end)
	for i, extra in { { "F", "Use" }, { "Чат", "Chat" }, { "Купить", "Buy" }, { "Меню", "Menu" } } do
		key(extra[1], -110 - (i - 1) * 118, -770, 96, function(on)
			actions[extra[2]](on)
		end)
	end
end

function Touch.step(dt: number)
	if stick.Magnitude > 0.15 then
		Cam.extra += Vector2.new(stick.X, -stick.Y) * stick.Magnitude * 1500 * dt
	end
	if screen then
		screen.Enabled = not State.menu and not State.buy
	end
end

return Touch
