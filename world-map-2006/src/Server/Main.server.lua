-- Сервер: единственный источник правды (раздел 3). Создаёт Remotes, ведёт
-- лобби, проверяет каждое действие через Validator, рассылает StateSnapshot
-- и StateDelta, крутит таймер фазы приказов (раздел 11). Персонажи отключены,
-- тени выключены (разделы 5, 6). Сохранение — этап 8, ИИ-приказы ботов — этап 5
-- (до него боты и отсутствующие игроки просто готовы автоматически).

local Players = game:GetService("Players")
local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

Players.CharacterAutoLoads = false
Lighting.GlobalShadows = false

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local BuildingData = require(Shared:WaitForChild("BuildingData"))
local ProposalData = require(Shared:WaitForChild("ProposalData"))
local MapGen = require(Shared:WaitForChild("MapGen"))
local UnitData = require(Shared:WaitForChild("UnitData"))

local AIService = require("./AIService")
local ArmyService = require("./ArmyService")
local BuildingService = require("./BuildingService")
local CombatService = require("./CombatService")
local GameStateModule = require("./GameState")
local DiplomacyService = require("./DiplomacyService")
local ProposalService = require("./ProposalService")
local SaveService = require("./SaveService")
local Validator = require("./Validator")
local TurnService = require("./TurnService")

-- Карта нужна серверу для графа соседей (дистанции столиц, снабжение,
-- дороги, маршруты войск по суше/морю/воздуху).
local generatedMap = MapGen.generate(nil, nil)
local neighbors = generatedMap.neighbors
local graph = ArmyService.buildGraph(generatedMap)
local mapReport = MapGen.validate(generatedMap)
print(string.format(
	"[Карта мира 2006] Карта: регионов %d, компонент связности %d", mapReport.regionCount, mapReport.componentCount))
for _, name in ipairs(mapReport.belowMinRegions) do
	warn("[Карта мира 2006] ВНИМАНИЕ: регион получил <4 клеток: " .. name)
end
for _, name in ipairs(mapReport.unreachableRegions) do
	warn("[Карта мира 2006] ВНИМАНИЕ: недостижимый регион: " .. name)
end

local state = GameStateModule.create(nil)

-- ===== Сохранения (раздел 21, этап 8): DataStore с защитой pcall =====
-- В Studio без доступа к API вызовы упадут в pcall — игра продолжит работу
-- без сохранения (предупреждение в Output), ничего не ломая.
local DataStoreService = game:GetService("DataStoreService")
local saveStore: DataStore? = nil
do
	local okStore, storeOrErr = pcall(function()
		return DataStoreService:GetDataStore(Config.Save.DataStoreName)
	end)
	if okStore then
		saveStore = storeOrErr :: DataStore
	else
		warn("[Карта мира 2006] DataStore недоступен, сохранения отключены: " .. tostring(storeOrErr))
	end
end

local function saveGame(reason: string)
	if saveStore == nil then
		return
	end
	local store = saveStore :: DataStore
	local okSave, errSave = pcall(function()
		store:SetAsync(Config.Save.Key, SaveService.serialize(state))
	end)
	if okSave then
		print(string.format("[Сохранение] Партия сохранена (%s): ход %d, стран %d.", reason, state.turn, (function()
			local n = 0
			for _ in pairs(state.countries) do
				n += 1
			end
			return n
		end)()))
	else
		warn("[Карта мира 2006] Не удалось сохранить партию: " .. tostring(errSave))
	end
end

-- ===== Remotes (раздел 3) =====
local remotesFolder = ReplicatedStorage:FindFirstChild("Remotes")
if not remotesFolder then
	remotesFolder = Instance.new("Folder")
	remotesFolder.Name = "Remotes"
	remotesFolder.Parent = ReplicatedStorage
end

local function getRemote(name: string): RemoteEvent
	local existing = remotesFolder:FindFirstChild(name)
	if existing and existing:IsA("RemoteEvent") then
		return existing
	end
	local remote = Instance.new("RemoteEvent")
	remote.Name = name
	remote.Parent = remotesFolder
	return remote
end

