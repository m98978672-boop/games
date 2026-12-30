-- Окно предложения (ShowProposal, разделы 15–16): решение Да/Нет/Отложить.
-- Отложить можно один раз (предложение вернётся через 3 хода); молчание
-- 2 хода — отказ. Шанс судьи показывается заранее: прозрачность причин.

local Style = require("./Style")

local ProposalWindow = {}
ProposalWindow.__index = ProposalWindow

local TIER_NAMES = { [1] = "спокойное", [2] = "среднее", [3] = "рискованное" }

function ProposalWindow.new(playerGui: PlayerGui, onAnswer: (string) -> ())
	local self = setmetatable({}, ProposalWindow)
	local gui = playerGui:FindFirstChild("WorldMap2006Gui")
	assert(gui, "ProposalWindow требует ScreenGui WorldMap2006Gui (создаётся TopBar)")
	local panel, content = Style.makeWindow(gui, "Предложение", UDim2.new(0, 460, 0, 320), function()
		-- Закрытие крестиком — молчание: предложение останется висеть,
		-- молчание 2 хода засчитается отказом (раздел 15).
		self:hide()
	end)
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.new(0.5, 0, 0.42, 0)
	local sizeConstraint = Instance.new("UISizeConstraint")
	sizeConstraint.MinSize = Vector2.new(320, 240)
	sizeConstraint.MaxSize = Vector2.new(620, 420)
	sizeConstraint.Parent = panel
	self.panel = panel
	self.onAnswer = onAnswer
	self.proposalId = ""

	self.heading = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 24), true, 16)
	self.text = Style.makeLabel(content, "", UDim2.new(1, -4, 0, 120), false, 14)
	self.text.Position = UDim2.new(0, 2, 0, 28)
	self.chance = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 24), true, 14)
	self.chance.Position = UDim2.new(0, 0, 0, 152)

	local function answerButton(text: string, x: number, answer: string)
		local button = Style.makeButton(content, text, UDim2.new(0, 132, 0, 34), function()
			self:hide()
			onAnswer(answer)
		end)
		button.Position = UDim2.new(0, x, 1, -38)
		return button
	end
	answerButton("Да", 6, "yes")
	answerButton("Нет", 152, "no")
	self.laterButton = answerButton("Отложить", 298, "later")

	panel.Visible = false
	return self
end

function ProposalWindow:show(payload: any)
	if type(payload) ~= "table" then
		return
	end
	self.proposalId = payload.proposalId or ""
	self.heading.Text = payload.title or "Предложение"
	local tierName = TIER_NAMES[payload.tier] or "?"
	self.text.Text = string.format(
		"Класс решения: %s. Ход %d.\n\n%s",
		tierName,
		payload.turn or 0,
		payload.text or ""
	)
	if payload.diplo then
		-- Дипломатическое предложение (этап 7): без класса риска и судьи,
		-- «Отложить» не предусмотрено — только Да/Нет до истечения срока.
		self.text.Text = payload.text or ""
		self.chance.Text = payload.note or ""
		self.laterButton.Visible = false
		self.panel.Visible = true
		return
	end
	self.laterButton.Visible = true
	self.chance.Text = string.format(
		"Судья: шанс успеха %d%% (балл страны %d). Взвесьте риск!",
		payload.chance or 0,
		payload.score or 0
	)
	-- «Отложить» недоступно, если уже использовано (сервер проверит ещё раз).
	local canLater = payload.canLater ~= false
	self.laterButton.Active = canLater
	self.laterButton.AutoButtonColor = canLater
	self.panel.Visible = true
end

function ProposalWindow:hide()
	self.panel.Visible = false
end

return ProposalWindow
