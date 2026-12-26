--[[
	Картинка нагрудного регистратора: тёмные скруглённые края, надписи записи, помехи.
	Здесь же самочувствие бойца: пульс, дыхание, оглушение, помутнение от ран и оптика.
]]
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local Cam = require(script.Parent.Cam)
local ViewModel = require(script.Parent.ViewModel)
local Optic = require(script.Parent.Optic)
local Vitals = require(Shared.Vitals)

local Lang = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Lang)

local BodyCam = {}

local root, screen, edges, glitch, hurt, black
local rec, stamp, unit
local scope
local plates = {}
local grade, blur
local flash, haze, pain = 0, 0, 0
local pantAt = 0 -- когда снова хватать воздух ртом

local BLACK = Color3.new(0, 0, 0)

local function gradient(parent, rotation: number, points: { { number } }, color: Color3?)
	local keys = {}
	for _, p in points do
		table.insert(keys, NumberSequenceKeypoint.new(p[1], p[2]))
	end
	local g = Instance.new("UIGradient")
	g.Rotation = rotation
	g.Transparency = NumberSequence.new(keys)
	if color then
		g.Color = ColorSequence.new(color)
	end
	g.Parent = parent
	return g
end

local SIDE = { { 0, 0 }, { 0.18, 0.3 }, { 0.45, 0.72 }, { 0.75, 0.93 }, { 1, 1 } }
-- Угловой градиент гаснет к середине прямоугольника, иначе по его краю виден шов
local CORNER = { { 0, 0 }, { 0.12, 0.22 }, { 0.25, 0.6 }, { 0.36, 0.86 }, { 0.46, 1 }, { 1, 1 } }

local function edge(size: UDim2, pos: UDim2, anchor: Vector2, rotation: number, color: Color3?)
	local f = UI.new("Frame", { Size = size, Position = pos, AnchorPoint = anchor, BackgroundColor3 = color or BLACK, ZIndex = 2 })
	gradient(f, rotation, if rotation % 90 == 0 then SIDE else CORNER)
	return f
end

-- Четыре плавных края и четыре угла складываются в круглое затемнение линзы
local function buildEdges(parent, color: Color3?)
	local group = UI.new("CanvasGroup", { Name = "Edges", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Parent = parent })
	local list = {
		edge(UDim2.fromScale(0.34, 1), UDim2.fromScale(0, 0), Vector2.new(0, 0), 0, color),
		edge(UDim2.fromScale(0.34, 1), UDim2.fromScale(1, 0), Vector2.new(1, 0), 180, color),
		edge(UDim2.fromScale(1, 0.36), UDim2.fromScale(0, 0), Vector2.new(0, 0), 90, color),
		edge(UDim2.fromScale(1, 0.36), UDim2.fromScale(0, 1), Vector2.new(0, 1), 270, color),
		edge(UDim2.fromScale(0.62, 0.86), UDim2.fromScale(0, 0), Vector2.new(0, 0), 52, color),
		edge(UDim2.fromScale(0.62, 0.86), UDim2.fromScale(1, 0), Vector2.new(1, 0), 128, color),
		edge(UDim2.fromScale(0.62, 0.86), UDim2.fromScale(1, 1), Vector2.new(1, 1), 232, color),
		edge(UDim2.fromScale(0.62, 0.86), UDim2.fromScale(0, 1), Vector2.new(0, 1), 308, color),
	}
	for _, f in list do
		f.Parent = group
	end
	return group
end

-- Оправа линзы: толстая рамка со скруглением перекрывает углы кадра
local function buildRim(parent)
	for i = 1, 4 do
		local f = UI.new("Frame", {
			Size = UDim2.new(1, 26 - i * 10, 1, 26 - i * 10),
			Position = UDim2.fromScale(0.5, 0.5),
			AnchorPoint = Vector2.new(0.5, 0.5),
			BackgroundTransparency = 1,
			ZIndex = 3,
			Parent = parent,
			Stroke = { BLACK, 90, 0.82 - i * 0.04 },
		})
		local c = Instance.new("UICorner")
		c.CornerRadius = UDim.new(0.2, 0)
		c.Parent = f
	end
end

