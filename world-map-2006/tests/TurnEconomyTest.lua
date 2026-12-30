--!strict
-- Тесты этапа 2: старт стран, экономика ходов, валидатор, сериализация.
-- Запуск: npm test (см. README).

local Config = require("../src/Shared/Config")
local MapData = require("../src/Shared/MapData")
local MapGen = require("../src/Shared/MapGen")
local GameStateModule = require("../src/Server/GameState")
local EconomyService = require("../src/Server/EconomyService")
local TurnService = require("../src/Server/TurnService")
local Validator = require("../src/Server/Validator")
local Types = require("../src/Shared/Types")

type GameState = Types.GameState

local neighbors = MapGen.generate(nil, nil).neighbors

local function regionIdByName(name: string): number
	local def = MapData.RegionByName[name]
	assert(def ~= nil, "нет региона " .. name)
	return def.id
end

local function makeStartedState(): (GameState, Types.CountryState, Types.CountryState)
	local state = GameStateModule.create(nil)
	local host = GameStateModule.registerLobbyPlayer(state, 101, "Хост")
	host.regionId = regionIdByName("Калифорния")
	host.ready = true
	local friend = GameStateModule.registerLobbyPlayer(state, 102, "Друг")
	friend.regionId = regionIdByName("Центральная Россия")
	friend.ready = true
	state.settings.botCount = 2
	assert(GameStateModule.startMatch(state, neighbors), "startMatch не удался")
	local hostCountry = GameStateModule.countryOfUser(state, 101)
	local friendCountry = GameStateModule.countryOfUser(state, 102)
	if hostCountry == nil or friendCountry == nil then
		error("страны людей не созданы")
	end
	return state, hostCountry, friendCountry
end

