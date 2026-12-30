--!strict
-- Дипломатия и торговля (раздел 14, этап 7).
-- Отношения пары стран: общее мнение (-100..100), союз, мирный договор
-- на срок, торговый договор. Предложения (союз / мир / торговля / обмен
-- ресурсами) лежат висящими у получателя до 3 ходов; бот-получатель
-- отвечает сразу по мнению, личности, сложности и выгодности обмена.
-- Союз: нельзя атаковать друг друга, войска и снабжение проходят по
-- союзной земле. Мир: нельзя атаковать до конца срока. Торговля:
-- доход монетами за регионы партнёра каждый ход. Разрыв договора портит
-- мнение и включает паузу на новые предложения.

local Config = require("../Shared/Config")
local GameStateModule = require("./GameState")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState
type RelationState = Types.RelationState

local DiplomacyService = {}

local RESOURCE_KINDS = { money = true, food = true, metal = true, oil = true }
local OFFER_TYPES = { alliance = true, pact = true, trade = true, exchange = true }

export type DiploOffer = {
	fromId: number,
	toId: number,
	offerType: string,
	giveKind: string,
	giveAmount: number,
	wantKind: string,
	wantAmount: number,
}

function DiplomacyService.relationKey(a: number, b: number): string
	if a < b then
		return tostring(a) .. "-" .. tostring(b)
	end
	return tostring(b) .. "-" .. tostring(a)
end

function DiplomacyService.getRelation(state: GameState, a: number, b: number): RelationState
	local key = DiplomacyService.relationKey(a, b)
	local rel = state.relations[key]
	if rel == nil then
		rel = {
			opinion = 0,
			alliance = false,
			nonAggressionUntil = 0,
			tradePact = false,
			cooldownUntil = 0,
		}
		state.relations[key] = rel
	end
	return rel
end

function DiplomacyService.peekRelation(state: GameState, a: number, b: number): RelationState?
	if a == b or a <= 0 or b <= 0 then
		return nil
	end
	return state.relations[DiplomacyService.relationKey(a, b)]
end

function DiplomacyService.adjustOpinion(state: GameState, a: number, b: number, delta: number)
	if a == b or a <= 0 or b <= 0 then
		return
	end
	local rel = DiplomacyService.getRelation(state, a, b)
	rel.opinion = math.clamp(rel.opinion + delta, -100, 100)
end

function DiplomacyService.isAllied(state: GameState, a: number, b: number): boolean
	if a == b or a <= 0 or b <= 0 then
		return false
	end
	local rel = DiplomacyService.peekRelation(state, a, b)
	return rel ~= nil and rel.alliance
end

function DiplomacyService.hasNonAggression(state: GameState, a: number, b: number): boolean
	if a == b or a <= 0 or b <= 0 then
		return false
	end
	local rel = DiplomacyService.peekRelation(state, a, b)
	return rel ~= nil and rel.nonAggressionUntil >= state.turn and rel.nonAggressionUntil > 0
end

-- Можно ли атаковать страну defender (0 — нейтралы, всегда можно).
function DiplomacyService.canAttackCountry(state: GameState, attackerId: number, defenderId: number): (boolean, string)
	if defenderId <= 0 or defenderId == attackerId then
		return true, ""
	end
	if DiplomacyService.isAllied(state, attackerId, defenderId) then
		return false, "Нельзя атаковать союзника: сначала разорвите союз."
	end
	if DiplomacyService.hasNonAggression(state, attackerId, defenderId) then
		return false, "Заключён мирный договор: атака запрещена до конца срока."
	end
	return true, ""
end

local function resourceOf(country: CountryState, kind: string): number
	if kind == "money" then
		return country.resources.money
	elseif kind == "food" then
		return country.resources.food
	elseif kind == "metal" then
		return country.resources.metal
	elseif kind == "oil" then
		return country.resources.oil
	end
	return 0
end

local function addResource(country: CountryState, kind: string, delta: number)
	if kind == "money" then
		country.resources.money = math.max(0, country.resources.money + delta)
	elseif kind == "food" then
		country.resources.food = math.max(0, country.resources.food + delta)
	elseif kind == "metal" then
		country.resources.metal = math.max(0, country.resources.metal + delta)
	elseif kind == "oil" then
		country.resources.oil = math.max(0, country.resources.oil + delta)
	end
end

function DiplomacyService.clearPending(country: CountryState)
	country.pendingDiploFrom = 0
	country.pendingDiploType = ""
	country.pendingDiploGiveKind = ""
	country.pendingDiploGiveAmount = 0
	country.pendingDiploWantKind = ""
	country.pendingDiploWantAmount = 0
	country.pendingDiploExpiresTurn = 0