local battleFxRemote = getRemote("BattleFx") -- сервер -> клиент: индикатор боя {regionId, captured}
local requestActionRemote = getRemote("RequestAction") -- клиент -> сервер (все действия)
local stateSnapshotRemote = getRemote("StateSnapshot") -- сервер -> клиент (полное состояние при входе)
local stateDeltaRemote = getRemote("StateDelta") -- сервер -> клиент (изменения)
local showProposalRemote = getRemote("ShowProposal") -- сервер -> клиент (этап 6)
local showReportRemote = getRemote("ShowReport") -- сервер -> клиент (отчёт о ходе)
local notifyRemote = getRemote("Notify") -- сервер -> клиент (сообщения и отказы)
local _ = showProposalRemote -- появится на этапе 6, создавать Remotes удобнее сразу все

-- ===== Рантайм хода (не часть сохраняемого состояния) =====
local paused = false
local pauseStartedAt = 0
local turnStartedAt = 0
local currentDuration = state.settings.turnSeconds
local turnDeadline = 0

local function snapshotFor(player: Player): { [string]: any }
	local entry = GameStateModule.lobbyEntry(state, player.UserId)
	return {
		state = GameStateModule.deepCopy(state),
		yourUserId = player.UserId,
		isHost = if entry then entry.host else false,
		paused = paused,
		turnEndsAt = turnDeadline,
		now = workspace:GetServerTimeNow(),
	}
end

local function broadcastSnapshot()
	for _, player in ipairs(Players:GetPlayers()) do
		stateSnapshotRemote:FireClient(player, snapshotFor(player))
	end
end

local function broadcastDelta(changes: { [string]: any })
	stateDeltaRemote:FireAllClients({
		changes = changes,
		paused = paused,
		turnEndsAt = turnDeadline,
		now = workspace:GetServerTimeNow(),
	})
end

local function notify(player: Player, message: string)
	notifyRemote:FireClient(player, message)
end

local function fullChanges(): { [string]: any }
	return {
		phase = state.phase,
		turn = state.turn,
		settings = GameStateModule.deepCopy(state.settings),
		countries = GameStateModule.deepCopy(state.countries),
		regions = GameStateModule.deepCopy(state.regions),
		armies = GameStateModule.deepCopy(state.armies),
		relations = GameStateModule.deepCopy(state.relations),
	}
end

local function startOrdersClock()
	currentDuration = state.settings.turnSeconds
	turnStartedAt = workspace:GetServerTimeNow()
	turnDeadline = turnStartedAt + currentDuration
	paused = false
end

-- Приказы ботов на новый ход (этап 5): выполняются теми же сервисами,
-- что и приказы игроков; строки уходят в Output для прозрачности.
local function planBots()
	local lines = AIService.planTurn(state, graph)
	for _, line in ipairs(lines) do
		print("[ИИ] " .. line)
	end
end

-- Предложения в начале хода (раздел 15): фаза вручения, затем ShowProposal
-- каждому игроку по его стране. Боты уже ответили внутри ProposalService.
local function offerProposals()
	local offers = ProposalService.offerPhase(state)
	for _, offer in ipairs(offers) do
		local country = state.countries[offer.countryId]
		local def = ProposalData.ById[offer.proposalId]
		if country and def then
			local payload = {
				proposalId = def.id,
				tier = def.tier,
				title = def.title,
				text = def.text,
				chance = ProposalService.successChance(state, country, def.tier),
				score = ProposalService.judgeScore(state, country),
				turn = state.turn,
			}
			for _, player in ipairs(Players:GetPlayers()) do
				if player.UserId == country.userId then
					showProposalRemote:FireClient(player, payload)
				end
			end
			print(string.format(
				"[Предложение] %s: «%s» (класс %d, шанс судьи %d%%)",
				country.name,
				def.title,
				def.tier,
				payload.chance
			))
		end
	end
	return offers
end

-- Автономность и передача хоста: если хозяин ушёл, хостом становится
-- любой присутствующий игрок; игра после старта идёт и без людей
-- (боты ведут все страны, цикл хода не ждёт кликов хоста).
local function electHostIfNeeded()
	local anyHostPresent = false
	for _, entry in pairs(state.lobby) do
		if entry.host and entry.present then
			anyHostPresent = true
			break
		end
	end
	if anyHostPresent then
		return
	end
	for _, entry in pairs(state.lobby) do
		entry.host = false
	end
	local bestUserId = 0
	local bestName = ""
	for key, entry in pairs(state.lobby) do
		if entry.present then
			local userId = tonumber(key) or 0
			if bestUserId == 0 or userId < bestUserId then
				bestUserId = userId
				bestName = entry.name
			end
		end
	end
	if bestUserId ~= 0 then
		local entry = GameStateModule.lobbyEntry(state, bestUserId)
		if entry then
			entry.host = true
			print("[Карта мира 2006] Хост передан игроку " .. bestName .. " (автономность сервера).")
		end
	end
