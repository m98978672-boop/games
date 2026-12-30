--!strict
-- Чистая логика генерации карты (раздел 4): проекция, сетка клеток 8x8,
-- назначение клеток ближайшему центру региона того же массива суши,
-- минимум 4 клетки на регион, соседи по суше, морские пути, ручные связи,
-- объединение клеток в прямоугольники и границы. Не зависит от Workspace,
-- чтобы тестироваться отдельно (раздел 3).

local Config = require("./Config")
local MapData = require("./MapData")
local Continents = require("./Continents")
local Types = require("./Types")

type RegionDef = Types.RegionDef
type GeneratedMap = Types.GeneratedMap
type CellRect = Types.CellRect
type BorderSegment = Types.BorderSegment

local MapGen = {}

local COLS = Config.Map.Cols
local ROWS = Config.Map.Rows
local CELL = Config.Map.CellSize
local HALF_W = Config.Map.WidthStuds / 2 -- 1024
local HALF_H = Config.Map.HeightStuds / 2 -- 512

function MapGen.cellIndex(col: number, row: number): number
	return row * COLS + col + 1
end

-- Прямоугольная проекция (раздел 4.1): x = lon/180*1024, z = -lat/90*512.
function MapGen.lonLatToWorld(lon: number, lat: number): (number, number)
	return lon * Config.Map.MetersPerDegreeLon, -lat * Config.Map.MetersPerDegreeLat
end

function MapGen.worldToLonLat(x: number, z: number): (number, number)
	return x / Config.Map.MetersPerDegreeLon, -z / Config.Map.MetersPerDegreeLat
end

-- Центр клетки (col,row) в градусах: клетка 8 stud = 1.40625 градуса.
function MapGen.cellCenterLonLat(col: number, row: number): (number, number)
	local lon = (col + 0.5) / COLS * 360 - 180
	local lat = 90 - (row + 0.5) / ROWS * 180
	return lon, lat
end

-- Мировые координаты левого верхнего угла клетки.
function MapGen.cellTopLeftWorld(col: number, row: number): (number, number)
	return -HALF_W + col * CELL, -HALF_H + row * CELL
end

-- Точка внутри многоугольника (луч в +lon), с быстрой отсечкой по рамке.
function MapGen.pointInPolygon(lon: number, lat: number, polygon: Types.PolygonDef): boolean
	if lon < polygon.minLon or lon > polygon.maxLon or lat < polygon.minLat or lat > polygon.maxLat then
		return false
	end
	local points = polygon.points
	local inside = false
	local j = #points
	for i = 1, #points do
		local xi = points[i].lon
		local yi = points[i].lat
		local xj = points[j].lon
		local yj = points[j].lat
		if (yi > lat) ~= (yj > lat) then
			local xCross = (xj - xi) * (lat - yi) / (yj - yi) + xi
			if lon < xCross then
				inside = not inside
			end
		end
		j = i
	end
	return inside
end

local DEG_PER_CELL = 360 / COLS -- 1.40625 градуса; по широте столько же (180/128)

local function buildRegionsByLandmass(): { [string]: { RegionDef } }
	local regionsByLandmass: { [string]: { RegionDef } } = {}
	for _, region in ipairs(MapData.Regions) do
		local list = regionsByLandmass[region.landmass]
		if not list then
			list = {}
			regionsByLandmass[region.landmass] = list
		end
		table.insert(list, region)
	end
	return regionsByLandmass
end

