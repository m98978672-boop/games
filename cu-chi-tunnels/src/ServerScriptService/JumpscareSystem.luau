--!nonstrict
--[[
	JumpscareSystem — пять скримеров туннелей Кути.
	Путь в Explorer: ServerScriptService/JumpscareSystem (Script)

	Скримеры:
	1 MonsterFace  — лицо Монстра (его срывает EnemyAI с JumpscareCamAnchor);
	2 TunnelFace   — бледное лицо в темноте впереди;
	3 WallHand     — рука из стены у виска;
	4 BatSwarm     — летучие мыши из щели;
	5 FallingBody  — тело бойца падает сверху.

	Сервер решает КОГДА и КАКОЙ скример показать (страх растёт от низкого
	здоровья, кислорода, кровотечения, глубины и заложенной C4), клиент
	(JumpscareClient) рисует эффект и на секунду забирает камеру.

	Контракт: RE_Jumpscare FireClient(player, kind: string, payload: table)
	  payload.position — Vector3 (мировая точка), payload.anchor — CFrame,
	  payload.seconds — длительность, payload.source — откуда шум.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local ATTR = GameConfig.Attributes

local nextScare = {} -- [player] = os.clock()
local fearBoost = {} -- [player] = number (0..1), поднимается событиями
local KINDS_BY_SECTOR = {
	[1] = { "TunnelFace", "WallHand" },
	[2] = { "TunnelFace", "BatSwarm", "FallingBody", "WallHand" },
	[3] = { "WallHand", "BatSwarm", "FallingBody", "TunnelFace" },
}

-- ===========================================================================
-- СЛУЖЕБНОЕ
-- ===========================================================================
local function rootOf(player)
	local character = player.Character
	return character and character:FindFirstChild("HumanoidRootPart") or nil
end

local function humanoidOf(player)
	local character = player.Character
	return character and character:FindFirstChildOfClass("Humanoid") or nil
end

local function isDeployed(player)
	return player:GetAttribute(ATTR.Deployed) == true and player:GetAttribute(ATTR.Escaped) ~= true
end

local function fearLevel(player)
	local humanoid = humanoidOf(player)
	local fear = 0
	if humanoid then
		local healthRatio = humanoid.Health / math.max(humanoid.MaxHealth, 1)
		fear += (1 - healthRatio) * 0.55
	end
	local oxygen = player:GetAttribute(ATTR.Oxygen) or 1
	fear += (1 - oxygen) * 0.4
	if player:GetAttribute(ATTR.Bleeding) == true then
		fear += 0.2
	end
	if player:GetAttribute("HasCursedHeart") == true then
		fear += 0.3
	end
	local sector = player:GetAttribute(ATTR.Sector) or 1
	fear += (sector - 1) * 0.12
	if player:GetAttribute(ATTR.C4Placed) == true then
		fear += 0.25
	end
	fear += fearBoost[player] or 0
	return math.clamp(fear, 0, 1)
end

local function secondsUntilScare(fear)
	-- Спокойствие: ~55 с. Паника: ~8 с.
	return 55 - fear * 47 + math.random() * 6
end

local function pickKind(player)
	local sector = player:GetAttribute(ATTR.Sector) or 1
	local pool = KINDS_BY_SECTOR[sector] or KINDS_BY_SECTOR[1]
	return pool[math.random(1, #pool)]
end

local function buildPayload(kind, player)
	local root = rootOf(player)
	if not root then
		return nil
	end
	local look = root.CFrame.LookVector
	local right = root.CFrame.RightVector
	local up = root.CFrame.UpVector

	if kind == "TunnelFace" then
		return {
			position = root.Position + look * 9 + up * 0.4,
			seconds = 1.35,
			source = "tunnel",
		}
	elseif kind == "WallHand" then
		return {
			position = root.Position + right * 2.4 + up * 0.2,
			seconds = 1.15,
			source = "wall",
		}
	elseif kind == "BatSwarm" then
		return {
			position = root.Position + look * 4 + up * 2.4,
			seconds = 1.6,
			source = "ceiling",
		}
	elseif kind == "FallingBody" then
		return {
			position = root.Position + look * 3.2 + up * 3.4,
			seconds = 1.45,
			source = "above",
		}
	end
	return { position = root.Position + look * 4, seconds = 1.2 }
end

local function scare(player, kind, payload)
	if not player.Parent or not isDeployed(player) then
		return
	end
	Net.Event("Jumpscare"):FireClient(player, kind, payload)
	fearBoost[player] = 0
	nextScare[player] = os.clock() + secondsUntilScare(fearLevel(player))
end

-- ===========================================================================
-- ПУБЛИЧНЫЙ ТРИГГЕР ДЛЯ ДРУГИХ СИСТЕМ (через атрибут, чтобы не плодить модули)
-- ===========================================================================
-- RoundDirector/EnemyAI стреляют RE_Jumpscare сами; здесь — только атмосфера.
-- Дополнительный «страх» системам достаточно поднять атрибутом ScareBoost.
local function watchScareBoost(player)
	player:GetAttributeChangedSignal("ScareBoost"):Connect(function()
		local value = player:GetAttribute("ScareBoost")
		if type(value) == "number" then
			fearBoost[player] = math.clamp((fearBoost[player] or 0) + value, 0, 1)
			player:SetAttribute("ScareBoost", nil)
		end
	end)
end

local function setupPlayer(player)
	nextScare[player] = os.clock() + 20 + math.random() * 30
	watchScareBoost(player)
end

for _, player in ipairs(Players:GetPlayers()) do
	setupPlayer(player)
end
Players.PlayerAdded:Connect(setupPlayer)
Players.PlayerRemoving:Connect(function(player)
	nextScare[player] = nil
	fearBoost[player] = nil
end)

-- ===========================================================================
-- СОБЫТИЯ РАУНДА
-- ===========================================================================
Net.BindableEvent("RoundPhase").Event:Connect(function(phase, data)
	if phase == "altar" then
		-- Взяли проклятое сердце: отряд получает скример сразу.
		for _, player in ipairs(Players:GetPlayers()) do
			if isDeployed(player) then
				local payload = buildPayload("TunnelFace", player)
				if payload then
					payload.seconds = 1.8
					scare(player, "TunnelFace", payload)
				end
				AudioManager.Play3D("SecretWhisper", rootOf(player) or Workspace)
			end
		end
	elseif phase == "c4" then
		for _, player in ipairs(Players:GetPlayers()) do
			fearBoost[player] = 0.45
		end
	elseif phase == "sector3" then
		for _, player in ipairs(Players:GetPlayers()) do
			fearBoost[player] = 0.25
		end
	elseif phase == "over" then
		for _, player in ipairs(Players:GetPlayers()) do
			nextScare[player] = os.clock() + 30
			fearBoost[player] = 0
		end
	end
end)

-- ===========================================================================
-- ЦИКЛ АТМОСФЕРЫ
-- ===========================================================================
task.spawn(function()
	while true do
		task.wait(3)
		local now = os.clock()
		for _, player in ipairs(Players:GetPlayers()) do
			if isDeployed(player) and now >= (nextScare[player] or 0) then
				local kind = pickKind(player)
				local payload = buildPayload(kind, player)
				if payload then
					scare(player, kind, payload)
				else
					nextScare[player] = now + 15
				end
			end
		end

		-- Редкий шёпот без визуала: держит напряжение между скримерами.
		if math.random() < 0.25 then
			for _, player in ipairs(Players:GetPlayers()) do
				local root = rootOf(player)
				if root and isDeployed(player) and math.random() < 0.4 then
					AudioManager.Play3D("WhisperGhost", root)
				end
			end
		end
	end
end)

warn("[JumpscareSystem] готов: 4 атмосферных скримера + лицо Монстра из EnemyAI")