end

-- Показать дипломатическое предложение человеку-получателю тем же окном,
-- что и предложения этапа 6 (ShowProposal с флагом diplo=true).
local function sendDiploOfferToHuman(toCountryId: number)
	local toCountry = state.countries[toCountryId]
	if toCountry == nil or toCountry.pendingDiploType == "" then
		return
	end
	local offer: any = {
		fromId = toCountry.pendingDiploFrom,
		toId = toCountryId,
		offerType = toCountry.pendingDiploType,
		giveKind = toCountry.pendingDiploGiveKind,
		giveAmount = toCountry.pendingDiploGiveAmount,
		wantKind = toCountry.pendingDiploWantKind,
		wantAmount = toCountry.pendingDiploWantAmount,
	}
	local rel = DiplomacyService.getRelation(state, toCountry.pendingDiploFrom, toCountryId)
	local payload = {
		diplo = true,
		proposalId = "DIPLOMACY",
		tier = 0,
		title = DiplomacyService.offerTitle(toCountry.pendingDiploType),
		text = DiplomacyService.offerText(state, offer),
		note = string.format("Отношения стран: %d. Висит до хода %d.", rel.opinion, toCountry.pendingDiploExpiresTurn),
		chance = 0,
		score = rel.opinion,
		turn = state.turn,
	}
	for _, otherPlayer in ipairs(Players:GetPlayers()) do
		if otherPlayer.UserId == toCountry.userId then
			showProposalRemote:FireClient(otherPlayer, payload)
		end
	end
end

