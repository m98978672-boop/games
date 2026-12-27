-- Точка входа клиента: запускает модули, раздаёт ввод и держит порядок кадра.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")
local Players = game:GetService("Players")

--[[
	Доска запуска и стойкая загрузка модулей.

	Пустой экран без интерфейса — это либо сорванный модуль, либо застрявший
	require: Main требует ~45 модулей подряд, и один бой раньше убивал всё
	остальное, включая меню. Теперь каждый модуль требуется через need(): бой
	или пропажа записывается красной строкой на экран, а вместо модуля
	подставляется пустышка, так что меню открывается в любом случае. Внизу
	экрана идёт трасса запуска ("требую Lights" → "Lights ok"), по ней видно,
	на чём встало, даже без Output. Всё обёрнуто в pcall: доска не может ни
	сломать запуск, ни остаться на экране, когда интерфейс поднялся.
	Проверка без Roblox: python3 tools/loadtest.py
--]]
local lines: { string } = {}
local board, bootLine, guiParent
local function flush()
	if board ~= nil then
		pcall(function()
			board.Text = table.concat(lines, "\n")
		end)
	end
end
local function note(message, source)
	if #lines >= 6 then
		return
	end
	table.insert(lines, "ОШИБКА · " .. tostring(source or "?") .. ": " .. tostring(message))
	if board ~= nil then
		pcall(function()
			board.Visible = true
		end)
	end
	flush()
end
local function step(name)
	print("[точка] " .. name)
	if bootLine ~= nil then
		pcall(function()
			bootLine.Text = "запуск: " .. name
		end)
	end
end

pcall(function()
	local me = Players.LocalPlayer
	if me ~= nil then
		guiParent = me:WaitForChild("PlayerGui", 5)
	end
	if guiParent == nil then
		return
	end
	local gui = Instance.new("ScreenGui")
	gui.Name, gui.DisplayOrder, gui.ResetOnSpawn, gui.IgnoreGuiInset = "BootTrace", 99, false, true
	local pad = Instance.new("UIPadding")
	pad.PaddingTop, pad.PaddingBottom = UDim.new(0, 8), UDim.new(0, 8)
	pad.PaddingLeft, pad.PaddingRight = UDim.new(0, 10), UDim.new(0, 10)
	board = Instance.new("TextLabel")
	board.Size = UDim2.fromScale(0.72, 0)
	board.AutomaticSize = Enum.AutomaticSize.Y
	board.Position = UDim2.fromScale(0.14, 0.03)
	board.BackgroundColor3 = Color3.fromRGB(40, 10, 10)
	board.BackgroundTransparency = 0.1
	board.BorderSizePixel = 0
	board.Font = Enum.Font.SourceSansBold
	board.TextSize = 21
	board.TextWrapped = true
	board.TextXAlignment = Enum.TextXAlignment.Left
	board.TextYAlignment = Enum.TextYAlignment.Top
	board.TextColor3 = Color3.fromRGB(255, 208, 196)
	board.Text = ""
	board.Visible = false
	board.Parent = gui
	bootLine = Instance.new("TextLabel")
	bootLine.Size = UDim2.fromScale(0.5, 0)
	bootLine.AutomaticSize = Enum.AutomaticSize.Y
	bootLine.Position = UDim2.fromScale(0.01, 0.945)
	bootLine.BackgroundColor3 = Color3.fromRGB(12, 14, 16)
	bootLine.BackgroundTransparency = 0.35
	bootLine.BorderSizePixel = 0
	bootLine.Font = Enum.Font.SourceSans
	bootLine.TextSize = 15
	bootLine.TextXAlignment = Enum.TextXAlignment.Left
	bootLine.TextColor3 = Color3.fromRGB(158, 166, 174)
	bootLine.TextWrapped = true
	bootLine.Text = "запуск: требую модули"
	bootLine.Parent = gui
	pad.Parent = board
	gui.Parent = guiParent
end)

