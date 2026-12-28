--!nonstrict
--[[
	TrapSystem — восемь исторических ловушек туннелей Кути.
	Путь в Explorer: ServerScriptService/TrapSystem (Script)

	Модели ловушек создаёт Builder (ServerStorage/Traps), расставляет MapGenerator
	по ярусам и метит тегом Trap. У каждой модели есть деталь Trigger с
	атрибутом TrapTrigger, поэтому попадание определяется и по Touched, и по
	геометрической близости (Touched на быстром шаге ненадёжен).

	Ловушки (GameConfig.Traps):
	1 Trap_PunjiPit          — пунджи-яма: 18 урона, кровотечение, хромота, 4 нажатия на «выбраться»;
	2 Trap_BambooWhip        — бамбуковый хлыст: 24 урона, но ползком (C) не задевает;
	3 Trap_SpikedPendulum    — шипастый маятник: качается и бьёт на 30;
	4 Trap_TripwireGrenade   — растяжка с гранатой: 1.2 с фитиль, 65 урона в радиусе 14;
	5 Trap_CartridgeSpike    — патрон-шип в ногу: 14 урона + хромота 25 с;
	6 Trap_SpiderHole        — паучий люк: 8 урона, 35% шанс засады вьетконговца;
	7 Trap_BambooViper       — бамбуковая гадюка: 6 урона + яд 15 с;
	8 Trap_FalseCollapse     — ложный обвал: 10 урона и проход перекрыт 12 с.

	Урон и тайминги берутся ТОЛЬКО из GameConfig.Traps — правила в одном месте.
]]

local CollectionService = game:GetService("CollectionService")
local Debris = game:GetService("Debris")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local ServerStorage = game:GetService("ServerStorage")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local ATTR = GameConfig.Attributes
local TAGS = GameConfig.Tags
local TRAPS = GameConfig.Traps

local trapState = {} -- [model] = { cooldown = number, presses = {} }
local playerImmunity = {} -- [player] = os.clock()
local pendulumRunning = {}

-- ===========================================================================
-- СЛУЖЕБНОЕ
-- ===========================================================================
local function isDeployed(player)
	return player:GetAttribute(ATTR.Deployed) == true
end

local function humanoidOf(player)
	local character = player.Character
	return character and character:FindFirstChildOfClass("Humanoid") or nil
end

local function rootOf(player)
	local character = player.Character
	return character and character:FindFirstChild("HumanoidRootPart") or nil
end

local function applyState(player, attribute, seconds)
	player:SetAttribute(attribute, true)
	task.delay(seconds, function()
		if player.Parent then
			player:SetAttribute(attribute, false)
		end
	end)
end

local function shake(player, strength, duration)
	if player.Parent then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Shake, strength, duration)
	end
end

local function hurt(player, damage, force)
	local humanoid = humanoidOf(player)
	if not humanoid or humanoid.Health <= 0 then
		return false
	end
	humanoid:TakeDamage(math.max(1, damage))
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Hurt, math.clamp(damage / 60, 0.2, 1))
	shake(player, (force or 1) * 1.2, 0.45)
	return true
end

local function reportNoise(position, radius)
	Workspace:SetAttribute("NoisePosition", position)
	Workspace:SetAttribute("NoiseRadius", radius)
	Workspace:SetAttribute("NoiseTime", os.clock())
end

local function stateOf(trap)
	if not trapState[trap] then
		trapState[trap] = { cooldown = 0, presses = {} }
	end
	return trapState[trap]
end

local function canTrigger(trap, player)
	local state = stateOf(trap)
	if os.clock() < state.cooldown then
		return false
	end
	local immunity = playerImmunity[player] or 0
	if os.clock() - immunity < 2 then
		return false
	end
	return true
end

local function markTriggered(trap, player, cooldown)
	local state = stateOf(trap)
	state.cooldown = os.clock() + (cooldown or 6)
	playerImmunity[player] = os.clock()
end

local function triggerPartOf(trap)
	local trigger = trap:FindFirstChild("Trigger", true)
	if trigger and trigger:IsA("BasePart") then
		return trigger
	end
	return nil
end

