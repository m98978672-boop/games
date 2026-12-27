--!strict
-- Серверная авторитетная система восьми ловушек Кути + legacy Trap_Tripwire.
-- Uron, фузы, статус-effects и обезвреживание выполняются только на сервере.
-- TrapTriggered содержит только данные для клиентских эффектов TrapController.
local Players = game:GetService("Players")
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local ServerScriptService = game:GetService("ServerScriptService")
local Services: any = nil
local directServices = ServerScriptService:FindFirstChild("Services")
local gameServer = ServerScriptService:FindFirstChild("GameServer")
if directServices ~= nil and directServices:IsA("Folder") then
	Services = directServices :: Folder
elseif gameServer ~= nil and gameServer:FindFirstChild("Services") ~= nil then
	Services = gameServer:WaitForChild("Services") :: Folder
else
	Services = script.Parent.Parent:WaitForChild("Services") :: Folder
end
local PlayerState = require(Services:WaitForChild("PlayerState"))
local TrapModels = require(script.Parent:WaitForChild("TrapModels"))

local TrapSystem = {}
local T = Config.STAGE6.traps
local S3 = Config.STAGE3

local bound: { [Instance]: boolean } = {}
local originals: { [BasePart]: { transparency: number, canCollide: boolean, cframe: CFrame } } = {}
local lastTrigger: { [Instance]: { [number]: number } } = {}
local trapped: { [Instance]: { [number]: boolean } } = {}
local generations: { [Instance]: number } = {}
local initialized = false
local EnemyService: any = nil
local MonsterService: any = nil

export type MatchApi = {
	onMatchStart: (callback: (roster: { any }, mode: Config.LobbyMode) -> ()) -> (),
	onMatchEnd: (callback: () -> ()) -> (),
}

local TAG_TO_KEY = {
	Trap_PunjiPit = "punji",
	Trap_BambooWhip = "bambooWhip",
	Trap_SpikedPendulum = "pendulum",
	Trap_TripwireGrenade = "tripwireGrenade",
	Trap_Tripwire = "legacyTripwire",
	Trap_CartridgeSpike = "cartridgeSpike",
	Trap_SpiderHole = "spiderHole",
	Trap_BambooViper = "bambooViper",
	Trap_FalseCollapse = "falseCollapse",
}

local TYPE_TO_KEY = {
	PunjiPit = "punji",
	BambooWhip = "bambooWhip",
	SpikedPendulum = "pendulum",
	TripwireGrenade = "tripwireGrenade",
	Tripwire = "legacyTripwire",
	CartridgeSpike = "cartridgeSpike",
	SpiderHole = "spiderHole",
	BambooViper = "bambooViper",
	FalseCollapse = "falseCollapse",
}

local DISPLAY_NAME = {
	punji = "PunjiPit",
	bambooWhip = "BambooWhip",
	pendulum = "SpikedPendulum",
	tripwireGrenade = "TripwireGrenade",
	legacyTripwire = "Tripwire",
	cartridgeSpike = "CartridgeSpike",
	spiderHole = "SpiderHole",
	bambooViper = "BambooViper",
	falseCollapse = "FalseCollapse",
}

local function definition(key: string): { [string]: any }
	if key == "legacyTripwire" then
		return {
			damage = T.tripwireGrenade.damage,
			radius = 10,
			fuseSeconds = 0,
			defuseHoldTime = S3.defuseHoldTime,
			rearmSeconds = S3.traps.tripwire.rearmSeconds,
			enabled = true,
		}
	end
	local mapped: { [string]: any } = {
		punji = T.punji,
		bambooWhip = T.bambooWhip,
		pendulum = T.pendulum,
		tripwireGrenade = T.tripwireGrenade,
		cartridgeSpike = T.cartridgeSpike,
		spiderHole = T.spiderHole,
		bambooViper = T.bambooViper,
		falseCollapse = T.falseCollapse,
	}
	return mapped[key] or T.punji
end

