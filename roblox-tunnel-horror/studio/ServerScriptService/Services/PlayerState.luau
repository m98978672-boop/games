--!strict
--[[
	PlayerState — единственный источник правды по состоянию игрока в матче:
	патроны (магазин + запас), батарея фонаря, выносливость, стойка, кровотечение.
	Любой другой серверный модуль меняет состояние ТОЛЬКО через этот модуль, а клиент
	видит его лишь пакетами Remotes/PlayerStats (8 раз в секунду, с троттлингом).

	Куда положить: ServerScriptService/GameServer/Services/PlayerState  (ModuleScript)

	Почему так: если бы патроны считал клиент, эксплойт с бесконечной стрельбой был бы
	тривиальным. Здесь клиент присылает только «нажал выстрел», а всё остальное решает сервер.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = {}

export type Stance = "Stand" | "Crouch" | "Crawl"

export type State = {
	player: Player,
	userId: number,
	inMatch: boolean,
	ammo: number,
	reserve: number,
	battery: number,
	flashlightOn: boolean,
	stamina: number,
	stance: Stance,
	sprinting: boolean,
	bleeding: boolean,
	bleedUntil: number,
	poisoned: boolean,
	poisonUntil: number,
	poisonDamagePerSecond: number,
	slowUntil: number,
	crawlUntil: number,
	lameUntil: number,
	trappedUntil: number,
	forcedFlicker: boolean,
	forcedFlickerUntil: number,
	oxygen: number,
	underwater: boolean,
	depth: number,
	envSpeedMult: number,
	kills: number,
	deaths: number,
	lives: number,
	reloadEndsAt: number,
	lastShotAt: number,
	lastSentAt: number,
}

local S = Config.STAGE2
local S3 = Config.STAGE3
local S5 = Config.STAGE5

-- Командное состояние (какие предметы собраны, таймер C4) поставляет TeamService,
-- чтобы HUD получал всё одним пакетом и не плодил лишние Remote.
export type TeamState = {
	notes: number,
	hasMap: boolean,
	hasDocs: boolean,
	hasC4: boolean,
	objective: string,
	c4Timer: number,
}

local teamProvider: (() -> TeamState)? = nil

function PlayerState.setTeamProvider(provider: () -> TeamState): ()
	teamProvider = provider
end

-- Возрождение внутри матча: восстанавливаем ресурсы, но НЕ обнуляем убийства/смерти/жизни.
function PlayerState.respawn(state: State): ()
	state.ammo = S.magazine
	state.battery = S.batterySeconds
	state.flashlightOn = false
	state.stamina = S.stamina
	state.oxygen = S3.oxygenMax
	state.stance = "Stand"
	state.sprinting = false
	state.bleeding = false
	state.bleedUntil = 0
	state.poisoned = false
	state.poisonUntil = 0
	state.poisonDamagePerSecond = 0
	state.slowUntil = 0
	state.crawlUntil = 0
	state.lameUntil = 0
	state.trappedUntil = 0
	state.underwater = false
	state.depth = 0
	state.envSpeedMult = 1
	state.forcedFlicker = false
	state.forcedFlickerUntil = 0
	state.reloadEndsAt = 0
	PlayerState.broadcast(state, true)
end
local states: { [Player]: State } = {}

local function emptyState(player: Player): State
	return {
		player = player,
		userId = player.UserId,
		inMatch = false,
		ammo = S.magazine,
		reserve = S.reserveStart,
		battery = S.batterySeconds,
		flashlightOn = false,
		stamina = S.stamina,
		stance = "Stand",
		sprinting = false,
		bleeding = false,
		bleedUntil = 0,
		poisoned = false,
		poisonUntil = 0,
		poisonDamagePerSecond = 0,
		slowUntil = 0,
		crawlUntil = 0,
		lameUntil = 0,
		trappedUntil = 0,
		forcedFlicker = false,
		forcedFlickerUntil = 0,
		oxygen = S3.oxygenMax,
		underwater = false,
		depth = 0,
		envSpeedMult = 1,
		kills = 0,
		deaths = 0,
		lives = Config.STAGE5.endings.lives,
		reloadEndsAt = 0,
		lastShotAt = 0,
		lastSentAt = 0,
	}
end

function PlayerState.ensure(player: Player): State
	local state = states[player]
	if state == nil then
		state = emptyState(player)
		states[player] = state
	end
	return state
end

function PlayerState.get(player: Player): State
	return PlayerState.ensure(player)
end

function PlayerState.tryGet(player: Player): State?
	return states[player]
end

function PlayerState.reset(player: Player, inMatch: boolean): State
	local state = emptyState(player)
	state.inMatch = inMatch
	states[player] = state
	PlayerState.broadcast(state, true)
	return state
end

function PlayerState.forget(player: Player): ()
	states[player] = nil
end

-- ---------------------------------------------------------------- утилиты персонажа
function PlayerState.character(state: State): Model?
	local character = state.player.Character
	if character == nil or character.Parent == nil then
		return nil
	end
	return character
end

function PlayerState.humanoid(state: State): Humanoid?
	local character = PlayerState.character(state)
	if character == nil then
		return nil
	end
	return character:FindFirstChildOfClass("Humanoid")
end

function PlayerState.isAlive(state: State): boolean
	local humanoid = PlayerState.humanoid(state)
	return humanoid ~= nil and humanoid.Health > 0
end

-- Инструмент считается «в руках», только если он ребёнок персонажа (а не Backpack).
function PlayerState.holdsTool(state: State, toolName: string): boolean
	local character = PlayerState.character(state)
	if character == nil then
		return false
	end
	local tool = character:FindFirstChild(toolName)
	return tool ~= nil and tool:IsA("Tool")
end

-- ---------------------------------------------------------------- патроны и батарея
function PlayerState.spendRound(state: State): boolean
	if state.ammo <= 0 then
		return false
	end
	state.ammo -= 1
	return true
end

function PlayerState.addReserve(state: State, amount: number): number
	local before = state.reserve
	state.reserve = math.clamp(state.reserve + amount, 0, S.reserveMax)
	return state.reserve - before
end

function PlayerState.addBattery(state: State, seconds: number): number
	local before = state.battery
	state.battery = math.clamp(state.battery + seconds, 0, S.batteryMax)
	return state.battery - before
end

-- ---------------------------------------------------------------- кислород, кровотечение, вода
function PlayerState.addOxygen(state: State, delta: number): number
	local before = state.oxygen
	state.oxygen = math.clamp(state.oxygen + delta, 0, S3.oxygenMax)
	return state.oxygen - before
end

function PlayerState.setBleeding(state: State, bleeding: boolean, seconds: number?): boolean
	local was = state.bleeding
	state.bleeding = bleeding
	if bleeding then
		state.bleedUntil = os.clock() + (seconds or 20)
	else
		state.bleedUntil = 0
	end
	return was ~= bleeding
end

function PlayerState.setPoison(state: State, active: boolean, seconds: number?, damagePerSecond: number?): boolean
	local was = state.poisoned
	state.poisoned = active
	if active then
		state.poisonUntil = os.clock() + (seconds or 15)
		state.poisonDamagePerSecond = damagePerSecond or 0.8
	else
		state.poisonUntil = 0
		state.poisonDamagePerSecond = 0
	end
	return was ~= active
end

function PlayerState.setTrapStatus(state: State, kind: string, seconds: number): ()
	local untilTime = os.clock() + math.max(0, seconds)
	if kind == "slow" then
		state.slowUntil = math.max(state.slowUntil, untilTime)
	elseif kind == "crawl" then
		state.crawlUntil = math.max(state.crawlUntil, untilTime)
	elseif kind == "lame" then
		state.lameUntil = math.max(state.lameUntil, untilTime)
	elseif kind == "trapped" then
		state.trappedUntil = math.max(state.trappedUntil, untilTime)
	end
end

function PlayerState.clearTrapStatus(state: State, kind: string): ()
	if kind == "slow" then state.slowUntil = 0
	elseif kind == "crawl" then state.crawlUntil = 0
	elseif kind == "lame" then state.lameUntil = 0
	elseif kind == "trapped" then state.trappedUntil = 0
	end
end

function PlayerState.hasTrapStatus(state: State, kind: string): boolean
	local now = os.clock()
	if kind == "slow" then return state.slowUntil > now end
	if kind == "crawl" then return state.crawlUntil > now end
	if kind == "lame" then return state.lameUntil > now end
	if kind == "trapped" then return state.trappedUntil > now end
	return false
end

-- Этап 4: Монстр рядом заставляет фонарь мерцать (визуально), заряд при этом не тратится.
function PlayerState.setForcedFlicker(state: State, on: boolean, seconds: number?): boolean
	local was = state.forcedFlicker
	state.forcedFlicker = on
	state.forcedFlickerUntil = if on then os.clock() + (seconds or 5) else 0
	return was ~= on
end

function PlayerState.isForcedFlicker(state: State): boolean
	if not state.forcedFlicker then
		return false
	end
	if os.clock() >= state.forcedFlickerUntil then
		state.forcedFlicker = false
		return false
	end
	return true
end

-- Возвращает true, если факт «под водой» изменился (клиенту нужен переходный пакет).
function PlayerState.setUnderwater(state: State, underwater: boolean, depth: number): boolean
	local changed = state.underwater ~= underwater
	state.underwater = underwater
	state.depth = depth
	state.envSpeedMult = if underwater then S3.envSpeedMultiplier else 1
	return changed
end

function PlayerState.isReloading(state: State): boolean
	return state.reloadEndsAt > os.clock()
end

function PlayerState.setStance(state: State, stance: Stance): boolean
	if state.stance == stance then
		return false
	end
	state.stance = stance
	if stance ~= "Stand" then
		state.sprinting = false
	end
	return true
end

-- ---------------------------------------------------------------- пакет для клиента
function PlayerState.pack(state: State): Net.PlayerStatsPacket
	local humanoid = PlayerState.humanoid(state)
	local team: TeamState? = if teamProvider ~= nil then (teamProvider :: () -> TeamState)() else nil
	return {
		ammo = state.ammo,
		magazine = S.magazine,
		reserve = state.reserve,
		battery = math.max(0, math.floor(state.battery * 10 + 0.5) / 10),
		batteryMax = S.batteryMax,
		flashlight = state.flashlightOn,
		flicker = state.battery <= S.batteryMax * S.flickerBelow or PlayerState.isForcedFlicker(state),
		stamina = math.floor(state.stamina + 0.5),
		staminaMax = S.stamina,
		stance = state.stance,
		sprinting = state.sprinting,
		bleeding = state.bleeding,
		poisoned = state.poisoned,
		poisonUntil = state.poisonUntil,
		poisonRemaining = if state.poisoned then math.max(0, state.poisonUntil - os.clock()) else 0,
		slowUntil = state.slowUntil,
		slowRemaining = math.max(0, state.slowUntil - os.clock()),
		crawlUntil = state.crawlUntil,
		crawlRemaining = math.max(0, state.crawlUntil - os.clock()),
		lameUntil = state.lameUntil,
		lameRemaining = math.max(0, state.lameUntil - os.clock()),
		trappedUntil = state.trappedUntil,
		trappedRemaining = math.max(0, state.trappedUntil - os.clock()),
		soldierRole = if state.player.Character ~= nil then state.player.Character:GetAttribute("SoldierRole") else state.player:GetAttribute("SoldierRole"),
		health = if humanoid ~= nil then math.floor(humanoid.Health + 0.5) else 0,
		inMatch = state.inMatch,
		oxygen = math.floor(state.oxygen + 0.5),
		oxygenMax = S3.oxygenMax,
		underwater = state.underwater,
		depth = math.max(0, math.floor(state.depth * 10 + 0.5) / 10),
		kills = state.kills,
		deaths = state.deaths,
		lives = state.lives,
		teamNotes = if team ~= nil then team.notes else 0,
		teamMap = if team ~= nil then team.hasMap else false,
		teamDocs = if team ~= nil then team.hasDocs else false,
		teamC4 = if team ~= nil then team.hasC4 else false,
		objective = if team ~= nil then team.objective else S5.team.objectiveDefault,
		c4Timer = if team ~= nil then team.c4Timer else 0,
	}
end

function PlayerState.broadcast(state: State, force: boolean?): ()
	local now = os.clock()
	local interval = 1 / math.max(1, S.statsHz)
	if not force and now - state.lastSentAt < interval then
		return
	end
	state.lastSentAt = now
	if state.player.Parent == Players then
		Net.playerStats():FireClient(state.player, PlayerState.pack(state))
	end
end

function PlayerState.broadcastAll(force: boolean?): ()
	for _, state in pairs(states) do
		PlayerState.broadcast(state, force)
	end
end

function PlayerState.init(): ()
	-- тик отправки: держит HUD свежим, не давая клиенту «угадывать» значения
	task.spawn(function()
		local interval = 1 / math.max(1, S.statsHz)
		while true do
			task.wait(interval)
			for _, state in pairs(states) do
				PlayerState.broadcast(state, false)
			end
		end
	end)

	Players.PlayerRemoving:Connect(function(player: Player)
		PlayerState.forget(player)
	end)

	print("[PlayerState] готов: патроны " .. S.magazine .. ", батарея " .. S.batterySeconds .. " c, стамина " .. S.stamina)
end

return PlayerState