-- ===========================================================================
-- 1. ПУНДЖИ-ЯМА
-- ===========================================================================
local function setupEscapePrompt(trap)
	local anchor = trap:FindFirstChild("EscapeAnchor", true)
	if not anchor or not anchor:IsA("BasePart") then
		return
	end
	if anchor:FindFirstChildOfClass("ProximityPrompt") then
		return
	end
	local prompt = Instance.new("ProximityPrompt")
	prompt.ActionText = "Выбраться из ямы"
	prompt.ObjectText = "Пунджи"
	prompt.HoldDuration = 0.25
	prompt.MaxActivationDistance = 8
	prompt.RequiresLineOfSight = false
	prompt.Parent = anchor
	prompt.Triggered:Connect(function(player)
		if not isDeployed(player) then
			return
		end
		local state = stateOf(trap)
		state.presses[player] = (state.presses[player] or 0) + 1
		local need = TRAPS.PunjiPit.EscapePrompts
		AudioManager.Play3D("FootstepMud", anchor)
		if state.presses[player] >= need then
			state.presses[player] = 0
			player:SetAttribute(ATTR.Bleeding, false)
			player:SetAttribute(ATTR.Hobbled, false)
			Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Ты вытащил ногу из пунджи", 2.5)
		else
			Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message,
				string.format("Ещё %d раз(а) — и выберешься", need - state.presses[player]), 1.5)
		end
	end)
end

local function punjiPit(trap, player)
	local data = TRAPS.PunjiPit
	hurt(player, data.Damage, 1.4)
	AudioManager.Play3D("TrapPunjiHit", trap:FindFirstChild("FragileLid", true) or trap)
	applyState(player, ATTR.Bleeding, data.BleedSeconds)
	applyState(player, ATTR.Hobbled, data.BleedSeconds + 8)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Пунджи! Нога пробита — нужна помощь или 4 рывка", 4)
	reportNoise(trap:GetPivot().Position, 30)

	local lid = trap:FindFirstChild("FragileLid", true)
	if lid and lid:IsA("BasePart") then
		lid.CanCollide = false
		lid.Transparency = 1
	end
	setupEscapePrompt(trap)
end

-- ===========================================================================
-- 2. БАМБУКОВЫЙ ХЛЫСТ
-- ===========================================================================
local function bambooWhip(trap, player)
	local data = TRAPS.BambooWhip
	local arm = trap:FindFirstChild("WhipArm", true)
	if arm and arm:IsA("BasePart") then
		local original = arm.CFrame
		TweenService:Create(arm, TweenInfo.new(0.18, Enum.EasingStyle.Quad), {
			CFrame = original * CFrame.Angles(math.rad(-38), 0, 0),
		}):Play()
		task.delay(0.35, function()
			if arm.Parent then
				TweenService:Create(arm, TweenInfo.new(0.6, Enum.EasingStyle.Quad), { CFrame = original }):Play()
			end
		end)
	end
	AudioManager.Play3D("TrapBambooWhip", trap)

	if player:GetAttribute(ATTR.Crawling) == true and data.SafeIfCrawling then
		Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Хлыст прошёл над спиной — ползком безопасно", 2.5)
		return
	end
	hurt(player, data.Damage, 1.6)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Бамбуковый хлыст рассекает воздух", 2.5)
	reportNoise(trap:GetPivot().Position, 40)
end

-- ===========================================================================
-- 3. ШИПАСТЫЙ МАЯТНИК
-- ===========================================================================
local function startPendulum(trap)
	if pendulumRunning[trap] then
		return
	end
	pendulumRunning[trap] = true
	local ball = trap:FindFirstChild("SpikedBall", true)
	local mount = trap:FindFirstChild("Pivot_Mount", true)
	if not ball or not ball:IsA("BasePart") or not mount or not mount:IsA("BasePart") then
		return
	end
	local center = mount.Position
	task.spawn(function()
		while trap.Parent and ball.Parent do
			local angle = math.rad(62)
			local radius = 4.4
			local target = CFrame.new(center + Vector3.new(math.sin(angle) * radius, -math.cos(angle) * radius + 3.6, 0))
			local tween = TweenService:Create(ball, TweenInfo.new(1.4, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), { CFrame = target })
			tween:Play()
			tween.Completed:Wait()
			if not (trap.Parent and ball.Parent) then
				break
			end
			local back = CFrame.new(center + Vector3.new(-math.sin(angle) * radius, -math.cos(angle) * radius + 3.6, 0))
			local tween2 = TweenService:Create(ball, TweenInfo.new(1.4, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), { CFrame = back })
			tween2:Play()
			tween2.Completed:Wait()
		end
		pendulumRunning[trap] = nil
	end)
