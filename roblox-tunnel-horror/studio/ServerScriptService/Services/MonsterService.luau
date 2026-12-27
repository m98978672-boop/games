--!strict
--[[
	MonsterService — этап 4: редкий Монстр туннелей.

	Куда положить: ServerScriptService/GameServer/Services/MonsterService  (ModuleScript)

	Точки спавна уже есть в карте (тег EnemySpawn, EnemyType = Monster_TunnelHorror):
		Workspace/Waypoints/EnemySpawns/Monster_Spawn_DeepLair   (Rare = true)
		Workspace/Waypoints/EnemySpawns/Monster_Spawn_Torture    (Rare = true, ScareLink)
		Workspace/Waypoints/EnemySpawns/Monster_Spawn_EscapeRun  (Rare = true, OnlyAfterC4 — этап 5)

	Правила игры:
		• первый выход — через 2–4 минуты после старта матча, дальше снова через 2–4 минуты;
		• идёт по туннелям за ближайшим живым игроком (PathfindingService), не бежит — 15 studs/s;
		• в радиусе 65 studs фонарики мерцают (PlayerState.forcedFlicker), в 80 — гул и сердцебиение;
		• если посветить на него фонарём ~3 секунды — разворачивается и уходит (классика жанра);
		• догнал (6 studs) — удар на 100 HP и уход: это событие, а не бесконечная погоня;
		• живёт не дольше 95 секунд, потом сам уходит в темноту.

	Игроку отправляется Remotes/MonsterEvent: spawn | growl | proximity | attack | retreat | despawn.
]]

local Players = game:GetService("Players")
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = require(script.Parent:WaitForChild("PlayerState"))
local NpcFactory = require(script.Parent:WaitForChild("NpcFactory"))

local MonsterService = {}

local S = Config.STAGE4
local M = S.monster

type Monster = {
	npc: NpcFactory.Bot,
	model: Model,
	humanoid: Humanoid,
	root: BasePart,
	spawnPoint: BasePart,
	state: string, -- "Hunt" | "Retreat"
	target: Player?,
	spawnedAt: number,
	nextGrowlAt: number,
	nextProximityAt: number,
	lightExposure: number,
	noisePosition: Vector3?,
	noiseUntil: number,
	alive: boolean,
}

local current: Monster? = nil
local matchActive: boolean = false
local nextSpawnAt: number = 0

local function randomBetween(min: number, max: number): number
	return min + math.random() * math.max(0, max - min)
end

local function spawnPoints(): { BasePart }
	local points: { BasePart } = {}
	for _, instance in ipairs(CollectionService:GetTagged("EnemySpawn")) do
		if instance:IsA("BasePart") and instance:GetAttribute("EnemyType") == "Monster_TunnelHorror" then
			table.insert(points, instance)
		end
	end
	return points
end

local function playerRoot(player: Player): BasePart?
	local character = player.Character
	if character == nil then
		return nil
	end
	local root = character:FindFirstChild("HumanoidRootPart")
	if root ~= nil and root:IsA("BasePart") then
		return root
	end
	return nil
end

local function nearestTarget(monster: Monster): (Player?, BasePart?, number)
	local best: Player? = nil
	local bestPart: BasePart? = nil
	local bestDistance = math.huge
	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil and state.inMatch and PlayerState.isAlive(state) then
			local root = playerRoot(player)
			if root ~= nil then
				local distance = (root.Position - monster.root.Position).Magnitude
				if distance < bestDistance then
					bestDistance = distance
					best = player
					bestPart = root
				end
			end
		end
	end
	return best, bestPart, bestDistance
end

-- Монстр гасит чужие фонари: вынужденное мерцание видно в пакете PlayerStats (flicker).
local function applyFlicker(monster: Monster): ()
	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil and state.inMatch then
			local root = playerRoot(player)
			if root ~= nil and (root.Position - monster.root.Position).Magnitude <= M.flickerRange then
				PlayerState.setForcedFlicker(state, true, 0.6)
			end
		end
	end
end

local function clearFlicker(): ()
	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil then
			PlayerState.setForcedFlicker(state, false)
		end
	end
end

