-- Окно помощи (этап 9, обучение): кратко о том, как играть.

local Style = require("./Style")

local HelpWindow = {}
HelpWindow.__index = HelpWindow

local TEXT = [[КАК ИГРАТЬ

Цель: удержать 60% мира, пережить всех соперников
или набрать лучший счёт к ходу 150 (раздел 19).

Ход = месяц (фаза приказов 45 с, потом разрешение):
1) стройте фермы, шахты, заводы, казармы и крепости;
2) нанимайте войска (пехота, танки, артиллерия, ПВО — завод;
   корабли — порт; самолёты — аэродром);
3) ведите армии по своим и союзным землям, атакуйте чужие.
   Армия без еды, топлива и денег слабеет!
Атаковать проще так: выберите свой регион с войсками и кликните
соседний чужой регион — или нажмите кнопку «Атака → ...» в его панели.

Каждые 3 хода — предложение судьбы: Да / Нет / Отложить.
Шанс судьи виден заранее. Договоры и торговлю ищите
кнопкой «Дипломатия»: союз запрещает войну между вами.

Клик по региону — панель с постройками и приказами.
Окна двигаются за синий заголовок, как в Windows.
Кнопка «Автоход» сама отдаёт приказы ИИ и завершает ваш ход.
WASD/стрелки и колесо — камера; на телефоне — палец и щипок.
Пробел или «Готово» — завершить приказы раньше срока.

Туман войны (настройка лобби) скрывает состав чужих армий
вдали от ваших земель: соседи видны, дальний тыл — нет.]]

function HelpWindow.new(playerGui: PlayerGui)
	local self = setmetatable({}, HelpWindow)
	local gui = playerGui:FindFirstChild("WorldMap2006Gui")
	assert(gui, "HelpWindow требует ScreenGui WorldMap2006Gui (создаётся TopBar)")
	local panel, content = Style.makeWindow(gui, "Помощь", UDim2.new(0, 480, 0, 380), function()
		self:hide()
	end)
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.new(0.5, 0, 0.5, 0)
	self.panel = panel
	local label = Style.makeLabel(content, TEXT, UDim2.new(1, -8, 1, -44), false, 13)
	label.TextXAlignment = Enum.TextXAlignment.Left
	label.TextYAlignment = Enum.TextYAlignment.Top
	local okButton = Style.makeButton(content, "Понятно", UDim2.new(0, 140, 0, 32), function()
		self:hide()
	end)
	okButton.Position = UDim2.new(0.5, -70, 1, -36)
	panel.Visible = false
	return self
end

function HelpWindow:show()
	self.panel.Visible = true
end

function HelpWindow:hide()
	self.panel.Visible = false
end

return HelpWindow
