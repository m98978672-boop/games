--!nonstrict
--[[
	CharacterService — выдача роли, внешнего вида и базовых параметров персонажа.
	Путь в Explorer: ServerScriptService/CharacterService (Script)

	Что делает:
	* на каждый респавн применяет SoldierMorphSystem по атрибуту Role (1..4 слот);
	* держит WalkSpeed/JumpPower/Health строго по GameConfig.Character;
	* в лобби ставит SafeZone = true (оружие заблокировано), в туннелях — false;
	* следит за кровотечением/хромотой/отравлением (атрибуты TrapSystem/EnemyAI)
	  и снимает их по таймеру — это единственное место, где меняется скорость;
	* по смерти в туннелях помечает Downed и передаёт управление RoundDirector.

	Морф никогда не удаляет Head/Neck и не пересоздаёт персонажа.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))
local Net = require(Modules:WaitForChild("Net"))

local SoldierMorphSystem = require(script.Parent:WaitForChild("SoldierMorphSystem"))

local ATTR = GameConfig.Attributes
local CHAR = GameConfig.Character

local stateByPlayer = {}

-- ===========================================================================
-- ЭФФЕКТЫ СОСТОЯНИЯ
-- ===========================================================================
local function applySpeed(player, state)
	if not state.humanoid or state.humanoid.Health <= 0 then
		return
	end
	local crawling = state.character and state.character:GetAttribute(ATTR.Crawling) == true
	local hobbled = player:GetAttribute(ATTR.Hobbled) == true
	local poisoned = player:GetAttribute(ATTR.Poisoned) == true
	local speed = GameConfig.GetWalkSpeed(crawling, hobbled)
	if poisoned then
		speed *= 0.85
	end
	state.humanoid.WalkSpeed = speed
end

-- ===========================================================================
-- ПЕРСОНАЖ
-- ===========================================================================
local function onCharacterAdded(player, character)
	local state = stateByPlayer[player]
	if not state then
		return
	end
	state.character = character

	local humanoid = character:WaitForChild("Humanoid", 15)
	if not humanoid then
		return
	end
	state.humanoid = humanoid

	humanoid.MaxHealth = CHAR.Health
	humanoid.Health = CHAR.Health
	humanoid.JumpPower = CHAR.JumpPower
	humanoid.UseJumpPower = true
	humanoid.WalkSpeed = GameConfig.GetWalkSpeed(false, player:GetAttribute(ATTR.Hobbled) == true)
	humanoid.BreakJointsOnDeath = true

	player:SetAttribute(ATTR.Downed, false)
	player:SetAttribute(ATTR.Crawling, false)
	character:SetAttribute(ATTR.Crawling, false)
	character:SetAttribute(ATTR.HideInLobby, false)

	-- Морф: применяем к уже живому персонажу, пистолет выдаёт EquipmentSystem.
	local role = player:GetAttribute(ATTR.Role) or "Assault"
	-- Наборы солдат создаёт Builder: если сервер стартовал раньше сценария,
	-- ждём папку и пробуем морф ещё несколько раз.
	local ok, roleInfo = SoldierMorphSystem.Apply(player, character, role)
	if not ok then
		warn("[CharacterService] морф не применён: " .. tostring(roleInfo))
		task.spawn(function()
			for attempt = 1, 6 do
				task.wait(1)
				if not character.Parent or character ~= player.Character then
					return
				end
				local retryOk = SoldierMorphSystem.Apply(player, character, player:GetAttribute(ATTR.Role) or role)
				if retryOk then
					return
				end
			end
		end)
	end

	-- В лобби оружие заблокировано, в туннелях — нет.
	player:SetAttribute(ATTR.SafeZone, player:GetAttribute(ATTR.Deployed) ~= true)

	humanoid.Died:Connect(function()
		state.humanoid = nil
		local deployed = player:GetAttribute(ATTR.Deployed) == true
		if deployed then
			player:SetAttribute(ATTR.Downed, true)
			player:SetAttribute(ATTR.Crawling, false)
			player:SetAttribute(ATTR.SafeZone, true)
			player:SetAttribute(ATTR.Oxygen, 1)
			player:SetAttribute(ATTR.InWater, false)
			AudioManager.Play3D("BoneSnap", character:FindFirstChild("HumanoidRootPart") or character)
			Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message, "Ты выбыл. Отряд продолжает без тебя.", 4)
			-- Смерть в туннелях окончательная для этого забега: боец возвращается
			-- в лагерь и наблюдает за остальными. RoomDirector увидит, что живых нет,
			-- и вызовет концовку «Погребённые заживо».
			task.delay(4, function()
				if player.Parent and player:GetAttribute(ATTR.Downed) == true then
					player:SetAttribute(ATTR.Deployed, false)
					if player.Character == nil then
						pcall(function()
							player:LoadCharacter()
						end)
					end
				end
			end)
		end
	end)

	player:GetAttributeChangedSignal(ATTR.Crawling):Connect(function()
		applySpeed(player, state)
	end)
	character:GetAttributeChangedSignal(ATTR.Crawling):Connect(function()
		applySpeed(player, state)
	end)
end

local function setupPlayer(player)
	stateByPlayer[player] = { character = nil, humanoid = nil }

	if player:GetAttribute(ATTR.Role) == nil then
		local slot = player:GetAttribute(ATTR.SquadSlot) or 1
		player:SetAttribute(ATTR.Role, SoldierMorphSystem.GetRoleForSlot(slot))
	end
	if player:GetAttribute(ATTR.SquadSlot) == nil then
		player:SetAttribute(ATTR.SquadSlot, 1)
	end
	if player:GetAttribute(ATTR.Hobbled) == nil then
		player:SetAttribute(ATTR.Hobbled, false)
	end
	if player:GetAttribute(ATTR.Poisoned) == nil then
		player:SetAttribute(ATTR.Poisoned, false)
	end

	player:GetAttributeChangedSignal(ATTR.Hobbled):Connect(function()
		local state = stateByPlayer[player]
		if state then
			applySpeed(player, state)
		end
	end)
	player:GetAttributeChangedSignal(ATTR.Poisoned):Connect(function()
		local state = stateByPlayer[player]
		if state then
			applySpeed(player, state)
		end
	end)
	player:GetAttributeChangedSignal(ATTR.Role):Connect(function()
		-- Смена роли в лобби перекрашивает бойца сразу, без респавна.
		local character = player.Character
		if character and player:GetAttribute(ATTR.Deployed) ~= true then
			SoldierMorphSystem.Apply(player, character, player:GetAttribute(ATTR.Role))
		end
	end)

	player.CharacterAdded:Connect(function(character)
		task.spawn(onCharacterAdded, player, character)
	end)
	if player.Character then
		task.spawn(onCharacterAdded, player, player.Character)
	end
end

for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(setupPlayer, player)
end
Players.PlayerAdded:Connect(setupPlayer)
Players.PlayerRemoving:Connect(function(player)
	stateByPlayer[player] = nil
end)

-- ===========================================================================
-- КРОВОТЕЧЕНИЕ (постоянный тик, пока атрибут включён)
-- ===========================================================================
task.spawn(function()
	while true do
		task.wait(2)
		for player, state in pairs(stateByPlayer) do
			if player:GetAttribute(ATTR.Bleeding) == true and state.humanoid and state.humanoid.Health > 0 then
				state.humanoid:TakeDamage(2)
				local character = state.character
				if character then
					local part = character:FindFirstChild("HumanoidRootPart")
					if part then
						AudioManager.Play3D("HeartBeat", part)
					end
				end
			end
		end
	end
end)

warn("[CharacterService] готов: морф по ролям, состояния, скорость")
