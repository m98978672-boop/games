--!strict
-- Тесты этапа 5: ИИ ботов (раздел 17) — личности, приказы ход, решения
-- об атаках по сложности, отсутствие бесплатных ресурсов, симуляция.
-- Запуск: npm test (см. README).

local MapData = require("../src/Shared/MapData")
local MapGen = require("../src/Shared/MapGen")
local AIService = require("../src/Server/AIService")
local ArmyService = require("../src/Server/ArmyService")
local GameStateModule = require("../src/Server/GameState")
local TurnService = require("../src/Server/TurnService")
local Types = require("../src/Shared/Types")

type GameState = Types.GameState

local generated = MapGen.generate(nil, nil)
local neighbors = generated.neighbors
local landNeighbors = generated.landNeighbors
local graph = ArmyService.buildGraph(generated)

local function regionIdByName(name: string): number
	local def = MapData.RegionByName[name]
	assert(def ~= nil, "нет региона " .. name)
	return def.id
end

local function makeStartedState(): (GameState, Types.CountryState, Types.CountryState, { Types.CountryState })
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
	local bots: { Types.CountryState } = {}
	for _, country in pairs(state.countries) do
		if country.botControlled then
			table.insert(bots, country)
		end
	end
	table.sort(bots, function(a: Types.CountryState, b: Types.CountryState)
		return a.id < b.id
	end)
	return state, hostCountry, friendCountry, bots
end

local function insertArmy(state: GameState, countryId: number, regionId: number, kind: string, count: number): number
	local armyId = state.nextArmyId
	state.nextArmyId += 1
	state.armies[armyId] = {
		id = armyId,
		countryId = countryId,
		regionId = regionId,
		kind = kind,
		count = count,
		path = {},
		progress = 0,
		travel = 0,
		attackTarget = 0,
		attackFrom = 0,
		attackViaSea = false,
	}
	return armyId
end

local function findNeutral(terrain: string, population: number, state: GameState): number
	for _, def in ipairs(MapData.Regions) do
		if def.terrain == terrain and def.population == population
			and state.regions[def.id].owner == 0 and #landNeighbors[def.id] > 0 then
			return def.id
		end
	end
	error("подходящий нейтральный регион не найден")
end

local function botOrdersTarget(state: GameState, countryId: number, regionId: number, targetId: number): boolean
	for _, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == regionId and (army.attackTarget or 0) == targetId then
			return true
		end
	end
	return false
end

