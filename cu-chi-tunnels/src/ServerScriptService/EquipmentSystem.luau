--!nonstrict
--[[
	EquipmentSystem — серверная правда о снаряжении и состоянии бойца.
	Путь в Explorer: ServerScriptService/EquipmentSystem (Script)

	Отвечает за:
	* выдачу пистолета M1911 (ровно 7 патронов, без запаса) и его валидацию;
	* стрельбу через Raycast, урон врагам, вспышку, звук, уведомления клиенту;
	* фонарик с серверной батареей, мерцанием и полным отключением;
	* мел по стенам (Raycast + лимиты + репликация всем игрокам);
	* запрос старой карты (данные приходят из RoundState/MapGraph);
	* ползание: сервер решает, можно ли встать (Raycast в потолок), и держит
	  игрока в ползании внутри низких лазов (тег CrawlZone);
	* приёмники для Part 2: BindableFunction GiveAmmo / GiveBattery / HealPlayer,
	  а также атрибуты workspace.NoisePosition / NoiseRadius для ИИ.

	Контракт с Part 2: RE_Fire и RE_Chalk остаются доступными для повторной
	подписки — EnemyAI и TrapSystem могут слушать их независимо от этого скрипта.
]]

local CollectionService = game:GetService("CollectionService")
local Debris = game:GetService("Debris")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

Net.EnsureAll()
AudioManager.EnsureGroups()
AudioManager.Preload()

local ATTR = GameConfig.Attributes
local TAGS = GameConfig.Tags
local PISTOL = GameConfig.Pistol
local LIGHT = GameConfig.Flashlight
local CHALK = GameConfig.Chalk
local CHAR = GameConfig.Character

local playerStates = {}
local markQueue = {}
local crawlZoneConnections = {}
local crawlZoneParts = {}

-- ===========================================================================
-- СОСТОЯНИЕ ИГРОКА
-- ===========================================================================
local function newState()
	return {
		character = nil,
		humanoid = nil,
		root = nil,
		head = nil,
		spotlight = nil,
		pistolTool = nil,

		ammo = PISTOL.AmmoStart,
		ammoReserve = 0,
		lastFire = 0,
		lastChalk = 0,
		marksPlaced = 0,

		battery = 1,
		flashlightOn = false,
		nextFlicker = 0,
		flickerOn = true,
		lastBatterySync = 0,

		crawling = false,
		lastZoneTouch = 0,
		inCrawlZone = false,
		lastDamageAt = 0,
	}
end

local function getState(player)
	local state = playerStates[player]
	if not state then
		state = newState()
		playerStates[player] = state
	end
	return state
end

local function syncCommonAttributes(player, state)
	player:SetAttribute(ATTR.Ammo, state.ammo)
	player:SetAttribute(ATTR.AmmoReserve, state.ammoReserve)
	player:SetAttribute(ATTR.Battery, state.battery)
	player:SetAttribute(ATTR.FlashlightOn, state.flashlightOn)
end

-- ===========================================================================
-- ИНСТРУМЕНТЫ (Tools не ломаются)
-- ===========================================================================
local function findOrCreateWeld(handle, part)
	for _, child in ipairs(handle:GetChildren()) do
		if child:IsA("WeldConstraint") and (child.Part1 == part or child.Part0 == part) then
			return child
		end
		if child:IsA("Weld") and (child.Part0 == part or child.Part1 == part) then
			return child
		end
	end
	return nil
end

local function sanitizeTool(tool)
	tool.RequiresHandle = true
	tool.CanBeDropped = false
	local handle = tool:FindFirstChild("Handle")
	if handle and handle:IsA("BasePart") then
		handle.Anchored = false
		handle.CanCollide = false
		handle.Massless = true
		handle.CanQuery = false
		handle.CanTouch = false
	end
	for _, part in ipairs(tool:GetDescendants()) do
		if part:IsA("BasePart") then
			part.Anchored = false
			part.CanCollide = false
			part.Massless = true
			part.CanQuery = false
			part.CanTouch = false
			if part ~= handle and handle and findOrCreateWeld(handle, part) == nil then
				local weld = Instance.new("WeldConstraint")
				weld.Name = "ToolWeld_" .. part.Name
				weld.Part0 = handle
				weld.Part1 = part
				weld.Parent = handle
			end
		end
	end
	return tool
