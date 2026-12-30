--!strict
-- Тесты этапа 7: дипломатия и торговля (раздел 14) — отношения,
-- союз/мир/торговля, обмены ресурсами, разрыв договоров, доход торговли,
-- валидатор, дипломатия ботов; плюс разнообразие последствий предложений
-- этапа 6: второй эффект исхода и «мнение соседей».

local Config = require("../src/Shared/Config")
local MapData = require("../src/Shared/MapData")
local MapGen = require("../src/Shared/MapGen")
local ProposalData = require("../src/Shared/ProposalData")
local AIService = require("../src/Server/AIService")
local ArmyService = require("../src/Server/ArmyService")
local DiplomacyService = require("../src/Server/DiplomacyService")
local GameStateModule = require("../src/Server/GameState")
local ProposalService = require("../src/Server/ProposalService")
local TurnService = require("../src/Server/TurnService")
local Validator = require("../src/Server/Validator")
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

	-- Конфиг раздела 14.
	check(Config.Diplomacy.PactDurationTurns == 10, "мирный договор на 10 ходов")
	check(Config.Diplomacy.TradeMoneyPerPartnerRegion == 2, "торговля: 2 монеты за регион партнёра")

	-- Отношения: создание, opinion в границах, союз блокирует атаку.
	local aState, aHost, aFriend, _ab = makeStartedState()
	local rel = DiplomacyService.getRelation(aState, aHost.id, aFriend.id)
	check(rel.opinion == 0 and not rel.alliance and not rel.tradePact, "новые отношения нейтральны")
	DiplomacyService.adjustOpinion(aState, aHost.id, aFriend.id, 500)
	check(DiplomacyService.getRelation(aState, aHost.id, aFriend.id).opinion == 100, "мнение ограничено +100")
	DiplomacyService.adjustOpinion(aState, aHost.id, aFriend.id, -500)
	check(DiplomacyService.getRelation(aState, aHost.id, aFriend.id).opinion == -100, "мнение ограничено -100")

	local staging = landNeighbors[aFriend.capitalRegionId][1]
	aState.regions[staging].owner = aHost.id
	aState.regions[staging].neutralGarrison = 0
	insertArmy(aState, aHost.id, staging, "infantry", 20)
	local canHitAlly, _r = ArmyService.canAttack(aState, graph, aHost.id, staging, aFriend.capitalRegionId)
	check(canHitAlly, "без договора атака страны разрешена")
	DiplomacyService.getRelation(aState, aHost.id, aFriend.id).alliance = true
	local blocked, blockReason = ArmyService.canAttack(aState, graph, aHost.id, staging, aFriend.capitalRegionId)
	check(not blocked and string.find(blockReason, "союзник", 1, true) ~= nil,
		"союз блокирует атаку с объяснением")
	stat("союз: атака союзника запрещена (\"Нельзя атаковать союзника...\")")

	-- Бот принимает торговый договор от человека (мнение 0) и торговля платит.
	local tState, tHost, _tf, tBots = makeStartedState()
	local tBot = tBots[1]
	tBot.resources.money = 1000
	local okTrade, _tr, replyTrade = DiplomacyService.makeOffer(
		tState, tHost.id, tBot.id, "trade", "", 0, "", 0, true)
	check(okTrade, "предложение торгового договора вручено")
	check(replyTrade ~= nil and string.find(replyTrade, "заключили торговый договор", 1, true) ~= nil,
		"бот принял торговый договор сразу")
	check(DiplomacyService.getRelation(tState, tHost.id, tBot.id).tradePact, "торговый договор действует")
	local botMoney = tBot.resources.money
	local turnLines = DiplomacyService.applyTurnEffects(tState)
	local hostRegions = #GameStateModule.regionsOfCountry(tState, tHost.id)
	check(tBot.resources.money == botMoney + hostRegions * 2,
		"торговля платит боту монеты за регионы партнёра")
	local sawTradeLine = false
	for _, line in ipairs(turnLines) do
		if string.find(line, "Торговля:", 1, true) then
			sawTradeLine = true
		end
	end
	check(sawTradeLine, "ход торговли отражён в отчёте")

	-- Честный обмен принимается, нечестный — отклоняется; ресурсы меняются.
	local xState, xHost, _xf, xBots = makeStartedState()
	local xBot = xBots[1]
	xHost.resources.metal = 500
	xBot.resources.metal = 0
	xBot.resources.money = 1000
	xHost.resources.money = 100
	local okFair, _fr, fairReply = DiplomacyService.makeOffer(
		xState, xHost.id, xBot.id, "exchange", "metal", 30, "money", 50, true)
	check(okFair and fairReply ~= nil and string.find(fairReply, "совершили обмен", 1, true) ~= nil,
		"честный обмен (30 металла за 50 монет) принят ботом")
	check(xHost.resources.metal == 470 and xHost.resources.money == 150,
		"обмен: человек отдал металл, получил деньги")
	check(xBot.resources.metal == 30 and xBot.resources.money == 950,
		"обмен: бот получил металл, заплатил деньги")

	local yState, yHost, _yf, yBots = makeStartedState()
	local yBot = yBots[1]
	yHost.resources.food = 500
	yBot.resources.money = 1000
	local _okUnfair, _ur, unfairReply = DiplomacyService.makeOffer(
		yState, yHost.id, yBot.id, "exchange", "food", 50, "money", 500, true)
	check(unfairReply ~= nil and string.find(unfairReply, "отклонил", 1, true) ~= nil,
		"нечестный обмен (50 еды за 500 монет) отклонён ботом")
	check(yHost.resources.food == 500 and yBot.resources.money == 1000, "после отказа ресурсы не тронуты")
	stat("обмен: честный принят и ресурсы поменялись, нечестный отклонён")

	-- Предложение человеку висит до ответа, затем сгорает по сроку.
	local hState, hHost, hFriend, _hb = makeStartedState()
	local okPact = DiplomacyService.makeOffer(hState, hFriend.id, hHost.id, "pact", "", 0, "", 0, false)
	check(okPact, "мирное предложение человеку вручено")
	check(hHost.pendingDiploType == "pact", "предложение висит у человека")
	local answerLine = DiplomacyService.answerPending(hState, hHost.id, true)
	check(answerLine ~= nil and string.find(answerLine, "заключили мир", 1, true) ~= nil, "человек принял мир")
	check(DiplomacyService.hasNonAggression(hState, hHost.id, hFriend.id), "мирный договор действует")
	check(DiplomacyService.canAttackCountry(hState, hHost.id, hFriend.id) == false, "при мире атака запрещена")
	hState.turn = hState.turn + Config.Diplomacy.PactDurationTurns + 1
	check(not DiplomacyService.hasNonAggression(hState, hHost.id, hFriend.id), "мир истёк по сроку")

	-- Разрыв договора: мнение падает, пауза включается, повтор запрещён.
	local bState, bHost, bFriend, _bb = makeStartedState()
	DiplomacyService.getRelation(bState, bHost.id, bFriend.id).alliance = true
	local okBreak, breakMsg = DiplomacyService.breakTreaty(bState, bHost.id, bFriend.id, "alliance")
	check(okBreak and string.find(breakMsg, "разорвал", 1, true) ~= nil, "союз разорван с сообщением")
	local bRel = DiplomacyService.getRelation(bState, bHost.id, bFriend.id)
	check(not bRel.alliance and bRel.opinion == -Config.Diplomacy.BreakOpinionPenalty,
		"разрыв союза: мнение -25 и союз снят")
	check(bState.turn < bRel.cooldownUntil, "после разрыва пауза дипломатии")
	local okAgain, againReason = DiplomacyService.makeOffer(bState, bHost.id, bFriend.id, "trade", "", 0, "", 0, true)
	check(not okAgain and againReason ~= "", "во время паузы новые предложения запрещены")

	-- Валидатор: предложение по делу проходит, мусор отклоняется.
	local vState, vHost, _vf, vBots = makeStartedState()
	local vBot = vBots[1]
	local okV, _vr, norm = Validator.validate(vState, 101, {
		type = "diploOffer", targetCountryId = vBot.id, offerType = "trade",
	}, graph)
	check(okV and norm ~= nil and norm.offerType == "trade", "валидатор принимает дипло-предложение")
	local okBadType = Validator.validate(vState, 101, {
		type = "diploOffer", targetCountryId = vBot.id, offerType = "marriage",
	}, graph)
	check(not okBadType, "валидатор отклоняет неверный вид предложения")
	local okSelf = Validator.validate(vState, 101, {
		type = "diploOffer", targetCountryId = vHost.id, offerType = "trade",
	}, graph)
	check(not okSelf, "валидатор отклоняет дипломатию с собой")
	local okBadAmount = Validator.validate(vState, 101, {
		type = "diploOffer", targetCountryId = vBot.id, offerType = "exchange",
		giveKind = "money", giveAmount = -5, wantKind = "food", wantAmount = 50,
	}, graph)
	check(not okBadAmount, "валидатор отклоняет отрицательные суммы обмена")
	local okNoPending = Validator.validate(vState, 101, { type = "diploAnswer", answer = "yes" }, graph)
	check(not okNoPending, "валидатор отклоняет ответ без висящего предложения")

	-- Разнообразие последствий предложений (этап 7): второй эффект у многих.
	local withSecond = 0
	local withOpinion = 0
	for _, def in ipairs(ProposalData.List) do
		if def.gainKind2 ~= nil and def.gainKind2 ~= "" then
			withSecond += 1
		end
		if def.gainKind == "opinion" or def.failKind == "opinion"
			or def.gainKind2 == "opinion" or def.failKind2 == "opinion" then
			withOpinion += 1
		end
	end
	check(withSecond >= 20, "второй эффект есть минимум у 20 предложений (нашёлся у " .. tostring(withSecond) .. ")")
	check(withOpinion >= 5, "эффект «мнение соседей» встречается в нескольких предложениях")
	stat(string.format("последствия разнообразнее: второй эффект у %d предложений, мнение — у %d", withSecond, withOpinion))

	-- «Мнение» применяется реально: P25 сдвигает мнение всех соседей на ±8.
	local oState, oHost, _of, oBots = makeStartedState()
	local p25 = ProposalData.ById["P25"]
	check(p25.gainKind2 == "opinion" and p25.gainAmount2 == 8, "P25 несёт второй эффект opinion +8")
	oHost.pendingProposal = "P25"
	oHost.pendingAnswer = "yes"
	oHost.proposalOfferedTurn = oState.turn
	local oLines = ProposalService.resolveOutcomes(oState)
	local oRel = DiplomacyService.getRelation(oState, oHost.id, oBots[1].id)
	check(oRel.opinion == 8 or oRel.opinion == -8,
		"P25 сдвинул мнение пары ровно на ±8 (факт: " .. tostring(oRel.opinion) .. ")")
	local sawOpinionText = false
	for _, line in ipairs(oLines) do
		if string.find(line, "мнение соседей", 1, true) then
			sawOpinionText = true
		end
	end
	check(sawOpinionText, "эффект мнения описан в отчёте хода")

	-- Полный ход через TurnService: торговля и предложения в разрешении.
	local fState, fHost, _ff, fBots = makeStartedState()
	DiplomacyService.getRelation(fState, fHost.id, fBots[1].id).tradePact = true
	fHost.pendingProposal = "P01"
	fHost.pendingAnswer = "yes"
	fHost.proposalOfferedTurn = fState.turn
	local fLines = TurnService.resolveTurn(fState, graph)
	local sawTrade = false
	local sawProposal = false
	for _, line in ipairs(fLines) do
		if string.find(line, "Торговля:", 1, true) then
			sawTrade = true
		end
		if string.find(line, fHost.name, 1, true) and string.find(line, "Инвесторы", 1, true) then
			sawProposal = true
		end
	end
	check(sawTrade, "TurnService разрешает торговый доход в ходе")
	check(sawProposal, "TurnService разрешает исход предложения в ходе")

	-- Боты ведут дипломатию: за несколько ходов появляются предложения.
	local dState, _dh, _df, dBots = makeStartedState()
	for _, bot in ipairs(dBots) do
		bot.resources.money = 5000
		bot.resources.food = 1000
	end
	local diploLines = 0
	for _turn = 1, 8 do
		dState.turn = _turn
		local lines = AIService.planTurn(dState, graph)
		for _, line in ipairs(lines) do
			if string.find(line, "предлагает", 1, true) then
				diploLines += 1
			end
		end
	end
	check(diploLines > 0, "боты за 8 ходов сделали хотя бы одно дипломатическое предложение")
	for _, bot in ipairs(dBots) do
		check(bot.resources.money >= 0 and bot.resources.food >= 0, "ресурсы бота не в минусе после дипломатии")
	end
	stat(string.format("дипломатия ботов: строк предложений за 8 ходов — %d", diploLines))

	return failures, stats
end

return { run = run }