end

local function spikedPendulum(trap, player)
	local data = TRAPS.SpikedPendulum
	hurt(player, data.Damage, 2)
	AudioManager.Play3D("TrapPendulum", trap)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Шипастый маятник задел плечо", 2.5)
	reportNoise(trap:GetPivot().Position, 45)
end

-- ===========================================================================
-- 4. РАСТЯЖКА С ГРАНАТОЙ
-- ===========================================================================
local function tripwireGrenade(trap, player)
	local data = TRAPS.TripwireGrenade
	AudioManager.Play3D("TrapTripwireBow", trap)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Растяжка! Ложись!", 2)
	local state = stateOf(trap)
	if state.fuse then
		return
	end
	state.fuse = true

	task.delay(data.FuseSeconds, function()
		if not trap.Parent then
			return
		end
		local position = trap:GetPivot().Position
		AudioManager.Play3D("TrapExplosion", trap)
		reportNoise(position, data.NoiseRadius)
		for _, other in ipairs(Players:GetPlayers()) do
			local root = rootOf(other)
			if root and isDeployed(other) then
				local distance = (root.Position - position).Magnitude
				if distance <= data.ExplosionRadius then
					local falloff = 1 - (distance / data.ExplosionRadius) * 0.65
					hurt(other, data.Damage * falloff, 3)
					if distance < 6 then
						applyState(other, ATTR.Hobbled, 12)
					end
				end
			end
		end
		for _, player2 in ipairs(Players:GetPlayers()) do
			if isDeployed(player2) then
				shake(player2, 3, 1.2)
			end
		end
		trap:Destroy()
	end)
end

-- ===========================================================================
-- 5. ПАТРОН-ШИП
-- ===========================================================================
local function cartridgeSpike(trap, player)
	local data = TRAPS.CartridgeSpike
	hurt(player, data.Damage, 1)
	AudioManager.Play3D("TrapCartridge", trap)
	applyState(player, ATTR.Hobbled, data.HobbleSeconds)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Патрон-шип пробил ботинок. Хромаешь.", 3)
end

-- ===========================================================================
-- 6. ПАУЧИЙ ЛЮК (ЗАСАДА)
-- ===========================================================================
local function spiderHole(trap, player)
	local data = TRAPS.SpiderHole
	hurt(player, data.Damage, 0.8)
	AudioManager.Play3D("TrapSpiderHole", trap)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Из-под люка что-то шевелится", 2.5)

	local hatch = trap:FindFirstChild("Hatch", true)
	if hatch and hatch:IsA("BasePart") then
		hatch.CFrame = hatch.CFrame * CFrame.Angles(math.rad(-72), 0, 0)
	end

	if math.random() < data.AmbushChance then
		local enemies = ServerStorage:FindFirstChild("Enemies")
		local template = enemies and enemies:FindFirstChild("NPC_Vietcong_Scout")
		local root = rootOf(player)
		if template and root then
			local ambush = template:Clone()
			local direction = root.CFrame.LookVector * -1
			local spawnPosition = trap:GetPivot().Position + direction * 6
			ambush:PivotTo(CFrame.lookAt(Vector3.new(spawnPosition.X, trap:GetPivot().Position.Y + 3, spawnPosition.Z), root.Position))
			local generated = Workspace:FindFirstChild("Map_Generated")
			ambush.Parent = generated or Workspace
			ambush:SetAttribute("Ambush", true)
			CollectionService:AddTag(ambush, TAGS.Enemy)
			AudioManager.Play3D("VietcongAlert", ambush:FindFirstChild("Torso") or trap)
			Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "ЗАСАДА! Вьетконговец из-под пола!", 3)
		end
	end
end

-- ===========================================================================
-- 7. БАМБУКОВАЯ ГАДЮКА
-- ===========================================================================
local function bambooViper(trap, player)
	local data = TRAPS.BambooViper
	hurt(player, data.Damage, 0.6)
	AudioManager.Play3D("TrapViper", trap)
	applyState(player, ATTR.Poisoned, data.PoisonSeconds)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Гадюка укусила. Яд в крови.", 3)
end