end

local function givePistol(player, character, state)
	if state.pistolTool and state.pistolTool.Parent then
		return
	end
	local toolsFolder = ReplicatedStorage:FindFirstChild(GameConfig.Tools.FolderInReplicatedStorage)
	local template = toolsFolder and toolsFolder:FindFirstChild(GameConfig.Tools.PistolTemplate)
	if not template then
		warn("[EquipmentSystem] нет ReplicatedStorage/Tools/" .. GameConfig.Tools.PistolTemplate .. " — пистолет не выдан")
		return
	end
	local tool = sanitizeTool(template:Clone())
	tool.Name = PISTOL.Name
	local backpack = player:FindFirstChildOfClass("Backpack")
	if backpack then
		tool.Parent = backpack
	else
		tool.Parent = character
	end
	state.pistolTool = tool
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		pcall(function()
			humanoid:EquipTool(tool)
		end)
	end
end

-- ===========================================================================
-- ФОНАРИК
-- ===========================================================================
local function ensureSpotlight(character, state)
	local head = character:FindFirstChild("Head")
	if not head then
		return nil
	end
	local previous = head:FindFirstChild("CharacterFlashlight")
	if previous then
		previous:Destroy()
	end
	local spot = Instance.new("SpotLight")
	spot.Name = "CharacterFlashlight"
	spot.Face = Enum.NormalId.Front
	spot.Range = LIGHT.Range
	spot.Angle = LIGHT.Angle
	spot.Brightness = 0
	spot.Shadows = LIGHT.Shadows
	spot.Color = Color3.fromRGB(255, 238, 200)
	spot.Enabled = false
	spot.Parent = head
	state.spotlight = spot
	return spot
end

local function applyFlashlight(player, state)
	if not state.spotlight then
		return
	end
	local on = state.flashlightOn and state.battery > 0.001
	state.spotlight.Enabled = on
	state.spotlight.Brightness = on and LIGHT.Brightness or 0
	player:SetAttribute(ATTR.FlashlightOn, on)
end

local function toggleFlashlight(player)
	local state = getState(player)
	if not state.character or not state.spotlight then
		return
	end
	if state.battery <= 0.001 then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Батарея мертва", 2)
		AudioManager.Play3D("BatteryDead", state.head or state.root)
		return
	end
	state.flashlightOn = not state.flashlightOn
	state.flickerOn = true
	state.nextFlicker = 0
	applyFlashlight(player, state)
	syncCommonAttributes(player, state)
	AudioManager.Play3D("FlashlightClick", state.head or state.root)
end

local function updateFlashlight(player, state, dt)
	if not state.flashlightOn or not state.spotlight then
		return
	end
	-- В лагере фонарь работает «на базе» и не тратит батарею: иначе игрок сожжёт
	-- её до высадки. В туннелях — обычный расход.
	if player:GetAttribute(ATTR.SafeZone) == true then
		state.spotlight.Enabled = true
		state.spotlight.Brightness = LIGHT.Brightness
		return
	end
	state.battery = math.max(0, state.battery - dt / LIGHT.FullBatterySeconds)
	local now = os.clock()
	if now - state.lastBatterySync > 0.25 then
		state.lastBatterySync = now
		player:SetAttribute(ATTR.Battery, state.battery)
	end
	if state.battery <= 0 then
		state.flashlightOn = false
		state.battery = 0
		applyFlashlight(player, state)
		syncCommonAttributes(player, state)
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Фонарик сдох", 3)
		AudioManager.Play3D("BatteryDead", state.head or state.root)
		return
	end
	if state.battery < LIGHT.LowBatteryThreshold then
		if now >= state.nextFlicker then
			state.nextFlicker = now + math.random() * (LIGHT.Flicker.MaxInterval - LIGHT.Flicker.MinInterval) + LIGHT.Flicker.MinInterval
			state.flickerOn = math.random() < LIGHT.Flicker.DutyCycle
			state.spotlight.Enabled = state.flickerOn
			state.spotlight.Brightness = state.flickerOn and LIGHT.Brightness * (0.55 + state.battery) or 0
			if math.random() < 0.18 then
				AudioManager.Play3D("FlashlightFizzle", state.head or state.root)
			end
		end
	else
		state.spotlight.Enabled = true
		state.spotlight.Brightness = LIGHT.Brightness
	end
