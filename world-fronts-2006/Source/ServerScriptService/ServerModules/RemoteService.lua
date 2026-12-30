--!strict
-- World Fronts: 2006 — ServerModules/RemoteService.lua
-- Единственная точка приёма клиентских RemoteEvent. Валидация: тип, кол-во аргументов,
-- владение, стоимость, cooldown, состояние. Клиент НЕ может менять ресурсы напрямую.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SharedRemotes = require(ReplicatedStorage.Shared.Remotes)
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local DataService = require(script.Parent.DataService)
local MapService = require(script.Parent.MapService)
local BuildingService = require(script.Parent.BuildingService)
local ArmyService = require(script.Parent.ArmyService)
local CombatService = require(script.Parent.CombatService)
local WarService = require(script.Parent.WarService)
local ProposalService = require(script.Parent.ProposalService)
local AdvisorService = require(script.Parent.AdvisorService)
local DiplomacyService = require(script.Parent.DiplomacyService)
local WorldService = require(script.Parent.WorldService)
local StateService = require(script.Parent.StateService)
local EventService = require(script.Parent.EventService)

local RemoteService = {}

local cooldowns: { [number]: { [string]: number } } = {}
local COOLDOWN = 0.35

local function getRemotes(): Instance
	local folder = ReplicatedStorage:FindFirstChild("Remotes")
	if folder == nil then
		folder = Instance.new("Folder")
		folder.Name = "Remotes"
		folder.Parent = ReplicatedStorage
	end
	return folder
end

local function getRemote(name: string): RemoteEvent
	local folder = getRemotes()
	local ev = folder:FindFirstChild(name)
	if ev == nil then
		ev = Instance.new("RemoteEvent")
		ev.Name = name
		ev.Parent = folder
	end
	return ev :: RemoteEvent
end

function RemoteService.ensureRemotes(): { [string]: RemoteEvent }
	local out: { [string]: RemoteEvent } = {}
	for _, name in ipairs(SharedRemotes.CLIENT_EVENTS) do
		out[name] = getRemote(name)
	end
	for _, name in ipairs(SharedRemotes.SERVER_EVENTS) do
		out[name] = getRemote(name)
	end
	return out
end

local function checkRate(player: Player, key: string): boolean
	local now = os.clock()
	local byKey = cooldowns[player.UserId]
	if byKey == nil then byKey = {}; cooldowns[player.UserId] = byKey end
	if (byKey[key] or 0) + COOLDOWN > now then return false end
	byKey[key] = now
	return true
end

-- Публичная проверка rate-limit (используется внутренними проверками и TestCommands).
function RemoteService.canAccept(player: any, key: string): boolean
	if typeof(player) ~= "Instance" and (type(player) ~= "table" or player.UserId == nil) then
		return false
	end
	return checkRate(player, key)
end

local function getNation(player: Player): any
	if typeof(player) ~= "Instance" or not player:IsA("Player") then return nil end
	return DataService.getNationByUser(player.UserId)
end

local function checkPlaying(): boolean
	return WorldService.state == "Playing" or WorldService.state == "Preparing"
end

local function sendAdvisor(player: Player, text: string)
	local ev = getRemote("AdvisorResponse")
	ev:FireClient(player, { text = text, time = os.time() })
end

local function TerritoryInfo(terr: any, detailed: boolean): any
	return {
		id = terr.id, name = terr.name, type = terr.terrType, region = terr.region,
		ownerId = terr.ownerId, status = terr.status, damage = terr.damage,
		garrison = Utilities.copyBag(terr.garrison),
		buildings = detailed and Utilities.copyBag(terr.buildings) or {},
		income = detailed and Utilities.copyBag(terr.income) or {},
		neighbors = Utilities.copyBag(terr.neighbors),
		detailed = detailed,
	}
end

