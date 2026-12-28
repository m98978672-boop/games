-- ServerScriptService/TrapSystem (Script)
-- Активирует ловушки-куклы из ServerStorage/Traps, расставленные MapGenerator в Workspace/Map_Runtime:
-- punji-яма с кровотечением, бамбуковый хлыст (проползание на C), шипастый маятник, растяжка с гранатой,
-- трубка-патрон в ногу (хромота), люк-засада SpiderHole, падающая змея (яд), ложный обвал с балками.
-- Срабатывания только по HumanoidRootPart высаженных живых игроков; кровотечение/яд снимает бинт (EquipmentSystem).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local TweenService = game:GetService("TweenService")
local ProximityPromptService = game:GetService("ProximityPromptService")

local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Bindables = ServerStorage:WaitForChild("Bindables")
local Notify = Remotes:WaitForChild("Notify")
local PlaySoundRemote = Remotes:WaitForChild("PlaySound")
local CameraShakeRemote = Remotes:WaitForChild("CameraShake")
local JumpscareRemote = Remotes:WaitForChild("Jumpscare")
local NoiseEvent = Bindables:WaitForChild("NoiseEvent")

local function sound(name, position)
	PlaySoundRemote:FireAllClients(name, position)
end
local function notify(p, text)
	Notify:FireClient(p, text)
end
local function shake(p, intensity, duration)
	CameraShakeRemote:FireClient(p, intensity, duration)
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
	emitter.Lifetime = NumberRange.new(0.6, 1.4)
	emitter.Speed = NumberRange.new(1, 5)
	emitter.SpreadAngle = Vector2.new(180, 180)
	emitter.LightInfluence = 0
	emitter.Parent = part
	emitter:Emit(count or 12)
	task.delay(2.5, function() if part.Parent then part:Destroy() end end)
end

local function blastFX(position)
	burstFX(position, Color3.fromRGB(210, 160, 100), 22, 1.2)
	burstFX(position, Color3.fromRGB(70, 65, 60), 18, 1.8)
	local ball = Instance.new("Part")
	ball.Shape = Enum.PartType.Ball
	ball.Name = "BlastBall"
	ball.Anchored = true
	ball.CanCollide = false
	ball.CanTouch = false
	ball.CanQuery = false
	ball.CastShadow = false
	ball.Material = Enum.Material.Neon
	ball.Color = Color3.fromRGB(255, 170, 80)
	ball.Transparency = 0.35
	ball.Size = Vector3.one * 2
	ball.Position = position
	ball.Parent = workspace
	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(255, 175, 90)
	light.Range = 34
	light.Brightness = 6
	light.Parent = ball
	TweenService:Create(ball, TweenInfo.new(0.4, Enum.EasingStyle.Quad, Enum.EasingDirection.Out),
		{Size = Vector3.one * 13, Transparency = 1}):Play()
	task.delay(0.5, function() if ball.Parent then ball:Destroy() end end)
end


local function characterOf(player)
	local ch = player and player.Character
	if not ch then return nil, nil end
	local hum = ch:FindFirstChildOfClass("Humanoid")
	local root = ch:FindFirstChild("HumanoidRootPart")
	if not hum or not root or hum.Health <= 0 then return nil, nil end
	return hum, root
end

local function playerOfHit(hit)
	if hit.Name ~= "HumanoidRootPart" then return nil end
	local character = hit:FindFirstAncestorOfClass("Model")
	if not character then return nil end
	local player = Players:GetPlayerFromCharacter(character)
	if not player or not player:GetAttribute("Deployed") then return nil end
	return player
end

local function isCrawling(player)
	local ch = player.Character
	return ch ~= nil and ch:GetAttribute("Crawling") == true
end

-- кулдауны: конкретная ловушка + игрок
local cds = {}
local function ready(model, player, seconds)
	local byPlayer = cds[model]
	if not byPlayer then byPlayer = {}; cds[model] = byPlayer end
	local untilT = byPlayer[player] or 0
	if os.clock() < untilT then return false end
	byPlayer[player] = os.clock() + seconds
	return true
