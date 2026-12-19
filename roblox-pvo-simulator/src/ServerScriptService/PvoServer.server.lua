--!nonstrict
-- Fictional co-op air-defense simulator. All damage, rewards and upgrades are server-authoritative.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local DataStoreService = game:GetService("DataStoreService")
local Lighting = game:GetService("Lighting")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("PvoConfig"))
local random = Random.new()
local DATASTORE_NAME = "Neboshit_PlayerProgress_v1"
local profiles = {}
local activeThreats = {}
local deliveries = {}
local factoryModels = {}
local factorySlotByUser = {}
local usedFactorySlots = {}
local nextFireAt = {}
local nextThreatId = 0
local waveNumber = 0
local baseHealth = Config.BaseHealth
local lastStatePush = 0

local function getOrCreateFolder(parent, name)
	local folder = parent:FindFirstChild(name)
	if folder and folder:IsA("Folder") then
		return folder
	end
	if folder then
		folder:Destroy()
	end
	folder = Instance.new("Folder")
	folder.Name = name
	folder.Parent = parent
	return folder
end

local remotes = ReplicatedStorage:FindFirstChild("PvoRemotes")
if remotes then remotes:Destroy() end
remotes = getOrCreateFolder(ReplicatedStorage, "PvoRemotes")
local actionRequest = Instance.new("RemoteEvent")
actionRequest.Name = "ActionRequest"
actionRequest.Parent = remotes
local stateUpdate = Instance.new("RemoteEvent")
stateUpdate.Name = "StateUpdate"
stateUpdate.Parent = remotes

local world = Workspace:FindFirstChild("PvoWorld")
if not world then
	warn("PVO Simulator: PvoWorld is missing; rebuilding a minimal training pad.")
	world = Instance.new("Folder")
	world.Name = "PvoWorld"
	world.Parent = Workspace
	local base = Instance.new("Part")
	base.Name = "FallbackPad"
	base.Size = Vector3.new(160, 1, 160)
	base.Position = Vector3.new(0, -0.5, 0)
	base.Anchored = true
	base.Color = Color3.fromRGB(51, 65, 71)
	base.Parent = world
end
local threatsFolder = getOrCreateFolder(Workspace, "ActiveThreats")
local interceptorsFolder = getOrCreateFolder(Workspace, "Interceptors")
local supplyDropsFolder = getOrCreateFolder(Workspace, "SupplyDrops")
local factoriesFolder = getOrCreateFolder(Workspace, "Factories")

Lighting.ClockTime = 15
Lighting.Brightness = 2
Lighting.Ambient = Color3.fromRGB(104, 123, 134)
Lighting.OutdoorAmbient = Color3.fromRGB(149, 168, 178)
Lighting.EnvironmentDiffuseScale = 0.55
Lighting.EnvironmentSpecularScale = 0.4
Lighting.GlobalShadows = true
Workspace.Gravity = 196.2

local store
local storeOk, storeResult = pcall(function()
	return DataStoreService:GetDataStore(DATASTORE_NAME)
end)
if storeOk then store = storeResult end

local function makePart(parent, name, size, cframe, tint, material, anchored, canCollide, transparency, shape)
	local part = Instance.new("Part")
	part.Name = name
	part.Size = size
	part.CFrame = cframe
	part.Color = tint or Color3.fromRGB(60, 75, 84)
	part.Material = material or Enum.Material.Metal
	part.Anchored = anchored ~= false
	part.CanCollide = canCollide ~= false
	part.CanTouch = false
	part.Transparency = transparency or 0
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	if shape then part.Shape = shape end
	part.Parent = parent
	return part
end