-- необработанные ошибки игры: первые несколько выводим на экран
task.spawn(function()
	local seen = {}
	local function tell(message, source)
		local text = tostring(message or "?")
		if not seen[text] then
			seen[text] = true
			note(text, source)
		end
	end
	local okSinks, sinks = pcall(function()
		return game:GetService("ScriptSinks")
	end)
	local hooked = false
	if okSinks and sinks ~= nil then
		local okGet, sink = pcall(function()
			return sinks:GetSink("RBXScriptSink")
		end)
		if okGet and sink ~= nil and sink.Error ~= nil then
			hooked = true
			sink.Error:Connect(function(notice)
				tell(notice and notice.Message, notice and notice.Script ~= nil and notice.Script.Name or nil)
			end)
		end
	end
	local okCtx, ctx = pcall(function()
		return game:GetService("ScriptContext")
	end)
	if not hooked and okCtx and ctx ~= nil and ctx.Error ~= nil then
		ctx.Error:Connect(function(message, trace, byScript)
			tell(message, byScript ~= nil and byScript.Name or "?")
		end)
	end
end)

local Shared = ReplicatedStorage:WaitForChild("Shared", 15)
local Client = script.Parent
if Shared == nil then
	note("ReplicatedStorage.Shared не пришёл за 15 секунд", "Shared")
end

-- Пустышка вместо сорванного модуля: её можно вызывать, складывать, сравнивать,
-- писать в неё; она отдаёт 0 и пустоту, поэтому код вокруг неё живёт дальше.
local ghost
ghost = setmetatable({}, {
	__index = function()
		return ghost
	end,
	__newindex = function()
	end,
	__call = function()
		return ghost
	end,
	__add = function()
		return 0
	end,
	__sub = function()
		return 0
	end,
	__mul = function()
		return 0
	end,
	__div = function()
		return 0
	end,
	__mod = function()
		return 0
	end,
	__pow = function()
		return 0
	end,
	__unm = function()
		return 0
	end,
	__len = function()
		return 0
	end,
	__lt = function()
		return false
	end,
	__le = function()
		return false
	end,
	__eq = function(a, b)
		return a == b
	end,
	__tostring = function()
		return "0"
	end,
	__concat = function()
		return "0"
	end,
})

local dead: { string } = {}
local function need(folder, name: string): any
	if folder == nil then
		table.insert(dead, name .. " (папки нет)")
		note("Модуль " .. name .. " негде искать: папка не пришла", name)
		return ghost
	end
	step("требую " .. name)
	local holder = folder:WaitForChild(name, 8)
	if holder == nil then
		table.insert(dead, name .. " (нет в игре)")
		note("Модуль " .. name .. " не найден в игре — его надо добавить в place", name)
		return ghost
	end
	local ok, mod = pcall(require, holder :: Instance)
	if not ok or (type(mod) ~= "table" and type(mod) ~= "function") then
		table.insert(dead, name .. " (сорвался)")
		note("Модуль " .. name .. " не загрузился: " .. tostring(mod), name)
		return ghost
	end
	step(name .. " ok")
	return mod
end
local function needS(name: string): any
	return need(Shared, name)
end
local function needC(name: string): any
	return need(Client, name)
end

local Config = needS("Config")
local Net = needS("Net")
local Maps = needS("Maps")
local Light = needS("Light")
local Sounds = needS("Sounds")

local State = needC("State")
local UI = needC("UI")
local Audio = needC("Audio")
local FX = needC("FX")
local Tracers = needC("Tracers")
local Ragdoll = needC("Ragdoll")
local Characters = needC("Characters")
local Cam = needC("Cam")
local ViewModel = needC("ViewModel")
local Gun = needC("Gun")
local Movement = needC("Movement")
local BodyCam = needC("BodyCam")
local HUD = needC("HUD")
local Menu = needC("Menu")
local Buy = needC("Buy")
local QuickChat = needC("QuickChat")
local Weather = needC("Weather")
local Drone = needC("Drone")
local Lights = needC("Lights")
local Touch = needC("Touch")
local Guard = needC("Guard")
local Nades = needC("Nades")
local Carry = needC("Carry")
local Yield = needC("Yield")
local Poll = needC("Poll")
local Tutor = needC("Tutor")
local Ride = needC("Ride")
local Optic = needC("Optic")
local Hints = needC("Hints")
local Leaks = needC("Leaks")
local Trail = needC("Trail")
local Quality = needC("Quality")
local Shine = needC("Shine")
local Water = needC("Water")
local Remains = needC("Remains")
local Heap = needC("Heap")
local Torch = needC("Torch")
local Glow = needC("Glow")
local Radio = needC("Radio")
local Caller = needC("Caller")