end

-- Выгодность обмена с точки зрения получателя: сколько он получит
-- ценности за то, что отдаст. >= порога по сложности — согласен.
local function resourceValue(kind: string): number
	if kind == "metal" then
		return Config.Diplomacy.ResourceValue.metal
	elseif kind == "oil" then
		return Config.Diplomacy.ResourceValue.oil
	elseif kind == "food" then
		return Config.Diplomacy.ResourceValue.food
	end
	return Config.Diplomacy.ResourceValue.money
end

local function exchangeValue(wantKind: string, wantAmount: number, giveKind: string, giveAmount: number): number
	local received = resourceValue(wantKind) * wantAmount
	local given = resourceValue(giveKind) * giveAmount
	if given <= 0 then
		return 999
	end
	return received / given
end

-- Решение бота-получателя по предложению (те же числа, что видит игрок).
function DiplomacyService.botDecide(state: GameState, toCountry: CountryState, fromCountry: CountryState, offerType: string,
	giveKind: string, giveAmount: number, wantKind: string, wantAmount: number): boolean
	local rel = DiplomacyService.getRelation(state, toCountry.id, fromCountry.id)
	local pers = toCountry.personality
	if offerType == "alliance" then
		if rel.opinion < Config.Diplomacy.AllianceOpinionMin then
			return false
		end
		-- Стражной и Сбалансированный осторожны с союзами с агрессорами.
		if fromCountry.warFatigue > 60 and pers ~= 2 then
			return rel.opinion >= 30
		end
		return true
	elseif offerType == "pact" then
		return rel.opinion >= Config.Diplomacy.PactOpinionMin
	elseif offerType == "trade" then
		if rel.opinion < Config.Diplomacy.TradeOpinionMin then
			return false
		end
		return pers ~= 4 or rel.opinion >= 10 -- стражной открывает торговлю неохотно
	elseif offerType == "exchange" then
		local diff = toCountry.difficulty
		if diff < 1 or diff > 3 then
			diff = 2
		end
		local threshold = Config.Diplomacy.ExchangeFairBot[diff] or 0.85
		if pers == 3 then
			threshold -= 0.1 -- экономист легче согласует сделку
		elseif pers == 4 then
			threshold += 0.1
		end
		if resourceOf(toCountry, wantKind) < wantAmount then
			return false -- получателю нечем заплатить
		end
		-- С точки зрения получателя: он получает giveKind/giveAmount и
		-- платит wantKind/wantAmount.
		return exchangeValue(giveKind, giveAmount, wantKind, wantAmount) >= threshold
	end
	return false
end

local OFFER_TITLES: { [string]: string } = {
	alliance = "Союз",
	pact = "Мирный договор",
	trade = "Торговый договор",
	exchange = "Обмен ресурсами",
}

function DiplomacyService.offerTitle(offerType: string): string
	return OFFER_TITLES[offerType] or offerType
end

function DiplomacyService.offerText(state: GameState, offer: DiploOffer): string
	local from = state.countries[offer.fromId]
	local fromName = if from then from.name else "?"
	if offer.offerType == "exchange" then
		return string.format(
			"%s предлагает обмен: отдаёт %d (%s), просит %d (%s).",
			fromName,
			offer.giveAmount,
			offer.giveKind,
			offer.wantAmount,
			offer.wantKind
		)
	elseif offer.offerType == "alliance" then
		return string.format("%s предлагает военный союз: сообща против врагов, без войны между собой.", fromName)
	elseif offer.offerType == "pact" then
		return string.format(
			"%s предлагает мир на %d ходов: взаимное ненападение.",
			fromName,
			Config.Diplomacy.PactDurationTurns
		)
	end
	return string.format("%s предлагает торговый договор: доход обеим сторонам каждый ход.", fromName)
end

