-- Интерфейс: приветствие при входе + постоянный счётчик монет сверху.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

local screen = Instance.new("ScreenGui")
screen.Name = "HUD"
screen.ResetOnSpawn = false

-- Счётчик монет
local counter = Instance.new("TextLabel")
counter.Size = UDim2.fromOffset(220, 54)
counter.Position = UDim2.new(0.5, -110, 0, 14)
counter.BackgroundColor3 = Color3.fromRGB(20, 22, 28)
counter.BackgroundTransparency = 0.25
counter.TextColor3 = Color3.fromRGB(255, 200, 40)
counter.Font = Enum.Font.GothamBold
counter.TextSize = 26
counter.Text = "МОНЕТЫ: 0"
counter.Parent = screen

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 12)
corner.Parent = counter

-- Приветствие (исчезает через 4 секунды)
local toast = Instance.new("TextLabel")
toast.Size = UDim2.fromOffset(440, 44)
toast.Position = UDim2.new(0.5, -220, 0, 84)
toast.BackgroundColor3 = Color3.fromRGB(20, 22, 28)
toast.BackgroundTransparency = 0.35
toast.TextColor3 = Color3.fromRGB(255, 255, 255)
toast.Font = Enum.Font.Gotham
toast.TextSize = 20
toast.Text = Config.WelcomeMessage .. " Собери золотую монету!"
toast.Parent = screen

local toastCorner = Instance.new("UICorner")
toastCorner.CornerRadius = UDim.new(0, 10)
toastCorner.Parent = toast

task.delay(4, function()
	local fade = TweenService:Create(toast, TweenInfo.new(1), {
		TextTransparency = 1,
		BackgroundTransparency = 1,
	})
	fade:Play()
	fade.Completed:Wait()
	toast:Destroy()
end)

screen.Parent = playerGui

-- Обновление счёта при изменении leaderstats
task.spawn(function()
	local stats = player:WaitForChild("leaderstats")
	local coins = stats:WaitForChild("Монеты")
	local function update()
		counter.Text = "МОНЕТЫ: " .. coins.Value
	end
	coins.Changed:Connect(update)
	update()
end)
