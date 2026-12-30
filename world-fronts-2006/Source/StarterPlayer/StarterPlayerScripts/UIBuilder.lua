--!strict
-- World Fronts: 2006 — StarterPlayerScripts/UIBuilder.lua
-- Тема интерфейса 2006 года и фабрика простых элементов (компактные панели, пиктограммы).
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)

local UIBuilder = {}

UIBuilder.Theme = {
	bg = Color3.fromRGB(28, 34, 30),
	panel = Color3.fromRGB(42, 50, 44),
	panelAlt = Color3.fromRGB(34, 41, 36),
	border = Color3.fromRGB(96, 110, 92),
	text = Color3.fromRGB(222, 228, 214),
	textDim = Color3.fromRGB(170, 180, 164),
	accent = Color3.fromRGB(150, 170, 120),
	good = Color3.fromRGB(130, 190, 120),
	warn = Color3.fromRGB(210, 180, 90),
	bad = Color3.fromRGB(200, 110, 90),
	font = Enum.Font.SourceSans,
	fontBold = Enum.Font.SourceSansBold,
}

UIBuilder.root = nil :: ScreenGui?
UIBuilder.panels = {} :: { [string]: Frame }
UIBuilder.selectedId = nil :: number?
UIBuilder.selectListeners = {} :: { (number?) -> () }
UIBuilder.debug = false

local function ensurePlayerGui(): PlayerGui
	local players = game:GetService("Players")
	local player = players.LocalPlayer
	return player:WaitForChild("PlayerGui") :: PlayerGui
end

function UIBuilder.ensureRoot(): ScreenGui
	if UIBuilder.root ~= nil and UIBuilder.root.Parent ~= nil then
		return UIBuilder.root
	end
	local gui = ensurePlayerGui()
	local existing = gui:FindFirstChild("WorldFrontsUI")
	if existing == nil then
		existing = Instance.new("ScreenGui")
		existing.Name = "WorldFrontsUI"
		existing.ResetOnSpawn = false
		existing.IgnoreGuiInset = true
		existing.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
		existing.DisplayOrder = 10
		existing.Parent = gui
	end
	UIBuilder.root = existing :: ScreenGui
	return UIBuilder.root
end

function UIBuilder.frame(parent: Instance, name: string, size: UDim2, pos: UDim2, color: Color3?): Frame
	local f = Instance.new("Frame")
	f.Name = name
	f.Size = size
	f.Position = pos
	f.BackgroundColor3 = color or UIBuilder.Theme.panel
	f.BorderSizePixel = 1
	f.BorderColor3 = UIBuilder.Theme.border
	f.Parent = parent
	return f
end

function UIBuilder.label(parent: Instance, text: string, size: UDim2, pos: UDim2, textSize: number?): TextLabel
	local l = Instance.new("TextLabel")
	l.Size = size
	l.Position = pos
	l.BackgroundTransparency = 1
	l.Font = UIBuilder.Theme.font
	l.TextSize = textSize or 14
	l.TextXAlignment = Enum.TextXAlignment.Left
	l.TextColor3 = UIBuilder.Theme.text
	l.Text = text
	l.Parent = parent
	return l
end

function UIBuilder.button(parent: Instance, text: string, size: UDim2, pos: UDim2, onClick: () -> ()): TextButton
	local b = Instance.new("TextButton")
	b.Size = size
	b.Position = pos
	b.BackgroundColor3 = UIBuilder.Theme.panelAlt
	b.BorderSizePixel = 1
	b.BorderColor3 = UIBuilder.Theme.border
	b.Font = UIBuilder.Theme.fontBold
	b.TextSize = 14
	b.TextColor3 = UIBuilder.Theme.text
	b.AutoButtonColor = true
	b.Text = text
	b.Parent = parent
	b.MouseButton1Click:Connect(onClick)
	return b
end

function UIBuilder.scroller(parent: Instance, name: string, size: UDim2, pos: UDim2): ScrollingFrame
	local s = Instance.new("ScrollingFrame")
	s.Name = name
	s.Size = size
	s.Position = pos
	s.BackgroundTransparency = 1
	s.BorderSizePixel = 0
	s.CanvasSize = UDim2.new(0, 0, 0, 0)
	s.AutomaticCanvasSize = Enum.AutomaticSize.Y
	s.ScrollBarThickness = 6
	s.ScrollBarImageColor3 = UIBuilder.Theme.border
	s.Parent = parent
	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 4)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = s
	return s
