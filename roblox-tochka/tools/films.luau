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

	--[[
		Стена-укрытие во дворе: та же толщина и высота, что у простой плиты, но это настоящий забор — столбы,
		цоколь, крышка сверху и рисунок секций. kind: "slab" — бетонный забор, "plank" — доски, "yard" — штукатурка с кирпичом.
	]]
	local function screen(b, x, z, ry, kind, mat, trim)
		local function put(dx, y, dz, sx, sy, sz, m, o)
			o = o or { collide = false }
			if ry == 90 then
				b:box(x + dz, y, z + dx, sz, sy, sx, m, o)
			else
				b:box(x + dx, y, z + dz, sx, sy, sz, m, o)
			end
		end
		put(0, 0, 0, 16, 8.4, 0.9, mat, {})
		local seed = x * 3 + z
		if kind == "plank" then
			for i = -5, 5 do
				put(i * 1.45, 0.3, 0, 1.25, 8.3 + hash(i, seed) * 0.9, 1.1, if i % 2 == 0 then mat else trim)
			end
			put(0, 1.6, 0, 15.9, 0.5, 1.5, trim)
			put(0, 6.4, 0, 15.9, 0.5, 1.5, trim)
			put(-8, 0, 0, 0.9, 9.6, 1.6, trim)
			put(8, 0, 0, 0.9, 9.6, 1.6, trim)
			return
		end
		put(0, 0, 0, 16.2, 1.2, 1.5, trim)
		put(0, 8.4, 0, 16.4, 0.4, 1.7, trim)
		for i = -2, 2 do
			put(i * 4, 0, 0, 0.8, 9, 1.5, trim)
		end
		for i = 0, 3 do
			local dx = i * 4 - 6
			if kind == "slab" then -- вдавленные ромбы бетонного забора
				for row = 0, 2 do
					put(dx, 1.9 + row * 2.1, 0, 2.5, 1.4, 1.15, trim)
					put(dx, 2.25 + row * 2.1, 0, 1.6, 0.7, 1.35, mat)
				end
			elseif hash(i, seed) < 0.6 then -- штукатурка отвалилась, виден кирпич
				put(dx, 2 + hash(i, seed + 5) * 3, 0, 2.6, 1.7, 1, "brick")
				put(dx + 0.7, 3 + hash(i, seed + 5) * 3, 0, 1.7, 1.2, 1.02, "brick")
			end
		end
	end

	-- «БУМЕР»: ночная трасса, придорожное кафе, пост, деревня в лесу ------------------------------------
	function Maps.Boomer()
		local t = theme({ chrome = chrome, black = { { 14, 14, 18 }, "SmoothPlastic", 0, 0.18 }, fence = { { 92, 80, 64 }, "WoodPlanks" }, snow = { { 182, 190, 200 }, "Snow" }, wet = { { 46, 48, 54 }, "Asphalt", 0, 0.08 }, slush = { { 104, 108, 114 }, "Asphalt", 0, 0.05 } }, { floor = "snow", walls = { "forest" }, cap = false, low = 20, high = 34, seed = 211, facade = woods })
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
		for i = 0, 55 do -- сугробы: снег не лежит ровным листом
			local x, z = -104 + hash(i, 3) * 208, (28 + hash(i, 8) * 54) * (if i % 2 == 0 then -1 else 1)
			local clear = true -- не на асфальте и не в доме
			for _, a in { { -96, 8, 36, 80 }, { 34, 88, 26, 82 }, { -116, -40, -86, -24 }, { 46, 110, -86, -20 } } do
				clear = clear and not (x > a[1] and x < a[2] and z > a[3] and z < a[4])
			end
			if clear then
				b:box(x, -0.5, z, 5 + hash(i, 1) * 8, 0.75 + hash(i, 2) * 0.35, 3 + hash(i, 6) * 5, "snow", { ry = hash(i, 4) * 180, collide = false, shadow = false })
			end
		end
		for _, z in { -8.6, -4.6, 4.6, 8.6 } do -- колеи
			b:box(0, 0.02, z, 224, 0.06, 0.8, "slush", { collide = false, shadow = false })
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
		-- стоянка: будка сторожа, прицеп с открытым задом, груз, покрышки и щит
		b:box(-60, 0, -36, 7, 7.6, 5, "planks")
		b:box(-60, 7.6, -36, 8.4, 0.5, 6.4, "roof", { collide = false })
		b:box(-60, 3.4, -33.4, 3, 2.2, 0.2, "glow", { collide = false, light = { 20, 1.3, { 255, 206, 140 } } })
		b:box(-62.4, 0.2, -33.4, 1.8, 5.8, 0.2, "logDark", { collide = false })
		for i = 0, 2 do
			b:box(-108, 0.1 + i * 0.9, -34, 3.2, 0.85, 3.2, "rubber", { ry = i * 20 })
			b:box(-104.4, 0.1 + i * 0.9, -33, 3.2, 0.85, 3.2, "rubber", { ry = 10 + i * 25 })
		end
		b:crate(-84, -64, 4.4, { ry = 6 })
		b:crate(-70, -44, 4, { ry = 18 })
		b:sandbags(-84, -40.5, 8, 0, 3)
		for _, x in { -52, -42 } do
			b:box(x, 0, -25, 0.6, 11, 0.6, "steel")
		end
		b:box(-47, 7, -25, 12, 4.4, 0.4, "blue", { collide = false, text = { "СТОЯНКА ФУР", "Both", { 255, 255, 255 } } })
		-- дорожные знаки и отбойник напротив кафе
		for _, x in { -84, 40 } do
			b:box(x, 0, -17.4, 0.4, 9, 0.4, "steel", { collide = false })
			b:box(x, 6.6, -17.2, 6, 2.6, 0.2, "blue", { collide = false, text = { if x < 0 then "МОСКВА 214" else "ПОСТ 300 м", "Both", { 255, 255, 255 } } })
		end
		for x = -24, 20, 11 do
			b:box(x, 0, -17.2, 0.6, 2.4, 0.6, "steel", { collide = false })
		end
		b:box(-2, 1.4, -17, 46, 1.1, 0.35, "steel")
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
		b:box(76, 0, -35.6, 9, 3.6, 2.2, "concrete")
		b:crate(70, -55, 4.2, { ry = 12 })
		b:sandbags(86, -57, 8, 0, 3)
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
		cover(b, { { "car", -52, 34, 80, "steel" }, { "car", -20, 36, 100, "red" }, { "truck", 34, 6, 88, "green" }, { "truck", -48, -5, 268, "steel" }, { "bags", -86, 10, 0 }, { "bags", 90, 12, 0 }, { "crates", -8, 44, 12 }, { "crates", 24, 40, 7 }, { "crates", -4, -36, 9 }, { "block", 18, -34, 90 }, { "block", -26, -34, 90 }, { "drum", 50, 30, 0, "Fuel" }, { "crates", -92, 34, 6 }, { "crates", 96, -20, 6 }, { "block", 92, 34, 90 }, { "bags", 40, -58, 0 }, { "bags", -30, -62, 0 } })
		for _, w in { { -8, 74, 90, "plank", "fence", "logDark" }, { 30, 70, 90, "plank", "fence", "logDark" }, { -6, -64, 0, "plank", "fence", "logDark" }, { 9, -61, 0, "plank", "fence", "logDark" }, { 26, -66, 0, "plank", "fence", "logDark" }, { -24, -68, 0, "plank", "fence", "logDark" }, { 27, 58, 0, "plank", "fence", "logDark" }, { 10, 60, 0, "plank", "fence", "logDark" } } do
			screen(b, w[1], w[2], w[3], w[4], w[5], w[6])
		end
		trees(b, { { -96, 64 }, { -100, 44 }, { -88, 80 }, { 92, 62 }, { 100, 46 }, { 84, 78 }, { -40, -40 }, { 40, -44 }, { -36, -76 }, { 40, -76 }, { -104, -20 }, { 104, -72 }, { 8, 46 }, { 30, 24 }, { -10, -48 } }, "forest", "hedge")
		posts(b, { { -64, 44 }, { -12, 48 }, { -52, -34 }, { 60, -40 }, { 30, 52 }, { -96, -34 }, { 10, 20 } }, { h = 16, range = 36, power = 1.5, color = { 255, 190, 120 } })
		b:spawns("SpawnT", 11, 76, 0, 5, 2, 4.6)
		b:spawns("SpawnG", 4, -77, 180, 5, 2, 4.6)
		return b
	end

	-- «БРАТ»: питерские дворы-колодцы, канал, трамвай, барахолка ------------------------------------------
	function Maps.Brat()
		local t = theme({ chrome = chrome, ochre = { { 198, 158, 86 }, "Plaster" }, ochre2 = { { 178, 126, 92 }, "Plaster" }, grime = { { 142, 136, 124 }, "Plaster" }, cobble = { { 96, 94, 94 }, "Cobblestone" }, granite = { { 128, 108, 104 }, "Granite" }, tram = { { 168, 44, 40 }, "Metal" }, cream = { { 228, 216, 188 }, "Metal" }, rail = { { 120, 116, 112 }, "Metal" }, bottle = { { 44, 92, 58 }, "Glass", 0, 0.2 } }, { floor = "cobble", walls = { "ochre", "ochre2", "grime" }, low = 34, high = 46, seed = 223, facade = blocks })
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
		-- средний мост широкий: на нём держат оборону, поэтому зона целиком лежит на настиле
		for _, m in { { -62, 13 }, { 0, 24.4 }, { 62, 13 } } do
			local x, w = m[1], m[2] / 2
			b:box(x, 0, 0, w * 2, 0.5, 21, "granite", { collide = false })
			for _, s in { -1, 1 } do
				b:box(x + s * (w - 0.3), 3, 0, 0.6, 0.4, 20, "dark")
				b:box(x + s * (w - 0.3), 0.5, 0, 0.4, 0.4, 20, "dark")
				for z = -9, 9, 1.5 do -- решётка из прутьев, а не глухой щит
					b:box(x + s * (w - 0.3), 0.8, z, 0.22, 2.3, 0.22, "dark", { collide = false, shadow = false })
				end
				b:box(x + s * (w - 0.3), 0.5, 0, 0.12, 2.6, 20, "dark", { t = 1, shadow = false })
				b:box(x + s * (w - 0.3), 0, s * 10.6, 1.8, 5.4, 1.8, "granite")
				b:box(x + s * (w - 0.3), 5.4, s * 10.6, 1.2, 1.6, 1.2, "glow", { collide = false, light = { 30, 1.4, { 255, 214, 150 } } })
			end
		end
		b:sandbags(-6, -6.4, 8, 0, 3)
		b:sandbags(6, 6.4, 8, 0, 3)
		b:crate(7.6, -4, 4, { ry = 14 })
		b:crate(-7.6, 4, 4, { ry = -10 })
		b:box(0, 0.5, 0, 7, 0.06, 20, "cobble", { collide = false, shadow = false })
		b:zone("HoldZone", 0, 0, 22, 19, 0.5, nil, "yellow")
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
		-- прилавок под навесом: стойки, товар рядами
		local function stall(x, z, back, cloth, goods)
			b:box(x, 0, z, 8, 2.8, 3, "planks")
			b:box(x, 2.8, z, 8.4, 0.2, 3.4, "log", { collide = false })
			for _, dx in { -4, 4 } do
				b:box(x + dx, 0, z - 1.6, 0.3, 7.6, 0.3, "steel", { collide = false })
				b:box(x + dx, 0, z + 1.6, 0.3, 7, 0.3, "steel", { collide = false })
			end
			b:box(x, 7.2, z, 9.4, 0.2, 5.4, cloth, { rx = 7 * back, collide = false })
			for i = 0, 4 do
				local m = goods[i % #goods + 1]
				b:box(x - 3.2 + i * 1.6, 3, z + (i % 2) * 0.9 - 0.5, 1.2, 0.5 + hash(i, x) * 0.7, 0.9, m, { ry = hash(i, z) * 20 - 10, collide = false, shadow = false })
			end
		end
		for i = 0, 3 do
			stall(-100 + i * 11, -72, 1, if i % 2 == 0 then "sofa2" else "tarp", if i % 2 == 0 then { "dark", "red", "steel" } else { "teal", "yellow", "white" })
		end
		stall(-94, -36.5, -1, "tarp", { "red", "cream", "dark" })
		stall(-76, -36.5, -1, "sofa2", { "wood", "teal", "steel" })
		-- тайник: железный контейнер торговца с распахнутой створкой, рядом ящики и ковры
		b:box(-103, 0, -52, 7, 8, 12, "tram")
		b:box(-99.3, 0.4, -55, 0.3, 7.2, 5.2, "rust", { collide = false })
		b:box(-98.4, 0.4, -46.8, 2.4, 7.2, 0.3, "rust", { collide = false, ry = 20 })
		b:box(-99.35, 0.4, -49.2, 0.2, 7.2, 5.4, "dark", { collide = false })
		b:box(-97, 0.05, -51, 3.4, 1.5, 2.2, "crate")
		b:box(-97, 1.55, -51, 3.5, 0.25, 2.3, "steel", { collide = false })
		b:box(-90, 0.05, -52, 7, 0.08, 5, "carpet", { collide = false, shadow = false, ry = 8 })
		for _, x in { -104, -62 } do
			b:box(x, 0, -30, 0.7, 12, 0.7, "steel")
		end
		b:box(-83, 9.4, -30, 42.6, 2.6, 0.5, "tram", { collide = false, text = { "РЫНОК «ТРАМВАЙНЫЙ»", "Both", { 255, 240, 210 } } })
		cover(b, { { "crates", -74, -50, 9 }, { "bags", -86, -60, 0 }, { "car", -66, -60, 14, "white" } })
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
		cover(b, { { "crates", 78, -66, 10 }, { "crates", 96, -52, 5 }, { "bags", 86, -48, 0 } })
		b:box(70.6, 0.14, -58, 3, 3.6, 8, "wood") -- бар
		b:box(68.2, 0.14, -58, 1, 7.4, 8, "dark")
		for i = 0, 5 do
			b:box(68.9, 3.2 + i % 2 * 2, -61 + i, 0.4, 1, 0.4, if i % 2 == 0 then "bottle" else "red", { collide = false, shadow = false })
		end
		b:box(91, 0.14, -66, 9, 0.12, 7, "glowCold", { collide = false, shadow = false, t = 0.35 }) -- светящийся танцпол
		-- трамвай на рельсах вдоль южной набережной
		for _, z in { 46, 50 } do
			b:box(0, 0, z, 214, 0.12, 0.4, "rail", { collide = false, shadow = false })
		end
		for _, tr in { { -80, 30, "tram", "cream" }, { 76, 26, "cream", "tram" } } do
			local x, l, main, band = tr[1], tr[2], tr[3], tr[4]
			b:box(x, 0.2, 48, l - 6, 1.5, 5, "dark")
			b:box(x, 1.6, 48, l, 3.6, 7, main)
			b:box(x, 5.2, 48, l + 0.1, 0.6, 7.1, band, { collide = false })
			b:box(x, 5.6, 48, l - 0.4, 3.4, 6.7, "glassDark")
			b:box(x, 9, 48, l + 0.6, 1.1, 7.3, band)
			b:box(x, 10.1, 48, l - 8, 0.6, 4, "dark", { collide = false })
			for dx = -l / 2, l / 2, l / 6 do -- стойки между окнами
				b:box(x + dx, 5.6, 48, 0.5, 3.4, 7, main, { collide = false })
			end
			for _, dx in { -l / 3, l / 3 } do
				b:box(x + dx, 1.4, 44.4, 3.2, 7.2, 0.2, "steel", { collide = false })
				b:box(x + dx, 5, 44.3, 2.6, 3, 0.2, "glassDark", { collide = false })
				for _, z in { 45.6, 50.4 } do
					b:box(x + dx, 0, z, 2, 2, 0.6, "rust", { collide = false })
				end
			end
			for _, s in { -1, 1 } do
				b:box(x + l / 2 + 0.1, 2.6, 48 + s * 2.2, 0.3, 0.9, 0.9, "glow", { collide = false })
			end
			b:box(x + l / 2 + 0.1, 9.1, 48, 0.3, 0.9, 3, "dark", { collide = false, text = { if x < 0 then "14" else "6", "Both", { 255, 220, 120 } } })
			b:box(x, 11.8, 48, 6, 0.2, 0.2, "steel", { collide = false, rz = 24 })
		end
		b:box(0, 14.4, 48, 214, 0.12, 0.12, "dark", { collide = false, shadow = false }) -- контактный провод
		-- ларёк с кассетами, телефонная будка, дрова
		b:box(-72, 0, 28, 9, 8, 6, "teal")
		b:box(-72, 5.8, 24.8, 8, 1.6, 0.3, "yellow", { collide = false, text = { "АУДИО · ВИДЕО", "Both", { 40, 30, 20 } } })
		b:box(-72, 6.2, 32, 2.4, 1.4, 1, "dark", { collide = false, name = "Stereo" })
		b:box(68, 0, 22, 3.4, 8, 3.4, "glass")
		b:box(68, 8, 22, 3.8, 0.6, 3.8, "red")
		cover(b, { { "car", -30, 16, 88, "blue" }, { "car", 36.4, -17, 268, "rust" }, { "car", 88, 26, 10, "white" }, { "truck", -88, -15.2, 92, "green" }, { "crates", 6, 34, 8 }, { "crates", -6, -34, 8 }, { "block", 4, 54 }, { "block", -4, -54 }, { "crates", 66, 66, 12 }, { "bags", 90, 3.8, 90 }, { "bags", -92, 16, 0 }, { "drum", 60, 38, 0, "Oil" }, { "drum", -60, -36, 0, "Fuel" }, { "crates", 92, 70, 4 }, { "crates", -94, 72, 9 }, { "bags", -70, 62, 90 } })
		for _, w in { { -2, 66, 0, "yard", "ochre", "granite" }, { 13, 59, 0, "yard", "grime", "granite" }, { 30, 62, 0, "yard", "ochre2", "granite" }, { 2, -66, 0, "yard", "ochre", "granite" }, { -28, -62, 0, "yard", "grime", "granite" }, { 48, 72, 90, "yard", "grime", "granite" }, { -48, -72, 90, "yard", "ochre", "granite" } } do
			screen(b, w[1], w[2], w[3], w[4], w[5], w[6])
		end
		bin(b, 10, 62)
		bin(b, -10, -60)
		trees(b, { { -96, 34 }, { 98, 36 }, { -76, 74 }, { 80, 78 }, { -100, -28 }, { 60, -14 } }, "leaf2", "leaf")
		posts(b, { { -40, 18 }, { 40, 18 }, { -36, -18 }, { 28, -18 }, { -4, 46 }, { 4, -46 }, { -90, 62 }, { 90, 60 }, { -84, -32 }, { -60, -76 } }, { h = 15, range = 34, power = 1.4, color = { 255, 206, 140 } })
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
		for _, p in { { -21, 5 }, { 21, 5 }, { -29, -12 } } do -- игорные столы
			b:box(p[1], 0.14, p[2], 7, 2.8, 4.4, "wood")
			b:box(p[1], 2.95, p[2], 6.6, 0.2, 4, "felt", { collide = false })
		end
		-- касса с сейфом: ради него сюда и пришли. Стоит в зоне, вокруг стойка и ящики с фишками
		b:box(0, 0.14, -5, 5, 6, 3.6, "steel")
		b:box(0, 0.6, -3.1, 4.2, 5, 0.25, "dark", { collide = false })
		b:box(0.2, 3, -2.9, 1.3, 1.3, 0.3, "gold", { collide = false })
		b:box(0.2, 3.5, -2.7, 2, 0.3, 0.3, "chrome", { collide = false, rz = 35 })
		b:box(0.2, 3.5, -2.7, 0.3, 2, 0.3, "chrome", { collide = false, rz = 35 })
		b:box(-1.7, 1.2, -2.95, 0.25, 4, 0.2, "chrome", { collide = false })
		b:box(0, 6.3, -3.1, 5.4, 1.2, 0.3, "dark", { collide = false, text = { "КАССА", "Both", { 255, 214, 110 } } })
		for _, s in { -1, 1 } do
			b:box(s * 7, 0.14, 0, 1.8, 3.8, 7, "wood")
			b:box(s * 7, 3.94, 0, 2.2, 0.25, 7.4, "marble", { collide = false })
			b:box(s * 9.4, 0.14, 8, 7, 3.4, 1.8, "wood")
			b:box(s * 9.4, 3.54, 8, 7.4, 0.25, 2.2, "gold", { collide = false })
			for i, ax in { 10, 14, 26.4, 30.4 } do -- игровые автоматы вдоль стены, двери свободны
				b:box(s * ax, 0.14, 14.4, 2.6, 6.4, 1.8, "black")
				b:box(s * ax, 3.6, 13.4, 1.9, 1.7, 0.2, if i % 2 == 0 then "glowCold" else "glowRed", { collide = false, shadow = false })
				b:box(s * ax, 6.1, 13.4, 2.2, 0.6, 0.2, "gold", { collide = false })
			end
		end
		b:box(28, 0.14, 7, 3, 3.6, 7, "wood") -- бар
		b:box(32, 8.4, 6, 1, 1.2, 1.8, "dark", { collide = false, name = "Stereo" })
		b:box(32.6, 0.14, 7, 1.4, 8, 7, "gold")
		sofa(b, -20, -15, 180, "velvet")
		b:box(0, 9.6, 17.2, 28, 3, 0.6, "dark", { collide = false, text = { "КАЗИНО «ФОРТУНА»", "Both", { 255, 214, 110 } } })
		for i = -6, 6 do
			b:box(i * 2.2, 9.2, 17.6, 0.5, 0.5, 0.5, if i % 2 == 0 then "glow" else "glowRed", { collide = false, shadow = false, light = if i % 6 == 0 then { 20, 1.4, { 255, 190, 90 } } else nil })
		end
		for _, x in { -30, 30 } do
			b:box(x, 0, 21, 1.6, 11, 1.6, "marble")
			b:box(x, 0, 21, 2.3, 0.8, 2.3, "gold", { collide = false })
			b:box(x, 10.4, 21, 2.3, 0.8, 2.3, "gold", { collide = false })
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
		-- ринг за тренажёрами: канаты, угловые стойки, мешок
		b:box(-84, 0.14, -57, 13, 0.5, 9, "sofa2")
		for _, sx in { -1, 1 } do
			for _, sz in { -1, 1 } do
				b:box(-84 + sx * 6.3, 0.14, -57 + sz * 4.3, 0.5, 4.6, 0.5, if sx == sz then "red" else "blue")
			end
			for i = 1, 3 do
				b:box(-84, 0.6 + i * 1.1, -57 + sx * 4.3, 12.6, 0.14, 0.14, "white", { collide = false, shadow = false })
			end
		end
		b:box(-69, 3.4, -60, 1.8, 5, 1.8, "wine")
		b:box(-69, 8.4, -60, 0.15, 3.6, 0.15, "steel", { collide = false })
		-- точка Б: автосалон
		house(b, 60, -78, 104, -44, { h = 13, wall = "panel2", floor = "marble", step = 9, doorWide = 9, roof = "roofRed", doors = { s = { 72, 94 }, w = { -62 }, n = { 88 } }, lampColor = { 236, 242, 255 } })
		b:zone("SiteB", 82, -58, 24, 20, 0.14, "Б")
		b:box(82, 10, -43.2, 22, 2.4, 0.4, "blue", { collide = false, text = { "АВТО ИЗ ГЕРМАНИИ", "Both", { 255, 255, 255 } } })
		sedan(b, 68, -66, 14, "pearl", false)
		sedan(b, 97, -64, 346, "black", false)
		desk(b, 84, -74, 7, 2.6, "wood")
		b:crate(74, -49, 4, { ry = 8 })
		b:box(83, 0.14, -65, 9, 0.5, 7, "steel") -- подиум
		b:box(83, 0.64, -65, 8, 3, 0.8, "glass")
		b:box(92, 0.14, -52, 7, 3.6, 2, "wood")
		for i = 0, 3 do -- флажки над витриной
			b:box(66 + i * 11, 12.9, -43, 0.2, 5, 0.2, "steel", { collide = false })
			b:box(67.4 + i * 11, 15.6, -43, 2.6, 1.8, 0.1, if i % 2 == 0 then "red" else "blue", { collide = false })
		end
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
		cover(b, { { "car", -48, -8, 4, "red" }, { "car", 48, -14, 178, "white" }, { "car", -20, -32, 88, "steel" }, { "truck", 24, -34, 92, "blue" }, { "crates", -4, -46, 12 }, { "block", 34, -50, 90 }, { "block", -34, -54, 90 }, { "bags", -88, 6, 0 }, { "bags", 92, 8, 0 }, { "crates", -70, 22, 6 }, { "crates", 88, 26, 8 }, { "car", -92, -18, 92, "green" }, { "car", 88, -26, 86, "rust" }, { "crates", -36, 54, 14 }, { "crates", 30, 56, 7 }, { "block", 0, 52 }, { "block", 44, 58, 90 }, { "drum", -66, 32, 0, "Fuel" } })
		for _, w in { { -16, 64, 0, "slab", "panel", "concrete" }, { 18, 64, 0, "slab", "panel", "concrete" }, { -14, -62, 0, "slab", "panel", "concrete" }, { 14, -62, 0, "slab", "panel", "concrete" }, { -34, 74, 90, "slab", "panel", "concrete" }, { 40, 76, 90, "slab", "panel", "concrete" }, { -40, -76, 90, "slab", "panel", "concrete" }, { 36, -76, 90, "slab", "panel", "concrete" } } do
			screen(b, w[1], w[2], w[3], w[4], w[5], w[6])
		end
		bin(b, 56, 56)
		bin(b, -56, -36)
		trees(b, { { -60, 10 }, { -76, -10 }, { 72, -8 }, { 94, -8 }, { -100, 24 }, { 102, 52 }, { -36, 46 }, { 34, 46 }, { -60, -84 }, { 52, -84 }, { -100, 80 } })
		posts(b, { { -40, 26 }, { 40, 26 }, { -40, -24 }, { 40, -24 }, { -92, 34 }, { 92, 34 }, { 0, 60 }, { 0, -56 }, { -56, -60 }, { 54, -60 }, { -90, -32 } })
		b:spawns("SpawnT", 2, 78, 0, 5, 2, 5)
		b:spawns("SpawnG", -2, -78, 180, 5, 2, 5)
		return b
	end
end