end

-- кровотечение / яд (тикают здесь, снимает бинт EquipmentSystem или истечение срока)
local bleedUntil, poisonUntil = {}, {}
local function setBleeding(player, seconds)
	bleedUntil[player] = os.clock() + seconds
	player:SetAttribute("Bleeding", true)
end
local function setPoisoned(player, seconds)
	poisonUntil[player] = os.clock() + seconds
	player:SetAttribute("Poisoned", true)
end

task.spawn(function()
	while true do
		task.wait(1)
		local now = os.clock()
		for _, p in ipairs(Players:GetPlayers()) do
			local hum = p.Character and p.Character:FindFirstChildOfClass("Humanoid")
			if hum and hum.Health > 0 and p:GetAttribute("Deployed") then
				if p:GetAttribute("Bleeding") then
					if bleedUntil[p] and now < bleedUntil[p] then
						hum:TakeDamage(2)
					else
						p:SetAttribute("Bleeding", false)
						bleedUntil[p] = nil
					end
				end
				if p:GetAttribute("Poisoned") then
					if poisonUntil[p] and now < poisonUntil[p] then
						hum:TakeDamage(3)
					else
						p:SetAttribute("Poisoned", false)
						poisonUntil[p] = nil
					end
				end
			end
		end
	end
end)

local function damage(player, amount)
	local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if hum and hum.Health > 0 then hum:TakeDamage(amount) end
end

---------------------------------------------------------------- ОБЩИЕ КОНСТРУКТОРЫ
local function watchTrigger(model, onTouch)
	local trigger = model.PrimaryPart
	if not trigger or not trigger:IsA("BasePart") then return end
	trigger.CanTouch = true
	trigger.Touched:Connect(function(hit)
		local player = playerOfHit(hit)
		if player then onTouch(player, model, trigger) end
	end)
	return trigger
end

local function findPart(model, name)
	for _, d in ipairs(model:GetDescendants()) do
		if d:IsA("BasePart") and d.Name == name then return d end
	end
	return nil
end

---------------------------------------------------------------- ЛОВУШКИ
local traps = {}

-- яма с кольями: падение, кровотечение, подсказка «выбраться»
traps.Trap_PunjiPit = function(model)
	local cover = findPart(model, "Cover")
	if cover then
		local prompt = cover:FindFirstChildOfClass("ProximityPrompt")
		if not prompt then
			prompt = Instance.new("ProximityPrompt")
			prompt.ActionText = "Выбраться"
			prompt.ObjectText = "Колья под крышкой"
			prompt.HoldDuration = 1.2
			prompt.MaxActivationDistance = 9
			prompt.RequiresLineOfSight = false
			prompt:SetAttribute("ItemId", "TrapEscape")
			prompt.Parent = cover
		end
	end
	watchTrigger(model, function(player, m, trigger)
		if isCrawling(player) then return end -- ползком по крышке — безопасно
		if not ready(m, player, 2) then return end
		local _, root = characterOf(player)
		damage(player, 30)
		setBleeding(player, 25)
		sound("Trap_PunjiPit", trigger.Position)
		burstFX(trigger.Position + Vector3.new(0, 1, 0), Color3.fromRGB(120, 25, 20), 10, 0.5)
		shake(player, 0.8, 0.5)
		notify(player, "КОЛЬЯ! Кровотечение — перевяжись и выбирайся [E]")
		NoiseEvent:Fire(root.Position, 50)
	end)
end

-- бамбуковый хлыст на нити: под ним только ползком
traps.Trap_BambooWhip = function(model)
	watchTrigger(model, function(player, m, trigger)
		if isCrawling(player) then return end
		if not ready(m, player, 1.5) then return end
		damage(player, 22)
		setBleeding(player, 10)
		sound("Trap_BambooWhip", trigger.Position)
		shake(player, 0.7, 0.4)
		notify(player, "Хлыст! Ползи [C] под нитью")
	end)
end

