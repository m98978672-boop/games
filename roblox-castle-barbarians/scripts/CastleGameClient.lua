-- Client-only class selection UI for the Castle & Barbarians prototype.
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
local playerGui = player:WaitForChild("PlayerGui")

if playerGui:FindFirstChild("CastleGameUI") then
	return
end

local gui = Instance.new("ScreenGui")
gui.Name = "CastleGameUI"
gui.ResetOnSpawn = false
gui.Parent = playerGui

local panel = Instance.new("Frame")
panel.Name = "ClassPanel"
panel.Position = UDim2.fromOffset(10, 10)
panel.Size = UDim2.fromOffset(260, 260)
panel.BackgroundColor3 = Color3.fromRGB(35, 35, 35)
panel.BorderColor3 = Color3.fromRGB(210, 170, 70)
panel.BorderSizePixel = 2
panel.Parent = gui

local title = Instance.new("TextLabel")
title.Name = "Title"
title.Position = UDim2.fromOffset(8, 6)
title.Size = UDim2.fromOffset(244, 26)
title.BackgroundTransparency = 1
title.Text = "Выбор класса"
title.TextColor3 = Color3.fromRGB(255, 225, 130)
title.TextScaled = true
title.Parent = panel

local status = Instance.new("TextLabel")
status.Name = "Status"
status.Position = UDim2.fromOffset(8, 214)
status.Size = UDim2.fromOffset(244, 40)
status.BackgroundTransparency = 1
status.Text = "Загрузка…"
status.TextColor3 = Color3.new(1, 1, 1)
status.TextWrapped = true
status.TextScaled = true
status.Parent = panel

local function updateState(state)
	if type(state) ~= "table" then
		return
	end
	local className = state.ClassName or "—"
	local side = state.Side or "—"
	status.Text = string.format("Класс: %s\nСторона: %s", className, side)
end

local function showResult(result)
	if type(result) == "table" and result.Ok then
		status.Text = "Выбран класс: " .. tostring(result.ClassName)
	else
		status.Text = type(result) == "table" and result.Message or "Не удалось выбрать класс."
	end
end

for index, className in ipairs(Config.ClassOrder) do
	local class = Config.Classes[className]
	local button = Instance.new("TextButton")
	button.Name = className .. "Button"
	button.Position = UDim2.fromOffset(8, 36 + (index - 1) * 34)
	button.Size = UDim2.fromOffset(244, 30)
	button.BackgroundColor3 = Color3.fromRGB(70, 90, 120)
	button.Text = class.Label
	button.TextColor3 = Color3.new(1, 1, 1)
	button.TextScaled = true
	button.Parent = panel
	button.MouseButton1Click:Connect(function()
		local ok, result = pcall(function()
			return selectClassRemote:Invoke(className)
		end)
		if ok then
			showResult(result)
		else
			status.Text = "Ошибка сервера: " .. tostring(result)
		end
	end)
end

classChangedRemote.OnClientEvent:Connect(updateState)
noticeRemote.OnClientEvent:Connect(function(message)
	status.Text = tostring(message)
end)

task.spawn(function()
	local ok, state = pcall(function()
		return getStateRemote:Invoke()
	end)
	if ok then
		updateState(state)
	else
		status.Text = "Не удалось получить состояние: " .. tostring(state)
	end
end)