end

-- ===========================================================================
-- СТРЕЛЬБА
-- ===========================================================================
local function isFiniteVector(vector)
	if typeof(vector) ~= "Vector3" then
		return false
	end
	local x, y, z = vector.X, vector.Y, vector.Z
	if x ~= x or y ~= y or z ~= z then
		return false
	end
	return math.abs(x) < 1e6 and math.abs(y) < 1e6 and math.abs(z) < 1e6
end

local function getAllCharacters()
	local list = {}
	for _, other in ipairs(Players:GetPlayers()) do
		if other.Character then
			table.insert(list, other.Character)
		end
	end
	return list
end

local function createBulletHole(position, normal)
	local effects = Workspace:FindFirstChild("Effects")
	if not effects then
		effects = Instance.new("Folder")
		effects.Name = "Effects"
		effects.Parent = Workspace
	end
	local hole = Instance.new("Part")
	hole.Name = "BulletHole"
	hole.Anchored = true
	hole.CanCollide = false
	hole.CanTouch = false
	hole.CanQuery = false
	hole.CastShadow = false
	hole.Size = Vector3.new(0.34, 0.34, 0.06)
	hole.CFrame = CFrame.lookAt(position + normal * 0.03, position + normal * 0.03 + normal)
	hole.Material = Enum.Material.Slate
	hole.Color = Color3.fromRGB(22, 20, 16)
	hole.Transparency = 0.15
	hole.Parent = effects
	Debris:AddItem(hole, 12)
end

local function muzzleFlash(state)
	local source = state.pistolTool and state.pistolTool:FindFirstChild("Muzzle", true)
	if not source then
		source = state.head or state.root
	end
	if not source then
		return
	end
	local light = Instance.new("PointLight")
	light.Brightness = 9
	light.Range = 24
	light.Color = Color3.fromRGB(255, 214, 138)
	light.Shadows = true
	light.Name = "MuzzleFlash"
	light.Parent = source
	Debris:AddItem(light, PISTOL.MuzzleFlashSeconds)
end

local function reportNoise(position, radius)
	Workspace:SetAttribute("NoisePosition", position)
	Workspace:SetAttribute("NoiseRadius", radius)
	Workspace:SetAttribute("NoiseTime", os.clock())
end