local function broadcastProximity(monster: Monster, now: number): ()
	if now < monster.nextProximityAt then
		return
	end
	monster.nextProximityAt = now + 1 / math.max(0.2, M.proximityHz)
	for _, player in ipairs(Players:GetPlayers()) do
		local root = playerRoot(player)
		if root ~= nil then
			local distance = (root.Position - monster.root.Position).Magnitude
			if distance <= M.proximityRange then
				Net.monsterEvent():FireClient(player, {
					kind = "proximity",
					position = monster.root.Position,
					distance = math.floor(distance),
				})
			end
		end
	end
end

local function despawn(reason: string): ()
	local monster = current
	if monster == nil then
		return
	end
	current = nil
	monster.alive = false
	NpcFactory.stopAnimations(monster.model)
	clearFlicker()
	Net.monsterEvent():FireAllClients({ kind = "despawn", reason = reason, position = monster.root.Position })
	if monster.model.Parent ~= nil then
		monster.model:Destroy()
	end
	nextSpawnAt = os.clock() + randomBetween(M.nextSpawnMin, M.nextSpawnMax)
	print("[MonsterService] монстр ушёл (" .. reason .. "), следующий выход через "
		.. math.floor(nextSpawnAt - os.clock()) .. " c")
end

function MonsterService.spawn(): ()
	if current ~= nil then
		return
	end
	local points = spawnPoints()
	if #points == 0 then
		warn("[MonsterService] нет точек Monster_Spawn_* — монстр не выйдет")
		return
	end

	-- EscapeRun оставляем для этапа 5 (OnlyAfterC4), поэтому фильтруем
	local usable: { BasePart } = {}
	for _, point in ipairs(points) do
		if point:GetAttribute("OnlyAfterC4") ~= true then
			table.insert(usable, point)
		end
	end
	if #usable == 0 then
		usable = points
	end
	local point = usable[math.random(1, #usable)]

	local model = NpcFactory.build("Monster", point.Position, {
		name = "Monster_TunnelHorror",
		scale = 1.9,
		health = 5000, -- почти не убить: это ужас, а не боссфайт; фонарь его прогоняет
		walkSpeed = M.walkSpeed,
		shirt = Color3.fromRGB(18, 18, 20),
		pants = Color3.fromRGB(12, 12, 14),
		skin = Color3.fromRGB(64, 62, 60),
		eyes = true,
	})
	CollectionService:AddTag(model, S.enemyTag)

	local npc = NpcFactory.makeBot(model)
	if npc == nil then
		model:Destroy()
		return
	end
	npc.humanoid.WalkSpeed = M.walkSpeed

	local monster: Monster = {
		npc = npc,
		model = model,
		humanoid = npc.humanoid,
		root = npc.root,
		spawnPoint = point,
		state = "Hunt",
		target = nil,
		spawnedAt = os.clock(),
		nextGrowlAt = 0,
		nextProximityAt = 0,
		lightExposure = 0,
		noisePosition = nil,
		noiseUntil = 0,
		alive = true,
	}
	current = monster
	npc.humanoid.Died:Connect(function()
		despawn("killed")
	end)

	NpcFactory.playSoundAt("Monster_Screech", point.Position, 0.75, 140)
	Net.monsterEvent():FireAllClients({ kind = "spawn", position = point.Position })
	clearFlicker()
	print("[MonsterService] монстр вышел на «" .. point.Name .. "»")
end

local function huntStep(monster: Monster, now: number): ()
	if monster.noisePosition ~= nil and now < monster.noiseUntil then
		NpcFactory.playAnimation(monster.model, "Monster_Walk", true)
		if NpcFactory.moveTo(monster.npc, monster.noisePosition, now, M.repathInterval, 3) then
			monster.noisePosition = nil
		end
		return
	end
	monster.noisePosition = nil
	local target, targetPart, distance = nearestTarget(monster)
	if target == nil or targetPart == nil then
		return
	end
	monster.target = target

	-- фонарь в лицо: сначала мерцание, потом отступление
	local state = PlayerState.tryGet(target)
	local litByTarget = state ~= nil and state.flashlightOn and distance <= M.lightRange
	if litByTarget then
		monster.lightExposure += 1 / math.max(1, M.brainHz)
		if monster.lightExposure >= M.retreatAfterLight then
			monster.state = "Retreat"
			Net.monsterEvent():FireAllClients({ kind = "retreat", position = monster.root.Position })
			NpcFactory.playSoundAt("Monster_Growl", monster.root.Position, 0.9, 120)
			return
		end
	else
		monster.lightExposure = math.max(0, monster.lightExposure - 0.5)
	end

	applyFlicker(monster)
	broadcastProximity(monster, now)

	if now >= monster.nextGrowlAt then
		monster.nextGrowlAt = now + M.growlInterval * (0.75 + math.random() * 0.5)
		NpcFactory.playSoundAt("Monster_Growl", monster.root.Position, 0.85, 130)
		for _, player in ipairs(Players:GetPlayers()) do
			local root = playerRoot(player)
			if root ~= nil and (root.Position - monster.root.Position).Magnitude <= M.proximityRange then
				Net.monsterEvent():FireClient(player, { kind = "growl", position = monster.root.Position })
			end
		end
	end

	if distance <= M.killRange then
		NpcFactory.playAnimation(monster.model, "Monster_Attack", false)
		local humanoid = PlayerState.humanoid(PlayerState.ensure(target))
		if humanoid ~= nil and humanoid.Health > 0 then
			humanoid:TakeDamage(M.damage)
			NpcFactory.playSoundAt("Monster_Screech", monster.root.Position, 1, 160)
			Net.monsterEvent():FireClient(target, {
				kind = "attack",
				position = monster.root.Position,
				killed = humanoid.Health <= 0,
			})
		end
		despawn("attack")
		return
	end

	if now - monster.spawnedAt > M.lifetime then
		despawn("timeout")
		return
	end

	NpcFactory.playAnimation(monster.model, "Monster_Walk", true)
	NpcFactory.moveTo(monster.npc, targetPart.Position, now, M.repathInterval, 3)
end

local function retreatStep(monster: Monster, now: number): ()
	local point = monster.spawnPoint
	if NpcFactory.moveTo(monster.npc, point.Position, now, M.repathInterval, 4) then
		despawn("retreat")
		return
	end
	if now - monster.spawnedAt > M.lifetime then
		despawn("timeout")
	end
end

function MonsterService.alert(position: Vector3, radius: number): ()
	local monster = current
	if monster ~= nil and monster.alive and (monster.root.Position - position).Magnitude <= radius then
		monster.noisePosition = position
		monster.noiseUntil = os.clock() + 8
		monster.state = "Hunt"
		NpcFactory.playSoundAt("Monster_Growl", monster.root.Position, 0.8, 130)
	end
end

function MonsterService.despawnNow(): ()
	despawn("forced")
end

function MonsterService.init(matchApi: {
	onMatchStart: (callback: (roster: { any }, mode: Config.LobbyMode) -> ()) -> (),
	onMatchEnd: (callback: () -> ()) -> (),
}): ()
	if not M.enabled then
		print("[MonsterService] выключен в Config.STAGE4.monster.enabled")
		return
	end

	matchApi.onMatchStart(function()
		matchActive = true
		clearFlicker()
		nextSpawnAt = os.clock() + randomBetween(M.firstSpawnMin, M.firstSpawnMax)
		print("[MonsterService] матч: монстр выйдет через " .. math.floor(nextSpawnAt - os.clock()) .. " c")
	end)

	matchApi.onMatchEnd(function()
		matchActive = false
		despawn("matchEnd")
	end)

	-- планировщик: следит за таймером и запускает выход
	task.spawn(function()
		while true do
			task.wait(1)
			if matchActive and current == nil and os.clock() >= nextSpawnAt then
				local alive = 0
				for _, player in ipairs(Players:GetPlayers()) do
					local state = PlayerState.tryGet(player)
					if state ~= nil and state.inMatch and PlayerState.isAlive(state) then
						alive += 1
					end
				end
				if alive > 0 then
					MonsterService.spawn()
				else
					nextSpawnAt = os.clock() + 10
				end
			end
		end
	end)

	-- «мозг» монстра
	task.spawn(function()
		local interval = 1 / math.max(1, M.brainHz)
		while true do
			task.wait(interval)
			local monster = current
			if monster ~= nil and monster.alive then
				local now = os.clock()
				local ok, err = pcall(function()
					if monster.state == "Retreat" then
						retreatStep(monster, now)
					else
						huntStep(monster, now)
					end
				end)
				if not ok then
					warn("[MonsterService] ошибка поведения: " .. tostring(err))
				end
			end
		end
	end)

	print("[MonsterService] готов: выход через " .. M.firstSpawnMin .. "–" .. M.firstSpawnMax
		.. " c, скорость " .. M.walkSpeed .. ", мерцание в " .. M.flickerRange
		.. " studs, свет отгоняет за " .. M.retreatAfterLight .. " c")
end

return MonsterService
