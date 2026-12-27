--!strict
--[[
	ScareService — этап 5: пять скримеров на готовых ScareTrigger.

	Куда положить: ServerScriptService/GameServer/Services/ScareService  (ModuleScript)

	Все пять триггеров уже размечены builder.lua (Workspace/ScareTriggers), атрибуты читаются
	оттуда как есть, поэтому менять баланс можно прямо в Explorer:

		ScareId 1  Scare_MonsterJumpscare  CamAnchor = JumpscareCamAnchor, Chance 0.6, Cooldown 120
		ScareId 2  Scare_Hallucination     VanishOnFlashlight, Figure = HallucinationFigure, Cooldown 90
		ScareId 3  Scare_VietcongAmbush    OneShot, SpawnPoint = Scare3_AmbushSpawn, Shout = VC_Shout_1
		ScareId 4  Scare_UnderwaterGhost   OxygenThreshold 0.3, GhostSpawn = GhostSpawnPoint
		ScareId 5  Scare_LightsFlicker     FlickerDuration 3.5, FalseFootsteps = Scare_FalseFootsteps

	Сервер решает, кому и когда; клиент (ScareController) рисует оверлей, привязывает камеру,
	качает её и глушит эмбиент через SoundManager.
]]

local Players = game:GetService("Players")
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = require(script.Parent:WaitForChild("PlayerState"))
local EnemyService = require(script.Parent:WaitForChild("EnemyService"))
local NpcFactory = require(script.Parent:WaitForChild("NpcFactory"))

local ScareService = {}

local S5 = Config.STAGE5
local SC = S5.scares

local typeCooldown: { [number]: number } = {}
local playerCooldown: { [Player]: number } = {}
local playerCount: { [Player]: number } = {}
local oneShotUsed: { [number]: boolean } = {}
local lightsThread: number = 0
local bound: { [Instance]: boolean } = {}

-- ---------------------------------------------------------------- утилиты
local function triggerPart(instance: Instance): BasePart?
	if instance:IsA("BasePart") then
		return instance
	end
	return instance:FindFirstChildWhichIsA("BasePart", true)
end

local function playerFromHit(hit: BasePart): Player?
	local character = hit.Parent
	if character == nil then
		return nil
	end
	return Players:GetPlayerFromCharacter(character)
end

local function lampLights(): { PointLight }
	local lights: { PointLight } = {}
	for _, instance in ipairs(CollectionService:GetTagged("TunnelLamp")) do
		for _, descendant in ipairs(instance:GetDescendants()) do
			if descendant:IsA("PointLight") then
				table.insert(lights, descendant)
			end
		end
		local parent = instance.Parent
		if parent ~= nil then
			for _, sibling in ipairs(parent:GetChildren()) do
				for _, descendant in ipairs(sibling:GetDescendants()) do
					if descendant:IsA("PointLight") then
						table.insert(lights, descendant)
					end
				end
				if sibling:IsA("PointLight") then
					table.insert(lights, sibling)
				end
			end
		end
	end
	return lights
end

local function setLights(on: boolean): ()
	for _, light in ipairs(lampLights()) do
		light.Enabled = on
	end
end

local function flickerLights(seconds: number): ()
	lightsThread += 1
	local thread = lightsThread
	task.spawn(function()
		local deadline = os.clock() + seconds
		local on = false
		setLights(false)
		while os.clock() < deadline and thread == lightsThread do
			on = not on
			setLights(on)
			task.wait(0.12 + math.random() * 0.18)
		end
		setLights(true)
	end)
end

local function showFigure(model: Instance, seconds: number): ()
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("BasePart") then
			descendant.Transparency = 0.05
		end
	end
	task.delay(seconds, function()
		if model.Parent ~= nil then
			for _, descendant in ipairs(model:GetDescendants()) do
				if descendant:IsA("BasePart") then
					descendant.Transparency = 1
				end
			end
		end
	end)
end

-- ---------------------------------------------------------------- разрешения
local function allowed(player: Player, scareId: number, trigger: Instance): boolean
	if not SC.enabled then
		return false
	end
	if trigger:GetAttribute("Enabled") == false then
		return false
	end
	if trigger:GetAttribute("OneShot") == true and oneShotUsed[scareId] then
		return false
	end

	local now = os.clock()
	local typeWait = tonumber(trigger:GetAttribute("Cooldown")) or 0
	if (typeCooldown[scareId] or 0) > now and typeWait > 0 then
		return false
	end
	if (playerCooldown[player] or 0) > now then
		return false
	end
	local count = playerCount[player] or 0
	if count >= SC.maxPerPlayerPerMatch then
		return false
	end

	local chance = tonumber(trigger:GetAttribute("Chance"))
	if chance ~= nil and chance < 1 and math.random() > chance then
		return false
	end
	return true
end

local function markUsed(player: Player, scareId: number, trigger: Instance): ()
	local now = os.clock()
	typeCooldown[scareId] = now + (tonumber(trigger:GetAttribute("Cooldown")) or 0)
	playerCooldown[player] = now + SC.playerCooldown
	playerCount[player] = (playerCount[player] or 0) + 1
	if trigger:GetAttribute("OneShot") == true then
		oneShotUsed[scareId] = true
	end
end

