-- Восемь карт и сцена лобби. Координаты в стадах: X — восток, Z — юг. Террористы на юге (в метро — на западе).
local Builder = require("./builder")
local hash = Builder.hash

local function mats(extra)
	local m = {
		paint = { { 214, 74, 48 }, "SmoothPlastic" },
		dark = { { 38, 40, 42 }, "Metal" },
		glow = { { 255, 238, 205 }, "Neon" },
		glowRed = { { 255, 70, 44 }, "Neon" },
		glowCold = { { 214, 236, 255 }, "Neon" },
		crate = { { 158, 116, 70 }, "WoodPlanks" },
		crateEdge = { { 112, 78, 46 }, "Wood" },
		barrelBlue = { { 52, 92, 128 }, "Metal" },
		barrelRed = { { 162, 58, 40 }, "Metal" },
		barrelDark = { { 62, 64, 62 }, "Metal" },
		pipe = { { 128, 118, 104 }, "Metal" },
		pipeRed = { { 146, 62, 46 }, "Metal" },
		bag = { { 176, 156, 116 }, "Fabric" },
		rubber = { { 28, 28, 30 }, "Rubber" },
		glassDark = { { 44, 58, 66 }, "Glass", 0.25 },
		glass = { { 170, 205, 215 }, "Glass", 0.6 },
		steel = { { 108, 114, 118 }, "Metal" },
		plate = { { 96, 100, 104 }, "DiamondPlate" },
		rust = { { 130, 82, 56 }, "CorrodedMetal" },
		cloth = { { 92, 98, 74 }, "Fabric" },
		wood = { { 120, 82, 50 }, "Wood" },
		planks = { { 146, 108, 70 }, "WoodPlanks" },
		concrete = { { 142, 140, 134 }, "Concrete" },
		concreteDark = { { 92, 92, 92 }, "Concrete" },
		white = { { 226, 226, 220 }, "SmoothPlastic" },
		yellow = { { 224, 172, 52 }, "SmoothPlastic" },
		red = { { 176, 54, 42 }, "SmoothPlastic" },
		green = { { 78, 108, 72 }, "Metal" },
		blue = { { 60, 98, 142 }, "Metal" },
		orange = { { 206, 112, 48 }, "Metal" },
		grey = { { 120, 124, 126 }, "Metal" },
		teal = { { 62, 120, 118 }, "Metal" },
		invisible = { { 255, 255, 255 }, "SmoothPlastic", 1 },
	}
	for k, v in extra do
		m[k] = v
	end
	return m
end

local Maps = {}

-- Экран перед базой: выйти можно с боков, прострелить насквозь нельзя
local function screen(b, x, z, sx, sz, h, mat, cap)
	b:box(x, 0, z, sx, h, sz, mat)
	b:box(x, h, z, sx + 0.8, 0.7, sz + 0.8, cap)
	b:box(x, 0, z, sx + 0.5, 1.2, sz + 0.5, cap, { collide = false })
end

-- ПЕСЧАНИК ---------------------------------------------------------------------------

function Maps.Sandstone()
	local theme = {
		mats = mats({
			sand = { { 212, 184, 136 }, "Sand" },
			street = { { 188, 164, 126 }, "Cobblestone" },
			stoneFloor = { { 172, 148, 112 }, "Sandstone" },
			w1 = { { 206, 176, 132 }, "Plaster" },
			w2 = { { 220, 196, 154 }, "Plaster" },
			w3 = { { 192, 156, 112 }, "Sandstone" },
			w4 = { { 200, 150, 112 }, "Plaster" },
			trim = { { 164, 130, 92 }, "Sandstone" },
			shade = { { 74, 58, 44 }, "Wood" },
			shutter = { { 74, 112, 118 }, "WoodPlanks" },
			shutter2 = { { 128, 72, 48 }, "WoodPlanks" },
			rug = { { 156, 52, 44 }, "Fabric" },
			rug2 = { { 206, 158, 72 }, "Fabric" },
			rug3 = { { 58, 92, 118 }, "Fabric" },
			leaf = { { 92, 122, 58 }, "Grass" },
			trunk = { { 126, 94, 62 }, "Wood" },
			water = { { 78, 132, 150 }, "Glass", 0.25 },
		}),
		floor = "sand", ceil = "w3", walls = { "w1", "w2", "w3", "w4", "w1" }, cap = "trim", capHeight = 0.9, low = 15, high = 25, seed = 5, chunk = 13,
	}
	function theme.facade(b, r)
		b:onWall(r, 0, r.y, r.len, 1.5, 0.35, "trim", { collide = false })
		if r.cell.roof then
			for a = -r.len / 2 + 7, r.len / 2 - 5, 16 do
				b:onWall(r, a, 7.2, 0.7, 0.9, 0.6, "glow", { collide = false, shadow = false, light = { 20, 1.3, { 255, 206, 140 } } })
			end
			return
		end
		local n = math.floor(r.len / 9)
		for i = 0, n - 1 do
			local a = (i - (n - 1) / 2) * (r.len / n)
			local h = hash(r.seed, i, 2)
			if h < 0.62 then
				b:onWall(r, a, 6.4, 3, 4, 0.25, "shade", { collide = false })
				b:onWall(r, a, 6, 3.8, 0.4, 0.6, "trim", { collide = false })
				local s = if hash(r.seed, 9, 1) < 0.5 then "shutter" else "shutter2"
				b:onWall(r, a - 2.2, 6.4, 1.3, 4, 0.3, s, { collide = false })
				b:onWall(r, a + 2.2, 6.4, 1.3, 4, 0.3, s, { collide = false })
			elseif h < 0.74 then
				b:onWall(r, a, 0, 3.6, 7, 0.3, "shutter2", { collide = false })
				b:onWall(r, a, 7, 4.4, 0.6, 0.6, "trim", { collide = false })
			elseif h < 0.86 then
				b:onWall(r, a, 7.6, 5.4, 0.25, 3, if h < 0.8 then "rug" else "rug2", { collide = false })
			end
		end
	end
	local b = Builder.new({ bounds = { -100, -92, 100, 92 }, theme = theme })
	b:open(-28, 62, 30, 88, { floor = "street" })
	b:open(30, 68, 92, 82, { floor = "street" })
	b:open(74, -14, 92, 82)
	b:open(44, -58, 92, -14, { floor = "stoneFloor" })
	b:open(-6, 20, 10, 62, { floor = "street" })
	b:open(-12, -30, 14, 24, { floor = "street" })
	b:open(-6, -64, 8, -30, { floor = "street" })
	b:open(-32, -88, 36, -62, { floor = "street" })
	b:open(36, -80, 72, -66, { floor = "street" })
	b:open(54, -66, 70, -58, { floor = "stoneFloor" })
	b:open(14, -4, 56, 8, { floor = "stoneFloor" })
	b:open(44, -14, 56, 8, { floor = "stoneFloor" })
	b:open(-72, 64, -28, 78, { floor = "street" })
	b:open(-80, 14, -64, 78, { floor = "stoneFloor", roof = 12, cap = 19 })
	b:open(-80, 64, -64, 78, { floor = "street" })
	b:open(-64, 8, -12, 20, { floor = "stoneFloor", roof = 11, cap = 18 })
	b:open(-80, 8, -64, 20, { floor = "stoneFloor", roof = 12, cap = 19 })
	b:open(-94, -46, -46, 0, { floor = "stoneFloor" })
	b:open(-78, 0, -66, 8, { floor = "stoneFloor", roof = 9, cap = 19, plain = true })
	b:open(-46, -28, -12, -16, { floor = "street" })
	b:open(-62, -82, -32, -70, { floor = "street" })
	b:open(-62, -70, -50, -46, { floor = "stoneFloor" })
	b:finish()

	-- точка А: помост с лестницами
	b:box(69, 0, -39, 26, 2.4, 18, "trim")
	b:stairs(52.6, -39, "+x", 10, 2.4, 0, "stoneFloor")
	b:stairs(69, -26.6, "-z", 12, 2.4, 0, "stoneFloor")
	b:zone("SiteA", 69, -39, 24, 16, 2.4, "A")
	b:crate(77, -44, 4.6, { y = 2.4 })
	b:crate(62, -44.4, 3.4, { y = 2.4, ry = 14 })
	b:crate(77, -43.6, 3, { y = 7, ry = 20 })
	b:crate(86, -22, 5)
	b:crate(50, -52, 5, { ry = 8 })
	b:barrel(88.4, -54, "Oil")
	b:barrel(85.6, -54.4, "Water")
	b:sandbags(58, -20, 10, 0)

	-- длинная улица
	b:car(87, 34, 8, "rust")
	b:crate(77, 12, 4.4)
	b:crate(77.2, 7.4, 3.4, { ry = 12 })
	b:barrel(89, 6, "Water")
	b:barrel(77, 52, "Fuel")
	b:crate(88, 60, 4.6, { ry = 20 })
	b:box(83, 11, 26, 18, 2.6, 3, "w3")
	b:box(75.4, 0, 26, 2.6, 11, 3.4, "trim")
	b:box(90.6, 0, 26, 2.6, 11, 3.4, "trim")

	-- центр: ворота, ящики
	b:wall(-12, -4, 14, -4, 12, 1.4, "w3", { { 7, 11.6, 0, 9 }, { 16, 20.6, 0, 9 } })
	b:crate(-8, 13, 4.6)
	b:crate(-8.4, 13.2, 3, { y = 4.6, ry = 18 })
	b:crate(9.6, -20, 4.4, { ry = 6 })
	b:barrel(-9, -12, "Water")
	b:sandbags(4, 44, 7, 0)
	b:box(2, 10.5, 40, 16, 2.4, 2.6, "w3")

	-- точка Б: дворик с колодцем
	b:zone("SiteB", -72, -24, 24, 20, 0, "Б")
	b:box(-60, 0, -9, 7, 2.4, 7, "trim")
	b:box(-60, 2, -9, 5.4, 0.5, 5.4, "water", { collide = false, liquid = "Water" })
	b:box(-63, 2.4, -9, 0.6, 5, 0.6, "wood")
	b:box(-57, 2.4, -9, 0.6, 5, 0.6, "wood")
	b:box(-60, 7.2, -9, 7.4, 0.6, 2.4, "shutter2")
	b:crate(-80, -30, 5)
	b:crate(-79.6, -30.4, 3.4, { y = 5, ry = 15 })
	b:crate(-66, -31, 4, { ry = 9 })
	b:car(-88, -10, 90, "blue")
	b:barrel(-91, -42, "Oil")
	b:barrel(-88, -43, "Oil")
	b:wall(-46, -40, -58, -40, 6, 1.2, "w3", { { 4, 7.5, 3, 6 } })

	-- проход к точке Б и нижний туннель
	b:wall(-30, -28, -30, -16, 12, 1.4, "w3", { { 3.4, 8.6, 0, 9 } })
	b:crate(-38, -25, 3.6)
	b:crate(-72, 40, 4.4, { ry = 5 })
	b:crate(-67.4, 27, 3.8)
	b:barrel(-78, 52, "Water")
	b:crate(-40, 10.4, 3.6)
	b:pipe(-38, 8.6, 19, 40, 0.8, "x", "Water")

	-- рынок на западной улице
	for i, m in { "rug", "rug2", "rug3" } do
		local x = -36 - i * 9
		b:box(x, 6.4, 66.4, 7, 0.3, 4.4, m, { rx = -9, collide = false })
		b:box(x - 3, 0, 68, 0.3, 6.2, 0.3, "wood")
		b:box(x + 3, 0, 68, 0.3, 6.2, 0.3, "wood")
		b:box(x, 0, 66.6, 6, 3, 2.6, "planks")
		b:box(x - 1.4, 3, 66.6, 1.6, 0.8, 1.6, if i == 2 then "leaf" else "rug2")
	end
	-- верёвки с тканью над улицей
	for i, m in { "rug3", "rug", "rug2", "rug3" } do
		b:box(83, 13.4, 40 + i * 7, 17, 0.08, 0.08, "dark", { collide = false })
		b:box(78 + i * 2.4, 10.6, 40 + i * 7, 2.6, 2.8, 0.1, m, { collide = false })
	end

	-- базы
	b:truck(-20, 72, 90, "green")
	b:crate(25, 84, 4.6)
	b:crate(21, 85.6, 3.4, { ry = 12 })
	b:barrel(26, 65, "Fuel")
	b:car(26, -80, 90, "steel", { lit = true })
	b:sandbags(-12, -66, 9, 0)
	b:crate(-27, -84, 4.6)
	for _, p in { { -24, 85 }, { 32, 71 }, { -90, -4 }, { 88, -18 }, { -28, -65 }, { 48, -18 } } do
		b:box(p[1], 0, p[2], 1, 12, 1, "trunk", { collide = false })
		for a = 0, 3 do
			b:box(p[1], 11.6, p[2], 9, 0.35, 1.5, "leaf", { ry = a * 45 + 10, rz = if a % 2 == 0 then 9 else -9, collide = false })
		end
	end
	screen(b, 3, 66, 26, 2.4, 11, "w2", "trim")
	b:spawns("SpawnT", 4, 80, 0, 5, 2, 5)
	screen(b, 1, -66, 24, 2.4, 11, "w4", "trim")
	b:spawns("SpawnG", 2, -78, 180, 5, 2, 5)
	b:zone("HoldZone", 1, 6, 18, 14, 0, nil, "yellow")
	return b