local function buildScope(parent)
	scope = UI.new("Frame", { Name = "Scope", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Visible = false, ZIndex = 6, Parent = parent })
	local ring = UI.new("Frame", {
		Name = "Ring",
		Size = UDim2.fromScale(0.92, 0.92),
		SizeConstraint = Enum.SizeConstraint.RelativeYY,
		Position = UDim2.fromScale(0.5, 0.5),
		AnchorPoint = Vector2.new(0.5, 0.5),
		BackgroundTransparency = 1,
		ZIndex = 6,
		Parent = scope,
	})
	local round = Instance.new("UICorner")
	round.CornerRadius = UDim.new(0.5, 0)
	round.Parent = ring
	local rim = Instance.new("UIStroke")
	rim.Color = Color3.fromRGB(6, 6, 7)
	rim.Thickness = 60
	rim.Parent = ring
	-- Чёрное поле вокруг круга: 16 пластин касаются его края, стыки закрывает обводка
	for i = 0, 15 do
		plates[i] = UI.new("Frame", {
			Name = "Plate",
			Size = UDim2.fromOffset(1600, 1600),
			AnchorPoint = Vector2.new(0.5, 0.5),
			Rotation = i * 22.5,
			BackgroundColor3 = Color3.fromRGB(6, 6, 7),
			ZIndex = 6,
			Parent = scope,
		})
	end
end

local reticle
local function line(parent, w: number, h: number, x: number, y: number, color: Color3?)
	return UI.new("Frame", {
		Size = UDim2.fromOffset(w, h),
		Position = UDim2.new(0.5, x, 0.5, y),
		AnchorPoint = Vector2.new(0.5, 0.5),
		BackgroundColor3 = color or Color3.fromRGB(12, 12, 12),
		ZIndex = 7,
		Parent = parent,
	})
end

local function buildReticle(kind: string, parent)
	local f = UI.new("Frame", { Name = kind, Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Visible = false, ZIndex = 7, Parent = parent })
	if kind == "PSO" then
		-- галочка, поправки вниз и дальномерная шкала слева
		for i = 0, 3 do
			local y = i * 46
			local s = if i == 0 then 20 else 13
			for _, side in { -1, 1 } do
				local l = line(f, s, 2, side * s * 0.34, y + s * 0.36)
				l.Rotation = side * 48
			end
		end
		for i = 1, 10 do
			for _, side in { -1, 1 } do
				line(f, 2, if i == 5 or i == 10 then 14 else 8, side * (30 + i * 15), 8)
			end
		end
		line(f, 150, 2, -250, 190)
		for i = 0, 4 do
			line(f, 28, 2, -190 - i * 30, 184 - i * i * 6 - 18)
			UI.text(f, 0, 0, 20, 18, tostring(2 + i * 2), 15, { Position = UDim2.new(0.5, -198 - i * 30, 0.5, 140 - i * i * 6), TextColor3 = BLACK, ZIndex = 7 })
		end
	elseif kind == "PU" then
		-- пенёк и два горизонтальных бруска
		local post = line(f, 7, 300, 0, 152)
		post.Name = "Post"
		line(f, 300, 6, -190, 0)
		line(f, 300, 6, 190, 0)
	else
		line(f, 2000, 2, 0, 0)
		line(f, 2, 2000, 0, 0)
		line(f, 340, 6, -330, 0)
		line(f, 340, 6, 330, 0)
		line(f, 6, 340, 0, 330)
		for i = 1, 5 do
			for _, side in { -1, 1 } do
				line(f, 5, 5, side * i * 26, 0)
				line(f, 5, 5, 0, side * i * 26)
			end
		end
	end
	return f
end

local reticles = {}

local net
local frames, frameTime = 0, 0
local function buildText()
	local info = UI.new("Frame", { Size = UDim2.fromOffset(420, 90), Position = UDim2.new(1, -44, 0, 36), AnchorPoint = Vector2.new(1, 0), BackgroundTransparency = 1, ZIndex = 5, Parent = root })
	stamp = UI.text(info, 0, 0, 420, 26, "", 21, { FontFace = UI.F.mono, TextXAlignment = Enum.TextXAlignment.Right, TextTransparency = 0.12, ZIndex = 5 })
	unit = UI.text(info, 0, 27, 420, 24, "", 18, { FontFace = UI.F.mono, TextXAlignment = Enum.TextXAlignment.Right, TextTransparency = 0.25, ZIndex = 5 })
	-- связь и частота кадров, левее даты
	net = UI.text(root, 0, 0, 250, 52, "", 18, { Size = UDim2.fromOffset(250, 52), Position = UDim2.new(1, -372, 0, 36), AnchorPoint = Vector2.new(1, 0), FontFace = UI.F.mono, TextXAlignment = Enum.TextXAlignment.Right, TextYAlignment = Enum.TextYAlignment.Top, TextTransparency = 0.2, ZIndex = 5 })
	rec = UI.new("Frame", { Size = UDim2.fromOffset(120, 26), Position = UDim2.fromOffset(44, 36), BackgroundTransparency = 1, ZIndex = 5, Parent = root })
	UI.new("Frame", { Name = "Dot", Size = UDim2.fromOffset(13, 13), Position = UDim2.fromOffset(0, 7), BackgroundColor3 = UI.C.red, ZIndex = 5, Parent = rec })
	UI.text(rec, 24, 0, 90, 26, "REC", 21, { FontFace = UI.F.mono, ZIndex = 5 })
