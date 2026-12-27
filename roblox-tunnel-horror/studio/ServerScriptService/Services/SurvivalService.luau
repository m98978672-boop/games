--!strict
--[[
	SurvivalService — стойки (стоя / присед / ползание), спринт и выносливость.
	Сервер сам решает, какая скорость и какой хитбокс у игрока: клиент присылает только
	намерение { stance = "Stand"|"Crouch"|"Crawl", sprint = boolean } в Remotes/CrouchState.

	Куда положить: ServerScriptService/GameServer/Services/SurvivalService  (ModuleScript)

	Правила:
	  Stand  16 studs/s, прыжок разрешён, стамина восстанавливается 12/с;
	  Sprint 24 studs/s (Shift), жрёт 18/с, включается только при стамине > 12;
	  Crouch  8 studs/s, прыжок запрещён, стамина восстанавливается 12/с;
	  Crawl   5.5 studs/s, хитбокс 2×1.2×2 (в лаз 3.5×3.2 пролезает), стамина +6/с.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local AntiExploit = require(script.Parent:WaitForChild("AntiExploit"))
local PlayerState = require(script.Parent:WaitForChild("PlayerState"))

local SurvivalService = {}

local S = Config.STAGE2
local S3 = Config.STAGE3

type RigOriginal = {
	rootSize: Vector3,
	hipHeight: number,
	jumpPower: number,
	walkSpeed: number,
}

local originals: { [Model]: RigOriginal } = {}
local lastSprintAt: { [Player]: number } = {}

local function rememberRig(character: Model, humanoid: Humanoid): RigOriginal
	local cached = originals[character]
	if cached ~= nil then
		return cached
	end
	local root = character:FindFirstChild("HumanoidRootPart")
	local size = Vector3.new(2, 2, 1)
	if root ~= nil and root:IsA("BasePart") then
		size = root.Size
	end
	local record: RigOriginal = {
		rootSize = size,
		hipHeight = humanoid.HipHeight,
		jumpPower = humanoid.JumpPower,
		walkSpeed = humanoid.WalkSpeed,
	}
	originals[character] = record
	return record
end

-- Применяет к персонажу скорость/прыжок/хитбокс согласно стойке и спринту.
local function applyStance(state: PlayerState.State): ()
	local character = PlayerState.character(state)
	local humanoid = PlayerState.humanoid(state)
	if character == nil or humanoid == nil then
		return
	end

	local record = rememberRig(character, humanoid)
	local stance = state.stance
	local speed = S.speeds.Stand
	if stance == "Crouch" then
		speed = S.speeds.Crouch
	elseif stance == "Crawl" then
		speed = S.speeds.Crawl
	elseif state.sprinting then
		speed = S.speeds.Sprint
	end
	-- вода (этап 3): серверное замедление, чтобы клиент не мог «плавать со скоростью бега»
	speed = speed * (state.envSpeedMult > 0 and state.envSpeedMult or 1)
	humanoid.WalkSpeed = speed

	local low = stance ~= "Stand"
	humanoid.UseJumpPower = true
	humanoid.JumpPower = if low then 0 else record.jumpPower

	local root = character:FindFirstChild("HumanoidRootPart")
	if root ~= nil and root:IsA("BasePart") then
		-- R6 игнорирует HipHeight: если уменьшить высоту корня, персонаж повиснет в воздухе,
		-- поэтому у R6 хитбокс сжимаем только по горизонтали (см. Config.STAGE2.crawlRootSizeR6)
		local lowSize = if humanoid.RigType == Enum.HumanoidRigType.R6 then S.crawlRootSizeR6 else S.crawlRootSize
		root.Size = if low then lowSize else record.rootSize
	end

	if humanoid.RigType == Enum.HumanoidRigType.R15 then
		if stance == "Crawl" then
			humanoid.HipHeight = S.crawlHipHeight
		elseif stance == "Crouch" then
			humanoid.HipHeight = record.hipHeight * 0.75
		else
			humanoid.HipHeight = record.hipHeight
		end
	end
end

SurvivalService.applyStance = applyStance

-- Морф (SoldierMorphSystem) меняет тело внутри того же Model: старые части
-- удаляются, клон вставляется. Кэш rig-оригиналов по Model нужно сбросить,
-- иначе Stand восстановит старый rootSize / hipHeight до морфа.
function SurvivalService.forgetRig(character: Model): ()
	originals[character] = nil
end

function SurvivalService.resetStance(player: Player): ()
	local state = PlayerState.tryGet(player)
	if state == nil then
		return
	end
	state.stance = "Stand"
	state.sprinting = false
	state.stamina = S.stamina
	applyStance(state)
end

local statusApplied: { [Player]: boolean } = {}

local function updateTrapStatus(player: Player, state: PlayerState.State, now: number, interval: number): ()
	if state.poisoned then
		if now >= state.poisonUntil then
			PlayerState.setPoison(state, false)
			Net.notify(player, "Яд бамбуковой гадюки вышел", "info")
			PlayerState.broadcast(state, true)
		else
			local poisonedHumanoid = PlayerState.humanoid(state)
			if poisonedHumanoid ~= nil and poisonedHumanoid.Health > 0 then
				poisonedHumanoid:TakeDamage(state.poisonDamagePerSecond * interval)
			end
		end
	end

	local crawling = PlayerState.hasTrapStatus(state, "crawl")
	local slowed = PlayerState.hasTrapStatus(state, "slow")
	local lame = PlayerState.hasTrapStatus(state, "lame")
	local trapped = PlayerState.hasTrapStatus(state, "trapped")
	local active = crawling or slowed or lame or trapped
	if active then state.sprinting = false end
	if crawling and state.stance ~= "Crawl" then
		PlayerState.setStance(state, "Crawl")
	elseif not crawling and statusApplied[player] == true and state.stance == "Crawl" then
		-- После бамбуковой плети возвращаем обычную стойку, а не застреваем в ползании.
		PlayerState.setStance(state, "Stand")
	end
	if active or statusApplied[player] == true then
		applyStance(state)
		local humanoid = PlayerState.humanoid(state)
		if humanoid ~= nil then
			if trapped then
				humanoid.WalkSpeed = 0
				humanoid.JumpPower = 0
			else
				if slowed then humanoid.WalkSpeed *= 0.55 end
				if lame then humanoid.WalkSpeed *= 0.65 end
			end
		end
		statusApplied[player] = active
		PlayerState.broadcast(state, false)
	end
end

local function staminaLoop(): ()
	task.spawn(function()
		local interval = 1 / math.max(1, S.tickHz)
		while true do
			task.wait(interval)
			local now = os.clock()
			for _, player in ipairs(Players:GetPlayers()) do
				local state = PlayerState.tryGet(player)
				if state ~= nil and state.inMatch and PlayerState.isAlive(state) then
					updateTrapStatus(player, state, now, interval)
					local humanoid = PlayerState.humanoid(state)
					local moving = humanoid ~= nil and humanoid.MoveDirection.Magnitude > 0.1
					if state.sprinting and moving then
						lastSprintAt[player] = now
						state.stamina = math.max(0, state.stamina - S.sprintDrainPerSecond * interval)
						if state.stamina <= 0 then
							state.sprinting = false
							applyStance(state)
							Net.notify(player, "Задыхаетесь — бежать больше не можете", "warn")
						end
					elseif now - (lastSprintAt[player] or 0) > S.regenDelay then
						local regen = if state.stance == "Crawl" then S.crawlRegenPerSecond else S.regenPerSecond
						state.stamina = math.min(S.stamina, state.stamina + regen * interval)
					end

					-- кровотечение (этап 3): медленно снимает HP, пока не истечёт время или не выпьют аптечку
					if state.bleeding then
						if now >= state.bleedUntil then
							state.bleeding = false
							Net.notify(player, "Кровотечение остановилось", "info")
							PlayerState.broadcast(state, true)
						else
							local bleedingHumanoid = PlayerState.humanoid(state)
							if bleedingHumanoid ~= nil and bleedingHumanoid.Health > 0 then
								bleedingHumanoid:TakeDamage(S3.bleedDamagePerSecond * interval)
							end
						end
					end
				end
			end
		end
	end)
end

local function watchPlayer(player: Player): ()
	player.CharacterAdded:Connect(function(character: Model)
		local humanoid = character:WaitForChild("Humanoid", 10)
		if humanoid == nil or not humanoid:IsA("Humanoid") then
			return
		end
		if originals[character] == nil then
			rememberRig(character, humanoid)
		end
		task.defer(function()
			local state = PlayerState.tryGet(player)
			if state ~= nil then
				state.stance = "Stand"
				state.sprinting = false
				applyStance(state)
				PlayerState.broadcast(state, true)
			end
		end)

		humanoid.Died:Connect(function()
			originals[character] = nil
			local state = PlayerState.tryGet(player)
			if state ~= nil then
				state.sprinting = false
				state.flashlightOn = false
				PlayerState.broadcast(state, true)
			end
		end)
	end)
	player.CharacterRemoving:Connect(function(character: Model)
		originals[character] = nil
	end)
end

function SurvivalService.init(): ()
	Net.crouchState().OnServerEvent:Connect(function(player: Player, payload: unknown)
		if not AntiExploit.consume(player, "stance", 1) then
			return
		end
		local data = AntiExploit.table(payload)
		if data == nil then
			return
		end
		local state = PlayerState.ensure(player)
		if not state.inMatch or not PlayerState.isAlive(state) then
			return
		end

		local stance = AntiExploit.oneOf(data.stance, { "Stand", "Crouch", "Crawl" })
		local forcedCrawl = PlayerState.hasTrapStatus(state, "crawl")
		local trapped = PlayerState.hasTrapStatus(state, "trapped")
		if stance ~= nil and (not forcedCrawl or stance == "Crawl") and not trapped then
			if PlayerState.setStance(state, stance :: PlayerState.Stance) then
				applyStance(state)
				PlayerState.broadcast(state, true)
			end
		end

		local sprint = AntiExploit.boolean(data.sprint)
		if sprint ~= nil then
			local canSprint = sprint
				and not trapped
				and state.stance == "Stand"
				and state.stamina > S.sprintMinStamina
				and PlayerState.isAlive(state)
			if canSprint ~= state.sprinting then
				state.sprinting = canSprint
				applyStance(state)
				PlayerState.broadcast(state, true)
			end
		end
	end)

	Players.PlayerAdded:Connect(watchPlayer)
	for _, player in ipairs(Players:GetPlayers()) do
		watchPlayer(player)
	end
	Players.PlayerRemoving:Connect(function(player: Player)
		lastSprintAt[player] = nil
		statusApplied[player] = nil
	end)

	staminaLoop()
	print("[SurvivalService] готов: стойки Stand/Crouch/Crawl, спринт с " .. S.sprintMinStamina .. " стамины")
end

return SurvivalService
