-- Боевой интерфейс. Миникарты нет: только счёт, состояние тела, патроны и прицел по центру.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Maps = require(Shared.Maps)
local Vitals = require(Shared.Vitals)
local Weapons = require(Shared.Weapons)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local ViewModel = require(script.Parent.ViewModel)
local Ragdoll = require(script.Parent.Ragdoll)
local Movement = require(script.Parent.Movement)
local Trail = require(script.Parent.Trail)
local Radio = require(script.Parent.Radio)
local Carry = require(script.Parent.Carry)
local Yield = require(script.Parent.Yield)
local Lang = require(Shared.Lang)

local Skins = require(Shared.Skins)
local HUD = {}

local C, F = UI.C, UI.F
local root, screen
local top, body, ammo, cross, marks, feed, banner, final, use, scores, spectator
local MID = Enum.TextXAlignment.Center
local RIGHT = Enum.TextXAlignment.Right

local function teamColor(id: string?): Color3
	return if id == "T" then C.T elseif id == "G" then C.G else C.text
end

-- Счёт и таймер ----------------------------------------------------------------

local function buildTop()
	local f = UI.box(root, 0, 0, 640, 110, { Position = UDim2.new(0.5, 0, 0, 24), AnchorPoint = Vector2.new(0.5, 0), BackgroundTransparency = 1 })
	top = { frame = f, T = {}, G = {} }
	top.time = UI.text(f, 250, 0, 140, 50, "0:00", 42, { FontFace = F.bold, TextXAlignment = MID })
	top.scoreT = UI.text(f, 178, 0, 70, 50, "0", 42, { FontFace = F.bold, TextXAlignment = MID, TextColor3 = C.T })
	top.scoreG = UI.text(f, 392, 0, 70, 50, "0", 42, { FontFace = F.bold, TextXAlignment = MID, TextColor3 = C.G })
	for i = 1, 8 do
		top.T[i] = UI.box(f, 170 - i * 20, 18, 14, 14, { BackgroundColor3 = C.T })
		top.G[i] = UI.box(f, 456 + i * 20, 18, 14, 14, { BackgroundColor3 = C.G })
	end
	top.many = UI.text(f, 0, 108, 640, 24, "", 19, { TextXAlignment = MID, TextColor3 = C.dim, Visible = false })
	top.goal = UI.text(f, 0, 50, 640, 26, "", 21, { TextXAlignment = MID, TextColor3 = C.dim })
	top.bar = UI.box(f, 190, 82, 260, 6, { BackgroundColor3 = Color3.fromRGB(20, 22, 21), BackgroundTransparency = 0.3 })
	top.fill = UI.box(top.bar, 0, 0, 0, 6, { BackgroundColor3 = C.T })
end

-- Сколько метров до точки и куда повернуться
local function bearing(pos: Vector3): (number, string)
	local gap = pos - (State.root :: BasePart).Position
	local side = Vector3.new(gap.X, 0, gap.Z)
	local look = workspace.CurrentCamera.CFrame
	local turn = math.atan2(look.RightVector:Dot(side), Vector3.new(look.LookVector.X, 0, look.LookVector.Z):Dot(side))
	return side.Magnitude * 0.28, ({ "↑", "↗", "→", "↘", "↓", "↙", "←", "↖" })[math.floor(turn / (math.pi / 4) + 0.5) % 8 + 1]
end