-- ---------------------------------------------------------------- запуск скримера
local function runScare(player: Player, trigger: BasePart): ()
	local scareId = tonumber(trigger:GetAttribute("ScareId")) or 0
	if scareId <= 0 then
		return
	end
	if not allowed(player, scareId, trigger) then
		return
	end

	local state = PlayerState.tryGet(player)
	if state == nil or not state.inMatch or not PlayerState.isAlive(state) then
		return
	end

	local position = trigger.Position
	local duration = 1.6
	local anchorCFrame: CFrame? = nil
	local sound = trigger:GetAttribute("Sound")

	-- ScareId 4: только когда мало воздуха
	if scareId == 4 then
		local threshold = tonumber(trigger:GetAttribute("OxygenThreshold")) or 0.3
		local ratio = state.oxygen / math.max(1, Config.STAGE3.oxygenMax)
		if ratio > threshold then
			return
		end
		PlayerState.addOxygen(state, -SC.ghostOxygenPenalty)
		PlayerState.broadcast(state, true)
		duration = 1.8
	elseif scareId == 2 then
		duration = 6
		local figureName = trigger:GetAttribute("Figure")
		if typeof(figureName) == "string" then
			local figure = Workspace:FindFirstChild(figureName :: string, true)
			if figure ~= nil then
				-- с фонарём силуэт исчезает почти сразу — это и есть фишка скримера
				showFigure(figure, if state.flashlightOn then 0.4 else duration)
			end
		end
	elseif scareId == 1 then
		duration = SC.freeze[1] or 1.4
		local anchorName = trigger:GetAttribute("CamAnchor")
		if typeof(anchorName) == "string" then
			local anchor = Workspace:FindFirstChild(anchorName :: string, true)
			if anchor ~= nil and anchor:IsA("BasePart") then
				anchorCFrame = anchor.CFrame
			end
		end
		PlayerState.setForcedFlicker(state, true, duration)
	elseif scareId == 3 then
		duration = 0.8
		local spawnName = trigger:GetAttribute("SpawnPoint")
		if typeof(spawnName) == "string" then
			local spawnPoint = Workspace:FindFirstChild(spawnName :: string, true)
			if spawnPoint ~= nil and spawnPoint:IsA("BasePart") then
				spawnPoint:SetAttribute("Active", true)
				EnemyService.spawnAt(spawnPoint)
			end
		end
		local shout = trigger:GetAttribute("Shout")
		if typeof(shout) == "string" then
			NpcFactory.playSoundAt(shout :: string, position, 0.9, 80)
		end
	elseif scareId == 5 then
		duration = tonumber(trigger:GetAttribute("FlickerDuration")) or 3.5
		flickerLights(duration)
		for _, other in ipairs(Players:GetPlayers()) do
			local otherState = PlayerState.tryGet(other)
			if otherState ~= nil and otherState.inMatch then
				PlayerState.setForcedFlicker(otherState, true, duration)
			end
		end
	end

	local falseFootsteps = trigger:GetAttribute("FalseFootsteps")
	markUsed(player, scareId, trigger)

	Net.triggerJumpscare():FireClient(player, {
		kind = "scare",
		scareId = scareId,
		scareType = trigger:GetAttribute("ScareType"),
		description = trigger:GetAttribute("Description"),
		sound = sound,
		image = SC.images[scareId] or "",
		position = position,
		duration = duration,
		shake = SC.shakes[scareId] or 0.8,
		anchor = anchorCFrame,
		vanishOnFlashlight = trigger:GetAttribute("VanishOnFlashlight") == true,
		falseFootsteps = if typeof(falseFootsteps) == "string" then falseFootsteps else nil,
	})

	-- остальным игрокам рядом — только тряска и звук, без оверлея на весь экран
	for _, other in ipairs(Players:GetPlayers()) do
		if other ~= player then
			local otherState = PlayerState.tryGet(other)
			if otherState ~= nil and otherState.inMatch then
				local character = PlayerState.character(otherState)
				local root = if character ~= nil then character:FindFirstChild("HumanoidRootPart") else nil
				if root ~= nil and root:IsA("BasePart") and (root.Position - position).Magnitude <= 45 then
					Net.triggerJumpscare():FireClient(other, {
						kind = "ambient",
						scareId = scareId,
						sound = sound,
						position = position,
						shake = (SC.shakes[scareId] or 0.8) * 0.4,
					})
				end
			end
		end
	end
end

-- ---------------------------------------------------------------- регистрация
local function bindTrigger(instance: Instance): ()
	if bound[instance] then
		return
	end
	local part = triggerPart(instance)
	if part == nil then
		return
	end
	bound[instance] = true
	part.Touched:Connect(function(hit: BasePart)
		local player = playerFromHit(hit)
		if player == nil then
			return
		end
		runScare(player, part)
	end)
end

local function resetForMatch(): ()
	table.clear(typeCooldown)
	table.clear(playerCooldown)
	table.clear(playerCount)
	table.clear(oneShotUsed)
	lightsThread += 1
	setLights(true)
end

function ScareService.init(matchApi: {
	onMatchStart: (callback: (roster: { any }, mode: Config.LobbyMode) -> ()) -> (),
	onMatchEnd: (callback: () -> ()) -> (),
}): ()
	for _, instance in ipairs(CollectionService:GetTagged("ScareTrigger")) do
		bindTrigger(instance)
	end
	CollectionService:GetInstanceAddedSignal("ScareTrigger"):Connect(bindTrigger)

	Players.PlayerRemoving:Connect(function(player: Player)
		playerCooldown[player] = nil
		playerCount[player] = nil
	end)

	matchApi.onMatchStart(function()
		resetForMatch()
		print("[ScareService] матч: 5 скримеров взведены (кулдаун на игрока " .. SC.playerCooldown .. " c)")
	end)
	matchApi.onMatchEnd(resetForMatch)

	print("[ScareService] готов: " .. #CollectionService:GetTagged("ScareTrigger")
		.. " триггеров, кулдаун на игрока " .. SC.playerCooldown .. " c, максимум "
		.. SC.maxPerPlayerPerMatch .. " за матч")
end

return ScareService