-- Стандартный интерфейс Roblox не нужен. Вызов может не пройти с первого раза.
task.spawn(function()
	for _ = 1, 20 do
		-- двумя отдельными попытками: отказ в одном не должен отменять другое
		local a = pcall(function()
			StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.All, false)
		end)
		local b = pcall(function()
			StarterGui:SetCore("ResetButtonCallback", false)
		end)
		if a and b then
			break
		end
		task.wait(0.5)
	end
end)

-- Своё тело: в кадре видно только ноги, руки рисует ViewModel ------------------------------------

local LEGS = { LeftUpperLeg = true, LeftLowerLeg = true, LeftFoot = true, RightUpperLeg = true, RightLowerLeg = true, RightFoot = true }

local function hideSelf(char: Model)
	for _, part in char:GetDescendants() do
		if part:IsA("BasePart") then
			if part.CanQuery then
				part.CanQuery = false
			end
			local weld = part:FindFirstChildOfClass("Weld")
			local onLeg = weld and weld.Part0 and LEGS[weld.Part0.Name]
			local hide = if LEGS[part.Name] or onLeg then 0 else 1
			if part.LocalTransparencyModifier ~= hide then
				part.LocalTransparencyModifier = hide
			end
		end
	end
end

-- Новый раунд начинается на чистой карте: ни тел, ни крови. Копоть и разлитое из бочек остаются
local function freshRound()
	if State.match:GetAttribute("Grave") and State.match:GetAttribute("Mode") == "War" and (State.match:GetAttribute("Round") or 1) > 1 then
		Heap.gather() -- на «Войне» карта помнит всё, а павших свозят в ров
		return
	end
	FX.wash()
	Leaks.calm()
	Heap.clear()
	Ragdoll.clear()
end

local function leave()
	State.alive = false
	State.char, State.root, State.hum = nil, nil, nil
end

local function enter(char: Model?)
	if not char or char == State.char or not char.Parent or not char:GetAttribute("Eid") then
		return
	end
	local root = char:WaitForChild("HumanoidRootPart", 5) :: BasePart
	local hum = char:WaitForChild("Humanoid", 5)
	State.char, State.root, State.hum = char, root, hum
	State.alive = true
	FX.warm() -- запас деталей взрыва готовим заранее, а не в момент гранаты
	local _, yaw = root.CFrame:ToOrientation()
	State.yaw, State.pitch = yaw, 0
	hideSelf(char)
	Tracers.clear()
	if State.current() == "Freeze" then
		freshRound() -- страховка: начало раунда могло прийти раньше, чем карта догрузилась
	end
	if State.menu then
		Menu.open(false)
	end
	State.Spawned:Fire(char)
end

-- Событие и сам персонаж приходят разными путями, поэтому слушаем оба
Net.on("Spawned", function(char: Model?)
	enter(char or State.player.Character)
end)
State.player.CharacterAdded:Connect(function(char)
	task.defer(enter, char)
end)

State.Died:Connect(function()
	leave()
	Buy.open(false)
	QuickChat.open(false)
end)

-- Ввод --------------------------------------------------------------------------------------------------

local K = Config.Keys
local DIGITS = {
	[Enum.KeyCode.One] = 1, [Enum.KeyCode.Two] = 2, [Enum.KeyCode.Three] = 3, [Enum.KeyCode.Four] = 4, [Enum.KeyCode.Five] = 5,
	[Enum.KeyCode.Six] = 6, [Enum.KeyCode.Seven] = 7, [Enum.KeyCode.Eight] = 8, [Enum.KeyCode.Nine] = 9,
}

