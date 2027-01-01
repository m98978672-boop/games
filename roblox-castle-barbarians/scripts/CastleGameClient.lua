-- Client-only old-style UI for the Castle & Barbarians prototype.
-- Insert as a LocalScript in StarterPlayer.StarterPlayerScripts.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local player = Players.LocalPlayer
local shared = ReplicatedStorage:WaitForChild("CastleGame")
local Config = require(shared:WaitForChild("Config"))
local remotes = shared:WaitForChild("Remotes")
local selectClassRemote = remotes:WaitForChild("SelectClass")
local getStateRemote = remotes:WaitForChild("GetState")
local classChangedRemote = remotes:WaitForChild("ClassChanged")
local noticeRemote = remotes:WaitForChild("Notice")
local workRemote = remotes:WaitForChild("Work")
local depositRemote = remotes:WaitForChild("Deposit")
local decreeRemote = remotes:WaitForChild("IssueDecree")
local arrestRemote = remotes:WaitForChild("Arrest")
local releaseRemote = remotes:WaitForChild("Release")
local repairRemote = remotes:WaitForChild("RepairGate")
local quickChatRemote = remotes:WaitForChild("QuickChat")
local quickChatMessageRemote = remotes:WaitForChild("QuickChatMessage")
local playerGui = player:WaitForChild("PlayerGui")

if playerGui:FindFirstChild("CastleGameUI") then
	return
end

local gui = Instance.new("ScreenGui")
gui.Name = "CastleGameUI"
gui.ResetOnSpawn = false
gui.Parent = playerGui

local function frame(name, x, y, width, height)
	local object = Instance.new("Frame")
	object.Name = name
	object.Position = UDim2.fromOffset(x, y)
	object.Size = UDim2.fromOffset(width, height)
	object.BackgroundColor3 = Color3.fromRGB(35, 35, 35)
	object.BorderColor3 = Color3.fromRGB(210, 170, 70)
	object.BorderSizePixel = 2
	object.Parent = gui
	return object
end

local function label(parent, name, x, y, width, height, text)
	local object = Instance.new("TextLabel")
	object.Name = name
	object.Position = UDim2.fromOffset(x, y)
	object.Size = UDim2.fromOffset(width, height)
	object.BackgroundTransparency = 1
	object.Text = text
	object.TextColor3 = Color3.new(1, 1, 1)
	object.TextWrapped = true
	object.TextScaled = true
	object.Parent = parent
	return object
end

local function button(parent, name, x, y, width, height, text)
	local object = Instance.new("TextButton")
	object.Name = name
	object.Position = UDim2.fromOffset(x, y)
	object.Size = UDim2.fromOffset(width, height)
	object.BackgroundColor3 = Color3.fromRGB(70, 90, 120)
	object.Text = text
	object.TextColor3 = Color3.new(1, 1, 1)
	object.TextScaled = true
	object.Parent = parent
	return object
end

local classPanel = frame("ClassPanel", 10, 10, 260, 260)
label(classPanel, "Title", 8, 6, 244, 26, "Выбор класса").TextColor3 = Color3.fromRGB(255, 225, 130)
local stateLabel = label(classPanel, "State", 8, 214, 244, 40, "Загрузка…")

local actionPanel = frame("ActionPanel", 280, 10, 300, 350)
label(actionPanel, "Title", 8, 6, 284, 26, "Действия").TextColor3 = Color3.fromRGB(255, 225, 130)
local messageLabel = label(actionPanel, "Message", 8, 318, 284, 28, "")

local function showResult(result)
	if type(result) == "table" and result.Ok then
		messageLabel.Text = result.Message or "Готово."
	elseif type(result) == "table" then
		messageLabel.Text = result.Message or "Действие отклонено сервером."
	else
		messageLabel.Text = tostring(result)
	end
end

local function invoke(remote, ...)
	local args = { ... }
	local ok, result = pcall(function()
		return remote:Invoke(table.unpack(args))
	end)
	if ok then
		showResult(result)
	else
		messageLabel.Text = "Ошибка сервера: " .. tostring(result)
	end