local function applyAction(player: Player, action: any)
	local kind = action.type
	if kind == "requestSnapshot" then
		stateSnapshotRemote:FireClient(player, snapshotFor(player))
	elseif kind == "lobbySetColor" then
		local entry = GameStateModule.lobbyEntry(state, player.UserId)
		if entry then
			entry.colorIndex = action.colorIndex
		end
		broadcastSnapshot()
	elseif kind == "lobbySetRegion" then
		local entry = GameStateModule.lobbyEntry(state, player.UserId)
		if entry then
			entry.regionId = action.regionId
			entry.ready = false -- сменил регион: готовность подтвердить заново
		end
		broadcastSnapshot()
	elseif kind == "lobbySetReady" then
		local entry = GameStateModule.lobbyEntry(state, player.UserId)
		if entry then
			entry.ready = action.ready
		end
		broadcastSnapshot()
	elseif kind == "lobbySetSetting" then
		local settingsAny: any = state.settings
		settingsAny[action.key] = action.value
		broadcastSnapshot()
	elseif kind == "lobbyStart" then
		if GameStateModule.startMatch(state, neighbors) then
			TurnService.beginTurn(state)
			-- Реальное время: боты сразу получают приказы и войска буквально
			-- идут по карте; цикл реального времени ниже крутит движение,
			-- бои по прибытии и месячный тик экономики. Таймера хода нет.
			planBots()
			offerProposals()
			local countryCount = 0
			for _ in pairs(state.countries) do
				countryCount += 1
			end
			print(string.format("[Карта мира 2006] Матч начался: стран %d, ход %d", countryCount, state.turn))
			broadcastSnapshot()
		else
			notify(player, "Не удалось начать игру: проверьте готовность и выбор региона.")
		end
	elseif kind == "setTax" then
		local country = state.countries[action.countryId]
		if country then
			country.tax = action.level
			broadcastDelta({ countries = { [country.id] = GameStateModule.deepCopy(country) } })
		end
	elseif kind == "readyTurn" then
		local country = state.countries[action.countryId]
		if country then
			country.ready = true
			broadcastDelta({ countries = { [country.id] = GameStateModule.deepCopy(country) } })
		end
	elseif kind == "autoOrders" then
		local country = state.countries[action.countryId]
		if country then
			local lines = AIService.planCountryTurn(state, graph, country.id)
			for _, line in ipairs(lines) do
				print("[ИИ] " .. line)
			end
			-- Реальное время: приказы исполняются сразу, войска идут по карте.
			notify(player, string.format(
				"ИИ отдал приказы за вашу страну: действий — %d, войска двинулись.",
				#lines
			))
			broadcastDelta(fullChanges())
		end
	elseif kind == "setPaused" then
		local now = workspace:GetServerTimeNow()
		if action.paused and not paused then
			paused = true
			pauseStartedAt = now
		elseif not action.paused and paused then
			turnStartedAt += now - pauseStartedAt
			turnDeadline = turnStartedAt + currentDuration
			paused = false
		end
		broadcastDelta({})
	elseif kind == "setTurnDuration" then
		state.settings.turnSeconds = action.turnSeconds
		currentDuration = action.turnSeconds
		if state.phase == "orders" then
			turnDeadline = turnStartedAt + currentDuration
		end
		broadcastDelta({ settings = GameStateModule.deepCopy(state.settings) })
	elseif kind == "build" then
		local ok, reason = BuildingService.startConstruction(state, action.countryId, action.regionId, action.building)
		if ok then
			local country = state.countries[action.countryId]
			notify(player, "Начато строительство: " .. BuildingData.name(action.building) .. ".")
			broadcastDelta({
				countries = { [action.countryId] = GameStateModule.deepCopy(country) },
				regions = { [action.regionId] = GameStateModule.deepCopy(state.regions[action.regionId]) },
			})
		else
			notify(player, reason)
		end
	elseif kind == "buildRoad" then
		local ok, reason = BuildingService.startRoad(
			state,
			action.countryId,
			action.regionId,
			action.neighborId,
			graph.landNeighbors
		)
		if ok then
			local country = state.countries[action.countryId]
			notify(player, "Начато строительство дороги.")
			broadcastDelta({
				countries = { [action.countryId] = GameStateModule.deepCopy(country) },
				regions = {
					[action.regionId] = GameStateModule.deepCopy(state.regions[action.regionId]),
					[action.neighborId] = GameStateModule.deepCopy(state.regions[action.neighborId]),
				},
				roadWorks = GameStateModule.deepCopy(state.roadWorks),
			})
		else
			notify(player, reason)
		end
	elseif kind == "recruit" then
		local ok, reason = ArmyService.startRecruit(state, action.countryId, action.regionId, action.unit, action.count)
		if ok then
			local country = state.countries[action.countryId]
			local def = UnitData.def(action.unit)
			notify(player, string.format(
				"Нанимаются отряды: %s x%d, готово примерно через %d с.",
				def.name,
				action.count,
				def.productionTurns * Config.Realtime.MonthSeconds
			))
			broadcastDelta({
				countries = { [action.countryId] = GameStateModule.deepCopy(country) },
				regions = { [action.regionId] = GameStateModule.deepCopy(state.regions[action.regionId]) },
			})
		else
			notify(player, reason)
		end
	elseif kind == "move" then
		local ok, message = ArmyService.issueMove(
			state,
			graph,
			action.countryId,
			action.fromRegionId,
			action.targetRegionId
		)
		notify(player, message)
		if ok then
			broadcastDelta({ armies = GameStateModule.deepCopy(state.armies) })
		end
	elseif kind == "attack" then
		local ok, message = ArmyService.issueAttack(
			state,
			graph,
			action.countryId,
			action.fromRegionId,
			action.targetRegionId
		)
		notify(player, message)
		if ok then
			broadcastDelta({ armies = GameStateModule.deepCopy(state.armies) })
		end
		elseif kind == "proposalAnswer" then
			local country = state.countries[action.countryId]
			if country then
				country.pendingAnswer = action.answer
				local def = ProposalData.ById[country.pendingProposal]
				local lines: { [string]: string } = { yes = "принято", no = "отклонено", later = "отложено" }
				notify(player, string.format(
					"Предложение «%s»: %s. Итог применится в ближайший месячный тик.",
					if def then def.title else "?",
					lines[action.answer] or action.answer
				))
				broadcastDelta({ countries = { [country.id] = GameStateModule.deepCopy(country) } })
			end
		elseif kind == "diploOffer" then
			local ok, reason, reply = DiplomacyService.makeOffer(
				state,
				action.countryId,
				action.targetCountryId,
				action.offerType,
				action.giveKind,
				action.giveAmount,
				action.wantKind,
				action.wantAmount,
				true
			)
			if ok then
				local fromCountry = state.countries[action.countryId]
				local toCountry = state.countries[action.targetCountryId]
				if reply then
					-- Бот-получатель ответил сразу (DiplomacyService).
					notify(player, reply)
					print("[Дипломатия] " .. reply)
				elseif toCountry then
					sendDiploOfferToHuman(toCountry.id)
					notify(player, string.format(
						"Предложение «%s» отправлено стране %s.",
						DiplomacyService.offerTitle(action.offerType),
						toCountry.name
					))
				end
				local _ = fromCountry
				broadcastDelta(fullChanges())
			else
				notify(player, reason)
			end
		elseif kind == "diploAnswer" then
			local line = DiplomacyService.answerPending(state, action.countryId, action.answer == "yes")
			if line then
				notify(player, line)
				print("[Дипломатия] " .. line)
				broadcastDelta(fullChanges())
			else
				notify(player, "Нет висящего дипломатического предложения.")
			end
		elseif kind == "breakTreaty" then
			local ok, message = DiplomacyService.breakTreaty(
				state, action.countryId, action.targetCountryId, action.treatyType)
			notify(player, message)
			if ok then
				print("[Дипломатия] " .. message)
				broadcastDelta(fullChanges())
			end
		elseif kind == "forecast" then
		local text = CombatService.forecastText(
			state,
			action.countryId,
			action.fromRegionId,
			action.targetRegionId
		)
		notify(player, text)
	end
