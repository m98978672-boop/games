--!strict
-- Туман войны (этап 8, раздел 17/19): что страна реально видит на карте.
-- Видны: свои регионы и все примыкающие к ним (разведка боем не нужна —
-- соседей видно всегда). Чужие армии вне видимых регионов скрыты;
-- владелец региона при этом публичен (цвет на карте — общее знание).
-- Используется клиентом для маркеров армий и панели региона; настройка
-- fogOfWar из лобби включает фильтр, без неё карта открыта полностью.

local Types = require("./Types")

type GameState = Types.GameState

local Fog = {}

-- Видимые регионы страны: свои + все соседние по переданной смежности.
function Fog.computeVisibleRegions(
	state: GameState,
	countryId: number,
	adjacency: { [number]: { number } }
): { [number]: boolean }
	local visible: { [number]: boolean } = {}
	for regionId, region in pairs(state.regions) do
		if region.owner == countryId then
			visible[regionId] = true
		end
	end
	local own: { number } = {}
	for regionId in pairs(visible) do
		table.insert(own, regionId)
	end
	for _, regionId in ipairs(own) do
		for _, neighborId in ipairs(adjacency[regionId] or {}) do
			visible[neighborId] = true
		end
	end
	return visible
end

-- Видна ли армия с точки зрения страны-наблюдателя.
function Fog.isArmyVisible(
	state: GameState,
	viewerId: number,
	armyCountryId: number,
	armyRegionId: number,
	visibleRegions: { [number]: boolean }
): boolean
	if viewerId == 0 or armyCountryId == viewerId then
		return true
	end
	if armyCountryId == 0 then
		return true -- нейтральные гарнизоны не армия, но и не секрет
	end
	local region = state.regions[armyRegionId]
	if region and region.owner == viewerId then
		return true
	end
	return visibleRegions[armyRegionId] == true
end

-- Виден ли состав войск в регионе (для панели региона).
function Fog.isGarrisonVisible(
	state: GameState,
	viewerId: number,
	regionId: number,
	visibleRegions: { [number]: boolean }
): boolean
	if viewerId == 0 then
		return true
	end
	local region = state.regions[regionId]
	if region == nil then
		return false
	end
	if region.owner == viewerId or region.owner == 0 then
		return true
	end
	return visibleRegions[regionId] == true
end

return Fog