local function addSign(part, title, subtitle, accent)
	local gui = Instance.new("BillboardGui")
	gui.Name = "StatusSign"
	gui.Size = UDim2.fromOffset(300, 78)
	gui.StudsOffsetWorldSpace = Vector3.new(0, 3.5, 0)
	gui.AlwaysOnTop = true
	gui.LightInfluence = 0
	gui.MaxDistance = 220
	gui.Adornee = part
	gui.Parent = part
	local panel = Instance.new("Frame")
	panel.Size = UDim2.fromScale(1, 1)
	panel.BackgroundColor3 = Color3.fromRGB(11, 21, 30)
	panel.BackgroundTransparency = 0.08
	panel.BorderSizePixel = 0
	panel.Parent = gui
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 10)
	corner.Parent = panel
	local heading = Instance.new("TextLabel")
	heading.BackgroundTransparency = 1
	heading.Position = UDim2.fromOffset(8, 5)
	heading.Size = UDim2.new(1, -16, 0.5, 0)
	heading.Font = Enum.Font.GothamBlack
	heading.Text = title
	heading.TextColor3 = Color3.fromRGB(246, 249, 250)
	heading.TextScaled = true
	heading.Parent = panel
	local detail = Instance.new("TextLabel")
	detail.BackgroundTransparency = 1
	detail.Position = UDim2.new(0, 8, 0.53, 0)
	detail.Size = UDim2.new(1, -16, 0.4, 0)
	detail.Font = Enum.Font.GothamMedium
	detail.Text = subtitle
	detail.TextColor3 = accent or Color3.fromRGB(62, 218, 201)
	detail.TextScaled = true
	detail.Parent = panel
end

