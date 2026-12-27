--!strict
--[[
	LobbyService — compatibility facade для старых вызовов этапов 1–5.
	Новая реализация живёт в Systems/LobbyManager: несколько комнат, хаб на 30
	игроков, роли, пароли и приватные серверы. Не инициализируйте оба модуля.
]]

local ServerScriptService = game:GetService("ServerScriptService")
local systems = ServerScriptService:FindFirstChild("Systems") or script.Parent.Parent:FindFirstChild("Systems")
assert(systems ~= nil, "Systems/LobbyManager не найден; проверьте установку этапа 6")
return require(systems:WaitForChild("LobbyManager"))