end

-- ЗАВОД ----------------------------------------------------------------------------------

function Maps.Foundry()
	local theme = {
		mats = mats({
			hall = { { 104, 100, 96 }, "Concrete" },
			yard = { { 84, 84, 84 }, "Asphalt" },
			b1 = { { 122, 74, 58 }, "Brick" },
			b2 = { { 108, 64, 52 }, "Brick" },
			b3 = { { 120, 116, 110 }, "Concrete" },
			trim = { { 74, 70, 68 }, "Concrete" },
			melt = { { 255, 132, 36 }, "Neon" },
			melt2 = { { 255, 186, 74 }, "Neon" },
			brickHot = { { 88, 52, 42 }, "Brick" },
			window = { { 150, 170, 172 }, "Glass", 0.2 },
			roof = { { 78, 78, 80 }, "Metal" },
			grate = { { 88, 90, 92 }, "DiamondPlate" },
		}),
		floor = "hall", ceil = "roof", walls = { "b1", "b2", "b3", "b1" }, cap = "trim", capHeight = 0.7, low = 19, high = 29, seed = 11, chunk = 12,
	}
	function theme.facade(b, r)
		b:onWall(r, 0, r.y, r.len, 1.2, 0.3, "trim", { collide = false })
		local n = math.floor(r.len / 10)
		for i = 0, n - 1 do
			local a = (i - (n - 1) / 2) * (r.len / n)
			local h = hash(r.seed, i, 7)
			if r.cell.roof and r.cell.roof > 15 then
				b:onWall(r, a, 9, 6, 7, 0.2, "window", { collide = false, shadow = false })
				b:onWall(r, a, 12.3, 6, 0.3, 0.35, "dark", { collide = false })
				b:onWall(r, a, 9, 0.3, 7, 0.35, "dark", { collide = false })
				b:onWall(r, a + 5, 0, 1.4, r.cell.roof, 0.9, "steel", { collide = false })
			elseif r.cell.roof then
				if h < 0.4 then
					b:onWall(r, a, 3.4, 2.4, 3, 0.5, "grey", { collide = false })
				elseif h < 0.7 then
					b:onWall(r, a, 6.8, 1.4, 0.7, 0.5, "glowCold", { collide = false, shadow = false, light = { 18, 1.1, { 214, 232, 255 } } })
				end
			else
				b:onWall(r, a, 8, 4.6, 5, 0.2, "window", { collide = false })
				b:onWall(r, a, 7.6, 5.2, 0.4, 0.5, "trim", { collide = false })
			end
		end
	end
	local b = Builder.new({ bounds = { -94, -80, 94, 80 }, theme = theme })
	b:open(-32, 56, 42, 76, { floor = "yard" })
	b:open(-38, -76, 36, -56, { floor = "yard" })
	b:open(-36, -36, 36, 36, { roof = 26, cap = 28 })
	b:open(-14, 36, -4, 56, { roof = 11, cap = 24 })
	b:open(18, 36, 30, 56, { roof = 13, cap = 24 })
	b:open(-28, -56, -16, -36, { roof = 13, cap = 24 })
	b:open(6, -56, 16, -36, { roof = 11, cap = 24 })
	b:open(-62, -66, -50, 66, { roof = 12, cap = 22 })
	b:open(-50, 58, -32, 70, { floor = "yard" })
	b:open(-50, -70, -38, -58, { floor = "yard" })
	b:open(-50, -6, -36, 6, { roof = 10, cap = 24 })
	b:open(50, -44, 86, 44, { roof = 18, cap = 22 })
	b:open(36, 14, 50, 24, { roof = 10, cap = 24 })
	b:open(36, -26, 50, -16, { roof = 10, cap = 24 })
	b:open(58, 44, 72, 72, { roof = 12, cap = 22 })
	b:open(42, 60, 58, 72, { floor = "yard" })
	b:open(56, -72, 70, -44, { roof = 12, cap = 22 })
	b:open(36, -72, 56, -60, { floor = "yard" })
	b:finish()

	-- пульт управления: точка удержания на помосте
	b:box(0, 0, 0, 24, 4, 24, "trim")
	b:box(0, 4, 0, 24, 0.2, 24, "grate")
	b:stairs(0, 17.7, "-z", 8, 4, 0, "grate")
	b:stairs(0, -17.7, "+z", 8, 4, 0, "grate")
	b:stairs(-17.7, 6, "+x", 6, 4, 0, "grate")
	b:stairs(17.7, -6, "-x", 6, 4, 0, "grate")
	b:zone("HoldZone", 0, 0, 24, 24, 4.2, nil, "yellow")
	for _, s in { { -1, -1 }, { 1, 1 }, { -1, 1 }, { 1, -1 } } do
		b:box(s[1] * 11.2, 4.2, s[2] * 11.2, 1, 8, 1, "steel")
		b:box(s[1] * 8, 4.2, s[2] * 11.6, 7, 3, 0.5, "grey")
	end
	b:box(0, 12.2, 0, 24.4, 0.6, 24.4, "roof")
	b:box(-3, 4.2, -2, 6, 3.4, 2.4, "grey")
	b:box(-3, 7.6, -2, 5.4, 0.5, 1.8, "dark", { rx = 14 })
	for i = 0, 3 do
		b:box(-5 + i * 1.3, 7.9, -1.4, 0.5, 0.25, 0.4, if i % 2 == 0 then "glowRed" else "glowCold", { collide = false, shadow = false })
	end
	b:box(5, 4.2, 5, 3.4, 5.6, 2, "teal")
	b:lamp(0, 11.6, 5, { range = 24, power = 1.2 })
	b:lamp(0, 11.6, -5, { range = 24, power = 1.2 })

	-- жёлоб с металлом: светится и служит укрытием
	for _, s in { -1, 1 } do
		b:box(s * 26, 0, -2.6, 13, 2.6, 1.2, "brickHot")
		b:box(s * 26, 0, 2.6, 13, 2.6, 1.2, "brickHot")
		b:box(s * 26, 0, 0, 13, 1.7, 4, "melt", { light = { 26, 2, { 255, 140, 60 } }, shadow = false })
		b:box(s * 33.4, 0, 0, 5, 13, 9, "brickHot")
		b:box(s * 30.8, 1.7, 0, 0.4, 5, 4, "melt2", { collide = false, shadow = false, light = { 20, 1.8, { 255, 150, 70 } } })
	end
	-- печи у северной и южной стены
	for _, s in { -1, 1 } do
		b:box(s * -1, 0, s * 30, 9, 15, 9, "brickHot")
		b:box(s * -1, 15, s * 30, 5, 11, 5, "rust")
		b:box(s * -1, 1.4, s * 25.4, 4.4, 4.6, 0.4, "melt", { collide = false, shadow = false, light = { 20, 1.8, { 255, 130, 50 } } })
	end
	-- мостики по бокам цеха
	for _, s in { -1, 1 } do
		b:box(s * 32.6, 12, s * -7, 6, 0.5, 44, "grate")
		b:stairs(s * 32.6, s * 32.4, if s > 0 then "-z" else "+z", 5, 12.4, 0, "grate", { thin = true, run = 1.16 })
		b:box(s * 29.8, 12.5, s * -7, 0.3, 3, 44, "steel")
	end
	-- кран-балка и ковш
	b:box(0, 22.4, 18, 70, 1.6, 2, "yellow", { collide = false })
	b:box(-16, 14, 18, 0.3, 8.4, 0.3, "dark", { collide = false })
	b:box(-16, 9.6, 18, 4.6, 4.6, 4.6, "rust", { collide = false })
	b:box(-16, 13.8, 18, 3.8, 0.4, 3.8, "melt", { collide = false, shadow = false, light = { 22, 1.4, { 255, 150, 70 } } })
	for _, p in { { -18, -18 }, { 18, -18 }, { 18, 18 }, { -22, 22 } } do
		b:lamp(p[1], 25.2, p[2], { range = 40, power = 1.1, w = 5, d = 1.4 })
	end
	b:crate(-20, -20, 5)
	b:crate(-20.4, -14.6, 3.6, { ry = 12 })
	b:crate(20, 22, 5)
	b:crate(20, 27, 3.8, { ry = 8 })
	b:barrel(-28, 28, "Oil")
	b:barrel(-25, 29, "Oil")
	b:barrel(26, -30, "Water")
	b:box(-14, 0, 26, 8, 3, 3, "steel")
	b:box(16, 0, -22, 3, 3, 8, "steel")

	-- западный коридор с трубами
	b:pipe(-61, 8.8, 0, 120, 1.4, "z", "Steam")
	b:pipe(-61, 6.8, 0, 120, 1, "z", "Water", "pipeRed")
	b:pipe(-51, 10, 0, 120, 1, "z", "Steam")
	b:crate(-53, 26, 4)
	b:crate(-59, -24, 4, { ry = 10 })
	b:barrel(-59.4, 14, "Water")
	b:box(-52, 0, -42, 3, 6, 5, "grey")
	b:zone("SiteB", -56, 0, 10, 26, 0, "Б")

	-- склад
	b:zone("SiteA", 68, 0, 20, 20, 0, "A")
	for _, z in { -30, -18, 18, 30 } do
		for _, y in { 0, 5, 10 } do
			b:box(68, y + 4.4, z, 18, 0.4, 4, "planks")
			if hash(z, y, 3) > 0.3 then
				b:crate(62 + hash(z, y) * 4, z, 3.6, { y = y + (if y == 0 then 0 else -0.2) })
				b:crate(72 + hash(y, z) * 3, z, 3.2, { y = y + (if y == 0 then 0 else -0.2) })
			end
		end
		for _, x in { 59.2, 76.8 } do
			b:box(x, 0, z, 0.6, 15, 4.2, "orange")
		end
	end
	b:crate(58, 6, 4.4)
	b:crate(79, -8, 4.8, { ry = 14 })
	b:crate(79, -3, 3.4)
	b:barrel(82, 12, "Fuel")
	b:barrel(83, 9, "Fuel")
	for _, z in { -34, -12, 12, 34 } do
		b:lamp(68, 17.2, z, { range = 34, power = 1.2, w = 4, d = 1 })
	end

	-- дворы
	b:truck(-22, 64, 90, "orange", "cloth")
	b:crate(34, 70, 4.6)
	b:barrel(38, 60, "Fuel")
	b:post(2, 74.4, { dz = -1.4, dx = 0 })
	b:truck(24, -68, 90, "blue", "steel")
	b:sandbags(-14, -61, 9, 0)
	b:crate(-34, -72, 4.6)
	b:post(0, -74.4, { dz = 1.4, dx = 0 })
	screen(b, 24, 61.4, 20, 2, 10, "b3", "trim")
	screen(b, -8, 61.4, 18, 2, 10, "b3", "trim")
	b:spawns("SpawnT", 12, 70, 0, 5, 2, 4.6)
	screen(b, -21, -61.4, 18, 2, 10, "b3", "trim")
	screen(b, 10, -61.4, 20, 2, 10, "b3", "trim")
	b:spawns("SpawnG", -4, -70, 180, 5, 2, 4.6)
	return b