local function getFactorySlot(player)
	local current = factorySlotByUser[player.UserId]
	if current then return current end
	for slot = 1, #Config.FactorySlots do
		if not usedFactorySlots[slot] then
			usedFactorySlots[slot] = player.UserId
			factorySlotByUser[player.UserId] = slot
			return slot
		end
	end
	local fallback = ((player.UserId - 1) % #Config.FactorySlots) + 1
	factorySlotByUser[player.UserId] = fallback
	return fallback
end

local function createFactory(player)
	local profile = profiles[player.UserId]
	if not profile or profile.factoryLevel < 1 then return end
	local existing = factoryModels[player.UserId]
	if existing and existing.Parent then existing:Destroy() end
	local slotIndex = getFactorySlot(player)
	local site = Config.FactorySlots[slotIndex]
	if not site then return end

	local model = Instance.new("Model")
	model.Name = "Персональный завод " .. tostring(player.UserId)
	model:SetAttribute("OwnerUserId", player.UserId)
	model:SetAttribute("FactoryLevel", profile.factoryLevel)
	model.Parent = factoriesFolder
	local x, z = site.x, site.z
	local shellColor = profile.factoryLevel >= 3 and Color3.fromRGB(49, 129, 121) or Color3.fromRGB(48, 72, 83)
	makePart(model, "FactoryHall", Vector3.new(14, 7, 15), CFrame.new(x, 4.4, z), shellColor, Enum.Material.Metal, true, true)
	makePart(model, "FactoryRoof", Vector3.new(16, 0.8, 17), CFrame.new(x, 8.3, z), Color3.fromRGB(22, 37, 47), Enum.Material.Metal, true, true)
	makePart(model, "FactoryDoor", Vector3.new(5, 5.5, 0.4), CFrame.new(x, 3.8, z + 7.6), Color3.fromRGB(23, 39, 48), Enum.Material.Metal, true, true)
	makePart(model, "FactoryWindow", Vector3.new(6, 2.4, 0.18), CFrame.new(x, 5.8, z + 7.82), Color3.fromRGB(69, 192, 203), Enum.Material.Glass, true, false, 0.35)
	makePart(model, "FactoryConveyor", Vector3.new(9, 0.7, 8), CFrame.new(x, 1.35, z), Color3.fromRGB(30, 43, 50), Enum.Material.DiamondPlate, true, true)
	for _, dx in ipairs({ -5, 5 }) do
		makePart(model, "FactoryVent", Vector3.new(0.8, 1.4, 0.8), CFrame.new(x + dx, 8.9, z - 4), Color3.fromRGB(85, 108, 117), Enum.Material.Metal, true, true)
		makePart(model, "FactoryLight", Vector3.new(0.7, 0.7, 0.7), CFrame.new(x + dx, 9.8, z - 4), Color3.fromRGB(69, 228, 198), Enum.Material.Neon, true, false)
	end
	local signAnchor = makePart(model, "FactorySignAnchor", Vector3.new(0.5, 0.5, 0.5), CFrame.new(x, 10.2, z + 8), Color3.fromRGB(15, 25, 32), Enum.Material.SmoothPlastic, true, false, 1)
	addSign(signAnchor, "ЗАВОД · УРОВЕНЬ " .. tostring(profile.factoryLevel), "Производит перехватчики автоматически", Color3.fromRGB(69, 228, 198))
	factoryModels[player.UserId] = model
end

local function newProfile()
	return {
		credits = Config.StartingCredits,
		ammo = Config.StartingAmmo,
		tech = Config.StartingTech,
		launcherLevel = Config.StartingLauncherLevel,
		radarLevel = Config.StartingRadarLevel,
		factoryLevel = Config.StartingFactoryLevel,
		intercepts = 0,
	}
end

local function syncLeaderstats(player)
	local profile = profiles[player.UserId]
	if not profile then return end
	local leaderstats = player:FindFirstChild("leaderstats")
	if not leaderstats then
		leaderstats = Instance.new("Folder")
		leaderstats.Name = "leaderstats"
		leaderstats.Parent = player
	end
	local function value(name, className, number)
		local item = leaderstats:FindFirstChild(name)
		if not item then
			item = Instance.new(className)
			item.Name = name
			item.Parent = leaderstats
		end
		item.Value = number
	end
	value("Кредиты", "IntValue", profile.credits)
	value("Перехваты", "IntValue", profile.intercepts)
	value("Техпункты", "IntValue", profile.tech)
end

local function saveProfile(player)
	local profile = profiles[player.UserId]
	if not profile or not store then return end
	local payload = {
		credits = profile.credits,
		ammo = profile.ammo,
		tech = profile.tech,
		launcherLevel = profile.launcherLevel,
		radarLevel = profile.radarLevel,
		factoryLevel = profile.factoryLevel,
		intercepts = profile.intercepts,
	}
	local ok, err = pcall(function()
		store:SetAsync("player_" .. tostring(player.UserId), payload)
	end)
	if not ok then warn("Neboshit save failed: " .. tostring(err)) end
end

local function loadProfile(player)
	local profile = newProfile()
	if store then
		local ok, saved = pcall(function()
			return store:GetAsync("player_" .. tostring(player.UserId))
		end)
		if ok and type(saved) == "table" then
			profile.credits = math.clamp(math.floor(tonumber(saved.credits) or profile.credits), 0, 2000000000)
			profile.ammo = math.clamp(math.floor(tonumber(saved.ammo) or profile.ammo), 0, Config.MaxAmmo)
			profile.tech = math.clamp(math.floor(tonumber(saved.tech) or profile.tech), 0, 100000)
			profile.launcherLevel = math.clamp(math.floor(tonumber(saved.launcherLevel) or 1), 1, 3)
			profile.radarLevel = math.clamp(math.floor(tonumber(saved.radarLevel) or 1), 1, 3)
			profile.factoryLevel = math.clamp(math.floor(tonumber(saved.factoryLevel) or 0), 0, 3)
			profile.intercepts = math.max(0, math.floor(tonumber(saved.intercepts) or 0))
		elseif not ok then
			warn("Neboshit load failed: " .. tostring(saved))
		end
	end
	profiles[player.UserId] = profile
	syncLeaderstats(player)
	if profile.factoryLevel > 0 then
		createFactory(player)
	end
end

local function getTargetPosition()
	return Vector3.new(0, 5, 0)
end

local function getThreatSnapshot()
	local snapshot = {}
	for id, threat in pairs(activeThreats) do
		if threat.model and threat.model.Parent then
			local distance = (threat.position - getTargetPosition()).Magnitude
			table.insert(snapshot, {
				id = id,
				name = threat.name,
				kind = threat.kind,
				wave = threat.wave,
				distance = math.floor(distance),
				eta = math.max(1, math.floor(distance / threat.speed)),
				health = threat.health,
				maxHealth = threat.maxHealth,
				speed = math.floor(threat.speed),
			})
		end
	end
	table.sort(snapshot, function(a, b) return a.eta < b.eta end)
	return snapshot
end

local function stateSnapshot(player)
	local profile = profiles[player.UserId]
	if not profile then return nil end
	local delivery = deliveries[player.UserId]
	local deliveryInfo
	if delivery then
		deliveryInfo = { finishAt = delivery.finishAt, ammo = delivery.ammo }
	end
	return {
		credits = profile.credits,
		ammo = profile.ammo,
		maxAmmo = Config.MaxAmmo,
		tech = profile.tech,
		launcherLevel = profile.launcherLevel,
		radarLevel = profile.radarLevel,
		factoryLevel = profile.factoryLevel,
		factoryProduction = profile.factoryLevel > 0 and Config.FactoryProductionSeconds[profile.factoryLevel] or nil,
		intercepts = profile.intercepts,
		wave = waveNumber,
		baseHealth = baseHealth,
		maxBaseHealth = Config.BaseHealth,
		threats = getThreatSnapshot(),
		delivery = deliveryInfo,
	}
end

local function pushState(player, toast)
	if not player or not player.Parent then return end
	local snapshot = stateSnapshot(player)
	if not snapshot then return end
	syncLeaderstats(player)
	stateUpdate:FireClient(player, { state = snapshot, toast = toast })
end

local function broadcast(toast)
	for _, player in ipairs(Players:GetPlayers()) do
		pushState(player, toast)
	end
end

local function createExplosion(position, tint)
	local flash = makePart(interceptorsFolder, "InterceptFlash", Vector3.new(2.5, 2.5, 2.5), CFrame.new(position), tint, Enum.Material.Neon, true, false, 0.22, Enum.PartType.Ball)
	local tween = TweenService:Create(flash, TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Size = Vector3.new(7, 7, 7),
		Transparency = 1,
	})
	tween:Play()
	tween.Completed:Connect(function() flash:Destroy() end)
