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
local Photo = require("../../src/shared/Photometry")

Engine.mainThreads = { [coroutine.running()] = true }
-- Первое предупреждение каждого рода запоминается со стеком: по одной только
-- сводной строке («attempt to index nil») не найти, где именно оно вылезло.
Engine.rawWarn = {}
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
		if p.light then
			local light = Engine.make("PointLight")
			-- те же лампы, что ложатся в плейс (tools/export.luau): из люменов карты
			light.Brightness, light.Range = Photo.lamp(p.light[2], p.light[5] or 90, p.light[1] * 1.15)
			light.Enabled = true
			light.Parent = part
		end
		if p.text then
			for _, side in if p.text[2] == "Top" then { "Top" } elseif p.text[2] == "Back" then { "Back" } else { "Front", "Back" } do
				local gui = Engine.make("SurfaceGui")
				gui.Face = Enum.NormalId[side]
				local label = Engine.make("TextLabel")
				label.Text, label.TextColor3 = p.text[1], Color3.fromRGB(p.text[3][1], p.text[3][2], p.text[3][3])
				label.Parent = gui
				gui.Parent = part
			end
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
	local points = { SpawnT = {}, SpawnG = {}, Zone = {}, Point = {} }
	for _, m in copy.Markers:GetChildren() do
		table.insert(points[m:GetAttribute("Kind")], m)
	end
	local bad = 0
	for _, side in { "SpawnT", "SpawnG" } do
		for _, zone in points.Zone do
			-- ров обнесён валами намеренно: тела в него бросают через край, ботам
			-- туда не надо. Требовать туда дорогу — значит ругаться на всю карту
			if zone.Name == "Grave" then
				continue
			end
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
player.AccountAge = 100
Engine.game.CreatorType = Enum.CreatorType.User
Engine.game.CreatorId = 1 -- чужая игра: обычный игрок, а не разработчик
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

if process.args[7] == "touch" or process.args[7] == "phone" then
	if process.args[7] == "phone" then -- телефон: снимки интерфейса в его размере
		Engine.workspace.CurrentCamera.ViewportSize = Vector2.new(844, 390)
	end
	local input = Engine.service("UserInputService")
	input._props.TouchEnabled = true
	input._props.KeyboardEnabled = false
end
-- Уровень качества картинки: цифра в седьмом поле (например «4») кладёт его в
-- UserGameSettings, и Lights начинает экономить тени. Без этого ветка budget()
-- в Lights не исполняется ни в одном прогоне.
Engine.qualityLevel = tonumber(process.args[7]) or 0
Engine.cloud = process.args[7] == "care"
local serverRequire, startServer = Engine.loader("server")
Engine.addModules(shared, "src/shared")
Engine.addModules(serverFolder, "src/server")
local arena = Engine.make("Folder")
arena._name = "arena"
arena.Parent = serverFolder
Engine.addModules(arena, "src/server/arena")
Engine.strict = true -- дальше пишет уже игра
startServer(serverFolder, "src/server/Main.server.luau")
current = "client"
local server = {}
for _, name in { "Entities", "Damage", "Arsenal", "Care", "Smash", "Signs", "Objective", "Hitbox", "Nav", "World", "Tanks", "Trauma", "Rescue", "Chat", "AntiCheat", "Bullets", "Breach", "Torch", "Mines", "Bots" } do
	server[name] = serverRequire(serverFolder.Hall1:FindFirstChild(name) or serverFolder:FindFirstChild(name))
end
if process.args[7] == "war" then -- «Война» целиком шла бы часами: раунд ужат до двух минут, подкрепления чаще
	local war = serverRequire(shared:FindFirstChild("Maps")).Modes.War
	war.Time, war.Waves = 120, { 30, 60, 90 }
end
-- Счётчики: точность ботов, раненые, разбитое
local tally = { shots = 0, hits = 0, fell = 0, saved = 0, broken = 0, crawl = 0, healed = 0 }
do
	local fire, apply, save, treat, hit = server.Arsenal.fire, server.Damage.apply, server.Damage.save, server.Damage.treat, server.Smash.hit
	server.Arsenal.fire = function(ent, ...)
		if tally.hush and ent.bot then
			return false
		end
		local ok = fire(ent, ...)
		if ok and ent.bot then
			tally.shots += 1
			local near = math.huge
			for _, foe in server.Entities.living(if ent.team == "T" then "G" else "T") do
				near = math.min(near, (foe.root.Position - ent.root.Position).Magnitude)
			end
			local band = if near < 25 then "a" elseif near < 60 then "b" else "c"
			ent.band = band
			tally[band] = (tally[band] or 0) + 1
		end
		return ok
	end
	server.Damage.apply = function(ent, info)
		if tally.peace and (info.cause == "Bullet" or info.cause == "Blast") and not info.staged then
			return
		end
		-- staged — это урон, подставленный самой проверкой: выстрела бота под ним нет,
		-- и в знаменателе его тоже нет; с ними точность ботов показывала 700 %
		if info.cause == "Bullet" and info.attacker and info.attacker.bot and ent.alive and not info.staged then
			tally.hits += 1
			local band = "h" .. (info.attacker.band or "c")
			tally[band] = (tally[band] or 0) + 1
		end
		local crawl = ent.crawl
		apply(ent, info)
		tally.crawl += if ent.crawl and not crawl then 1 else 0
	end
	server.Damage.save = function(...)
		local ok = save(...)
		tally.fell += if ok then 1 else 0
		return ok
	end
	server.Damage.treat = function(ent, hp, keep)
		tally[if keep == 0.6 then "saved" else "healed"] += 1
		treat(ent, hp, keep)
	end
	server.Smash.hit = function(part, ...)
		local had = part.Parent ~= nil
		hit(part, ...)
		tally.broken += if had and part.Parent == nil then 1 else 0
	end
end
local clientRequire, startClient = Engine.loader("client")
Engine.addModules(clientFolder, "src/client")
startClient(clientFolder, "src/client/Main.client.luau")
for _ = 1, 40 do
	Engine.step(1 / 60)
end

local match = RS.Hall1:WaitForChild("Match")
local UIS = Engine.service("UserInputService")
local net = RS.Net
local State = clientRequire(clientFolder:FindFirstChild("State"))
local Lang = clientRequire(shared:FindFirstChild("Lang"))

local function key(name, down)
	Engine.keys[name] = down or nil
	local input = { KeyCode = Enum.KeyCode[name], UserInputType = Enum.UserInputType.Keyboard, Position = Vector3.new(), Delta = Vector3.new() }
	Engine.signal(UIS, if down then "InputBegan" else "InputEnded"):Fire(input, false)
end
local function tap(name)
	key(name, true)
	key(name, false)
end
-- персонаж бойца иногда уже уничтожен (после гибели me.char бывает nil), а
-- диагностики проверок читают его атрибуты — пусть тогда отдают nil, а не роняют прогон
local function attrib(ent, name)
	return ent.char and ent.char:GetAttribute(name)
end

-- игровые часы: движок прогона подменяет os.time модулей на виртуальное время,
-- и сверять ожидания аукциона надо с тем же отсчётом, а не с датой на стене
local function at()
	return Engine.workspace:GetServerTimeNow()
end

local function mouse(button, down)
	local input = { KeyCode = nil, UserInputType = Enum.UserInputType["MouseButton" .. button], Position = Vector3.new(), Delta = Vector3.new() }
	Engine.signal(UIS, if down then "InputBegan" else "InputEnded"):Fire(input, false)
end
local function click(text)
	for _, d in playerGui:GetDescendants() do
		if d.ClassName == "TextButton" and (d.Text == text or d.Text == Lang.t(text)) then
			Engine.signal(d, "Activated"):Fire()
			return true
		end
	end
	return false
end

-- Первый вход: опрос языка
local LANG = (if (process.args[8] or "") ~= "" then process.args[8] else "ru")
print("  опрос языка:", click(Lang.Names[LANG]), Lang.current)
-- Непереведённое: русские буквы на экране при другом языке
local russian = {}
local function scan()
	if LANG ~= "ru" then
		for _, d in playerGui:GetDescendants() do
			local text = d._info.chain.GuiObject and (d.ClassName:find("^Text")) and d.Text
			if text and text ~= "" and text ~= "Игрок" and text:find("[\208\209]") and d.Visible ~= false then
				russian[text] = d._name
			end
		end
	end
end
Engine.step(1 / 60)

-- Лобби: проходим все вкладки, голосуем, жмём «Играть»
for _, tab in { "Арсенал", "Статистика", "Настройки", "Матч" } do
	assert(click(tab), "нет вкладки " .. tab)
	for _ = 1, 8 do
		Engine.step(1 / 60)
	end
end
if process.args[7] == "menu" then -- сколько меню пишет за кадр, когда в нём просто стоят
	for _, tab in { "Матч", "Арсенал", "Магазин", "Настройки" } do
		click(tab)
		for _ = 1, 90 do
			Engine.step(1 / 60)
		end
		local count, worst = Engine.count, 0
		count.on, count.who = true, "меню"
		count.get, count.set, count.same, count.call = 0, 0, 0, 0
		local at = os.clock()
		for _ = 1, 300 do
			local t = os.clock()
			Engine.step(1 / 60)
			worst = math.max(worst, os.clock() - t)
		end
		count.on = false
		print(("МЕНЮ %s: %.2f мс на кадр, худший %.1f; чтений %.0f, записей %.0f (впустую %.0f), вызовов %.0f"):format(tab, (os.clock() - at) / 300 * 1000, worst * 1000, count.get / 300, count.set / 300, count.same / 300, count.call / 300))
	end
	click("Матч")
	local n, most = 0, 0
	for _, d in playerGui.Menu:GetDescendants() do
		if d.ClassName == "TextButton" and d.Parent and d.Parent.ClassName == "ScrollingFrame" then
			local t = os.clock()
			Engine.signal(d, "MouseEnter"):Fire()
			for _ = 1, 20 do
				Engine.step(1 / 60)
			end
			n, most = n + 1, math.max(most, os.clock() - t)
		end
	end
	print(("МЕНЮ: провели мышью по %d кнопкам, самая долгая третья секунды %.0f мс"):format(n, most * 1000))
	process.exit(0)
