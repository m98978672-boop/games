-- Серверный скрипт. Запускается один раз при старте игры.
-- Здесь живёт вся серверная логика: данные игроков, магазин, квесты и т.д.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage:WaitForChild("Config"))

print("[Server] " .. Config.GameName .. " запущен!")
print("[Server] Сообщение: " .. Config.WelcomeMessage)

-- Пример: приветствуем каждого зашедшего игрока
game.Players.PlayerAdded:Connect(function(player)
	print("[Server] Игрок зашёл: " .. player.Name)
end)
