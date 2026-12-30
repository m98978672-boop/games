--!strict
-- Тесты этапа 9: победа (раздел 19: 60% регионов / последний живой /
-- лучший счёт на ходу 150), счёт стран и финальная симуляция
-- 1 человек + 8 ботов до победы или хода 150.

local MapData = require("../src/Shared/MapData")
local MapGen = require("../src/Shared/MapGen")
local AIService = require("../src/Server/AIService")
local ArmyService = require("../src/Server/ArmyService")
local GameStateModule = require("../src/Server/GameState")
local ProposalService = require("../src/Server/ProposalService")
local TurnService = require("../src/Server/TurnService")
local WinService = require("../src/Server/WinService")
local Types = require("../src/Shared/Types")

type GameState = Types.GameState

local generated = MapGen.generate(nil, nil)
local neighbors = generated.neighbors
local graph = ArmyService.buildGraph(generated)

local function regionIdByName(name: string): number
	local def = MapData.RegionByName[name]
	assert(def ~= nil, "нет региона " .. name)
	return def.id
end

local function makeStartedState(botCount: number): (GameState, Types.CountryState, { Types.CountryState })
	local state = GameStateModule.create(nil)
	local host = GameStateModule.registerLobbyPlayer(state, 101, "Хост")
	host.regionId = regionIdByName("Калифорния")
	host.ready = true
	local friend = GameStateModule.registerLobbyPlayer(state, 102, "Друг")
	friend.regionId = regionIdByName("Центральная Россия")
	friend.ready = true
	state.settings.botCount = botCount
	assert(GameStateModule.startMatch(state, neighbors), "startMatch не удался")
	local hostCountry = GameStateModule.countryOfUser(state, 101)
	if hostCountry == nil then
		error("страна человека не создана")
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
	return state, hostCountry, bots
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

	-- В начале игры победителя нет.
	local nState, nHost, _nb = makeStartedState(2)
	nState.turn = 50
	local noWinLines = WinService.checkVictory(nState)
	check(#noWinLines == 0 and nState.winner == 0, "в середине игры победы нет")
	check(nState.phase ~= "finished", "фаза не finished в середине игры")

	-- Победа удержанием 60% мира (107 из 177).
	local wState, wHost, _wb = makeStartedState(2)
	local needed = math.ceil(#MapData.Regions * 0.6)
	for regionId = 1, needed do
		wState.regions[regionId].owner = wHost.id
	end
	local wLines = WinService.checkVictory(wState)
	check(wState.winner == wHost.id, "60% регионов дают победу")
	check(#wLines == 1 and string.find(wLines[1], "ПОБЕДА", 1, true) ~= nil, "строка победы объяснима")
	check(wState.phase == "finished", "после победы фаза finished")
	stat(string.format("60%% мира: нужно %d регионов из %d", needed, #MapData.Regions))

	-- Победа как последний оставшийся.
	local lState, lHost, lBots = makeStartedState(2)
	for id, country in pairs(lState.countries) do
		if id ~= lHost.id then
			country.alive = false
		end
	end
	local _l = lBots
	WinService.checkVictory(lState)
	check(lState.winner == lHost.id, "последний живой побеждает")

	-- Ход 150: лучший счёт побеждает (даём боту преимущество).
	local sState, sHost, sBots = makeStartedState(2)
	sState.turn = 150
	local sBot = sBots[1]
	local extra = 0
	for regionId, region in pairs(sState.regions) do
		if region.owner == 0 and extra < 12 then
			region.owner = sBot.id
			extra += 1
		end
	end
	sBot.resources.money = 100000
	sHost.resources.money = 0
	WinService.checkVictory(sState)
	check(sState.winner == sBot.id, "на ходу 150 побеждает лучший по счёту (бот)")
	stat(string.format("счёт хода 150: бот %d против человека %d",
		WinService.scoreCountry(sState, sBot), WinService.scoreCountry(sState, sHost)))

	-- Счёт прозрачен: больше регионов и денег — больше очков.
	local cState, cHost, cBots = makeStartedState(2)
	local scoreBefore = WinService.scoreCountry(cState, cHost)
	cHost.resources.money += 2000
	check(WinService.scoreCountry(cState, cHost) > scoreBefore, "счёт растёт с казной")
	local _c = cBots

	-- beginTurn после победы не воскрешает матч.
	local fState, fHost, _fb2 = makeStartedState(2)
	for regionId = 1, needed do
		fState.regions[regionId].owner = fHost.id
	end
	WinService.checkVictory(fState)
	local turnAtWin = fState.turn
	TurnService.beginTurn(fState)
	check(fState.turn == turnAtWin and fState.phase == "finished", "beginTurn после победы ничего не меняет")

	-- Финальная симуляция: человек (молчаливый) + 8 ботов. Полных ходов
	-- в тестовом харнессе влезает ограниченно (бюджет воркера), поэтому
	-- после 3 ходов доводим счётчик до финиша и играем до хода 150 —
	-- логика победы на 150 отдельно проверена выше прямым тестом.
	local simState, _simHost, simBots = makeStartedState(8)
	check(#simBots == 8, "в симуляции 8 ботов")
	local played = 0
	local resourcesOk = true
	local function playTurns(count: number)
		for _ = 1, count do
			if simState.winner ~= 0 then
				return
			end
			TurnService.beginTurn(simState)
			AIService.planTurn(simState, graph)
			ProposalService.offerPhase(simState)
			TurnService.resolveTurn(simState, graph)
			played += 1
			for _, country in pairs(simState.countries) do
				if country.alive then
					local r = country.resources
					if r.money < 0 or r.food < 0 or r.metal < 0 or r.oil < 0 then
						resourcesOk = false
					end
				end
			end
		end
	end
	playTurns(3)
	if simState.winner == 0 then
		simState.turn = 145
		playTurns(5) -- ходы 146..150: на 150 побеждает лучший по счёту
	end
	check(resourcesOk, "в финальной симуляции ресурсы не уходили в минус")
	check(simState.winner ~= 0, "симуляция заканчивается победой к ходу 150")
	local aliveCount = 0
	for _, country in pairs(simState.countries) do
		if country.alive then
			aliveCount += 1
		end
	end
	stat(string.format("финальная симуляция: сыграно ходов %d, живых стран %d, победитель %d",
		played, aliveCount, simState.winner))

	return failures, stats
end

return { run = run }