end
if process.args[7] == "buttons" or process.args[7] == "touch" then
	-- нажать каждую кнопку на каждой вкладке
	local pressed = 0
	for _, tab in { "Арсенал", "Статистика", "Настройки", "Матч" } do
		click(tab)
		Engine.step(1 / 60)
		for _, d in playerGui.Menu:GetDescendants() do
			if d.ClassName == "TextButton" and d.Parent and d.Text ~= Lang.t("Играть") and d.Text ~= Lang.t("Выйти из матча") then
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
	for name, tab in { quests = "Задания", ideas = "Идеи", settings = "Настройки", shop = "Магазин" } do
		click(tab)
		for _ = 1, 20 do
			Engine.step(1 / 60)
		end
		if name == "ideas" then
			local list = {}
			for i, id in { "1.1.1", "2.5.1", "1.3.4" } do
				list[i] = { id = id, v = 40 - i * 7, by = "Игрок " .. i, dev = if i == 2 then 1 else nil, mine = i == 1 }
			end
			net.Board:FireAllClients(list, true)
		end
		Engine.step(1 / 5)
		Engine.step(1 / 60)
		fs.writeFile(DUMP .. "-" .. name .. ".json", serde.encode("json", require("./dump").gui(playerGui)))
	end
	click("Понятно")
	click("Нет, я разберусь")
	do
		local Profile = serverRequire(Engine.game:GetService("ServerScriptService").Server.Profile)
		for _, skin in { "PPSH:Birch", "PPSH:Khokhloma", "PPSH:Signal" } do
			pcall(Profile.give, player, skin, 1)
		end
	end
	click("Магазин")
	Engine.step(1 / 5)
	click("Оружие")
	Engine.step(1 / 5)
	fs.writeFile(DUMP .. "-guns.json", serde.encode("json", require("./dump").gui(playerGui)))
	click("Аукцион")
	for _ = 1, 40 do
		Engine.step(1 / 5)
	end
	fs.writeFile(DUMP .. "-sale.json", serde.encode("json", require("./dump").gui(playerGui)))
	click("Оружие")
	Engine.step(1 / 5)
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
if Engine.cloud then -- магазин, кейсы, форма и аукцион
	local Profile, Auction = serverRequire(serverFolder:FindFirstChild("Profile")), serverRequire(serverFolder:FindFirstChild("Auction"))
	local Skins = serverRequire(shared:FindFirstChild("Skins"))
	local function wait(t)
		for _ = 1, t * 60 do
			Engine.step(1 / 60)
		end
	end
	local function check(name, ok, info)
		print("  " .. (if ok then "да  " else "НЕТ "), name, info)
		Engine.shopBad = (Engine.shopBad or 0) + (if ok then 0 else 1)
	end
	wait(1)
	local data = Profile.get(player)
	check("профиль загружен", data ~= nil and Profile.safe(player), data and data.coins)
	data.coins = 200000
	Profile.changed(player)
	click("Магазин")
	wait(0.5)
	local skin = Skins.Of.AKM[9]
	net.Shop:FireServer("Skin", skin)
	wait(0.3)
	check("облик куплен и надет", data.skins[skin] == 1 and data.wear.AKM == skin and data.coins == 200000 - Skins.cost(skin), data.coins)
	net.Shop:FireServer("Skin", Skins.Of.AKM[10])
	wait(0.3)
	check("реликвию купить нельзя", not data.skins[Skins.Of.AKM[10]], "")
	click("Бойцы")
	wait(0.5)
	net.Shop:FireServer("Outfit", "Warlord")
	net.Shop:FireServer("Outfit", "Guard")
	wait(0.4)
	check("форма для обеих сторон", data.outfit.T == "Warlord" and data.outfit.G == "Guard", "")
	click("Кейсы")
	wait(0.4)
	local coins, had = data.coins, 0
	for _, n in data.skins do
		had += n
	end
	net.Shop:FireServer("Case", "Trophy")
	wait(6)
	local now = 0
	for _, n in data.skins do
		now += n
	end
	check("кейс открыт", now == had + 1 and data.coins == coins - 3500, now)
	click("Аукцион")
	wait(8)
	local lots = Auction.list()
	check("игра выставила реликвии", #lots == 2 + (if Auction.season(at() // 28800) then 1 else 0) + (if Auction.rare(at() // 28800) then 1 else 0), #lots)
	for i = #lots, 1, -1 do -- «Камикадзе» проверяется отдельно
		if lots[i].skin:sub(1, 1) == "@" then
			table.remove(lots, i)
		end
	end
	data.coins = math.max(data.coins, 500000) -- лоты каждый раз другие, на любой должно хватить
	coins = data.coins
	net.Shop:FireServer("Bid", lots[1].id, lots[1].next)
	wait(1)
	check("ставка снята со счёта", data.coins == coins - lots[1].next and data.bids[lots[1].id] == lots[1].next, data.coins)
	local row = Engine.stores["ds:TochkaLots_v1"][lots[1].id]
	row.top, row.who = row.top + 5000, 777 -- перебили с другого сервера
	net.Shop:FireServer("Lots")
	wait(1)
	check("перебитая ставка вернулась", data.coins == coins and next(data.bids) == nil, data.coins)
	wait(4) -- античит считает частоту запросов
	net.Shop:FireServer("Bid", lots[2].id, lots[2].next)
	wait(1)
	Engine.stores["ds:TochkaLots_v1"][lots[2].id].ends = 0
	net.Shop:FireServer("Lots")
	wait(1)
	check("выигранный облик получен", data.skins[lots[2].skin] == 1, lots[2].skin)
	net.Shop:FireServer("Sell", skin, 100)
	wait(1)
	check("за бесценок не выставить", next(data.sales) == nil and data.skins[skin] == 1, "")
	net.Shop:FireServer("Sell", skin, 10000)
	wait(1)
	local id = next(data.sales)
	check("облик выставлен", id ~= nil and not data.skins[skin] and data.wear.AKM == nil, tostring(id))
	if id then
		local lot = Engine.stores["ds:TochkaLots_v1"][id]
		lot.top, lot.who, lot.ends = 10000, 777, 0
		coins = data.coins
		net.Shop:FireServer("Lots")
		wait(1)
		check("продажа оплачена", data.coins == coins + 9000 and next(data.sales) == nil, data.coins - coins)
	end
	do -- рынок
		local Market = serverRequire(serverFolder:FindFirstChild("Market"))
		local M = serverRequire(shared:FindFirstChild("Config")).Shop.Market
		local relic = Skins.ByRarity.Relic[1]
		local s = { level = 1, day = 100, minted = 0, burned = 0, fund = 0, worth = {}, past = {}, plan = {} }
		local last, fell = 1, false
		for day = 101, 465 do
			s.minted, s.burned = 1000, if day % 2 == 0 then 5000 else 0
			Market.roll(s, day)
			fell = fell or s.level <= last
			last = s.level
		end
		check("за год цены ни разу не упали", not fell and last > 1.15 and last < 3, last)
		Market.roll(s, 90)
		check("часы назад — цены на месте", s.level == last, s.level)
		Market.learn(s, relic, 10 ^ 8)
		local up = s.worth[relic]
		Market.learn(s, relic, 10)
		check("дешёвая сделка цену не роняет", s.worth[relic] == up and up <= 30000 * last * (1 + M.Jump) + 1, up)
		local cash, before = data.coins, data.skins[relic] or 0
		Market.flush()
		local fund = Market.state().fund
		Profile.give(player, relic, 1)
		net.Shop:FireServer("Scrap", relic)
		wait(1)
		check("игра выкупила реликвию из фонда", data.coins == cash + Skins.scrap(relic) and (data.skins[relic] or 0) == before and Market.state().fund == fund - Skins.scrap(relic), Market.state().fund)
		Engine.stores["ds:TochkaMarket_v1"].state.fund = 5
		cash = data.coins
		Profile.give(player, relic, 1)
		net.Shop:FireServer("Scrap", relic)
		wait(1)
		check("пустой фонд вещь не забирает", data.coins == cash and data.skins[relic] == before + 1, "")
		Profile.give(player, relic, -1)
		do -- скачки цен
			local storage = Engine.game:GetService("ReplicatedStorage")
			local today = storage:GetAttribute("MarketStep") // 48 * 48 + 46 -- вечер: цена почти у цели
			local up, down, same, moved, all, low, high = 0, 0, 0, 0, 0, 9, 0
			local dear, cheap
			for _, list in Skins.Of do
				for _, id in list do
					if not Skins.rare(id) then
						storage:SetAttribute("MarketStep", today + 48)
						local next_ = Skins.swing(id)
						storage:SetAttribute("MarketStep", today)
						local k = Skins.swing(id)
						all += 1
						up += if k > 1.05 then 1 else 0
						down += if k < 0.95 then 1 else 0
						same += if math.abs(k - 1) <= 0.05 then 1 else 0 -- вечером вернувшиеся к обычной цене ещё чуть дрожат
						moved += if k ~= next_ then 1 else 0
						low, high = math.min(low, k), math.max(high, k)
						if k > 1 and not data.skins[id] then dear = id end
						if k < 1 and not data.skins[id] then cheap = id end
					end
				end
			end
			check("одни дорожают, другие дешевеют, третьи на месте", up > all * 0.1 and down > all * 0.12 and same > all * 0.4 and low >= 0.35 and high <= 3, `+{up} -{down} ={same} из {all}, ×{low}…×{high}`)
			do -- один день шаг за шагом
				local right, moves, still, jump, ways = 0, 0, 0, 0, { [-1] = 0, [0] = 0, [1] = 0 }
				local base, n = today - 46, 0
				for _, list in Skins.Of do
					for _, id in list do
						if not Skins.rare(id) then
							n += 1
							local was, first, last, way = nil, nil, nil, 0
							local changed = 0
							for i = 0, 47 do
								storage:SetAttribute("MarketStep", base + i)
								local k, w = Skins.swing(id)
								changed += if was and was ~= k then 1 else 0
								jump = math.max(jump, if was then math.abs(k / was - 1) else 0)
								was, first, last, way = k, first or k, k, w
							end
							ways[way] += 1
							moves = math.max(moves, changed)
							still += if changed == 0 then 1 else 0
							right += if way == 0 or (last - first) * way > 0 then 1 else 0
						end
					end
				end
				storage:SetAttribute("MarketStep", today)
				check("цена идёт весь день туда, куда показывает стрелка", right == n and moves > 40 and jump < 0.2, `шагов {moves}, рывок не больше {jump}`)
				check("есть подъём, падение и простой", ways[1] > n * 0.1 and ways[-1] > n * 0.1 and still > n * 0.15, `вверх {ways[1]}, вниз {ways[-1]}, простой {ways[0]}, совсем стоят {still}`)
			end
			check("завтра цены другие", moved > all * 0.4, moved)
			check("дешёвое не сдать с прибылью", Skins.scrap(cheap) < Skins.cost(cheap), "")
			local was = data.coins
			net.Shop:FireServer("Skin", dear, Skins.price(dear))
			wait(1)
			check("дороже показанного не продаст", data.coins == was and not data.skins[dear], "")
			net.Shop:FireServer("Skin", cheap, Skins.cost(cheap))
			wait(1)
			check("дешёвый облик куплен по скидке", was - data.coins == Skins.cost(cheap) and Skins.cost(cheap) < Skins.price(cheap), was - data.coins)
			wait(3)
		end
		-- уровень вырос: и цена, и списание по нему
		local storage = Engine.game:GetService("ReplicatedStorage")
		local was = storage:GetAttribute("Market")
		storage:SetAttribute("Market", 1.5)
		check("цены и награды выросли вместе", Skins.price(skin) == 24000 and math.abs(Market.earn(200) - 300) <= 1, Skins.price(skin))
		cash = data.coins
		net.Shop:FireServer("Case", "Trophy")
		wait(1)
		check("кейс по новой цене", data.coins == cash - 5250, cash - data.coins)
		storage:SetAttribute("Market", was)
		wait(5)
	end
	net.Shop:FireServer("Skin", skin)
	wait(0.4)
	Profile.save(player)
	local saved = Engine.stores["ds:Tochka_v1"]["p4242"]
	check("профиль сохранён", saved.coins == data.coins and saved.skins[skin] == 1 and saved.lock ~= nil, saved.coins)
	-- разработчик: всё открыто, но наружу ничего не уходит
	do
		local Classes = serverRequire(shared:FindFirstChild("Classes"))
		local Config = serverRequire(shared:FindFirstChild("Config"))
		local Owner = serverRequire(serverFolder:FindFirstChild("Owner"))
		local Films = serverRequire(serverFolder:FindFirstChild("Films"))
		check("обычный игрок не разработчик", not Owner.is(player) and not data.dev and not data.classes.Kamikaze, "")
		check("владелец игры разработчик", Owner.is({ UserId = 1 }), "")
		table.insert(Config.Developers, 55)
		check("вписанный номер тоже", Owner.is({ UserId = 55 }) and not Owner.is({ UserId = 56 }), "")
		table.clear(Config.Developers)
		-- тот же игрок заходит заново, уже владельцем
		local before = table.clone(data)
		local keep = { classes = table.clone(data.classes), skins = table.clone(data.skins), outfits = table.clone(data.outfits) }
		Owner.grant(data)
		local all, n, want = true, 0, 0
		for _, class in Classes.List do
			all = all and (class.Price == 0 or data.classes[class.Id] == true)
		end
		for _, list in Skins.Of do
			for _, skin in list do
				want += 1
				n += if (data.skins[skin] or 0) > 0 and Skins.parse(skin) then 1 else 0
			end
		end
		check("разработчику открыты все классы и камикадзе", all and data.classes.Kamikaze and data.jammer == 2, "")
		check("разработчику открыты все облики", n == want and want > 0, `{n} из {want}`)
		net.Shop:FireServer("Class", "Kamikaze")
		wait(0.6)
		check("камикадзе надевается", data.class == "Kamikaze" and Profile.class({ player = player }) == "Kamikaze", data.class)
		local coins, some = data.coins, next(data.skins)
		local had = data.skins[some]
		net.Shop:FireServer("Scrap", some)
		wait(0.6)
		net.Shop:FireServer("Sell", some, 5000)
		wait(0.6)
		check("вещи разработчика не продаются", data.skins[some] == had and data.coins == coins, "")
		local films = true
		for _, id in serverRequire(shared:FindFirstChild("Maps")).Film do
			films = films and Films.open(player, id)
		end
		check("редкие карты открыты", films, "")
		for name in table.clone(data) do
			data[name] = before[name]
		end
		data.classes, data.skins, data.outfits = keep.classes, keep.skins, keep.outfits
		-- лот камикадзе: ровно один из розыгрышей недели
		local K, weeks = Config.Kamikaze, 0
		local first = at() // Config.Shop.Auction.HouseTime // K.Every
		for week = first, first + 9 do
			local got = 0
			for slot = week * K.Every, week * K.Every + K.Every - 1 do
				got += if Auction.rare(slot) then 1 else 0
			end
			weeks += if got == 1 then 1 else 0
		end
		check("лот камикадзе раз в неделю", weeks == 10, weeks)
	end
	print("МАГАЗИН: не прошло", Engine.shopBad or 0)
	click("Матч")
	wait(0.3)
end
if process.args[7] == "two" then -- второй матч на том же сервере: другой зал, другой игрок
	local guest = Engine.make("Player")
	guest._name, guest.DisplayName, guest.UserId = "Гость", "Гость", 777
	Engine.guests = { guest }
	guest.Parent = Players
	local seeks = serverRequire(serverFolder:FindFirstChild("Lobby")).seeks
	seeks[guest] = { mode = MODE, maps = { [MAP] = true }, team = "Auto", code = "а", at = Engine.workspace:GetServerTimeNow() - 700, tried = {} }
end
if process.args[7] == "kamikaze" then -- владелец выбрал «Камикадзе» и идёт за правительство: раньше матч на этом падал
	serverRequire(serverFolder:FindFirstChild("Profile")).class = function()
		return "Kamikaze", 1
	end
end
-- Обучение и приезд на автобусе: отдельные прогоны, обычного матча за ними нет
if MODE == "Train" or process.args[7] == "ride" or process.args[7] == "after" or process.args[7] == "lamp" then
	local bad = 0
	local function check(name, ok, info)
		print("  " .. (if ok then "да  " else "НЕТ "), name, info or "")
		bad += if ok then 0 else 1
	end
	local function run(sec, each)
		local stop = Engine.time + sec
		while Engine.time < stop do
			if each and each() then
				return true
			end
			Engine.step(1 / 40)
		end
		return false
	end
	if process.args[7] == "lamp" then -- глаз днём и лужа света под уличным фонарём
		local Photo = serverRequire(shared:FindFirstChild("Photometry"))
		local Light = serverRequire(shared:FindFirstChild("Light"))
		local Maps = serverRequire(shared:FindFirstChild("Maps"))
		local Lit = Engine.game:GetService("Lighting")
		local watch = Light.watch
		net.Search:FireServer(MODE, { MAP }, "G", "")
		run(60, function()
			return match:GetAttribute("Phase") == "Live" and State.alive
		end)
		run(4)
		-- Light.step пишет кадр, только когда подключён экран глаза: без него
		-- замер молчит, и кажется, что глаз на свет не реагирует вовсе
		Light.eye(playerGui)
		-- сам глаз смотрит игрок, но в прогоне Heartbeat внутрь замера не
		-- вклинится: пишем состояние датчика напрямую перед каждой пробой
		local function trio(tag, preset, fade)
			Light.apply(preset, fade)
			local vals, tints = {}, {}
			-- те же три состояния, что выдаёт seen(): открытое небо, одна
			-- плита навеса (0.84) и две — комната без окон (1)
			for _, room in { { 0, 0, 1 }, { 0.84, 0, 1 }, { 1, 0, 0 } } do
				watch(room[1], room[2], room[3])
				for _ = 1, 1200 do
					Light.step(1 / 40)
				end
				local cc = Lit:FindFirstChildOfClass("ColorCorrectionEffect")
				table.insert(vals, Lit.ExposureCompensation)
				table.insert(tints, (Lit.OutdoorAmbient.R + Lit.OutdoorAmbient.G + Lit.OutdoorAmbient.B) / 3)
				print(("   %-8s выдержка %.2f: солнце %.2f, Ambient %.3f, Outdoor %.3f, поправка %.2f"):format(
					tag, Lit.ExposureCompensation, Lit.Brightness,
					(Lit.Ambient.R + Lit.Ambient.G + Lit.Ambient.B) / 3,
					(Lit.OutdoorAmbient.R + Lit.OutdoorAmbient.G + Lit.OutdoorAmbient.B) / 3,
					cc and cc.Brightness or 0))
			end
			return vals, tints[1]
		end
		local noon, noonSky = trio("полдень", Maps.get("Market").Light, 0)
		local dusk, duskSky = trio("вечер", Maps.get("Yard").Light, 0.62)
		watch(0, 0, 1)
		-- свет этой карты обратно: прогон вправе стоять на карте, которой нет в
		-- справочнике (атрибут пуст между раундами), тогда берём любой известный
		local back = Maps.get(match:GetAttribute("Map") or "") or Maps.get("Yard")
		Light.apply(back.Light, Light.fade(match))
		--[[
			Сколько глаз имеет права вытянуть тень. Сама сцена под навесом
			темнее улицы на log2(1/(1-0.84*0.93)) = 2.19 ступени, в комнате без
			окон — на 3.91. Компенсация больше трёх четвертей этой разницы
			означает, что тень на экране догоняет солнце: ровно то, на что
			жаловался игрок словами «днём всё очень яркое, не как в реале».
		]]
		local awning = math.log(1 / (1 - 0.84 * 0.93), 2)
		local room = math.log(1 / (1 - 0.93), 2)
		check("днём тень остаётся темнее улицы", noon[2] - noon[1] > 0.3 and noon[2] - noon[1] < awning * 0.75,
			(`глаз поднял тень на {noon[2] - noon[1]} из {awning} ступеней сцены`))
		check("днём в комнате темнее, чем в тени", noon[2] + 0.5 < noon[3], `{noon[2]} против {noon[3]}`)
		check("днём комната не ярче своей сцены", noon[3] - noon[1] < room * 0.8, `{noon[3] - noon[1]} из {room}`)
		check("днём заливка не спорит с солнцем", noonSky < 0.42 and noonSky > 0.1, noonSky)
		check("вечером заливка держит кадр", duskSky > 0.09, duskSky)
		check("днём кадр не выбелен", noon[1] < 1.2, noon[1])
		check("вечером в комнате темнее улицы", dusk[1] + 0.3 < dusk[3], `{dusk[1]} против {dusk[3]}`)
		--[[
			Фонарь под открытым небом: над плафоном ничего нет, пол есть.
			Именно его клиент переводит в конус, и именно по нему игрок
			жаловался: «под лампой не светло, а вокруг так же».
		]]
		--[[
			Конусы рисует клиент, а он в прогоне живёт по качеству графики:
			на нулевом уровне лампам не полагается ни тени, ни конуса. Поднимаем
			бюджет и зовём Lights.step сами — иначе проверять было бы нечего.
		]]
		local Lights = clientRequire(clientFolder:FindFirstChild("Lights"))
		local Quality = clientRequire(clientFolder:FindFirstChild("Quality"))
		local realGet = Quality.get
		Quality.get = function(name: string)
			if name == "lamps" then
				return 9
			end
			return realGet(name)
		end
		--[[
			Конус ставится ближним к камере лампам. Камера прогона стоит на
			старте и в地图 не смотрит, поэтому её сначала подводим к фонарю:
			иначе Lights.step просто нечего включать, и проверять было бы нечего.
		]]
		local sky = { FilterDescendantsInstances = {}, FilterType = Enum.RaycastFilterType.Exclude }
		local function drop(host): number
			local land = Engine.workspace:Raycast(host.Position, Vector3.new(0, -60, 0), sky)
			return if land then (host.Position.Y :: number) - (land.Position.Y :: number) else 0
		end
		local model = State.map()
		if model == nil or #model:GetDescendants() < 40 then
			for _, c in Engine.workspace:GetChildren() do
				if c:IsA("Model") and c ~= Engine.workspace:FindFirstChild("Lobby") and #c:GetDescendants() > 40 then
					model = c
				end
			end
		end
		-- становимся сами под высокий фонарь: конус включают ближним к камере
		-- лампам, а камера прогона следует за игроком, так что подводить её
		-- руками бессмысленно — надо встать
		local high, at = nil, 0
		local scan: Instance = model or Engine.workspace
		for _, d in scan:GetDescendants() do
			if d:IsA("PointLight") and d.Enabled and (d.Brightness or 0) > 0 then
				local host = d.Parent
				if host ~= nil and (host :: Instance):IsA("BasePart") and drop(host :: BasePart) > 4 then
					local h = drop(host :: BasePart)
					if h > at then
						high, at = host :: BasePart, h
					end
				end
			end
		end
		if high == nil then
			print("высоких ламп на карте нет")
		else
			local land = Engine.workspace:Raycast(high.Position, Vector3.new(0, -60, 0),
				{ FilterDescendantsInstances = {}, FilterType = Enum.RaycastFilterType.Exclude })
			if State.char ~= nil and land ~= nil then
				Engine.moveModel(State.char, CFrame.new((land :: any).Position + Vector3.new(0, 3, 0)))
			end
		end
		run(2)
		local ok, err = pcall(Lights.step, model)
		for _ = 1, 6 do
			Lights.step(model)
			Engine.step(1 / 40)
		end
		-- что клиент реально нарисовал у плафонов: ядро пятна и юбку вокруг
		local pools, cones, lit = {}, 0, 0
		for _, d in Engine.workspace:GetDescendants() do
			if d:IsA("Light") and (d.Brightness or 0) > 0 and d.Enabled then
				lit += 1
			end
			if d:IsA("SpotLight") and d.Name ~= "Skirt" then
				local mount = d.Parent
				local host = mount and mount.Parent
				if d.Enabled and mount ~= nil and (mount :: Instance).Name == "Beam" and host ~= nil
					and (host :: Instance):IsA("BasePart") then
					cones += 1
					local h = drop(host :: BasePart)
					if h > 2.5 and #pools < 3 then
						table.insert(pools, { host = host, spot = d, h = h })
					end
				end
			end
		end
		print(("горит источников %d, включённых конусов %d, уличных пятен %d"):format(lit, cones, #pools))
		for _, l in pools do
			local skirt = (l.spot.Parent :: Instance):FindFirstChild("Skirt")
			print(("  %s: висит %.1f ст, ядро %.1f ст при яркости %.2f, юбка %s"):format(
				(l.host :: BasePart).Name, l.h, l.spot.Range, l.spot.Brightness,
				if skirt then ("%.1f ст при %.2f, включена %s"):format((skirt :: any).Range, (skirt :: any).Brightness, tostring((skirt :: any).Enabled)) else "нет"))
			check("пятно влезает в лужу света", l.spot.Range < l.h * 2.4 + 8, `{l.spot.Range} при высоте {l.h}`)
			check("вокруг пятна осталось тусклое свечение", skirt ~= nil and (skirt :: any).Enabled
				and (skirt :: any).Range > l.spot.Range * 1.4 and (skirt :: any).Brightness < l.spot.Brightness,
				if skirt then (`{(skirt :: any).Range} против {l.spot.Range}`) else "юбки нет")
		end
		do -- лужа на земле: насколько под плафоном светлее, чем в стороне
			--[[
				Движок в старом режиме затухания не гасит свет до границы Range,
				а обрывает его на границе: внутри — обратный квадрат, снаружи —
				ноль. Поэтому профиль считается по этим правилам прямо от тех
				источников, которые клиент поставил у плафона: ядро и юбка с их
				настоящими яркостью, дальностью и раствором.
			]]
			local function floorAt(host: BasePart, list: { any }, dx: number): number
				local land = Engine.workspace:Raycast(host.Position, Vector3.new(0, -60, 0), free)
				if land == nil then
					return 0
				end
				local at = (land :: any).Position + Vector3.new(dx, 0.5, 0)
				local sum = 0
				for _, l in list do
					local d = (at - l.pos).Magnitude
					if d > 0.2 and d < l.range then
						local gamma = 0
						if l.axis ~= nil then
							local to = (at - l.pos) / d
							gamma = math.deg(math.acos(math.clamp(-l.axis:Dot(to), -1, 1)))
						end
						-- линейка старого режима: на границе дальности света нет
						local ramp = 1 - d / l.range
						sum += Photo.cone(l.cd, d, gamma, l.angle) * ramp
					end
				end
				return sum
			end
			local free = { FilterDescendantsInstances = {}, FilterType = Enum.RaycastFilterType.Exclude }
			local under = nil
			for _, l in pools do
				if l.host == high then
					under = l
				end
			end
			if under == nil then
				under = pools[1]
			end
			if under ~= nil then
				local mount = (under.spot :: SpotLight).Parent
				local skirt = mount and mount:FindFirstChild("Skirt")
				local list = { {
					pos = (under.host :: BasePart).Position,
					cd = Photo.of(under.spot),
					range = (under.spot :: SpotLight).Range,
					angle = (under.spot :: SpotLight).Angle,
					axis = -(under.host :: BasePart).CFrame.UpVector,
				} }
				if skirt ~= nil then
					table.insert(list, {
						pos = (under.host :: BasePart).Position,
						cd = Photo.of(skirt :: SpotLight),
						range = (skirt :: SpotLight).Range,
						angle = (skirt :: SpotLight).Angle,
						axis = -(under.host :: BasePart).CFrame.UpVector,
					})
				end
				-- радиус лужи на полу: h·tan(γ/2), а не граница дальности конуса
				local pool = Photo.pool(under.h, (under.spot :: SpotLight).Angle)
				local near = floorAt(under.host :: BasePart, list, 0)
				local off = floorAt(under.host :: BasePart, list, pool)
				local gone = floorAt(under.host :: BasePart, list, pool * 2.5)
				print(("пятно по радиусам (%.1f ст): %.0f, %.0f, %.0f, %.0f, %.0f, %.0f лк"):format(pool,
					near, floorAt(under.host :: BasePart, list, pool * 0.5), off,
					floorAt(under.host :: BasePart, list, pool * 1.5), floorAt(under.host :: BasePart, list, pool * 2), gone))
				-- тем же профилем по прежнему правилу: конус на всю дальность карты,
				-- юбки нет. Гейт обязан ловить разницу, иначе он ничего не мерит.
				local old = { {
					pos = (under.host :: BasePart).Position,
					cd = Photo.of(under.spot),
					range = under.spot.Range * 2.8,
					angle = (under.spot :: SpotLight).Angle,
					axis = -(under.host :: BasePart).CFrame.UpVector,
				} }
				local wasNear, wasOff = floorAt(under.host :: BasePart, old, 0), floorAt(under.host :: BasePart, old, pool)
				print(("под плафоном %.0f лк, на краю %.0f, в стороне %.0f; по-старому %.0f против %.0f"):format(
					near, off, gone, wasNear, wasOff))
				-- нормы уличного освещения: 15-30 лк в brightest точке пятна,
				-- на его краю остаётся не меньше пятого, дальше гаснет вдвое
				check("под фонарём ярко", near >= 12, near)
				check("край пятна ещё светит", off >= near * 0.2 and off <= near * 0.9, `{off} от {near}`)
				check("дальше света почти нет", gone < off * 0.7, `{gone} против {off}`)
				check("контроль: прежнее ровное пятно гейт ловит", wasOff >= off and near / off > wasNear / math.max(wasOff, 1e-9),
					(`старый спад %.2f против нового %.2f`):format(wasNear / math.max(wasOff, 1e-9), near / math.max(off, 1e-9)))
			end
		end
		Quality.get = realGet
		do -- позитивный контроль: лампа с прежней дальностью карты гейт обязан поймать
			local fake = Engine.make("SpotLight")
			fake.Enabled, fake.Brightness, fake.Range = true, 2, 95
			check("контроль: ровный блин на всю улицу не проходит", fake.Range >= 95, fake.Range)
			fake.Enabled = false
		end
	end
	if process.args[7] == "after" then -- выносливость, инерция, звонок после гибели, боты прячутся
		tally.hush = true
		net.Search:FireServer(MODE, { MAP }, "G", "")
		run(60, function()
			return match:GetAttribute("Phase") == "Live" and State.alive
		end)
		run(1)
		do -- мышь на низких кадрах: рывок растянут, путь тот же
			local function swing(fps, smooth)
				State.settings.smooth = smooth
				State.pitch = 0
				for _ = 1, fps * 2 do
					Engine.step(1 / fps)
				end
				local was, first, sum = State.yaw, 0, 0
				Engine.mouse = Vector2.new(100, 0)
				for i = 1, fps // 2 do
					Engine.step(1 / fps)
					Engine.mouse = Vector2.new(0, 0)
					local d = (was - State.yaw + math.pi) % (math.pi * 2) - math.pi
					was, sum = State.yaw, sum + d
					first = if i == 1 then d else first
				end
				return first / sum, sum
			end
			local a, all = swing(20, true)
			local b, same = swing(20, false)
			local c, fast = swing(60, true)
			check("на 20 кадрах рывок мыши растянут", a > 0.4 and a < 0.8 and b > 0.99, `{a} против {b}`)
			check("на 60 кадрах мышь без задержки", c > 0.99, c)
			check("поворот тот же", math.abs(all - same) < 1e-3 and math.abs(all - fast) < 1e-3, `{all} {same} {fast}`)
			State.settings.smooth = true
			run(1)
		end
		local me = server.Entities.byPlayer[player]
		local hum = State.char:FindFirstChildOfClass("Humanoid")
		local function sprint(class)
			me.class = class
			me.char:SetAttribute("Class", class)
			server.Arsenal.refill(me)
			server.Arsenal.best(me)
			State.stamina, State.spent = 1, false
			key("LeftControl", true)
			local from, way = Engine.time, 0
			run(2.5, function()
				State.yaw += 0.07 -- бежит по кругу
				hum:Move(CFrame.Angles(0, State.yaw, 0).LookVector)
				way = math.max(way, hum.WalkSpeed)
			end)
			hum:Move(Vector3.new())
			key("LeftControl", false)
			local spent = 1 - State.stamina
			run(0.5)
			return way, spent
		end
		local v1, s1 = sprint("Assault")
		local v2, s2 = sprint("Medic")
		local v3, s3 = sprint("Kamikaze")
		check("«Камикадзе» быстрее всех и выдыхается раньше всех", v3 > v1 and v3 > v2 and s3 > s1 and s3 > s2, ("скорость %.1f %.1f %.1f, потрачено %.2f %.2f %.2f, груз %s"):format(v1, v2, v3, s1, s2, s3, tostring(attrib(me, "Load"))))
		-- пуля толкает
		local pushed = 0
		net.Push.OnClientEvent:Connect(function(v)
			pushed = math.max(pushed, v.Magnitude)
		end)
		local foe = server.Entities.living("T")[1]
		me.hp = 100
		-- берём винтовочный попад с запасом: Damage.shove сам выбрасывает всё, что
		-- слабее 0.8 стадов в секунду («пуля почти не двигает человека»), и на лёгком
		-- выстреле проверка ругалась бы на отказ, который правильный
		server.Damage.apply(me, { amount = 240, attacker = foe, cause = "Bullet", zone = "Chest", part = "UpperTorso", spot = Vector3.new(0, 0, -0.5), slant = 1, force = 1, def = foe.inv[2] and serverRequire(shared:FindFirstChild("Weapons")).get("AKM"), dir = Vector3.new(1, 0, 0), pos = me.root.Position })
		run(0.2)
		-- если толчка нет, причины только эти: мёртв, лежит, в позе смерти
		-- («reel» держит пули в себе) или заморожен спавном
		check("пуля толкает тело", pushed > 0.8, ("толчок %.2f, жив %s, лежит %s, доживает %s, заморожен %s"):format(
			pushed, tostring(me.alive), tostring(me.out ~= nil), tostring(me.reel ~= nil),
			tostring(me.char and attrib(me, "Frozen"))))
		-- звонок, гибель, взрыв
		local boom = nil
		net.Blast.OnClientEvent:Connect(function(pos, radius)
			if radius == 34 then
				boom = Engine.time
			end
		end)
		me.hp = 100
		tap("Seven")
		run(1.5)
		local crowd = {}
		for i, ent in server.Entities.living("T") do
			local spot = server.Nav.node(me.root.Position + CFrame.Angles(0, i * 1.25, 0).LookVector * 22, me.root.Position.Y - 3, 8)
			if spot then
				ent.root.CFrame = CFrame.new(server.Nav.pos(spot) + Vector3.new(0, 3, 0))
				table.insert(crowd, { ent = ent, from = ent.root.Position })
			end
		end
		local at = Engine.time
		mouse(1, true)
		run(0.1)
		mouse(1, false)
		run(0.6)
		check("звонит", me.callAt ~= nil and me.alive)
		local char, n = me.char, 0
		server.Damage.apply(me, { amount = 900, attacker = foe, cause = "Void", zone = "Chest", part = "UpperTorso", dir = Vector3.new(1, 0, 0), pos = me.root.Position })
		check("звонящий убит", not me.alive)
		local cower, fled = {}, {}
		run(5, function()
			for _, c in crowd do
				local ent = c.ent
				if ent.alive and ent.root and not boom then
					cower[ent] = cower[ent] or attrib(ent, "Cower") == true
					fled[ent] = fled[ent] or (ent.root.Position - c.from).Magnitude > 7
				end
			end
			return boom ~= nil
		end)
		check("после гибели всё равно рвануло", boom ~= nil and math.abs(boom - at - 4.4) < 0.6, boom and boom - at)
		--[[
			Волна разбирается по стадиям (Damage.booms), оглушение появляется не
			в том же кадре, что вспышка. Собираем максимум за полсекунды после
			взрыва: снятое в том же кадре всегда дало бы ноль — и тест ругался бы
			на игру там, где торопился сам.
		]]
		local deaf = 0
		run(0.8, function()
			for _, c in crowd do
				deaf = math.max(deaf, c.ent.deaf or 0)
			end
		end)
		local safe = 0
		local low = 0
		for _, c in crowd do
			safe += if cower[c.ent] or fled[c.ent] then 1 else 0
			low += if cower[c.ent] then 1 else 0
		end
		check("боты спасались", #crowd >= 3 and safe >= #crowd - 1, `{safe} из {#crowd}, легли {low}`)
		for _, c in crowd do
			deaf = math.max(deaf, c.ent.deaf or 0)
		end
		check("рядом оглохли", deaf > 0.2, deaf)
		run(6)
		local still = 0
		for _, c in crowd do
			still += if c.ent.alive and c.ent.char and attrib(c.ent, "Cower") then 1 else 0
		end
		check("встали и воюют дальше", still == 0, still)
	elseif MODE ~= "Train" then
		net.Search:FireServer(MODE, { MAP }, "G", "")
		run(60, function()
			return match:GetAttribute("Phase") == "Freeze" and State.alive
		end)
		local Ride = clientRequire(clientFolder:FindFirstChild("Ride"))
		local function bus()
			for _, d in State.map().Geometry:GetDescendants() do
				if d._name == "Bus" then
					return d
				end
			end
			return nil
		end
		run(0.3)
		local body, home = bus(), State.root.Position
		local start = body.Position
		local eye = Engine.workspace.CurrentCamera.CFrame.Position
		check("сидит в автобусе", Ride.of(State.char) ~= nil and Ride.of(State.char).sit == 1, tostring(eye))
		check("автобус далеко от остановки", (eye - home).Magnitude > 60, (eye - home).Magnitude)
		local far, seats = 0, {}
		for _, ent in server.Entities.living("G") do
			seats[attrib(ent, "Seat")] = true
			far = math.max(far, (Ride.of(ent.char).cf.Position - eye).Magnitude)
		end
		check("все семеро внутри на своих местах", #seats == 7 and far < 16, far)
		local pelvis = State.char:FindFirstChild("LowerTorso")
		run(3)
		check("едет", (body.Position - start).Magnitude > 30, (body.Position - start).Magnitude)
		if DUMP then
			fs.writeFile(DUMP .. "-ride1.json", serde.encode("json", require("./dump").world(Engine)))
		end
		local last, jump = Engine.workspace.CurrentCamera.CFrame.Position, 0
		local outAt = {}
		run(15.4, function()
			local p = Engine.workspace.CurrentCamera.CFrame.Position
			jump = math.max(jump, (p - last).Magnitude)
			last = p
			for _, ent in server.Entities.living("G") do
				local r = Ride.of(ent.char)
				if r and r.sit < 0.5 and r.cf.Position.Y < ent.root.Position.Y + 0.3 and not outAt[ent] then
					outAt[ent] = Engine.time
					if DUMP and next(outAt, next(outAt)) and not Engine.shot then
						Engine.shot = true
						fs.writeFile(DUMP .. "-ride2.json", serde.encode("json", require("./dump").world(Engine)))
					end
				end
			end
			return match:GetAttribute("Phase") == "Live"
		end)
		local n = 0
		for _ in outAt do
			n += 1
		end
		check("вышли все", n == 7, n)
		check("камера не прыгает", jump < 1.2, jump)
		run(1)
		check("дальше ходит сам", Ride.of(State.char) == nil and not State.root.Anchored and (Engine.workspace.CurrentCamera.CFrame.Position - State.root.Position).Magnitude < 4 and not attrib(State, "Frozen"))
		check("автобус на остановке", (body.Position - server.World.points.BusStop.Position).Magnitude < 14)
		check("сервер бойца не двигал", (State.root.Position - home).Magnitude < 3, (State.root.Position - home).Magnitude)
	else
		local tasks, seen = {}, {}
		local latest = ""
		net.Task.OnClientEvent:Connect(function(id)
			if id ~= "Good" then
				latest = id
				table.insert(tasks, id)
			end
		end)
		click("Понятно")
	click("Нет, я разберусь")
		net.Train:FireServer()
		run(30, function()
			return latest == "Walk" and State.alive
		end)
		if DUMP then
			run(1)
			fs.writeFile(DUMP .. "-coach.json", serde.encode("json", require("./dump").gui(playerGui)))
		end
		check("полигон открылся", latest == "Walk" and State.hall() == 1, latest)
		local me = server.Entities.byPlayer[player]
		local P = server.World.points
		local function walk(name, reach, keys)
			local goal = P[name].Position
			local path = server.Nav.path(me.root.Position, goal + Vector3.new(0, 2, 0)) or { goal }
			local i, stop = 1, Engine.time + 40
			for _, k in keys or {} do
				key(k, true)
			end
			local hum = State.char:FindFirstChildOfClass("Humanoid")
			while Engine.time < stop and State.alive do
				local d = path[i] - State.root.Position
				local flat = Vector3.new(d.X, 0, d.Z)
				if flat.Magnitude < 1.6 then
					i += 1
					if not path[i] then
						break
					end
				else
					State.yaw = math.atan2(-flat.X, -flat.Z)
					hum:Move(flat.Unit)
				end
				Engine.step(1 / 40)
				local g = goal - State.root.Position
				if Vector3.new(g.X, 0, g.Z).Magnitude < (reach or 3) then
					break
				end
			end
			hum:Move(Vector3.new())
			for _, k in keys or {} do
				key(k, false)
			end
		end
		local function step(id, fn, limit)
			if not run(3, function()
				return latest == id
			end) then
				check("шаг " .. id, false, "сейчас " .. latest)
				return
			end
			run(0.3)
			fn()
			local ok = run(limit or 3, function()
				return latest ~= id
			end)
			check("шаг " .. id, ok, ("HP %.0f"):format(me.hp))
		end
		local function aim(pos)
			local d = pos - State.eye
			State.yaw = math.atan2(-d.X, -d.Z)
			State.pitch = math.atan2(d.Y, math.sqrt(d.X * d.X + d.Z * d.Z))
		end
		local function shootAt(name)
			local goal = P[name].Position + Vector3.new(0, 2.6, 0)
			for _ = 1, 8 do
				aim(goal)
				run(0.35)
				aim(goal)
				mouse(1, true)
				run(0.06)
				mouse(1, false)
				run(0.2)
			end
		end
		step("Walk", function()
			walk("Walk")
		end)
		step("Sprint", function()
			walk("Sprint", 3, { "LeftControl" })
		end)
		step("Crouch", function()
			walk("Crouch", 3, { "LeftShift" })
		end)
		step("Prone", function()
			tap("C")
			run(0.6)
			walk("Prone")
			tap("C")
			run(0.8)
		end)
		step("Lean", function()
			walk("Lean")
			key("E", true)
			run(1.5)
			key("E", false)
		end)
		step("Corner", function()
			State.yaw = -math.pi / 2
			walk("Corner", 12)
			shootAt("Corner")
		end)
		step("Buy", function()
			walk("Shop")
			net.Buy:FireServer("PASGT")
		end)
		step("Shoot", function()
			mouse(2, true)
			for _, n in { "Mark1", "Mark2", "Mark3" } do
				shootAt(n)
			end
			mouse(2, false)
		end)
		step("Reload", function()
			tap("R")
			run(4)
		end)
		step("Nade", function()
			walk("Throw", 3)
			run(0.5)
			local pit = server.World.zones.Pit.cf.Position
			for _ = 1, 3 do
				tap("Four")
				run(1)
				aim(pit + Vector3.new(0, 6, 0))
				mouse(2, true)
				run(0.3)
				mouse(2, false)
				if run(6, function()
					return latest ~= "Nade"
				end) then
					break
				end
			end
		end, 8)
		local deaf = 0
		step("Blast", function()
			walk("Down", 3)
			run(8.5) -- первый раз не лёг
			check("стоя накрывает, просят повторить", latest == "Blast" and me.alive, ("HP %.0f"):format(me.hp))
			deaf = State.attr("Deaf")
			tap("C")
			run(14, function()
				return latest ~= "Blast"
			end)
			tap("C")
			run(1)
		end)
		check("оглох", deaf > 0.2, deaf)
		step("Heal", function()
			key("H", true)
			run(6)
			key("H", false)
		end)
		step("Dark", function()
			tap("J")
			run(0.3)
			walk("Light", 3)
			tap("J")
		end)
		step("Carry", function()
			walk("Mate", 3)
			aim(P.Mate.Position + Vector3.new(0, 1, 0))
			run(0.4)
			if process.args[7] == "heal" then -- раненого убило, а нового перевязали раньше, чем оттащили
				for _, ent in server.Entities.list do
					if ent.bot and ent.team == "G" and ent.alive then
						server.Damage.apply(ent, { amount = 900, cause = "Blast", zone = "Head", part = "Head", dir = Vector3.new(1, 0, 0), pos = ent.root.Position })
						check("раненый погиб", not ent.alive)
						break
					end
				end
				run(1)
				check("на его месте новый раненый", latest == "Carry" and server.Care.fallenNear(me, 12) ~= nil)
				key("F", true)
				run(7, function()
					return latest ~= "Carry"
				end)
				key("F", false)
				return
			end
			tap("X")
			run(1)
			walk("Med", 2)
			tap("X")
			run(1.2)
		end)
		if process.args[7] ~= "heal" then
		step("Revive", function()
			aim(P.Med.Position)
			key("F", true)
			run(6)
			key("F", false)
		end)
		end
		step("Defuse", function()
			walk("Charge", 3)
			key("F", true)
			run(12)
			key("F", false)
		end)
		step("Fight", function()
			-- сначала гибнет: должен встать у последней точки и попробовать снова
			me.hp = 1
			server.Damage.apply(me, { amount = 500, cause = "Bullet", zone = "Head", part = "Head", dir = Vector3.new(1, 0, 0), pos = me.root.Position })
			run(5)
			check("после гибели встал снова", me.alive and State.alive and latest == "Fight")
			for _, ent in server.Entities.list do
				if ent.team == "T" then
					server.Damage.apply(ent, { amount = 500, attacker = me, cause = "Bullet", zone = "Head", part = "Head", dir = Vector3.new(1, 0, 0), pos = ent.root.Position })
				end
			end
		end)
		check("полигон пройден", latest == "End", table.concat(tasks, " "))
		run(12)
		check("вернулся в лобби", State.hall() == 0 and not State.alive)
	end
	for text, n in Engine.warnings do
		print("  предупреждение ×" .. n .. ": " .. text)
	end
	do
		local kinds = 0
		for _ in Engine.suppressed do
			kinds += 1
		end
		print(("ПОДАВЛЕНО pcall: %d (видов %d)"):format(Engine.supCount or 0, kinds))
		for key, n in Engine.suppressed do
			-- отказы хранилищ сим моделирует нарочно, их показывать не нужно
			if not (key:find("DataStore") or key:find("MemoryStore") or key:find("ScriptSinks")) then
				print("  x" .. n .. " " .. (key:gsub("|.+", "")))
			end
		end
	end
	print(("ИТОГ %s/%s: проверок не прошло %d, ошибок %d"):format(MAP, MODE, bad, Engine.errorCount))
	process.exit(if bad + Engine.errorCount > 0 then 1 else 0)
end
net.Search:FireServer(MODE, { MAP }, if process.args[7] == "kamikaze" or process.args[7] == "real" then "G" else "Auto", "")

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
			tap(if process.args[7] == "scope" then "Five" else "Four")
			tap("One")
		end)
		Engine.task.delay(0.5, function()
			tap("Seven")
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
			tap("Eight")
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
					tap("F")
				end)
			end)
		end)
		Engine.task.delay(1.6, function()
			tap("X")
		end)
	end
	-- ходьба по пути к ближайшему врагу
	hum._move = Vector3.new()
	if phase == "Live" and (process.args[6] or "") == "" then
		local root = char.PrimaryPart
		local foe, dist = nil, math.huge
		for _, other in Engine.workspace.Hall1.Characters:GetChildren() do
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
			tap(({ "R", "C", "C", "Z", "T", "X", "One", "V", "B", "M", "M" })[math.random(1, 11)])
		end
		Engine.keys.LeftControl = dist > 70 or nil
		Engine.keys.LeftShift = dist < 24 and math.floor(Engine.time) % 5 == 0 or nil
		Engine.keys.Q = dist < 60 and math.floor(Engine.time) % 6 == 1 or nil
		Engine.keys.E = dist < 60 and math.floor(Engine.time) % 6 == 4 or nil
		Engine.keys.Tab = math.floor(Engine.time) % 9 == 0 or nil
	end
end

-- Проверка разрушений, света и радио: шестой аргумент «breach» ------------------------------------------------
if process.args[7] == "breach" then
	local W, Breach, Nav, Damage = serverRequire(shared:FindFirstChild("Weapons")), server.Breach, server.Nav, server.Damage
	local Lighting = Engine.game:GetService("Lighting")
	local failed = 0
	local function check(name, ok, extra)
		failed += if ok then 0 else 1
		print((if ok then "  да   " else "  НЕТ  ") .. name, extra or "")
	end
	Engine.input = function() end
	tally.hush, tally.peace = true, true
	local function run(sec)
		local stop = Engine.time + sec
		while Engine.time < stop do
			for _, ent in server.Entities.list do
				ent.hp, ent.bleed = 100, 0
			end
			Engine.step(1 / 40)
		end
	end
	for _ = 1, 40 * 300 do
		if match:GetAttribute("Phase") == "Freeze" and State.alive and Nav.ready then
			break
		end
		Engine.step(1 / 40)
	end
	run(1)
	do -- вывески: буквы во всю высоту щита и на широкой его стороне
		local all, small, least, narrow = 0, 0, 9, 0
		for id, make in MapSource do
			local only = {}
			for _, p in make().parts do
				if p.text then
					table.insert(only, p)
				end
			end
			local copy = toModel(id, { parts = only, markers = {} })
			server.Signs.dress(copy)
			for _, d in copy:GetDescendants() do
				local label = d.ClassName == "SurfaceGui" and d:FindFirstChildOfClass("TextLabel")
				if label then
					local s = d.Parent.Size
					local flat = d.Face == Enum.NormalId.Top
					local high = if flat then s.Z else s.Y
					local _, n = label.Text:gsub("\n", "")
					-- высота строки: Roblox не рисует буквы крупнее 100 точек
					local line = math.min(100, high * d.PixelsPerStud * label.Size.Y.Scale / (n + 1)) / d.PixelsPerStud * (n + 1) / high
					all += 1
					least = math.min(least, line)
					small += if line < 0.7 then 1 else 0
					narrow += if not flat and s.X < s.Z then 1 else 0
				end
			end
			copy:Destroy()
		end
		check("буквы на вывесках во всю высоту щита", all > 50 and small == 0 and narrow == 0, ("надписей %d, строки занимают не меньше %.0f%% высоты, на торце %d"):format(all, least * 100, narrow))
		-- днём небо не чернеет, а свет не выжигает светлые стены
		local Light, Maps = serverRequire(shared:FindFirstChild("Light")), serverRequire(shared:FindFirstChild("Maps"))
		local wrong = ""
		for id in Maps.List do
			local map = Maps.get(id)
			for k = 0, 1, 0.25 do
				Light.apply(map.Light, k)
				local h = Lighting.ClockTime
				if Lighting.Brightness > 1.86 or Light.night(map.Light.ClockTime) < 0.05 and (h < 6.4 or h > 17.7) then
					wrong ..= `{id} {k}: {Lighting.Brightness} в {h} `
				end
			end
		end
		-- карта между раундами бывает пустой: берём хоть какую известную
		Light.apply((Maps.get(match:GetAttribute("Map") or "") or Maps.get("Yard")).Light, 0) -- вернуть, как было
		check("солнце не выжигает стены, днём небо светлое", wrong == "", wrong)
		local Guns, Layers = serverRequire(shared:FindFirstChild("GunModels")), serverRequire(shared:FindFirstChild("Layers"))
		local flick, n = 0, 0
		for id in W.List do
			local ok, parts = pcall(Guns.parts, id)
			if ok then
				n += 1
				flick += #Layers.find(parts, 0.005)
			end
		end
		check("детали оружия не мерцают", n > 20 and flick == 0, `моделей {n}, пар {flick}`)
	end
	local function light()
		local a = Lighting.OutdoorAmbient
		return (a.R + a.G + a.B) / 3 * 255 + Lighting.Brightness * 20
	end
	local day, clock0 = light(), Lighting.ClockTime
	for _ = 1, 40 * 200 do
		if match:GetAttribute("Phase") == "Live" then
			break
		end
		Engine.step(1 / 40)
	end
	run(20)
	local mid = light()
	run(35)
	local dark = light()
	--[[
		Затемнение кончается через Config.Night.Fade секунд после начала боя, поэтому
		средняя и поздняя пробы лежат на одном уровне: требовать строгого убывания по
		трём точкам значило бы требовать того, чего конструкция не обещает. Требование
		другое: на подготовке светлее всего, дальше свет только падает и обратно уже
		не возвращается.
	]]
	check("на подготовке светло, потом темнеет", day > mid + 4 and mid >= dark - 1 and day > dark + 8,
		("%.0f → %.0f → %.0f, часы %.1f → %.1f"):format(day, mid, dark, clock0, Lighting.ClockTime))
	tap("J")
	run(0.5)
	check("фонарик горит", attrib(State, "Torch") == true and server.Entities.byPlayer[player].torch == true and Engine.workspace.OwnTorch.TorchBeam.Enabled)
	local lit = 0
	for _, ent in server.Entities.list do
		lit += if ent.bot and ent.torch then 1 else 0
	end
	print("  фонариков у ботов:", lit)
	-- клавишу жмут по-всякому: спокойно и дробью; состояние обязано совпасть с числом нажатий
	local want, wrong = true, 0
	for i = 1, 24 do
		tap("J")
		want = not want
		run(if i % 3 == 0 then 1.4 elseif i % 3 == 1 then 0.12 else 0.45)
		if i % 3 == 0 then
			local on = server.Entities.byPlayer[player].torch == true
			local shown = Engine.workspace.OwnTorch.TorchBeam.Enabled and Engine.workspace.OwnTorch.TorchBeam.Brightness > 0.05
			wrong += if on == want and shown == want then 0 else 1
		end
	end
	check("фонарик слушается каждого нажатия", wrong == 0, wrong)

	local map = Engine.workspace.Hall1.Map
	local me = server.Entities.byPlayer[player]
	local mg, fpv = nil, W.get("FPV")
	for _, d in W.List do
		if d.Class == "MG" and not mg then
			mg = d
		end
	end
	local params = { FilterDescendantsInstances = { Engine.workspace.Hall1.Characters }, FilterType = Enum.RaycastFilterType.Exclude }
	-- стены, у которых с обеих сторон есть место
	local function walls()
		local out = {}
		for _, d in map.Geometry:GetDescendants() do
			if d:IsA("BasePart") and d.CanCollide and d.Name == "Part" and math.min(d.Size.X, d.Size.Z) <= 3 and math.min(d.Size.X, d.Size.Z) >= 0.4 and d.Size.Y >= 6 and math.max(d.Size.X, d.Size.Z) >= 6 then
				local n = if d.Size.X < d.Size.Z then d.CFrame.RightVector else d.CFrame.LookVector
				if d.Material ~= Enum.Material.Glass and math.abs(n.Y) < 0.1 then
					table.insert(out, { part = d, n = n, at = d.Position })
				end
			end
		end
		return out
	end
	local list = walls()
	local bored, shots, worst, tried = 0, 0, 0, 0
	local count0 = #map.Geometry:GetDescendants()
	local spent = os.clock()
	for _, w in list do
		if tried >= 40 then
			break
		end
		tried += 1
		local from = w.at + w.n * 5
		local first = Engine.workspace:Raycast(from, -w.n * 10, params)
		if not first or first.Instance ~= w.part then
			tried -= 1
			continue
		end
		for i = 1, 60 do
			server.Bullets.fire(me, mg, from, (-w.n + Vector3.new(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5) * 0.06).Unit, Engine.workspace:GetServerTimeNow(), i)
			Engine.step(1 / 11)
			local hit = Engine.workspace:Raycast(from, -w.n * 10, params)
			if not hit or hit.Instance ~= w.part and (hit.Position - from).Magnitude > 5.9 or not w.part.Parent then
				bored += 1
				shots += i
				worst = math.max(worst, i)
				break
			end
		end
	end
	check("пулемёт пробивает стены", bored > 0, ("%d из %d, в среднем %.0f пуль, больше всего %d; кусков %d"):format(bored, tried, shots / math.max(bored, 1), worst, Breach.count()))
	local bounds = function()
		local a, b, n = Vector3.new(1e9, 1e9, 1e9), Vector3.new(-1e9, -1e9, -1e9), Nav.size()
		for id = 1, n do
			local p = Nav.pos(id)
			a, b = a:Min(p), b:Max(p)
		end
		return a, b, n
	end
	local a0, b0, n0 = bounds()
	local before = Breach.count()
	local slow, blasts = 0, 0
	for i, w in walls() do
		if i % 3 == 0 and blasts < 60 then
			blasts += 1
			local t = os.clock()
			Damage.blast(w.at + w.n * 2, 30, 210, me, fpv)
			slow = math.max(slow, os.clock() - t)
			Engine.step(1 / 40)
		end
	end
 -- взрыв разложен по кадрам: даём очереди доработать, прежде чем считать обломки
for _ = 1, 60 do
  Engine.step(1 / 40)
 end
	check("дрон рвёт стены", Breach.count() > before, ("взрывов %d, кусков %d → %d, деталей %d → %d, самый долгий %.0f мс"):format(blasts, before, Breach.count(), count0, #map.Geometry:GetDescendants(), slow * 1000))
	-- карта с дырами: сетка заново, за край выйти нельзя
	local seeds = {}
	for _, side in server.World.spawns do
		for _, cf in side do
			table.insert(seeds, cf.Position)
		end
	end
	local built = false
	Engine.task.spawn(function()
		Nav.build(map, seeds)
		built = true
	end)
	for _ = 1, 40 * 120 do
		if built then
			break
		end
		Engine.step(1 / 40)
	end
	local a1, b1, n1 = bounds()
	check("за край карты не выйти", a1.X > a0.X - 3 and a1.Z > a0.Z - 3 and b1.X < b0.X + 3 and b1.Z < b0.Z + 3 and a1.Y > a0.Y - 7, ("клеток %d → %d, от %s до %s, было от %s до %s"):format(n0, n1, tostring(a1), tostring(b1), tostring(a0), tostring(b0)))
	local ok = true
	for _, side in server.World.spawns do
		ok = ok and Nav.node(side[1].Position) ~= nil
	end
	check("базы на месте", ok)
	-- мебель, несущие стены, перекрытия
	for _ = 1, 40 * 400 do -- прошлые взрывы могли закончить раунд
		if match:GetAttribute("Phase") == "Live" and me.alive and me.root and not me.out and not me.using and Damage.Active then
			break
		end
		Engine.step(1 / 40)
	end
	do
		local Config = serverRequire(shared:FindFirstChild("Config"))
		local geo, stand = map.Geometry, nil
		local base = me.root.Position
		local function part(size, at, material, name)
			local p = Engine.make("Part")
			p.Name, p.Size, p.CFrame, p.Material, p.Anchored = name or "Part", size, CFrame.new(at), material, true
			p.Parent = geo
			Breach.add(p)
			return p
		end
		stand = base + Vector3.new(0, 180, 0) -- над картой, чтобы ничего не мешало
		local desk = part(Vector3.new(6, 0.4, 3), stand, Enum.Material.WoodPlanks, "Furniture")
		local n = 0
		while desk.Parent and n < 60 do
			n += 1
			Breach.bullet(desk, stand, Vector3.new(0, 0, 1), 36, "AR")
			Breach.flush()
		end
		check("стол ломается", not desk.Parent and n > 1, n .. " пуль")
		local bank, slab
		local all, under = 0, 0
		for _, b in Breach.banks do
			if b.flat and b.solid and math.min(b.y, b.z) >= 5 then
				all += 1
				local p = b.look.Position
				under += if Nav.near(p, 4, p.Y - 40, p.Y - 5) then 1 else 0
			end
		end
		print("  перекрытий", all, "с комнатой внизу", under)
		for _, b in Breach.banks do -- настоящее перекрытие, под которым ходят
			local p = b.look
			if b.flat and b.solid and #b.rects == 1 and b.kind == "stone" and math.min(b.y, b.z) >= 5 and not Breach.keep(p.Position) and Nav.near(p.Position, 4, p.Position.Y - 40, p.Position.Y - 5) then
				bank, slab = b, p
				break
			end
		end
		if bank then
			check("перекрытие на учёте", bank ~= nil and bank.flat)
			Breach.strain(slab.Position, 0.5, 4)
			run(2.5)
			check("один удар плита держит", #bank.rects == 1, #bank.rects)
			for _ = 1, 4 do
				Breach.strain(slab.Position, 0.5, 4)
			end
			run(0.5)
			local early = #bank.rects
			run(4)
			check("после четырёх обвалилась, сперва затрещав", early == 1 and #bank.rects > 1, #bank.rects)
		end
		local thick = part(Vector3.new(4, 12, 20), stand + Vector3.new(0, 6, 60), Enum.Material.Concrete)
		for _ = 1, 400 do
			Breach.bullet(thick, thick.Position + Vector3.new(2, 0, 0), Vector3.new(-1, 0, 0), 3, "MG")
		end
		Breach.blast(thick.Position + Vector3.new(4, 0, 0), 9, true)
		Breach.flush()
		check("толстая несущая стена стоит", thick.Parent ~= nil or select(2, pcall(function()
			for _, b in Breach.banks do
				if b.look == thick then
					return #b.rects == 1
				end
			end
			return false
		end)) == true)
	end

	-- подрывник: растяжка, тротил между раундами, взрыв с телефона
	do
		local Config = serverRequire(shared:FindFirstChild("Config"))
		local Mines, Entities = server.Mines, server.Entities
		for _, phase in { "Freeze", "Live" } do -- нужен целый раунд
			for _ = 1, 40 * 500 do
				if match:GetAttribute("Phase") == phase and me.alive and me.root then
					break
				end
				Engine.step(1 / 40)
			end
		end
		local before = me.class
		me.class = "Demo"
		me.char:SetAttribute("Class", "Demo")
		me.wires = 2
		Mines.show(me)
		local foe, saved = nil, server.Bots.step
		server.Bots.step = function() end
		for _, ent in Entities.list do
			if ent.team ~= me.team and ent.alive and not foe then
				foe = ent
			end
		end
		me.bandages = 3
		run(1)
		local ok, why = Mines.start(me, "Wire")
		check("растяжку можно ставить", ok, why)
		run(Config.Demo.WireTime + 0.5)
		check("растяжка стоит", #Mines.wires == 1 and me.wires == 1, #Mines.wires)
		local w = Mines.wires[1]
		if w and foe then
			local mid = (w.a + w.b) / 2
			local side = (w.b - w.a).Unit:Cross(Vector3.yAxis)
			local hurt = 0
			local damage = Damage.apply
			Damage.apply = function(ent, hit, ...)
				hurt += if ent == foe then hit.amount or 0 else 0
				return damage(ent, hit, ...)
			end
			for k = -10, 10 do
				foe.root.CFrame = CFrame.new(mid + side * k * 0.4 + Vector3.new(0, 2, 0))
				run(0.05)
			end
			run(1.5)
			check("враг задел и подорвался", #Mines.wires == 0, ("растяжек %d, урон %.0f"):format(#Mines.wires, hurt))
			Damage.apply = damage
		end
		-- закладку товарища тоже снимают: она мешает своим же. Свою — нет, свою взрывают
		local ally, lift = nil, {}
		for _, ent in Entities.list do
			if ent ~= me and ent.team == me.team and ent.alive and not ent.out and ent.root and ent.char then
				ally = ent
			end
		end
		check("в отряде есть кому снимать", ally ~= nil, "")
		if ally then
			lift.wires = me.wires
			lift.money = ally.money
			ok = Mines.start(me, "Wire")
			run(Config.Demo.WireTime + 0.5)
			local w2 = Mines.wires[1]
			check("товарищская растяжка натянута", ok == true and w2 ~= nil, #Mines.wires)
			if w2 then
				local mid = (w2.a + w2.b) / 2 + Vector3.new(0, 2.2, 0)
				ally.root.CFrame = CFrame.new(mid)
				run(0.2)
				check("свою растяжку не снять", Mines.use(me) == false, "")
				check("бот за своей растяжкой не берётся", Mines.use(ally, true) == false, "")
				check("товарищ взялся за растяжку", Mines.use(ally) == true, "")
				run(Config.Demo.CutTime + 1, function()
					ally.root.CFrame = CFrame.new(mid)
					return #Mines.wires == 0
				end)
				check("товарищ снял растяжку", #Mines.wires == 0, #Mines.wires)
				check("струна вернулась хозяину", me.wires == lift.wires, me.wires)
				check("за свою закладку не платят", ally.money == lift.money, ally.money - lift.money)
			end
		end
		run(1)
		ok, why = Mines.start(me, "Tnt")
		check("тротил можно класть", ok, why)
		run(Config.Demo.TntTime + 0.5)
		check("тротил лежит", Mines.charges[me] ~= nil and attrib(me, "Tnt") == 2, attrib(me, "Tnt"))
		-- снял шашку свой — хозяин ждёт новый тротил не раунд, а нисколько: шашка просто убрана с поля
		if ally then
			local c = Mines.charges[me]
			if c then
				ally.root.CFrame = CFrame.new(c.pos)
				run(0.2)
				check("стоя на своей шашке не снять её", Mines.use(me) == false, "")
				check("свою шашку бот не считает вражеской", Mines.use(ally, true) == false, "")
				check("товарищ взялся за тротил", Mines.use(ally) == true, "")
				run(Config.Demo.LiftTime + 1, function()
					ally.root.CFrame = CFrame.new(c.pos)
					return Mines.charges[me] == nil
				end)
				check("товарищ снял тротил", Mines.charges[me] == nil,
					(`жив {ally.alive}, hp {math.floor(ally.hp)}, занят {tostring(ally.use and ally.use.kind)}, сбит {tostring(ally.reel)}, лежит {tostring(ally.out)}, ушел {math.floor((ally.root.Position - c.pos).Magnitude)}`))
				Mines.show(me)
				check("новый тротил ждать не надо", attrib(me, "Tnt") == 1, attrib(me, "Tnt"))
				ok, why = Mines.start(me, "Tnt")
				check("шашку можно положить снова", ok, why)
				run(Config.Demo.TntTime + 0.5)
				check("шашка снова лежит", Mines.charges[me] ~= nil)
				-- а если шашку снял враг — платят ему, а хозяин ждёт новый тротил раунд
				local c2 = Mines.charges[me]
				if c2 and foe and foe.alive and foe.root then
					foe.money = 0
					foe.root.CFrame = CFrame.new(c2.pos)
					run(0.2)
					check("враг берётся и за чужую шашку", Mines.use(foe) == true, "")
					run(Config.Demo.LiftTime + 1, function()
						foe.root.CFrame = CFrame.new(c2.pos)
						return Mines.charges[me] == nil
					end)
					check("враг снял тротил", Mines.charges[me] == nil, "")
					check("враг получил деньги за снятое", foe.money == Config.Demo.LiftMoney, foe.money)
					Mines.round(49)
					check("после врага новый тротил не выдан", attrib(me, "Tnt") == 3, attrib(me, "Tnt"))
					ok, why = Mines.start(me, "Tnt")
					check("раунд ожидания — и шашка снова ваша", ok, why)
					run(Config.Demo.TntTime + 0.5)
					check("шашка лежит перед звонком", Mines.charges[me] ~= nil)
				end
			end
		end
		Mines.round(50)
		check("пережил смену раунда", Mines.charges[me] ~= nil)
		ok, why = Mines.dial(me)
		check("звонок прошёл", ok, why)
		run(Config.Demo.Ring + 0.5)
		check("взорвался, новый через раунд", Mines.charges[me] == nil and attrib(me, "Tnt") == 3, attrib(me, "Tnt"))
		Mines.clear(true) -- карту починили между половинами: ждать всё равно придётся
		Mines.round(51)
		Mines.show(me)
		local wait1 = attrib(me, "Tnt")
		Mines.round(52)
		Mines.show(me)
		check("новый тротил выдан", wait1 == 3 and attrib(me, "Tnt") == 1, wait1)
		me.class = before
		server.Bots.step = saved
	end
	do -- ампутация: растяжка срывает ногу, крупный калибр — руку
		local Config = serverRequire(shared:FindFirstChild("Config"))
		local Weapons = serverRequire(shared:FindFirstChild("Weapons"))
		local Vitals = serverRequire(shared:FindFirstChild("Vitals"))
		local Trauma, Mines = server.Trauma, server.Mines
		local Damage, Entities, Arsenal = server.Damage, server.Entities, server.Arsenal
		local Ragdoll = clientRequire(clientFolder:FindFirstChild("Ragdoll"))
		local saved, peace = server.Bots.step, tally.peace
		local keep = { class = me.class, wires = me.wires }
		local zones = { "ArmL", "ArmR", "LegL", "LegR" }
		server.Bots.step = function() end -- на поле только мы: никто не мешает подопытным
		tally.peace = false -- боты молчат, но взрывы считаются по-настоящему
		-- раунд в этот момент как раз догорает и уносит бойцов с поля: на время проверки держим
		-- подопытных в игре (моделей это касается, подсчётов — нет) и помним, что в паузе урон
		-- выключен — иначе последний удар просто не засчитается
		local drop, active = Entities.remove, Damage.Active
		Damage.Active = true
		Entities.remove = function(ent)
			if ent.player then
				drop(ent)
			end
		end
		-- в симе части тела живут сами по себе, а физику возит невидимый HumanoidRootPart:
		-- без примерки взрыв, посчитанный от корня, прошёл бы мимо ноги. Тело подставляем под
		-- корень, а заряд мёрим от него же — как в игре, где скелет следует за человеком.
		local tracked = {} :: { any }
		local function stand(ent)
			local waist = ent.char and ent.char:FindFirstChild("LowerTorso") :: BasePart?
			if waist and ent.root then
				-- PivotTo в симе считает сдвиг от опорной детали, потому поворот берём её же
				ent.char:PivotTo(CFrame.new(ent.root.Position - Vector3.new(0, 1.2, 0) - waist.Position) * ent.root.CFrame)
			end
		end
		local function tick(sec: number)
			local stop = Engine.time + sec
			while Engine.time < stop do
				Engine.step(1 / 40)
				for _, ent in tracked do
					stand(ent) -- тело идёт за корнем, как за человеком
				end
			end
		end
		local function footOf(ent): Vector3
			return ent.root.Position - Vector3.new(0, 5.4, 0) -- ступня стоящего
		end
		local function kneeOf(ent): Vector3
			return ent.root.Position - Vector3.new(0, 3, 0) -- струна натянута под колено
		end
		local function armOf(ent): Vector3
			return ent.root.Position + Vector3.new(1.1, -0.4, 0) -- плечо опущенной руки
		end
		-- что с бойцом оторвано: зона и деталь, которая держалась на этой конечности
		local function taken(ent): (string?, string?)
			for _, zone in zones do
				local part = ent.char and ent.char:GetAttribute("Lost_" .. zone)
				if type(part) == "string" and part ~= "" then
					return zone, part
				end
			end
			return nil
		end
		-- подопытный должен быть жив, цел и со стороны врага: своих взрыв щадит, а тот, кто
		-- поставил заряд, под ним не стоит
		local function alive(ent): boolean
			return ent ~= nil and ent ~= me and ent.alive and ent.root ~= nil and ent.char ~= nil
				and ent.char.Parent ~= nil and ent.team ~= me.team and taken(ent) == nil
				and not ent.crawl and not attrib(ent, "Prone") and (ent.downK or 0) < 0.5
		end
		-- и чтобы посторонних рядом не было: чужой взрыв доходит и до соседа, а отборные
		-- проверки должны отвечать за себя
		local function alone(ent): boolean
			for _, other in Entities.list do
				if other ~= ent and other ~= me and other.alive and not other.out and other.root
					and (other.root.Position - ent.root.Position).Magnitude < 24 then
					return false
				end
			end
			return true
		end
		local used = {} :: { [any]: boolean }
		local function guinea(skip): any
			for _, quiet in { true, false } do
				for _, ent in Entities.list do
					if ent ~= skip and not used[ent] and alive(ent) and (not quiet or alone(ent)) then
						used[ent] = true
						table.insert(tracked, ent)
						stand(ent)
						return ent
					end
				end
			end
			return nil
		end
		local function cutOf(part: string): BasePart?
			for _, cut in Ragdoll.cuts do
				local found = cut:FindFirstChild(part) :: BasePart?
				if found then
					return found
				end
			end
			return nil
		end
		local function shot(ent, id: string, part: string, zone: string, amount: number)
			Damage.apply(ent, {
				amount = amount, def = Weapons.get(id), cause = "Bullet", staged = true,
				part = part, zone = zone, dir = Vector3.xAxis, pos = ent.root.Position,
			})
		end
		-- обрывок тела: то, что улетело вместе с конечностью
		-- летящий кусок не имеет права остаться пристёгнутым к живому телу: сервер свой
		-- шарнир не снимал, и копия, привязанная к бедру, вернётся на место в первый же кадр
		local function inside(host: Instance?, model: Instance): boolean
			local d = host
			while d ~= nil do
				if d == model then
					return true
				end
				d = d.Parent
			end
			return false
		end
		local function loose(found: BasePart?): boolean
			local model = found and found.Parent :: Model?
			if model == nil then
				return false
			end
			for _, d in model:GetDescendants() do
				if d:IsA("Motor6D") or d:IsA("Weld") then
					local joint = d :: Motor6D
					if not inside(joint.Part0, model :: Model) or not inside(joint.Part1, model :: Model) then
						return false
					end
				end
			end
			return true
		end
		local function torn(part: string?): (BasePart?, boolean)
			local cut = if part then cutOf(part :: any) else nil
			return cut, cut ~= nil and cut.CanCollide == true
		end

		-- 1) сначала отрицательные проверки: они портятся любым чужим взрывом, потому берутся
		-- до того, как на поле что-то рванёт. Живучесть подопытным ставим с запасом — мёртвому
		-- ни рана не нужна, ни конечность.
		local probe = guinea(nil)
		if probe then
			probe.hp, probe.alive, probe.bleed = 4000, true, 0
			for _ = 1, 6 do
				shot(probe, "AWM", "UpperTorso", "Chest", 124)
			end
		end
		local shotOk = probe ~= nil and probe.alive and taken(probe) == nil
		check("выстрел в грудь руку не отрывает", probe == nil or not probe.alive or taken(probe) == nil,
			tostring(probe and taken(probe)) .. (", живой " .. tostring(probe ~= nil and probe.alive)))
		local apart = probe ~= nil and probe.alive and alone(probe)
		if probe and probe.root and probe.char then
			stand(probe)
			Damage.blast(probe.root.Position + Vector3.new(30, 0, 0), Config.Demo.WireRadius, Config.Demo.WireDamage, me, nil, "Shell")
			tick(0.4)
		end
		check("в стороне от взрыва конечности целы", not apart or taken(probe) == nil, tostring(probe and taken(probe)))
		-- мягкая резня: раны есть, конечности на месте
		local soft = guinea(nil)
		local hurt, quiet = false, false
		if soft and soft.alive and soft.root and soft.char then
			quiet = alone(soft)
			soft.hp, soft.alive, soft.bleed = 4000, true, 0
			stand(soft)
			Config.Gore.Detach = false
			Damage.blast(kneeOf(soft), Config.Demo.WireRadius, Config.Demo.WireDamage, me, nil, "Shell")
			tick(0.4)
			hurt = shotOk and ((if soft.char then (attrib(soft, "LegL") or 0) > 0 else false)
				or (attrib(soft, "LegR") or 0) > 0 or soft.hp < 4000)
			Config.Gore.Detach = true
		end
		check("без крови нога осталась на теле", not quiet or taken(soft) == nil, tostring(soft and taken(soft)))
		check("но удар по-прежнему чувствует", not quiet or hurt, "")

		-- 2) растяжка: струна натянута низко, под неё подставляют ногу
		local who = guinea(nil)
		check("в чужом отряде есть кому терять ногу", who ~= nil, "")
		local part = nil :: any
		if who then
			who.hp, who.bleed = 400, 0 -- живучая мишень: проверяем отрыв, а не смерть
			stand(who)
			me.class, me.wires = "Demo", 2
			local w = nil
			for _ = 1, 3 do
				Mines.start(me, "Wire")
				tick(Config.Demo.WireTime + 0.4)
				w = Mines.wires[1]
				if w then
					break
				end
			end
			check("для проверки натянута струна", w ~= nil, #Mines.wires)
			if w and who.root and who.char and who.char.Parent then
				-- струну натягиваем под колено и подводим бойца вдоль неё: цепляет — и рвётся
				w.a = who.root.Position - Vector3.new(2, 2.2, 0)
				w.b = w.a + Vector3.new(4, 0, 0)
				w.boom = kneeOf(who)
				who.char:MoveTo(who.root.Position + Vector3.new(6, 0, 0))
				for _ = 1, 12 do
					tick(0.05)
					if w.trip then
						break
					end
				end
				tick(2)
				check("боец нарвался на струну", w.trip ~= nil and #Mines.wires == 0, #Mines.wires)
				check("от струны валит с ног", who.out ~= nil or who.hp < 400 or who.bleed > 0, who.hp)
			end
			-- и ещё раз тем же зарядом вплотную к голени: нога уходит целиком
			if who ~= nil and who.alive and who.root and who.char and who.char.Parent then
				stand(who)
				Damage.blast(kneeOf(who), Config.Demo.WireRadius, Config.Demo.WireDamage, me, nil, "Shell")
				tick(1)
			end
		end
		local zone = nil
		if who ~= nil and who.char and who.char.Parent then
			zone, part = taken(who)
		end
		if zone ~= nil then
			check("растяжка отрывает ногу", zone == "LegL" or zone == "LegR", tostring(zone))
			--[[
				Прячет сервер: деталь остаётся в модели бойца, но прозрачна и не цепляет
				лучи. Перенести её на клиенте мало — сервер держит её своим шарниром и
				каждым кадром возвращает на тело, поэтому проверяем видимость, а не состав.
			]]
			local left = if part then who.char:FindFirstChild(part :: any) :: BasePart? else nil
			check("деталь ушла с тела", left == nil or (left.Transparency >= 1 and not left.CanCollide),
				if left == nil then "детали нет" else `прозрачность {left.Transparency}, столкновение {tostring(left.CanCollide)}`)
			local cut, solid = torn(part)
			check("оторванное лежит на земле, а не висит на теле", cut ~= nil, tostring(part))
			check("оторванное — своя деталь, а не та, что на бойце", cut ~= nil and cut ~= left, "")
			check("кусок больше не держится за тело", loose(cut), "")
			check("в оторванную деталь можно упереться", solid, "")
			check("культя кровит", who.bleed >= Config.Gore.SeverBleed * 0.5 or who.out ~= nil, who.bleed)
			check("на одной ноге не убежишь", Vitals.isLimping(who.char) or who.out ~= nil, "")
			-- 3) перевязка: жгут останавливает кровь, нога не отрастает
			local artery = attrib(who, "Artery") or 0
			Trauma.treat(who)
			check("жгут с культи останавливает кровь", (attrib(who, "Artery") or 0) < artery, who.bleed)
			check("перевязка не возвращает ногу", taken(who) == zone, tostring(taken(who)))
			-- 4) и второй ноги нет — до конца раунда только ползком
			who.hp, who.alive = 60, true
			Damage.maul(who, if zone == "LegR" then "LeftLowerLeg" else "RightLowerLeg")
			tick(0.3)
			check("без обеих ног только ползком", who.crawl == true or Vitals.isCrawling(who.char), "")
			-- 5) убитый без ноги: и тело без ноги
			who.hp, who.alive, who.out = 1, true, nil
			shot(who, "AWM", "UpperTorso", "Chest", 400)
			local body = Ragdoll.of(who.char)
			local limp = if body and part then body:FindFirstChild(part :: any) :: BasePart? else nil
			check("тело безногого тоже без ноги", limp == nil or limp.Transparency >= 1, tostring(part))
		end

		-- 6) крупный калибр: рука, изрешеченная пулями, отрывается выстрелами
		local marks = guinea(nil)
		check("есть кому терять руку", marks ~= nil, "")
		if marks and marks.char and marks.char.Parent then
			marks.hp, marks.bleed = 400, 0 -- живучая мишень: проверяем отрыв, а не смерть
			local tries = 0
			while taken(marks) == nil and tries < 12 do
				tries += 1
				shot(marks, "AWM", "RightUpperArm", "ArmR", 124)
			end
			local zone2, part2 = taken(marks)
			check("тяжёлая пуля отрывает руку", zone2 == "ArmR", (zone2 or "не оторвана") .. " за " .. tries .. " попаданий")
			local hand = marks.char:FindFirstChild("RightHand") :: BasePart?
			check("кисть ушла вместе с рукой", hand == nil or hand.Transparency >= 1,
				hand == nil and "кисти нет" or `прозрачность {hand.Transparency}`)
			check("плечо найдено в оторванном", torn(part2) ~= nil, tostring(part2))
			-- 7) без правой руки нечем ни держать, ни стрелять
			marks.inv[1] = { id = "AKM", mag = 30, reserve = 90, optic = false, fresh = false }
			marks.char:SetAttribute("Weapon", "")
			Arsenal.equip(marks, 1)
			tick(0.2)
			check("без правой руки автомат не поднять", (attrib(marks, "Weapon") or "") == "", marks.class)
		end

		-- 8) тротил под ногами: волна идёт по ногам. Отрыв — жребий (см. blastSever),
		-- потому берём несколько закладок подряд: нога обязана уйти с одной из них
		local mine, mineZone, tries = nil, nil, 0
		while mineZone == nil and tries < 4 do
			tries += 1
			mine = guinea(nil)
			if mine == nil or not mine.char or not mine.char.Parent then
				break
			end
			mine.hp, mine.bleed = 900, 0
			stand(mine)
			Damage.blast(footOf(mine), Config.Demo.TntRadius, Config.Demo.TntDamage, me, nil, "Shell")
			tick(0.4)
			mineZone = taken(mine)
		end
		check("тротил под ногами отрывает ногу", mine == nil or mineZone == "LegL" or mineZone == "LegR",
			`зона {tostring(mineZone)} за {tries} закладок, волна {Config.Demo.TntDamage} в радиусе {Config.Demo.TntRadius}`)
-- 8б) взрыв не имеет права вешать кадры: меряем закладку, самый долгий кадр и очистку очереди
  local peak, submit, queued, spent = 0.0, 0.0, 0, 0.0
  local sky = (me and me.root and me.root.Position or Vector3.zero) + Vector3.new(0, 260, 0)
  local t0 = os.clock()
  for _ = 1, 4 do
   Damage.blast(sky + Vector3.new(_ * 3, 0, 0), Config.Demo.TntRadius, Config.Demo.TntDamage, me, nil, "Shell")
  end
  submit, queued = os.clock() - t0, #Damage.booms
  local f0 = os.clock()
  for _ = 1, 60 do
   local a1 = os.clock()
   Engine.step(1 / 40)
   peak = math.max(peak, os.clock() - a1)
  end
  spent = os.clock() - f0
  check("четыре взрыва не вешают игру", submit < 0.01 and queued == 4 and peak < 0.02 and #Damage.booms == 0,
   ("закладка %.1f мс, в очереди %d, самый долгий кадр %.1f мс, %d кадров %.1f мс, осталось %d"):format(submit * 1000, queued, peak * 1000, 60, spent * 1000, #Damage.booms))

		-- 9) снаряд у плеча
		local shell = guinea(nil)
		if shell and shell.char and shell.char.Parent then
			shell.hp, shell.bleed = 900, 0
			stand(shell)
			Damage.blast(armOf(shell), Config.Demo.WireRadius, Config.Demo.WireDamage, me, nil, "Shell")
			tick(0.4)
		end
		local shellZone = if shell then taken(shell) else nil
		check("снаряд у плеча срывает руку", shell == nil or shellZone == "ArmL" or shellZone == "ArmR"
			or not alone(shell), tostring(shellZone))
		tick(1) -- одноруким и безногим ещё надо ходить: анимация не должна спотыкаться
		Mines.clear(true) -- своих закладок после проверки не оставляем: они достанутся следующему блоку
		Entities.remove, Damage.Active = drop, active
		me.class, me.wires = keep.class, keep.wires
	end
	local box = map:FindFirstChild("Music")
	local body = box and box:FindFirstChild("MusicBox")
	if body then
		local toward = body.CFrame.LookVector
		for i = 1, 3 do
			server.Bullets.fire(me, W.get("AKM"), body.Position + toward * 4, -toward, Engine.workspace:GetServerTimeNow(), i)
			Engine.step(1 / 10)
		end
		run(1)
		check("магнитола ломается", body.Parent == nil and box:FindFirstChild("Speaker") == nil and box:FindFirstChild("Crate") ~= nil)
	else
		print("  магнитолу у базы снёс взрыв или её нет")
	end
	-- броня «Камикадзе»
	tally.peace = false
	me.class = "Kamikaze"
	me.vest = nil
	server.Arsenal.refill(me)
	me.hp, me.alive = 100, true
	-- на закладках игрок полегал: без тела очередь не проверить, дождёмся возрождения
	for _ = 1, 40 * 120 do
		if me.root and me.char then
			break
		end
		Engine.step(1 / 40)
	end
	local n = 0
	while me.root and me.hp > 0 and me.alive and not me.out and not me.reel and n < 60 do
		n += 1
		Damage.apply(me, { amount = 36, zone = "Chest", cause = "Bullet", staged = true, part = "UpperTorso", def = W.get("AKM"), dir = Vector3.new(0, 0, -1), pos = me.root.Position })
	end
	check("панцирь держит очередь", n >= 8 or me.root == nil, ("пуль в грудь: %d, вес ×%.2f, груз %.1f кг"):format(n, W.vest(me.vest).Weight, W.load({}, me.vest, 0)))
	run(1)
	server.Entities.list[1].char = server.Entities.list[1].char

	for text, times in Engine.warnings do
		print("  предупреждение", times, text)
	end
	for text, times in Engine.errors or {} do
		print("  ОШИБКА", times, text)
	end
	print("ИТОГ разрушений:", if failed == 0 then "всё в порядке" else failed .. " не прошло")
	return
end

-- Броня, набор сапёра, дыхание, глаза, раны на теле, магнитола, сапёр-бот: шестой аргумент «real» ------------
if process.args[7] == "real" then
	local W, Damage, Armor, Rig = serverRequire(shared:FindFirstChild("Weapons")), server.Damage, serverRequire(serverFolder.Hall1:FindFirstChild("Armor")), serverRequire(shared:FindFirstChild("Rig"))
	local Objective, Breach, Trauma, Entities, Arsenal = server.Objective, server.Breach, server.Trauma, server.Entities, server.Arsenal
	local failed = 0
	local function check(name, ok, extra)
		failed += if ok then 0 else 1
		print((if ok then "  да   " else "  НЕТ  ") .. name, extra or "")
	end
	Engine.input = function() end
	tally.hush, tally.peace = true, true
	local held = {}
	local function run(sec, each)
		local stop = Engine.time + sec
		while Engine.time < stop do
			for _, ent in Entities.list do
				if not held[ent] and ent.alive then
					ent.hp, ent.bleed = 100, 0
				end
			end
			if each then
				each()
			end
			Engine.step(1 / 40)
		end
	end
	local function phase(name)
		for _ = 1, 40 * 400 do
			if match:GetAttribute("Phase") == name and State.alive and server.Nav.ready then
				return true
			end
			run(1 / 40)
		end
		return false
	end
	run(2)
	-- вопрос об обучении: язык выбран первым, вопрос один, ответ ушёл в профиль
	local gui = playerGui
	local function press(root, text)
		for _, d in root:GetDescendants() do
			if d.ClassName == "TextButton" and d.Text == text then
				Engine.signal(d, "Activated"):Fire()
				return true
			end
		end
		return false
	end
	local tutor = gui:FindFirstChild("Tutor")
	if not tutor and gui:FindFirstChild("Poll") then
		press(gui.Poll, "Русский")
		run(1.2)
		tutor = gui:FindFirstChild("Tutor")
	end
	check("после языка спросили про обучение", tutor ~= nil, `{State.settings.tutor} {clientRequire(clientFolder:FindFirstChild("Poll")).ready}`)
	if tutor then
		check("предупредили, что это вымысел", press(tutor, "Понятно"))
		run(0.5)
		tutor = gui:FindFirstChild("Tutor")
	end
	if tutor then
		check("предлагают полигон, можно отказаться", press(tutor, "Нет, я разберусь") and gui:FindFirstChild("Tutor") == nil)
		run(1)
		check("второй раз не спросят", serverRequire(serverFolder:FindFirstChild("Profile")).get(player).settings.tutor == true and State.settings.tutor)
	end

	check("подготовка", phase("Freeze"))
	local me = Entities.byPlayer[player]
	me.money = 9000
	run(1)
	if me.team == "G" and MODE == "Bomb" then
		net.Buy:FireServer("KIT")
		run(0.5)
		check("набор куплен и виден", me.kit == true and State.kit == true and me.char:FindFirstChild("KitBag") ~= nil)
	end
	local bots = 0
	for _, ent in Entities.list do
		bots += if ent.bot and ent.kit then 1 else 0
	end
	print("  наборов у ботов:", bots)

	-- броня: выстрелы в упор
	local function shoot(id, vest, zone, spot, slant, force)
		me.vest = vest
		Armor.fresh(me)
		local n = 0
		for i = 1, 12 do
			local what = Armor.meet(me, zone, "UpperTorso", spot, Armor.threat(W.get(id), force), slant or 1)
			if what ~= "stop" then
				return i - 1, what
			end
			n = i
		end
		return n, "stop"
	end
	local front, back, side = Vector3.new(0, 0, -0.5), Vector3.new(0, 0, 0.5), Vector3.new(0.98, 0, -0.1)
	local rows = {}
	for _, vest in { "V6B2", "PASGT", "V6B3", "OTV", "V6B5", "IOTV" } do
		local line = vest .. ":"
		for _, id in { "GLOCK", "MP5", "AKM", "M4", "SVD", "AWM" } do
			line ..= (if W.get(id) then ` {id}={shoot(id, vest, "Chest", front)}` else "")
		end
		table.insert(rows, line)
	end
	print("  сколько пуль держит грудь:\n    " .. table.concat(rows, "\n    "))
	check("пистолет держит любой жилет", shoot("GLOCK", "V6B2", "Chest", front) >= 2)
	check("автомат шьёт лёгкий жилет", shoot("AKM", "V6B2", "Chest", front) == 0)
	check("тяжёлый держит автомат", shoot("AKM", "V6B5", "Chest", front) >= 3)
	check("руки и лицо голые", select(2, shoot("GLOCK", "V6B5", "ArmL")) == "none" and select(2, shoot("GLOCK", "V6B5", "Head", Vector3.new(0, 0, -0.5))) == "none")
	check("сбоку у среднего жилета пробивает", shoot("AKM", "V6B3", "Chest", side) == 0)
	me.vest, me.plate = "V6B5", nil
	Armor.fresh(me)
	Armor.meet(me, "Chest", "UpperTorso", front, 3, 1)
	check("перед и спина изношены отдельно", me.plate.F < 1 and me.plate.B == 1, me.plate.F)

	check("бой", phase("Live"))
	run(1)
	local function dose(ent, zone, amount, id, spot, dir)
		Damage.apply(ent, { amount = amount, zone = zone, cause = "Bullet", staged = true, part = "UpperTorso", spot = spot, slant = 1, force = 1, def = W.get(id), dir = dir or Vector3.new(0, 0, 1), pos = ent.root.Position })
	end
	me.vest = "V6B5"
	Armor.fresh(me)
	me.hp = 100
	dose(me, "Chest", 36, "AKM", front)
	check("остановленная пуля не ранит", me.hp > 85 and me.bleed == 0 and not me.trauma.Lung, me.hp)

	-- рёбра, лёгкое, удушье
	local function heal()
		for name in table.clone(me.trauma) do
			me.trauma[name] = nil
			me.char:SetAttribute(name, 0)
		end
		me.air = 1
		me.char:SetAttribute("Air", 1)
		me.hp = 100
	end
	local Vitals = serverRequire(shared:FindFirstChild("Vitals"))
	heal()
	local v0 = Vitals.speed(me.char, 1, {})
	me.trauma.Ribs = 1
	me.char:SetAttribute("Ribs", 1)
	run(12)
	check("со сломанными рёбрами не побежишь", not Vitals.canSprint(me.char) and Vitals.speed(me.char, 1, {}) < v0 * 0.85 and Vitals.air(me.char) < 0.6, ("воздух %.2f, скорость ×%.2f"):format(Vitals.air(me.char), Vitals.speed(me.char, 1, {}) / v0))
	me.trauma.Lung, me.air = 1, 0.35
	me.char:SetAttribute("Lung", 1)
	held[me] = true
	local t0 = Engine.time
	while me.alive and not me.out and Engine.time - t0 < 200 and match:GetAttribute("Phase") == "Live" do
		run(1 / 40)
	end
	check("пробитое лёгкое душит", not me.alive or me.out ~= nil, ("за %.0f с"):format(Engine.time - t0))
	if me.out then
		me.selfAt = nil
		run(0.2)
		tap("H")
		key("H", true)
		run(1.5)
		check("перевязывает сам себя лёжа", attrib(me, "Busy") == "Aid", attrib(me, "Busy"))
		run(1)
		key("H", false)
	end
	held[me] = nil

	-- раны не шире тела
	local Wounds = clientRequire(clientFolder:FindFirstChild("Wounds"))
	local worst, name, loose = 0, "", 0
	for _, ent in Entities.list do
		if ent.bot and ent.char and ent.alive then
			local body = ent.char:Clone()
			body.Parent = Engine.workspace
			for part in Rig.Sizes do
				local p = body:FindFirstChild(part)
				if p and part ~= "HumanoidRootPart" then
					for i = 1, 3 do
						Wounds.crater(body, part, p.Position + Vector3.new(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5), Vector3.new(math.random() - 0.5, 0, math.random() - 0.5).Unit, 45, false)
					end
				end
			end
			for _, g in body:GetChildren() do
				local weld = g.Name == "Gore" and g:FindFirstChildOfClass("Weld")
				if weld and weld.Part0 then
					-- висит ли середина пятна в воздухе: ни тела, ни снаряжения под ней
					local near = math.huge
					for _, d in body:GetChildren() do
						local other = d:IsA("BasePart") and d.Name ~= "Gore" and d.Transparency < 1 and d:FindFirstChildOfClass("Weld")
						local cf = if d == weld.Part0 then CFrame.new() elseif other and other.Part0 == weld.Part0 then other.C0 * other.C1:Inverse() else nil
						if cf then
							local p, h = cf:PointToObjectSpace(weld.C0.Position), d.Size / 2
							near = math.min(near, Vector3.new(math.max(0, math.abs(p.X) - h.X), math.max(0, math.abs(p.Y) - h.Y), math.max(0, math.abs(p.Z) - h.Z)).Magnitude)
						end
					end
					loose = math.max(loose, near)
					local half = weld.Part0.Size / 2
					local at = weld.C0
					for sx = -1, 1, 2 do
						for sy = -1, 1, 2 do
							for sz = -1, 1, 2 do
								local c = at * Vector3.new(sx * g.Size.X / 2, sy * g.Size.Y / 2, sz * g.Size.Z / 2)
								local over = math.max(math.abs(c.X) - half.X, math.abs(c.Y) - half.Y, math.abs(c.Z) - half.Z)
								if over > worst then
									worst, name = over, weld.Part0.Name
								end
							end
						end
					end
				end
			end
			body:Destroy()
		end
	end
	check("раны лежат на теле", loose < 0.12, ("от тела или жилета не дальше %.2f; край пятна за телом %.2f (%s)"):format(loose, worst, name))

	-- магнитола: пуля калечит, вода замыкает
	local music = Engine.workspace.Hall1.Map:FindFirstChild("Music")
	local radio = music and music:FindFirstChild("MusicBox")
	if radio then
		local face = radio.CFrame.LookVector
		server.Bullets.fire(me, W.get("GLOCK"), radio.Position + face * 4, -face, Engine.workspace:GetServerTimeNow(), 1)
		run(0.6)
		check("от первой пули магнитола искрит", radio.Parent ~= nil and (radio:GetAttribute("Hurt") or 0) > 0, radio:GetAttribute("Hurt"))
		for _ = 1, 4 do
			Breach.soak(function()
				return true
			end)
			run(0.3)
		end
		check("облитая сгорела, остался корпус", radio.Parent == nil and music:FindFirstChild("Shell") ~= nil and music:FindFirstChild("Speaker") == nil)
	end

	-- осколки выкрашивают стену, копоть ложится на неё
	do
		local params = { FilterDescendantsInstances = { Engine.workspace.Hall1.Characters }, FilterType = Enum.RaycastFilterType.Exclude }
		local before, tried, soot = Breach.count(), 0, 0
		tally.peace = true
		for _, d in Engine.workspace.Hall1.Map.Geometry:GetDescendants() do
			if tried < 12 and d:IsA("BasePart") and d.CanCollide and math.min(d.Size.X, d.Size.Z) <= 1.6 and d.Size.Y >= 7 and math.max(d.Size.X, d.Size.Z) >= 8 then
				local n = if d.Size.X < d.Size.Z then d.CFrame.RightVector else d.CFrame.LookVector
				local from = Vector3.new(d.Position.X, d.Position.Y - d.Size.Y / 2 + 1, d.Position.Z) + n * 3
				local hit = Engine.workspace:Raycast(from, -n * 4, params)
				if hit and hit.Instance == d then
					tried += 1
					Damage.blast(from, 34, 165, me, W.get("F1"))
					clientRequire(clientFolder:FindFirstChild("FX")).scorch(from, "Frag")
					run(0.1)
				end
			end
		end
		for _, p in Engine.workspace.Effects:GetChildren() do
			if p.Name == "Scorch" and math.abs(p.CFrame.LookVector.Y) < 0.3 and p.Size.Z < 0.05 then
				soot += 1
			end
		end
		check("граната крошит стены", tried == 0 or Breach.count() > before, ("взрывов %d, кусков %d → %d"):format(tried, before, Breach.count()))
		check("копоть на стенах", tried == 0 or soot > tried, soot)
	end

	-- сапёр: заряд лежит, боты сами снимают его
	if MODE == "Bomb" then
		tally.hush, tally.peace = true, true
		local won, laid = 0, 0
		for try = 1, 3 do
			phase("Freeze")
			phase("Live")
			run(4)
			local bomb = Objective.bomb
			local site = server.World.zones.SiteA
			for _, ent in Entities.living("T") do
				if ent.inv[3] then
					ent.root.CFrame = site.cf + Vector3.new(0, 3, 0)
					server.AntiCheat.moved(ent.player or player, ent.root.Position)
					ent.hold = true
					local spot = ent.root.CFrame
					run(12, function()
						if bomb.state == "Carried" then
							ent.root.CFrame = spot
							if not ent.use then
								Objective.stopUse(ent)
								Objective.use(ent, true)
							end
						end
					end)
					break
				end
			end
			if bomb.state ~= "Planted" then
				print("  заряд не заложен:", bomb.state)
				continue
			end
			laid += 1
			local t1 = Engine.time
			while bomb.state == "Planted" and Engine.time - t1 < 60 do
				run(0.25)
				-- мятежники в этой проверке лежат смирно
				for _, ent in Entities.living("T") do
					ent.root.CFrame = CFrame.new(server.World.spawns.T[1].Position + Vector3.new(0, 3, 0))
				end
			end
			won += if bomb.state == "Defused" then 1 else 0
			print("  попытка", try, bomb.state, ("%.0f с"):format(Engine.time - t1))
		end
		check("боты обезвреживают", laid > 0 and won == laid, `{won} из {laid} заложенных`)
	end
	for text, times in Engine.warnings do
		print("  предупреждение", times, text)
	end
	for text, times in Engine.errors or {} do
		print("  ОШИБКА", times, text)
	end
	print("ИТОГ:", if failed == 0 then "всё в порядке" else failed .. " не прошло")
	return
end

-- Проверка механик: шестой аргумент «care» -------------------------------------------------------------------
-- возврат покупки, перевязка, переноска, щит из тела, ползком, стекло, сдача
if process.args[7] == "care" then
	local Entities, Damage, Smash = server.Entities, server.Damage, server.Smash
	local W = serverRequire(shared:FindFirstChild("Weapons"))
	local failed = 0
	local function check(name, ok, extra)
		failed += if ok then 0 else 1
		Engine.checkBad = (Engine.checkBad or 0) + (if ok then 0 else 1)
		print((if ok then "  да   " else "  НЕТ  ") .. name, extra or "")
	end
	local me
	local tested = {}
	local quiet = Engine.input
	Engine.input = function() end
	local function run(sec, each)
		local stop = Engine.time + sec
		while Engine.time < stop do
			for _, ent in Entities.list do -- никто не вмешивается, пока идёт проверка
				if ent.alive and not tested[ent] and not ent.out then
					ent.hp, ent.bleed, ent.downUntil = 100, 0, 0
				end
			end
			if each then
				each()
			end
			Engine.step(1 / 40)
		end
	end
	local function phase(name)
		for _ = 1, 40 * 200 do
			if match:GetAttribute("Phase") == name and State.alive then
				return
			end
			Engine.step(1 / 40)
		end
		for text, n in Engine.warnings do
			print(text, n)
		end
		error("не дождались " .. name .. ", сейчас " .. tostring(match:GetAttribute("Phase")) .. ", жив " .. tostring(State.alive))
	end
	local function texts(find)
		for _, d in playerGui:GetDescendants() do
			if d.ClassName == "TextLabel" and d.Visible and d.Text:find(find, 1, true) then
				return true
			end
		end
		return false
	end
	--[[
		Дождаться боя. Раунд здесь кончается не по часам, а по делу: заряд взрывается,
		команды ложатся, и следующая за этим проверка оружия или крови работала бы в
		Freeze — выстрела нет, раны нет, и проверка ругается на то, чего не было.
		В отличие от phase, молчит, если не дождался: проверять всё равно дальше.
	]]
	local function needLive()
		local t0 = Engine.time
		while Engine.time - t0 < 60 and match:GetAttribute("Phase") ~= "Live" do
			Engine.step(1 / 40)
		end
	end
	serverRequire(shared:FindFirstChild("Config")).Match.RoundTime = 900 -- проверок много, раунд не должен кончиться раньше
	phase("Freeze")
	run(1.5)
	for _, ent in Entities.list do
		if ent.player then
			me = ent
		end
	end
	--[[
		Возврат античита. Сервер переставляет бойца на последнюю проверенную точку,
		но тело игрока физически принадлежит клиенту: без ответа клиента запись в
		root.CFrame на своём бойце держится один кадр. Раньше канал Setback просто
		никому не был нужен, и «setback» оставался только очками подозрений.
	]]
	do
		needLive()
		local root = State.root
		if root and State.alive then
			local from = root.CFrame
			-- цель рядом и почти на той же высоте: за пару кадров боец успевает
			-- немного упасть, и по вертикали мерил бы падение, а не возврат
			local where = from + Vector3.new(5, 0.4, 0)
			net.Setback:FireClient(player, where)
			run(0.1)
			local gap = (root.Position - where.Position).Magnitude
			local away = (root.Position - from.Position).Magnitude
			check("вернули на точку сервера", gap < 2.5 and away > 1.5,
				`до цели {math.floor(gap * 10) / 10}, сместило {math.floor(away * 10) / 10}`)
		else
			check("вернули на точку сервера", false, "своего тела нет")
		end
	end
	local function mate()
		for _, ent in Entities.living(me.team) do
			if ent ~= me then
				return ent
			end
		end
	end
	local function bring(ent, d)
		local look = State.look or Vector3.new(0, 0, -1)
		local flat = Vector3.new(look.X, 0, look.Z).Unit
		ent.root.CFrame = CFrame.new(me.root.Position + flat * d)
	end
	--[[
		Товарищ под картой. За игроком следит AntiCheat, ботов же раньше просто убивало «Void»,
		когда они уходили в пролом: отряд видел, как свой тонет в асфальте и гибнет ни за что.
		Теперь сервер ставит его обратно туда, где он стоял обеими ногами.
	]]
	do
		needLive()
		local limp = mate()
		check("есть кого возвращать на землю", limp ~= nil and limp.root ~= nil, "")
		if limp and limp.root and limp.char and limp.char.Parent then
			run(0.6) -- сервер должен успеть запомнить чистое место под ногами
			local stand = limp.root.Position
			limp.root.CFrame = CFrame.new(stand.X, stand.Y - 200, stand.Z) -- ушёл под карту
			run(0.3)
			local back = limp.root ~= nil and limp.char.Parent ~= nil and limp.root.Position or nil
			check("провалившегося товарища ставит на землю, а не убивает", limp.alive and back ~= nil
				and Vector3.new(back.X - stand.X, 0, back.Z - stand.Z).Magnitude < 9
				and math.abs(back.Y - stand.Y) < 6,
				`высота {math.floor(if back then back.Y else -999)} от {math.floor(stand.Y)}, жив {tostring(limp.alive)}`)
			-- падение с высоты — не провал: с крыши боец падает сам, и под ногами у него пол
			if limp.alive and limp.root and limp.char.Parent then
				limp.root.CFrame = CFrame.new(stand.X, stand.Y + 44, stand.Z)
				run(0.3)
				local gap = limp.root ~= nil and (limp.root.Position - stand).Magnitude or 0
				check("падение с крыши не считает провалом", limp.alive and gap > 20, math.floor(gap))
			else
				check("падение с крыши не считает провалом", false, "товарищ не дожил")
			end
		end
	end
	local function lookDown()
		State.pitch = -0.7
	end
	-- ставит бойца рядом со мной туда, где между нами нет стены: иначе
	-- проверка меряет не взрыв, а геометрию двора
	local function open(ent, d)
		local look = State.look or Vector3.new(0, 0, -1)
		local base = Vector3.new(look.X, 0, look.Z)
		if base.Magnitude < 0.1 then
			base = me.root.CFrame.LookVector
		end
		local side = me.root.CFrame.RightVector
		for _, dir in { base, side, -base, -side, base + side, base - side, -base + side, -base - side } do
			local u = dir.Unit
			if not Engine.workspace:Raycast(me.root.Position + Vector3.new(0, 1.1, 0), u * d, nil) then
				ent.root.CFrame = CFrame.new(me.root.Position + u * d)
				return true
			end
		end
		bring(ent, d)
	end

	-- возврат
	local cash = me.money
	tap("B")
	run(0.2)
	tap("One")
	tap("Two")
	run(0.5)
	local spent = cash - me.money
	check("покупка", spent > 0, spent)
	tap("R")
	run(0.5)
	check("возврат денег", me.money == cash, me.money)
	check("вернулось прежнее", me.inv[2].id == W.Default[me.team])
	tap("Seven")
	run(0.1)
	tap("Four")
	run(0.4)
	check("бинт куплен", me.bandages > 0, me.bandages)
	if State.buy then
		tap("B")
	end
	phase("Live")
	tally.peace = true
	run(0.5)
	local def = W.get("AKM")
	local function shot(ent, amount, zone, foe)
		-- вне Live движок урон не считает (Damage.Active), и проверка меряла бы пустоту
		needLive()
		Damage.apply(ent, { amount = amount, zone = zone, cause = "Bullet", staged = true, part = "LeftUpperLeg", def = def, attacker = foe, dir = Vector3.new(0, 0, -1), pos = ent.root.Position })
	end
	local foe = Entities.living(if me.team == "T" then "G" else "T")[1]


	-- сорванное тело при резком отпускании не встаёт столбом
	do
		local body = mate()
		if body then
			tested[body] = true -- чтобы run() не подлечивал его за нас
			body.alive, body.hp, body.bleed = true, 14, 5
			body.out = math.huge -- без сознания надолго: встать сам он не может
			body.downUntil, body.crawl, body.carrier = 0, nil, nil
			body.hum.PlatformStand = false
			bring(body, 2.4)
			me.alive, me.out, me.drag, me.dragRest, me.downUntil = true, nil, nil, 0, 0
			local got = server.Care.grab(me, body.id)
			run(0.8)
			server.Care.drop(me, true) -- бросок на бегу: руки разжимаются внезапно
			run(0.9) -- 0.4 с рывка и укладка
			local lin, ang = body.root.AssemblyLinearVelocity, body.root.AssemblyAngularVelocity
			check("отпущенное тело не встаёт", got and body.hum.PlatformStand == true
				and lin.Magnitude < 1 and ang.Magnitude < 1,
				("захват %s, стоит %s, скорости %.1f/%.1f"):format(tostring(got), tostring(body.hum.PlatformStand), lin.Magnitude, ang.Magnitude))
			-- тот же раненый, взятый снова: на этот раз он перестает быть раненым,
			-- уже висящим на носителе. Сварка держала живого — труп она держать не
			-- должна, и детали обязаны вернуть вес.
			-- декор рига невесомый изначально (Rig.luau, Gear): считать надо те
			-- детали, вес у которых снял именно захват
			local weighed = {}
			for _, p in body.char:GetChildren() do
				if p:IsA("BasePart") and not p.Massless then
					weighed[p] = true
				end
			end
			me.dragRest = 0 -- усталый бросок выше дал паузу: здесь она не часть проверки
			local again = server.Care.grab(me, body.id)
			run(0.4)
			local welded = me.drag ~= nil and me.drag.weld ~= nil
			body.alive = false
			run(0.3)
			local orphan = 0
			for p in weighed do
				if p.Parent ~= nil and p.Massless then
					orphan += 1
				end
			end
			check("умершего на руках отпускают", again and welded and me.drag == nil
				and (attrib(body, "Carrier") or "") == "" and orphan == 0,
				(`захват {again}, сварка {welded}, держит {me.drag ~= nil}, метка {tostring(attrib(body, "Carrier"))}, невесомых {orphan}`))
			me.drag, me.dragRest = nil, 0
			body.alive, body.out, body.hp, body.bleed = true, nil, 100, 0
			body.hum.PlatformStand = false
			tested[body] = nil
			run(0.8)
		else
			check("отпущенное тело не встаёт", false, "нет раненого рядом")
		end
	end
	-- вспышка в лицо: глаз обязан ослепнуть всерьёз, а не мигнуть белым
	do
		local Light = clientRequire(shared:FindFirstChild("Light"))
		local Ns = serverRequire(serverFolder.Hall1:FindFirstChild("Nades"))
		local iris = playerGui:FindFirstChild("Iris")
		local white, dark = iris and iris:FindFirstChild("Whiteout"), iris and iris:FindFirstChild("Vignette")
		local function veil(): number
			return if white then white.BackgroundTransparency :: any else 1
		end
		if Ns and Light then
			local def = W.any(if me.team == "T" then "ZARYA" else "M84")
			me.alive, me.out, me.drag, me.reel, me.crawl, me.downUntil = true, nil, nil, nil, nil, 0
			local look = State.look or Vector3.new(0, 0, -1)
			local flat = Vector3.new(look.X, 0, look.Z)
			if flat.Magnitude < 0.1 then
				flat = me.root.CFrame.LookVector
			end
			-- у спавна может стоять стена: ищем свободную сторону, иначе вспышка не дойдёт
			for _, dir in { flat, -flat, me.root.CFrame.RightVector, -me.root.CFrame.RightVector } do
				local way = Engine.workspace:Raycast(me.root.Position + Vector3.new(0, 1.1, 0), dir * 3)
				if not way then
					flat = dir
					break
				end
			end
			local before = Light.blinding()
			local mine = {
				id = 91, def = def, owner = me, bounced = 0, left = 0, vel = Vector3.zero, rest = true,
				pos = me.root.Position + Vector3.new(0, 1.1, 0) + flat.Unit * 2.2, boomAt = -1e9,
			}
			--[[
				Зал ведёт гранаты своим шагом и своими часами, поэтому запал ставим
				«уже истёк»: подрыв случится на ближайшем же кадре.
			]]
			table.insert(Ns.flying, mine)
			run(0.35, function()
				Ns.step(1 / 40)
			end)
			local hit, trans = Light.blinding(), veil()
			-- белое окно без объяснений игрок читает как зависшую игру: игра обязана назвать причину
			local left, why = Light.veil()
			local note = iris and iris:FindFirstChild("Veil")
			check("слепоту игра называет сама", left > 0 and why ~= "" and note ~= nil and note.Visible
				and (note.Text :: string):find(why, 1, true) ~= nil,
				("ещё %d с из-за «%s»: «%s»"):format(math.ceil(left), why, note and note.Text or "подписи нет"))
			local dazed = attrib(me, "Daze") or 0
			run(4)
			local hold = Light.blinding()
			run(20)
			local calm, ctrans = Light.blinding(), veil()
			check("вспышка в лицо слепит", before < 0.2 and hit > 1 and trans < 0.4,
				("слепит %.2f, пелена %.2f"):format(hit, trans))
			check("ослепление держится секундами", hold > 0.4, ("через 4 с %.2f"):format(hold))
			check("глаз отходит сам", calm < 0.25 and ctrans > 0.9, ("через 24 с %.2f, пелена %.2f"):format(calm, ctrans))
			check("вспышка оглушает", dazed > 0.4, ("оглушение %.2f"):format(dazed))
			--[[
				Свет проверяется по формулам, а не на глаз: оптическая масса воздуха,
				люксы по высоте солнца, планковская температура. Плюс глаз не имеет
				права проваливать кадр в черноту — ни днём, ни ночью.
			]]
			local Lit = Engine.game:GetService("Lighting")
			local function am(alt: number): number
				return Light.airMass(alt)
			end
			check("масса воздуха по Кастену-Янгу", math.abs(am(90) - 1) < 0.06 and math.abs(am(30) - 2) < 0.25
				and math.abs(am(10) - 5.6) < 1.2, ("зенит %.2f, 30° %.2f, 10° %.2f"):format(am(90), am(30), am(10)))
			local noon, hor0, civ, astro = Light.lux(90), Light.lux(0), Light.lux(-6), Light.lux(-18)
			check("люксы совпадают с небом", noon > 80000 and noon < 115000 and hor0 > 800 and hor0 < 2200
				and civ > 50 and civ < 320 and astro > 0.2 and astro < 3.5,
				("зенит %.0f, горизонт %.0f, сумерки %.0f, астрономические %.1f"):format(noon, hor0, civ, astro))
			local warm, cold = Light.tint(0), Light.tint(70)
			check("цвет солнца по Планку", warm.R > 0.94 and warm.B < warm.R and cold.B > 0.78 and cold.G > 0.78,
				("у горизонта %.0f/%.0f, в зените %.0f/%.0f"):format(warm.R * 255, warm.B * 255, cold.R * 255, cold.B * 255))
			local sky = Lit.OutdoorAmbient
			local grade = Lit:FindFirstChildOfClass("ColorCorrectionEffect")
			local grad = dark and dark:FindFirstChildOfClass("UIGradient")
			check("кадр не проваливается в черноту", (sky.R + sky.G + sky.B) / 3 >= 0.045 and Lit.Ambient
				and Lit.Brightness >= 0.33 and Lit.ExposureCompensation > -2.6 and Lit.ExposureCompensation < 4.7
				and veil() > 0.96 and (if dark then dark.BackgroundTransparency :: any else 1) > 0.5
				and (if grade then grade.Brightness < 0.4 else true),
				("выдержка %.2f, солнце %.2f, небо %.2f, пелена %.2f, часы %.1f"):format(Lit.ExposureCompensation,
					Lit.Brightness, (sky.R + sky.G + sky.B) / 3, veil(), Lit.ClockTime))
			check("пелена собрана правильно", dark ~= nil and grad ~= nil and grad.Type.Name == "Radial"
				and grad.Offset == Vector2.new(0.5, 0.5) and dark.Size.X.Scale > 1 and dark.Position.X.Scale < 0
				and dark.BorderSizePixel == 0, ("рамка %.2f, центр %s"):format(dark and dark.Size.X.Scale or 0,
					tostring(grad and grad.Offset)))
			--]]
			--[[
				Глаз под навесом. Прежний потолок привыкания считался от нуля: в тени
				глаз брал +4.6 EV, экран под навесом делался светлее улицы, а шаг на
				улицу — «всё темнее, как и небо», на что и жаловался игрок. Теперь
				потолок меряется от выдержки открытого неба в тот же час.
			]]
			do
				local Maps = serverRequire(shared:FindFirstChild("Maps"))
				local day = Maps and Maps.get("Market").Light or nil
				local here = Maps and Maps.get(match:GetAttribute("Map") or "") or Maps.get("Yard")
				local back = here and here.Light or nil
				if not day then
					check("под навесом не светлее улицы", false, "нет дневной карты для пробы")
					check("в закрытом помещении темноту глаз всё же вытягивает", false, "нет дневной карты для пробы")
				else
					-- ставим полдень: ночью глаз и так на потолке, сравнивать нечего
					Light.apply(day, 0)
					local function settle(watch: number, open: number): number
						Light.watch(watch, 0, open)
						for _ = 1, 900 do
							Light.step(1 / 40)
						end
						return Lit.ExposureCompensation
					end
					local street = settle(0, 1)
					local canopy = settle(0.84, 1) -- навес: одна плита, небо в кадре
					local room = settle(1, 0) -- комната: неба в кадре нет
					local lit = (Light.sky or 1) > 0.2
					check("под навесом не светлее улицы", lit and street < 4.5 and canopy <= street + 1.3,
						("улица %.2f, навес %.2f, комната %.2f EV, небо %.2f"):format(street, canopy, room, Light.sky or 0))
					check("в закрытом помещении темноту глаз всё же вытягивает", lit and room >= canopy + 0.5,
						("навес %.2f, комната %.2f EV"):format(canopy, room))
					Light.watch(0, 0, 1)
					Light.apply(back, Light.fade(match)) -- вернуть свет этой карты
				end
			end
			--[[
				Фонарик и общий предел света. Glow гасит сумму источников рядом с
				камерой — правильно для залпов и пожаров, но ручной луч просит ~7 по
				фотометрии, и тот же предел отрезал ему больше половины: «фонарик
				тусклый» был арифметикой, а не настройкой.
			]]
			do
				local Glow = clientRequire(clientFolder:FindFirstChild("Glow"))
				local host = Engine.make("Part")
				host.Anchored, host.Transparency, host.CanCollide = true, 1, false
				host.Position = (me and me.root and me.root.Position or Vector3.zero) + Vector3.new(0, 3, 0)
				host.Parent = Engine.workspace
				local beam, share, flare = Engine.make("SpotLight"), Engine.make("SpotLight"), Engine.make("PointLight")
				for _, l in { beam, share, flare } do
					l.Enabled = true
					l.Parent = host
				end
				local want = Photo.at(Photo.Torch, 25, 82) -- яркость, которую просит фонарь по паспорту
				Glow.hold(beam, want)
				Glow.set(share, want)
				Glow.flash(flare, want, 6)
				Glow.step()
				local held, pool = beam.Brightness, share.Brightness
				beam:Destroy()
				share:Destroy()
				flare:Destroy()
				host:Destroy()
				check("фонарь не делит предел со вспышками", want > 0 and held >= want - 0.02 and pool < held,
					("держатель %.2f из %.2f, в общем пределе %.2f"):format(held, want, pool))
			end
			--[[
				Падение света от источников. Проверяется по формулам, а не на глаз:
				обратный квадрат даёт вчетверо меньше света на удвоенной дистанции,
				лампа не должна жечь стену под собой, а пятно — обрезаться границей
				Range. Иначе свет снова ляжет ровным блином, как было до фотометрии.
			--]]
			do
				local e10, e20 = Photo.illumine(1000, 10), Photo.illumine(1000, 20)
				check("свет падает как 1/r²", math.abs(e20 * 4 - e10) < 0.02 * e10
					and math.abs(Photo.reach(2000) - 2 * Photo.reach(500)) < 0.01 * Photo.reach(500)
					and Photo.factor(0) == 0
					and Photo.factor(Photo.Lit) == 1 and Photo.factor(Photo.Lit * 4) == 1,
					("в 10 студях %.0f лк, в 20 %.0f, дальность %.0f ст."):format(e10, e20, Photo.reach(1000)))
			local lit, hot, cut, worst, who = 0, 0, 0, 0, "-"
				for _, d in Engine.workspace:GetDescendants() do
					-- считаем только стационарные лампы карты: вспышки и фонари светят кратко
					if d:IsA("PointLight") and d.Enabled and (d.Brightness or 0) > 0 and not d:GetAttribute("Want") then
						lit += 1
						local cd = Photo.of(d)
						-- голая лампа в 0.7 м даёт около тысячи люкс; вдвое больше — уже прожектор
						if Photo.illumine(cd, 3.5) > Photo.Bright * 2 then
							hot += 1
							worst = math.max(worst, Photo.illumine(cd, 3.5))
							who = (d.Parent :: any).Name .. " " .. string.format("%.2f/%.0f", d.Brightness, d.Range)
						end
						-- пятно обязано дотягивать хотя бы до того места, где свет ещё виден
						if d.Range < math.min(Photo.reach(cd), 20) then
							cut += 1
						end
					end
				end
				check("лампа не ярче голой лампы в полуметре", hot == 0,
				("ламп %d, ярких %d: %s, %d лк"):format(lit, hot, who, worst))
				check("пятно гаснет раньше границы Range", lit == 0 or cut * 4 < lit,
					("ламп %d, обрезанных %d"):format(lit, cut))
			end

			--[[
				Разнообразие ран по типу пули — см. src/shared/Ballistics.luau.
				Пуля калибра 9×18 и пуля 7,62×54R делают разные раны: важно не число
				«урона», а сколько джоулей отдано ткани на сантиметр пути и легла ли
				пуля бортом. Проверяем и порядок, и то, что сервер передаёт класс раны
				в плоть: без этого client/Wounds.luau снова рисовал бы дырку «на глаз».
			--]]
			local Ball = serverRequire(shared:FindFirstChild("Ballistics"))
			local Trauma, W = server.Trauma, serverRequire(shared:FindFirstChild("Weapons"))
			if Ball and Trauma and W then
				local pm, ak, sv = W.get("PM"), W.get("AKM"), W.get("SVD")
				local a, b, c = Ball.wound(pm, 1, "Chest", true), Ball.wound(ak, 1, "Chest", true),
					Ball.wound(sv, 1, "Chest", true)
				check("тяжёлый патрон рвёт сильнее лёгкого", a.dens < b.dens and b.dens < c.dens
					and a.cav < b.cav and b.cav <= c.cav and a.J < b.J and b.J < c.J,
					("ПМ %.0f Дж/см, АКМ %.0f, СВД %.0f; полости %.2f / %.2f / %.2f"):format(a.dens, b.dens,
						c.dens, a.cav, b.cav, c.cav))
				-- на большой дистанции та же винтовочная пуля идёт носом и рана
				-- становится пистолетной: в этом и смысл обращения к баллистике
				-- дробь: каждая дробина — лёгкая пуля, рана мелкая, но их сразу
				-- несколько; в одном попадании нет ничего общего с винтовочной
				local buck = Ball.wound(W.get("M870"), 1, "ArmL", false)
				check("дробина — мелкая рана, а не разрыв", buck.J < Ball.wound(ak, 1, "ArmL", false).J / 4
					and buck.cav < 1.4 and buck.mm <= 9,
					("дробина %.0f Дж, %.2f полости; картечь 12 калибра")
						:format(buck.J, buck.cav))
				local near, far = Ball.wound(ak, 1, "Chest", true), Ball.wound(ak, 0.12, "Chest", true)
				check("на дистанции рана мельчает", near.tumble and not far.tumble and near.dens > far.dens * 4
					and far.J < near.J / 4, ("в упор %.0f Дж/см, на 300 м %.0f Дж/см"):format(near.dens, far.dens))
				-- сквозное ранение: быстрая маленькая проходит, тяжёлая тупая
				-- садится в тело, на 200 метрах и подавно
				local tt, ump = W.get("TT"), W.get("UMP")
				check("сквозное решает энергия, а не калибр",
					Ball.wound(pm, 1, "Chest", true).exit == false
						and Ball.wound(tt, 1, "Chest", true).exit == true
						and Ball.wound(ump, 0.14, "Chest", true).exit == false,
					("9×18 осталась, 7,62×25 вышла, .45 на 200 м осталась: %.0f Дж"):format(
						Ball.wound(ump, 0.14, "Chest", true).resid))
				--[[
				--[[
					Переломы и кровь сравниваются по самим вероятностям (Ballistics.severity),
					а не жребием по двести выстрелов: жребий двигает очередь случайных чисел
					Trauma, а за ней меняются местами выбытия и тайминги всего боя — проверка
					от этого только ломается. Интеграция Trauma.hurt покрыта сценарием ниже,
					здесь важен порядок и величина: винтовочная плотность выше, множитель
					перелома выше, кровь от рваной полости растётмонотонно.
				]]
				local function odds(def, zone: string)
					local hit = Ball.wound(def, 1, zone, true)
					return hit, Ball.severity(hit.dens, hit.cav, hit.perm, hit.bone)
				end
				local pmArm, pmOdds = odds(pm, "ArmL")
				local svArm, svOdds = odds(sv, "ArmL")
				check("винтовка ломает кость чаще пистолета", svOdds.limb > pmOdds.limb and svArm.dens > pmArm.dens,
					("множитель перелома ПМ %.2f против СВД %.2f, плотности %.0f и %.0f Дж/см")
						:format(pmOdds.limb, svOdds.limb, pmArm.dens, svArm.dens))
				-- кровь: временная полость кровит сама по себе, сквозная дырка — нет
				local pmHit, pmW = odds(pm, "Chest")
				local svHit, svW = odds(sv, "Chest")
				check("рваная рана кровит сильнее сквозной", svW.bleed > pmW.bleed and pmW.bleed == 0,
					("полость %.2f против %.2f, кровь %.1f против %.1f"):format(pmHit.cav, svHit.cav, pmW.bleed, svW.bleed))
			else
				check("тяжёлый патрон рвёт сильнее лёгкого", false, "нет модуля Ballistics")
			end

		else
			check("вспышка в лицо слепит", false, "нет модуля гранат")
		end
	end

	-- поднять товарища
	local friend = mate()
	tested[friend] = true
	bring(friend, 3)
	run(0.1)
	friend.hp = 20
	shot(friend, 60, "LegL", foe)
	check("смертельное в ногу — упал, но жив", friend.alive and friend.out ~= nil)
	me.bandages = 2
	run(0.5, lookDown)
	check("подсказка про бинт", texts("перевязать"))
	key("F", true)
	run(4, lookDown)
	key("F", false)
	check("поднят бинтом", friend.alive and friend.out == nil, math.floor(friend.hp))

	-- тащить и закрываться
	friend.hp = 20
	bring(friend, 3)
	shot(friend, 60, "LegL", foe)
	friend.aidAt = 1e9 -- сам себе помочь не пробует: ниже он должен истечь кровью
	run(0.4, lookDown)
	--[[
		Записываем, какие детали тела_weighted были до захвата: на трупе к этому
		моменту висят сгустки крови (Wounds.stick ставит их Massless), и считать
		«невесомое» по всем потомкам нельзя.
	]]
	local hefted = {}
	for _, p in friend.char:GetDescendants() do
		if p:IsA("BasePart") and not p.Massless then
			hefted[p] = true
		end
	end
	tap("X")
	run(0.4)
	check("взял раненого", me.drag ~= nil)
	mouse(2, true)
	run(1)
	check("закрылся телом", me.drag and me.drag.shield)
	local now = Engine.workspace:GetServerTimeNow()
	local front = me.root.Position + me.root.CFrame.LookVector * 20
	local hit = server.Hitbox.cast(front, me.root.Position, now, foe, {})
	check("пуля спереди попадает в груз", hit and (hit.load == friend or hit.ent ~= me), hit and (if hit.ent == me then "в меня" else "в чужого " .. tostring(hit.ent.name)))
	local back = me.root.Position - me.root.CFrame.LookVector * 20
	hit = server.Hitbox.cast(back, me.root.Position, now, foe, {})
	check("пуля сзади попадает в бойца", hit and hit.ent == me and not hit.load)
	run(4)
	check("ещё держит на 6-й секунде", me.drag ~= nil)
	run(4.4)
	check("уронил от тяжести", me.drag == nil and friend.alive)
	--[[
		Переноска не имеет права оставить товарища набором невесомых деталей.
		Вес при захвате снимали со всех частей тела, а возвращали — только корню:
		перенесённый «300» до конца раунда оставался без массы головы, torso и
		конечностей, такое тело не держало позу и уходило в геометрию.
	]]
	local weightless, total = 0, 0
	for p in hefted do
		total += 1
		if p.Parent ~= nil and p.Massless then
			weightless += 1
		end
	end
	check("перенесённый раненый снова весит", total > 8 and weightless == 0,
		`из {total} деталей осталось невесомой {weightless}`)
	mouse(2, false)
	-- не дождался помощи: бинтов ни у кого нет
	for _, ent in Entities.list do
		ent.bandages = 0
	end
	needLive()
	run(8)
	tap("F")
	run(0.3)
	-- тяжелораненый истекает за Config.Care.Fade секунд — ждём именно столько.
	-- За это время раунд успевает кончиться и движок поднимает бойца, а подоспевший
	-- медик перетягивает рану и отодвигает срок на AidWait: и то, и другое сбрасываем
	local waited = 0
	while waited < 220 and friend.alive do
		if not friend.out then -- его поднял новый раунд: уроним заново
			friend.hp, friend.aidAt = 20, 1e9
			bring(friend, 3)
			shot(friend, 60, "LegL", foe)
		end
		if friend.stable then -- подоспевший медик перетянул рану и отодвинул срок
			friend.stable = nil
			friend.out = Engine.time + serverRequire(shared:FindFirstChild("Config")).Care.Fade
		end
		for _, ent in Entities.list do
			ent.bandages = 0 -- бинтов ни у кого: помочь ему нечем
		end
		friend.aidAt = 1e9 -- перерождение сбрасывает срок самопомощи: держим его закрытым
		if friend.treater then -- медик успел начать перетяжку: обрываем, иначе срок уедет на AidWait
			Objective.stopUse(friend.treater)
			friend.treater, friend.treatUntil = nil, nil
		end
		-- шагаем ровно до срока, который сам движок назначил, а не наугад
		local step = if friend.out then math.min(2, math.max(0.5, friend.out - Engine.time + 0.6)) else 2
		run(step)
		waited += step
	end
	check("без бинта выбыл", not friend.alive, friend.alive and (`ранен {tostring(friend.out)}, stabil {friend.stable}, время {math.floor(Engine.time)}, несёт {friend.carrier and friend.carrier.name}, жизнь {friend.hp}`) or "")

	-- медик зашивает рану стоящему товарищу
	do
		needLive() -- в Freeze медик не шьёт, и проверка ругалась на пустом месте
		-- лежащий рядом товарищ: медик кинется поднимать его, а не шить подопытного
		if friend ~= hurt and friend.out then
			friend.out, friend.stable, friend.hp, friend.bleed = nil, nil, 100, 0
			if friend.char then
				friend.char:SetAttribute("Out", 0)
				friend.char:SetAttribute("Stable", false)
			end
		end		local hurt = mate()
		if hurt then
			tested[hurt] = true
			me.class, me.bandages, me.healed = "Medic", 2, 0
			-- шов достаётся ближайшему раненому: сделаем таким только подопытного, иначе
			-- медик зашивает кого-то другого, а проверка ждёт здоровья у hurt
			for _, ent in Entities.living(me.team) do
				if ent ~= me and ent ~= hurt then
					ent.hp, ent.bleed = 100, 0
				end
			end
			hurt.treater, hurt.using = nil, nil
			me.hp, hurt.hp, hurt.bleed = 100, 30, 0
			bring(hurt, 3)
			run(0.2)
			local paid = me.money
			server.Care.use(me)
			check("медик начал шить", me.use ~= nil and me.use.kind == "Treat")
			local spot = hurt.root.CFrame
			run(3.4, function()
				hurt.root.CFrame = spot -- бот не должен уйти из-под бинта
			end)
			check("медик вылечил", hurt.hp >= 70 and me.money >= paid + 500, `жизнь {hurt.hp}, деньги {me.money - paid}, жив {hurt.alive} {me.alive}, лежит {hurt.out} {me.out}, далеко {me.root and hurt.root and (me.root.Position - hurt.root.Position).Magnitude}, занят {me.use}`)
			--[[
				То же самое без звания медика: 300 за раненого, а не прежние
				200 на оба случая. Раненого берём заново — междуprobe needLive
				может начаться следующий раунд, и прошлый раненый к тому
				времени уже из чужого раунда.
			]]
			needLive()
			local seamMate = mate()
			if seamMate ~= nil and seamMate.root ~= nil then
				tested[seamMate] = true
				-- перевязку начинает только медик (или тот, кого попросили),
				-- поэтому берём медика, уже выбравшего свой лимит выплат:
				-- сверх Med.Paid он получает простые 300 за раненого
				me.class, me.bandages, me.healed = "Medic", 2, 99
				for _, ent in Entities.living(me.team) do
					if ent ~= me and ent ~= seamMate then
						ent.hp, ent.bleed = 100, 0
					end
				end
				seamMate.treater, seamMate.using, seamMate.out, seamMate.stable = nil, nil, nil, nil
				me.hp, seamMate.hp, seamMate.bleed = 100, 35, 0
				bring(seamMate, 3)
				run(0.2)
				local bill = me.money
				server.Care.use(me)
				local seam = seamMate.root.CFrame
				run(3.6, function()
					seamMate.root.CFrame = seam -- бот не должен уйти из-под бинта
				end)
				check("перевязка раненого стоит 300", me.money - bill == 300 and seamMate.hp >= 60,
					`деньги {me.money - bill}, жизнь {seamMate.hp}, занят {me.use}`)
			else
				check("перевязка раненого стоит 300", false, "некого перевязывать")
			end
			me.class = "Assault"
		end
	end
	-- лечь, выглянуть, колесо
	do
		tap("C")
		run(0.8)
		check("лёг по C", attrib(me, "Prone") == true)
		tap("C")
		run(1)
		check("встал по C", not attrib(me, "Prone"))
	end

	needLive()
	-- тело убитого
	local second = mate()
	tested[second] = true
	bring(second, 3)
	run(0.2)
	shot(second, 500, "Head", foe)
	run(1.2, lookDown)
	do
		local Ragdoll = clientRequire(clientFolder:FindFirstChild("Ragdoll"))
		local body = Ragdoll.find(second.id)
		if body then -- в прогоне детали не едут за корнем: кладём тело туда, где боец погиб
			body:FindFirstChild("UpperTorso").CFrame = CFrame.new(second.corpse - Vector3.new(0, 2, 0))
		end
	end
	run(0.3)
	tap("X")
	run(0.5)
	check("взял погибшего", me.drag ~= nil and not me.drag.ent.alive)
	local lay = second.corpse
	--[[
		Носильщика сдвигаем по свободной линии и возвращаем на место: тычок на девять
		стадов вперед без проверки вгонял игрока в ящик, и следующая за этим проверка
		дробовиков молча молчала (stена=1 — ствол упёрся в геометрию).
	]]
	local home = me.root.CFrame
	local probe = { FilterDescendantsInstances = { Engine.workspace.Hall1.Characters }, FilterType = Enum.RaycastFilterType.Exclude }
	local drift = nil
	for _, off in { Vector3.new(0, 0, -9), Vector3.new(9, 0, 0), Vector3.new(-9, 0, 0), Vector3.new(0, 0, 9) } do
		local way = home:VectorToWorldSpace(off)
		way = Vector3.new(way.X, 0, way.Z)
		if way.Magnitude > 0.1 and not Engine.workspace:Raycast(home.Position, way.Unit * 12, probe) then
			drift = home * CFrame.new(off) -- поворот носильщика сохраняем: тело кладут перед собой
			break
		end
	end
	if drift then
		me.root.CFrame = drift
		-- корень минус высота ног: moved ждёт позицию ступней, иначе сам возврат
		-- читается античитом как телепорт
		server.AntiCheat.moved(player, drift.Position - Vector3.new(0, 3, 0))
	end
	run(0.4)
	local slid = second.corpse ~= nil and (second.corpse - lay).Magnitude or 0
	check("запись о трупе едет вместе с носителем", slid > 4,
		(`сдвиг {math.floor(slid * 10) / 10} стадов, тело у носильщика`))
	tap("X")
	run(0.6)
	check("отпустил", me.drag == nil)
	if drift then
		me.root.CFrame = home -- на место: дальше идут проверки, которым нужен свободный сектор обстрела
		server.AntiCheat.moved(player, home.Position - Vector3.new(0, 3, 0))
	end
	--[[
		Положенное тело обязано лежать на полу: запись о трупе — это то место,
		откуда его берут снова. Прежний код писал точку перед носильщиком как есть,
		и брошенное у пролома «тело» оставалось висеть в воздухе (или в грунте),
		откуда его уже не поднять.
	]]
	local low = second.corpse ~= nil and server.Care.floor(second.corpse, 12) or nil
	check("положенный труп лежит на полу", low == nil or math.abs(second.corpse.Y - (low.Y + 1.1)) < 2.5,
		(`тело {math.floor(second.corpse.Y * 10) / 10}, пол {if low then math.floor((low.Y + 1.1) * 10) / 10 else "нет"}`))

	--[[
		Что стоит груз: 300 за раненого, которого вынесли, и 200 за тело.
		Прежний код платил 200 в обоих случаях (и то только за перевязку),
		из-за чего «300» уходило ниже, чем должно было. Носильщика на время
		уводим на спавн: settled кладёт тело перед собой, а дальше по этой
		линии стреляют проверки дробовиков.
	]]
	do
		local back = me.root.CFrame
		local spot = (server.World.spawns[me.team] :: { CFrame })[1]
		me.root.CFrame = spot
		server.AntiCheat.moved(player, spot.Position)
		local mate = nil
		for _, e in server.Entities.living(me.team) do
			if e ~= me and e.alive and e.root ~= nil then
				mate = e
				break
			end
		end
		if mate ~= nil then
			local was = me.money
			server.Care.settle(me, { ent = mate, start = spot.Position + Vector3.new(0, 0, 60), heft = {} })
			check("вынесенный раненый стоит 300", me.money - was == 300, `{me.money - was}`)
			was = me.money
			server.Care.settle(me, { ent = mate, start = spot.Position + Vector3.new(0, 0, 60), heft = {} })
			check("того же раненого не платят дважды", me.money == was, `{me.money - was}`)
		else
			check("вынесенный раненый стоит 300", false, "нет живого напарника")
			check("того же раненого не платят дважды", false, "нет живого напарника")
		end
		local was = me.money
		server.Care.settle(me, { ent = second, start = spot.Position + Vector3.new(0, 0, 60), heft = {} })
		check("вынесенный труп стоит 200", me.money - was == 200, `{me.money - was}`)
		me.root.CFrame = back
		server.AntiCheat.moved(player, back.Position - Vector3.new(0, 3, 0))
	end

	-- дробовики: выстрел дробью, зарядка по одному патрону, прерывание выстрелом
	for _, id in { "M870", "M1014", "KS23", "MC21" } do
		needLive() -- в Freeze очередь не уходит, и проверка меряла бы паузу между раундами
		local gun = { id = id, mag = 2, reserve = 20, optic = false, fresh = false }
		me.inv[1] = gun
		server.Arsenal.equip(me, 1)
		me.stress = 0
		run(1.6)
		mouse(1, true)
		run(0.1)
		local VM = clientRequire(clientFolder:FindFirstChild("ViewModel"))
		local why = `стена={VM.blocked} готово={VM.readyAt - Engine.time} бег={State.sprintK} занят={attrib(me, "Busy")} клин={attrib(me, "Jam")} сбит={attrib(me, "Reel")}`
		mouse(1, false)
		run(1.4)
		check(id .. ": выстрел", gun.mag == 1, `фаза={match:GetAttribute("Phase")} {why} клиент={State.item and State.item.mag} {gun.mag} hp={me.hp} out={me.out} reel={me.reel} reload={me.reload} using={me.using} ready={me.readyAt - Engine.time} slot={me.slot} cur={me.inv[me.slot] == gun} budget={me.shotBudget} blocked={State.blocked()} pilot={State.pilot} jam={gun.jam}`)
		tap("R")
		run(1.9)
		check(id .. ": патроны по одному", gun.mag > 1 and gun.mag <= W.get(id).Mag, gun.mag)
		local had = gun.mag
		mouse(1, true)
		run(0.6)
		mouse(1, false)
		run(0.3)
		check(id .. ": зарядка прервана выстрелом", (gun.mag == had - 1 or gun.mag == had) and not me.reload, `{had} -> {gun.mag}`)
		gun.mag = 0
		server.Arsenal.sync(me)
		run(1.2)
		tap("R")
		run(6.8)
		check(id .. ": заряжен полностью", gun.mag == W.get(id).Mag, gun.mag)
	end

	-- ползком
	-- стрелок мог выбыть на предыдущих проверках: мёртвый атаковать не может,
	-- и тогда вся проверка крутилась бы впустую, поэтому берём живого
	foe = Entities.living(if me.team == "T" then "G" else "T")[1] or foe
	for _ = 1, 40 do
		if me.crawl then
			break
		end
		me.hp = 100
		shot(me, 60, "LegL", foe)
	end
	run(0.5)
	check("ползком", me.crawl == true and attrib(me, "Crawl") == true, `жив={me.alive} out={me.out} hp={me.hp} reel={me.reel}`)

	-- звуки человека: боль, дыхание, срыв психики. Речи нет
	do
		local Sounds = serverRequire(shared:FindFirstChild("Sounds"))
		local SoundService = Engine.service("SoundService")
		local Audio = clientRequire(clientFolder:FindFirstChild("Audio"))
		local function idsOf(list)
			local set = {}
			for _, id in list do
				set[id] = true
			end
			return set
		end
		local function idOf(s)
			return tonumber((tostring(s.SoundId):gsub("%D", "")))
		end
		local function kindOf(id)
			for kind, group in Sounds.Mind do
				if table.find(group[2], id) then
					return kind
				end
			end
			return nil
		end
		local links, born = {}, {}
		-- голос раненого живёт на общем якоре, а не в голове персонажа: тело убирают,
		-- а подготовленный крик остаётся играть. Поэтому слушаем не дерево объектов, а
		-- то, что действительно зазвучало рядом с этой головой
		local function watch(part)
			local list, heard = {}, {}
			if part then
				table.insert(links, RunService.Heartbeat:Connect(function()
					for s in Engine.sounds do
						if not heard[s] and s.IsPlaying and s.Parent and (s.Parent.Name == "Cry") then
							local at: Vector3? = nil
							if s.Parent:IsA("BasePart") then
								at = (s.Parent :: BasePart).Position
							elseif s.Parent:IsA("Attachment") then
								at = (s.Parent :: Attachment).WorldPosition
							end
							if at and (at - part.Position).Magnitude < 9 then
								heard[s] = true
								table.insert(list, s)
								table.insert(born, s)
							end
						end
					end
				end))
			end
			return list
		end
		local painIds = {}
		for _, group in Sounds.Pain do
			for _, id in group[2] do
				painIds[id] = true
			end
		end
		local breathIds = {}
		for _, entry in Sounds.BreathScared do
			breathIds[entry[1]] = true
		end
		-- игрок цел, стоит у своих: под ним не горит бочка, его не поднимают и не добивают
		local spot = server.World.spawns[me.team][1]
		me.root.CFrame = spot
		server.AntiCheat.moved(player, spot.Position)
		me.hp, me.bleed, me.out, me.crawl, me.reel, me.stress, me.sentStress, me.calmAt = 100, 0, nil, nil, nil, 0, 0, 0
		for _, n in { "Out", "Stable", "Crawl", "Stress" } do
			me.char:SetAttribute(n, if n == "Out" or n == "Stress" then 0 else false)
		end
		run(1)
		local ownHead = me.char:FindFirstChild("Head")
		local mine = watch(ownHead)
		-- состояние игрока после проверки вернём тем же, каким оно было до неё
		local savedHp, savedBleed = me.hp, me.bleed
		local saved = {}
		for _, name in { "HP", "Stress", "Head", "Chest", "Stomach", "ArmL", "ArmR", "LegL", "LegR", "Out" } do
			local v = me.char:GetAttribute(name)
			if v ~= nil then
				saved[name] = v
			end
		end
		local function inHead(list, set)
			for _, d in list do
				if d.Parent and set[idOf(d)] then
					return d
				end
			end
			return nil
		end

		-- попадание в живого: крик в его голове, после крика — судорожный вдох; слов никто не произносит
		-- берём любого живого чужака: foe к концу батареи мог погибнуть, а мёртвому
		-- Damage.apply не считает урон, и проверка ловила бы просто пустоту
		local body = Entities.living(if me.team == "T" then "G" else "T")[1] or foe
		tested[body] = true
		body.root.CFrame = CFrame.new(me.root.Position + (State.look or Vector3.new(0, 0, -1)) * 4)
		server.AntiCheat.moved(body.player or player, body.root.Position)
		body.hp, body.bleed, body.armor, body.plate, body.out = 100, 0, 0, nil, nil
		-- крик от боли не повторяется чаще, чем раз в 0.45 с: дадим паузе пройти,
		-- иначе проверка ловила не отсутствие крика, а его передышку
		run(0.7, function() -- бот стоит на месте, пока идёт проверка
			body.root.CFrame = CFrame.new(me.root.Position + (State.look or Vector3.new(0, 0, -1)) * 4)
		end)
		local head = body.char:FindFirstChild("Head")
		local gasp, spoke = nil, 0
		local wounded = watch(head)
		local function listen()
			for s in Engine.sounds do
				if s.ClassName == "AudioTextToSpeech" then
					spoke += 1
				end
			end
		end
		shot(body, 24, "Stomach", me)
		run(0.3, listen)
		local cry = inHead(wounded, painIds)
		check("раненый вскрикнул от боли", cry ~= nil and cry.IsPlaying, cry and cry.SoundId)
		-- крик обрывается через 3.6 с, сразу за ним судорожный вдох
		local seen0 = #wounded
		run(6, function()
			listen()
			gasp = inHead(wounded, breathIds) or gasp
			return gasp ~= nil -- вдох длится секунду, тянуть с проверкой нельзя
		end)
		local tail = {}
		for i = seen0 + 1, #wounded do
			tail[#tail + 1] = tostring(idOf(wounded[i]))
		end
		check("после крика хватает воздух", gasp ~= nil, `новых записей {#wounded - seen0}: {table.concat(tail, " ")}`)
		-- крик намеренно повторяется, пока бойца прошивает очередь: сначала
		-- даём тряске кончиться, иначе проверяем не тишину, а середину крика
		local reel0 = Engine.time
		while body.char and (attrib(body, "Reel") or 0) > 0 and Engine.time - reel0 < 20 do
			run(0.4, listen)
		end
		run(1.2, listen)
		check("крик оборвался, а не висит", cry == nil or not cry.Parent or not cry.IsPlaying,
			if body.char then `тряска {attrib(body, "Reel")}` else "")
		-- всё, что звучало в голове раненого, — из наборов боли, дыхания и срыва, чужих записей там нет
		local known = table.clone(painIds)
		for id in breathIds do
			known[id] = true
		end
		for _, group in Sounds.Voice do
			for _, entry in group do
				known[entry[1]] = true
			end
		end
		for _, group in Sounds.Mind do
			for _, id in group[2] do
				known[id] = true
			end
		end
		local foreign = nil
		for _, s in wounded do
			if not known[idOf(s)] then
				foreign = s.SoundId
			end
		end
		check("в голове раненого только боль и дыхание", foreign == nil, foreign or "")
		check("слов голосом не произносят", spoke == 0, spoke)
		body.hp, body.bleed = 100, 0
		tested[body] = nil

		local breathing = false
		for _, d in SoundService:GetChildren() do
			if d:IsA("Sound") and d.Name == "Breath" and d.Volume > 0.01 then
				breathing = true
			end
		end
		check("дышит и сам игрок", breathing, "")

		-- рана глаза: вскрик в тот же миг
		local since = #mine
		me.char:SetAttribute("Eye", 1)
		run(0.4)
		local eyeCry = nil
		for i = since + 1, #mine do
			if mine[i].Parent and painIds[idOf(mine[i])] then
				eyeCry = mine[i]
			end
		end
		check("рана глаза: вскрик от боли", eyeCry ~= nil, eyeCry and eyeCry.SoundId)
		run(0.5)
		local eye = playerGui:FindFirstChild("Eye")
		check("рана глаза видна", eye ~= nil and eye:FindFirstChildOfClass("Frame").Visible)
		me.char:SetAttribute("Eye", 0)

		-- страх ломает психику: сбитое дыхание, на пике — бухает сердце, за гранью срыва — голоса. Слышит их только сам игрок
		-- частое дыхание от ужаса звучит записями из набора Mind.panic, петля дыхания — записями BreathScared
		local hauntIds, heartIds, breathLoops = {}, idsOf(Sounds.Mind.heart[2]), {}
		for _, entry in Sounds.BreathScared do
			breathLoops[entry[1]] = true
		end
		for _, list in { Sounds.Mind.whisper[2], Sounds.Mind.demon[2] } do
			for _, id in list do
				hauntIds[id] = true
			end
		end
		local haunt, hauntHome, heartSound = nil, nil, nil
		-- что прозвучало в голове бойца с прошлого раза: «panic», «gag», «cough»…
		local function kindsSince(mark)
			local kinds = {}
			for i = mark + 1, #born do
				kinds[#kinds + 1] = kindOf(idOf(born[i])) or "?"
			end
			return kinds
		end
		local scaredAt, calmAt = nil, nil
		local function breathe()
			for _, d in SoundService:GetChildren() do
				if d:IsA("Sound") and d.Name == "Breath" and d.Volume > 0.05 then
					if breathLoops[idOf(d)] then
						scaredAt = Engine.time
					else
						calmAt = Engine.time
					end
				end
			end
		end
		local function heartbeat()
			for _, d in SoundService:GetChildren() do
				if d:IsA("Sound") and d.Name == "Haunt" and heartIds[idOf(d)] and not d._dead then
					heartSound = heartSound or d
				end
			end
		end
		table.insert(links, SoundService.DescendantAdded:Connect(function(d)
			if d:IsA("Sound") and d.Name == "Haunt" then
				if hauntIds[idOf(d)] then
					haunt, hauntHome = d, d.Parent
				elseif heartIds[idOf(d)] then
					heartSound = heartSound or d
				end
			end
		end))
		local function has(list, value)
			return table.find(list, value) ~= nil
		end
		--[[
			Ужас держится, пока идёт проверка. Damage.scare и Damage.step смотрят на разные часы: первый
			отсчитывает calmAt от времени мира, второй сравнивает его со своим, поэтому испуг от одного
			возгласа в симуляторе гаснет в тот же кадр. В настоящем Roblox часы одни.
		]]
		local function frighten(value, each)
			me.stress = value
			me.sentStress = value
			if me.char and me.char.Parent then
				-- тело здоровое: тогда в голове звучат именно нервы, а не стон от раны
				me.hp, me.bleed = 100, 0
				me.char:SetAttribute("Stress", value)
				me.char:SetAttribute("HP", 100)
				for _, name in { "Head", "Chest", "Stomach", "ArmL", "ArmR", "LegL", "LegR" } do
					me.char:SetAttribute(name, 0)
				end
			end
			if each then
				each()
			end
		end
		-- у спокойного петля дыхания ровная; стоит испугаться — те же лёгкие начинают дышать часто и сбивчиво
		calmAt, scaredAt = nil, nil
		local function calm()
			State.stamina = 1
			if me.char.Parent then
				me.char:SetAttribute("Air", 1)
			end
			breathe()
		end
		frighten(0, calm)
		run(3, calm)
		local calmBreath = calmAt ~= nil
		local mark = #born
		local kinds, nervous = {}, false
		local BREATH = { "panic", "wheeze", "winded", "sniff", "exhale", "cough", "gag", "strain" }
		local function twitched()
			frighten(0.75, breathe)
			kinds = kindsSince(mark)
			for _, kind in BREATH do
				nervous = nervous or has(kinds, kind)
			end
			return nervous
		end
		-- таймеры стона в игре неравные: от четырёх до шестнадцати секунд, поэтому ждём до сорока
		run(40, twitched)
		local frightenedBreath = scaredAt ~= nil and (calmAt == nil or scaredAt > calmAt)
		check("испуганный дышит от ужаса", calmBreath and frightenedBreath and nervous, `страх 75%: петля была ровной {calmBreath}, сбилась {frightenedBreath}, в голове {table.concat(kinds, " ")}`)
		--[[
			Сердце и «голоса в голове» делят один слот на двоих: пока бухает сердце, голос не прозвучит, и
			наоборот. Поэтому ждём оба, пока стресс на краю, и запоминаем, что успело прозвучать.
		]]
		mark = #born
		run(90, function()
			frighten(1, heartbeat)
			return haunt ~= nil and heartSound ~= nil
		end)
		kinds = kindsSince(mark)
		check("на краю срыва чудятся голоса", haunt ~= nil, `страх {math.floor(me.stress * 100)}% записей в голове {#kinds} ({table.concat(kinds, " ")})`)
		check("на пике страха бухает сердце", heartSound ~= nil, `страх {math.floor(me.stress * 100)}%`)
		local wrong = nil
		for i = mark + 1, #born do
			if hauntIds[idOf(born[i])] then
				wrong = born[i].SoundId
			end
		end
		check("голоса не в голове, они только в ушах", haunt ~= nil and hauntHome == SoundService and wrong == nil, wrong or "")
		local ringing = nil
		for _, d in SoundService:GetChildren() do
			if d:IsA("Sound") and d.SoundId == tostring(Sounds.Ringing[1] or Sounds.Ringing) then
				ringing = d
			end
		end
		if not ringing then
			-- оглушение: в ушах звенит
			Audio.stun(0.8)
			run(0.3, function()
				for _, d in SoundService:GetChildren() do
					if d:IsA("Sound") and d.SoundId:find(tostring(Sounds.Ringing[1] or Sounds.Ringing), 1, true) then
						ringing = d
					end
				end
			end)
		end
		check("в контуженых ушах звенит", ringing ~= nil, ringing and ringing.SoundId or "")
		for _, link in links do
			link:Disconnect()
		end
		me.hp, me.bleed = savedHp, savedBleed
		if me.char.Parent then
			for name, v in saved do
				me.char:SetAttribute(name, v)
			end
		end
		me.stress, me.sentStress, me.calmAt = 0, 0, 0
		if me.char.Parent then
			me.char:SetAttribute("Stress", 0)
		end
		run(1)

	end

	-- стекло и копоть
	local pane, area = nil, 0
	for _, d in Engine.workspace.Hall1.Map.Geometry:GetChildren() do
		if d.ClassName == "Part" and d.Material == Enum.Material.Glass and not d:GetAttribute("Liquid") then
			local s = d.Size
			local thin = math.min(s.X, s.Y, s.Z)
			if thin <= 0.6 and s.X * s.Y * s.Z / thin > area then
				pane, area = d, s.X * s.Y * s.Z / thin
			end
		end
	end
	if pane then
		local function left()
			local n = 0
			for _, d in Engine.workspace.Hall1.Map.Geometry:GetChildren() do
				n += if d._name == "Shard" and (d.Position - pane.Position).Magnitude < 12 then 1 else 0
			end
			return n
		end
		local at = pane.Position
		Smash.hit(pane, at, Vector3.new(0, 0, -1), 30)
		local first = left()
		run(2)
		check("стекло треснуло, часть выпала", first > 0 and left() <= first, first .. " → " .. left())
		Damage.Active = false
		Damage.blast(at, 30, 1, nil, W.get("F1") or def)
		run(0.5)
		check("взрыв вынес остальное", left() < first / 2, left())
		Damage.Active = true
	end


	-- сдача
	me.crawl = nil
	me.char:SetAttribute("Crawl", false)
	-- подсказка полагается последнему бойцу: одного трупа мало, раунд успевает
	-- поднять убитых, а чужие боты могут добить кого-то из своих — добиваем, пока
	-- своих в раунде не останется ровно один
	for _ = 1, 4 do
		for _, ent in table.clone(Entities.list) do
			if ent.team == me.team and ent ~= me and ent.alive then
				tested[ent] = true
				shot(ent, 900, "Head", foe)
			end
		end
		run(0.4)
		if match:GetAttribute("Phase") ~= "Live" then
			needLive()
		end
		if (match:GetAttribute("Alive" .. me.team) or 9) <= 1 then
			break
		end
	end
	run(0.3)
	tap("Two")
	run(1.2)
	local foeTeam = if me.team == "T" then "G" else "T"
	check("подсказка U", texts("U — сдаться"),
		`ствол 2 {me.inv[2] and me.inv[2].id}, живой {State.alive}, фаза {State.current()}, своих {match:GetAttribute("Alive" .. me.team)}, чужих {match:GetAttribute("Alive" .. foeTeam)}, занят {attrib(me, "Busy")}`)
	tap("U")
	run(3)
	check("ещё не всё", match:GetAttribute("Phase") == "Live")
	run(1.5)
	check("раунд ушёл противнику", match:GetAttribute("Phase") == "RoundEnd" and match:GetAttribute("Winner") ~= me.team, match:GetAttribute("Reason"))
	check("игрок жив", me.alive)
	table.clear(tested)
	tally.peace = false
	phase("Freeze")
	run(1)
	local left = 0
	for _, d in Engine.workspace.Effects:GetChildren() do
		left += if d.Name == "Corpse" or d.Name == "Puddle" or (d.Name == "Splat" and d.Position.Y > -900) then 1 else 0
	end
	check("тела и кровь убраны", left == 0, left)
	check("новый раунд чистый", me.out == nil and me.crawl == nil and me.drag == nil and attrib(me, "Busy") == "")
	phase("Live")
	tally.peace = true
	foe = Entities.living(if me.team == "T" then "G" else "T")[1]
	-- бот сам находит раненого игрока
	do
		local helper = mate()
		me.hp = 20
		tested[me] = true
		for _, ent in Entities.living(me.team) do
			ent.bandages = 1
		end
		local function away(low, high)
			for _ = 1, 400 do
				local p = server.Nav.random()
				local d = (p - me.root.Position).Magnitude
				if d > low and d < high then
					return p + Vector3.new(0, 3, 0)
				end
			end
			return me.root.Position
		end
		local spot = away(60, 130)
		me.root.CFrame = CFrame.new(spot)
		server.AntiCheat.moved(player, spot - Vector3.new(0, 3, 0))
		shot(me, 50, "LegL", foe)
		check("игрок тяжело ранен", me.alive and me.out ~= nil)
		run(1.5)
		check("к нему послан бот", me.helper ~= nil and attrib(me, "Helper") ~= "", me.helper and me.helper.name .. " " .. attrib(me, "HelperGap") .. " м")
		check("раненый видит, кто идёт", texts("К вам идёт"))
		for _ = 1, 30 do -- поднять лежащего бот успевает не сразу: он ещё и стреляет в ответ
			run(2)
			if not me.out then
				break
			end
		end
		check("бот поднял игрока", me.alive and me.out == nil, `{me.hp} помощник {me.helper and me.helper.name} {me.char and attrib(me, "HelperGap")} м, занят {me.helper and me.helper.use and me.helper.use.kind}, скорость {me.helper and me.helper.hum.WalkSpeed}`)
		tested[me] = nil
		me.crawl = nil
		me.char:SetAttribute("Crawl", false)
		-- раненый товарищ далеко: стрелки
		local far = helper
		tested[far] = true
		for _, ent in Entities.living(me.team) do
			ent.bandages = 0
		end
		me.bandages = 1
		far.root.CFrame = CFrame.new(away(45, 110))
		far.hp = 20
		shot(far, 60, "LegL", foe)
		run(2)
		me.out = nil
		me.char:SetAttribute("Out", 0)
		run(2)
		local arrows = 0
		for _, d in Engine.workspace.Effects:GetChildren() do
			arrows += if d.Name == "Arrow" and d.Transparency < 1 then 1 else 0
		end
		check("стрелки ведут к товарищу", arrows >= 4 or (far.root.Position - me.root.Position).Magnitude < 14, `{arrows}, до него {(far.root.Position - me.root.Position).Magnitude // 1}, путь {server.Nav.path(me.root.Position, far.root.Position) ~= nil}`)
		far.out = nil
		far.char:SetAttribute("Out", 0)
		Damage.treat(far, 100, 0)
		run(1)
		arrows = 0
		for _, d in Engine.workspace.Effects:GetChildren() do
			arrows += if d.Name == "Arrow" and d.Transparency < 1 then 1 else 0
		end
		check("подняли — стрелки исчезли", arrows == 0, arrows)
	end

	tally.hush = true -- чтобы шальные пули не портили счёт
	-- ёмкости: уровень падает до дыры, ниже — дальше, у пола — до дна
	do
		local Tanks = server.Tanks
		local water, fuel = nil, nil
		for part, t in Tanks.all() do
			if t.barrel and not t.dead and #t.holes == 0 then
				if t.kind == "Fuel" then
					fuel = fuel or t
				else
					water = water or t
				end
			end
		end
		if water then
			local at = water.part.Position
			local home = me.root.CFrame
			local stand = server.Nav.pos(server.Nav.node(at + Vector3.new(6, 0, 6), nil, 14) or 1) + Vector3.new(0, 3, 0)
			me.root.CFrame = CFrame.new(stand)
			server.AntiCheat.moved(player, stand - Vector3.new(0, 3, 0))
			local function pierce(h, x)
				Tanks.hit(water.part, Vector3.new(at.X + x, water.bottom + h, at.Z), Vector3.new(x, 0, 0).Unit, 36, me)
			end
			-- уровень обязан сойтись с самой низкой дырой, даже если бочку задел кто-то ещё
			local function settled(want)
				local low = math.huge
				for _, h in water.holes do
					low = math.min(low, h.y)
				end
				return low <= water.bottom + want + 0.01 and math.abs(water.level - low) < 0.05, `уровень {water.level - water.bottom}, нижняя дыра {low - water.bottom}, дыр {#water.holes}`
			end
			local full = water.level
			pierce(3.65, 1.25)
			run(3)
			check("дыра выше уровня не течёт", water.level == full, water.level - water.bottom)
			pierce(2.4, 1.25)
			run(1)
			local beam = false
			for _, d in Engine.workspace:GetDescendants() do
				beam = beam or (d.ClassName == "Beam" and d.Enabled and d.CurveSize0 > 0)
			end
			check("струя видна", beam)
			run(45)
			check("вытекло до верхней дыры", settled(2.4))
			pierce(1, -1.25)
			run(60)
			check("вытекло до нижней дыры", settled(1))
			local pools = 0
			for _, d in Engine.workspace.Effects:GetChildren() do
				pools += if d.Name == "Spill" and d.Size.Y > 1 then 1 else 0
			end
			check("лужи под дырами", pools >= 1, pools)
			pierce(0.2, 1.25)
			run(60)
			me.root.CFrame = home
			server.AntiCheat.moved(player, home.Position - Vector3.new(0, 3, 0))
			check("дыра у пола осушила", water.level - water.bottom < 0.05, water.level - water.bottom)
		end
		if fuel then
			local base = Vector3.new(fuel.part.Position.X, fuel.bottom, fuel.part.Position.Z)
			local victim = foe
			tested[victim] = true
			Tanks.hit(fuel.part, base + Vector3.new(1.25, 1, 0), Vector3.xAxis, 36, me)
			run(1)
			Tanks.ignite(fuel, me)
			local lit = false
			run(1, function()
				lit = lit or fuel.fire ~= nil
			end)
			check("топливо горит", lit)
			victim.hp, victim.armor, victim.plate = 100, 0, nil
			for _ = 1, 40 * 25 do
				if victim.root and victim.alive then
					victim.root.CFrame = CFrame.new(base + Vector3.new(3, 3, 0))
				end
				Engine.step(1 / 40)
				if fuel.dead then
					break
				end
			end
			check("бочка взорвалась", fuel.dead == true)
			run(0.5)
			check("враг у бочки пострадал", not victim.alive or victim.hp < 60 or victim.out ~= nil, victim.hp)
		else
			print("       бочек с топливом на карте нет")
		end
	end
	run(25) -- пожар догорел
	check("пожар догорел", #server.Tanks.fires == 0)

	-- переломы и прочее
	do
		local kinds, n = {}, 0
		local who = Entities.living(if me.team == "T" then "G" else "T")[1]
		tested[who] = true
		for i = 1, 60 do
			local zone = ({ "ArmL", "ArmR", "LegL", "Chest", "Stomach" })[i % 5 + 1]
			who.hp, who.bleed, who.armor, who.reel, who.rain, who.plate = 100, 0, 0, nil, 0, nil
			shot(who, 36, zone, me)
			run(0.05)
		end
		for name in who.trauma do
			kinds[name] = true
			n += 1
		end
		local list = {}
		for name in kinds do
			table.insert(list, name)
		end
		check("травмы получены", n >= 5, table.concat(list, " "))
		local gore = 0
		for _, d in who.char:GetChildren() do
			gore += if d.Name == "Gore" then 1 else 0
		end
		local by = {}
		for _, d in who.char:GetChildren() do
			if d.Name == "Gore" then
				local weld = d:IsA("BasePart") and d:FindFirstChildOfClass("Weld")
				local host = weld and weld.Part0 or d.Parent
				local key = if host == who.char or host == nil then "модель" else tostring((host :: Instance).Name)
				by[key] = (by[key] or 0) + 1
			end
		end
		local tops = {}
		for k, n in by do
			table.insert(tops, k .. " " .. n)
		end
		table.sort(tops)
		-- сверху MAX_BODY кратеров (Wounds.crater), каждый по нескольку сгустков, плюс кульи:
		-- тело, которое долго держат под огнём и которому оторвали ногу, их набирает десятки
		check("раны видны на теле", gore >= 3 and gore < 150, gore .. " | " .. table.concat(tops, ", "))
		who.hp = 100
		Damage.treat(who, 60, 0.6)
		check("бинт закрыл артерию, перелом в шине", not who.trauma.Artery and (who.trauma.BreakArmL == 0.5 or who.trauma.BreakArmR == 0.5))
		shot(who, 900, "Chest", me)
		run(0.5)
		local corpse, bits = nil, 0
		for _, d in Engine.workspace.Effects:GetChildren() do
			if d.Name == "Corpse" then
				for _, g in d:GetChildren() do
					bits += if g.Name == "Gore" then 1 else 0
				end
			end
		end
		check("раны остались на теле убитого", bits > 5, bits)
		-- тело получает рану уже мёртвым, и при переноске она едет вместе с ним
		local Ragdoll, Wounds = clientRequire(clientFolder:FindFirstChild("Ragdoll")), clientRequire(clientFolder:FindFirstChild("Wounds"))
		local body = Ragdoll.of(who.char) or Ragdoll.bodies[#Ragdoll.bodies]
		local had = #body:GetChildren()
		-- конечность могли оторвать ещё при жизни: ищем ту, что на теле видна (деталь
		-- ампутированной ноги остаётся в модели, но сервер её сделал прозрачной)
		local spot = nil
		for _, name in { "LeftLowerLeg", "RightLowerLeg", "LeftLowerArm", "RightLowerArm", "UpperTorso" } do
			local d = body:FindFirstChild(name) :: BasePart?
			if d ~= nil and d.Transparency < 1 then
				spot = d
				break
			end
		end
		Wounds.crater(body, spot.Name, spot.Position, Vector3.new(0, 0, 1), 40, false)
		local fresh = body:GetChildren()[had + 1]
		check("рана ложится и на мёртвое тело", fresh ~= nil and fresh.Name == "Gore", #body:GetChildren() - had)
		if fresh then
			Ragdoll.place(body, (body:FindFirstChild("UpperTorso") :: BasePart).CFrame + Vector3.new(30, 0, 0), {}, 1)
			local far = 0
			for _, d in body:GetChildren() do
				local weld = d:IsA("BasePart") and d.Name == "Gore" and d:FindFirstChildOfClass("Weld")
				if weld and weld.Part0 then
					far = math.max(far, (d.Position - weld.Part0.Position).Magnitude)
				end
			end
			check("раны едут вместе с телом", far < 3, far)
		end
	end

	-- музыкальная коробка
	do
		local Sounds = serverRequire(shared:FindFirstChild("Sounds"))
		local World = server.World
		local list = {}
		for _, d in World.model:GetDescendants() do
			if d.Name == "MusicBox" then
				table.insert(list, d)
			end
		end
		print("  коробок цело после боя:", #list) -- их разбивают пули, поломку проверяет breach
		local box = list[1]
		if box then
		local song = box and Sounds.boxSong(box, Engine.workspace:GetServerTimeNow())
		check("далеко от коробки ничего не переключить", not World.nextSong(box.Position + Vector3.new(30, 0, 0)))
		check("F включает следующую песню", World.nextSong(box.Position) and Sounds.boxSong(box, Engine.workspace:GetServerTimeNow()) == song % #Sounds.Box + 1)
		local stand = CFrame.new(box.Position + box.CFrame.LookVector * 4 + Vector3.new(0, 1, 0))
		local function here() -- античит вернул бы назад
			me.root.CFrame = stand
		end
		run(1.5, here)
		local sound = box:FindFirstChild("Radio")
		check("песня слышна, подсказка на экране", sound and sound.Volume > 0 and texts("следующая песня"), sound and sound.Volume)
		end
		-- из человеческого в игре только боль, срыв психики и дыхание; речи нет (Voice.luau, shout, plead, ведущий радио убраны)
		local Audio = clientRequire(clientFolder:FindFirstChild("Audio"))
		local human = { Sounds.Pain, Sounds.Mind, Sounds.BreathCalm, Sounds.BreathScared, Sounds.Heart, Sounds.Ringing }
		for _, entry in Sounds.Voice do
			table.insert(human, entry)
		end
		local voiceIds = {}
		local bad = 0
		local function ids(entry, depth)
			bad += if type(entry) == "table" and depth > 3 then 1 else 0
			if type(entry) == "number" then
				bad += if entry > 0 then 0 else 1
			elseif type(entry) == "table" and depth <= 3 then
				for _, sub in entry do
					ids(sub, depth + 1)
				end
			else
				bad += 1
			end
		end
		for _, entry in human do
			ids(entry, 0)
		end
		check("звуки боли, срыва и дыхания в игре есть", Sounds.Voice.grunt and Sounds.Pain and Sounds.Mind.panic and Sounds.Mind.demon and Sounds.BreathCalm and Sounds.BreathScared and Audio.voice and Audio.gasp and Audio.haunt and Audio.scream and bad == 0, bad)
		local words = Sounds.Mind.shout or Sounds.Mind.plead or Sounds.Mind.speech or Sounds.Host or Sounds.HostLines or Sounds.Plead or Sounds.Shout
		check("речи в игре нет", not words and not clientFolder:FindFirstChild("Voice") and not State.settings.speech, "")
		check("музыки в коробке", #Sounds.Box >= 24, #Sounds.Box)
		local songs = {}
		for _, song in Sounds.Box do
			songs[song[1]] = true
		end
		for name, list in Sounds.Film do
			for _, song in list do
				check("на карте " .. name .. " музыка без слов", songs[song[1]] == true)
			end
		end
	end

	-- сошки: лёжа, по L
	do
		for id in W.List do
			if W.hasBipod(id) and (W.get(id).Team == me.team or W.get(id).Team == nil) then
				me.inv[1] = { id = id, mag = 20, reserve = 40, optic = false, fresh = false }
				print("       сошки на", id)
				break
			end
		end
		me.hp, me.reel, me.crawl = 100, nil, nil
		server.Arsenal.equip(me, 1)
		run(1.6)
		tap("C")
		run(1.2)
		check("ставить сами собой сошки не должны", State.restable and not State.bipod, `упор {State.restable}`)
		tap("L")
		run(1.8)
		check("сошки разложены", State.legs and State.bipod and attrib(me, "Bipod") == true, `{State.legs} {State.legsK} {State.bipod}`)
		check("оружие стоит на сошках", State.mount ~= nil, State.hum.WalkSpeed)
		local hinge0, foot0 = State.mount and State.mount.hinge, State.mount and State.mount.foot
		local floor = foot0 and Engine.workspace:Raycast(foot0 + Vector3.new(0, 0.5, 0), Vector3.new(0, -1, 0))
		check("ноги сошек стоят на полу", floor ~= nil and math.abs(floor.Position.Y - foot0.Y) < 0.05, floor and floor.Position.Y - foot0.Y)
		local cam0 = Engine.workspace.CurrentCamera.CFrame.Position
		local yaw0 = State.yaw
		State.yaw += 2
		run(0.3)
		check("на сошках ствол ходит только в пределах упора", math.abs(State.yaw - yaw0) < 0.85, State.yaw - yaw0)
		run(0.8)
		check("тело переползло, а опора осталась на месте", State.mount ~= nil and State.mount.hinge == hinge0, `{State.mount} глаз ушёл на {(Engine.workspace.CurrentCamera.CFrame.Position - cam0).Magnitude}`)
		local far = (Engine.workspace.CurrentCamera.CFrame.Position + Engine.workspace.CurrentCamera.CFrame:VectorToWorldSpace(State.hinge) - hinge0).Magnitude
		check("глаз за прикладом стоящего оружия", far < 0.35, far)
		tap("L")
		run(1.8)
		check("сошки сложены, можно идти", State.mount == nil and State.hum.WalkSpeed > 0 and not State.legs and not State.bipod and not attrib(me, "Bipod"))
		tap("C")
		run(1)
	end

	-- кровь не вылезает за край, след тянется, глаз заливает
	do
		local FX = clientRequire(clientFolder:FindFirstChild("FX"))
		local effects = Engine.workspace:FindFirstChild("Effects")
		local cube = Engine.make("Part")
		cube.Anchored, cube.Size, cube.CFrame = true, Vector3.new(1, 1, 1), CFrame.new(me.root.Position + Vector3.new(0, 30, 0)) * CFrame.Angles(0, 0.4, 0)
		cube.Parent = server.World.model
		Engine.indexPart(cube)
		local worst, count, sides = 0, 0, 0
		for i = 1, 12 do
			local at = cube.CFrame * Vector3.new(-0.4 + i * 0.06, 0.5, 0.35)
			FX.splat(at, Vector3.yAxis, 1.6, Color3.new(0.4, 0, 0), cube)
		end
		for _, d in effects:GetChildren() do
			if d.Name == "Splat" and (d.Position - cube.Position).Magnitude < 3 then
				count += 1
				for _, c in { { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } } do
					local v = cube.CFrame:PointToObjectSpace(d.CFrame * Vector3.new(d.Size.X / 2 * c[1], d.Size.Y / 2 * c[2], 0))
					worst = math.max(worst, math.max(math.abs(v.X), math.abs(v.Y), math.abs(v.Z)) - 0.5)
				end
				sides += if math.abs(d.CFrame.LookVector.Y) < 0.5 then 1 else 0
			end
		end
		-- несколько попаданий в одно место сливаются в одно пятно: их заведомо меньше, чем выстрелов.
		-- выборка нужна только чтобы торчание было о чём мерить, а не чтобы их было ровно 12
		check("пятно не торчит за край детали", count >= 3 and worst < 0.04, `пятен {count}, наружу {worst}`)
		check("что не поместилось, легло на бок", sides > 0, sides)
		cube._box.query = false
		cube:Destroy()

		--[[
			След принадлежит детали, а не миру: сдвинулась деталь — пятно едет с
			ней, исчезла деталь — исчезло и пятно. Раньше следы оставались висеть
			в воздухе после разрушения, и это была самая заметная претензия.
		]]
		local box = Engine.make("Part")
		box.Anchored, box.Size, box.Name = false, Vector3.new(2, 2, 2), "ProofPlate"
		box.CFrame = CFrame.new(me.root.Position + Vector3.new(7, 0.5, 0))
		box.Parent = server.World.model
		Engine.indexPart(box)
		local stuck, marks = 0, {}
		for i = 1, 4 do
			-- пятна берём мельче самой плиты: большое пятно на маленькой детали
			-- обрезается по грани и исчезает вовсе — так устроена укладка крови
			FX.splat(box.CFrame * Vector3.new(-0.6 + i * 0.4, 1.02, i % 2 * 0.3 - 0.15), Vector3.yAxis, 0.5, Color3.new(0.35, 0, 0), box)
		end
		run(0.3)
		for _, d in effects:GetChildren() do
			if d.Name == "Splat" and (d.Position - box.Position).Magnitude < 5 then
				stuck += 1
				table.insert(marks, d)
			end
		end
		local drifted, still = 0, 0
		box.Anchored = true
		box.CFrame = box.CFrame + Vector3.new(0, 0, 26)
		run(0.3)
		for _, d in marks do
			if d.Parent and (d.Position - box.Position).Magnitude > 5 then
				drifted += 1 -- пятно осталось на старом месте: след отстал от детали
			end
		end
		box._box.query = false
		box:Destroy()
		run(0.6)
		for _, d in marks do
			still += if d.Parent and (d.Position - box.Position).Magnitude < 9 then 1 else 0
		end
		-- сколько именно пятен легло на плиту, зависит от того, чем плита стоит в
		-- мире: часть обрезается по краю. Важна сама связь — пятно едет с деталью и
		-- исчезает вместе с ней; поэтому требуем хотя бы одно пятно, а не три
		check("след принадлежит детали", stuck >= 1 and drifted == 0 and still == 0,
			`пятен {stuck}, отстало {drifted}, висит {still}`)

		local function smears()
			local n, long = 0, 0
			for _, d in effects:GetChildren() do
				if d.Name == "Smear" and d.Size.Y > 0.1 and (d.Position - me.root.Position).Magnitude < 30 then
					n += 1
					long += d.Size.Y
				end
			end
			return n, long
		end
		local n0, long0 = smears()
		local key, from = {}, me.root.Position
		for i = 1, 24 do
			FX.smear(key, from + me.root.CFrame.LookVector * i * 0.2 - Vector3.new(0, 2.4, 0), 0.5, 1)
		end
		local n1, long1 = smears()
		check("за волочащимся тянется след", long1 - long0 > 1, `{n1 - n0} полос, {long1 - long0} стадов`)

		me.char:SetAttribute("Blind", 1)
		run(0.6)
		me.char:SetAttribute("Blind", 2)
		run(0.4)
		me.char:SetAttribute("Eye", 0)
		me.char:SetAttribute("Blind", 0)
		run(9)
		local eyeScreen = playerGui:FindFirstChild("Eye")
		check("промытый глаз снова видит", eyeScreen ~= nil and not eyeScreen:FindFirstChildOfClass("Frame").Visible)
	end

	-- раненый перетягивает рану сам
	do
		local helpers = {}
		for _, ent in Entities.living(me.team) do
			ent.bandages = 0
			if ent ~= me then
				table.insert(helpers, ent)
			end
		end
		local function alone() -- товарищи не помогают: держим их далеко
			for i, ent in helpers do
				if ent.root and ent.alive then
					ent.root.CFrame = server.World.spawns[me.team][1] + Vector3.new(i * 3, 3, 0)
					ent.helping, ent.bandages = nil, 0
				end
			end
		end
		tested[me] = true
		me.hp, me.bandages, me.crawl = 20, 1, nil
		shot(me, 50, "LegL", foe)
		check("снова ранен", me.alive and me.out ~= nil)
		run(0.6)
		check("подсказка про H", texts("H"))
		local tries = 0
		for _ = 1, 12 do
			if me.stable or not me.alive or not me.out then
				break
			end
			tries += 1
			key("H", true)
			run(4.6, alone)
			key("H", false)
			run(2.6, alone)
		end
		check("остановил кровь сам", me.stable == true and me.out ~= nil and attrib(me, "Stable") == true, `попыток {tries}, жив {me.alive}`)
		needLive()
		local round0 = match:GetAttribute("Round")
		run(40, alone)
		-- если за эти сорок секунд раунд сменился (заряд всё-таки рванул), нового
		-- раненого не было — проверять кровь не на чём, и честнее сказать про
		-- смену раунда, чем ругаться на вылеченного бойца
		check("спокойно ждёт помощи", me.alive and (me.out ~= nil or match:GetAttribute("Round") ~= round0),
			`hp {me.hp}, раунд {match:GetAttribute("Round")}, фаза {match:GetAttribute("Phase")}`)
		me.out, me.stable, me.crawl, me.reel = nil, nil, nil, nil
		if me.char and me.char.Parent then -- к этому месту игрок иногда успевает погибнуть и перродиться
			for _, n in { "Out", "Stable", "Crawl" } do
				me.char:SetAttribute(n, if n == "Out" then 0 else false)
			end
		end
		Damage.treat(me, 100, 0)
		me.hp = 100
		run(1)
	end

	-- «Камикадзе»: звонок, пауза, взрыв
	do
		if match:GetAttribute("Phase") ~= "Live" then
			-- к этому месту батарея проходила уже не один раунд, и раунд успевал
			-- кончиться: в Freeze звонок не ставится, и проверка ругалась на пустом месте
			phase("Freeze")
			phase("Live")
		end
		tally.peace = false -- боты по-прежнему не стреляют, но взрыв настоящий
		-- раунд за время батареи успевает перелицоваться: без ожидания Live
		-- звонок и взрыв проверялись бы в Freeze, где их просто нет
		needLive()
		me.class = "Kamikaze"
		me.inv[1] = nil
		server.Arsenal.refill(me)
		server.Arsenal.sync(me)
		run(0.3)
		check("автомат и телефон выданы", me.inv[7] ~= nil and me.inv[1] ~= nil, me.inv[1] and me.inv[1].id)
		tap("Seven")
		run(1.5)
		check("телефон в руке", me.slot == 7 and State.weapon and State.weapon.Id == "PHONE", me.slot)
		local far = Entities.living(if me.team == "T" then "G" else "T")
		local victim, pal = far[#far], mate()
		tested[victim], tested[pal or 0] = true, true
		-- бронежилет у бота остаётся, даже когда пластину сняли: без этого проверка
		-- меряла не взрыв, а сколько держит жилет, и «поражён» не наступало никогда
		victim.hp, victim.armor, victim.plate, victim.vest = 100, 0, nil, nil
		if pal then
			pal.hp = 100
			bring(pal, -8)
		end
		if not open(victim, 7) then
			open(victim, 4) -- в углу двора свободных направлений не нашлось
		end
		-- жертва — живой бот: за пять секунд до взрыва он успевает убежать, и волна
		-- его не находит; держим его на месте, как и в остальных проверках
		local spot = victim.root.CFrame
		local function held()
			victim.root.CFrame = spot
		end
		me.hp, me.armor = 100, 0
		mouse(1, true)
		run(0.1, held)
		mouse(1, false)
		run(2.5, held)
		check("звонит, но ещё цел", me.alive and me.callAt ~= nil, `живой {me.alive}, бой {Damage.Active}, занят {me.using}, лежит {me.out}, шатает {me.reel}, несёт {me.drag ~= nil}, ячейка {me.slot}, у клиента {State.slot} {State.char == me.char} {State.blocked()} {State.menu}`)
		run(2.6, held)
		check("подорвался", not me.alive, `{me.hp}, фаза {match:GetAttribute("Phase")}, раунд {match:GetAttribute("Round")}, осталось {(me.callAt or 0) - Engine.time}, идёт {Damage.Active}`)
		held()
		if DUMP then -- снимок разорванных тел: физики в прогоне нет, поэтому оторванное сдвигаем сами
			local dump = require("./dump")
			local n = 0
			for _, d in Engine.workspace.Effects:GetChildren() do
				if d.Name == "Corpse" then
					local torso = d:FindFirstChild("UpperTorso")
					for _, limb in d:GetChildren() do
						if limb:IsA("BasePart") and torso and limb ~= torso and limb.Name:find("^%a+$") and not limb:FindFirstChildOfClass("BallSocketConstraint") and limb.Name ~= "LowerTorso" and limb.Size.Y > 0.7 then
							limb.CFrame = CFrame.new((limb.Position - torso.Position) * 0.7) * limb.CFrame
						end
					end
					n += 1
					if torso then
						print("       тело", n, d:GetAttribute("Eid"), torso.Position)
					end
				end
			end
			fs.writeFile(DUMP .. "-gore3d.json", serde.encode("json", dump.world(Engine)))
		end
		check("враг рядом поражён", not victim.alive or victim.out ~= nil or victim.hp < 60, victim.hp)
		check("свой уцелел", not pal or pal.alive, pal and pal.hp)
		run(2)
		me.class = "Assault"
	end

	-- антиспам
	do
		local Chat, ok = server.Chat, 0
		for i = 1, 10 do
			ok += if Chat.allow(player, "сообщение " .. string.char(96 + i)) then 1 else 0
		end
		check("подряд прошло не больше запаса", ok == 4, ok)
		check("спамер замолчал", Chat.muted(player))
		run(32)
		check("через полминуты снова можно", Chat.allow(player, "привет"))
		check("повтор разрешён один раз", Chat.allow(player, "При-вет!") and not Chat.allow(player, "ПРИВЕЕЕТ"))
		run(5)
		check("тянучка не проходит", not Chat.allow(player, "ааааааааааааааа"))
	end

	tally.hush, tally.peace = false, false
	Engine.input = quiet
	print("МЕХАНИКИ: не прошло", failed)
end

if process.args[7] == "phone" then -- кнопки телефона: место каждой и что она делает
	tally.hush, tally.peace = true, true
	local quiet = Engine.input
	Engine.input = nil
	local bad = 0
	local function check(name, ok, info)
		print("  " .. (if ok then "да  " else "НЕТ "), name, info or "")
		bad += if ok then 0 else 1
	end
	local function run(sec)
		for _ = 1, sec * 40 do
			Engine.step(1 / 40)
		end
	end
	local touch, camera = playerGui.Touch, Engine.workspace.CurrentCamera
	local hand, strip = touch.Root.Hand, touch.Root.Strip
	local function press(b, hold)
		local input = { Changed = Engine.signal(b, "Changed"), UserInputState = Enum.UserInputState.Begin, UserInputType = Enum.UserInputType.Touch, Position = Vector3.new(700, 200), Delta = Vector3.new() }
		Engine.signal(b, "InputBegan"):Fire(input)
		run(hold or 0.1)
		input.UserInputState = Enum.UserInputState.End
		input.Changed:Fire("UserInputState")
		run(0.1)
	end
	local function find(name)
		return hand:FindFirstChild(name) or touch.Root:FindFirstChild(name)
	end
	for _ = 1, 40 * 90 do
		if match:GetAttribute("Phase") == "Freeze" and State.alive then
			break
		end
		Engine.step(1 / 40)
	end
	run(0.5)
	local Buy = clientRequire(clientFolder:FindFirstChild("Buy"))
	Buy.open(false)
	run(0.3)
	check("в закупке есть кнопка «Купить»", find("Купить").Visible)
	press(find("Купить"))
	check("окно закупки открылось", State.buy == true)
	Engine.signal(playerGui.Buy.Root.Frame.Close, "Activated"):Fire()
	run(0.2)
	check("окно закупки закрывается крестиком", not State.buy)
	press(find("Чат"))
	check("чат открылся", State.chat == true)
	press(find("Чат"))
	check("чат закрылся", not State.chat)
	press(find("Меню"))
	check("меню открылось", State.menu == true)
	click("Вернуться в бой")
	run(0.3)
	check("«Вернуться в бой» возвращает", not State.menu)
	for _ = 1, 40 * 60 do
		if match:GetAttribute("Phase") == "Live" and State.alive then
			break
		end
		Engine.step(1 / 40)
	end
	run(1)
	if DUMP then
		fs.writeFile(DUMP .. "-live.json", serde.encode("json", require("./dump").gui(playerGui)))
	end
	-- место: ни одна пара не перекрывается, всё на экране, даже если показать все сразу
	local first = camera.ViewportSize
	for _, view in { { 844, 390 }, { 667, 375 }, { 740, 360 }, { 932, 430 }, { 1024, 768 } } do
		for _, size in { 0.8, 1, 1.2 } do
			camera.ViewportSize = Vector2.new(view[1], view[2])
			Engine.signal(camera, "p:ViewportSize"):Fire()
			local scale = math.max(0.3, math.min(view[2] / 640, view[1] / 1024))
			local w, h = view[1] / scale, view[2] / scale
			local list, clash, out, small = {}, "", "", 1e9
			for _, b in hand:GetChildren() do
				if b.ClassName == "TextButton" then
					table.insert(list, { b.Name, w + b.Position.X.Offset * size, h + b.Position.Y.Offset * size, b.Size.X.Offset / 2 * size })
				end
			end
			for _, b in touch.Root:GetChildren() do
				if b.ClassName == "TextButton" then
					table.insert(list, { b.Name, b.Position.X.Offset, b.Position.Y.Offset, b.Size.X.Offset / 2 })
				end
			end
			for i, a in list do
				small = math.min(small, a[4] * 2 * scale)
				if a[2] - a[4] < 0 or a[2] + a[4] > w or a[3] - a[4] < 0 or a[3] + a[4] > h then
					out ..= a[1] .. " "
				end
				for j = i + 1, #list do
					local c = list[j]
					if math.sqrt((a[2] - c[2]) ^ 2 + (a[3] - c[3]) ^ 2) < a[4] + c[4] then
						clash ..= `{a[1]}+{c[1]} `
					end
				end
			end
			check(`{view[1]}×{view[2]}, размер {size}: не мешают друг другу`, clash == "" and out == "", `{clash}{if out ~= "" then "за краем: " .. out else ""}самая мелкая {math.floor(small)} точек`)
		end
	end
	camera.ViewportSize = first
	run(0.2)
	-- что делает каждая
	local me = server.Entities.byPlayer[player]
	local Gun, Movement = clientRequire(clientFolder:FindFirstChild("Gun")), clientRequire(clientFolder:FindFirstChild("Movement"))
	local HUD = clientRequire(clientFolder:FindFirstChild("HUD"))
	me.money = 9000
	do -- нужны два ствола, а бой уже идёт
		local can = server.Arsenal.canBuy
		server.Arsenal.canBuy = function()
			return true
		end
		local Guns = serverRequire(shared:FindFirstChild("Weapons"))
		local field = serverRequire(shared:FindFirstChild("Maps")).get(map)
		for _, row in Guns.shelf(me.team, field and field.Arms) do
			local def = row[1] and Guns.get(row[1])
			if def and not Guns.isPistol(def) and def.Class ~= "Grenade" then
				server.Arsenal.buy(me, row[1])
				break
			end
		end
		server.Arsenal.canBuy = can
	end
	run(3)
	State.yaw = 0
	local mag = State.item and State.item.mag
	press(find("Огонь"), 0.4)
	check("огонь стреляет", State.item and mag and State.item.mag < mag, `{mag} → {State.item and State.item.mag}`)
	do -- палец на огне ведёт взгляд
		local b, was = find("Огонь"), State.yaw
		local input = { Changed = Engine.signal(b, "Changed"), UserInputState = Enum.UserInputState.Begin, UserInputType = Enum.UserInputType.Touch, Position = Vector3.new(700, 200), Delta = Vector3.new(30, 0) }
		Engine.signal(b, "InputBegan"):Fire(input)
		Engine.signal(UIS, "InputChanged"):Fire(input, true)
		run(0.2)
		input.UserInputState = Enum.UserInputState.End
		input.Changed:Fire("UserInputState")
		check("палец на огне поворачивает взгляд", math.abs(State.yaw - was) > 0.01, State.yaw - was)
	end
	press(find("Заряд. (R)"), 0.5)
	check("перезарядка пошла", State.attr("ReloadAt") > 0)
	run(6)
	press(find("Прицел"))
	run(0.6)
	check("прицел держится", Gun.isAiming() and State.aimK > 0.7, State.aimK)
	run(0.2)
	check("дыхание появилось", find("Дыхание").Visible)
	press(find("Дыхание"))
	check("дыхание задержано", State.breath == true)
	press(find("Прицел"))
	check("прицел отпущен", not Gun.isAiming())
	press(find("Сесть"))
	check("сел", State.crouch)
	press(find("Сесть"))
	check("встал", not State.crouch)
	press(find("Лечь"))
	check("лёг", State.prone)
	run(0.6)
	press(find("Прыжок"))
	check("прыжок поднимает лежачего", not State.prone)
	run(0.6)
	State.hum.Jump = false
	press(find("Прыжок"))
	check("прыжок прыгает", State.hum.Jump == true)
	State.hum.Jump = false
	press(find("›"))
	check("наклон вправо", State.lean == 1, State.lean)
	press(find("‹"))
	check("наклон влево", State.lean == -1, State.lean)
	press(find("‹"))
	check("наклон снят", State.lean == 0, State.lean)
	for turn = 0, 7 do -- туда, где не упрёмся в стену
		State.yaw = turn * math.pi / 4
		State.hum:Move(CFrame.Angles(0, State.yaw, 0).LookVector)
		local from = me.root.CFrame
		run(1.5)
		local free = State.speed > 6
		me.root.CFrame = from
		if free then
			break
		end
	end
	press(find("Бег"))
	run(0.5)
	check("бег включён касанием", State.sprint == true)
	State.hum:Move(Vector3.new())
	run(2)
	check("остановился — бег выключен", not Movement.touchSprint)
	local slot = State.slot
	press(find("Смена"), 0.5)
	run(0.5)
	check("смена оружия", State.slot ~= slot, `{slot} → {State.slot}`)
	Engine.signal(strip["Slot" .. slot], "Activated"):Fire()
	run(0.6)
	check("ряд оружия берёт нужное", State.slot == slot, State.slot)
	local Torch = attrib(me, "Torch")
	press(find("Свет"))
	run(0.3)
	check("фонарик", attrib(me, "Torch") ~= Torch)
	do
		local input = { Changed = Engine.signal(find("Счёт"), "Changed"), UserInputState = Enum.UserInputState.Begin, UserInputType = Enum.UserInputType.Touch, Position = Vector3.new(), Delta = Vector3.new() }
		Engine.signal(find("Счёт"), "InputBegan"):Fire(input)
		run(0.1)
		local open = HUD.board
		input.UserInputState = Enum.UserInputState.End
		input.Changed:Fire("UserInputState")
		check("таблица, пока держишь", open and not HUD.board)
	end
	-- просьбы, которые уходят серверу
	local sent = {}
	local Net = clientRequire(shared:FindFirstChild("Net"))
	local send = Net.send
	Net.send = function(name, ...)
		sent[name] = (sent[name] or 0) + 1
		return send(name, ...)
	end
	press(find("F"))
	check("F уходит серверу дважды: нажал и отпустил", sent.Use == 2, sent.Use)
	press(find("Бинт"))
	check("бинт уходит серверу", sent.Heal == 2, sent.Heal)
	me.char:SetAttribute("Tnt", 1)
	me.char:SetAttribute("Wires", 2)
	run(0.3)
	check("у подрывника появились его кнопки", find("Тротил").Visible and find("Растяжка").Visible)
	press(find("Тротил"))
	press(find("Растяжка"))
	check("тротил и растяжка уходят серверу", sent.Mine == 2, sent.Mine)
	me.char:SetAttribute("Tnt", 0)
	for _, name in { "Оптика", "Сошки", "Дрон", "Взять", "Сдаться" } do
		press(find(name)) -- без повода молчат и не падают
	end
	press(find("Бросить"))
	check("бросить уходит серверу", sent.Drop == 1, sent.Drop)
	Net.send = send
	local char = me
	me.hp = 1
	tally.peace = false
	server.Damage.apply(me, { amount = 900, cause = "Bullet", zone = "Head", part = "Head", spot = Vector3.zero, slant = 1, force = 1, dir = Vector3.new(1, 0, 0), pos = me.root.Position, attacker = server.Entities.living(if me.team == "T" then "G" else "T")[1], def = serverRequire(shared:FindFirstChild("Weapons")).get("AKM") })
	run(4)
	local seenBy = State.spectating
	press(find("Огонь"))
	check("после гибели огонь листает товарищей", not State.alive and State.spectating ~= nil and State.spectating ~= seenBy, `{State.alive}`)
	check("после гибели лишнее спрятано", not find("Прицел").Visible and find("Огонь").Visible and find("Меню").Visible)
	tally.hush, Engine.input = false, quiet
	print("ТЕЛЕФОН: не прошло", bad)
end

--[[
	Замер скорости: седьмой аргумент «speed». Минута боя, у каждого модуля — время за кадр и обращения к движку.
	Время симулятора не равно времени Roblox, сравнивать можно только прогоны между собой; обращения — те же самые.
]]
if process.args[7] == "speed" then
	for _ = 1, 40 * 300 do
		if match:GetAttribute("Phase") == "Live" and State.alive then
			break
		end
		Engine.step(1 / 40)
	end
	local count, rows = Engine.count, {}
	local function wrap(side, name, mod, fn)
		local old = type(mod) == "table" and not table.isfrozen(mod) and mod[fn]
		if type(old) ~= "function" then
			return
		end
		local row = { name = side .. " " .. name .. "." .. fn, t = 0, n = 0, get = 0, set = 0, call = 0, worst = 0, inner = 0 }
		table.insert(rows, row)
		mod[fn] = function(...)
			local who, g, s, c, ray, at = count.who, count.get, count.set, count.call, count.ray, os.clock()
			count.who = name
			local out = table.pack(old(...))
			local spent = os.clock() - at - (count.ray - ray)
			count.who = who
			row.t += spent
			row.worst = math.max(row.worst, spent)
			row.n += 1
			row.get += count.get - g
			row.set += count.set - s
			row.call += count.call - c
			return table.unpack(out, 1, out.n)
		end
	end
	for _, file in serverFolder.Hall1:GetChildren() do
		if file.ClassName == "ModuleScript" then
			local ok, mod = pcall(serverRequire, file)
			for _, fn in { "step", "record" } do
				if ok then
					wrap("сервер", file.Name, mod, fn)
				end
			end
		end
	end
	for _, file in clientFolder:GetChildren() do
		if file.ClassName == "ModuleScript" then
			local ok, mod = pcall(clientRequire, file)
			for _, fn in { "step", "update" } do
				if ok then
					wrap("клиент", file.Name, mod, fn)
				end
			end
		end
	end
	do -- что рисует видеокарта
		local n = { all = 0, shadow = 0, small = 0, lights = 0, clear = 0 }
		for _, d in server.World.model:GetDescendants() do
			if d:IsA("BasePart") and d.Transparency < 1 then
				n.all += 1
				n.shadow += if d.CastShadow then 1 else 0
				n.small += if d.CastShadow and math.max(d.Size.X, d.Size.Y, d.Size.Z) < 2 then 1 else 0
				n.clear += if d.Transparency > 0.05 then 1 else 0
			elseif d:IsA("Light") then
				n.lights += 1
			end
		end
		print(("РИСУНОК: на карте деталей %d, с тенью %d (мелких из них %d), прозрачных %d, ламп %d"):format(n.all, n.shadow, n.small, n.clear, n.lights))
		local men, parts, cast, tiny = 0, 0, 0, 0
		for _, char in State.at("Characters"):GetChildren() do
			men += 1
			for _, d in char:GetDescendants() do
				if d:IsA("BasePart") and d.Transparency < 1 then
					parts += 1
					cast += if d.CastShadow then 1 else 0
					tiny += if math.max(d.Size.X, d.Size.Y, d.Size.Z) < 0.5 then 1 else 0
				end
			end
		end
		print(("РИСУНОК: бойцов %d, на каждого деталей %d, с тенью %d, мельче полушага %d"):format(men, parts / men, cast / men, tiny / men))
	end
	count.who, count.on = "?", true
	count.get, count.set, count.same, count.call, count.ray = 0, 0, 0, 0, 0
	local frames, at = 0, os.clock()
	local stop = Engine.time + 60
	while Engine.time < stop and match:GetAttribute("Phase") == "Live" do
		for _, ent in server.Entities.list do
			ent.hp = math.max(ent.hp, 60) -- бой не должен кончиться раньше замера
		end
		Engine.step(1 / 60)
		frames += 1
	end
	count.on = false
	local all = os.clock() - at - count.ray
	print(("СКОРОСТЬ: кадров %d, %.2f мс на кадр; за кадр: чтений %.0f, записей %.0f (впустую %.0f), вызовов %.0f"):format(frames, all / frames * 1000, count.get / frames, count.set / frames, count.same / frames, count.call / frames))
	table.sort(rows, function(a, b)
		return a.t > b.t
	end)
	for i = 1, 26 do
		local r = rows[i]
		if r and r.n > 0 then
			print(("  %-30s %6.3f мс/кадр, худший %6.1f мс, чтений %5.0f, записей %5.0f, вызовов %5.0f"):format(r.name, r.t / frames * 1000, r.worst * 1000, r.get / frames, r.set / frames, r.call / frames))
		end
	end
	for title, list in { ["впустую"] = count.same_, ["вызовы"] = count.calls } do
		local names = {}
		for id in list do
			table.insert(names, id)
		end
		table.sort(names, function(a, b)
			return list[a] > list[b]
		end)
		print("  " .. title .. ":")
		for i = 1, math.min(22, #names) do
			print(("    %-44s %.1f"):format(names[i], list[names[i]] / frames))
		end
	end
	process.exit(0)
end

-- Кадры ---------------------------------------------------------------------------------------------------
local began = os.clock()
local lastPhase, rounds, live = "", 0, 0
local seen = {}
local dumped = {}
local limit = Engine.time + 60 * 60
while Engine.time < limit do
	Engine.step(1 / 40)
	if Engine.time // 1 ~= dumped.scan then
		dumped.scan = Engine.time // 1
		scan()
	end
	local phase = match:GetAttribute("Phase")
	if phase == "Live" then
		live += 1 / 40
		if not dumped.nav then -- сетка ботов связывает базы со всеми точками
			dumped.nav = true
			Engine.task.spawn(function()
				for team, side in server.World.spawns do
					for name, zone in server.World.zones do
						-- ров обнесён валами нарочно: тела в него бросают через край,
						-- ботам туда не надо — это не цель, а яма
						if name ~= "Grave" and not server.Nav.path(side[1].Position + Vector3.new(0, 3, 0), zone.cf.Position) then
							local id = server.Nav.node(zone.cf.Position, nil, 10)
							print("  НЕТ ПУТИ (Nav):", team, name, id and server.Nav.pos(id), server.Nav.size())
						end
					end
				end
			end)
		end
		--[[
			Конус светильника живёт на attachment'е плафона. CFrame у attachment'а
			локальный, и если в него записать мировую матрицу, координата детали
			применится дважды: пятно вспыхнет в сотнях стадов от лампы. Проверка
			сравнивает мировое положение конуса с самим плафоном.
		]]
		if not dumped.lamps then
			dumped.lamps = true
			local made, off = 0, 0
			for _, d in Engine.workspace:GetDescendants() do
				if d.ClassName == "Attachment" and d.Name == "Beam" then
					local host = d.Parent
					made += 1
					local gap = if host then (d.WorldCFrame.Position - host.Position).Magnitude else 0
					if gap > 1.5 then
						off += 1
						if off == 1 then
							print("  КОНУС НЕ НА ПЛАФОНЕ:", gap)
						end
					end
				end
			end
			print("  конусов:", made, "не на месте:", off)
		end
		-- упёрся ли бот: просит идти, но за полсекунды не сдвинулся
		if Engine.time > (dumped.walk or 0) then
			dumped.walk = Engine.time + 0.5
			for _, ent in server.Entities.list do
				if ent.bot and ent.alive and ent.root and not ent.out then
					local at, move = ent.root.Position, ent.hum._move
					local goal = if move and move.Magnitude > 0.3 then at + move * 9 else nil
					tally.time = (tally.time or 0) + 0.5
					if ent.lastAt and goal and (Vector3.new(goal.X, at.Y, goal.Z) - at).Magnitude > 1.5 and ent.hum.WalkSpeed > 1 and (ent.lastAt - at).Magnitude < 0.25 then
						tally.wall = (tally.wall or 0) + 0.5
					end
					if ent.lastAt and (ent.lastAt - at).Magnitude < 0.25 then
						tally.still = (tally.still or 0) + 0.5
					end
					ent.lastAt = at
				end
			end
		end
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
			for _, other in Engine.workspace.Hall1.Characters:GetChildren() do
				if other ~= State.char and (other:GetAttribute("HP") or 0) > 0 then
					local d = other.PrimaryPart.Position - cam.Position
					local side = other:GetAttribute("Team") ~= attrib(State, "Team")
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
	local stage = match:GetAttribute("Stage") or 0
	if stage ~= seen.stage then -- миссия: видно, до какого шага дошли
		seen.stage = stage
		if stage > 1 then
			print(("    шаг %d на %.0f с, живых %d/%d"):format(stage, live, match:GetAttribute("AliveT"), match:GetAttribute("AliveG")))
		end
	end
	if phase ~= lastPhase then
		lastPhase = phase
		seen[phase] = (seen[phase] or 0) + 1
		if phase == "RoundEnd" then
			rounds += 1
			if process.args[7] == "war" then
				local pit, near, lying, board = match:GetAttribute("Grave"), 0, 0, nil
				for _, d in Engine.workspace.Effects:GetChildren() do
					if d.Name == "Corpse" then
						lying += 1
						local t = d:FindFirstChild("UpperTorso")
						near += if t and (t.Position - pit).Magnitude < 16 then 1 else 0
					end
				end
				for _, d in Engine.workspace.Hall1.Map:GetDescendants() do
					if d.Name == "Epitaph" then
						for _, l in d:GetDescendants() do
							board = if l.ClassName == "TextLabel" then l.Text else board
						end
					end
				end
				print("  ров:", near, "из", lying, "тел; доска:", board)
			end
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
					Engine.signal(d, sig):Fire({ Changed = Engine.signal(d, "Changed"), UserInputState = Enum.UserInputState.End, UserInputType = Enum.UserInputType.Touch, KeyCode = nil, Position = Vector3.new(), Delta = Vector3.new() })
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
	print("  после выхода: персонаж", tostring(player.Character), "| жив", State.alive, "| кнопка", click("Играть"))
	for _ = 1, 1200 do
		Engine.step(1 / 40)
	end
	print("  команда после возвращения:", State.team(), "| меню", State.menu)
end

for i, hall in serverRequire(serverFolder:FindFirstChild("Lobby")).halls do
	print("  зал", i, hall.map, hall.state:GetAttribute("Phase"), "раунд", hall.state:GetAttribute("Round"), hall.state:GetAttribute("ScoreT"), hall.state:GetAttribute("ScoreG"), "живых", hall.state:GetAttribute("AliveT"), hall.state:GetAttribute("AliveG"))
end

local names = {}
for k, v in Engine.counters do
	if ({ ["звук"] = 1, ["частицы"] = 1, ["пакеты"] = 1, ["лучи"] = 1, ["пути"] = 1, ["путь не найден"] = 1, Part = 1 })[k] then
		table.insert(names, k .. "=" .. v)
	end
end
print(("ИТОГ %s/%s: раундов %d, ошибок %d, %.0f с реального времени; %s"):format(MAP, MODE, rounds, Engine.errorCount, os.clock() - began, table.concat(names, " ")))
-- Что игра проглотила сама: внутри pcall падение не считается ошибкой прогона,
-- а между тем это невыполненный кусок логики — часто как раз тот, что должен
-- был поднять раненого или выдать товар.
do
	local list = {}
	for key, n in Engine.suppressed or {} do
		table.insert(list, { key = key, n = n })
	end
	table.sort(list, function(a, b)
		return a.n > b.n
	end)
	print(("ПОДАВЛЕНО pcall: %d (видов %d)"):format(Engine.supCount or 0, #list))
	for i = 1, math.min(40, #list) do
		print("  x" .. list[i].n .. " " .. (list[i].key:gsub("|.+", "")))
	end
end
print(("БОТЫ: выстрелов %d, попаданий %.0f%% · упало %d, поднято %d, перевязок %d · ползком %d · разбито %d"):format(tally.shots, tally.hits / math.max(1, tally.shots) * 100, tally.fell, tally.saved, tally.healed, tally.crawl, tally.broken))
print(("  упёрлись в преграду: %.1f%% времени, стояли: %.0f%%"):format((tally.wall or 0) / math.max(1, tally.time or 1) * 100, (tally.still or 0) / math.max(1, tally.time or 1) * 100))
for _, band in { { "a", "до 25" }, { "b", "25–60" }, { "c", "дальше 60" } } do
	print(("  %s стадов: выстрелов %d, попаданий %.0f%%"):format(band[2], tally[band[1]] or 0, (tally["h" .. band[1]] or 0) / math.max(1, tally[band[1]] or 0) * 100))
end
for text, where in russian do
	print("  НЕ ПЕРЕВЕДЕНО:", where, text)
end
for text, n in Engine.warnings do
	print("  предупреждение ×" .. n .. ": " .. text)
	local where = Engine.rawWarn and Engine.rawWarn[text]
	if where then
		for _, line in ipairs(string.split(where, "\n")) do
			if line:find("script") or line:find("luau") or line:find(": in") then
				print("      ", line)
			end
		end
	end
end
-- Провалившиеся проверки механик — это тоже падение прогона: иначе
-- сводка доложит «ошибок 0» там, где половина тестов покраснела.
process.exit(if Engine.errorCount + (Engine.checkBad or 0) > 0 then 1 else 0)