end

-- Помехи: несколько полос на долю секунды
local bars = {}
function BodyCam.glitch(power: number)
	for _, bar in bars do
		bar.Visible = math.random() < power
		bar.Position = UDim2.fromScale(math.random() * 0.3 - 0.15, math.random())
		bar.Size = UDim2.new(1.2, 0, 0, math.random(2, 26))
		bar.BackgroundTransparency = 0.62 + math.random() * 0.3
		bar.BackgroundColor3 = if math.random() < 0.5 then Color3.fromRGB(210, 220, 230) else Color3.fromRGB(20, 24, 30)
	end
	task.delay(0.05 + power * 0.07, function()
		for _, bar in bars do
			bar.Visible = false
		end
	end)
end

function BodyCam.stun(power: number)
	haze = math.max(haze, power)
	Audio.stun(power)
end

local arrows = {}
local arrowAt = 0
-- Откуда прилетело: красная скоба по кругу от центра
local function pointAt(dir: Vector3?)
	if not dir then
		return
	end
	arrowAt = arrowAt % 4 + 1
	local a = arrows[arrowAt]
	local flat = Vector3.new(-dir.X, 0, -dir.Z)
	if flat.Magnitude < 0.05 then
		return
	end
	a.world = flat.Unit
	a.at = os.clock()
end