end

function UIBuilder.clear(container: Instance)
	for _, child in ipairs(container:GetChildren()) do
		if not child:IsA("UIListLayout") and not child:IsA("UIPadding") then
			child:Destroy()
		end
	end
end

function UIBuilder.panel(title: string, key: string, size: UDim2?): Frame
	local root = UIBuilder.ensureRoot()
	local existing = root:FindFirstChild("Panel_" .. key)
	local frame: Frame
	if existing ~= nil and existing:IsA("Frame") then
		frame = existing
		-- Панель пришла из .rbxlx: подключаем кнопку закрытия
		local header = frame:FindFirstChild("Header")
		local closeBtn = header ~= nil and header:FindFirstChild("Close") or nil
		if closeBtn ~= nil and closeBtn:IsA("TextButton") and closeBtn:GetAttribute("Bound") ~= true then
			closeBtn:SetAttribute("Bound", true)
			closeBtn.MouseButton1Click:Connect(function()
				frame.Visible = false
			end)
		end
	else
		frame = UIBuilder.frame(root, "Panel_" .. key, size or UDim2.new(0, 460, 0, 430), UDim2.new(0.5, -230, 0.5, -215))
		frame.Visible = false
		frame.ZIndex = 5
		local header = UIBuilder.frame(frame, "Header", UDim2.new(1, 0, 0, 26), UDim2.new(0, 0, 0, 0), UIBuilder.Theme.border)
		local lbl = UIBuilder.label(header, title, UDim2.new(1, -70, 1, 0), UDim2.new(0, 8, 0, 0), 15)
		lbl.Font = UIBuilder.Theme.fontBold
		lbl.TextColor3 = UIBuilder.Theme.bg
		local close = UIBuilder.button(header, "X", UDim2.new(0, 24, 0, 20), UDim2.new(1, -28, 0, 3), function()
			frame.Visible = false
		end)
		close.TextColor3 = UIBuilder.Theme.bg
		local body = Instance.new("Frame")
		body.Name = "Body"
		body.BackgroundTransparency = 1
		body.Size = UDim2.new(1, -16, 1, -36)
		body.Position = UDim2.new(0, 8, 0, 32)
		body.Parent = frame
	end
	UIBuilder.panels[key] = frame
	return frame
end

function UIBuilder.togglePanel(key: string)
	local frame = UIBuilder.panels[key]
	if frame == nil then return end
	local willShow = not frame.Visible
	for _, other in pairs(UIBuilder.panels) do
		other.Visible = false
	end
	frame.Visible = willShow
end

function UIBuilder.select(territoryId: number?)
	UIBuilder.selectedId = territoryId
	for _, fn in ipairs(UIBuilder.selectListeners) do
		task.spawn(function()
			pcall(fn, territoryId)
		end)
	end
end

function UIBuilder.onSelect(fn: (number?) -> ()): () -> ()
	table.insert(UIBuilder.selectListeners, fn)
	if UIBuilder.selectedId ~= nil then
		task.spawn(function() pcall(fn, UIBuilder.selectedId) end)
	end
	return function()
		for i, other in ipairs(UIBuilder.selectListeners) do
			if other == fn then
				table.remove(UIBuilder.selectListeners, i)
				break
			end
		end
	end
end

-- Пиктограмма территории по типу (встроенные символы, без внешних ассетов)
function UIBuilder.icon(terrType: string): string
	local def = Config.TERRITORY_TYPES[terrType]
	if def ~= nil and def.icon ~= nil then return def.icon end
	return "▢"
end

function UIBuilder.remote(name: string): RemoteEvent?
	local rs = game:GetService("ReplicatedStorage")
	local folder = rs:FindFirstChild("Remotes")
	if folder == nil then return nil end
	local ev = folder:FindFirstChild(name)
	if ev == nil or not ev:IsA("RemoteEvent") then return nil end
	return ev
end

function UIBuilder.fire(name: string, ...: any)
	local ev = UIBuilder.remote(name)
	if ev ~= nil then
		ev:FireServer(...)
	end
end

return UIBuilder