end

-- МЕТРО --------------------------------------------------------------------------------------

local function train(b, x1, cars, z, open)
	local len = 25
	for c = 0, cars - 1 do
		local cx = x1 + len / 2 + c * (len + 0.6)
		b:box(cx, -1.6, z, len, 1.6, 9, "dark")
		b:box(cx, 0, z, len, 0.1, 9, "trainFloor")
		b:box(cx, 8.4, z, len, 1, 9.4, "trainTop")
		b:box(cx, 8.1, z, len - 3, 0.25, 0.9, "glowCold", { collide = false, shadow = false, light = { 17, 0.9, { 224, 238, 255 } } })
		for _, side in { -1, 1 } do
			local zz = z + side * 4.4
			-- дверные проёмы только там, где вагон открыт
			for _, seg in { { -12.5, -8.5 }, { -4.2, 4.2 }, { 8.5, 12.5 } } do
				local w, mid = seg[2] - seg[1], (seg[1] + seg[2]) / 2
				b:box(cx + mid, 0, zz, w, 3, 0.5, "trainSide")
				b:box(cx + mid, 6.4, zz, w, 2, 0.5, "trainSide")
				b:box(cx + mid, 3, zz, w, 3.4, 0.2, "glass")
				b:box(cx + mid, 2.4, zz + side * 0.06, w, 0.5, 0.5, "trainLine", { collide = false })
			end
			for _, dx in { -6.35, 6.35 } do
				b:box(cx + dx, 7, zz, 4.3, 1.4, 0.5, "trainSide")
				if not open or (c + (if dx > 0 then 1 else 0) + (if side > 0 then 1 else 0)) % 3 == 0 then
					b:box(cx + dx, 0, zz, 4.3, 7, 0.3, "trainDoor")
				end
			end
			b:box(cx, 0, z + side * 3.4, 7.4, 1.6, 1.5, "seat")
		end
	end
	local total = cars * len + (cars - 1) * 0.6
	for _, e in { x1 - 0.3, x1 + total + 0.3 } do
		b:box(e, 0, z, 0.6, 8.4, 9, "trainSide")
		b:box(e, 3, z, 0.75, 3.6, 6, "glassDark", { collide = false })
	end
end

function Maps.Metro()
	local theme = {
		mats = mats({
			granite = { { 108, 104, 100 }, "Granite" },
			ballast = { { 72, 70, 68 }, "Slate" },
			m1 = { { 186, 176, 158 }, "Marble" },
			m2 = { { 172, 160, 142 }, "Marble" },
			tile = { { 164, 174, 166 }, "CeramicTiles" },
			vault = { { 196, 190, 176 }, "Plaster" },
			trim = { { 92, 58, 48 }, "Marble" },
			brass = { { 176, 138, 72 }, "Metal" },
			service = { { 118, 118, 114 }, "Concrete" },
			trainSide = { { 58, 92, 132 }, "Metal" },
			trainTop = { { 150, 154, 156 }, "Metal" },
			trainFloor = { { 84, 80, 74 }, "Rubber" },
			trainLine = { { 226, 226, 216 }, "Metal" },
			trainDoor = { { 74, 110, 150 }, "Metal" },
			seat = { { 116, 62, 48 }, "Leather" },
			rail = { { 122, 112, 102 }, "Metal" },
		}),
		floor = "granite", ceil = "vault", walls = { "m1", "m2", "m1" }, low = 22, high = 22, seed = 3, chunk = 20,
	}
	function theme.facade(b, r)
		local low = r.cell.roof and r.cell.roof <= 11
		b:onWall(r, 0, r.y, r.len, if low then 0.8 else 2.4, 0.25, if low then "service" else "trim", { collide = false })
		if low then
			for a = -r.len / 2 + 8, r.len / 2 - 4, 22 do
				b:onWall(r, a, r.y + 7, 1.8, 0.4, 0.5, "glowCold", { collide = false, shadow = false, light = { 17, 1, { 220, 236, 255 } } })
			end
		elseif r.len > 14 then
			for a = -r.len / 2 + 6, r.len / 2 - 5, 12 do
				b:onWall(r, a, r.y + 5, 7.6, 4.6, 0.2, "tile", { collide = false })
				b:onWall(r, a, r.y + 9.6, 8.2, 0.3, 0.3, "brass", { collide = false })
			end
		end
	end
	local b = Builder.new({ bounds = { -112, -56, 112, 56 }, theme = theme })
	b:open(-84, -32, 84, -14, { y = -3, floor = "ballast", roof = 15, cap = 22 })
	b:open(-84, 14, 84, 32, { y = -3, floor = "ballast", roof = 15, cap = 22 })
	b:open(-62, -14, 62, 14, { roof = 18, cap = 22 })
	b:open(-108, -12, -62, 12, { roof = 13, cap = 22 })
	b:open(62, -12, 108, 12, { roof = 13, cap = 22 })
	b:open(-104, -48, -92, -12, { floor = "service", roof = 10, cap = 22 })
	b:open(92, -48, 104, -12, { floor = "service", roof = 10, cap = 22 })
	b:open(-92, -48, 92, -38, { floor = "service", roof = 10, cap = 22 })
	b:open(-104, 12, -92, 48, { floor = "service", roof = 10, cap = 22 })
	b:open(92, 12, 104, 48, { floor = "service", roof = 10, cap = 22 })
	b:open(-92, 38, 92, 48, { floor = "service", roof = 10, cap = 22 })
	b:open(-36, -38, -28, -32, { floor = "service", roof = 9, cap = 22, plain = true })
	b:open(28, -38, 36, -32, { floor = "service", roof = 9, cap = 22, plain = true })
	b:open(-36, 32, -28, 38, { floor = "service", roof = 9, cap = 22, plain = true })
	b:open(28, 32, 36, 38, { floor = "service", roof = 9, cap = 22, plain = true })
	b:open(-14, -54, 14, -38, { floor = "service", roof = 11, cap = 22 })
	b:open(-14, 38, 14, 54, { floor = "service", roof = 11, cap = 22 })
	b:finish()

	-- колонны и свет на платформе
	for i = -4, 4 do
		for _, z in { -8.6, 8.6 } do
			b:box(i * 13, 0, z, 2.2, 13, 2.2, "m1")
			b:box(i * 13, 0, z, 2.8, 1.4, 2.8, "trim")
			b:box(i * 13, 13, z, 3.6, 1.2, 3.6, "brass")
			b:box(i * 13, 14.2, z, 4.6, 3.8, 4.6, "vault")
		end
		if i < 4 then
			b:box(i * 13 + 6.5, 14.4, 0, 4, 0.5, 4, "glow", { collide = false, shadow = false, light = { 30, 1.25, { 255, 234, 196 } } })
			b:box(i * 13 + 6.5, 14.9, 0, 0.3, 3.1, 0.3, "brass", { collide = false })
		end
	end
	-- край платформы
	for _, z in { -13.4, 13.4 } do
		b:box(0, 0.01, z, 124, 0.06, 0.9, "yellow", { collide = false, shadow = false })
	end
	-- спуски на пути
	for _, x in { -60, 60 } do
		local d = if x < 0 then "-x" else "+x"
		for _, z in { -17, 17 } do
			b:stairs(x + (if x < 0 then -5 else 5), z, if x < 0 then "+x" else "-x", 6, 3, -3, "service")
		end
		local _ = d
	end
	-- спуски из служебных ходов
	for _, x in { -32, 32 } do
		b:stairs(x, -27.2, "-z", 7, 3, -3, "service")
		b:stairs(x, 27.2, "+z", 7, 3, -3, "service")
	end
	-- рельсы
	for _, z in { -20, 20 } do
		for _, dz in { -2.4, 2.4 } do
			b:box(0, -3, z + dz, 168, 0.4, 0.4, "rail", { collide = false })
		end
	end
	train(b, -52, 3, -19.4, true)
	train(b, -22, 3, 19.4, true)

	-- точка удержания: середина платформы
	b:zone("HoldZone", 0, 0, 30, 22, 0, nil, "yellow")
	b:box(0, 0, 0, 5, 3.2, 2.2, "trim")
	b:box(0, 3.2, 0, 4.4, 2.4, 0.4, "tile", { text = { "ТОЧКА", "Front", { 60, 44, 36 } } })
	b:box(-20, 0, 3, 7, 1.7, 2, "planks")
	b:box(20, 0, -3, 7, 1.7, 2, "planks")
	b:box(-38, 0, -2, 6, 7, 6, "teal")
	b:box(-38, 3.4, 1.05, 4.6, 2.6, 0.2, "glow", { collide = false, shadow = false })
	b:box(38, 0, 2, 6, 7, 6, "teal")
	b:box(38, 3.4, -1.05, 4.6, 2.6, 0.2, "glow", { collide = false, shadow = false })
	b:crate(-12, 5, 3.6, { ry = 10 })
	b:crate(12, -5, 3.6, { ry = -8 })
	for _, x in { -30, 30 } do
		b:box(x, 11, 0, 9, 1.8, 0.4, "blue", { collide = false, text = { if x < 0 then "ВЫХОД В ГОРОД" else "ПЕРЕХОД", "Both", { 240, 240, 236 } } })
		b:box(x - 4, 12.8, 0, 0.2, 5.2, 0.2, "dark", { collide = false })
		b:box(x + 4, 12.8, 0, 0.2, 5.2, 0.2, "dark", { collide = false })
	end

	-- подстанция (А) и вентиляция (Б)
	b:zone("SiteA", 0, -46, 24, 14, 0, "A")
	b:box(-8, 0, -51, 6, 7, 4, "green")
	b:box(0, 0, -51.4, 5, 8, 3.4, "grey")
	b:box(8, 0, -51, 6, 7, 4, "green")
	b:box(8, 4.4, -48.95, 3, 1.4, 0.15, "glowRed", { collide = false, shadow = false, light = { 14, 1, { 255, 90, 60 } } })
	b:crate(-9, -42, 3.6)
	b:pipe(0, 9, -52, 27, 0.9, "x", "Steam")
	b:zone("SiteB", 0, 46, 24, 14, 0, "Б")
	b:box(-6, 0, 51, 8, 8, 5, "steel")
	b:box(-6, 2, 48.4, 5, 5, 0.3, "dark", { collide = false })
	b:box(7, 0, 51, 7, 6, 5, "rust")
	b:crate(9, 42, 3.6, { ry = 12 })
	b:pipe(0, 9, 52, 27, 0.9, "x", "Water", "pipeRed")
	b:barrel(12, 47, "Oil")

	-- служебные ходы
	for _, z in { -47.2, 47.2 } do
		b:pipe(-54, 8.4, z, 74, 0.9, "x", "Steam")
		b:pipe(54, 8.4, z, 74, 0.9, "x", "Water", "pipeRed")
	end
	b:crate(-50, -45, 3.8)
	b:crate(52, -41, 3.8, { ry = 9 })
	b:crate(-52, 41, 3.8, { ry = 14 })
	b:crate(50, 45.6, 3.8)
	b:barrel(-96, -30, "Water")
	b:barrel(96, 30, "Water")

	-- вестибюли с турникетами
	for _, s in { -1, 1 } do
		for i = -2, 2 do
			b:box(s * 74, 0, i * 4.6, 4, 3.2, 0.8, "steel")
			b:box(s * 74, 3.2, i * 4.6, 3.4, 0.25, 0.6, if i % 2 == 0 then "glowRed" else "glowCold", { collide = false, shadow = false })
		end
		b:lamp(s * 70, 12.4, 0, { range = 26, power = 1.2, w = 3, d = 3 })
		b:lamp(s * 88, 12.4, 0, { range = 26, power = 1.2, w = 3, d = 3 })
		b:lamp(s * 102, 12.4, 0, { range = 22, power = 1.1, w = 3, d = 3 })
		-- экраны в вестибюле: база не простреливается с платформы
		screen(b, s * 89, 0, 1.6, 14, 9, "m2", "trim")
		screen(b, s * 81, 9, 1.6, 6, 9, "m2", "trim")
		screen(b, s * 81, -9, 1.6, 6, 9, "m2", "trim")
	end
	for _, z in { -28, 28 } do
		for _, x in { -76, -4, 76 } do
			b:lamp(x, 13.6, z, { range = 28, power = 0.9, w = 3, d = 0.8, mat = "glowCold", color = { 214, 232, 255 } })
		end
	end
	b:spawns("SpawnT", -99, 0, 270, 2, 5, 4)
	b:spawns("SpawnG", 99, 0, 90, 2, 5, 4)
	return b