local function handleFire(player, origin, direction)
	if not isFiniteVector(origin) or not isFiniteVector(direction) then
		return
	end
	if direction.Magnitude < 0.05 then
		return
	end
	local state = getState(player)
	local character = state.character
	local head = state.head
	if not character or not head then
		return
	end
	if not state.humanoid or state.humanoid.Health <= 0 then
		return
	end
	if not character:IsDescendantOf(Workspace) then
		return
	end
	-- SafeZone = лагерь/поверхность: оружие и мел заблокированы, чтобы нельзя было
	-- устроить перестрелку в лобби до высадки.
	if player:GetAttribute(ATTR.SafeZone) == true or player:GetAttribute(ATTR.Deployed) ~= true then
		return
	end
	local now = os.clock()
	if now - state.lastFire < PISTOL.FireCooldown then
		return
	end
	if (origin - head.Position).Magnitude > PISTOL.MaxOriginDistanceFromHead then
		warn("[EquipmentSystem] выстрел отклонён: origin далеко от персонажа (" .. tostring(player.Name) .. ")")
		return
	end
	state.lastFire = now

	if state.ammo <= 0 then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.DryFire)
		AudioManager.Play3D("PistolDryFire", state.pistolTool and state.pistolTool:FindFirstChild("Handle") or head)
		return
	end

	state.ammo -= 1
	player:SetAttribute(ATTR.Ammo, state.ammo)

	local unit = direction.Unit
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	local filter = getAllCharacters()
	table.insert(filter, Workspace:FindFirstChild("AudioSources"))
	params.FilterDescendantsInstances = filter
	params.IgnoreWater = true
	local result = Workspace:Raycast(origin, unit * PISTOL.Range, params)

	-- Итог выстрела: урон или попадание в мир
	if result then
		local hitPart = result.Instance
		local model = hitPart:FindFirstAncestorOfClass("Model")
		local enemyModel = nil
		local probe = hitPart
		while probe and probe ~= Workspace do
			if probe:IsA("Model") and (probe:GetAttribute(ATTR.IsEnemy) == true or CollectionService:HasTag(probe, TAGS.Enemy) or CollectionService:HasTag(probe, TAGS.Monster)) then
				enemyModel = probe
				break
			end
			probe = probe.Parent
		end
		if enemyModel then
			local humanoid = enemyModel:FindFirstChildOfClass("Humanoid")
			local isHead = false
			for _, partName in ipairs(GameConfig.Enemies.HeadshotParts) do
				if hitPart.Name == partName then
					isHead = true
					break
				end
			end
			local damage = PISTOL.Damage * (isHead and PISTOL.HeadshotMultiplier or 1)
			if humanoid and humanoid.Health > 0 then
				humanoid:TakeDamage(damage)
				enemyModel:SetAttribute("LastHitBy", player.UserId)
				enemyModel:SetAttribute("Aggro", true)
			end
			AudioManager.Play3D("FleshHit", hitPart)
		else
			createBulletHole(result.Position, result.Normal)
			AudioManager.Play3D("BulletImpact", result.Position)
		end
	end

	muzzleFlash(state)
	AudioManager.Play3D("PistolShot", state.pistolTool and state.pistolTool:FindFirstChild("Handle") or head)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Recoil, 1)
	reportNoise(origin, 140)

	-- Дым из ствола: короткая тёмная сфера, без внешних ассетов.
	local handle = state.pistolTool and state.pistolTool:FindFirstChild("Handle")
	if handle then
		local puff = Instance.new("Part")
		puff.Name = "MuzzleSmoke"
		puff.Shape = Enum.PartType.Ball
		puff.Size = Vector3.new(0.5, 0.5, 0.5)
		puff.CFrame = CFrame.new(handle.Position) * CFrame.Angles(0, 0, 0)
		puff.Anchored = true
		puff.CanCollide = false
		puff.CanQuery = false
		puff.CanTouch = false
		puff.CastShadow = false
		puff.Material = Enum.Material.Slate
		puff.Color = Color3.fromRGB(120, 118, 110)
		puff.Transparency = 0.55
		puff.Parent = Workspace
		TweenService:Create(puff, TweenInfo.new(0.55), {
			Size = Vector3.new(2.2, 2.2, 2.2),
			Transparency = 1,
		}):Play()
		Debris:AddItem(puff, 0.8)
	end
end