local actions = {
	Use = function(on: boolean)
		if State.alive then
			Net.send("Use", on)
		end
	end,
	Heal = function(on: boolean)
		if State.alive and not State.blocked() then
			Net.send("Heal", on)
		end
	end,
	Grab = function(on: boolean)
		if on and not State.blocked() and not Optic.wipe() and not Carry.press() then
			ViewModel.inspect()
		end
	end,
	Bipod = function(on: boolean)
		if on then
			Movement.toggleLegs()
		end
	end,
	Torch = function(on: boolean)
		if on and not State.menu then
			Torch.toggle()
		end
	end,
	Tnt = function(on: boolean)
		if on and State.alive and not State.blocked() and State.attr("Tnt") > 0 then
			Net.send("Mine", "Tnt")
		end
	end,
	Wire = function(on: boolean)
		if on and State.alive and not State.blocked() and State.attr("Tnt") > 0 then
			Net.send("Mine", "Wire")
		end
	end,
	Yield = function(on: boolean)
		if on and not State.blocked() then
			Yield.press()
		end
	end,
	Chat = function(on: boolean)
		if on and not State.menu then
			QuickChat.toggle()
		end
	end,
	Buy = function(on: boolean)
		if on and not State.menu then
			Buy.toggle()
		end
	end,
	Menu = function(on: boolean)
		if on then
			Menu.toggle()
		end
	end,
}

UserInputService.InputBegan:Connect(function(input, processed)
	if UserInputService:GetFocusedTextBox() then
		return
	end
	local key = input.KeyCode
	if input.UserInputType == Enum.UserInputType.MouseButton1 or key == Enum.KeyCode.ButtonR2 then
		if processed or State.blocked() then
			return
		end
		if State.pilot then
			Drone.fire()
		elseif State.alive then
			Gun.press()
		elseif not Cam.isDying() then
			Cam.nextTarget()
		end
	elseif input.UserInputType == Enum.UserInputType.MouseButton2 or key == Enum.KeyCode.ButtonL2 then
		if State.blocked() or State.pilot then
			return
		elseif Carry.busy() then
			Carry.shield(true)
		else
			Gun.aim(true)
		end
	elseif DIGITS[key] then
		local n = DIGITS[key]
		if not Buy.digit(n) and not QuickChat.digit(n) and not Carry.digit(n) and n <= 7 then
			Gun.equip(n)
		end
	elseif key == Enum.KeyCode.Return then
		QuickChat.type()
	elseif key == K.Reload or key == Enum.KeyCode.ButtonX then
		if State.buy then
			Buy.refund()
		else
			Gun.reload()
		end
	elseif key == K.Use or key == Enum.KeyCode.ButtonB then
		actions.Use(true)
	elseif key == Enum.KeyCode.ButtonR3 then
		Movement.toggleCrouch()
	elseif key == K.Prone or key == Enum.KeyCode.DPadDown then
		Movement.toggleProne()
	elseif key == Enum.KeyCode.Space or key == Enum.KeyCode.ButtonA then
		Movement.rise()
	elseif key == K.Optic then
		Gun.optic()
	elseif key == K.Inspect then
		actions.Grab(true)
	elseif key == K.Heal then
		actions.Heal(true)
	elseif key == K.Yield then
		actions.Yield(true)
	elseif key == K.Swap or key == Enum.KeyCode.ButtonY then
		Gun.swap()
	elseif key == K.Drop then
		if State.alive and not State.blocked() then
			Net.send("Drop")
		end
	elseif key == K.Bipod then
		actions.Bipod(true)
	elseif key == K.Torch or key == Enum.KeyCode.DPadUp then
		actions.Torch(true)
	elseif key == K.Tnt then
		actions.Tnt(true)
	elseif key == K.Wire then
		actions.Wire(true)
	elseif key == K.Drone then
		Drone.launch()
	elseif key == K.Buy then
		actions.Buy(true)
	elseif key == K.Chat then
		actions.Chat(true)
	elseif key == K.Menu then
		actions.Menu(true)
	end
end)