local function definitionKey(model: Instance): string?
	local rawType = model:GetAttribute("TrapType")
	if typeof(rawType) == "string" and TYPE_TO_KEY[rawType :: string] ~= nil then
		return TYPE_TO_KEY[rawType :: string]
	end
	for tag, key in pairs(TAG_TO_KEY) do
		if CollectionService:HasTag(model, tag) then return key end
	end
	for _, descendant in ipairs(model:GetDescendants()) do
		for tag, key in pairs(TAG_TO_KEY) do
			if CollectionService:HasTag(descendant, tag) then return key end
		end
	end
	return nil
end

local function resolveModel(instance: Instance): Model?
	if instance:IsA("Model") and definitionKey(instance) ~= nil then return instance :: Model end
	local ancestor = instance:FindFirstAncestorOfClass("Model")
	while ancestor ~= nil do
		if definitionKey(ancestor) ~= nil then return ancestor end
		ancestor = ancestor:FindFirstAncestorOfClass("Model")
	end
	return nil
end

local function isArmed(model: Instance): boolean
	return model:GetAttribute("Defused") ~= true
		and model:GetAttribute("Spent") ~= true
		and model:GetAttribute("Armed") ~= false
		and model:GetAttribute("Blocked") ~= true
end

local function triggerOf(model: Instance): BasePart?
	for _, name in ipairs({ "TouchTrigger", "DamageZone", "TrapTrigger", "Trigger" }) do
		local found = model:FindFirstChild(name, true)
		if found ~= nil and found:IsA("BasePart") then
			local trigger = found :: BasePart
			trigger.CanTouch = true
			return trigger
		end
	end
	return nil
end

local function partNamed(model: Instance, name: string): BasePart?
	local found = model:FindFirstChild(name, true)
	if found ~= nil and found:IsA("BasePart") then return found :: BasePart end
	return nil
end

local function playerFromHit(hit: BasePart): Player?
	local character = hit:FindFirstAncestorOfClass("Model")
	if character == nil then return nil end
	return Players:GetPlayerFromCharacter(character)
end

local function characterPosition(player: Player): Vector3?
	local character = player.Character
	if character == nil then return nil end
	local root = character:FindFirstChild("HumanoidRootPart")
	if root ~= nil and root:IsA("BasePart") then return (root :: BasePart).Position end
	local anyPart = character:FindFirstChildWhichIsA("BasePart", true)
	if anyPart ~= nil then return (anyPart :: BasePart).Position end
	return nil
end

local function canTrigger(player: Player): boolean
	local state = PlayerState.tryGet(player)
	return state ~= nil and state.inMatch and PlayerState.isAlive(state)
		and not PlayerState.hasTrapStatus(state, "trapped")
end

local function broadcast(model: Instance, key: string, player: Player?, extra: { [string]: any }?): ()
	local trigger = triggerOf(model)
	local position = if trigger ~= nil then trigger.Position else Vector3.zero
	local packet: { [string]: any } = {
		kind = "trap",
		trap = DISPLAY_NAME[key] or key,
		position = position,
		victim = if player ~= nil then player.UserId else nil,
	}
	if extra ~= nil then
		for name, value in pairs(extra) do packet[name] = value end
	end
	Net.trapTriggered():FireAllClients(packet)
end

local function findSound(name: string): Sound?
	for _, descendant in ipairs(SoundService:GetDescendants()) do
		if descendant:IsA("Sound") and descendant.Name == name then return descendant :: Sound end
	end
	return nil
end

local function playSound(name: string, position: Vector3, volume: number?): ()
	local template = findSound(name)
	if template == nil then return end
	local holder = Instance.new("Part")
	holder.Name = "TrapSystemSfx"
	holder.Size = Vector3.new(0.2, 0.2, 0.2)
	holder.CFrame = CFrame.new(position)
	holder.Transparency = 1
	holder.Anchored = true
	holder.CanCollide = false
	holder.CanTouch = false
	holder.CanQuery = false
	holder.CastShadow = false
	local sound = template:Clone()
	sound.Name = name
	sound.Volume = volume or 0.8
	sound.Looped = false
	sound.RollOffMinDistance = 6
	sound.RollOffMaxDistance = S3.triggerSoundRange
	sound.RollOffMode = Enum.RollOffMode.InverseTapered
	sound.Parent = holder
	holder.Parent = Workspace
	sound:Play()
	sound.Ended:Once(function() holder:Destroy() end)
	task.delay(12, function() if holder.Parent ~= nil then holder:Destroy() end end)
end