-- ===========================================================================
-- МЕЛ
-- ===========================================================================
local function buildGlyph(glyph, position, normal)
	local model = Instance.new("Model")
	model.Name = "ChalkMark_" .. tostring(glyph)
	local base = CFrame.lookAt(position + normal * 0.04, position + normal * 0.04 + normal)

	local function bar(sizeX, sizeY, offsetX, offsetY, rotationDeg, color)
		local part = Instance.new("Part")
		part.Anchored = true
		part.CanCollide = false
		part.CanTouch = false
		part.CanQuery = false
		part.CastShadow = false
		part.Material = CHALK.Material
		part.Color = color or CHALK.Color
		part.Transparency = CHALK.Transparency
		part.Size = Vector3.new(sizeX, sizeY, CHALK.Thickness)
		part.CFrame = base * CFrame.new(offsetX, offsetY, 0) * CFrame.Angles(0, 0, math.rad(rotationDeg or 0))
		part.Parent = model
		CollectionService:AddTag(part, TAGS.ChalkMark)
		return part
	end

	if glyph == "cross" then
		bar(1.05, 0.18, 0, 0, 45)
		bar(1.05, 0.18, 0, 0, -45)
	elseif glyph == "skull" then
		local skull = bar(0.62, 0.56, 0, 0.12, 0)
		skull.Shape = Enum.PartType.Ball
		bar(0.26, 0.2, 0, -0.3, 0)
		local dark = Color3.fromRGB(24, 22, 18)
		bar(0.12, 0.14, -0.15, 0.15, 0, dark)
		bar(0.12, 0.14, 0.15, 0.15, 0, dark)
	elseif glyph == "check" then
		bar(0.5, 0.18, -0.24, -0.12, -40)
		bar(0.95, 0.18, 0.2, 0.06, 38)
	else
		-- стрелка вперёд (по умолчанию)
		bar(1.0, 0.18, -0.15, 0, 0)
		bar(0.42, 0.18, 0.32, 0.2, -45)
		bar(0.42, 0.18, 0.32, -0.2, 45)
	end

	model.Name = "ChalkMark_" .. tostring(glyph) .. "_" .. tostring(math.random(1000, 9999))
	return model
end

local function handleChalk(player, glyph, origin, direction)
	if type(glyph) ~= "string" then
		return
	end
	if player:GetAttribute(ATTR.SafeZone) == true or player:GetAttribute(ATTR.Deployed) ~= true then
		return
	end
	local allowed = false
	for _, name in ipairs(CHALK.Glyphs) do
		if name == glyph then
			allowed = true
			break
		end
	end
	if not allowed then
		return
	end
	if not isFiniteVector(origin) or not isFiniteVector(direction) then
		return
	end
	local state = getState(player)
	if not state.character or not state.head then
		return
	end
	local now = os.clock()
	if now - state.lastChalk < CHALK.Cooldown then
		return
	end
	if (origin - state.head.Position).Magnitude > CHALK.MaxOriginDistanceFromHead then
		return
	end
	if state.marksPlaced >= CHALK.MaxMarksPerPlayer then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Мел стёрся", 2)
		return
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = getAllCharacters()
	params.IgnoreWater = true
	local result = Workspace:Raycast(origin, direction.Unit * CHALK.Range, params)
	if not result then
		return
	end
	local part = result.Instance
	if not part:IsA("BasePart") or not part.Anchored then
		return
	end
	if part:FindFirstAncestorOfClass("Tool") then
		return
	end
	-- Нормаль может быть нулевой у тонких деталей — тогда берём нормаль результата.
	local normal = result.Normal
	if normal.Magnitude < 0.01 then
		normal = -direction.Unit
	end

	state.lastChalk = now
	state.marksPlaced += 1
	player:SetAttribute(ATTR.ChalkCount, state.marksPlaced)

	local folder = Workspace:FindFirstChild("ChalkMarks")
	if not folder then
		folder = Instance.new("Folder")
		folder.Name = "ChalkMarks"
		folder.Parent = Workspace
	end
	local mark = buildGlyph(glyph, result.Position, normal)
	mark.Parent = folder
	table.insert(markQueue, mark)
	while #markQueue > CHALK.MaxMarksTotal do
		local oldest = table.remove(markQueue, 1)
		if oldest and oldest.Parent then
			oldest:Destroy()
		end
	end
	if CHALK.LifetimeSeconds and CHALK.LifetimeSeconds > 0 then
		Debris:AddItem(mark, CHALK.LifetimeSeconds)
	end
	AudioManager.Play3D("ChalkDraw", result.Position)
	reportNoise(result.Position, 18)
	Net.Event("ChalkPaint"):FireAllClients(glyph, result.Position, normal)