-- ===========================================================================
-- 8. ЛОЖНЫЙ ОБВАЛ
-- ===========================================================================
local function falseCollapse(trap, player)
	local data = TRAPS.FalseCollapse
	hurt(player, data.Damage, 1.8)
	AudioManager.Play3D("TrapCollapse", trap)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Обвал! Проход перекрыт на 12 секунд", 3)
	reportNoise(trap:GetPivot().Position, 70)

	local pivot = trap:GetPivot()
	local blocker = Instance.new("Part")
	blocker.Name = "CollapseBlocker"
	blocker.Size = Vector3.new(7.4, 7, 1.6)
	blocker.CFrame = CFrame.new(pivot.Position + Vector3.new(0, 3, 0))
	blocker.Anchored = true
	blocker.CanCollide = true
	blocker.Color = Color3.fromRGB(42, 34, 24)
	blocker.Material = Enum.Material.Ground
	blocker.Parent = Workspace:FindFirstChild("Effects") or Workspace
	Debris:AddItem(blocker, data.BlockSeconds)
	for _, other in ipairs(Players:GetPlayers()) do
		if isDeployed(other) then
			shake(other, 1.4, 0.8)
		end
	end
end

-- ===========================================================================
-- МАРШРУТИЗАЦИЯ ПО ТИПУ
-- ===========================================================================
local HANDLERS = {
	PunjiPit = punjiPit,
	BambooWhip = bambooWhip,
	SpikedPendulum = spikedPendulum,
	TripwireGrenade = tripwireGrenade,
	CartridgeSpike = cartridgeSpike,
	SpiderHole = spiderHole,
	BambooViper = bambooViper,
	FalseCollapse = falseCollapse,
}

local function onTrapTouched(trap, hit)
	local character = hit and hit.Parent
	if not character then
		return
	end
	local player = Players:GetPlayerFromCharacter(character)
	if not player or not isDeployed(player) then
		return
	end
	local trapType = trap:GetAttribute(ATTR.TrapType) or trap:GetAttribute("TrapType")
	local handler = HANDLERS[trapType]
	if not handler then
		return
	end
	if not canTrigger(trap, player) then
		return
	end
	markTriggered(trap, player, 6)
	handler(trap, player)
end

local function bindTrap(trap)
	if not trap:IsA("Model") then
		return
	end
	if trapState[trap] and trapState[trap].bound then
		return
	end
	local state = stateOf(trap)
	state.bound = true

	local trigger = triggerPartOf(trap)
	if trigger then
		trigger.CanTouch = true
		trigger.CanCollide = false
		trigger.CanQuery = false
		trigger.Transparency = 1
		trigger.Touched:Connect(function(hit)
			onTrapTouched(trap, hit)
		end)
	end

	local trapType = trap:GetAttribute("TrapType")
	if trapType == "SpikedPendulum" then
		startPendulum(trap)
	elseif trapType == "PunjiPit" then
		setupEscapePrompt(trap)
	end
end

for _, trap in ipairs(CollectionService:GetTagged(TAGS.Trap)) do
	bindTrap(trap)
end
CollectionService:GetInstanceAddedSignal(TAGS.Trap):Connect(bindTrap)
CollectionService:GetInstanceRemovedSignal(TAGS.Trap):Connect(function(trap)
	trapState[trap] = nil
	pendulumRunning[trap] = nil
end)

-- ===========================================================================
-- ГЕОМЕТРИЧЕСКАЯ СТРАХОВКА
-- ===========================================================================
-- Touched не срабатывает, если игрок проскочил триггер за один кадр или стоит
-- в нём неподвижно. Раз в 0.2 с проверяем близость к триггеру по расстоянию.
task.spawn(function()
	while true do
		task.wait(0.2)
		for _, trap in ipairs(CollectionService:GetTagged(TAGS.Trap)) do
			local trigger = triggerPartOf(trap)
			if trigger then
				for _, player in ipairs(Players:GetPlayers()) do
					if isDeployed(player) then
						local root = rootOf(player)
						if root then
							local localPosition = trigger.CFrame:PointToObjectSpace(root.Position)
							local half = trigger.Size / 2
							if math.abs(localPosition.X) < half.X + 0.6
								and math.abs(localPosition.Z) < half.Z + 0.6
								and math.abs(localPosition.Y) < half.Y + 1.2 then
								onTrapTouched(trap, root)
							end
						end
					end
				end
			end
		end
	end
end)

Players.PlayerRemoving:Connect(function(player)
	playerImmunity[player] = nil
end)

warn("[TrapSystem] готов: 8 типов ловушек активно")