-- Есть ли у страны приказ атаки (на любую цель) у войск этого региона.
local function botAttacksFrom(state: GameState, countryId: number, regionId: number): boolean
	for _, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == regionId and (army.attackTarget or 0) ~= 0 then
			return true
		end
	end
	return false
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

	-- Личности ботов выдаются по кругу, имена их показывают.
	local persState, _h, _f, bots = makeStartedState()
	check(#bots == 2, "ожидалось 2 бота")
	if #bots == 2 then
		check(bots[1].personality == 1, "первый бот — Сбалансированный (личность 1)")
		check(bots[2].personality == 2, "второй бот — Атакующий (личность 2)")
		check(string.find(bots[1].name, "Сбалансированный", 1, true) ~= nil, "имя бота показывает личность")
		check(string.find(bots[2].name, "Атакующий", 1, true) ~= nil, "имя бота показывает личность")
	end
	stat("личности: боты получают личности по кругу, имена их называют")

	-- Первый ход ИИ: боты что-то строят или нанимают и платят сами.
	local actState, actHost, _af, actBots = makeStartedState()
	local moneyBefore: { [number]: number } = {}
	for _, bot in ipairs(actBots) do
		moneyBefore[bot.id] = bot.resources.money
	end
	local hostMoneyBefore = actHost.resources.money
	local lines = AIService.planTurn(actState, graph)
	check(#lines >= 1, "ИИ в первый ход должен отдать хоть какие-то приказы")
	local spent = false
	local queuedOrBuilding = false
	for _, bot in ipairs(actBots) do
		check(bot.resources.money <= (moneyBefore[bot.id] or 0),
			"планирование не должно давать боту бесплатные деньги: " .. bot.name)
		if bot.resources.money < (moneyBefore[bot.id] or 0) then
			spent = true
		end
	end
	for _, region in pairs(actState.regions) do
		if region.construction ~= nil or #region.recruitQueue > 0 then
			queuedOrBuilding = true
		end
	end
	check(spent or queuedOrBuilding, "боты тратят ресурсы на стройки или найм в первый ход")
	check(actHost.resources.money == hostMoneyBefore, "ИИ не должен трогать ресурсы стран людей")
	stat(string.format("первый ход ИИ: строк приказов %d, люди не тронуты", #lines))

	-- Автоход игрока: тот же планировщик может вести страну человека.
	local autoState, autoHost, _af3, _ab = makeStartedState()
	local autoMoneyBefore = autoHost.resources.money
	local autoLines = AIService.planCountryTurn(autoState, graph, autoHost.id)
	local autoSpent = autoHost.resources.money < autoMoneyBefore
	for _, region in pairs(autoState.regions) do
		if region.owner == autoHost.id and (region.construction ~= nil or #region.recruitQueue > 0) then
			autoSpent = true
		end
	end
	check(#autoLines >= 1, "автоход игрока должен отдать хотя бы один приказ")
	check(autoSpent, "автоход игрока должен тратить ресурсы на стройки или найм")
	check(autoHost.resources.money >= 0 and autoHost.resources.food >= 0
		and autoHost.resources.metal >= 0 and autoHost.resources.oil >= 0,
		"автоход игрока не должен уводить ресурсы в минус")
	stat(string.format("автоход игрока: строк приказов %d", #autoLines))

	-- Сильный бот атакует слабый нейтрал (средняя сложность, порог 1.5x).
	local atkState, _ah, _af2, atkBots = makeStartedState()
	local atkBot = atkBots[1]
	local atkTarget = findNeutral("Р", 1, atkState)
	local atkStaging = landNeighbors[atkTarget][1]
	atkState.regions[atkStaging].owner = atkBot.id
	insertArmy(atkState, atkBot.id, atkStaging, "infantry", 15)
	atkBot.resources.money = 5000
	atkBot.resources.food = 5000
	atkBot.resources.metal = 5000
	atkBot.resources.oil = 5000
	AIService.planTurn(atkState, graph)
	check(botAttacksFrom(atkState, atkBot.id, atkStaging),
		"сильный бот должен приказать атаку с пограничного региона")
	stat("решение ИИ: перевес 7x — атака приказана")

	-- Лёгкий бот осторожен (порог 2.0x x агрессивность 0.85 = 1.7x),
	-- сильный бот на том же соотношении 1.4x атакует (порог 1.3x).
	local easyState, _eh, _ef, easyBots = makeStartedState()
	local easyBot = easyBots[1]
	easyBot.difficulty = 1
	easyBot.personality = 2
	local easyTarget = findNeutral("Р", 1, easyState)
	local easyStaging = landNeighbors[easyTarget][1]
	easyState.regions[easyStaging].owner = easyBot.id
	insertArmy(easyState, easyBot.id, easyStaging, "infantry", 3)
	easyBot.resources.money = 5000
	easyBot.resources.food = 5000
	easyBot.resources.metal = 5000
	easyBot.resources.oil = 5000
	AIService.planTurn(easyState, graph)
	check(not botOrdersTarget(easyState, easyBot.id, easyStaging, easyTarget),
		"лёгкий бот при перевесе 1.4x атаковать не должен")

	local hardState, _hh, _hf, hardBots = makeStartedState()
	local hardBot = hardBots[1]
	hardBot.difficulty = 3
	hardBot.personality = 1
	local hardTarget = findNeutral("Р", 1, hardState)
	local hardStaging = landNeighbors[hardTarget][1]
	hardState.regions[hardStaging].owner = hardBot.id
	insertArmy(hardState, hardBot.id, hardStaging, "infantry", 3)
	hardBot.resources.money = 5000
	hardBot.resources.food = 5000
	hardBot.resources.metal = 5000
	hardBot.resources.oil = 5000
	AIService.planTurn(hardState, graph)
	check(botAttacksFrom(hardState, hardBot.id, hardStaging),
		"сильный бот при перевесе 1.4x атаковать должен")
	stat("сложности: лёгкий бот осторожнее сильного при равном перевесе 1.4x")

	-- Симуляция 6 ходов: боты развиваются, ресурсы не уходят в минус,
	-- техника нанимается только в регионах с нужной постройкой.
	local simState, _sh, _sf, simBots = makeStartedState()
	local invariantOk = true
	for _turn = 1, 6 do
		TurnService.beginTurn(simState)
		AIService.planTurn(simState, graph)
		for regionId, region in pairs(simState.regions) do
			local owner = simState.countries[region.owner]
			local _ = regionId
			if owner and owner.botControlled then
				for _, job in ipairs(region.recruitQueue) do
					if job.kind == "tank" and region.buildings.factory < 1 then
						invariantOk = false
					end
					if job.kind == "plane" and region.buildings.airfield < 1 then
						invariantOk = false
					end
					if job.kind == "ship" and region.buildings.port < 1 then
						invariantOk = false
					end
				end
			end
		end
		TurnService.resolveTurn(simState, graph)
	end
	check(invariantOk, "техника у ботов нанимается только при нужной постройке в регионе")
	for _, bot in ipairs(simBots) do
		check(bot.resources.money >= 0 and bot.resources.food >= 0
			and bot.resources.metal >= 0 and bot.resources.oil >= 0,
			bot.name .. ": ресурсы не должны уходить в минус")
	end
	local developed = false
	local expanded = false
	for _, bot in ipairs(simBots) do
		local regions = GameStateModule.regionsOfCountry(simState, bot.id)
		if #regions >= 2 then
			expanded = true
		end
		local squads = 0
		for _, army in pairs(simState.armies) do
			if army.countryId == bot.id then
				squads += army.count
			end
		end
		if squads >= 6 then
			developed = true
		end
		for _, regionId in ipairs(regions) do
			local region = simState.regions[regionId]
			if region.buildings.factory >= 1 or region.buildings.farm >= 2 or region.buildings.mine >= 1 then
				developed = true
			end
		end
	end
	check(developed, "за 6 ходов боты должны развиться (стройки или армия больше стартовой)")
	check(expanded, "за 6 ходов хотя бы один бот должен расшириться за счёт нейтралов")
	stat("симуляция 6 ходов: боты строят, нанимают и захватывают; ресурсы в порядке")

	return failures, stats
end

return { run = run }