-- шипастый маятник: качается на WeldConstraint к Pivot (покачивание у ярусов 2-3)
traps.Trap_SpikedPendulum = function(model)
	local pivot = findPart(model, "Pivot")
	local log = findPart(model, "Log")
	if pivot and log then
		local function weld(part0, part1)
			if not part1 then return end
			part1.Anchored = true
			local w = Instance.new("WeldConstraint")
			w.Part0 = part0
			w.Part1 = part1
			w.Parent = part0
		end
		weld(pivot, findPart(model, "Arm"))
		weld(pivot, log)
		for _, d in ipairs(log:GetDescendants()) do
			if d:IsA("BasePart") then weld(log, d) end
		end
		-- шипы, приваренные дочерними к Log в кукле, могут лежать рядом — приварим все Spike модели к Log
		for _, d in ipairs(model:GetDescendants()) do
			if d:IsA("BasePart") and d.Name == "Spike" and d.Parent == model then weld(log, d) end
		end

		pivot.Anchored = true
		local baseCF = pivot.CFrame
		local tween = TweenService:Create(pivot,
			TweenInfo.new(1.45, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true),
			{CFrame = baseCF * CFrame.Angles(math.rad(38), 0, 0)})
		tween:Play()
		model.Destroying:Connect(function() tween:Cancel() end)

		log.CanTouch = true
		log.Touched:Connect(function(hit)
			local player = playerOfHit(hit)
			if not player or not ready(model, player, 1.5) then return end
			damage(player, 28)
			setBleeding(player, 12)
			sound("Trap_SpikedPendulum", log.Position)
			shake(player, 0.8, 0.45)
			notify(player, "Шипастое бревно!")
		end)
	end
end

-- растяжка с гранатой: звон скобы 1.2 сек — успеть отбежать
traps.Trap_TripwireGrenade = function(model)
	local armed = false
	local trigger = watchTrigger(model, function(player, m, trig)
		if armed then return end
		armed = true
		trig.CanTouch = false
		local pos = trig.Position
		task.spawn(function()
			for _ = 1, 5 do
				if not model.Parent then return end
				sound("Trap_TripwireGrenade", pos)
				task.wait(0.24)
			end
			sound("GrenadeBlast", pos)
			blastFX(pos)
			NoiseEvent:Fire(pos, 130, "Big")
			for _, p in ipairs(Players:GetPlayers()) do
				if p:GetAttribute("Deployed") then
					local _, root = characterOf(p)
					if root then
						local dist = (root.Position - pos).Magnitude
						if dist < 20 then
							local dmg = math.max(8, 70 * (1 - dist / 20))
							damage(p, dmg)
							shake(p, math.clamp(1.4 - dist / 20, 0.3, 1.4), 0.6)
						end
					end
				end
			end
		end)
	end)
end

-- скрытая трубка с патроном в ногу: хромота на 20 секунд
traps.Trap_CartridgeSpike = function(model)
	watchTrigger(model, function(player, m, trigger)
		if not ready(m, player, 3) then return end
		damage(player, 15)
		setBleeding(player, 12)
		player:SetAttribute("SpeedMultiplier", 0.55)
		task.delay(20, function()
			if player.Parent and player:GetAttribute("SpeedMultiplier") == 0.55 then
				player:SetAttribute("SpeedMultiplier", 1)
			end
		end)
		sound("Trap_CartridgeSpike", trigger.Position)
		shake(player, 0.6, 0.4)
		notify(player, "Патрон в ногу! Хромаешь 20 сек — бинт поможет")
	end)
end

-- люк-засада: скример, урон, шум привлекает врагов
traps.Trap_SpiderHole = function(model)
	watchTrigger(model, function(player, m, trigger)
		if not ready(m, player, 8) then return end
		JumpscareRemote:FireClient(player, "Trap", 0.8)
		sound("Trap_SpiderHole", trigger.Position)
		shake(player, 0.9, 0.5)
		damage(player, 10)
		-- «SpiderHole»: вьетконговцы услышали шум и прислали разведчика;
		-- EnemyAI сам подхватит модель из Map_Runtime по имени со словом Scout
		local enemiesFolder = ServerStorage:FindFirstChild("Enemies")
		local scoutTpl = enemiesFolder and enemiesFolder:FindFirstChild("NPC_Vietcong_Scout")
		if scoutTpl then
			local scout = scoutTpl:Clone()
			scout:PivotTo(CFrame.new(trigger.Position + Vector3.new(0, math.random(4, 6), 0)))
			scout.Parent = workspace:FindFirstChild("Map_Runtime") or workspace
		end
		NoiseEvent:Fire(trigger.Position, 60)
		notify(player, "Люк захлопнулся под тобой!")
	end)
