--[[
	Постановочные карты: «Захваченный дом», куда правительство приезжает на автобусе, и «Полигон» для обучения.
	Детали автобуса носят имена Bus, BusDoor и BusWheel: в начале раунда их возит src/client/Ride.luau.
	Мишени полигона — Target: их роняет src/server/arena/Train.luau. Метки Point — места сцены.
]]
local Builder = require("./builder")

return function(Maps)
	local K = Maps.Kit
	local theme, blocks, woods, house = K.theme, K.blocks, K.woods, K.house
	local desk, cupboard, bed, sofa = K.desk, K.cupboard, K.bed, K.sofa
	local road, path, fence, bin = K.road, K.path, K.fence, K.bin
	local cover, posts, trees = K.cover, K.posts, K.trees

	--[[ Небольшой автобус: нос в -Z, дверь справа впереди (в +X). Стоит уже открытым, как в конце пути.
		Пол салона на высоте 1.5: те же числа знает Ride. ]]
	local function bus(b, x, z, ry)
		local a = math.rad(ry)
		local function part(dx, y, dz, sx, sy, sz, m, o)
			o = o or {}
			o.ry, o.name = ry, o.name or "Bus"
			b:box(x + math.cos(a) * dx + math.sin(a) * dz, y, z - math.sin(a) * dx + math.cos(a) * dz, sx, sy, sz, m, o)
		end
		local soft = { collide = false, shadow = false }
		local function trim(dx, y, dz, sx, sy, sz, m, light)
			part(dx, y, dz, sx, sy, sz, m, { collide = false, shadow = false, light = light })
		end
		part(0, 1.1, 0, 8, 0.4, 22, "dark")
		part(-3.88, 1.5, 0, 0.24, 2.8, 22, "bus")
		part(3.88, 1.5, 2.2, 0.24, 2.8, 17.6, "bus")
		part(3.88, 1.5, -10.7, 0.24, 6.7, 0.6, "bus")
		part(-3.88, 7.4, 0, 0.24, 0.8, 22, "bus")
		part(3.88, 7.4, 0, 0.24, 0.8, 22, "bus")
		trim(-4.03, 2.5, 0, 0.08, 0.7, 22, "stripe")
		trim(4.03, 2.5, 2.2, 0.08, 0.7, 17.6, "stripe")
		for i, dz in { -8.3, -3, 2.3, 7.8 } do -- окна и стойки
			part(-3.88, 4.3, dz, 0.16, 3.1, if i == 4 then 5.6 else 4.9, "glass")
			if i > 1 then
				part(3.88, 4.3, dz, 0.16, 3.1, if i == 4 then 5.6 else 4.9, "glass")
			end
		end
		for _, dz in { -5.65, -0.35, 4.95, 10.85 } do
			part(-3.88, 4.3, dz, 0.26, 3.1, 0.35, "bus")
			part(3.88, 4.3, dz, 0.26, 3.1, 0.35, "bus")
		end
		part(0, 8.2, 0, 8, 0.35, 22, "bus")
		trim(0, 8.55, 0, 6.6, 0.3, 20.6, "bus")
		-- нос и корма
		part(0, 1.1, -10.9, 7.6, 2.9, 0.3, "bus")
		part(0, 4, -10.9, 7.5, 3.4, 0.16, "glass")
		part(0, 7.4, -10.9, 7.6, 0.8, 0.3, "bus")
		part(0, 7.5, -11.12, 4.4, 0.7, 0.12, "dark", { collide = false, shadow = false, text = { "СЛУЖЕБНЫЙ", "Both", { 255, 214, 120 } } })
		part(0, 1.1, 10.9, 7.6, 7.1, 0.3, "bus")
		trim(0, 4.6, 11.1, 5.4, 2.2, 0.1, "glassDark")
		trim(0, 0.8, -11.2, 8.1, 0.7, 0.4, "dark")
		trim(0, 0.8, 11.2, 8.1, 0.7, 0.4, "dark")
		for _, s in { -1, 1 } do
			trim(s * 2.9, 2, -11.1, 1, 0.8, 0.14, "glow", { 30, 1.1, { 255, 238, 206 } })
			trim(s * 3.2, 2.2, 11.1, 0.7, 1.1, 0.14, "glowRed")
			trim(s * 4.5, 5.6, -10.6, 0.7, 1.3, 0.16, "dark")
			for _, dz in { -4.4, 6.8 } do
				part(s * 3.55, 0, dz, 1, 2.8, 2.8, "rubber", { shape = "Cylinder", name = "BusWheel" })
				part(s * 4.07, 0.75, dz, 0.1, 1.3, 1.3, "steel", { shape = "Cylinder", name = "BusWheel", collide = false })
			end
		end
		-- салон
		part(-1.95, 1.5, -10.3, 3.7, 2.2, 0.9, "dark")
		part(-1.95, 3.9, -9.75, 1.5, 0.14, 1.5, "rubber", { collide = false, shadow = false, rx = 50 })
		for _, s in { { -1.95, -7.6 }, { -1.95, -2.4 }, { 1.95, 2.4 }, { -1.95, 2.8 }, { 1.95, 7.2 }, { -1.95, 8 } } do
			part(s[1], 1.5, s[2] + 0.1, 2.7, 0.75, 1.9, "seat")
			part(s[1], 2.25, s[2] + 1.15, 2.7, 2.6, 0.3, "seat")
		end
		trim(1.2, 1.5, -6.4, 0.14, 6.7, 0.14, "steel")
		trim(0, 7.9, 1, 0.5, 0.2, 12, "glow", { 13, 0.7, { 255, 232, 200 } })
		part(4.14, 1.4, -4.6, 0.14, 6, 3.7, "glassDark", { name = "BusDoor", collide = false, shadow = false })
	end

	-- ЗАХВАЧЕННЫЙ ДОМ ----------------------------------------------------------------------------------
	function Maps.Cottage()
		local t = theme({ bus = { { 214, 208, 190 }, "Metal" }, stripe = { { 58, 92, 132 }, "Metal" }, seat = { { 88, 62, 52 }, "Fabric" }, fence = { { 98, 84, 66 }, "WoodPlanks" } }, { floor = "grass", walls = { "forest", "hedge" }, cap = false, low = 16, high = 26, seed = 113, facade = woods })
		local b = Builder.new({ bounds = { -118, -98, 118, 98 }, theme = t })
		b:open(-108, -88, 108, 88)
		b:finish()
		road(b, 0, -72, 216, 14, "x")
		path(b, 0, -61, 216, 5)
		for _, s in { -1, 1 } do -- объездные дорожки к боковым калиткам
			b:box(s * 72, 0, 10, 9, 0.07, 138, "dirt", { collide = false, shadow = false })
		end
		path(b, -31, -22, 9, 40, "gravel")
		path(b, 0, -25, 5, 32)

		-- кирпичный забор: от автобуса окна дома не видны
		fence(b, -62, -42, 62, -42, 8.4, "brick", { { -36, -27 }, { 14, 18.8 } })
		fence(b, -62, -42, -62, 62, 8.4, "brick", { { 8, 13 }, { 44, 48.8 } })
		fence(b, 62, -42, 62, 62, 8.4, "brick", { { -14, -9 }, { 40, 44.8 } })
		fence(b, -62, 62, 62, 62, 8.4, "brick", { { -24, -19 }, { 26, 31 } })
		for x = -60, 60, 12 do
			b:box(x, 8.4, -42, 1.4, 0.6, 1.4, "seam", { collide = false })
		end
		b:box(-38.6, 0, -39, 0.3, 7.6, 5, "green", { ry = 24 }) -- створки ворот настежь
		b:box(-24.6, 0, -39, 0.3, 7.6, 5, "green", { ry = -24 })
		b:box(-31, 0, -35, 9, 4, 1.4, "bag") -- за воротами мешки

		-- дом: зал посередине, комнаты по углам, кухня сзади
		house(b, -26, -8, 26, 30, { h = 11, wall = "brick2", gable = 9, roof = "roofRed", trim = "log", step = 8, lampGap = 18,
			doors = { n = { 0 }, s = { 6 }, w = { 20 }, e = { 0 } },
			inner = {
				{ -11, -8, -11, 30, { 4, 24 } }, { 11, -8, 11, 30, { 10 } },
				{ -11, 17, 11, 17, { -4 } }, { -26, 12, -11, 12, { -19 } }, { 11, 9, 26, 9, { 20 } },
			} })
		b:box(0, 0, -10.4, 8, 0.6, 4, "seam")
		b:zone("HoldZone", 0, 4.5, 20, 22, 0.14, nil, "yellow")
		sofa(b, -6, 12, 0, "sofa")
		desk(b, 6, 6, 5, 3)
		cupboard(b, 9.4, -2, 2, 5)
		b:box(0, 0.14, 2, 9, 0.08, 7, "carpet", { collide = false, shadow = false })
		bed(b, -21, 2, true)
		cupboard(b, -24.4, -3, 2, 5)
		desk(b, 21, 14, 4, 3)
		bed(b, 21, -4, true)
		cupboard(b, 13, 20, 2, 6)
		desk(b, -4, 28, 12, 2.4, "white")
		b:box(8.6, 0.14, 21, 2.8, 5.6, 2.8, "white")
		-- окна подпёрты мешками, поперёк досок
		for _, p in { { -18, -10.6 }, { 18, -10.6 } } do
			b:sandbags(p[1], p[2], 9, 0, 3)
			b:box(p[1], 6.2, -8.7, 5.6, 0.6, 0.2, "planks", { rz = 8, collide = false })
		end

		-- точка А: гараж и машина во дворе; точка Б: баня и поленница
		b:zone("SiteA", -44, -20, 22, 20, 0.08, "A")
		K.openGarage(b, -54, -2, -1, "brick2")
		cover(b, { { "car", -44, -26, 74, "blue" }, { "crates", -37, -14, 8 }, { "bags", -50, -12, 20 }, { "drum", -57, -34, 0, "Fuel" } })
		b:zone("SiteB", 45, 30, 20, 20, 0.08, "Б")
		house(b, 38, 44, 58, 56, { h = 8.6, wall = "logDark", gable = 5, roof = "roofGreen", trim = "log", step = 8, doors = { n = { 44 }, w = { 50 } } })
		b:box(52, 0, 24, 3, 4.6, 9, "log")
		b:box(40, 0, 38, 7, 4, 2, "log")
		cover(b, { { "bags", 40, 20, 0 }, { "crates", 54, 34, 12 }, { "drum", 58, 16, 0, "Water" }, { "bags", 34, -24, 90 }, { "car", 46, -28, 8, "white" }, { "bags", -14, 44, 0 }, { "crates", 12, 46, 14 }, { "block", -40, 34, 90 }, { "block", 36, -8 }, { "bags", 2, -30, 0 }, { "crates", -52, 52, 6 } })
		-- теплица и беседка за домом
		for _, x in { -12, 0 } do
			b:box(x, 0, 52, 0.4, 6, 10, "glass")
		end
		b:box(-6, 6, 52, 13, 0.4, 11, "planks", { name = "Roof" })

		-- соседи
		house(b, -104, -34, -82, -16, { h = 9, wall = "logGreen", gable = 6, roof = "roofRed", trim = "log", step = 8, doors = { e = { -28 }, s = { -96 } } })
		house(b, 82, 6, 104, 24, { h = 9, wall = "logBlue", gable = 6, roof = "roofGreen", trim = "log", step = 8, doors = { w = { 18 }, n = { 96 } } })
		house(b, -104, 40, -82, 58, { h = 9, wall = "plaster", gable = 6, roof = "roofGreen", trim = "log", step = 8, doors = { e = { 52 }, n = { -96 } } })
		house(b, 82, -40, 104, -24, { h = 9, wall = "brick", gable = 6, roof = "roofRed", trim = "log", step = 8, doors = { w = { -30 }, s = { 94 } } })
		cover(b, { { "car", -84, -4, 6, "rust" }, { "bags", -74, -24, 0 }, { "bags", 74, -22, 0 }, { "crates", -88, 24, 10 }, { "crates", 90, 38, 6 }, { "bags", -72, 32, 0 }, { "bags", 72, 22, 0 }, { "car", 84, 56, 170, "teal" }, { "block", -30, 74, 90 }, { "block", 30, 76, 90 }, { "bags", 0, 70, 0 }, { "crates", -60, 74, 8 }, { "crates", 62, 74, 4 } })
		-- заставы на углах дороги: от автобуса вдоль улицы не простреливают
		cover(b, { { "wall", -44, -56, 90, "fence" }, { "wall", 48, -56, 90, "fence" }, { "wall", 14, -50, 0, "fence" }, { "car", 40, -79, 92, "steel" } })
		bin(b, -20, -46)
		trees(b, { { -70, -50 }, { 70, -52 }, { -96, -50 }, { 98, -52 }, { -80, 8 }, { 80, -8 }, { -46, 20 }, { 34, 6 }, { -34, 50 }, { 24, 54 }, { -96, 74 }, { 96, 74 }, { -14, 78 }, { 46, 82 }, { -78, 72 }, { 100, -4 }, { -102, 4 }, { 78, 44 } }, "leaf2", "forest")
		posts(b, { { -56, -83 }, { 0, -83 }, { 58, -83 }, { -40, 0 }, { 32, -20 }, { -66, 30 }, { 66, 8 }, { 0, 58 }, { 70, 66 }, { -70, 68 } }, { h = 15, range = 36, power = 1.4 })

		bus(b, 2, -72, -90)
		b:mark("Case", 3, 0, -34) -- режим «Документы»: посередине двора, а не в доме
		b:mark("BusStop", 2, 0, -72, 0, -90)
		b:mark("BusFrom", -95, 0, -72, 0, -90)
		b:spawns("SpawnG", 9, -62, 180, 5, 1, 5.2)
		for _, p in { { 3, 23 }, { -19, 22 }, { 18, 23 }, { -18, 7 }, { 17, 3 } } do
			b:spawns("SpawnT", p[1], p[2], 0, 1, 1, 1)
		end
		return b
	end

	-- ПОЛИГОН: обучение -------------------------------------------------------------------------------------
	function Maps.Range()
		local t = theme({ sand = { { 184, 160, 116 }, "Sand" }, target = { { 196, 74, 52 }, "Metal" }, wire = { { 96, 92, 90 }, "CorrodedMetal" } }, { floor = "dirt", walls = { "forest", "hedge" }, cap = false, low = 16, high = 26, seed = 61, facade = woods })
		local b = Builder.new({ bounds = { -108, -50, 108, 50 }, theme = t })
		b:open(-98, -40, 98, 40)
		b:finish()
		local function board(x, z, text, ry)
			b:box(x, 6.6, z, 11, 2.2, 0.3, "dark", { collide = false, ry = ry or 90, text = { text, "Both", { 255, 236, 200 } } })
			b:box(x, 0, z - 5, 0.4, 8.8, 0.4, "steel")
			b:box(x, 0, z + 5, 0.4, 8.8, 0.4, "steel")
		end
		local function line(x, z, d, mat)
			b:box(x, 0.02, z, 0.7, 0.06, d, mat or "yellow", { collide = false, shadow = false })
		end
		local function lane(x, z, w, d, mat)
			b:box(x, 0, z, w, 0.05, d, mat, { collide = false, shadow = false })
		end
		-- две полосы: по северной на восток, по южной обратно
		b:box(-12, 0, 0, 172, 11, 1.2, "panel")
		lane(-12, -20, 172, 9, "gravel")
		lane(-12, 20, 172, 9, "gravel")
		lane(86, 0, 22, 78, "gravel")

		b:spawns("SpawnG", -90, -20, 270, 1, 1, 1)
		b:mark("Walk", -72, 0, -20)
		board(-80, -34, "ПОЛИГОН")
		line(-70, -20, 30)
		lane(-56, -20, 26, 24, "asphalt")
		for z = -30, -10, 5 do
			b:box(-56, 0.03, z, 24, 0.06, 0.4, "line", { collide = false, shadow = false })
		end
		line(-42, -20, 30, "red")
		b:mark("Sprint", -41, 0, -20)
		board(-41, -34, "БЕГ")

		-- проволока: под первой — присев, под второй — ползком
		local function wire(x1, x2, h)
			lane((x1 + x2) / 2, -20, x2 - x1, 38, "sand")
			for x = x1, x2, 3 do
				for _, z in { -38.5, -29, -20, -11, -1.4 } do
					b:box(x, 0, z, 0.25, h, 0.25, "wire", { collide = false })
				end
				b:box(x, h, -20, 0.12, 0.12, 38, "wire", { collide = false })
			end
			for z = -36, -4, 4 do
				b:box((x1 + x2) / 2, h, z, x2 - x1, 0.1, 0.1, "wire", { collide = false, rx = 0 })
			end
		end
		wire(-37, -28, 4.9)
		b:mark("Crouch", -25, 0, -20)
		wire(-21, -9, 2.7)
		b:mark("Prone", -5, 0, -20)

		-- угол: мишень видно, только если выглянуть
		b:box(8, 0, -27, 1.6, 9.5, 25, "concrete")
		b:mark("Lean", 5, 0, -16.6)
		board(3, -34, "УГОЛ")
		local function target(x, z)
			b:box(x, 0, z, 0.9, 0.35, 2.4, "dark", { collide = false })
			b:box(x, 0.35, z, 0.3, 4, 1.9, "target", { name = "Target" })
			b:box(x, 4.45, z, 0.3, 1.3, 1.1, "target", { name = "Target" })
			b:box(x - 0.18, 2.2, z, 0.06, 1, 1, "white", { name = "Target", collide = false })
		end
		target(21, -26)
		b:mark("Corner", 21, 0, -26)

		-- тир
		line(30, -20, 36)
		b:box(32, 0, -28, 2, 3.4, 14, "planks")
		cover(b, { { "crates", 24.6, -36, 5 } })
		board(30, -34, "ТИР")
		b:mark("Shop", 27, 0, -18)
		b:mark("Shoot", 28, 0, -18)
		for i, p in { { 44, -24 }, { 54, -14 }, { 66, -27 } } do
			target(p[1], p[2])
			b:mark("Mark" .. i, p[1], 0, p[2])
		end
		b:sandbags(72, -24, 28, 90, 5)
		b:mark("Turn", 84, 0, -16)

		-- яма для гранат
		b:mark("Throw", 71, 0, 22)
		b:box(67, 0, 18, 1.4, 3.6, 30, "concrete")
		board(74, 34, "ГРАНАТЫ")
		b:zone("Pit", 46, 20, 26, 26, 0.05, nil, "red")
		lane(46, 20, 26, 26, "sand")
		cover(b, { { "drum", 42, 26, 0, "Water" }, { "crates", 48, 14, 9 } })

		-- заряд за бетонным блоком
		b:mark("Down", 31, 0, 20)
		b:box(27, 0, 20, 2, 4.4, 13, "concrete")
		b:mark("Bang", 14, 0, 20)
		lane(14, 20, 12, 12, "seam")

		-- палатка медика
		for _, p in { { 1, 13 }, { 1, 27 }, { -9, 13 }, { -9, 27 } } do
			b:box(p[1], 0, p[2], 0.5, 8, 0.5, "steel")
		end
		b:box(-4, 8, 20, 13, 0.4, 17, "tarp", { name = "Roof" })
		b:mark("Heal", -4, 0, 20)
		b:lamp(-4, 7.6, 20, { w = 2, d = 0.7, range = 20, power = 1.1 })
		bed(b, -4, 28, true)

		-- тёмный подвал
		house(b, -38, 1, -14, 39, { h = 9, wall = "concreteDark", partition = "concreteDark", floor = "seam", blind = true, dark = true, roof = "roof", doors = { e = { 20 }, w = { 12 } }, inner = { { -22, 1, -22, 39, { 32 } }, { -30, 1, -30, 39, { 8 } } } })
		b:mark("Dark", -11, 0, 20)
		b:mark("Light", -42, 0, 12)

		-- раненый и место, куда его тащить
		b:mark("Mate", -48, 0, 30)
		b:mark("Med", -60, 0, 10)
		b:box(-60, 0.02, 10, 7, 0.06, 7, "white", { collide = false, shadow = false })
		b:box(-60, 0.05, 10, 5, 0.06, 1.4, "red", { collide = false, shadow = false })
		b:box(-60, 0.05, 10, 1.4, 0.06, 5, "red", { collide = false, shadow = false })
		b:mark("Charge", -66, 0, 30)
		b:zone("SiteA", -66, 30, 9, 9, 0.05, "A")

		-- дом с двумя противниками
		b:box(-73, 0, 5, 1.2, 10, 8, "brick")
		b:box(-73, 0, 21, 1.2, 10, 12, "brick")
		b:box(-73, 0, 36, 1.2, 10, 7, "brick")
		b:mark("Fight", -70, 0, 12)
		b:zone("HoldZone", -85, 20, 20, 30, 0.05, nil, "yellow")
		cover(b, { { "crates", -82, 8, 10 }, { "bags", -84, 26, 90 }, { "block", -90, 18, 90 } })
		b:spawns("SpawnT", -93, 8, 270, 1, 1, 1)
		b:spawns("SpawnT", -93, 31, 270, 1, 1, 1)
		posts(b, { { -86, -8 }, { -48, -37 }, { -2, -37 }, { 40, -5 }, { 82, 34 }, { 58, 6 }, { 22, 36 }, { -52, 37 }, { -84, 37 } }, { h = 15, range = 36, power = 1.4 })
		trees(b, { { -94, -36 }, { 94, -36 }, { 94, 36 }, { -96, 14 } }, "leaf2", "forest")
		return b
	end
end
