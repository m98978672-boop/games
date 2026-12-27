--!strict
--[[
	CombatService — старый пистолет: ровно 7 патронов в магазине, ноль в запасе,
	Raycast на сервере, отдача и вспышка рисуются на клиентах по пакету CombatFx.

	Куда положить: ServerScriptService/GameServer/Services/CombatService  (ModuleScript)

	Модель доверия:
	  • клиент присылает ТОЛЬКО направление взгляда и слово "fire"/"reload";
	  • начало луча сервер берёт из головы персонажа, длину — из Config.STAGE2.range;
	  • патроны, кулдаун и попадания считает сервер, поэтому «бесконечная стрельба»
	    и «стрельба сквозь стены» невозможны даже с эксплойтом.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local AntiExploit = require(script.Parent:WaitForChild("AntiExploit"))
local PlayerState = require(script.Parent:WaitForChild("PlayerState"))

local CombatService = {}

export type ShotListener = (player: Player, position: Vector3) -> ()

-- Этап 4: ИИ слышит выстрелы. EnemyService подписывается здесь, чтобы не дублировать
-- логику «кто где стрелял» и не плодить лишние Remote.
local shotListeners: { ShotListener } = {}

function CombatService.onShot(callback: ShotListener): ()
	table.insert(shotListeners, callback)
end

local S = Config.STAGE2

-- ---------------------------------------------------------------- хелперы
local function headOf(character: Model): BasePart?
	local head = character:FindFirstChild("Head")
	if head ~= nil and head:IsA("BasePart") then
		return head
	end
	local primary = character.PrimaryPart
	return primary
end

local function humanoidFromPart(part: BasePart): Humanoid?
	local current: Instance? = part
	while current ~= nil do
		if current:IsA("Model") then
			local humanoid = current:FindFirstChildOfClass("Humanoid")
			if humanoid ~= nil then
				return humanoid
			end
		end
		current = current.Parent
	end
	return nil
end

-- Ближайший предок с атрибутом Health (проклятое сердце, стреляемые пропсы — этап 5).
local function shootableFromPart(part: BasePart): Instance?
	local current: Instance? = part
	while current ~= nil and current ~= Workspace do
		if current:GetAttribute("Health") ~= nil then
			return current
		end
		current = current.Parent
	end
	return nil
end

local function fxToAll(packet: Net.Packet): ()
	Net.combatFx():FireAllClients(packet)
end

local function fxToPlayer(player: Player, packet: Net.Packet): ()
	Net.combatFx():FireClient(player, packet)
end

-- ---------------------------------------------------------------- выстрел
local function handleFire(player: Player, directionHint: unknown): ()
	local state = PlayerState.ensure(player)
	if not state.inMatch then
		return
	end
	if not PlayerState.isAlive(state) then
		return
	end
	if not PlayerState.holdsTool(state, "Pistol") then
		Net.notify(player, "Пистолет не в руках — выберите слот 1", "warn")
		return
	end
	if PlayerState.isReloading(state) then
		return
	end

	local now = os.clock()
	if now - state.lastShotAt < S.fireCooldown then
		return -- клиентский автоогонь/спам: тихо игнорируем
	end

	if state.ammo <= 0 then
		if state.reserve > 0 then
			CombatService.reload(player)
		else
			state.lastShotAt = now
			fxToPlayer(player, { kind = "empty" })
		end
		return
	end

	local character = PlayerState.character(state)
	local humanoid = PlayerState.humanoid(state)
	if character == nil or humanoid == nil then
		return
	end
	local head = headOf(character)
	if head == nil then
		return
	end

	local direction: Vector3
	if typeof(directionHint) == "Vector3" and (directionHint :: Vector3).Magnitude > 0.5 then
		direction = (directionHint :: Vector3).Unit
	else
		direction = head.CFrame.LookVector
	end

	PlayerState.spendRound(state)
	state.lastShotAt = now
	PlayerState.broadcast(state, true)

	for _, listener in ipairs(shotListeners) do
		task.spawn(listener, player, head.Position)
	end

	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { character }
	params.IgnoreWater = true

	local origin = head.Position + direction * 1.2
	local result = Workspace:Raycast(origin, direction * S.range, params)
	local hitPosition = if result ~= nil then result.Position else origin + direction * S.range
	local damage = 0
	local killed = false

	if result ~= nil then
		local part = result.Instance
		if part ~= nil and part:IsA("BasePart") then
			local victimHumanoid = humanoidFromPart(part)
			if victimHumanoid ~= nil and victimHumanoid.Health > 0 then
				local victimCharacter = victimHumanoid.Parent
				local victimPlayer = if victimCharacter ~= nil and victimCharacter:IsA("Model")
					then Players:GetPlayerFromCharacter(victimCharacter)
					else nil
				if victimPlayer == nil then -- по своим не стреляем (NPC — можно)
					local multiplier = if part.Name == "Head" then S.headMultiplier else 1
					damage = S.damage * multiplier
					victimHumanoid:TakeDamage(damage)
					killed = victimHumanoid.Health <= 0
					if killed then
						state.kills += 1
					end
				end
			else
				local shootable = shootableFromPart(part)
				if shootable ~= nil then
					local health = tonumber(shootable:GetAttribute("Health")) or 0
					local nextHealth = math.max(0, health - S.damage)
					shootable:SetAttribute("Health", nextHealth)
					damage = S.damage
					killed = nextHealth <= 0
					if killed then
						shootable:SetAttribute("Destroyed", true)
					end
				end
			end
		end
	end

	fxToAll({
		kind = "shot",
		userId = player.UserId,
		origin = origin,
		hit = hitPosition,
		hitSomething = damage > 0,
	})
	fxToPlayer(player, { kind = "hitmarker", damage = damage, killed = killed })
end

-- ---------------------------------------------------------------- перезарядка
function CombatService.reload(player: Player): ()
	local state = PlayerState.ensure(player)
	if not state.inMatch or not PlayerState.isAlive(state) then
		return
	end
	if PlayerState.isReloading(state) then
		return
	end
	if state.reserve <= 0 then
		fxToPlayer(player, { kind = "empty" })
		Net.notify(player, "Патронов нет — ищите ящики с патронами в туннелях", "warn")
		return
	end
	if state.ammo >= S.magazine then
		return
	end

	state.reloadEndsAt = os.clock() + S.reloadTime
	fxToPlayer(player, { kind = "reload", time = S.reloadTime })
	PlayerState.broadcast(state, true)

	task.delay(S.reloadTime, function()
		local current = PlayerState.tryGet(player)
		if current == nil or not current.inMatch then
			return
		end
		local needed = S.magazine - current.ammo
		local taken = math.min(needed, current.reserve)
		current.ammo += taken
		current.reserve -= taken
		fxToPlayer(player, { kind = "reloaded" })
		PlayerState.broadcast(current, true)
	end)
end

-- ---------------------------------------------------------------- инициализация
function CombatService.init(): ()
	Net.firePistol().OnServerEvent:Connect(function(player: Player, payload: unknown)
		if not AntiExploit.consume(player, "pistol", 1) then
			return
		end
		local data = AntiExploit.table(payload)
		if data == nil then
			return
		end
		local action = data.action
		if action == "reload" then
			CombatService.reload(player)
			return
		end
		if action ~= nil and action ~= "fire" then
			return
		end
		handleFire(player, data.direction)
	end)

	print("[CombatService] готов: магазин " .. S.magazine .. " патронов, кулдаун " .. S.fireCooldown .. " c, урон " .. S.damage)
end

return CombatService
