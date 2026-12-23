--[[
	Прогон матча: lune run tools/sim/run.luau [карта] [режим] [раундов] (из папки roblox).
	Сервер и клиент работают в одном процессе, один «игрок» и девять ботов.
	Игрок нажимает кнопки лобби, закупается, ходит, стреляет, перезаряжается и пишет в быстрый чат.
]]
local process = require("@lune/process")
local fs = require("@lune/fs")
local serde = require("@lune/serde")
local roblox = require("@lune/roblox")
local Engine = require("./engine")
local MapSource = require("../maps")

Engine.mainThreads = { [coroutine.running()] = true }
local MAP, MODE, ROUNDS = process.args[1] or "Sandstone", process.args[2] or "Bomb", tonumber(process.args[3] or "2")
local DUMP = if process.args[4] and process.args[4] ~= "" then process.args[4] else nil
local Vector3, Vector2, CFrame, Color3, Enum = roblox.Vector3, roblox.Vector2, roblox.CFrame, roblox.Color3, roblox.Enum
math.randomseed(tonumber(process.args[5] or "7"))

-- Карты в ServerStorage ----------------------------------------------------------------------
local function toModel(name, b)
	local model = Engine.make("Model")
	model._name = name
	local geometry = Engine.make("Folder")
	geometry._name = "Geometry"
	geometry.Parent = model
	for _, p in b.parts do
		local part = Engine.make("Part")
		part._name = p.name or "Part"
		part.Anchored = true
		part.Size = Vector3.new(p.s[1], p.s[2], p.s[3])
		part.CFrame = CFrame.new(p.p[1], p.p[2], p.p[3]) * CFrame.Angles(math.rad(p.r[1]), math.rad(p.r[2]), math.rad(p.r[3]))
		part.Color = Color3.fromRGB(p.c[1], p.c[2], p.c[3])
		part.Material = Enum.Material[p.m]
		part.CanCollide = p.solid
		part.Shape = Enum.PartType[p.sh]
		part.Transparency = p.t
		part.CanQuery = not (p.query == false or (p.t >= 1 and p.text == nil))
		if p.liquid then
			part:SetAttribute("Liquid", p.liquid)
		end
		part.Parent = geometry
	end
	local markers = Engine.make("Folder")
	markers._name = "Markers"
	markers.Parent = model
	for _, m in b.markers do
		local part = Engine.make("Part")
		part._name = m.name
		part.Anchored = true
		part.CanCollide = false
		part.CanQuery = false
		part.Transparency = 1
		part.Size = Vector3.new(m.s[1], m.s[2], m.s[3])
		part.CFrame = CFrame.new(m.p[1], m.p[2], m.p[3]) * CFrame.Angles(0, math.rad(m.yaw), 0) * CFrame.Angles(math.rad(m.pitch or 0), 0, 0)
		part:SetAttribute("Kind", m.kind)
		part.Parent = markers
	end
	return model
end
local storage = Engine.make("Folder")
storage._name = "Maps"
storage.Parent = Engine.service("ServerStorage")
toModel(MAP, MapSource[MAP]()).Parent = storage
toModel("Lobby", MapSource.Lobby()).Parent = Engine.workspace

