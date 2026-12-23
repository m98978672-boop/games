--[[
	Мини-набор для интерфейса. Всё собирается кодом и без картинок.
	UI.screen даёт корень с виртуальной высотой 1080: размеры внутри можно писать в пикселях,
	на любом экране они масштабируются сами.
]]
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")

local Lang = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Lang)

local UI = {}

local function rgb(r, g, b)
	return Color3.fromRGB(r, g, b)
end

UI.C = {
	back = rgb(17, 19, 18),
	panel = rgb(27, 30, 28),
	raised = rgb(39, 43, 40),
	line = rgb(66, 72, 67),
	text = rgb(233, 235, 226),
	dim = rgb(152, 158, 148),
	T = rgb(222, 134, 58),
	G = rgb(98, 156, 220),
	red = rgb(226, 66, 50),
	good = rgb(140, 190, 96),
	black = rgb(0, 0, 0),
}

UI.F = {
	bold = Font.new("rbxasset://fonts/families/RobotoCondensed.json", Enum.FontWeight.Bold),
	body = Font.new("rbxasset://fonts/families/RobotoCondensed.json", Enum.FontWeight.Regular),
	mono = Font.new("rbxasset://fonts/families/RobotoMono.json", Enum.FontWeight.Medium),
}

local gui = (Players.LocalPlayer :: any):WaitForChild("PlayerGui")

function UI.new(class: string, props: { [string]: any }, children: { any }?): any
	local inst = Instance.new(class) :: any
	if inst:IsA("GuiObject") then
		inst.BorderSizePixel = 0
		if class == "TextLabel" or class == "TextButton" or class == "TextBox" then
			inst.FontFace = UI.F.body
			inst.TextColor3 = UI.C.text
			inst.BackgroundTransparency = 1
			inst.Text = ""
			inst.TextSize = 20
		elseif class ~= "TextButton" then
			inst.BackgroundColor3 = UI.C.panel
		end
		if inst:IsA("GuiButton") then
			inst.AutoButtonColor = false
		end
	end
	local parent = props.Parent
	for key, value in props do
		if key == "Parent" or key == "Raw" then
			continue
		elseif key == "Corner" then
			local c = Instance.new("UICorner")
			c.CornerRadius = UDim.new(0, value)
			c.Parent = inst
		elseif key == "Stroke" then
			local s = Instance.new("UIStroke")
			s.Color = value[1]
			s.Thickness = value[2] or 1
			s.Transparency = value[3] or 0
			s.ApplyStrokeMode = if value[4] then Enum.ApplyStrokeMode.Contextual else Enum.ApplyStrokeMode.Border
			s.Parent = inst
		elseif key == "Pad" then
			local p = Instance.new("UIPadding")
			p.PaddingLeft, p.PaddingRight = UDim.new(0, value[1]), UDim.new(0, value[1])
			p.PaddingTop, p.PaddingBottom = UDim.new(0, value[2] or value[1]), UDim.new(0, value[2] or value[1])
			p.Parent = inst
		elseif key == "List" then
			local l = Instance.new("UIListLayout")
			l.FillDirection = if value[1] == "x" then Enum.FillDirection.Horizontal else Enum.FillDirection.Vertical
			l.Padding = UDim.new(0, value[2] or 0)
			l.SortOrder = Enum.SortOrder.LayoutOrder
			if value[3] == "center" then
				if value[1] == "x" then
					l.VerticalAlignment = Enum.VerticalAlignment.Center
				else
					l.HorizontalAlignment = Enum.HorizontalAlignment.Center
				end
			elseif value[3] == "right" then
				l.HorizontalAlignment = Enum.HorizontalAlignment.Right
			elseif value[3] == "bottom" then
				l.VerticalAlignment = Enum.VerticalAlignment.Bottom
			end
			l.Parent = inst
		elseif (key == "Text" or key == "PlaceholderText") and value ~= "" and not props.Raw then
			Lang.bind(inst, key, value) -- надпись переводится и обновляется при смене языка
		else
			inst[key] = value
		end
	end
	if children then
		for _, child in children do
			child.Parent = inst
		end
	end
	if parent then
		inst.Parent = parent
	end
	return inst
end

-- Прямоугольник: x, y, w, h в пикселях 1080-го экрана
function UI.box(parent, x, y, w, h, props)
	props = props or {}
	props.Position = props.Position or UDim2.fromOffset(x, y)
	props.Size = props.Size or UDim2.fromOffset(w, h)
	props.Parent = parent
	return UI.new("Frame", props)
end

function UI.text(parent, x, y, w, h, text, size, props)
	props = props or {}
	props.Position = props.Position or UDim2.fromOffset(x, y)
	props.Size = props.Size or UDim2.fromOffset(w, h)
	props.Text = text
	props.TextSize = size
	props.TextXAlignment = props.TextXAlignment or Enum.TextXAlignment.Left
	props.Parent = parent
	return UI.new("TextLabel", props)
end

local roots = {}
local function fit()
	local camera = workspace.CurrentCamera
	local view = if camera then camera.ViewportSize else Vector2.new(1920, 1080)
	local s = math.clamp(math.min(view.Y / 1080, view.X / 1500), 0.4, 2)
	for root, scale in roots do
		scale.Scale = s
		root.Size = UDim2.fromScale(1 / s, 1 / s)
	end
end

function UI.screen(name: string, order: number): (any, any)
	local screen = Instance.new("ScreenGui")
	screen.Name = name
	screen.DisplayOrder = order
	screen.ResetOnSpawn = false
	screen.IgnoreGuiInset = true
	screen.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	screen.Parent = gui
	local root = UI.new("Frame", { Name = "Root", BackgroundTransparency = 1, Parent = screen })
	local scale = Instance.new("UIScale")
	scale.Parent = root
	roots[root] = scale
	fit()
	return root, screen
end

-- Во сколько раз корень экрана увеличен относительно 1080-го
function UI.scale(root: any): number
	return if roots[root] then roots[root].Scale else 1
end

function UI.watch()
	local camera = workspace.CurrentCamera
	if camera then
		camera:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
	end
	fit()
end

function UI.tween(inst: any, time: number, goal: { [string]: any }, style: Enum.EasingStyle?): Tween
	local tween = TweenService:Create(inst, TweenInfo.new(time, style or Enum.EasingStyle.Quad, Enum.EasingDirection.Out), goal)
	tween:Play()
	return tween
end

function UI.clock(seconds: number): string
	local s = math.max(0, math.ceil(seconds))
	return ("%d:%02d"):format(s // 60, s % 60)
end

return UI