end

local function removeThreat(id)
	local threat = activeThreats[id]
	if not threat then return nil end
	activeThreats[id] = nil
	if threat.model and threat.model.Parent then threat.model:Destroy() end
	return threat
end

local function damageBase(threat)
	baseHealth = math.max(0, baseHealth - threat.damage)
	createExplosion(getTargetPosition(), Color3.fromRGB(245, 95, 82))
	if baseHealth <= 0 then
		baseHealth = Config.BaseHealth
		waveNumber = math.max(1, waveNumber - 1)
		broadcast("Штаб получил критический урон и восстановлен учебной системой. Волна сброшена на уровень ниже.")
	else
		broadcast("Цель достигла штаба. Прочность: " .. tostring(baseHealth) .. "%.")
	end
end

local function createThreatModel(id, kind, position, direction, tint)
	local model = Instance.new("Model")
	model.Name = "TrainingThreat_" .. tostring(id)
	model:SetAttribute("ThreatId", id)
	model:SetAttribute("ThreatType", kind)
	local orientation = CFrame.lookAt(position, position + direction)
	local body = makePart(model, "TrainingMissile", Vector3.new(1.4, 1.4, 4), orientation, tint, Enum.Material.Metal, true, false)
	model.PrimaryPart = body
	makePart(model, "Nose", Vector3.new(0.82, 0.82, 1.15), orientation * CFrame.new(0, 0, -2.25), Color3.fromRGB(255, 198, 97), Enum.Material.Neon, true, false)
	makePart(model, "FinLeft", Vector3.new(0.18, 1.2, 1), orientation * CFrame.new(-0.72, 0, 1.15), Color3.fromRGB(101, 30, 42), Enum.Material.Metal, true, false)
	makePart(model, "FinRight", Vector3.new(0.18, 1.2, 1), orientation * CFrame.new(0.72, 0, 1.15), Color3.fromRGB(101, 30, 42), Enum.Material.Metal, true, false)
	model.Parent = threatsFolder
	return model
end

local spawnPoints = {
	Vector3.new(-165, 46, -95), Vector3.new(165, 52, -80), Vector3.new(-150, 58, 138),
	Vector3.new(150, 45, 132), Vector3.new(0, 72, -176), Vector3.new(0, 48, 178),
}

