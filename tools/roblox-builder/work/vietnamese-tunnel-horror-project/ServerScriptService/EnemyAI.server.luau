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
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")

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

local function collectMotors(model)
	local m = {}
	for _, d in ipairs(model:GetDescendants()) do
		if d:IsA("Motor6D") then m[d.Name] = d end
	end
	return m
end

local function burstFX(position, color, count, size)
	local part = Instance.new("Part")
	part.Name = "FXBurst"
	part.Anchored = true
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	part.Transparency = 1
	part.Size = Vector3.one * 0.2
	part.Position = position
	part.Parent = workspace
	local emitter = Instance.new("ParticleEmitter")
	emitter.Color = ColorSequence.new(color)
	emitter.Size = NumberSequence.new(size or 0.8, (size or 0.8) * 3)
	emitter.Transparency = NumberSequence.new(0.5, 1)
	emitter.Lifetime = NumberRange.new(0.5, 1.1)
	emitter.Speed = NumberRange.new(1, 4)
	emitter.SpreadAngle = Vector2.new(180, 180)
	emitter.LightInfluence = 0
	emitter.Parent = part
	emitter:Emit(count or 10)
	task.delay(2, function() if part.Parent then part:Destroy() end end)
end

local function muzzleFX(position)
	burstFX(position, Color3.fromRGB(225, 185, 115), 3, 0.3)
	local part = Instance.new("Part")
	part.Name = "MuzzleFlash"
	part.Anchored = true
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	part.Transparency = 1
	part.Size = Vector3.one * 0.2
	part.Position = position
	part.Parent = workspace
	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(255, 185, 95)
	light.Range = 16
	light.Brightness = 4
	light.Parent = part
	task.delay(0.08, function() if part.Parent then part:Destroy() end end)
end

local function tracerFX(fromPos, toPos)
	local delta = toPos - fromPos
	local len = delta.Magnitude
	if len < 2 then return end
	local part = Instance.new("Part")
	part.Name = "Tracer"
	part.Anchored = true
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	part.CastShadow = false
	part.Material = Enum.Material.Neon
	part.Color = Color3.fromRGB(255, 190, 100)
	part.Transparency = 0.3
	part.Size = Vector3.new(0.09, 0.09, len)
	part.CFrame = CFrame.lookAt((fromPos + toPos) / 2, toPos)
	part.Parent = workspace
	TweenService:Create(part, TweenInfo.new(0.09), {Transparency = 1}):Play()
	task.delay(0.11, function() if part.Parent then part:Destroy() end end)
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
	local peripheral = false
	local periphPos, periphDist = nil, math.huge
	local flashPos, flashDist = nil, math.huge
	local fwd = e.root.CFrame.LookVector
	local fwdFlat = Vector3.new(fwd.X, 0, fwd.Z)
	if fwdFlat.Magnitude > 0.01 then fwdFlat = fwdFlat.Unit end
	for _, p in ipairs(Players:GetPlayers()) do
		if p:GetAttribute("Deployed") then
			local _, root, ch = aliveChar(p)
			if root then
				local dist = (root.Position - e.root.Position).Magnitude
				local sight = e.cfg.Sight
				if e.kind ~= "Monster" then
					if ch:GetAttribute("Crawling") == true then sight *= 0.55 end
					if p:GetAttribute("FlashOn") then sight *= 1.35 end
					if root.AssemblyLinearVelocity.Magnitude > 16 then sight *= 1.25 end
				end
				local flashOn = p:GetAttribute("FlashOn") == true
				if dist < sight or (flashOn and dist < 55) then
					local los = e.kind == "Monster" or hasLOS(e, p, root, ch)
					if los and flashOn and dist < flashDist then
						flashPos, flashDist = root.Position, dist -- свет выдаёт позицию, даже без взгляда в упор
					end
					if los and dist < sight then
						local seen = true
						if e.kind ~= "Monster" and dist >= 7 then
							local toT = root.Position - e.root.Position
							toT = Vector3.new(toT.X, 0, toT.Z)
							local dot = toT.Magnitude > 0.1 and fwdFlat:Dot(toT.Unit) or 1
							if dot > 0.42 then
								seen = true -- в конусе ~130 градусов
							elseif dot > -0.1 then
								peripheral = true
								if dist < periphDist then periphPos, periphDist = root.Position, dist end
								seen = false -- краем глаза: только подозрение (точку запомним)
							else
								seen = false -- за спиной не видит
							end
						end
						if seen and dist < bestDist then best, bestDist = p, dist end
					end
				end
			end
		end
	end
	-- подозрение: видно = 100, свет = 60 (расследовать), краем глаза копит, без стимулов тает
	if best then
		e.suspicion = 100
	elseif flashPos then
		e.suspicion = math.max(e.suspicion or 0, 60)
		e.lastKnown = flashPos
		e.lookPos = flashPos
		e.lightSeenAt = os.clock()
	elseif peripheral then
		e.suspicion = math.min(100, (e.suspicion or 0) + 9)
		if periphPos then
			e.lastKnown = periphPos
			e.lookPos = periphPos
		end
	else
		e.suspicion = math.max(0, (e.suspicion or 0) - 0.6)
	end
	return best, bestDist
end

---------------------------------------------------------------- ОЦЕНКА ПАТРОНОВ ИГРОКА ПО ЗВУКУ
-- Вьетнамцы слушают выстрелы: каждый услышанный выстрел минус один патрон в их оценке,
-- сухой щелчок = «пусто» (с ошибкой: могут недооценить на 1-2 или не услышать выстрел в шуму).
-- Подбор патронов враги не видят: оценка занижает запас — и они лезут в атаку не вовремя.
local function ammoRecord(e, player)
	e.ammoEst = e.ammoEst or {}
	local rec = e.ammoEst[player]
	if not rec then
		rec = {n = math.clamp(7 + rng:NextInteger(-2, 2), 0, 10)} -- стартовая оценка тоже с ошибкой
		e.ammoEst[player] = rec
	end
	return rec
end

local function enemyAmmoEstimate(e, player)
	if e.isMonster or not player then return 7 end
	return math.clamp(ammoRecord(e, player).n + rng:NextInteger(-1, 1), 0, 99)
