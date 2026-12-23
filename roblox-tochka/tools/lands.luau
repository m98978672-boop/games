--[[
	Новые карты: пять обычных (Школа, Рынок, Больница, Дачи, Торговый центр), Комбинат для Штурма,
	Передовая для Войны и три маленькие для Дуэли. Детали общие с places.luau.
	X — восток, Z — юг, мятежники на юге.
]]
local Builder = require("./builder")
local hash = Builder.hash

return function(Maps)
	local K = Maps.Kit
	local theme, blocks, woods, tree, house = K.theme, K.blocks, K.woods, K.tree, K.house
	local desk, cupboard, bed, bench, sofa = K.desk, K.cupboard, K.bed, K.bench, K.sofa
	local parking, road, path, fence, bin = K.parking, K.road, K.path, K.fence, K.bin

	-- укрытия списком: { вид, x, z, поворот, материал }
	local function cover(b, list)
		for i, p in list do
			local kind, x, z, ry, mat = p[1], p[2], p[3], p[4] or 0, p[5]
			if kind == "car" then
				b:car(x, z, ry, mat or "grey")
			elseif kind == "truck" then
				b:truck(x, z, ry, mat or "steel", "cloth")
			elseif kind == "bags" then
				b:sandbags(x, z, 8, ry, 3)
			elseif kind == "crates" then
				b:crate(x, z, 4.4, { ry = ry })
				b:crate(x + 4.6, z + 0.6, 3.6, { ry = -ry })
			elseif kind == "box" then
				b:container(x, z, if ry == 90 then "z" else "x", mat or "blue")
			elseif kind == "drum" then
				b:barrel(x, z, mat or "Fuel")
			elseif kind == "block" then
				b:box(x, 0, z, if ry == 90 then 2.4 else 9, 4, if ry == 90 then 9 else 2.4, mat or "concrete")
			elseif kind == "wall" then
				b:box(x, 0, z, if ry == 90 then 1.2 else 16, 8.4, if ry == 90 then 16 else 1.2, mat or "concrete")
			end
		end
	end
	local function posts(b, list, o)
		for _, p in list do
			b:post(p[1], p[2], o or { h = 17, range = 40, power = 1.7 })
		end
	end
	local function trees(b, list, leafA, leafB)
		for i, p in list do
			tree(b, p[1], p[2], 14 + i % 4 * 2, if i % 2 == 0 then leafA or "leaf" else leafB or "leaf2", if i % 3 == 0 then "birch" else nil)
		end
	end
	K.cover, K.posts, K.trees = cover, posts, trees

	-- ШКОЛА --------------------------------------------------------------------------------------
	function Maps.School()
		local t = theme({ court = { { 150, 76, 58 }, "Asphalt" }, pitch = { { 84, 112, 58 }, "Grass" }, board = { { 40, 74, 58 }, "SmoothPlastic" } }, { floor = "grass", low = 26, high = 40, seed = 71, facade = blocks })
		local b = Builder.new({ bounds = { -118, -100, 118, 100 }, theme = t })
		b:open(-108, -90, 108, 90)
		b:finish()
		-- главный корпус: вестибюль посередине, коридор и классы по обе стороны
		house(b, -58, -18, 58, 18, { h = 12, wall = "brick2", floor = "hall", levels = 1, step = 8, lampGap = 18,
			doors = { n = { -8, 36 }, s = { -36, 8 }, w = { 0 }, e = { 0 } },
			inner = {
				{ -58, -5, -16, -5, { -48, -26 } }, { 16, -5, 58, -5, { 26, 48 } },
				{ -58, 5, -16, 5, { -36, -21 } }, { 16, 5, 58, 5, { 21, 36 } },
				{ -37, -18, -37, -5 }, { 37, -18, 37, -5, { -9 } }, { -31, 5, -31, 18, { 14 } }, { 31, 5, 31, 18 },
				{ -16, -18, -16, -5, { -10 } }, { 16, 5, 16, 18, { 10 } }, { 16, -18, 16, -5 }, { -16, 5, -16, 18 },
			} })
		b:zone("HoldZone", 0, 0, 26, 24, 0.14, nil, "yellow")
		b:box(-8, 9.4, -19, 22, 2, 0.4, "blue", { collide = false, text = { "ШКОЛА № 17", "Both", { 255, 255, 255 } } })
		for _, s in { -1, 1 } do
			for i = 0, 2 do -- парты рядами, у стены доска
				for j = 0, 1 do
					desk(b, s * (24 + i * 5 + (if i == 2 then 4 else 0)), s * (-11 - j * 4), 3.4, 1.8)
				end
				desk(b, s * (42 + i * 5), s * -14, 3.4, 1.8)
			end
			b:box(s * 24, 3.4, s * -17.4, 9, 4, 0.2, "board", { collide = false })
			b:box(s * 47, 3.4, s * -17.4, 9, 4, 0.2, "board", { collide = false })
			cupboard(b, s * 54, s * 14, 2, 6)
			desk(b, s * 42, s * 12, 8, 3)
			b:box(s * 10, 0.14, s * -9, 3, 6, 3, "concrete") -- колонны вестибюля
			b:box(s * 10, 0.14, s * 9, 3, 11, 3, "concrete")
			b:box(s * 10, 6.14, s * -9, 3, 5, 3, "concrete")
			bench(b, s * 4, s * 12, false)
		end
		-- спортзал: точка А внутри
		house(b, -102, -66, -58, -36, { h = 15, wall = "plasterB", floor = "lino", step = 11, doorWide = 6, doors = { s = { -92, -66 }, e = { -52 }, n = { -80 } }, roof = "roof", lampColor = { 226, 238, 255 } })
		b:zone("SiteA", -80, -51, 24, 20, 0.14, "A")
		b:box(-99, 0.14, -51, 1, 6, 12, "planks") -- шведская стенка
		b:box(-90, 0.14, -60, 8, 3, 4, "blue") -- маты
		b:box(-68, 0.14, -42, 6, 2.6, 4, "blue")
		b:box(-88, 0.14, -42, 2, 4, 6, "wood")
		b:box(-60, 9, -44, 0.4, 4, 6, "white", { collide = false })
		-- столовая с котельной: точка Б у разгрузки
		house(b, 62, -74, 102, -52, { h = 11, wall = "brick", floor = "hall", step = 10, doors = { s = { 70, 94 }, w = { -64 }, n = { 84 } }, inner = { { 82, -74, 82, -52, { -58 } } } })
		for _, x in { 68, 76, 88, 96 } do
			desk(b, x, -66, 3, 8, "white")
		end
		b:zone("SiteB", 82, -40, 24, 20, 0.05, "Б")
		road(b, 82, -40, 44, 26)
		cover(b, { { "truck", 96, -36, 176, "white" }, { "crates", 70, -46, 12 }, { "bags", 82, -28 }, { "drum", 91, -48, 0, "Oil" }, { "bags", -80, -28 }, { "crates", -104, -22, 8 } })
		-- стадион с трибуной, площадка
		b:box(-22, 0, 52, 76, 0.1, 40, "pitch", { collide = false, shadow = false })
		for _, s in { -1, 1 } do
			b:box(-22 + s * 36, 0, 46, 0.5, 7, 0.5, "white")
			b:box(-22 + s * 36, 0, 58, 0.5, 7, 0.5, "white")
			b:box(-22 + s * 36, 7, 52, 0.5, 0.5, 12.4, "white")
		end
		for i = 0, 3 do
			b:box(-22, i * 1.6, 73 + i * 2.6, 40, 1.6, 2.6, "planks")
		end
		b:box(-22, 0, 84, 42, 9, 0.8, "fence", { color = { 92, 104, 96 } })
		b:box(66, 0, 40, 44, 0.09, 26, "court", { collide = false, shadow = false })
		K.hoops(b, 54, 30)
		K.hoops(b, 78, 50)
		K.playground(b, 84, 66)
		road(b, 0, -80, 200, 12, "x")
		road(b, -104, 10, 10, 150)
		path(b, 0, -32, 110, 10)
		path(b, 0, 26, 110, 8)
		cover(b, { { "car", -30, -80, 88, "white" }, { "car", 24, -78, 95, "blue" }, { "car", 98, -10, 4, "red" }, { "block", 0, 34 }, { "block", -44, -28 }, { "block", 44, 24 }, { "bags", 28, 62, 90 }, { "bags", -72, 24, 0 }, { "crates", 72, 8, 14 }, { "crates", -76, 4, 20 }, { "bags", 20, -40, 0 }, { "block", -20, -52 }, { "wall", 28, -64, 0, "brick2" }, { "wall", -36, -66, 0, "brick2" }, { "wall", 38, 74, 90, "brick2" }, { "wall", -64, 74, 90, "brick2" }, { "block", 44, -46, 90 }, { "bags", -34, 40, 20 }, { "bags", 4, 54, 60 } })
		trees(b, { { -92, 40 }, { -84, 62 }, { -92, 78 }, { 30, 36 }, { 40, 84 }, { 100, 26 }, { -46, -46 }, { 50, -30 }, { 8, -54 }, { -8, -66 }, { -100, -78 }, { 100, 88 }, { 74, 20 }, { 104, -20 } })
		bin(b, 104, -56)
		bin(b, 104, -61)
		posts(b, { { -64, -26 }, { 64, 24 }, { -10, -28 }, { 14, 30 }, { -60, 60 }, { 44, 60 }, { 56, -34 }, { -50, -78 }, { 60, -86 }, { -98, 30 } })
		b:spawns("SpawnT", 17, 82, 0, 5, 2, 5)
		b:spawns("SpawnG", -4, -78, 180, 5, 2, 5)
		return b
	end

	-- РЫНОК ----------------------------------------------------------------------------------------
	function Maps.Market()
		local t = theme({ awn = { { 178, 62, 50 }, "Fabric" }, awn2 = { { 64, 108, 146 }, "Fabric" }, awn3 = { { 208, 172, 74 }, "Fabric" }, awn4 = { { 84, 132, 88 }, "Fabric" } }, { floor = "asphalt", low = 18, high = 32, seed = 77, facade = blocks })
		local b = Builder.new({ bounds = { -116, -96, 116, 96 }, theme = t })
		b:open(-106, -86, 106, 86)
		b:finish()
		local awn = { "awn", "awn2", "awn3", "awn4" }
		local goods = { "red", "orange", "yellow", "leaf2", "teal", "planks" }
		-- прилавок с навесом: лоток, ящики с товаром, задняя стенка
		local function stall(x, z, face, k)
			b:box(x, 7.6, z, 9, 0.25, 7.4, awn[k % 4 + 1], { rx = face * 7, collide = false })
			for _, dx in { -4.2, 4.2 } do
				b:box(x + dx, 0, z + face * 3, 0.3, 7.6, 0.3, "steel")
				b:box(x + dx, 0, z - face * 3, 0.3, 7.6, 0.3, "steel")
			end
			b:box(x, 0, z + face * 2, 7.6, 2.9, 2.4, "planks")
			for i = 0, 3 do
				b:box(x - 2.7 + i * 1.8, 2.9, z + face * 2, 1.5, 0.7, 1.9, goods[(k + i) % #goods + 1], { rx = face * 9, collide = false })
			end
			if k % 3 ~= 0 then
				b:box(x, 0, z - face * 3.2, 8.4, 7, 0.3, if k % 2 == 0 then "rust" else "tarp")
			end
		end
		local k = 0
		for _, row in { { 26, 1 }, { 40, -1 }, { 56, 1 } } do
			for _, x in { -74, -62, -50, -26, -14, 14, 26, 50, 62, 74 } do
				k += 1
				if k % 7 ~= 0 then
					stall(x, row[1], row[2], k)
				end
			end
		end
		-- крытый павильон в центре: мясные ряды
		house(b, -44, -20, 44, 12, { h = 14, wall = "plasterG", floor = "hall", step = 9, doorWide = 7, roof = "roofGreen", lampColor = { 226, 238, 255 }, doors = { n = { -28, 28 }, s = { -30, 0, 30 }, w = { -4 }, e = { -4 } } })
		b:box(0, 11, 12.8, 34, 2.4, 0.4, "red", { collide = false, text = { "ЦЕНТРАЛЬНЫЙ РЫНОК", "Both", { 255, 240, 214 } } })
		b:zone("HoldZone", 0, -4, 24, 22, 0.14, nil, "yellow")
		for _, s in { -1, 1 } do
			for i = 0, 2 do
				b:box(s * (18 + i * 9), 0.14, -4 + s * 4, 3, 3.4, 13, "white")
				b:box(s * (18 + i * 9), 3.5, -4 + s * 4, 2.4, 0.5, 12, "red", { collide = false })
			end
			b:box(s * 9, 0.14, -4, 2, 13.8, 2, "white")
			cupboard(b, s * 40, s * 8 - 4, 4, 2, 5, "white")
			b:box(s * 4, 0.14, s * 8 - 4, 5, 3.4, 2.4, "white")
		end
		-- точка А: контейнеры с вещами
		b:zone("SiteA", -82, -54, 22, 20, 0.05, "A")
		cover(b, { { "box", -98, -64, 90, "blue" }, { "box", -98, -40, 90, "rust" }, { "box", -78, -76, 0, "green" }, { "box", -58, -58, 90, "orange" }, { "box", -64, -34, 0, "teal" }, { "crates", -74, -48, 10 }, { "crates", -92, -52, 0 } })
		-- точка Б: шаурма и склад
		b:zone("SiteB", 80, -52, 22, 20, 0.05, "Б")
		house(b, 60, -80, 100, -66, { h = 11, wall = "brick", floor = "concrete", doorWide = 6, step = 11, doors = { s = { 70, 92 }, w = { -73 } }, inner = { { 80, -80, 80, -66, { -70 } } } })
		cover(b, { { "crates", 74, -76, 0 }, { "crates", 92, -76, 6 }, { "truck", 98, -48, 178, "white" }, { "crates", 72, -44, 16 }, { "drum", 88, -62, 0, "Oil" }, { "box", 60, -46, 90, "red" }, { "bags", 82, -36 } })
		b:box(46, 0, -32, 10, 8, 7, "white")
		b:box(46, 8, -32, 11.4, 0.5, 8.4, "red")
		b:box(46, 5.8, -28.3, 8, 1.8, 0.3, "red", { collide = false, text = { "ШАУРМА", "Both", { 255, 240, 200 } } })
		b:box(-24, 0, -34, 8, 8, 8, "teal")
		b:box(-24, 5.8, -29.8, 7, 1.6, 0.3, "yellow", { collide = false, text = { "КУРЫ ГРИЛЬ", "Both", { 40, 30, 20 } } })
		-- подсобки и укрытия, базы за рядами
		cover(b, { { "car", 0, -44, 84, "steel" }, { "car", 26, -52, 20, "rust" }, { "truck", -30, -58, 92, "orange" }, { "block", 8, -30 }, { "crates", -4, -56, 8 }, { "crates", 0, 30, 6 }, { "block", -38, 34, 90 }, { "block", 38, 48, 90 }, { "crates", 0, 54, 14 }, { "bags", -88, 8, 0 }, { "bags", 88, 6, 0 }, { "car", -92, 30, 4, "white" }, { "car", 94, 32, 176, "blue" }, { "crates", 60, -8, 4 }, { "crates", -62, 6, 9 }, { "block", -60, -14, 90 }, { "block", 60, 14, 90 }, { "wall", -20, 66, 0, "rust" }, { "wall", 22, 66, 0, "tarp" }, { "wall", 34, -68, 90, "rust" }, { "wall", -32, -72, 90, "rust" }, { "wall", 6, -64, 0, "tarp" }, { "box", -52, 74, 0, "grey" }, { "box", 56, 74, 0, "rust" } })
		for _, p in { { -84, 74 }, { 84, 72 }, { -98, -18 }, { 98, -18 } } do
			bin(b, p[1], p[2])
		end
		posts(b, { { -40, 48 }, { 40, 34 }, { 0, 20 }, { -80, -34 }, { 76, -32 }, { -10, -40 }, { 30, -40 }, { -90, 50 }, { 90, 52 }, { 0, -74 }, { -14, 84 } })
		b:spawns("SpawnT", 2, 77, 0, 5, 2, 4.6)
		b:spawns("SpawnG", -6, -78, 180, 5, 2, 4.6)
		return b
	end

	-- БОЛЬНИЦА -----------------------------------------------------------------------------------------
	function Maps.Hospital()
		local t = theme({ tileG = { { 128, 156, 146 }, "CeramicTiles" }, old = { { 172, 170, 156 }, "Plaster" }, oldG = { { 122, 146, 132 }, "Plaster" }, moss = { { 72, 84, 50 }, "Grass" } }, { floor = "moss", walls = { "forest", "hedge" }, cap = false, low = 16, high = 26, seed = 83, facade = woods })
		local b = Builder.new({ bounds = { -118, -96, 118, 96 }, theme = t })
		b:open(-108, -86, 108, 86)
		b:finish()
		-- корпус буквой П: центральный холл, палаты вдоль коридоров, два крыла
		house(b, -64, -14, 64, 16, { h = 11, wall = "old", partition = "oldG", floor = "tileG", levels = 1, step = 8, lampGap = 17, lampColor = { 206, 226, 230 },
			doors = { n = { -44, 0, 44 }, s = { -28, 28 }, w = { 1 }, e = { 1 } },
			inner = {
				{ -64, -3, -18, -3, { -56, -36 } }, { 18, -3, 64, -3, { 36, 56 } },
				{ -64, 5, -18, 5, { -48, -28 } }, { 18, 5, 64, 5, { 28, 48 } },
				{ -48, -14, -48, -3 }, { 48, -14, 48, -3 }, { -40, 5, -40, 16 }, { 40, 5, 40, 16 },
				{ -30, -14, -30, -3, { -7 } }, { 30, -14, 30, -3, { -7 } },
				{ -18, -14, -18, -3 }, { 18, -14, 18, -3 }, { -18, 5, -18, 16, { 11 } }, { 18, 5, 18, 16, { 11 } },
			} })
		b:box(0, 8.6, -14.9, 24, 2, 0.4, "white", { collide = false, text = { "ПРИЁМНЫЙ ПОКОЙ", "Both", { 176, 40, 34 } } })
		b:zone("HoldZone", 0, 1, 28, 24, 0.14, nil, "yellow")
		for _, s in { -1, 1 } do
			for _, x in { 25, 37, 54 } do
				bed(b, s * x, -11.4, true)
				bed(b, s * x, 12.6, true)
			end
			cupboard(b, s * 61, 9, 2, 5, 6, "white")
			b:box(s * 11, 0.14, -7, 2.4, 10.8, 2.4, "old")
			b:box(s * 11, 0.14, 9, 2.4, 10.8, 2.4, "old")
			b:box(s * 6, 0.14, 1 + s * 6, 6.4, 1.8, 2.6, "white") -- каталка
			b:box(s * 6, 1.9, 1 + s * 6, 6.2, 0.4, 2.4, "sofa2")
		end
		desk(b, 0, -9, 10, 2.6, "white")
		-- точка А: операционный блок
		house(b, -100, -72, -60, -44, { h = 11, wall = "old", partition = "oldG", floor = "tileG", step = 9, doors = { s = { -90, -68 }, e = { -58 }, w = { -52 } }, inner = { { -100, -62, -60, -62, { -94, -66 } }, { -80, -72, -80, -62 } }, lampColor = { 206, 226, 230 } })
		b:zone("SiteA", -80, -53, 24, 14, 0.14, "A")
		bed(b, -80, -53, true)
		b:box(-80, 7.6, -53, 4, 0.8, 4, "glowCold", { collide = false, light = { 22, 1.4, { 220, 238, 255 } } })
		cupboard(b, -96, -58, 2, 6, 6, "white")
		cupboard(b, -64, -48, 2, 6, 6, "white")
		desk(b, -72, -68, 8, 2.4, "white")
		-- точка Б: гараж скорой помощи
		b:zone("SiteB", 80, -48, 24, 20, 0.05, "Б")
		road(b, 80, -48, 46, 34)
		house(b, 60, -78, 100, -64, { h = 12, wall = "brick", floor = "concrete", doorWide = 8, step = 40, doors = { s = { 70, 90 } }, inner = { { 80, -78, 80, -64, { -68 } } } })
		b:truck(70, -72, 0, "white")
		b:car(92, -48, 170, "white")
		b:box(92, 5, -48, 2, 0.6, 1, "glowCold", { collide = false, ry = 170, light = { 26, 1.5, { 110, 160, 255 } } })
		cover(b, { { "crates", 72, -40, 14 }, { "bags", 80, -34 }, { "drum", 97, -60, 0, "Oil" }, { "bags", -80, -36 }, { "crates", -104, -40, 9 } })
		-- морг и прачечная на юге, парк с аллеей
		house(b, -96, 34, -66, 52, { h = 10, wall = "brick2", floor = "concrete", step = 10, dark = true, doors = { n = { -88 }, e = { 44 }, s = { -74 } }, inner = { { -82, 34, -82, 52, { 47 } } } })
		b:box(-90, 0.14, 48, 8, 3, 3, "steel")
		b:box(-74, 0.14, 38, 8, 3, 3, "steel")
		house(b, 62, 32, 96, 50, { h = 10, wall = "plaster", floor = "tileG", step = 9, doors = { n = { 72 }, w = { 42 }, s = { 88 } }, inner = { { 80, 32, 80, 50, { 37 } } } })
		for i = 0, 3 do
			b:box(66 + i * 3.6, 0.14, 47, 3, 4, 3, "white")
		end
		path(b, 0, 48, 8, 60)
		path(b, 0, 26, 128, 6)
		path(b, 0, -26, 128, 8)
		road(b, 0, -76, 190, 12, "x")
		b:box(0, 0, 48, 16, 2, 16, "concrete") -- чаша фонтана без воды
		b:box(0, 2, 48, 4, 5, 4, "concreteDark")
		cover(b, { { "bags", -30, 32, 10 }, { "bags", 34, 34, -14 }, { "block", -14, -34 }, { "block", 24, -40, 90 }, { "car", -30, -48, 60, "rust" }, { "car", 34, -58, 12, "white" }, { "crates", 0, -52, 20 }, { "bags", -44, 60, 40 }, { "bags", 46, 62, -30 }, { "block", 20, 58, 90 }, { "block", -22, 46, 90 }, { "bags", -84, 4, 90 }, { "bags", 84, 4, 90 }, { "crates", -88, 18, 8 }, { "crates", 88, 18, 5 }, { "wall", -22, 70, 0, "brick2" }, { "wall", 22, 70, 0, "brick2" }, { "wall", -20, -64, 0, "brick2" }, { "wall", 22, -66, 0, "brick2" }, { "wall", 50, -70, 90, "brick2" }, { "wall", -50, -72, 90, "brick2" } })
		trees(b, { { -20, 30 }, { 18, 38 }, { -14, 60 }, { 34, 50 }, { -44, 44 }, { 50, 26 }, { -56, 70 }, { 60, 72 }, { -98, 70 }, { 98, 66 }, { -100, 2 }, { 100, -16 }, { -40, -34 }, { 46, -32 }, { -10, -60 } }, "leaf2", "forest")
		posts(b, { { -10, 40 }, { 12, 56 }, { -52, 28 }, { 52, 28 }, { -30, -30 }, { 36, -28 }, { 0, -66 }, { -88, -34 }, { 60, -40 }, { 15, 85 } }, { h = 15, range = 34, power = 1.3, color = { 214, 226, 255 } })
		b:spawns("SpawnT", 0, 78, 0, 5, 2, 5)
		b:spawns("SpawnG", 0, -76, 180, 5, 2, 5)
		return b
	end

	-- ДАЧИ --------------------------------------------------------------------------------------------
	function Maps.Dacha()
		local t = theme({ fence = { { 122, 104, 78 }, "WoodPlanks" }, bedSoil = { { 82, 62, 44 }, "Ground" }, film = { { 214, 226, 224 }, "SmoothPlastic", 0.55 }, rail = { { 104, 98, 94 }, "CorrodedMetal" } }, { floor = "grass", walls = { "forest", "hedge" }, cap = false, low = 14, high = 24, seed = 89, facade = woods })
		local b = Builder.new({ bounds = { -118, -98, 118, 98 }, theme = t })
		b:open(-108, -88, 108, 88)
		b:finish()
		local walls = { "logGreen", "logBlue", "log", "brick", "logDark", "plaster" }
		local function lane(x, z, w, d)
			b:box(x, 0, z, w, 0.07, d, "dirt", { collide = false, shadow = false })
		end
		-- дача: домик с верандой, теплица, грядки, туалет, забор с калиткой
		local function plot(x, z, face, k, bare)
			house(b, x - 11, z - 8, x + 11, z + 8, { h = 9, wall = walls[k % #walls + 1], gable = 6 + k % 2 * 2, roof = if k % 2 == 0 then "roofRed" else "roofGreen", trim = "log", step = 7,
				doors = { [if face > 0 then "s" else "n"] = { x - 6 }, [if face > 0 then "n" else "s"] = { x + 6 }, e = if k % 2 == 0 then { z } else nil }, inner = { { x, z - 8, x, z + 8, { z + face * 4 } } } })
			sofa(b, x - 7, z - face * 5.4, if face > 0 then 180 else 0, "sofa")
			desk(b, x + 7, z - face * 3, 4, 3)
			if not bare then
				local gx = x + 19
				b:box(gx, 0, z - face * 1, 7, 0.4, 12, "bedSoil", { collide = false })
				b:box(gx - 3.5, 0, z - face * 1, 0.3, 6, 12, "film")
				b:box(gx + 3.5, 0, z - face * 1, 0.3, 6, 12, "film")
				b:box(gx, 6, z - face * 1, 7.4, 0.3, 12.4, "film", { name = "Roof" })
			end
			for i = 0, 2 do
				b:box(x - 17, 0, z - 5 + i * 5, 7, 0.7, 3, "bedSoil", { collide = false })
				b:box(x - 17, 0.7, z - 5 + i * 5, 6.4, 1 + hash(x, i) * 1.4, 2, "leaf2", { collide = false })
			end
			b:box(x + 9, 0, z - face * 13, 4, 7.4, 4, "planks")
			b:box(x + 9, 7.4, z - face * 13, 5, 0.4, 5, "roofRed", { rx = 6 })
			local fz = z + face * 13
			fence(b, x - 22, fz, x + 22, fz, 5, "fence", { { x - 9, x - 3 }, { x + 11, x + 15 } })
			b:box(x + 1, 0, z + face * 10.6, 3, 3, 1.6, "log") -- поленница
		end
		plot(-58, 30, -1, 0)
		plot(0, 34, -1, 1)
		plot(56, 30, -1, 2)
		plot(-58, -28, 1, 3)
		plot(0, -34, 1, 4)
		plot(58, -28, 1, 5)
		lane(0, 0, 212, 14)
		lane(-30, 0, 8, 170)
		lane(29, 0, 8, 170)
		b:zone("HoldZone", 0, 0, 28, 20, 0.08, nil, "yellow")
		-- колодец и магазинчик на перекрёстке
		b:box(6, 0, 2, 4, 3.2, 4, "log")
		b:box(6, 6.6, 2, 5.6, 0.4, 5.6, "roofRed", { rx = 14 })
		b:box(4, 0, 2, 0.4, 6.6, 0.4, "log")
		b:box(8, 0, 2, 0.4, 6.6, 0.4, "log")
		-- точка А: сторожка и баня у пруда
		b:zone("SiteA", -86, -62, 22, 20, 0.08, "A")
		house(b, -104, -84, -76, -74, { h = 9, wall = "logDark", gable = 5, roof = "roofGreen", trim = "log", step = 8, doors = { s = { -96, -82 } }, inner = { { -90, -84, -90, -74, { -78 } } } })
		b:box(-98, 0, -52, 14, 0.05, 14, "water", { collide = false, liquid = "Water" })
		b:box(-78, 0, -52, 4, 5, 8, "log")
		-- точка Б: железнодорожная платформа
		b:zone("SiteB", 86, -62, 22, 20, 0.08, "Б")
		for _, z in { -78, -74 } do
			b:box(60, 0.3, z, 96, 0.5, 0.4, "rail", { collide = false })
		end
		for x = 14, 106, 4 do
			b:box(x, 0, -76, 1, 0.3, 7, "logDark", { collide = false, shadow = false })
		end
		b:box(92, 0, -76, 24, 11, 7, "green") -- вагон электрички
		b:box(92, 6, -72.3, 20, 2.6, 0.2, "win", { collide = false })
		b:box(96, 0, -50, 12, 8, 7, "plasterB")
		b:box(96, 8, -50, 13, 0.6, 8.4, "roof")
		b:box(96, 6, -46.2, 9, 1.6, 0.3, "blue", { collide = false, text = { "КАССА · 47 км", "Both", { 255, 255, 255 } } })
		cover(b, { { "crates", 80, -52, 10 }, { "bags", 76, -72, 0 }, { "drum", 70, -60, 0, "Fuel" }, { "car", -66, -58, 20, "blue" }, { "crates", -92, -66, 7 }, { "drum", -72, -72, 0, "Water" }, { "car", -18, 2, 86, "white" }, { "car", 22, -3, 100, "red" }, { "bags", -44, -4, 90 }, { "bags", 46, 4, 90 }, { "car", 70, 2, 88, "green" }, { "truck", -78, -1, 90, "orange" }, { "bags", 98, 6, 90 }, { "bags", -98, 14, 0 }, { "car", 29, 56, 4, "steel" }, { "car", -30, 62, 176, "rust" }, { "crates", -88, 52, 12 }, { "crates", 88, 56, 10 }, { "bags", -30, -58, 0 }, { "bags", 29, -56, 0 }, { "crates", 98, 28, 4 }, { "crates", -100, -14, 5 }, { "wall", -14, 62, 0, "fence" }, { "wall", 12, 62, 0, "fence" }, { "wall", -8, -62, 0, "fence" }, { "wall", 10, -58, 0, "fence" }, { "wall", -44, 72, 90, "fence" }, { "wall", 44, 72, 90, "fence" }, { "wall", -46, -72, 90, "fence" }, { "wall", 44, -58, 90, "fence" } })
		trees(b, { { -36, 20 }, { 38, 22 }, { 34, -46 }, { -36, -44 }, { -84, 24 }, { 86, 20 }, { -24, 50 }, { 24, 46 }, { 78, -16 }, { -84, -20 }, { -64, 56 }, { 62, 56 }, { -100, 70 }, { 100, 74 }, { 64, 80 }, { -60, -82 }, { 22, 84 }, { -104, 40 } }, "leaf2", "leaf")
		posts(b, { { -24, 10 }, { 24, -10 }, { -70, 9 }, { 70, -9 }, { -34, 48 }, { 34, 60 }, { -36, -62 }, { 36, -66 }, { 98, 44 }, { -98, -36 } }, { h = 16, range = 38, power = 1.5, color = { 255, 214, 156 } })
		b:spawns("SpawnT", 0, 76, 0, 5, 2, 4.8)
		b:spawns("SpawnG", -4, -76, 180, 5, 2, 4.8)
		return b
	end

	-- ТОРГОВЫЙ ЦЕНТР --------------------------------------------------------------------------------------
	function Maps.Mall()
		local t = theme({ marble = { { 196, 192, 182 }, "Marble" }, shop = { { 226, 224, 216 }, "SmoothPlastic" }, neonA = { { 255, 92, 120 }, "Neon" }, neonB = { { 90, 200, 255 }, "Neon" } }, { floor = "asphalt", low = 28, high = 46, seed = 97, facade = blocks })
		local b = Builder.new({ bounds = { -122, -100, 122, 100 }, theme = t })
		b:open(-112, -90, 112, 90)
		b:finish()
		-- здание: галерея крестом, атриум посередине, магазины по углам
		house(b, -72, -44, 72, 40, { h = 15, wall = "panel2", partition = "shop", floor = "marble", step = 12, doorWide = 8, lampGap = 24, lampColor = { 240, 244, 255 }, roof = "roof",
			doors = { n = { -36, 0, 36 }, s = { -36, 0, 36 }, w = { -2 }, e = { -2 } },
			inner = {
				{ -72, -14, -18, -14, { -58, -30 } }, { 18, -14, 72, -14, { 30, 58 } },
				{ -72, 10, -18, 10, { -58, -30 } }, { 18, 10, 72, 10, { 30, 58 } },
				{ -18, -44, -18, -14, { -24 } }, { 18, -44, 18, -14, { -34 } }, { -18, 10, -18, 40, { 30 } }, { 18, 10, 18, 40, { 20 } },
				{ -46, -44, -46, -14, { -34 } }, { 46, -44, 46, -14, { -24 } }, { -46, 10, -46, 40, { 20 } }, { 46, 10, 46, 40, { 30 } },
			} })
		b:zone("HoldZone", 0, -2, 28, 22, 0.14, nil, "yellow")
		-- фонтан и киоски в атриуме
		b:box(0, 0.14, -2, 9, 1.6, 9, "marble")
		b:box(0, 1.75, -2, 7.6, 0.1, 7.6, "water", { collide = false, liquid = "Water" })
		b:box(0, 1.7, -2, 1.6, 4, 1.6, "marble")
		for _, s in { -1, 1 } do
			b:box(s * 44, 0.14, -2, 7, 3.4, 5, if s > 0 then "teal" else "red")
			b:box(s * 44, 7, -2, 8, 0.4, 6, if s > 0 then "neonB" else "neonA", { collide = false })
			b:box(s * 47.3, 3.5, -4.3, 0.3, 3.5, 0.3, "steel")
			b:box(s * 40.7, 3.5, 0.3, 0.3, 3.5, 0.3, "steel")
			bench(b, s * 26, s * 4 - 2, true)
			bench(b, s * 62, -s * 4 - 2, true)
			b:box(s * 14, 0.14, -12, 2.4, 14.8, 2.4, "marble")
			b:box(s * 14, 0.14, 8, 2.4, 14.8, 2.4, "marble")
			for _, z in { -36, 32 } do
				for i = 0, 1 do -- вешалки и стеллажи
					b:box(s * (28 + i * 8), 0.14, z, 1.6, 5, 9, if i == 0 then "wood" else "white")
					b:box(s * (54 + i * 8), 0.14, z, 1.6, 5, 9, if i == 0 then "teal" else "sofa")
				end
				desk(b, s * 34, z + (if z < 0 then 14 else -14), 7, 2.4, "white")
				desk(b, s * 62, z + (if z < 0 then 14 else -14), 7, 2.4, "white")
			end
		end
		local signs = { { -44, -13, "ОБУВЬ", "neonA" }, { 44, -13, "ТЕХНИКА", "neonB" }, { -44, 9, "ДЕТСКИЙ МИР", "neonB" }, { 44, 9, "КНИГИ", "neonA" } }
		for _, s in signs do
			b:box(s[1], 9.6, s[2], 18, 2.4, 0.4, "dark", { collide = false, text = { s[3], "Both", { 255, 236, 214 } } })
			b:box(s[1], 9.1, s[2], 18, 0.3, 0.5, s[4], { collide = false, shadow = false })
		end
		b:box(0, 12, 41.2, 40, 4, 0.6, "red", { collide = false, text = { "ТЦ «ГОРИЗОНТ»", "Both", { 255, 255, 255 } } })
		b:box(0, 12, -45.2, 40, 4, 0.6, "red", { collide = false, text = { "ТЦ «ГОРИЗОНТ»", "Both", { 255, 255, 255 } } })
		-- точка А: разгрузка, точка Б: крытая стоянка
		b:zone("SiteA", -92, -58, 24, 20, 0.05, "A")
		cover(b, { { "box", -104, -42, 90, "blue" }, { "truck", -92, -74, 90, "white" }, { "crates", -82, -52, 8 }, { "crates", -100, -60, 14 }, { "drum", -76, -66, 0, "Oil" }, { "bags", -94, -34 } })
		b:zone("SiteB", 92, -58, 24, 20, 0.05, "Б")
		b:box(92, 11, -62, 36, 0.8, 34, "seam", { name = "Roof" })
		for _, x in { 78, 106 } do
			for _, z in { -76, -48 } do
				b:box(x, 0, z, 2, 11, 2, "concrete")
			end
		end
		b:lamp(92, 10.4, -62, { w = 5, d = 1.4, range = 36, power = 1.6, color = { 226, 238, 255 }, mat = "glowCold" })
		cover(b, { { "car", 82, -70, 4, "blue" }, { "car", 102, -66, 176, "steel" }, { "crates", 84, -50, 9 }, { "bags", 96, -40 } })
		parking(b, -60, 58, "x", { "white", false, "red", "grey", false, "teal" })
		parking(b, 60, 58, "x", { false, "blue", "yellow", false, "white", "rust" }, 180)
		parking(b, 0, -62, "x", { "steel", false, "green", false, "red" })
		cover(b, { { "bags", -90, 0, 90 }, { "bags", 90, 4, 90 }, { "car", -98, 18, 2, "yellow" }, { "car", 98, 20, 178, "red" }, { "block", -88, 34, 90 }, { "block", 88, 38, 90 }, { "wall", 0, 54, 0, "panel" }, { "wall", 0, -76, 0, "panel" }, { "block", -40, -58, 90 }, { "block", 44, -60, 90 }, { "crates", -24, 50, 10 }, { "crates", 24, 52, 16 }, { "wall", -20, 70, 0, "panel" }, { "wall", 20, 70, 0, "panel" }, { "wall", -14, -72, 0, "panel" }, { "wall", 14, -72, 0, "panel" }, { "wall", -40, 76, 90, "panel" }, { "wall", 40, 76, 90, "panel" }, { "wall", -36, -76, 90, "panel" }, { "wall", 38, -76, 90, "panel" } })
		trees(b, { { -84, 52 }, { 84, 54 }, { -104, 70 }, { 104, 72 }, { -80, -20 }, { 82, -22 }, { -60, -56 }, { 62, -58 }, { -84, 78 }, { 84, 80 } })
		posts(b, { { -40, 66 }, { 40, 48 }, { 0, 62 }, { -82, 22 }, { 82, 26 }, { -56, -72 }, { 60, -74 }, { 22, -54 }, { -80, -40 }, { -98, 50 }, { 98, 52 } })
		b:spawns("SpawnT", 0, 80, 0, 5, 2, 5)
		b:spawns("SpawnG", 0, -82, 180, 5, 2, 5)
		return b
	end

	-- КОМБИНАТ (15 на 15) -----------------------------------------------------------------------------------
	function Maps.Plant()
		local t = theme({ tank = { { 176, 178, 172 }, "Metal" }, tankR = { { 152, 96, 66 }, "CorrodedMetal" }, slag = { { 98, 90, 84 }, "Ground" }, shed = { { 116, 128, 132 }, "CorrodedMetal" }, stripe = { { 226, 178, 44 }, "SmoothPlastic" } }, { floor = "slag", low = 30, high = 58, seed = 101, chunk = 20, walls = { "brick", "panel2", "shed" }, facade = blocks })
		local b = Builder.new({ bounds = { -174, -130, 174, 130 }, theme = t })
		b:open(-164, -120, 164, 120)
		b:finish()
		for _, z in { -66, 0, 66 } do
			road(b, 0, z, 324, 16, "x")
		end
		for _, x in { -120, -40, 40, 120 } do
			road(b, x, 0, 14, 236)
		end
		-- цех: стены с воротами, станки, кран-балка
		local function shop(x1, z1, x2, z2, wall, label, k)
			local cx, cz = (x1 + x2) / 2, (z1 + z2) / 2
			house(b, x1, z1, x2, z2, { h = 17, wall = wall, floor = "concrete", step = 13, doorWide = 9, lampGap = 24, roof = "roof", lampColor = { 226, 238, 255 }, doors = { n = { x1 + 12, cx }, s = { cx, x2 - 12 }, w = { cz + 5 }, e = { cz - 5 } } })
			b:box(cx, 12.4, cz, x2 - x1 - 3, 1.4, 2, "stripe", { collide = false })
			b:box(cx + 6, 6.6, cz, 0.3, 6, 0.3, "dark", { collide = false })
			b:box(cx + 6, 5.6, cz, 3, 1.4, 3, "stripe", { collide = false })
			for i = 0, 3 do
				local x = x1 + 9 + i * (x2 - x1 - 18) / 3
				b:box(x, 0.14, cz + (if (i + k) % 2 == 0 then -8 else 8), 5, 4 + hash(x, i) * 2, 7, if i % 2 == 0 then "teal" else "green")
				b:box(x, 4, cz + (if (i + k) % 2 == 0 then -8 else 8), 2, 3.4, 2, "dark")
			end
			b:crate(cx - 8, cz + 3, 4.4, { ry = 9 })
			b:crate(cx + 12, cz - 4, 4.2, { ry = 4 })
			b:box(cx, 13.6, z2 + 0.7, 26, 2.6, 0.4, "blue", { collide = false, text = { label, "Both", { 255, 255, 255 } } })
		end
		shop(-110, 14, -50, 50, "brick", "ЦЕХ № 1", 0)
		shop(50, -50, 110, -14, "brick2", "ЦЕХ № 2", 1)
		shop(-32, 76, 32, 100, "shed", "СКЛАД", 1)
		shop(-32, -100, 32, -76, "shed", "РЕМОНТНЫЙ", 0)
		cover(b, { { "wall", 0, 52, 0, "shed" }, { "wall", 0, -52, 0, "shed" } })
		-- центр: резервуары в обваловке и эстакада труб
		b:zone("HoldZone", 0, 0, 30, 28, 0.08, nil, "yellow")
		for _, s in { -1, 1 } do
			for _, z in { -30, 30 } do
				b:box(s * 20, 0, z, 20, 16, 16, if s == z / 30 then "tank" else "tankR", { rz = 90, shape = "Cylinder", liquid = if s > 0 then "Fuel" else "Water" })
				b:box(s * 20, 20, z, 0.6, 17, 17, "seam", { rz = 90, shape = "Cylinder", collide = false })
			end
			b:pipe(0, 17, s * 13, 300, 2, "x", nil, "pipeRed")
			b:pipe(0, 19.6, s * 13, 300, 1.4, "x", nil, "grey")
			for x = -140, 140, 28 do
				b:box(x, 0, s * 13, 1.4, 17, 1.4, "steel")
				b:box(x, 16, s * 13, 5, 1, 4, "steel", { collide = false })
			end
		end
		-- точка А: погрузочная эстакада, точка Б: котельная с трубами
		b:zone("SiteA", -84, -88, 26, 22, 0.08, "A")
		for i = 0, 2 do
			b:container(-108 + i * 24, -110, "x", if i % 2 == 0 then "blue" else "orange")
		end
		b:container(-108, -90, "z", "rust")
		b:container(-60, -84, "z", { "green", "blue" }, 2)
		b:truck(-84, -74, 92, "orange", "cloth")
		cover(b, { { "crates", -94, -98, 9 }, { "crates", -76, -94, 20 }, { "bags", -100, -74, 0 }, { "drum", -70, -104, 0, "Fuel" } })
		b:zone("SiteB", 84, -88, 26, 22, 0.08, "Б")
		house(b, 62, -116, 108, -104, { h = 14, wall = "brick", floor = "concrete", step = 14, doorWide = 7, doors = { s = { 74, 98 }, w = { -110 } } })
		for _, x in { 72, 98 } do
			b:box(x, 26, -112, 34, 6, 6, "brick", { rz = 90, shape = "Cylinder" })
			b:box(x, 44, -112, 3, 6.6, 6.6, "red", { rz = 90, shape = "Cylinder", collide = false })
		end
		b:pipe(85, 9, -102, 46, 1.6, "x", "Water", "pipeRed")
		cover(b, { { "crates", 94, -96, 12 }, { "box", 108, -84, 90, "red" }, { "truck", 66, -86, 4, "blue" }, { "bags", 84, -74 }, { "drum", 76, -100, 0, "Oil" } })
		-- проходная и столовая
		house(b, 56, 20, 104, 46, { h = 11, wall = "plaster", floor = "hall", step = 9, levels = 1, doors = { n = { 68, 92 }, s = { 80 }, w = { 33 }, e = { 33 } }, inner = { { 56, 33, 104, 33, { 62, 86 } }, { 80, 20, 80, 33, { 26 } } } })
		b:box(80, 9, 19.2, 20, 2, 0.4, "red", { collide = false, text = { "СТОЛОВАЯ", "Both", { 255, 240, 214 } } })
		house(b, -104, -46, -56, -20, { h = 11, wall = "plasterG", floor = "hall", step = 9, levels = 1, doors = { s = { -92, -68 }, n = { -80 }, w = { -33 }, e = { -33 } }, inner = { { -104, -33, -56, -33, { -98, -74 } }, { -80, -33, -80, -20, { -26 } } } })
		b:box(-80, 9, -19.2, 24, 2, 0.4, "blue", { collide = false, text = { "ЗАВОДОУПРАВЛЕНИЕ", "Both", { 255, 255, 255 } } })
		for _, x in { 62, 74, 88, 98 } do
			desk(b, x, 40, 3, 6, "white")
			desk(b, -x, -40, 3, 6, "wood")
		end
		-- железная дорога с цистернами вдоль западного и восточного края
		for _, s in { -1, 1 } do
			for _, d in { -2.4, 2.4 } do
				b:box(s * 148 + d, 0.2, 0, 0.4, 0.5, 220, "rust", { collide = false })
			end
			for i, z in { -70, -30, 24, 74 } do
				b:box(s * 148, 2.4, z, 26, 8, 8, if i % 2 == 0 then "tankR" else "dark", { ry = 90, shape = "Cylinder", liquid = if i % 2 == 0 then "Fuel" else nil })
				b:box(s * 148, 0.8, z, 6, 1.6, 24, "dark")
			end
		end
		cover(b, { { "truck", -40, 24, 4, "steel" }, { "truck", 40, -24, 176, "orange" }, { "car", -120, 34, 2, "white" }, { "car", 120, -30, 180, "blue" }, { "crates", -120, -20, 9 }, { "crates", 122, 24, 14 }, { "bags", -40, -30, 90 }, { "bags", 40, 32, 90 }, { "bags", -20, 62, 0 }, { "bags", 22, -60, 0 }, { "crates", -70, 66, 12 }, { "crates", 74, 64, 4 }, { "crates", -76, -60, 4 }, { "crates", 80, -62, 11 }, { "box", 60, 82, 0, "teal" }, { "box", -60, 82, 0, "red" }, { "box", 90, 92, 90, "blue" }, { "box", -92, 94, 90, "rust" }, { "bags", 120, 74, 0 }, { "bags", -120, 76, 0 }, { "block", 0, 56 }, { "block", 0, -56 }, { "block", -120, -62, 90 }, { "block", 120, -66, 90 }, { "car", 26, 6, 60, "green" }, { "car", -26, -6, 240, "rust" }, { "bags", -110, 4, 90 }, { "bags", 110, -4, 90 }, { "crates", 122, 98, 6 }, { "crates", -122, 102, 6 }, { "block", -40, 92, 90 }, { "block", 40, -90, 90 }, { "wall", -44, 108, 90 }, { "wall", 44, 108, 90 }, { "wall", -44, -108, 90 }, { "wall", 44, -108, 90 } })
		for _, x in { -130, -78, -8, 48, 112 } do
			for _, z in { -58, 8, 58 } do
				b:post(x, z, { h = 19, range = 44, power = 1.9, color = { 226, 238, 255 } })
			end
		end
		b:spawns("SpawnT", 0, 110, 0, 8, 2, 4.8)
		b:spawns("SpawnG", 0, -110, 180, 8, 2, 4.8)
		return b
	end

	-- ПЕРЕДОВАЯ (20 на 20) --------------------------------------------------------------------------------
	function Maps.Front()
		local t = theme({ mud = { { 92, 76, 58 }, "Mud" }, mud2 = { { 74, 62, 50 }, "Ground" }, ash = { { 62, 58, 54 }, "Slate" }, burnt = { { 44, 40, 38 }, "Wood" }, ruin = { { 128, 92, 78 }, "Brick" }, ruin2 = { { 150, 146, 136 }, "Concrete" }, dry = { { 134, 122, 78 }, "Grass" }, cross = { { 92, 70, 48 }, "Wood" } }, { floor = "dry", walls = { "forest", "hedge" }, cap = false, low = 12, high = 22, seed = 107, chunk = 24, facade = woods })
		local b = Builder.new({ bounds = { -200, -150, 200, 150 }, theme = t })
		b:open(-190, -140, 190, 140)
		b:finish()
		-- бруствер: земляной вал с мешками поверху; между двумя валами — ход сообщения
		local function bank(x, z, len, ry, h)
			b:box(x, 0, z, len, h or 3.6, 4.4, "mud", { ry = ry })
			b:box(x, h or 3.6, z, len - 1, 0.9, 1.8, "bag", { ry = ry })
		end
		local function trench(z, face)
			for i = -5, 5 do
				local x = i * 30 + (if face > 0 then 6 else -6)
				local jog = if i % 2 == 0 then 0 else 7 * face
				bank(x, z + jog, 23, 0)
				bank(x + 3, z + jog + face * 12, 19, 0, 3)
				b:box(x, 0, z + jog + face * 6, 28, 0.12, 7, "mud2", { collide = false, shadow = false })
				b:box(x, 0.1, z + jog + face * 6, 22, 0.14, 2.4, "planks", { collide = false, shadow = false })
				if i % 3 == 0 then -- блиндаж
					b:box(x + 14, 0, z + jog + face * 16, 1.6, 7.4, 12, "log")
					b:box(x + 28, 0, z + jog + face * 16, 1.6, 7.4, 12, "log")
					b:box(x + 21, 0, z + jog + face * 21.4, 14, 7.4, 1.6, "log")
					b:box(x + 21, 7.4, z + jog + face * 16, 18, 2.4, 15, "mud", { name = "Roof" })
					b:lamp(x + 21, 7, z + jog + face * 16, { w = 1, d = 0.6, range = 16, power = 1, color = { 255, 190, 120 } })
					b:crate(x + 25, z + jog + face * 18, 3)
				end
			end
		end
		trench(72, 1)
		trench(-72, -1)
		-- воронки: кольцо выброшенной земли и лужа
		local function crater(x, z, r)
			b:box(x, 0, z, 0.1, r * 2, r * 2, "ash", { rz = 90, shape = "Cylinder", collide = false, shadow = false })
			for i = 0, 5 do
				local a = i * 60 + x * 7
				b:box(x + math.cos(math.rad(a)) * r, -0.6, z - math.sin(math.rad(a)) * r, 2.6, 1.7, r * 0.95, "mud2", { ry = a, collide = false })
			end
			if hash(x, z, 4) > 0.5 then
				b:box(x, 0.06, z, 0.08, r, r, "water", { rz = 90, shape = "Cylinder", collide = false, shadow = false })
			end
		end
		for i = 0, 33 do
			local x, z = hash(i, 3, 1) * 340 - 170, hash(i, 8, 2) * 110 - 55
			crater(x, z, 4 + hash(i, 5) * 5)
		end
		-- высота в центре: ступенчатый холм с бетонным дотом
		for i = 0, 2 do
			b:box(0, i * 0.8, 0, 62 - i * 9, 0.8, 50 - i * 8, "mud")
		end
		b:zone("HoldZone", 0, 0, 40, 32, 2.4, nil, "yellow")
		b:wall(-12, -8, 12, -8, 8, 2, "ruin2", { { 3, 8, 3.4, 5.4 }, { 14, 19, 0, 7.4 } }, 2.4)
		b:wall(-12, 8, 12, 8, 8, 2, "ruin2", { { 5, 10, 0, 7.4 }, { 16, 21, 3.4, 5.4 } }, 2.4)
		b:wall(-12, -8, -12, 8, 8, 2, "ruin2", { { 5, 11, 3.4, 5.4 } }, 2.4)
		b:wall(12, -8, 12, 8, 8, 2, "ruin2", { { 5, 11, 3.4, 5.4 } }, 2.4)
		b:box(0, 10.4, 0, 28, 2, 20, "ruin2", { name = "Roof" })
		b:lamp(0, 10, 0, { range = 20, power = 0.9, color = { 255, 190, 120 } })
		b:sandbags(-18, 0, 10, 90, 3)
		b:sandbags(18, 0, 10, 90, 3)
		-- сгоревшая деревня: трубы и куски стен
		local function ruin(x, z, k)
			b:box(x, 0, z, 26, 0.12, 20, "ash", { collide = false, shadow = false })
			b:wall(x - 13, z - 10, x + 13, z - 10, 5 + k % 3 * 2, 1, "ruin", { { 4, 9, 0, 99 }, { 16, 20, 3, 99 } })
			b:wall(x - 13, z + 10, x + 13, z + 10, 4 + k % 2 * 3, 1, "ruin", { { 9, 15, 0, 99 } })
			b:wall(x - 13, z - 10, x - 13, z + 10, 7, 1, "ruin", { { 6, 10, 3, 99 } })
			b:wall(x + 13, z - 10, x + 13, z + 10, 4, 1, "ruin", { { 10, 15, 0, 99 } })
			b:box(x + 4, 0, z, 4, 4.4, 4, "ruin2")
			b:box(x + 4, 4.4, z, 2, 10, 2, "ruin")
			b:box(x - 5, 1.6, z + 2, 16, 0.8, 1, "burnt", { ry = 30 + k * 20, rz = 9, collide = false })
			b:box(x - 2, 0, z - 6, 12, 1, 1, "burnt", { ry = k * 40, collide = false })
		end
		for i, p in { { -110, -26 }, { -62, 24 }, { -132, 26 }, { 62, -24 }, { 112, 26 }, { 134, -26 }, { -58, -30 }, { 60, 30 } } do
			ruin(p[1], p[2], i)
		end
		-- разбитая техника, ежи, деревья без листвы
		local function hulk(x, z, ry)
			b:box(x, 0.8, z, 11, 3.6, 20, "rust", { ry = ry })
			b:box(x, 0, z, 13, 2.8, 21, "ash", { ry = ry })
			b:box(x, 4.4, z, 8, 2.8, 8, "rust", { ry = ry + 24 })
			b:box(x + 3, 5.2, z - 9, 1, 1, 13, "dark", { ry = ry + 24, rx = -7, collide = false })
		end
		hulk(-30, -50, 40)
		hulk(36, 52, 210)
		hulk(-150, 0, 80)
		hulk(152, 6, 260)
		hulk(-92, 56, 15)
		hulk(94, -56, 190)
		for i = 0, 13 do -- противотанковые ежи
			local x = -168 + i * 26
			local z = if i % 2 == 0 then 48 else -48
			for _, r in { { 45, 0 }, { -45, 0 }, { 0, 45 } } do
				b:box(x, 1.4, z, 0.7, 6, 0.7, "rust", { rx = r[1], rz = r[2] + 45, collide = false })
			end
			b:box(x, 0, z, 2.6, 3, 2.6, "invisible", { t = 1 })
		end
		for i = 0, 25 do
			local x, z = hash(i, 11) * 360 - 180, hash(i, 13) * 200 - 100
			if math.abs(z) < 62 and math.abs(x) > 40 then
				b:box(x, 0, z, 1.2, 9 + hash(i, 2) * 9, 1.2, "burnt", { rz = hash(i, 4) * 10 - 5 })
				b:box(x + 1.6, 8, z, 4, 0.5, 0.5, "burnt", { rz = 30, collide = false })
			end
		end
		cover(b, { { "truck", -100, 112, 90, "green" }, { "truck", 104, 116, 88, "green" }, { "truck", 100, -112, 270, "green" }, { "truck", -104, -116, 272, "green" }, { "crates", -60, 108, 9 }, { "crates", 58, 106, 4 }, { "crates", 60, -106, 9 }, { "crates", -58, -108, 4 }, { "bags", -40, 58, 20 }, { "bags", 50, 60, -20 }, { "bags", -46, -58, -14 }, { "bags", 40, -58, 14 }, { "bags", -170, 30, 90 }, { "bags", 170, -30, 90 }, { "drum", 70, 112, 0, "Fuel" }, { "drum", -70, -112, 0, "Fuel" }, { "car", -160, -44, 30, "rust" }, { "car", 162, 40, 210, "rust" }, { "block", -28, 36 }, { "block", 28, -36 } })
		-- палатки у баз
		for _, s in { -1, 1 } do
			for _, x in { -40, -14, 14, 40 } do
				b:box(x, 0, s * 116, 14, 6.6, 0.4, "cloth")
				b:box(x, 6.6, s * 119, 15, 0.4, 7.4, "cloth", { rx = s * 16, name = "Roof" })
			end
			bank(0, s * 104, 60, 0, 6)
		end
		-- ров за западной окраиной: туда свозят погибших. Рядом крест и доска
		b:zone("Grave", -170, -112, 26, 18, 0, nil, "mud2")
		for _, s in { -1, 1 } do
			b:box(-170, 0, -112 + s * 11, 32, 2.6, 4, "mud", { rx = s * 14 })
			b:box(-170 + s * 15, 0, -112, 4, 2.6, 22, "mud", { rz = -s * 14 })
		end
		b:box(-170, 0, -112, 28, 0.1, 20, "mud2", { collide = false, shadow = false })
		b:box(-152, 0, -102, 0.8, 12, 0.8, "cross")
		b:box(-152, 8.6, -102, 6, 0.8, 0.8, "cross")
		b:box(-140, 0, -100, 0.6, 5, 0.6, "cross")
		b:box(-128, 0, -100, 0.6, 5, 0.6, "cross")
		b:box(-134, 4, -100, 15, 5, 0.4, "planks", { collide = false, name = "Epitaph", text = { "ЗДЕСЬ НЕТ НИ СВОИХ, НИ ЧУЖИХ", "Both", { 40, 30, 22 } } })
		posts(b, { { -80, 96 }, { 80, 96 }, { -80, -96 }, { 80, -96 }, { 0, 98 }, { 0, -98 } }, { h = 13, range = 34, power = 1.2, color = { 255, 200, 140 } })
		for _, p in { { -62, 24 }, { 112, 26 }, { -30, -50 } } do
			b:box(p[1] + 5, 0.2, p[2] + 5, 2, 0.5, 2, "glowRed", { collide = false, shadow = false, light = { 26, 1.6, { 255, 130, 60 } } })
		end
		b:spawns("SpawnT", 0, 128, 0, 10, 2, 5)
		b:spawns("SpawnG", 0, -128, 180, 10, 2, 5)
		return b
	end

	-- ДУЭЛЬ: ПАРКИНГ -----------------------------------------------------------------------------------
	function Maps.Parking()
		local t = theme({ slab = { { 122, 122, 120 }, "Concrete" }, stripe = { { 226, 178, 44 }, "SmoothPlastic" } }, { floor = "slab", ceil = "slab", low = 16, high = 18, seed = 113 })
		local b = Builder.new({ bounds = { -52, -42, 52, 42 }, theme = t })
		b:open(-44, -34, 44, 34, { roof = 13, cap = 15, plain = true })
		b:finish()
		for _, x in { -30, -10, 10, 30 } do
			for _, z in { -18, 0, 18 } do
				b:box(x, 0, z, 2.4, 13, 2.4, "concrete")
				b:box(x, 0, z, 2.6, 2, 2.6, "stripe", { collide = false })
			end
		end
		parking(b, -20, -26, "x", { "blue", false, "white" })
		parking(b, 20, 26, "x", { "red", false, "steel" }, 180)
		cover(b, { { "car", -20, 6, 80, "rust" }, { "car", 20, -6, 262, "teal" }, { "crates", -38, -4, 10 }, { "crates", 36, 4, 8 }, { "block", 0, -10 }, { "block", 0, 10 }, { "drum", -40, 14, 0, "Oil" }, { "drum", 40, -14, 0, "Water" } })
		b:pipe(0, 11, -10, 86, 1.2, "x", "Water", "pipeRed")
		b:pipe(0, 11.4, 12, 86, 0.9, "x", nil, "grey")
		b:wall(-20, -14, 20, -14, 8, 1, "concrete", { { 6, 12, 0, 99 }, { 26, 32, 0, 99 } })
		b:wall(-20, 14, 20, 14, 8, 1, "concrete", { { 8, 14, 0, 99 }, { 28, 34, 0, 99 } })
		for _, x in { -32, 0, 32 } do
			for _, z in { -24, 0, 24 } do
				b:lamp(x, 12.5, z, { w = 5, d = 0.8, range = 24, power = 1.1, color = { 214, 236, 255 }, mat = "glowCold" })
			end
		end
		b:zone("HoldZone", 0, 0, 14, 12, 0.02, nil, "yellow")
		b:spawns("SpawnT", 38, 29, 0, 2, 1, 5)
		b:spawns("SpawnG", -38, -29, 180, 2, 1, 5)
		return b
	end

	-- ДУЭЛЬ: КРЫША ---------------------------------------------------------------------------------------
	function Maps.Rooftop()
		local t = theme({ tar = { { 74, 74, 78 }, "Asphalt" }, vent = { { 168, 172, 174 }, "Metal" } }, { floor = "tar", low = 4, high = 4.4, seed = 127, cap = "seam", walls = { "brick2" } })
		local b = Builder.new({ bounds = { -52, -44, 52, 44 }, theme = t })
		b:open(-46, -38, 46, 38, { plain = true })
		b:finish()
		for _, s in { -1, 1 } do -- за парапет не вывалиться
			b:box(s * 46.5, 4, 0, 1, 30, 78, "invisible")
			b:box(0, 4, s * 38.5, 94, 30, 1, "invisible")
		end
		-- соседние дома вокруг, чтобы высота чувствовалась
		for i = 0, 9 do
			local a = i / 10 * math.pi * 2
			local x, z, h = math.cos(a) * (110 + i % 3 * 20), math.sin(a) * (100 + i % 2 * 24), 10 + hash(i, 4) * 34
			b:box(x, -60, z, 40, 60 + h, 30, if i % 2 == 0 then "panel" else "panel3", { name = "Building", collide = false })
			for w = 0, 5 do
				b:box(x + (w - 2.5) * 6, h - 8, z + (if z > 0 then -15.1 else 15.1), 3, 4, 0.2, if hash(i, w) > 0.5 then "winLit" else "win", { collide = false, shadow = false })
			end
		end
		house(b, -12, -9, 12, 9, { h = 9, wall = "brick2", floor = "concrete", step = 9, doors = { s = { -5 }, n = { 5 } }, inner = { { 0, -9, 0, 9, { 0 } } }, roof = "roof" })
		for _, p in { { -28, -14, 8, 5, 6 }, { 28, 14, 8, 5, 6 }, { -26, 18, 6, 4, 10 }, { 26, -18, 6, 4, 10 }, { -38, 4, 4, 3.4, 8 }, { 38, -4, 4, 3.4, 8 } } do
			b:box(p[1], 0, p[2], p[3], p[4], p[5], "vent")
			b:box(p[1], p[4], p[2], p[3] * 0.6, 0.6, p[5] * 0.6, "dark")
		end
		for _, s in { -1, 1 } do
			b:pipe(s * 20, 2, s * -2, 26, 1.4, "z", "Water", "pipe")
			b:box(s * 16, 0, s * 28, 10, 6, 2, "brick2")
			b:box(s * -8, 0, s * 24, 2, 5, 10, "brick2")
			b:box(s * 42, 0, s * 30, 0.4, 16, 0.4, "steel")
			b:box(s * 42, 13, s * 30, 6, 0.3, 0.3, "steel", { collide = false })
			b:box(s * 42, 11, s * 30, 4.4, 0.3, 0.3, "steel", { collide = false })
			bench(b, s * 30, s * -30, true)
			b:crate(s * 6, s * 32, 3.6, { ry = 12 })
		end
		b:box(0, 9.9, 0, 22, 7, 0.6, "red", { text = { "ГОРИЗОНТ", "Both", { 255, 240, 214 } } })
		posts(b, { { -40, -20 }, { 40, 20 }, { -20, 32 }, { 20, -32 } }, { h = 10, range = 32, power = 1.4 })
		b:zone("HoldZone", 0, 0, 14, 12, 0.14, nil, "yellow")
		b:spawns("SpawnT", 36, 34, 0, 2, 1, 4)
		b:spawns("SpawnG", -36, -34, 180, 2, 1, 4)
		return b
	end

	-- ДУЭЛЬ: ПОДВОРЬЕ --------------------------------------------------------------------------------------
	function Maps.Courtyard()
		local t = theme(nil, { floor = "tile", low = 26, high = 36, seed = 131, walls = { "brick", "brick2", "plaster" }, facade = blocks })
		local b = Builder.new({ bounds = { -54, -44, 54, 44 }, theme = t })
		b:open(-44, -34, 44, 34)
		b:finish()
		house(b, -30, -10, -12, 12, { h = 10, wall = "brick", floor = "lino", step = 8, doors = { e = { 6 }, w = { -4 }, n = { -21 } }, inner = { { -30, 1, -12, 1, { -16 } } } })
		house(b, 12, -12, 30, 10, { h = 10, wall = "plaster", floor = "lino", step = 8, doors = { w = { -6 }, e = { 4 }, s = { 21 } }, inner = { { 12, -1, 30, -1, { 16 } } } })
		sofa(b, -26, 9, 0)
		desk(b, -25, -6, 4, 3)
		sofa(b, 26, -9.4, 180, "sofa2")
		desk(b, 25, 6, 4, 3)
		tree(b, 0, 0, 18, "leaf", "birch")
		b:box(0, 0, 0, 7, 1.6, 7, "brick2")
		cover(b, { { "car", 2, 20, 84, "white" }, { "car", -2, -20, 266, "blue" }, { "crates", 38, -18, 10 }, { "crates", -39, 18, 6 }, { "bags", -20, 22, 0 }, { "bags", 20, -22, 0 }, { "drum", 9, -14, 0, "Water" }, { "drum", -9, 14, 0, "Oil" }, { "bags", 38, 10, 90 }, { "bags", -38, -10, 90 } })
		bin(b, 41, 0)
		bin(b, -41, 0)
		K.hoops(b, 0, -30)
		posts(b, { { -8, -10 }, { 8, 10 }, { 38, -28 }, { -38, 28 } }, { h = 13, range = 34, power = 1.5 })
		b:zone("HoldZone", 0, 0, 14, 12, 0.02, nil, "yellow")
		b:spawns("SpawnT", 30, 29, 0, 2, 1, 5)
		b:spawns("SpawnG", -30, -29, 180, 2, 1, 5)
		return b
	end
end
