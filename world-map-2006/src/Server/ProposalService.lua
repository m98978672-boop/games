--!strict
-- Предложения (раздел 15) и судья (раздел 16).
-- Каждые 3 хода каждой живой стране вручается предложение из ProposalData
-- (без повторов 15 ходов для одной страны). Игрок отвечает Да/Нет/Отложить
-- (отложить можно один раз, предложение вернётся через 3 хода), молчание
-- 2 хода — отказ. Боты отвечают сразу по своей оценке судьи.
-- «Да» в разрешении хода бросает судья: балл страны (-100..100) сдвигает
-- базовый шанс класса риска, итоги ограничены 15%..97% (раздел 16).
-- Суммы ресурсов масштабируются коэффициентом (1 + регионы/20) (раздел 15).

local Config = require("../Shared/Config")
local MapData = require("../Shared/MapData")
local ProposalData = require("../Shared/ProposalData")
local BuildingData = require("../Shared/BuildingData")
local ArmyService = require("./ArmyService")
local BuildingService = require("./BuildingService")
local DiplomacyService = require("./DiplomacyService")
local GameStateModule = require("./GameState")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState
type ProposalDef = ProposalData.ProposalDef

local ProposalService = {}

export type OfferInfo = {
	countryId: number,
	proposalId: string,
}

local KIND_NAMES: { [string]: string } = {
	money = "деньги",
	food = "еда",
	metal = "металл",
	oil = "нефть",
	happiness = "довольство",
	warFatigue = "усталость от войны",
	population = "население",
	troops = "пехота",
	building = "постройка",
	statFood = "еда региона",
	statMetal = "металл региона",
	statOil = "нефть региона",
	revolt = "восстание",
	damage = "повреждение построек",
	opinion = "мнение соседей",
}

local function regionName(regionId: number): string
	local def = MapData.Regions[regionId]
	if def then
		return def.name
	end
	return "?"
end

local function priceScale(state: GameState, country: CountryState): number
	return 1 + #GameStateModule.regionsOfCountry(state, country.id) / 20
end

-- Балл судьи для страны (раздел 16): довольство, казна, земли —
-- за; усталость от войны, голод и пустая казна — против.
function ProposalService.judgeScore(state: GameState, country: CountryState): number
	local regions = #GameStateModule.regionsOfCountry(state, country.id)
	local score = (country.happiness - 50) * 0.6
		+ math.clamp(country.resources.money / 50, -10, 15)
		+ math.clamp(regions * 1.5, 0, 15)
		- country.warFatigue * 0.4
	if country.starving then
		score -= 15
	end
	if country.noMoney then
		score -= 10
	end
	score = math.floor(score + 0.5)
	return math.clamp(score, -100, 100)
end

-- Шанс успеха в процентах: база класса + сдвиг баллом, границы 15..97 (16).
function ProposalService.successChance(state: GameState, country: CountryState, tier: number): number
	local base = Config.Proposal.TierBaseChance[tier] or 30
	local chance = base + ProposalService.judgeScore(state, country) * Config.Proposal.ScoreChanceFactor
	return math.clamp(math.floor(chance + 0.5), Config.Proposal.MinChance, Config.Proposal.MaxChance)
end

local function clearPending(country: CountryState)
	country.pendingProposal = ""
	country.pendingAnswer = ""
	country.proposalOfferedTurn = 0
	country.proposalNextTurn = 0
	country.proposalLaterUsed = false
end

