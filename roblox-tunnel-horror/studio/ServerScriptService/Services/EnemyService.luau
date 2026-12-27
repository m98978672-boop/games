--!strict
--[[
	EnemyService — этап 4: вьетконговцы в туннелях.

	Куда положить: ServerScriptService/GameServer/Services/EnemyService  (ModuleScript)

	Что уже есть в карте (builder.lua), ничего дорисовывать не нужно:
		Workspace/Waypoints/EnemySpawns/VC_Spawn_HQ | VC_Spawn_Storage | VC_Spawn_J9 | VC_Spawn_J7
			— тег EnemySpawn, EnemyType = NPC_Vietcong, PatrolStart = имя узла патруля
		Workspace/Waypoints/Patrol/WP_*  — тег PatrolWaypoint, атрибуты Node и Links
			(граф коридоров: N_Entry, J1_Crossroad, Room_HQ, FloodedHall …)

	Как ведёт себя боец:
		• Патруль — идёт по графу узлов через PathfindingService, на узлах короткие паузы;
		• Слышит выстрелы (CombatService.onShot) и бегущего игрока — идёт проверять;
		• Видит игрока: луч Raycast + конус 130°; включённый фонарь увеличивает дистанцию
		  обнаружения в 1.7 раза, присевшего/ползущего замечает позже;
		• В упор (42 studs) останавливается и стреляет: 34 урона в корпус (3 попадания = смерть),
		  в голову ×3 = мгновенная смерть; разброс зависит от Config.STAGE4.vc.accuracy;
		• Умирает от выстрелов игрока (CombatService бьёт Humanoid), после чего через 90 c
		  возрождается на своей точке.

	Все решения — на сервере. Клиент получает только пакеты CombatFx (трассер/вспышка) —
	и не может ни «убить» бойца, ни подсказать ему, где игрок.
]]

local Players = game:GetService("Players")
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = require(script.Parent:WaitForChild("PlayerState"))
local CombatService = require(script.Parent:WaitForChild("CombatService"))
local NpcFactory = require(script.Parent:WaitForChild("NpcFactory"))

local EnemyService = {}

local S = Config.STAGE4
local VC = S.vc

type Node = {
	name: string,
	position: Vector3,
	links: { string },
}

type Bot = {
	npc: NpcFactory.Bot,
	model: Model,
	humanoid: Humanoid,
	root: BasePart,
	spawnPoint: BasePart,
	state: string, -- "Patrol" | "Investigate" | "Chase" | "Attack" | "Dead"
	target: Player?,
	lastKnown: Vector3?,
	lastSeenAt: number,
	nextShotAt: number,
	nextStepSoundAt: number,
	pauseUntil: number,
	patrolNode: string?,
	alive: boolean,
}

local bots: { Bot } = {}
local nodes: { [string]: Node } = {}
local matchActive: boolean = false

-- ---------------------------------------------------------------- граф патруля
local function buildGraph(): ()
	table.clear(nodes)
	for _, instance in ipairs(CollectionService:GetTagged("PatrolWaypoint")) do
		if instance:IsA("BasePart") then
			local nodeName = instance:GetAttribute("Node")
			if typeof(nodeName) ~= "string" then
				nodeName = instance.Name
			end
			local links: { string } = {}
			local raw = instance:GetAttribute("Links")
			if typeof(raw) == "string" then
				for piece in string.gmatch(raw :: string, "[^,]+") do
					local trimmed = string.gsub(piece, "^%s*(.-)%s*$", "%1") :: string
					if trimmed ~= "" then
						table.insert(links, trimmed)
					end
				end
			end
			nodes[nodeName :: string] = {
				name = nodeName :: string,
				position = instance.Position,
				links = links,
			}
		end
	end
end

local function nearestNodeName(position: Vector3): string?
	local best: string? = nil
	local bestDistance = math.huge
	for name, node in pairs(nodes) do
		local distance = (node.position - position).Magnitude
		if distance < bestDistance then
			bestDistance = distance
			best = name
		end
	end
	return best
end

