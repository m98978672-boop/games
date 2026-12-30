-- Верхняя панель (раздел 20): счётчики ресурсов с изменением за ход, номер
-- хода и таймер, налоги, кнопки камеры, «Готово» и пауза хоста (раздел 11).

local Style = require("./Style")

local TopBar = {}
TopBar.__index = TopBar

export type Callbacks = {
	onFitView: () -> (),
	onZoomIn: () -> (),
	onZoomOut: () -> (),
	onReady: () -> (),
	onAutoOrders: () -> (),
	onPause: () -> (),
	onTax: (level: string) -> (),
	onDurationCycle: () -> (),
	onDiplomacy: () -> (),
	onHelp: () -> (),
}

local GREY_BUTTON = BrickColor.new("Medium stone grey").Color
local ACTIVE_TAX_COLOR = BrickColor.new("Bright yellow").Color

function TopBar.new(playerGui: PlayerGui, callbacks: Callbacks)
	local self = setmetatable({}, TopBar)
	local gui = Instance.new("ScreenGui")
	gui.Name = "WorldMap2006Gui"
	gui.DisplayOrder = 10
	gui.Parent = playerGui
	self.gui = gui

	local panel, content = Style.makeWindow(gui, "КАРТА МИРА 2006", UDim2.new(0, 360, 0, 286), nil)
	panel.AnchorPoint = Vector2.new(0, 0)
	panel.Position = UDim2.new(0, 8, 0, 8)
	self.panel = panel

	self.resourcesLabel = Style.makeLabel(content, "Загружаем карту…", UDim2.new(1, 0, 0, 44), true, 13)
	self.turnLabel = Style.makeLabel(content, "Лобби", UDim2.new(1, 0, 0, 18), true, 13)
	self.turnLabel.Position = UDim2.new(0, 0, 0, 46)

	local buttons = Instance.new("Frame")
	buttons.Name = "Buttons"
	buttons.Size = UDim2.new(1, 0, 0, 38)
	buttons.Position = UDim2.new(0, 0, 0, 66)
	buttons.BackgroundTransparency = 1
	buttons.Parent = content

	Style.makeButton(buttons, "Вся карта", UDim2.new(0, 88, 0, 36), callbacks.onFitView)
	local zoomOut = Style.makeButton(buttons, "-", UDim2.new(0, 38, 0, 36), callbacks.onZoomOut)
	zoomOut.Position = UDim2.new(0, 94, 0, 0)
	local zoomIn = Style.makeButton(buttons, "+", UDim2.new(0, 38, 0, 36), callbacks.onZoomIn)
	zoomIn.Position = UDim2.new(0, 138, 0, 0)
	self.readyButton = Style.makeButton(buttons, "Готово", UDim2.new(0, 88, 0, 36), callbacks.onReady)
	self.readyButton.Position = UDim2.new(0, 182, 0, 0)
	self.pauseButton = Style.makeButton(buttons, "Пауза", UDim2.new(0, 72, 0, 36), callbacks.onPause)
	self.pauseButton.Position = UDim2.new(0, 276, 0, 0)
	self.pauseButton.Visible = false

	-- Налоги (раздел 8.5): низкие / средние / высокие.
	local taxLabel = Style.makeLabel(content, "Налог:", UDim2.new(0, 52, 0, 28), true, 13)
	taxLabel.Position = UDim2.new(0, 0, 0, 110)
	self.taxButtons = {}
	local taxDefs = {
		{ level = "low", text = "Низкие", x = 56 },
		{ level = "medium", text = "Средние", x = 144 },
		{ level = "high", text = "Высокие", x = 232 },
	}
	for _, def in ipairs(taxDefs) do
		local level = def.level
		local button = Style.makeButton(content, def.text, UDim2.new(0, 84, 0, 30), function()
			callbacks.onTax(level)
		end)
		button.Position = UDim2.new(0, def.x, 0, 110)
		self.taxButtons[level] = button
	end

	-- Длительность хода (хост может изменить и в лобби, и по ходу игры).
	self.durationButton = Style.makeButton(content, "Ход: 45 с", UDim2.new(0, 132, 0, 30), callbacks.onDurationCycle)
	self.durationButton.Position = UDim2.new(0, 0, 0, 146)
	self.durationButton.Visible = false

	-- Автономный ход: серверный ИИ сам отдаёт приказы за вашу страну
	-- на этот ход и сразу отмечает страну готовой.
	self.autoButton = Style.makeButton(content, "Автоход", UDim2.new(0, 118, 0, 30), callbacks.onAutoOrders)
	self.autoButton.Position = UDim2.new(0, 140, 0, 146)
	self.autoButton.Visible = false

	-- Дипломатия и торговля (этап 7).
	self.diplomacyButton = Style.makeButton(content, "Дипломатия", UDim2.new(0, 132, 0, 30), callbacks.onDiplomacy)
	self.diplomacyButton.Position = UDim2.new(0, 0, 0, 182)
	self.helpButton = Style.makeButton(content, "Помощь", UDim2.new(0, 104, 0, 30), callbacks.onHelp)
	self.helpButton.Position = UDim2.new(0, 136, 0, 182)

	self.hint = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 28), false, 12)
	self.hint.Position = UDim2.new(0, 0, 0, 216)
	return self
end

function TopBar:setDurationVisible(visible: boolean, turnSeconds: number?)
	self.durationButton.Visible = visible
	if turnSeconds then
		self.durationButton.Text = "Ход: " .. tostring(turnSeconds) .. " с"
	end
end

function TopBar:setHint(text: string)
	self.hint.Text = text
end

function TopBar:setResourcesText(text: string)
	self.resourcesLabel.Text = text
end

function TopBar:setTurnText(text: string)
	self.turnLabel.Text = text
end

function TopBar:setReady(ready: boolean)
	self.readyButton.Text = if ready then "Готово!" else "Готово"
	self.readyButton.BackgroundColor3 = if ready then ACTIVE_TAX_COLOR else GREY_BUTTON
end

function TopBar:setAutoReady(ready: boolean, visible: boolean)
	self.autoButton.Visible = visible
	self.autoButton.Text = if ready then "Автоход: готово" else "Автоход"
	self.autoButton.BackgroundColor3 = if ready then ACTIVE_TAX_COLOR else GREY_BUTTON
end

function TopBar:setPauseVisible(visible: boolean)
	self.pauseButton.Visible = visible
end

function TopBar:setPaused(paused: boolean)
	self.pauseButton.Text = if paused then "Дальше" else "Пауза"
end

function TopBar:setTax(level: string)
	for key, button in pairs(self.taxButtons) do
		button.BackgroundColor3 = if key == level then ACTIVE_TAX_COLOR else GREY_BUTTON
	end
end

return TopBar
