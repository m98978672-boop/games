--!strict
-- Экономика за ход (раздел 8): производство регионов, расход на население
-- и армию, последствия нехватки, рост населения, налоги и довольство,
-- восстания. Чистая логика над GameState; мировая карта нужна только
-- для снабжения (раздел 12). Постройки и виды войск расширяются на
-- этапах 3–4 через те же поля состояния.

local Config = require("../Shared/Config")
local GameStateModule = require("./GameState")
local SupplyService = require("./SupplyService")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState
type Resources = Types.Resources

local EconomyService = {}

local function zeroResources(): Resources
	return { money = 0, food = 0, metal = 0, oil = 0 }
end

local function orderCoefficient(state: GameState, regionId: number): number
	local region = state.regions[regionId]
	if region.revolt then
		return 0
	end
	if region.justCapturedTurn > 0 and state.turn == region.justCapturedTurn + 1 then
		return Config.Economy.JustCapturedOrderCoef
	end
	return 1
end

local function infantrySquadsInRegion(state: GameState, countryId: number, regionId: number): number
	local total = 0
	for _, army in pairs(state.armies) do
		if army.countryId == countryId and army.regionId == regionId and army.kind == "infantry" then
			total += army.count
		end
	end
	return total
end

local function armyUpkeepFor(kind: string): Resources
	local table = Config.ArmyUpkeep[kind]
	if table then
		return { money = table.money, food = table.food, metal = 0, oil = table.oil }
	end
	local infantry = Config.ArmyUpkeep.infantry
	return { money = infantry.money, food = infantry.food, metal = 0, oil = infantry.oil }
end