local function run(): ({ string }, { string })
	local failures: { string } = {}
	local stats: { string } = {}
	local function check(condition: boolean, message: string)
		if not condition then
			table.insert(failures, message)
		end
	end
	local function stat(message: string)
		table.insert(stats, message)
	end

	-- Одинаковый старт всех стран (8.6).
	local state, hostCountry, friendCountry = makeStartedState()
	local countryCount = 0
	for _ in pairs(state.countries) do
		countryCount += 1
	end
	check(countryCount == 4, "ожидалось 4 страны (2 человека + 2 бота), получено " .. tostring(countryCount))
	local start = Config.Countries.StartingResources
	for _, country in pairs(state.countries) do
		check(country.resources.money == start.money, country.name .. ": деньги старта не 500")
		check(country.resources.food == start.food, country.name .. ": еда старта не 200")
		check(country.resources.metal == start.metal, country.name .. ": металл старта не 120")
		check(country.resources.oil == start.oil, country.name .. ": нефть старта не 60")
		local capital = state.regions[country.capitalRegionId]
		check(capital.template, country.name .. ": столица без шаблона")
		check(capital.population == 300000, country.name .. ": население столицы не 300000")
		check(capital.terrain == "Р" and capital.foodStat == 5, country.name .. ": шаблон столицы неверен")
		check(capital.buildings.farm == 1 and capital.buildings.barracks == 1,
			country.name .. ": стартовые постройки неверны")
	end
	check(hostCountry.resources.money == friendCountry.resources.money, "стартовые запасы людей различаются")
	-- Столицы на расстоянии минимум 3 региона (7.3/8.6), если возможно.
	local capitals: { number } = {}
	for _, country in pairs(state.countries) do
		table.insert(capitals, country.capitalRegionId)
	end
	for i = 1, #capitals do
		for j = i + 1, #capitals do
			local d = GameStateModule.graphDistance(neighbors, capitals[i], capitals[j])
			check(d >= 3, string.format("столицы слишком близко: %d и %d, дистанция %s",
				capitals[i], capitals[j], tostring(d)))
		end
	end
	stat(string.format("стран: %d (людей 2, ботов 2), столицы на дистанции >= 3", countryCount))

	-- Увеличенный набор ботов: по умолчанию создаётся максимум ботов,
	-- а в мультиплеере их число ограничивается свободными цветами стран.
	local defaultBotState = GameStateModule.create(nil)
	check(defaultBotState.settings.botCount == Config.Countries.MaxBots,
		"по умолчанию должно создаваться максимальное число ботов")
	local soloHost = GameStateModule.registerLobbyPlayer(defaultBotState, 301, "Соло")
	soloHost.regionId = regionIdByName("Калифорния")
	soloHost.ready = true
	check(GameStateModule.startMatch(defaultBotState, neighbors), "startMatch с максимальным числом ботов не удался")
	local soloBotCount = 0
	local usedBotColors: { [number]: boolean } = {}
	for _, country in pairs(defaultBotState.countries) do
		if country.botControlled then
			soloBotCount += 1
			check(not usedBotColors[country.colorIndex], "у ботов не должен повторяться цвет страны")
			usedBotColors[country.colorIndex] = true
		end
	end
	check(soloBotCount == Config.Countries.MaxBots,
		"в соло ожидалось " .. tostring(Config.Countries.MaxBots) .. " ботов, получено " .. tostring(soloBotCount))
	local duoBotState = GameStateModule.create(nil)
	local duoHost = GameStateModule.registerLobbyPlayer(duoBotState, 401, "Хост")
	duoHost.regionId = regionIdByName("Калифорния")
	duoHost.ready = true
	local duoGuest = GameStateModule.registerLobbyPlayer(duoBotState, 402, "Гость")
	duoGuest.regionId = regionIdByName("Центральная Россия")
	duoGuest.ready = true
	duoBotState.settings.botCount = Config.Countries.MaxBots
	check(GameStateModule.startMatch(duoBotState, neighbors), "startMatch при двух людях не удался")
	local duoBotCount = 0
	for _, country in pairs(duoBotState.countries) do
		if country.botControlled then
			duoBotCount += 1
		end
	end
	check(duoBotCount == #Config.Countries.Colors - 2,
		"при двух людях ожидалось " .. tostring(#Config.Countries.Colors - 2) .. " ботов, получено " .. tostring(duoBotCount))
	-- Кнопка старта хозяина работает и без ручного выбора столицы:
	-- старт сам подбирает регион и готовность.
	local autoStartState = GameStateModule.create(nil)
	local autoStartHost = GameStateModule.registerLobbyPlayer(autoStartState, 501, "Автостарт")
	local autoStartOk = GameStateModule.startMatch(autoStartState, neighbors)
	check(autoStartOk and autoStartHost.regionId ~= 0 and autoStartHost.ready,
		"startMatch без выбранной столицы должен подобрать регион и готовность")
	local autoStartCountry = GameStateModule.countryOfUser(autoStartState, 501)
	check(autoStartCountry ~= nil and autoStartCountry.capitalRegionId == autoStartHost.regionId,
		"автоподобраная столица должна стать столицей страны")
	stat(string.format("боты по умолчанию: соло %d, при двух людях %d; автостарт без столицы работает", soloBotCount, duoBotCount))

	-- Сериализация: копия равна оригиналу по ключевым полям, внутри только данные.
	local copy = GameStateModule.deepCopy(state) :: GameState
	check(copy.countries[hostCountry.id].resources.money == hostCountry.resources.money,
		"копия состояния: деньги не совпали")
	check(copy.regions[hostCountry.capitalRegionId].population == 300000,
		"копия состояния: население столицы не совпало")
	check(copy.phase == state.phase and copy.turn == state.turn, "копия состояния: фаза/ход не совпали")

	-- Экономика 10 ходов без приказов: ресурсы не уходят в минус и растут.
	for _ = 1, 10 do
		TurnService.beginTurn(state)
		EconomyService.resolveTurn(state, neighbors)
	end
	for _, country in pairs(state.countries) do
		check(country.resources.money >= 0 and country.resources.food >= 0
			and country.resources.metal >= 0 and country.resources.oil >= 0,
			country.name .. ": ресурс ушёл в минус")
	end
	check(hostCountry.resources.money > start.money, "хост: деньги должны расти (доход столицы)")
	check(hostCountry.resources.food > start.food, "хост: еда должна расти (ферма столицы)")
	check(hostCountry.resources.metal > start.metal, "хост: металл должен расти")
	check(hostCountry.resources.oil > start.oil, "хост: нефть должна расти")
	check(hostCountry.happiness == 50, "хост: при средних налогах и сытости довольство должно остаться 50")
	check(not hostCountry.starving, "хост: голода быть не должно")
	stat(string.format("после 10 ходов у хоста: деньги %d, еда %d, металл %d, нефть %d, довольство %d",
		hostCountry.resources.money, hostCountry.resources.food, hostCountry.resources.metal,
		hostCountry.resources.oil, hostCountry.happiness))

	-- Высокие налоги: доход выше, довольство падает на 3 за ход (8.5).
	local taxState, taxHost, _ = makeStartedState()
	taxHost.tax = "high"
	for _ = 1, 5 do
		TurnService.beginTurn(taxState)
		EconomyService.resolveTurn(taxState, neighbors)
	end
	check(taxHost.happiness == 35, "высокие налоги: ожидалось довольство 35, получено " .. tostring(taxHost.happiness))

	-- Голод: еды нет — довольство -8, население -1%, запасы не в минусе (8.3).
	local hungerState, hungerHost, _ = makeStartedState()
	local hungerCapital = hungerState.regions[hungerHost.capitalRegionId]
	hungerCapital.foodStat = 0
	hungerHost.resources.food = 0
	TurnService.beginTurn(hungerState)
	EconomyService.resolveTurn(hungerState, neighbors)
	check(hungerHost.starving, "голод не распознан")
	check(hungerHost.resources.food == 0, "голод: еда не должна уходить в минус")
	check(hungerHost.happiness == 42, "голод: ожидалось довольство 42, получено " .. tostring(hungerHost.happiness))
	check(hungerCapital.population == 297000,
		"голод: ожидалось население 297000, получено " .. tostring(hungerCapital.population))
	stat("голод работает: довольство 42, население столицы 297000")

	-- Нет денег: флаг noMoney, запасы не в минусе (8.3).
	local brokeState, brokeHost, _ = makeStartedState()
	brokeState.regions[brokeHost.capitalRegionId].population = 1000
	brokeHost.resources.money = 0
	TurnService.beginTurn(brokeState)
	EconomyService.resolveTurn(brokeState, neighbors)
	check(brokeHost.noMoney, "нехватка денег не распознана")
	check(brokeHost.resources.money == 0, "пустая казна не должна уходить в минус")

	-- Поток хода: боты готовы сразу, люди — после флага (раздел 11).
	local flowState, _, flowFriend = makeStartedState()
	TurnService.beginTurn(flowState)
	check(flowState.turn == 1 and flowState.phase == "orders", "beginTurn: ожидался ход 1, фаза orders")
	check(not TurnService.allReady(flowState), "allReady: люди ещё не готовы")
	local autoHostCountry = GameStateModule.countryOfUser(flowState, 101)
	local autoOk, _autoErr, autoAction = Validator.validate(flowState, 101, { type = "autoOrders" }, neighbors)
	check(autoOk and autoHostCountry ~= nil and autoAction.countryId == autoHostCountry.id,
		"валидатор: автоход своей страны в фазе приказов должен проходить")
	local autoGuestOk = Validator.validate(flowState, 999, { type = "autoOrders" }, neighbors)
	check(not autoGuestOk, "валидатор: автоход без страны должен отклоняться")
	flowFriend.ready = true
	local flowHost = GameStateModule.countryOfUser(flowState, 101)
	if flowHost then
		flowHost.ready = true
	end
	check(TurnService.allReady(flowState), "allReady: все готовы, а ответ false")
	local lines = TurnService.resolveTurn(flowState, neighbors)
	check(#lines >= 4, "resolveTurn: отчёт хода слишком короткий")

	-- Валидатор (раздел 3).
	local lobby = GameStateModule.create(nil)
	local hostEntry = GameStateModule.registerLobbyPlayer(lobby, 201, "Хозяин")
	local guestEntry = GameStateModule.registerLobbyPlayer(lobby, 202, "Гость")
	guestEntry.regionId = regionIdByName("Калифорния")
	guestEntry.colorIndex = 2
	local function expectReject(userId: number, action: any, why: string, useNeighbors: boolean)
		local ok, _err = Validator.validate(lobby, userId, action, if useNeighbors then neighbors else nil)
		check(not ok, why)
	end
	expectReject(202, { type = "lobbyStart" }, "валидатор: не-хозяин не должен начинать игру", false)
	local okAutoStart = Validator.validate(lobby, 201, { type = "lobbyStart" }, nil)
	check(okAutoStart, "валидатор: хозяин может нажать старт, GameState сам подготовит лобби")
	expectReject(201, { type = "lobbySetRegion", regionId = regionIdByName("Калифорния") },
		"валидатор: занятый регион должен отклоняться", true)
	expectReject(201, { type = "lobbySetColor", colorIndex = 0 / 0 },
		"валидатор: NaN должен отклоняться", false)
	expectReject(201, { type = "lobbySetSetting", key = "botCount", value = 1.5 },
		"валидатор: дробное число ботов должно отклоняться", false)
	expectReject(201, { type = "lobbySetSetting", key = "botCount", value = 99 },
		"валидатор: 99 ботов должно отклоняться", false)
	expectReject(202, { type = "lobbySetSetting", key = "botCount", value = 3 },
		"валидатор: не-хозяин не должен менять настройки", false)
	expectReject(201, { type = "setTax", level = "high" },
		"валидатор: налог в лобби должен отклоняться", false)
	local neighbourOfCalifornia = neighbors[regionIdByName("Калифорния")][1]
	expectReject(201, { type = "lobbySetRegion", regionId = neighbourOfCalifornia },
		"валидатор: столица ближе 3 регионов при наличии дальних должна отклоняться", true)
	local okColor = Validator.validate(lobby, 201, { type = "lobbySetColor", colorIndex = 3 }, nil)
	check(okColor, "валидатор: свободный цвет хозяина должен проходить")
	local okRegion = Validator.validate(lobby, 201,
		{ type = "lobbySetRegion", regionId = regionIdByName("Якутия") }, neighbors)
	check(okRegion, "валидатор: далёкий свободный регион должен проходить")
	check(hostEntry.colorIndex == 1 and guestEntry.colorIndex == 2, "лобби: цвета по умолчанию неверны")
	stat("валидатор: чужие, дробные, NaN и близкие столичные запросы отклоняются")

	return failures, stats
end

return { run = run }