end

-- Проверка и частота запросов: не чаще одного действия в 0.1 с от игрока.
local lastActionAt: { [number]: number } = {}
requestActionRemote.OnServerEvent:Connect(function(player: Player, action: any)
	local now = os.clock()
	if now - (lastActionAt[player.UserId] or -1) < 0.1 then
		return
	end
	lastActionAt[player.UserId] = now
	local ok, errText, normalized = Validator.validate(state, player.UserId, action, graph)
	if not ok then
		notify(player, errText)
		return
	end
	local applyOk, applyErr = pcall(function()
		applyAction(player, normalized)
	end)
	if not applyOk then
		warn("[Карта мира 2006] Ошибка действия " .. tostring(normalized and normalized.type) .. ": " .. tostring(applyErr))
		notify(player, "Ошибка на сервере. Попробуйте ещё раз.")
	end
end)

-- Игроки: регистрация в лобби, возвращение страны по UserId, временная замена ботом.
local function handlePlayerJoined(player: Player)
	GameStateModule.registerLobbyPlayer(state, player.UserId, player.Name)
	local country = GameStateModule.countryOfUser(state, player.UserId)
	if country then
		country.botControlled = false
	end
	stateSnapshotRemote:FireClient(player, snapshotFor(player))
	broadcastSnapshot()
end

Players.PlayerAdded:Connect(handlePlayerJoined)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(handlePlayerJoined, player)
end

Players.PlayerRemoving:Connect(function(player: Player)
	local entry = GameStateModule.lobbyEntry(state, player.UserId)
	if entry then
		entry.present = false
	end
	local country = GameStateModule.countryOfUser(state, player.UserId)
	if country then
		country.botControlled = true -- временно заменяет бот (раздел 19)
	end
	lastActionAt[player.UserId] = nil
	electHostIfNeeded()
	saveGame("выход игрока " .. player.Name)
	broadcastSnapshot()
end)

-- Восстановление партии из сохранения (этап 8): страны временно ведут
-- боты; вернувшиеся игроки заберут свои страны по UserId.
if saveStore ~= nil then
	local store = saveStore :: DataStore
	local okLoad, saved = pcall(function()
		return store:GetAsync(Config.Save.Key)
	end)
	if okLoad and saved ~= nil then
		local restored = SaveService.deserialize(saved)
		if restored ~= nil then
			state = restored
			print(string.format(
				"[Сохранение] Партия восстановлена: ход %d, фаза %s, победитель %d.",
				state.turn, state.phase, state.winner))
			if state.phase == "orders" then
				planBots()
				offerProposals()
				-- Дальше движение и тики крутит realtime-цикл ниже.
			end
		else
			warn("[Карта мира 2006] Сохранение не подходит под текущий формат, начата новая партия.")
		end
	end
end

