--!strict
-- World Fronts: 2006 — StarterPlayerScripts/SelectionController.client.lua
-- Выбор территории кликом: raycast по Workspace.World.Territories.
-- Клиент только отправляет запрос; все данные приходят с сервера.
local Players = game:GetService("Players")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local UIBuilder = require(script.Parent:WaitForChild("UIBuilder"))

local player = Players.LocalPlayer

local function territoryIdFromHit(hit: BasePart?): number?
	if hit == nil then return nil end
	local id = hit:GetAttribute("TerritoryId")
	if id ~= nil then
		return tonumber(id)
	end
	return nil
end

local function raycastTerritory(): number?
	local camera = Workspace.CurrentCamera
	if camera == nil then return nil end
	local mouse = UserInputService:GetMouseLocation()
	local ray = camera:ViewportPointToRay(mouse.X, mouse.Y)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	local world = Workspace:FindFirstChild("World")
	if world == nil then return nil end
	local targets = {}
	local terrFolder = world:FindFirstChild("Territories")
	if terrFolder ~= nil then
		for _, part in ipairs(terrFolder:GetChildren()) do
			if part:IsA("BasePart") then table.insert(targets, part) end
		end
	end
	if #targets == 0 then return nil end
	params.FilterDescendantsInstances = targets
	params.IgnoreWater = true
	local result = Workspace:Raycast(ray.Origin, ray.Direction * 2000, params)
	if result == nil then return nil end
	return territoryIdFromHit(result.Instance :: BasePart)
end

UserInputService.InputBegan:Connect(function(input: InputObject, processed: boolean)
	if processed then return end
	if input.UserInputType ~= Enum.UserInputType.MouseButton1 and input.UserInputType ~= Enum.UserInputType.Touch then
		return
	end
	-- Не выбирать сквозь интерфейс
	local guiObjects = player:FindFirstChild("PlayerGui") :: PlayerGui?
	if guiObjects ~= nil then
		local ui = guiObjects:FindFirstChild("WorldFrontsUI")
		if ui ~= nil then
			local mouse = UserInputService:GetMouseLocation()
			local hits = guiObjects:GetGuiObjectsAtPosition(mouse.X, mouse.Y)
			for _, obj in ipairs(hits) do
				local node: Instance? = obj
				while node ~= nil and node ~= ui do
					if node:IsA("TextButton") or node:IsA("ImageButton") or node:IsA("TextBox") then
						return
					end
					if node:IsA("Frame") and node.Visible then
						local name = node.Name
						if string.sub(name, 1, 6) == "Panel_" or name == "MainMenu" then
							return
						end
					end
					node = node.Parent
				end
			end
		end
	end
	local id = raycastTerritory()
	if id == nil then
		UIBuilder.select(nil)
		return
	end
	UIBuilder.select(id)
	UIBuilder.fire("RequestFocusTerritory", id)
	local me = require(script.Parent:WaitForChild("StateStore")).me()
	if me ~= nil and me.armies ~= nil and #me.armies > 0 then
		UIBuilder.fire("TerritorySelected", id, { armyId = me.armies[1].id })
	end
end)

return nil
