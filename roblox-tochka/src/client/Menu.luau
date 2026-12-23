--[[
	Лобби: сцена с двумя бойцами, выбор режима, карты и стороны, витрина оружия,
	статистика и настройки. Открывается на входе и по M во время матча.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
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
	end)
	return b
end

-- Сцена -----------------------------------------------------------------------------

local function marker(name: string): CFrame
	local markers = stage and stage:FindFirstChild("Markers")
	local part = markers and markers:FindFirstChild(name) :: BasePart?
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
	local weld = Instance.new("Weld")
	weld.Part0 = char:FindFirstChild("RightHand") :: BasePart
	weld.Part1 = gun.PrimaryPart
	weld.C0 = (CFrame.new(pts.right) * Pose.HandRight):Inverse()
	weld.Parent = gun.PrimaryPart
	gun.Parent = char
	for name in Rig.Sizes do
		(char:FindFirstChild(name) :: BasePart).Anchored = true
	end
	for _, d in char:GetDescendants() do
		if d:IsA("BasePart") then
			d.CanCollide = false
		end
	end
	char.Parent = FX.Folder
	table.insert(actors, { char = char, at = at * CFrame.new(0, 3, 0), pts = pts, seed = seed })
end

local function stepActors()
	local t = os.clock()
	for _, a in actors do
		local pose = Pose.solve({ t = t + a.seed * 4, ready = 0.12 + math.sin(t * 0.3 + a.seed) * 0.05, gun = a.pts, pitch = math.sin(t * 0.4 + a.seed) * 0.04, stress = 0 })
		for name, cf in pose do
			local part = a.char:FindFirstChild(name)
			if part then
				part.CFrame = a.at * cf
			end
		end
	end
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
		p.part.CastShadow = true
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
	for _, p in show.parts do
		p.part.CFrame = at * CFrame.new(p.cf.Position * show.scale) * p.cf.Rotation
	end
end

-- Вкладка «Играть» -----------------------------------------------------------------------

local play = {}
local picked = { mode = "Auto", map = nil :: string?, team = "Auto" }

-- У режима 15 на 15 свои карты: при смене режима чужая карта снимается с голосования
local function choose(mode: string)
	picked.mode = mode
	local map = Maps.get(picked.map)
	if map and (map.Big == true) ~= (mode == "Siege") then
		picked.map = nil
	end
	Net.send("Vote", picked.map or "", mode)
end

local function search(siege: boolean)
	local card = State.card()
	if not card then
		return
	end
	if State.current() == "Lobby" then
		local ready = card:GetAttribute("Ready") == true
		local same = (picked.mode == "Siege") == siege
		if not same then
			choose(if siege then "Siege" else "Auto")
		end
		Net.send("Team", picked.team)
		Net.send("Ready", not ready or not same) -- другая кнопка во время поиска меняет режим, та же — отменяет
	elseif State.team() then
		Menu.open(false)
	else
		Net.send("Team", picked.team)
		Menu.open(false)
	end
end

local function buildPlay(page)
	UI.text(page, 0, 0, 600, 30, "Режим", 24, { FontFace = F.bold })
	play.modes, play.maps, play.teams = {}, {}, {}
	-- режим можно не выбирать: тогда играют тот, под который построена карта. 15 на 15 — внизу, рядом с «Играть»
	local list = {}
	for _, id in Maps.ModeOrder do
		if id ~= "Siege" then
			table.insert(list, { id, Maps.Modes[id].Name, Maps.Modes[id].Info })
		end
	end
	for i, m in list do
		local b = button(page, 0, 34 + (i - 1) * 54, 640, 49, "", 1, {}, function()
			choose(if picked.mode == m[1] then "Auto" else m[1]) -- повторное нажатие снимает выбор
		end)
		UI.box(b, 0, 0, 5, 49, { Name = "Mark", BackgroundColor3 = C.T })
		UI.text(b, 20, 3, 480, 24, m[2], 21, { FontFace = F.bold })
		UI.text(b, 20, 25, 590, 20, m[3], 16, { TextColor3 = C.dim, TextTruncate = Enum.TextTruncate.AtEnd })
		play.modes[m[1]] = { b = b, votes = UI.text(b, 560, 0, 62, 28, "", 20, { FontFace = F.mono, TextXAlignment = Enum.TextXAlignment.Right }) }
	end
	UI.text(page, 0, 204, 300, 30, "Карта", 24, { FontFace = F.bold })
	UI.text(page, 300, 206, 340, 26, "справа — сколько игроков ждут", 17, { TextColor3 = C.dim, TextXAlignment = Enum.TextXAlignment.Right })
	for i, id in Maps.All do
		local map = Maps.get(id)
		local n = if map.Big then i - #Maps.Order else i
		local b = button(page, (n - 1) % 3 * 216, 238 + (n - 1) // 3 * 50, 208, 45, "", 1, {}, function()
			picked.map = id
			if map.Big then
				picked.mode = "Siege"
			end
			Net.send("Vote", id, picked.mode)
		end)
		UI.box(b, 0, 0, 5, 45, { Name = "Mark", BackgroundColor3 = C.T })
		UI.text(b, 14, 0, 154, 45, map.Name, 19, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
		play.maps[id] = { b = b, big = map.Big == true, votes = UI.text(b, 166, 0, 32, 45, "0", 20, { FontFace = F.mono, TextXAlignment = Enum.TextXAlignment.Right }) }
	end
	-- вид сверху; кнопка открывает его во весь экран
	play.mini = Minimap.new(page, 0, 396, 288, 300)
	play.name = UI.text(page, 304, 396, 336, 30, "", 24, { FontFace = F.bold })
	play.about = UI.text(page, 304, 430, 336, 150, "", 17, { TextColor3 = C.dim, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top })
	play.wait = UI.text(page, 304, 618, 336, 24, "", 18, {})
	play.open = button(page, 304, 648, 336, 48, "Показать карту сверху", 20, { FontFace = F.bold }, function()
		play.sheet.Visible = true
	end)
	play.sheet = UI.new("TextButton", { Size = UDim2.new(3, 0, 3, 0), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = C.back, BackgroundTransparency = 0.12, Text = "", Visible = false, ZIndex = 40, Parent = root })
	local card = UI.new("Frame", { Size = UDim2.fromOffset(1240, 900), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, ZIndex = 41, Parent = play.sheet })
	play.large = Minimap.new(card, 0, 50, 1240, 800)
	play.caption = UI.text(card, 0, 0, 1240, 44, "", 32, { FontFace = F.bold })
	UI.text(card, 0, 860, 1240, 30, "T — база мятежников, П — база правительства, A и Б — точки. Нажмите, чтобы закрыть", 20, { TextColor3 = C.dim })
	play.sheet.Activated:Connect(function()
		play.sheet.Visible = false
	end)
	UI.text(page, 0, 706, 600, 30, "Сторона", 24, { FontFace = F.bold })
	for i, t in { { "T", Config.Teams.T.Name, C.T }, { "Auto", "Любая", C.text }, { "G", Config.Teams.G.Name, C.G } } do
		play.teams[t[1]] = button(page, (i - 1) * 216, 740, 208, 50, t[2], 21, { FontFace = F.bold, TextColor3 = t[3] }, function()
			picked.team = t[1]
			Net.send("Team", t[1])
		end)
	end
	-- главная кнопка: внизу по центру экрана
	play.bar = UI.new("Frame", { Size = UDim2.fromOffset(748, 128), Position = UDim2.new(0.5, 0, 1, -34), AnchorPoint = Vector2.new(0.5, 1), BackgroundTransparency = 1, Parent = root })
	play.go = button(play.bar, 0, 0, 480, 88, "Играть", 40, { FontFace = F.bold, BackgroundColor3 = C.T, TextColor3 = Color3.fromRGB(24, 18, 12) }, function()
		search(false)
	end)
	play.siege = button(play.bar, 492, 0, 256, 88, "", 34, { FontFace = F.bold }, function()
		search(true)
	end)
	UI.text(play.siege, 0, 12, 256, 40, Maps.Modes.Siege.Name, 34, { FontFace = F.bold, TextXAlignment = Enum.TextXAlignment.Center })
	play.sub = UI.text(play.siege, 0, 52, 256, 24, "", 17, { TextColor3 = C.dim, TextXAlignment = Enum.TextXAlignment.Center })
	play.note = UI.text(play.bar, -26, 96, 800, 28, "", 20, { TextColor3 = C.dim, TextXAlignment = Enum.TextXAlignment.Center })
end

local function paint(set, chosen)
	for id, item in set do
		local b = if typeof(item) == "Instance" then item else item.b
		local on = id == chosen
		b.BackgroundColor3 = if on then Color3.fromRGB(62, 58, 48) else C.raised
		b.BackgroundTransparency = if on then 0 else 0.25
		local mark = b:FindFirstChild("Mark")
		if mark then
			mark.Visible = on
		end
	end
end

local function stepPlay()
	paint(play.modes, picked.mode)
	paint(play.maps, picked.map)
	paint(play.teams, picked.team)
	local chosen = Maps.get(picked.map)
	local siege = picked.mode == "Siege"
	play.name.Text = Lang.t(if chosen then chosen.Name else "Карта не выбрана")
	play.caption.Text = play.name.Text
	play.about.Text = Lang.t(if chosen then chosen.Info else "Карта выбирается голосованием. Без голосов — случайная.")
	play.wait.Text = if chosen then Lang.f("Ждут эту карту: %d", State.match:GetAttribute("Vote_" .. picked.map) or 0) else ""
	play.open.Visible = chosen ~= nil
	Minimap.show(play.mini, picked.map)
	if play.sheet.Visible then
		Minimap.show(play.large, picked.map)
	end
	for id, item in play.modes do
		local n = State.match:GetAttribute("Vote_" .. id) or 0
		item.votes.Text = if n > 0 then tostring(n) else ""
	end
	for id, item in play.maps do
		local n = State.match:GetAttribute("Vote_" .. id) or 0
		item.b.Visible = item.big == siege
		item.votes.Text = tostring(n)
		item.votes.TextColor3 = if n > 0 then C.T else C.dim
	end
	local phase = State.current()
	local card = State.card()
	if phase == "Lobby" then
		local ready, total = 0, 0
		for _, c in State.roster:GetChildren() do
			if not c:GetAttribute("Bot") then
				total += 1
				ready += if c:GetAttribute("Ready") then 1 else 0
			end
		end
		local mine = card and card:GetAttribute("Ready")
		local ends = State.match:GetAttribute("EndsAt") or 0
		local waits = State.match:GetAttribute("Vote_Siege") or 0
		play.siege.Visible = true
		play.go.Size = UDim2.fromOffset(480, 88)
		play.siege.BackgroundColor3 = if mine and siege then Color3.fromRGB(62, 58, 48) else C.raised
		play.sub.Text = if mine and siege then Lang.t("Нажмите, чтобы отменить") elseif waits > 0 then Lang.f("Ждут: %d", waits) else Lang.t("большие карты и дроны")
		play.go.Text = if not mine then Lang.t("Играть") elseif ends > 0 then Lang.f("Поиск 0:%02d — отменить", math.clamp(math.ceil(ends - State.now()), 0, 59)) else Lang.t("Поиск — отменить")
		play.go.BackgroundColor3 = if mine then C.raised else C.T
		play.go.TextColor3 = if mine then C.text else Color3.fromRGB(24, 18, 12)
		play.note.Text = if ends > 0 and State.match:GetAttribute("Solo") then Lang.f("Других игроков нет: через %d с начнётся матч с ботами", math.max(0, math.ceil(ends - State.now()))) elseif ends > 0 then Lang.f("В поиске: %d из %d. Старт через %d с, пустые места займут боты", ready, total, math.max(0, math.ceil(ends - State.now()))) else Lang.f(if total <= 1 then "На сервере только вы: матч начнётся с ботами" else "Поиск длится минуту. На сервере игроков: %d", total)
	else
		local map = Maps.get(State.match:GetAttribute("Map"))
		play.siege.Visible = false
		play.go.Size = UDim2.fromOffset(748, 88)
		play.go.Text = Lang.t(if State.team() then "Вернуться в бой" else "Войти в матч")
		play.go.BackgroundColor3 = C.T
		play.go.TextColor3 = Color3.fromRGB(24, 18, 12)
		play.note.Text = Lang.f("Идёт матч: %s, счёт %d : %d", map and map.Name or "—", State.match:GetAttribute("ScoreT") or 0, State.match:GetAttribute("ScoreG") or 0)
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
	arsenal.spec.Text = if def.IsVest then Lang.f("Гасит %d%% урона · прочность %d · скорость %d%%%s", def.Absorb * 100, def.Armor, def.Weight * 100, if def.Helmet then " · шлем" else "") elseif def.Class == "Grenade" then Lang.f("Запал %.1f с · радиус %d · можно нести %d", def.Fuse, def.Radius, def.Carry) elseif def.Class == "Medic" then Lang.f("Можно нести %d", def.Carry) else Lang.f("%s · %d в магазине · %d в запасе", def.Caliber, def.Mag, def.Reserve)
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
		y += 76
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
		y += 76
	end
	slider("sens", "Чувствительность мыши", 0.05, 3, 0.05, "%.2f")
	slider("fov", "Угол обзора", 70, 100, 2, "%d°")
	slider("volume", "Громкость", 0, 1, 0.1, "%.1f")
	slider("edge", "Затемнение по краям", 0.3, 1, 0.05, "%.2f")
	toggle("cross", "Прицел в центре")
	toggle("marks", "Отметки попаданий")
	toggle("bob", "Качание камеры", "Выключите, если укачивает")
	toggle("fluids", "Капли от попаданий", "Без них вместо капель — пыль")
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
	y += 76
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
	play.bar.Visible = name == "Play"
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
		if State.current() ~= "Lobby" and State.team() then
			Menu.open(false)
		end
	else
		Menu.open(true)
	end
end

function Menu.step(dt: number)
	if saveAt > 0 and os.clock() > saveAt then
		saveAt = 0
		Net.send("Settings", State.settings)
	end
	if not State.menu then
		return
	end
	stepActors()
	stepGun()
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
	UI.text(root, 90, 196, 700, 60, "Взорвать, удержать или выбить. Матч идёт до восьми побед, в режиме 15 на 15 — до шести.", 24, { TextColor3 = C.dim, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top, Visible = not UI.compact })
	for i, tab in { { "Play", "Матч" }, { "Quests", "Задания" }, { "Arsenal", "Арсенал" }, { "Shop", "Магазин" }, { "Ideas", "Идеи" }, { "Stats", "Статистика" }, { "Settings", "Настройки" } } do
		local small = UI.compact
		local b = button(root, if small then 60 else 84, if small then 86 + (i - 1) * 54 else 290 + (i - 1) * 54, 380, 50, tab[2], if small then 32 else 34, { FontFace = F.bold, BackgroundTransparency = 1, TextXAlignment = Enum.TextXAlignment.Left }, function()
			select(tab[1])
		end)
		UI.box(b, -22, 8, 6, 34, { Name = "Bar", BackgroundColor3 = C.T })
		tabs[tab[1]] = b
	end
	local leaveY = if UI.compact then 474 else 676
	local leave = button(root, if UI.compact then 60 else 84, leaveY, 220, 46, "Выйти из матча", 22, { BackgroundTransparency = 0.4 }, function()
		Net.send("Leave")
	end)
	local again = button(root, if UI.compact then 290 else 314, leaveY, 220, 46, "Начать заново", 22, { BackgroundTransparency = 0.4 }, function()
		Net.send("Again")
	end)
	UI.text(root, 90, 740, 620, 170, "WASD — ходьба, Ctrl — бег, Shift — присесть, C — лечь, Alt — тихий шаг\nQ и E — выглянуть, колесо — оружие и гранаты\nЛКМ — огонь, ПКМ — прицел, Alt в прицеле — не дышать\nR — перезарядка, T — оптика, H — бинт\nF — заряд, подбор, помощь раненому, G — выбросить\nX — осмотр или тащить тело, V — рация, B — закупка\nTab — таблица, M — меню", 18, { Visible = not UI.compact, TextColor3 = C.dim, TextYAlignment = Enum.TextYAlignment.Top })

	if UI.compact then -- окну тесно: оно прокручивается пальцем
		panel = UI.new("ScrollingFrame", { Size = UDim2.new(0, 660, 1, -24), Position = UDim2.new(1, -24, 0.5, 0), AnchorPoint = Vector2.new(1, 0.5), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 8, CanvasSize = UDim2.fromOffset(0, 950), Parent = root })
	else
		panel = UI.new("Frame", { Size = UDim2.fromOffset(640, 930), Position = UDim2.new(1, -84, 0.5, 0), AnchorPoint = Vector2.new(1, 0.5), BackgroundTransparency = 1, Parent = root })
	end
	for _, id in { "Play", "Quests", "Arsenal", "Shop", "Ideas", "Stats", "Settings" } do
		pages[id] = UI.new("Frame", { Size = UDim2.fromOffset(640, 930), BackgroundTransparency = 1, Visible = false, Parent = panel })
	end
	buildPlay(pages.Play)
	if UI.compact then
		play.bar.AnchorPoint, play.bar.Position = Vector2.new(0, 1), UDim2.new(0, 60, 1, -10)
		play.note.Position, play.note.TextXAlignment = UDim2.fromOffset(0, 94), Enum.TextXAlignment.Left
		play.note.TextSize = 26
		local scale = Instance.new("UIScale")
		scale.Scale = 0.66
		scale.Parent = play.bar
	end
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

	State.match:GetAttributeChangedSignal("Phase"):Connect(function()
		local phase = State.current()
		if phase == "Lobby" then
			Menu.open(true)
		elseif phase == "Loading" then
			task.wait(0.2)
			if State.team() then
				Menu.open(false)
			end
		end
	end)
	task.spawn(function()
		while true do
			leave.Visible = State.current() ~= "Lobby" and State.team() ~= nil
			again.Visible = leave.Visible and State.match:GetAttribute("Alone") == true
			task.wait(0.3)
		end
	end)
	Menu.open(true)
end

return Menu
