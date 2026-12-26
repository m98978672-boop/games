-- Небопрыг: серверная логика. Клиент не выдаёт монеты и не меняет контрольные точки.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local DataStoreService = game:GetService("DataStoreService")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local shared = ReplicatedStorage:WaitForChild("Skyhop")
local Config = require(shared:WaitForChild("Config"))
local Rules = require(shared:WaitForChild("Rules"))
local World = require(shared:WaitForChild("WorldData"))
local remotes = shared:WaitForChild("Remotes")
local action = remotes:WaitForChild("Action")
local stateEvent = remotes:WaitForChild("State")
local fxEvent = remotes:WaitForChild("Fx")
local world = Workspace:WaitForChild("Skyhop")

Workspace.Gravity = Config.Gravity
Players.RespawnTime = 2

local states = {}
local starData = {}
local checkpointData = {}
local fanData = {}
local movers = {}
local rotors = {}
local windActive = false
local windEnds = 0
local windCharge = 0
local nextWind = Workspace:GetServerTimeNow() + Config.WindFirstDelay
local store = nil

if not RunService:IsStudio() or Config.AllowStudioDataStore then
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore(Config.DataStoreName)
	end)
	if ok then
		store = result
	else
		warn("[Skyhop] DataStore недоступен; игра продолжит работать без сохранения.")
	end
end

local function vector(value)
	return Vector3.new(value[1], value[2], value[3])
end

local function now()
	return Workspace:GetServerTimeNow()
end

local function getPlayerFromHit(hit)
	if not hit or not hit:IsA("BasePart") then
		return nil
	end
	local current = hit
	while current and current ~= Workspace do
		if current:IsA("Model") then
			local player = Players:GetPlayerFromCharacter(current)
			if player then
				return player
			end
		end
		current = current.Parent
	end
	return nil
end

local function getRoot(player)
	local character = player.Character
	if not character then
		return nil
	end
	return character:FindFirstChild("HumanoidRootPart")
end

local function getHumanoid(player)
	local character = player.Character
	if not character then
		return nil
	end
	return character:FindFirstChildOfClass("Humanoid")
end

local function setStats(player, profile)
	local stats = player:FindFirstChild("leaderstats")
	if not stats then
		stats = Instance.new("Folder")
		stats.Name = "leaderstats"
		stats.Parent = player
	end
	local stars = stats:FindFirstChild("Stars")
	if not stars then
		stars = Instance.new("IntValue")
		stars.Name = "Stars"
		stars.Parent = stats
	end
	local finishes = stats:FindFirstChild("Finishes")
	if not finishes then
		finishes = Instance.new("IntValue")
		finishes.Name = "Finishes"
		finishes.Parent = stats
	end
	stars.Value = profile.stars
	finishes.Value = profile.finishes
end

local function leaderboard()
	local list = {}
	for player, p in pairs(states) do
		if p.ready and player.Parent == Players then
			table.insert(list, { name = player.DisplayName ~= "" and player.DisplayName or player.Name, best = p.profile.best, finishes = p.profile.finishes, stars = p.profile.stars })
		end
	end
	table.sort(list, function(a, b)
		if (a.best > 0) ~= (b.best > 0) then
			return a.best > 0
		end
		if a.best > 0 and b.best > 0 and a.best ~= b.best then
			return a.best < b.best
		end
		if a.finishes ~= b.finishes then
			return a.finishes > b.finishes
		end
		return a.stars > b.stars
	end)
	while #list > 5 do
		table.remove(list)
	end
	return list
end

local function snapshot(player)
	local p = states[player]
	if not p then
		return
	end
	local profile = p.profile
	stateEvent:FireClient(player, {
		ready = p.ready,
		checkpoint = p.checkpoint,
		coins = profile.coins,
		stars = profile.stars,
		finishes = profile.finishes,
		best = profile.best,
		runStars = p.runStars,
		started = p.started,
		finished = p.finished,
		elapsed = p.elapsed,
		equipped = profile.equipped,
		owned = profile.owned,
		dailyClaimed = profile.daily == Rules.dailyKey(os.time()),
		windActive = windActive,
		windEnds = windEnds,
		windCharge = windCharge,
		windGoal = Config.WindGoal,
		leaderboard = leaderboard(),
	})
end

local function toast(player, text, kind)
	fxEvent:FireClient(player, "Toast", { text = text, kind = kind or "info" })
end

local function dirty(p)
	p.dirty = true
end

