-- Стиль интерфейса 2006 года (раздел 6): серые окна с синим заголовком,
-- толстой тёмной рамкой, прямоугольные кнопки с «объёмом» (светлая верхняя и
-- левая грани, тёмные нижняя и правая), шрифты Arial/ArialBold.
-- Никаких скруглений, градиентов и полупрозрачности.

local Style = {}

local GREY = BrickColor.new("Medium stone grey").Color
local DARK = BrickColor.new("Black").Color
local LIGHT = BrickColor.new("White").Color
local BLUE = BrickColor.new("Bright blue").Color

Style.Colors = {
	Grey = GREY,
	Dark = DARK,
	Light = LIGHT,
	Blue = BLUE,
	TextOnGrey = Color3.fromRGB(10, 10, 10),
	TextOnBlue = Color3.fromRGB(255, 255, 255),
}

-- «Объём» кнопки: светлые грани сверху/слева, тёмные снизу/справа.
local function addBevel(container: GuiObject)
	local function edge(name: string, size: UDim2, position: UDim2, color: Color3)
		local frame = Instance.new("Frame")
		frame.Name = name
		frame.Size = size
		frame.Position = position
		frame.BackgroundColor3 = color
		frame.BorderSizePixel = 0
		frame.Parent = container
		return frame
	end
	edge("BevelTop", UDim2.new(1, 0, 0, 2), UDim2.new(0, 0, 0, 0), LIGHT)
	edge("BevelLeft", UDim2.new(0, 2, 1, 0), UDim2.new(0, 0, 0, 0), LIGHT)
	edge("BevelBottom", UDim2.new(1, 0, 0, 2), UDim2.new(0, 0, 1, -2), DARK)
	edge("BevelRight", UDim2.new(0, 2, 1, 0), UDim2.new(1, -2, 0, 0), DARK)
end

function Style.makeButton(parent: GuiObject, text: string, size: UDim2, onClick: () -> ()): TextButton
	local button = Instance.new("TextButton")
	button.Name = "Button"
	button.Size = size
	button.BackgroundColor3 = GREY
	button.BorderSizePixel = 0
	button.Font = Enum.Font.ArialBold
	button.TextSize = 15
	button.TextColor3 = Style.Colors.TextOnGrey
	button.Text = text
	button.AutoButtonColor = false
	addBevel(button)
	button.MouseButton1Click:Connect(onClick)
	button.Parent = parent
	return button
end

function Style.makeLabel(
	parent: GuiObject,
	text: string,
	size: UDim2,
	bold: boolean,
	textSize: number
): TextLabel
	local label = Instance.new("TextLabel")
	label.Name = "Label"
	label.Size = size
	label.BackgroundTransparency = 1
	label.BorderSizePixel = 0
	label.Font = if bold then Enum.Font.ArialBold else Enum.Font.Arial
	label.TextSize = textSize
	label.TextColor3 = Style.Colors.TextOnGrey
	label.TextXAlignment = Enum.TextXAlignment.Left
	label.TextYAlignment = Enum.TextYAlignment.Top
	label.TextWrapped = true
	label.Text = text
	label.Parent = parent
	return label
end

-- Окно в стиле 2006: серая рамка, синий заголовок, кнопка закрытия «X»
-- (если передан onClose). Возвращает (окно, содержимое).
function Style.makeWindow(
	parent: Instance,
	title: string,
	size: UDim2,
	onClose: (() -> ())?
): (Frame, Frame)
	local window = Instance.new("Frame")
	window.Name = "Window"
	window.Size = size
	window.BackgroundColor3 = GREY
	window.BorderSizePixel = 3
	window.BorderColor3 = DARK
	window.Parent = parent

	local titleBar = Instance.new("Frame")
	titleBar.Name = "TitleBar"
	titleBar.Size = UDim2.new(1, 0, 0, 26)
	titleBar.BackgroundColor3 = BLUE
	titleBar.BorderSizePixel = 0
	titleBar.Parent = window

	local titleLabel = Instance.new("TextLabel")
	titleLabel.Name = "Title"
	titleLabel.Size = UDim2.new(1, -34, 1, 0)
	titleLabel.Position = UDim2.new(0, 6, 0, 0)
	titleLabel.BackgroundTransparency = 1
	titleLabel.Font = Enum.Font.ArialBold
	titleLabel.TextSize = 15
	titleLabel.TextColor3 = Style.Colors.TextOnBlue
	titleLabel.TextXAlignment = Enum.TextXAlignment.Left
	titleLabel.Text = title
	titleLabel.Parent = titleBar

	if onClose then
		local close = Style.makeButton(titleBar, "X", UDim2.new(0, 26, 0, 22), onClose)
		close.Name = "CloseButton"
		close.Position = UDim2.new(1, -28, 0, 2)
	end

	local content = Instance.new("Frame")
	content.Name = "Content"
	content.Size = UDim2.new(1, -12, 1, -36)
	content.Position = UDim2.new(0, 6, 0, 32)
	content.BackgroundTransparency = 1
	content.BorderSizePixel = 0
	content.Parent = window
	return window, content
end

return Style
