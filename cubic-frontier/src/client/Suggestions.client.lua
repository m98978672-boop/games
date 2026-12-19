-- Bulletin board is deliberately separate from chat. Server filters every entry.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local player = Players.LocalPlayer
local remote = ReplicatedStorage:WaitForChild("CubicSuggestions", 20)
if not remote then warn("[Кубический рубеж] Доска предложений недоступна."); return end
local gui = Instance.new("ScreenGui")
gui.Name = "CubicSuggestionsUI"
gui.ResetOnSpawn = false
gui.DisplayOrder = 20
gui.Parent = player:WaitForChild("PlayerGui")
local function element(class, parent, name)
    local e = Instance.new(class)
    e.Name = name
    e.Parent = parent
    return e
end
local function textStyle(e)
    e.Font = Enum.Font.Gotham
    e.TextColor3 = Color3.fromRGB(244, 237, 217)
    e.TextSize = 14
    e.BorderSizePixel = 0
end
local open = element("TextButton", gui, "Open")
open.Size = UDim2.fromOffset(170, 38)
open.Position = UDim2.new(1, -180, 0, 12)
open.BackgroundColor3 = Color3.fromRGB(64, 110, 91)
open.Text = "ИДЕИ И ГОЛОСОВАНИЕ"
open.TextScaled = true
textStyle(open)
local panel = element("Frame", gui, "Panel")
panel.AnchorPoint = Vector2.new(0.5, 0.5)
panel.Position = UDim2.fromScale(0.5, 0.5)
panel.Size = UDim2.new(0.9, 0, 0.85, 0)
panel.BackgroundColor3 = Color3.fromRGB(43, 35, 27)
panel.BorderSizePixel = 0
panel.Visible = false
local constraint = element("UISizeConstraint", panel, "SizeLimit")
constraint.MaxSize = Vector2.new(580, 540)
local title = element("TextLabel", panel, "Title")
title.Size = UDim2.new(1, -60, 0, 38)
title.Position = UDim2.fromOffset(15, 8)
title.BackgroundTransparency = 1
title.Text = "ПРЕДЛОЖЕНИЯ ДЛЯ ОБНОВЛЕНИЙ"
title.TextScaled = true
textStyle(title)
local close = element("TextButton", panel, "Close")
close.Size = UDim2.fromOffset(36, 36)
close.Position = UDim2.new(1, -43, 0, 8)
close.BackgroundColor3 = Color3.fromRGB(90, 72, 60)
close.Text = "×"
textStyle(close)
local input = element("TextBox", panel, "Input")
input.Size = UDim2.new(1, -30, 0, 42)
input.Position = UDim2.fromOffset(15, 52)
input.BackgroundColor3 = Color3.fromRGB(77, 66, 53)
input.PlaceholderText = "Напишите идею (3–100 символов)"
input.Text = ""
input.ClearTextOnFocus = false
textStyle(input)
local submit = element("TextButton", panel, "Submit")
submit.Size = UDim2.new(0.5, -18, 0, 35)
submit.Position = UDim2.fromOffset(15, 101)
submit.BackgroundColor3 = Color3.fromRGB(94, 148, 91)
submit.Text = "ОТПРАВИТЬ"
textStyle(submit)
local refresh = element("TextButton", panel, "Refresh")
refresh.Size = UDim2.new(0.5, -18, 0, 35)
refresh.Position = UDim2.new(0.5, 3, 0, 101)
refresh.BackgroundColor3 = Color3.fromRGB(85, 91, 80)
refresh.Text = "ОБНОВИТЬ СПИСОК"
textStyle(refresh)
local status = element("TextLabel", panel, "Status")
status.Size = UDim2.new(1, -30, 0, 40)
status.Position = UDim2.fromOffset(15, 141)
status.BackgroundTransparency = 1
status.Text = "Без ответов и чата · текст проверяет Roblox"
status.TextWrapped = true
textStyle(status)
local list = element("ScrollingFrame", panel, "List")
list.Size = UDim2.new(1, -30, 1, -195)
list.Position = UDim2.fromOffset(15, 185)
list.BackgroundTransparency = 1
list.BorderSizePixel = 0
list.ScrollBarThickness = 6
list.AutomaticCanvasSize = Enum.AutomaticSize.Y
list.CanvasSize = UDim2.fromOffset(0, 0)
local layout = element("UIListLayout", list, "Layout")
layout.Padding = UDim.new(0, 5)
layout.SortOrder = Enum.SortOrder.LayoutOrder
local function refreshList()
    status.Text = "Загрузка..."
    remote:FireServer("Read")
end
local function openBoard()
    if player:GetAttribute("InMatch") == true then return end
    panel.Visible = true
    refreshList()
end
open.Visible = player:GetAttribute("InMatch") ~= true
open.Activated:Connect(openBoard)
close.Activated:Connect(function() panel.Visible = false end)
refresh.Activated:Connect(refreshList)
submit.Activated:Connect(function()
    status.Text = "Отправка..."
    remote:FireServer("Submit", input.Text)
end)
player:GetAttributeChangedSignal("InMatch"):Connect(function()
    local inMatch = player:GetAttribute("InMatch") == true
    open.Visible = not inMatch
    if inMatch then panel.Visible = false end
end)
remote.OnClientEvent:Connect(function(action, value)
    if action == "Open" then openBoard()
    elseif action == "Status" and type(value) == "string" then
        status.Text = value
        if value == "Предложение отправлено." then input.Text = "" end
    elseif action == "List" and type(value) == "table" then
        for _, child in ipairs(list:GetChildren()) do if child:IsA("Frame") then child:Destroy() end end
        for i, row in ipairs(value) do
            if type(row.id) ~= "string" or type(row.text) ~= "string" then break end
            local item = element("Frame", list, "Idea")
            item.Size = UDim2.new(1, -8, 0, 64)
            item.BackgroundColor3 = Color3.fromRGB(75, 63, 49)
            item.BorderSizePixel = 0
            item.LayoutOrder = i
            local label = element("TextLabel", item, "Description")
            label.Size = UDim2.new(1, -115, 1, -8)
            label.Position = UDim2.fromOffset(6, 4)
            label.BackgroundTransparency = 1
            label.TextXAlignment = Enum.TextXAlignment.Left
            label.TextWrapped = true
            label.Text = tostring(i) .. ". " .. row.text
            textStyle(label)
            local vote = element("TextButton", item, "Vote")
            vote.Size = UDim2.fromOffset(100, 42)
            vote.Position = UDim2.new(1, -106, 0.5, -21)
            vote.BackgroundColor3 = row.voted and Color3.fromRGB(74, 98, 74) or Color3.fromRGB(97, 142, 88)
            vote.Text = (row.voted and "✓ " or "+1  ") .. tostring(row.votes or 0)
            textStyle(vote)
            vote.Activated:Connect(function() remote:FireServer("Vote", row.id) end)
        end
        status.Text = #value == 0 and "Пока нет предложений. Напишите первое!" or "Сортировка по голосам · один голос за идею"
    end
end)
