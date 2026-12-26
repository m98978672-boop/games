-- Точка входа клиента: запускает модули, раздаёт ввод и держит порядок кадра.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")
local Players = game:GetService("Players")

--[[
	Доска запуска. Пустой экран без интерфейса — это либо сорванный модуль, либо
	застрявший require. Output не всегда под рукой, поэтому текущий шаг запуска
	пишется маленькой серой строкой вниз экрана, а первые три необработанные
	ошибки игры — красной плашкой сверху. Всё обёрнуто в pcall: доска не может
	ни сломать запуск, ни остаться на экране, если интерфейс поднялся.
--]]
local bootLine
local function step(name)
	print("[точка] " .. name)
	if bootLine then
		pcall(function()
			bootLine.Text = "запуск: " .. name
		end)
	end
end

local guiParent
pcall(function()
	local me = Players.LocalPlayer
	if me then
		guiParent = me:WaitForChild("PlayerGui", 5)
	end
end)
if guiParent then
	pcall(function()
		local gui = Instance.new("ScreenGui")
		gui.Name, gui.DisplayOrder, gui.ResetOnSpawn, gui.IgnoreGuiInset = "BootTrace", 99, false, true
		local line = Instance.new("TextLabel")
		line.Size = UDim2.fromScale(0.5, 0)
		line.AutomaticSize = Enum.AutomaticSize.Y
		line.Position = UDim2.fromScale(0.01, 0.95)
		line.BackgroundColor3 = Color3.fromRGB(12, 14, 16)
		line.BackgroundTransparency = 0.35
		line.BorderSizePixel = 0
		line.Font = Enum.Font.SourceSans
		line.TextSize = 15
		line.TextXAlignment = Enum.TextXAlignment.Left
		line.TextColor3 = Color3.fromRGB(158, 166, 174)
		line.TextWrapped = true
		line.Text = "запуск: требую модули"
		line.Parent = gui
		gui.Parent = guiParent
		bootLine = line
	end)
end

task.spawn(function()
	local seen, shown = {}, 0
	local function tell(message, source)
		local text = tostring(message or "?")
		if seen[text] or shown >= 3 or not guiParent then
			return
		end
		seen[text], shown = true, shown + 1
		pcall(function()
			local gui = Instance.new("ScreenGui")
			gui.Name, gui.DisplayOrder, gui.ResetOnSpawn, gui.IgnoreGuiInset = "CrashNote", 100, false, true
			local note = Instance.new("TextLabel")
			note.Size = UDim2.fromScale(0.66, 0)
			note.AutomaticSize = Enum.AutomaticSize.Y
			note.Position = UDim2.fromScale(0.17, 0.03)
			note.BackgroundColor3 = Color3.fromRGB(38, 10, 10)
			note.BackgroundTransparency = 0.12
			note.BorderSizePixel = 0
			note.Font = Enum.Font.SourceSansBold
			note.TextSize = 20
			note.TextWrapped = true
			note.TextXAlignment = Enum.TextXAlignment.Left
			note.TextYAlignment = Enum.TextYAlignment.Top
			note.TextColor3 = Color3.fromRGB(255, 210, 200)
			note.Text = "ОШИБКА " .. tostring(shown) .. " · " .. tostring(source or "?") .. "\n" .. text
			local pad = Instance.new("UIPadding")
			pad.PaddingTop, pad.PaddingBottom = UDim.new(0, 8), UDim.new(0, 8)
			pad.PaddingLeft, pad.PaddingRight = UDim.new(0, 10), UDim.new(0, 10)
			pad.Parent = note
			note.Parent = gui
			gui.Parent = guiParent
		end)
	end
	local okSinks, sinks = pcall(function()
		return game:GetService("ScriptSinks")
	end)
	local hooked = false
	if okSinks and sinks then
		local okGet, sink = pcall(function()
			return sinks:GetSink("RBXScriptSink")
		end)
		if okGet and sink and sink.Error then
			hooked = true
			sink.Error:Connect(function(notice)
				tell(notice and notice.Message, notice and notice.Script and notice.Script.Name)
			end)
		end
	end
	local okCtx, ctx = pcall(function()
		return game:GetService("ScriptContext")
	end)
	if not hooked and okCtx and ctx and ctx.Error then
		ctx.Error:Connect(function(message, trace, byScript)
			tell(message, byScript ~= nil and byScript.Name or "?")
		end)
	end
end)

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Maps = require(Shared.Maps)
local Light = require(Shared.Light)
local Sounds = require(Shared.Sounds)

