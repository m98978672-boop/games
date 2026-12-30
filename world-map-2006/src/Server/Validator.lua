--!strict
-- Проверка каждой просьбы клиента (раздел 3): тип аргументов, фаза хода,
-- принадлежность страны, диапазон значений; NaN и бесконечность отклоняются.
-- Частоту запросов ограничивает серверный Main (рантайм, не состояние).

local Config = require("../Shared/Config")
local MapData = require("../Shared/MapData")
local UnitData = require("../Shared/UnitData")
local ArmyService = require("./ArmyService")
local BuildingService = require("./BuildingService")
local GameStateModule = require("./GameState")
local Types = require("../Shared/Types")

type GameState = Types.GameState

local Validator = {}

local function isFiniteNumber(value: any): boolean
	return type(value) == "number" and value == value and value ~= math.huge and value ~= -math.huge
end

local function isInteger(value: any): boolean
	return isFiniteNumber(value) and value == math.floor(value)
end

local function lobbyEntry(state: GameState, userId: number): Types.LobbyEntry?
	return GameStateModule.lobbyEntry(state, userId)
end

local function hostEntry(state: GameState, userId: number): Types.LobbyEntry?
	local entry = lobbyEntry(state, userId)
	if entry and entry.host then
		return entry
	end
	return nil
end

local function isValidMode(mode: string): boolean
	for _, item in ipairs(Config.Lobby.Modes) do
		if item.key == mode then
			return true
		end
	end
	return false
end

local function isValidTurnSeconds(seconds: number): boolean
	for _, option in ipairs(Config.Turn.DurationOptions) do
		if option == seconds then
			return true
		end
	end
	return false
end