end

-- ПОРТ --------------------------------------------------------------------------------------------

function Maps.Harbor()
	local theme = {
		mats = mats({
			wet = { { 66, 70, 74 }, "Asphalt", 0, 0.08 },
			pier = { { 98, 100, 100 }, "Concrete", 0, 0.06 },
			inside = { { 112, 110, 104 }, "Concrete" },
			h1 = { { 82, 96, 106 }, "CorrodedMetal" },
			h2 = { { 104, 74, 62 }, "Brick" },
			h3 = { { 94, 98, 98 }, "Concrete" },
			trim = { { 58, 62, 66 }, "Metal" },
			window = { { 246, 206, 130 }, "Neon" },
			windowOff = { { 44, 52, 60 }, "Glass", 0.1 },
			sea = { { 28, 52, 66 }, "Glass", 0.12, 0.25 },
			hull = { { 92, 40, 36 }, "Metal" },
			hull2 = { { 34, 40, 48 }, "Metal" },
			roof = { { 72, 78, 82 }, "Metal" },
		}),
		floor = "wet", ceil = "roof", walls = { "h1", "h2", "h3", "h1" }, cap = "trim", capHeight = 0.7, low = 15, high = 23, seed = 8, chunk = 12,
	}
	function theme.facade(b, r)
		if r.x > 86 then
			return
		end
		b:onWall(r, 0, r.y, r.len, 1.2, 0.3, "trim", { collide = false })
		local n = math.floor(r.len / 11)
		for i = 0, n - 1 do
			local a = (i - (n - 1) / 2) * (r.len / n)
			local h = hash(r.seed, i, 4)
			if r.cell.roof then
				b:onWall(r, a + 4, 0, 1, r.cell.roof, 0.7, "steel", { collide = false })
			elseif h < 0.3 then
				b:onWall(r, a, 8, 4, 3, 0.2, "window", { collide = false, shadow = false, light = { 18, 0.8, { 255, 206, 130 } } })
				b:onWall(r, a, 7.6, 4.6, 0.4, 0.4, "trim", { collide = false })
			elseif h < 0.7 then
				b:onWall(r, a, 8, 4, 3, 0.2, "windowOff", { collide = false })
				b:onWall(r, a, 7.6, 4.6, 0.4, 0.4, "trim", { collide = false })
			else
				b:onWall(r, a, 0, 7, 8, 0.25, "grey", { collide = false })
			end
		end
	end
	local b = Builder.new({ bounds = { -104, -88, 104, 88 }, theme = theme })
	b:open(-40, -70, 84, 70)
	b:open(-20, 70, 60, 84)
	b:open(-20, -84, 60, -70)
	b:open(84, -84, 104, 84, { y = -9, floor = "pier", plain = true })
	b:open(-92, -34, -52, 34, { floor = "inside", roof = 18, cap = 21 })
	b:open(-52, -28, -40, -14, { floor = "inside", roof = 12, cap = 21 })
	b:open(-52, 14, -40, 28, { floor = "inside", roof = 12, cap = 21 })
	b:open(-84, -62, -40, -48)
	b:open(-84, -48, -72, -34, { floor = "inside", roof = 10, cap = 17 })
	b:open(-84, 48, -40, 62)
	b:open(-84, 34, -72, 48, { floor = "inside", roof = 10, cap = 17 })
	b:finish()

	-- вода, пирс и корабль
	b:box(94, -5, 0, 20, 2, 168, "sea", { collide = false, liquid = "Water" })
	b:box(83.4, 0, 0, 1, 1, 140, "yellow")
	b:box(84.2, 0, 0, 0.5, 40, 168, "invisible", { shadow = false, query = false, name = "Barrier" })
	for z = -60, 60, 20 do
		b:box(81.6, 0, z, 1.4, 1.8, 1.4, "dark")
	end
	b:box(99, -6, -6, 10, 17, 120, "hull")
	b:box(99, 6, -6, 10.4, 5.4, 120, "hull2")
	b:box(99.4, 11.4, -46, 8, 16, 18, "white")
	b:box(95.3, 20, -46, 0.3, 3, 14, "window", { collide = false, shadow = false, light = { 40, 1.2, { 255, 214, 150 } } })

	-- контейнеры
	local C = { "red", "blue", "green", "orange", "teal", "grey", "rust" }
	local list = {
		{ -26, 50, "x", 1 }, { 2, 46, "z", 2 }, { 24, 54, "x", 1 }, { 50, 44, "z", 2 }, { 73, 50, "z", 1 },
		{ -16, 27, "x", 1 }, { 15, 23, "z", 1 }, { 37, 25, "x", 2 }, { 66, 21, "z", 1 },
		{ -30, 2, "z", 2 }, { -2, 1, "x", 1 }, { 34, -3, "z", 1 }, { 50, 8, "z", 1 },
		{ -26, -50, "x", 2 }, { 2, -46, "z", 1 }, { 24, -54, "x", 2 }, { 50, -45, "z", 1 }, { 73, -52, "z", 2 },
		{ -16, -26, "x", 2 }, { 15, -26, "z", 1 }, { 39, -27, "x", 1 },
	}
	for i, c in list do
		b:container(c[1], c[2], c[3], { C[i * 3 % #C + 1], C[(i * 5 + 2) % #C + 1] }, c[4])
	end
	-- ящики, чтобы залезать и прятаться
	b:crate(-7, 14, 4.4)
	b:crate(8, 34, 4, { ry = 12 })
	b:crate(26, 14, 4.4, { ry = 6 })
	b:crate(42, -14, 4.4)
	b:crate(-22, -12, 4, { ry = 18 })
	b:crate(60, 34, 4.4, { ry = 8 })
	b:crate(28, -40, 4.4)
	b:crate(-8, -38, 4)
	b:barrel(45, -10, "Fuel")
	b:barrel(28, 9, "Oil")
	b:barrel(-20, 18, "Water")
	b:barrel(62, -34, "Oil")

	-- точка А под краном
	b:zone("SiteA", 67, -8, 22, 22, 0, "A")
	b:crate(74, -14, 4.4, { ry = 10 })
	b:crate(60, 0, 3.8)
	b:crate(74, 0, 3.4, { ry = 24 })
	for _, p in { { 56, -21 }, { 78, -21 }, { 56, 6 }, { 78, 6 } } do
		b:box(p[1], 0, p[2], 2, 34, 2, "yellow")
	end
	b:box(67, 34, -21, 26, 2.4, 2.4, "yellow", { collide = false })
	b:box(67, 34, 6, 26, 2.4, 2.4, "yellow", { collide = false })
	b:box(66, 36.4, -7.5, 56, 2.6, 5, "yellow", { collide = false })
	b:box(67, 20, -7.5, 0.3, 16, 0.3, "dark", { collide = false })
	b:box(67, 14, -7.5, 18, 6.4, 7, "blue", { collide = false })
	b:box(67, 33.6, -20, 5, 0.4, 2, "glow", { collide = false, shadow = false, light = { 56, 2, { 255, 234, 200 } } })
	b:box(67, 33.6, 5, 5, 0.4, 2, "glow", { collide = false, shadow = false, light = { 56, 2, { 255, 234, 200 } } })

	-- склад: точка Б
	b:zone("SiteB", -72, 0, 24, 22, 0, "Б")
	b:crate(-80, -6, 5)
	b:crate(-80, -6, 3.6, { y = 5, ry = 14 })
	b:crate(-64, 7, 4.4, { ry = 6 })
	b:crate(-84, 22, 5)
	b:crate(-78.6, 23, 4.2, { ry = 11 })
	b:crate(-84, -24, 5)
	b:crate(-62, -26, 4.6, { ry = 9 })
	b:barrel(-60, -8, "Oil")
	b:barrel(-57, -7, "Oil")
	b:car(-60, 26, 90, "orange")
	for _, z in { -22, 0, 22 } do
		b:lamp(-72, 17.2, z, { range = 36, power = 1.3, w = 5, d = 1.2 })
	end

	b:zone("HoldZone", 18, -1, 16, 22, 0, nil, "yellow")
	b:sandbags(18, 6, 8, 0)

	for _, p in { { -36, 66 }, { 70, 66 }, { -36, -66 }, { 70, -66 }, { 8, 12 }, { -36, 32 }, { -36, -36 }, { 54, 66 }, { 54, -66 }, { 80, 34 }, { -62, 60.4 }, { -62, -60.4 } } do
		b:post(p[1], p[2], { h = 17, range = 42, power = 1.7, dx = if p[1] > 60 then -1.4 else 1.4 })
	end
	b:truck(-10, 78, 90, "green")
	b:truck(50, -78, 90, "blue", "steel")
	for i = -1, 1 do -- контейнеры прикрывают обе базы
		b:container(14 + i * 25, 66, "x", C[i + 3])
		b:container(14 + i * 25, -66, "x", C[i + 5])
	end
	b:spawns("SpawnT", 26, 79, 0, 5, 2, 5)
	b:spawns("SpawnG", 14, -79, 180, 5, 2, 5)
	return b
end

-- ПОЛЯРНАЯ СТАНЦИЯ -------------------------------------------------------------------------------------

function Maps.Polar()
	local theme = {
		mats = mats({
			snow = { { 232, 238, 244 }, "Snow" },
			ice = { { 176, 206, 222 }, "Ice" },
			packed = { { 208, 216, 224 }, "Snow" },
			bunker = { { 122, 128, 130 }, "Concrete" },
			metalFloor = { { 104, 108, 112 }, "DiamondPlate" },
			r1 = { { 134, 146, 158 }, "Rock" },
			r2 = { { 150, 160, 170 }, "Glacier" },
			r3 = { { 116, 124, 132 }, "Concrete" },
			trim = { { 90, 96, 102 }, "Concrete" },
			pine = { { 62, 92, 78 }, "Grass" },
			trunk = { { 92, 72, 56 }, "Wood" },
			dome = { { 236, 240, 242 }, "SmoothPlastic" },
			roof = { { 96, 102, 108 }, "Metal" },
		}),
		floor = "snow", ceil = "roof", walls = { "r1", "r2", "r3", "r1" }, cap = "snow", capHeight = 1.4, low = 12, high = 21, seed = 21, chunk = 9,
	}
	function theme.facade(b, r)
		if r.cell.roof then
			b:onWall(r, 0, r.y, r.len, 1, 0.3, "trim", { collide = false })
			for a = -r.len / 2 + 6, r.len / 2 - 4, 13 do
				b:onWall(r, a, 7, 1.8, 0.5, 0.5, "glowCold", { collide = false, shadow = false, light = { 19, 1.1, { 220, 236, 255 } } })
			end
			return
		end
		-- сугробы у подножия
		local n = math.max(1, math.floor(r.len / 8))
		for i = 0, n - 1 do
			local a = (i - (n - 1) / 2) * (r.len / n)
			local h = 0.8 + hash(r.seed, i, 5) * 1.6
			b:onWall(r, a, -0.4, r.len / n + 1.4, h, 1.2 + h * 0.5, "snow", { collide = false })
		end
	end
	local b = Builder.new({ bounds = { -96, -88, 96, 88 }, theme = theme })
	b:open(-44, -40, 44, 40)
	b:open(-28, 58, 28, 82, { floor = "packed" })
	b:open(-10, 40, 10, 58, { floor = "packed" })
	b:open(28, 64, 66, 76, { floor = "packed" })
	b:open(54, 30, 66, 76, { floor = "packed" })
	b:open(-28, -82, 28, -58, { floor = "packed" })
	b:open(-10, -58, 10, -40, { floor = "packed" })
	b:open(-66, -76, -28, -64, { floor = "packed" })
	b:open(-66, -76, -54, -30, { floor = "packed" })
	b:open(-84, -30, -50, 30, { floor = "bunker", roof = 12, cap = 15 })
	b:open(-50, -20, -44, -8, { floor = "bunker", roof = 9, cap = 15, plain = true })
	b:open(-50, 8, -44, 20, { floor = "bunker", roof = 9, cap = 15, plain = true })
	b:open(-76, 30, -64, 74, { floor = "packed" })
	b:open(-76, 62, -28, 74, { floor = "packed" })
	b:open(50, -30, 84, 30, { floor = "metalFloor", roof = 17, cap = 20 })
	b:open(44, -20, 50, -8, { floor = "metalFloor", roof = 11, cap = 20, plain = true })
	b:open(44, 8, 50, 20, { floor = "metalFloor", roof = 11, cap = 20, plain = true })
	b:open(64, -74, 76, -30, { floor = "packed" })
	b:open(28, -74, 76, -62, { floor = "packed" })
	b:finish()

	-- радар: точка удержания под вышкой
	b:zone("HoldZone", 0, 0, 26, 26, 0, nil, "yellow")
	for _, s in { { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } } do
		b:box(s[1] * 9, 0, s[2] * 9, 2.2, 13, 2.2, "bunker")
		b:box(s[1] * 9, 0, s[2] * 9, 3.4, 1.6, 3.4, "trim")
	end
	b:box(0, 13, 0, 23, 1.4, 23, "bunker")
	b:box(0, 14.4, 0, 23.6, 0.8, 23.6, "snow", { collide = false })
	b:box(0, 15.2, 0, 13, 5, 13, "dome")
	b:box(0, 20.2, 0, 10.4, 4, 10.4, "dome", { ry = 45 })
	b:box(0, 24.2, 0, 6.4, 2.6, 6.4, "dome")
	b:box(0, 26.8, 0, 0.4, 9, 0.4, "dark", { collide = false })
	b:box(0, 35.6, 0, 0.8, 0.8, 0.8, "glowRed", { collide = false, shadow = false, light = { 24, 2, { 255, 70, 50 } } })
	b:lamp(0, 12.6, 0, { range = 30, power = 1.5, w = 4, d = 4 })
	b:box(-2, 0, -2, 5, 4, 2.6, "grey")
	b:box(-2, 4, -2, 4.4, 1.6, 0.4, "dark")
	b:sandbags(0, 12.4, 9, 0)
	b:sandbags(0, -12.4, 9, 0)
	b:sandbags(-12.6, 3, 7, 90)
	b:sandbags(12.6, -3, 7, 90)

	-- поле: контейнеры, скалы, цистерны, ели
	b:container(-30, -20, "z", "orange", 1)
	b:container(30, 20, "z", "red", 1)
	b:container(-26, 24, "x", "blue", 1)
	b:container(26, -26, "x", "teal", 1)
	for _, p in { { 20, 8, 5 }, { -20, -6, 5.6 }, { 36, -10, 5 }, { -36, 6, 6 }, { 10, 30, 4.6 }, { -10, -30, 4.6 }, { 38, 34, 6 }, { -38, -35, 6 } } do
		b:box(p[1], -0.6, p[2], p[3], p[3] * 0.8, p[3] * 0.9, "r1", { ry = p[1] * 7, rx = 8 })
		b:box(p[1], p[3] * 0.66, p[2], p[3] * 0.86, 0.7, p[3] * 0.8, "snow", { ry = p[1] * 7, rx = 8, collide = false })
	end
	for _, z in { -34, 34 } do
		local s = if z < 0 then 1 else -1
		b:box(s * 14, 1, z, 11, 5, 5, "barrelRed", { shape = "Cylinder", liquid = "Fuel" })
		b:box(s * 11, 0, z, 1, 1.6, 4, "dark")
		b:box(s * 17, 0, z, 1, 1.6, 4, "dark")
	end
	for _, p in { { -40, 36 }, { 41, -36 }, { -25, 60 }, { 24, 60 }, { -25, -60 }, { 25, -60 }, { 62, 68 }, { -62, -68 }, { 40, 4 }, { -41, -14 } } do
		b:box(p[1], 0, p[2], 1.2, 3, 1.2, "trunk")
		for k = 0, 3 do
			local w = 7 - k * 1.6
			b:box(p[1], 2.6 + k * 2.7, p[2], w, 2.4, w, "pine", { ry = k * 22, collide = false })
			b:box(p[1], 4.8 + k * 2.7, p[2], w * 0.8, 0.4, w * 0.8, "snow", { ry = k * 22, collide = false })
		end
	end

	-- бункер: точка Б
	b:zone("SiteB", -67, 0, 22, 22, 0, "Б")
	b:box(-80, 0, 0, 5, 6, 12, "grey")
	b:box(-77.4, 3.4, 0, 0.2, 1.8, 9, "glowCold", { collide = false, shadow = false, light = { 16, 1, { 160, 220, 255 } } })
	b:crate(-58, -4, 4)
	b:crate(-62, 8, 4.4, { ry = 9 })
	b:crate(-72, -9, 4.4)
	b:wall(-84, 16, -60, 16, 12, 1.2, "bunker", { { 9, 14, 0, 8.6 } })
	b:wall(-60, -16, -84, -16, 12, 1.2, "bunker", { { 3, 8, 0, 8.6 }, { 15, 18, 3.4, 7 } })
	b:pipe(-67, 10.4, -29, 34, 1, "x", "Steam")
	b:barrel(-81, 25, "Fuel")
	b:barrel(-78, 26, "Fuel")
	b:box(-55, 0, 25, 7, 3, 3, "planks")
	b:box(-80, 0, -25, 3, 6, 7, "teal")

	-- ангар: точка А, вездеход
	b:zone("SiteA", 67, 0, 22, 22, 0, "A")
	b:box(76, 1.4, 0, 7, 4, 13, "orange")
	b:box(76, 5.4, -2.4, 6.4, 3.4, 6, "glassDark", { t = 0.3 })
	b:box(76, 8.8, -2.4, 6.6, 0.5, 6.2, "orange")
	b:box(72.2, 0, 0, 1.6, 2.4, 14, "rubber")
	b:box(79.8, 0, 0, 1.6, 2.4, 14, "rubber")
	b:crate(59, 6, 4.4)
	b:crate(58.6, -8, 4.4, { ry = 13 })
	b:crate(58.8, -8, 3, { y = 4.4 })
	b:crate(66, -20, 5)
	b:crate(80, 22, 5, { ry = 7 })
	b:barrel(82, -24, "Fuel")
	b:barrel(79, -26, "Oil")
	b:box(56, 0, 25, 7, 3, 3, "steel")
	for _, z in { -18, 0, 18 } do
		b:lamp(67, 16.2, z, { range = 34, power = 1.3, w = 5, d = 1.2 })
	end

	-- тропы и базы
	b:crate(-70, 48, 4.4, { ry = 10 })
	b:crate(60, 48, 4.4, { ry = -8 })
	b:crate(-60, -48, 4.4, { ry = 6 })
	b:crate(70, -48, 4.4, { ry = -12 })
	b:sandbags(0, 49, 8, 0)
	b:sandbags(0, -49, 8, 0)
	b:truck(-17, 78, 90, "green")
	b:truck(17, -78, 90, "blue", "steel")
	b:barrel(22, 79, "Fuel")
	b:barrel(-22, -79, "Fuel")
	for _, p in { { 26, 72 }, { -26, -72 }, { 42, 38 }, { -42, -38 }, { -42, 38 }, { 42, -38 } } do
		b:post(p[1], p[2], { h = 14, range = 34, power = 1.4, dx = if p[1] > 0 then -1.4 else 1.4, color = { 220, 236, 255 } })
	end
	screen(b, 0, 62.4, 28, 2, 10, "bunker", "snow")
	screen(b, 0, -62.4, 28, 2, 10, "bunker", "snow")
	b:spawns("SpawnT", 6, 75, 0, 5, 2, 5)
	b:spawns("SpawnG", -6, -75, 180, 5, 2, 5)
	return b
end

-- КАРАВАН-САРАЙ ------------------------------------------------------------------------
-- Квадратный двор с фонтаном и галереей в центре, вокруг — две дороги с изломом у каждой точки.

local function palm(b, x, z, h)
	b:box(x, 0, z, 1.1, h, 1.1, "trunk")
	for i = 1, math.floor(h / 2.6) do
		b:box(x, i * 2.5, z, 1.4, 0.3, 1.4, "wood", { ry = i * 21, collide = false })
	end
	for a = 0, 4 do
		b:box(x, h - 0.4, z, 10, 0.3, 1.5, "leaf", { ry = a * 36 + x, rz = if a % 2 == 0 then 11 else -11, collide = false })
	end
end

local function awning(b, x, z, w, mat, side)
	b:box(x, 7.2, z, w, 0.25, 5, mat, { rx = 10 * side, collide = false })
	for _, d in { -1, 1 } do
		b:box(x + d * (w / 2 - 0.4), 0, z - side * 2.2, 0.35, 7, 0.35, "wood")
	end
	b:box(x, 0, z, w - 1.6, 2.8, 2.6, "planks")
	b:box(x - w * 0.2, 2.8, z, 1.8, 0.9, 1.8, "rug2")
	b:box(x + w * 0.18, 2.8, z, 1.8, 0.7, 1.6, "leaf")
end

function Maps.Caravan()
	local theme = {
		mats = mats({
			sand = { { 206, 160, 112 }, "Sand" },
			pave = { { 178, 138, 100 }, "Cobblestone" },
			tile = { { 196, 168, 132 }, "Sandstone" },
			w1 = { { 188, 118, 78 }, "Plaster" },
			w2 = { { 214, 156, 108 }, "Plaster" },
			w3 = { { 172, 104, 72 }, "Sandstone" },
			w4 = { { 226, 200, 166 }, "Plaster" },
			trim = { { 232, 212, 180 }, "Sandstone" },
			shade = { { 58, 40, 32 }, "Wood" },
			glaze = { { 34, 116, 128 }, "SmoothPlastic" },
			glaze2 = { { 24, 74, 108 }, "SmoothPlastic" },
			rug = { { 142, 38, 52 }, "Fabric" },
			rug2 = { { 214, 146, 54 }, "Fabric" },
			rug3 = { { 38, 92, 104 }, "Fabric" },
			leaf = { { 84, 116, 62 }, "Grass" },
			trunk = { { 122, 88, 58 }, "Wood" },
			water = { { 64, 140, 148 }, "Glass", 0.25 },
		}),
		floor = "sand", ceil = "w3", walls = { "w1", "w2", "w3", "w4", "w2" }, cap = "trim", capHeight = 1, low = 14, high = 23, seed = 17, chunk = 11,
	}
	function theme.facade(b, r)
		b:onWall(r, 0, r.y, r.len, 1.2, 0.3, "trim", { collide = false })
		b:onWall(r, 0, 10.2, r.len, 0.9, 0.25, "glaze", { collide = false })
		local n = math.floor(r.len / 8)
		for i = 0, n - 1 do
			local a = (i - (n - 1) / 2) * (r.len / n)
			local h = hash(r.seed, i, 6)
			if r.cell.roof then
				if i % 2 == 0 then
					b:onWall(r, a, 7, 0.7, 1, 0.7, "glow", { collide = false, shadow = false, light = { 20, 1.4, { 255, 198, 124 } } })
				end
			elseif h < 0.5 then -- стрельчатая ниша
				b:onWall(r, a, 0.2, 4, 6.4, 0.2, "shade", { collide = false })
				b:onWall(r, a, 6.6, 2.6, 1.2, 0.2, "shade", { collide = false })
				b:onWall(r, a - 2.4, 0, 0.7, 7.6, 0.5, "trim", { collide = false })
				b:onWall(r, a + 2.4, 0, 0.7, 7.6, 0.5, "trim", { collide = false })
				b:onWall(r, a, 7.8, 5.6, 0.7, 0.5, "trim", { collide = false })
			elseif h < 0.72 then -- изразцовое панно
				b:onWall(r, a, 4, 3.4, 4.6, 0.2, "glaze2", { collide = false })
				b:onWall(r, a, 5.2, 1.8, 2.2, 0.3, "rug2", { collide = false })
			elseif h < 0.84 then
				b:onWall(r, a, 3.4, 3.2, 6, 0.15, if h < 0.78 then "rug" else "rug3", { collide = false })
			end
		end
	end
	local b = Builder.new({ bounds = { -96, -88, 96, 88 }, theme = theme })
	b:open(-18, 68, 18, 84, { floor = "pave" })
	b:open(18, 72, 56, 82, { floor = "pave" })
	b:open(-56, 72, -18, 82, { floor = "pave" })
	b:open(-18, -84, 18, -68, { floor = "pave" })
	b:open(18, -82, 76, -72, { floor = "pave" })
	b:open(-76, -82, -18, -72, { floor = "pave" })
	b:open(44, -6, 56, 82)
	b:open(-56, -6, -44, 82)
	b:open(26, 44, 34, 72, { floor = "tile", roof = 11, cap = 17 })
	b:open(-6, 44, 34, 52, { floor = "tile" })
	b:open(-6, 30, 6, 44, { floor = "tile", roof = 11, cap = 20 })
	b:open(-34, -72, -26, -44, { floor = "tile", roof = 11, cap = 17 })
	b:open(-34, -52, 6, -44, { floor = "tile" })
	b:open(-6, -44, 6, -30, { floor = "tile", roof = 11, cap = 20 })
	b:open(-30, -30, 30, 30, { floor = "tile" })
	b:open(30, -6, 44, 6, { floor = "tile", roof = 11, cap = 18 })
	b:open(-44, -6, -30, 6, { floor = "tile", roof = 11, cap = 18 })
	b:open(56, -44, 90, 12, { floor = "tile" })
	b:open(64, -82, 76, -44, { floor = "pave" })
	b:open(-90, -44, -56, 12, { floor = "pave", roof = 15, cap = 21 })
	b:open(-76, -82, -64, -44, { floor = "pave" })
	b:open(78, 12, 90, 60)
	b:open(56, 50, 90, 60)
	b:open(-90, 12, -80, 44, { floor = "tile", roof = 11, cap = 18 })
	b:open(-80, 34, -56, 44, { floor = "tile", roof = 11, cap = 18 })
	b:finish()

	-- двор: галерея на столбах по периметру и фонтан
	for _, s in { -1, 1 } do
		for i = -3, 3 do
			if i ~= 0 then
				b:box(i * 8, 0, s * 23, 1.6, 9, 1.6, "trim")
				b:box(s * 23, 0, i * 8, 1.6, 9, 1.6, "trim")
			end
		end
		b:box(0, 9, s * 26, 60, 1, 7.6, "w3")
		b:box(s * 26, 9.02, 0, 7.6, 1, 44.6, "w3")
		b:box(0, 10, s * 22.5, 46, 0.7, 0.7, "glaze", { collide = false })
		b:box(s * 22.5, 10, 0, 0.7, 0.7, 46, "glaze", { collide = false })
		for i = -1, 1, 2 do
			b:lamp(i * 16, 8.6, s * 26, { w = 0.9, d = 0.9, range = 22, power = 1.1, color = { 255, 200, 130 } })
			b:lamp(s * 26, 8.6, i * 16, { w = 0.9, d = 0.9, range = 22, power = 1.1, color = { 255, 200, 130 } })
		end
	end
	b:box(0, 0, 0, 8, 1.8, 8, "trim")
	b:box(0, 1.4, 0, 6.8, 0.5, 6.8, "water", { collide = false, liquid = "Water" })
	b:box(0, 0, 0, 2, 4.6, 2, "glaze")
	b:box(0, 4.6, 0, 4, 0.7, 4, "trim")
	b:box(0, 5.3, 0, 1.4, 2, 1.4, "glaze2")
	palm(b, 14, 13, 15)
	palm(b, -14, -13, 16)
	b:crate(-13, 12, 4.4, { ry = 10 })
	b:crate(13, -12, 4.4, { ry = -8 })
	b:crate(13.4, -12, 3, { y = 4.4, ry = 20 })
	b:sandbags(-14, 3, 7, 90, 3)
	b:sandbags(14, -3, 7, 90, 3)
	b:zone("HoldZone", 0, 0, 24, 24, 0, nil, "yellow")

	-- точка А: терраса со сторожевой башней
	b:box(78, 0, -30, 20, 2.4, 22, "trim")
	b:stairs(64.6, -30, "+x", 12, 2.4, 0, "tile")
	b:stairs(78, -15.6, "-z", 10, 2.4, 0, "tile")
	b:zone("SiteA", 78, -30, 18, 18, 2.4, "A")
	b:box(86, 2.4, -39, 5, 12, 5, "w1")
	b:box(86, 14.4, -39, 6.4, 1, 6.4, "trim")
	b:box(86, 15.4, -39, 4, 3, 4, "glaze")
	b:crate(73, -36, 4.4, { y = 2.4 })
	b:crate(83, -23, 3.6, { y = 2.4, ry = 12 })
	b:crate(61, -6, 4.6, { ry = 6 })
	b:crate(66, 4, 5)
	b:crate(66.2, 4, 3.4, { y = 5, ry = 22 })
	b:sandbags(60, -38, 7, 0, 3)
	palm(b, 87, 8, 14)
	palm(b, 59, -20, 17)
	b:barrel(88, -4, "Water")
	b:barrel(85, -3, "Oil")

	-- точка Б: крытый базар
	b:zone("SiteB", -73, -20, 22, 20, 0, "Б")
	for _, x in { -84, -62 } do
		for _, z in { -36, -4 } do
			b:box(x, 0, z, 2.2, 15, 2.2, "trim")
			b:box(x, 10, z, 3, 0.8, 3, "glaze", { collide = false })
		end
	end
	awning(b, -72, -38, 9, "rug", -1)
	awning(b, -72, 6, 9, "rug3", 1)
	awning(b, -86, -20, 7, "rug2", 1)
	b:crate(-64, -26, 4.4, { ry = 8 })
	b:crate(-80, -9, 4.6)
	b:crate(-80, -9.4, 3, { y = 4.6, ry = 25 })
	b:barrel(-60, -40, "Fuel")
	b:box(-73, 0.02, -20, 9, 0.08, 6, "rug", { collide = false })
	for _, z in { -34, -20, -4 } do
		b:lamp(-73, 12.6, z, { range = 30, power = 1.7, color = { 255, 206, 140 } })
	end

	-- дороги
	b:car(51, 34, 6, "white")
	b:truck(-50, 40, 182, "green", "rug2")
	b:crate(46.6, 58, 4.4)
	b:crate(-46.6, 14, 4.4, { ry = 4 })
	b:sandbags(50, 12, 7, 0, 3)
	b:sandbags(-51, 62, 7, 0, 3)
	b:crate(70, -58, 4.6, { ry = 10 })
	b:sandbags(-70, -58, 7, 0, 3)
	b:crate(84, 34, 4.6, { ry = 12 })
	b:barrel(80, 52, "Water")
	b:crate(-85, 26, 4.2, { ry = 7 })
	b:crate(12, 48, 4, { ry = 9 })
	b:crate(-12, -48, 4, { ry = 9 })
	for i, m in { "rug", "rug2", "rug3" } do
		b:box(50, 12.4, 20 + i * 13, 12, 0.08, 0.08, "dark", { collide = false })
		b:box(46.5 + i * 1.8, 9.8, 20 + i * 13, 2.8, 2.6, 0.1, m, { collide = false })
		b:box(-50, 12.4, 14 + i * 13, 12, 0.08, 0.08, "dark", { collide = false })
		b:box(-52.6 + i * 1.6, 9.8, 14 + i * 13, 2.8, 2.6, 0.1, m, { collide = false })
	end
	b:crate(-15, 81, 4)
	b:crate(15, -81, 4)
	palm(b, 15.5, 81, 14)
	palm(b, -15.5, -81, 14)
	b:spawns("SpawnT", 0, 77, 0, 5, 2, 5)
	b:spawns("SpawnG", 0, -77, 180, 5, 2, 5)
	return b
end

-- ДВОР ------------------------------------------------------------------------------------
-- Панельные дома, детская площадка, гаражи и котельная. Базы стоят наискосок.

local function tree(b, x, z, h, leaf)
	b:box(x, 0, z, 1.2, h, 1.2, "trunk")
	b:box(x, h * 0.55, z, 8, 5, 7, leaf, { ry = x * 7, collide = false })
	b:box(x + 1, h * 0.55 + 4, z - 0.6, 5.6, 4, 6, leaf, { ry = z * 9, collide = false })
	b:box(x - 2.4, h * 0.55 + 1.4, z + 2, 4.4, 3.4, 4.4, leaf, { ry = 30 + x, collide = false })
end

function Maps.Yard()
	local theme = {
		mats = mats({
			asphalt = { { 72, 74, 78 }, "Asphalt" },
			ground = { { 104, 98, 66 }, "Grass" },
			tile = { { 126, 124, 118 }, "Pavement" },
			sandbox = { { 194, 170, 124 }, "Sand" },
			w1 = { { 158, 156, 150 }, "Concrete" },
			w2 = { { 142, 148, 152 }, "Concrete" },
			w3 = { { 170, 158, 138 }, "Concrete" },
			brick = { { 136, 72, 56 }, "Brick" },
			seam = { { 88, 90, 92 }, "Concrete" },
			trim = { { 112, 112, 110 }, "Concrete" },
			win = { { 42, 54, 66 }, "Glass" },
			winLit = { { 255, 206, 128 }, "Neon" },
			frame = { { 214, 214, 208 }, "SmoothPlastic" },
			door = { { 84, 58, 44 }, "Metal" },
			leaf = { { 184, 112, 42 }, "Grass" },
			leaf2 = { { 156, 74, 38 }, "Grass" },
			trunk = { { 74, 62, 52 }, "Wood" },
			curb = { { 164, 162, 156 }, "Concrete" },
		}),
		floor = "asphalt", ceil = "trim", walls = { "w1", "w2", "w1", "w3" }, cap = "seam", capHeight = 0.7, low = 27, high = 40, seed = 23, chunk = 16,
	}
	function theme.facade(b, r)
		b:onWall(r, 0, r.y, r.len, 1.8, 0.35, "trim", { collide = false })
		if r.cell.roof then
			for a = -r.len / 2 + 5, r.len / 2 - 4, 14 do
				b:onWall(r, a, 7.6, 1.8, 0.5, 0.4, "glowCold", { collide = false, shadow = false, light = { 22, 1.3, { 214, 232, 255 } } })
			end
			return
		end
		for y = 1, 3 do -- швы между плитами
			b:onWall(r, 0, y * 8.4, r.len, 0.2, 0.12, "seam", { collide = false, shadow = false })
		end
		local n = math.floor(r.len / 8)
		for i = 0, n - 1 do
			local a = (i - (n - 1) / 2) * (r.len / n)
			for level = 0, 2 do
				local h = hash(r.seed + level * 3, i, 4)
				local y = 3.6 + level * 8.4
				if level == 0 and h < 0.16 then -- подъезд
					b:onWall(r, a, 0, 3.6, 7, 0.3, "door", { collide = false })
					b:onWall(r, a, 7.4, 6, 0.4, 3, "seam", { collide = false })
					b:onWall(r, a, 7.9, 1, 0.5, 0.6, "glow", { collide = false, shadow = false, light = { 20, 1.4, { 255, 220, 160 } } })
				elseif h < 0.86 then
					b:onWall(r, a, y, 4, 3.8, 0.15, "frame", { collide = false, shadow = false })
					b:onWall(r, a, y + 0.3, 3.4, 3.2, 0.24, if h > 0.66 then "winLit" else "win", { collide = false, shadow = false })
					if level > 0 and h < 0.34 then -- балкон
						b:onWall(r, a, y - 1.2, 6, 3, 2, if h < 0.2 then "teal" else "seam", { collide = false })
					end
				end
			end
		end
	end
	local b = Builder.new({ bounds = { -92, -84, 92, 84 }, theme = theme })
	b:open(-82, 58, -50, 78)
	b:open(-50, 62, -32, 72)
	b:open(-42, 40, -32, 72)
	b:open(-42, 46, 50, 56)
	b:open(-42, -36, 42, 40, { floor = "ground" })
	b:open(0, 40, 8, 46, { floor = "tile", roof = 10, cap = 32 })
	b:open(46, 24, 84, 66)
	b:open(42, 14, 54, 24)
	b:open(42, 14, 50, 24, { floor = "tile" })
	b:open(50, -78, 82, -58)
	b:open(32, -72, 50, -62)
	b:open(32, -72, 42, -36)
	b:open(-50, -56, 42, -46)
	b:open(-8, -46, 0, -36, { floor = "tile", roof = 10, cap = 32 })
	b:open(-84, -66, -46, -24)
	b:open(-54, -24, -42, -14)
	b:open(70, -58, 80, -34, { floor = "tile" })
	b:open(54, -34, 80, -24, { floor = "tile" })
	b:open(54, -34, 64, 24, { floor = "tile" })
	b:open(-80, 34, -70, 58, { floor = "tile" })
	b:open(-80, 24, -42, 34, { floor = "tile" })
	b:finish()

	-- двор: дорожки, площадка, деревья
	b:box(0, 0, 2, 5, 0.12, 76, "tile", { collide = false })
	b:box(0, 0.01, 2, 84, 0.12, 5, "tile", { collide = false })
	b:box(0, 0, 2, 26, 0.16, 24, "tile", { collide = false })
	b:zone("HoldZone", 0, 2, 24, 22, 0.16, nil, "yellow")
	b:box(-6, 0, -3, 8, 1, 0.6, "yellow")
	b:box(-6, 0, 5, 8, 1, 0.6, "red")
	b:box(-10, 0, 1, 0.6, 1, 8.6, "blue")
	b:box(-2, 0, 1, 0.6, 1, 8.6, "blue")
	b:box(-6, 0, 1, 7.4, 0.5, 7.4, "sandbox")
	b:box(7, 0, 6, 5, 6.4, 5, "planks") -- домик с горкой
	b:box(7, 6.4, 6, 6, 0.5, 6, "red")
	b:box(7, 6.9, 6, 4, 1.6, 4, "blue", { ry = 45 })
	b:box(7, 2.8, 0.6, 2.6, 0.3, 8, "steel", { rx = -40 })
	for _, x in { -13, -7 } do -- качели
		b:box(x, 0, 15, 0.4, 8, 0.4, "red")
	end
	b:box(-10, 7.8, 15, 6.6, 0.4, 0.4, "red")
	b:box(-10, 2, 15, 2.4, 0.2, 1, "planks", { collide = false })
	b:box(-10.9, 2.1, 15, 0.08, 5.8, 0.08, "dark", { collide = false })
	b:box(-9.1, 2.1, 15, 0.08, 5.8, 0.08, "dark", { collide = false })
	for i, p in { { -30, -22 }, { 28, 26 }, { -24, 22 }, { 24, -24 }, { 33, -4 }, { -34, 8 }, { 12, -28 }, { -12, 32 } } do
		tree(b, p[1], p[2], 13 + i % 3 * 2, if i % 2 == 0 then "leaf" else "leaf2")
	end
	for _, p in { { -20, 12, 90 }, { 20, -10, 90 }, { 18, 16, 0 }, { -18, -14, 0 } } do -- лавки
		local along = p[3] == 0
		b:box(p[1], 1.2, p[2], if along then 6 else 1.6, 0.4, if along then 1.6 else 6, "planks")
		b:box(p[1], 0, p[2], if along then 4.6 else 1.2, 1.2, if along then 1.2 else 4.6, "concrete")
	end
	b:car(-28, -6, 12, "blue")
	b:car(28, 9, 190, "white")
	b:crate(15, -18, 4.4, { ry = 9 })
	b:crate(-16, 24, 4.4, { ry = -8 })
	b:post(-17, -4)
	b:post(17, 4, { dx = -1.4 })
	-- трансформаторная будка и мусорные баки
	b:box(-26, 0, -26, 8, 8, 6, "brick")
	b:box(-26, 8, -26, 9, 0.6, 7, "seam")
	b:box(26, 0, 33, 8, 8, 6, "brick")
	b:box(26, 8, 33, 9, 0.6, 7, "seam")
	b:box(38, 0, -28, 4, 4, 3, "green")
	b:box(38, 4, -28, 4.2, 0.4, 3.2, "dark")
	b:box(-38, 0, 33, 4, 4, 3, "green")
	b:box(-38, 4, 33, 4.2, 0.4, 3.2, "dark")

	-- точка А: гаражи
	b:zone("SiteA", 66, 46, 20, 20, 0, "A")
	for i = 0, 3 do
		b:box(80, 0, 30 + i * 9.4, 7, 7.6, 8.8, if i % 2 == 0 then "rust" else "green")
		b:box(76.4, 0.4, 30 + i * 9.4, 0.2, 6.2, 6.6, "grey", { collide = false })
		b:box(80, 7.6, 30 + i * 9.4, 7.8, 0.5, 9.2, "seam")
	end
	b:car(58, 34, 100, "red", { lit = true })
	b:crate(60, 55, 4.6)
	b:crate(60.4, 55, 3.2, { y = 4.6, ry = 17 })
	b:barrel(72, 61, "Fuel")
	b:barrel(69, 62, "Oil")
	b:sandbags(52, 45, 8, 90, 3)
	b:crate(70, 36, 4, { ry = 14 })
	b:post(50, 63)

	-- точка Б: котельная
	b:zone("SiteB", -66, -46, 20, 20, 0, "Б")
	b:box(-80, 0, -46, 7, 12, 22, "brick")
	b:box(-80, 12, -46, 8, 0.7, 23, "seam")
	b:box(-80, 23, -52, 22, 4.4, 4.4, "brick", { rz = 90, shape = "Cylinder" })
	for _, y in { 2.6, 5.2 } do
		b:pipe(-66, y, -63, 32, 1.3, "x", "Water", if y < 3 then "pipe" else "pipeRed")
	end
	b:truck(-58, -34, 80, "orange")
	b:crate(-60, -55, 4.6, { ry = 8 })
	b:crate(-73, -36, 4.2)
	b:barrel(-73, -57, "Water")
	b:barrel(-52, -60, "Fuel")
	b:sandbags(-52, -46, 8, 90, 3)
	b:post(-50, -63)
	b:lamp(-76.2, 9, -46, { w = 0.4, d = 3, range = 30, power = 1.6, color = { 255, 214, 150 } })

	-- проезды
	b:car(-20, 51, 92, "grey")
	b:car(20, 51.5, 86, "teal")
	b:crate(34, 49, 4.2)
	b:car(20, -51, 92, "yellow")
	b:car(-20, -51.5, 86, "rust")
	b:crate(-34, -49, 4.2)
	b:crate(59, -8, 4.4, { ry = 7 })
	b:sandbags(59, 8, 6, 0, 3)
	b:crate(-62, 27, 4, { ry = 7 })
	b:crate(66, -31, 4)
	b:car(-60, 74, 90, "green")
	b:car(60, -75, 90, "steel")
	for _, p in { { -44, 71 }, { 44, -71 }, { 4, 55 }, { -4, -55 }, { 57, -22 }, { -56, 33 } } do
		b:post(p[1], p[2], { dx = if p[1] > 0 then -1.4 else 1.4 })
	end
	b:spawns("SpawnT", -67, 67, 0, 5, 2, 5)
	b:spawns("SpawnG", 67, -67, 180, 5, 2, 5)
	return b
end

-- ДЕПО --------------------------------------------------------------------------------------
-- Туманное утро, запасные пути, ряды вагонов, ремонтный цех и нефтебаза.

function Maps.Depot()
	local theme = {
		mats = mats({
			gravel = { { 112, 106, 98 }, "Pebble" },
			road = { { 92, 92, 90 }, "Asphalt" },
			slab = { { 134, 132, 126 }, "Concrete" },
			w1 = { { 128, 70, 54 }, "Brick" },
			w2 = { { 146, 84, 62 }, "Brick" },
			w3 = { { 118, 122, 120 }, "Concrete" },
			trim = { { 86, 84, 82 }, "Concrete" },
			rail = { { 150, 146, 142 }, "Metal" },
			sleeper = { { 72, 54, 40 }, "Wood" },
			win = { { 86, 112, 118 }, "Glass" },
			tank = { { 194, 194, 184 }, "Metal" },
			hull = { { 116, 62, 44 }, "Metal" },
			hull2 = { { 56, 84, 74 }, "Metal" },
			hull3 = { { 94, 100, 106 }, "Metal" },
		}),
		floor = "gravel", ceil = "steel", walls = { "w1", "w2", "w3", "w1" }, cap = "trim", capHeight = 1, low = 16, high = 26, seed = 31, chunk = 14,
	}
	function theme.facade(b, r)
		b:onWall(r, 0, r.y, r.len, 2, 0.4, "trim", { collide = false })
		local n = math.floor(r.len / 10)
		for i = 0, n - 1 do
			local a = (i - (n - 1) / 2) * (r.len / n)
			local h = hash(r.seed, i, 8)
			b:onWall(r, a - r.len / n / 2 + 0.6, 0, 1.2, 13, 0.6, "trim", { collide = false })
			if h < 0.6 then -- высокие цеховые окна
				b:onWall(r, a, 5, 5.4, 6.4, 0.2, "dark", { collide = false })
				for c = -1, 1, 2 do
					b:onWall(r, a + c * 1.3, 5.3, 2.3, 2.7, 0.3, "win", { collide = false })
					b:onWall(r, a + c * 1.3, 8.4, 2.3, 2.7, 0.3, if h < 0.14 then "glow" else "win", { collide = false, shadow = false })
				end
			elseif h < 0.78 then
				b:onWall(r, a, 0, 5.6, 8.4, 0.3, "blue", { collide = false })
				b:onWall(r, a, 8.8, 1.6, 0.5, 1.2, "glow", { collide = false, shadow = false, light = { 24, 1.4, { 255, 216, 160 } } })
			end
		end
	end
	local b = Builder.new({ bounds = { -102, -82, 102, 82 }, theme = theme })
	b:open(-16, 60, 16, 78, { floor = "road" })
	b:open(-50, 64, -16, 74, { floor = "road" })
	b:open(16, 64, 50, 74, { floor = "road" })
	b:open(-50, 34, -38, 74, { floor = "road" })
	b:open(38, 34, 50, 74, { floor = "road" })
	b:open(-16, -78, 16, -60, { floor = "road" })
	b:open(-64, -74, -16, -64, { floor = "road" })
	b:open(16, -74, 64, -64, { floor = "road" })
	b:open(-64, -74, -52, -34, { floor = "road" })
	b:open(52, -74, 64, -34, { floor = "road" })
	b:open(-70, -34, 70, 34)
	b:open(70, -44, 98, 12, { floor = "slab", roof = 20, cap = 27 })
	b:open(-98, -44, -70, 12, { floor = "slab" })
	b:open(-4, 34, 4, 48, { floor = "slab", roof = 10, cap = 18 })
	b:open(-38, 44, 4, 52, { floor = "slab", roof = 10, cap = 18 })
	b:open(-4, -48, 4, -34, { floor = "slab", roof = 10, cap = 18 })
	b:open(-4, -52, 52, -44, { floor = "slab", roof = 10, cap = 18 })
	b:finish()

	-- пути
	for _, z in { -22, 0, 22 } do
		for _, d in { -2, 2 } do
			b:box(0, 0, z + d, 140, 0.45, 0.35, "rail", { collide = false })
		end
		for x = -68, 68, 4 do
			b:box(x, 0, z, 1.2, 0.18, 6.4, "sleeper", { collide = false, shadow = false })
		end
	end
	local function bogie(x, z)
		for _, dx in { -7, 7 } do
			b:box(x + dx, 0.4, z, 5, 1.6, 4.6, "dark")
			for _, wx in { -1.6, 1.6 } do
				b:box(x + dx + wx, 0.4, z - 2.1, 0.5, 2.4, 2.4, "steel", { ry = 90, shape = "Cylinder", collide = false })
				b:box(x + dx + wx, 0.4, z + 2.1, 0.5, 2.4, 2.4, "steel", { ry = 90, shape = "Cylinder", collide = false })
			end
		end
		b:box(x, 2, z, 23, 0.7, 6.6, "dark")
	end
	local function boxcar(x, z, mat, through)
		bogie(x, z)
		if through then -- раздвинутые двери: вагон пробегают насквозь
			b:box(x - 7.5, 2.7, z, 8, 8.2, 7, mat)
			b:box(x + 7.5, 2.7, z, 8, 8.2, 7, mat)
			b:box(x, 10.9, z, 23, 0.8, 7.4, "dark")
			b:stairs(x, z + 6.9, "-z", 5, 2.7, 0, "planks")
			b:stairs(x, z - 6.9, "+z", 5, 2.7, 0, "planks")
			b:lamp(x, 10.4, z, { range = 16, power = 1.1 })
		else
			b:box(x, 2.7, z, 23, 8.2, 7, mat)
			b:box(x, 10.9, z, 23.4, 0.8, 7.4, "dark")
			b:box(x, 3.2, z, 5.6, 7, 7.3, "dark", { collide = false })
		end
		for _, dx in { -10.6, -7, -4, 4, 7, 10.6 } do
			b:box(x + dx, 2.7, z, 0.4, 8.2, 7.3, mat, { collide = false })
		end
	end
	local function tanker(x, z)
		bogie(x, z)
		b:box(x, 2.9, z, 22, 6.6, 6.6, "hull3", { shape = "Cylinder", liquid = "Fuel" })
		b:box(x, 9.2, z, 3, 1.2, 3, "dark")
		for _, dx in { -7, 0, 7 } do
			b:box(x + dx, 2.8, z, 0.5, 6.8, 6.8, "orange", { shape = "Cylinder", collide = false })
		end
	end
	boxcar(-46, 22, "hull")
	boxcar(-19, 22, "hull2", true)
	boxcar(18, 22, "hull")
	tanker(47, 22)
	tanker(-52, 0)
	boxcar(-25, 0, "hull3")
	boxcar(25, 0, "hull2")
	boxcar(52, 0, "hull", true)
	boxcar(-44, -22, "hull2")
	boxcar(-15, -22, "hull")
	boxcar(17, -22, "hull3", true)
	tanker(43, -22)
	b:zone("HoldZone", 0, 0, 22, 24, 0, nil, "yellow")
	b:crate(-7, 8, 4.4, { ry = 6 })
	b:crate(8, -8, 4.4, { ry = -9 })
	b:sandbags(6, 9, 6, 20, 3)
	b:sandbags(-6, -9, 6, 20, 3)

	-- точка А: ремонтный цех
	b:zone("SiteA", 84, -16, 20, 20, 0, "A")
	b:box(94, 0, -16, 5, 1.6, 40, "plate")
	b:box(94, 1.6, -30, 4, 6, 8, "teal")
	b:box(94, 1.6, -4, 4, 5, 6, "orange")
	b:crate(76, -30, 4.6)
	b:crate(76.4, -30, 3.2, { y = 4.6, ry = 14 })
	b:crate(75, 4, 4.6, { ry = 6 })
	b:crate(89, 6, 3.8)
	b:barrel(90, -40, "Oil")
	b:barrel(87, -41, "Oil")
	b:sandbags(76, -8, 7, 90, 3)
	b:box(84, 16, -16, 28, 1.4, 2, "yellow", { collide = false }) -- кран-балка
	b:box(80, 12, -16, 0.2, 4, 0.2, "dark", { collide = false })
	b:box(80, 10.6, -16, 1.6, 1.6, 1.2, "yellow", { collide = false })
	for _, z in { -36, -16, 4 } do
		b:lamp(84, 18.6, z, { w = 4, d = 1.2, range = 38, power = 1.8, color = { 222, 236, 255 } })
	end

	-- точка Б: нефтебаза
	b:zone("SiteB", -84, -16, 20, 20, 0, "Б")
	for _, z in { -37, 5 } do
		b:box(-90, 0, z, 13, 12, 12, "tank", { rz = 90, shape = "Cylinder", liquid = "Fuel" })
		b:box(-90, 6, z, 1, 12.4, 12.4, "red", { rz = 90, shape = "Cylinder", collide = false })
	end
	b:pipe(-95, 1.4, -16, 32, 1.4, "z", "Fuel", "pipeRed")
	b:pipe(-95, 4, -16, 32, 1, "z", "Water")
	b:crate(-76, -30, 4.6, { ry = 8 })
	b:crate(-75, 2, 4.4)
	b:barrel(-78, -40, "Fuel")
	b:barrel(-75, -40, "Fuel")
	b:sandbags(-76, -8, 7, 90, 3)
	b:crate(-92, -16, 4)
	b:post(-72, 10)
	b:post(-72, -42)

	-- проезды и базы
	b:car(-44, 52, 6, "blue")
	b:crate(45, 48, 4.6, { ry = 11 })
	b:barrel(40, 57, "Oil")
	b:crate(-57, -50, 4.6, { ry = 11 })
	b:car(58, -50, 184, "rust")
	b:crate(-20, 48, 3.8)
	b:crate(24, -48, 3.8)
	b:truck(4, 74, 90, "green")
	b:truck(-4, -74, 90, "steel")
	for _, p in { { -62, 30 }, { 62, 30 }, { -30, -31 }, { 30, 12 }, { -36, 12 }, { 66, -30 } } do
		b:post(p[1], p[2], { h = 18, range = 42, power = 1.9 })
	end
	b:spawns("SpawnT", 0, 65, 0, 5, 2, 4.6)
	b:spawns("SpawnG", 0, -65, 180, 5, 2, 4.6)
	return b
end

-- ЛОББИ -------------------------------------------------------------------------------------------------

function Maps.Lobby()
	local theme = {
		mats = mats({
			floor = { { 74, 76, 74 }, "Concrete", 0, 0.05 },
			back = { { 92, 96, 92 }, "CorrodedMetal" },
			wall = { { 70, 74, 72 }, "Concrete" },
			tarp = { { 84, 92, 66 }, "Fabric" },
		}),
		floor = "floor", ceil = "wall", walls = { "wall" }, low = 20, high = 20, seed = 1,
	}
	local b = Builder.new({ bounds = { -40, -30, 40, 30 }, theme = theme, y = 600 })
	b:box(0, -2, 0, 84, 2, 60, "floor")
	b:box(0, 0, -24, 84, 24, 2, "back")
	for x = -40, 40, 8 do
		b:box(x, 0, -22.6, 1.2, 24, 1.4, "steel")
	end
	b:box(-41, 0, 0, 2, 24, 60, "wall")
	b:box(41, 0, 0, 2, 24, 60, "wall")
	b:box(0, 24, 0, 84, 2, 60, "wall")
	b:box(0, 14, -22.4, 26, 5, 0.3, "dark")
	b:box(0, 14, -22.2, 25, 4.6, 0.2, "wall", { text = { "ТОЧКА", "Back", { 214, 196, 160 } } })
	b:truck(-19, -12, 200, "green", "tarp")
	b:car(20, -13, 154, "steel", { lit = true })
	b:crate(9.6, -14, 5)
	b:crate(10, -14.2, 3.6, { y = 5, ry = 18 })
	b:crate(-7.4, -16, 4.6, { ry = 8 })
	b:barrel(5.6, -17, "Fuel")
	b:barrel(2.9, -17.6, "Oil")
	b:sandbags(-1.5, -12.6, 8, 4, 2)
	-- стол для витрины оружия
	b:box(-26, 0, 10, 12, 0.5, 5, "planks")
	b:box(-26, 0.5, 10, 11, 2.6, 4, "crate")
	b:lamp(0, 21, -6, { range = 38, power = 2, w = 6, d = 1.4, color = { 255, 226, 180 } })
	b:lamp(-14, 21, 2, { range = 34, power = 1.3, w = 6, d = 1.4, color = { 255, 226, 180 } })
	b:lamp(14, 21, 2, { range = 34, power = 1.3, w = 6, d = 1.4, color = { 210, 230, 255 } })
	b:lamp(-26, 18, 12, { range = 32, power = 2.2, w = 5, d = 1.4 })
	b:box(-3.4, 6, 14, 0.4, 0.4, 0.4, "invisible", { collide = false, shadow = false, light = { 26, 1.6, { 255, 214, 160 } } })
	b:box(6, 7, 13, 0.4, 0.4, 0.4, "invisible", { collide = false, shadow = false, light = { 24, 1.2, { 190, 216, 255 } } })
	b:mark("StandT", -2.3, 0, -2, 0, 194)
	b:mark("StandG", 1.2, 0, -1.5, 0, 168)
	b:mark("CamHome", 0.55, 3.5, 11.5, 1, 0)
	b:mark("GunSpot", -26, 6.4, 10, 0, 0)
	b:mark("CamGun", -25, 7, 21.6, -3, 0)
	return b
end

return Maps
