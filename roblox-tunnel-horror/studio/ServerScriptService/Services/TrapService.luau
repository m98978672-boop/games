--!strict
--[[
	TrapService — compatibility facade для старых вызовов этапа 3.
	Восемь ловушек реализованы в Systems/TrapSystem; не инициализируйте оба модуля.
]]

local ServerScriptService = game:GetService("ServerScriptService")
local systems = ServerScriptService:FindFirstChild("Systems") or script.Parent.Parent:FindFirstChild("Systems")
assert(systems ~= nil, "Systems/TrapSystem не найден; проверьте установку этапа 6")
return require(systems:WaitForChild("TrapSystem"))
