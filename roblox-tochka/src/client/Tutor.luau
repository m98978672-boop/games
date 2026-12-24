--[[
	Обучение новичка. Один раз за всё время, сразу после выбора языка, игра спрашивает, показать ли
	основы; ответ хранится в профиле, и больше вопроса не будет. Согласился — восемь коротких
	страниц, а в первом матче тренер по одному просит сделать самое нужное и сам замечает, что
	сделано. Открыть заново можно в настройках.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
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

-- { заголовок, вступление, { { клавиша, что делает } } }
local PAGES = {
	{ "Ходьба и укрытия", "Стоячего и бегущего видно и слышно дальше всех. Живут те, кто двигается от угла к углу.", {
		{ "Ctrl", "Бежать. Кончается дыхание — прицел дрожит" }, { "Shift", "Присесть, держать" }, { "C", "Лечь и встать" }, { "Q  E", "Выглянуть из-за угла" }, { "Alt", "Идти тихо: шагов почти не слышно" } } },
	{ "Стрельба", "Разброс растёт от бега, страха, ран и длинных очередей. Два-три патрона с паузой точнее магазина подряд.", {
		{ "ЛКМ  ПКМ", "Огонь и прицел" }, { "R", "Перезарядка. Патроны из магазина не пропадают" }, { "T", "Снять или поставить оптику" }, { "L", "Сошки пулемёта: на пол, подоконник, ящик" }, { "X", "Протереть стекло прицела, осмотреть оружие" } } },
	{ "Закупка", "Магазин открыт перед раундом. Деньги дают за убийства, задания и победы.", {
		{ "B", "Открыть магазин" }, { "1 … 6", "Полка и товар на ней" }, { "R", "Вернуть последнюю покупку" }, { "400 $", "Набор сапёра: полка 5, правительство, режим с зарядом. Снимает заряд вдвое быстрее" } } },
	{ "Броня", "Жилет не убавляет урон, а держит или не держит пулю. Пластина закрывает середину груди и спины.", {
		{ "Грудь", "Пуля остановлена: раны нет, но удар ломает рёбра" }, { "Бока", "У лёгких жилетов здесь только ткань" }, { "Лицо", "Каска закрывает темя и виски, лицо и шея открыты" }, { "Износ", "Каждая пуля крошит пластину. Перед и спина считаются отдельно" } } },
	{ "Раны", "Здоровье — это не всё: важно, куда попало. Смотрите на фигурку слева внизу.", {
		{ "H", "Держать: перевязать себя. Останавливает кровь, ставит шину" }, { "Рёбра", "Не вдохнуть и не побежать. Побежите — обломок проткнёт лёгкое" }, { "Лёгкое", "Без повязки вы задохнётесь за минуту" }, { "Глаза", "Осколок в лицо может ослепить на глаз или совсем" } } },
	{ "Свои и раненые", "Упавший ещё жив. Стрелки на полу приведут к нему.", {
		{ "F", "Рядом с раненым: перевязать" }, { "X", "Взять раненого и оттащить" }, { "H", "Лежите сами: перевязать себя из последних сил" }, { "V", "Быстрый чат: позвать, предупредить, попросить бинт" } } },
	{ "Задача раунда", "Мятежники закладывают заряд на точке А или Б, правительство мешает и снимает его. Название режима и цель — вверху экрана.", {
		{ "F", "Держать у заряда или на точке" }, { "↗ 40 м", "Стрелка вверху показывает, где цель" }, { "Стрелки", "Заблудились в миссии — на полу появится дорога" }, { "Tab", "Кто жив и какой счёт" } } },
	{ "Ещё пригодится", "Почти всё здесь ломается: стены, стёкла, бочки, магнитолы.", {
		{ "J", "Фонарик. Видно вам — видно и вас" }, { "4  5  6", "Гранаты. Держите огонь — выдержите запал" }, { "G", "Бросить оружие или заряд" }, { "F", "У магнитолы: следующая песня" }, { "M", "Меню" } } },
}

local screen: any
local coach: any
local drill = false -- тренер в матче
local at = 0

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

local function page(n: number)
	local p = PAGES[n]
	local f = sheet(690)
	UI.text(f, 44, 30, 700, 56, p[1], 42, { FontFace = F.bold })
	UI.text(f, 776, 38, 160, 40, `{n} / {#PAGES}`, 24, { TextXAlignment = Enum.TextXAlignment.Right, TextColor3 = C.dim, Raw = true })
	UI.text(f, 44, 92, 892, 66, p[2], 22, { TextColor3 = C.dim, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top })
	for i, row in p[3] do
		local y = 176 + (i - 1) * 80
		local line = UI.box(f, 44, y, 892, 70, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.3 })
		local chip = UI.box(line, 12, 11, 134, 48, { BackgroundColor3 = C.back })
		UI.text(chip, 0, 0, 134, 48, row[1], 21, { FontFace = F.bold, TextXAlignment = MID, TextColor3 = C.T })
		UI.text(line, 168, 0, 710, 70, row[2], 22, { TextWrapped = true })
	end
	if n > 1 then
		button(f, 44, 604, 180, "Назад", false, function()
			page(n - 1)
		end)
	end
	button(f, 400, 604, 180, "Закрыть", false, close)
	button(f, 676, 604, 260, if n < #PAGES then "Дальше" else "Понятно, в бой", true, function()
		if n < #PAGES then
			page(n + 1)
		else
			close()
		end
	end)
end

-- Открыть из настроек; тренер тоже начнёт сначала
function Tutor.open()
	drill, at = true, 1
	page(1)
end

local function ask()
	local f = sheet(330)
	UI.text(f, 0, 36, 980, 56, "Вы здесь впервые?", 42, { FontFace = F.bold, TextXAlignment = MID })
	UI.text(f, 90, 100, 800, 90, "Можем коротко показать основы: стрельба, броня, раны, закупка, заряд. Займёт минуту, а в первом матче подскажем по ходу дела.", 24, { TextXAlignment = MID, TextWrapped = true, TextColor3 = C.dim })
	button(f, 120, 226, 350, "Да, показать", true, function()
		save()
		Tutor.open()
	end)
	button(f, 510, 226, 350, "Нет, я разберусь", false, function()
		save()
		close()
	end)
end

-- Тренер: { что сделать, как, выполнено ли }
local held = nil :: number?
local function flag(name: string): () -> boolean
	return function()
		return State.char ~= nil and State.char:GetAttribute(name) == true
	end
end
local STEPS = {
	{ "Купите жилет", "B — магазин, полка 5", function() return State.vest ~= nil end, "Freeze" },
	{ "Пробегитесь", "Ctrl и вперёд", flag("Sprint") },
	{ "Присядьте", "Shift, держать", flag("Crouch") },
	{ "Выгляните", "Q или E у угла", function() return math.abs(State.attr("Lean")) > 0.3 end },
	{ "Лягте и встаньте", "C", flag("Prone") },
	{ "Прицельтесь", "Правая кнопка мыши", function() return State.aimK > 0.8 end },
	{ "Выстрелите", "Левая кнопка мыши", function()
		local mag = State.item and State.item.mag
		local shot = held ~= nil and mag ~= nil and mag < held
		held = mag
		return shot
	end },
	{ "Перезарядитесь", "R", function() return State.attr("ReloadAt") > 0 end },
	{ "Включите фонарик", "J. Ещё раз J — выключить", flag("Torch") },
}
local shownAt, doneAt = 0, 0

function Tutor.step(_dt: number)
	if not coach then
		return
	end
	local s = STEPS[at]
	if not drill or not s or not State.alive or State.menu then
		coach.frame.Visible = false
		return
	end
	local now = os.clock()
	if doneAt > 0 then
		if now - doneAt > 0.9 then
			at, doneAt, shownAt, held = at + 1, 0, now, nil
			drill = at <= #STEPS
		end
		return
	end
	if s[4] and State.current() ~= s[4] and not s[3]() then
		coach.frame.Visible = false
		if at == 1 then
			at, shownAt = 2, now
		end
		return
	end
	if shownAt == 0 or not coach.frame.Visible then
		shownAt = now
	end
	coach.frame.Visible = not State.buy
	coach.title.Text = `{at}/{#STEPS}  {Lang.t(s[1])}`
	coach.body.Text = Lang.t(s[2])
	coach.stripe.BackgroundColor3 = C.T
	if s[3]() then
		doneAt = now
		coach.stripe.BackgroundColor3 = C.good
		coach.body.Text = Lang.t("Готово")
		Audio.ui("soft")
	elseif now - shownAt > 45 then -- не до уроков: не настаиваем
		at, shownAt, held = at + 1, now, nil
		drill = at <= #STEPS
	end
end

function Tutor.start()
	local root = UI.screen("Coach", 12, 760)
	local f = UI.box(root, 48, 0, 420, 84, { Position = UDim2.new(0, 48, 0.5, -124), BackgroundColor3 = Color3.fromRGB(12, 13, 13), BackgroundTransparency = 0.2, Visible = false })
	coach = {
		frame = f,
		stripe = UI.box(f, 0, 0, 5, 84, { BackgroundColor3 = C.T }),
		title = UI.text(f, 22, 8, 390, 34, "", 25, { FontFace = F.bold, Raw = true }),
		body = UI.text(f, 22, 42, 390, 30, "", 20, { TextColor3 = C.dim, Raw = true }),
	}
	task.spawn(function()
		while not Poll.ready do
			task.wait(0.3)
		end
		task.wait(0.4)
		if not State.settings.tutor then
			ask()
		end
	end)
end

return Tutor
