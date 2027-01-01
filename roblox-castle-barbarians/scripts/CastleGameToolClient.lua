-- Client input bridge for managed Tools. The server remains authoritative:
-- this script sends only the equipped Tool's name, never a target or damage.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local player = Players.LocalPlayer
local shared = ReplicatedStorage:WaitForChild("CastleGame")
local remotes = shared:WaitForChild("Remotes")
local attackRemote = remotes:WaitForChild("CastleAttack")
local connected = {}

local function connectTool(tool)
	if not tool or not tool:IsA("Tool") or connected[tool] then
		return
	end
	connected[tool] = true
	tool.Activated:Connect(function()
		-- Activated is a LocalScript input event. Do not attack from Backpack.
		if player.Character and tool.Parent == player.Character then
			attackRemote:FireServer(tool.Name)
		end
	end)
	if tool.Destroying then
		tool.Destroying:Connect(function()
			connected[tool] = nil
		end)
	end
end

local function scan(container)
	if not container then
		return
	end
	for _, child in ipairs(container:GetChildren()) do
		if child:IsA("Tool") then
			connectTool(child)
		end
	end
end

local function watchContainer(container)
	scan(container)
	if container and container.DescendantAdded then
		container.DescendantAdded:Connect(function(descendant)
			if descendant:IsA("Tool") then
				connectTool(descendant)
			end
		end)
	end
end

player.CharacterAdded:Connect(watchContainer)
watchContainer(player.Character)

task.spawn(function()
	local ok, backpack = pcall(function()
		return player:WaitForChild("Backpack")
	end)
	if ok and backpack and player.Parent then
		watchContainer(backpack)
	end
end)