-- Проверка проходимости: от каждой базы до каждой точки ------------------------------------------
do
	local copy = storage:FindFirstChild(MAP):Clone()
	copy._name = "Map"
	copy.Parent = Engine.workspace
	local points = { SpawnT = {}, SpawnG = {}, Zone = {} }
	for _, m in copy.Markers:GetChildren() do
		table.insert(points[m:GetAttribute("Kind")], m)
	end
	local bad = 0
	for _, side in { "SpawnT", "SpawnG" } do
		for _, zone in points.Zone do
			local list, why = Engine.path(points[side][1].Position + Vector3.new(0, 3, 0), zone.Position - Vector3.new(0, 3, 0))
			if not list then
				-- центр зоны занят укрытием — ищем рядом
				for _, d in { { 5, 0 }, { -5, 0 }, { 0, 5 }, { 0, -5 }, { 6, 6 }, { -6, -6 } } do
					list, why = Engine.path(points[side][1].Position + Vector3.new(0, 3, 0), zone.Position + Vector3.new(d[1], -3, d[2]))
					if list then
						break
					end
				end
			end
			print(("  %s → %-8s %s"):format(side, zone.Name, if list then #list .. " шагов" else "НЕТ ПУТИ: " .. tostring(why)))
			bad += if list then 0 else 1
		end
		for _, s in points[side] do
			if not Engine.path(s.Position + Vector3.new(0, 3, 0), points[side][1].Position + Vector3.new(0, 1, 0)) then
				print("  точка появления в стене:", side, s.Position)
				bad += 1
			end
		end
	end
	copy:Destroy()
	Engine.indexMap()
	if bad > 0 then
		print("ПРОХОДИМОСТЬ: проблем", bad)
	end
end

-- Папки кода --------------------------------------------------------------------------------------
local RS, SSS = Engine.service("ReplicatedStorage"), Engine.service("ServerScriptService")
local Players = Engine.service("Players")
local shared = Engine.make("Folder")
shared._name = "Shared"
shared.Parent = RS
local serverFolder = Engine.make("Folder")
serverFolder._name = "Server"
serverFolder.Parent = SSS
local clientFolder = Engine.make("Folder")
clientFolder._name = "Client"

local player = Engine.make("Player")
player._name = "Игрок"
player.DisplayName = "Игрок"
player.UserId = 4242
local playerGui = Engine.make("PlayerGui")
playerGui._name = "PlayerGui"
playerGui.Parent = player
Engine.player = player
player.Parent = Players
Players._props.LocalPlayer = player

local RunService = Engine.service("RunService")
local current = "server"
getmetatable(RunService).__index = (function(old)
	return function(self, key)
		if self == RunService then
			if key == "IsServer" then
				return function()
					return current == "server"
				end
			end
		end
		return old(self, key)
	end
end)(getmetatable(RunService).__index)

if process.args[7] == "touch" then
	local input = Engine.service("UserInputService")
	input._props.TouchEnabled = true
	input._props.KeyboardEnabled = false
end
local _, startServer = Engine.loader("server")
Engine.addModules(shared, "src/shared")
Engine.addModules(serverFolder, "src/server")
startServer(serverFolder, "src/server/Main.server.luau")
current = "client"
local clientRequire, startClient = Engine.loader("client")
Engine.addModules(clientFolder, "src/client")
startClient(clientFolder, "src/client/Main.client.luau")
for _ = 1, 40 do
	Engine.step(1 / 60)
end

local match = RS:WaitForChild("Match")
local UIS = Engine.service("UserInputService")
local net = RS.Net
local State = clientRequire(clientFolder:FindFirstChild("State"))

local function key(name, down)
	Engine.keys[name] = down or nil
	local input = { KeyCode = Enum.KeyCode[name], UserInputType = Enum.UserInputType.Keyboard, Position = Vector3.new(), Delta = Vector3.new() }
	Engine.signal(UIS, if down then "InputBegan" else "InputEnded"):Fire(input, false)
end
local function tap(name)
	key(name, true)
	key(name, false)
end
local function mouse(button, down)
	local input = { KeyCode = nil, UserInputType = Enum.UserInputType["MouseButton" .. button], Position = Vector3.new(), Delta = Vector3.new() }
	Engine.signal(UIS, if down then "InputBegan" else "InputEnded"):Fire(input, false)
end
local function click(text)
	for _, d in playerGui:GetDescendants() do
		if d.ClassName == "TextButton" and d.Text == text then
			Engine.signal(d, "Activated"):Fire()
			return true
		end
	end
	return false
end

-- Лобби: проходим все вкладки, голосуем, жмём «Играть»
for _, tab in { "Арсенал", "Статистика", "Настройки", "Матч" } do
	assert(click(tab), "нет вкладки " .. tab)
	for _ = 1, 8 do
		Engine.step(1 / 60)
	end
end
if process.args[7] == "buttons" or process.args[7] == "touch" then
	-- нажать каждую кнопку на каждой вкладке
	local pressed = 0
	for _, tab in { "Арсенал", "Статистика", "Настройки", "Матч" } do
		click(tab)
		Engine.step(1 / 60)
		for _, d in playerGui.Menu:GetDescendants() do
			if d.ClassName == "TextButton" and d.Parent and d.Text ~= "Играть" and d.Text ~= "Выйти из матча" then
				Engine.signal(d, "Activated"):Fire()
				Engine.signal(d, "MouseEnter"):Fire()
				Engine.step(1 / 60)
				pressed += 1
			end
		end
	end
	click("Матч")
	print("  нажато кнопок:", pressed)
end
if DUMP then
	fs.writeFile(DUMP .. "-menu.json", serde.encode("json", require("./dump").gui(playerGui)))
	click("Арсенал")
	for _ = 1, 90 do
		Engine.step(1 / 60)
	end
	fs.writeFile(DUMP .. "-arsenal.json", serde.encode("json", require("./dump").gui(playerGui)))
	fs.writeFile(DUMP .. "-arsenal3d.json", serde.encode("json", require("./dump").world(Engine)))
	click("Матч")
	for _ = 1, 90 do
		Engine.step(1 / 60)
	end
	fs.writeFile(DUMP .. "-menu3d.json", serde.encode("json", require("./dump").world(Engine)))
end
net.Vote:FireServer(MAP, MODE)
Engine.step(1 / 60)
assert(click("Играть"), "нет кнопки «Играть»")

-- Поведение игрока ----------------------------------------------------------------------------------
local plan = { turn = 0, goalAt = 0, path = nil, i = 1, shotAt = 0, state = "" }
local rng = 0
Engine.input = function(dt)
	Engine.mouse = Vector2.new(0, 0)
	local phase = match:GetAttribute("Phase")
	if phase ~= plan.state then
		plan.state = phase
		plan.at = Engine.time
		plan.path = nil
		if phase == "Freeze" then
			plan.buy = Engine.time + 1.2
		end
	end
	local char = player.Character
	if not char or not char.Parent or not State.alive then
		return
	end
	local hum = char:FindFirstChildOfClass("Humanoid")
	if phase == "Freeze" and plan.buy and Engine.time > plan.buy then
		plan.buy = nil
		tap("B")
		Engine.task.delay(0.2, function()
			tap(if process.args[7] == "scope" then "Three" else "Two")
			tap("One")
		end)
		Engine.task.delay(0.5, function()
			tap("Five")
			tap("One")
		end)
		Engine.task.delay(0.9, function()
			tap("B")
			tap("V")
		end)
		Engine.task.delay(1.2, function()
			tap("Three")
		end)
		Engine.task.delay(1.4, function() -- граната: покупка и бросок уже в бою
			tap("B")
			tap("Six")
			tap("One")
			tap("B")
		end)
		Engine.task.delay(11, function()
			tap("Four")
			Engine.task.delay(1.4, function()
				mouse(1, true)
				mouse(1, false)
			end)
			Engine.task.delay(4, function()
				tap("One")
				Engine.task.delay(1.2, function() -- бросил оружие и подобрал обратно
					tap("G")
				end)
				Engine.task.delay(2.2, function()
					tap("E")
				end)
			end)
		end)
		Engine.task.delay(1.6, function()
			tap("F")
		end)
	end
	-- ходьба по пути к ближайшему врагу
	hum._move = Vector3.new()
	if phase == "Live" and not process.args[6] then
		local root = char.PrimaryPart
		local foe, dist = nil, math.huge
		for _, other in Engine.workspace.Characters:GetChildren() do
			if other:GetAttribute("Team") ~= char:GetAttribute("Team") and (other:GetAttribute("HP") or 0) > 0 then
				local d = (other.PrimaryPart.Position - root.Position).Magnitude
				if d < dist then
					foe, dist = other, d
				end
			end
		end
		if foe then
			local aim = foe.PrimaryPart.Position - Engine.workspace.CurrentCamera.CFrame.Position
			local yaw = math.atan2(-aim.X, -aim.Z)
			local pitch = math.asin(aim.Unit.Y)
			local dy = (yaw - State.yaw + math.pi) % (2 * math.pi) - math.pi
			local k = State.settings.sens * 0.0032
			Engine.mouse = Vector2.new(math.clamp(-dy / k * 0.2, -90, 90), math.clamp((State.pitch - pitch) / k * 0.2, -60, 60))
			local see = not Engine.workspace:Raycast(Engine.workspace.CurrentCamera.CFrame.Position, aim, nil)
			if see and math.abs(dy) < 0.1 and dist < 120 then
				if not plan.fire then
					plan.fire = true
					mouse(2, true)
					mouse(1, true)
				end
			elseif plan.fire then
				plan.fire = false
				mouse(1, false)
				mouse(2, false)
			end
			if plan.fire and math.floor(Engine.time * 4) % 5 == 0 then
				mouse(1, false)
				mouse(1, true)
			end
			if Engine.time > plan.goalAt then
				plan.goalAt = Engine.time + 2
				plan.path = Engine.path(root.Position, foe.PrimaryPart.Position)
				plan.i = 2
			end
			if plan.path and plan.path[plan.i] and dist > 30 then
				local d = plan.path[plan.i] - root.Position
				local flat = Vector3.new(d.X, 0, d.Z)
				if flat.Magnitude < 1.6 then
					plan.i += 1
				else
					hum._move = flat.Unit
				end
			end
		end
		rng += dt
		if rng > 7 then
			rng = 0
			tap(({ "R", "C", "Q", "T", "F", "One", "V", "B", "M", "M" })[math.random(1, 10)])
		end
		Engine.keys.LeftShift = dist > 70 or nil
		Engine.keys.Tab = math.floor(Engine.time) % 9 == 0 or nil
	end
end

-- Кадры ---------------------------------------------------------------------------------------------------
local began = os.clock()
local lastPhase, rounds, live = "", 0, 0
local seen = {}
local dumped = {}
local limit = Engine.time + 60 * 60
while Engine.time < limit do
	Engine.step(1 / 40)
	local phase = match:GetAttribute("Phase")
	if phase == "Live" then
		live += 1 / 40
	end
	if DUMP and State.alive then
		local dump = require("./dump")
		if phase == "Freeze" and State.buy and not dumped.buy then
			dumped.buy = true
			fs.writeFile(DUMP .. "-buy.json", serde.encode("json", dump.gui(playerGui)))
		end
		if process.args[7] == "scope" and phase == "Live" then
			if State.weapon and State.weapon.Id == "MOSIN" and not State.optic and not dumped.t then
				dumped.t = true
				tap("T")
			end
			if not dumped.aim then
				dumped.aim = true
				mouse(2, true)
			end
			if State.optic and State.aimK > 0.98 and not dumped.scope then
				dumped.scope = true
				print("  оптика:", State.optic.Kind, "угол", Engine.workspace.CurrentCamera.FieldOfView)
				Engine.step(1 / 40)
				fs.writeFile(DUMP .. "-scope.json", serde.encode("json", dump.gui(playerGui)))
				fs.writeFile(DUMP .. "-scope3d.json", serde.encode("json", dump.world(Engine)))
			end
		end
		if phase == "Freeze" and State.chat and not dumped.chat then
			dumped.chat = true
			fs.writeFile(DUMP .. "-chat.json", serde.encode("json", dump.gui(playerGui)))
		end
		if phase == "Live" and (dumped.n or 0) < 14 and Engine.time > (dumped.next or 0) then
			local cam = Engine.workspace.CurrentCamera.CFrame
			for _, other in Engine.workspace.Characters:GetChildren() do
				if other ~= State.char and (other:GetAttribute("HP") or 0) > 0 then
					local d = other.PrimaryPart.Position - cam.Position
					local side = other:GetAttribute("Team") ~= State.char:GetAttribute("Team")
					if d.Magnitude < 46 and d.Magnitude > 9 and d.Unit:Dot(cam.LookVector) > 0.9 and side and not Engine.workspace:Raycast(cam.Position, d, nil) then
						dumped.n = (dumped.n or 0) + 1
						dumped.next = Engine.time + 0.35
						fs.writeFile(DUMP .. "-f" .. dumped.n .. ".json", serde.encode("json", dump.gui(playerGui)))
						fs.writeFile(DUMP .. "-f" .. dumped.n .. "3d.json", serde.encode("json", dump.world(Engine)))
						break
					end
				end
			end
		end
		if phase == "Live" and live > 9 and not dumped.live then
			dumped.live = true
			fs.writeFile(DUMP .. "-live.json", serde.encode("json", dump.gui(playerGui)))
			fs.writeFile(DUMP .. "-live3d.json", serde.encode("json", dump.world(Engine)))
		end
	end
	if phase ~= lastPhase then
		lastPhase = phase
		seen[phase] = (seen[phase] or 0) + 1
		if phase == "RoundEnd" then
			rounds += 1
			print(("  раунд %d: %s — %s, счёт %d:%d, живых %d/%d, длился %.0f с"):format(match:GetAttribute("Round"), match:GetAttribute("Winner"), match:GetAttribute("Reason"), match:GetAttribute("ScoreT"), match:GetAttribute("ScoreG"), match:GetAttribute("AliveT"), match:GetAttribute("AliveG"), live))
			live = 0
		elseif phase == "MatchEnd" then
			print("  МАТЧ:", match:GetAttribute("Winner"), match:GetAttribute("ScoreT"), match:GetAttribute("ScoreG"), "лучший", match:GetAttribute("Best"))
		end
	end
	if (rounds >= ROUNDS and phase == "Freeze") or (phase == "Lobby" and rounds > 0) then
		break
	end
end

if process.args[7] == "buttons" or process.args[7] == "touch" then
	-- сенсорные кнопки, свой текст в чате, выход из матча и возвращение
	local touch = playerGui:FindFirstChild("Touch")
	if touch then
		local n = 0
		for _, d in touch:GetDescendants() do
			if d.ClassName == "TextButton" then
				for _, sig in { "InputBegan", "InputEnded" } do
					Engine.signal(d, sig):Fire({ UserInputType = Enum.UserInputType.Touch, KeyCode = nil, Position = Vector3.new(), Delta = Vector3.new() })
				end
				n += 1
				Engine.step(1 / 40)
			end
		end
		print("  сенсорных кнопок:", n)
	end
	for _ = 1, 10 do
		Engine.step(1 / 40)
	end
	if State.menu then
		tap("M")
	end
	tap("V")
	Engine.step(1 / 40)
	tap("Return")
	Engine.step(1 / 40)
	local box = playerGui.QuickChat:GetDescendants()
	for _, d in box do
		if d.ClassName == "TextBox" then
			d.Text = "проверка"
			Engine.focused = nil
			Engine.signal(d, "FocusLost"):Fire(true)
		end
	end
	Engine.step(1 / 40)
	if not State.menu then
		tap("M")
	end
	Engine.step(1 / 40)
	print("  меню в матче:", State.menu, "| выход:", click("Выйти из матча"))
	for _ = 1, 60 do
		Engine.step(1 / 40)
	end
	print("  после выхода: персонаж", tostring(player.Character), "| жив", State.alive, "| кнопка", click("Войти в матч"))
	for _ = 1, 60 do
		Engine.step(1 / 40)
	end
	print("  команда после возвращения:", State.team(), "| меню", State.menu)
end

local names = {}
for k, v in Engine.counters do
	if ({ ["звук"] = 1, ["частицы"] = 1, ["пакеты"] = 1, ["лучи"] = 1, ["пути"] = 1, ["путь не найден"] = 1, Part = 1 })[k] then
		table.insert(names, k .. "=" .. v)
	end
end
print(("ИТОГ %s/%s: раундов %d, ошибок %d, %.0f с реального времени; %s"):format(MAP, MODE, rounds, Engine.errorCount, os.clock() - began, table.concat(names, " ")))
for text, n in Engine.warnings do
	print("  предупреждение ×" .. n .. ": " .. text)
end
process.exit(if Engine.errorCount > 0 then 1 else 0)