local function spawnThreat(wave, index, count)
	nextThreatId = nextThreatId + 1
	local id = "W" .. tostring(wave) .. "-T" .. tostring(nextThreatId)
	local kind = "standard"
	if wave >= 5 and index == count then
		kind = "heavy"
	elseif wave >= 3 and index % 2 == 0 then
		kind = "fast"
	end
	local config = Config.Threats[kind]
	local spawnPosition = spawnPoints[random:NextInteger(1, #spawnPoints)] + Vector3.new(random:NextNumber(-8, 8), random:NextNumber(-3, 5), random:NextNumber(-8, 8))
	local target = getTargetPosition() + Vector3.new(random:NextNumber(-8, 8), 0, random:NextNumber(-8, 8))
	local direction = (target - spawnPosition).Unit
	local speed = config.speed + math.max(0, wave - 1) * 0.55
	local model = createThreatModel(id, kind, spawnPosition, direction, config.color)
	activeThreats[id] = {
		id = id,
		name = config.name,
		kind = kind,
		model = model,
		position = spawnPosition,
		direction = direction,
		target = target,
		speed = speed,
		health = config.health + (wave >= 9 and 1 or 0),
		maxHealth = config.health + (wave >= 9 and 1 or 0),
		damage = config.damage,
		reward = config.reward + math.max(0, wave - 1) * 25,
		wave = wave,
	}
	return id
end

local function operateFromBase(player)
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	if not root then return true end
	return (root.Position - Vector3.new(0, 0, 0)).Magnitude <= 240
end

local function createInterceptorVisual(fromPosition, toPosition)
	local projectile = makePart(interceptorsFolder, "Interceptor", Vector3.new(1.1, 1.1, 1.1), CFrame.new(fromPosition), Color3.fromRGB(79, 234, 212), Enum.Material.Neon, true, false, 0, Enum.PartType.Ball)
	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(83, 255, 225)
	light.Brightness = 1.8
	light.Range = 12
	light.Parent = projectile
	local duration = math.clamp((toPosition - fromPosition).Magnitude / 230, 0.25, 0.85)
	local tween = TweenService:Create(projectile, TweenInfo.new(duration, Enum.EasingStyle.Linear), { Position = toPosition })
	tween:Play()
	return projectile, tween, duration
end

local function handleFire(player, payload)
	local profile = profiles[player.UserId]
	if not profile then return end
	if not operateFromBase(player) then
		pushState(player, "Управление перехватом доступно только в районе штаба.")
		return
	end
	if type(payload) ~= "table" or type(payload.id) ~= "string" then
		pushState(player, "Выбери обнаруженную цель.")
		return
	end
	local threat = activeThreats[payload.id]
	if not threat or not threat.model or not threat.model.Parent then
		pushState(player, "Цель уже покинула сектор.")
		return
	end
	if profile.ammo <= 0 then
		pushState(player, "Боезапас пуст. Закажи доставку на вкладке «Снабжение».")
		return
	end
	local now = os.clock()
	if (nextFireAt[player.UserId] or 0) > now then
		pushState(player, "Пусковая перезаряжается.")
		return
	end
	local distance = (threat.position - getTargetPosition()).Magnitude
	local radarRange = 185 + profile.radarLevel * 45
	if distance > radarRange then
		pushState(player, "Цель ещё вне зоны сопровождения радара.")
		return
	end

	profile.ammo = profile.ammo - 1
	nextFireAt[player.UserId] = now + math.max(0.75, 1.65 - (profile.launcherLevel - 1) * 0.22)
	local start = (player.UserId % 2 == 0) and Vector3.new(43, 12, 25) or Vector3.new(-43, 12, 25)
	local projectile, tween, duration = createInterceptorVisual(start, threat.position)
	pushState(player, "Перехватчик запущен. Цель сопровождается.")

	task.delay(duration, function()
		if projectile and projectile.Parent then projectile:Destroy() end
		if not player.Parent or profiles[player.UserId] ~= profile then return end
		local current = activeThreats[payload.id]
		if not current then return end
		local chance = 0.91 + (profile.launcherLevel - 1) * 0.035 + (profile.radarLevel - 1) * 0.025
		chance = chance - math.max(0, current.speed - 12) * 0.008
		chance = chance - math.max(0, current.wave - 6) * 0.01
		chance = math.clamp(chance, 0.55, 0.99)
		if random:NextNumber() <= chance then
			local hitPosition = current.position
			local removed = removeThreat(payload.id)
			if not removed then return end
			createExplosion(hitPosition, Color3.fromRGB(82, 232, 211))
			profile.credits = math.min(2000000000, profile.credits + removed.reward)
			profile.tech = math.min(100000, profile.tech + 1)
			profile.intercepts = profile.intercepts + 1
			saveProfile(player)
			pushState(player, "Перехват успешен! +" .. tostring(removed.reward) .. " кредитов · +1 техпункт.")
		else
			pushState(player, "Перехватчик промахнулся. Цель всё ещё в секторе; можно попробовать ещё раз.")
		end
	end)
end

local function createDeliveryCrate(player, duration)
	local offset = ((player.UserId % 5) - 2) * 7
	local model = Instance.new("Model")
	model.Name = "Поставка для " .. player.Name
	model:SetAttribute("OwnerUserId", player.UserId)
	model.Parent = supplyDropsFolder
	local startPosition = Vector3.new(offset, 58, 71)
	local endPosition = Vector3.new(offset, 3, 71)
	local crate = makePart(model, "SupplyCrate", Vector3.new(4.2, 2.8, 4.2), CFrame.new(startPosition), Color3.fromRGB(70, 146, 202), Enum.Material.Metal, true, false)
	model.PrimaryPart = crate
	for _, dx in ipairs({ -1.4, 1.4 }) do
		makePart(model, "SupplyBeacon", Vector3.new(0.45, 0.45, 0.45), CFrame.new(startPosition + Vector3.new(dx, 1.7, 0)), Color3.fromRGB(95, 231, 222), Enum.Material.Neon, true, false)
	end
	local sign = makePart(model, "SupplySign", Vector3.new(0.5, 0.5, 0.5), CFrame.new(startPosition + Vector3.new(0, 2.3, 0)), Color3.fromRGB(10, 20, 28), Enum.Material.SmoothPlastic, true, false, 1)
	addSign(sign, "РАКЕТНАЯ ДОСТАВКА", player.Name, Color3.fromRGB(112, 196, 255))
	task.spawn(function()
		local startTime = os.clock()
		while model.Parent and os.clock() - startTime < duration do
			local alpha = math.clamp((os.clock() - startTime) / duration, 0, 1)
			model:PivotTo(CFrame.new(startPosition:Lerp(endPosition, alpha)))
			task.wait(0.05)
		end
		if model.Parent then
			model:PivotTo(CFrame.new(endPosition))
			task.wait(5)
			if model.Parent then model:Destroy() end
		end
	end)
end

local function handleDelivery(player)
	local profile = profiles[player.UserId]
	if not profile then return end
	if deliveries[player.UserId] then
		pushState(player, "Доставка уже в пути.")
		return
	end
	if profile.ammo >= Config.MaxAmmo then
		pushState(player, "Склад заполнен. Используй часть боезапаса перед новым заказом.")
		return
	end
	if profile.credits < Config.Delivery.credits then
		pushState(player, "Не хватает кредитов на заказ снабжения.")
		return
	end
	profile.credits = profile.credits - Config.Delivery.credits
	local order = {
		finishAt = os.time() + Config.Delivery.seconds,
		ammo = Config.Delivery.ammo,
	}
	deliveries[player.UserId] = order
	createDeliveryCrate(player, Config.Delivery.seconds)
	saveProfile(player)
	pushState(player, "Заказ принят. Грузовой дрон доставит " .. tostring(order.ammo) .. " перехватчиков.")
	task.delay(Config.Delivery.seconds, function()
		if deliveries[player.UserId] ~= order then return end
		deliveries[player.UserId] = nil
		if not player.Parent or not profiles[player.UserId] then return end
		local current = profiles[player.UserId]
		local delivered = math.min(order.ammo, Config.MaxAmmo - current.ammo)
		current.ammo = current.ammo + delivered
		saveProfile(player)
		pushState(player, "Снабжение доставлено: +" .. tostring(delivered) .. " перехватчиков.")
	end)
end

local function nextUpgrade(profile, branch)
	if branch == "launcher" then return profile.launcherLevel + 1 end
	if branch == "radar" then return profile.radarLevel + 1 end
	if branch == "factory" then return profile.factoryLevel + 1 end
	return nil
end

local function handleUpgrade(player, payload)
	local profile = profiles[player.UserId]
	if not profile or type(payload) ~= "table" or type(payload.branch) ~= "string" then return end
	local branch = payload.branch
	local level = nextUpgrade(profile, branch)
	local upgrade = level and Config.Upgrades[branch] and Config.Upgrades[branch][level]
	if not upgrade then
		pushState(player, "В этой ветке больше нет доступных уровней.")
		return
	end
	if branch == "factory" and level == 1 then
		if profile.launcherLevel < upgrade.requiredLauncher or profile.radarLevel < upgrade.requiredRadar then
			pushState(player, "Для завода нужны пусковая II и радар II.")
			return
		end
	end
	if profile.credits < upgrade.credits then
		pushState(player, "Недостаточно кредитов для модернизации.")
		return
	end
	if profile.tech < upgrade.tech then
		pushState(player, "Недостаточно техпунктов. Сбивай учебные цели, чтобы исследовать технологии.")
		return
	end

	profile.credits = profile.credits - upgrade.credits
	profile.tech = profile.tech - upgrade.tech
	if branch == "launcher" then
		profile.launcherLevel = level
	elseif branch == "radar" then
		profile.radarLevel = level
	elseif branch == "factory" then
		profile.factoryLevel = level
		if level == 1 then
			getFactorySlot(player)
		end
		createFactory(player)
	end
	saveProfile(player)
	pushState(player, upgrade.label .. " открыто. Улучшение установлено.")
end

actionRequest.OnServerEvent:Connect(function(player, action, payload)
	if type(action) ~= "string" then return end
	if action == "Sync" then
		pushState(player)
	elseif action == "Fire" then
		handleFire(player, payload)
	elseif action == "OrderDelivery" then
		handleDelivery(player)
	elseif action == "Upgrade" then
		handleUpgrade(player, payload)
	end
end)

Players.PlayerAdded:Connect(function(player)
	getFactorySlot(player)
	loadProfile(player)
	pushState(player, "Штаб готов. Отражай учебные волны, заказывай снабжение и открывай ветку завода.")
end)

Players.PlayerRemoving:Connect(function(player)
	local delivery = deliveries[player.UserId]
	if delivery then
		local profile = profiles[player.UserId]
		if profile then profile.credits = profile.credits + Config.Delivery.credits end
		deliveries[player.UserId] = nil
		for _, crate in ipairs(supplyDropsFolder:GetChildren()) do
			if crate:GetAttribute("OwnerUserId") == player.UserId then crate:Destroy() end
		end
	end
	local model = factoryModels[player.UserId]
	if model and model.Parent then model:Destroy() end
	factoryModels[player.UserId] = nil
	local slot = factorySlotByUser[player.UserId]
	if slot and usedFactorySlots[slot] == player.UserId then usedFactorySlots[slot] = nil end
	factorySlotByUser[player.UserId] = nil
	nextFireAt[player.UserId] = nil
	saveProfile(player)
	profiles[player.UserId] = nil
end)

for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(function()
			getFactorySlot(player)
			loadProfile(player)
		pushState(player)
	end)
end

RunService.Heartbeat:Connect(function(deltaTime)
	for id, threat in pairs(activeThreats) do
		if not threat.model or not threat.model.Parent then
			activeThreats[id] = nil
		else
			local nextPosition = threat.position + threat.direction * threat.speed * deltaTime
			if (nextPosition - threat.target).Magnitude <= math.max(2, threat.speed * deltaTime) then
				local removed = removeThreat(id)
				if removed then damageBase(removed) end
			else
				threat.position = nextPosition
				threat.model:PivotTo(CFrame.lookAt(nextPosition, nextPosition + threat.direction))
			end
		end
	end
end)

task.spawn(function()
	task.wait(Config.Waves.firstDelay)
	while true do
		waveNumber = waveNumber + 1
		local count = math.min(Config.Waves.baseCount + math.floor((waveNumber - 1) / 2), Config.Waves.baseCount + Config.Waves.maxExtra)
		broadcast("Обнаружена учебная волна " .. tostring(waveNumber) .. ". Цели идут к штабу.")
		for index = 1, count do
			spawnThreat(waveNumber, index, count)
			broadcast()
			task.wait(Config.Waves.spawnInterval)
		end
		task.wait(math.max(12, Config.Waves.pause - math.min(waveNumber, 10)))
	end
end)

task.spawn(function()
	while true do
		task.wait(1)
		local now = os.time()
		for userId, profile in pairs(profiles) do
			if profile.factoryLevel > 0 and now >= (profile.nextFactoryProduction or 0) then
				if profile.ammo < Config.MaxAmmo then
					profile.ammo = profile.ammo + 1
				end
				profile.nextFactoryProduction = now + Config.FactoryProductionSeconds[profile.factoryLevel]
				local owner = Players:GetPlayerByUserId(userId)
				if owner then
					pushState(owner, "Завод выпустил перехватчик и пополнил склад.")
				end
			end
		end
		if os.clock() - lastStatePush >= 1 then
			lastStatePush = os.clock()
			for _, player in ipairs(Players:GetPlayers()) do pushState(player) end
		end
	end
end)

game:BindToClose(function()
	for _, player in ipairs(Players:GetPlayers()) do saveProfile(player) end
end)