-- Применить принятое предложение. Возвращает строку для отчёта.
local function applyAccepted(
	state: GameState,
	fromCountry: CountryState,
	toCountry: CountryState,
	offerType: string,
	giveKind: string,
	giveAmount: number,
	wantKind: string,
	wantAmount: number
): string
	local rel = DiplomacyService.getRelation(state, fromCountry.id, toCountry.id)
	if offerType == "alliance" then
		rel.alliance = true
		DiplomacyService.adjustOpinion(state, fromCountry.id, toCountry.id, Config.Diplomacy.AllianceOpinionBonus)
		return string.format("%s и %s заключили союз.", fromCountry.name, toCountry.name)
	elseif offerType == "pact" then
		rel.nonAggressionUntil = state.turn + Config.Diplomacy.PactDurationTurns
		return string.format(
			"%s и %s заключили мир до хода %d.",
			fromCountry.name,
			toCountry.name,
			rel.nonAggressionUntil
		)
	elseif offerType == "trade" then
		rel.tradePact = true
		DiplomacyService.adjustOpinion(state, fromCountry.id, toCountry.id, Config.Diplomacy.TradeOpinionBonus)
		return string.format("%s и %s заключили торговый договор.", fromCountry.name, toCountry.name)
	elseif offerType == "exchange" then
		if resourceOf(fromCountry, giveKind) < giveAmount or resourceOf(toCountry, wantKind) < wantAmount then
			return string.format("Обмен между %s и %s сорвался: не хватило ресурсов.", fromCountry.name, toCountry.name)
		end
		addResource(fromCountry, giveKind, -giveAmount)
		addResource(toCountry, giveKind, giveAmount)
		addResource(toCountry, wantKind, -wantAmount)
		addResource(fromCountry, wantKind, wantAmount)
		DiplomacyService.adjustOpinion(state, fromCountry.id, toCountry.id, 2)
		return string.format(
			"%s и %s совершили обмен: %d (%s) <-> %d (%s).",
			fromCountry.name,
			toCountry.name,
			giveAmount,
			giveKind,
			wantAmount,
			wantKind
		)
	end
	return ""
end

-- Ответ получателя на висящее предложение. Возвращает строку отчёта или nil.
function DiplomacyService.answerPending(state: GameState, toCountryId: number, accept: boolean): string?
	local toCountry = state.countries[toCountryId]
	if toCountry == nil or toCountry.pendingDiploType == "" then
		return nil
	end
	local fromCountry = state.countries[toCountry.pendingDiploFrom]
	local offerType = toCountry.pendingDiploType
	local giveKind = toCountry.pendingDiploGiveKind
	local giveAmount = toCountry.pendingDiploGiveAmount
	local wantKind = toCountry.pendingDiploWantKind
	local wantAmount = toCountry.pendingDiploWantAmount
	DiplomacyService.clearPending(toCountry)
	if fromCountry == nil or not fromCountry.alive or not toCountry.alive then
		return "Дипломатическое предложение сгорело: одна из сторон выбыла."
	end
	if accept then
		return applyAccepted(state, fromCountry, toCountry, offerType, giveKind, giveAmount, wantKind, wantAmount)
	end
	if offerType == "alliance" or offerType == "trade" then
		DiplomacyService.adjustOpinion(state, fromCountry.id, toCountry.id, -Config.Diplomacy.RejectOpinionPenalty)
	end
	return string.format("%s отклонил(а) предложение «%s» от %s.", toCountry.name, DiplomacyService.offerTitle(offerType), fromCountry.name)
end

-- Вручить предложение. Если получатель — бот, он отвечает сразу.
-- Возвращает (ok, reason, replyLine?) — replyLine уже применён при мгновенном ответе.
function DiplomacyService.makeOffer(
	state: GameState,
	fromId: number,
	toId: number,
	offerType: string,
	giveKind: string,
	giveAmount: number,
	wantKind: string,
	wantAmount: number,
	robotAutoAnswer: boolean
): (boolean, string, string?)
	local fromCountry = state.countries[fromId]
	local toCountry = state.countries[toId]
	if fromCountry == nil or toCountry == nil then
		return false, "Такой страны нет.", nil
	end
	if fromId == toId then
		return false, "Нельзя вести дипломатию с самим собой.", nil
	end
	if not fromCountry.alive or not toCountry.alive then
		return false, "Страна выбыла из игры.", nil
	end
	if not OFFER_TYPES[offerType] then
		return false, "Неверный вид предложения.", nil
	end
	local rel = DiplomacyService.getRelation(state, fromId, toId)
	if state.turn < rel.cooldownUntil then
		return false, "Недавно договор был разорван. Пауза дипломатии до хода " .. tostring(rel.cooldownUntil) .. ".", nil
	end
	if offerType == "alliance" and rel.alliance then
		return false, "Вы уже союзники.", nil
	end
	if offerType == "trade" and rel.tradePact then
		return false, "Торговый договор уже действует.", nil
	end
	if offerType == "pact" and DiplomacyService.hasNonAggression(state, fromId, toId) then
		return false, "Мирный договор уже действует.", nil
	end
	if offerType == "exchange" then
		if not RESOURCE_KINDS[giveKind] or not RESOURCE_KINDS[wantKind] then
			return false, "В обмене участвуют только деньги, еда, металл или нефть.", nil
		end
		if giveAmount <= 0 or wantAmount <= 0 or giveAmount ~= math.floor(giveAmount) or wantAmount ~= math.floor(wantAmount) then
			return false, "Суммы обмена должны быть положительными целыми.", nil
		end
		if resourceOf(fromCountry, giveKind) < giveAmount then
			return false, "У вас недостаточно ресурса для обмена.", nil
		end
	end
	if toCountry.pendingDiploType ~= "" then
		return false, "У получателя уже висит дипломатическое предложение.", nil
	end
	toCountry.pendingDiploFrom = fromId
	toCountry.pendingDiploType = offerType
	toCountry.pendingDiploGiveKind = if offerType == "exchange" then giveKind else ""
	toCountry.pendingDiploGiveAmount = if offerType == "exchange" then giveAmount else 0
	toCountry.pendingDiploWantKind = if offerType == "exchange" then wantKind else ""
	toCountry.pendingDiploWantAmount = if offerType == "exchange" then wantAmount else 0
	toCountry.pendingDiploExpiresTurn = state.turn + Config.Diplomacy.OfferExpireTurns
	if robotAutoAnswer and toCountry.botControlled then
		local accept = DiplomacyService.botDecide(
			state, toCountry, fromCountry, offerType, giveKind, giveAmount, wantKind, wantAmount)
		local line = DiplomacyService.answerPending(state, toId, accept)
		return true, "", line
	end
	return true, "", nil