-- validate(state, userId, action, graphOrNeighbors) -> (ok, текст ошибки или "", нормализованное действие)
-- Граф регионов из MapGen/ArmyService.buildGraph: нужен для дистанции
-- между столицами, дорог и маршрутов войск. Для обратной совместимости
-- (тесты этапа 2) принимается и просто список соседей.
function Validator.validate(
	state: GameState,
	userId: number,
	action: any,
	graphOrNeighbors: any?
): (boolean, string, any)
	if type(action) ~= "table" then
		return false, "Неверный формат запроса.", nil
	end
	local kind = action.type
	if type(kind) ~= "string" then
		return false, "Неизвестное действие.", nil
	end

	local graph: Types.MapGraph? = nil
	local neighbors: { { number } }? = nil
	if type(graphOrNeighbors) == "table" then
		if graphOrNeighbors.neighbors then
			graph = graphOrNeighbors :: Types.MapGraph
			neighbors = graph.neighbors
		else
			neighbors = graphOrNeighbors
		end
	end

	if kind == "requestSnapshot" then
		-- Клиент просит полное состояние при входе (страховка от потерянного снимка).
		return true, "", { type = kind }

	elseif kind == "lobbySetColor" then
		if state.phase ~= "lobby" then
			return false, "Цвет выбирается только в лобби.", nil
		end
		local entry = lobbyEntry(state, userId)
		if not entry then
			return false, "Вы не в списке лобби.", nil
		end
		if not isInteger(action.colorIndex) then
			return false, "Неверный номер цвета.", nil
		end
		local colorIndex = action.colorIndex :: number
		if colorIndex < 1 or colorIndex > #Config.Countries.Colors then
			return false, "Такого цвета нет.", nil
		end
		for _, other in pairs(state.lobby) do
			if other.userId ~= userId and other.colorIndex == colorIndex then
				return false, "Этот цвет уже занят.", nil
			end
		end
		return true, "", { type = kind, colorIndex = colorIndex }

	elseif kind == "lobbySetRegion" then
		if state.phase ~= "lobby" then
			return false, "Стартовый регион выбирается только в лобби.", nil
		end
		if not lobbyEntry(state, userId) then
			return false, "Вы не в списке лобби.", nil
		end
		if not isInteger(action.regionId) then
			return false, "Неверный регион.", nil
		end
		local regionId = action.regionId :: number
		if regionId < 1 or regionId > #MapData.Regions then
			return false, "Такого региона нет.", nil
		end
		for _, other in pairs(state.lobby) do
			if other.userId ~= userId and other.regionId == regionId then
				return false, "Этот регион уже выбрал другой игрок.", nil
			end
		end
		if neighbors then
			local canPlace, reason = GameStateModule.canPlaceCapital(state, regionId, neighbors, userId)
			if not canPlace then
				return false, reason, nil
			end
		end
		return true, "", { type = kind, regionId = regionId }

	elseif kind == "lobbySetReady" then
		if state.phase ~= "lobby" then
			return false, "Готовность в лобби уже не меняется.", nil
		end
		local entry = lobbyEntry(state, userId)
		if not entry then
			return false, "Вы не в списке лобби.", nil
		end
		if type(action.ready) ~= "boolean" then
			return false, "Неверное значение готовности.", nil
		end
		return true, "", { type = kind, ready = action.ready }

	elseif kind == "lobbySetSetting" then
		if state.phase ~= "lobby" then
			return false, "Настройки меняются только в лобби.", nil
		end
		if not hostEntry(state, userId) then
			return false, "Настройки меняет только хозяин игры.", nil
		end
		local key = action.key
		local value = action.value
		if key == "mode" then
			if type(value) ~= "string" or not isValidMode(value) then
				return false, "Неверный режим игры.", nil
			end
		elseif key == "botCount" then
			if not isInteger(value) or value < 0 or value > Config.Countries.MaxBots then
				return false, string.format("Число ботов должно быть от 0 до %d.", Config.Countries.MaxBots), nil
			end
		elseif key == "difficulty" then
			if not isInteger(value) or value < 1 or value > #Config.Lobby.Difficulties then
				return false, "Неверная сложность.", nil
			end
		elseif key == "turnSeconds" then
			if not isInteger(value) or not isValidTurnSeconds(value) then
				return false, "Неверная длительность хода.", nil
			end
		elseif key == "fogOfWar" then
			if type(value) ~= "boolean" then
				return false, "Неверное значение тумана войны.", nil
			end
		else
			return false, "Неизвестная настройка.", nil
		end
		return true, "", { type = kind, key = key, value = value }

	elseif kind == "lobbyStart" then
		if state.phase ~= "lobby" then
			return false, "Игра уже начата.", nil
		end
		if not hostEntry(state, userId) then
			return false, "Игру начинает только хозяин.", nil
		end
		-- Недостающие столицы и готовность GameState подберёт при старте:
		-- кнопка хозяина всегда должна давать понятный результат.
		return true, "", { type = kind }

	elseif kind == "setTax" then
		if state.phase ~= "orders" then
			return false, "Налог меняется только во время фазы приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if type(action.level) ~= "string" or Config.Economy.TaxLevels[action.level] == nil then
			return false, "Неверный уровень налога.", nil
		end
		return true, "", { type = kind, level = action.level, countryId = country.id }

	elseif kind == "readyTurn" then
		if state.phase ~= "orders" then
			return false, "Сейчас не фаза приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		return true, "", { type = kind, countryId = country.id }

	elseif kind == "autoOrders" then
		if state.phase ~= "orders" then
			return false, "Авто-приказы доступны только во время фазы приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if not country.alive then
			return false, "Страна выбыла из игры.", nil
		end
		-- Реальное время: ходов и готовности больше нет, ИИ-приказы можно
		-- отдавать в любой момент (движутся стоящие войска).
		return true, "", { type = kind, countryId = country.id }

	elseif kind == "proposalAnswer" then
		-- Ответ можно дать и во время разрешения: сервер не ждёт,
		-- но ответ до конца фазы разрешения ещё успеет в этот ход.
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if type(action.answer) ~= "string" then
			return false, "Неверный ответ предложению.", nil
		end
		local answer = action.answer
		if answer ~= "yes" and answer ~= "no" and answer ~= "later" then
			return false, "Ответ предложению: «да», «нет» или «отложить».", nil
		end
		if country.pendingProposal == "" then
			return false, "Сейчас нет висящего предложения.", nil
		end
		if country.pendingAnswer ~= "" then
			return false, "Ответ по предложению уже дан в этом ходу.", nil
		end
		if answer == "later" and country.proposalLaterUsed then
			return false, "Отложить предложение можно только один раз.", nil
		end
		return true, "", { type = kind, answer = answer, countryId = country.id }

	elseif kind == "diploOffer" then
		if state.phase ~= "orders" then
			return false, "Дипломатические предложения доступны во время фазы приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if not isInteger(action.targetCountryId) then
			return false, "Неверная страна.", nil
		end
		local targetId = action.targetCountryId :: number
		local target = state.countries[targetId]
		if not target or targetId == country.id then
			return false, "Дипломатия ведётся с другой живой страной.", nil
		end
		if not target.alive then
			return false, "Эта страна выбыла.", nil
		end
		if type(action.offerType) ~= "string" then
			return false, "Неверный вид предложения.", nil
		end
		local offerType = action.offerType
		if offerType ~= "alliance" and offerType ~= "pact" and offerType ~= "trade" and offerType ~= "exchange" then
			return false, "Предложение: союз, мир, торговля или обмен.", nil
		end
		local giveKind = ""
		local giveAmount = 0
		local wantKind = ""
		local wantAmount = 0
		if offerType == "exchange" then
			local kinds = { money = true, food = true, metal = true, oil = true }
			if type(action.giveKind) ~= "string" or not kinds[action.giveKind]
				or type(action.wantKind) ~= "string" or not kinds[action.wantKind] then
				return false, "В обмене участвуют только деньги, еда, металл или нефть.", nil
			end
			if not isInteger(action.giveAmount) or not isInteger(action.wantAmount)
				or action.giveAmount <= 0 or action.wantAmount <= 0
				or action.giveAmount > 100000 or action.wantAmount > 100000 then
				return false, "Суммы обмена — положительные целые не больше 100000.", nil
			end
			giveKind = action.giveKind
			giveAmount = action.giveAmount
			wantKind = action.wantKind
			wantAmount = action.wantAmount
			local stock = 0
			if giveKind == "money" then
				stock = country.resources.money
			elseif giveKind == "food" then
				stock = country.resources.food
			elseif giveKind == "metal" then
				stock = country.resources.metal
			else
				stock = country.resources.oil
			end
			if stock < giveAmount then
				return false, "У вас недостаточно ресурса для обмена.", nil
			end
		end
		return true, "", {
			type = kind,
			countryId = country.id,
			targetCountryId = targetId,
			offerType = offerType,
			giveKind = giveKind,
			giveAmount = giveAmount,
			wantKind = wantKind,
			wantAmount = wantAmount,
		}

	elseif kind == "diploAnswer" then
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if type(action.answer) ~= "string" or (action.answer ~= "yes" and action.answer ~= "no") then
			return false, "Ответ дипломатии: «да» или «нет».", nil
		end
		if country.pendingDiploType == "" then
			return false, "Сейчас нет висящего дипломатического предложения.", nil
		end
		return true, "", { type = kind, answer = action.answer, countryId = country.id }

	elseif kind == "breakTreaty" then
		if state.phase ~= "orders" then
			return false, "Договоры разрываются во время фазы приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if not isInteger(action.targetCountryId) then
			return false, "Неверная страна.", nil
		end
		if type(action.treatyType) ~= "string"
			or (action.treatyType ~= "alliance" and action.treatyType ~= "trade" and action.treatyType ~= "pact") then
			return false, "Разрывается союз, торговый или мирный договор.", nil
		end
		return true, "", {
			type = kind,
			countryId = country.id,
			targetCountryId = action.targetCountryId,
			treatyType = action.treatyType,
		}

	elseif kind == "setPaused" then
		if state.phase ~= "orders" then
			return false, "Пауза доступна только во время фазы приказов.", nil
		end
		if not hostEntry(state, userId) then
			return false, "Паузу ставит только хозяин игры.", nil
		end
		if type(action.paused) ~= "boolean" then
			return false, "Неверное значение паузы.", nil
		end
		return true, "", { type = kind, paused = action.paused }

	elseif kind == "setTurnDuration" then
		if state.phase ~= "orders" then
			return false, "Длительность хода меняется в лобби или во время фазы приказов.", nil
		end
		if not hostEntry(state, userId) then
			return false, "Длительность меняет только хозяин игры.", nil
		end
		if not isInteger(action.turnSeconds) or not isValidTurnSeconds(action.turnSeconds) then
			return false, "Неверная длительность хода.", nil
		end
		return true, "", { type = kind, turnSeconds = action.turnSeconds }

	elseif kind == "build" then
		if state.phase ~= "orders" then
			return false, "Строительство доступно только во время фазы приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if not isInteger(action.regionId) then
			return false, "Неверный регион.", nil
		end
		local regionId = action.regionId :: number
		if regionId < 1 or regionId > #MapData.Regions then
			return false, "Такого региона нет.", nil
		end
		if type(action.building) ~= "string" then
			return false, "Неверная постройка.", nil
		end
		local ok, reason = BuildingService.canBuild(state, country, regionId, action.building)
		if not ok then
			return false, reason, nil
		end
		return true, "", { type = kind, regionId = regionId, building = action.building, countryId = country.id }

	elseif kind == "buildRoad" then
		if state.phase ~= "orders" then
			return false, "Строительство доступно только во время фазы приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if not isInteger(action.regionId) or not isInteger(action.neighborId) then
			return false, "Неверные регионы дороги.", nil
		end
		local regionId = action.regionId :: number
		local neighborId = action.neighborId :: number
		if regionId < 1 or regionId > #MapData.Regions or neighborId < 1 or neighborId > #MapData.Regions then
			return false, "Такого региона нет.", nil
		end
		if not graph then
			return false, "Карта ещё не готова.", nil
		end
		local ok, reason = BuildingService.canBuildRoad(state, country, regionId, neighborId, graph.landNeighbors)
		if not ok then
			return false, reason, nil
		end
		return true, "", {
			type = kind,
			regionId = regionId,
			neighborId = neighborId,
			countryId = country.id,
		}

	elseif kind == "recruit" then
		if state.phase ~= "orders" then
			return false, "Найм войск доступен только во время фазы приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if not isInteger(action.regionId) then
			return false, "Неверный регион.", nil
		end
		local regionId = action.regionId :: number
		if regionId < 1 or regionId > #MapData.Regions then
			return false, "Такого региона нет.", nil
		end
		if type(action.unit) ~= "string" or UnitData.ByKind[action.unit] == nil then
			return false, "Такого вида войск нет.", nil
		end
		if not isInteger(action.count) then
			return false, "Число отрядов должно быть целым.", nil
		end
		local count = action.count :: number
		if count < 1 or count > Config.Army.MaxRecruitPerOrder then
			return false, "Одним приказом нанимается от 1 до " .. tostring(Config.Army.MaxRecruitPerOrder) .. " отрядов.", nil
		end
		local ok, reason = ArmyService.canRecruit(state, country, regionId, action.unit, count)
		if not ok then
			return false, reason, nil
		end
		return true, "", {
			type = kind,
			regionId = regionId,
			unit = action.unit,
			count = count,
			countryId = country.id,
		}

	elseif kind == "move" then
		if state.phase ~= "orders" then
			return false, "Приказы движения отдаются только во время фазы приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if not isInteger(action.fromRegionId) or not isInteger(action.targetRegionId) then
			return false, "Неверные регионы похода.", nil
		end
		local fromRegionId = action.fromRegionId :: number
		local targetRegionId = action.targetRegionId :: number
		if fromRegionId < 1 or fromRegionId > #MapData.Regions
			or targetRegionId < 1 or targetRegionId > #MapData.Regions then
			return false, "Такого региона нет.", nil
		end
		if not graph then
			return false, "Карта ещё не готова.", nil
		end
		local ok, reason = ArmyService.canMove(state, graph, country.id, fromRegionId, targetRegionId)
		if not ok then
			return false, reason, nil
		end
		return true, "", {
			type = kind,
			fromRegionId = fromRegionId,
			targetRegionId = targetRegionId,
			countryId = country.id,
		}

	elseif kind == "attack" or kind == "forecast" then
		if state.phase ~= "orders" then
			return false, "Боевые приказы отдаются только во время фазы приказов.", nil
		end
		local country = GameStateModule.countryOfUser(state, userId)
		if not country then
			return false, "У вас нет страны в этой партии.", nil
		end
		if not isInteger(action.fromRegionId) or not isInteger(action.targetRegionId) then
			return false, "Неверные регионы атаки.", nil
		end
		local fromRegionId = action.fromRegionId :: number
		local targetRegionId = action.targetRegionId :: number
		if fromRegionId < 1 or fromRegionId > #MapData.Regions
			or targetRegionId < 1 or targetRegionId > #MapData.Regions then
			return false, "Такого региона нет.", nil
		end
		if not graph then
			return false, "Карта ещё не готова.", nil
		end
		local ok, reason = ArmyService.canAttack(state, graph, country.id, fromRegionId, targetRegionId)
		if not ok then
			return false, reason, nil
		end
		return true, "", {
			type = kind,
			fromRegionId = fromRegionId,
			targetRegionId = targetRegionId,
			countryId = country.id,
		}

	else
		return false, "Неизвестное действие.", nil
	end
end

return Validator
