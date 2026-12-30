--!strict
-- World Fronts: 2006 — StarterPlayerScripts/ClientBootstrap.client.lua
-- Клиентский вход: инициализация хранилища, ожидание Remotes, уведомление сервера о готовности.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local StateStore = require(script.Parent:WaitForChild("StateStore"))
local UIBuilder = require(script.Parent:WaitForChild("UIBuilder"))

local player = Players.LocalPlayer

StateStore.init()

-- Запрос состояния после загрузки персонажа и при повторном респавне
local function requestState()
	task.wait(0.5)
	UIBuilder.fire("GetState")
end

if player.Character ~= nil then
	task.spawn(requestState)
end
player.CharacterAdded:Connect(function()
	task.spawn(requestState)
end)

-- Периодический запрос состояния (страховка от потери пакета)
task.spawn(function()
	while true do
		task.wait(20)
		if StateStore.state == nil or os.clock() - StateStore.lastUpdate > 15 then
			UIBuilder.fire("GetState")
		end
	end
end)

-- Показ ошибок клиента в Output для отладки в Studio
local ok, err = pcall(function()
	local remotes = ReplicatedStorage:WaitForChild("Remotes", 30)
	assert(remotes ~= nil, "Remotes folder is missing")
end)
if not ok then
	warn("[ClientBootstrap] " .. tostring(err))
end

print("[WorldFronts2006] Client ready for " .. player.Name)