local function remember(part: BasePart): ()
	if originals[part] == nil then
		originals[part] = { transparency = part.Transparency, canCollide = part.CanCollide, cframe = part.CFrame }
	end
end

local function animate(part: BasePart, properties: { [string]: any }, seconds: number): ()
	remember(part)
	TweenService:Create(part, TweenInfo.new(seconds, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), properties):Play()
end

local function restore(part: BasePart): ()
	local original = originals[part]
	if original == nil then return end
	part.CFrame = original.cframe
	part.Transparency = original.transparency
	part.CanCollide = original.canCollide
end

local function damagePlayer(player: Player, amount: number): boolean
	local state = PlayerState.tryGet(player)
	if state == nil or not state.inMatch or amount <= 0 then return false end
	local humanoid = PlayerState.humanoid(state)
	if humanoid == nil or humanoid.Health <= 0 then return false end
	humanoid:TakeDamage(amount)
	PlayerState.broadcast(state, true)
	return true
end

local function nextGeneration(model: Instance): number
	local value = (generations[model] or 0) + 1
	generations[model] = value
	return value
end

local function rearmLater(model: Instance, key: string, parts: { BasePart }, generation: number): ()
	local def = definition(key)
	local seconds = tonumber(model:GetAttribute("RearmSeconds")) or def.rearmSeconds or 0
	if seconds <= 0 or def.oneShot == true then return end
	task.delay(seconds, function()
		if model.Parent == nil or generations[model] ~= generation or model:GetAttribute("Defused") == true then return end
		for _, item in ipairs(parts) do restore(item) end
		model:SetAttribute("Armed", true)
		model:SetAttribute("Blocked", false)
	end)
end

local function isMedic(player: Player): boolean
	if player:GetAttribute("SoldierRole") == 2 then return true end
	local character = player.Character
	return character ~= nil and character:GetAttribute("SoldierRole") == 2
end

local function applyStance(player: Player): ()
	local survival = Services:FindFirstChild("SurvivalService")
	if survival == nil then return end
	local ok, module = pcall(require, survival)
	if not ok or typeof(module) ~= "table" then return end
	local state = PlayerState.tryGet(player)
	if state ~= nil and module.applyStance ~= nil then module.applyStance(state) end
end

local function pivotPlayer(player: Player, target: CFrame): ()
	local character = player.Character
	if character == nil then return end
	pcall(function() character:PivotTo(target) end)
	task.defer(applyStance, player)
end

local function clearTrapped(model: Instance, player: Player): ()
	local state = PlayerState.tryGet(player)
	if state ~= nil then
		PlayerState.clearTrapStatus(state, "trapped")
		PlayerState.clearTrapStatus(state, "slow")
		PlayerState.broadcast(state, true)
		applyStance(player)
	end
	local list = trapped[model]
	if list ~= nil then list[player.UserId] = nil end
end

local function defuse(model: Instance, key: string, player: Player): ()
	if model:GetAttribute("Defused") == true then return end
	local state = PlayerState.tryGet(player)
	if state == nil or not state.inMatch then return end
	if key == "bambooViper" and not isMedic(player) then
		Net.notify(player, "Для противоядия нужен Медик — роль 2", "warn")
		return
	end
	model:SetAttribute("Defused", true)
	model:SetAttribute("Armed", false)
	if key == "bambooViper" then
		PlayerState.setPoison(state, false)
		local humanoid = PlayerState.humanoid(state)
		if humanoid ~= nil then humanoid.Health = math.min(humanoid.MaxHealth, humanoid.Health + 40) end
		PlayerState.broadcast(state, true)
		broadcast(model, key, player, { defused = true, cured = true, medic = true })
		Net.notify(player, "Медик нейтрализовал яд и обработал рану", "info")
	else
		if key == "bambooWhip" then PlayerState.clearTrapStatus(state, "crawl") end
		if key == "punji" then
			PlayerState.clearTrapStatus(state, "trapped")
			PlayerState.clearTrapStatus(state, "slow")
		end
		PlayerState.broadcast(state, true)
		local point = partNamed(model, "DefusePoint") or triggerOf(model)
		playSound("Trap_Defuse", if point ~= nil then point.Position else Vector3.zero, 0.45)
		broadcast(model, key, player, { defused = true })
		Net.notify(player, "Ловушка обезврежена", "info")
	end