end

-- ===========================================================================
-- КАРТА
-- ===========================================================================
local function handleMapRequest(player)
	if player:GetAttribute(ATTR.HasMap) ~= true then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "У отряда нет карты", 2.5)
		return
	end
	local roundState = ReplicatedStorage:FindFirstChild("RoundState")
	local graph = roundState and roundState:FindFirstChild("MapGraph")
	local payload = "{}"
	if graph and graph:IsA("StringValue") and graph.Value ~= "" then
		payload = graph.Value
	end
	Net.Event("MapData"):FireClient(player, payload)
end

-- ===========================================================================
-- ПОЛЗАНИЕ (СЕРВЕРНАЯ ПРАВДА)
-- ===========================================================================
local function canStandServer(state)
	local root = state.root
	local character = state.character
	if not root or not character then
		return false
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { character }
	params.IgnoreWater = true
	local origin = root.Position + Vector3.new(0, 1.5, 0)
	local distance = math.max(CHAR.StandCeilingClearance - 1.5, 0.5)
	return Workspace:Raycast(origin, Vector3.new(0, distance, 0), params) == nil
end

local function applyCrawl(player, state, crawling, forced)
	local character = state.character
	local humanoid = state.humanoid
	if not character or not humanoid then
		return
	end
	if state.crawling == crawling then
		return
	end
	state.crawling = crawling
	character:SetAttribute(ATTR.Crawling, crawling)
	local hobbled = player:GetAttribute(ATTR.Hobbled) == true
	humanoid.WalkSpeed = GameConfig.GetWalkSpeed(crawling, hobbled)
	pcall(function()
		humanoid:SetStateEnabled(Enum.HumanoidStateType.Jumping, not crawling)
		humanoid:SetStateEnabled(Enum.HumanoidStateType.Freefall, not crawling)
	end)
	if crawling then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Shake, 0.06, 0.18)
	elseif forced then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Shake, 0.05, 0.15)
	end
end

local function requestCrawl(player, want)
	local state = getState(player)
	if typeof(want) ~= "boolean" then
		return
	end
	if not state.character then
		return
	end
	if want then
		applyCrawl(player, state, true, false)
		return
	end
	if state.inCrawlZone then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Низкий лаз — только ползком", 2)
		applyCrawl(player, state, true, true)
		return
	end
	if not canStandServer(state) then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Потолок низко", 2)
		applyCrawl(player, state, true, true)
		return
	end
	applyCrawl(player, state, false, false)
end

--- Геометрическая проверка "персонаж внутри низкого лаза".
--- Нужна потому, что серверный Touched у персонажа, которым владеет клиент,
--- может не сработать на скорости: полагаться только на событие нельзя.
local function isInsideCrawlZone(position)
	for part in pairs(crawlZoneParts) do
		if part.Parent == nil then
			crawlZoneParts[part] = nil
		else
			local localPosition = part.CFrame:PointToObjectSpace(position)
			local half = part.Size * 0.5
			if
				math.abs(localPosition.X) <= half.X + 0.4
				and math.abs(localPosition.Y) <= half.Y + 0.4
				and math.abs(localPosition.Z) <= half.Z + 0.4
			then
				return true
			end
		end
	end
	return false
end

local function connectCrawlZone(part)
	if not part:IsA("BasePart") or crawlZoneConnections[part] then
		return
	end
	crawlZoneParts[part] = true
	crawlZoneConnections[part] = part.Touched:Connect(function(hit)
		local model = hit:FindFirstAncestorOfClass("Model")
		local player = model and Players:GetPlayerFromCharacter(model)
		if player then
			local state = playerStates[player]
			if state then
				state.lastZoneTouch = os.clock()
			end
		end
	end)
end

local function refreshCrawlZones()
	crawlZoneParts = {}
	for _, part in ipairs(CollectionService:GetTagged(TAGS.CrawlZone)) do
		connectCrawlZone(part)
	end
