--!strict
-- World Fronts: 2006 — ServerModules/ProposalService.lua
-- Предложения государства: генерация, выбор (серверная проверка), последствия.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local EconomyService = require(script.Parent.EconomyService)
local EventService = require(script.Parent.EventService)

local ProposalService = {}

local TEMPLATES: { any } = {
	{
		category = "Infrastructure",
		title = "Нам нужны дороги",
		description = "Советники предлагают построить дороги для логистики.",
		choices = {
			{ text = "Построить дороги", cost = { Gold = 100, Materials = 40 }, effects = { morale = 5 }, consequences = "Скорость армии вырастет." },
			{ text = "Отказаться", cost = nil, effects = { morale = -2 }, consequences = "Логистика останется прежней." },
		},
		urgency = 2,
	},
	{
		category = "Economy",
		title = "Не хватает топлива",
		description = "Запасы топлива на исходе.",
		choices = {
			{ text = "Построить refinery", cost = { Gold = 180, Materials = 80 }, effects = { fuel = 50 }, consequences = "Oil начнёт превращаться в Fuel." },
			{ text = "Купить fuel у союзника", cost = { Gold = 120 }, effects = { fuel = 80 }, consequences = "Зависимость от союзника." },
			{ text = "Снизить набор армии", cost = nil, effects = { fuel = 20, morale = -5 }, consequences = "Мораль снизится." },
		},
		urgency = 3,
	},
	{
		category = "Military",
		title = "Территория удерживается врагом",
		description = "Вражеские силы удерживают территорию.",
		choices = {
			{ text = "Отправить армию", cost = { Gold = 80 }, effects = { army = 1 }, consequences = "Начнётся наступление." },
			{ text = "Провести переговоры", cost = nil, effects = { reputation = 5 }, consequences = "Репутация вырастет." },
		},
		urgency = 4,
	},
	{
		category = "Economy",
		title = "Порт перегружен",
		description = "Торговый порт не справляется с потоком.",
		choices = {
			{ text = "Расширить порт", cost = { Gold = 200, Materials = 90 }, effects = { gold = 60 }, consequences = "Торговый доход вырастет." },
			{ text = "Сократить торговые расходы", cost = nil, effects = { gold = 20 }, consequences = "Доход вырастет незначительно." },
		},
		urgency = 2,
	},
	{
		category = "Alliance",
		title = "Союзник просит помощь",
		description = "Союзное государство просит поддержки.",
		choices = {
			{ text = "Отправить войска", cost = { Gold = 100, Food = 50 }, effects = { reputation = 15 }, consequences = "Отношения укрепятся." },
			{ text = "Отправить ресурсы", cost = { Gold = 80 }, effects = { reputation = 10 }, consequences = "Отношения укрепятся." },
			{ text = "Отказать", cost = nil, effects = { reputation = -10 }, consequences = "Отношения ухудшатся." },
		},
		urgency = 3,
	},
	{
		category = "Economy",
		title = "Продовольствие заканчивается",
		description = "Запасы Food критически низки.",
		choices = {
			{ text = "Усилить фермы", cost = { Gold = 80, Materials = 30 }, effects = { food = 60 }, consequences = "Food вырастет." },
			{ text = "Временно снизить набор", cost = nil, effects = { food = 30, morale = -5 }, consequences = "Набор замедлится." },
		},
		urgency = 4,
	},
	{
		category = "Diplomacy",
		title = "Мы можем заключить союз",
		description = "Соседнее государство предлагает союз.",
		choices = {
			{ text = "Поддержать инициативу", cost = nil, effects = { reputation = 10 }, consequences = "Союз будет предложен." },
			{ text = "Сохранить независимость", cost = nil, effects = { reputation = -5 }, consequences = "Отношения останутся нейтральными." },
		},
		urgency = 2,
	},
	{
		category = "Military",
		title = "Учения армии",
		description = "Командиры предлагают провести учения.",
		choices = {
			{ text = "Провести учения", cost = { Gold = 60, Food = 30 }, effects = { morale = 10, army = 1 }, consequences = "Мораль и опыт вырастут." },
			{ text = "Пропустить", cost = nil, effects = {}, consequences = "Без изменений." },
		},
		urgency = 1,
	},
}

function ProposalService.generate(nation: any): any
	-- Выбор шаблона по состоянию государства
	local idx = math.random(1, #TEMPLATES)
	local tpl = TEMPLATES[idx]
	local proposal: any = {
		id = Utilities.newId("prop"),
		category = tpl.category,
		title = tpl.title,
		description = tpl.description,
		deadline = os.time() + Config.PROPOSAL_TTL,
		choices = Utilities.deepCopy(tpl.choices),
		resolved = false,
		sourceState = "tick_" .. tostring(os.time()),
		aiRecommendation = nil,
		urgency = tpl.urgency,
	}
	table.insert(nation.proposals, proposal)
	EventService.push("proposal", nation.name .. ": " .. tpl.title, nation.id)
	return proposal
end

-- Выбор варианта. Проверка: не повторный, стоимость, состояние.
function ProposalService.resolve(nation: any, proposalId: string, choiceIndex: number): (boolean, string)
	local proposal: any = nil
	for _, p in ipairs(nation.proposals) do
		if p.id == proposalId then proposal = p break end
	end
	if proposal == nil then return false, "Proposal not found" end
	if proposal.resolved then return false, "Already resolved" end
	if nation.resolvedProposals[proposalId] ~= nil then return false, "Already resolved" end
	if os.time() > proposal.deadline then return false, "Expired" end
	local choice = proposal.choices[choiceIndex]
	if choice == nil then return false, "Invalid choice" end
	if choice.cost ~= nil and not EconomyService.canAfford(nation, choice.cost) then
		return false, "Not enough resources"
	end
	if choice.cost ~= nil then
		EconomyService.pay(nation, choice.cost)
	end
	-- Эффекты
	local fx = choice.effects or {}
	if fx.gold ~= nil then nation.resources.Gold = math.max(0, (nation.resources.Gold or 0) + fx.gold) end
	if fx.food ~= nil then nation.resources.Food = math.max(0, (nation.resources.Food or 0) + fx.food) end
	if fx.fuel ~= nil then nation.resources.Fuel = math.max(0, (nation.resources.Fuel or 0) + fx.fuel) end
	if fx.reputation ~= nil then
		nation.reputation = math.max(-100, math.min(100, nation.reputation + fx.reputation))
	end
	if fx.morale ~= nil then
		for _, a in ipairs(nation.armies) do
			a.morale = math.max(0, math.min(100, a.morale + fx.morale))
		end
	end
	proposal.resolved = true
	nation.resolvedProposals[proposalId] = choiceIndex
	EventService.push("proposal", nation.name .. " resolved: " .. proposal.title .. " -> " .. choice.text, nation.id)
	return true, "OK"
end

function ProposalService.tick(nation: any)
	-- Удаление истёкших
	for i = #nation.proposals, 1, -1 do
		local p = nation.proposals[i]
		if not p.resolved and os.time() > p.deadline then
			table.remove(nation.proposals, i)
		end
	end
end

function ProposalService.pending(nation: any): { any }
	local out: { any } = {}
	for _, p in ipairs(nation.proposals) do
		if not p.resolved then table.insert(out, p) end
	end
	return out
end

return ProposalService
