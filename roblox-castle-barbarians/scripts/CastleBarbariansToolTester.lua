-- Castle & Barbarians tool tester.
-- Insert as a Script (not a ModuleScript) named CastleBarbariansToolTester
-- in ServerScriptService. Leave Enabled checked, then press Play.
-- In game chat type: /givealltools
-- To disable the tester, uncheck Enabled on this Script.

local Players = game:GetService("Players")
local ServerStorage = game:GetService("ServerStorage")

-- The tester gives all seven tools automatically on every join.
-- Set to false if you only want the chat command.
local AUTO_GIVE_ON_JOIN = true

local TOOL_NAMES = {
	"Sword",
	"Spear",
	"BattleAxe",
	"Club",
	"Dagger",
	"Hoe",
	"Sickle",
}

local function findTool(container, toolName)
	local object = container and container:FindFirstChild(toolName)
	if object and object:IsA("Tool") then
		return object
	end
	return nil
end

local function hasTool(player, toolName)
	local backpack = player:FindFirstChild("Backpack")
	local character = player:FindFirstChild("Character")
	return findTool(backpack, toolName) or findTool(character, toolName)
end

local function giveAllTools(player)
	local assets = ServerStorage:FindFirstChild("CastleBarbariansAssets")
	local templates = assets and assets:FindFirstChild("Tools")
	if not templates then
		warn("[ToolTester] ServerStorage.CastleBarbariansAssets/Tools was not found. Run the generator first.")
		return
	end

	local backpack = player:WaitForChild("Backpack")
	local given = 0
	for _, toolName in ipairs(TOOL_NAMES) do
		local template = templates:FindFirstChild(toolName)
		if template and template:IsA("Tool") then
			if not hasTool(player, toolName) then
				template:Clone().Parent = backpack
				given += 1
			end
		else
			warn("[ToolTester] Missing tool template: Tools/" .. toolName)
		end
	end
	print(string.format("[ToolTester] %s: %d new tool(s); open Backpack and equip them.", player.Name, given))
end

Players.PlayerAdded:Connect(function(player)
	-- Player.Chatted is a Player event and is available to server scripts.
	-- Do not use Players.PlayerChatted here: some current Studio builds expose
	-- that service event only with the LocalUser capability.
	local ok, err = pcall(function()
		player.Chatted:Connect(function(message)
			if message:lower() == "/givealltools" then
				giveAllTools(player)
			end
		end)
	end)
	if not ok then
		warn("[ToolTester] Chat command is unavailable: " .. tostring(err))
	end

	if AUTO_GIVE_ON_JOIN then
		task.wait(2)
		if player.Parent then
			giveAllTools(player)
		end
	end
end)

print("[ToolTester] Enabled. In game chat type /givealltools to receive all seven tools.")