local function saveProfile(p)
	if not store or not p.canSave or not p.ready or not p.dirty or p.saving then
		return
	end
	p.saving = true
	p.dirty = false
	local key = "p_" .. tostring(p.userId)
	local success = false
	for attempt = 1, 3 do
		success = pcall(function()
			store:UpdateAsync(key, function()
				return Rules.sanitizeProfile(p.profile, Config.Trails)
			end)
		end)
		if success then
			break
		end
		if attempt < 3 then
			task.wait(attempt)
		end
	end
	p.saving = false
	if not success then
		p.dirty = true
		warn("[Skyhop] Не удалось сохранить профиль " .. tostring(p.userId) .. "; повторим позже.")
	elseif p.dirty then
		task.delay(2, function()
			if p.player.Parent == Players then
				saveProfile(p)
			end
		end)
	end
end

local function scheduleSave(p)
	if p.saveScheduled or not store then
		return
	end
	p.saveScheduled = true
	task.delay(3, function()
		p.saveScheduled = false
		if p.player.Parent == Players then
			saveProfile(p)
		end
	end)
end

local function loadProfile(p)
	if not store then
		p.ready = true
		return
	end
	local success = false
	local data = nil
	for attempt = 1, 3 do
		local ok, result = pcall(function()
			return store:GetAsync("p_" .. tostring(p.userId))
		end)
		if ok then
			success = true
			data = result
			break
		end
		if attempt < 3 then
			task.wait(attempt)
		end
	end
	if not success then
		warn("[Skyhop] Профиль недоступен для " .. tostring(p.userId) .. "; прогресс этой сессии не будет перезаписывать сохранение.")
		p.canSave = false
	end
	p.profile = Rules.sanitizeProfile(data, Config.Trails)
	p.ready = true
	setStats(p.player, p.profile)
	p.player:SetAttribute("SkyhopTrail", p.profile.equipped)
	snapshot(p.player)
end

local function spawnPoint(index)
	local point = checkpointData[index]
	if not point then
		return vector(World.spawn.position), vector(World.spawn.lookAt)
	end
	local position = vector(point.spawn)
	local target = position + Vector3.new(0, 0, -10)
	if index < #World.checkpoints - 1 then
		local nextPoint = checkpointData[index + 1]
		if nextPoint then
			target = vector(nextPoint.position)
		end
	end
	return position, target
end

local function teleport(player, index)
	local root = getRoot(player)
	if not root then
		return
	end
	local position, target = spawnPoint(index)
	position += Vector3.new(0, 4, 0)
	root.AssemblyLinearVelocity = Vector3.zero
	root.AssemblyAngularVelocity = Vector3.zero
	root.CFrame = CFrame.lookAt(position, Vector3.new(target.X, position.Y, target.Z))
	local p = states[player]
	if p then
		p.spawnGrace = os.clock() + 2
	end
end

local function startRun(player, resetStars)
	local p = states[player]
	if not p then
		return
	end
	p.checkpoint = 0
	p.collected = {}
	p.runStars = 0
	p.started = now()
	p.finished = false
	p.elapsed = 0
	if resetStars then
		fxEvent:FireClient(player, "ResetStars", {})
	end
	teleport(player, 0)
	snapshot(player)
end

local function activateWind()
	windActive = true
	windEnds = now() + Config.WindDuration
	windCharge = 0
	Workspace:SetAttribute("SkyhopWind", true)
	fxEvent:FireAllClients("Wind", { active = true, ends = windEnds, charge = 0 })
	for player in pairs(states) do
		snapshot(player)
	end
end

local function endWind()
	windActive = false
	windEnds = 0
	nextWind = now() + Config.WindInterval
	Workspace:SetAttribute("SkyhopWind", false)
	fxEvent:FireAllClients("Wind", { active = false, ends = 0, charge = windCharge })
	for player in pairs(states) do
		snapshot(player)
	end
end

local function collectStar(player, star)
	local p = states[player]
	if not p or not p.ready or p.finished then
		return
	end
	if not Rules.canCollect(p.collected, star.id, star.stage, p.checkpoint) then
		return
	end
	local root = getRoot(player)
	if not root or (root.Position - star.position).Magnitude > 5.4 then
		return
	end
	p.collected[star.id] = true
	p.runStars += 1
	p.profile.stars += 1
	local reward = Rules.starReward(Config.StarValue, windActive)
	p.profile.coins += reward
	setStats(player, p.profile)
	fxEvent:FireClient(player, "Star", { id = star.id, position = star.position, amount = reward, wind = windActive })
	if not windActive then
		windCharge += 1
		if windCharge >= Config.WindGoal then
			activateWind()
		end
	end
	dirty(p)
	scheduleSave(p)
	snapshot(player)