end

CollectionService:GetInstanceAddedSignal(TAGS.CrawlZone):Connect(connectCrawlZone)
CollectionService:GetInstanceRemovedSignal(TAGS.CrawlZone):Connect(function(part)
	local connection = crawlZoneConnections[part]
	if connection then
		connection:Disconnect()
		crawlZoneConnections[part] = nil
	end
	crawlZoneParts[part] = nil
end)

-- ===========================================================================
-- ПЕРСОНАЖ
-- ===========================================================================
local function onCharacterAdded(player, character)
	local state = getState(player)
	state.character = character
	state.crawling = false
	state.lastZoneTouch = 0
	state.inCrawlZone = false

	local humanoid = character:WaitForChild("Humanoid", 10)
	local root = character:WaitForChild("HumanoidRootPart", 10)
	local head = character:WaitForChild("Head", 10)
	state.humanoid = humanoid
	state.root = root
	state.head = head
	if not humanoid or not root then
		return
	end

	humanoid.WalkSpeed = GameConfig.GetWalkSpeed(false, player:GetAttribute(ATTR.Hobbled) == true)
	humanoid.JumpPower = CHAR.JumpPower
	humanoid.MaxHealth = CHAR.Health
	if humanoid.Health > 0 then
		humanoid.Health = CHAR.Health
	end

	character:SetAttribute(ATTR.Crawling, false)
	ensureSpotlight(character, state)
	state.flashlightOn = false
	applyFlashlight(player, state)
	syncCommonAttributes(player, state)

	givePistol(player, character, state)
	-- Шаблон Tools/Pistol создаёт Builder. Если Play стартовал раньше него,
	-- выдаём пистолет повторно, как только шаблон появился.
	if not state.pistolTool then
		task.spawn(function()
			for _ = 1, 6 do
				task.wait(1)
				if state.character ~= character or not character.Parent then
					return
				end
				if state.pistolTool and state.pistolTool.Parent then
					return
				end
				givePistol(player, character, state)
			end
		end)
	end
end

-- ===========================================================================
-- ПОДКЛЮЧЕНИЕ REMOTE
-- ===========================================================================
Net.OnServerEvent("SetCrawl", function(player, want)
	requestCrawl(player, want)
end)

Net.OnServerEvent("Fire", function(player, origin, direction)
	handleFire(player, origin, direction)
end)

Net.OnServerEvent("Flashlight", function(player)
	toggleFlashlight(player)
end)

Net.OnServerEvent("Chalk", function(player, glyph, origin, direction)
	handleChalk(player, glyph, origin, direction)
end)

Net.OnServerEvent("MapRequest", function(player)
	handleMapRequest(player)
end)

-- ===========================================================================
-- BINDABLE ДЛЯ PART 2
-- ===========================================================================
local function bindGiveAmmo()
	local fn = Net.Bindable("GiveAmmo")
	if not fn then
		return
	end
	fn.OnInvoke = function(player, amount)
		if not player or not player:IsA("Player") then
			return false
		end
		local state = getState(player)
		local add = math.clamp(tonumber(amount) or PISTOL.AmmoPerBox, 0, PISTOL.AmmoMax)
		state.ammo = math.clamp(state.ammo + add, 0, PISTOL.AmmoMax)
		player:SetAttribute(ATTR.Ammo, state.ammo)
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Патроны +" .. tostring(add), 2)
		AudioManager.Play3D("PistolReload", state.root)
		return true
	end
end

local function bindGiveBattery()
	local fn = Net.Bindable("GiveBattery")
	if not fn then
		return
	end
	fn.OnInvoke = function(player, amount)
		if not player or not player:IsA("Player") then
			return false
		end
		local state = getState(player)
		local add = math.clamp(tonumber(amount) or 1, 0, 1)
		state.battery = math.clamp(state.battery + add, 0, 1)
		player:SetAttribute(ATTR.Battery, state.battery)
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Батарея заряжена", 2)
		return true
	end
end

