-- ServerScriptService/EnemyAI (Script)
-- Вьетконговцы (Scout с мачете / Guard с АК / Sapper с СКС) и Монстр из ServerStorage/Enemies.
-- Активирует клонов MapGenerator в Workspace/Map_Runtime (атрибут EnemyKind или имя модели),
-- плюс тестового Guard в Map_TestTunnel. Сенсоры: зрение (LOS raycast, фонарь выдаёт, ползком хуже видно),
-- слух через Bindable NoiseEvent (выстрелы EquipmentSystem уже фаерят его). Движение — PathfindingService.
-- Монстр: просыпается через 2-4 мин после высадки или от большого шума (вентиль/граната),
-- неубиваем пулями, захват камеры через JumpscareCamAnchor.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local PathfindingService = game:GetService("PathfindingService")

local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Bindables = ServerStorage:WaitForChild("Bindables")
local PlaySoundRemote = Remotes:WaitForChild("PlaySound")
local CameraShakeRemote = Remotes:WaitForChild("CameraShake")
local JumpscareRemote = Remotes:WaitForChild("Jumpscare")
local NoiseEvent = Bindables:WaitForChild("NoiseEvent")
local DeploySquad = Bindables:WaitForChild("DeploySquad")

local rng = Random.new(1968)
local enemies = {} -- записи живых врагов
local processed = setmetatable({}, {__mode = "k"})

local CFG = {
	Scout = {Health = 60, Speed = 9.5, Sight = 26, MeleeRange = 4.5, MeleeDamage = 18, MeleeCd = 0.9},
	Guard = {Health = 100, Speed = 8.5, Sight = 44, ShotCd = 1.5, Burst = 3, Damage = 11, MinRange = 9, MaxRange = 60},
	Sapper = {Health = 120, Speed = 8, Sight = 40, ShotCd = 2.3, Burst = 1, Damage = 26, MinRange = 10, MaxRange = 65},
	Monster = {Health = 100000, Speed = 13.5, Sight = 220, MeleeRange = 4.5, MeleeDamage = 30, MeleeCd = 1.1},
}

local function sound(name, position)
	PlaySoundRemote:FireAllClients(name, position)
end
local function shake(player, intensity, duration)
	CameraShakeRemote:FireClient(player, intensity, duration)
end

local function aliveChar(player)
	local ch = player and player.Character
	if not ch then return nil, nil, nil end
	local hum = ch:FindFirstChildOfClass("Humanoid")
	local root = ch:FindFirstChild("HumanoidRootPart")
	if not hum or not root or hum.Health <= 0 then return nil, nil, nil end
	return hum, root, ch
end

local function hasLOS(e, targetPlayer, targetRoot, targetChar)
	local eHead = e.head and e.head.Position or e.root.Position
	local tHead = targetChar:FindFirstChild("Head")
	local targetPos = tHead and tHead.Position or targetRoot.Position
	if (targetPos - eHead).Magnitude < 6 then return true end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = {e.model, targetChar}
	local result = workspace:Raycast(eHead, targetPos - eHead, params)
	return result == nil
end

local function sense(e)
	local best, bestDist = nil, math.huge
	for _, p in ipairs(Players:GetPlayers()) do
		if p:GetAttribute("Deployed") then
			local _, root, ch = aliveChar(p)
			if root then
				local dist = (root.Position - e.root.Position).Magnitude
				if dist < bestDist then
					local sight = e.cfg.Sight
					if e.kind ~= "Monster" then
						if ch:GetAttribute("Crawling") == true then sight *= 0.55 end
						if p:GetAttribute("FlashOn") then sight *= 1.35 end
					end
					if dist < sight and (e.kind == "Monster" or hasLOS(e, p, root, ch)) then
						best, bestDist = p, dist
					end
				end
			end
		end
	end
	return best, bestDist
end

local function computePath(e, dest)
	local path = PathfindingService:CreatePath({
		AgentRadius = 2,
		AgentHeight = 5,
		AgentCanJump = false,
		AgentCanClimb = false,
		WaypointSpacing = 4,
	})
	local ok = pcall(function() path:ComputeAsync(e.root.Position, dest) end)
	if ok and path.Status == Enum.PathStatus.Success then
		e.path = path
		e.waypoints = path:GetWaypoints()
		e.wpIndex = 2
		path.Blocked:Connect(function() e.nextPathAt = 0 end)
	else
		e.path = nil
		e.waypoints = nil
	end
	e.pathDest = dest
	e.nextPathAt = os.clock() + 4
	e.lastPos = e.root.Position
	e.lastPosAt = os.clock()