end

local function ensureDefusePrompt(model: Instance, key: string, action: string?): ()
	local point = partNamed(model, "DefusePoint") or partNamed(model, "Grenade_Body") or partNamed(model, "VenomAnchor") or triggerOf(model)
	if point == nil then return end
	if point:FindFirstChild("TrapSystemDefusePrompt") ~= nil then return end
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "TrapSystemDefusePrompt"
	prompt.ActionText = action or "Обезвредить"
	prompt.ObjectText = "Историческая ловушка Кути"
	prompt.HoldDuration = definition(key).defuseHoldTime or S3.defuseHoldTime
	prompt.MaxActivationDistance = 8
	prompt.RequiresLineOfSight = false
	prompt.KeyboardKeyCode = Enum.KeyCode.E
	prompt.Parent = point
	prompt.Triggered:Connect(function(player: Player) defuse(model, key, player) end)
end

local function ensureRescuePrompt(model: Instance): ()
	if model:GetAttribute("RescuePromptBound") == true then return end
	local anchor = partNamed(model, "RescueAnchor") or partNamed(model, "RescuePoint") or triggerOf(model)
	if anchor == nil then return end
	model:SetAttribute("RescuePromptBound", true)
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "TrapSystemRescuePrompt"
	prompt.ActionText = "Вылезти / вытащить напарника"
	prompt.ObjectText = "Яма Пунджи"
	prompt.HoldDuration = T.punji.rescueHoldTime
	prompt.MaxActivationDistance = 9
	prompt.RequiresLineOfSight = false
	prompt.Parent = anchor
	prompt.Triggered:Connect(function(player: Player)
		if player.Character == nil then return end
		local victims: { Player } = {}
		local list = trapped[model]
		if list ~= nil then
			for userId in pairs(list) do
				local victim = Players:GetPlayerByUserId(userId)
				if victim ~= nil then table.insert(victims, victim) end
			end
		end
		local state = PlayerState.tryGet(player)
		if #victims == 0 and state ~= nil and PlayerState.hasTrapStatus(state, "trapped") then table.insert(victims, player) end
		local root = triggerOf(model)
		for _, victim in ipairs(victims) do
			clearTrapped(model, victim)
			if root ~= nil then pivotPlayer(victim, CFrame.new(root.Position + Vector3.new(0, 5, 0))) end
			Net.notify(victim, "Вас вытащили из ямы", "info")
		end
		broadcast(model, "punji", player, { rescued = true })
	end)
end

local function alertEnemies(position: Vector3, radius: number): ()
	if EnemyService == nil then
		local service = Services:FindFirstChild("EnemyService")
		if service ~= nil then EnemyService = require(service) end
	end
	if MonsterService == nil then
		local service = Services:FindFirstChild("MonsterService")
		if service ~= nil then MonsterService = require(service) end
	end
	if EnemyService ~= nil and EnemyService.alert ~= nil then EnemyService.alert(position, radius) end
	if MonsterService ~= nil and MonsterService.alert ~= nil then MonsterService.alert(position, radius) end
end

local function explodeGrenade(model: Instance, key: string, trigger: BasePart, generation: number): ()
	if model:GetAttribute("Defused") == true or generations[model] ~= generation then return end
	model:SetAttribute("FuseActive", false)
	model:SetAttribute("Armed", false)
	local def = definition(key)
	local blast = partNamed(model, "BlastZone")
	local center = if blast ~= nil then blast.Position else trigger.Position
	local radius = tonumber(model:GetAttribute("BlastRadius")) or def.radius or 12
	local damage = tonumber(model:GetAttribute("Damage")) or def.damage or 75
	for _, player in ipairs(Players:GetPlayers()) do
		local position = characterPosition(player)
		if position ~= nil then
			local distance = (position - center).Magnitude
			if distance <= radius then damagePlayer(player, damage * (1 - 0.55 * distance / math.max(1, radius))) end
		end
	end
	playSound("Trap_GrenadeExplosion", center, 1)
	broadcast(model, key, nil, { radius = radius, damage = damage, exploded = true })
	alertEnemies(center, radius * 4)
	rearmLater(model, key, if blast ~= nil then { blast } else {}, generation)
