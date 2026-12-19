local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local player = Players.LocalPlayer
local shared = ReplicatedStorage:WaitForChild("Shared", 20)
local remote = ReplicatedStorage:WaitForChild("CubicAction", 20)
local state = ReplicatedStorage:WaitForChild("CubicState", 20)
if not shared or not remote or not state then return end
local techModule = shared:WaitForChild("TechTree", 20)
if not techModule then return end
local Tech = require(techModule)
local gui = Instance.new("ScreenGui")
gui.Name = "CubicResearchUI"
gui.ResetOnSpawn = false
gui.DisplayOrder = 15
gui.Parent = player:WaitForChild("PlayerGui")
local open = Instance.new("TextButton")
open.Name = "OpenResearch"
open.Size = UDim2.fromOffset(136, 36)
open.Position = UDim2.new(0, 10, 0.5, -18)
open.BackgroundColor3 = Color3.fromRGB(60, 109, 88)
open.TextColor3 = Color3.fromRGB(245, 237, 213)
open.Font = Enum.Font.GothamBold
open.TextSize = 12
open.Text = "ТЕХНОЛОГИИ"
open.Parent = gui
local panel = Instance.new("Frame")
panel.Name = "ResearchPanel"
panel.Size = UDim2.new(0.9, 0, 0.85, 0)
panel.AnchorPoint = Vector2.new(0.5, 0.5)
panel.Position = UDim2.fromScale(0.5, 0.5)
panel.BackgroundColor3 = Color3.fromRGB(43, 35, 27)
panel.Visible = false
panel.Parent = gui
local max = Instance.new("UISizeConstraint")
max.MaxSize = Vector2.new(530, 500)
max.Parent = panel
local title = Instance.new("TextLabel")
title.Size = UDim2.new(1, -60, 0, 40)
title.Position = UDim2.fromOffset(12, 8)
title.BackgroundTransparency = 1
title.TextColor3 = Color3.fromRGB(245, 237, 213)
title.Font = Enum.Font.GothamBold
title.TextSize = 15
title.Text = "ИССЛЕДОВАНИЯ КОМАНДЫ"
title.Parent = panel
local close = Instance.new("TextButton")
close.Size = UDim2.fromOffset(36, 36)
close.Position = UDim2.new(1, -44, 0, 8)
close.Text = "×"
close.Parent = panel
local help = Instance.new("TextLabel")
help.Size = UDim2.new(1, -24, 0, 35)
help.Position = UDim2.fromOffset(12, 49)
help.Text = "У кристалла · общие ресурсы · действуют до конца матча"
help.BackgroundTransparency = 1
help.TextColor3 = Color3.fromRGB(200, 190, 170)
help.Font = Enum.Font.Gotham
help.TextSize = 12
help.TextWrapped = true
help.Parent = panel
local scroll = Instance.new("ScrollingFrame")
scroll.Size = UDim2.new(1, -24, 1, -96)
scroll.Position = UDim2.fromOffset(12, 88)
scroll.BackgroundTransparency = 1
scroll.BorderSizePixel = 0
scroll.ScrollBarThickness = 6
scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
scroll.CanvasSize = UDim2.fromOffset(0, 0)
scroll.Parent = panel
local layout = Instance.new("UIListLayout")
layout.Padding = UDim.new(0, 5)
layout.SortOrder = Enum.SortOrder.LayoutOrder
layout.Parent = scroll
local buttons = {}
for i, node in ipairs(Tech.list) do
    local button = Instance.new("TextButton")
    button.Size = UDim2.new(1, -8, 0, 55)
    button.LayoutOrder = i
    button.Font = Enum.Font.Gotham
    button.TextSize = 13
    button.TextWrapped = true
    button.TextColor3 = Color3.fromRGB(245, 237, 213)
    button.Parent = scroll
    button.Activated:Connect(function() remote:FireServer("Research", node.id) end)
    buttons[node.id] = button
end
local function update()
    open.Visible = player:GetAttribute("InMatch") == true
    if not open.Visible then panel.Visible = false end
    for _, node in ipairs(Tech.list) do
        local button = buttons[node.id]
        local done = state:GetAttribute("Research" .. node.id) == true
        local locked = node.requires and not state:GetAttribute("Research" .. node.requires)
        button.BackgroundColor3 = done and Color3.fromRGB(66, 111, 76) or locked and Color3.fromRGB(65, 59, 54) or Color3.fromRGB(93, 80, 62)
        local status = done and "ИЗУЧЕНО" or locked and ("СНАЧАЛА: " .. Tech.byId[node.requires].name) or (node.stone .. " КАМНЯ + " .. node.ore .. " РУДЫ")
        button.Text = node.name .. " · " .. node.details .. "\n" .. status
    end
end
open.Activated:Connect(function() panel.Visible = not panel.Visible end)
close.Activated:Connect(function() panel.Visible = false end)
player:GetAttributeChangedSignal("InMatch"):Connect(update)
state.AttributeChanged:Connect(update)
update()
