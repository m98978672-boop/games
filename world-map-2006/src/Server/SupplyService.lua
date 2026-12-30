--!strict
-- Снабжение (раздел 12): Дейкстра от столицы по своим регионам.
-- Стоимость перехода: по дороге 0.5, обычный 1, горы/джунгли без дороги 2.
-- Коэффициент: путь до 4 — 1.0; 4–8 — 0.85; больше 8 — 0.7; нет пути — 0.4.
-- Дороги строит этап 3 (поле state.roads), союзные земли подключат этапы 7+.

local Config = require("../Shared/Config")
local Types = require("../Shared/Types")

type GameState = Types.GameState

local SupplyService = {}

-- Ключ ребра графа "minId-maxId": общий для дорог, морских путей и ручных связей.
function SupplyService.roadKey(a: number, b: number): string
	if a < b then
		return tostring(a) .. "-" .. tostring(b)
	end
	return tostring(b) .. "-" .. tostring(a)
end

function SupplyService.edgeCost(state: GameState, fromId: number, toId: number): number
	if state.roads[SupplyService.roadKey(fromId, toId)] then
		return Config.Supply.RoadCost
	end
	local target = state.regions[toId]
	if target and Config.Supply.RoughTerrains[target.terrain] then
		return Config.Supply.RoughCost
	end
	return Config.Supply.NormalCost
end

-- Коэффициенты снабжения для всех регионов страны (Дейкстра от столицы).
function SupplyService.computeForCountry(
	state: GameState,
	countryId: number,
	neighbors: { { number } }
): { [number]: number }
	local coefficients: { [number]: number } = {}
	local country = state.countries[countryId]
	if not country or country.capitalRegionId == 0 then
		return coefficients
	end
	local dist: { [number]: number } = {}
	local settled: { [number]: boolean } = {}
	dist[country.capitalRegionId] = 0
	while true do
		local current: number? = nil
		local currentDist = math.huge
		for id, d in pairs(dist) do
			if not settled[id] and d < currentDist then
				current = id
				currentDist = d
			end
		end
		if current == nil then
			break
		end
		settled[current] = true
		local cur: number = current
		for _, other in ipairs(neighbors[cur] or {}) do
			local region = state.regions[other]
			-- Союзные земли проходимы для снабжения (раздел 14, этап 7).
			local allied = region ~= nil and region.owner > 0 and region.owner ~= countryId
				and state.relations[if region.owner < countryId then tostring(region.owner) .. "-" .. tostring(countryId) else tostring(countryId) .. "-" .. tostring(region.owner)] ~= nil
				and (state.relations[if region.owner < countryId then tostring(region.owner) .. "-" .. tostring(countryId) else tostring(countryId) .. "-" .. tostring(region.owner)] :: any).alliance == true
			if region and (region.owner == countryId or allied) and not settled[other] then
				local via = currentDist + SupplyService.edgeCost(state, cur, other)
				if dist[other] == nil or via < (dist[other] :: number) then
					dist[other] = via
				end
			end
		end
	end
	for regionId, region in pairs(state.regions) do
		if region.owner == countryId then
			local d = dist[regionId]
			if d == nil then
				coefficients[regionId] = Config.Supply.CutOffCoef
			elseif d <= Config.Supply.MidMaxCost then
				coefficients[regionId] = Config.Supply.FullCoef
			elseif d <= Config.Supply.LowMaxCost then
				coefficients[regionId] = Config.Supply.MidCoef
			else
				coefficients[regionId] = Config.Supply.LowCoef
			end
		end
	end
	return coefficients
end

-- Отрезанная армия теряет 7% численности за ход (раздел 12); применяет
-- армейский модуль на этапе 3, здесь только константа правила.
SupplyService.CutOffAttritionRate = Config.Supply.CutOffAttritionRate

return SupplyService
