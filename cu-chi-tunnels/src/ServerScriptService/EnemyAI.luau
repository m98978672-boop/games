--!nonstrict
--[[
	EnemyAI — три вьетконговца и Монстр туннелей.
	Путь в Explorer: ServerScriptService/EnemyAI (Script)

	Враги приходят из ServerStorage/Enemies (R6-риги, собранные Builder'ом),
	расставляются MapGenerator'ом по ярусам и метятся тегом Enemy. Скрипт сам
	находит всех, кто получил тег, поэтому засады TrapSystem тоже оживают.

	Поведение одного вьетконговца (Scout / Guard / Sapper):
	* покой: патруль вокруг точки появления (PathfindingService);
	* слух: атрибуты Workspace NoisePosition/NoiseRadius/NoiseTime (выстрел,
	  вентиль, взрыв, лом) — идёт проверять шум;
	* зрение: дистанция < SightRange, угол < 110°, луч не упирается в стену;
	* бой: Sapper бьёт мачете вблизи, Scout/Guard стреляют из АК/СКС;
	* смерть: звук, патроны убийце (BE_GiveAmmo), тег снимается.

	Монстр: неубиваемый силуэт, который появляется редко, идёт по прямой на
	ближайшего бойца и на дистанции JumpscareRange срывает камеру скримером
	(RE_Jumpscare, вид MonsterFace), после чего уходит в темноту.

	Связи: RE_EnemyAlert (клиент — сердцебиение и шёпот), RE_Jumpscare,
	BE_GiveAmmo, атрибуты Deployed/Sector/IsEnemy.
]]

local CollectionService = game:GetService("CollectionService")
local Debris = game:GetService("Debris")
local PathfindingService = game:GetService("PathfindingService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local ServerStorage = game:GetService("ServerStorage")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local ATTR = GameConfig.Attributes
local TAGS = GameConfig.Tags
local ENEMIES = GameConfig.Enemies

local agents = {} -- [model] = agent
local monsterSpawnAt = 0
local monsterAlive = false

-- ===========================================================================
-- СЛУЖЕБНОЕ
-- ===========================================================================
local function isDeployed(player)
	return player:GetAttribute(ATTR.Deployed) == true
end

local function rootOf(player)
	local character = player.Character
	return character and character:FindFirstChild("HumanoidRootPart") or nil
end

local function deployedPlayers()
	local list = {}
	for _, player in ipairs(Players:GetPlayers()) do
		local root = rootOf(player)
		if root and isDeployed(player) then
			local humanoid = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
			if humanoid and humanoid.Health > 0 then
				table.insert(list, { player = player, root = root, humanoid = humanoid })
			end
		end
	end
	return list
end

local function nearestPlayer(position, maxDistance)
	local best, bestDistance = nil, maxDistance or math.huge
	for _, entry in ipairs(deployedPlayers()) do
		local distance = (entry.root.Position - position).Magnitude
		if distance < bestDistance then
			best, bestDistance = entry, distance
		end
	end
	return best, bestDistance
end

local function hasLineOfSight(model, fromPosition, toPosition)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { model, Workspace:FindFirstChild("Effects") }
	params.IgnoreWater = true
	local direction = toPosition - fromPosition
	local result = Workspace:Raycast(fromPosition, direction, params)
	if not result then
		return true
	end
	return result.Distance >= direction.Magnitude - 0.8
end

local function reportNoise(position, radius)
	Workspace:SetAttribute("NoisePosition", position)
	Workspace:SetAttribute("NoiseRadius", radius)
	Workspace:SetAttribute("NoiseTime", os.clock())
end

local function alertNearby(position)
	for _, player in ipairs(Players:GetPlayers()) do
		local root = rootOf(player)
		if root and isDeployed(player) and (root.Position - position).Magnitude < 70 then
			Net.Event("EnemyAlert"):FireClient(player, "EnemyNear", position)
		end
	end
end

local function damagePlayer(entry, amount, sourcePart)
	if not entry.humanoid or entry.humanoid.Health <= 0 then
		return
	end
	entry.humanoid:TakeDamage(amount)
	Net.Notify(entry.player, GameConfig.Remotes.NotifyKinds.Hurt, math.clamp(amount / 45, 0.25, 1))
	Net.Notify(entry.player, GameConfig.Remotes.NotifyKinds.Shake, 1.4, 0.4)
	if math.random() < 0.25 then
		entry.player:SetAttribute(ATTR.Bleeding, true)
		task.delay(20, function()
			if entry.player.Parent then
				entry.player:SetAttribute(ATTR.Bleeding, false)
			end
		end)
	end
	Net.Event("EnemyAlert"):FireClient(entry.player, "Hit", sourcePart and sourcePart.Position or nil)
end

-- ===========================================================================
-- АГЕНТ
-- ===========================================================================
local function newAgent(model)
	local humanoid = model:FindFirstChildOfClass("Humanoid")
	local root = model:FindFirstChild("HumanoidRootPart") or model:FindFirstChild("Torso")
	if not humanoid or not root then
		return nil
	end

	local kind = model:GetAttribute("EnemyKind") or "Scout"
	local config = ENEMIES[kind] or ENEMIES.Scout

	local agent = {
		model = model,
		humanoid = humanoid,
		root = root,
		kind = kind,
		config = config,
		home = root.Position,
		state = "patrol",
		target = nil,
		nextThink = 0,
		nextPath = 0,
		nextAttack = 0,
		path = nil,
		waypoint = 1,
		lastNoise = 0,
		investigate = nil,
		alerted = false,
		boundAt = os.clock(),
	}
	humanoid.WalkSpeed = config.WalkSpeed or 9
	humanoid.JumpPower = 0
	model:SetAttribute("IsEnemy", true)
	agent.pathParams = {
		AgentRadius = 2.2,
		AgentHeight = 5.2,
		AgentCanJump = false,
		AgentCanClimb = false,
		WaypointSpacing = 4,
		Costs = { Water = 20 },
	}
	return agent
end

local function moveAlongPath(agent)
	local path = agent.path
	if not path then
		return false
	end
	local waypoints = path:GetWaypoints()
	if agent.waypoint > #waypoints then
		return false
	end
	local point = waypoints[agent.waypoint]
	if point.Action == Enum.PathWaypointAction.Jump then
		agent.humanoid.Jump = true
	end
	agent.humanoid:MoveTo(point.Position)
	if (agent.root.Position - point.Position).Magnitude < 3 then
		agent.waypoint += 1
	end
	return true
end

local function requestPath(agent, destination)
	if os.clock() < agent.nextPath then
		return
	end
	agent.nextPath = os.clock() + 1.6
	local ok, path = pcall(function()
		local newPath = PathfindingService:CreatePath(agent.pathParams)
		newPath:ComputeAsync(agent.root.Position, destination)
		return newPath
	end)
	if ok and path and path.Status == Enum.PathStatus.Success then
		agent.path = path
		agent.waypoint = 2
	else
		agent.path = nil
		agent.humanoid:MoveTo(destination)
	end
end

local function pickPatrolPoint(agent)
	local angle = math.random() * math.pi * 2
	local radius = 10 + math.random() * 22
	return agent.home + Vector3.new(math.cos(angle) * radius, 0, math.sin(angle) * radius)
end

local function fireWeapon(agent, entry)
	local config = agent.config
	local weapon = config.Weapon or "AK-47"
	AudioManager.Play3D(weapon == "SKS" and "AkShot" or "AkShot", agent.root)

	local from = agent.root.Position + Vector3.new(0, 1.4, 0)
	local to = entry.root.Position + Vector3.new(0, 0.6, 0)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { agent.model }
	params.IgnoreWater = true
	local result = Workspace:Raycast(from, to - from, params)

	local hitPart = result and result.Instance
	local hitCharacter = hitPart and hitPart.Parent
	local hitPlayer = hitCharacter and Players:GetPlayerFromCharacter(hitCharacter)
	if hitPlayer and isDeployed(hitPlayer) then
		local humanoid = hitCharacter:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 then
			damagePlayer({ player = hitPlayer, root = entry.root, humanoid = humanoid }, config.Damage or 10, agent.root)
			Net.Event("EnemyAlert"):FireClient(hitPlayer, "Shot", from)
		end
	end

	local tracer = Instance.new("Part")
	tracer.Name = "Tracer"
	tracer.Size = Vector3.new(0.06, 0.06, math.min((to - from).Magnitude, 400))
	tracer.CFrame = CFrame.lookAt(from, to)
	tracer.Anchored = true
	tracer.CanCollide = false
	tracer.CanQuery = false
	tracer.CanTouch = false
	tracer.Material = Enum.Material.Slate
	tracer.Color = Color3.fromRGB(255, 216, 140)
	tracer.Transparency = 0.45
	tracer.Parent = Workspace:FindFirstChild("Effects") or Workspace
	Debris:AddItem(tracer, 0.07)

	reportNoise(from, 80)
end

local function meleeAttack(agent, entry)
	AudioManager.Play3D("MacheteSwing", agent.root)
	damagePlayer(entry, agent.config.Damage or 12, agent.root)
	reportNoise(agent.root.Position, 40)
end

local function updateAgent(agent, now)
	if not agent.model.Parent or not agent.humanoid or agent.humanoid.Health <= 0 then
		return
	end

	local config = agent.config
	local position = agent.root.Position
	local target, distance = nearestPlayer(position, math.max(config.SightRange or 55, 80))

	-- Шум: проверяем атрибуты, которые пишут выстрелы, вентили, лом и взрывы.
	local noiseTime = Workspace:GetAttribute("NoiseTime") or 0
	if now - noiseTime < 2 and noiseTime > agent.lastNoise then
		agent.lastNoise = noiseTime
		local noisePosition = Workspace:GetAttribute("NoisePosition")
		local noiseRadius = Workspace:GetAttribute("NoiseRadius") or 0
		if typeof(noisePosition) == "Vector3" and (noisePosition - position).Magnitude <= (config.HearingRadius or 45) then
			agent.investigate = noisePosition
			agent.state = "investigate"
			agent.path = nil
			if not agent.alerted then
				agent.alerted = true
				AudioManager.Play3D("VietcongAlert", agent.root)
				alertNearby(position)
			end
		end
	end

	local sees = false
	if target then
		local toTarget = (target.root.Position - position)
		local look = agent.root.CFrame.LookVector
		local angle = math.deg(math.acos(math.clamp(look:Dot(toTarget.Unit), -1, 1)))
		local isClose = toTarget.Magnitude < 18
		if toTarget.Magnitude <= (config.SightRange or 55) and (angle < 110 or isClose) then
			sees = hasLineOfSight(agent.model, position + Vector3.new(0, 1.6, 0), target.root.Position + Vector3.new(0, 0.8, 0))
		end
	end

	if sees then
		agent.state = "chase"
		agent.investigate = nil
		if distance and distance < 26 and not agent.alerted then
			agent.alerted = true
			AudioManager.Play3D("VietcongAlert", agent.root)
			alertNearby(position)
		end
	end

	if agent.state == "chase" then
		if not target then
			agent.state = "patrol"
			agent.path = nil
			return
		end
		local reach = (agent.kind == "Sapper") and 4.5 or 7
		if distance and distance > reach then
			requestPath(agent, target.root.Position)
			moveAlongPath(agent)
		else
			-- лицом к цели
			agent.root.CFrame = CFrame.lookAt(position, Vector3.new(target.root.Position.X, position.Y, target.root.Position.Z))
			if now >= agent.nextAttack then
				agent.nextAttack = now + ((agent.kind == "Sapper") and 1.5 or 1.9)
				if agent.kind == "Sapper" then
					meleeAttack(agent, target)
				else
					fireWeapon(agent, target)
				end
			end
		end
	elseif agent.state == "investigate" and agent.investigate then
		if (agent.investigate - position).Magnitude < 5 then
			agent.state = "patrol"
			agent.investigate = nil
			agent.path = nil
		else
			requestPath(agent, agent.investigate)
			moveAlongPath(agent)
		end
	else
		-- патруль вокруг точки появления
		if not agent.patrolPoint or (agent.patrolPoint - position).Magnitude < 4 then
			agent.patrolPoint = pickPatrolPoint(agent)
			agent.path = nil
		end
		requestPath(agent, agent.patrolPoint)
		moveAlongPath(agent)
	end

	-- Вьетконговец не должен «наступать» на игрока и толкать его сквозь стены.
	local push = nearestPlayer(position, 3.4)
	if push then
		local away = (position - push.root.Position)
		if away.Magnitude > 0.1 then
			agent.humanoid:MoveTo(position + away.Unit * 2)
		end
	end
end

-- ===========================================================================
-- СМЕРТЬ И НАГРАДА
-- ===========================================================================
local function onEnemyDied(agent)
	AudioManager.Play3D("VietcongDeath", agent.root)
	local killerId = agent.model:GetAttribute("LastHitBy")
	local killer = killerId and Players:GetPlayerByUserId(killerId) or nil
	if killer and killer.Parent then
		local fn = Net.Bindable("GiveAmmo")
		if fn then
			local ok = pcall(function()
				fn:Invoke(killer, GameConfig.Pistol.AmmoPerBox)
			end)
			if ok then
				Net.Notify(killer, GameConfig.Remotes.NotifyKinds.Message, "С павшего — патроны M1911", 2.5)
			end
		end
	end
	CollectionService:RemoveTag(agent.model, TAGS.Enemy)
	agents[agent.model] = nil
	Debris:AddItem(agent.model, 6)
end

-- ===========================================================================
-- ПРИВЯЗКА
-- ===========================================================================
local function bindEnemy(model)
	if not model:IsA("Model") or agents[model] then
		return
	end
	if model:GetAttribute("Monster") == true or model.Name == ENEMIES.Monster.Model then
		return -- монстр живёт отдельным контроллером
	end
	local agent = newAgent(model)
	if not agent then
		return
	end
	agents[model] = agent
	agent.humanoid.Died:Connect(function()
		onEnemyDied(agent)
	end)
end

for _, model in ipairs(CollectionService:GetTagged(TAGS.Enemy)) do
	bindEnemy(model)
end
CollectionService:GetInstanceAddedSignal(TAGS.Enemy):Connect(bindEnemy)
CollectionService:GetInstanceRemovedSignal(TAGS.Enemy):Connect(function(model)
	if agents[model] then
		agents[model] = nil
	end
end)

-- ===========================================================================
-- МОНСТР
-- ===========================================================================
local function spawnMonster()
	local enemies = ServerStorage:FindFirstChild("Enemies")
	local template = enemies and enemies:FindFirstChild(ENEMIES.Monster.Model)
	if not template then
		return nil
	end
	local candidate = nil
	local best = -1
	for _, entry in ipairs(deployedPlayers()) do
		local sector = entry.player:GetAttribute(ATTR.Sector) or 1
		local score = sector * 10 + math.random() * 5
		if score > best and sector >= 2 then
			best = score
			candidate = entry
		end
	end
	if not candidate then
		return nil
	end

	local offset = Vector3.new(math.random(-20, 20), 0, math.random(-20, 20))
	local spawnPosition = candidate.root.Position + offset
	local monster = template:Clone()
	monster:PivotTo(CFrame.new(spawnPosition.X, candidate.root.Position.Y + 3, spawnPosition.Z))
	local generated = Workspace:FindFirstChild("Map_Generated")
	monster.Parent = generated or Workspace
	monsterAlive = true
	CollectionService:AddTag(monster, TAGS.Monster)

	local humanoid = monster:FindFirstChildOfClass("Humanoid")
	if humanoid then
		humanoid.WalkSpeed = ENEMIES.Monster.WalkSpeed
		humanoid.Died:Connect(function()
			monsterAlive = false
		end)
	end
	AudioManager.Play3D("MonsterGrowl", monster:FindFirstChild("Torso") or monster)
	Net.NotifyAll(GameConfig.Remotes.NotifyKinds.Message, "Где-то в туннелях что-то задышало.", 4)
	return monster
end

local function updateMonster()
	local monsters = CollectionService:GetTagged(TAGS.Monster)
	if #monsters == 0 then
		monsterAlive = false
		return
	end
	local monster = monsters[1]
	local humanoid = monster:FindFirstChildOfClass("Humanoid")
	local root = monster:FindFirstChild("HumanoidRootPart") or monster:FindFirstChild("Torso")
	if not humanoid or not root or humanoid.Health <= 0 then
		return
	end

	local target, distance = nearestPlayer(root.Position, 400)
	if not target then
		return
	end

	local anchor = monster:FindFirstChild("JumpscareCamAnchor")
	humanoid:MoveTo(target.root.Position)

	if distance and distance < ENEMIES.Monster.JumpscareRange then
		local payload = {
			anchor = anchor and anchor.CFrame or root.CFrame,
			seconds = ENEMIES.Monster.JumpscareSeconds,
		}
		Net.Event("Jumpscare"):FireClient(target.player, "MonsterFace", payload)
		AudioManager.Play3D("MonsterScream", root)
		damagePlayer(target, ENEMIES.Monster.Damage, root)
		-- После скримера монстр уходит в темноту: забег продолжается.
		local retreat = target.root.Position + Vector3.new(math.random(-90, 90), 0, math.random(-90, 90))
		monster:PivotTo(CFrame.new(retreat))
		monsterAlive = false
		monster:Destroy()
		monsterSpawnAt = os.clock() + math.random(ENEMIES.Monster.SpawnInterval.Min, ENEMIES.Monster.SpawnInterval.Max)
	end
end

-- ===========================================================================
-- ЦИКЛ
-- ===========================================================================
task.spawn(function()
	while true do
		local ok, err = pcall(function()
			local now = os.clock()
			for _, agent in pairs(agents) do
				updateAgent(agent, now)
			end
		end)
		if not ok then
			warn("[EnemyAI] ошибка ИИ: " .. tostring(err))
		end
		task.wait(0.35)
	end
end)

task.spawn(function()
	while true do
		task.wait(1)
		local now = os.clock()
		if not monsterAlive and now >= monsterSpawnAt then
			local hasDeployed = #deployedPlayers() > 0
			if hasDeployed then
				spawnMonster()
			end
			monsterSpawnAt = now + math.random(ENEMIES.Monster.SpawnInterval.Min, ENEMIES.Monster.SpawnInterval.Max)
		end
		if monsterAlive then
			pcall(updateMonster)
		end
	end
end)

-- Сброс состояния при новой генерации карты.
Workspace.ChildRemoved:Connect(function(child)
	if child.Name == "Map_Generated" then
		agents = {}
		monsterAlive = false
	end
end)

monsterSpawnAt = os.clock() + math.random(ENEMIES.Monster.SpawnInterval.Min, ENEMIES.Monster.SpawnInterval.Max)

warn("[EnemyAI] готов: вьетконговцы, монстр, слух и зрение")