end

local function followPath(e, now)
	if not e.path or not e.waypoints then return false end
	local wp = e.waypoints[e.wpIndex]
	if not wp then
		e.path = nil
		return false
	end
	if (e.root.Position - wp.Position).Magnitude < 3.5 then
		e.wpIndex += 1
		return followPath(e, now)
	end
	-- застрял — пересчитать путь
	if e.lastPos and (e.root.Position - e.lastPos).Magnitude < 1.2 and now - e.lastPosAt > 2.5 and now >= (e.nextPathAt or 0) - 3.5 then
		e.nextPathAt = 0
	end
	if e.lastPosAt and now - e.lastPosAt > 2.5 then
		e.lastPos = e.root.Position
		e.lastPosAt = now
	end
	e.humanoid:MoveTo(wp.Position)
	return true
end

local function nearestDeployedAlive()
	local best, bestDist = nil, math.huge
	for _, p in ipairs(Players:GetPlayers()) do
		if p:GetAttribute("Deployed") then
			local _, root = aliveChar(p)
			if root then
				local dist = root.Position.Magnitude
				if dist < bestDist then best, bestDist = p, dist end
			end
		end
	end
	return best
end

---------------------------------------------------------------- МОНСТР
local monster = {active = false, rec = nil, wakeAt = nil, warned = false, started = false}
local EnemiesFolder = ServerStorage:WaitForChild("Enemies", 10)

local function scheduleMonster(delay)
	monster.wakeAt = os.clock() + (delay or rng:NextInteger(120, 240))
	monster.warned = false
end

local function vanishMonster()
	if monster.rec then
		monster.rec.dead = true
		if monster.rec.model.Parent then monster.rec.model:Destroy() end
	end
	monster.rec = nil
	monster.active = false
	scheduleMonster(rng:NextInteger(90, 180))
end

local function wakeMonster()
	local template = EnemiesFolder and EnemiesFolder:FindFirstChild("Monster_TunnelHorror")
	local target = nearestDeployedAlive()
	if not template or not target then
		scheduleMonster(45)
		return
	end
	local _, troot = aliveChar(target)
	if not troot then
		scheduleMonster(45)
		return
	end

	local clone = template:Clone()
	local hum = clone:FindFirstChildOfClass("Humanoid")
	local root = clone:FindFirstChild("HumanoidRootPart")
	local head = clone:FindFirstChild("Head")
	if not hum or not root then
		clone:Destroy()
		scheduleMonster(60)
		return
	end
	hum.MaxHealth = CFG.Monster.Health
	hum.Health = CFG.Monster.Health
	hum.WalkSpeed = CFG.Monster.Speed
	root.Anchored = false

	-- появляется за спиной цели (ищет пол под ногами), иначе — рядом с целью
	local cand = troot.Position - troot.LookVector * 22
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = {target.Character}
	local down = workspace:Raycast(cand + Vector3.new(0, 30, 0), Vector3.new(0, -70, 0), params)
	local pos = down and (down.Position + Vector3.new(0, 3, 0)) or cand + Vector3.new(0, 3, 0)
	clone:PivotTo(CFrame.new(pos, pos + troot.LookVector))
	clone:SetAttribute("EnemyKind", "Monster")
	clone.Parent = workspace:WaitForChild("Map_Runtime", 5) or workspace

	local anchor = clone:FindFirstChild("JumpscareCamAnchor", true)
	local rec = {
		model = clone, humanoid = hum, root = root, head = head,
		kind = "Monster", cfg = CFG.Monster, anchorCF = anchor,
		isMonster = true, dead = false, attackNextAt = 0, lastAlertAt = 0,
		spawnCF = clone:GetPivot(),
	}
	monster.rec = rec
	monster.active = true
	table.insert(enemies, rec)

	sound("MonsterRoar", pos)
	for _, p in ipairs(Players:GetPlayers()) do
		if p:GetAttribute("Deployed") then shake(p, 0.35, 0.8) end
	end
	print("[EnemyAI] Монстр проснулся")
end

DeploySquad.Event:Connect(function()
	if not monster.started then
		monster.started = true
		scheduleMonster()
	end
end)

---------------------------------------------------------------- ЛОГИКА ТИКА
local function damagePlayer(player, amount)
	local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if hum and hum.Health > 0 then hum:TakeDamage(amount) end
end

