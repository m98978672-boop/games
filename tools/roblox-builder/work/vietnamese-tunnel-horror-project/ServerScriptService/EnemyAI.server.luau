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
						if root.AssemblyLinearVelocity.Magnitude > 16 then sight *= 1.25 end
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
		motors = collectMotors(clone), phase = 0, stepPos = pos, stepAcc = 0, animSeed = rng:NextNumber(0, 20),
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
				e.alertAt = now -- поза тревоги: резкий поворот/поднятая рука
				if not e.isMonster then sound("VietcongAlert", rootPos) end
			end
			e.target = target
			e.lastKnown = troot.Position
			e.lookPos = troot.Position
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
	e.aiming = false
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
			-- Guard / Sapper: дистанция и очереди
			if visible and d >= e.cfg.MinRange and d <= e.cfg.MaxRange then
				e.aiming = true
				local look = Vector3.new(targetRoot.Position.X, rootPos.Y, targetRoot.Position.Z)
				e.root.CFrame = CFrame.lookAt(rootPos, look)
				e.humanoid:MoveTo(rootPos)
				if now >= e.attackNextAt then
					e.attackNextAt = now + e.cfg.ShotCd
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

	local rec = {
		model = model, humanoid = hum, root = root,
		head = model:FindFirstChild("Head"),
		kind = kind, cfg = cfg, isMonster = false, dead = false,
		target = nil, lastKnown = nil, path = nil, waypoints = nil, wpIndex = 2,
		attackNextAt = 0, lastAlertAt = 0, nextPathAt = 0,
		spawnCF = model:GetPivot(), wanderAt = 0,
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

---------------------------------------------------------------- ПРОЦЕДУРНАЯ АНИМАЦИЯ ВРАГОВ
-- У ригов из билдера нет Animate-скрипта: позы задаём прямо в Motor6D.Transform
-- (значение реплицируется клиентам). Состояния: покой (дыхание/осмотр), ходьба/бег,
-- присед у стрелков, крадущийся подход скаута, тревога, перезарядка, вздрагивание
-- и шатание от урона, рывок при ударе, плавание, падение при смерти.
local function poseJoint(motor, rotation)
	if not motor then return end
	motor.Transform = motor.C0:Inverse() * rotation * motor.C0
end

task.spawn(function()
	while true do
		local dt = RunService.Heartbeat:Wait()
		local now = os.clock()
		for _, e in ipairs(enemies) do
			if not e.model.Parent or not e.motors then continue end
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
				continue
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
			local swimming = hum:GetState() == Enum.HumanoidStateType.Swimming
			local freefall = hum:GetState() == Enum.HumanoidStateType.Freefall
			-- корпус
			local alertYaw = alert * 0.3 * ((e.headYaw or 0) >= 0 and 1 or -1)
			local basePitch = (e.isMonster and 0.38 or 0.07) + sneak * 0.38 + crouch * 0.22 + strike * 0.45
				- flinch * 0.25 - stagger * 0.5 + breathe
			local rootOffset = CFrame.new(0, bob - crouch * 0.38 - sneak * 0.22, -strike * 0.7)
			poseJoint(m.RootJoint, CFrame.Angles(basePitch, alertYaw, math.sin(ph) * 0.03 * moveAmt + stagger * 0.35) * rootOffset)
			local idleSway = math.sin(now * 0.8 + seed) * 0.03 * idleAmt
			poseJoint(m["Right Hip"], CFrame.Angles(swing * 0.72 * amp + sneak * 0.3 + crouch * 0.35 + idleSway, 0, 0.04))
			poseJoint(m["Left Hip"], CFrame.Angles(-swing * 0.72 * amp - sneak * 0.15 - crouch * 0.2 - idleSway, 0, -0.04))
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
				yaw = math.sin(now * 0.35 + seed) * 0.55
			end
			local headRate = alert > 0 and 18 or 6
			e.headYaw = (e.headYaw or 0) + (yaw - (e.headYaw or 0)) * math.min(1, dt * headRate)
			local twitch = 0
			if e.isMonster then
				twitch = math.sin(now * 9 + seed) * 0.05 + math.sin(now * 2.3 + seed) * 0.08
				local burst = math.max(0, math.sin(now * 1.4 + seed)) -- редкие судорожные подёргивания
				twitch += burst ^ 6 * math.sin(now * 27) * 0.18
			end
			poseJoint(m.Neck, CFrame.Angles((e.isMonster and -0.25 or 0) + flinch * 0.2 - stagger * 0.25 + reloadAmt * 0.35 + crouch * 0.1, e.headYaw or 0, twitch))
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
				local tap = math.sin(now * 2.1 + seed) * 0.07 * idleAmt -- мачете постукивает в покое
				poseJoint(m["Right Shoulder"], CFrame.Angles(math.rad(65) - strike * math.rad(75) - flinch * 0.5 - stagger * 0.6 - sneak * math.rad(22) + tap + alert * math.rad(18) + (freefall and 0.4 or 0), 0, 0.25 + strike * 0.15 + sneak * 0.2))
				poseJoint(m["Left Shoulder"], CFrame.Angles(-swing * 0.65 * amp - sneak * 0.3 - breathe * 1.5, 0, -0.12))
			else
				poseJoint(m["Right Shoulder"], CFrame.Angles(math.rad(35 + 52 * a) - recoil * 0.18 - flinch * 0.4 - stagger * 0.5 - reloadAmt * math.rad(38) + breathe * 1.5 + alert * math.rad(18), 0, 0.18 - 0.1 * a + reloadAmt * 0.12))
				poseJoint(m["Left Shoulder"], CFrame.Angles(math.rad(30 + 55 * a) - swing * 0.6 * (1 - a) * amp - reloadAmt * math.rad(42) - flinch * 0.3, 0, -0.15 + 0.08 * a))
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

print("[EnemyAI] Готов: вьетконговцы и Монстр ждут расстановки MapGenerator")
