--[[
	Обучение новичка. Один раз за всё время, сразу после выбора языка, игра спрашивает, пройти ли полигон;
	ответ хранится в профиле, и больше вопроса не будет. Согласился — попадает на карту «Полигон»
	и делает всё сам, шаг за шагом, см. server/arena/Train. Здесь только слова тренера и большая
	клавиша рядом с ними. Пройти ещё раз можно из настроек.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Lang = require(Shared.Lang)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local Poll = require(script.Parent.Poll)

local Tutor = {}
local C, F = UI.C, UI.F
local MID = Enum.TextXAlignment.Center
local INK = Color3.fromRGB(24, 18, 12)

-- Шаг полигона: { клавиша, что сделать, зачем }
local STEPS: { [string]: { string } } = {
	Walk = { "W A S D", "Дойдите до жёлтой черты", "Мышь — смотреть. Стрелки на земле ведут к цели" },
	Sprint = { "Ctrl", "Держите и бегите до красной черты", "Дыхание кончается: чем тяжелее груз, тем быстрее. Запыхавшись, не попадёшь" },
	Crouch = { "Shift", "Держите и пройдите под проволокой", "Пригнувшись, вы ниже, тише и точнее стреляете" },
	Prone = { "C", "Лягте и проползите", "Лежачего труднее заметить, и осколки идут над ним. Та же кнопка — встать" },
	Lean = { "Q  E", "Выгляните из-за бетонной стены", "Видно вас будет только наполовину" },
	Corner = { "ЛКМ", "Попадите в мишень за углом", "Выглядывая, можно стрелять. Две-три пули с паузой точнее очереди" },
	Buy = { "B", "Купите любой жилет", "Магазин, полка 5. Пластина держит пулю в середине груди и спины, бока и руки открыты" },
	Shoot = { "ПКМ", "Прицельтесь и уложите три мишени", "Дальше — мельче. Прицел ходит от дыхания: замрите перед выстрелом" },
	Reload = { "R", "Перезарядите оружие", "Патроны из неполного магазина не пропадают" },
	Nade = { "4", "Возьмите гранату и бросьте в красный квадрат", "Кнопка прицела — бросить близко, огня — далеко. Чем дольше держите, тем короче запал" },
	Blast = { "C", "Лягте за бетонный блок: сейчас рванёт", "Волна проходит над лежащим. Оглохнете и вы: в ушах звенит, пока слух не вернётся" },
	Heal = { "H", "Держите, чтобы перевязать руку", "Осколок задел руку. Кровь сама не остановится, а раненая рука водит прицел" },
	Dark = { "J", "Включите фонарик и пройдите подвал", "Видно вам — видно и вас" },
	Carry = { "X", "Возьмите раненого и дотащите до красного креста", "Та же кнопка — положить. Долго нести не выйдет: руки устают" },
	Revive = { "F", "Держите у раненого, чтобы перевязать", "На всё у него несколько минут. На полу к своим ведут такие же стрелки" },
	Defuse = { "F", "Держите у заряда, чтобы обезвредить", "Минута до взрыва. Чем чаще писк, тем меньше осталось" },
	Fight = { "ЛКМ", "За стеной двое противников. Выбейте их", "Пистолеты у них настоящие. Гранату, угол и укрытие вы уже знаете" },
	End = { "OK", "Полигон пройден", "Вы готовы. Возвращаемся в лобби" },
}

-- На телефоне вместо клавиш — надписи на кнопках экрана, см. Touch
local TOUCH: { [string]: string } = {
	Walk = "Стик", Sprint = "Бег", Crouch = "Сесть", Prone = "Лечь", Lean = "‹  ›", Corner = "Огонь", Buy = "Купить", Shoot = "Прицел", Reload = "Заряд. (R)",
	Nade = "Смена", Blast = "Лечь", Heal = "Бинт", Dark = "Свет", Carry = "Взять", Revive = "F", Defuse = "F", Fight = "Огонь",
}
local screen: any
local coach: any
local shownAt = 0

local function save()
	State.settings.tutor = true
	Net.send("Settings", State.settings)
end

local function close()
	if screen then
		screen:Destroy()
		screen = nil
	end
end

local function sheet(h: number): any
	close()
	local root
	root, screen = UI.screen("Tutor", 58, 760)
	local shade = UI.new("TextButton", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.back, BackgroundTransparency = 0.1, Parent = root })
	return UI.new("Frame", { Size = UDim2.fromOffset(980, h), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = C.panel, Parent = shade })
end

local function button(parent, x: number, y: number, w: number, text: string, main: boolean, fn: () -> ())
	local b = UI.new("TextButton", {
		Position = UDim2.fromOffset(x, y), Size = UDim2.fromOffset(w, 62), Text = text, TextSize = 25, FontFace = F.bold, BackgroundTransparency = 0,
		BackgroundColor3 = if main then C.T else C.raised, TextColor3 = if main then INK else C.text, Parent = parent,
	})
	b.MouseEnter:Connect(function()
		Audio.ui("hover")
	end)
	b.Activated:Connect(function()
		Audio.ui("click")
		fn()
	end)
end

-- На полигон. Открывается и из настроек
function Tutor.open()
	close()
	Net.send("Train")
end

local function ask()
	local f = sheet(330)
	UI.text(f, 0, 36, 980, 56, "Вы здесь впервые?", 42, { FontFace = F.bold, TextXAlignment = MID })
	UI.text(f, 90, 100, 800, 90, "На полигоне всё делают руками: бег, стрельба, граната, перевязка, раненый, заряд и первый бой. Около пяти минут.", 24, { TextXAlignment = MID, TextWrapped = true, TextColor3 = C.dim })
	button(f, 120, 226, 350, "На полигон", true, function()
		save()
		Tutor.open()
	end)
	button(f, 510, 226, 350, "Нет, я разберусь", false, function()
		save()
		close()
	end)
end

-- Один раз за всё время: игра придумана
local function fiction()
	local f = sheet(400)
	UI.text(f, 0, 36, 980, 56, "Это вымысел", 42, { FontFace = F.bold, TextXAlignment = MID })
	UI.text(f, 90, 104, 800, 170, "Всё в игре придумано: стороны, люди и события. Она не о настоящей войне, ни к чему не призывает и никого не хочет обидеть. Выкрики бойцов — часть роли, а не взгляды авторов. Не принимайте всерьёз и берегите себя.", 24, { TextXAlignment = MID, TextWrapped = true, TextColor3 = C.dim })
	button(f, 315, 300, 350, "Понятно", true, function()
		State.settings.fiction = true
		Net.send("Settings", State.settings)
		close()
		if not State.settings.tutor then
			ask()
		end
	end)
end

function Tutor.step(_dt: number)
	if coach then
		local on = State.match:GetAttribute("Mode") == "Train" and State.hall() > 0 and coach.id ~= nil
		coach.frame.Visible = on and not State.menu and not State.buy
		if not on then
			coach.id = nil
		end
		-- новое задание въезжает слева, чтобы его заметили
		local k = math.clamp((os.clock() - shownAt) / 0.3, 0, 1)
		coach.frame.Position = UDim2.new(0, 48 - 60 * (1 - k) ^ 2, 0.5, -250)
	end
end

local function show(id: string, n: number, all: number)
	if id == "Good" then
		coach.stripe.BackgroundColor3 = C.good
		coach.title.Text = `{n}/{all}  {Lang.t("Готово")}`
		Audio.ui("soft")
		return
	end
	local s = STEPS[id]
	if not s then
		return
	end
	coach.id, shownAt = id, os.clock()
	coach.stripe.BackgroundColor3 = C.T
	coach.key.Text = Lang.t(if UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled then TOUCH[id] or s[1] else s[1])
	coach.title.Text = `{n}/{all}  {Lang.t(s[2])}`
	coach.body.Text = Lang.t(s[3])
	coach.fill.Size = UDim2.new((n - 1) / math.max(1, all), 0, 0, 4)
end

function Tutor.start()
	local root = UI.screen("Coach", 12, 760)
	local f = UI.box(root, 48, 0, 480, 132, { Position = UDim2.new(0, 48, 0.5, -250), BackgroundColor3 = Color3.fromRGB(12, 13, 13), BackgroundTransparency = 0.15, Visible = false })
	local chip = UI.box(f, 20, 22, 108, 84, { BackgroundColor3 = C.raised })
	coach = {
		frame = f,
		stripe = UI.box(f, 0, 0, 5, 132, { BackgroundColor3 = C.T }),
		key = UI.text(chip, 0, 0, 108, 84, "", 28, { FontFace = F.bold, TextXAlignment = MID, TextColor3 = C.T, TextWrapped = true, Raw = true }),
		title = UI.text(f, 146, 10, 322, 54, "", 20, { FontFace = F.bold, TextWrapped = true, Raw = true }),
		body = UI.text(f, 146, 66, 322, 60, "", 16, { TextColor3 = C.dim, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top, Raw = true }),
		fill = UI.box(f, 0, 128, 0, 4, { BackgroundColor3 = C.good }),
	}
	Net.on("Task", show)
	task.spawn(function()
		while not Poll.ready do
			task.wait(0.3)
		end
		task.wait(0.4)
		if not State.settings.fiction then
			fiction()
		elseif not State.settings.tutor then
			ask()
		end
	end)
end

return Tutor