local function tickEnemy(e)
	if e.dead or not e.model.Parent then return end
	local now = os.clock()
	local rootPos = e.root.Position

	local target, dist = sense(e)
	if target then
		local _, troot = aliveChar(target)
		if troot then
			if e.target ~= target and now - e.lastAlertAt > 4 then
				e.lastAlertAt = now
				if not e.isMonster then sound("VietcongAlert", rootPos) end
			end
			e.target = target
			e.lastKnown = troot.Position
		end
	end

	-- цель для движения
	local dest = nil
	if e.target then
		local _, troot = aliveChar(e.target)
		if troot then
			dest = troot.Position
		else
			e.target = nil
		end
	end
	if not dest and e.lastKnown then dest = e.lastKnown end

	-- Монстр без живых целей растворяется
	if e.isMonster and not dest then
		vanishMonster()
		return
	end

	-- idle: бродит около точки спавна
	if not dest then
		if not e.wanderAt or now >= e.wanderAt then
			e.wanderAt = now + rng:NextInteger(6, 10)
			local base = e.spawnCF.Position
			local off = Vector3.new(rng:NextInteger(-12, 12), 0, rng:NextInteger(-12, 12))
			e.lastKnown = base + off
			dest = e.lastKnown
			e.nextPathAt = 0
		else
			return
		end
	end

	local visible = target ~= nil and e.target == target
	local _, targetRoot = target and aliveChar(target)

	-- атаки
	if target and targetRoot then
		local d = (targetRoot.Position - rootPos).Magnitude
			-- приближение Монстра: фонарь начинает мигать (клиент читает FlickerUntil)
			if e.isMonster and d < 32 then
				workspace:SetAttribute("FlickerUntil", workspace:GetServerTimeNow() + 1.2)
			end
		if e.isMonster then
			if d < e.cfg.MeleeRange and now >= e.attackNextAt then
				e.attackNextAt = now + e.cfg.MeleeCd
				damagePlayer(target, e.cfg.MeleeDamage)
				-- спека: перед скримером фонарь мигает и гаснет, затем захват
				local anchorCF, blastPos = e.anchorCF or e.head, targetRoot.Position
				task.spawn(function()
					local wasOn = target:GetAttribute("FlashOn") == true
					if wasOn then
					for _ = 1, 3 do
						target:SetAttribute("FlashOn", false)
						task.wait(0.12)
						if target.Parent then target:SetAttribute("FlashOn", true) end
						task.wait(0.12)
					end
					end -- if wasOn
					if not target.Parent then return end
					target:SetAttribute("FlashOn", false)
					JumpscareRemote:FireClient(target, "MonsterCapture", anchorCF)
					sound("Jumpscare", blastPos)
					shake(target, 1.2, 0.8)
				end)
				vanishMonster()
				return
			end
		elseif e.kind == "Scout" then
			if d < e.cfg.MeleeRange and now >= e.attackNextAt then
				e.attackNextAt = now + e.cfg.MeleeCd
				damagePlayer(target, e.cfg.MeleeDamage)
				sound("Trap_BambooWhip", rootPos)
				shake(target, 0.35, 0.3)
			end
		else
			-- Guard / Sapper: дистанция и очереди
			if visible and d >= e.cfg.MinRange and d <= e.cfg.MaxRange then
				local look = Vector3.new(targetRoot.Position.X, rootPos.Y, targetRoot.Position.Z)
				e.root.CFrame = CFrame.lookAt(rootPos, look)
				e.humanoid:MoveTo(rootPos)
				if now >= e.attackNextAt then
					e.attackNextAt = now + e.cfg.ShotCd
					local shooter = e
					task.spawn(function()
						for _ = 1, shooter.cfg.Burst do
							if shooter.dead or not shooter.model.Parent then return end
							local humT, rootT, charT = aliveChar(target)
							if not humT then return end
							sound("VietcongShot", shooter.root.Position)
							local dd = (rootT.Position - shooter.root.Position).Magnitude
							local chance = math.clamp(0.95 - dd / 110, 0.2, 0.85)
							if shooter.kind == "Sapper" then chance = math.clamp(0.92 - dd / 130, 0.3, 0.9) end
							if hasLOS(shooter, target, rootT, charT) and rng:NextNumber() < chance then
								damagePlayer(target, shooter.cfg.Damage)
								shake(target, 0.3, 0.25)
							end
							task.wait(0.14)
						end
					end)
				end
				return
			elseif d < e.cfg.MeleeRange and now >= e.attackNextAt then
				e.attackNextAt = now + 1.2
				damagePlayer(target, 10)
				shake(target, 0.3, 0.3)
			end
		end
	end

	-- движение к цели/последней известной точке
	if not e.path or not e.pathDest or (e.pathDest - dest).Magnitude > 10 or now >= e.nextPathAt + 6 then
		computePath(e, dest)
	end
	if not followPath(e, now) then
		if (rootPos - dest).Magnitude < 4 then
			e.lastKnown = nil
			e.path = nil
			if e.isMonster then e.target = nil end
		end
	end
