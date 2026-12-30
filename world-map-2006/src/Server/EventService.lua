--!strict
-- Случайные события (раздел 18, этап 8): в разрешении хода с шансом
-- Config.Events в одной-двух случайных живых странах происходит событие
-- из таблицы ниже. Эффекты — те же виды, что у предложений этапа 6
-- (ProposalService.applyEffect), суммы без масштаба цены. Строки событий
-- попадают в «Итог хода» — причины читаемы (раздел 20).

local Config = require("../Shared/Config")
local ProposalService = require("./ProposalService")
local GameStateModule = require("./GameState")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState

local EventService = {}

export type EventDef = {
	id: string,
	title: string,
	text: string,
	kind: string,
	amount: number,
	kind2: string?,
	amount2: number?,
}

local EVENTS: { EventDef } = {
	{ id = "E01", title = "Неурожай", text = "Засуха погубила часть урожая.", kind = "food", amount = -80 },
	{ id = "E02", title = "Щедрая земля", text = "Хороший год: урожай выше обычного.", kind = "food", amount = 100 },
	{ id = "E03", title = "Эпидемия", text = "Грипп косит население и портит настроение.", kind = "population", amount = -8, kind2 = "happiness", amount2 = -5 },
	{ id = "E04", title = "Новая жила", text = "Шахтёры нашли богатую жилу.", kind = "metal", amount = 90 },
	{ id = "E05", title = "Взрыв на шахте", text = "Авария остановила добычу.", kind = "metal", amount = -60, kind2 = "happiness", amount2 = -4 },
	{ id = "E06", title = "Газовый фонтан", text = "Новая скважина бьёт ключом.", kind = "oil", amount = 80 },
	{ id = "E07", title = "Пожар на вышке", text = "Нефтяная вышка сгорела.", kind = "oil", amount = -70 },
	{ id = "E08", title = "Парад войск", text = "Парад поднял дух армии и народа.", kind = "happiness", amount = 6, kind2 = "warFatigue", amount2 = -4 },
	{ id = "E09", title = "Беспорядки", text = "Волнения в одном из регионов.", kind = "revolt", amount = 1, kind2 = "happiness", amount2 = -6 },
	{ id = "E10", title = "Землетрясение", text = "Подземные толчки повредили постройки.", kind = "damage", amount = 1 },
	{ id = "E11", title = "Беженцы", text = "Беженцы с чужих земель просят помощи: людей прибыло, еда тает.", kind = "population", amount = 6, kind2 = "food", amount2 = -40 },
	{ id = "E12", title = "Инвесторы", text = "Зарубежные инвесторы вложились в экономику.", kind = "money", amount = 150, kind2 = "opinion", amount2 = 4 },
	{ id = "E13", title = "Кризис", text = "Мировые цены просели — казна пустеет.", kind = "money", amount = -120, kind2 = "happiness", amount2 = -3 },
	{ id = "E14", title = "Демографический бум", text = "Рождаемость выросла.", kind = "population", amount = 10, kind2 = "happiness", amount2 = 3 },
	{ id = "E15", title = "Дезертирство", text = "Часть солдат покинула части.", kind = "troops", amount = -3 },
	{ id = "E16", title = "Героизм гарнизона", text = "Гарнизон награждён за верность: добровольцы пополнили войска.", kind = "troops", amount = 3, kind2 = "happiness", amount2 = 3 },
	{ id = "E17", title = "Плодородный год", text = "Земля одного региона дала невиданный урожай.", kind = "statFood", amount = 1 },
	{ id = "E18", title = "Истощение рудника", text = "Рудник в одном регионе истощился.", kind = "statMetal", amount = -1 },
}

EventService.List = EVENTS

local function aliveCountries(state: GameState): { CountryState }
	local result: { CountryState } = {}
	for _, country in pairs(state.countries) do
		if country.alive then
			table.insert(result, country)
		end
	end
	table.sort(result, function(a: CountryState, b: CountryState)
		return a.id < b.id
	end)
	return result
end

local function fireOne(state: GameState, candidates: { CountryState }): string?
	if #candidates == 0 then
		return nil
	end
	local country = candidates[math.floor(GameStateModule.rand(state) * #candidates) + 1]
	local def = EVENTS[math.floor(GameStateModule.rand(state) * #EVENTS) + 1]
	local desc = ProposalService.applyEffect(state, country, def.kind, def.amount, 1)
	local kind2 = def.kind2 or ""
	if kind2 ~= "" then
		desc ..= "; " .. ProposalService.applyEffect(state, country, kind2, def.amount2 or 0, 1)
	end
	return string.format("Событие — %s (%s): %s [%s]", country.name, def.title, desc, def.text)
end

-- Шаг событий в разрешении хода.
function EventService.applyTurnEvents(state: GameState): { string }
	local lines: { string } = {}
	local candidates = aliveCountries(state)
	if #candidates == 0 then
		return lines
	end
	if GameStateModule.rand(state) < Config.Events.ChancePerTurn then
		local line = fireOne(state, candidates)
		if line then
			table.insert(lines, line)
		end
		if GameStateModule.rand(state) < Config.Events.SecondChance then
			local line2 = fireOne(state, candidates)
			if line2 then
				table.insert(lines, line2)
			end
		end
	end
	return lines
end

return EventService