end

local function finish(player, p, checkpoint)
	p.checkpoint = checkpoint.id
	p.finished = true
	p.elapsed = math.max(0, now() - p.started)
	p.profile.finishes += 1
	local reward = Rules.finishReward(Config.FinishValue, Config.StarBonusAt, Config.StarBonusValue, p.runStars)
	p.profile.coins += reward
	local oldBest = p.profile.best
	p.profile.best = Rules.newBest(p.profile.best, p.elapsed)
	setStats(player, p.profile)
	fxEvent:FireAllClients("Finish", { playerId = player.UserId, name = player.DisplayName ~= "" and player.DisplayName or player.Name, position = vector(checkpoint.position), reward = reward, elapsed = p.elapsed, newBest = oldBest <= 0 or p.elapsed < oldBest, stars = p.runStars })
	dirty(p)
	scheduleSave(p)
	snapshot(player)
end

local function advance(player, index)
	local p = states[player]
	local checkpoint = checkpointData[index]
	if not p or not p.ready or p.finished or not checkpoint then
		return
	end
	if not Rules.canAdvance(p.checkpoint, index, #World.checkpoints - 1) then
		return
	end
	local root = getRoot(player)
	if not root or (root.Position - vector(checkpoint.position)).Magnitude > 11 then
		return
	end
	if index == #World.checkpoints - 1 then
		finish(player, p, checkpoint)
		return
	end
	p.checkpoint = index
	p.profile.coins += Config.CheckpointValue
	setStats(player, p.profile)
	fxEvent:FireAllClients("Checkpoint", { playerId = player.UserId, index = index, position = vector(checkpoint.position), name = checkpoint.name })
	dirty(p)
	scheduleSave(p)
	snapshot(player)
end

local function fanBoost(player, fan)
	local p = states[player]
	local root = getRoot(player)
	if not p or not p.ready or not root then
		return
	end
	if os.clock() - p.lastFan < 1.3 then
		return
	end
	local position = fan.position
	local horizontal = Vector3.new(root.Position.X - position.X, 0, root.Position.Z - position.Z).Magnitude
	if horizontal > 4.6 or math.abs(root.Position.Y - (position.Y + 3)) > 4.2 then
		return
	end
	p.lastFan = os.clock()
	local direction = fan.direction
	local lift = if windActive then Config.WindFanBoost else Config.NormalFanBoost
	root.AssemblyLinearVelocity = Vector3.new(direction.X * 29, lift, direction.Z * 29)
	fxEvent:FireClient(player, "Fan", { position = position })
end

local function onCharacter(player, p, character)
	local root = character:WaitForChild("HumanoidRootPart", 10)
	local humanoid = character:WaitForChild("Humanoid", 10)
	if not root or not humanoid then
		return
	end
	humanoid.WalkSpeed = Config.WalkSpeed
	humanoid.UseJumpPower = true
	humanoid.JumpPower = Config.JumpPower
	humanoid.AutoRotate = true
	p.spawnGrace = os.clock() + 2
	if p.started <= 0 then
		p.started = now()
	end
	teleport(player, p.checkpoint)
	player:SetAttribute("SkyhopTrail", p.profile.equipped)
	humanoid.Died:Connect(function()
		if states[player] then
			fxEvent:FireClient(player, "Fall", { message = "Ветер вернул тебя к контрольной точке." })
		end
	end)
	snapshot(player)
end

local function onPlayer(player)
	local p = {
		player = player, userId = player.UserId, profile = Rules.sanitizeProfile(nil, Config.Trails), ready = false, canSave = true,
		checkpoint = 0, collected = {}, runStars = 0, started = 0, finished = false, elapsed = 0,
		lastDash = -100, lastFan = -100, lastAction = {}, spawnGrace = 0, dirty = false, saving = false, saveScheduled = false,
	}
	states[player] = p
	setStats(player, p.profile)
	player.CharacterAdded:Connect(function(character)
		onCharacter(player, p, character)
	end)
	if player.Character then
		task.spawn(onCharacter, player, p, player.Character)
	end
	task.spawn(function()
		loadProfile(p)
		if player.Parent == Players then
			p.ready = true
			setStats(player, p.profile)
			player:SetAttribute("SkyhopTrail", p.profile.equipped)
			snapshot(player)
		end
	end)
end

local function onLeaving(player)
	local p = states[player]
	if not p then
		return
	end
	if p.canSave then
		saveProfile(p)
	end
	states[player] = nil
end

local function rateLimited(p, name, interval)
	local nowTime = os.clock()
	local previous = p.lastAction[name] or -100
	if nowTime - previous < interval then
		return true
	end
	p.lastAction[name] = nowTime
	return false
end

local function onAction(player, name, data)
	local p = states[player]
	if not p or type(name) ~= "string" then
		return
	end
	if name == "Sync" then
		if not rateLimited(p, name, 1) then
			snapshot(player)
		end
		return
	end
	if not p.ready then
		return
	end
	if name == "Dash" then
		if rateLimited(p, name, 0.15) then
			return
		end
		if os.clock() - p.lastDash < Config.DashCooldown then
			return
		end
		local root = getRoot(player)
		local humanoid = getHumanoid(player)
		if not root or not humanoid or humanoid.Health <= 0 then
			return
		end
		local direction = root.CFrame.LookVector
		if type(data) == "table" and typeof(data.direction) == "Vector3" then
			local candidate = data.direction
			if candidate.X == candidate.X and candidate.Z == candidate.Z and math.abs(candidate.X) < 10000 and math.abs(candidate.Z) < 10000 then
				candidate = Vector3.new(candidate.X, 0, candidate.Z)
				if candidate.Magnitude > 0.05 then
					direction = candidate.Unit
				end
			end
		end
		direction = Vector3.new(direction.X, 0, direction.Z)
		if direction.Magnitude < 0.05 then
			direction = Vector3.new(0, 0, -1)
		end
		direction = direction.Unit
		p.lastDash = os.clock()
		root.AssemblyLinearVelocity = direction * Config.DashSpeed + Vector3.new(0, math.max(root.AssemblyLinearVelocity.Y, Config.DashLift), 0)
		fxEvent:FireAllClients("Dash", { playerId = player.UserId, position = root.Position, trail = p.profile.equipped })
	elseif name == "Respawn" then
		if rateLimited(p, name, 1.5) then
			return
		end
		teleport(player, p.checkpoint)
		fxEvent:FireClient(player, "Fall", { message = "Возврат к контрольной точке. Монеты сохранены!" })
	elseif name == "Restart" then
		if rateLimited(p, name, 2) then
			return
		end
		startRun(player, true)
		toast(player, "Новый забег! Ветер уже ждёт.", "info")
	elseif name == "Cosmetic" then
		if rateLimited(p, name, 0.3) or type(data) ~= "table" or type(data.id) ~= "string" then
			return
		end
		local trail = nil
		for _, candidate in ipairs(Config.Trails) do
			if candidate.Id == data.id then
				trail = candidate
				break
			end
		end
		local success, message = Rules.purchase(p.profile, trail)
		if success then
			player:SetAttribute("SkyhopTrail", p.profile.equipped)
			dirty(p)
			scheduleSave(p)
		end
		toast(player, message, if success then "success" else "warning")
		snapshot(player)
	elseif name == "Daily" then
		if rateLimited(p, name, 1) then
			return
		end
		local day = Rules.dailyKey(os.time())
		if p.profile.daily == day then
			toast(player, "Подарок уже получен. Возвращайся завтра!", "info")
			return
		end
		p.profile.daily = day
		p.profile.coins += Config.DailyReward
		fxEvent:FireClient(player, "Daily", { amount = Config.DailyReward })
		dirty(p)
		scheduleSave(p)
		snapshot(player)
	end
end

for _, checkpoint in ipairs(World.checkpoints) do
	checkpointData[checkpoint.id] = checkpoint
	local model = world.Checkpoints:FindFirstChild("Checkpoint" .. tostring(checkpoint.id))
	if model then
		local pad = model:FindFirstChild("Pad")
		if pad then
			pad.Touched:Connect(function(hit)
				local player = getPlayerFromHit(hit)
				if player then
					advance(player, checkpoint.id)
				end
			end)
		end
	end
end

for _, star in ipairs(World.stars) do
	local model = world.Stars:FindFirstChild("Star" .. string.sub(star.id, 2))
	local entry = { id = star.id, position = vector(star.position), stage = star.stage }
	table.insert(starData, entry)
	if model then
		local trigger = model:FindFirstChild("Trigger")
		if trigger then
			trigger.Touched:Connect(function(hit)
				local player = getPlayerFromHit(hit)
				if player then
					collectStar(player, entry)
				end
			end)
		end
	end
end

for _, fan in ipairs(World.fans) do
	local model = world.Fans:FindFirstChild(fan.id)
	local entry = { id = fan.id, position = vector(fan.position), direction = vector(fan.direction) }
	table.insert(fanData, entry)
	if model then
		local trigger = model:FindFirstChild("Trigger")
		if trigger then
			trigger.Touched:Connect(function(hit)
				local player = getPlayerFromHit(hit)
				if player then
					fanBoost(player, entry)
				end
			end)
		end
		local rotor = model:FindFirstChild("Rotor")
		if rotor then
			table.insert(rotors, { part = rotor, base = rotor.Position, phase = #rotors * 1.4 })
		end
	end
end

for _, mover in ipairs(World.movers) do
	local model = world.Movers:FindFirstChild(mover.id)
	if model then
		local platform = model:FindFirstChild("Platform")
		local align = platform and platform:FindFirstChild("Move")
		if platform and align then
			platform:SetNetworkOwner(nil)
			table.insert(movers, { part = platform, align = align, base = vector(mover.position) - Vector3.new(0, 0.5, 0), axis = mover.axis, amplitude = mover.amplitude, speed = mover.speed, phase = mover.phase })
		end
	end
end

local kiosk = world.Hub:FindFirstChild("ShopKiosk")
if kiosk and kiosk:FindFirstChild("Counter") then
	local prompt = kiosk.Counter:FindFirstChild("OpenShop")
	if prompt then
		prompt.Triggered:Connect(function(player)
			fxEvent:FireClient(player, "OpenShop", {})
		end)
	end
end
local gift = world.Hub:FindFirstChild("DailyGift")
if gift and gift:FindFirstChild("Gift") then
	local prompt = gift.Gift:FindFirstChild("ClaimDaily")
	if prompt then
		prompt.Triggered:Connect(function(player)
			onAction(player, "Daily", {})
		end)
	end
end

Players.PlayerAdded:Connect(onPlayer)
Players.PlayerRemoving:Connect(onLeaving)
action.OnServerEvent:Connect(onAction)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(onPlayer, player)
end

local scanTimer = 0
local broadcastTimer = 0
local saveTimer = 0
RunService.Heartbeat:Connect(function(dt)
	local t = now()
	for _, mover in ipairs(movers) do
		local offset = math.sin(t * mover.speed + mover.phase) * mover.amplitude
		local target = mover.base
		if mover.axis == "X" then
			target += Vector3.new(offset, 0, 0)
		else
			target += Vector3.new(0, 0, offset)
		end
		mover.align.Position = target
	end
	for _, rotor in ipairs(rotors) do
		local speed = if windActive then 4.8 else 2.2
		rotor.part.CFrame = CFrame.new(rotor.base) * CFrame.Angles(0, 0, t * speed + rotor.phase)
	end
	scanTimer += dt
	if scanTimer >= 0.16 then
		scanTimer = 0
		for player, p in pairs(states) do
			local root = getRoot(player)
			if p.ready and root and os.clock() >= p.spawnGrace then
				if root.Position.Y < Config.FallHeight then
					teleport(player, p.checkpoint)
					fxEvent:FireClient(player, "Fall", { message = "Ветер вернул тебя к контрольной точке. Монеты сохранены!" })
				else
					for _, star in ipairs(starData) do
						if (root.Position - star.position).Magnitude < 5.1 then
							collectStar(player, star)
						end
					end
					local nextCheckpoint = p.checkpoint + 1
					if checkpointData[nextCheckpoint] and (root.Position - vector(checkpointData[nextCheckpoint].position)).Magnitude < 7.5 then
						advance(player, nextCheckpoint)
					end
					for _, fan in ipairs(fanData) do
						fanBoost(player, fan)
					end
				end
			end
		end
	end
	broadcastTimer += dt
	if broadcastTimer >= 5 then
		broadcastTimer = 0
		if windActive and t >= windEnds then
			endWind()
		elseif not windActive and t >= nextWind and #Players:GetPlayers() > 0 then
			activateWind()
		end
		for player in pairs(states) do
			snapshot(player)
		end
	end
	saveTimer += dt
	if saveTimer >= Config.SaveInterval then
		saveTimer = 0
		for _, p in pairs(states) do
			if p.canSave then
				saveProfile(p)
			end
		end
	end
end)

local function shutdownSave()
	if not store then
		return
	end
	local pending = 0
	for _, p in pairs(states) do
		if p.canSave and p.dirty then
			pending += 1
			task.spawn(function()
				saveProfile(p)
				pending -= 1
			end)
		end
	end
	local deadline = os.clock() + 25
	while pending > 0 and os.clock() < deadline do
		task.wait(0.1)
	end
end

game:BindToClose(shutdownSave)
print("[Skyhop] Сады Ветра готовы: " .. tostring(#World.stars) .. " звёзд, 5 контрольных точек, 8+.")