local Client = script.Parent
local State = require(Client:WaitForChild("State"))
local UI = require(Client:WaitForChild("UI"))
local Audio = require(Client:WaitForChild("Audio"))
step("требую FX")
local FX = require(Client:WaitForChild("FX"))
step("FX загружен")
step("требую Tracers")
local Tracers = require(Client:WaitForChild("Tracers"))
step("Tracers загружен")
step("требую Ragdoll")
local Ragdoll = require(Client:WaitForChild("Ragdoll"))
step("Ragdoll загружен")
local Characters = require(Client:WaitForChild("Characters"))
local Cam = require(Client:WaitForChild("Cam"))
step("требую ViewModel")
local ViewModel = require(Client:WaitForChild("ViewModel"))
step("ViewModel загружен")
local Gun = require(Client:WaitForChild("Gun"))
local Movement = require(Client:WaitForChild("Movement"))
local BodyCam = require(Client:WaitForChild("BodyCam"))
local HUD = require(Client:WaitForChild("HUD"))
local Menu = require(Client:WaitForChild("Menu"))
local Buy = require(Client:WaitForChild("Buy"))
local QuickChat = require(Client:WaitForChild("QuickChat"))
local Weather = require(Client:WaitForChild("Weather"))
local Drone = require(Client:WaitForChild("Drone"))
step("требую Lights")
local Lights = require(Client:WaitForChild("Lights"))
step("Lights загружен")
step("требую остальные модули")
local Touch = require(Client:WaitForChild("Touch"))
local Guard = require(Client:WaitForChild("Guard"))
local Nades = require(Client:WaitForChild("Nades"))
step("требую Carry")
local Carry = require(Client:WaitForChild("Carry"))
step("Carry загружен")
local Yield = require(Client:WaitForChild("Yield"))
local Poll = require(Client:WaitForChild("Poll"))
local Tutor = require(Client:WaitForChild("Tutor"))
local Ride = require(Client:WaitForChild("Ride"))
local Optic = require(Client:WaitForChild("Optic"))
local Hints = require(Client:WaitForChild("Hints"))
local Leaks = require(Client:WaitForChild("Leaks"))
local Trail = require(Client:WaitForChild("Trail"))
local Quality = require(Client:WaitForChild("Quality"))
local Shine = require(Client:WaitForChild("Shine"))
local Water = require(Client:WaitForChild("Water"))
local Remains = require(Client:WaitForChild("Remains"))
local Heap = require(Client:WaitForChild("Heap"))
step("требую Torch")
local Torch = require(Client:WaitForChild("Torch"))
step("Torch загружен")
local Glow = require(Client:WaitForChild("Glow"))
local Radio = require(Client:WaitForChild("Radio"))
local Caller = require(Client:WaitForChild("Caller"))
step("модули требуются полностью")

-- Стандартный интерфейс Roblox не нужен. Вызов может не пройти с первого раза.
task.spawn(function()
	for _ = 1, 20 do
		local ok = pcall(function()
			StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.All, false)
			StarterGui:SetCore("ResetButtonCallback", false)
		end)
		if ok then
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
step("меню запущено")
task.delay(4, function()
	if bootLine then
		pcall(function()
			bootLine.Parent = nil
		end)
	end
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
local function seen(): (number, number)
	local camera = workspace.CurrentCamera
	if not camera then
		return 0, 0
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
	]]
	local roof = workspace:Raycast(camera.CFrame.Position, Vector3.new(0, 22, 0), gloom)
	local sky = workspace:Raycast(camera.CFrame.Position, Vector3.new(0, 70, 0), gloom)
	local blocked = if roof then (if sky then 1 else 0.84) else 0 -- одна плита пропускает часть неба
	return blocked, Lights.around()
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
		Light.apply(map and map.Light, if map then k else nil)
		Light.eye(UI.gui())
	end
	--[[
		А небо над головой смотрим часто: зашёл под перекрытие — глаз темнеет сразу,
		вышел на свет — привыкает по своим часам. Два луча шесть раз в секунду стоят
		дешевле, чем один пересчёт теней.
	]]
	if map and os.clock() > skyAt then
		skyAt = os.clock() + 0.16
		local blocked, lamp = seen()
		Light.watch(blocked, lamp)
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
	Touch.step(dt)
	Movement.step(dt)
	if not State.pilot then
		Cam.step(dt)
	end
	Drone.step(dt)
	Gun.step(dt)
	if not State.menu then
		ViewModel.step(dt)
	end
	Tracers.step(dt)
	Nades.step(dt)
	Carry.step(dt)
	FX.step(dt)
	Leaks.step(dt)
	if not State.menu then
		Trail.step()
	end
	Optic.step(dt)
	BodyCam.step(dt)
	Hints.step(dt)
	Tutor.step(dt)
	HUD.step(dt)
	Buy.step()
	Menu.step(dt)
	Weather.step(dt)
	stepLight()
	Light.step(dt)
	Lights.step(if State.menu then workspace:FindFirstChild("Lobby") else State.map())
	if not State.menu then
		Water.step(State.map())
	end
	Quality.step(dt)
	Shine.step()
	Heap.step(dt)
	Torch.step()
	Glow.step()
	Radio.step()
	Audio.update(dt)
	stepBomb()
end)