local function pickOwnedRegionIndex(state: GameState, country: CountryState): (number, { number })
	local regions = GameStateModule.regionsOfCountry(state, country.id)
	if #regions == 0 then
		return 0, regions
	end
	local index = math.floor(GameStateModule.rand(state) * #regions) + 1
	return regions[index], regions
end

-- Применить эффект одного исхода. Возвращает короткое описание для отчёта.
function ProposalService.applyEffect(
	state: GameState,
	country: CountryState,
	kind: string,
	amount: number,
	scale: number
): string
	local res = country.resources
	local function signed(value: number): string
		return if value >= 0 then "+" .. tostring(value) else tostring(value)
	end
	local kindName = KIND_NAMES[kind] or kind

	if kind == "money" or kind == "food" or kind == "metal" or kind == "oil" then
		local delta = math.floor(amount * scale + 0.5)
		if kind == "money" then
			res.money = math.max(0, res.money + delta)
		elseif kind == "food" then
			res.food = math.max(0, res.food + delta)
		elseif kind == "metal" then
			res.metal = math.max(0, res.metal + delta)
		else
			res.oil = math.max(0, res.oil + delta)
		end
		return kindName .. " " .. signed(delta)
	elseif kind == "happiness" then
		country.happiness = math.clamp(country.happiness + amount, 0, 100)
		return kindName .. " " .. signed(amount)
	elseif kind == "warFatigue" then
		country.warFatigue = math.clamp(country.warFatigue + amount, 0, 100)
		return kindName .. " " .. signed(amount)
	elseif kind == "population" then
		local regionId, _regions = pickOwnedRegionIndex(state, country)
		if regionId == 0 then
			return "население без изменений"
		end
		local region = state.regions[regionId]
		local delta = math.floor(region.population * amount / 100)
		region.population = math.max(0, region.population + delta)
		return string.format("население «%s» %s", regionName(regionId), signed(delta))
	elseif kind == "troops" then
		if amount > 0 then
			local regionId, _regions = pickOwnedRegionIndex(state, country)
			if regionId == 0 then
				return "войск негде разместить"
			end
			ArmyService.grantUnits(state, country.id, regionId, "infantry", amount)
			return string.format("пехота +%d в «%s»", amount, regionName(regionId))
		end
		local remaining = -amount
		local ids: { number } = {}
		for id, army in pairs(state.armies) do
			if army.countryId == country.id then
				table.insert(ids, id)
			end
		end
		table.sort(ids)
		local lost = 0
		for _, id in ipairs(ids) do
			if remaining <= 0 then
				break
			end
			local army = state.armies[id]
			local take = math.min(remaining, army.count)
			army.count -= take
			remaining -= take
			lost += take
		end
		ArmyService.removeEmptyArmies(state)
		return "пехота " .. signed(-lost)
	elseif kind == "building" then
		if amount > 0 then
			local _regionId, regions = pickOwnedRegionIndex(state, country)
			local candidates: { number } = {}
			for _, regionId in ipairs(regions) do
				local region = state.regions[regionId]
				if not region.construction then
					for _, def in ipairs(BuildingData.List) do
						if BuildingService.levelOf(region, def.key) < Config.Buildings.MaxLevel then
							table.insert(candidates, regionId)
							break
						end
					end
				end
			end
			if #candidates == 0 then
				return "строить негде"
			end
			local regionId = candidates[math.floor(GameStateModule.rand(state) * #candidates) + 1]
			local region = state.regions[regionId]
			local keys: { string } = {}
			for _, def in ipairs(BuildingData.List) do
				if BuildingService.levelOf(region, def.key) < Config.Buildings.MaxLevel then
					table.insert(keys, def.key)
				end
			end
			local key = keys[math.floor(GameStateModule.rand(state) * #keys) + 1]
			BuildingService.setLevel(region, key, BuildingService.levelOf(region, key) + 1)
			return string.format("%s +%d в «%s»", BuildingData.name(key), amount, regionName(regionId))
		end
		local regionId, _regions = pickOwnedRegionIndex(state, country)
		if regionId == 0 then
			return "постройки целы"
		end
		local line = BuildingService.damageOnCapture(state, regionId, 0)
		if line then
			return "«" .. regionName(regionId) .. "»: " .. line
		end
		return "постройки целы"
	elseif kind == "statFood" or kind == "statMetal" or kind == "statOil" then
		local regionId, _regions = pickOwnedRegionIndex(state, country)
		if regionId == 0 then
			return kindName .. " без изменений"
		end
		local region = state.regions[regionId]
		if kind == "statFood" then
			region.foodStat = math.clamp(region.foodStat + amount, 0, 5)
		elseif kind == "statMetal" then
			region.metalStat = math.clamp(region.metalStat + amount, 0, 5)
		else
			region.oilStat = math.clamp(region.oilStat + amount, 0, 5)
		end
		return string.format("%s «%s» %s", kindName, regionName(regionId), signed(amount))
	elseif kind == "revolt" then
		local regionId, regions = pickOwnedRegionIndex(state, country)
		if regionId == 0 then
			return "восстаний нет"
		end
		local chosen = regionId
		for _, candidate in ipairs(regions) do
			if not state.regions[candidate].revolt then
				chosen = candidate
				break
			end
		end
		local region = state.regions[chosen]
		region.revolt = true
		region.revoltSuppressTurns = 0
		return "восстание в «" .. regionName(chosen) .. "»!"
	elseif kind == "opinion" then
		-- Мнение всех остальных живых стран сдвигается на amount (раздел 14).
		local affected = 0
		for otherId, other in pairs(state.countries) do
			if other.alive and otherId ~= country.id then
				DiplomacyService.adjustOpinion(state, country.id, otherId, amount)
				affected += 1
			end
		end
		if affected == 0 then
			return "мнение соседей без изменений"
		end
		return string.format("мнение соседей %s (стран: %d)", signed(amount), affected)
	elseif kind == "damage" then
		local regionId, _regions = pickOwnedRegionIndex(state, country)
		if regionId == 0 then
			return "постройки целы"
		end
		local line = BuildingService.damageOnCapture(state, regionId, 0)
		if line then
			return "«" .. regionName(regionId) .. "»: " .. line
		end
		return "постройки целы"
	end
	return kindName .. " " .. signed(amount)
end

-- Решение бота по предложению: спокойные — да, рискованные — по баллу
-- судьи и личности (раздел 17 применяет те же числа, что видит игрок).
local function botDecide(state: GameState, country: CountryState, def: ProposalDef): string
	if def.tier == 1 then
		return "yes"
	end
	local score = ProposalService.judgeScore(state, country)
	if def.tier == 2 then
		return if score >= -10 then "yes" else "no"
	end
	-- Рискованные: нужен уверенный балл; Атакующий смелее остальных.
	if score >= 25 then
		return "yes"
	end
	if country.personality == 2 and score >= 0 then
		return "yes"
	end
	return "no"
end

local function pickProposal(state: GameState, country: CountryState): ProposalDef?
	local eligible: { ProposalDef } = {}
	for _, def in ipairs(ProposalData.List) do
		local lastOfferTurn = country.proposalHistory[def.id]
		if lastOfferTurn == nil or state.turn - lastOfferTurn >= Config.Proposal.NoRepeatTurns then
			table.insert(eligible, def)
		end
	end
	if #eligible == 0 then
		return nil
	end
	return eligible[math.floor(GameStateModule.rand(state) * #eligible) + 1]
end

-- Фаза предложений в начале хода: вручение висящих (после «Отложить»)
-- и новых каждые OfferEveryTurns ходов. Возвращает вручённые игрокам
-- предложения — сервер разошлёт их клиентам (ShowProposal).
function ProposalService.offerPhase(state: GameState): { OfferInfo }
	local offers: { OfferInfo } = {}
	local ids: { number } = {}
	for id, country in pairs(state.countries) do
		if country.alive then
			table.insert(ids, id)
		end
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local country = state.countries[id]
		if country.pendingProposal ~= "" then
			if country.pendingAnswer == "" and state.turn >= country.proposalNextTurn then
				country.proposalOfferedTurn = state.turn
				table.insert(offers, { countryId = id, proposalId = country.pendingProposal })
				if country.botControlled then
					local def = ProposalData.ById[country.pendingProposal]
					if def then
						country.pendingAnswer = botDecide(state, country, def)
					end
				end
			end
		elseif state.turn % Config.Proposal.OfferEveryTurns == 0 then
			local def = pickProposal(state, country)
			if def then
				country.pendingProposal = def.id
				country.pendingAnswer = ""
				country.proposalOfferedTurn = state.turn
				country.proposalNextTurn = state.turn
				country.proposalLaterUsed = false
				country.proposalHistory[def.id] = state.turn
				table.insert(offers, { countryId = id, proposalId = def.id })
				if country.botControlled then
					country.pendingAnswer = botDecide(state, country, def)
				end
			end
		end
	end
	return offers
end

-- Шаг эффектов решений в разрешении хода (раздел 11): молчание и «отложить»,
-- отказы, судья и эффекты принятых предложений.
function ProposalService.resolveOutcomes(state: GameState): { string }
	local lines: { string } = {}
	local ids: { number } = {}
	for id in pairs(state.countries) do
		table.insert(ids, id)
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local country = state.countries[id]
		if country.pendingProposal ~= "" then
			local def = ProposalData.ById[country.pendingProposal]
			if not def then
				clearPending(country)
			elseif not country.alive then
				clearPending(country)
			elseif country.pendingAnswer == "" then
				if state.turn - country.proposalOfferedTurn >= Config.Proposal.SilenceTurns then
					table.insert(lines, string.format(
						"%s промолчала 2 хода — предложение «%s» отклонено.",
						country.name,
						def.title
					))
					clearPending(country)
				end
			elseif country.pendingAnswer == "later" then
				if not country.proposalLaterUsed then
					country.proposalLaterUsed = true
					country.proposalNextTurn = state.turn + Config.Proposal.LaterDelayTurns
					country.pendingAnswer = ""
					table.insert(lines, string.format(
						"%s отложила решение по «%s».",
						country.name,
						def.title
					))
				else
					clearPending(country)
				end
			elseif country.pendingAnswer == "no" then
				table.insert(lines, string.format(
					"%s отклонила предложение «%s».",
					country.name,
					def.title
				))
				clearPending(country)
			elseif country.pendingAnswer == "yes" then
				local chance = ProposalService.successChance(state, country, def.tier)
				local success = GameStateModule.rand(state) * 100 < chance
				local scale = priceScale(state, country)
				local effectDesc: string
				local phrase: string
				if success then
					effectDesc = ProposalService.applyEffect(state, country, def.gainKind, def.gainAmount, scale)
					-- Второй эффект удачи (этап 7): у выигрыша часто есть цена.
					local gainKind2 = def.gainKind2 or ""
					if gainKind2 ~= "" then
						effectDesc ..= "; " .. ProposalService.applyEffect(
							state, country, gainKind2, def.gainAmount2 or 0, scale)
					end
					local phrases = ProposalData.SuccessPhrases
					phrase = phrases[math.floor(GameStateModule.rand(state) * #phrases) + 1]
				else
					effectDesc = ProposalService.applyEffect(state, country, def.failKind, def.failAmount, scale)
					local failKind2 = def.failKind2 or ""
					if failKind2 ~= "" then
						effectDesc ..= "; " .. ProposalService.applyEffect(
							state, country, failKind2, def.failAmount2 or 0, scale)
					end
					local phrases = ProposalData.FailPhrases
					phrase = phrases[math.floor(GameStateModule.rand(state) * #phrases) + 1]
				end
				table.insert(lines, string.format(
					"%s — «%s»: %s (%s). %s",
					country.name,
					def.title,
					if success then "удача" else "провал",
					effectDesc,
					phrase
				))
				clearPending(country)
			else
				clearPending(country)
			end
		end
	end
	return lines
end

return ProposalService