local function nextNodeName(bot: Bot): string?
	local current = bot.patrolNode
	local node = if current ~= nil then nodes[current :: string] else nil
	if node == nil then
		return nearestNodeName(bot.root.Position)
	end
	local options: { string } = {}
	for _, link in ipairs(node.links) do
		if nodes[link] ~= nil then
			table.insert(options, link)
		end
	end
	if #options == 0 then
		return nearestNodeName(bot.root.Position)
	end
	return options[math.random(1, #options)]
end

-- ---------------------------------------------------------------- утилиты
local function enemiesFolder(): Instance
	local folder = Workspace:FindFirstChild(S.enemiesFolder)
	if folder == nil then
		local created = Instance.new("Folder")
		created.Name = S.enemiesFolder
		created.Parent = Workspace
		folder = created
	end
	return folder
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

local function playerHead(player: Player): BasePart?
	local character = player.Character
	if character == nil then
		return nil
	end
	local head = character:FindFirstChild("Head")
	if head ~= nil and head:IsA("BasePart") then
		return head
	end
	local root = character:FindFirstChild("HumanoidRootPart")
	if root ~= nil and root:IsA("BasePart") then
		return root
	end
	return nil
end

local function eyePosition(bot: Bot): Vector3
	return bot.root.Position + Vector3.new(0, bot.root.Size.Y * 0.5 + 0.6, 0)
end

local function sightRangeFor(player: Player): number
	local state = PlayerState.tryGet(player)
	local range = VC.sightRange
	if state ~= nil then
		if state.flashlightOn then
			range *= VC.flashlightBonus
		end
		if state.stance ~= "Stand" then
			range *= VC.crouchFactor
		end
		if state.sprinting then
			range *= VC.sprintFactor
		end
	end
	return range
end

-- ---------------------------------------------------------------- восприятие
local function findVisible(bot: Bot, now: number): (Player?, number)
	local origin = eyePosition(bot)
	local look = bot.root.CFrame.LookVector
	local flatLook = Vector3.new(look.X, 0, look.Z)
	local cosHalf = math.cos(math.rad(VC.fovDegrees * 0.5))
	local ignore = { bot.model, enemiesFolder() }

	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil and state.inMatch and PlayerState.isAlive(state) then
			local head = playerHead(player)
			if head ~= nil then
				local delta = head.Position - origin
				local distance = delta.Magnitude
				if distance <= sightRangeFor(player) then
					local flatDelta = Vector3.new(delta.X, 0, delta.Z)
					local inCone = flatDelta.Magnitude < 1
						or flatLook.Magnitude < 0.1
						or flatLook.Unit:Dot(flatDelta.Unit) >= cosHalf
					if inCone or distance < 12 then
						if NpcFactory.canSee(origin, head, ignore) then
							return player, distance
						end
					end
				end
			end
		end
	end
	return nil, math.huge
end

-- ---------------------------------------------------------------- стрельба
local function fireAt(bot: Bot, target: Player, now: number): ()
	bot.nextShotAt = now + VC.fireInterval * (0.85 + math.random() * 0.5)

	local head = playerHead(target)
	if head == nil then
		return
	end
	local origin = eyePosition(bot)
	local distance = (head.Position - origin).Magnitude
	local spread = (1 - VC.accuracy) * VC.spreadStuds * math.max(1, distance / 20)
	local aim = head.Position
		+ Vector3.new(
			(math.random() - 0.5) * 2 * spread,
			(math.random() - 0.5) * 2 * spread,
			(math.random() - 0.5) * 2 * spread
		)
	local direction = (aim - origin)
	if direction.Magnitude < 0.5 then
		return
	end
	local unit = direction.Unit
	local result = NpcFactory.raycast(origin, origin + unit * (distance + 6), { bot.model, enemiesFolder() })
	local hitPosition = if result ~= nil then result.Position else origin + unit * (distance + 6)

	local victim: Player? = nil
	local headshot = false
	if result ~= nil and result.Instance ~= nil then
		local part = result.Instance
		local victimHumanoid = humanoidFromPart(part)
		if victimHumanoid ~= nil then
			local victimCharacter = victimHumanoid.Parent
			if victimCharacter ~= nil and victimCharacter:IsA("Model") then
				local victimPlayer = Players:GetPlayerFromCharacter(victimCharacter)
				if victimPlayer == target then
					headshot = part.Name == "Head"
					local multiplier = if headshot then VC.headMultiplier else 1
					victimHumanoid:TakeDamage(VC.damage * multiplier)
					victim = target
				elseif victimPlayer == nil then
					-- вьетнамец может зацепить другого NPC (перестрелка в туннеле)
					victimHumanoid:TakeDamage(VC.damage)
				end
			end
		end
	end

	NpcFactory.playSoundAt("VC_RifleShot", origin, 0.95, 130)
	Net.combatFx():FireAllClients({
		kind = "vcShot",
		origin = origin,
		hit = hitPosition,
		userId = if victim ~= nil then victim.UserId else nil,
		headshot = headshot,
	})
end

-- ---------------------------------------------------------------- шаги (слышимость для игрока)
local function broadcastSteps(bot: Bot, now: number): ()
	if now < bot.nextStepSoundAt then
		return
	end
	bot.nextStepSoundAt = now + VC.stepSoundInterval
	local position = bot.root.Position
	for _, player in ipairs(Players:GetPlayers()) do
		local character = player.Character
		if character ~= nil then
			local root = character:FindFirstChild("HumanoidRootPart")
			if root ~= nil and root:IsA("BasePart") and (root.Position - position).Magnitude <= VC.stepSoundRange then
				Net.combatFx():FireClient(player, { kind = "enemySteps", position = position })
			end
		end
	end
end

-- ---------------------------------------------------------------- состояния
local function patrolStep(bot: Bot, now: number): ()
	bot.humanoid.WalkSpeed = VC.walkSpeed
	if now < bot.pauseUntil then
		NpcFactory.stop(bot.npc)
		return
	end
	if bot.patrolNode == nil then
		bot.patrolNode = nextNodeName(bot)
	end
	local current = bot.patrolNode
	local node = if current ~= nil then nodes[current :: string] else nil
	if node == nil then
		return
	end
	NpcFactory.playAnimation(bot.model, "Enemy_Walk", true)
	if NpcFactory.moveTo(bot.npc, node.position, now, VC.repathInterval, VC.arriveDistance) then
		-- дошли до узла: осмотреться и выбрать следующий
		local from = node
		local options: { string } = {}
		for _, link in ipairs(from.links) do
			if nodes[link] ~= nil then
				table.insert(options, link)
			end
		end
		bot.patrolNode = if #options > 0 then options[math.random(1, #options)] else nil
		bot.pauseUntil = now + VC.patrolPause
	end
	broadcastSteps(bot, now)
end

local function investigateStep(bot: Bot, now: number): ()
	bot.humanoid.WalkSpeed = VC.chaseSpeed * 0.85
	local target = bot.lastKnown
	if target == nil then
		bot.state = "Patrol"
		return
	end
	NpcFactory.playAnimation(bot.model, "Enemy_Walk", true)
	if NpcFactory.moveTo(bot.npc, target, now, VC.repathInterval, VC.arriveDistance) then
		bot.lastKnown = nil
		bot.state = "Patrol"
		bot.pauseUntil = now + VC.patrolPause * 1.5
	end
	broadcastSteps(bot, now)
end

local function chaseStep(bot: Bot, now: number): ()
	bot.humanoid.WalkSpeed = VC.chaseSpeed
	local target = bot.lastKnown
	if target == nil or now - bot.lastSeenAt > VC.loseSightAfter then
		bot.state = "Investigate"
		bot.target = nil
		return
	end
	NpcFactory.playAnimation(bot.model, "Enemy_Walk", true)
	NpcFactory.moveTo(bot.npc, target, now, VC.repathInterval, VC.arriveDistance)
	broadcastSteps(bot, now)
end

local function attackStep(bot: Bot, now: number): ()
	bot.humanoid.WalkSpeed = VC.walkSpeed
	NpcFactory.stop(bot.npc)

	local target = bot.target
	if target == nil then
		bot.state = "Investigate"
		return
	end
	local head = playerHead(target)
	if head == nil then
		bot.state = "Investigate"
		bot.target = nil
		return
	end
	NpcFactory.face(bot.npc, head.Position)
	local weapon = bot.model:GetAttribute("Weapon")
	if weapon == "Machete" then
		NpcFactory.playAnimation(bot.model, "Enemy_Melee", false)
	else
		NpcFactory.playAnimation(bot.model, "Enemy_Fire", false)
	end
	if now >= bot.nextShotAt then
		fireAt(bot, target, now)
	end
	if now - bot.lastSeenAt > VC.loseSightAfter then
		bot.state = "Investigate"
		bot.target = nil
	end
end

-- ---------------------------------------------------------------- один тик бойца
local function think(bot: Bot, now: number): ()
	if not bot.alive then
		return
	end
	local health = bot.humanoid.Health
	if health <= 0 then
		return
	end

	local visible, distance = findVisible(bot, now)
	if visible ~= nil then
		if bot.target ~= visible then
			-- заметил нового игрока: короткая задержка реакции, чтобы не «снайперить» с первого кадра
			bot.nextShotAt = math.max(bot.nextShotAt, now + 0.4)
			if bot.state ~= "Chase" and bot.state ~= "Attack" then
				NpcFactory.playSoundAt("VC_Alert", bot.root.Position, 0.8, 70)
			end
		end
		bot.target = visible
		bot.lastSeenAt = now
		local visibleHead = playerHead(visible)
		if visibleHead ~= nil then
			bot.lastKnown = visibleHead.Position
		end
		if distance <= VC.attackRange then
			bot.state = "Attack"
			local head = playerHead(visible)
			if head ~= nil then
				bot.lastKnown = head.Position
			end
		else
			bot.state = "Chase"
		end
	elseif bot.state == "Attack" then
		-- цель ушла за угол: не палим в стену, а идём проверять последнюю точку
		bot.state = "Chase"
	end

	if bot.state == "Attack" then
		attackStep(bot, now)
	elseif bot.state == "Chase" then
		chaseStep(bot, now)
	elseif bot.state == "Investigate" then
		investigateStep(bot, now)
	else
		patrolStep(bot, now)
	end
end

-- ---------------------------------------------------------------- смерть и респавн
local function onBotDied(bot: Bot): ()
	if not bot.alive then
		return
	end
	bot.alive = false
	bot.state = "Dead"
	NpcFactory.stopAnimations(bot.model)
	NpcFactory.playSoundAt("VC_Death", bot.root.Position, 0.8, 70)
	Net.combatFx():FireAllClients({ kind = "vcDeath", position = bot.root.Position })

	local corpse = bot.model
	task.delay(VC.corpseSeconds, function()
		if corpse.Parent ~= nil then
			corpse:Destroy()
		end
	end)

	local spawnPoint = bot.spawnPoint
	task.delay(VC.respawnAfter, function()
		if not matchActive then
			return
		end
		if spawnPoint.Parent == nil then
			return
		end
		EnemyService.spawnAt(spawnPoint)
	end)
end

-- Громкий взрыв / шаг ловушки: бот переходит в Investigate к точке шума.
function EnemyService.alert(position: Vector3, radius: number): ()
	for _, bot in ipairs(bots) do
		if bot.alive and (bot.root.Position - position).Magnitude <= radius then
			bot.state = "Investigate"
			bot.target = nil
			bot.lastKnown = position
			bot.npc.nextRepathAt = 0
			NpcFactory.playAnimation(bot.model, "Enemy_Alert", false)
		end
	end
end

-- ---------------------------------------------------------------- спавн
function EnemyService.spawnAt(spawnPoint: BasePart): ()
	local rawVariant = spawnPoint:GetAttribute("NpcVariant") or spawnPoint:GetAttribute("EnemyType")
	local variant: string? = nil
	if typeof(rawVariant) == "string" then
		local text = rawVariant :: string
		if string.find(text, "Scout", 1, true) ~= nil then variant = "Scout"
		elseif string.find(text, "Sapper", 1, true) ~= nil then variant = "Sapper"
		elseif string.find(text, "Guard", 1, true) ~= nil then variant = "Guard"
		end
	end
	local model = NpcFactory.build("Vietcong", spawnPoint.Position, {
		name = "VC_" .. spawnPoint.Name,
		scale = 1,
		health = VC.health,
		walkSpeed = VC.walkSpeed,
		shirt = Color3.fromRGB(56, 68, 40),
		pants = Color3.fromRGB(46, 44, 36),
		skin = Color3.fromRGB(188, 158, 118),
		rifle = true,
		variant = variant,
	})
	CollectionService:AddTag(model, S.enemyTag)

	local npc = NpcFactory.makeBot(model)
	if npc == nil then
		warn("[EnemyService] не удалось собрать бойца из «" .. model.Name .. "»")
		model:Destroy()
		return
	end

	local startNode = spawnPoint:GetAttribute("PatrolStart")
	local bot: Bot = {
		npc = npc,
		model = model,
		humanoid = npc.humanoid,
		root = npc.root,
		spawnPoint = spawnPoint,
		state = "Patrol",
		target = nil,
		lastKnown = nil,
		lastSeenAt = 0,
		nextShotAt = 0,
		nextStepSoundAt = 0,
		pauseUntil = os.clock() + 1.5,
		patrolNode = if typeof(startNode) == "string" then startNode :: string else nearestNodeName(spawnPoint.Position),
		alive = true,
	}

	npc.humanoid.Died:Connect(function()
		onBotDied(bot)
	end)
	-- получил пулю, не видя стрелка: разворачивается на боль
	npc.humanoid.HealthChanged:Connect(function(health: number)
		if bot.alive and health > 0 and bot.state == "Patrol" then
			local nearest: Player? = nil
			local bestDistance = math.huge
			for _, player in ipairs(Players:GetPlayers()) do
				local state = PlayerState.tryGet(player)
				if state ~= nil and state.inMatch and PlayerState.isAlive(state) then
					local head = playerHead(player)
					if head ~= nil then
						local distance = (head.Position - bot.root.Position).Magnitude
						if distance < bestDistance then
							bestDistance = distance
							nearest = player
						end
					end
				end
			end
			if nearest ~= nil then
				bot.state = "Chase"
				bot.target = nearest
				bot.lastSeenAt = os.clock()
				bot.lastKnown = playerHead(nearest) ~= nil and (playerHead(nearest) :: BasePart).Position or nil
			end
		end
	end)

	table.insert(bots, bot)
end

function EnemyService.despawnAll(): ()
	for _, bot in ipairs(bots) do
		bot.alive = false
		if bot.model.Parent ~= nil then
			bot.model:Destroy()
		end
	end
	table.clear(bots)
end

function EnemyService.aliveCount(): number
	local count = 0
	for _, bot in ipairs(bots) do
		if bot.alive then
			count += 1
		end
	end
	return count
end

function EnemyService.init(matchApi: {
	onMatchStart: (callback: (roster: { any }, mode: Config.LobbyMode) -> ()) -> (),
	onMatchEnd: (callback: () -> ()) -> (),
}): ()
	buildGraph()

	-- слышимость выстрелов: любой выстрел в радиусе 95 studs — повод идти проверять
	CombatService.onShot(function(_player: Player, position: Vector3)
		local now = os.clock()
		for _, bot in ipairs(bots) do
			if bot.alive and (bot.root.Position - position).Magnitude <= VC.hearRange then
				bot.lastKnown = position
				if bot.state == "Patrol" then
					bot.state = "Investigate"
					bot.pauseUntil = 0
				end
				bot.lastSeenAt = math.max(bot.lastSeenAt, now - VC.loseSightAfter * 0.4)
			end
		end
	end)

	matchApi.onMatchStart(function()
		matchActive = true
		task.wait(1.5) -- дать игрокам встать после телепорта
		EnemyService.despawnAll()
		for _, instance in ipairs(CollectionService:GetTagged("EnemySpawn")) do
			if instance:IsA("BasePart") and instance:GetAttribute("EnemyType") == "NPC_Vietcong" then
				local ambush = instance:GetAttribute("Ambush") == true
				local active = instance:GetAttribute("Active") ~= false
				if active and not ambush then
					EnemyService.spawnAt(instance)
				end
			end
		end
		print("[EnemyService] матч: выставлено " .. EnemyService.aliveCount() .. " вьетконговцев")
	end)

	matchApi.onMatchEnd(function()
		matchActive = false
		EnemyService.despawnAll()
	end)

	-- единый «мозг» на всех бойцов: дешевле, чем отдельный поток на каждого
	task.spawn(function()
		local interval = 1 / math.max(1, VC.brainHz)
		while true do
			task.wait(interval)
			local now = os.clock()
			for _, bot in ipairs(bots) do
				if bot.alive then
					local ok, err = pcall(think, bot, now)
					if not ok then
						warn("[EnemyService] ошибка ИИ «" .. bot.model.Name .. "»: " .. tostring(err))
					end
				end
			end
		end
	end)

	local activeSpawns = 0
	for _, instance in ipairs(CollectionService:GetTagged("EnemySpawn")) do
		if instance:IsA("BasePart")
			and instance:GetAttribute("EnemyType") == "NPC_Vietcong"
			and instance:GetAttribute("Active") ~= false
			and instance:GetAttribute("Ambush") ~= true
		then
			activeSpawns += 1
		end
	end

	print("[EnemyService] готов: патрульных точек "
		.. activeSpawns
		.. ", узлов патруля " .. (function()
			local count = 0
			for _ in pairs(nodes) do
				count += 1
			end
			return count
		end)()
		.. ", урон " .. VC.damage .. " (3 попадания = смерть), видят с " .. VC.sightRange .. " studs")
end

return EnemyService