local eyes, around, skyAt = 1, 1, 0
-- Полусфера над головой: один луч вверх давал щелчок яркости, когда из-под
-- ящика выходишь на солнце. Пять лучей меняют долю открытого неба плавно.
local SKY = {
	Vector3.new(0, 1, 0), Vector3.new(0.6, 1, 0), Vector3.new(-0.6, 1, 0),
	Vector3.new(0, 1, 0.6), Vector3.new(0, 1, -0.6),
}
local sky = 1 :: number -- доля открытого неба над камерой
local shade = RaycastParams.new()
shade.FilterType = Enum.RaycastFilterType.Exclude
function BodyCam.step(dt: number)
	local settings = State.settings
	local playing = not State.menu
	screen.Enabled = playing
	local camera = workspace.CurrentCamera
	local stress = State.attr("Stress")
	local hp = if State.alive then State.attr("HP") else 100
	local low = math.clamp((55 - hp) / 55, 0, 1)
	flash = math.max(0, flash - dt * 2.6)
	haze = math.max(0, haze - dt * 0.3)
	pain = math.max(0, pain - dt * 0.7)

	local short = if State.alive then 1 - Vitals.air(State.char) else 0 -- не хватает воздуха: темнеет по краям в такт вдохам
	local dark = settings.edge * 0.9 + stress * 0.22 + low * 0.18 + State.aimK * 0.08 + short * (0.4 + 0.12 * math.sin(os.clock() * 3.4))
	edges.GroupTransparency = 1 - math.clamp(dark, 0, 1)
	hurt.GroupTransparency = 1 - math.clamp(flash * 0.8 + low * 0.18 * (0.7 + 0.3 * math.sin(os.clock() * 5)), 0, 0.85)

	grade.Saturation = -low * 0.55 - short * 0.5 - haze * 0.4 - Vitals.daze(State.char) * 0.35
	grade.Contrast = 0.05 + stress * 0.08 + haze * 0.1
	--[[
		Глаза привыкают к свету: вышел из темноты — на миг слепит, вошёл с улицы в подвал — сначала почти
		ничего не видно, и это проходит за несколько секунд. К свету привыкают быстро, к темноте медленно.
	]]
	if os.clock() > skyAt then
		skyAt = os.clock() + 0.1
		shade.FilterDescendantsInstances = { State.at("Characters"), camera }
		local from = camera.CFrame.Position
		local open = 0
		for _, dir in SKY do
			if not workspace:Raycast(from, dir * 70, shade) then
				open += 1
			end
		end
		sky = open / #SKY
	end
	-- Сколько света дошло бы до глаз без тени от перекрытия: доля неба, а не
	-- «да/нет». Граница между тенью навеса и солнцем теперь плавная, за
	-- треть секунды, а не одним кадром.
	local want = 0.34 + 0.66 * sky
	around += (want - around) * math.min(1, dt * 3.2)
	eyes += (around - eyes) * math.min(1, dt * (if around > eyes then 1.7 else 0.4))
	-- Тени от перекрытия движок не рисует там, где нет солнца (рассеянный свет
	-- не блокируется), поэтому под накрытием кадр чуть уходит в тень руками.
	local cover = 1 - math.clamp((around - 0.34) / 0.66, 0, 1)
	grade.Brightness = (around - eyes) * 0.06 - cover * 0.035 + flash * -0.05 + math.noise(os.clock() * 7) * 0.008
	grade.TintColor = Color3.new(1, 1 - flash * 0.18 - low * 0.05, 1 - flash * 0.2 - low * 0.06)
	-- прицел сам по себе резкий: мутнеет он только от усталости глаза и грязного стекла (Optic)
	local daze = Vitals.daze(State.char)
	local wave = daze * (5 + 4 * math.sin(os.clock() * 1.7))
	blur.Size = math.clamp(haze * 18 + pain * 5 + math.max(0, stress - 0.75) * 6 + wave + math.max(0, short - 0.5) * 14 + Optic.blur, 0, 24)

	-- Связь: среднее за полсекунды, чтобы цифры не мельтешили
	frames += 1
	frameTime += dt
	if frameTime >= 0.5 then
		local fps = math.round(frames / frameTime)
		local ping = math.round(Players.LocalPlayer:GetNetworkPing() * 1000)
		local server = State.match:GetAttribute("ServerFps") or 0
		net.Text = Lang.f("ПИНГ %d мс\nКАДРЫ %d · СЕРВЕР %d", ping, fps, server)
		net.TextColor3 = if ping > 180 or fps < 28 or (server > 0 and server < 40) then UI.C.red elseif ping > 110 or fps < 45 or (server > 0 and server < 52) then UI.C.T else UI.C.text
		frames, frameTime = 0, 0
	end

	-- Запись
	local now = DateTime.now()
	stamp.Text = now:FormatUniversalTime("YYYY-MM-DD", "en-us") .. "  " .. now:FormatUniversalTime("HH:mm:ss", "en-us") .. "Z"
	rec.Dot.Visible = os.clock() % 1.2 < 0.75

	-- Оптика
	scope.Visible = ViewModel.scoped
	if ViewModel.scoped and State.optic then
		-- радиус круга — 46% высоты экрана в виртуальных пикселях интерфейса
		local reach = camera.ViewportSize.Y * 0.46 / root.UIScale.Scale + 800
		for i, plate in plates do
			local angle = math.rad(i * 22.5)
			plate.Position = UDim2.new(0.5, math.cos(angle) * reach, 0.5, math.sin(angle) * reach)
		end
		local kind = State.optic.Kind
		for name, f in reticles do
			f.Visible = name == kind or (name == "Mil" and kind ~= "PSO" and kind ~= "PU")
		end
	end

	-- Стрелки попаданий
	for _, a in arrows do
		local k = 1 - (os.clock() - a.at) / 1.4
		a.frame.Visible = k > 0 and State.alive
		if k > 0 and a.world then
			local dir = camera.CFrame:VectorToObjectSpace(a.world)
			a.frame.Rotation = math.deg(math.atan2(dir.X, -dir.Z))
			a.bar.BackgroundTransparency = 1 - k * 0.8
		end
	end

	black.BackgroundTransparency = math.min(1, black.BackgroundTransparency + dt * 1.4)

	-- Пульс и дыхание
	if State.alive and playing then
		local fear = math.max(stress, low * 0.9)
		Audio.loop("Heart", Sounds.Heart, math.clamp((fear - 0.3) * 1.5, 0, 1), 0.9 + fear * 0.65)
		-- одышка: чем меньше сил и больше груз, тем громче и чаще
		local tired = 1 - State.stamina
		local puffed = math.clamp((tired - 0.3) / 0.6, 0, 1)
		if short > 0.15 then -- частые мелкие вдохи
			Audio.loop("Breath", Sounds.BreathScared, 0.6 + short * 0.6, 1.05 + short * 0.4)
		elseif fear > 0.42 or puffed > 0.05 then
			Audio.loop("Breath", Sounds.BreathScared, math.clamp(math.max(fear * 0.9, 0.25 + puffed), 0, 1.25), 0.86 + math.max(fear * 0.24, puffed * 0.34))
			if puffed > 0.75 and os.clock() > pantAt and State.char then -- согнулся и хватает воздух ртом
				pantAt = os.clock() + 2.6 + math.random() * 2.4
				Audio.voice(State.char, if math.random() < 0.3 then "cough" else "winded", 0.55)
			end
		else
			Audio.loop("Breath", Sounds.BreathCalm, 0.7, 0.85)
		end
	else
		Audio.loop("Heart", nil, 0)
		Audio.loop("Breath", nil, 0)
	end
