--!strict
--[[
	TrapService — этап 3: три ловушки вьетнамцев на CollectionService.

	Куда положить: ServerScriptService/GameServer/Services/TrapService  (ModuleScript)

	Теги и объекты уже есть в карте (builder.lua), ничего дорисовывать не нужно:
		Workspace.Traps.Trap_PunjiPit_1/_2   — тег Trap_PunjiPit  (TouchTrigger, Lid, DamageZone)
		Workspace.Traps.Trap_Tripwire_1/_2   — тег Trap_Tripwire  (TouchTrigger, Wire, BlastZone, Grenade_Body)
		Workspace.Traps.Trap_SpiderHole_1/_2 — тег Trap_SpiderHole (TouchTrigger, HatchLid)

	Каждая ловушка:
		• срабатывает только по серверному Touched (в матче и только на живого игрока);
		• наносит урон из своих атрибутов (Damage / BlastRadius), а не из клиента;
		• перезаряжается через rearmSeconds, чтобы не убивать одного и того же игрока вечно;
		• рассылает Remotes/TrapTriggered всем клиентам — там тряска камеры, звук и свет;
		• у растяжки есть ProximityPrompt «Обезвредить» — единственный «мирный» выход.
]]

local Players = game:GetService("Players")
local SoundService = game:GetService("SoundService")
local CollectionService = game:GetService("CollectionService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = require(script.Parent:WaitForChild("PlayerState"))

local TrapService = {}

local S3 = Config.STAGE3
local T = S3.traps

export type MatchApi = {
	onMatchStart: (callback: (roster: { any }, mode: Config.LobbyMode) -> ()) -> (),
	onMatchEnd: (callback: () -> ()) -> (),
}

type Visual = {
	transparency: number,
	canCollide: boolean,
	cframe: CFrame,
}

local originals: { [BasePart]: Visual } = {}
local bound: { [Instance]: boolean } = {}

-- ---------------------------------------------------------------- звук и свет в мире
local function findSound(name: string): Sound?
	for _, groupName in ipairs(Config.NAMES.soundGroups) do
		local group = SoundService:FindFirstChild(groupName)
		if group ~= nil then
			local sound = group:FindFirstChild(name)
			if sound ~= nil and sound:IsA("Sound") then
				return sound
			end
		end
	end
	return nil
end

-- Звук в точке: клон шаблона из SoundService на сервере → его слышат все, кто рядом.
local function playWorldSound(name: string, position: Vector3, volume: number): ()
	local template = findSound(name)
	if template == nil then
		return
	end
	local holder = Instance.new("Part")
	holder.Name = "TrapSfx"
	holder.Anchored = true
	holder.CanCollide = false
	holder.CanTouch = false
	holder.CanQuery = false
	holder.CastShadow = false
	holder.Transparency = 1
	holder.Size = Vector3.new(0.2, 0.2, 0.2)
	holder.CFrame = CFrame.new(position)

	local sound = template:Clone()
	sound.Name = name
	sound.Looped = false
	sound.Volume = volume
	sound.RollOffMinDistance = 6
	sound.RollOffMaxDistance = S3.triggerSoundRange
	sound.RollOffMode = Enum.RollOffMode.InverseTapered
	sound.Parent = holder
	holder.Parent = Workspace
	sound:Play()

	sound.Ended:Once(function()
		holder:Destroy()
	end)
	task.delay(10, function()
		if holder.Parent ~= nil then
			holder:Destroy()
		end
	end)
end

local function flash(position: Vector3): ()
	local holder = Instance.new("Part")
	holder.Name = "TrapFlash"
	holder.Anchored = true
	holder.CanCollide = false
	holder.CanTouch = false
	holder.CanQuery = false
	holder.CastShadow = false
	holder.Transparency = 1
	holder.Size = Vector3.new(0.2, 0.2, 0.2)
	holder.CFrame = CFrame.new(position)

	local light = Instance.new("PointLight")
	light.Brightness = 12
	light.Range = 34
	light.Color = Color3.fromRGB(255, 176, 92)
	light.Shadows = true
	light.Parent = holder
	holder.Parent = Workspace

	TweenService:Create(light, TweenInfo.new(0.5, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Brightness = 0,
		Range = 6,
	}):Play()
	task.delay(1, function()
		holder:Destroy()
	end)
end

-- ---------------------------------------------------------------- визуал ловушки
local function remember(part: BasePart): ()
	if originals[part] == nil then
		originals[part] = {
			transparency = part.Transparency,
			canCollide = part.CanCollide,
			cframe = part.CFrame,
		}
	end
end

local function animate(part: BasePart, props: { [string]: any }, time: number): ()
	remember(part)
	TweenService:Create(part, TweenInfo.new(time, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), props):Play()
end

local function restoreVisual(part: BasePart): ()
	local record = originals[part]
	if record == nil then
		return
	end
	part.CFrame = record.cframe
	part.CanCollide = record.canCollide
	part.Transparency = record.transparency
end

-- ---------------------------------------------------------------- урон
local function damagePlayer(player: Player, amount: number, bleedSeconds: number?): boolean
	local state = PlayerState.tryGet(player)
	if state == nil or not state.inMatch then
		return false
	end
	local humanoid = PlayerState.humanoid(state)
	if humanoid == nil or humanoid.Health <= 0 then
		return false
	end
	humanoid:TakeDamage(amount)
	if bleedSeconds ~= nil and bleedSeconds > 0 then
		PlayerState.setBleeding(state, true, bleedSeconds)
	end
	PlayerState.broadcast(state, true)
	return true
end

local function characterPosition(player: Player): Vector3?
	local character = player.Character
	if character == nil then
		return nil
	end
	local root = character:FindFirstChild("HumanoidRootPart")
	if root ~= nil and root:IsA("BasePart") then
		return root.Position
	end
	local anyPart = character:FindFirstChildWhichIsA("BasePart", true)
	if anyPart ~= nil then
		return anyPart.Position
	end
	return nil
end

local function triggerPartOf(model: Instance): BasePart?
	local trigger = model:FindFirstChild("TouchTrigger", true)
	if trigger ~= nil and trigger:IsA("BasePart") then
		return trigger
	end
	return nil
end

-- Ловушка срабатывает только на участника матча: в лобби она не «тратится» зря.
local function canTriggerFor(player: Player): boolean
	local state = PlayerState.tryGet(player)
	return state ~= nil and state.inMatch and PlayerState.isAlive(state)
end

local function isArmed(model: Instance): boolean
	if model:GetAttribute("Defused") == true then
		return false
	end
	return model:GetAttribute("Armed") ~= false
end

local function rearmLater(model: Instance, parts: { BasePart }, seconds: number): ()
	task.delay(seconds, function()
		if model.Parent == nil then
			return
		end
		for _, part in ipairs(parts) do
			restoreVisual(part)
		end
		model:SetAttribute("Armed", true)
	end)
end

-- ---------------------------------------------------------------- пунджи
local function bindPunji(model: Model): ()
	local def = T.punji
	if not def.enabled then
		return
	end
	local trigger = triggerPartOf(model)
	if trigger == nil then
		warn("[TrapService] у «" .. model.Name .. "» нет TouchTrigger — пунджи не работает")
		return
	end

	trigger.Touched:Connect(function(hit: BasePart)
		if not isArmed(model) then
			return
		end
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if player == nil or not canTriggerFor(player) then
			return
		end

		model:SetAttribute("Armed", false)

		local lid = model:FindFirstChild("Lid", true)
		if lid ~= nil and lid:IsA("BasePart") then
			lid.CanCollide = false
			animate(lid, { Transparency = 1, CFrame = lid.CFrame * CFrame.new(0, -3.2, 0) }, 0.32)
		end

		local damage = tonumber(model:GetAttribute("Damage")) or def.damage
		local zone = model:FindFirstChild("DamageZone", true)
		if zone ~= nil then
			damage = tonumber(zone:GetAttribute("Damage")) or damage
		end

		damagePlayer(player, damage, def.bleedSeconds)
		playWorldSound(def.fall, trigger.Position, 0.9)
		Net.trapTriggered():FireAllClients({
			trap = "PunjiPit",
			position = trigger.Position,
			damage = damage,
			victim = player.UserId,
		})

		rearmLater(model, if lid ~= nil and lid:IsA("BasePart") then { lid :: BasePart } else {}, def.rearmSeconds)
	end)
end

-- ---------------------------------------------------------------- растяжка с гранатой
local function bindTripwire(model: Model): ()
	local def = T.tripwire
	if not def.enabled then
		return
	end
	local trigger = triggerPartOf(model)
	if trigger == nil then
		warn("[TrapService] у «" .. model.Name .. "» нет TouchTrigger — растяжка не работает")
		return
	end

	local wire = model:FindFirstChild("Wire", true)
	local blast = model:FindFirstChild("BlastZone", true)
	local radius = tonumber(model:GetAttribute("BlastRadius")) or def.radius
	local damage = tonumber(model:GetAttribute("Damage")) or def.damage
	if blast ~= nil and blast:IsA("BasePart") then
		damage = tonumber(blast:GetAttribute("Damage")) or damage
		radius = tonumber(blast:GetAttribute("Radius")) or radius
	end

	trigger.Touched:Connect(function(hit: BasePart)
		if not isArmed(model) then
			return
		end
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if player == nil or not canTriggerFor(player) then
			return
		end

		model:SetAttribute("Armed", false)
		if wire ~= nil and wire:IsA("BasePart") then
			animate(wire, { Transparency = 1 }, 0.1)
		end

		local center = if blast ~= nil and blast:IsA("BasePart") then (blast :: BasePart).Position else trigger.Position
		playWorldSound(def.snap, trigger.Position, 0.75)
		flash(center)
		playWorldSound(def.blast, center, 1)

		-- урон с падением по радиусу: центр — почти смерть, край — царапина
		for _, other in ipairs(Players:GetPlayers()) do
			local position = characterPosition(other)
			if position ~= nil then
				local distance = (position - center).Magnitude
				if distance <= radius then
					local scaled = damage * (1 - 0.55 * (distance / math.max(1, radius)))
					damagePlayer(other, scaled)
				end
			end
		end

		Net.trapTriggered():FireAllClients({
			trap = "Tripwire",
			position = center,
			radius = radius,
			damage = damage,
			victim = player.UserId,
		})

		rearmLater(model, if wire ~= nil and wire:IsA("BasePart") then { wire :: BasePart } else {}, def.rearmSeconds)
	end)
end

-- Обезвреживание растяжки: держим E 1.6 с на Grenade_Body (тег DefusePoint).
local function addDefusePrompt(model: Model): ()
	local point = model:FindFirstChild("DefusePoint", true)
	if point == nil or not point:IsA("BasePart") then
		return
	end
	if point:FindFirstChild("DefusePrompt") ~= nil then
		return
	end

	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "DefusePrompt"
	prompt.ActionText = "Обезвредить растяжку"
	prompt.ObjectText = "Граната на проволоке"
	prompt.HoldDuration = S3.defuseHoldTime
	prompt.MaxActivationDistance = 8
	prompt.RequiresLineOfSight = false
	prompt.KeyboardKeyCode = Enum.KeyCode.E
	prompt.Parent = point

	prompt.Triggered:Connect(function(player: Player)
		if model:GetAttribute("Defused") == true then
			return
		end
		local state = PlayerState.tryGet(player)
		if state == nil or not state.inMatch then
			return
		end

		model:SetAttribute("Defused", true)
		model:SetAttribute("Armed", false)
		local wire = model:FindFirstChild("Wire", true)
		if wire ~= nil and wire:IsA("BasePart") then
			animate(wire, { Transparency = 0.85 }, 0.2)
		end
		playWorldSound(T.tripwire.snap, point.Position, 0.5)
		Net.notify(player, "Растяжка обезврежена", "info")
		Net.trapTriggered():FireAllClients({ trap = "Defused", position = point.Position })
	end)
end

-- ---------------------------------------------------------------- нора с пауками
local function bindSpiderHole(model: Model): ()
	local def = T.spiderhole
	if not def.enabled then
		return
	end
	local trigger = triggerPartOf(model)
	if trigger == nil then
		warn("[TrapService] у «" .. model.Name .. "» нет TouchTrigger — нора не работает")
		return
	end

	trigger.Touched:Connect(function(hit: BasePart)
		if not isArmed(model) then
			return
		end
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if player == nil or not canTriggerFor(player) then
			return
		end

		model:SetAttribute("Armed", false)

		local lid = model:FindFirstChild("HatchLid", true)
		if lid ~= nil and lid:IsA("BasePart") then
			animate(lid, {
				CFrame = lid.CFrame * CFrame.Angles(math.rad(-96), 0, 0),
				Transparency = 0.35,
			}, 0.45)
		end

		local damage = tonumber(model:GetAttribute("Damage")) or def.damage
		damagePlayer(player, damage)
		playWorldSound(def.open, trigger.Position, 0.85)
		Net.trapTriggered():FireAllClients({
			trap = "SpiderHole",
			position = trigger.Position,
			damage = damage,
			victim = player.UserId,
		})

		rearmLater(model, if lid ~= nil and lid:IsA("BasePart") then { lid :: BasePart } else {}, def.rearmSeconds)
	end)
end

-- ---------------------------------------------------------------- регистрация и перезапуск
local function bindTrap(instance: Instance): ()
	if bound[instance] then
		return
	end
	if not instance:IsA("Model") then
		return
	end
	bound[instance] = true

	if CollectionService:HasTag(instance, T.punji.tag) then
		bindPunji(instance)
	elseif CollectionService:HasTag(instance, T.tripwire.tag) then
		bindTripwire(instance)
		addDefusePrompt(instance)
	elseif CollectionService:HasTag(instance, T.spiderhole.tag) then
		bindSpiderHole(instance)
	end
end

function TrapService.resetAll(): ()
	for _, tag in ipairs({ T.punji.tag, T.tripwire.tag, T.spiderhole.tag }) do
		for _, instance in ipairs(CollectionService:GetTagged(tag)) do
			if instance:IsA("Model") then
				for _, part in ipairs(instance:GetDescendants()) do
					if part:IsA("BasePart") then
						restoreVisual(part)
					end
				end
				instance:SetAttribute("Armed", true)
				instance:SetAttribute("Defused", false)
			end
		end
	end
end

function TrapService.init(matchApi: MatchApi): ()
	for _, tag in ipairs({ T.punji.tag, T.tripwire.tag, T.spiderhole.tag }) do
		for _, instance in ipairs(CollectionService:GetTagged(tag)) do
			bindTrap(instance)
		end
		CollectionService:GetInstanceAddedSignal(tag):Connect(bindTrap)
	end

	matchApi.onMatchStart(function()
		TrapService.resetAll()
	end)

	local counts = {
		"пунджи " .. #CollectionService:GetTagged(T.punji.tag),
		"растяжки " .. #CollectionService:GetTagged(T.tripwire.tag),
		"норы " .. #CollectionService:GetTagged(T.spiderhole.tag),
	}
	print("[TrapService] готов: " .. table.concat(counts, ", ") .. " (перезарядка "
		.. T.punji.rearmSeconds .. "/" .. T.tripwire.rearmSeconds .. "/" .. T.spiderhole.rearmSeconds .. " c)")
end

return TrapService
