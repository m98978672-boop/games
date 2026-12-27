--!strict
--[[
	Net — единая точка доступа к Remote-объектам. Имена и классы берутся из контракта,
	который совпадает с Remotes, создаваемыми builder.lua, поэтому ничего не переименовывается.

	Куда положить: ReplicatedStorage/Shared/Net  (ModuleScript)

	Контракт этапа 1:
		Remotes/LobbyAction        (RemoteEvent, Both)          — команды клиент→сервер и снимок состояния сервер→клиент
		Remotes/GetLobbyState      (RemoteFunction, C→S)        — первичный запрос снимка
		Remotes/StartGame          (RemoteEvent, S→C)           — затемнение/телепорт/старт матча
		Remotes/ZoneChanged        (RemoteEvent, S→C)           — смена звуковой зоны (лобби / поверхность / туннели / вода)
		Remotes/PlayerStats        (RemoteEvent, S→C)           — этап 2: патроны, батарея, стамина, стойка, HP, кислород
		Remotes/OxygenUpdate       (RemoteEvent, S→C)           — этап 3: погружение/всплытие/предупреждения/утопление
		Remotes/TrapTriggered      (RemoteEvent, S→C)           — этап 3: сработавшая ловушка (пунджи, растяжка, нора)
		Remotes/MonsterEvent       (RemoteEvent, S→C)           — этап 4: спавн/гул/приближение/атака/уход Монстра
		Remotes/TriggerJumpscare   (RemoteEvent, S→C)           — этап 5: скример (ScareId 1–5) с камерой и звуком
	Remotes/TriggerEnding      (RemoteEvent, S→C)           — этап 5: концовка + статистика матча
	Remotes/PickupItem         (RemoteEvent, S→C)           — этап 5: подобранный квестовый предмет и текст записки
	Remotes/CombatFx           (RemoteEvent, S→C)           — этап 2: выстрел, щелчок, попадание, перезарядка
	Remotes/FirePistol         (RemoteEvent, C→S)           — этап 2: выстрел/перезарядка (сервер считает сам)
	Remotes/ToggleFlashlight   (RemoteEvent, C→S)           — этап 2: включить/выключить фонарь
	Remotes/CrouchState        (RemoteEvent, C→S)           — этап 2: стойка Stand/Crouch/Crawl + спринт
	Remotes/GetUnlockedEndings (RemoteFunction, C→S)        — этап 5, уже создан builder.lua
	Remotes/QuickChat          (RemoteEvent, Both)          — быстрый чат: клиент→сервер индекс фразы, сервер→клиент текст

	Пакеты опознаются полем kind: "state" | "notice" | "fadeOut" | "fadeIn" | "spawned" | "matchStarted" | "quickChat".
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(script.Parent:WaitForChild("Config"))

local Net = {}

export type Command = {
	action: string,
	value: any?,
}

export type Packet = {
	kind: string,
	[any]: any,
}

type ContractEntry = "RemoteEvent" | "RemoteFunction"
type Contract = { [string]: ContractEntry }

export type PlayerStatsPacket = {
	ammo: number,
	magazine: number,
	reserve: number,
	battery: number,
	batteryMax: number,
	flashlight: boolean,
	flicker: boolean,
	stamina: number,
	staminaMax: number,
	stance: string,
	sprinting: boolean,
	bleeding: boolean,
	poisoned: boolean?,
	poisonUntil: number?,
	poisonRemaining: number?,
	slowUntil: number?,
	slowRemaining: number?,
	crawlUntil: number?,
	crawlRemaining: number?,
	lameUntil: number?,
	lameRemaining: number?,
	trappedUntil: number?,
	trappedRemaining: number?,
	soldierRole: number?,
	health: number,
	inMatch: boolean,
	oxygen: number,
	oxygenMax: number,
	underwater: boolean,
	depth: number,
	kills: number,
	deaths: number,
	lives: number,
	teamNotes: number,
	teamMap: boolean,
	teamDocs: boolean,
	teamC4: boolean,
	objective: string,
	c4Timer: number,
}

export type OxygenPacket = {
	kind: string, -- "submerge" | "surface" | "warn" | "drown" | "death" | "airpocket"
	oxygen: number?,
	oxygenMax: number?,
	depth: number?,
	label: string?,
}

local CONTRACT: Contract = {
	LobbyAction = "RemoteEvent",
	GetLobbyState = "RemoteFunction",
	StartGame = "RemoteEvent",
	ZoneChanged = "RemoteEvent",
	GetUnlockedEndings = "RemoteFunction",
	PlayerStats = "RemoteEvent",
	CombatFx = "RemoteEvent",
	FirePistol = "RemoteEvent",
	ToggleFlashlight = "RemoteEvent",
	CrouchState = "RemoteEvent",
	OxygenUpdate = "RemoteEvent",
	TrapTriggered = "RemoteEvent",
	MonsterEvent = "RemoteEvent",
	TriggerJumpscare = "RemoteEvent",
	TriggerEnding = "RemoteEvent",
	PickupItem = "RemoteEvent",
	QuickChat = "RemoteEvent",
}

local cache: { [string]: Instance } = {}

local function getFolder(create: boolean): Folder?
	local existing = ReplicatedStorage:FindFirstChild(Config.NAMES.remotesFolder)
	if existing ~= nil then
		if existing:IsA("Folder") then
			return existing
		end
		warn("[Net] " .. Config.NAMES.remotesFolder .. " существует, но это не Folder — Remote-контракт сломан")
		return nil
	end
	if create and RunService:IsServer() then
		local folder = Instance.new("Folder")
		folder.Name = Config.NAMES.remotesFolder
		folder.Parent = ReplicatedStorage
		return folder
	end
	return nil
end

-- Только сервер: создаёт недостающие Remote-объекты и ругается на несовпадение классов.
function Net.init(): ()
	assert(RunService:IsServer(), "[Net] init() вызывает только сервер")
	local folder = getFolder(true) :: Folder
	for name, className in pairs(CONTRACT) do
		local existing = folder:FindFirstChild(name)
		if existing == nil then
			local created = Instance.new(className)
			created.Name = name
			created.Parent = folder
			print("[Net] создан " .. className .. " «" .. name .. "»")
		elseif existing.ClassName ~= className then
			warn("[Net] «" .. name .. "» должен быть " .. className .. ", а лежит " .. existing.ClassName)
		end
	end
end

function Net.get(name: string): Instance
	local cached = cache[name]
	if cached ~= nil and cached.Parent ~= nil then
		return cached
	end

	local folder: Instance? = getFolder(false)
	local found: Instance? = nil
	if folder ~= nil then
		found = folder:FindFirstChild(name)
	end

	if found == nil and RunService:IsClient() then
		local waited = ReplicatedStorage:WaitForChild(Config.NAMES.remotesFolder, 20)
		if waited ~= nil then
			found = waited:WaitForChild(name, 20)
		end
	end

	assert(found ~= nil, "[Net] не найден Remote «" .. name .. "» — запустите studio/tools/Scaffold.luau")
	cache[name] = found
	return found
end

function Net.lobbyAction(): RemoteEvent
	return Net.get("LobbyAction") :: RemoteEvent
end

function Net.getLobbyState(): RemoteFunction
	return Net.get("GetLobbyState") :: RemoteFunction
end

function Net.startGame(): RemoteEvent
	return Net.get("StartGame") :: RemoteEvent
end

function Net.zoneChanged(): RemoteEvent
	return Net.get("ZoneChanged") :: RemoteEvent
end

function Net.playerStats(): RemoteEvent
	return Net.get("PlayerStats") :: RemoteEvent
end

function Net.combatFx(): RemoteEvent
	return Net.get("CombatFx") :: RemoteEvent
end

function Net.firePistol(): RemoteEvent
	return Net.get("FirePistol") :: RemoteEvent
end

function Net.toggleFlashlight(): RemoteEvent
	return Net.get("ToggleFlashlight") :: RemoteEvent
end

function Net.crouchState(): RemoteEvent
	return Net.get("CrouchState") :: RemoteEvent
end

function Net.oxygenUpdate(): RemoteEvent
	return Net.get("OxygenUpdate") :: RemoteEvent
end

function Net.trapTriggered(): RemoteEvent
	return Net.get("TrapTriggered") :: RemoteEvent
end

function Net.monsterEvent(): RemoteEvent
	return Net.get("MonsterEvent") :: RemoteEvent
end

function Net.triggerJumpscare(): RemoteEvent
	return Net.get("TriggerJumpscare") :: RemoteEvent
end

function Net.triggerEnding(): RemoteEvent
	return Net.get("TriggerEnding") :: RemoteEvent
end

function Net.pickupItem(): RemoteEvent
	return Net.get("PickupItem") :: RemoteEvent
end

function Net.quickChat(): RemoteEvent
	return Net.get("QuickChat") :: RemoteEvent
end

function Net.getUnlockedEndings(): RemoteFunction
	return Net.get("GetUnlockedEndings") :: RemoteFunction
end

-- Клиент: отправить команду на сервер (сервер всё проверяет заново).
function Net.send(action: string, value: any?): ()
	local command: Command = { action = action, value = value }
	Net.lobbyAction():FireServer(command)
end

-- Сервер: снимок состояния всем игрокам.
function Net.broadcastState(snapshot: Config.Snapshot): ()
	Net.lobbyAction():FireAllClients({ kind = "state", snapshot = snapshot })
end

-- Сервер: тост одному игроку. Если передан key — клиент переведёт текст
-- на свой язык (Localization); иначе текст используется как есть.
function Net.notify(player: Player, text: string, tone: Config.NoticeTone?, key: string?): ()
	Net.lobbyAction():FireClient(player, { kind = "notice", text = text, tone = tone or "info", key = key })
end

-- Сервер: тост всем.
function Net.notifyAll(text: string, tone: Config.NoticeTone?): ()
	Net.lobbyAction():FireAllClients({ kind = "notice", text = text, tone = tone or "info" })
end

return Net