end

function BodyCam.start()
	root, screen = UI.screen("BodyCam", 5)
	edges = buildEdges(root)
	buildRim(edges)
	hurt = buildEdges(root, Color3.fromRGB(150, 16, 12))
	hurt.GroupTransparency = 1
	glitch = UI.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, ClipsDescendants = true, ZIndex = 4, Parent = root })
	for _ = 1, 7 do
		table.insert(bars, UI.new("Frame", { Visible = false, ZIndex = 4, Parent = glitch }))
	end
	buildScope(root)
	reticle = UI.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, ZIndex = 7, Parent = scope })
	for _, kind in { "PSO", "PU", "Mil" } do
		reticles[kind] = buildReticle(kind, reticle)
	end
	for i = 1, 4 do
		local f = UI.new("Frame", { Size = UDim2.fromOffset(420, 420), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, Visible = false, ZIndex = 5, Parent = root })
		local bar = UI.new("Frame", { Size = UDim2.fromOffset(110, 9), Position = UDim2.new(0.5, 0, 0, 0), AnchorPoint = Vector2.new(0.5, 0), BackgroundColor3 = UI.C.red, ZIndex = 5, Parent = f })
		arrows[i] = { frame = f, bar = bar, at = -10, world = nil }
	end
	buildText()
	black = UI.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = BLACK, BackgroundTransparency = 1, ZIndex = 9, Parent = root })

	local camera = workspace.CurrentCamera
	grade = Instance.new("ColorCorrectionEffect")
	blur = Instance.new("BlurEffect")
	blur.Size = 0
	grade.Parent, blur.Parent = camera, camera
	Optic.build(scope)

	Net.on("Hurt", function(zone: string, amount: number, dir: Vector3?, cause: string)
		if cause == "Bleed" then
			flash = math.max(flash, 0.12)
			return
		end
		flash = math.clamp(0.35 + amount / 60, 0, 1)
		pain = math.max(pain, amount / 55)
		BodyCam.glitch(math.clamp(amount / 45, 0.25, 0.9))
		Cam.shake(0.7 + amount / 30)
		if dir then
			Cam.hit(dir, math.clamp(0.8 + amount / 22, 0.8, 4.5))
		end
		pointAt(dir)
		if zone == "Head" and cause == "Bullet" then
			BodyCam.stun(0.75)
		end
	end)
	Net.on("Blast", function(pos: Vector3, radius: number, kind: string?)
		if kind == "Nade" then
			radius *= 0.8 -- граната глушит только вблизи
		end
		local dist = (workspace.CurrentCamera.CFrame.Position - pos).Magnitude
		Cam.blast(pos, radius)
		if State.alive and dist < radius * 1.5 then
			BodyCam.stun(math.clamp(1.2 - dist / (radius * 1.5), 0.2, 1))
			BodyCam.glitch(0.8)
		end
	end)
	State.Spawned:Connect(function()
		flash, haze, pain = 0, 0, 0
		black.BackgroundTransparency = 0
		local team = State.team()
		local number = Players.LocalPlayer.UserId % 9000 + 1000
		unit.Text = Lang.f("КАМ %d  /  %s", math.abs(number), if team then Config.Teams[team].Short else "—")
	end)
	State.Died:Connect(function()
		BodyCam.glitch(1)
		task.delay(2.1, function()
			if not State.alive then
				UI.tween(black, 0.4, { BackgroundTransparency = 0 })
			end
		end)
	end)
end

return BodyCam