function RemoteService.connect()
	local r = RemoteService.ensureRemotes()

	r.GetState.OnServerEvent:Connect(function(player: Player)
		StateService.pushFull(player)
	end)

	r.TerritorySelected.OnServerEvent:Connect(function(player: Player, territoryId: any, extra: any)
		if not checkRate(player, "TerritorySelected") then return end
		if typeof(territoryId) ~= "number" then return end
		local terr = MapService.getTerritory(territoryId)
		if terr == nil then return end
		-- Прогноз атаки при выборе вражеской территории (если указана армия)
		if type(extra) == "table" and typeof(extra.armyId) == "number" then
			local nation = getNation(player)
			if nation == nil then return end
			local attacker: any = nil
			for _, a in ipairs(nation.armies) do
				if a.id == extra.armyId then attacker = a break end
			end
			if attacker == nil or terr.ownerId == nil or terr.ownerId == nation.id then return end
			local defender = DataService.getNation(terr.ownerId)
			if defender == nil then return end
			local defArmies: { any } = {}
			for _, a in ipairs(defender.armies) do
				if a.locationId == terr.id then table.insert(defArmies, a) end
			end
			local fc = CombatService.forecast({ armies = { attacker } }, { armies = defArmies }, terr)
			getRemote("ForecastResponse"):FireClient(player, { territoryId = territoryId, forecast = fc })
		end
	end)

	r.BuildRequest.OnServerEvent:Connect(function(player: Player, territoryId: any, buildingId: any)
		if not checkRate(player, "BuildRequest") or not checkPlaying() then return end
		if typeof(territoryId) ~= "number" or typeof(buildingId) ~= "string" then return end
		local nation = getNation(player)
		if nation == nil then return end
		local ok, reason = BuildingService.startBuild(nation, territoryId, buildingId)
		if not ok then sendAdvisor(player, "Строительство отклонено: " .. reason) end
		StateService.pushFull(player)
	end)

	r.RecruitRequest.OnServerEvent:Connect(function(player: Player, unitType: any, count: any, territoryId: any)
		if not checkRate(player, "RecruitRequest") or not checkPlaying() then return end
		if typeof(unitType) ~= "string" or typeof(count) ~= "number" or typeof(territoryId) ~= "number" then return end
		local nation = getNation(player)
		if nation == nil then return end
		count = math.floor(count)
		local ok, reason = ArmyService.recruit(nation, unitType, count, territoryId)
		if not ok then sendAdvisor(player, "Найм отклонён: " .. reason) end
		StateService.pushFull(player)
	end)

	r.TrainRequest.OnServerEvent:Connect(function(player: Player, armyId: any)
		if not checkRate(player, "TrainRequest") or not checkPlaying() then return end
		if typeof(armyId) ~= "number" then return end
		local nation = getNation(player)
		if nation == nil then return end
		local ok, reason = ArmyService.train(nation, armyId)
		if not ok then sendAdvisor(player, "Обучение отклонено: " .. reason) end
		StateService.pushFull(player)
	end)

	r.ArmyOrder.OnServerEvent:Connect(function(player: Player, armyId: any, targetId: any, order: any)
		if not checkRate(player, "ArmyOrder") or not checkPlaying() then return end
		if typeof(armyId) ~= "number" or typeof(targetId) ~= "number" then return end
		if order ~= nil and typeof(order) ~= "string" then return end
		local nation = getNation(player)
		if nation == nil then return end
		local army: any = nil
		for _, a in ipairs(nation.armies) do
			if a.id == armyId then army = a break end
		end
		if army == nil then return end
		local target = MapService.getTerritory(targetId)
		if target == nil then return end
		if target.ownerId ~= nil and target.ownerId ~= nation.id then
			local defender = DataService.getNation(target.ownerId)
			if defender ~= nil and not WarService.canAttack(nation, defender) then
				sendAdvisor(player, "Атака запрещена: нет состояния войны.")
				return
			end
		end
		local ok, reason = ArmyService.orderMove(nation, armyId, targetId, order or "Move")
		if not ok then sendAdvisor(player, "Приказ отклонён: " .. reason) end
		StateService.pushFull(player)
	end)

	r.SelectProposal.OnServerEvent:Connect(function(player: Player, proposalId: any, choiceIndex: any)
		if not checkRate(player, "SelectProposal") or not checkPlaying() then return end
		if typeof(proposalId) ~= "string" or typeof(choiceIndex) ~= "number" then return end
		local nation = getNation(player)
		if nation == nil then return end
		local ok, reason = ProposalService.resolve(nation, proposalId, math.floor(choiceIndex))
		if not ok then sendAdvisor(player, "Решение отклонено: " .. reason) end
		StateService.pushFull(player)
	end)

	r.DiplomacyRequest.OnServerEvent:Connect(function(player: Player, action: any, targetId: any, payload: any)
		if not checkRate(player, "DiplomacyRequest") or not checkPlaying() then return end
		if typeof(action) ~= "string" or typeof(targetId) ~= "number" then return end
		if payload ~= nil and typeof(payload) ~= "table" then return end
		local nation = getNation(player)
		if nation == nil then return end
		local ok, reason = DiplomacyService.handleAction(nation, action, targetId, payload)
		if not ok then sendAdvisor(player, "Дипломатия: " .. reason) end
		StateService.pushFull(player)
	end)

	r.SendResources.OnServerEvent:Connect(function(player: Player, targetId: any, bag: any)
		if not checkRate(player, "SendResources") or not checkPlaying() then return end
		if typeof(targetId) ~= "number" or type(bag) ~= "table" then return end
		-- Фильтрация: только известные ресурсы, неотрицательные, целые, до 5000
		local clean: { [string]: number } = {}
		for _, key in ipairs(Config.RESOURCES) do
			local v = bag[key]
			if v ~= nil then
				if typeof(v) ~= "number" or v < 0 or v > 5000 then return end
				if v > 0 then clean[key] = math.floor(v) end
			end
		end
		if next(clean) == nil then return end
		local nation = getNation(player)
		if nation == nil then return end
		local ok, reason = DiplomacyService.sendResources(nation, targetId, clean)
		if not ok then sendAdvisor(player, "Передача ресурсов: " .. reason) end
		StateService.pushFull(player)
	end)

	r.SendReinforcements.OnServerEvent:Connect(function(player: Player, targetId: any, armyId: any, territoryId: any)
		if not checkRate(player, "SendReinforcements") or not checkPlaying() then return end
		if typeof(targetId) ~= "number" or typeof(armyId) ~= "number" or typeof(territoryId) ~= "number" then return end
		local nation = getNation(player)
		if nation == nil then return end
		local ok, reason = DiplomacyService.sendReinforcements(nation, targetId, armyId, territoryId)
		if not ok then sendAdvisor(player, "Подкрепления: " .. reason) end
		StateService.pushFull(player)
	end)

	r.AdvisorRequest.OnServerEvent:Connect(function(player: Player, proposalId: any)
		if not checkRate(player, "AdvisorRequest") then return end
		local nation = getNation(player)
		if nation == nil then return end
		if typeof(proposalId) == "string" then
			for _, p in ipairs(ProposalService.pending(nation)) do
				if p.id == proposalId then
					local rec = AdvisorService.recommend(nation, p)
					sendAdvisor(player, rec.explanation)
					return
				end
			end
		end
		sendAdvisor(player, AdvisorService.strategicAdvice(nation))
	end)

	r.CancelOrder.OnServerEvent:Connect(function(player: Player, armyId: any)
		if not checkRate(player, "CancelOrder") then return end
		if typeof(armyId) ~= "number" then return end
		local nation = getNation(player)
		if nation == nil then return end
		ArmyService.cancelOrder(nation, armyId)
		StateService.pushFull(player)
	end)

	r.ToggleMap.OnServerEvent:Connect(function(player: Player, enabled: any)
		if typeof(enabled) ~= "boolean" then return end
		-- Сервер лишь регистрирует факт (режим карты — клиентская визуализация)
		local nation = getNation(player)
		if nation ~= nil then nation.mapOpen = enabled end
	end)

	r.RequestFocusTerritory.OnServerEvent:Connect(function(player: Player, territoryId: any)
		if not checkRate(player, "RequestFocusTerritory") then return end
		if typeof(territoryId) ~= "number" then return end
		local terr = MapService.getTerritory(territoryId)
		if terr == nil then return end
		local nation = getNation(player)
		if nation == nil then return end
		-- Разведка: RadarStation открывает подробности, базовые данные доступны всем
		local hasRadar = false
		for _, tid in ipairs(nation.territories) do
			local t = MapService.getTerritory(tid)
			if t ~= nil and (t.buildings.RadarStation or 0) > 0 then hasRadar = true break end
		end
		getRemote("ForecastResponse"):FireClient(player, {
			focus = TerritoryInfo(terr, hasRadar),
		})
	end)

	return r
end

return RemoteService