end

local function onPunji(model: Instance, player: Player, trigger: BasePart): ()
	local state = PlayerState.tryGet(player)
	if state == nil then return end
	local generation = nextGeneration(model)
	model:SetAttribute("Armed", false)
	local lid = partNamed(model, "Lid")
	if lid ~= nil then animate(lid, { Transparency = 1, CanCollide = false, CFrame = lid.CFrame * CFrame.new(0, -3, 0) }, 0.3) end
	damagePlayer(player, tonumber(model:GetAttribute("Damage")) or T.punji.damage)
	PlayerState.setBleeding(state, true, T.punji.bleedSeconds)
	PlayerState.setTrapStatus(state, "slow", T.punji.slowSeconds)
	PlayerState.setTrapStatus(state, "trapped", T.punji.slowSeconds)
	trapped[model] = trapped[model] or {}
	trapped[model][player.UserId] = true
	ensureRescuePrompt(model)
	playSound("Trap_PunjiFall", trigger.Position, 0.9)
	broadcast(model, "punji", player, { damage = T.punji.damage, duration = T.punji.slowSeconds, status = "bleed+slow+trapped" })
	PlayerState.broadcast(state, true)
	rearmLater(model, "punji", if lid ~= nil then { lid } else {}, generation)
end

local function onBambooWhip(model: Instance, player: Player, trigger: BasePart): ()
	local state = PlayerState.tryGet(player)
	if state == nil then return end
	local generation = nextGeneration(model)
	model:SetAttribute("Armed", false)
	damagePlayer(player, tonumber(model:GetAttribute("Damage")) or T.bambooWhip.damage)
	PlayerState.setTrapStatus(state, "crawl", T.bambooWhip.crawlSeconds)
	ensureDefusePrompt(model, "bambooWhip", "Обезвредить бамбуковую плеть")
	playSound("Trap_BambooWhip", trigger.Position, 0.8)
	broadcast(model, "bambooWhip", player, { damage = T.bambooWhip.damage, duration = T.bambooWhip.crawlSeconds, status = "crawl" })
	PlayerState.broadcast(state, true)
	rearmLater(model, "bambooWhip", {}, generation)
end

local function onPendulum(model: Instance, player: Player, trigger: BasePart): ()
	local state = PlayerState.tryGet(player)
	if state == nil then return end
	local generation = nextGeneration(model)
	model:SetAttribute("Armed", false)
	local pendulum = partNamed(model, "Pendulum")
	if pendulum ~= nil then animate(pendulum, { CFrame = pendulum.CFrame * CFrame.Angles(math.rad(75), 0, 0) }, 0.18) end
	local dodged = state.stance == "Crouch" or state.stance == "Crawl"
	local amount = if dodged then 0 else tonumber(model:GetAttribute("Damage")) or T.pendulum.damage
	damagePlayer(player, amount)
	playSound("Trap_Pendulum", trigger.Position, 0.9)
	broadcast(model, "pendulum", player, { damage = amount, shake = T.pendulum.shake, dodged = dodged })
	rearmLater(model, "pendulum", if pendulum ~= nil then { pendulum } else {}, generation)
end

local function onTripwireGrenade(model: Instance, player: Player, trigger: BasePart): ()
	local generation = nextGeneration(model)
	model:SetAttribute("Armed", false)
	model:SetAttribute("FuseActive", true)
	local wire = partNamed(model, "Wire")
	if wire ~= nil then animate(wire, { Transparency = 1 }, 0.1) end
	ensureDefusePrompt(model, "tripwireGrenade", "Обезвредить гранату")
	playSound("Trap_TripwireSnap", trigger.Position, 0.75)
	broadcast(model, "tripwireGrenade", player, { fuse = T.tripwireGrenade.fuseSeconds, status = "fuse" })
	task.delay(T.tripwireGrenade.fuseSeconds, function()
		if model.Parent ~= nil and generations[model] == generation and model:GetAttribute("Defused") ~= true then
			explodeGrenade(model, "tripwireGrenade", trigger, generation)
		end
	end)
end

