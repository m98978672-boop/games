-- Клиентский скрипт. Запускается на устройстве каждого игрока.
-- Здесь живёт всё, что видит игрок: интерфейс, эффекты, управление.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage:WaitForChild("Config"))

print("[Client] " .. Config.GameName .. " загружена!")
