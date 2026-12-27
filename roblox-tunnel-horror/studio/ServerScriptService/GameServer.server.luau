--!strict
--[[
	GameServer — единственный Script на сервере: инициализирует модули в правильном порядке
	и печатает карту найденных объектов. Порядок важен:

		1.  Net.init()            — создаёт недостающие Remote-объекты контракта
		2.  WorldService.init()   — находит карту (StartZone, спавны, вход в туннель)
		3.  AtmosphereService     — свет/туман/пост-эффекты лобби
		4.  MatchService.init()   — телепорт и состояние матча (сигналы start/end)
		5.  PlayerState.init()    — патроны/батарея/стамина, пакеты PlayerStats
		6.  LoadoutService.init() — пистолет + фонарик на старте матча
		7.  SurvivalService.init()— стойки, спринт, выносливость
		8.  CombatService.init()  — выстрелы, перезарядка, урон
		9.  FlashlightService     — заряд фонаря, мерцание, автоотключение
		10. PickupService.init()  — патроны/батарейки/аптечки, лут-точки
		11. TeamService.init()    — командные квесты: карта, документы, C4, записки, сердце
		12. ScareService.init()   — пять скримеров на ScareTrigger (ScareId 1–5)
		13. LobbyService.init()   — лобби, готовность, таймер, команды с клиента
	14. EndingService.init()  — жизни, концовки, экран результатов, DataStore
	15. PlayerService.init()  — респавн вне матча
	16. ChatService.init()    — быстрый чат (работает при заблокированном чате) + антиспам

	Куда положить: ServerScriptService/GameServer  (Script, RunContext = Legacy/Server)
	Дочерняя папка: ServerScriptService/GameServer/Services  (все ModuleScript этапа 1)
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local Services = script.Parent:WaitForChild("Services")
local WorldService = require(Services:WaitForChild("WorldService"))
local AtmosphereService = require(Services:WaitForChild("AtmosphereService"))
local MatchService = require(Services:WaitForChild("MatchService"))
local PlayerState = require(Services:WaitForChild("PlayerState"))
local LoadoutService = require(Services:WaitForChild("LoadoutService"))
local SurvivalService = require(Services:WaitForChild("SurvivalService"))
local CombatService = require(Services:WaitForChild("CombatService"))
local FlashlightService = require(Services:WaitForChild("FlashlightService"))
local PickupService = require(Services:WaitForChild("PickupService"))
local OxygenService = require(Services:WaitForChild("OxygenService"))
local TrapService = require(Services:WaitForChild("TrapService"))
local EnemyService = require(Services:WaitForChild("EnemyService"))
local MonsterService = require(Services:WaitForChild("MonsterService"))
local TeamService = require(Services:WaitForChild("TeamService"))
local ScareService = require(Services:WaitForChild("ScareService"))
local LobbyService = require(Services:WaitForChild("LobbyService"))
local EndingService = require(Services:WaitForChild("EndingService"))
local PlayerService = require(Services:WaitForChild("PlayerService"))
local ChatService = require(Services:WaitForChild("ChatService"))

local Systems = ServerScriptService:FindFirstChild("Systems")
if Systems == nil then Systems = script:FindFirstChild("Systems") end
if Systems == nil then Systems = script.Parent:FindFirstChild("Systems") end
assert(Systems ~= nil, "Создайте ServerScriptService/Systems и скопируйте модули этапа 6")
local SoldierMorphSystem = require(Systems:WaitForChild("SoldierMorphSystem"))
local VietnamNpcModels = require(Systems:WaitForChild("VietnamNpcModels"))

Net.init()
WorldService.init()
AtmosphereService.init()
MatchService.init()
PlayerState.init()
LoadoutService.init(MatchService)
SurvivalService.init()
CombatService.init()
FlashlightService.init()
PickupService.init(MatchService)
OxygenService.init()
VietnamNpcModels.install()
TrapService.init(MatchService)
EnemyService.init(MatchService)
MonsterService.init(MatchService)
TeamService.init(MatchService)
ScareService.init(MatchService)
LobbyService.init(MatchService)
SoldierMorphSystem.init(MatchService)
EndingService.init(LobbyService, MatchService)
PlayerService.init(LobbyService)
ChatService.init()

-- Кнопка «Вернуться в лобби» на экране концовки не ждёт полный таймер результатов
LobbyService.addCommandHandler("returnFromEnding", function(_player: Player): boolean
	return EndingService.skipResults()
end)

Players.CharacterAutoLoads = true

local report = WorldService.describe()
print("========== Tunnel Rats '67 — сервер этапа 1 ==========")
print("Максимум игроков в лобби: " .. Config.MAX_PLAYERS .. " | таймер готовности: " .. Config.READY_COUNTDOWN .. " c")
print("Этап 2: пистолет " .. Config.STAGE2.magazine .. " патронов, фонарь " .. Config.STAGE2.batterySeconds .. " c, стамина " .. Config.STAGE2.stamina)
print("Этап 3: кислород " .. Config.STAGE3.oxygenMax .. " c, вид от первого лица: "
	.. (if Config.CAMERA.firstPerson then "да" else "нет"))
print("Этап 4: вьетнамцы " .. Config.STAGE4.vc.health .. " HP (3 попадания / 1 в голову), монстр через "
	.. Config.STAGE4.monster.firstSpawnMin .. "–" .. Config.STAGE4.monster.firstSpawnMax .. " c")
print("Этап 5: 5 скримеров (кулдаун " .. Config.STAGE5.scares.playerCooldown .. " c), концовок 5, "
	.. Config.STAGE5.endings.lives .. " жизни, результаты " .. Config.STAGE5.endings.resultsSeconds .. " c")
for _, line in ipairs(report) do
	print("  • " .. line)
end
print("=====================================================")
