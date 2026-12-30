--!strict
-- World Fronts: 2006 — ServerScripts/PlayerLifecycle.server.lua
-- Вход/выход игроков: загрузка сохранения или создание равной стартовой страны.
-- Государство хранится в DataService по UserId и переживает выход (AI-контроль).
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local S = script.Parent.Parent.ServerModules

local DataService = require(S.DataService)
local MapService = require(S.MapService)
local TerritoryService = require(S.TerritoryService)
local ArmyService = require(S.ArmyService)
local SaveService = require(S.SaveService)
local MigrationService = require(S.MigrationService)
local EventService = require(S.EventService)
local StateService = require(S.StateService)

-- Поиск уже существующего государства по UserId (например, под AI после выхода)
local function findExistingNation(userId: number): any
	local bound = DataService.getNationByUser(userId)
	if bound ~= nil then
		return bound
	end
	for _, nation in ipairs(DataService.allNations()) do
		if nation.userId == userId then
			return nation
		end
	end
	return nil
end

local function setupPlayer(player: Player)
	local nation: any = findExistingNation(player.UserId)
	if nation ~= nil then
		-- Возврат в ту же сессию: государство сохранено в DataService, данные не дублируются
		nation.aiControlled = false
		nation.isAI = false
		EventService.push("system", "Welcome back, " .. nation.name .. "!", nation.id)
	else
		-- Загрузка сохранения (DataStore или Studio fallback)
		local data = SaveService.load(player.UserId)
		if data ~= nil and MigrationService.validate(data) then
			nation = SaveService.restoreNation(data)
			nation.aiControlled = false
			nation.isAI = false
			EventService.push("system", "Restored " .. nation.name .. " from save", nation.id)
		else
			local idx = (#DataService.allNations() % #Config.NATION_NAMES) + 1
			local name = Config.NATION_NAMES[idx]
			local color = Config.NATION_COLORS[idx]
			nation = DataService.createNation(name, color, player.UserId, false, Config.DEFAULT_DIFFICULTY)
			local startId = DataService.claimStartSlot()
			local okStart = TerritoryService.assignStartTerritories(nation, startId)
			local firstTerritory = nation.territories[1]
			-- Одинаковый стартовый набор войск у всех игроков (бесплатно)
			for _, utype in ipairs(Config.UNIT_ORDER) do
				local cnt = Config.START_ARMY[utype]
				if cnt ~= nil and cnt > 0 then
					ArmyService.recruitStartArmy(nation, utype, cnt, firstTerritory)
				end
			end
			nation.started = true
			-- Одинаковые стартовые доход и содержание
			TerritoryService.equalizeStartIncome(nation, DataService.BASELINE_INCOME or {}, DataService.BASELINE_UPKEEP or 0)
			local terrName = firstTerritory ~= nil and MapService.getTerritory(firstTerritory).name or "unclaimed land"
			EventService.push("system", nation.name .. " entered the world at " .. tostring(terrName), nation.id)
			if not okStart then
				EventService.push("system", nation.name .. " has no starting zone (map is full)", nation.id)
			end
		end
	end
	-- Привязка игрока к существующему State-объекту
	DataService.playerToNation[player.UserId] = nation.id
	nation.userId = player.UserId
	nation.aiControlled = false
	-- Спавн-точка в центре стартовой территории
	local tid = nation.territories[1]
	local terr = tid ~= nil and MapService.getTerritory(tid) or nil
	if terr ~= nil then
		local spawn = Instance.new("SpawnLocation")
		spawn.Name = "PlayerSpawn_" .. tostring(player.UserId)
		spawn.Size = Vector3.new(8, 1, 8)
		spawn.Anchored = true
		spawn.CanCollide = true
		spawn.Neutral = true
		spawn.Enabled = true
		spawn.CFrame = CFrame.new(terr.position.X, 4, terr.position.Z + 8)
		spawn.Parent = game.Workspace
		player.RespawnLocation = spawn
	end
	StateService.pushFull(player)
end

local function handleRemoving(player: Player)
	local nation = DataService.getNationByUser(player.UserId)
	if nation ~= nil then
		-- Сохранение и передача под AI (карта не пустеет)
		nation.aiControlled = true
		nation.lastSeen = os.time()
		SaveService.save(player.UserId, SaveService.serializeNation(nation))
		EventService.push("system", nation.name .. " is now AI-controlled", nation.id)
	end
	DataService.removePlayerBinding(player.UserId)
	for _, child in ipairs(game.Workspace:GetChildren()) do
		if child.Name == "PlayerSpawn_" .. tostring(player.UserId) then
			child:Destroy()
		end
	end
end

Players.PlayerAdded:Connect(function(player: Player)
	local ok, err = pcall(setupPlayer, player)
	if not ok then
		warn("[PlayerLifecycle] setup failed for " .. player.Name .. ": " .. tostring(err))
	end
end)

Players.PlayerRemoving:Connect(function(player: Player)
	local ok, err = pcall(handleRemoving, player)
	if not ok then
		warn("[PlayerLifecycle] save failed for " .. player.Name .. ": " .. tostring(err))
	end
end)

-- Для игроков, уже бывших в сервере до подключения скрипта
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(setupPlayer, player)
end

return nil