end

local function hearShots(player, dry)
	local _, root = aliveChar(player)
	if not root then return end
	for _, e in ipairs(enemies) do
		if not e.dead and not e.isMonster and e.model.Parent then
			local dist = (e.root.Position - root.Position).Magnitude
			if dry then
				if dist < 32 and rng:NextNumber() < 0.8 then
					local rec = ammoRecord(e, player)
					rec.n = rng:NextNumber() < 0.2 and rng:NextInteger(1, 2) or 0 -- иногда «показалось, что ещё 1-2 осталось»
				end
			else
				local chance = dist < 35 and 1 or (dist < 70 and 0.75 or 0)
				if chance > 0 and rng:NextNumber() < chance then
					local rec = ammoRecord(e, player)
					rec.n = math.max(0, rec.n - 1)
				end
			end
		end
	end
end

Remotes:WaitForChild("PistolFire").OnServerEvent:Connect(function(player)
	hearShots(player, false)
end)
local DryFireRemote = Remotes:WaitForChild("DryFire", 15)
if DryFireRemote then
	DryFireRemote.OnServerEvent:Connect(function(player)
		hearShots(player, true)
	end)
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
	e.nextPathAt = os.clock() + 18 -- путь не пересчитываем по таймеру: только от смены цели/Blocked/застревания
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
	local list = {}
	for _, p in ipairs(Players:GetPlayers()) do
		if p:GetAttribute("Deployed") then
			local _, root = aliveChar(p)
			if root then table.insert(list, p) end
		end
	end
	if #list == 0 then return nil end
	return list[rng:NextInteger(1, #list)]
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
	for _, d in ipairs(clone:GetDescendants()) do
		if d:IsA("Sound") and d.Name == "Running" then d.Volume = 0 d.SoundId = "" end
	end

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
		motors = collectMotors(clone), phase = 0, stepPos = pos, stepAcc = 0, animSeed = rng:NextNumber(0, 20), flankSide = rng:NextInteger(0, 1) * 2 - 1, suspicion = 0, flankSide = rng:NextInteger(0, 1) * 2 - 1, suspicion = 0,
		lastHealth = hum.Health, swingAt = nil, shotAt = nil, aiming = false,
		muzzlePart = clone:FindFirstChild("Barrel", true),
	}
	monster.rec = rec
	monster.active = true
	table.insert(enemies, rec)

	sound("MonsterRoar", pos)
	burstFX(pos + Vector3.new(0, 3, 0), Color3.fromRGB(12, 10, 14), 26, 1.6)
	workspace:SetAttribute("FlickerUntil", workspace:GetServerTimeNow() + 2)
	for _, p in ipairs(Players:GetPlayers()) do
		if p:GetAttribute("Deployed") then shake(p, 0.35, 0.8) end
	end
	print("[EnemyAI] Монстр проснулся")
end

DeploySquad.Event:Connect(function()
	for _, e in ipairs(enemies) do
		e.ammoEst = nil -- новый забег: оценка патронов заново (и снова с ошибкой)
		e.suspicion = 0
	end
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


---------------------------------------------------------------- ЖИВАЯ ЖИЗНЬ NPC (патрули и действия на месте)
-- В покое враг не статуя: бродит между проходимыми точками у спавна, а между
-- переходами делает что-то на месте: прислушивается, осматривает оружие,
-- приседает к земле, осматривается по сторонам, переминается с ноги на ногу.
local LIFE_ACTIONS = {"lookout", "lookout", "listen", "listen", "check", "inspect", "shift", "shift"}

local function startLifePause(e, now)
	e.patrolDest = nil
	e.path = nil
	e.lifeAction = LIFE_ACTIONS[rng:NextInteger(1, #LIFE_ACTIONS)]
	e.lifeUntil = now + rng:NextNumber(3, 6.5)
end

local function pickPatrolPoint(e, rootPos)
	local base = e.spawnCF.Position
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	local ignore = {e.model}
	for _, pl in ipairs(Players:GetPlayers()) do
		if pl.Character then table.insert(ignore, pl.Character) end
	end
	params.FilterDescendantsInstances = ignore
	params.RespectCanCollide = true
	for _ = 1, 8 do
		local ang = rng:NextNumber(0, math.pi * 2)
		local dist = rng:NextNumber(4, 15)
		local cand = base + Vector3.new(math.cos(ang) * dist, 0, math.sin(ang) * dist)
		if (cand - rootPos).Magnitude >= 4 and (cand - rootPos).Magnitude <= 34 then
			local floorHit = workspace:Raycast(cand + Vector3.new(0, 25, 0), Vector3.new(0, -60, 0), params)
			if floorHit and floorHit.Normal.Y > 0.7 and math.abs(floorHit.Position.Y - base.Y) < 12 then
				-- точка не в стене: вокруг на уровне глаз должно быть свободно хотя бы в 3 из 4 сторон
				local origin = floorHit.Position + Vector3.new(0, 3, 0)
				local free = 0
				for _, dir in ipairs({Vector3.new(1, 0, 0), Vector3.new(-1, 0, 0), Vector3.new(0, 0, 1), Vector3.new(0, 0, -1)}) do
					if not workspace:Raycast(origin, dir * 2.4, params) then free += 1 end
				end
				if free >= 3 then
					return floorHit.Position + Vector3.new(0, 3, 0)
				end
			end
		end
	end
	return nil
end
local function tickEnemy(e)
	if e.dead or not e.model.Parent then return end
	local now = os.clock()
	local rootPos = e.root.Position

	if e.lastHealthTick ~= nil and e.humanoid.Health < e.lastHealthTick and not e.isMonster then
		-- больно: нырнуть в укрытие сбоку от линии огня, не стреляя секунду
		e.coverUntil = now + 1.1
		local away = e.lookPos and (rootPos - e.lookPos) or Vector3.new(1, 0, 0)
		away = Vector3.new(away.X, 0, away.Z)
		if away.Magnitude < 0.1 then away = Vector3.new(1, 0, 0) end
		local perp = Vector3.new(-away.Z, 0, away.X) * (rng:NextInteger(0, 1) * 2 - 1)
		e.coverDest = rootPos + away.Unit * 4 + perp * 8
		e.path = nil
		e.nextPathAt = 0
	end
	e.lastHealthTick = e.humanoid.Health

	local target, dist
	if e.nextSenseAt and now < e.nextSenseAt then
		target, dist = e.sensedTarget, e.sensedDist -- зрение обновляем не чаще 0.3с: рейкасты дорогие
	else
		target, dist = sense(e)
		e.sensedTarget, e.sensedDist = target, dist
		e.nextSenseAt = now + 0.3
	end
	if target then
		local _, troot = aliveChar(target)
		if troot then
			if e.target ~= target and now - e.lastAlertAt > 4 then
				e.lastAlertAt = now
				e.alertAt = now -- поза тревоги: резкий поворот/поднятая рука
				if not e.isMonster then sound("VietcongAlert", rootPos) end
			end
			e.target = target
			e.lastSeen = now
			e.lastKnown = troot.Position
			e.lookPos = troot.Position
		end
	end

	-- цель для движения: ведёт только то, что видно СЕЙЧАС (без телепатии по старой цели),
	-- с заходом сбоку; потеряв цель — расследование и поиск вокруг последней точки
	if not target and e.target and e.lastSeen and now - e.lastSeen > 2 then
		e.target = nil
		if e.lastKnown and not e.searchAnchor then
			e.searchAnchor = e.lastKnown
			e.searchLeft = 3
		end
	end
	local dest = nil
	if target then
		local _, troot = aliveChar(target)
		if troot then
			local est = enemyAmmoEstimate(e, target)
			e.aggrBoost = est <= 2 and 1.25 or 1 -- слышали пустой магазин: бегут смелее
			if e.isMonster or dist < 9 then
				dest = troot.Position
			else
				local toT = troot.Position - rootPos
				local flat = Vector3.new(toT.X, 0, toT.Z)
				if flat.Magnitude > 0.1 then
					local f = flat.Unit
					local perp = Vector3.new(-f.Z, 0, f.X) * (e.flankSide or 1)
					dest = troot.Position + perp * 7 - f * 3 -- заход сбоку снижает шанс встречного огня
				else
					dest = troot.Position
				end
			end
		end
	end
	if not dest and e.lastKnown and ((e.suspicion or 0) >= 25 or e.searchAnchor or (e.lastSeen and now - e.lastSeen < 2)) then
		dest = e.lastKnown
		e.lookPos = e.lastKnown
	end
	if not e.isMonster then
		local spd = e.cfg.Speed * (e.aggrBoost or 1)
		if not target and (e.suspicion or 0) < 25 and not e.searchAnchor then
			spd *= 0.6 -- мирный патруль: шаг, а не бег
		end
		e.humanoid.WalkSpeed = spd
	end

	-- Монстр без живых целей растворяется
	if e.isMonster and not dest then
		vanishMonster()
		return
	end

	-- живая жизнь в покое: патруль между точками + паузы с действиями
	if not dest and not e.isMonster then
		if (e.suspicion or 0) >= 25 or e.searchAnchor then
			e.lifeAction = nil -- встревожен: никаких «мирных» поз, только настороженность
			return
		end
		if e.lifeUntil and now < e.lifeUntil then
			e.humanoid:MoveTo(rootPos) -- пауза с действием: стоим на месте
			return
		end
		e.lifeAction = nil
		if e.patrolDest and e.patrolSince and now - e.patrolSince > 14 then
			e.patrolDest = nil -- точка патруля не далась за 14 секунд: отпустим
			e.path = nil
		end
		if e.patrolDest then
			dest = e.patrolDest
		elseif rng:NextNumber() < 0.35 then
			startLifePause(e, now) -- иногда просто поделать что-то на месте, не уходя далеко
			return
		else
			local pt = pickPatrolPoint(e, rootPos)
			if pt then
				e.patrolDest = pt
				e.patrolSince = now
				e.nextPathAt = 0
				dest = pt
			else
				startLifePause(e, now)
				return
			end
		end
	end

	if e.coverUntil and now < e.coverUntil and e.coverDest then dest = e.coverDest end
	if e.strafeUntil and now < e.strafeUntil and e.strafeDest then dest = e.strafeDest end

	local visible = target ~= nil and e.target == target
	local _, targetRoot = target and aliveChar(target)

	-- атаки
	e.aiming = false
	if target and targetRoot and now >= (e.coverUntil or 0) then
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
				e.swingAt = now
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
				e.swingAt = now
				sound("ScoutSwing", rootPos)
				shake(target, 0.35, 0.3)
			end
		else
			-- Guard / Sapper: дистанция, очереди, страфы; темп и смелость зависят от оценки патронов цели
			local est = enemyAmmoEstimate(e, target)
			local minRange = e.cfg.MinRange * (est <= 2 and 0.55 or (est >= 5 and 1.15 or 1))
			local shotCd = e.cfg.ShotCd * (est <= 2 and 0.7 or (est >= 5 and 1.25 or 1))
			if visible and d >= minRange and d <= e.cfg.MaxRange then
				e.aiming = true
				local look = Vector3.new(targetRoot.Position.X, rootPos.Y, targetRoot.Position.Z)
				e.root.CFrame = CFrame.lookAt(rootPos, look)
				if not (e.strafeUntil and now < e.strafeUntil) then e.humanoid:MoveTo(rootPos) end
				if now >= (e.strafeAt or 0) then
					-- перебежка вбок между очередями: целься — не стой столбом
					e.strafeAt = now + rng:NextInteger(3, 5)
					local toT = targetRoot.Position - rootPos
					toT = Vector3.new(toT.X, 0, toT.Z)
					if toT.Magnitude > 0.1 then
						local f = toT.Unit
						local perp = Vector3.new(-f.Z, 0, f.X) * (rng:NextInteger(0, 1) * 2 - 1)
						e.strafeDest = rootPos + perp * 9 + f * 2
						e.strafeUntil = now + 1.1
						e.path = nil
						e.nextPathAt = 0
					end
				end
				if now >= e.attackNextAt then
					e.attackNextAt = now + shotCd
					e.reloadAt = now + e.cfg.Burst * 0.14 + 0.55 -- после очереди ствол уводится вниз
					e.reloadDur = 0.85
					local shooter = e
					task.spawn(function()
						for _ = 1, shooter.cfg.Burst do
							if shooter.dead or not shooter.model.Parent then return end
							local humT, rootT, charT = aliveChar(target)
							if not humT then return end
							sound("VietcongShot", shooter.root.Position)
							shooter.shotAt = os.clock()
							local fromPos = shooter.muzzlePart and shooter.muzzlePart.WorldPosition or (shooter.root.Position + Vector3.new(0, 3, 0))
							muzzleFX(fromPos)
							tracerFX(fromPos, rootT.Position + Vector3.new(0, 2, 0))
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
				if not (e.strafeUntil and now < e.strafeUntil) then return end
			elseif d < e.cfg.MeleeRange and now >= e.attackNextAt then
				e.attackNextAt = now + 1.2
				damagePlayer(target, 10)
				shake(target, 0.3, 0.3)
			end
		end
	end

	-- движение к цели/последней известной точке
	if not e.path or not e.pathDest or (e.pathDest - dest).Magnitude > 10 or now >= e.nextPathAt then
		computePath(e, dest)
	end
	if not followPath(e, now) then
		if (rootPos - dest).Magnitude >= 4 and not e.path then
			e.humanoid:MoveTo(dest) -- навмеш не дал пути: идём напрямую (коридоры прямые), лишь бы не стоять столбом
		end
		if (rootPos - dest).Magnitude < 4 then
			if e.patrolDest and dest == e.patrolDest then
				startLifePause(e, now) -- дошёл: теперь что-то поделает на месте
			end
			if e.searchAnchor and e.searchLeft and e.searchLeft > 0 then
				-- точку осмотрели: пошарим вокруг ещё пару раз, потом отпустим
				e.searchLeft -= 1
				e.lastKnown = e.searchAnchor + Vector3.new(rng:NextInteger(-14, 14), 0, rng:NextInteger(-14, 14))
				e.lookPos = e.lastKnown
				if e.searchLeft <= 0 then e.searchAnchor = nil end
			else
				e.lastKnown = nil
				e.searchAnchor = nil
				e.searchLeft = nil
				e.suspicion = 0
			end
			e.path = nil
			e.nextPathAt = 0
			if e.isMonster and not e.lastKnown then e.target = nil end
		end
	end

	-- шаги слышно всем: монстр топает тяжело, остальные — по грязи
	if e.stepPos then
		local moved = (rootPos - e.stepPos).Magnitude
		e.stepPos = rootPos
		if moved > 0.5 then
			e.stepAcc = (e.stepAcc or 0) + moved
			if e.stepAcc >= (e.isMonster and 6 or 4.2) then
				e.stepAcc = 0
				sound(e.isMonster and "MonsterStep" or "StepMud", rootPos)
			end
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
	for _, d in ipairs(model:GetDescendants()) do
		if d:IsA("Sound") and d.Name == "Running" then d.Volume = 0 d.SoundId = "" end
	end

	local rec = {
		model = model, humanoid = hum, root = root,
		head = model:FindFirstChild("Head"),
		kind = kind, cfg = cfg, isMonster = false, dead = false,
		target = nil, lastKnown = nil, path = nil, waypoints = nil, wpIndex = 2,
		attackNextAt = 0, lastAlertAt = 0, nextPathAt = 0,
		spawnCF = model:GetPivot(), wanderAt = 0,
		lifeAction = nil, lifeUntil = 0, lifeShown = nil, lifeAmt = 0, patrolDest = nil, patrolSince = 0,
		motors = collectMotors(model), phase = 0, stepPos = root.Position, stepAcc = 0, animSeed = rng:NextNumber(0, 20),
		lastHealth = hum.Health, swingAt = nil, shotAt = nil, aiming = false,
		muzzlePart = model:FindFirstChild("Barrel", true),
	}
	table.insert(enemies, rec)

	hum.Died:Connect(function()
		if rec.dead then return end
		rec.dead = true
		rec.deathAt = os.clock()
		rec.deathSpin = rng:NextNumber(-1, 1)
		sound("VietcongDeath", root.Position)
		burstFX(root.Position + Vector3.new(0, 2, 0), Color3.fromRGB(120, 25, 20), 16, 0.7)
		-- трофей: с убитого врага часто выпадают патроны
		if rng:NextNumber() < 0.45 then
			local items = ServerStorage:FindFirstChild("Items")
			local ammo = items and items:FindFirstChild("AmmoBox")
			local runtime = workspace:FindFirstChild("Map_Runtime")
			if ammo and runtime then
				local drop = ammo:Clone()
				drop:PivotTo(CFrame.new(root.Position + Vector3.new(0, 1.5, 0)))
				drop.Parent = runtime
			end
		end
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

-- Map_Runtime рождается только при старте отряда — минутами позже загрузки скрипта.
-- Ждать без таймаута (прежние 30 секунд истекали до старта, и враги навсегда оставались
-- неактивированными статуями) + пересканирование каждые 4 секунды для надёжности.
task.spawn(function()
	local runtime = workspace:WaitForChild("Map_Runtime")
	watchFolder(runtime)
	while true do
		task.wait(12)
		if runtime.Parent then
			for _, d in ipairs(runtime:GetDescendants()) do
				if d:IsA("Model") then activate(d) end
			end
		end
	end
end)
watchFolder(workspace:FindFirstChild("Map_TestTunnel"))

-- слух: шум выстрелов/вентилей/гранат идёт через Bindable NoiseEvent (position, radius, kind?)
NoiseEvent.Event:Connect(function(position, radius, kind)
	if typeof(position) ~= "Vector3" then return end
	local r = tonumber(radius) or 60
	for _, e in ipairs(enemies) do
		if not e.dead and e.model.Parent and (e.root.Position - position).Magnitude < r then
			e.lastKnown = position
			e.lookPos = position
			e.target = nil
			e.suspicion = math.max(e.suspicion or 0, 50)
			if not e.searchAnchor then
				e.searchAnchor = position
				e.searchLeft = 2
			end
			e.nextPathAt = 0
		end
	end
	if kind == "Big" and not monster.active and monster.wakeAt then
		monster.wakeAt = math.min(monster.wakeAt, os.clock() + 6)
	end
end)

---------------------------------------------------------------- ПРОЦЕДУРНАЯ АНИМАЦИЯ ВРАГОВ
-- У ригов из билдера нет Animate-скрипта: позы задаём прямо в Motor6D.Transform
-- (значение реплицируется клиентам). Состояния: покой (дыхание/осмотр), ходьба/бег,
-- присед у стрелков, крадущийся подход скаута, тревога, перезарядка, вздрагивание
-- и шатание от урона, рывок при ударе, плавание, падение при смерти.
local function poseJoint(motor, rotation)
	if not motor then return end
	motor.Transform = motor.C0:Inverse() * rotation * motor.C0
end

local function animateEnemy(e, dt, now)
			local m = e.motors
			local hum = e.humanoid
			local seed = e.animSeed or 0
			if e.dead then
				-- падение: корпус заваливается за ~0.8 сек, конечности вразвал, голова набок
				local t = e.deathAt and math.clamp((now - e.deathAt) / 0.8, 0, 1) or 1
				local ease = 1 - (1 - t) * (1 - t)
				local spin = e.deathSpin or 0.4
				poseJoint(m.RootJoint, CFrame.Angles(1.35 * ease, spin * ease * 0.7, 0.25 * ease) * CFrame.new(0, -0.2 * ease, 0))
				poseJoint(m["Right Hip"], CFrame.Angles(0.5 * ease, 0.3 * ease, -0.2 * ease))
				poseJoint(m["Left Hip"], CFrame.Angles(-0.35 * ease, -0.25 * ease, 0.3 * ease))
				poseJoint(m["Right Shoulder"], CFrame.Angles(0.9 + 0.5 * ease, 0, 0.7 + 0.5 * ease))
				poseJoint(m["Left Shoulder"], CFrame.Angles(0.4 + 0.3 * ease, 0, -(0.8 + 0.4 * ease)))
				poseJoint(m.Neck, CFrame.Angles(0.5 * ease, spin * ease, 0.3 * ease))
				return
			end
			if e.lastHealth ~= nil and hum.Health < e.lastHealth then
				e.flinchAt = now
				if e.lastHealth - hum.Health >= 18 then e.staggerAt = now end -- сильный урон: шатание
			end
			e.lastHealth = hum.Health
			local vel = e.root.AssemblyLinearVelocity
			local speed = Vector3.new(vel.X, 0, vel.Z).Magnitude
			local moving = speed > 0.8 or hum.MoveDirection.Magnitude > 0.2
			if moving then e.phase = (e.phase or 0) + dt * speed * (e.isMonster and 1.05 or 1.45) end
			local ph = e.phase or 0
			local moveTarget = moving and 1 or 0
			e.moveAmt = (e.moveAmt or 0) + (moveTarget - (e.moveAmt or 0)) * math.min(1, dt * 7)
			local moveAmt, idleAmt = e.moveAmt, 1 - e.moveAmt
			local speedNorm = math.clamp(speed / (e.cfg.Speed or 10), 0, 1.6)
			local swing = moving and math.sin(ph) or 0
			local amp = 0.4 + 0.55 * math.min(speedNorm, 1.3) -- амплитуда растёт от шага к бегу
			local bob = moving and math.abs(math.sin(ph)) * (e.isMonster and 0.2 or 0.1) or 0
			local breathe = math.sin(now * 1.7 + seed) * 0.025 * idleAmt
			local flinch = e.flinchAt and math.max(0, 1 - (now - e.flinchAt) / 0.3) or 0
			local stagger = e.staggerAt and math.max(0, 1 - (now - e.staggerAt) / 0.7) or 0
			local alert = e.alertAt and math.max(0, 1 - (now - e.alertAt) / 0.6) or 0
			local strike = 0
			if e.swingAt then
				local t = (now - e.swingAt) / 0.38
				if t >= 0 and t <= 1 then strike = math.sin(t * math.pi) end
			end
			local recoil = e.shotAt and math.max(0, 1 - (now - e.shotAt) / 0.18) or 0
			local reloadAmt = 0
			if e.reloadAt then
				local rt = (now - e.reloadAt) / (e.reloadDur or 0.85)
				if rt >= 0 and rt <= 1 then reloadAmt = math.sin(rt * math.pi) end
			end
			-- прицел/присед/крадущийся подход
			local aim = e.aiming and 1 or 0
			e.aimAmt = (e.aimAmt or 0) + (aim - (e.aimAmt or 0)) * math.min(1, dt * 8)
			local a = e.aimAmt or 0
			local lookDist = e.lookPos and (e.lookPos - e.root.Position).Magnitude or 999
			local sneakTarget = (e.kind == "Scout" and e.target and lookDist < 14 and lookDist > 4 and not e.aiming) and 1 or 0
			e.sneakAmt = (e.sneakAmt or 0) + (sneakTarget - (e.sneakAmt or 0)) * math.min(1, dt * 5)
			local sneak = e.sneakAmt or 0
			local crouch = a * (1 - moveAmt) -- стрелок встал и целится: присед
			-- живая пауза: мирное действие на месте (без цели, в покое и без тревоги)
			local lifeActive = e.lifeAction ~= nil and not e.target and not moving
				and (e.suspicion or 0) < 25 and not e.searchAnchor
			if lifeActive then e.lifeShown = e.lifeAction end
			e.lifeAmt = (e.lifeAmt or 0) + ((lifeActive and 1 or 0) - (e.lifeAmt or 0)) * math.min(1, dt * 3.5)
			local la = e.lifeAmt or 0
			local shown = e.lifeShown
			local lListen = shown == "listen" and la or 0
			local lInspect = shown == "inspect" and la or 0
			local lCheck = shown == "check" and la or 0
			local lLook = shown == "lookout" and la or 0
			local lShift = shown == "shift" and la or 0
			local swimming = hum:GetState() == Enum.HumanoidStateType.Swimming
			local freefall = hum:GetState() == Enum.HumanoidStateType.Freefall
			-- корпус
			local alertYaw = alert * 0.3 * ((e.headYaw or 0) >= 0 and 1 or -1)
			local basePitch = (e.isMonster and 0.38 or 0.07) + sneak * 0.38 + crouch * 0.22 + strike * 0.45
				+ lListen * 0.3 + lInspect * 0.35 + lCheck * 0.12
				- flinch * 0.25 - stagger * 0.5 + breathe
			local rootOffset = CFrame.new(0, bob - crouch * 0.38 - sneak * 0.22 - lListen * 0.34 - lInspect * 0.5, -strike * 0.7)
			poseJoint(m.RootJoint, CFrame.Angles(basePitch, alertYaw, math.sin(ph) * 0.03 * moveAmt + stagger * 0.35 + lShift * math.sin(now * 0.9 + seed) * 0.07) * rootOffset)
			local idleSway = math.sin(now * 0.8 + seed) * 0.03 * idleAmt * (1 + lShift * 1.8) -- переминается с ноги на ногу
			poseJoint(m["Right Hip"], CFrame.Angles(swing * 0.72 * amp + sneak * 0.3 + crouch * 0.35 + lListen * 0.5 + lInspect * 0.95 + idleSway, 0, 0.04))
			poseJoint(m["Left Hip"], CFrame.Angles(-swing * 0.72 * amp - sneak * 0.15 - crouch * 0.2 + lListen * 0.35 + lInspect * 0.75 - idleSway, 0, -0.04))
			-- голова следит за целью; без цели в покое — осматривается; у монстра нервный тик
			local yaw = 0
			if e.lookPos then
				local dir = e.lookPos - e.root.Position
				if dir.Magnitude > 1 then
					local localDir = e.root.CFrame:VectorToObjectSpace(dir)
					yaw = math.clamp(math.atan2(localDir.X, -localDir.Z), -1.1, 1.1)
				end
			end
			if not e.target and not moving then
				-- дозорный крутит головой шире и быстрее; прислушивается — почти неподвижен; чинит оружие — смотрит в него
				local sweepSpeed = 0.35 + lLook * 0.5
				local sweepAmp = math.max(0.08, 0.55 + lLook * 0.45 - lListen * 0.35 - lCheck * 0.45)
				yaw = math.sin(now * sweepSpeed + seed) * sweepAmp
			end
			local headRate = alert > 0 and 18 or 6
			e.headYaw = (e.headYaw or 0) + (yaw - (e.headYaw or 0)) * math.min(1, dt * headRate)
			local twitch = 0
			if e.isMonster then
				twitch = math.sin(now * 9 + seed) * 0.05 + math.sin(now * 2.3 + seed) * 0.08
				local burst = math.max(0, math.sin(now * 1.4 + seed)) -- редкие судорожные подёргивания
				twitch += burst ^ 6 * math.sin(now * 27) * 0.18
			end
			poseJoint(m.Neck, CFrame.Angles((e.isMonster and -0.25 or 0) + flinch * 0.2 - stagger * 0.25 + reloadAmt * 0.35 + crouch * 0.1 + lCheck * 0.42 + lInspect * 0.28 + lListen * 0.15, e.headYaw or 0, twitch + lListen * 0.3))
			-- руки по типу врага
			if swimming then
				local paddle = math.sin(now * 6 + seed)
				poseJoint(m["Right Shoulder"], CFrame.Angles(1.2 + paddle * 0.5, 0, 0.4))
				poseJoint(m["Left Shoulder"], CFrame.Angles(1.2 - paddle * 0.5, 0, -0.4))
				poseJoint(m["Right Hip"], CFrame.Angles(paddle * 0.4, 0, 0.05))
				poseJoint(m["Left Hip"], CFrame.Angles(-paddle * 0.4, 0, -0.05))
			elseif e.isMonster then
				poseJoint(m["Right Shoulder"], CFrame.Angles(0.5 + swing * 0.55 * amp - strike * 1.5 - flinch * 0.5 - stagger * 0.6 + breathe * 2 + alert * 0.4, 0, 0.22 + twitch))
				poseJoint(m["Left Shoulder"], CFrame.Angles(0.5 - swing * 0.55 * amp + breathe * 2, 0, -0.22 - twitch))
			elseif e.kind == "Scout" then
				local tap = math.sin(now * (2.1 + lCheck * 3.2) + seed) * (0.07 + lCheck * 0.05) * idleAmt -- мачете постукивает в покое; чинит — быстрее
				poseJoint(m["Right Shoulder"], CFrame.Angles(math.rad(65) + lCheck * math.rad(15) - strike * math.rad(75) - flinch * 0.5 - stagger * 0.6 - sneak * math.rad(22) + tap + alert * math.rad(18) + (freefall and 0.4 or 0), 0, 0.25 + strike * 0.15 + sneak * 0.2))
				poseJoint(m["Left Shoulder"], CFrame.Angles(-swing * 0.65 * amp - sneak * 0.3 - breathe * 1.5, 0, -0.12))
			else
				poseJoint(m["Right Shoulder"], CFrame.Angles(math.rad(35 + 52 * a + lCheck * 40) - recoil * 0.18 - flinch * 0.4 - stagger * 0.5 - reloadAmt * math.rad(38) + breathe * 1.5 + alert * math.rad(18), 0, 0.18 - 0.1 * a + reloadAmt * 0.12))
				poseJoint(m["Left Shoulder"], CFrame.Angles(math.rad(30 + 55 * a + lCheck * 34) - swing * 0.6 * (1 - a) * amp - reloadAmt * math.rad(42) - flinch * 0.3, 0, -0.15 + 0.08 * a))
			end
end

task.spawn(function()
	while true do
		local dt = RunService.Heartbeat:Wait()
		local now = os.clock()
		for _, e in ipairs(enemies) do
			local ok = pcall(animateEnemy, e, dt, now)
			if not ok and not e.warnedAnimate then
				e.warnedAnimate = true
				warn("[EnemyAI] Ошибка анимации врага " .. tostring(e.kind))
			end
		end
	end
end)

-- главный цикл врагов
task.spawn(function()
	while true do
		task.wait(0.2)
		-- чистка мёртвых из списка
		local alive = {}
		for _, e in ipairs(enemies) do
			if e.model.Parent then table.insert(alive, e) end -- мёртвые остаются до Destroy: им нужна поза падения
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


---------------------------------------------------------------- ГЛАЗА ИЗ СТЕН (засады)
-- Паре светящихся глаз на стене: если игрок посмотрит прямо на них (конус взгляда + прямая
-- видимость) или выстрелит по глазам — они гаснут. Не заметил за ~13-19 сек — глаза расширяются,
-- стена трескается и из пролома выходят два охотника (скаут + страж) с целью именно на этого игрока.
local ShootableHit = Bindables:WaitForChild("ShootableHit", 10)
local eyeEvents = {} -- [player] = rec
local eyeNextTry = {} -- [player] = os.clock()

local function destroyEyes(rec)
	if rec.model.Parent then rec.model:Destroy() end
end

local function eyeSeenBy(rec)
	local _, root = aliveChar(rec.player)
	if not root then return true end
	local toEyes = rec.pos - root.Position
	local dist = toEyes.Magnitude
	if dist > 22 then return false end
	local flat = Vector3.new(toEyes.X, 0, toEyes.Z)
	if flat.Magnitude < 0.1 then return true end
	local fwd = root.CFrame.LookVector
	local fwdFlat = Vector3.new(fwd.X, 0, fwd.Z)
	if fwdFlat.Magnitude < 0.1 or fwdFlat:Dot(flat.Unit) < 0.86 then return false end
	local from = root.Position + Vector3.new(0, 3, 0)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	local ignore = {rec.model}
	for _, pl in ipairs(Players:GetPlayers()) do
		if pl.Character then table.insert(ignore, pl.Character) end
	end
	params.FilterDescendantsInstances = ignore
	params.RespectCanCollide = true
	return workspace:Raycast(from, rec.pos - from, params) == nil
end

local function spawnWallEyes(player, root)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	local ignore = {}
	for _, pl in ipairs(Players:GetPlayers()) do
		if pl.Character then table.insert(ignore, pl.Character) end
	end
	params.FilterDescendantsInstances = ignore
	params.RespectCanCollide = true
	local origin = root.Position + Vector3.new(0, 3, 0)
	for _ = 1, 10 do
		local ang = rng:NextNumber(0, math.pi * 2)
		local dir = Vector3.new(math.cos(ang), 0, math.sin(ang))
		local hit = workspace:Raycast(origin, dir * 20, params)
		if hit and math.abs(hit.Normal.Y) < 0.4 then
			local dist = (hit.Position - root.Position).Magnitude
			if dist >= 6 and dist <= 20 then
				local n = Vector3.new(hit.Normal.X, 0, hit.Normal.Z)
				if n.Magnitude > 0.1 then
					n = n.Unit
					local pos = Vector3.new(hit.Position.X, root.Position.Y + 3.2, hit.Position.Z) + n * 0.14
					if workspace:Raycast(origin, pos - origin, params) == nil then
						-- собираем глаза: тёмное гнездо, два светящихся шара, трещины (скрыты до предупреждения)
						local model = Instance.new("Model")
						model.Name = "WallEyes"
						local right = Vector3.new(-n.Z, 0, n.X)
						local function eyePart(name, size, at, mat, color)
							local part = Instance.new("Part")
							part.Name = name
							part.Size = size
							part.Material = mat
							part.Color = color
							part.Anchored = true
							part.CanCollide = false
							part.CanTouch = false
							part.CastShadow = false
							part.CFrame = CFrame.lookAt(at, at + n)
							part.Parent = model
							return part
						end
						local socket = eyePart("EyeSocket", Vector3.new(1.7, 1.0, 0.1), pos - n * 0.03, Enum.Material.Slate, Color3.fromRGB(8, 6, 5))
						socket.CanCollide = true -- иначе рейкаст пистолета (RespectCanCollide) пролетит сквозь
						socket:SetAttribute("Shootable", "WallEye")
						socket:SetAttribute("WallEye", true)
						local eyes = {}
						local eyeSize = Vector3.new(0.36, 0.36, 0.14)
						for i, side in ipairs({-1, 1}) do
							local eye = eyePart(i == 1 and "WallEyeL" or "WallEyeR", eyeSize, pos + right * (side * 0.34) + n * 0.07,
								Enum.Material.Neon, Color3.fromRGB(255, 178, 78))
							local mesh = Instance.new("SpecialMesh")
							mesh.MeshType = Enum.MeshType.Sphere
							mesh.Parent = eye
							eye.CanCollide = true
							eye:SetAttribute("Shootable", "WallEye")
							eye:SetAttribute("WallEye", true)
							table.insert(eyes, eye)
						end
						local light = Instance.new("PointLight")
						light.Color = Color3.fromRGB(255, 170, 70)
						light.Range = 7
						light.Brightness = 1.6
						light.Parent = eyes[1]
						local cracks = {}
						for i = 1, 3 do
							local crack = eyePart("Crack" .. i, Vector3.new(0.09, 1.4 + i * 0.4, 0.06),
								pos + right * (i - 2) * 0.55 + Vector3.new(0, -1.1, 0) + n * 0.05,
								Enum.Material.Slate, Color3.fromRGB(4, 3, 2))
							crack.Transparency = 1
							crack.CFrame = crack.CFrame * CFrame.Angles(0, 0, (i - 2) * 0.4)
							table.insert(cracks, crack)
						end
						model.Parent = workspace
						return {
							player = player, model = model, pos = pos, normal = n,
							bornAt = os.clock(), timeout = 13 + rng:NextNumber(0, 6),
							eyes = eyes, eyeSize = eyeSize, cracks = cracks, light = light,
						}
					end
				end
			end
		end
	end
	return nil
end

local function breachEyes(rec)
	local player = rec.player
	local _, root = aliveChar(player)
	burstFX(rec.pos, Color3.fromRGB(96, 74, 52), 24, 1.3)
	sound("Trap_FalseCollapse", rec.pos)
	if player.Parent then shake(player, 0.5, 0.5) end
	-- пролом в стене: тёмный провал и падающие обломки
	local hole = Instance.new("Part")
	hole.Name = "WallBreach"
	hole.Size = Vector3.new(3.1, 4.4, 0.12)
	hole.Material = Enum.Material.Slate
	hole.Color = Color3.fromRGB(5, 4, 3)
	hole.Transparency = 0.12
	hole.Anchored = true
	hole.CanCollide = false
	hole.CanTouch = false
	hole.CastShadow = false
	hole.CFrame = CFrame.lookAt(rec.pos + rec.normal * 0.02, rec.pos + rec.normal * 2)
	hole.Parent = workspace
	task.delay(25, function() if hole.Parent then hole:Destroy() end end)
	for _ = 1, 5 do
		local chunk = Instance.new("Part")
		chunk.Name = "DebrisChunk"
		local s = rng:NextNumber(0.4, 1.0)
		chunk.Size = Vector3.new(s, s, s)
		chunk.Material = Enum.Material.Ground
		chunk.Color = Color3.fromRGB(80, 62, 42)
		chunk.Anchored = true
		chunk.CanCollide = false
		chunk.CanTouch = false
		chunk.Position = rec.pos + Vector3.new(rng:NextNumber(-1.5, 1.5), rng:NextNumber(-1, 1), rng:NextNumber(-1.5, 1.5)) + rec.normal * 0.5
		chunk.Parent = workspace
		task.spawn(function()
			TweenService:Create(chunk, TweenInfo.new(1.1, Enum.EasingStyle.Quad, Enum.EasingDirection.In), {
				Position = chunk.Position + Vector3.new(rng:NextNumber(-2, 2), -4.5, rng:NextNumber(-2, 2)),
				Transparency = 1,
			}):Play()
			task.wait(1.3)
			if chunk.Parent then chunk:Destroy() end
		end)
	end
	-- охотники выходят из пролома по бокам и сразу знают, кого искать
	if EnemiesFolder and root then
		local runtime = workspace:FindFirstChild("Map_Runtime") or workspace
		for i, kind in ipairs({"Scout", "Guard"}) do
			local tpl = EnemiesFolder:FindFirstChild(kind == "Scout" and "NPC_Vietcong_Scout" or "NPC_Vietcong_Guard")
			if tpl then
				local clone = tpl:Clone()
				local side = Vector3.new(-rec.normal.Z, 0, rec.normal.X) * (i == 1 and -5 or 5)
				local at = rec.pos - rec.normal * 1.5 + side
				local down = workspace:Raycast(at + Vector3.new(0, 25, 0), Vector3.new(0, -60, 0))
				local y = down and down.Position.Y + 3 or root.Position.Y + 3
				clone:PivotTo(CFrame.new(Vector3.new(at.X, y, at.Z), root.Position))
				clone:SetAttribute("EnemyKind", kind)
				clone:SetAttribute("Sector", 2)
				clone.Parent = runtime
				activate(clone)
				for _, e in ipairs(enemies) do
					if e.model == clone then
						e.target = player
						e.lastSeen = os.clock()
						e.lastKnown = root.Position
						e.lookPos = root.Position
						e.suspicion = 100
					end
				end
			end
		end
	end
	destroyEyes(rec)
	eyeEvents[player] = nil
	eyeNextTry[player] = os.clock() + rng:NextInteger(40, 75)
end

if ShootableHit then
	ShootableHit.Event:Connect(function(player, hit)
		local rec = eyeEvents[player]
		if rec and hit and hit:GetAttribute("WallEye") then
			-- выстрел по глазам «антиоживляет» засаду: глаза гаснут, пролома не будет
			burstFX(rec.pos, Color3.fromRGB(255, 178, 78), 10, 0.5)
			sound("Whisper", rec.pos)
			destroyEyes(rec)
			eyeEvents[player] = nil
			eyeNextTry[player] = os.clock() + rng:NextInteger(35, 70)
		end
	end)
end

task.spawn(function()
	while true do
		task.wait(0.25)
		local now = os.clock()
		for _, player in ipairs(Players:GetPlayers()) do
			if eyeNextTry[player] == nil then
				eyeNextTry[player] = now + rng:NextInteger(12, 25)
			end
			local _, root = aliveChar(player)
			local rec = eyeEvents[player]
			if rec then
				if not root or not player:GetAttribute("Deployed") then
					destroyEyes(rec)
					eyeEvents[player] = nil
				elseif (root.Position - rec.pos).Magnitude > 26 then
					destroyEyes(rec) -- ушёл далеко: глаза остались в стене
					eyeEvents[player] = nil
					eyeNextTry[player] = now + rng:NextInteger(20, 40)
				elseif eyeSeenBy(rec) then
					burstFX(rec.pos, Color3.fromRGB(255, 178, 78), 8, 0.5)
					sound("Whisper", rec.pos)
					destroyEyes(rec)
					eyeEvents[player] = nil
					eyeNextTry[player] = now + rng:NextInteger(35, 65)
				elseif now - rec.bornAt > rec.timeout then
					breachEyes(rec)
				else
					local widen = (now - rec.bornAt > rec.timeout * 0.6) and 1.35 or 1
					if widen > 1 then
						for _, crack in ipairs(rec.cracks) do crack.Transparency = 0.25 end
					end
					local blink = (now % 3.7) < 0.16 and 0.15 or 1
					for _, eye in ipairs(rec.eyes) do
						eye.Size = Vector3.new(rec.eyeSize.X * widen, rec.eyeSize.Y * widen * blink, rec.eyeSize.Z)
					end
					if rec.light then rec.light.Brightness = widen > 1 and 2.6 or 1.6 end
				end
			elseif root and player:GetAttribute("Deployed") and root.Position.Y < -8 and now >= eyeNextTry[player] then
				local newRec = spawnWallEyes(player, root)
				if newRec then
					eyeEvents[player] = newRec
				else
					eyeNextTry[player] = now + 8
				end
			end
		end
		local gone = {}
		for player in pairs(eyeEvents) do
			if not player.Parent then table.insert(gone, player) end
		end
		for _, player in ipairs(gone) do
			local rec = eyeEvents[player]
			if rec then destroyEyes(rec) end
			eyeEvents[player] = nil
			eyeNextTry[player] = nil
		end
	end
end)

print("[EnemyAI] Готов: вьетконговцы и Монстр ждут расстановки MapGenerator")
