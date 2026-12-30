--!strict
-- Строительство (раздел 9): постройки по уровням (цена за уровень 2 — x1.6,
-- за уровень 3 — x2.5 от базовой), одна стройка на регион, деньги платятся
-- сразу, завершение — в разрешении хода. Дороги между своими соседними
-- регионами улучшают снабжение (раздел 12, стоимость ребра 0.5).
-- Повреждение построек при захвате применит боевой модуль на этапе 4.

local Config = require("../Shared/Config")
local BuildingData = require("../Shared/BuildingData")
local GameStateModule = require("./GameState")
local SupplyService = require("./SupplyService")
local Types = require("../Shared/Types")

type GameState = Types.GameState
type CountryState = Types.CountryState
type RegionState = Types.RegionState

local BuildingService = {}

function BuildingService.levelOf(region: RegionState, key: string): number
	local buildingsAny: any = region.buildings
	local level = buildingsAny[key]
	if type(level) == "number" then
		return level
	end
	return 0
end

function BuildingService.setLevel(region: RegionState, key: string, level: number)
	local buildingsAny: any = region.buildings
	buildingsAny[key] = level
end

-- Цена постройки уровня targetLevel (1..3); 0, если такой уровень недопустим.
function BuildingService.priceFor(key: string, targetLevel: number): number
	local def = BuildingData.ByKey[key]
	if not def then
		return 0
	end
	local multipliers = Config.Buildings.LevelPriceMultipliers
	if targetLevel < 1 or targetLevel > #multipliers then
		return 0
	end
	return math.floor(def.basePrice * multipliers[targetLevel])
end

-- Проверка: можно ли строить. Возвращает (можно, причина, цена).
function BuildingService.canBuild(
	state: GameState,
	country: CountryState,
	regionId: number,
	key: string
): (boolean, string, number)
	local region = state.regions[regionId]
	if not region then
		return false, "Такого региона нет.", 0
	end
	if region.owner ~= country.id then
		return false, "Строить можно только в своём регионе.", 0
	end
	local def = BuildingData.ByKey[key]
	if not def then
		return false, "Такой постройки нет.", 0
	end
	if region.construction then
		return false, "В регионе уже идёт стройка: " .. BuildingData.name(region.construction.building) .. ".", 0
	end
	local level = BuildingService.levelOf(region, key)
	if level >= Config.Buildings.MaxLevel then
		return false, BuildingData.name(key) .. " уже максимального уровня.", 0
	end
	local price = BuildingService.priceFor(key, level + 1)
	if country.resources.money < price then
		return false, "Не хватает денег: нужно " .. tostring(price) .. ".", price
	end
	return true, "", price
end

function BuildingService.startConstruction(
	state: GameState,
	countryId: number,
	regionId: number,
	key: string
): (boolean, string)
	local country = state.countries[countryId]
	if not country then
		return false, "Страны нет."
	end
	local ok, reason, price = BuildingService.canBuild(state, country, regionId, key)
	if not ok then
		return false, reason
	end
	local region = state.regions[regionId]
	local def = BuildingData.ByKey[key]
	country.resources.money -= price
	region.construction = {
		building = key,
		targetLevel = BuildingService.levelOf(region, key) + 1,
		turnsLeft = def.buildTurns,
	}
	return true, ""
end

local function isLandNeighbor(landNeighbors: { { number } }, a: number, b: number): boolean
	for _, other in ipairs(landNeighbors[a] or {}) do
		if other == b then
			return true
		end
	end
	return false
end