end

---------------------------------------------------------------- АКТИВАЦИЯ
local function kindFromName(name)
	if string.find(name, "Monster") then return "Monster" end
	if string.find(name, "Scout") then return "Scout" end
	if string.find(name, "Guard") then return "Guard" end
	if string.find(name, "Sapper") then return "Sapper" end
	return nil
end

local function activate(model)
	if processed[model] then return end
	local kind = model:GetAttribute("EnemyKind") or kindFromName(model.Name)
	if not kind or kind == "Monster" then return end
	local hum = model:FindFirstChildOfClass("Humanoid")
	local root = model:FindFirstChild("HumanoidRootPart")
	if not hum or not root then return end
	processed[model] = true

	local cfg = CFG[kind]
	hum.MaxHealth = cfg.Health
	hum.Health = cfg.Health
	hum.WalkSpeed = cfg.Speed
	root.Anchored = false

	local rec = {
		model = model, humanoid = hum, root = root,
		head = model:FindFirstChild("Head"),
		kind = kind, cfg = cfg, isMonster = false, dead = false,
		target = nil, lastKnown = nil, path = nil, waypoints = nil, wpIndex = 2,
		attackNextAt = 0, lastAlertAt = 0, nextPathAt = 0,
		spawnCF = model:GetPivot(), wanderAt = 0,
	}
	table.insert(enemies, rec)

	hum.Died:Connect(function()
		if rec.dead then return end
		rec.dead = true
		sound("VietcongDeath", root.Position)
		task.delay(18, function()
			if model.Parent then model:Destroy() end
		end)
	end)
end

local function watchFolder(folder)
	if not folder then return end
	for _, d in ipairs(folder:GetDescendants()) do
		if d:IsA("Model") then activate(d) end
	end
	folder.DescendantAdded:Connect(function(d)
		if d:IsA("Model") then activate(d) end
	end)
end

watchFolder(workspace:WaitForChild("Map_Runtime", 30))
watchFolder(workspace:FindFirstChild("Map_TestTunnel"))

-- слух: шум выстрелов/вентилей/гранат идёт через Bindable NoiseEvent (position, radius, kind?)
NoiseEvent.Event:Connect(function(position, radius, kind)
	if typeof(position) ~= "Vector3" then return end
	local r = tonumber(radius) or 60
	for _, e in ipairs(enemies) do
		if not e.dead and e.model.Parent and (e.root.Position - position).Magnitude < r then
			e.lastKnown = position
			e.target = nil
			e.nextPathAt = 0
		end
	end
	if kind == "Big" and not monster.active and monster.wakeAt then
		monster.wakeAt = math.min(monster.wakeAt, os.clock() + 6)
	end
end)

-- главный цикл врагов
task.spawn(function()
	while true do
		task.wait(0.2)
		-- чистка мёртвых из списка
		local alive = {}
		for _, e in ipairs(enemies) do
			if not e.dead and e.model.Parent then table.insert(alive, e) end
		end
		enemies = alive
		for _, e in ipairs(enemies) do
			local ok, err = pcall(tickEnemy, e)
			if not ok and not e.warnedOnce then
				e.warnedOnce = true
				warn("[EnemyAI] Ошибка тика " .. tostring(e.kind) .. ": " .. tostring(err))
			end
		end
	end
end)

-- цикл пробуждения Монстра
task.spawn(function()
	while true do
		task.wait(1)
		if monster.started and not monster.active and monster.wakeAt then
			local now = os.clock()
			if not monster.warned and now >= monster.wakeAt - 3 then
				monster.warned = true
				local target = nearestDeployedAlive()
				local _, troot = target and aliveChar(target)
				sound("MonsterRumble", troot and troot.Position or Vector3.new(0, 0, 0))
				for _, p in ipairs(Players:GetPlayers()) do
					if p:GetAttribute("Deployed") then shake(p, 0.2, 1.4) end
				end
			end
			if now >= monster.wakeAt then
				local ok, err = pcall(wakeMonster)
				if not ok then
					warn("[EnemyAI] wakeMonster: " .. tostring(err))
					scheduleMonster(60)
				end
			end
		end
	end
end)

print("[EnemyAI] Готов: вьетконговцы и Монстр ждут расстановки MapGenerator")