local function onCartridgeSpike(model: Instance, player: Player, trigger: BasePart): ()
	local state = PlayerState.tryGet(player)
	if state == nil then return end
	nextGeneration(model)
	model:SetAttribute("Armed", false)
	model:SetAttribute("Spent", true)
	damagePlayer(player, tonumber(model:GetAttribute("Damage")) or T.cartridgeSpike.damage)
	PlayerState.setTrapStatus(state, "lame", T.cartridgeSpike.lameSeconds)
	local spike = partNamed(model, "Spike") or partNamed(model, "Cartridge")
	if spike ~= nil then animate(spike, { Transparency = 1, CFrame = spike.CFrame * CFrame.new(0, -1, 0) }, 0.12) end
	playSound("Trap_CartridgeShot", trigger.Position, 0.9)
	broadcast(model, "cartridgeSpike", player, { damage = T.cartridgeSpike.damage, duration = T.cartridgeSpike.lameSeconds, status = "lame", oneShot = true })
	PlayerState.broadcast(state, true)
end

local function onSpiderHole(model: Instance, player: Player, trigger: BasePart): ()
	local generation = nextGeneration(model)
	model:SetAttribute("Armed", false)
	local lid = partNamed(model, "HatchLid")
	if lid ~= nil then animate(lid, { CFrame = lid.CFrame * CFrame.Angles(math.rad(-95), 0, 0), Transparency = 0.35 }, 0.4) end
	local falseScare = math.random() < (tonumber(model:GetAttribute("FalseScareChance")) or T.spiderHole.falseScareChance)
	if falseScare then
		playSound("Scare_3_VietcongAmbush", trigger.Position, 0.65)
		broadcast(model, "spiderHole", player, { falseScare = true, duration = T.spiderHole.scareSeconds })
	else
		damagePlayer(player, tonumber(model:GetAttribute("Damage")) or T.spiderHole.damage)
		local spawn = partNamed(model, "AmbushSpawn") or trigger
		if EnemyService == nil then
			local service = Services:FindFirstChild("EnemyService")
			if service ~= nil then EnemyService = require(service) end
		end
		if EnemyService ~= nil and EnemyService.spawnAt ~= nil then EnemyService.spawnAt(spawn) end
		playSound("Trap_SpiderHoleOpen", trigger.Position, 0.85)
		broadcast(model, "spiderHole", player, { damage = T.spiderHole.damage, enemy = true })
	end
	rearmLater(model, "spiderHole", if lid ~= nil then { lid } else {}, generation)
end

local function onBambooViper(model: Instance, player: Player, trigger: BasePart): ()
	local state = PlayerState.tryGet(player)
	if state == nil then return end
	local generation = nextGeneration(model)
	model:SetAttribute("Armed", false)
	damagePlayer(player, tonumber(model:GetAttribute("Damage")) or T.bambooViper.damage)
	PlayerState.setPoison(state, true, T.bambooViper.poisonSeconds, T.bambooViper.poisonDamagePerSecond)
	ensureDefusePrompt(model, "bambooViper", "Противоядие (только Медик)")
	playSound("Trap_BambooViper", trigger.Position, 0.7)
	broadcast(model, "bambooViper", player, { damage = T.bambooViper.damage, duration = T.bambooViper.poisonSeconds, status = "poison" })
	PlayerState.broadcast(state, true)
	rearmLater(model, "bambooViper", {}, generation)
end

local function onFalseCollapse(model: Instance, player: Player, trigger: BasePart): ()
	local generation = nextGeneration(model)
	model:SetAttribute("Armed", false)
	model:SetAttribute("Blocked", true)
	damagePlayer(player, tonumber(model:GetAttribute("Damage")) or T.falseCollapse.damage)
	local block = partNamed(model, "CollapseBlock") or partNamed(model, "CollapseDoor")
	if block ~= nil then
		remember(block)
		block.CanCollide = true
		block.Transparency = 0
	end
	playSound("Tunnel_Collapse", trigger.Position, 1)
	broadcast(model, "falseCollapse", player, { damage = T.falseCollapse.damage, duration = T.falseCollapse.blockSeconds, blocked = true })
	task.delay(T.falseCollapse.blockSeconds, function()
		if model.Parent == nil or generations[model] ~= generation then return end
		if block ~= nil then restore(block) end
		model:SetAttribute("Blocked", false)
		model:SetAttribute("Armed", true)
	end)