end

-- Разрыв договора одного вида: opinion падает, включается пауза.
function DiplomacyService.breakTreaty(state: GameState, countryId: number, targetId: number, treatyType: string): (boolean, string)
	local country = state.countries[countryId]
	local target = state.countries[targetId]
	if country == nil or target == nil then
		return false, "Такой страны нет."
	end
	local rel = DiplomacyService.getRelation(state, countryId, targetId)
	local penalty = 0
	local what = ""
	if treatyType == "alliance" and rel.alliance then
		rel.alliance = false
		penalty = Config.Diplomacy.BreakOpinionPenalty
		what = "союз"
	elseif treatyType == "trade" and rel.tradePact then
		rel.tradePact = false
		penalty = Config.Diplomacy.BreakOpinionPenalty
		what = "торговый договор"
	elseif treatyType == "pact" and rel.nonAggressionUntil >= state.turn and rel.nonAggressionUntil > 0 then
		rel.nonAggressionUntil = 0
		penalty = Config.Diplomacy.BreakPactOpinionPenalty
		what = "мирный договор"
	else
		return false, "Такого договора нет."
	end
	rel.cooldownUntil = state.turn + Config.Diplomacy.BreakCooldownTurns
	rel.opinion = math.clamp(rel.opinion - penalty, -100, 100)
	return true, string.format("%s разорвал(а): %s с %s. Отношения: %d.", country.name, what, target.name, rel.opinion)
end

-- Шаг разрешения хода: истечение предложений, конец мира, доход торговли.
function DiplomacyService.applyTurnEffects(state: GameState): { string }
	local lines: { string } = {}
	-- Сгоревшие висящие предложения.
	local countryIds: { number } = {}
	for id in pairs(state.countries) do
		table.insert(countryIds, id)
	end
	table.sort(countryIds)
	for _, id in ipairs(countryIds) do
		local country = state.countries[id]
		if country.pendingDiploType ~= "" and state.turn > country.pendingDiploExpiresTurn then
			local from = state.countries[country.pendingDiploFrom]
			table.insert(lines, string.format(
				"Предложение «%s» от %s过期ло без ответа.",
				DiplomacyService.offerTitle(country.pendingDiploType),
				if from then from.name else "?"
			))
			DiplomacyService.clearPending(country)
		end
	end
	-- Торговля и истечение мира по парам.
	local keys: { string } = {}
	for key in pairs(state.relations) do
		table.insert(keys, key)
	end
	table.sort(keys)
	for _, key in ipairs(keys) do
		local rel = state.relations[key]
		local aText, bText = string.match(key, "^(%d+)-(%d+)$")
		local aId = tonumber(aText) or 0
		local bId = tonumber(bText) or 0
		local ca = state.countries[aId]
		local cb = state.countries[bId]
		if ca and cb and ca.alive and cb.alive then
			if rel.nonAggressionUntil > 0 and state.turn > rel.nonAggressionUntil then
				rel.nonAggressionUntil = 0
				table.insert(lines, string.format("Мир между %s и %s истёк.", ca.name, cb.name))
			end
			if rel.tradePact then
				local regionsA = #GameStateModule.regionsOfCountry(state, aId)
				local regionsB = #GameStateModule.regionsOfCountry(state, bId)
				local incomeA = regionsB * Config.Diplomacy.TradeMoneyPerPartnerRegion
				local incomeB = regionsA * Config.Diplomacy.TradeMoneyPerPartnerRegion
				ca.resources.money += incomeA
				cb.resources.money += incomeB
				ca.happiness = math.clamp(ca.happiness + Config.Diplomacy.TradeHappinessPerTurn, 0, 100)
				cb.happiness = math.clamp(cb.happiness + Config.Diplomacy.TradeHappinessPerTurn, 0, 100)
				table.insert(lines, string.format(
					"Торговля: %s получил(а) %d монет, %s — %d монет.",
					ca.name, incomeA, cb.name, incomeB
				))
			end
		end
	end
	return lines
