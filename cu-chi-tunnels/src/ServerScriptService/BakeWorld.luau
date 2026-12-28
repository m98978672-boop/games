--!nonstrict
--[[
	BakeWorld — «запекание» мира в файл места (инструмент разработчика).

	ЗАЧЕМ. В CuChi1968.rbxlx лежат только скрипты: лагерь и префабы строит Script
	"Builder" при каждом старте сервера, а туннели создаёт MapGenerator уже в
	раунде — после «СОЗДАТЬ ОТРЯД → ВЫСАДКА В ТУННЕЛИ». Поэтому в редакторе
	Workspace выглядит почти пустым, и карту «не видно», пока не начнёшь раунд.

	ЧТО ДЕЛАЕТ. Один раз собирает всю геометрию ПРЯМО В РЕДАКТОРЕ и оставляет её
	в файле:
	  1. включает работу после того, как Builder создал ServerStorage/MapModules;
	  2. зовёт MapGenerator.Generate(FIXED_SEED) — три яруса, ветки, ловушки,
	     награды, шахты-переходы, затопление нижнего яруса;
	  3. ставит на поляне у люка SpawnLocation, чтобы можно было Play-ом проверить
	     сразу в туннелях, а не в лагере.

	КАК ПОЛЬЗОВАТЬСЯ (в Studio):
	  1. включи этот Script: ServerScriptService → BakeWorld → Disabled = false;
	  2. нажми Run (F8, именно Run, а НЕ Play): скрипты выполняются в самом месте,
	     и созданные объекты остаются;
	  3. дождись в Output: "[Bake] готово: ...";
	  4. нажми Stop, затем Ctrl+S — геометрия сохранится в .rbxlx.
	  5. после сохранения выключи BakeWorld обратно (Disabled = true). Builder
	     можно оставить включённым: он идемпотентен, но если мир уже запечён,
	     его тоже можно выключить.

	ВАЖНО: Play (F5) для запекания не годится — изменения Play отбрасываются
	после Stop.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local ServerStorage = game:GetService("ServerStorage")
local Workspace = game:GetService("Workspace")

-- Фиксированный сид: одно и то же место каждый раз. Поменяй цифру — другая карта.
local FIXED_SEED = 19681
-- Сколько ждать Builder (он собирает префабы первым делом, обычно < 1 с).
local PREFAB_TIMEOUT = 30

local function log(message)
	warn("[Bake] " .. message)
end

-- 1. Ждём префабы от Builder: без них MapGenerator падает по error().
local prefabFolder = ServerStorage:WaitForChild("MapModules", PREFAB_TIMEOUT)
if not prefabFolder then
	error("[Bake] нет ServerStorage/MapModules: сначала дай отработать Script \"Builder\" (он включён?)")
end

-- 2. Ждём поляну с люком: от Shaft_EntryPoint считается старт первого яруса.
local surface = Workspace:WaitForChild("Map_Surface", PREFAB_TIMEOUT)
if not surface then
	log("нет Workspace/Map_Surface — карта начнётся от GameConfig.Tunnel.SectorY[1]")
end

-- 3. Генерация. Прошлый результат (если запекали раньше) MapGenerator.Clear() снесёт сам.
local MapGenerator = require(ServerScriptService:WaitForChild("MapGenerator"))

local startedAt = os.clock()
local ok, graph = pcall(MapGenerator.Generate, FIXED_SEED)
if not ok then
	error("[Bake] генерация упала: " .. tostring(graph))
end

-- 4. Точка старта у люка: удобно проверять туннели без похода через лобби.
local hatch = surface and surface:FindFirstChild("Shaft_EntryPoint")
if hatch and hatch:IsA("BasePart") then
	local spawn = Workspace:FindFirstChild("Spawn_У_Люка")
	if not spawn then
		spawn = Instance.new("SpawnLocation")
		spawn.Name = "Spawn_У_Люка"
		spawn.Size = Vector3.new(8, 0.4, 8)
		spawn.Anchored = true
		spawn.CanCollide = true
		spawn.Transparency = 1
		spawn.Neutral = true
		spawn.Duration = 0
		spawn.Parent = Workspace
	end
	spawn.CFrame = hatch.CFrame * CFrame.new(0, 2.5, -10)
	log("Spawn_У_Люка поставлен у люка (Play начнётся прямо на поляне)")
end

-- 5. Итог и напоминание про сохранение.
local sectors = graph and graph.sectors or {}
local rooms = 0
for _, sector in pairs(sectors) do
	rooms += #(sector.rooms or {})
end

Workspace:SetAttribute("BakedSeed", FIXED_SEED)
Workspace:SetAttribute("BakedRooms", rooms)

log(string.format(
	"готово: сид %s, комнат %d, ярусов %d, %.2f с",
	tostring(graph and graph.seed or FIXED_SEED),
	rooms,
	#sectors,
	os.clock() - startedAt
))
log("теперь Stop (НЕ Play) и Ctrl+S — иначе геометрия не сохранится в .rbxlx")
log("после сохранения выключи BakeWorld: Disabled = true, чтобы не собирать карту дважды")
