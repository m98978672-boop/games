--!strict
-- Тесты чистой логики карты (раздел 23, часть про карту).
-- Запуск: node tools/run-luau-tests.mjs  (см. README)
-- Также можно выполнить в Studio через Command Bar:
--   local T = require(game.ReplicatedStorage.Shared) -- нет, тесты лежат вне src;
-- надёжнее серверный Main: он печатает ту же проверку в Output при старте.

local Config = require("../src/Shared/Config")
local MapData = require("../src/Shared/MapData")
local Continents = require("../src/Shared/Continents")
local MapGen = require("../src/Shared/MapGen")

local EXPECTED_REGION_COUNT = 177 -- 28+17+29+19+12+34+31+7 по разделам 4.2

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

	-- Данные регионов: число, уникальность названий, диапазоны полей.
	check(#MapData.Regions == EXPECTED_REGION_COUNT, string.format(
		"ожидалось регионов %d, получено %d",
		EXPECTED_REGION_COUNT,
		#MapData.Regions
	))
	local seenNames: { [string]: boolean } = {}
	for _, region in ipairs(MapData.Regions) do
		check(not seenNames[region.name], "дублирующееся название региона: " .. region.name)
		seenNames[region.name] = true
		check(
			Config.TerrainNames[region.terrain] ~= nil,
			"недопустимый код местности у региона " .. region.name .. ": " .. region.terrain
		)
		check(
			region.lon >= -180 and region.lon <= 180 and region.lat >= -90 and region.lat <= 90,
			"координаты вне диапазона: " .. region.name
		)
		for _, value in ipairs({ region.food, region.metal, region.oil }) do
			check(value >= 0 and value <= 5 and value == math.floor(value),
				"ресурсы региона вне 0..5: " .. region.name)
		end
		check(
			region.population >= 1 and region.population <= 5,
			"население региона вне 1..5: " .. region.name
		)
	end

	-- Морские пути и ручные связи ссылаются на существующие регионы.
	for _, link in ipairs(MapData.SeaRoutes) do
		check(MapData.RegionByName[link.a] ~= nil, "морской путь: нет региона " .. link.a)
		check(MapData.RegionByName[link.b] ~= nil, "морской путь: нет региона " .. link.b)
	end
	for _, link in ipairs(MapData.ManualLinks) do
		check(MapData.RegionByName[link.a] ~= nil, "ручная связь: нет региона " .. link.a)
		check(MapData.RegionByName[link.b] ~= nil, "ручная связь: нет региона " .. link.b)
	end

	-- У каждого массива суши есть хотя бы один многоугольник.
	local landmassPolygons: { [string]: boolean } = {}
	for _, polygon in ipairs(Continents.Polygons) do
		landmassPolygons[polygon.landmass] = true
	end
	local checkedLandmass: { [string]: boolean } = {}
	for _, region in ipairs(MapData.Regions) do
		if not checkedLandmass[region.landmass] then
			checkedLandmass[region.landmass] = true
			check(landmassPolygons[region.landmass] == true,
				"нет многоугольника для массива суши: " .. region.landmass)
		end
	end

	-- Проекция: углы мира (раздел 4.1).
	local x1, z1 = MapGen.lonLatToWorld(-180, 90)
	local x2, z2 = MapGen.lonLatToWorld(180, -90)
	check(x1 == -1024 and z1 == -512, "проекция: левый верхний угол не (-1024,-512)")
	check(x2 == 1024 and z2 == 512, "проекция: правый нижний угол не (1024,512)")

	-- Точка внутри квадрата.
	local square = {
		name = "test",
		landmass = "test",
		points = {
			{ lon = 0, lat = 0 },
			{ lon = 10, lat = 0 },
			{ lon = 10, lat = 10 },
			{ lon = 0, lat = 10 },
		},
		minLon = 0,
		maxLon = 10,
		minLat = 0,
		maxLat = 10,
	}
	check(MapGen.pointInPolygon(5, 5, square), "pointInPolygon: центр квадрата не распознан")
	check(not MapGen.pointInPolygon(15, 5, square), "pointInPolygon: точка снаружи принята за внутри")
	check(not MapGen.pointInPolygon(-1, 5, square), "pointInPolygon: точка слева принята за внутри")

	-- Генерация и проверка карты.
	local generated = MapGen.generate(nil, nil)
	local report = MapGen.validate(generated)
	stat(string.format("регионов: %d", report.regionCount))
	stat(string.format("клеток суши: %d из %d", report.landCellCount, Config.Map.Cols * Config.Map.Rows))
	stat(string.format("минимум клеток в регионе: %d (норма >= %d)", report.minCells, Config.Map.MinCellsPerRegion))
	stat(string.format("прямоугольников суши: %d (норма <= 8000 деталей карты)", report.rectCount))
	stat(string.format("отрезков границ: %d", report.borderCount))
	-- Границы знают владельцев с обеих сторон (нужно для союзных границ на карте).
	local parityOwners: { [number]: number } = {}
	for _, region in ipairs(MapData.Regions) do
		parityOwners[region.id] = (region.id % 2) + 1
	end
	local ownedBorders = MapGen.computeBorders(generated.cells, parityOwners)
	local foundCountryBorder = false
	local foundCoastBorder = false
	for _, segment in ipairs(ownedBorders) do
		if segment.countryBorder and segment.ownerA ~= nil and segment.ownerB ~= nil
			and segment.ownerA > 0 and segment.ownerB > 0 and segment.ownerA ~= segment.ownerB then
			foundCountryBorder = true
		end
		if segment.ownerA == -1 or segment.ownerB == -1 then
			foundCoastBorder = true
		end
	end
	check(foundCountryBorder, "границы стран должны знать владельцев с обеих сторон")
	check(foundCoastBorder, "береговые границы должны иметь океан (-1) с одной стороны")
	stat("границы знают владельцев: союзные можно красить отдельно")
	stat(string.format("компонент связности графа: %d, крупнейшая: %d регионов",
		report.componentCount, report.largestComponentSize))
	for _, name in ipairs(report.belowMinRegions) do
		table.insert(failures, "регион получил меньше 4 клеток: " .. name)
	end
	for _, name in ipairs(report.isolatedRegions) do
		table.insert(failures, "регион без соседей: " .. name)
	end
	for _, name in ipairs(report.unreachableRegions) do
		table.insert(failures, "регион недостижим из крупнейшей компоненты: " .. name)
	end
	check(report.rectCount <= 8000, string.format(
		"слишком много прямоугольников: %d > 8000", report.rectCount))
	-- У каждого региона есть хотя бы один сосед по полному графу.
	for _, region in ipairs(MapData.Regions) do
		check(#generated.neighbors[region.id] >= 1, "нет соседей у региона " .. region.name)
	end

	return failures, stats
end

return { run = run }