UserInputService.InputChanged:Connect(function(input)
	if input.UserInputType == Enum.UserInputType.MouseWheel and State.alive and not State.pilot and not State.blocked() then
		Gun.scroll(if input.Position.Z > 0 then -1 else 1)
	end
end)

UserInputService.InputEnded:Connect(function(input)
	local key = input.KeyCode
	if input.UserInputType == Enum.UserInputType.MouseButton1 or key == Enum.KeyCode.ButtonR2 then
		Gun.release()
	elseif input.UserInputType == Enum.UserInputType.MouseButton2 or key == Enum.KeyCode.ButtonL2 then
		Gun.aim(false)
		Carry.shield(false)
	elseif key == K.Heal then
		actions.Heal(false)
	elseif key == K.Use or key == Enum.KeyCode.ButtonB then
		actions.Use(false)
	end
end)

-- Заряд пищит всё чаще ----------------------------------------------------------------------------------------

local beepAt = 0
local function stepBomb()
	if State.match:GetAttribute("Bomb") ~= "Planted" then
		return
	end
	local left = (State.match:GetAttribute("BombEndsAt") or 0) - State.now()
	if left > 0 and os.clock() >= beepAt then
		-- к концу чаще, но не сплошным визгом: не больше двух с половиной сигналов в секунду, тон не растёт
		beepAt = os.clock() + 0.4 + math.clamp(left / Config.Match.BombTime, 0, 1) * 0.9
		local pos = State.match:GetAttribute("BombPos")
		Audio.at(Sounds.BombBeep, pos + Vector3.new(0, 0.4, 0), { max = 100, min = 7, life = 0.12 })
	end
end

Net.on("Setback", function(where: any)
	Movement.snap(where)
end)

Net.on("Nade", function(_id, _kind, _pos, _vel, _at, char: Model?)
	if char and char ~= State.char then
		Characters.toss(char)
	end
end)

Net.on("Blast", function(pos: Vector3, radius: number, kind: string?, seed: number?)
	Remains.blast(pos, radius)
	Water.blast(pos, radius)
	Ragdoll.blast(pos, radius, if kind == "Nade" then 0.7 else 1)
	if kind == "Nade" then
		FX.frag(pos, radius, seed or 1)
	elseif kind == "Fuel" then
		FX.fuel(pos, radius)
	elseif radius == Config.Match.BlastRadius then
		FX.charge(pos, radius)
	else
			FX.blast(pos, radius, if kind == "FPV" then "Дрон-камикадзе" elseif kind == "Shell" then "Снаряд" else "Взрыв")
	end
end)

Net.on("Smash", FX.smash)
Net.on("Slab", FX.slab)
FX.crushed = function(pos: Vector3, r: number)
	local head = workspace.CurrentCamera.CFrame.Position
	Cam.shake(math.clamp(1.6 - (head - pos).Magnitude / 60, 0, 1.4))
	-- только что убитые плитой становятся телами чуть позже самого удара
	for _, wait in { 0, 0.5 } do
		task.delay(wait, function()
			for _, body in Ragdoll.crush(pos, r) do
				local torso = body:FindFirstChild("UpperTorso") :: BasePart?
				if torso and not body:GetAttribute("Crushed") then
					body:SetAttribute("Crushed", true)
					Audio.at(Sounds.Bone, torso.Position, { max = 60, min = 5, volume = 1.4 })
					FX.spray(torso.Position, Vector3.yAxis, 1.6)
					FX.bleed(torso, CFrame.identity, 1.4)
				end
			end
		end)
	end
end
-- Стороны поменялись, карту починили: на клиенте не остаётся ни дыр, ни копоти, ни тел
Net.on("Mended", function()
	FX.wash()
	FX.clear()
	Leaks.calm()
	Heap.clear()
	Ragdoll.clear()
end)
Net.on("Wreck", function(cf: CFrame, size: Vector3, color: Color3, dir: Vector3, how: string)
	FX.wreck(cf, size, color, dir, how)
	Radio.dying(cf.Position, how)
end)
State.match:GetAttributeChangedSignal("Phase"):Connect(function()
	if State.current() == "Freeze" then
		FX.newRound()
		freshRound()
	end
end)