end

for index, className in ipairs(Config.ClassOrder) do
	local class = Config.Classes[className]
	local classButton = button(classPanel, className .. "Button", 8, 36 + (index - 1) * 34, 244, 30, class.Label)
	classButton.MouseButton1Click:Connect(function()
		invoke(selectClassRemote, className)
	end)
end

local actionButtons = {
	{ "WorkButton", "Работать на поле", workRemote },
	{ "DepositButton", "Сдать урожай", depositRemote },
	{ "ArrestButton", "Арестовать у камеры", arrestRemote },
	{ "ReleaseButton", "Освободить из камеры", releaseRemote },
	{ "RepairButton", "Ремонт ворот", repairRemote },
}
for index, data in ipairs(actionButtons) do
	local actionButton = button(actionPanel, data[1], 8, 36 + (index - 1) * 34, 284, 30, data[2])
	actionButton.MouseButton1Click:Connect(function()
		invoke(data[3])
	end)
end

local decreeAssignments = {}
local decreeButtons = {}
for index = 1, 3 do
	local decreeButton = button(actionPanel, "DecreeButton" .. index, 8, 208 + (index - 1) * 28, 284, 24, "")
	decreeButton.Visible = false
	decreeButtons[index] = decreeButton
	decreeButton.MouseButton1Click:Connect(function()
		local decreeName = decreeAssignments[decreeButton]
		if decreeName then
			invoke(decreeRemote, decreeName)
		end
	end)
end

local quickPanel = frame("QuickChatPanel", 280, 370, 300, 190)
label(quickPanel, "Title", 8, 6, 284, 26, "Быстрая связь").TextColor3 = Color3.fromRGB(255, 225, 130)
local quickLog = label(quickPanel, "Log", 8, 126, 284, 56, "Нет сообщений")
for index, message in ipairs(Config.QuickChat.Messages) do
	local column = (index - 1) % 2
	local row = math.floor((index - 1) / 2)
	local quickButton = button(quickPanel, "QuickChatButton" .. index,
		8 + column * 144, 36 + row * 28, 136, 24, message)
	quickButton.MouseButton1Click:Connect(function()
		invoke(quickChatRemote, index)
	end)
end
quickChatMessageRemote.OnClientEvent:Connect(function(name, message)
	quickLog.Text = tostring(name) .. ": " .. tostring(message)
end)

local decreeSets = {
	King = { "Defense", "Harvest", "Release" },
	BarbarianKing = { "Rally", "Gather" },
}

local function updateState(state)
	if type(state) ~= "table" then
		return
	end
	local className = state.ClassName or "—"
	local side = state.Side or "—"
	local resources = state.Resources or {}
	local prisonerText = state.PrisonerCell and ("\nКамера: " .. tostring(state.PrisonerCell)) or ""
	stateLabel.Text = string.format(
		"Класс: %s\nСторона: %s | Урожай: %s | Ресурсы K/B: %s/%s%s",
		className,
		side,
		tostring(state.CarriedHarvest or 0),
		tostring(resources.Kingdom or 0),
		tostring(resources.Barbarians or 0),
		prisonerText
	)
	local set = decreeSets[className] or {}
	for index, decreeButton in ipairs(decreeButtons) do
		local decreeName = set[index]
		decreeAssignments[decreeButton] = decreeName
		decreeButton.Visible = decreeName ~= nil
		if decreeName then
			decreeButton.Text = Config.Decrees.Types[decreeName].Label
		end
	end
end

classChangedRemote.OnClientEvent:Connect(updateState)
noticeRemote.OnClientEvent:Connect(function(message)
	messageLabel.Text = tostring(message)
end)

task.spawn(function()
	local ok, state = pcall(function()
		return getStateRemote:Invoke()
	end)
	if ok then
		updateState(state)
	else
		messageLabel.Text = "Не удалось получить состояние: " .. tostring(state)
	end
end)