local function stepTop()
	local match = State.match
	local phase = State.current()
	local ends = match:GetAttribute("EndsAt") or 0
	local left = if ends > 0 then ends - State.now() else 0
	local bomb = match:GetAttribute("Bomb")
	top.scoreT.Text = tostring(match:GetAttribute("ScoreT") or 0)
	top.scoreG.Text = tostring(match:GetAttribute("ScoreG") or 0)
	top.time.TextColor3 = if phase == "Live" and (left < 15 or bomb == "Planted") then C.red else C.text
	top.time.Text = if phase == "Live" and bomb == "Planted" then Lang.t("ЗАРЯД") else if match:GetAttribute("Mode") == "Train" then "" else UI.clock(left)
	local t, g = match:GetAttribute("AliveT") or 0, match:GetAttribute("AliveG") or 0
	local size = match:GetAttribute("Size") or Config.Bots.TeamSize
	top.many.Visible = size > 8 -- пятнадцать точек не прочесть, пишем числом
	top.many.Text = Lang.f("живых %d : %d", match:GetAttribute("AliveT") or 0, match:GetAttribute("AliveG") or 0)
	for i = 1, 8 do
		top.T[i].Visible = size <= 8 and i <= math.max(size, t)
		top.G[i].Visible = size <= 8 and i <= math.max(size, g)
		top.T[i].BackgroundTransparency = if i <= t then 0 else 0.8
		top.G[i].BackgroundTransparency = if i <= g then 0 else 0.8
	end

	local mode = Maps.Modes[match:GetAttribute("Mode")]
	local text, bar, color = if mode then Lang.f("%s · раунд %d", mode.Name, match:GetAttribute("Round") or 1) else "", nil, C.T
	if mode and phase == "Live" then
		if mode.Id == "Bomb" or mode.Rule == "Bomb" then
			if bomb == "Planted" then
				local rest = (match:GetAttribute("BombEndsAt") or 0) - State.now()
				text = Lang.f("Заряд на точке %s", match:GetAttribute("BombSite") or "?")
				bar, color = math.clamp(rest / Config.Match.BombTime, 0, 1), C.red
			elseif bomb == "Dropped" and State.team() == "T" then
				text = "Заряд лежит на земле, подберите его"
			end
		elseif mode.Id == "Case" then
			local pos, who = match:GetAttribute("BombPos"), match:GetAttribute("BombTeam") or ""
			local root = State.root
			if pos and root then
				local meters, arrow = bearing(pos)
				local mine = State.char and State.char:GetAttribute("Bomb")
				text = if mine then Lang.t("Портфель у вас: несите на свою базу") else Lang.f("%s: %d м %s", Lang.t(if who == "" then "Портфель на земле" elseif who == State.team() then "Портфель несут свои" else "Портфель у врага"), meters, arrow)
			end
		elseif mode.Id == "Story" then
			local map = Maps.get(match:GetAttribute("Map"))
			local n = match:GetAttribute("Stage") or 0
			local step = map and map.Story and map.Story[n]
			if step then
				local mine = State.char and State.char:GetAttribute("Bomb")
				-- портфель на земле — ведём к нему, несут — туда, куда его ждут
				local pos = if bomb == "Dropped" or bomb == "Carried" and State.team() == "G" then match:GetAttribute("BombPos") else match:GetAttribute("Goal")
				text = Lang.f("%d/%d · %s", n, #map.Story, Lang.t(if mine then "Портфель у вас: несите к цели" elseif State.team() == "G" then step.Stop else step.Do))
				if pos and State.root then
					text ..= Lang.f(": %d м %s", bearing(pos))
				end
				local back = match:GetAttribute("Wave" .. State.team()) or 0
				if not State.alive and back > 0 then
					text = Lang.f("Вы вернётесь через %s", UI.clock(back - State.now()))
				end
				if step.At then
					bar = match:GetAttribute("Hold") or 0
				end
			end
		elseif mode.Id == "War" then
			local waves, at = match:GetAttribute("Waves") or 0, match:GetAttribute("WaveAt") or 0
			text = if waves > 0 and at > 0 then Lang.f("Подкрепление через %s, осталось %d", UI.clock(at - State.now()), waves) else Lang.t("Подкреплений больше не будет")
			bar = match:GetAttribute("Hold") or 0
			color = C.T
		elseif mode.Id == "Train" then
			text = "Полигон"
		elseif mode.Id == "Hold" then
			local by = match:GetAttribute("HoldBy")
			bar = match:GetAttribute("Hold") or 0
			text = if by == "Mixed" then "Точка оспаривается" elseif by == "T" then "Мятежники держат точку" elseif by == "G" then "Правительство отбивает точку" else "Точка пуста"
			color = if by == "G" then C.G else C.T
		end
	end
	top.goal.Text = Lang.t(text)
	top.bar.Visible = bar ~= nil
	top.bar.BackgroundColor3 = if mode and mode.Id == "War" then C.G else Color3.fromRGB(20, 22, 21) -- высота: доля каждой команды
	if bar then
		top.fill.Size = UDim2.fromScale(bar, 1)
		top.fill.BackgroundColor3 = color
	end
end

-- Тело -----------------------------------------------------------------------------

local FIGURE = {
	{ "Head", 35, 0, 26, 26 }, { "Chest", 25, 29, 46, 38 }, { "Stomach", 25, 69, 46, 17 },
	{ "ArmR", 5, 29, 17, 57 }, { "ArmL", 74, 29, 17, 57 }, { "LegR", 25, 89, 22, 66 }, { "LegL", 49, 89, 22, 66 },
}
local EFFECT = {
	Head = "Контузия",
	Chest = "Тяжело дышать",
	Stomach = "Кровопотеря",
	ArmR = "Правая рука: разброс больше",
	ArmL = "Левая рука: отдача и перезарядка хуже",
	LegL = "Левая нога: хромота, без бега",
	LegR = "Правая нога: хромота, без бега",
}

local TRAUMA = { -- по важности
	{ "Artery", "Перебита артерия: перевяжитесь (H)" },
	{ "Lung", "Пробито лёгкое: перевяжитесь (H), иначе задохнётесь" },
	{ "Gut", "Разорван живот: бежать нельзя" },
	{ "BreakLegL", "Перелом левой ноги" }, { "BreakLegR", "Перелом правой ноги" },
	{ "BreakArmR", "Перелом правой руки" }, { "BreakArmL", "Перелом левой руки" },
	{ "Ribs", "Сломаны рёбра: не вдохнуть, бежать нельзя" },
	{ "Eye", "Кровь залила глаз" },
	{ "Blind", "Выбит глаз" },
	{ "Drum", "Лопнула барабанная перепонка: слух не вернётся" },
}
local CRACK = { ArmL = "BreakArmL", ArmR = "BreakArmR", LegL = "BreakLegL", LegR = "BreakLegR", Chest = "Ribs" }
-- Оторванная конечность: на схеме её больше нет, и объяснение своё
local MAUL = {
	LegL = "Левая нога оторвана", LegR = "Правая нога оторвана",
	ArmR = "Правая рука оторвана: стрелять нечем", ArmL = "Левая рука оторвана",
}

local function buildBody()
	local f = UI.box(root, 0, 0, 520, 170, { Position = UDim2.new(0, 48, 1, -44), AnchorPoint = Vector2.new(0, 1), BackgroundTransparency = 1 })
	body = { frame = f, part = {}, crack = {} }
	for _, p in FIGURE do
		body.part[p[1]] = UI.box(f, p[2], p[3], p[4], p[5], { BackgroundColor3 = C.text, BackgroundTransparency = 0.25 })
		if CRACK[p[1]] then -- излом поперёк кости
			local crack = UI.box(body.part[p[1]], 0, 0, 0, 0, { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Visible = false })
			for i = -1, 1 do
				UI.box(crack, 0, 0, p[4] * 0.46, 3, { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, i * p[4] * 0.3, 0.5, 0), Rotation = if i == 0 then -42 else 42, BackgroundColor3 = C.black })
			end
			body.crack[p[1]] = crack
		end
	end
	body.hp = UI.text(f, 112, 84, 120, 60, "100", 58, { FontFace = F.bold })
	body.armor = UI.text(f, 112, 140, 720, 26, "", 21, { TextColor3 = C.dim })
	body.note = UI.text(f, 112, 8, 400, 66, "", 20, { TextColor3 = C.text, TextYAlignment = Enum.TextYAlignment.Bottom, TextWrapped = true })
	body.stamina = UI.box(f, 114, 79, 110, 5, { BackgroundColor3 = C.dim })
end

