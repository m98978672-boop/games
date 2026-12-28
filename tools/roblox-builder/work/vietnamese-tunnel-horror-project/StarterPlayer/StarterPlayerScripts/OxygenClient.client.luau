-- StarterPlayer/StarterPlayerScripts/OxygenClient (LocalScript)
-- Полоска кислорода для подводных участков Сектора 3. Источник правды — сервер (MapGenerator):
-- атрибуты игрока Underwater (bool) и Oxygen (0..100). Видна под водой и пока кислород не полный.

local Players = game:GetService("Players")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

local gui = Instance.new("ScreenGui")
gui.Name = "OxygenUI"
gui.DisplayOrder = 90
gui.ResetOnSpawn = false
gui.Parent = playerGui

local bar = Instance.new("Frame")
bar.Name = "Bar"
bar.AnchorPoint = Vector2.new(0.5, 1)
bar.Position = UDim2.new(0.5, 0, 1, -16)
bar.Size = UDim2.fromOffset(260, 16)
bar.BackgroundColor3 = Color3.fromRGB(10, 14, 12)
bar.BackgroundTransparency = 0.15
bar.BorderSizePixel = 0
bar.Parent = gui

local fill = Instance.new("Frame")
fill.Name = "Fill"
fill.Size = UDim2.fromScale(1, 1)
fill.BackgroundColor3 = Color3.fromRGB(170, 200, 210)
fill.BorderSizePixel = 0
fill.Parent = bar

local label = Instance.new("TextLabel")
label.Name = "Caption"
label.AnchorPoint = Vector2.new(0.5, 1)
label.Position = UDim2.new(0.5, 0, 1, -36)
label.Size = UDim2.fromOffset(260, 16)
label.BackgroundTransparency = 1
label.Text = "КИСЛОРОД"
label.Font = Enum.Font.SpecialElite
label.TextSize = 13
label.TextColor3 = Color3.fromRGB(200, 215, 215)
label.TextStrokeTransparency = 0.4
label.Parent = gui

local LOW_COLOR = Color3.fromRGB(205, 70, 55)
local OK_COLOR = Color3.fromRGB(170, 200, 210)

task.spawn(function()
	while true do
		task.wait(0.12)
		local oxygen = player:GetAttribute("Oxygen")
		local underwater = player:GetAttribute("Underwater") == true
		local value = typeof(oxygen) == "number" and oxygen or 100
		local visible = underwater or value < 99
		gui.Enabled = visible
		if visible then
			fill.Size = UDim2.fromScale(math.clamp(value / 100, 0, 1), 1)
			fill.BackgroundColor3 = value < 30 and LOW_COLOR or OK_COLOR
		end
	end
end)

print("[OxygenClient] Готов: полоска кислорода активна")
