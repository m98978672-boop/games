-- Монеты: лидерборд + вращающаяся золотая монета, которую можно собрать.
-- Монета телепортируется в случайное место после каждого сбора.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))

-- Лидерборд: у каждого игрока есть папка leaderstats со счётчиком монет
local function onPlayerAdded(player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"

	local coins = Instance.new("IntValue")
	coins.Name = "Монеты"
	coins.Parent = stats

	stats.Parent = player
end

Players.PlayerAdded:Connect(onPlayerAdded)
for _, player in Players:GetPlayers() do
	onPlayerAdded(player)
end

-- Сама монета
local coin = Instance.new("Part")
coin.Name = "Монета"
coin.Shape = Enum.PartType.Cylinder
coin.Size = Vector3.new(0.4, 3, 3)
coin.Anchored = true
coin.CanCollide = false
coin.Material = Enum.Material.Neon
coin.Color = Color3.fromRGB(255, 200, 40)
coin.Parent = workspace

local glow = Instance.new("PointLight")
glow.Color = Color3.fromRGB(255, 200, 40)
glow.Range = 12
glow.Brightness = 2
glow.Parent = coin

local basePos = Vector3.new(0, 4, -10)
local time = 0

-- Покачивание и вращение
RunService.Heartbeat:Connect(function(deltaTime)
	time += deltaTime
	coin.CFrame = CFrame.new(basePos + Vector3.new(0, math.sin(time * 2) * 0.4, 0))
		* CFrame.Angles(0, time * 1.5, 0)
end)

-- Сбор: коснись — получи монеты, монета перелетает в другое место
local cooldown = false
coin.Touched:Connect(function(hit)
	if cooldown then
		return
	end
	local player = Players:GetPlayerFromCharacter(hit.Parent)
	if not player then
		return
	end

	cooldown = true

	local stats = player:FindFirstChild("leaderstats")
	local coins = stats and stats:FindFirstChild("Монеты")
	if coins then
		coins.Value += Config.CoinReward
		print("[Coins] " .. player.Name .. " собрал монету! Всего: " .. coins.Value)
	end

	basePos = Vector3.new(math.random(-40, 40), 4, math.random(-40, 40))
	task.wait(0.5)
	cooldown = false
end)
