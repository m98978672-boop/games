--[[
	Scaffold — одноразовый помощник для Roblox Studio.
	Вставьте ВЕСЬ этот файл в Command Bar (View → Command Bar) и нажмите Enter.

	Что делает:
	  • создаёт папки ReplicatedStorage/Shared, ReplicatedStorage/Remotes,
	    ServerScriptService/Services, StarterPlayer/StarterPlayerScripts/Modules;
	  • создаёт все Remote-объекты контракта (включая 16 из builder.lua и ZoneChanged этапа 1);
	  • ничего не удаляет и не перезаписывает: существующие объекты только проверяет;
	  • печатает в Output список того, что осталось вставить руками (файлы .luau из папки studio/).
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local StarterPlayer = game:GetService("StarterPlayer")
local ServerStorage = game:GetService("ServerStorage")
local Workspace = game:GetService("Workspace")

local function ensureFolder(parent: Instance, name: string): Folder
	local existing = parent:FindFirstChild(name)
	if existing ~= nil then
		if not existing:IsA("Folder") then
			error("«" .. name .. "» уже существует и это не Folder — переименуйте вручную")
		end
		return existing
	end
	local folder = Instance.new("Folder")
	folder.Name = name
	folder.Parent = parent
	return folder
end

local function ensureRemote(parent: Folder, name: string, className: string): Instance
	local existing = parent:FindFirstChild(name)
	if existing ~= nil then
		if existing.ClassName ~= className then
			warn("«" .. name .. "» должен быть " .. className .. ", а сейчас " .. existing.ClassName)
		end
		return existing
	end
	local remote = Instance.new(className)
	remote.Name = name
	remote.Parent = parent
	return remote
end

-- Полный контракт Remote-объектов: этап 1 использует первые пять, остальные ждут этапов 2–5.
local CONTRACT: { { name: string, className: string } } = {
	{ name = "LobbyAction", className = "RemoteEvent" }, -- клиент→сервер: команды; сервер→клиент: снимок состояния
	{ name = "GetLobbyState", className = "RemoteFunction" }, -- клиент→сервер: первичный снимок
	{ name = "StartGame", className = "RemoteEvent" }, -- сервер→клиент: затемнение/телепорт/старт
	{ name = "ZoneChanged", className = "RemoteEvent" }, -- сервер→клиент: смена звуковой зоны
	{ name = "PlayerStats", className = "RemoteEvent" }, -- этап 2: патроны/батарея/стамина/HUD
	{ name = "CombatFx", className = "RemoteEvent" }, -- этап 2: вспышка, трассер, щелчок, хитмаркер
	{ name = "OxygenUpdate", className = "RemoteEvent" }, -- этап 3: погружение, кислород, утопление
	{ name = "TrapTriggered", className = "RemoteEvent" }, -- этап 3: пунджи, растяжка, нора с пауками
	{ name = "MonsterEvent", className = "RemoteEvent" }, -- этап 4: спавн/гул/атака/уход Монстра
	{ name = "GetUnlockedEndings", className = "RemoteFunction" }, -- этап 5: доска «Открыто концовок X/5»
	{ name = "FirePistol", className = "RemoteEvent" }, -- этап 2
	{ name = "ToggleFlashlight", className = "RemoteEvent" }, -- этап 2
	{ name = "CrouchState", className = "RemoteEvent" }, -- этап 2
	{ name = "PlaceWallMark", className = "RemoteEvent" }, -- этап 2
	{ name = "ToggleMap", className = "RemoteEvent" }, -- этап 2
	{ name = "PickupItem", className = "RemoteEvent" }, -- этап 5: тексты записок
	{ name = "TriggerJumpscare", className = "RemoteEvent" }, -- этап 5: скримеры
	{ name = "TriggerEnding", className = "RemoteEvent" }, -- этап 5: концовки
	{ name = "RequestTeamInventory", className = "RemoteFunction" }, -- этап 2
	{ name = "QuickChat", className = "RemoteEvent" }, -- быстрый чат (работает при заблокированном чате)
}

local shared = ensureFolder(ReplicatedStorage, "Shared")
local remotes = ensureFolder(ReplicatedStorage, "Remotes")
-- Этап 6: отдельная папка Systems не смешивается с Services внутри GameServer.
ensureFolder(ServerScriptService, "Systems")
local playerModels = ensureFolder(ServerStorage, "PlayerModels")
local enemyModels = ensureFolder(ServerStorage, "Enemies")
ensureFolder(Workspace, "Traps")
playerModels:SetAttribute("Stage", 6)
enemyModels:SetAttribute("Stage", 6)

-- Сервисы живут ВНУТРИ Script GameServer (ServerScriptService/GameServer/Services),
-- поэтому папку создаём только после того, как скрипт вставлен руками.
local gameServer = ServerScriptService:FindFirstChild("GameServer")
local services: Folder? = nil
if gameServer ~= nil and gameServer:IsA("Script") then
	services = ensureFolder(gameServer, "Services")
end

local starterPlayerScripts = StarterPlayer:FindFirstChild("StarterPlayerScripts")
if starterPlayerScripts == nil then
	error("Нет StarterPlayerScripts — проверьте, что Place не сломан")
end
local modules = ensureFolder(starterPlayerScripts, "Modules")

local created = 0
for _, entry in ipairs(CONTRACT) do
	local before = remotes:FindFirstChild(entry.name)
	ensureRemote(remotes, entry.name, entry.className)
	if before == nil then
		created += 1
	end
end

print("================ SCAFFOLD ГОТОВ ================")
local servicesPath = if services ~= nil then "ServerScriptService/GameServer/Services" else "ServerScriptService/GameServer/Services (создастся после вставки Script GameServer)"
print("Папки: ReplicatedStorage/" .. shared.Name .. ", ReplicatedStorage/" .. remotes.Name ..
	", " .. servicesPath .. ", StarterPlayerScripts/" .. modules.Name)
print("Remote-объектов в контракте: " .. #CONTRACT .. ", создано сейчас: " .. created)
print("Дальше вставьте руками (см. docs/STAGE-1.md … STAGE-5.md):")
print("  ReplicatedStorage.Shared: Config, Net, Util, Localization, Settings  (ModuleScript)")
print("  ServerScriptService: Systems: LobbyManager, MapGenerator, SoldierMorphSystem,")
print("    TrapSystem, TrapModels, VietnamNpcModels (ModuleScript)")
print("  ServerStorage: PlayerModels (4 soldier templates), Enemies (3 NPC variants)")
print("  ServerScriptService: GameServer (Script) + дочерняя папка Services:")
print("    AntiExploit, WorldService, AtmosphereService, MatchService, PlayerState,")
print("    LoadoutService, SurvivalService, CombatService, FlashlightService, PickupService,")
print("    OxygenService, TrapService, NpcFactory, EnemyService, MonsterService,")
print("    TeamService, ScareService, LobbyService, EndingService, PlayerService, ChatService")
print("  StarterPlayerScripts: ClientBootstrap (LocalScript) + дочерняя папка Modules:")
print("    Ui, CameraFx, SoundController, SoundManager, ScareFx, EndingScreen,")
print("    LocalPlayerState, PlayerHud, PlayerController, AnimationController,")
print("    FlashlightController, WeaponController, FirstPersonController,")
print("    UnderwaterController, TrapController, EnemyController, LobbyController,")
print("    QuickChat, SettingsPanel")
print("================================================")
