--!strict
--[[
	LoadoutService — ровно два предмета на старте матча: старый пистолет и фонарик.
	Кладёт их в Backpack из ReplicatedStorage/Assets/Tools (их создаёт builder.lua),
	убирает всё лишнее, возвращает набор после смерти в матче и чистит инвентарь
	при возврате в лобби.

	Куда положить: ServerScriptService/GameServer/Services/LoadoutService  (ModuleScript)

	Важно: инструменты клонируются на сервере, поэтому клиент не может «выдать себе» оружие.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = require(script.Parent:WaitForChild("PlayerState"))

local LoadoutService = {}

export type MatchApi = {
	onMatchStart: (callback: (roster: { any }, mode: Config.LobbyMode) -> ()) -> (),
	onMatchEnd: (callback: () -> ()) -> (),
	isInMatch: () -> boolean,
}

-- Порядок = порядок слотов в хотбаре. Больше двух предметов на старте не выдаём.
local START_LOADOUT: { string } = { "Pistol", "Flashlight" }

-- Что вообще разрешено держать в руках (этапы 3–5 добавят карту и мел).
local ALLOWED_TOOLS: { [string]: boolean } = {
	Pistol = true,
	Flashlight = true,
	OldPaperMap = true,
	ChalkMarker = true,
}

local matchApi: MatchApi? = nil

local function toolsFolder(): Instance?
	local assets = ReplicatedStorage:FindFirstChild("Assets")
	if assets == nil then
		return nil
	end
	return assets:FindFirstChild("Tools")
end

local function findTemplate(name: string): Tool?
	local folder = toolsFolder()
	if folder == nil then
		return nil
	end
	local found = folder:FindFirstChild(name, true)
	if found ~= nil and found:IsA("Tool") then
		return found
	end
	return nil
end

local function backpackOf(player: Player): Backpack?
	local backpack = player:FindFirstChildOfClass("Backpack")
	return backpack
end

local function clearTools(player: Player): number
	local removed = 0
	local backpack = backpackOf(player)
	if backpack ~= nil then
		for _, child in ipairs(backpack:GetChildren()) do
			if child:IsA("Tool") then
				child:Destroy()
				removed += 1
			end
		end
	end
	local character = player.Character
	if character ~= nil then
		for _, child in ipairs(character:GetChildren()) do
			if child:IsA("Tool") then
				child:Destroy()
				removed += 1
			end
		end
	end
	return removed
end

function LoadoutService.give(player: Player): boolean
	if player.Parent ~= Players then
		return false
	end
	clearTools(player)
	local backpack = backpackOf(player)
	if backpack == nil then
		backpack = player:WaitForChild("Backpack", 5) :: Backpack?
		if backpack == nil then
			warn("[LoadoutService] у " .. player.Name .. " нет Backpack")
			return false
		end
	end

	local given = 0
	for _, toolName in ipairs(START_LOADOUT) do
		local template = findTemplate(toolName)
		if template == nil then
			warn("[LoadoutService] не найден Tool «" .. toolName .. "» в ReplicatedStorage/Assets/Tools")
			continue
		end
		local clone = template:Clone()
		clone.Name = toolName
		clone.Parent = backpack
		given += 1
	end

	if given == 0 then
		Net.notify(player, "Снаряжение не выдано: нет Assets/Tools — запустите builder.lua", "error")
		return false
	end
	Net.notify(player, "Снаряжение: пистолет (7 патронов) + фонарик", "info")
	return true
end

function LoadoutService.clear(player: Player): ()
	clearTools(player)
end

-- Возврат набора после респавна в матче (смерть в ловушке и т.п.).
local function watchCharacter(player: Player): ()
	player.CharacterAdded:Connect(function()
		task.delay(0.6, function()
			local api = matchApi
			if api == nil or not api.isInMatch() then
				return
			end
			if player.Parent ~= Players then
				return
			end
			LoadoutService.give(player)
		end)
	end)
end

-- Анти-чит: любой Tool вне разрешённого списка уничтожается.
local function watchBackpack(player: Player): ()
	task.spawn(function()
		local backpack = player:WaitForChild("Backpack", 10)
		if backpack == nil then
			return
		end
		(backpack :: Instance).ChildAdded:Connect(function(child: Instance)
			if not child:IsA("Tool") then
				return
			end
			if not ALLOWED_TOOLS[child.Name] then
				warn("[LoadoutService] " .. player.Name .. ": запрещённый Tool «" .. child.Name .. "» уничтожен")
				child:Destroy()
			end
		end)
	end)
end

function LoadoutService.init(matchService: MatchApi): ()
	matchApi = matchService

	matchService.onMatchStart(function(roster: { any }, _mode: Config.LobbyMode)
		for _, entry in ipairs(roster) do
			local player = (entry :: any).player
			if typeof(player) == "Instance" and player:IsA("Player") then
				LoadoutService.give(player)
				PlayerState.broadcast(PlayerState.ensure(player), true)
			end
		end
	end)

	matchService.onMatchEnd(function()
		for _, player in ipairs(Players:GetPlayers()) do
			LoadoutService.clear(player)
		end
	end)

	local function attach(player: Player)
		watchCharacter(player)
		watchBackpack(player)
	end

	Players.PlayerAdded:Connect(attach)
	for _, player in ipairs(Players:GetPlayers()) do
		attach(player)
	end

	print("[LoadoutService] готов: " .. #START_LOADOUT .. " предмета на старте (Pistol, Flashlight)")
end

return LoadoutService
