--!strict
--[[
	PickupService — подбираемые предметы подземелья: патроны (Amount), батарейки (Charge),
	аптечки (Heal) и точки случайного лута (LootSpawn: LootType + Chance).

	Куда положить: ServerScriptService/GameServer/Services/PickupService  (ModuleScript)

	Всё сделано на ProximityPrompt — сервер получает Triggered сам, поэтому подобрать
	предмет «дистанционно» из эксплойта нельзя. Подобранное на матч исчезает и
	возвращается (вместе с новым роллом лута) на старте следующего матча.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local PlayerState = require(script.Parent:WaitForChild("PlayerState"))

local PickupService = {}

local S = Config.STAGE2
local PICKUP_TAGS = { "AmmoPickup", "BatteryPickup", "MedkitPickup" }

export type MatchApi = {
	onMatchStart: (callback: (roster: { any }, mode: Config.LobbyMode) -> ()) -> (),
	onMatchEnd: (callback: () -> ()) -> (),
}

type Consumed = { model: Instance, parent: Instance }

local consumed: { Consumed } = {}
local lootSpawned: { Instance } = {}
local random = Random.new()

local function partOf(instance: Instance): BasePart?
	if instance:IsA("BasePart") then
		return instance
	end
	local primary = (instance :: any).PrimaryPart
	if primary ~= nil and primary:IsA("BasePart") then
		return primary
	end
	return instance:FindFirstChildWhichIsA("BasePart", true)
end

local function ensurePrompt(model: Instance): ProximityPrompt?
	local existing = model:FindFirstChild("PickupPrompt")
	if existing ~= nil and existing:IsA("ProximityPrompt") then
		return existing
	end
	local host = partOf(model)
	if host == nil then
		return nil
	end
	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "PickupPrompt"
	prompt.ActionText = "Взять"
	prompt.ObjectText = tostring(model:GetAttribute("ItemId") or model.Name)
	prompt.HoldDuration = 0.15
	prompt.MaxActivationDistance = 9
	prompt.RequiresLineOfSight = false
	prompt.KeyboardKeyCode = Enum.KeyCode.E
	prompt.Parent = host
	return prompt
end

local function kindOf(model: Instance): string?
	for _, tag in ipairs(PICKUP_TAGS) do
		if CollectionService:HasTag(model, tag) then
			return tag
		end
	end
	return nil
end

local function consume(model: Instance): ()
	if model.Parent == nil then
		return
	end
	table.insert(consumed, { model = model, parent = model.Parent })
	local prompt = model:FindFirstChild("PickupPrompt", true)
	if prompt ~= nil and prompt:IsA("ProximityPrompt") then
		prompt.Enabled = false
	end
	model.Parent = nil -- держим в памяти, чтобы вернуть на старте следующего матча
end

local function restoreAll(): ()
	for _, entry in ipairs(consumed) do
		if entry.model.Parent == nil then
			entry.model.Parent = entry.parent
		end
		local prompt = entry.model:FindFirstChild("PickupPrompt", true)
		if prompt ~= nil and prompt:IsA("ProximityPrompt") then
			prompt.Enabled = true
		end
	end
	table.clear(consumed)

	for _, spawned in ipairs(lootSpawned) do
		if spawned.Parent ~= nil then
			spawned:Destroy()
		end
	end
	table.clear(lootSpawned)
end

local function givePickup(player: Player, model: Instance, kind: string): ()
	local state = PlayerState.ensure(player)
	if not state.inMatch or not PlayerState.isAlive(state) then
		return
	end

	if kind == "AmmoPickup" then
		local amount = tonumber(model:GetAttribute("Amount")) or S.ammoPickupAmount
		local added = PlayerState.addReserve(state, amount)
		if added <= 0 then
			Net.notify(player, "Запас патронов уже полон", "warn")
			return
		end
		Net.notify(player, "+" .. added .. " патронов в запас (R — перезарядка)", "info")
	elseif kind == "BatteryPickup" then
		local charge = tonumber(model:GetAttribute("Charge")) or S.batteryPickupSeconds
		local added = PlayerState.addBattery(state, charge)
		if added <= 0 then
			Net.notify(player, "Батарея фонаря и так полна", "warn")
			return
		end
		Net.notify(player, "+" .. math.floor(added) .. " c заряда фонаря", "info")
	elseif kind == "MedkitPickup" then
		local humanoid = PlayerState.humanoid(state)
		if humanoid == nil then return end
		local heal = tonumber(model:GetAttribute("Heal")) or 50
		local character = player.Character
		local isMedic = player:GetAttribute("SoldierRole") == 2
			or (character ~= nil and character:GetAttribute("SoldierRole") == 2)
		if isMedic then heal *= Config.STAGE6.traps.bambooViper.medicHealMultiplier end
		local needsHeal = humanoid.Health < humanoid.MaxHealth or state.bleeding
		local wasPoisoned = state.poisoned
		local canCure = isMedic and wasPoisoned
		if not needsHeal and not canCure then
			if state.poisoned then
				Net.notify(player, "Яд может нейтрализовать только Медик (роль 2)", "warn")
			else
				Net.notify(player, "Здоровье полное — аптечка не нужна", "warn")
			end
			return
		end
		humanoid.Health = math.min(humanoid.MaxHealth, humanoid.Health + heal)
		local stopped = PlayerState.setBleeding(state, false)
		local cured = if canCure then PlayerState.setPoison(state, false) else false
		Net.notify(player, "+" .. math.floor(heal) .. " HP"
			.. (if stopped then " · кровотечение остановлено" else "")
			.. (if cured then " · яд выведен Медиком" else "")
			.. (if wasPoisoned and not isMedic then " · яд остаётся, нужен Медик" else ""), "info")
	else
		return
	end

	PlayerState.broadcast(state, true)
	consume(model)
end

local function bindPickup(model: Instance): ()
	if model:GetAttribute("PickupBound") == true then
		return
	end
	local prompt = ensurePrompt(model)
	if prompt == nil then
		warn("[PickupService] у «" .. model.Name .. "» нет ни одной BasePart — подсказку не повесить")
		return
	end
	local kind = kindOf(model)
	if kind == nil then
		return
	end
	model:SetAttribute("PickupBound", true)
	prompt.Triggered:Connect(function(player: Player)
		givePickup(player, model, kind)
	end)
end

-- Точки случайного лута: на каждый матч свой ролл (Chance из атрибута точки).
local function rollLoot(): ()
	local templates = ReplicatedStorage:FindFirstChild("Assets")
	local pickups = if templates ~= nil then templates:FindFirstChild("Pickups") else nil
	if pickups == nil then
		return
	end

	for _, spawnPoint in ipairs(CollectionService:GetTagged("LootSpawn")) do
		if not spawnPoint:IsDescendantOf(Workspace) then
			continue
		end
		local chance = tonumber(spawnPoint:GetAttribute("Chance")) or 0.4
		local lootType = tostring(spawnPoint:GetAttribute("LootType") or "Ammo")
		if random:NextNumber() > chance then
			continue
		end
		if not spawnPoint:IsA("BasePart") then
			continue
		end

		local templateName = if lootType == "Battery" then "BatteryPickup" elseif lootType == "Medkit" then "MedkitPickup" else "AmmoBox"
		local template = pickups:FindFirstChild(templateName, true)
		if template == nil then
			continue
		end

		local clone = template:Clone()
		clone.Name = templateName .. "_Loot_" .. tostring(random:NextInteger(1000, 9999))
		local primary = partOf(clone)
		if primary ~= nil then
			primary.CFrame = (spawnPoint :: BasePart).CFrame * CFrame.new(0, primary.Size.Y * 0.5 + 0.4, 0)
		end
		if templateName == "AmmoBox" then
			CollectionService:AddTag(clone, "AmmoPickup")
			clone:SetAttribute("Amount", S.ammoPickupAmount)
			clone:SetAttribute("ItemId", "Ammo")
		elseif templateName == "BatteryPickup" then
			CollectionService:AddTag(clone, "BatteryPickup")
			clone:SetAttribute("Charge", S.batteryPickupSeconds)
			clone:SetAttribute("ItemId", "Battery")
		else
			CollectionService:AddTag(clone, "MedkitPickup")
			clone:SetAttribute("Heal", 50)
			clone:SetAttribute("ItemId", "Medkit")
		end
		clone.Parent = spawnPoint.Parent
		table.insert(lootSpawned, clone)
		bindPickup(clone)
	end
end

function PickupService.init(matchService: MatchApi): ()
	matchService.onMatchStart(function(_roster: { any }, _mode: Config.LobbyMode)
		restoreAll()
		rollLoot()
	end)
	matchService.onMatchEnd(function()
		restoreAll()
	end)

	for _, tag in ipairs(PICKUP_TAGS) do
		for _, model in ipairs(CollectionService:GetTagged(tag)) do
			bindPickup(model)
		end
		CollectionService:GetInstanceAddedSignal(tag):Connect(bindPickup)
	end

	print("[PickupService] готов: патроны/батарейки/аптечки на ProximityPrompt, лут-точки роллятся на матч")
end

return PickupService