-- Заливка клеток суши сканлайном: для каждого ряда и каждого многоугольника
-- находим пересечения рёбер с широтой ряда, сортируем и заливаем интервалы
-- между парами пересечений (правило чётности, как в pointInPolygon).
-- Быстрее прямого перебора «каждая клетка × каждое ребро» в сотни раз:
-- на всю карту нужно ~ROWS * (число рёбер) операций вместо 32768 * рёбра.
-- При перекрытии многоугольников выигрывает первый в Continents.
local function assignCells(
	regionsByLandmass: { [string]: { RegionDef } },
	yieldFn: ((number) -> ())?
)
	local cells: { number } = table.create(COLS * ROWS, 0)
	local cellLandmass: { string } = {}
	local counts: { [number]: number } = {}
	for _, region in ipairs(MapData.Regions) do
		counts[region.id] = 0
	end
	for row = 0, ROWS - 1 do
		local _, lat = MapGen.cellCenterLonLat(0, row)
		for _, polygon in ipairs(Continents.Polygons) do
			if lat >= polygon.minLat and lat <= polygon.maxLat then
				local points = polygon.points
				local xs: { number } = {}
				local prev = points[#points]
				for i = 1, #points do
					local cur = points[i]
					if (cur.lat > lat) ~= (prev.lat > lat) then
						local xCross = prev.lon + (lat - prev.lat) * (cur.lon - prev.lon) / (cur.lat - prev.lat)
						table.insert(xs, xCross)
					end
					prev = cur
				end
				table.sort(xs)
				for k = 1, #xs - 1, 2 do
					local colMin = math.ceil((xs[k] + 180) / DEG_PER_CELL - 0.5)
					local colMax = math.ceil((xs[k + 1] + 180) / DEG_PER_CELL - 0.5) - 1
					if colMin < 0 then
						colMin = 0
					end
					if colMax > COLS - 1 then
						colMax = COLS - 1
					end
					for col = colMin, colMax do
						local idx = MapGen.cellIndex(col, row)
						if cellLandmass[idx] == nil then
							cellLandmass[idx] = polygon.landmass
						end
					end
				end
			end
		end
		if yieldFn and row % 16 == 15 then
			yieldFn((row + 1) / ROWS)
		end
	end
	-- Каждая клетка суши достаётся ближайшему центру региона того же массива.
	for row = 0, ROWS - 1 do
		for col = 0, COLS - 1 do
			local idx = MapGen.cellIndex(col, row)
			local landmass = cellLandmass[idx]
			if landmass then
				local lon, lat = MapGen.cellCenterLonLat(col, row)
				local bestId: number? = nil
				local bestDist = math.huge
				local candidates = regionsByLandmass[landmass]
				for _, region in ipairs(candidates or {}) do
					local dx = lon - region.lon
					local dy = lat - region.lat
					local dist = dx * dx + dy * dy
					if dist < bestDist then
						bestDist = dist
						bestId = region.id
					end
				end
				if bestId then
					cells[idx] = bestId
					counts[bestId] = (counts[bestId] or 0) + 1
				end
			end
		end
	end
	-- Гарантия минимума клеток: регион с малым числом клеток «отбирает»
	-- ближайшие клетки того же массива суши у доноров, у которых клеток > минимума.
	local minCells = Config.Map.MinCellsPerRegion
	for _, region in ipairs(MapData.Regions) do
		while (counts[region.id] or 0) < minCells do
			local candidates: { number } = {}
			local dists: { [number]: number } = {}
			for idx = 1, #cells do
				local owner = cells[idx]
				if owner ~= 0 and owner ~= region.id and cellLandmass[idx] == region.landmass then
					if (counts[owner] or 0) > minCells then
						local col = (idx - 1) % COLS
						local row = math.floor((idx - 1) / COLS)
						local lon, lat = MapGen.cellCenterLonLat(col, row)
						local dx = lon - region.lon
						local dy = lat - region.lat
						table.insert(candidates, idx)
						dists[idx] = dx * dx + dy * dy
					end
				end
			end
			if #candidates == 0 then
				break
			end
			table.sort(candidates, function(a, b)
				return (dists[a] or math.huge) < (dists[b] or math.huge)
			end)
			local steal = candidates[1]
			local donor = cells[steal]
			cells[steal] = region.id
			counts[donor] = (counts[donor] or 0) - 1
			counts[region.id] = (counts[region.id] or 0) + 1
		end
	end
	return cells
end

local function sortedIdList(set: { [number]: boolean }): { number }
	local list: { number } = {}
	for id in pairs(set) do
		table.insert(list, id)
	end
	table.sort(list)
	return list
end

local function buildNeighbors(cells: { number }): ({ { number } }, { { number } })
	local landSets: { [number]: { [number]: boolean } } = {}
	for _, region in ipairs(MapData.Regions) do
		landSets[region.id] = {}
	end
	for row = 0, ROWS - 1 do
		for col = 0, COLS - 1 do
			local a = cells[MapGen.cellIndex(col, row)]
			if a ~= 0 then
				if col + 1 < COLS then
					local b = cells[MapGen.cellIndex(col + 1, row)]
					if b ~= 0 and b ~= a then
						landSets[a][b] = true
						landSets[b][a] = true
					end
				end
				if row + 1 < ROWS then
					local b = cells[MapGen.cellIndex(col, row + 1)]
					if b ~= 0 and b ~= a then
						landSets[a][b] = true
						landSets[b][a] = true
					end
				end
			end
		end
	end
	-- Полный граф: суша + морские пути + ручные сухопутные связи.
	local allSets: { [number]: { [number]: boolean } } = {}
	for id, set in pairs(landSets) do
		local copy: { [number]: boolean } = {}
		for other in pairs(set) do
			copy[other] = true
		end
		allSets[id] = copy
	end
	local function linkByName(aName: string, bName: string)
		local ra = MapData.RegionByName[aName]
		local rb = MapData.RegionByName[bName]
		if ra and rb then
			allSets[ra.id][rb.id] = true
			allSets[rb.id][ra.id] = true
		end
	end
	for _, link in ipairs(MapData.SeaRoutes) do
		linkByName(link.a, link.b)
	end
	for _, link in ipairs(MapData.ManualLinks) do
		linkByName(link.a, link.b)
	end
	local landNeighbors: { { number } } = {}
	local neighbors: { { number } } = {}
	for _, region in ipairs(MapData.Regions) do
		landNeighbors[region.id] = sortedIdList(landSets[region.id])
		neighbors[region.id] = sortedIdList(allSets[region.id])
	end
	return landNeighbors, neighbors
end

local function buildRects(cells: { number }): { CellRect }
	local visited: { boolean } = {}
	local rects: { CellRect } = {}
	for row = 0, ROWS - 1 do
		for col = 0, COLS - 1 do
			local idx = MapGen.cellIndex(col, row)
			local regionId = cells[idx]
			if regionId ~= 0 and not visited[idx] then
				local width = 0
				while col + width < COLS do
					local nIdx = MapGen.cellIndex(col + width, row)
					if cells[nIdx] ~= regionId or visited[nIdx] then
						break
					end
					width += 1
				end
				local height = 1
				while row + height < ROWS do
					local ok = true
					for dc = 0, width - 1 do
						local nIdx = MapGen.cellIndex(col + dc, row + height)
						if cells[nIdx] ~= regionId or visited[nIdx] then
							ok = false
							break
						end
					end
					if not ok then
						break
					end
					height += 1
				end
				for dr = 0, height - 1 do
					for dc = 0, width - 1 do
						visited[MapGen.cellIndex(col + dc, row + dr)] = true
					end
				end
				table.insert(rects, {
					regionId = regionId,
					col = col,
					row = row,
					width = width,
					height = height,
				})
			end
		end
	end
	return rects
end

local function buildBorders(cells: { number }, ownerByRegion: { [number]: number }?): { BorderSegment }
	local function ownerOf(regionId: number): number
		if regionId == 0 then
			return -1
		end
		if ownerByRegion and ownerByRegion[regionId] ~= nil then
			return ownerByRegion[regionId]
		end
		return 0
	end
	local borders: { BorderSegment } = {}
	-- Горизонтальные границы (между рядами), сливаем соседние клетки с одной парой регионов.
	for row = 1, ROWS - 1 do
		local runStart: number? = nil
		local runA, runB, runCountry = 0, 0, false
			local function flush(endCol: number)
				if runStart then
					local z = -HALF_H + row * CELL
					local x0 = -HALF_W + runStart * CELL
					local x1 = -HALF_W + endCol * CELL
					table.insert(borders, {
						x = (x0 + x1) / 2,
						z = z,
						length = x1 - x0,
						horizontal = true,
						countryBorder = runCountry,
						ownerA = ownerOf(runA),
						ownerB = ownerOf(runB),
					})
					runStart = nil
				end
			end
		for col = 0, COLS do
			local a, b = -2, -2
			if col < COLS then
				a = cells[MapGen.cellIndex(col, row - 1)]
				b = cells[MapGen.cellIndex(col, row)]
			end
			local differs = col < COLS and a ~= b and (a ~= 0 or b ~= 0)
			local country = differs and a ~= 0 and b ~= 0 and ownerOf(a) ~= ownerOf(b)
			if differs and runStart and a == runA and b == runB and country == runCountry then
				-- продолжаем текущий отрезок
			elseif differs then
				if runStart then
					flush(col)
				end
				runStart = col
				runA, runB, runCountry = a, b, country
			else
				if runStart then
					flush(col)
				end
			end
		end
	end
	-- Вертикальные границы (между столбцами), сливаем по строкам.
	for col = 1, COLS - 1 do
		local runStart: number? = nil
		local runA, runB, runCountry = 0, 0, false
		local function flush(endRow: number)
			if runStart then
				local x = -HALF_W + col * CELL
				local z0 = -HALF_H + runStart * CELL
				local z1 = -HALF_H + endRow * CELL
				table.insert(borders, {
					x = x,
					z = (z0 + z1) / 2,
					length = z1 - z0,
					horizontal = false,
					countryBorder = runCountry,
					ownerA = ownerOf(runA),
					ownerB = ownerOf(runB),
				})
				runStart = nil
			end
		end
		for row = 0, ROWS do
			local a, b = -2, -2
			if row < ROWS then
				a = cells[MapGen.cellIndex(col - 1, row)]
				b = cells[MapGen.cellIndex(col, row)]
			end
			local differs = row < ROWS and a ~= b and (a ~= 0 or b ~= 0)
			local country = differs and a ~= 0 and b ~= 0 and ownerOf(a) ~= ownerOf(b)
			if differs and runStart and a == runA and b == runB and country == runCountry then
				-- продолжаем текущий отрезок
			elseif differs then
				if runStart then
					flush(row)
				end
				runStart = row
				runA, runB, runCountry = a, b, country
			else
				if runStart then
					flush(row)
				end
			end
		end
	end
	return borders
end

-- Полная генерация карты. yieldFn (необязательно) вызывается с долей 0..1
-- каждые 16 рядов — клиент передаёт function() task.wait() end, чтобы экран
-- не «подвисал». ownerByRegion (необязательно) нужен этапам 2+: толщина границ стран.
function MapGen.generate(
	yieldFn: ((number) -> ())?,
	ownerByRegion: { [number]: number }?
): GeneratedMap
	local regionsByLandmass = buildRegionsByLandmass()
	local cells = assignCells(regionsByLandmass, yieldFn)
	local regionCells: { { number } } = {}
	local sumsX: { [number]: number } = {}
	local sumsZ: { [number]: number } = {}
	for _, region in ipairs(MapData.Regions) do
		regionCells[region.id] = {}
	end
	for row = 0, ROWS - 1 do
		for col = 0, COLS - 1 do
			local idx = MapGen.cellIndex(col, row)
			local regionId = cells[idx]
			if regionId ~= 0 then
				table.insert(regionCells[regionId], idx)
				local x0, z0 = MapGen.cellTopLeftWorld(col, row)
				sumsX[regionId] = (sumsX[regionId] or 0) + x0 + CELL / 2
				sumsZ[regionId] = (sumsZ[regionId] or 0) + z0 + CELL / 2
			end
		end
	end
	local regionCentroids: { { x: number, z: number } } = {}
	for _, region in ipairs(MapData.Regions) do
		local n = #regionCells[region.id]
		if n > 0 then
			regionCentroids[region.id] = {
				x = (sumsX[region.id] or 0) / n,
				z = (sumsZ[region.id] or 0) / n,
			}
		else
			local x, z = MapGen.lonLatToWorld(region.lon, region.lat)
			regionCentroids[region.id] = { x = x, z = z }
		end
	end
	local landNeighbors, neighbors = buildNeighbors(cells)
	return {
		cols = COLS,
		rows = ROWS,
		cells = cells,
		regionCells = regionCells,
		regionCentroids = regionCentroids,
		rects = buildRects(cells),
		borders = buildBorders(cells, ownerByRegion),
		neighbors = neighbors,
		landNeighbors = landNeighbors,
		seaLinks = MapData.SeaRoutes,
		manualLinks = MapData.ManualLinks,
	}
end

-- Границы по готовым клеткам и владельцам (нужно клиенту этапа 2, чтобы
-- перерисовать толстые границы стран, когда прилетело состояние).
function MapGen.computeBorders(cells: { number }, ownerByRegion: { [number]: number }?): { BorderSegment }
	return buildBorders(cells, ownerByRegion)
end

export type ValidationReport = {
	regionCount: number,
	landCellCount: number,
	rectCount: number,
	borderCount: number,
	minCells: number,
	belowMinRegions: { string },
	isolatedRegions: { string },
	componentCount: number,
	largestComponentSize: number,
	unreachableRegions: { string },
}

-- Проверка карты: все ли регионы связаны единым графом (суша + море + ручные
-- связи), у каждого ли минимум клеток и есть ли соседи (раздел 23 частично).
function MapGen.validate(map: GeneratedMap): ValidationReport
	local belowMin: { string } = {}
	local minCells = math.huge
	local landCellCount = 0
	for _, region in ipairs(MapData.Regions) do
		local n = #map.regionCells[region.id]
		landCellCount += n
		if n < minCells then
			minCells = n
		end
		if n < Config.Map.MinCellsPerRegion then
			table.insert(belowMin, string.format("%s (%d)", region.name, n))
		end
	end
	local isolated: { string } = {}
	for _, region in ipairs(MapData.Regions) do
		if #map.neighbors[region.id] == 0 then
			table.insert(isolated, region.name)
		end
	end
	-- Компоненты связности по полному графу соседей.
	local seen: { [number]: boolean } = {}
	local componentCount = 0
	local largest = 0
	local largestRoots: { [number]: boolean } = {}
	for _, region in ipairs(MapData.Regions) do
		if not seen[region.id] then
			componentCount += 1
			local queue: { number } = { region.id }
			seen[region.id] = true
			local size = 0
			local members: { number } = {}
			local head = 1
			while head <= #queue do
				local id = queue[head]
				head += 1
				size += 1
				table.insert(members, id)
				for _, other in ipairs(map.neighbors[id]) do
					if not seen[other] then
						seen[other] = true
						table.insert(queue, other)
					end
				end
			end
			if size > largest then
				largest = size
				largestRoots = {}
				for _, id in ipairs(members) do
					largestRoots[id] = true
				end
			end
		end
	end
	local unreachable: { string } = {}
	for _, region in ipairs(MapData.Regions) do
		if not largestRoots[region.id] then
			table.insert(unreachable, region.name)
		end
	end
	return {
		regionCount = #MapData.Regions,
		landCellCount = landCellCount,
		rectCount = #map.rects,
		borderCount = #map.borders,
		minCells = if minCells == math.huge then 0 else minCells,
		belowMinRegions = belowMin,
		isolatedRegions = isolated,
		componentCount = componentCount,
		largestComponentSize = largest,
		unreachableRegions = unreachable,
	}
end

return MapGen
