--!strict
--[[
	WorldService — единственное место, где серверный код знает про объекты карты:
	спавны лобби, спавны поверхности, вход в туннель и стартовая зона с ProximityPrompt.

	Куда положить: ServerScriptService/Services/WorldService  (ModuleScript)
	Зачем: builder.lua создаёт карту с точными именами (LobbySpawn_1..4, SurfaceSpawn_1..4,
	TunnelEntrance, StartZone). Мы не хардкодим координаты — ищем эти объекты по имени,
	поэтому перенос карты по Workspace ничего не ломает.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Util = require(Shared:WaitForChild("Util"))
local Tags = require(Shared:WaitForChild("Tags"))
local Props = require(Shared:WaitForChild("Props"))

local WorldService = {}

local cached: { [string]: BasePart? } = {}
local promptBound = false

local function lookup(name: string): BasePart?
	local found = Workspace:FindFirstChild(name, true)
	if found ~= nil and found:IsA("BasePart") then
		return found
	end
	if found ~= nil and found:IsA("Model") then
		local primary = found.PrimaryPart
		if primary == nil then
			local part = found:FindFirstChildWhichIsA("BasePart", true)
			return part
		end
		return primary
	end
	return nil
end

function WorldService.refresh(): ()
	table.clear(cached)
end

function WorldService.getLandmark(name: string): BasePart?
	local hit = cached[name]
	if hit ~= nil and hit.Parent ~= nil then
		return hit
	end
	local found = lookup(name)
	cached[name] = found
	return found
end

-- Основа под точкой спавна: чуть выше самой детали, чтобы игрок не застревал в полу.
local function standOn(part: BasePart, extraHeight: number?): CFrame
	return part.CFrame * CFrame.new(0, (part.Size.Y * 0.5) + (extraHeight or 3), 0)
end

local function spawnCFrame(name: string): CFrame?
	-- SpawnLocation — Location, а не BasePart: ищем его отдельно.
	local found = Workspace:FindFirstChild(name, true)
	if found ~= nil and found:IsA("SpawnLocation") then
		return found.CFrame
	end
	return nil
end

function WorldService.getLobbySpawn(slot: number): CFrame
	local name = Config.NAMES.lobbySpawns[((slot - 1) % #Config.NAMES.lobbySpawns) + 1]
	local spawn = spawnCFrame(name)
	if spawn ~= nil then
		return spawn
	end
	local part = WorldService.getLandmark(name)
	if part == nil then
		local zone = WorldService.getLandmark(Config.NAMES.startZone)
		if zone ~= nil then
			part = zone
		end
	end
	if part ~= nil and part:IsA("BasePart") then
		return standOn(part, 3)
	end
	local location = Workspace:FindFirstChildWhichIsA("SpawnLocation", true)
	if location ~= nil then
		return location.CFrame
	end
	return CFrame.new(0, 8, 0)
end

-- Игроков раскидываем кольцом вокруг входа в туннель, чтобы не спавнились друг в друге.
function WorldService.getSurfaceSpawn(slot: number, total: number): CFrame
	local name = Config.NAMES.surfaceSpawns[((slot - 1) % #Config.NAMES.surfaceSpawns) + 1]
	local spawn = spawnCFrame(name)
	if spawn ~= nil then
		return spawn
	end
	local part = WorldService.getLandmark(name) or WorldService.getLandmark(Config.NAMES.tunnelEntrance)
	if part == nil then
		return CFrame.new(0, 12, 0)
	end
	local base = standOn(part, 4)
	if part.Name == Config.NAMES.tunnelEntrance then
		local offset = Util.circleOffset(slot, math.max(total, 1), Config.TELEPORT.surfaceRing)
		base = CFrame.new(part.Position + offset + Vector3.new(0, 6, 0)) * CFrame.Angles(0, math.rad(180), 0)
	end
	return base
end

function WorldService.getTunnelEntrance(): BasePart?
	return WorldService.getLandmark(Config.NAMES.tunnelEntrance)
end

-- ProximityPrompt «Войти в лобби» на StartZone. Событие Triggered приходит на сервер —
-- клиенту не нужно ничего слать, значит и подделать вызов нельзя.
function WorldService.bindLobbyPrompt(onTrigger: (player: Player) -> ()): ()
	if promptBound then
		return
	end
	local zone = WorldService.getLandmark(Config.NAMES.startZone)
	if zone == nil then
		warn("[WorldService] StartZone не найден: подойдите-в-лобби работает только через UI-кнопку")
		return
	end

	local existing = zone:FindFirstChild("LobbyPrompt")
	local prompt: ProximityPrompt
	if existing ~= nil and existing:IsA("ProximityPrompt") then
		prompt = existing
	else
		prompt = Instance.new("ProximityPrompt")
		prompt.Name = "LobbyPrompt"
		prompt.ActionText = "Войти в лобби"
		prompt.ObjectText = "Комната ожидания"
		prompt.HoldDuration = 0
		prompt.MaxActivationDistance = 14
		prompt.RequiresLineOfSight = false
		prompt.KeyboardKeyCode = Enum.KeyCode.E
		prompt.Parent = zone
	end

	prompt.Triggered:Connect(function(player: Player)
		onTrigger(player)
	end)
	promptBound = true
end

-- Отчёт для лога: что нашлось на карте, а чего нет.
function WorldService.describe(): { string }
	local report: { string } = {}
	local checks: { { label: string, name: string } } = {
		{ label = "стартовая зона", name = Config.NAMES.startZone },
		{ label = "вход в туннель", name = Config.NAMES.tunnelEntrance },
	}
	for _, spawnName in ipairs(Config.NAMES.lobbySpawns) do
		table.insert(checks, { label = "спавн лобби", name = spawnName })
	end
	for _, spawnName in ipairs(Config.NAMES.surfaceSpawns) do
		table.insert(checks, { label = "спавн поверхности", name = spawnName })
	end
	for _, check in ipairs(checks) do
		local part = WorldService.getLandmark(check.name)
		table.insert(report, check.label .. " «" .. check.name .. "»: " .. (if part ~= nil then "ок" else "НЕ НАЙДЕН"))
	end
	return report
end

function WorldService.init(): ()
	-- Восстанавливаем проперти, которые Rojo не применил в .model.json
	-- (UDim2 Position/Size, Color3uint8 Color, Font, sequence-типы и т.д.)
	-- из R_* атрибутов. Должно быть до инициализации сервисов, которые
	-- читают геометрию (OxygenService и т.д.).
	local okProps, errProps = pcall(Props.restoreAll)
	if not okProps then
		warn("[WorldService] Props.restoreAll FAILED: " .. tostring(errProps))
	end
	-- Восстанавливаем CollectionService-теги из атрибута "Tags" (rbxlx их
	-- не сериализует, а OxygenService/EnemyService/PickupService и т.д.
	-- читают через GetTagged).
	local okTags, errTags = pcall(Tags.restoreAll)
	if not okTags then
		warn("[WorldService] Tags.restoreAll FAILED: " .. tostring(errTags))
	else
		print("[WorldService] Tags.restoreAll OK")
	end
	for _, name in ipairs(Config.NAMES.lobbySpawns) do
		WorldService.getLandmark(name)
	end
	for _, name in ipairs(Config.NAMES.surfaceSpawns) do
		WorldService.getLandmark(name)
	end
	WorldService.getLandmark(Config.NAMES.startZone)
	WorldService.getLandmark(Config.NAMES.tunnelEntrance)
end

return WorldService