local HURT = Color3.fromRGB(222, 60, 44)
local function stepBody()
	body.frame.Visible = State.alive and not State.buy
	if not State.alive then
		return
	end
	local notes = {}
	for _, t in TRAUMA do
		if State.attr(t[1]) > 0 and (t[1] ~= "Gut" or State.attr("Gut") >= 0.8) then
			table.insert(notes, if t[1] == "Blind" and State.attr("Blind") >= 2 then "Вы ослепли" elseif t[1] == "Ribs" and State.attr("Ribs") < 1 then "Треснули рёбра" else t[2])
		end
	end
	for zone, crack in body.crack do
		crack.Visible = State.attr(CRACK[zone]) > 0
	end
	for zone, part in body.part do
		local lost = MAUL[zone] and ((State.char and State.char:GetAttribute("Lost_" .. zone) or "") :: any)
		if type(lost) == "string" and lost ~= "" then
			part.BackgroundTransparency = 1 -- деталь улетела, рисовать рану не на чём
			table.insert(notes, MAUL[zone])
		end
		local v = State.attr(zone)
		part.BackgroundColor3 = if v < 0.05 then C.text else Color3.fromRGB(232, 176, 70):Lerp(HURT, math.clamp(v * 1.4 - 0.2, 0, 1))
		part.BackgroundTransparency = if v < 0.05 then 0.35 else 0.05
		if v > 0.25 and not (CRACK[zone] and State.attr(CRACK[zone]) > 0) then
			table.insert(notes, EFFECT[zone])
		end
	end
	if Vitals.isOut(State.char) then
		notes = { "Тяжело ранен" }
	elseif Vitals.isCrawling(State.char) then
		notes = { if State.attr("Spine") > 0 then "Перебит позвоночник: только ползком" else "Ноги не держат: только ползком" }
		if State.attr("Artery") > 0 then
			table.insert(notes, TRAUMA[1][2])
		end
	elseif Vitals.isDown(State.char) then
		notes = { "Сбит с ног" }
	end
	if State.attr("Deaf") > 0.35 and State.attr("Drum") == 0 then
		table.insert(notes, "Оглушён: звон в ушах")
	end
	if State.spent then
		table.insert(notes, 1, "Выдохся: отдышитесь")
	end
	for i, note in notes do
		notes[i] = Lang.t(note)
	end
	body.note.Text = table.concat(notes, "\n", 1, math.min(#notes, 3))
	local hp = State.attr("HP")
	body.hp.Text = tostring(hp)
	body.hp.TextColor3 = if hp <= 30 then C.red else C.text
	local armor = State.attr("Armor")
	local vest = Weapons.vest(State.vest)
	body.armor.Text = (if vest and armor > 0 then Lang.f("%s  грудь %d · спина %d", Lang.t(vest.Name), State.attr("PlateF"), State.attr("PlateB")) else Lang.t("Без брони")) .. (if State.kit then Lang.t("  ·  набор сапёра") else "") .. (if State.bandages > 0 then Lang.f("  ·  бинтов: %d (H)", State.bandages) else "") .. Lang.f("  ·  груз %d кг", math.round(State.load or 0))
	body.stamina.Size = UDim2.fromOffset(110 * State.stamina, 5)
	body.stamina.Visible = State.stamina < 0.98
	body.stamina.BackgroundColor3 = if State.spent then C.red elseif State.stamina < 0.35 then C.T else C.dim
end

-- Патроны ------------------------------------------------------------------------------

local function buildAmmo()
	local f = UI.box(root, 0, 0, 460, 150, { Position = UDim2.new(1, -48, 1, -44), AnchorPoint = Vector2.new(1, 1), BackgroundTransparency = 1 })
	ammo = { frame = f, slots = {} }
	ammo.mag = UI.text(f, 0, 44, 330, 66, "", 62, { FontFace = F.bold, TextXAlignment = RIGHT })
	ammo.rest = UI.text(f, 340, 62, 120, 40, "", 32, { TextColor3 = C.dim })
	ammo.name = UI.text(f, 0, 14, 460, 30, "", 24, { TextXAlignment = RIGHT })
	ammo.mode = UI.text(f, 0, 110, 460, 26, "", 19, { TextXAlignment = RIGHT, TextColor3 = C.dim })
end

local function stepAmmo()
	local def, item = State.weapon, State.item
	ammo.frame.Visible = State.alive and def ~= nil and not State.buy
	if not def or not item then
		return
	end
	local parts = {}
	for i = 1, 7 do
		local w = State.slots[i]
		if w and i ~= State.slot and not UI.compact then
			local d = Weapons.get(w.id)
			table.insert(parts, i .. " " .. Lang.t(d.Name))
		end
	end
	ammo.name.Text = Lang.t(def.Name)
	local _, finish = Skins.parse(item.skin)
	if finish then -- облик и сколько врагов им выбито
		local n = (State.tally or {})[item.skin] or 0
		ammo.name.Text ..= ` · {Lang.t(finish[1])}` .. (if n > 0 then ` · {n}` else "")
	end
	if def.Class == "Bomb" then
		ammo.mag.Text, ammo.rest.Text = "", ""
		ammo.mode.Text = Lang.t(if def.Id == "PHONE" and State.attr("Tnt") > 0 then "ЛКМ — взорвать тротил" elseif def.Id == "PHONE" then "ЛКМ — позвонить" elseif def.Id == "CASE" then "Несите портфель на свою базу" else "Держите F на точке А или Б")
		return
	end
	if def.Class == "Grenade" then
		ammo.mag.Text, ammo.rest.Text = tostring(item.mag), Lang.t("шт.")
		ammo.mag.TextColor3 = C.text
		ammo.mode.Text = Lang.t("ЛКМ — далеко, ПКМ — под ноги") .. (if #parts > 0 then " · " .. table.concat(parts, " · ") else "")
		return
	end
	local low = item.mag <= math.ceil(def.Mag * 0.2)
	ammo.mag.Text = tostring(item.mag)
	ammo.mag.TextColor3 = if low then C.red else C.text
	ammo.rest.Text = "/ " .. item.reserve
	local fire = if def.Pump then "помповый" elseif def.Bolt then "ручной затвор" elseif def.Auto then "очередь" else "одиночный"
	local sight = if def.Optic then (if State.optic then " · T: снять оптику" else " · T: поставить оптику") else ""
	ammo.mode.Text = if State.attr("ReloadAt") > 0 then Lang.t("Перезарядка") else Lang.t(fire) .. Lang.t(sight) .. (if #parts > 0 then " · " .. table.concat(parts, " · ") else "")
end

-- Прицел строго в центре -------------------------------------------------------------------

local function buildCross()
	local f = UI.box(root, 0, 0, 0, 0, { Position = UDim2.fromScale(0.5, 0.5), BackgroundTransparency = 1 })
	cross = { frame = f, lines = {} }
	for i = 1, 4 do
		local vertical = i <= 2
		cross.lines[i] = UI.new("Frame", {
			Size = if vertical then UDim2.fromOffset(2, 11) else UDim2.fromOffset(11, 2),
			AnchorPoint = Vector2.new(0.5, 0.5),
			BackgroundColor3 = Color3.fromRGB(240, 244, 236),
			Stroke = { C.black, 1, 0.55 },
			Parent = f,
		})
	end
	cross.dot = UI.new("Frame", { Size = UDim2.fromOffset(3, 3), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = Color3.fromRGB(240, 244, 236), Stroke = { C.black, 1, 0.55 }, Parent = f })
	marks = UI.box(root, 0, 0, 0, 0, { Position = UDim2.fromScale(0.5, 0.5), BackgroundTransparency = 1 })
	for i = 1, 4 do
		local m = UI.new("Frame", { Size = UDim2.fromOffset(2, 13), AnchorPoint = Vector2.new(0.5, 0.5), Rotation = 45 + (i - 1) * 90, BackgroundTransparency = 1, Parent = marks })
		local a = math.rad(45 + (i - 1) * 90)
		m.Position = UDim2.fromOffset(math.sin(a) * 17, -math.cos(a) * 17)
	end
end

local gap = 10
local function stepCross(dt: number)
	local def = State.weapon
	local show = State.alive and State.settings.cross and def ~= nil and def.Class ~= "Bomb" and State.aimK < 0.4 and State.sprintK < 0.5 and ViewModel.blocked < 0.6 and State.attr("ReloadAt") <= 0
	cross.frame.Visible = show
	if show then
		local cone = Vitals.cone(State.char, def, false, State.speed, State.crouch, State.air, State.heat)
		local fov = workspace.CurrentCamera.FieldOfView
		local want = math.tan(math.rad(cone)) / math.tan(math.rad(fov / 2)) * 540
		gap += (math.clamp(want, 5, 170) - gap) * math.min(1, dt * 16)
		cross.lines[1].Position = UDim2.fromOffset(0, -gap - 6)
		cross.lines[2].Position = UDim2.fromOffset(0, gap + 6)
		cross.lines[3].Position = UDim2.fromOffset(-gap - 6, 0)
		cross.lines[4].Position = UDim2.fromOffset(gap + 6, 0)
	end
end

-- дробины одного выстрела приходят пачкой: звук один, а цвет берём от самого удачного попадания
local markAt, markRank = 0, 0
local function hitMark(zone: string, killed: boolean)
	if not State.settings.marks then
		return
	end
	local rank = if killed then 3 elseif zone == "Head" then 2 else 1
	local same = os.clock() - markAt < 0.07
	if same and rank <= markRank then
		return
	end
	markAt, markRank = os.clock(), rank
	local color = if killed then C.red elseif zone == "Head" then Color3.fromRGB(255, 214, 120) else Color3.fromRGB(240, 244, 236)
	for _, m in marks:GetChildren() do
		m.BackgroundColor3 = color
		m.BackgroundTransparency = 0
		UI.tween(m, if killed then 0.55 else 0.28, { BackgroundTransparency = 1 })
	end
	if not same then
		Audio.ui("confirm")
	end
end

-- Лента и объявления ---------------------------------------------------------------------------

local function buildFeed()
	feed = UI.box(root, 0, 0, 640, 300, { Position = UDim2.new(1, -44, 0, 104), AnchorPoint = Vector2.new(1, 0), BackgroundTransparency = 1, List = { "y", 5, "right" } })
end

local CAUSE = { Blast = "взрыв", Bleed = "кровопотеря", Void = "падение", Fire = "огонь" }
local feedOrder = 0
local function pushFeed(data)
	feedOrder += 1
	local def = Weapons.get(data.weapon)
	local mine = State.card()
	local own = mine and (data.killerId == mine.Name or data.victimId == mine.Name)
	local row = UI.new("Frame", {
		Size = UDim2.fromOffset(0, 32), AutomaticSize = Enum.AutomaticSize.X, LayoutOrder = feedOrder,
		BackgroundColor3 = if own then Color3.fromRGB(58, 30, 24) else C.back, BackgroundTransparency = 0.25, Pad = { 12, 0 }, List = { "x", 9, "center" }, Parent = feed,
	})
	local function word(text, color, order)
		UI.new("TextLabel", { Size = UDim2.fromOffset(0, 32), AutomaticSize = Enum.AutomaticSize.X, Text = text, Raw = true, TextSize = 20, TextColor3 = color, FontFace = F.bold, LayoutOrder = order, Parent = row })
	end
	if data.killer then
		word(Lang.t(data.killer), teamColor(data.killerTeam), 1)
		if data.helper then
			word("+ " .. Lang.t(data.helper), C.dim, 2)
		end
	end
	word(Lang.t(if def then def.Name else CAUSE[data.weapon] or "—") .. (if data.wall then Lang.t(" · сквозь стену") else "") .. (if data.head then Lang.t(" · в голову") else ""), C.text, 3)
	word(Lang.t(data.victim), teamColor(data.victimTeam), 4)
	task.delay(6, function()
		row:Destroy()
	end)
	local rows = {}
	for _, r in feed:GetChildren() do
		if r:IsA("Frame") then
			table.insert(rows, r)
		end
	end
	if #rows > 6 then
		table.sort(rows, function(a, b)
			return a.LayoutOrder < b.LayoutOrder
		end)
		rows[1]:Destroy()
	end
end

local function buildBanner()
	banner = UI.box(root, 0, 0, 900, 90, { Position = UDim2.new(0.5, 0, 0, 190), AnchorPoint = Vector2.new(0.5, 0), BackgroundTransparency = 1 })
	-- тёмная подложка: на снегу и на небе белый текст иначе не виден
	UI.new("Frame", { Size = UDim2.new(1, 0, 1, 16), Position = UDim2.fromOffset(0, -6), BackgroundColor3 = Color3.fromRGB(10, 12, 12), BackgroundTransparency = 0.22, ZIndex = 0, Parent = banner })
	banner = { frame = banner, title = UI.text(banner, 0, 0, 900, 46, "", 36, { FontFace = F.bold, TextXAlignment = MID }), sub = UI.text(banner, 0, 46, 900, 28, "", 22, { TextXAlignment = MID, TextColor3 = C.text }), hide = 0 }
	final = UI.new("Frame", { Size = UDim2.new(1, 0, 0, 210), Position = UDim2.fromScale(0, 0.32), BackgroundColor3 = C.back, BackgroundTransparency = 0.25, Visible = false, Parent = root })
	final = {
		frame = final,
		line = UI.new("Frame", { Size = UDim2.new(1, 0, 0, 4), BackgroundColor3 = C.T, Parent = final }),
		title = UI.text(final, 0, 34, 0, 84, "", 72, { Size = UDim2.new(1, 0, 0, 84), FontFace = F.bold, TextXAlignment = MID }),
		sub = UI.text(final, 0, 122, 0, 40, "", 28, { Size = UDim2.new(1, 0, 0, 40), TextXAlignment = MID }),
	}
end

function HUD.announce(title: string, sub: string?, kind: string?)
	banner.title.Text = Lang.t(title)
	banner.title.TextColor3 = if kind == "Deny" then C.red else teamColor(kind)
	banner.sub.Text = Lang.t(sub or "")
	banner.hide = os.clock() + (if kind == "Deny" then 1.6 else 4)
	Audio.ui(if kind == "Deny" then "deny" else "alarm")
end

local function stepBanner()
	banner.frame.Visible = os.clock() < banner.hide
	local phase = State.current()
	local match = State.match
	local show = (phase == "RoundEnd" or phase == "MatchEnd") and (match:GetAttribute("Winner") or "") ~= ""
	final.frame.Visible = show
	if show then
		local winner = match:GetAttribute("Winner")
		local own = State.team() == winner
		final.line.BackgroundColor3 = teamColor(winner)
		final.title.TextColor3 = teamColor(winner)
		if phase == "MatchEnd" then
			final.title.Text = Lang.t(if own then "Матч за вами" else "Матч проигран")
			final.sub.Text = Lang.f("%s взяли %d раундов. Лучший боец: %s, %d", Config.Teams[winner].Name, match:GetAttribute("Wins") or Config.Match.WinsToFinish, match:GetAttribute("Best") or "", match:GetAttribute("BestKills") or 0)
		else
			final.title.Text = Lang.t(if own then "Раунд за вами" else "Раунд проигран")
			final.sub.Text = Lang.t(match:GetAttribute("Reason") or "")
		end
	end
end

-- Закладка, обезвреживание, подсказки --------------------------------------------------------------

local function buildUse()
	local f = UI.box(root, 0, 0, 420, 70, { Position = UDim2.new(0.5, 0, 0.5, 150), AnchorPoint = Vector2.new(0.5, 0), BackgroundTransparency = 1 })
	use = { frame = f }
	use.text = UI.text(f, 0, 0, 420, 30, "", 23, { TextXAlignment = MID })
	use.yield = UI.text(f, 0, 34, 420, 30, "U — сдаться: вы один против отряда", 21, { TextXAlignment = MID, TextColor3 = C.T, Visible = false })
	use.cry = UI.text(f, 0, 48, 420, 30, "F — позвать на помощь", 21, { TextXAlignment = MID, TextColor3 = C.T, Visible = false })
	use.bar = UI.box(f, 50, 38, 320, 8, { BackgroundColor3 = Color3.fromRGB(20, 22, 21), BackgroundTransparency = 0.25 })
	use.fill = UI.box(use.bar, 0, 0, 0, 8, { BackgroundColor3 = C.text })
end

local function onSite(): boolean
	local map = State.map()
	local markers = map and map:FindFirstChild("Markers")
	if markers and State.root then
		for _, name in { "SiteA", "SiteB" } do
			local zone = markers:FindFirstChild(name) :: BasePart?
			if zone then
				local p = zone.CFrame:PointToObjectSpace(State.root.Position)
				if math.abs(p.X) < zone.Size.X / 2 and math.abs(p.Z) < zone.Size.Z / 2 and math.abs(p.Y) < zone.Size.Y / 2 + 1 then
					return true
				end
			end
		end
	end
	return false
end

--[[
	Игрок стоит у заложенного заряда. Координаты приходят атрибутом: в первом
	кадре после закладки их ещё может не быть, а вычитание nil из вектора — это
	ошибка арифметики, которая обрывает весь шаг HUD. Подсказка в таком кадре
	просто не показывается.
]]
local function atBomb(match: Instance): boolean
	local pos, root = match:GetAttribute("BombPos"), State.root
	return pos ~= nil and root ~= nil and (root.Position :: Vector3 - (pos :: Vector3)).Magnitude < 6.5
end

local dropAt, dropFound = 0, nil :: Model?
local function nearDrop(): Model?
	if os.clock() > dropAt then
		dropAt = os.clock() + 0.15
		dropFound = nil
		local folder = State.at("Drops")
		local best = 7
		if folder and State.root then
			for _, model in folder:GetChildren() do
				local handle = model:FindFirstChild("Handle") :: BasePart?
				local dist = if handle then (handle.Position - State.root.Position).Magnitude else 99
				if dist < best then
					best, dropFound = dist, model :: Model
				end
			end
		end
	end
	return if dropFound and dropFound.Parent then dropFound else nil
end

-- Чужая растяжка или тротил рядом: видно, если смотреть под ноги
--[[
	Закладка под ногами: своя, товарищская или вражеская. Свою снять нельзя — её только взрывают,
	поэтому подсказка про неё молчит. Возвращает: есть ли, и врагом ли она положена.
]]
local mineAt, mineSeen, mineFoe = 0, false, false
local function mineNear(): (boolean, boolean)
	if os.clock() < mineAt or not State.root then
		return mineSeen, mineFoe
	end
	mineAt, mineSeen, mineFoe = os.clock() + 0.2, false, false
	local map, own = State.map(), (State.card() or { Name = "" }).Name
	for _, d in map and map:GetChildren() or {} do
		if (d.Name == "Wire" or d.Name == "Tnt") and d:IsA("Model") and d:GetAttribute("Holder") ~= own then
			local part = d:FindFirstChild("Cord") or d:FindFirstChild("Led")
			local to = part and (part :: BasePart).Position - workspace.CurrentCamera.CFrame.Position
			if to and to.Magnitude < 9 and workspace.CurrentCamera.CFrame.LookVector:Dot(to.Unit) > 0.5 then
				mineSeen, mineFoe = true, d:GetAttribute("Team") ~= State.team()
			end
		end
	end
	return mineSeen, mineFoe
end

local BUSY = { Plant = "Закладка заряда", Defuse = "Обезвреживание", Revive = "Перевязка товарища", Heal = "Перевязка", Yield = "Последний рубеж", Aid = "Перетягиваете рану", Treat = "Зашиваю рану", Tnt = "Закладка тротила", Wire = "Натягиваю растяжку", Cut = "Снимаю чужую закладку" }
local function stepUse()
	local text, k = "", nil
	local char, match = State.char, State.match
	local phase = State.current()
	local carried = if State.alive and char then State.attr("Out") > 0 else false
	-- «помощь» по вкусу игрока: напоминания перевязать или позвать на помощь можно выключить
	local aid, asked = State.settings.assist, false
	use.cry.Visible = aid and carried and (char:GetAttribute("Carrier") or "") == "" and State.now() - State.attr("CryAt") > 3.5
	if carried then
		asked = true -- всё, что показывает лежащему: звать ли на помощь, идёт ли медик
		k = if char:GetAttribute("Busy") == "Aid" then math.clamp((State.now() - State.attr("BusyAt")) / math.max(0.1, State.attr("BusyLen")), 0, 1) else math.clamp((State.attr("Out") - State.now()) / Config.Care.Fade, 0, 1)
		text = if (char:GetAttribute("Carrier") or "") ~= ""
			then "1 — «прикрывайся мной», 2 — «не надо»"
			elseif (char:GetAttribute("Helper") or "") ~= "" then Lang.f("К вам идёт %s: %d м. Держитесь: %d с", Lang.t(char:GetAttribute("Helper")), State.attr("HelperGap"), math.max(0, math.ceil(State.attr("Out") - State.now())))
			elseif char:GetAttribute("Busy") == "Aid" then "Перетягиваете рану… не отпускайте H"
			elseif char:GetAttribute("Stable") == true then "Кровь остановлена. Лежите и ждите медика, F — позвать"
			else Lang.f("Вы ранены. Держите H, чтобы перетянуть рану самому. Осталось %d с", math.max(0, math.ceil(State.attr("Out") - State.now())))
	elseif State.alive and char and Carry.busy() then
		k = 1 - math.clamp((State.now() - State.attr("DragAt")) / Config.Care.DragTime, 0, 1)
		text = if char:GetAttribute("Shield") then "Отпустите ПКМ, чтобы тащить. X — бросить" else "Держите ПКМ — закрыться телом. X — бросить"
	elseif State.alive and char then
		local busy = char:GetAttribute("Busy") or ""
		if (char:GetAttribute("Treated") or "") ~= "" then
			asked = true
		elseif busy ~= "" then
			k = math.clamp((State.now() - State.attr("BusyAt")) / math.max(0.1, State.attr("BusyLen")), 0, 1)
			text = BUSY[busy] or ""
		elseif phase == "Freeze" then
			text = "B — закупка, V — быстрый чат"
		elseif phase == "Live" then
			local bomb = match:GetAttribute("Bomb")
			local body = Carry.target()
			if char:GetAttribute("Bomb") and match:GetAttribute("Mode") ~= "Story" and match:GetAttribute("Mode") ~= "Case" and onSite() then
				text = "Держите F, чтобы заложить заряд"
			elseif bomb == "Planted" and State.team() == "G" and atBomb(match) then
				text = "Держите F, чтобы обезвредить"
			elseif body then
				asked = true
				text = if not body.mate then "X — тащить"
					elseif State.bandages > 0 then "Держите F — перевязать. X — тащить"
					else "Нужен бинт. X — тащить"
			elseif aid and Carry.patient() then
				text = "Держите F — зашить рану"
			else
				local near = nearDrop()
				local here, foe = mineNear()
				if here then
					text = if foe then "Чужая закладка! Держитесь от неё подальше или снимите: F" else "Закладка товарища: держите F, чтобы снять"
				elseif near then
					text = Lang.f("F — подобрать %s  (%d / %d)", near:GetAttribute("Name"), near:GetAttribute("Mag"), near:GetAttribute("Reserve"))
				elseif State.attr("Tnt") > 0 then
					local tnt = State.attr("Tnt")
					text = Lang.f("%s · Y — растяжка: %d", Lang.t(if tnt == 1 then "K — заложить тротил" elseif tnt == 2 then "7 и ЛКМ — взорвать тротил" else "Тротил будет через раунд"), State.attr("Wires"))
				elseif Trail.active() then
					text = "Товарищ ранен: идите по стрелкам"
				elseif State.root then
					local song, silent = Radio.near(State.root.Position)
					if song then
						text = if silent then "F — включить музыку" else Lang.f("%s. F — следующая песня", song)
					end
				end
			end
		end
	end
	if asked and not aid then
		text = "" -- от подсказок о помощи игрок отказался: действие остаётся, напоминание — нет
	end

	-- сдача подсказывает себя сама: боец в одиннадцать секунд узнаёт, что раунд можно
	-- отдать, а не находит это случайно. Готовность считает Yield — то же условие,
	-- что и на сервере, поэтому подсказка не обещает то, что нажатие не примет.
	-- Рядом с другой подсказкой она висит своим отдельным слоем: остаться одному
	-- против отряда можно как раз у чужого тела, которое как раз и подсказывает X
	use.yield.Visible = Yield.ready()
	use.frame.Visible = text ~= "" or use.yield.Visible
	use.text.Text = Lang.t(text)
	use.bar.Visible = k ~= nil
	use.fill.Size = UDim2.fromScale(k or 0, 1)
end

-- Таблица по Tab ---------------------------------------------------------------------------------------

local function buildScores()
	local f = UI.new("Frame", { Size = UDim2.fromOffset(1180, 850), Position = UDim2.fromScale(0.5, 0.52), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = C.back, BackgroundTransparency = 0.08, Visible = false, ZIndex = 8, Parent = root })
	scores = { frame = f, T = {}, G = {} }
	scores.title = UI.text(f, 40, 24, 1100, 40, "", 28, { FontFace = F.bold, ZIndex = 8 })
	for n, team in { "T", "G" } do
		local x = 40 + (n - 1) * 560
		UI.box(f, x, 84, 540, 4, { BackgroundColor3 = teamColor(team), ZIndex = 8 })
		UI.text(f, x, 94, 300, 34, Config.Teams[team].Name, 25, { FontFace = F.bold, TextColor3 = teamColor(team), ZIndex = 8 })
		for i, head in { "У", "С", "П", "$" } do
			UI.text(f, x + 234 + i * 62, 94, 52, 34, head, 19, { TextXAlignment = RIGHT, TextColor3 = C.dim, ZIndex = 8 })
		end
		for i = 1, 15 do
			local y = 134 + (i - 1) * 46
			local row = UI.box(f, x, y, 540, 42, { BackgroundColor3 = C.panel, BackgroundTransparency = 0.35, ZIndex = 8 })
			local r = { frame = row, name = UI.text(row, 14, 0, 278, 42, "", 22, { ZIndex = 8, TextTruncate = Enum.TextTruncate.AtEnd }), cells = {} }
			for j = 1, 4 do
				r.cells[j] = UI.text(row, 234 + j * 62, 0, 52, 42, "", 21, { FontFace = F.mono, TextXAlignment = RIGHT, ZIndex = 8 })
			end
			scores[team][i] = r
		end
	end
end

HUD.board = false -- таблицу держит кнопка телефона
local tableAt = 0
local function stepScores()
	local open = State.current() ~= "Lobby" and not State.menu and (HUD.board or UserInputService:IsKeyDown(Config.Keys.Scores) or State.current() == "MatchEnd")
	local show = open and State.current() ~= "MatchEnd"
	local first = show and not scores.frame.Visible
	scores.frame.Visible = show
	if not show or not first and os.clock() < tableAt then
		return
	end
	tableAt = os.clock() + 0.25 -- таблица на тридцать строк
	local map = Maps.get(State.match:GetAttribute("Map"))
	local mode = Maps.Modes[State.match:GetAttribute("Mode")]
	scores.title.Text = Lang.f("%s · %s · %d : %d · до %d побед", map and map.Name or "", mode and mode.Name or "", State.match:GetAttribute("ScoreT") or 0, State.match:GetAttribute("ScoreG") or 0, State.match:GetAttribute("Wins") or Config.Match.WinsToFinish)
	for _, team in { "T", "G" } do
		local list = {}
		for _, card in State.roster:GetChildren() do
			if card:GetAttribute("Team") == team then
				table.insert(list, card)
			end
		end
		table.sort(list, function(a, b)
			return (a:GetAttribute("Kills") or 0) > (b:GetAttribute("Kills") or 0)
		end)
		for i, row in scores[team] do
			local card = list[i]
			row.frame.Visible = card ~= nil
			if card then
				local alive = card:GetAttribute("Alive")
				local own = card:GetAttribute("UserId") == State.player.UserId
				row.name.Text = Lang.t(card:GetAttribute("Name")) .. (if card:GetAttribute("Bot") then "  " .. Lang.t("бот") else "")
				row.name.TextColor3 = if own then Color3.new(1, 1, 1) elseif alive then C.text else C.dim
				row.name.FontFace = if own then F.bold else F.body
				row.frame.BackgroundTransparency = if alive then 0.35 else 0.75
				row.cells[1].Text = tostring(card:GetAttribute("Kills"))
				row.cells[2].Text = tostring(card:GetAttribute("Deaths"))
				row.cells[3].Text = tostring(card:GetAttribute("Assists"))
				row.cells[4].Text = if team == State.team() then tostring(card:GetAttribute("Money")) else "—"
			end
		end
	end
end

-- После гибели ---------------------------------------------------------------------------------------------

local function buildSpectator()
	local f = UI.box(root, 0, 0, 800, 90, { Position = UDim2.new(0.5, 0, 1, -170), AnchorPoint = Vector2.new(0.5, 1), BackgroundTransparency = 1 })
	spectator = { frame = f, title = UI.text(f, 0, 0, 800, 40, "", 30, { FontFace = F.bold, TextXAlignment = MID }), sub = UI.text(f, 0, 42, 800, 30, "", 21, { TextXAlignment = MID, TextColor3 = C.dim }) }
end

-- Табличка после гибели: кто, из чего и сколько вы прожили
local fate = {} :: any
local function buildFate()
	local f = UI.box(root, 0, 0, 720, 92, { Position = UDim2.new(0.5, 0, 1, -40), AnchorPoint = Vector2.new(0.5, 1), BackgroundColor3 = Color3.fromRGB(12, 13, 13), BackgroundTransparency = 0.16, Visible = false })
	UI.box(f, 0, 0, 6, 92, { BackgroundColor3 = C.red })
	fate.frame = f
	fate.who = UI.text(f, 28, 12, 664, 36, "", 28, { FontFace = F.bold })
	fate.how = UI.text(f, 28, 50, 664, 28, "", 21, { TextColor3 = C.dim })
end

local function tellFate(data)
	local lived = math.max(0, State.now() - math.max(fate.bornAt or 0, fate.liveAt or 0))
	local def = Weapons.get(data.weapon)
	fate.who.Text = if data.killer then Lang.f("Вас убил %s", data.killer) else Lang.t("Вы погибли")
	if data.killer then
		fate.who.TextColor3 = teamColor(data.killerTeam)
	else
		fate.who.TextColor3 = C.text
	end
	local how = Lang.t(if def then def.Name else CAUSE[data.weapon] or "—")
	if data.shards then
		how ..= Lang.t(", осколки")
	elseif data.head then
		how ..= Lang.t(", в голову")
	end
	if data.wall then
		how ..= Lang.t(" · сквозь стену")
	end
	fate.how.Text = how .. "  ·  " .. Lang.f("вы прожили %d мин %d с", lived // 60, lived % 60)
	fate.frame.Visible = true
end

local function stepSpectator()
	if State.alive then
		fate.frame.Visible = false
	end
	local phase = State.current()
	local on = not State.alive and phase ~= "Lobby" and phase ~= "Loading" and phase ~= "MatchEnd"
	spectator.frame.Visible = on
	if on then
		local char = State.spectating
		spectator.title.Text = if char then Lang.f("Глазами бойца: %s", char:GetAttribute("Nick") or "") else Lang.t(if State.team() then "Вы выбыли" else "Вы появитесь в следующем раунде")
		spectator.sub.Text = if char then Lang.t("ЛКМ — следующий боец") else ""
	end
end

-- Один с ботами: матч можно начать сначала или уйти, никого не подводя
local alone = {} :: any
local function buildAlone()
	local f = UI.box(root, 0, 0, 620, 96, { Position = UDim2.new(0.5, 0, 0.32, 226), AnchorPoint = Vector2.new(0.5, 0), BackgroundTransparency = 1, Visible = false })
	alone.frame = f
	for i, b in { { "Начать заново", "Again", C.T, Color3.fromRGB(24, 18, 12) }, { "В меню", "Leave", C.raised, C.text } } do
		local key = UI.new("TextButton", { Position = UDim2.fromOffset((i - 1) * 315, 0), Size = UDim2.fromOffset(305, 62), Text = b[1], TextSize = 26, FontFace = F.bold, BackgroundTransparency = 0, BackgroundColor3 = b[3], TextColor3 = b[4], Parent = f })
		key.Activated:Connect(function()
			Audio.ui("click")
			Net.send(b[2])
		end)
	end
	UI.text(f, 0, 68, 620, 26, "В матче только вы и боты", 18, { TextXAlignment = MID, TextColor3 = C.dim })
end
local function stepAlone()
	alone.frame.Visible = State.current() == "MatchEnd" and State.match:GetAttribute("Alone") == true
	State.free = alone.frame.Visible
end

local fastAt, slowAt = 0, 0
function HUD.step(dt: number)
	if screen.Enabled == State.menu then
		screen.Enabled = not State.menu
		fastAt, slowAt = 0, 0 -- вышли из меню: всё показать сразу
	end
	if State.menu then
		return
	end
	stepCross(dt)
	-- числа и надписи каждый кадр не меняются: патроны и подсказки — 30 раз в секунду, счёт и часы — 10
	local now = os.clock()
	if now >= fastAt then
		fastAt = now + 1 / 31
		stepBody()
		stepAmmo()
		stepUse()
		stepScores()
	end
	if now >= slowAt then
		slowAt = now + 0.1
		stepTop()
		stepBanner()
		stepSpectator()
		stepAlone()
	end
end

function HUD.start()
	root, screen = UI.screen("HUD", 10, 720)
	buildTop()
	buildBody()
	buildAmmo()
	buildCross()
	buildFeed()
	buildBanner()
	buildUse()
	buildScores()
	buildSpectator()
	buildFate()
	buildAlone()
	if UI.compact then
		-- телефон: снизу большие пальцы, поэтому жизнь уходит наверх, патроны — в середину низа
		local function shrink(f, k: number)
			local scale = Instance.new("UIScale")
			scale.Scale = k
			scale.Parent = f
		end
		body.frame.AnchorPoint, body.frame.Position = Vector2.zero, UDim2.fromOffset(16, 84)
		shrink(body.frame, 0.72)
		ammo.frame.AnchorPoint, ammo.frame.Position = Vector2.new(0.5, 1), UDim2.new(0.5, -45, 1, -76) -- под ними ряд оружия
		shrink(ammo.frame, 0.7)
		shrink(scores.frame, 0.8)
		shrink(banner.frame, 0.86)
		banner.frame.Position = UDim2.new(0.5, 0, 0, 130)
		use.frame.Position = UDim2.new(0.5, 0, 0.5, 90)
		shrink(feed, 0.8)
		feed.Position = UDim2.new(1, -16, 0, 84)
	elseif UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled then
		-- планшет: углы внизу тоже заняты пальцами
		body.frame.AnchorPoint, body.frame.Position = Vector2.zero, UDim2.fromOffset(24, 170)
		ammo.frame.AnchorPoint, ammo.frame.Position = Vector2.new(0.5, 1), UDim2.new(0.5, -160, 1, -76)
		use.frame.Position = UDim2.new(0.5, 0, 0.5, 40)
	end
	State.Spawned:Connect(function()
		fate.bornAt = State.now()
	end)

	Net.on("Confirm", hitMark)
	Net.on("Feed", function(data)
		pushFeed(data)
		local mine = State.card()
		if mine and data.victimId == mine.Name then
			tellFate(data)
		end
	end)
	Net.on("Announce", HUD.announce)
	Movement.said = function(text: string)
		Ragdoll.said(Lang.t(text))
	end
	Ragdoll.said = function(text: string)
		banner.title.Text, banner.sub.Text = "", "«" .. text .. "»"
		banner.hide = os.clock() + 4
	end
	State.match:GetAttributeChangedSignal("Phase"):Connect(function()
		local phase = State.current()
		if phase == "RoundEnd" or phase == "MatchEnd" then
			Audio.ui(if State.match:GetAttribute("Winner") == State.team() then "win" else "lose")
		elseif phase == "Live" then
			Audio.ui("radio")
			fate.liveAt = State.now()
		elseif phase == "Freeze" then
			fate.frame.Visible = false
		end
	end)
end

return HUD