-- Кадр ------------------------------------------------------------------------------------------------------------

UI.watch()
Poll.start()
Tutor.start()
Audio.preload()
Characters.start()
Cam.start()
ViewModel.start()
Gun.start()
Movement.start()
BodyCam.start()
HUD.start()
step("открываю меню")
Menu.start()
task.delay(4, function()
	step("меню открыто")
	pcall(function()
		if #dead > 0 then
			if bootLine ~= nil then
				bootLine.Text = "без этих модулей: " .. table.concat(dead, ", ")
			end
		elseif bootLine ~= nil then
			bootLine.Parent = nil
		end
		if #lines == 0 and board ~= nil then
			board.Parent = nil
		end
	end)
end)
Buy.start()
QuickChat.start()
Touch.start(actions)
Guard.start()
Nades.start()
Carry.start()
Yield.start()
Optic.start()
Hints.start()
Drone.start()
Leaks.start()
Trail.start()
Heap.start()
Torch.start()
Caller.start()
State.start()

local gloom = RaycastParams.new()
gloom.FilterType = Enum.RaycastFilterType.Exclude
local function seen(): (number, number, number)
	local camera = workspace.CurrentCamera
	if not camera then
		return 0, 0, 1
	end
	if #gloom.FilterDescendantsInstances == 0 then
		-- свои руки, чужие тела и эффекты крышей считаться не должны
		local skip = { FX.Folder }
		for _, where in { "Characters" } do
			local box = State.at(where)
			if box then
				table.insert(skip, box)
			end
		end
		if State.match then
			table.insert(skip, State.match)
		end
		gloom.FilterDescendantsInstances = skip
	end
	--[[
		От глаза нужно только одно: закрыто ли небо. Сумерки, ночь и цвет солнца Light
		считает сам по часам карты — через высоту солнца, массу воздуха и люксы.
		Второй луч идёт от первой найденной плиты, а не от глаз: прежнее «if roof then
		(if sky then 1 else 0.84)» никогда не давало 0.84 — любая плита в 22 студях
		попадалась и лучу в 70, то есть навес считался герметичной комнатой. Теперь
		одна плита (навес, сарай, ветки) пропускает небо в кадр, а вторая над ней —
		этаж или перекрытие — не пропускает.
	]]
	local here = camera.CFrame.Position
	local roof = workspace:Raycast(here, Vector3.new(0, 22, 0), gloom)
	local above = if roof then workspace:Raycast(here + Vector3.new(0, (roof.Distance :: number) + 2, 0), Vector3.new(0, 68, 0), gloom) else nil
	local blocked = if roof then (if above then 1 else 0.84) else 0
	-- видно ли небо именно в кадре: взгляд упёрся в стену — яркого неба в кадре нет,
	-- и глаз адаптируется к тени целиком; луч вдоль взгляда идёт на 90 студов
	local gaze = workspace:Raycast(here, camera.CFrame.LookVector * 90, gloom)
	return blocked, Lights.around(), if gaze == nil or gaze.Distance > 40 then 1 else 0
end

-- Свет у каждого свой: в меню — вечер на базе, в матче — время суток его карты
local lit: string? = nil
local litK, litAt, skyAt = 0, 0, 0
local function stepLight()
	local id = if State.menu then "" else State.match:GetAttribute("Map") or ""
	local map = Maps.get(id)
	local k = if map then Light.fade(State.match) else 1
	-- темнеет плавно, но свет переставляем не каждый кадр: тени от солнца пересчитываются целиком
	if id ~= lit or k ~= litK and (os.clock() > litAt or k == 0) then
		lit, litK, litAt = id, k, os.clock() + 0.25
		-- свет ставим не боясь: движок вправе отказать скрипту в одном свойстве,
		-- и из-за такого отказа не должно отменяться всё остальное в этом шаге
		local ok, why = pcall(Light.apply, map and map.Light, if map then k else nil)
		if not ok then
			warn("[точка] свет карты не поставлен: " .. tostring(why))
		end
		Light.eye(UI.gui())
	end
	--[[
		А небо над головой смотрим часто: зашёл под перекрытие — глаз темнеет сразу,
		вышел на свет — привыкает по своим часам. Два луча шесть раз в секунду стоят
		дешевле, чем один пересчёт теней.
	]]
	if map and os.clock() > skyAt then
		skyAt = os.clock() + 0.16
		local blocked, lamp, open = seen()
		Light.watch(blocked, lamp, open)
	end