end

local function onTouched(model: Instance, key: string, hit: BasePart): ()
	if not isArmed(model) then return end
	local player = playerFromHit(hit)
	if player == nil or not canTrigger(player) then return end
	local perPlayer = lastTrigger[model]
	if perPlayer == nil then
		perPlayer = {}
		lastTrigger[model] = perPlayer
	end
	local now = os.clock()
	if perPlayer[player.UserId] ~= nil and now - perPlayer[player.UserId] < 2 then return end
	perPlayer[player.UserId] = now
	local trigger = triggerOf(model)
	if trigger == nil then return end
	if key == "punji" then onPunji(model, player, trigger)
	elseif key == "bambooWhip" then onBambooWhip(model, player, trigger)
	elseif key == "pendulum" then onPendulum(model, player, trigger)
	elseif key == "tripwireGrenade" then onTripwireGrenade(model, player, trigger)
	elseif key == "legacyTripwire" then
		local generation = nextGeneration(model)
		model:SetAttribute("Armed", false)
		explodeGrenade(model, key, trigger, generation)
	elseif key == "cartridgeSpike" then onCartridgeSpike(model, player, trigger)
	elseif key == "spiderHole" then onSpiderHole(model, player, trigger)
	elseif key == "bambooViper" then onBambooViper(model, player, trigger)
	elseif key == "falseCollapse" then onFalseCollapse(model, player, trigger)
	end
end

local function bindTrap(instance: Instance): ()
	local model = resolveModel(instance)
	if model == nil or bound[model] then return end
	local key = definitionKey(model)
	if key == nil or not definition(key).enabled then return end
	local trigger = triggerOf(model)
	if trigger == nil then
		warn("[TrapSystem] у " .. model.Name .. " нет TouchTrigger")
		return
	end
	bound[model] = true
	trigger.Touched:Connect(function(hit: BasePart) onTouched(model, key, hit) end)
	if key == "tripwireGrenade" or key == "legacyTripwire" or key == "bambooWhip" or key == "bambooViper" then
		ensureDefusePrompt(model, key)
	end
	if key == "punji" then ensureRescuePrompt(model) end
end

function TrapSystem.resetAll(): ()
	for model in pairs(bound) do
		nextGeneration(model)
		if model.Parent ~= nil then
			for _, descendant in ipairs(model:GetDescendants()) do
				if descendant:IsA("BasePart") then restore(descendant :: BasePart) end
			end
			model:SetAttribute("Armed", true)
			model:SetAttribute("Defused", false)
			model:SetAttribute("Blocked", false)
			model:SetAttribute("Spent", false)
			model:SetAttribute("FuseActive", false)
		end
		trapped[model] = nil
		lastTrigger[model] = nil
	end
	for _, player in ipairs(Players:GetPlayers()) do
		local state = PlayerState.tryGet(player)
		if state ~= nil then
			for _, kind in ipairs({ "slow", "crawl", "lame", "trapped" }) do PlayerState.clearTrapStatus(state, kind) end
			PlayerState.setPoison(state, false)
			PlayerState.broadcast(state, true)
		end
	end
end

function TrapSystem.init(matchApi: MatchApi): ()
	if initialized then return end
	initialized = true
	local ok, err = pcall(TrapModels.ensureModels)
	if not ok then warn("[TrapSystem] не удалось создать процедурные модели: " .. tostring(err)) end
	for tag in pairs(TAG_TO_KEY) do
		for _, instance in ipairs(CollectionService:GetTagged(tag)) do bindTrap(instance) end
		CollectionService:GetInstanceAddedSignal(tag):Connect(bindTrap)
	end
	local trapsFolder = Workspace:FindFirstChild("Traps")
	if trapsFolder ~= nil then
		for _, descendant in ipairs(trapsFolder:GetDescendants()) do
			if descendant:IsA("Model") and definitionKey(descendant) ~= nil then bindTrap(descendant) end
		end
	end
	matchApi.onMatchStart(function(): () TrapSystem.resetAll() end)
	matchApi.onMatchEnd(function(): () TrapSystem.resetAll() end)
	print("[TrapSystem] готов: 8 исторических ловушек + legacy Trap_Tripwire")
end

return TrapSystem