local function bindHealPlayer()
	local fn = Net.Bindable("HealPlayer")
	if not fn then
		return
	end
	fn.OnInvoke = function(player, amount)
		if not player or not player:IsA("Player") then
			return false
		end
		local state = getState(player)
		if not state.humanoid or state.humanoid.Health <= 0 then
			return false
		end
		local heal = math.clamp(tonumber(amount) or 25, 0, 100)
		state.humanoid.Health = math.min(state.humanoid.MaxHealth, state.humanoid.Health + heal)
		return true
	end
end

bindGiveAmmo()
bindGiveBattery()
bindHealPlayer()

-- ===========================================================================
-- ИНИЦИАЛИЗАЦИЯ ИГРОКОВ
-- ===========================================================================
local function setupPlayer(player)
	local state = getState(player)
	state.ammo = PISTOL.AmmoStart
	state.ammoReserve = 0
	state.battery = 1
	state.flashlightOn = false
	state.marksPlaced = 0
	player:SetAttribute(ATTR.NotesFound, 0)
	player:SetAttribute(ATTR.HasMap, false)
	player:SetAttribute(ATTR.HasIntel, false)
	player:SetAttribute(ATTR.HasC4, false)
	player:SetAttribute(ATTR.Oxygen, 1)
	player:SetAttribute(ATTR.Bleeding, false)
	player:SetAttribute(ATTR.Hobbled, false)
	player:SetAttribute(ATTR.Poisoned, false)
	player:SetAttribute(ATTR.ChalkGlyph, "arrow")
	player:SetAttribute(ATTR.ChalkCount, 0)
	player:SetAttribute(ATTR.Sector, 0)
	player:SetAttribute(ATTR.SafeZone, true)
	if player:GetAttribute(ATTR.Deployed) == nil then
		player:SetAttribute(ATTR.Deployed, false)
	end
	syncCommonAttributes(player, state)

	player.CharacterAdded:Connect(function(character)
		onCharacterAdded(player, character)
	end)
	if player.Character then
		task.spawn(onCharacterAdded, player, player.Character)
	end
	player:GetAttributeChangedSignal(ATTR.Hobbled):Connect(function()
		local current = playerStates[player]
		if current and current.humanoid then
			current.humanoid.WalkSpeed = GameConfig.GetWalkSpeed(current.crawling, player:GetAttribute(ATTR.Hobbled) == true)
		end
	end)

	player.CharacterRemoving:Connect(function()
		local current = playerStates[player]
		if current then
			current.character = nil
			current.humanoid = nil
			current.root = nil
			current.head = nil
			current.spotlight = nil
			current.pistolTool = nil
			current.crawling = false
		end
	end)
end

for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(setupPlayer, player)
end
Players.PlayerAdded:Connect(setupPlayer)
Players.PlayerRemoving:Connect(function(player)
	playerStates[player] = nil
end)

-- ===========================================================================
-- ГЛАВНЫЙ ЦИКЛ СЕРВЕРА
-- ===========================================================================
RunService.Heartbeat:Connect(function(dt)
	for player, state in pairs(playerStates) do
		if state.character and state.humanoid then
			updateFlashlight(player, state, dt)
			-- Низкий лаз: сервер держит ползание, клиент не может «встать» обманом.
			local inZone = state.root ~= nil and isInsideCrawlZone(state.root.Position)
				or (os.clock() - state.lastZoneTouch) < 0.45
			state.inCrawlZone = inZone
			if inZone and not state.crawling then
				applyCrawl(player, state, true, true)
			end
			-- Страховка от застревания: если персонаж ползёт вне лаза, встать он
			-- всё равно сможет только по запросу клиента (клавиша C).
			if state.crawling and state.character:GetAttribute(ATTR.Crawling) ~= true then
				state.character:SetAttribute(ATTR.Crawling, true)
			end
		end
	end
end)

refreshCrawlZones()

warn("[EquipmentSystem] готов, игроков в сессии: " .. tostring(#Players:GetPlayers()))
