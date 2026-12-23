-- Точка входа сервера: группы столкновений, общие службы и подбор матчей.
local PhysicsService = game:GetService("PhysicsService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

-- Место открыли вторым поверх первого, и всё в нём удвоилось: карта, лампы, сам сервер. Работает одна копия
if ReplicatedStorage:GetAttribute("Running") then
	warn("[Точка] В месте две копии игры. Лишнюю отключили; удалите её из Explorer")
	return
end
ReplicatedStorage:SetAttribute("Running", true)
local seen = {}
for _, item in workspace:GetChildren() do
	if item:IsA("Model") and (item.Name == "Lobby" or item.Name == "Map") then
		if seen[item.Name] or item.Name == "Map" then
			item:Destroy()
		end
		seen[item.Name] = true
	end
end

Players.CharacterAutoLoads = false

-- Табличка с подсказкой нужна только в редакторе
local note = workspace:FindFirstChild("ReadMe")
if note then
	note:Destroy()
end

for _, name in { "Characters", "Bullets", "Debris" } do
	pcall(function()
		PhysicsService:RegisterCollisionGroup(name)
	end)
end
-- Пули не упираются в модели людей: попадания в тело считает Hitbox.
PhysicsService:CollisionGroupSetCollidable("Bullets", "Characters", false)
PhysicsService:CollisionGroupSetCollidable("Bullets", "Debris", false)
PhysicsService:CollisionGroupSetCollidable("Debris", "Characters", false)
PhysicsService:CollisionGroupSetCollidable("Debris", "Debris", false)
-- Свои не толкаются в дверях
PhysicsService:CollisionGroupSetCollidable("Characters", "Characters", false)

require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Net"))
local Server = script.Parent
for _, name in { "AntiCheat", "Chat", "Profile", "Shop", "Tasks", "Board", "Lobby" } do
	require(Server:WaitForChild(name)).start()
end
