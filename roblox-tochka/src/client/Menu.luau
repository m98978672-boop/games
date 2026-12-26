--[[
	Лобби: сцена с двумя бойцами, выбор режима, карты и стороны, витрина оружия,
	статистика и настройки. Открывается на входе и по M во время матча.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Maps = require(Shared.Maps)
local Rig = require(Shared.Rig)
local Pose = require(Shared.Pose)
local Weapons = require(Shared.Weapons)
local GunModels = require(Shared.GunModels)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local Cam = require(script.Parent.Cam)
local FX = require(script.Parent.FX)
local Preview = require(script.Parent.Preview)
local ShopMenu = require(script.Parent.ShopMenu)
local Minimap = require(script.Parent.Minimap)

local Lang = require(Shared.Lang)
local Poll = require(script.Parent.Poll)
local Tutor = require(script.Parent.Tutor)
local Desk = require(script.Parent.Desk)

local Menu = {}

local C, F = UI.C, UI.F
local root, screen, panel
local tabs, pages = {}, {}
local current = "Play"
local stats = { wins = 0, matches = 0, kills = 0, deaths = 0, heads = 0 }
local stage: any
local actors = {}
local show = { id = "AKM", parts = {} :: { any }, model = nil :: any, scale = 1.7 }
local wantCam, wantFov = CFrame.new(0, 600, 0), 50
local drawnAt = 0

-- Пишет свойство, только если оно и правда другое: меню почти всё время стоит на месте
local shown: { [any]: any } = setmetatable({}, { __mode = "k" }) :: any
local function put(item: any, props: { [string]: any })
	local last = shown[item]
	if not last then
		last = {}
		shown[item] = last
	end
	for name, value in props do
		if last[name] ~= value then
			last[name] = value
			item[name] = value
		end
	end
end

local function button(parent, x, y, w, h, text, size, props, fn)
	props = props or {}
	props.Position, props.Size, props.Text, props.TextSize, props.Parent = UDim2.fromOffset(x, y), UDim2.fromOffset(w, h), text, size, parent
	props.BackgroundTransparency = props.BackgroundTransparency or 0
	props.BackgroundColor3 = props.BackgroundColor3 or C.raised
	local b = UI.new("TextButton", props)
	b.MouseEnter:Connect(function()
		Audio.ui("hover")
	end)
	b.Activated:Connect(function()
		Audio.ui("click")
		fn(b)
		drawnAt = 0 -- ответ на нажатие виден сразу
	end)
	return b
end

-- Сцена -----------------------------------------------------------------------------

local spots: { [string]: CFrame } = {}
local function marker(name: string): CFrame
	if spots[name] then
		return spots[name]
	end
	local markers = stage and stage:FindFirstChild("Markers")
	local part = markers and markers:FindFirstChild(name) :: BasePart?
	if part then
		spots[name] = part.CFrame
	end
	return if part then part.CFrame else CFrame.new(0, 600, 0)
end

local function buildActor(team: string, vest: string, gunId: string, at: CFrame, seed: number)
	local char = Rig.build({ Name = "Витрина", Team = team, Vest = vest, Seed = seed })
	local hum = char:FindFirstChildOfClass("Humanoid")
	if hum then
		hum:Destroy()
	end
	for _, d in char:GetDescendants() do
		if d:IsA("Motor6D") then
			d:Destroy()
		end
	end
	local gun = GunModels.world(gunId)
	local pts = GunModels.points(gunId)
	local hand = char:FindFirstChild("RightHand") :: BasePart
	if gun.PrimaryPart and hand then -- без ствола или без кисти боец стоит и так
		local weld = Instance.new("Weld")
		weld.Part0 = hand
		weld.Part1 = gun.PrimaryPart
		weld.C0 = (CFrame.new(pts.right) * Pose.HandRight):Inverse()
		weld.Parent = gun.PrimaryPart
	end
	gun.Parent = char
	for name in Rig.Sizes do
		local part = char:FindFirstChild(name) :: BasePart?
		if part then
			part.Anchored = true
		end
	end
	for _, d in char:GetDescendants() do
		if d:IsA("BasePart") then
			d.CanCollide, d.CanQuery, d.CanTouch = false, false, false
			d.CastShadow = d.CastShadow and d.Size.Magnitude > 1.1 -- тень мелочи не видна, а считается у каждой лампы
		end
	end
	char.Parent = FX.Folder
	local joints = {}
	for name in Rig.Sizes do
		joints[name] = char:FindFirstChild(name)
	end
	table.insert(actors, { char = char, joints = joints, at = at * CFrame.new(0, 3, 0), pts = pts, seed = seed })
end

-- Бойцы на сцене только дышат: тридцать поз в секунду, все детали одним вызовом
local moved: { BasePart }, places: { CFrame } = {}, {}
local function stepActors()
	local t = os.clock()
	table.clear(moved)
	table.clear(places)
	for _, a in actors do
		local pose = Pose.solve({ t = t + a.seed * 4, ready = 0.12 + math.sin(t * 0.3 + a.seed) * 0.05, gun = a.pts, pitch = math.sin(t * 0.4 + a.seed) * 0.04, stress = 0 })
		for name, cf in pose do
			local part = a.joints[name]
			if part then
				table.insert(moved, part)
				table.insert(places, a.at * cf)
			end
		end
	end
	workspace:BulkMoveTo(moved, places, Enum.BulkMoveMode.FireCFrameChanged)
end

local function showGun(id: string)
	show.id = id
	if show.model then
		show.model:Destroy()
		show.model = nil
	end
	if not Weapons.get(id) then
		return
	end
	local def = Weapons.get(id)
	local model, parts = GunModels.view(id, if def.Optic and def.Optic.Default then def.Optic.Kind else nil)
	show.scale = if def.Class == "Grenade" or def.Class == "Medic" then 6 else 1.7
	for _, p in parts do
		p.part.Size = p.size * show.scale
		p.part.CastShadow = p.part.Size.Magnitude > 0.9
	end
	model.Parent = FX.Folder
	show.model, show.parts = model, parts
end

local function stepGun()
	if not show.model then
		return
	end
	local pts = GunModels.points(show.id)
	local mid = if pts.grenade then CFrame.identity else CFrame.new(0, 0.1, -pts.muzzle.Z * 0.5 * 1.7 * 0.62)
	local at = marker("GunSpot") * CFrame.Angles(0, os.clock() * 0.45, 0) * CFrame.Angles(math.rad(6), 0, 0) * mid
	table.clear(moved)
	table.clear(places)
	for _, p in show.parts do
		table.insert(moved, p.part)
		table.insert(places, at * CFrame.new(p.cf.Position * show.scale) * p.cf.Rotation)
	end
	workspace:BulkMoveTo(moved, places, Enum.BulkMoveMode.FireCFrameChanged)
end

-- Вкладка «Играть» -----------------------------------------------------------------------

local play = { modes = {}, cards = {}, sides = {}, live = {} } :: any
local picked = { mode = "Bomb", maps = {} :: { [string]: { [string]: boolean } }, team = "Auto", code = "", focus = nil :: string? }
local INK, LIT = Color3.fromRGB(24, 18, 12), Color3.fromRGB(62, 58, 48)

local function wanted(): { [string]: boolean }
	picked.maps[picked.mode] = picked.maps[picked.mode] or {}
	return picked.maps[picked.mode]
end

-- Редкая карта видна, только пока открыта. Возвращает оставшиеся секунды
local function filmLeft(id: string): number
	return (State.player:GetAttribute("Film_" .. id) or 0) - State.now()
end

local function lobbyCount(name: string): number
	return State.lobby:GetAttribute(name) or 0
end

-- Сколько людей на карте: ждут её плюс уже играют там, куда можно войти
local function people(mode: string, map: string): number
	return lobbyCount(`W_{mode}_{map}`) + lobbyCount(`P_{mode}_{map}`)
end

local function seeking(): boolean
	return (State.player:GetAttribute("Seek") or "") ~= ""
end

local function send()
	local list = {}
	for id in wanted() do
		table.insert(list, id)
	end
	Net.send("Search", picked.mode, list, picked.team, picked.code)
end

local function drawCards()
	local list = {}
	for _, id in Maps.pool(picked.mode) do
		if not Maps.get(id).Film or filmLeft(id) > 0 then
			table.insert(list, id)
		else
			wanted()[id] = nil
		end
	end
	local sign = table.concat(list, ",")
	if play.sign == sign then
		return
	end
	play.sign = sign
	for _, card in play.cards do
		card.b.Visible = false
	end
	for i, id in list do
		local card = play.cards[id]
		if not card then
			local map = Maps.get(id)
			local b = button(play.grid, 0, 0, 220, 192, "", 1, { ClipsDescendants = true, Stroke = { C.line, 2 } }, function()
				if not seeking() then
					local want = wanted()
					want[id] = if want[id] then nil else true
				end
				picked.focus = id
			end)
			b.MouseEnter:Connect(function()
				picked.focus = id
				drawnAt = 0
			end)
			local view = Minimap.new(b, 0, 0, 220, 128)
			Minimap.show(view, id, 48)
			UI.text(b, 12, 131, 208, 32, map.Name, 24, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
			local tick = UI.text(b, 182, 8, 30, 30, "✓", 24, { FontFace = F.bold, BackgroundTransparency = 0, BackgroundColor3 = C.T, TextColor3 = INK, TextXAlignment = Enum.TextXAlignment.Center, ZIndex = 35, Visible = false })
			local film = UI.text(b, 0, 98, 220, 30, "", 17, { BackgroundTransparency = 0.25, BackgroundColor3 = C.black, TextColor3 = C.red, TextXAlignment = Enum.TextXAlignment.Center, ZIndex = 35, Visible = map.Film == true })
			card = { b = b, tick = tick, film = film, rare = map.Film == true, n = UI.text(b, 12, 162, 208, 26, "", 18, { TextColor3 = C.dim }) }
			play.cards[id] = card
		end
		card.b.LayoutOrder = i
		card.b.Visible = true
	end
	if not table.find(list, picked.focus) then
		picked.focus = list[1]
	end
end

local function choose(mode: string)
	if seeking() then
		Net.send("Search", "", {}, "", "")
	end
	picked.mode = mode
	picked.focus = next(wanted())
	drawCards()
	play.scroll.CanvasPosition = Vector2.zero
end

local function buildPlay()
	local small = UI.compact
	-- лист во всю высоту: режимы сверху, под ними карты, справа — выбранная карта и «Играть»
	local left, top = if small then 452 else 500, if small then 12 else 40
	local page = UI.new("Frame", { Name = "PlayPage", Position = UDim2.fromOffset(left, top), Size = UDim2.new(1, -left - (if small then 16 else 50), 1, -top * 2), BackgroundColor3 = C.back, BackgroundTransparency = 0.16, Visible = false, Parent = root })
	play.page = page
	local side = if small then 330 else 396
	local modes = UI.new("ScrollingFrame", { Position = UDim2.fromOffset(16, 14), Size = UDim2.new(1, -32, 0, 84), BackgroundTransparency = 1, ScrollBarThickness = 4, ScrollingDirection = Enum.ScrollingDirection.X, AutomaticCanvasSize = Enum.AutomaticSize.X, CanvasSize = UDim2.new(), List = { "x", 8 }, Parent = page })
	for i, id in Maps.ModeOrder do
		local def = Maps.Modes[id]
		local b = button(modes, 0, 0, 176, 76, "", 1, { LayoutOrder = i }, function()
			choose(id)
		end)
		UI.box(b, 0, 71, 176, 5, { Name = "Mark", BackgroundColor3 = C.T })
		UI.text(b, 14, 8, 150, 32, def.Name, 25, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
		local tag = UI.text(b, 14, 40, 80, 24, def.Tag, 18, { TextColor3 = C.dim })
		play.modes[id] = { b = b, tag = tag, n = UI.text(b, 94, 40, 68, 24, "", 18, { FontFace = F.mono, TextColor3 = C.T, TextXAlignment = Enum.TextXAlignment.Right }) }
	end

	-- карты
	play.about = UI.text(page, 16, 106, 0, 46, "", 18, { Size = UDim2.new(1, -side - 48, 0, 46), TextColor3 = C.dim, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top })
	play.head = UI.text(page, 16, 158, 0, 40, "", 22, { Size = UDim2.new(1, -side - 300, 0, 40), FontFace = F.bold })
	play.any = button(page, 0, 0, 232, 38, "Любая карта", 19, { FontFace = F.bold }, function()
		if not seeking() then
			table.clear(wanted())
		end
	end)
	play.any.AnchorPoint, play.any.Position = Vector2.new(1, 0), UDim2.new(1, -side - 32, 0, 158)
	-- все сразу: искать матч по всему режиму, а не по одной карте
	play.all = button(page, 0, 0, 232, 38, "Выбрать все", 19, { FontFace = F.bold }, function()
		if seeking() then
			return
		end
		local want = wanted()
		for _, id in Maps.pool(picked.mode) do
			if not Maps.get(id).Film or filmLeft(id) > 0 then
				want[id] = true
			end
		end
	end)
	play.all.AnchorPoint, play.all.Position = Vector2.new(1, 0), UDim2.new(1, -side - 32 - 242, 0, 158)
	play.scroll = UI.new("ScrollingFrame", { Position = UDim2.fromOffset(16, 206), Size = UDim2.new(1, -side - 48, 1, -222), BackgroundTransparency = 1, ScrollBarThickness = 8, ScrollBarImageColor3 = C.line, AutomaticCanvasSize = Enum.AutomaticSize.Y, CanvasSize = UDim2.new(), Parent = page })
	play.grid = play.scroll
	local grid = Instance.new("UIGridLayout")
	grid.CellSize, grid.CellPadding = UDim2.fromOffset(220, 192), UDim2.fromOffset(10, 10)
	grid.SortOrder = Enum.SortOrder.LayoutOrder
	grid.Parent = play.scroll
	UI.new("UIPadding", { PaddingLeft = UDim.new(0, 2), PaddingTop = UDim.new(0, 2), PaddingBottom = UDim.new(0, 2), Parent = play.scroll })

	-- правый столбец сверху вниз: вид, имя, рассказ, идущие матчи; снизу: сторона, подпись, кнопка
	local col = UI.new("Frame", { Position = UDim2.new(1, -side - 16, 0, 106), Size = UDim2.new(0, side, 1, -122), BackgroundTransparency = 1, Parent = page })
	local viewH = if small then 150 else 290
	play.mini = Minimap.new(col, 0, 0, side, viewH)
	play.open = button(col, side - 146, viewH - 40, 146, 40, "Крупнее", 18, { FontFace = F.bold, ZIndex = 35, BackgroundTransparency = 0.15 }, function()
		play.sheet.Visible = true
	end)
	play.name = UI.text(col, 0, viewH + 8, side - 110, 34, "", 28, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
	play.wait = UI.text(col, side - 170, viewH + 8, 170, 34, "", 18, { TextColor3 = C.T, TextXAlignment = Enum.TextXAlignment.Right })
	play.info = UI.text(col, 0, viewH + 44, side, if small then 46 else 92, "", 17, { TextColor3 = C.dim, TextWrapped = true, TextTruncate = Enum.TextTruncate.AtEnd, TextYAlignment = Enum.TextYAlignment.Top })
	local rows = UI.new("Frame", { Position = UDim2.fromOffset(0, viewH + 142), Size = UDim2.new(1, 0, 0, 170), BackgroundTransparency = 1, Visible = not small, Parent = col })
	UI.text(rows, 0, 0, side, 26, "Идут сейчас", 19, { FontFace = F.bold })
	play.none = UI.text(rows, 0, 28, side, 26, "Пока ни одного матча", 17, { TextColor3 = C.dim })
	for i = 1, 3 do
		local b = button(rows, 0, 28 + (i - 1) * 46, side, 42, "", 1, {}, function()
			local row = play.live[i].row
			if row and row.open then
				Net.send("Join", i)
			end
		end)
		play.live[i] = { b = b, text = UI.text(b, 12, 0, side - 120, 42, "", 17, { TextTruncate = Enum.TextTruncate.AtEnd }), go = UI.text(b, side - 112, 0, 100, 42, "", 18, { FontFace = F.bold, TextColor3 = C.T, TextXAlignment = Enum.TextXAlignment.Right }) }
	end

	local foot = UI.new("Frame", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1), Size = UDim2.new(1, 0, 0, if small then 226 else 246), BackgroundTransparency = 1, Parent = col })
	play.code = UI.new("TextBox", { Position = UDim2.fromOffset(0, 0), Size = UDim2.fromOffset(side, 42), PlaceholderText = "Слово для друга (одно на двоих)", TextSize = 19, BackgroundTransparency = 0, BackgroundColor3 = C.raised, ClearTextOnFocus = false, Pad = { 12, 0 }, TextXAlignment = Enum.TextXAlignment.Left, Parent = foot })
	play.code.FocusLost:Connect(function()
		picked.code = play.code.Text:sub(1, 40)
	end)
	play.sideHead = UI.text(foot, 0, 4, side, 30, "Сторона", 20, { FontFace = F.bold })
	local third = (side - 12) / 3
	for i, t in { { "T", Config.Teams.T.Name, C.T }, { "Auto", "Любая", C.text }, { "G", "Правительство", C.G } } do
		play.sides[t[1]] = button(foot, (i - 1) * (third + 6), 48, third, 42, t[2], if small then 17 else 18, { FontFace = F.bold, TextColor3 = t[3], TextTruncate = Enum.TextTruncate.AtEnd }, function()
			if not seeking() then
				picked.team = t[1]
			end
		end)
	end
	play.note = UI.text(foot, 0, 94, side, 48, "", 18, { TextColor3 = C.dim, TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Center })
	play.go = button(foot, 0, 0, side, 92, "Играть", 42, { FontFace = F.bold, BackgroundColor3 = C.T, TextColor3 = INK }, function()
		if State.hall() ~= 0 then
			Menu.open(false)
		elseif seeking() then
			Net.send("Search", "", {}, "", "")
		else
			picked.code = play.code.Text:sub(1, 40)
			send()
		end
	end)
	play.go.AnchorPoint, play.go.Position = Vector2.new(0, 1), UDim2.fromScale(0, 1)

	-- вид сверху во весь экран
	play.sheet = UI.new("TextButton", { Size = UDim2.new(3, 0, 3, 0), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = C.back, BackgroundTransparency = 0.12, Text = "", Visible = false, ZIndex = 40, Parent = root })
	local w, h = if small then 1040 else 1240, if small then 540 else 800
	local card = UI.new("Frame", { Size = UDim2.fromOffset(w, h + 100), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, ZIndex = 41, Parent = play.sheet })
	play.large = Minimap.new(card, 0, 50, w, h)
	play.caption = UI.text(card, 0, 0, w, 44, "", 32, { FontFace = F.bold })
	UI.text(card, 0, h + 60, w, 30, "T — база мятежников, П — база правительства, A и Б — точки. Нажмите, чтобы закрыть", 20, { TextColor3 = C.dim })
	play.sheet.Activated:Connect(function()
		play.sheet.Visible = false
	end)
end

local function paint(b, on: boolean)
	put(b, { BackgroundColor3 = if on then LIT else C.raised, BackgroundTransparency = if on then 0 else 0.25 })
	local mark = b:FindFirstChild("Mark")
	if mark then
		put(mark, { Visible = on })
	end
end

-- Строка справочника: режим|карта|счёт|счёт|людей|свободно
local function readLive(): { any }
	local out = {}
	for _, kind in { "Here", "Far" } do
		for i = 1, if kind == "Here" then 6 else 12 do
			local text = State.lobby:GetAttribute(kind .. i)
			if type(text) == "string" then
				local v = text:split("|")
				table.insert(out, { mode = v[1], map = v[2], t = v[3], g = v[4], n = tonumber(v[5]) or 0, free = tonumber(v[6]) or 0, here = kind == "Here", open = kind == "Here" and (tonumber(v[6]) or 0) > 0 and State.hall() == 0 })
			end
		end
	end
	return out
end

local function clockText(s: number): string
	return UI.clock(math.max(0, s))
end

local function stepPlay()
	local now = os.clock()
	if now - drawnAt < 0.25 then
		return -- цифры не меняются чаще
	end
	drawnAt = now
	drawCards()
	local def = Maps.Modes[picked.mode]
	local want = wanted()
	local search = seeking()
	for id, item in play.modes do
		paint(item.b, id == picked.mode)
		local n = lobbyCount(`W_{id}_All`)
		for _, map in Maps.pool(id) do
			n += lobbyCount(`P_{id}_{map}`)
		end
		put(item.n, { Text = tostring(n) })
		put(item.n, { TextColor3 = if n > 0 then C.T else C.dim })
		if id == "Story" then -- миссии открыты не всегда: вкладка сама говорит, что пора
			local open = false
			for _, map in Maps.Film do
				open = open or filmLeft(map) > 0
			end
			put(item.tag, { Text = Lang.t(if open then "открыта" else "закрыта") })
			put(item.tag, { TextColor3 = if open then C.red else C.dim })
		end
	end
	local chosen, shown = 0, 0
	for id, card in play.cards do
		if card.b.Visible then
			shown += 1
			local on = want[id] == true
			chosen += if on then 1 else 0
			paint(card.b, on)
			put(card.b.UIStroke, { Color = if on then C.T elseif picked.focus == id then C.dim else C.line })
			put(card.tick, { Visible = on })
			local n = people(picked.mode, id)
			put(card.n, { Text = Lang.f(if def.Open then "Играют и ждут: %d" else "Ждут: %d", n) })
			put(card.n, { TextColor3 = if n > 0 then C.T else C.dim })
			if card.rare then
				put(card.film, { Text = Lang.f("Исчезнет через %s", clockText(filmLeft(id))) })
			end
		end
	end
	put(play.about, { Text = Lang.t(def.Info) })
	put(play.head, { Text = if chosen > 0 then Lang.f("Выбрано карт: %d", chosen) elseif picked.mode == "Story" and play.sign == "" then Lang.t("Редкие карты появятся сами, на 25 минут") else Lang.t("Карты: подойдёт любая") })
	paint(play.any, chosen == 0)
	paint(play.all, shown > 0 and chosen == shown) -- «выбрать все» горит, когда взято всё
	for id, b in play.sides do
		paint(b, id == picked.team)
	end
	put(play.code, { Visible = picked.mode == "Duel" })
	put(play.sideHead, { Visible = not play.code.Visible })

	local focus = Maps.get(picked.focus)
	put(play.name, { Text = if focus then Lang.t(focus.Name) else "" })
	put(play.caption, { Text = play.name.Text })
	put(play.info, { Text = if focus then Lang.t(focus.Info) else "" })
	put(play.wait, { Text = if focus then Lang.f("Ждут: %d", people(picked.mode, picked.focus)) else "" })
	Minimap.show(play.mini, picked.focus)
	if play.sheet.Visible then
		Minimap.show(play.large, picked.focus)
	end

	local live = readLive()
	put(play.none, { Visible = #live == 0 })
	for i, item in play.live do
		local row = live[i]
		item.row = row
		put(item.b, { Visible = row ~= nil })
		if row then
			local map, mode = Maps.get(row.map), Maps.Modes[row.mode]
			put(item.text, { Text = Lang.f("%s, %s  %s : %s · игроков %d", Lang.t(mode and mode.Name or ""), Lang.t(map and map.Name or ""), row.t, row.g, row.n) })
			put(item.go, { Text = if row.open then Lang.t("Войти") else "" })
		end
	end

	put(play.go, { BackgroundColor3 = if search then C.raised else C.T })
	put(play.go, { TextColor3 = if search then C.text else INK })
	if State.hall() ~= 0 then
		local map = Maps.get(State.match:GetAttribute("Map"))
		put(play.go, { Text = Lang.t("Вернуться в бой") })
		put(play.note, { Text = Lang.f("Идёт матч: %s, счёт %d : %d", map and Lang.t(map.Name) or "—", State.match:GetAttribute("ScoreT") or 0, State.match:GetAttribute("ScoreG") or 0) })
	elseif search then
		local ends = State.player:GetAttribute("SeekEnds") or 0
		local got = State.player:GetAttribute("SeekGot") or 1
		local note = Lang.t(State.player:GetAttribute("SeekNote") or "")
		put(play.go, { Text = Lang.f("Поиск %s", clockText(State.now() - (State.player:GetAttribute("SeekAt") or State.now()))) })
		put(play.note, { Text = if ends > 0 then Lang.f("%s. Нас %d, старт через %s", note, got, clockText(ends - State.now())) else note })
	else
		put(play.go, { Text = Lang.t("Играть") })
		put(play.note, { Text = Lang.f("Игроков в сети: %d", math.max(1, lobbyCount("Online"))) })
	end
end

-- Вкладка «Арсенал» ----------------------------------------------------------------------------

local arsenal = { team = "T", cat = 2, rows = {} }

local BARS = {
	{ "Урон", function(d)
		return d.Damage / 125
	end },
	{ "Темп", function(d)
		return d.Rpm / 1050
	end },
	{ "Точность", function(d)
		return 1 - math.clamp(d.Aim / 0.95, 0, 0.95)
	end },
	{ "Пробитие", function(d)
		return d.Pen / 3.4
	end },
	{ "Подвижность", function(d)
		return (d.Weight - 0.72) / 0.28
	end },
}

local function refreshArsenal()
	for _, row in arsenal.rows do
		row:Destroy()
	end
	table.clear(arsenal.rows)
	local ids = Weapons.Order[arsenal.team][arsenal.cat]
	if not table.find(ids, show.id) then
		show.id = ids[1]
	end
	for i, id in ids do
		local def = Weapons.any(id)
		local on = id == show.id
		local b = button(arsenal.list, 0, (i - 1) * 56, 640, 50, "", 1, { BackgroundColor3 = if on then Color3.fromRGB(62, 58, 48) else C.raised, BackgroundTransparency = if on then 0 else 0.25 }, function()
			showGun(id)
			refreshArsenal()
		end)
		UI.text(b, 18, 0, 420, 50, def.Name, 23, { FontFace = F.bold })
		UI.text(b, 440, 0, 180, 50, if def.Price == 0 then "бесплатно" else def.Price .. " $", 20, { TextXAlignment = Enum.TextXAlignment.Right, TextColor3 = C.dim })
		table.insert(arsenal.rows, b)
	end
	local def = Weapons.any(show.id)
	arsenal.name.Text = Lang.t(def.Name)
	arsenal.info.Text = Lang.t(def.Info)
	for i, bar in arsenal.bars do
		local gun = not def.IsVest and def.Class ~= "Grenade" and def.Class ~= "Medic"
		bar.frame.Visible = gun
		if gun then
			UI.tween(bar.fill, 0.25, { Size = UDim2.fromScale(math.clamp(BARS[i][2](def), 0.03, 1), 1) })
		end
	end
	arsenal.spec.Text = if def.IsVest then Lang.f("Держит спереди: %s · со спины: %s%s", Lang.t(Weapons.HOLDS[Weapons.holds(def.Plate)]), Lang.t(Weapons.HOLDS[Weapons.holds(def.Back)]), if def.Helm then Lang.t(" · каска") else "") elseif def.Class == "Grenade" then Lang.f("Запал %.1f с · радиус %d · можно нести %d", def.Fuse, def.Radius, def.Carry) elseif def.Kit then Lang.f("Разминирование: %.1f с вместо %d", Config.Match.DefuseTime * Config.Match.KitTime, Config.Match.DefuseTime) elseif def.Class == "Medic" then Lang.f("Можно нести %d", def.Carry) else Lang.f("%s · %d в магазине · %d в запасе", def.Caliber, def.Mag, def.Reserve)
	arsenal.view.frame.Visible = def.IsVest == true
	if def.IsVest then
		Preview.show(arsenal.view, show.id, arsenal.team)
	end
	for id, b in arsenal.teams do
		b.BackgroundTransparency = if id == arsenal.team then 0 else 0.6
	end
	for id, b in arsenal.cats do
		b.BackgroundTransparency = if id == arsenal.cat then 0 else 0.6
	end
end

local function buildArsenal(page)
	arsenal.teams, arsenal.cats, arsenal.bars = {}, {}, {}
	for i, team in { "T", "G" } do
		arsenal.teams[team] = button(page, (i - 1) * 324, 0, 316, 46, Config.Teams[team].Name, 21, { FontFace = F.bold, TextColor3 = if team == "T" then C.T else C.G }, function()
			arsenal.team = team
			showGun(Weapons.Order[team][arsenal.cat][1])
			refreshArsenal()
		end)
	end
	for i, cat in Weapons.Categories do
		arsenal.cats[i] = button(page, (i - 1) % 2 * 324, 60 + (i - 1) // 2 * 46, 316, 42, cat.Name, 19, { TextXAlignment = Enum.TextXAlignment.Left, Pad = { 18, 0 } }, function()
			arsenal.cat = i
			showGun(Weapons.Order[arsenal.team][i][1])
			refreshArsenal()
		end)
	end
	arsenal.list = UI.box(page, 0, 212, 640, 340, { BackgroundTransparency = 1 })
	arsenal.view = Preview.new(page, 0, 384, 640, 260)
	arsenal.name = UI.text(page, 0, 648, 640, 44, "", 36, { FontFace = F.bold })
	arsenal.spec = UI.text(page, 0, 690, 640, 26, "", 19, { TextColor3 = C.dim })
	arsenal.info = UI.text(page, 0, 716, 640, 50, "", 20, { TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top })
	for i, bar in BARS do
		local y = 774 + (i - 1) * 28
		local f = UI.box(page, 0, y, 640, 24, { BackgroundTransparency = 1 })
		UI.text(f, 0, 0, 180, 24, bar[1], 19, { TextColor3 = C.dim })
		local back = UI.box(f, 190, 8, 450, 8, { BackgroundColor3 = C.raised })
		arsenal.bars[i] = { frame = f, fill = UI.box(back, 0, 0, 0, 8, { BackgroundColor3 = C.text }) }
	end
end

-- Статистика и настройки ----------------------------------------------------------------------------

local statLabels = {}
local function buildStats(page)
	local rows = { { "matches", "Матчей" }, { "wins", "Побед" }, { "kills", "Устранений" }, { "heads", "Из них в голову" }, { "deaths", "Гибелей" }, { "ratio", "Устранений на гибель" } }
	for i, r in rows do
		local f = UI.box(page, 0, (i - 1) * 76, 640, 68, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.25 })
		UI.text(f, 22, 0, 400, 68, r[2], 23, {})
		statLabels[r[1]] = UI.text(f, 400, 0, 218, 68, "0", 36, { FontFace = F.bold, TextXAlignment = Enum.TextXAlignment.Right })
	end
	UI.text(page, 0, 470, 640, 60, "Статистика сохраняется между играми, если в опубликованном плейсе включён доступ к DataStore.", 18, { TextColor3 = C.dim, TextWrapped = true })
end

local function refreshStats()
	for key, label in statLabels do
		if key == "ratio" then
			label.Text = ("%.2f"):format(stats.kills / math.max(1, stats.deaths))
		else
			label.Text = tostring((stats :: any)[key] or 0)
		end
	end
end

local saveAt = 0
local function changed()
	State.Settings:Fire()
	saveAt = os.clock() + 1
end

local function buildSettings(page)
	local y = 0
	local function slider(key, name, min, max, step, format)
		local f = UI.box(page, 0, y, 640, 68, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.25 })
		UI.text(f, 22, 0, 300, 68, name, 22, {})
		local value = UI.text(f, 330, 0, 120, 68, "", 22, { FontFace = F.mono, TextXAlignment = Enum.TextXAlignment.Center })
		local function draw()
			value.Text = format:format((State.settings :: any)[key])
		end
		for i, d in { -1, 1 } do
			button(f, 470 + (i - 1) * 80, 10, 72, 48, if d < 0 then "−" else "+", 30, { BackgroundColor3 = C.line }, function()
				local s = State.settings :: any
				s[key] = math.clamp(math.round((s[key] + d * step) / step) * step, min, max)
				draw()
				changed()
			end)
		end
		draw()
		State.Settings:Connect(draw)
		y += 72
	end
	local function toggle(key, name, note)
		local f = UI.box(page, 0, y, 640, 68, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.25 })
		UI.text(f, 22, if note then 8 else 0, 430, if note then 30 else 68, name, 22, {})
		if note then
			UI.text(f, 22, 36, 440, 24, note, 16, { TextColor3 = C.dim })
		end
		local b
		local function draw()
			local on = (State.settings :: any)[key]
			b.Text = Lang.t(if on then "Вкл" else "Выкл")
			b.TextColor3 = if on then Color3.fromRGB(24, 18, 12) else C.text
			b.BackgroundColor3 = if on then C.T else C.line
		end
		b = button(f, 470, 10, 152, 48, "", 22, { FontFace = F.bold }, function()
			local s = State.settings :: any
			s[key] = not s[key]
			draw()
			changed()
		end)
		draw()
		State.Settings:Connect(draw)
		y += 72
	end
	slider("sens", "Чувствительность мыши", 0.05, 3, 0.05, "%.2f")
	slider("fov", "Угол обзора", 70, 100, 2, "%d°")
	slider("volume", "Громкость", 0, 1, 0.1, "%.1f")
	slider("edge", "Затемнение по краям", 0.3, 1, 0.05, "%.2f")
	if UserInputService.TouchEnabled then
		slider("touch", "Размер кнопок", 0.8, 1.2, 0.05, "%.2f")
	end
	toggle("cross", "Прицел в центре")
	toggle("marks", "Отметки попаданий")
	toggle("smooth", "Плавная мышь", "Сглаживает рывки, когда мало кадров")
	toggle("bob", "Качание камеры", "Выключите, если укачивает")
	toggle("fluids", "Капли от попаданий", "Без них вместо капель — пыль")
	toggle("assist", "Подсказки о помощи", "«Перевязать», «Позвать на помощь», «К вам идёт медик»")
	-- графика: на «авто» игра сама следит за частотой кадров
	local GRAPHICS, NAMES = { "auto", "low", "mid", "high" }, { auto = "Авто", low = "Низкая", mid = "Средняя", high = "Высокая" }
	local g = UI.box(page, 0, y, 640, 68, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.25 })
	UI.text(g, 22, 8, 240, 30, "Графика", 22, {})
	UI.text(g, 22, 36, 300, 24, "Авто — под ваше устройство", 16, { TextColor3 = C.dim })
	local level = UI.text(g, 270, 0, 190, 68, "", 22, { TextXAlignment = Enum.TextXAlignment.Center })
	local function drawLevel()
		level.Text = Lang.t(NAMES[State.settings.graphics] or "Авто")
	end
	for i, d in { -1, 1 } do
		button(g, 470 + (i - 1) * 80, 10, 72, 48, if d < 0 then "<" else ">", 30, { BackgroundColor3 = C.line }, function()
			local at = table.find(GRAPHICS, State.settings.graphics) or 1
			State.settings.graphics = GRAPHICS[(at - 1 + d) % #GRAPHICS + 1]
			drawLevel()
			changed()
		end)
	end
	drawLevel()
	State.Settings:Connect(drawLevel)
	table.insert(Lang.changed, drawLevel)
	y += 72
	local lesson = UI.box(page, 0, y, 640, 68, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.25 })
	UI.text(lesson, 22, 8, 430, 30, "Обучение", 22, {})
	UI.text(lesson, 22, 36, 440, 24, "Полигон: всё своими руками", 16, { TextColor3 = C.dim })
	button(lesson, 470, 10, 152, 48, "Пройти", 22, { FontFace = F.bold, BackgroundColor3 = C.line }, function()
		Tutor.open()
	end)
	y += 72
	-- язык: стрелки перебирают список, выбор сразу виден и уходит в профиль
	local f = UI.box(page, 0, y, 640, 68, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.25 })
	UI.text(f, 22, 0, 200, 68, "Язык", 22, {})
	local value = UI.text(f, 200, 0, 260, 68, "", 22, { TextXAlignment = Enum.TextXAlignment.Center })
	local function draw()
		value.Text = Lang.Names[Lang.current]
	end
	for i, d in { -1, 1 } do
		button(f, 470 + (i - 1) * 80, 10, 72, 48, if d < 0 then "<" else ">", 30, { BackgroundColor3 = C.line }, function()
			local at = table.find(Lang.Order, Lang.current) or 1
			Poll.choose(Lang.Order[(at - 1 + d) % #Lang.Order + 1])
		end)
	end
	draw()
	State.Settings:Connect(draw)
end

-- Каркас ------------------------------------------------------------------------------------------------

local function select(name: string)
	current = name
	play.page.Visible = name == "Play"
	panel.Visible = name ~= "Play"
	for id, page in pages do
		page.Visible = id == name
	end
	for id, tab in tabs do
		tab.TextColor3 = if id == name then C.text else C.dim
		tab.Bar.Visible = id == name
	end
	if name == "Arsenal" then
		showGun(show.id)
		refreshArsenal()
	elseif show.model then
		show.model:Destroy()
		show.model = nil
	end
	refreshStats()
	if name == "Shop" then
		ShopMenu.open()
	end
	Desk.open(name)
	if panel:IsA("ScrollingFrame") then
		(panel :: any).CanvasPosition = Vector2.zero
	end
end
table.insert(Lang.changed, function()
	if current == "Arsenal" and State.menu then
		refreshArsenal()
	end
end)

function Menu.open(on: boolean)
	State.menu = on
	State.buy = false
	screen.Enabled = on
	State.Menu:Fire(on)
	if on then
		select(current)
	else
		if show.model then
			show.model:Destroy()
			show.model = nil
		end
	end
end

function Menu.toggle()
	if State.menu then
		if State.hall() ~= 0 and State.team() then
			Menu.open(false)
		end
	else
		Menu.open(true)
	end
end

local slack = 0
function Menu.step(dt: number)
	if saveAt > 0 and os.clock() > saveAt then
		saveAt = 0
		Net.send("Settings", State.settings)
	end
	if not State.menu then
		return
	end
	slack += dt
	if slack >= 1 / 32 then
		slack = 0
		stepActors()
		stepGun()
	end
	ShopMenu.step(dt)
	local t = os.clock()
	local target = marker(if current == "Arsenal" then "CamGun" else "CamHome")
	wantFov = if current == "Arsenal" then 40 else 46
	local k = 1 - math.exp(-dt * 4)
	wantCam = wantCam:Lerp(target * CFrame.new(math.sin(t * 0.23) * 0.25, math.sin(t * 0.31) * 0.12, 0) * CFrame.Angles(math.sin(t * 0.27) * 0.004, math.sin(t * 0.19) * 0.008, 0), k)
	Cam.menuCF = wantCam
	Cam.menuFov += (wantFov - Cam.menuFov) * k
	if current == "Play" then
		stepPlay()
	end
	Audio.music(true)
end

function Menu.start()
	stage = workspace:WaitForChild("Lobby", 10)
	root, screen = UI.screen("Menu", 20, 700)

	-- мягкое затемнение под текстом слева и панелью справа
	for _, side in { { 0, 0, 0 }, { 1, 1, 180 } } do
		local shade = UI.new("Frame", { Size = UDim2.new(0, 900, 1, 0), Position = UDim2.fromScale(side[1], 0), AnchorPoint = Vector2.new(side[2], 0), BackgroundColor3 = C.back, Parent = root })
		local g = Instance.new("UIGradient")
		g.Rotation = side[3]
		g.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.12), NumberSequenceKeypoint.new(0.6, 0.45), NumberSequenceKeypoint.new(1, 1) })
		g.Parent = shade
	end

	UI.text(root, if UI.compact then 60 else 84, if UI.compact then 14 else 66, 700, if UI.compact then 64 else 130, Config.Title, if UI.compact then 60 else 132, { FontFace = F.bold })
	UI.text(root, 90, 196, 390, 60, "Выберите режим и карты, нажмите «Играть»: матч найдётся сам.", 24, { TextColor3 = C.dim, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top, Visible = not UI.compact })
	for i, tab in { { "Play", "Матч" }, { "Quests", "Задания" }, { "Arsenal", "Арсенал" }, { "Shop", "Магазин" }, { "Ideas", "Идеи" }, { "Stats", "Статистика" }, { "Settings", "Настройки" } } do
		local small = UI.compact
		local b = button(root, if small then 60 else 84, if small then 86 + (i - 1) * 54 else 290 + (i - 1) * 54, 380, 50, tab[2], if small then 32 else 34, { FontFace = F.bold, BackgroundTransparency = 1, TextXAlignment = Enum.TextXAlignment.Left }, function()
			select(tab[1])
		end)
		UI.box(b, -22, 8, 6, 34, { Name = "Bar", BackgroundColor3 = C.T })
		tabs[tab[1]] = b
	end
	local leaveY = if UI.compact then 474 else 676
	local leave = button(root, if UI.compact then 60 else 84, leaveY, 190, 46, "Выйти из матча", 21, { BackgroundTransparency = 0.4 }, function()
		Net.send("Leave")
	end)
	local again = button(root, if UI.compact then 258 else 282, leaveY, 190, 46, "Начать заново", 22, { BackgroundTransparency = 0.4 }, function()
		Net.send("Again")
	end)
	UI.text(root, 90, 716, 396, 300, "WASD — ходьба, Ctrl — бег, Alt — шаг\nShift — присесть, C — лечь\nQ и E — выглянуть, колесо — оружие и гранаты\nЛКМ — огонь, ПКМ — прицел, Alt — не дышать\nR — перезарядка, T — оптика, H — бинт\nF — заряд, подбор, помощь, G — выбросить\nL — сошки, J — фонарик, X — осмотр или тащить тело\nV — рация, B — закупка\nTab — таблица, M — меню", 18, { Visible = not UI.compact, TextColor3 = C.dim, TextYAlignment = Enum.TextYAlignment.Top })

	UI.text(root, 90, 1010, 620, 24, "Все стороны и события вымышлены. Не принимайте всерьёз.", 17, { TextColor3 = C.dim, Visible = not UI.compact })

	if UI.compact then -- окну тесно: оно прокручивается пальцем
		panel = UI.new("ScrollingFrame", { Size = UDim2.new(0, 660, 1, -24), Position = UDim2.new(1, -24, 0.5, 0), AnchorPoint = Vector2.new(1, 0.5), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 8, CanvasSize = UDim2.fromOffset(0, 1030), Parent = root })
		-- места справа много, а кнопки под палец мелкие: вся вкладка крупнее
		local big = Instance.new("UIScale")
		big.Scale = 1.25
		big.Parent = panel
		panel.Size = UDim2.new(0, 660, 1 / 1.25, -20)
	else
		panel = UI.new("Frame", { Size = UDim2.fromOffset(640, 930), Position = UDim2.new(1, -84, 0.5, 0), AnchorPoint = Vector2.new(1, 0.5), BackgroundTransparency = 1, Parent = root })
	end
	for _, id in { "Quests", "Arsenal", "Shop", "Ideas", "Stats", "Settings" } do
		pages[id] = UI.new("Frame", { Size = UDim2.fromOffset(640, 930), BackgroundTransparency = 1, Visible = false, Parent = panel })
	end
	buildPlay()
	buildArsenal(pages.Arsenal)
	ShopMenu.build(pages.Shop)
	Desk.quests(pages.Quests)
	Desk.ideas(pages.Ideas)
	Desk.start()
	buildStats(pages.Stats)
	buildSettings(pages.Settings)

	buildActor("T", "V6B3", "AKM", marker("StandT"), 4)
	buildActor("G", "OTV", "M4", marker("StandG"), 7)
	wantCam = marker("CamHome")

	Net.on("Profile", function(data)
		stats = data
		for key, value in data.settings or {} do
			if type((State.settings :: any)[key]) == type(value) then
				(State.settings :: any)[key] = value
			end
		end
		State.Settings:Fire()
		refreshStats()
	end)

	local entered = 0
	State.match:GetAttributeChangedSignal("Phase"):Connect(function()
		local phase = State.current()
		if phase == "Lobby" then
			entered = 0
			Menu.open(true)
		elseif phase == "Loading" or State.menu and State.hall() ~= entered then
			entered = State.hall()
			task.wait(0.2)
			if State.hall() ~= 0 then
				Menu.open(false)
			end
		end
	end)
	task.spawn(function()
		while true do
			leave.Visible = State.hall() ~= 0 and State.team() ~= nil
			again.Visible = leave.Visible and State.match:GetAttribute("Alone") == true
			task.wait(0.3)
		end
	end)
	Menu.open(true)
end

return Menu