-- Цикл реального времени (ходов больше нет): армии непрерывно идут по
-- маршрутам, бой случается по прибытии в цель, боты перепланируются
-- по одному по кругу (без пиков нагрузки), а экономика/стройки/найм
-- продвигаются месячным тиком TurnService.monthTick каждые
-- Config.Realtime.MonthSeconds. Игрок не ждёт ни таймера, ни «Готово»:
-- приказы выполняются сразу, войска буквально ходят по карте.
task.spawn(function()
	local lastAt = os.clock()
	local monthTimer = 0
	local moveTimer = 0
	local aiTimer = 0
	local botCursor = 1
	while true do
		task.wait(0.1)
		if paused or state.phase ~= "orders" then
			lastAt = os.clock()
		else
			local now = os.clock()
			local dt = math.min(now - lastAt, 0.5)
			lastAt = now

			-- Движение и бои по прибытии.
			local _moveLines, anyMoving, arrivedAttack = ArmyService.advanceRealtime(
				state, graph, generatedMap.regionCentroids, dt)
			local battleLines: { string } = {}
			if arrivedAttack then
				-- Цели боёв до разрешения: по ним клиентам покажем индикаторы.
				local battleTargets: { [number]: number } = {}
				for _, army in pairs(state.armies) do
					local targetId = army.attackTarget or 0
					if targetId ~= 0 and #army.path == 0 and army.regionId == targetId and army.count > 0 then
						battleTargets[targetId] = army.countryId
					end
				end
				battleLines = CombatService.resolveBattles(state, graph)
				for _, line in ipairs(TurnService.checkEliminationAndVictory(state)) do
					table.insert(battleLines, line)
				end
				for _, line in ipairs(battleLines) do
					print("[Бой] " .. line)
				end
				for targetRegionId, attackerId in pairs(battleTargets) do
					local targetRegion = state.regions[targetRegionId]
					battleFxRemote:FireAllClients({
						regionId = targetRegionId,
						captured = targetRegion ~= nil and targetRegion.owner == attackerId,
					})
				end
			end

			-- ИИ: одна страна бота за шаг, по кругу — приказы сразу в движение.
			local aiChanged = false
			aiTimer += dt
			if aiTimer >= Config.Realtime.AiStepSeconds then
				aiTimer = 0
				local botIds: { number } = {}
				for id, country in pairs(state.countries) do
					if country.alive and country.botControlled then
						table.insert(botIds, id)
					end
				end
				table.sort(botIds)
				if #botIds > 0 then
					if botCursor > #botIds then
						botCursor = 1
					end
					local botId = botIds[botCursor]
					botCursor += 1
					local lines = AIService.planCountryTurn(state, graph, botId)
					if #lines > 0 then
						aiChanged = true
						for _, line in ipairs(lines) do
							if string.find(line, "атаковать") then
								print("[ИИ] " .. line)
							end
						end
					end
				end
			end

			monthTimer += dt
			if monthTimer >= Config.Realtime.MonthSeconds then
				monthTimer = 0
				local monthLines = TurnService.monthTick(state, graph)
				for _, line in ipairs(monthLines) do
					if string.find(line, "ПОБЕДА") or string.find(line, "выбывает") then
						print("[Месяц] " .. line)
					end
				end
				if state.phase == "orders" then
					-- Дипломатия ботов и новые предложения — на месячном тике.
					for _, line in ipairs(DiplomacyService.planBots(state)) do
						print("[Дипломатия] " .. line)
					end
					offerProposals()
				end
				broadcastDelta(fullChanges())
				saveGame("месяц " .. tostring(state.turn))
			elseif arrivedAttack then
				-- Бой изменил регионы/страны/армии заметно.
				broadcastDelta(fullChanges())
			elseif aiChanged then
				-- Приказы ИИ: клиентам достаточно свежих армий (позиции/маршруты).
				-- Полный снимок ради ресурсных мелочей бота не шлём: он придёт
				-- с месячным тиком. Так в реальном времени сильно меньше трафика
				-- и перестроек на клиентах (игра заметно меньше «тупит»).
				broadcastDelta({ armies = GameStateModule.deepCopy(state.armies) })
			else
				moveTimer += dt
				if anyMoving and moveTimer >= Config.Realtime.MoveBroadcastInterval then
					moveTimer = 0
					broadcastDelta({ armies = GameStateModule.deepCopy(state.armies) })
				end
			end
		end
	end
end)

print("[Карта мира 2006] Сервер готов: игра в реальном времени (армии идут по карте, бои по прибытии), события, туман войны, сохранения и победа работают; хост передаётся при выходе хозяина.")
