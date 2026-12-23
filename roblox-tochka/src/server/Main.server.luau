-- Точка входа сервера: группы столкновений и запуск матча.
local PhysicsService = game:GetService("PhysicsService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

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
require(script.Parent:WaitForChild("Match")).start()