-- Один ход экономики одной страны. Возвращает строки отчёта для журнала.
local function calculateCountryTurn(
	state: GameState,
	country: CountryState,
	neighbors: { { number } }
): { string }
	local lines: { string } = {}
	local supply = SupplyService.computeForCountry(state, country.id, neighbors)
	local taxInfo = Config.Economy.TaxLevels[country.tax] or Config.Economy.TaxLevels.medium
	local econ = Config.Economy

	local income = zeroResources()
	local regionIds = GameStateModule.regionsOfCountry(state, country.id)
	local totalPopulation = 0
	local hospitalLevels = 0
	for _, regionId in ipairs(regionIds) do
		local region = state.regions[regionId]
		totalPopulation += region.population
		hospitalLevels += region.buildings.hospital
		local coef = (supply[regionId] or Config.Supply.CutOffCoef) * orderCoefficient(state, regionId)
		local b = region.buildings
		income.food += region.foodStat * econ.FoodPerRegionPoint * (1 + econ.FarmFoodBonusPerLevel * b.farm) * coef
		income.metal += region.metalStat
			* econ.MetalPerRegionPoint
			* (1 + econ.MineMetalBonusPerLevel * b.mine)
			* coef
		income.oil += region.oilStat * econ.OilPerRegionPoint * (1 + econ.RigOilBonusPerLevel * b.rig) * coef
		local money = region.population
			/ 1000
			* econ.MoneyPerThousandPopulation
			* taxInfo.rate
			* (1 + econ.FactoryMoneyBonusPerLevel * b.factory)
			* (1 + econ.SchoolMoneyBonusPerLevel * b.school)
			* coef
		income.money += money
	end
	-- Целые ресурсы страны за ход (округление вниз по итогам, не по регионам).
	income.money = math.floor(income.money)
	income.food = math.floor(income.food)
	income.metal = math.floor(income.metal)
	income.oil = math.floor(income.oil)

	-- Расход: население ест, армия требует содержания.
	local expenses = zeroResources()
	expenses.food += math.ceil(totalPopulation / 10000) * econ.FoodPerTenThousandPopulation
	for armyId, army in pairs(state.armies) do
		if army.countryId == country.id then
			local upkeep = armyUpkeepFor(army.kind)
			expenses.money += upkeep.money * army.count
			expenses.food += upkeep.food * army.count
			expenses.oil += upkeep.oil * army.count
			local _ = armyId
		end
	end

	local res = country.resources
	-- Нехватка определяется после прихода производства, запасы в минус не уходят (8.3).
	country.starving = res.food + income.food < expenses.food
	country.noOil = res.oil + income.oil < expenses.oil
	country.noMoney = res.money + income.money < expenses.money
	res.money = math.max(0, res.money + income.money - expenses.money)
	res.food = math.max(0, res.food + income.food - expenses.food)
	res.metal = math.max(0, res.metal + income.metal - expenses.metal)
	res.oil = math.max(0, res.oil + income.oil - expenses.oil)
	country.lastIncome = income
	country.lastExpenses = expenses

	-- Довольство: налоги и больницы (8.5, раздел 9).
	country.happiness += taxInfo.happinessPerTurn + hospitalLevels
	if country.starving then
		country.happiness += econ.HungerHappinessPerTurn
	end
	country.happiness = math.clamp(country.happiness, 0, 100)

	-- Усталость от войны спадает в мирные ходы (раздел 13); бои прибавляют её.
	country.warFatigue = math.max(0, country.warFatigue - Config.Combat.WarFatigueDecay)

	-- Голод: население убывает на 1% в своих регионах (8.3).
	if country.starving then
		for _, regionId in ipairs(regionIds) do
			local region = state.regions[regionId]
			region.population = math.max(0, math.floor(region.population * (1 - econ.HungerPopulationLossPerTurn)))
		end
		table.insert(lines, string.format("%s: голод! Довольство упало, население убывает.", country.name))
	end

	-- Нет денег: дезертирство 5% армии (8.3); стройки встанут (этап 3).
	if country.noMoney then
		local deserters = 0
		local toRemove: { number } = {}
		for armyId, army in pairs(state.armies) do
			if army.countryId == country.id then
				local lost = math.floor(army.count * econ.MoneyShortageDesertionRate)
				if army.count >= 10 and lost < 1 then
					lost = 1
				end
				if lost > 0 then
					army.count -= lost
					deserters += lost
				end
				if army.count <= 0 then
					table.insert(toRemove, armyId)
				end
			end
		end
		for _, armyId in ipairs(toRemove) do
			state.armies[armyId] = nil
		end
		if deserters > 0 then
			table.insert(lines, string.format("%s: казна пуста, армию покинули %d отряд(ов).", country.name, deserters))
		end
	end

	-- Рост населения: сытость и довольство выше 40 (8.4); в восстании — нет роста.
	if not country.starving and country.happiness > 40 then
		for _, regionId in ipairs(regionIds) do
			local region = state.regions[regionId]
			if not region.revolt then
				local rate = econ.PopulationGrowthPerTurn
					+ econ.HospitalGrowthBonusPerLevel * region.buildings.hospital
				region.population = math.floor(region.population * (1 + rate))
			end
		end
	end

	-- Восстания (8.5): шанс по довольствию страны; подавляются гарнизоном
	-- из 10 пехоты (1 отряд) за 2 хода.
	local chance = 0
	if country.happiness < 15 then
		chance = econ.RevoltChanceBelow15
	elseif country.happiness < 30 then
		chance = econ.RevoltChanceBelow30
	end
	for _, regionId in ipairs(regionIds) do
		local region = state.regions[regionId]
		if region.revolt then
			if infantrySquadsInRegion(state, country.id, regionId) >= econ.RevoltInfantrySquads then
				region.revoltSuppressTurns += 1
				if region.revoltSuppressTurns >= econ.RevoltSuppressTurns then
					region.revolt = false
					region.revoltSuppressTurns = 0
					table.insert(lines, string.format("%s: восстание в регионе подавлено гарнизоном.", country.name))
				end
			else
				region.revoltSuppressTurns = 0
			end
		elseif chance > 0 and GameStateModule.rand(state) < chance then
			region.revolt = true
			region.revoltSuppressTurns = 0
			table.insert(lines, string.format("%s: восстание в регионе (довольство %d)!", country.name, country.happiness))
		end
	end

	table.insert(
		lines,
		string.format(
			"%s: деньги +%d (доход %d, расход %d), еда +%d, металл +%d, нефть +%d, довольство %d",
			country.name,
			income.money - expenses.money,
			income.money,
			expenses.money,
			income.food - expenses.food,
			income.metal,
			income.oil,
			country.happiness
		)
	)
	return lines
end

-- Полный ход экономики всех живых стран (шаг 3 раздела 11).
function EconomyService.resolveTurn(state: GameState, neighbors: { { number } }): { string }
	local allLines: { string } = {}
	local ids: { number } = {}
	for id, country in pairs(state.countries) do
		if country.alive then
			table.insert(ids, id)
			local _ = country
		end
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		local country = state.countries[id]
		if country then
			for _, line in ipairs(calculateCountryTurn(state, country, neighbors)) do
				table.insert(allLines, line)
			end
		end
	end
	return allLines
end

return EconomyService