end

--[[
	Что видит глаз: закрыто ли небо перекрытием и сколько рядом горящей лампы.
	Дальше всё делает Light — по люксам, экспозиции и логарифму привыкания.
]]

-- Суставы ставим перед физикой, иначе поза отстанет на кадр
local waited = 0
RunService.PreSimulation:Connect(function(dt)
	waited += dt
	if State.menu and waited < 0.1 then
		return -- из меню бойцов не видно: хватит десяти поз в секунду
	end
	Ride.step()
	Characters.step(math.min(waited, 0.1))
	waited = 0
end)

local hideAt = 0
-- Ошибка в одном шаге не должна убивать весь цикл: BindToRenderStep после
-- необработанной ошибки отключается совсем, и тогда замирают сразу камера,
-- стрельба, свет и эффекты. Поэтому каждый шаг зовётся через safe(): бой
-- одного модуля — это пропущенный шаг и одна строка на доске, а не
-- остановленная игра. Возвраты шагам не нужны, поэтому их не сохраняем.
local blamed = {}
local function safe(name: string, fn, ...): any
	local ok, first = pcall(fn, ...)
	if not ok then
		local text = tostring(first)
		warn("[точка] шаг " .. name .. " сорвался: " .. text)
		if not blamed[text] then
			blamed[text] = true
			note("шаг " .. name .. " сорвался: " .. text, name)
		end
	end
end


RunService:BindToRenderStep("Tochka", Enum.RenderPriority.Camera.Value + 1, function(dt: number)
	if State.alive then
		if not State.char or not State.char.Parent then
			leave() -- матч закончился или вышли в лобби: персонажа убрал сервер
		elseif os.clock() > hideAt then
			hideAt = os.clock() + 0.25
			hideSelf(State.char)
		end
	end
	local free = State.blocked()
	UserInputService.MouseBehavior = if free then Enum.MouseBehavior.Default else Enum.MouseBehavior.LockCenter
	UserInputService.MouseIconEnabled = free
	safe("Touch.step", Touch.step, dt)
	safe("Movement.step", Movement.step, dt)
	if not State.pilot then
		safe("Cam.step", Cam.step, dt)
	end
	safe("Drone.step", Drone.step, dt)
	safe("Gun.step", Gun.step, dt)
	if not State.menu then
		safe("ViewModel.step", ViewModel.step, dt)
	end
	safe("Tracers.step", Tracers.step, dt)
	safe("Nades.step", Nades.step, dt)
	safe("Carry.step", Carry.step, dt)
	safe("FX.step", FX.step, dt)
	safe("Leaks.step", Leaks.step, dt)
	if not State.menu then
		safe("Trail.step", Trail.step)
	end
	safe("Optic.step", Optic.step, dt)
	safe("BodyCam.step", BodyCam.step, dt)
	safe("Hints.step", Hints.step, dt)
	safe("Tutor.step", Tutor.step, dt)
	safe("HUD.step", HUD.step, dt)
	safe("Buy.step", Buy.step)
	safe("Menu.step", Menu.step, dt)
	safe("Weather.step", Weather.step, dt)
	safe("stepLight", stepLight)
	safe("Light.step", Light.step, dt)
	safe("Lights.step", Lights.step, if State.menu then workspace:FindFirstChild("Lobby") else State.map())
	if not State.menu then
		safe("Water.step", Water.step, State.map())
	end
	safe("Quality.step", Quality.step, dt)
	safe("Shine.step", Shine.step)
	safe("Heap.step", Heap.step, dt)
	safe("Torch.step", Torch.step)
	safe("Glow.step", Glow.step)
	safe("Radio.step", Radio.step)
	safe("Audio.update", Audio.update, dt)
	safe("stepBomb", stepBomb)
end)
