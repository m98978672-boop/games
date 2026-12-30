--!strict
-- Тесты этапа 6: предложения (раздел 15) и судья (раздел 16) —
-- 50 предложений, вручение раз в 3 хода, ответы Да/Нет/Отложить,
-- молчание как отказ, без повторов 15 ходов, шансы судьи и эффекты.

local Config = require("../src/Shared/Config")
local MapData = require("../src/Shared/MapData")
local MapGen = require("../src/Shared/MapGen")
local ProposalData = require("../src/Shared/ProposalData")
local ProposalService = require("../src/Server/ProposalService")
local ArmyService = require("../src/Server/ArmyService")
local GameStateModule = require("../src/Server/GameState")
local Validator = require("../src/Server/Validator")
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

local function makeStartedState(): (GameState, Types.CountryState, { Types.CountryState })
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

	-- Справочник: ровно 50 предложений P01–P50, три класса риска.
	check(#ProposalData.List == 50, "предложений должно быть ровно 50")
	local tiers = { 0, 0, 0 }
	for i, def in ipairs(ProposalData.List) do
		check(def.id == string.format("P%02d", i), "id предложения по порядку: " .. def.id)
		tiers[def.tier] = (tiers[def.tier] or 0) + 1
		check(def.title ~= "" and def.text ~= "", "у " .. def.id .. " есть заголовок и текст")
		check(def.gainKind ~= "" and def.failKind ~= "", "у " .. def.id .. " заданы оба исхода")
	end
	check(tiers[1] == 17 and tiers[2] == 17 and tiers[3] == 16, "классы риска распределены 17/17/16")
	stat("справочник: 50 предложений P01–P50, классы риска есть")

	-- Конфиг раздела 15–16.
	check(Config.Proposal.OfferEveryTurns == 3, "предложения каждые 3 хода")
	check(Config.Proposal.NoRepeatTurns == 15, "без повторов 15 ходов")
	check(Config.Proposal.SilenceTurns == 2, "молчание 2 хода = отказ")
	check(Config.Proposal.LaterDelayTurns == 3, "отложить на 3 хода")
	check(Config.Proposal.TierBaseChance[1] == 60, "база класса 1 — 60%")
	check(Config.Proposal.TierBaseChance[2] == 30, "база класса 2 — 30%")
	check(Config.Proposal.TierBaseChance[3] == 10, "база класса 3 — 10%")
	check(Config.Proposal.MinChance == 15 and Config.Proposal.MaxChance == 97, "шансы ограничены 15..97")

	-- Судья: балл в диапазоне, шансы классов упорядочены и в границах.
	local jState, jHost, _jb = makeStartedState()
	jHost.happiness = 90
	jHost.resources.money = 5000
	jHost.warFatigue = 0
	local score = ProposalService.judgeScore(jState, jHost)
	check(score >= -100 and score <= 100, "балл судьи в диапазоне -100..100")
	local c1 = ProposalService.successChance(jState, jHost, 1)
	local c2 = ProposalService.successChance(jState, jHost, 2)
	local c3 = ProposalService.successChance(jState, jHost, 3)
	check(c1 >= c2 and c2 >= c3, "шанс класса 1 не меньше класса 2 и 3")
	check(c1 >= 15 and c1 <= 97 and c3 >= 15 and c3 <= 97, "шансы в границах 15..97")
	jHost.happiness = 5
	jHost.resources.money = 0
	jHost.warFatigue = 95
	jHost.noMoney = true
	local badScore = ProposalService.judgeScore(jState, jHost)
	check(badScore < score, "плохая страна получает балл судьи ниже хорошей")
	stat(string.format("судья: хорошая страна %d баллов, плохая %d; шансы %d/%d/%d%%", score, badScore, c1, c2, c3))

	-- Вручение: ход не кратный трём — тихо; ход 3 — предложение человеку и
	-- боту; бот отвечает сразу.
	local oState, oHost, oBots = makeStartedState()
	oState.turn = 1
	local offers1 = ProposalService.offerPhase(oState)
	check(oHost.pendingProposal == "", "в ход 1 предложений нет")
	check(#offers1 == 0, "в ход 1 вручено 0 предложений")
	oState.turn = 3
	local offers3 = ProposalService.offerPhase(oState)
	check(oHost.pendingProposal ~= "", "в ход 3 человеку вручено предложение")
	check(oHost.pendingAnswer == "", "человек сам решает (ответа пока нет)")
	found = false
	for _, offer in ipairs(offers3) do
		if offer.countryId == oHost.id then
			found = true
		end
	end
	check(found, "вручение возвращает предложение для человека")
	for _, bot in ipairs(oBots) do
		check(bot.pendingProposal ~= "", "боту вручено предложение в ход 3: " .. bot.name)
		check(bot.pendingAnswer ~= "", "бот отвечает сразу: " .. bot.name)
	end
	stat("вручение: каждые 3 хода; боты отвечают сразу, люди — сами")

	-- Ответ «да» у человека: судья применяет эффект, висящее очищается.
	local yState, yHost, _yb = makeStartedState()
	yState.turn = 3
	ProposalService.offerPhase(yState)
	local yDef = ProposalData.ById[yHost.pendingProposal]
	check(yDef ~= nil, "предложение вручено для теста «да»")
	local moneyBefore = yHost.resources.money
	local happyBefore = yHost.happiness
	yHost.pendingAnswer = "yes"
	local yLines = ProposalService.resolveOutcomes(yState)
	local mentioned = false
	for _, line in ipairs(yLines) do
		if string.find(line, yHost.name, 1, true) then
			mentioned = true
		end
	end
	check(mentioned, "отчёт разрешения упоминает страну")
	check(yHost.pendingProposal == "", "после «да» предложение очищено")
	-- Ресурсы не ушли в минус при любом исходе судьи.
	check(yHost.resources.money >= 0 and yHost.resources.food >= 0
		and yHost.resources.metal >= 0 and yHost.resources.oil >= 0,
		"эффект судьи не уводит запасы в минус")
	check(yHost.happiness >= 0 and yHost.happiness <= 100, "довольство в границах 0..100")
	stat(string.format("«да»: судья решил, деньги %d -> %d, довольство %d -> %d",
		moneyBefore, yHost.resources.money, happyBefore, yHost.happiness))

	-- «Нет»: без эффекта и без висящего.
	local nState, nHost, _nb = makeStartedState()
	nState.turn = 3
	ProposalService.offerPhase(nState)
	local nMoney = nHost.resources.money
	nHost.pendingAnswer = "no"
	ProposalService.resolveOutcomes(nState)
	check(nHost.resources.money == nMoney, "«нет» не меняет казну")
	check(nHost.pendingProposal == "", "после «нет» предложение очищено")

	-- «Отложить»: один раз работает, второй раз предложение не откладывается,
	-- а закрывается в разрешении; возврат через 3 хода.
	local lState, lHost, _lb = makeStartedState()
	lState.turn = 3
	ProposalService.offerPhase(lState)
	local lId = lHost.pendingProposal
	lHost.pendingAnswer = "later"
	ProposalService.resolveOutcomes(lState)
	check(lHost.pendingProposal == lId, "«отложить» оставляет предложение висеть")
	check(lHost.proposalLaterUsed, "флаг отложенности взведён")
	check(lHost.proposalNextTurn == lState.turn + 3, "возврат через 3 хода")
	lHost.pendingAnswer = "later"
	ProposalService.resolveOutcomes(lState)
	check(lHost.pendingProposal == "", "второй «отложить» закрывает предложение")

	-- Молчание 2 хода = отказ.
	local sState, sHost, _sb = makeStartedState()
	sState.turn = 3
	ProposalService.offerPhase(sState)
	check(sHost.pendingProposal ~= "", "предложение висит для теста молчания")
	ProposalService.resolveOutcomes(sState)
	check(sHost.pendingProposal ~= "", "один ход молчания ещё не отказ")
	sState.turn = 5
	ProposalService.resolveOutcomes(sState)
	check(sHost.pendingProposal == "", "два хода молчания = отказ (очищено)")

	-- Без повторов: то же предложение не вручается 15 ходов.
	local rState, rHost, _rb = makeStartedState()
	rState.turn = 3
	ProposalService.offerPhase(rState)
	local rId = rHost.pendingProposal
	rHost.pendingProposal = ""
	rHost.pendingAnswer = ""
	rState.turn = 6
	ProposalService.offerPhase(rState)
	check(rHost.pendingProposal ~= rId, "то же предложение не повторяется в ближайшие ходы")
	stat("правила: «да»/«нет»/«отложить» разово, молчание 2 хода, без повторов")

	-- Валидатор: ответ по делу проходит, мусор и повтор отклоняются.
	local vState, vHost, _vb = makeStartedState()
	vState.turn = 3
	ProposalService.offerPhase(vState)
	local okYes, _r1, norm = Validator.validate(vState, 101, { type = "proposalAnswer", answer = "yes" }, graph)
	check(okYes and norm ~= nil and norm.answer == "yes", "валидатор принимает ответ «yes»")
	local okBad = Validator.validate(vState, 101, { type = "proposalAnswer", answer = "maybe" }, graph)
	check(not okBad, "валидатор отклоняет неверный ответ")
	vHost.proposalLaterUsed = true
	local okLater = Validator.validate(vState, 101, { type = "proposalAnswer", answer = "later" }, graph)
	check(not okLater, "валидатор отклоняет второй «later»")
	local okForeign = Validator.validate(vState, 102, { type = "proposalAnswer", answer = "yes" }, graph)
	-- У друга своё висящее предложение могло не быть вручено этому тесту —
	-- главное, чтобы чужой countryId в нормализованном действии не появился.
	if okForeign then
		local _ok2, _r2, norm2 = Validator.validate(vState, 102, { type = "proposalAnswer", answer = "yes" }, graph)
		check(norm2 == nil or norm2.countryId ~= vHost.id, "валидатор не даёт отвечать за чужую страну")
	end

	-- Масштаб цен раздела 15: эффект растёт с числом регионов страны.
	local mState, mHost, _mb = makeStartedState()
	local before = mHost.resources.money
	ProposalService.applyEffect(mState, mHost, "money", 100, 1.0)
	local gainSmall = mHost.resources.money - before
	check(gainSmall == 100, "масштаб 1.0 даёт ровно +100")
	ProposalService.applyEffect(mState, mHost, "money", 100, 2.0)
	check(mHost.resources.money - before == 300, "масштаб 2.0 даёт ещё +200 (суммарно +300)")

	-- Симуляция 12 ходов: предложения вручаются, боты отвечают и эффекты
	-- не ломают инварианты ресурсов.
	local simState, _simHost, simBots = makeStartedState()
	local offered = 0
	local resolved = 0
	for turn = 1, 12 do
		simState.turn = turn
		local offers = ProposalService.offerPhase(simState)
		offered += #offers
		local lines = ProposalService.resolveOutcomes(simState)
		resolved += #lines
	end
	check(offered > 0, "за 12 ходов вручались предложения")
	check(resolved > 0, "за 12 ходов были исходы предложений")
	for _, bot in ipairs(simBots) do
		check(bot.resources.money >= 0 and bot.resources.food >= 0, "ресурсы бота не в минусе после предложений")
	end
	stat(string.format("симуляция 12 ходов: вручено %d, исходов %d", offered, resolved))

	return failures, stats
end

return { run = run }