end

local function strongestOther(state: GameState, selfId: number): CountryState?
	local best: CountryState? = nil
	local bestScore = -1
	for id, country in pairs(state.countries) do
		if country.alive and id ~= selfId then
			local score = #GameStateModule.regionsOfCountry(state, id)
			if score > bestScore then
				bestScore = score
				best = country
			end
		end
	end
	return best
end

-- Дипломатические ходы ботов на ход: срочный обмен при нехватке,
-- торговля с сильнейшим, союз при угрозе. Не больше одного за ход на страну.
function DiplomacyService.planBots(state: GameState): { string }
	local lines: { string } = {}
	local ids: { number } = {}
	for id, country in pairs(state.countries) do
		if country.alive and country.botControlled then
			table.insert(ids, id)
		end
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local country = state.countries[id]
		-- Висящее предложение человеку-боту? Бот-получатель отвечает сразу.
		if country.pendingDiploType ~= "" and state.countries[country.pendingDiploFrom] ~= nil then
			local fromCountry = state.countries[country.pendingDiploFrom]
			local line = DiplomacyService.answerPending(state, id, DiplomacyService.botDecide(
				state,
				country,
				fromCountry,
				country.pendingDiploType,
				country.pendingDiploGiveKind,
				country.pendingDiploGiveAmount,
				country.pendingDiploWantKind,
				country.pendingDiploWantAmount
			))
			if line then
				table.insert(lines, line)
			end
			continue
		end
		if GameStateModule.rand(state) > Config.Diplomacy.BotOfferChance then
			continue
		end
		local partner = strongestOther(state, id)
		if partner == nil then
			continue
		end
		local rel = DiplomacyService.getRelation(state, id, partner.id)
		-- 1) Срочный обмен: голод/пустые запасы, есть деньги — купить еду.
		if (country.starving or country.resources.food < 40) and country.resources.money >= 80
			and country.resources.food < 120 then
			local ok, _reason, reply = DiplomacyService.makeOffer(
				state, id, partner.id, "exchange", "money", 60, "food", 50, true)
			if ok then
				table.insert(lines, string.format("%s предлагает %s обмен: 60 денег за 50 еды.", country.name, partner.name))
				if reply then
					table.insert(lines, reply)
				end
				continue
			end
		end
		-- 2) Торговый договор с сильнейшим при нейтральных отношениях.
		if not rel.tradePact and rel.opinion >= -10 and state.turn >= rel.cooldownUntil then
			local ok, _reason, reply = DiplomacyService.makeOffer(
				state, id, partner.id, "trade", "", 0, "", 0, true)
			if ok then
				table.insert(lines, string.format("%s предлагает %s торговый договор.", country.name, partner.name))
				if reply then
					table.insert(lines, reply)
				end
				continue
			end
		end
		-- 3) Союз, если партнёр явно сильнее и отношения не враждебны.
		if not rel.alliance and rel.opinion >= 0 and country.personality ~= 2 then
			local mine = #GameStateModule.regionsOfCountry(state, id)
			local theirs = #GameStateModule.regionsOfCountry(state, partner.id)
			if theirs >= mine * 2 and mine > 0 then
				local ok, _reason, reply = DiplomacyService.makeOffer(
					state, id, partner.id, "alliance", "", 0, "", 0, true)
				if ok then
					table.insert(lines, string.format("%s предлагает %s военный союз.", country.name, partner.name))
					if reply then
						table.insert(lines, reply)
					end
				end
			end
		end
	end
	return lines
end

return DiplomacyService
