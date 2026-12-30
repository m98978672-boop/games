--!strict
-- Тесты этапа 8: события (раздел 18), туман войны (разделы 17/19),
-- сохранения (раздел 21): формат, проверка, восстановление.

local MapData = require("../src/Shared/MapData")
local MapGen = require("../src/Shared/MapGen")
local Fog = require("../src/Shared/Fog")
local AIService = require("../src/Server/AIService")
local ArmyService = require("../src/Server/ArmyService")
local EventService = require("../src/Server/EventService")
local GameStateModule = require("../src/Server/GameState")
local SaveService = require("../src/Server/SaveService")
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

local function adjacencyOf(): { [number]: { number } }
	local adjacency: { [number]: { number } } = {}
	for regionId, list in pairs(landNeighbors) do
		adjacency[regionId] = {}
		for _, other in ipairs(list) do
			table.insert(adjacency[regionId], other)
		end
	end
	for _, pair in ipairs(generated.manualLinks) do
		local defA = MapData.RegionByName[pair.a]
		local defB = MapData.RegionByName[pair.b]
		if defA and defB then
			local a, b = defA.id, defB.id
			adjacency[a] = adjacency[a] or {}
			adjacency[b] = adjacency[b] or {}
			table.insert(adjacency[a], b)
			table.insert(adjacency[b], a)
		end
	end
	return adjacency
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

	-- События случаются и не уводят запасы в минус.
	local eState, _eh, _ef, eBots = makeStartedState()
	local eventLines = 0
	local sampleLine = ""
	for _ = 1, 40 do
		local lines = EventService.applyTurnEvents(eState)
		eventLines += #lines
		if #lines > 0 and sampleLine == "" then
			sampleLine = lines[1]
		end
	end
	check(eventLines > 0, "за 40 вызовов события должны были случиться")
	check(string.find(sampleLine, "Событие —", 1, true) ~= nil, "строка события объяснима: " .. sampleLine)
	for _, bot in ipairs(eBots) do
		check(bot.resources.money >= 0 and bot.resources.food >= 0
			and bot.resources.metal >= 0 and bot.resources.oil >= 0,
			"события не уводят запасы в минус: " .. bot.name)
	end
	stat(string.format("события: %d строк за 40 шагов; пример: %s", eventLines, sampleLine))
	check(#EventService.List >= 15, "таблица событий содержит не меньше 15 видов")

	-- Событие доходит до «Итога хода» через TurnService.
	local tState, _th, _tf, _tb = makeStartedState()
	local sawEvent = false
	for _ = 1, 20 do
		TurnService.beginTurn(tState)
		local lines = TurnService.resolveTurn(tState, graph)
		for _, line in ipairs(lines) do
			if string.find(line, "Событие —", 1, true) then
				sawEvent = true
			end
		end
		if sawEvent then
			break
		end
	end
	check(sawEvent, "TurnService включает события в разрешение хода")

	-- Туман войны: свои + соседние видны, далёкие чужие армии скрыты.
	local fState, fHost, fFriend, _fb = makeStartedState()
	local adjacency = adjacencyOf()
	local visible = Fog.computeVisibleRegions(fState, fHost.id, adjacency)
	check(visible[fHost.capitalRegionId] == true, "столица видна себе")
	local neighborId = adjacency[fHost.capitalRegionId][1]
	check(visible[neighborId] == true, "соседний регион виден")
	local farId = 0
	for _, def in ipairs(MapData.Regions) do
		local owner = fState.regions[def.id].owner
		if not visible[def.id] and owner ~= 0 and owner ~= fHost.id then
			farId = def.id
			break
		end
	end
	check(farId ~= 0 and not visible[farId], "далёкий регион не виден")
	check(Fog.isArmyVisible(fState, fHost.id, fHost.id, farId, visible), "своя армия видна всегда")
	check(not Fog.isArmyVisible(fState, fHost.id, fFriend.id, farId, visible),
		"чужая армия в тумане скрыта")
	check(Fog.isArmyVisible(fState, fHost.id, fFriend.id, neighborId, visible),
		"чужая армия по соседству видна")
	check(Fog.isGarrisonVisible(fState, fHost.id, neighborId, visible), "гарнизон соседа виден")
	check(not Fog.isGarrisonVisible(fState, fHost.id, farId, visible), "гарнизон в тумане скрыт")
	stat("туман войны: видимость через соседей работает на своём регионе, соседе и дальнем регионе")

	-- Сохранение: круг serialize -> deserialize сохраняет партию.
	local sState, sHost, _sf, sBots = makeStartedState()
	TurnService.beginTurn(sState)
	AIService.planTurn(sState, graph)
	local hostRegionsBefore = #GameStateModule.regionsOfCountry(sState, sHost.id)
	local saved = SaveService.serialize(sState)
	check(SaveService.isValid(saved), "свежее сохранение проходит проверку формата")
	local restored = SaveService.deserialize(saved)
	check(restored ~= nil, "сохранение восстанавливается")
	if restored ~= nil then
		check(restored.turn == sState.turn, "ход восстановлен")
		check(#GameStateModule.regionsOfCountry(restored, sHost.id) == hostRegionsBefore,
			"регионы страны восстановлены")
		local allBots = true
		local foundBot = false
		for _, country in pairs(restored.countries) do
			if not country.botControlled then
				allBots = false
			end
			if country.id == sBots[1].id then
				foundBot = true
			end
		end
		check(allBots, "при восстановлении все страны временно у ботов")
		check(foundBot, "страна бота на месте после восстановления")
		check(restored.relations ~= nil, "отношения дипломатии восстановлены (или пустая таблица)")
		stat(string.format("сохранение: ход %d, регионов у хоста %d до и после", sState.turn, hostRegionsBefore))
	end
	check(not SaveService.isValid({}), "пустая таблица не проходит проверку")
	check(not SaveService.isValid("мусор"), "строка не проходит проверку")
	check(not SaveService.isValid({ version = 999, turn = 1, state = sState }), "чужая версия не проходит проверку")

	return failures, stats
end

return { run = run }