-- Проверка дороги: оба региона свои и соседи по суше, дороги ещё нет.
function BuildingService.canBuildRoad(
	state: GameState,
	country: CountryState,
	regionId: number,
	neighborId: number,
	landNeighbors: { { number } }
): (boolean, string)
	local region = state.regions[regionId]
	local neighbor = state.regions[neighborId]
	if not region or not neighbor then
		return false, "Такого региона нет."
	end
	if region.owner ~= country.id or neighbor.owner ~= country.id then
		return false, "Дорога строится только между своими регионами."
	end
	if not isLandNeighbor(landNeighbors, regionId, neighborId) then
		return false, "Дорога строится только между соседними по суше регионами."
	end
	local key = SupplyService.roadKey(regionId, neighborId)
	if state.roads[key] then
		return false, "Дорога уже построена."
	end
	if state.roadWorks[key] then
		return false, "Дорога уже строится."
	end
	local price = Config.Buildings.RoadPrice
	if country.resources.money < price.money or country.resources.metal < price.metal then
		return false, "Не хватает ресурсов на дорогу."
	end
	return true, ""
end

function BuildingService.startRoad(
	state: GameState,
	countryId: number,
	regionId: number,
	neighborId: number,
	landNeighbors: { { number } }
): (boolean, string)
	local country = state.countries[countryId]
	if not country then
		return false, "Страны нет."
	end
	local ok, reason = BuildingService.canBuildRoad(state, country, regionId, neighborId, landNeighbors)
	if not ok then
		return false, reason
	end
	local price = Config.Buildings.RoadPrice
	country.resources.money -= price.money
	country.resources.metal -= price.metal
	state.roadWorks[SupplyService.roadKey(regionId, neighborId)] = Config.Buildings.RoadTurns
	return true, ""
end

-- Один шаг строительства для всех регионов и дорог (разрешение хода).
function BuildingService.progressAll(state: GameState): { string }
	local lines: { string } = {}
	local regionIds: { number } = {}
	for regionId in pairs(state.regions) do
		table.insert(regionIds, regionId)
	end
	table.sort(regionIds)
	for _, regionId in ipairs(regionIds) do
		local region = state.regions[regionId]
		local construction = region.construction
		if construction then
			construction.turnsLeft -= 1
			if construction.turnsLeft <= 0 then
				BuildingService.setLevel(region, construction.building, construction.targetLevel)
				local owner = state.countries[region.owner]
				local linesOwner = if owner then owner.name else "?"
				table.insert(lines, string.format(
					"%s: построено — %s ур. %d.",
					linesOwner,
					BuildingData.name(construction.building),
					construction.targetLevel
				))
				region.construction = nil
			end
		end
	end
	local finishedRoads: { string } = {}
	for key, turnsLeft in pairs(state.roadWorks) do
		local left = turnsLeft - 1
		if left <= 0 then
			table.insert(finishedRoads, key)
		else
			state.roadWorks[key] = left
		end
	end
	table.sort(finishedRoads)
	for _, key in ipairs(finishedRoads) do
		state.roadWorks[key] = nil
		state.roads[key] = true
		table.insert(lines, "Построена дорога (" .. key .. "): снабжение по ней в два раза дешевле.")
	end
	return lines
end

-- Повреждение при захвате региона (раздел 9): с шансом 40% случайная
-- постройка теряет 1 уровень. roll можно передать снаружи (тесты, бой);
-- по умолчанию — генератор из зерна партии.
function BuildingService.damageOnCapture(state: GameState, regionId: number, roll: number?): string?
	local region = state.regions[regionId]
	if not region then
		return nil
	end
	local chanceRoll = roll
	if chanceRoll == nil then
		chanceRoll = GameStateModule.rand(state)
	end
	if (chanceRoll :: number) >= Config.Buildings.CaptureDamageChance then
		return nil
	end
	local built: { string } = {}
	for _, def in ipairs(BuildingData.List) do
		if BuildingService.levelOf(region, def.key) > 0 then
			table.insert(built, def.key)
		end
	end
	if #built == 0 then
		return nil
	end
	local pick = math.floor(GameStateModule.rand(state) * #built) + 1
	local key = built[pick]
	BuildingService.setLevel(region, key, BuildingService.levelOf(region, key) - 1)
	return "При захвате повреждена постройка: " .. BuildingData.name(key) .. " потеряла 1 уровень."
end

return BuildingService