end

-- падающая змея над лазом: 15 сек яда
traps.Trap_BambooViper = function(model)
	watchTrigger(model, function(player, m, trigger)
		if not ready(m, player, 5) then return end
		damage(player, 8)
		setPoisoned(player, 15)
		sound("Trap_BambooViper", trigger.Position)
		shake(player, 0.5, 0.4)
		notify(player, "Змея укусила! Яд 15 сек — бинт вытягивает (медик быстрее)")
	end)
end

-- ложный обвал: приманка роняет балки и заваливает проход
traps.Trap_FalseCollapse = function(model)
	local triggered = false
	watchTrigger(model, function(player, m, trigger)
		if triggered then return end
		triggered = true
		trigger.CanTouch = false
		local pos = trigger.Position
		sound("Trap_FalseCollapse", pos)
		burstFX(pos + Vector3.new(0, 3, 0), Color3.fromRGB(120, 100, 70), 24, 1.6)
		NoiseEvent:Fire(pos, 110, "Big")
		for _, p in ipairs(Players:GetPlayers()) do
			if p:GetAttribute("Deployed") then
				local _, root = characterOf(p)
				if root and (root.Position - pos).Magnitude < 30 then
					shake(p, 1.1, 0.7)
				end
			end
		end
		for _, d in ipairs(model:GetDescendants()) do
			if d:IsA("BasePart") and d.Name == "Beam" then
				d.Anchored = false
				d.CanCollide = true
				d.AssemblyLinearVelocity = Vector3.new(0, -3, 0)
			end
		end
		for _, p in ipairs(Players:GetPlayers()) do
			if p:GetAttribute("Deployed") then
				local _, root = characterOf(p)
				if root and (root.Position - pos).Magnitude < 8 then
					damage(p, 30)
					notify(p, "Обвал! Балки перекрыли проход")
				end
			end
		end
	end)
end

---------------------------------------------------------------- РЕГИСТРАЦИЯ
local processed = setmetatable({}, {__mode = "k"})

local function setupModel(model)
	if processed[model] then return end
	local trapType = model:GetAttribute("TrapType")
	local fn = trapType and traps[trapType]
	if not fn then return end
	processed[model] = true
	local ok, err = pcall(fn, model)
	if not ok then
		warn("[TrapSystem] Ошибка установки " .. tostring(trapType) .. ": " .. tostring(err))
	end
end

local runtime = workspace:WaitForChild("Map_Runtime", 30)
if runtime then
	for _, d in ipairs(runtime:GetDescendants()) do
		if d:IsA("Model") then setupModel(d) end
	end
	runtime.DescendantAdded:Connect(function(d)
		if d:IsA("Model") then setupModel(d) end
	end)
end

-- побег из punji-ямы: поднять игрока за край
ProximityPromptService.PromptTriggered:Connect(function(prompt, player)
	if prompt:GetAttribute("ItemId") ~= "TrapEscape" then return end
	local _, root = characterOf(player)
	if not root then return end
	local model = prompt.Parent and prompt.Parent:FindFirstAncestorOfClass("Model")
	if not model then return end
	local pivot = model:GetPivot()
	if (root.Position - pivot.Position).Magnitude > 10 then return end
	local target = pivot.Position + pivot.LookVector * 4 + Vector3.new(0, 3, 0)
	root.CFrame = CFrame.new(target, target + pivot.LookVector)
	notify(player, "Выбрался! Перевяжись поскорее")
end)

print("[TrapSystem] Готов: ловушки активируются при расстановке MapGenerator")
