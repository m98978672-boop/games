--[[
	Редкие карты по мотивам российского кино девяностых и нулевых. Ни кадров, ни имён, ни реплик из фильмов
	здесь нет — только время и места: ночная трасса, питерские дворы у канала, московская окраина.
	У каждой свои материалы, погода, оружие и музыка (Maps.List: Arms, Music).
]]
local Builder = require("./builder")
local hash = Builder.hash

return function(Maps)
	local K = Maps.Kit
	local theme, blocks, woods, tree, house = K.theme, K.blocks, K.woods, K.tree, K.house
	local desk, cupboard, bed, bench, sofa = K.desk, K.cupboard, K.bed, K.bench, K.sofa
	local road, path, fence, bin, cover, posts, trees = K.road, K.path, K.fence, K.bin, K.cover, K.posts, K.trees

	-- Большая машина девяностых: длинный капот, хром, фары горят
	local function sedan(b, x, z, ry, mat, lit)
		local a = math.rad(ry)
		local function part(dx, y, dz, sx, sy, sz, m, extra)
			extra = extra or {}
			extra.ry = ry
			b:box(x + math.cos(a) * dx + math.sin(a) * dz, y, z - math.sin(a) * dx + math.cos(a) * dz, sx, sy, sz, m, extra)
		end
		part(0, 0.8, 0, 6.2, 1.9, 15.6, mat)
		part(0, 2.7, 0.9, 5.5, 1.9, 7.4, "glassDark", { t = 0.2 })
		part(0, 4.55, 0.9, 5.6, 0.35, 6.8, mat)
		for _, s in { -1, 1 } do
			for _, wz in { -4.8, 4.9 } do
				part(s * 2.85, 0, wz, 0.95, 2.4, 2.4, "rubber", { shape = "Cylinder" })
				part(s * 3.35, 0.65, wz, 0.1, 1.1, 1.1, "steel", { shape = "Cylinder", collide = false })
			end
			for i, dx in { 1.5, 2.5 } do -- сдвоенные фары
				part(s * dx, 1.75, -7.85, 0.85, 0.75, 0.15, if lit then "glow" else "glass", { collide = false, light = if lit and i == 2 then { 34, 1.7, { 255, 236, 196 } } else nil })
			end
			part(s * 2.3, 1.7, 7.85, 1.3, 0.7, 0.15, "glowRed", { collide = false })
			part(s * 3.12, 1.6, 0, 0.06, 0.2, 15, "chrome", { collide = false })
			part(s * 0.45, 1.6, -7.9, 0.75, 1, 0.2, "chrome", { collide = false })
		end
		part(0, 0.8, -7.9, 6.3, 0.6, 0.4, "chrome", { collide = false })
		part(0, 0.8, 7.9, 6.3, 0.6, 0.4, "chrome", { collide = false })
		if lit then
			part(0, 2.9, -2.4, 1.4, 0.4, 0.5, "dark", { collide = false, shadow = false, name = "Stereo" }) -- магнитола: отсюда играет музыка, см. Radio
		end
	end
	local chrome = { { 190, 194, 198 }, "Metal", 0, 0.3 }

	-- «БУМЕР»: ночная трасса, придорожное кафе, пост, деревня в лесу ------------------------------------
	function Maps.Boomer()
		local t = theme({ chrome = chrome, black = { { 14, 14, 18 }, "SmoothPlastic", 0, 0.18 }, fence = { { 92, 80, 64 }, "WoodPlanks" }, snow = { { 206, 212, 218 }, "Snow" }, wet = { { 46, 48, 54 }, "Asphalt", 0, 0.08 } }, { floor = "snow", walls = { "forest" }, cap = false, low = 20, high = 34, seed = 211, facade = woods })
		local b = Builder.new({ bounds = { -122, -96, 122, 96 }, theme = t })
		b:open(-112, -86, 112, 86)
		b:finish()
		-- мокрая трасса наискось не ложится на сетку, поэтому прямая, с карманом у кафе
		b:box(0, 0, 0, 226, 0.07, 26, "wet", { collide = false, shadow = false })
		b:box(-30, 0, 32, 120, 0.06, 38, "wet", { collide = false, shadow = false })
		for x = -108, 108, 9 do
			b:box(x, 0.06, 0, 4.6, 0.05, 0.5, "line", { collide = false, shadow = false })
		end
		for _, s in { -1, 1 } do
			b:box(0, 0, s * 15, 226, 0.5, 3, "snow", { collide = false })
			for x = -100, 100, 20 do -- столбики с катафотами
				b:box(x, 0, s * 14, 0.5, 2.8, 0.5, "white", { collide = false })
				b:box(x, 2.1, s * 14, 0.6, 0.4, 0.6, "glowRed", { collide = false, shadow = false })
			end
		end
		sedan(b, 2, -2, 96, "black", true)
		b:zone("HoldZone", 0, 0, 28, 22, 0.1, nil, "yellow")
		-- кафе с кухней и мотелем
		house(b, -74, 52, -18, 74, { h = 10, wall = "log", partition = "planks", floor = "lino", gable = 7, roof = "roofRed", trim = "log", step = 8, lampColor = { 255, 200, 130 }, doors = { n = { -58, -30 }, s = { -44 }, e = { 63 }, w = { 68 } }, inner = { { -74, 63, -40, 63, { -66, -48 } }, { -40, 52, -40, 74, { 57, 69 } }, { -56, 63, -56, 74 } } })
		b:box(-46, 9.4, 50.8, 22, 2.4, 0.4, "dark", { collide = false, text = { "КАФЕ «УЮТ»", "Both", { 255, 96, 80 } } })
		b:box(-46, 9, 50.6, 22, 0.3, 0.4, "glowRed", { collide = false, shadow = false, light = { 26, 1.6, { 255, 80, 60 } } })
		for i = 0, 2 do
			desk(b, -69 + i * 11, 57, 3.4, 3.4)
			bench(b, -69 + i * 11, 60.4, true)
		end
		desk(b, -30, 56, 2.4, 6, "wood")
		cupboard(b, -20, 70, 2, 6)
		bed(b, -50, 71, true)
		cupboard(b, -70, 72, 5, 2)
		-- точка А: стоянка дальнобойщиков за лесополосой
		b:box(-78, 0, -52, 62, 0.06, 40, "wet", { collide = false, shadow = false })
		b:zone("SiteA", -78, -52, 24, 20, 0.08, "A")
		b:truck(-100, -52, 4, "blue", "tarp")
		b:truck(-58, -56, 176, "red", "tarp")
		b:truck(-78, -74, 90, "orange", "tarp")
		b:box(-90, 0.1, -40, 3, 1.4, 3, "rust")
		b:box(-90, 1.5, -40, 1.6, 1, 1.6, "glow", { collide = false, light = { 24, 1.7, { 255, 140, 60 } } }) -- костёр в бочке
		-- точка Б: пост ДПС
		b:box(78, 0, -46, 52, 0.06, 36, "wet", { collide = false, shadow = false })
		b:zone("SiteB", 78, -48, 24, 20, 0.08, "Б")
		house(b, 62, -78, 94, -64, { h = 11, wall = "white", floor = "hall", step = 7, roof = "blue", doors = { s = { 70, 86 }, w = { -71 } }, inner = { { 78, -78, 78, -64, { -68 } } }, lampColor = { 226, 238, 255 } })
		b:box(78, 11.9, -71, 14, 7, 9, "glassDark")
		b:box(78, 18.9, -71, 17, 0.8, 12, "blue")
		b:box(78, 9, -63.2, 16, 2, 0.4, "blue", { collide = false, text = { "ПОСТ ДПС", "Both", { 255, 255, 255 } } })
		desk(b, 88, -74, 5, 2.6)
		b:car(94, -48, 178, "white")
		b:box(94, 5, -48, 3.4, 0.6, 1, "glowCold", { collide = false, light = { 30, 1.7, { 90, 140, 255 } } })
		for i = 0, 2 do -- шлагбаум и блоки
			b:box(60 + i * 6, 0, -30 + i * 1.4, 4, 3.4, 2, "concrete")
		end
		b:box(44, 0, -20, 1, 4, 1, "red")
		b:box(37, 3.4, -20, 14, 0.4, 0.4, "red", { collide = false })
		-- заправка на две колонки и дом в лесу
		b:box(62, 11, 34, 26, 1.2, 14, "roof", { name = "Roof" })
		for _, x in { 54, 70 } do
			b:box(x, 0, 34, 1.4, 11, 1.4, "steel")
			b:box(x + 3, 0, 34, 2, 5.4, 1.6, "yellow", { liquid = "Fuel" })
		end
		b:lamp(62, 10.6, 34, { w = 5, d = 1.2, range = 34, power = 1.6, color = { 255, 206, 140 } })
		b:box(78, 0, 44, 10, 8, 7, "rust")
		b:box(78, 5.6, 40.3, 8, 1.6, 0.3, "yellow", { collide = false, text = { "БЕНЗИН", "Both", { 40, 30, 20 } } })
		house(b, 40, 60, 66, 76, { h = 9, wall = "logDark", floor = "lino", gable = 8, roof = "roofGreen", trim = "log", step = 8, doors = { n = { 46 }, e = { 68 }, s = { 58 } }, inner = { { 53, 60, 53, 76, { 72 } } }, lampColor = { 255, 190, 110 } })
		b:box(57, 0.14, 66, 4, 5, 4, "white")
		b:box(57, 5.1, 66, 1.6, 14, 1.6, "brick")
		bed(b, 62, 74, true)
		fence(b, 34, 54, 74, 54, 4.6, "fence", { { 42, 50 }, { 64, 70 } })
		cover(b, { { "car", -52, 34, 80, "steel" }, { "car", -20, 36, 100, "red" }, { "truck", 34, 6, 88, "green" }, { "truck", -48, -5, 268, "steel" }, { "bags", -86, 10, 0 }, { "bags", 90, 12, 0 }, { "crates", -8, 44, 12 }, { "crates", 24, 40, 7 }, { "crates", -4, -36, 9 }, { "block", 18, -34, 90 }, { "block", -26, -34, 90 }, { "drum", 50, 30, 0, "Fuel" }, { "crates", -92, 34, 6 }, { "crates", 96, -20, 6 }, { "block", 92, 34, 90 }, { "bags", 28, -60, 0 }, { "bags", -30, -62, 0 }, { "wall", -8, 74, 90, "fence" }, { "wall", 30, 70, 90, "fence" }, { "wall", -6, -64, 0, "fence" }, { "wall", 9, -61, 0, "fence" }, { "wall", 10, 60, 0, "fence" } })
		trees(b, { { -96, 64 }, { -100, 44 }, { -88, 80 }, { 92, 62 }, { 100, 46 }, { 84, 78 }, { -40, -40 }, { 40, -44 }, { -36, -76 }, { 40, -76 }, { -104, -20 }, { 104, -72 }, { 8, 46 }, { 30, 24 }, { -10, -48 } }, "forest", "hedge")
		posts(b, { { -64, 44 }, { -12, 48 }, { -60, -34 }, { 60, -40 }, { 30, 52 }, { -96, -34 }, { 10, 20 } }, { h = 16, range = 36, power = 1.5, color = { 255, 190, 120 } })
		b:spawns("SpawnT", 11, 76, 0, 5, 2, 4.6)
		b:spawns("SpawnG", 4, -77, 180, 5, 2, 4.6)
		return b
	end

	-- «БРАТ»: питерские дворы-колодцы, канал, трамвай, барахолка ------------------------------------------
	function Maps.Brat()
		local t = theme({ chrome = chrome, ochre = { { 198, 158, 86 }, "Plaster" }, ochre2 = { { 178, 126, 92 }, "Plaster" }, grime = { { 142, 136, 124 }, "Plaster" }, cobble = { { 96, 94, 94 }, "Cobblestone" }, granite = { { 128, 108, 104 }, "Granite" }, tram = { { 168, 44, 40 }, "Metal" }, cream = { { 228, 216, 188 }, "Metal" }, rail = { { 120, 116, 112 }, "Metal" } }, { floor = "cobble", walls = { "ochre", "ochre2", "grime" }, low = 34, high = 46, seed = 223, facade = blocks })
		local b = Builder.new({ bounds = { -118, -98, 118, 98 }, theme = t })
		b:open(-108, -88, 108, 88)
		b:finish()
		-- канал посередине в граните, три моста с решётками
		b:box(0, 0, 0, 216, 0.05, 18, "water", { collide = false, liquid = "Water" })
		for _, s in { -1, 1 } do
			for _, seg in { { -88, 40 }, { -34, 44 }, { 34, 44 }, { 88, 40 } } do
				b:box(seg[1], 0, s * 10, seg[2], 2.8, 1.4, "granite")
				b:box(seg[1], 2.8, s * 10, seg[2] + 0.4, 0.4, 1.8, "granite")
			end
			path(b, 0, s * 15, 216, 7, "tile")
		end
		for _, x in { -62, 0, 62 } do
			b:box(x, 0, 0, 13, 0.5, 21, "granite", { collide = false })
			for _, s in { -1, 1 } do
				b:box(x + s * 6.2, 0.5, 0, 0.4, 3, 20, "dark")
				b:box(x + s * 6.2, 0, s * 10.6, 1.8, 5.4, 1.8, "granite")
				b:box(x + s * 6.2, 5.4, s * 10.6, 1.2, 1.6, 1.2, "glow", { collide = false, light = { 30, 1.4, { 255, 214, 150 } } })
			end
		end
		b:zone("HoldZone", 0, 0, 26, 26, 0.5, nil, "yellow")
		-- доходные дома: арки ведут во дворы-колодцы
		local function tenement(x1, z1, x2, z2, wall, doors, inner, k)
			house(b, x1, z1, x2, z2, { h = 11, wall = wall, partition = "grime", floor = "lino", levels = 3, step = 8, lampColor = { 255, 206, 140 }, doors = doors, inner = inner })
			for i = 0, 2 do
				b:box(x1 + 5 + i * (x2 - x1 - 10) / 2, 0, z1 - 0.8, 0.7, 36, 0.7, "seam", { collide = false }) -- водосточные трубы
			end
			sofa(b, x1 + 6, z2 - 2.6, 0, "sofa")
			desk(b, x2 - 6, z1 + 3.4, 4, 3)
			bed(b, x2 - 5, z2 - 2.8, true)
			cupboard(b, x1 + 4, z1 + 1.8, 4, 1.8)
			path(b, (x1 + x2) / 2, (z1 + z2) / 2 - 3, 6, 4, "carpet")
		end
		tenement(-54, 24, -14, 42, "ochre", { n = { -40, -24 }, s = { -32 }, e = { 33 } }, { { -34, 24, -34, 42, { 29 } } }, 0)
		tenement(14, 24, 54, 42, "ochre2", { n = { 26 }, s = { 24, 44 }, w = { 33 } }, { { 35, 24, 35, 42, { 37 } } }, 1)
		tenement(-54, -42, -14, -24, "grime", { s = { -44, -22 }, n = { -34 }, e = { -33 } }, { { -32, -42, -32, -24, { -29 } } }, 2)
		tenement(14, -42, 54, -24, "ochre", { s = { 34 }, n = { 24, 46 }, w = { -33 } }, { { 36, -42, 36, -24, { -37 } } }, 3)
		house(b, -56, 56, -18, 72, { h = 10, wall = "ochre2", partition = "grime", floor = "lino", levels = 3, step = 9, doors = { n = { -36 }, e = { 64 }, s = { -48 } }, inner = { { -40, 56, -40, 72, { 60 } } } })
		house(b, 18, -72, 56, -56, { h = 10, wall = "grime", partition = "ochre", floor = "lino", levels = 3, step = 9, doors = { s = { 36 }, w = { -64 }, n = { 48 } }, inner = { { 40, -72, 40, -56, { -60 } } } })
		b:box(-20, 9, 23.2, 12, 2, 0.4, "dark", { collide = false, text = { "ПРОДУКТЫ 24", "Both", { 255, 220, 160 } } })
		b:box(40, 9, -23.2, 14, 2, 0.4, "tram", { collide = false, text = { "РЮМОЧНАЯ", "Both", { 255, 240, 210 } } })
		-- точка А: барахолка у трамвайного кольца
		b:zone("SiteA", -84, -52, 24, 20, 0.05, "A")
		for i = 0, 3 do
			local x = -100 + i * 11
			b:box(x, 0, -72, 8, 2.8, 3, "planks")
			b:box(x, 7.2, -72, 9, 0.25, 6, if i % 2 == 0 then "sofa2" else "tarp", { rx = 7, collide = false })
			b:box(x - 2, 2.8, -72, 2, 1.4, 1.6, "dark", { collide = false }) -- плееры и кассеты
			b:box(x + 2, 2.8, -72, 3, 0.8, 1.8, if i % 2 == 0 then "red" else "teal", { collide = false })
		end
		cover(b, { { "crates", -74, -46, 9 }, { "crates", -96, -56, 14 }, { "bags", -84, -36 }, { "car", -66, -60, 14, "white" } })
		-- точка Б: клуб в бывшем цеху
		house(b, 66, -80, 104, -40, { h = 14, wall = "brick", floor = "concrete", step = 13, doorWide = 7, dark = true, roof = "roof", doors = { w = { -52, -70 }, s = { 78, 96 }, n = { 84 } } })
		b:zone("SiteB", 85, -58, 24, 20, 0.14, "Б")
		b:box(98, 0.14, -76, 11, 2.6, 6, "dark") -- сцена и колонки
		for _, x in { 90, 102 } do
			b:box(x, 2.7, -77, 3, 6, 3, "dark")
			b:box(x, 4.4, -75.4, 2.2, 2.2, 0.3, "steel", { collide = false, name = if x == 90 then "Stereo" else nil })
		end
		for i, c in { { 255, 60, 120 }, { 80, 140, 255 }, { 120, 255, 140 } } do
			b:box(74 + i * 6, 12.6, -48 - i * 6, 1.6, 0.8, 1.6, "glow", { collide = false, color = c, light = { 30, 1.7, c } })
		end
		desk(b, 70, -46, 3, 8, "wood")
		b:box(65.2, 9.6, -60, 0.3, 2.6, 12, "dark", { collide = false, text = { "КЛУБ «НОЧЬ»", "Both", { 255, 90, 140 } } })
		cover(b, { { "crates", 78, -66, 10 }, { "crates", 96, -52, 5 }, { "block", 86, -46 } })
		-- трамвай на рельсах вдоль южной набережной
		for _, z in { 46, 50 } do
			b:box(0, 0, z, 214, 0.12, 0.4, "rail", { collide = false, shadow = false })
		end
		b:box(-80, 1.6, 48, 30, 4, 7, "tram")
		b:box(-80, 5.6, 48, 30, 3.4, 6.8, "glassDark")
		b:box(-80, 9, 48, 31, 1.2, 7.4, "cream")
		b:box(-80, 0, 48, 24, 1.6, 5, "dark")
		b:box(76, 1.6, 48, 24, 4, 7, "cream")
		b:box(76, 5.6, 48, 24, 3.4, 6.8, "glassDark")
		b:box(76, 9, 48, 25, 1.2, 7.4, "tram")
		b:box(76, 0, 48, 20, 1.6, 5, "dark")
		-- ларёк с кассетами, телефонная будка, дрова
		b:box(-72, 0, 28, 9, 8, 6, "teal")
		b:box(-72, 5.8, 24.8, 8, 1.6, 0.3, "yellow", { collide = false, text = { "АУДИО · ВИДЕО", "Both", { 40, 30, 20 } } })
		b:box(-72, 6.2, 32, 2.4, 1.4, 1, "dark", { collide = false, name = "Stereo" })
		b:box(68, 0, 22, 3.4, 8, 3.4, "glass")
		b:box(68, 8, 22, 3.8, 0.6, 3.8, "red")
		cover(b, { { "car", -30, 16, 88, "blue" }, { "car", 36.4, -17, 268, "rust" }, { "car", 88, 26, 10, "white" }, { "truck", -88, -15.2, 92, "green" }, { "crates", 6, 34, 8 }, { "crates", -6, -34, 8 }, { "block", 4, 54 }, { "block", -4, -54 }, { "crates", 66, 66, 12 }, { "crates", -66, -28, 6 }, { "bags", 90, 3.8, 90 }, { "bags", -92, 16, 0 }, { "drum", 60, 38, 0, "Oil" }, { "drum", -60, -36, 0, "Fuel" }, { "wall", -2, 66, 0, "ochre" }, { "wall", 13, 59, 0, "grime" }, { "wall", 30, 62, 0, "ochre2" }, { "wall", 2, -66, 0, "ochre" }, { "wall", -28, -62, 0, "grime" }, { "wall", 48, 72, 90, "grime" }, { "wall", -48, -72, 90, "ochre" }, { "crates", 92, 70, 4 }, { "crates", -94, 72, 9 }, { "bags", -70, 62, 90 } })
		bin(b, 10, 62)
		bin(b, -10, -60)
		trees(b, { { -96, 34 }, { 98, 36 }, { -76, 74 }, { 80, 78 }, { -100, -28 }, { 60, -14 } }, "leaf2", "leaf")
		posts(b, { { -40, 18 }, { 40, 18 }, { -36, -18 }, { 28, -18 }, { -4, 46 }, { 4, -46 }, { -90, 62 }, { 90, 60 }, { -78, -36 }, { -60, -76 } }, { h = 15, range = 34, power = 1.4, color = { 255, 206, 140 } })
		b:spawns("SpawnT", 12, 78, 0, 5, 2, 4.8)
		b:spawns("SpawnG", -10, -78, 180, 5, 2, 4.8)
		return b
	end

	-- «БРИГАДА»: московская окраина: качалка, казино, автосалон, стройка -----------------------------------
	function Maps.Brigada()
		local t = theme({ chrome = chrome, black = { { 14, 14, 18 }, "SmoothPlastic", 0, 0.2 }, pearl = { { 232, 232, 236 }, "SmoothPlastic", 0, 0.2 }, wine = { { 104, 24, 34 }, "SmoothPlastic", 0, 0.16 }, velvet = { { 110, 22, 34 }, "Fabric" }, gold = { { 206, 168, 78 }, "Metal", 0, 0.25 }, felt = { { 34, 98, 62 }, "Fabric" }, marble = { { 206, 198, 184 }, "Marble" } }, { floor = "asphalt", low = 36, high = 58, seed = 229, facade = blocks })
		local b = Builder.new({ bounds = { -120, -98, 120, 98 }, theme = t })
		b:open(-110, -88, 110, 88)
		b:finish()
		-- казино-ресторан в центре
		house(b, -34, -18, 34, 16, { h = 13, wall = "marble", partition = "wood", floor = "velvet", step = 11, doorWide = 6, roof = "roof", lampGap = 17, lampColor = { 255, 206, 130 }, doors = { n = { -18, 18 }, s = { -20, 0, 20 }, w = { 4 }, e = { -6 } }, inner = { { -34, -7, -12, -7, { -27 } }, { 12, -7, 34, -7, { 27 } }, { -12, -18, -12, -7, { -11 } }, { 12, -18, 12, -7, { -11 } } } })
		b:zone("HoldZone", 0, 1, 24, 22, 0.14, nil, "yellow")
		for _, p in { { -20, 5 }, { 20, 5 }, { -7, -10 } } do -- игорные столы
			b:box(p[1], 0.14, p[2], 7, 2.8, 4.4, "wood")
			b:box(p[1], 2.95, p[2], 6.6, 0.2, 4, "felt", { collide = false })
		end
		b:box(28, 0.14, 10, 3, 3.6, 9, "wood") -- бар
		b:box(32, 8.4, 6, 1, 1.2, 1.8, "dark", { collide = false, name = "Stereo" })
		b:box(32.6, 0.14, 10, 1.4, 8, 9, "gold")
		sofa(b, -30, 13, 0, "velvet")
		sofa(b, -24, -15, 180, "velvet")
		b:box(0, 9.6, 17.2, 28, 3, 0.6, "dark", { collide = false, text = { "КАЗИНО «ФОРТУНА»", "Both", { 255, 214, 110 } } })
		for i = -6, 6 do
			b:box(i * 2.2, 9.2, 17.6, 0.5, 0.5, 0.5, if i % 2 == 0 then "glow" else "glowRed", { collide = false, shadow = false, light = if i % 6 == 0 then { 20, 1.4, { 255, 190, 90 } } else nil })
		end
		for _, x in { -30, 30 } do
			b:box(x, 0, 21, 1.8, 11, 1.8, "gold", { shape = "Cylinder", rz = 0, collide = false })
			b:box(x, 0, 21, 1.8, 11, 1.8, "marble")
		end
		-- чёрный и белый седаны у входа
		sedan(b, -12, 30, 82, "black", true)
		sedan(b, 14, 32, 100, "pearl", false)
		sedan(b, 60, 8, 4, "wine", false)
		-- точка А: качалка в пристройке
		house(b, -104, -76, -64, -40, { h = 12, wall = "brick2", floor = "lino", step = 10, doorWide = 6, roof = "roof", doors = { s = { -94, -74 }, e = { -58 }, n = { -84 } }, inner = { { -104, -66, -64, -66, { -98, -70 } } } })
		b:zone("SiteA", -84, -53, 24, 20, 0.14, "A")
		b:box(-84, 9, -39.2, 18, 2, 0.4, "red", { collide = false, text = { "АТЛЕТ-КЛУБ", "Both", { 255, 255, 255 } } })
		for i = 0, 2 do -- скамьи со штангами
			local x = -98 + i * 14
			b:box(x, 0.14, -46, 2, 1.8, 6, "black")
			b:box(x, 3.4, -48, 9, 0.35, 0.35, "steel", { collide = false })
			for _, s in { -1, 1 } do
				b:box(x + s * 3.9, 2.2, -48, 0.7, 2.8, 2.8, "dark", { shape = "Cylinder", collide = false })
				b:box(x + s * 1.4, 0.14, -48.4, 0.4, 3.6, 0.4, "steel", { collide = false })
			end
		end
		K.cupboard(b, -102, -56, 1.6, 8, 7, "steel")
		-- точка Б: автосалон
		house(b, 60, -78, 104, -44, { h = 13, wall = "panel2", floor = "marble", step = 9, doorWide = 9, roof = "roofRed", doors = { s = { 72, 94 }, w = { -62 }, n = { 88 } }, lampColor = { 236, 242, 255 } })
		b:zone("SiteB", 82, -58, 24, 20, 0.14, "Б")
		b:box(82, 10, -43.2, 22, 2.4, 0.4, "blue", { collide = false, text = { "АВТО ИЗ ГЕРМАНИИ", "Both", { 255, 255, 255 } } })
		sedan(b, 68, -66, 14, "pearl", false)
		sedan(b, 97, -64, 346, "black", false)
		desk(b, 84, -74, 7, 2.6, "wood")
		b:crate(80, -48, 3.6, { ry = 8 })
		-- стройка на юго-западе: коробка дома, плиты, вагончик
		for i = 0, 2 do
			for j = 0, 1 do
				b:box(-96 + i * 16, 0, 44 + j * 18, 2.4, 10, 2.4, "concrete")
			end
		end
		b:box(-80, 10, 53, 38, 1.2, 24, "concrete", { name = "Roof" })
		b:wall(-98, 41, -62, 41, 6, 1, "brick", { { 8, 13, 0, 99 }, { 24, 29, 0, 99 } })
		b:box(-80, 0, 56, 9, 3.4, 4, "brick")
		b:box(-92, 0, 50, 7, 2, 7, "gravel")
		b:box(-56, 0, 66, 7, 8, 15, "blue")
		b:box(-60, 11.2, 60, 1.2, 24, 1.2, "yellow", { collide = false })
		b:box(-78, 34, 60, 46, 1.4, 1.4, "yellow", { collide = false })
		-- рынок-толкучка и ларьки на юго-востоке
		for i = 0, 2 do
			b:box(62 + i * 16, 0, 44, 10, 8, 7, if i == 1 then "teal" else "white")
			b:box(62 + i * 16, 5.8, 40.3, 9, 1.6, 0.3, if i == 1 then "yellow" else "red", { collide = false, text = { ({ "ПИВО · СНИКЕРС", "ВИДЕОПРОКАТ", "ОБМЕН ВАЛЮТЫ" })[i + 1], "Both", if i == 1 then { 40, 30, 20 } else { 255, 240, 214 } } })
		end
		house(b, 62, 60, 98, 76, { h = 10, wall = "panel3", floor = "lino", levels = 4, step = 9, doors = { n = { 72 }, w = { 68 }, s = { 90 } }, inner = { { 80, 60, 80, 76, { 64 } } } })
		road(b, 0, 36, 216, 14, "x")
		road(b, 0, -32, 216, 14, "x")
		road(b, -48, 0, 14, 168)
		road(b, 48, 0, 14, 168)
		cover(b, { { "car", -48, -8, 4, "red" }, { "car", 48, -14, 178, "white" }, { "car", -20, -32, 88, "steel" }, { "truck", 24, -34, 92, "blue" }, { "crates", -4, -46, 12 }, { "block", 34, -50, 90 }, { "block", -34, -54, 90 }, { "bags", -88, 6, 0 }, { "bags", 92, 8, 0 }, { "crates", -70, 22, 6 }, { "crates", 88, 26, 8 }, { "car", -92, -18, 92, "green" }, { "car", 88, -26, 86, "rust" }, { "crates", -30, 54, 14 }, { "crates", 30, 56, 7 }, { "block", 0, 52 }, { "block", 44, 58, 90 }, { "wall", -16, 64, 0, "panel" }, { "wall", 18, 64, 0, "panel" }, { "wall", -14, -62, 0, "panel" }, { "wall", 14, -62, 0, "panel" }, { "wall", -34, 74, 90, "panel" }, { "wall", 40, 76, 90, "panel" }, { "wall", -40, -76, 90, "panel" }, { "wall", 36, -76, 90, "panel" }, { "drum", -66, 32, 0, "Fuel" } })
		bin(b, 56, 56)
		bin(b, -56, -36)
		trees(b, { { -60, 10 }, { -76, -10 }, { 72, -8 }, { 94, -8 }, { -100, 24 }, { 102, 52 }, { -36, 46 }, { 34, 46 }, { -60, -84 }, { 52, -84 }, { -100, 80 } })
		posts(b, { { -40, 26 }, { 40, 26 }, { -40, -24 }, { 40, -24 }, { -92, 34 }, { 92, 34 }, { 0, 60 }, { 0, -56 }, { -56, -60 }, { 54, -60 }, { -90, -32 } })
		b:spawns("SpawnT", 2, 78, 0, 5, 2, 5)
		b:spawns("SpawnG", -2, -78, 180, 5, 2, 5)
		return b
	end
end
