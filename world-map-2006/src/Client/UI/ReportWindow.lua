-- Окно отчёта о ходе (ShowReport): что произошло за прошлый ход и почему.
-- Боевые отчёты добавятся на этапе 4 в тот же журнал строк.

local Style = require("./Style")

local ReportWindow = {}
ReportWindow.__index = ReportWindow

function ReportWindow.new(playerGui: PlayerGui)
	local self = setmetatable({}, ReportWindow)
	local gui = playerGui:FindFirstChild("WorldMap2006Gui")
	assert(gui, "ReportWindow требует ScreenGui WorldMap2006Gui (создаётся TopBar)")
	local panel, content = Style.makeWindow(gui, "Итог хода", UDim2.new(0, 520, 0, 360), function()
		self:hide()
	end)
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.new(0.5, 0, 0.5, 0)
	local sizeConstraint = Instance.new("UISizeConstraint")
	sizeConstraint.MinSize = Vector2.new(320, 240)
	sizeConstraint.MaxSize = Vector2.new(620, 460)
	sizeConstraint.Parent = panel
	self.panel = panel

	self.heading = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 22), true, 15)

	local scroll = Instance.new("ScrollingFrame")
	scroll.Name = "ReportScroll"
	scroll.Size = UDim2.new(1, 0, 1, -76)
	scroll.Position = UDim2.new(0, 0, 0, 26)
	scroll.BackgroundColor3 = BrickColor.new("White").Color
	scroll.BorderSizePixel = 2
	scroll.BorderColor3 = BrickColor.new("Black").Color
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
	scroll.CanvasSize = UDim2.new(0, 0, 0, 0)
	scroll.ScrollBarThickness = 10
	scroll.Parent = content

	self.textLabel = Instance.new("TextLabel")
	self.textLabel.Name = "ReportText"
	self.textLabel.Size = UDim2.new(1, -8, 0, 0)
	self.textLabel.Position = UDim2.new(0, 4, 0, 4)
	self.textLabel.AutomaticSize = Enum.AutomaticSize.Y
	self.textLabel.BackgroundTransparency = 1
	self.textLabel.Font = Enum.Font.Arial
	self.textLabel.TextSize = 13
	self.textLabel.TextColor3 = Color3.fromRGB(10, 10, 10)
	self.textLabel.TextXAlignment = Enum.TextXAlignment.Left
	self.textLabel.TextYAlignment = Enum.TextYAlignment.Top
	self.textLabel.TextWrapped = true
	self.textLabel.Text = ""
	self.textLabel.Parent = scroll

	local okButton = Style.makeButton(content, "OK", UDim2.new(0, 120, 0, 32), function()
		self:hide()
	end)
	okButton.Position = UDim2.new(1, -120, 1, -36)
	panel.Visible = false
	return self
end

function ReportWindow:show(turn: number, lines: { string })
	self.heading.Text = "Ход " .. tostring(turn) .. " завершён. Производство и расход по странам:"
	self.textLabel.Text = table.concat(lines, "\n")
	self.panel.Visible = true
end

function ReportWindow:hide()
	self.panel.Visible = false
end

return ReportWindow
