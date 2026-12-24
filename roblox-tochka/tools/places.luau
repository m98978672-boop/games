--[[
	Карты по образцу настоящих мест: дома стоят отдельно, в них можно зайти, у домов
	парковки, подъезды, тротуары и заборы. X — восток, Z — юг, террористы на юге.
	Yard — двор пятиэтажек, Roadside — заправка с мотелем у трассы.
	District, Airfield и Village — большие карты для режима 15 на 15.
]]
local Builder = require("./builder")
local hash = Builder.hash

return function(Maps, mats)
	local function theme(extra, o)
		local m = mats({
			asphalt = { { 70, 72, 76 }, "Asphalt" },
			grass = { { 96, 104, 62 }, "Grass" },
			tile = { { 134, 132, 126 }, "Pavement" },
			dirt = { { 116, 94, 68 }, "Ground" },
			gravel = { { 128, 124, 116 }, "Pebble" },
			sandbox = { { 194, 170, 124 }, "Sand" },
			panel = { { 168, 166, 160 }, "Concrete" },
			panel2 = { { 150, 158, 164 }, "Concrete" },
			panel3 = { { 182, 168, 142 }, "Concrete" },
			brick = { { 146, 80, 62 }, "Brick" },
			brick2 = { { 190, 178, 158 }, "Brick" },
			plaster = { { 206, 200, 182 }, "Plaster" },
			plasterG = { { 142, 160, 138 }, "Plaster" },
			plasterB = { { 128, 150, 170 }, "Plaster" },
			lino = { { 150, 122, 88 }, "WoodPlanks" },
			hall = { { 158, 156, 150 }, "CeramicTiles" },
			seam = { { 96, 98, 100 }, "Concrete" },
			trim = { { 118, 118, 116 }, "Concrete" },
			win = { { 46, 60, 74 }, "Glass" },
			winLit = { { 255, 208, 134 }, "Neon" },
			frame = { { 222, 222, 216 }, "SmoothPlastic" },
			door = { { 86, 60, 46 }, "Metal" },
			white2 = { { 224, 218, 204 }, "Plaster" },
			ochrePaint = { { 198, 158, 96 }, "Plaster" },
			tealPaint = { { 92, 142, 138 }, "Plaster" },
			tarp = { { 88, 96, 84 }, "Fabric" },
			roof = { { 78, 80, 84 }, "Slate" },
			roofRed = { { 128, 62, 48 }, "CorrodedMetal" },
			roofGreen = { { 72, 98, 80 }, "Metal" },
			log = { { 142, 104, 66 }, "Wood" },
			logDark = { { 98, 70, 48 }, "Wood" },
			logBlue = { { 82, 118, 138 }, "WoodPlanks" },
			logGreen = { { 92, 122, 86 }, "WoodPlanks" },
			hedge = { { 74, 96, 52 }, "Grass" },
			leaf = { { 178, 118, 46 }, "Grass" },
			leaf2 = { { 92, 118, 58 }, "Grass" },
			trunk = { { 84, 70, 58 }, "Wood" },
			birch = { { 212, 208, 198 }, "Wood" },
			curb = { { 168, 166, 160 }, "Concrete" },
			line = { { 226, 226, 220 }, "SmoothPlastic" },
			sofa = { { 124, 66, 54 }, "Fabric" },
			sofa2 = { { 66, 86, 102 }, "Fabric" },
			carpet = { { 134, 46, 44 }, "Fabric" },
			water = { { 58, 92, 100 }, "Glass", 0.3 },
			hay = { { 206, 172, 92 }, "Grass" },
			forest = { { 58, 74, 46 }, "Grass" },
		})
		for k, v in extra or {} do
			m[k] = v
		end
		local t = { mats = m, floor = "asphalt", ceil = "trim", walls = { "panel", "panel2", "panel3" }, cap = "seam", capHeight = 0.7, low = 24, high = 40, seed = 5, chunk = 16 }
		for k, v in o or {} do
			t[k] = v
		end
		return t
	end

	-- окна на домах, которые замыкают карту
	local function blocks(b, r)
		b:onWall(r, 0, r.y, r.len, 1.8, 0.35, "trim", { collide = false })
		local n = math.floor(r.len / 9)
		for i = 0, n - 1 do
			local a = (i - (n - 1) / 2) * (r.len / n)
			for level = 0, 2 do
				local h = hash(r.seed + level * 3, i, 4)
				if h < 0.85 then
					b:onWall(r, a, 3.6 + level * 8.4, 4, 4, 0.2, if h > 0.72 then "winLit" else "win", { collide = false, shadow = false })
				end
			end
		end
	end

	-- лес за забором: край карты там, где в жизни был бы край участка
	local function woods(b, r)
		local n = math.floor(r.len / 11)
		b:onWall(r, 0, 0, r.len, 6.5, 0.4, "fence", { collide = false })
		for i = 0, n do
			local a = (i - n / 2) * (r.len / (n + 1))
			b:onWall(r, a, 0, 0.7, 7, 0.8, "trim", { collide = false })
			local h = hash(r.seed, i, 9)
			b:onWall(r, a + h * 4, 8 + h * 5, 9, 9, 4, if h < 0.5 then "forest" else "hedge", { collide = false, out = -2, rz = h * 24 - 12 })
		end
	end

	local function tree(b, x, z, h, leaf, trunk)
		b:box(x, 0, z, 1.1, h, 1.1, trunk or "trunk")
		b:box(x, h * 0.5, z, 8, 5, 7, leaf, { ry = x * 7, collide = false })
		b:box(x + 1, h * 0.5 + 4, z - 0.6, 5.6, 4.4, 6, leaf, { ry = z * 9, collide = false })
		b:box(x - 2.4, h * 0.5 + 1.4, z + 2, 4.4, 3.4, 4.4, leaf, { ry = 30 + x, collide = false })
	end

	--[[ Дом с проходимым первым этажом.
		doors = { n, s, w, e } — середины дверей по стороне; inner — перегородки { x1, z1, x2, z2, двери };
		levels — этажи сверху (сплошные, с окнами и балконами); gable — двускатная крыша. ]]
	local function house(b, x1, z1, x2, z2, o)
		local h, t = o.h or 10, 0.9
		local w, d = x2 - x1, z2 - z1
		local cx, cz = (x1 + x2) / 2, (z1 + z2) / 2
		--[[
			У каждого дома свой вид. Что задано на карте, то и стоит; остальное дом выбирает сам по своему месту:
			обои в каждой комнате разные, рамы, ставни, углы, крыльцо и свет ламп тоже.
		]]
		local die = hash(cx * 1.3, cz * 1.7, 7)
		local wall, inner = o.wall or ({ "panel", "panel2", "panel3", "brick2" })[1 + math.floor(die * 4)], o.partition
		local PAPER = { "plaster", "plasterG", "plasterB", "panel3", "white2", "ochrePaint", "tealPaint" }
		local sash = if o.blind then 0 else 1 + math.floor(hash(cx, cz, 11) * 4) -- 1 без переплёта, 2 крест, 3 форточка, 4 ставни
		local corner = ({ "seam", "trim", "frame", "brick2" })[1 + math.floor(hash(cz, cx, 5) * 4)]
		b:box(cx, 0, cz, w, 0.14, d, o.floor or ({ "lino", "hall", "planks", "lino" })[1 + math.floor(hash(cx, cz, 23) * 4)], { collide = false, shadow = false })
		local step = o.step or 9
		local wide = o.doorWide or 4.6
		local function side(ax, az, bx, bz, list, nx, nz)
			local alongX = az == bz
			local len = if alongX then bx - ax else bz - az
			local start = if alongX then ax else az
			local gaps, n = {}, math.floor((len - 4) / step)
			for _, c in list or {} do
				table.insert(gaps, { c - start - wide / 2, c - start + wide / 2, 0, 7.8, door = c })
			end
			for i = 0, n - 1 do
				local c = len / 2 + (i - (n - 1) / 2) * step
				local free = true
				for _, dc in list or {} do
					free = free and math.abs(dc - start - c) > wide / 2 + 3
				end
				if free and not o.blind then
					table.insert(gaps, { c - 2, c + 2, 3.3, 7.3, win = c + start })
				end
			end
			table.sort(gaps, function(p, q)
				return p[1] < q[1]
			end)
			b:wall(ax, az, bx, bz, h, t, wall, gaps)
			for _, g in gaps do
				local c = g.win or g.door
				local px, pz = if alongX then c else ax, if alongX then az else c
				if g.win then
					b:box(px, 3.3, pz, if alongX then 4 else 0.16, 4, if alongX then 0.16 else 4, "glass")
					b:box(px + nx * 0.4, 3, pz + nz * 0.4, if alongX then 4.6 else 1, 0.3, if alongX then 1 else 4.6, "frame", { collide = false, shadow = false })
					if sash == 2 then
						b:box(px, 5.2, pz, if alongX then 4 else 0.24, 0.16, if alongX then 0.24 else 4, "frame", { collide = false, shadow = false })
						b:box(px, 3.3, pz, if alongX then 0.16 else 0.24, 4, if alongX then 0.24 else 0.16, "frame", { collide = false, shadow = false })
					elseif sash == 3 then
						b:box(px, 6.1, pz, if alongX then 4 else 0.24, 0.16, if alongX then 0.24 else 4, "frame", { collide = false, shadow = false })
						b:box(px + (if alongX then 0.7 else 0), 3.3, pz + (if alongX then 0 else 0.7), if alongX then 0.16 else 0.24, 4, if alongX then 0.24 else 0.16, "frame", { collide = false, shadow = false })
					elseif sash == 4 then
						for k = -1, 1, 2 do -- ставни; одна из четырёх висит криво
							local crook = if hash(px, pz, k + 3) < 0.25 then 5 * k else 0
							b:box(px + nx * 0.52 + (if alongX then k * 2.75 else 0), 3.2, pz + nz * 0.52 + (if alongX then 0 else k * 2.75), if alongX then 1.4 else 0.14, 4.2, if alongX then 0.14 else 1.4, ({ "teal", "roofGreen", "logBlue", "wood" })[1 + math.floor(die * 4)], { collide = false, shadow = false, rz = if alongX then crook else 0, rx = if alongX then 0 else crook })
						end
					end
				else -- козырёк и лампа над входом
					b:box(px + nx * 1.7, 8.2, pz + nz * 1.7, if alongX then wide + 2 else 3.4, 0.4, if alongX then 3.4 else wide + 2, o.trim or "seam", { collide = false })
					b:box(px + nx * 0.9, 7.8, pz + nz * 0.9, 0.9, 0.4, 0.9, "glow", { collide = false, shadow = false, light = { 20, 1.3, { 255, 220, 168 } } })
				end
			end
		end
		local doors = o.doors or {}
		side(x1, z1, x2, z1, doors.n, 0, -1)
		side(x1, z2, x2, z2, doors.s, 0, 1)
		side(x1, z1, x1, z2, doors.w, -1, 0)
		side(x2, z1, x2, z2, doors.e, 1, 0)
		for _, q in o.inner or {} do
			local alongX = q[2] == q[4]
			local gaps, start = {}, if alongX then q[1] else q[2]
			for _, c in q[5] or {} do
				table.insert(gaps, { c - start - 2.2, c - start + 2.2, 0, 7.6 })
			end
			b:wall(q[1], q[2], q[3], q[4], h, 0.6, inner or PAPER[1 + math.floor(hash(q[1] + q[3], q[2] + q[4], 13) * #PAPER)], gaps)
		end
		if not o.gable and hash(cx, cz, 17) < 0.7 then -- углы дома другого цвета
			for _, at in { { x1, z1 }, { x2, z1 }, { x1, z2 }, { x2, z2 } } do
				b:box(at[1], 0, at[2], 1.3, h, 1.3, corner, { collide = false, shadow = false })
			end
		end
		-- перекрытие и свет
		b:box(cx, h, cz, w + 0.9, 0.8, d + 0.9, o.ceil or "trim", { name = "Roof" })
		if not o.dark then
			local gap = o.lampGap or 20
			local nx, nz = math.max(1, math.round(w / gap)), math.max(1, math.round(d / gap))
			for i = 0, nx - 1 do
				for j = 0, nz - 1 do
					local r = hash(cx + i, cz + j, 3)
					if r > 0.12 then
						b:lamp(cx + (i - (nx - 1) / 2) * w / nx, h - 0.45, cz + (j - (nz - 1) / 2) * d / nz, { w = 2.4, d = 0.8, range = gap + 4, power = 1.1, color = o.lampColor or ({ { 255, 232, 196 }, { 255, 212, 160 }, { 232, 240, 255 }, { 240, 255, 232 } })[1 + math.floor(hash(cz, cx, 19) * 4)] })
					end
				end
			end
		end
		local top = h + 0.8
		if o.levels then
			local up = o.levels * 8.4
			b:box(cx, top, cz, w, up, d, wall, { name = "Building" })
			b:box(cx, top + up, cz, w + 1.2, 1, d + 1.2, "seam", { name = "Cornice" })
			for level = 0, o.levels - 1 do
				local y = top + level * 8.4
				b:box(cx, y, cz, w + 0.3, 0.25, d + 0.3, "seam", { collide = false, shadow = false })
				for _, s in { { "x", w, -1 }, { "x", w, 1 }, { "z", d, -1 }, { "z", d, 1 } } do
					local n = math.floor((s[2] - 3) / 9)
					for i = 0, n - 1 do
						local a = (i - (n - 1) / 2) * 9
						local r = hash(cx + i * 3 + level, cz + s[3] * 7, level + 2)
						local onX = s[1] == "x"
						local px, pz = if onX then cx + a else cx + s[3] * w / 2, if onX then cz + s[3] * d / 2 else cz + a
						b:box(px, y + 2.6, pz, if onX then 4.4 else 0.4, 4, if onX then 0.4 else 4.4, if r > 0.76 then "winLit" else "win", { collide = false, shadow = false })
						b:box(px, y + 2.3, pz, if onX then 4.8 else 0.9, 0.3, if onX then 0.9 else 4.8, "frame", { collide = false, shadow = false })
						if onX and i % 3 == 1 then -- балконы столбиком, как на настоящих пятиэтажках
							b:box(px, y + 0.6, pz + s[3] * 1.6, 7, 3.2, 3, if r < 0.3 then "teal" elseif r < 0.5 then "frame" else "trim", { collide = false })
						end
					end
				end
			end
		elseif o.gable then
			local rise, over = o.gable, 1.6
			local alongX = w >= d
			local half = (if alongX then d else w) / 2 + over
			local slope, deg = math.sqrt(half * half + rise * rise), math.deg(math.atan2(rise, half))
			for s = -1, 1, 2 do
				if alongX then
					b:box(cx, top + rise / 2 - 0.2, cz + s * half / 2, w + over * 2, 0.4, slope, o.roof or "roof", { rx = deg * s, name = "Roof" })
				else
					b:box(cx + s * half / 2, top + rise / 2 - 0.2, cz, slope, 0.4, d + over * 2, o.roof or "roof", { rz = -deg * s, name = "Roof" })
				end
			end
			for i = 0, 3 do -- фронтон
				local k = (half - over) * 2 * (1 - (i + 1.15) / 4.4)
				b:box(cx, top + i * rise / 4, cz, if alongX then w else k, rise / 4, if alongX then k else d, o.gableWall or wall, { name = "Building" })
			end
		else
			b:box(cx, top, cz, w + 1.4, 0.9, d + 1.4, o.roof or "roof", { name = "Cornice" })
		end
	end

	-- мебель: каждая доска ломается целиком, см. Breach. Обивка и дерево у каждой комнаты свои
	local BIT = { name = "Furniture" }
	local function pick(x, z, list)
		return list[1 + math.floor(hash(x, z, 29) * #list)]
	end
	local function sofa(b, x, z, ry, mat)
		mat = mat or pick(x, z, { "sofa", "sofa2", "carpet", "tarp" })
		local along = ry % 180 == 0
		b:box(x, 0.14, z, if along then 6 else 2.6, 1.5, if along then 2.6 else 6, mat or "sofa", BIT)
		local s = if ry < 180 then 1 else -1
		b:box(x + (if along then 0 else s * 1.1), 1.6, z + (if along then s * 1.1 else 0), if along then 6 else 0.5, 1.6, if along then 0.5 else 6, mat or "sofa", BIT)
	end
	local function desk(b, x, z, w, d, mat)
		mat = mat or pick(x, z, { "planks", "wood", "log", "logDark" })
		b:box(x, 2.6, z, w, 0.3, d, mat or "planks", BIT)
		b:box(x, 0.14, z, w - 1, 2.5, d - 0.8, mat or "planks", BIT)
	end
	local function cupboard(b, x, z, w, d, h, mat)
		mat = mat or pick(x, z, { "wood", "logDark", "frame", "planks" })
		b:box(x, 0.14, z, w, h or 6.6, d, mat or "wood", BIT)
	end
	local function bed(b, x, z, along)
		b:box(x, 0.14, z, if along then 6.4 else 3.2, 1.6, if along then 3.2 else 6.4, "frame", BIT)
		b:box(x, 1.7, z, if along then 6.2 else 3, 0.4, if along then 3 else 6.2, pick(x, z, { "sofa2", "sofa", "tarp", "frame" }), BIT)
	end
	local function bench(b, x, z, along)
		b:box(x, 1.2, z, if along then 6 else 1.6, 0.4, if along then 1.6 else 6, "planks", BIT)
		b:box(x, 0, z, if along then 4.6 else 1.2, 1.2, if along then 1.2 else 4.6, "concrete", BIT)
	end
	-- разметка и машины; pattern — материалы машин, false — свободное место
	local function parking(b, x, z, axis, pattern, face)
		for i, mat in pattern do
			local a = (i - (#pattern + 1) / 2) * 8.6
			local px, pz = if axis == "x" then x + a else x, if axis == "x" then z else z + a
			b:box(if axis == "x" then px - 4.3 else px, 0.02, if axis == "x" then pz else pz - 4.3, if axis == "x" then 0.4 else 15, 0.06, if axis == "x" then 15 else 0.4, "line", { collide = false, shadow = false })
			if mat then
				b:car(px, pz, (if axis == "x" then 0 else 90) + (face or 0) + (hash(px, pz) - 0.5) * 5, mat)
			end
		end
	end
	local function road(b, x, z, w, d, dash)
		b:box(x, 0, z, w, 0.06, d, "asphalt", { collide = false, shadow = false })
		if dash == "x" then
			for a = x - w / 2 + 4, x + w / 2 - 4, 9 do
				b:box(a, 0.05, z, 4.6, 0.05, 0.5, "line", { collide = false, shadow = false })
			end
		elseif dash == "z" then
			for a = z - d / 2 + 4, z + d / 2 - 4, 9 do
				b:box(x, 0.05, a, 0.5, 0.05, 4.6, "line", { collide = false, shadow = false })
			end
		end
	end
	local function path(b, x, z, w, d, mat)
		b:box(x, 0, z, w, 0.12, d, mat or "tile", { collide = false, shadow = false })
	end
	-- штакетник или профлист с проёмами: { от, до } в координатах
	local function fence(b, x1, z1, x2, z2, h, mat, gaps)
		local alongX, list = z1 == z2, {}
		for _, g in gaps or {} do
			local s = if alongX then x1 else z1
			table.insert(list, { g[1] - s, g[2] - s, 0, h })
		end
		b:wall(x1, z1, x2, z2, h, 0.4, mat, list)
	end
	local function bin(b, x, z)
		b:box(x, 0, z, 4, 4, 3, "green")
		b:box(x, 4, z, 4.2, 0.4, 3.2, "dark")
	end
	local function hoops(b, x, z)
		b:box(x - 3, 0, z, 0.4, 8, 0.4, "red")
		b:box(x + 3, 0, z, 0.4, 8, 0.4, "red")
		b:box(x, 7.8, z, 6.6, 0.4, 0.4, "red")
		b:box(x, 2, z, 2.4, 0.2, 1, "planks", { collide = false })
		b:box(x - 0.9, 2.1, z, 0.08, 5.8, 0.08, "dark", { collide = false })
		b:box(x + 0.9, 2.1, z, 0.08, 5.8, 0.08, "dark", { collide = false })
	end
	local function playground(b, x, z)
		path(b, x, z, 28, 26, "sandbox")
		b:box(x - 6, 0, z - 4, 8, 1, 0.6, "yellow")
		b:box(x - 6, 0, z + 4, 8, 1, 0.6, "red")
		b:box(x - 10, 0, z, 0.6, 1, 8.6, "blue")
		b:box(x - 2, 0, z, 0.6, 1, 8.6, "blue")
		b:box(x + 7, 0, z + 5, 5, 6.4, 5, "planks")
		b:box(x + 7, 6.4, z + 5, 6, 0.5, 6, "red")
		b:box(x + 7, 2.8, z - 0.4, 2.6, 0.3, 8, "steel", { rx = -40 })
		hoops(b, x - 7, z + 10)
	end
	local function garage(b, x, z, face, mat)
		b:box(x, 0, z, 8.6, 7.4, 13, mat)
		b:box(x, 7.4, z, 9, 0.5, 13.6, "seam")
		b:box(x, 0.3, z + face * 6.6, 6.4, 6, 0.2, "grey", { collide = false })
	end
	-- открытый гараж: в нём можно спрятаться
	local function openGarage(b, x, z, face, mat)
		b:box(x - 4.1, 0, z, 0.5, 7.4, 13, mat)
		b:box(x + 4.1, 0, z, 0.5, 7.4, 13, mat)
		b:box(x, 0, z - face * 6.2, 7.8, 7.4, 0.5, mat)
		b:box(x, 7.4, z, 9, 0.5, 13.6, "seam", { name = "Roof" })
		b:lamp(x, 6.9, z, { w = 1.4, d = 0.5, range = 14, power = 0.9 })
	end

	-- Секция пятиэтажки: сквозные подъезды, коридор посередине, по квартире с каждой стороны
	local function block(b, x1, z1, x2, z2, levels, wall, seed)
		local w = x2 - x1
		local mid = (z1 + z2) / 2
		local n = math.max(2, math.round(w / 30))
		local span = w / n
		local north, south, cross, inner = {}, {}, {}, {}
		for i = 0, n - 1 do
			-- подъезды соседних домов не стоят на одной линии: двор нельзя прострелить насквозь
			local c = x1 + (i + 0.5) * span + (if seed % 2 == 0 then -5 else 5)
			table.insert(north, c)
			table.insert(south, c)
			-- лестничная клетка: от входа до входа, с дверями в квартиры
			table.insert(inner, { c - 4, z1, c - 4, z2, { if (i + seed) % 2 == 0 then z1 + (z2 - z1) * 0.27 else z1 + (z2 - z1) * 0.73 } })
			table.insert(inner, { c + 4, z1, c + 4, z2, { if (i + seed) % 2 == 0 then z1 + (z2 - z1) * 0.73 else z1 + (z2 - z1) * 0.27 } })
			table.insert(cross, c)
		end
		for i = 0, n do -- квартира: две комнаты с дверью
			local a = if i == 0 then x1 else cross[i] + 4
			local e = if i == n then x2 else cross[i + 1] - 4
			table.insert(inner, { a, mid, e, mid, { (a + e) / 2 + (if (i + seed) % 2 == 0 then 1 else -1) * math.max(0, (e - a) / 2 - 4) } })
		end
		house(b, x1, z1, x2, z2, { wall = wall, levels = levels, doors = { n = north, s = south }, inner = inner, lampGap = 15 })
		for i = 0, n do
			local a = if i == 0 then x1 else cross[i] + 4
			local e = if i == n then x2 else cross[i + 1] - 4
			local c = (a + e) / 2
			if e - a > 16 then
				sofa(b, c - 1, z1 + 2.4, 180, if i % 2 == 0 then "sofa" else "sofa2")
				desk(b, c + 2, z2 - 3.4, 4.4, 2.6)
				cupboard(b, c + 6, z1 + 1.8, 4, 1.8)
				path(b, c, z1 + 4.6, 7, 4, "carpet")
			else
				bed(b, c, z2 - 3, true)
				cupboard(b, c, z1 + 1.6, 3.4, 1.6)
			end
		end
		for _, c in cross do -- лестничный марш и почтовые ящики
			b:box(c - 2.3, 0, mid, 2.8, 10, 7, "seam")
			for q = 0, 5 do
				b:box(c - 0.85, q * 1.5 + 0.4, mid - 2.8 + q * 1.1, 0.12, 0.5, 1.1, "trim", { collide = false, shadow = false })
			end
			b:box(c - 2.3, 3.6, mid + 3.6, 2.4, 2.6, 0.4, "blue", { collide = false })
			bench(b, c + 5.6, z2 + 3, true)
		end
	end

	-- те же детали нужны картам из lands.luau и films.luau
	Maps.Kit = { theme = theme, blocks = blocks, woods = woods, tree = tree, house = house, sofa = sofa, desk = desk, cupboard = cupboard, bed = bed, bench = bench, parking = parking, road = road, path = path, fence = fence, bin = bin, hoops = hoops, playground = playground, garage = garage, openGarage = openGarage, block = block }

	-- ДВОР -------------------------------------------------------------------------------------
	-- Обычный двор пятиэтажек: дома по периметру, посередине площадка, вдоль домов машины.

	function Maps.Yard()
		local t = theme(nil, { floor = "grass", low = 30, high = 42, seed = 23, facade = blocks })
		local b = Builder.new({ bounds = { -118, -100, 118, 100 }, theme = t })
		b:open(-108, -90, 108, 90)
		b:finish()
		block(b, -56, 40, 56, 58, 4, "panel", 0)
		block(b, -56, -58, 56, -40, 4, "panel2", 1)

		-- западный дом с магазином, восточный — с котельной и почтой
		house(b, -92, -22, -72, 34, { wall = "brick2", levels = 4, floor = "hall", doors = { e = { -12, 24 }, w = { 6 } }, inner = { { -92, 10, -72, 10, { -78 } } } })
		b:box(-71.3, 8.6, -12, 0.4, 1.8, 14, "red", { collide = false, text = { "ПРОДУКТЫ", "Both", { 255, 240, 214 } } })
		for _, z in { -16, -8, 0 } do
			cupboard(b, -84, z, 9, 1.6, 5, "white")
		end
		desk(b, -76, 3, 3, 7, "teal")
		desk(b, -84, 22, 7, 3)
		sofa(b, -88, 30, 0, "sofa2")
		house(b, 72, -34, 92, 22, { wall = "brick2", levels = 4, floor = "hall", doors = { w = { -24, 12 }, e = { -6 } }, inner = { { 72, -10, 92, -10, { 86 } } } })
		b:box(71.3, 8.6, 12, 0.4, 1.8, 10, "blue", { collide = false, text = { "ПОЧТА", "Both", { 255, 255, 255 } } })
		desk(b, 80, 4, 10, 2.4, "wood")
		cupboard(b, 88, 16, 2, 8)
		cupboard(b, 80, -30, 9, 2)
		desk(b, 78, -18, 6, 3)

		-- проезды вокруг площадки
		road(b, 0, 31, 128, 12, "x")
		road(b, 0, -31, 128, 12, "x")
		road(b, -62, 0, 10, 74)
		road(b, 62, 0, 10, 74)
		road(b, 0, 82, 212, 12, "x")
		road(b, 0, -82, 212, 12, "x")
		road(b, -100, 0, 12, 176, "z")
		road(b, 100, 0, 12, 176, "z")
		for _, x in { -64, 64 } do
			road(b, x, 60, 12, 46)
			road(b, x, -60, 12, 46)
		end
		for _, z in { 37, -37, 61, -61 } do
			path(b, 0, z, 114, 3)
		end
		path(b, 0, 0, 4, 50)
		path(b, 0, 0, 108, 4)
		parking(b, -28, 18, "x", { "blue", "white", false, "grey" })
		parking(b, 30, 18, "x", { "red", false, "steel", "teal" }, 180)
		parking(b, 30, -18, "x", { false, "yellow", "white", false })
		parking(b, -30, -18, "x", { "rust", "blue", false, "green" }, 180)
		playground(b, 0, 0)
		b:zone("HoldZone", 0, 0, 26, 24, 0.12, nil, "yellow")
		for i, p in { { -44, 5 }, { -36, -6 }, { 42, -4 }, { 36, 6 }, { -20, 4 }, { 22, -5 }, { -48, -8 }, { 50, 8 }, { -80, 62 }, { 82, 64 }, { 40, 70 }, { -40, -70 } } do
			tree(b, p[1], p[2], 14 + i % 3 * 2, if i % 2 == 0 then "leaf" else "leaf2", if i % 3 == 0 then "birch" else nil)
		end
		bench(b, -16, 7, false)
		bench(b, 17, -8, false)
		for _, p in { { -52, 24 }, { 52, -24 }, { -52, -24 }, { 52, 24 }, { -10.6, 14 }, { 14, -14 }, { -30, 76 }, { 30, -76 }, { 90, 40 }, { -90, -40 } } do
			b:post(p[1], p[2], { dx = if p[1] > 0 then -1.4 else 1.4, range = 38 })
		end

		-- точка А: гаражи и мусорка на северо-западе
		b:zone("SiteA", -80, -54, 22, 20, 0, "A")
		road(b, -80, -54, 30, 32)
		for i, mat in { "rust", "green", "grey" } do
			garage(b, -94 + i * 9.4, -72, 1, mat)
		end
		openGarage(b, -56.4, -72, 1, "rust")
		b:car(-72, -44, 100, "red")
		b:crate(-88, -46, 4.4, { ry = 8 })
		bin(b, -92, -60)
		bin(b, -92, -55)
		b:barrel(-70, -62, "Fuel")
		b:sandbags(-76, -34, 8, 0, 3)

		-- точка Б: котельная с дымовой трубой на северо-востоке
		b:zone("SiteB", 80, -56, 20, 20, 0, "Б")
		road(b, 80, -56, 28, 34)
		house(b, 70, -80, 92, -68, { h = 11, wall = "brick", doors = { s = { 76, 88 } }, floor = "concrete", step = 11 })
		b:box(81, 12, -84, 26, 4.4, 4.4, "brick", { rz = 90, shape = "Cylinder" })
		b:pipe(81, 6, -66.4, 22, 1.2, "x", "Water", "pipeRed")
		b:box(82, 0.14, -76, 5, 5, 5, "blue")
		b:truck(88, -46, 172, "orange")
		b:crate(72, -48, 4.4, { ry = 12 })
		b:barrel(92, -62, "Oil")
		b:sandbags(66, -56, 7, 90, 3)

		-- южные дворы и базы
		for i, mat in { "green", "rust", "teal" } do
			garage(b, 66 + i * 9.4, 72, -1, mat)
		end
		openGarage(b, 103, 72, -1, "green")
		b:car(-74, 50, 14, "white")
		b:crate(-84, 46, 4.4)
		bin(b, 72, 40)
		bin(b, 77, 40)
		b:truck(-88, 74, 90, "steel")
		for i = 0, 5 do -- ряды гаражей прикрывают базы от двора
			garage(b, -38 + i * 9, 68.6, 1, if i % 3 == 0 then "rust" elseif i % 3 == 1 then "green" else "grey")
			garage(b, 38 - i * 9, -68.6, -1, if i % 3 == 0 then "grey" elseif i % 3 == 1 then "rust" else "green")
		end
		for _, s in { -1, 1 } do -- трансформаторные будки
			b:box(s * -24, 0, s * -67, 8, 7, 7, "brick")
			b:box(s * -24, 7, s * -67, 9, 0.6, 8, "seam")
		end
		b:spawns("SpawnT", -12, 82, 0, 5, 2, 5)
		b:spawns("SpawnG", 12, -82, 180, 5, 2, 5)
		return b
	end

	-- ЗАПРАВКА У ТРАССЫ ---------------------------------------------------------------------------

	function Maps.Roadside()
		local t = theme({ fence = { { 118, 122, 124 }, "CorrodedMetal" } }, { floor = "grass", walls = { "forest", "hedge" }, cap = false, low = 14, high = 24, seed = 31, facade = woods })
		local b = Builder.new({ bounds = { -122, -94, 122, 94 }, theme = t })
		b:open(-112, -84, 112, 84)
		b:finish()

		-- трасса
		road(b, 0, 0, 224, 24)
		for _, z in { -11, 11 } do
			b:box(0, 0.05, z, 224, 0.05, 0.5, "line", { collide = false, shadow = false })
		end
		for x = -108, 108, 9 do
			b:box(x, 0.05, 0, 4.6, 0.05, 0.5, "yellow", { collide = false, shadow = false })
		end
		for _, s in { -1, 1 } do -- отбойники с разрывами
			for _, p in { { -90, 34 }, { -30, 30 }, { 34, 30 }, { 91, 32 } } do
				b:box(p[1] + s * 4, 1.6, s * 14.4, p[2], 1.2, 0.4, "steel")
				for a = -p[2] / 2 + 2, p[2] / 2 - 2, 8 do
					b:box(p[1] + s * 4 + a, 0, s * 14.8, 0.5, 2.6, 0.5, "dark")
				end
			end
		end
		b:truck(-70, 5, 90, "blue", "cloth")
		b:truck(66, -5, 270, "red", "tarp")
		b:car(-28, -5, 262, "white", { lit = true })
		b:car(30, 5, 96, "grey")
		b:car(6, 2, 40, "rust")
		b:zone("HoldZone", 0, 0, 26, 22, 0.1, nil, "yellow")
		b:sandbags(-10, 9, 7, 10, 3)
		b:sandbags(11, -9, 7, 10, 3)

		-- точка А: заправка под навесом
		road(b, 48, -40, 76, 50)
		b:box(48, 13, -34, 42, 1.6, 24, "white", { name = "Roof" })
		b:box(48, 13.1, -34, 42.6, 1, 24.6, "red", { collide = false })
		for _, x in { 34, 62 } do
			for _, z in { -34 } do
				b:box(x, 0, z, 1.6, 13, 1.6, "white")
				b:box(x, 0, z, 9, 0.6, 3, "curb")
				for _, d in { -3, 3 } do
					b:box(x + d, 0.6, z, 2, 5.6, 1.6, "red", { liquid = "Fuel" })
					b:box(x + d, 4.2, z, 1.6, 1.2, 1.8, "win", { collide = false })
				end
			end
			for _, z in { -41, -27 } do
				b:lamp(x, 12.6, z, { w = 4, d = 1.4, range = 32, power = 1.8, color = { 226, 238, 255 }, mat = "glowCold" })
			end
		end
		b:zone("SiteA", 48, -34, 22, 20, 0.1, "A")
		b:car(48, -40, 92, "teal")
		b:crate(56, -26, 4.2, { ry = 9 })
		house(b, 32, -74, 68, -56, { h = 11, wall = "white", floor = "hall", doors = { s = { 42, 60 }, n = { 36 }, e = { -66 } }, inner = { { 32, -67, 68, -67, { 36, 64 } } }, roof = "red", step = 8 })
		b:box(50, 8.4, -55.2, 14, 2, 0.3, "red", { collide = false, text = { "АЗС 24", "Both", { 255, 255, 255 } } })
		for _, x in { 40, 47, 54 } do
			cupboard(b, x, -61, 5, 1.6, 4.4, "white")
		end
		desk(b, 62, -63, 2.4, 5, "red")
		b:barrel(46, -71, "Oil")
		cupboard(b, 56, -72, 8, 2)
		b:box(22, 0, -18, 1.2, 22, 1.2, "steel") -- стела с ценами
		b:box(22, 12, -18, 7, 9, 0.8, "red", { text = { "92 95\nДТ", "Both", { 255, 255, 255 } } })

		-- точка Б: шиномонтаж и стоянка фур
		road(b, -50, -44, 84, 56)
		b:zone("SiteB", -52, -38, 22, 20, 0.1, "Б")
		house(b, -72, -74, -32, -56, { h = 12, wall = "plasterB", floor = "concrete", doorWide = 9, doors = { s = { -62, -44 }, w = { -65 } }, inner = { { -52, -74, -52, -56, { -69 } } }, roof = "blue", step = 30 })
		b:box(-52, 9, -55.2, 18, 2, 0.3, "blue", { collide = false, text = { "ШИНОМОНТАЖ", "Both", { 255, 255, 255 } } })
		b:car(-44, -66, 4, "steel")
		for i = 0, 3 do
			b:box(-69 + i * 2.6, 0.14, -72, 2.4, 2.4 + i % 2 * 1.4, 2.4, "rubber")
		end
		b:truck(-34, -38, 176, "orange", "cloth")
		b:truck(-72, -36, 4, "green", "cloth")
		b:crate(-60, -28, 4.4, { ry = 9 })
		b:crate(-44, -48, 4.2)
		b:barrel(-62, -46, "Oil")
		b:sandbags(-52, -24, 8, 0, 3)

		-- мотель буквой Г и кафе на южной стороне
		road(b, 0, 40, 190, 40)
		house(b, -86, 62, -18, 78, { wall = "plaster", gable = 6, roof = "roofRed", doors = { n = { -78, -61, -44, -27 }, s = { -52 } }, inner = { { -69.5, 62, -69.5, 78, { 74 } }, { -52, 62, -52, 78, { 67 } }, { -35, 62, -35, 78, { 74 } } }, lampGap = 17 })
		b:box(-52, 8.9, 61, 14, 1.8, 0.3, "teal", { collide = false, text = { "МОТЕЛЬ УЮТ", "Both", { 255, 238, 200 } } })
		for i = 0, 3 do
			bed(b, -81 + i * 17, 75, false)
			cupboard(b, -73.5 + i * 17, 76.4, 3.4, 1.6)
			desk(b, -74 + i * 17, 66, 3.4, 2.4)
		end
		house(b, 34, 44, 74, 68, { wall = "log", gable = 7, roof = "roofGreen", doors = { n = { 44, 64 }, s = { 54 }, w = { 56 } }, inner = { { 34, 60, 74, 60, { 40, 68 } } }, floor = "lino", step = 8 })
		b:box(54, 8.9, 43, 12, 1.8, 0.3, "orange", { collide = false, text = { "КАФЕ", "Both", { 255, 246, 226 } } })
		for _, p in { { 41, 52 }, { 50, 50 }, { 58, 54 }, { 67, 51 } } do
			desk(b, p[1], p[2], 3.6, 3.6)
		end
		desk(b, 54, 58, 14, 1.8, "wood")
		cupboard(b, 46, 66.6, 8, 1.8)
		parking(b, -52, 48, "x", { "blue", false, "white", "red", false, "grey" })
		parking(b, 10, 46, "x", { "yellow", false, "steel" })
		b:truck(94, 40, 182, "steel", "cloth")
		b:crate(24, 60, 4.4, { ry = 10 })
		b:crate(-2, 30, 4.4)
		b:sandbags(30, 30, 7, 0, 3)
		b:crate(84, 24, 4.4, { ry = 6 })
		bin(b, 80, 70)
		bin(b, -92, 60)
		house(b, 86, -72, 102, -58, { wall = "brick", doors = { w = { -65 }, s = { 94 } }, floor = "concrete", roof = "roofRed", step = 9 })
		house(b, -108, -62, -92, -46, { wall = "brick2", doors = { e = { -54 }, s = { -100 } }, floor = "concrete", roof = "roofGreen", step = 9 })
		for i, p in { { -100, 30 }, { -14, 70 }, { 6, 74 }, { 100, 66 }, { 104, 26 }, { -100, -28 }, { 2, -60 }, { -8, -36 }, { 12, -44 }, { 100, -30 }, { 86, -44 }, { -92, -74 }, { 20, 78 }, { 2, -78 } } do
			tree(b, p[1], p[2], 15 + i % 3 * 2, if i % 3 == 0 then "leaf" else "leaf2", if i % 2 == 0 then "birch" else nil)
		end
		b:crate(0, -30, 4.6, { ry = 14 })
		b:crate(84, -26, 4.4)
		b:crate(-88, -34, 4.4)
		b:crate(-20, -58, 4.4, { ry = 5 })
		for _, p in { { -80, 20 }, { -20, 20 }, { 20, 24 }, { 80, 18 }, { -84, -20 }, { 0, -18 }, { 90, -18 }, { -16, -70 }, { 16, 64 }, { 76, -76 } } do
			b:post(p[1], p[2], { h = 18, range = 40, power = 1.8 })
		end
		b:box(-98, 0, 58, 22, 9, 1, "fence")
		b:box(-87.4, 0, 59, 1, 9, 12, "fence")
		b:box(80, 0, -46, 20, 9, 1, "fence")
		b:spawns("SpawnT", -100, 73, 0, 3, 4, 4.6)
		b:spawns("SpawnG", 76, -80, 180, 6, 2, 4.2)
		return b
	end

	-- МИКРОРАЙОН (15 на 15) ---------------------------------------------------------------------------

	function Maps.District()
		local t = theme(nil, { floor = "grass", low = 34, high = 60, seed = 41, chunk = 20, facade = blocks })
		local b = Builder.new({ bounds = { -170, -130, 170, 130 }, theme = t })
		b:open(-160, -120, 160, 120)
		b:finish()

		-- сетка улиц
		for _, z in { -72, 0, 72 } do
			road(b, 0, z, 320, 14, "x")
		end
		for _, x in { -148, -60, 60, 148 } do
			road(b, x, 0, 14, 236, "z")
		end
		-- шесть пятиэтажек и одна девятиэтажка
		block(b, -130, -58, -74, -40, 4, "panel", 0)
		block(b, -130, 40, -74, 58, 4, "panel2", 1)
		block(b, 74, -58, 130, -40, 4, "panel3", 1)
		block(b, 74, 40, 130, 58, 8, "panel", 0)
		block(b, -46, -104, 46, -86, 4, "panel2", 0)
		block(b, -46, 86, 46, 104, 4, "panel3", 1)
		-- между домами дворы: у каждого парковка и зелень
		for _, s in { { -102, -20 }, { 102, 20 } } do
			playground(b, s[1], s[2])
			hoops(b, s[1] + 22, s[2] - 6)
		end
		parking(b, -102, 24, "x", { "blue", false, "white", "red", false, "grey" })
		parking(b, 102, -24, "x", { "steel", "teal", false, false, "yellow", "white" }, 180)
		parking(b, -102, -86, "x", { false, "green", "rust", false, "white" })
		parking(b, 102, 86, "x", { "red", false, "blue", "grey", false }, 180)

		-- центр: площадь с торговым павильоном и хоккейной коробкой
		path(b, 0, 0, 104, 112)
		b:zone("HoldZone", 0, 0, 30, 28, 0.12, nil, "yellow")
		for _, s in { -1, 1 } do
			fence(b, -17, s * 13, 17, s * 13, 3.6, "planks", { { -4, 4 } })
			fence(b, s * 17, -13, s * 17, 13, 3.6, "planks", { { -3, 3 } })
			b:box(s * 14, 0, 0, 0.4, 5, 7, "red", { collide = false })
		end
		house(b, -44, -58, 44, -36, { h = 13, wall = "brick2", floor = "hall", doors = { s = { -30, 0, 30 }, n = { -16, 16 }, w = { -47 }, e = { -47 } }, doorWide = 6, step = 10, roof = "roof", inner = { { -14, -58, -14, -36, { -41 } }, { 14, -58, 14, -36, { -53 } } }, lampColor = { 226, 238, 255 } })
		b:box(0, 11, -35.2, 30, 2.6, 0.4, "red", { collide = false, text = { "УНИВЕРСАМ", "Both", { 255, 246, 226 } } })
		for _, x in { -36, -28, -20, 20, 28, 36 } do
			cupboard(b, x, -47, 1.8, 10, 5, "white")
		end
		for _, x in { -8, 0, 8 } do
			desk(b, x, -44, 2.4, 6, "teal")
		end
		house(b, -44, 36, 44, 58, { h = 12, wall = "plasterG", floor = "hall", doors = { n = { -28, 28 }, s = { 0, 34 }, w = { 47 }, e = { 47 } }, step = 9, levels = 1, inner = { { -44, 47, 44, 47, { -36, -8, 20 } }, { -22, 36, -22, 47 }, { 0, 47, 0, 58, { 52 } }, { 22, 36, 22, 47, { 42 } } } })
		b:box(0, 10, 35.2, 26, 2, 0.4, "teal", { collide = false, text = { "ПОЛИКЛИНИКА", "Both", { 255, 255, 255 } } })
		for _, x in { -36, -12, 10, 32 } do
			desk(b, x, 40, 5, 2.4, "white")
			bed(b, x + 4, 55, true)
		end

		-- точка А: гаражный кооператив, точка Б: тепловой пункт и рынок
		b:zone("SiteA", -106, -96, 24, 22, 0, "A")
		road(b, -106, -98, 80, 36)
		for i = 0, 6 do
			(if i % 3 == 1 then openGarage else garage)(b, -138 + i * 9.4, -113, 1, if i % 2 == 0 then "rust" else "green")
		end
		b:crate(-94, -104, 4.6, { ry = 9 })
		b:car(-120, -100, 60, "grey")
		b:barrel(-90, -92, "Fuel")
		b:zone("SiteB", 106, -96, 24, 22, 0, "Б")
		road(b, 106, -98, 80, 36)
		house(b, 84, -118, 112, -108, { h = 11, wall = "brick", floor = "concrete", doors = { s = { 90, 106 } }, step = 12 })
		b:pipe(120, 5, -112, 16, 1.4, "x", "Water", "pipeRed")
		for i, m in { "red", "blue", "yellow", "teal" } do -- рыночные прилавки
			local x = 86 + i * 9
			b:box(x, 7.4, -84, 8, 0.3, 6, m, { rx = 8, collide = false })
			b:box(x - 3.6, 0, -84, 0.3, 7.4, 0.3, "steel")
			b:box(x + 3.6, 0, -84, 0.3, 7.4, 0.3, "steel")
			b:box(x, 0, -83, 6.4, 2.8, 2.6, "planks")
		end
		b:crate(118, -96, 4.6, { ry = 5 })
		b:truck(132, -96, 176, "orange", "cloth")

		-- укрытия на улицах
		b:truck(-24, -72, 90, "blue", "cloth")
		b:truck(24, 72, 270, "steel", "cloth")
		for i, p in { { -90, 0, 92, "white" }, { 92, 0, 88, "rust" }, { -60, 30, 4, "teal" }, { 60, -30, 176, "grey" }, { 0, -66, 84, "yellow" }, { -10, 78, 96, "red" }, { -148, -30, 2, "blue" }, { 148, 34, 182, "green" }, { 60, 60, 12, "white" }, { -60, -56, 170, "steel" }, { -100, 74, 93, "grey" }, { 100, -70, 88, "blue" }, { -130, -4, 90, "red" }, { 130, 4, 91, "steel" } } do
			b:car(p[1], p[2], p[3], p[4], { lit = i % 6 == 0 })
		end
		for i, p in { { -30, -20 }, { 30, 20 }, { -34, 22 }, { 34, -22 }, { -124, -10 }, { 124, 30 }, { -80, 8 }, { 80, -10 }, { -120, 100 }, { -96, 108 }, { 94, 108 }, { 124, 102 }, { -60, 100 }, { 62, -100 }, { -136, 30 }, { 138, -20 }, { -6, 110 }, { 30, -80 }, { -70, 28 }, { 70, -28 } } do
			tree(b, p[1], p[2], 15 + i % 4 * 2, if i % 2 == 0 then "leaf" else "leaf2", if i % 3 == 0 then "birch" else nil)
		end
		for _, p in { { -66, -12, 90 }, { 66, 12, 90 }, { -28, 8, 0 }, { 28, -8, 0 }, { -66, 66, 0 }, { 66, -64, 0 }, { -140, 62, 90 }, { 140, -62, 90 }, { 52, 80, 90 }, { -52, -80, 90 } } do
			b:sandbags(p[1], p[2], 8, p[3], 3)
		end
		for _, x in { -110, -40, 40, 110 } do
			for _, z in { -63, 9, 63 } do
				b:post(x, z, { h = 18, range = 42, power = 1.8 })
			end
		end
		for _, p in { { -86, 30 }, { 86, -32 }, { -50, 74 }, { 50, -74 } } do
			bin(b, p[1], p[2])
		end
		-- остановки
		for _, s in { -1, 1 } do
			b:box(s * 80, 7.4, s * 11, 12, 0.4, 5, "teal")
			b:box(s * 80, 0, s * 13, 12, 7.4, 0.3, "glass")
			bench(b, s * 80, s * 11.6, true)
		end
		b:spawns("SpawnT", 0, 113, 0, 8, 2, 5)
		b:spawns("SpawnG", 0, -114, 180, 8, 2, 4.6)
		return b
	end

	-- ВОЕННЫЙ АЭРОДРОМ (15 на 15) ---------------------------------------------------------------------------

	function Maps.Airfield()
		local t = theme({ fence = { { 128, 130, 126 }, "Concrete" }, slab = { { 138, 138, 132 }, "Concrete" }, skin = { { 158, 166, 168 }, "Metal" }, skinG = { { 98, 110, 88 }, "Metal" }, hangar = { { 118, 126, 122 }, "CorrodedMetal" } }, { floor = "grass", walls = { "forest", "hedge" }, cap = false, low = 14, high = 22, seed = 51, chunk = 20, facade = woods })
		local b = Builder.new({ bounds = { -178, -128, 178, 128 }, theme = t })
		b:open(-168, -118, 168, 118)
		b:finish()

		-- взлётная полоса, рулёжка и стоянка
		b:box(0, 0, 0, 336, 0.08, 34, "slab", { collide = false, shadow = false })
		b:box(0, 0, 52, 300, 0.07, 20, "slab", { collide = false, shadow = false })
		b:box(0, 0, -62, 260, 0.07, 56, "slab", { collide = false, shadow = false })
		for _, x in { -110, 110 } do
			b:box(x, 0, 0, 18, 0.06, 120, "slab", { collide = false, shadow = false })
		end
		for x = -156, 156, 16 do
			b:box(x, 0.08, 0, 9, 0.05, 1, "line", { collide = false, shadow = false })
			for _, s in { -1, 1 } do
				b:box(x, 0, s * 17.6, 0.6, 0.9, 0.6, if s > 0 then "glow" else "glowCold", { collide = false, shadow = false, light = { 14, 1, if s > 0 then { 255, 220, 150 } else { 170, 210, 255 } } })
			end
		end

		-- самолёт: можно пройти под крылом и сквозь грузовой отсек
		local function plane(x, z, dir, skin, open)
			local s = dir
			if open then
				b:box(x, 2, z, 40, 0.8, 9, "dark")
				b:box(x - s * 2, 2.8, z - 4.3, 34, 7.4, 0.5, skin)
				b:box(x - s * 2, 2.8, z + 4.3, 34, 7.4, 0.5, skin)
				b:box(x - s * 1, 10.2, z, 38, 1, 9.4, skin, { name = "Roof" })
				b:box(x + s * 19, 2.8, z, 8, 7.4, 8.4, skin)
				b:stairs(x - s * 23.4, z, if s > 0 then "+x" else "-x", 7, 2.8, 0, "plate")
				b:lamp(x, 9.7, z, { range = 24, power = 1.1, color = { 255, 120, 90 }, mat = "glowRed" })
				b:crate(x + s * 6, z + 1.8, 3.4, { y = 2.8 })
				b:crate(x - s * 8, z - 2, 3, { y = 2.8 })
			else
				b:box(x, 2.4, z, 44, 8.6, 8.6, skin, { shape = "Cylinder" })
			end
			b:box(x + s * 24, 3.4, z, 7, 6.4, 6.4, skin, { shape = "Cylinder" })
			b:box(x + s * 25, 6.6, z, 3.6, 2, 5, "glassDark", { collide = false })
			b:box(x + s * 2, 10.6, z, 9, 0.9, 62, skin)
			for _, e in { -19, -10, 10, 19 } do
				b:box(x + s * 5, 8.2, z + e, 9, 3, 3, "dark", { shape = "Cylinder", collide = false })
				b:box(x + s * 9.6, 4.7, z + e, 0.2, 10, 0.7, "dark", { rx = e * 9, collide = false })
			end
			b:box(x - s * 21, 9.6, z, 6, 12, 0.9, skin, { rz = s * 12 })
			b:box(x - s * 23, 19, z, 5, 0.6, 22, skin)
			for _, w in { { 17, 0 }, { -2, -3.4 }, { -2, 3.4 } } do
				b:box(x + s * w[1], 0, z + w[2], 1, 2.6, 2.6, "rubber", { ry = 90, shape = "Cylinder" })
			end
			b:box(x + s * 8, 8, z - 4.5, 2.6, 2.6, 0.3, "red", { collide = false, rz = 45 })
		end
		plane(-52, -62, 1, "skin", true)
		plane(40, -64, -1, "skinG", false)
		plane(24, 8, 1, "skin", true)
		plane(-76, 6, -1, "skinG", false)

		-- ангары: точки А и Б внутри
		local function hangar(x1, x2, z1, z2, name, label, face)
			local cx, cz = (x1 + x2) / 2, (z1 + z2) / 2
			b:box(cx, 0, cz, x2 - x1, 0.1, z2 - z1, "slab", { collide = false, shadow = false })
			b:wall(x1, z1, x1, z2, 18, 1, "hangar", { { 14, 19, 0, 8 } })
			b:wall(x2, z1, x2, z2, 18, 1, "hangar", { { z2 - z1 - 19, z2 - z1 - 14, 0, 8 } })
			local back, front = if face > 0 then z1 else z2, if face > 0 then z2 else z1
			b:wall(x1, back, x2, back, 18, 1, "hangar", { { 8, 13, 0, 8 } })
			b:wall(x1, front, x2, front, 18, 1, "hangar", { { 7, x2 - x1 - 7, 0, 14 } })
			for i = 0, 4 do -- арка из пяти граней
				local a = (i - 2) * 0.5
				b:box(cx + (i - 2) * (x2 - x1) / 5, 18 + math.cos(a) * 5 - 2.6, cz, (x2 - x1) / 5 + 1, 1, z2 - z1 + 2, "hangar", { rz = -math.deg(a) * 0.55, name = "Roof" })
			end
			b:zone(name, cx, cz, 24, 22, 0.1, label)
			for _, d in { -12, 12 } do
				b:lamp(cx + d, 17, cz, { w = 5, d = 1.4, range = 40, power = 1.8, color = { 226, 238, 255 }, mat = "glowCold" })
			end
			b:crate(x1 + 6, cz + 9, 4.6, { ry = 8 })
			b:crate(x1 + 6.4, cz + 9, 3.2, { y = 4.6, ry = 20 })
			b:crate(x2 - 7, cz - 9, 4.6)
			b:barrel(x2 - 5, cz + 10, "Fuel")
			b:barrel(x2 - 5, cz + 6.6, "Oil")
			b:box(x1 + 4, 0.1, cz - 8, 3, 4, 10, "teal")
			b:sandbags(cx, cz + face * 15, 8, 0, 3)
		end
		hangar(-138, -92, -108, -68, "SiteA", "A", 1)
		hangar(92, 138, -108, -68, "SiteB", "Б", 1)
		b:zone("HoldZone", 0, -30, 30, 24, 0.1, nil, "yellow")

		-- командный пункт с вышкой
		house(b, -26, -108, 26, -92, { h = 11, wall = "brick2", floor = "hall", doors = { s = { -14, 14 }, n = { 0 }, w = { -100 }, e = { -100 } }, inner = { { -26, -100, 26, -100, { -20, 20 } }, { 0, -108, 0, -100 }, { 0, -100, 0, -92, { -96 } } }, step = 9 })
		b:box(0, 11, -100, 12, 16, 12, "brick2")
		b:box(0, 27, -100, 17, 6, 17, "glassDark")
		b:box(0, 33, -100, 19, 1, 19, "roof")
		b:box(0, 34, -100, 0.6, 12, 0.6, "red")
		desk(b, -12, -96, 8, 3)
		desk(b, 12, -104, 8, 3)
		-- казармы и столовая на юге
		house(b, -104, 72, -44, 90, { wall = "plasterG", floor = "lino", gable = 5, roof = "roofRed", doors = { n = { -92, -56 }, s = { -74 }, w = { 81 }, e = { 81 } }, inner = { { -74, 72, -74, 90, { 77 } } } })
		for i = 0, 7 do
			bed(b, -100 + i * 7.2, if i % 2 == 0 then 86 else 76.6, false)
		end
		house(b, 44, 72, 104, 90, { wall = "plaster", floor = "hall", gable = 5, roof = "roofGreen", doors = { n = { 56, 92 }, s = { 74 }, w = { 81 }, e = { 81 } }, inner = { { 74, 72, 74, 90, { 85 } } } })
		for i = 0, 3 do
			desk(b, 52 + i * 14, 80, 8, 3)
		end
		-- палатки, топливо, техника
		for i, x in { -20, 0, 20 } do
			b:box(x, 0, 74, 11, 5, 0.4, "cloth")
			b:box(x, 0, 84, 11, 5, 0.4, "cloth")
			b:box(x, 6, 76.6, 12, 0.3, 6.6, "cloth", { rx = -26, name = "Roof" })
			b:box(x, 6, 81.4, 12, 0.3, 6.6, "cloth", { rx = 26, name = "Roof" })
			b:crate(x + 2, 79, 3, { ry = i * 9 })
		end
		for _, x in { -30, -44 } do
			b:box(x, 0, 28, 13, 9, 9, "white", { rz = 90, shape = "Cylinder", liquid = "Fuel" })
		end
		b:truck(66, 30, 60, "green", "cloth")
		b:truck(-140, 30, 176, "green", "cloth")
		b:truck(140, -30, 4, "green", "cloth")
		b:truck(-14, -34, 82, "orange", "cloth")
		b:truck(96, 50, 92, "green", "cloth")
		b:car(-20, 52, 95, "green")
		b:car(20, 50, 80, "steel")
		b:car(74, -30, 30, "green")
		for _, p in { { -140, 0 }, { 140, 4 }, { -100, 40 }, { 104, 20 }, { 0, 34 }, { -30, -20 }, { 60, -26 }, { 84, -8 }, { -8, -76 }, { 72, -88 }, { -72, -88 }, { 124, 66 }, { -124, 64 } } do
			local r = hash(p[1], p[2], 2)
			if r < 0.5 then
				b:crate(p[1], p[2], 4.6, { ry = r * 40 })
				b:crate(p[1] + 4.8, p[2] + 0.6, 4, { ry = -r * 30 })
			else
				b:sandbags(p[1], p[2], 10, r * 180, 3)
			end
		end
		for _, z in { -24, 24 } do -- капониры из блоков
			for _, x in { -126, -4, 128 } do
				b:box(x, 0, z, 14, 4.4, 3, "concrete")
				b:box(x - 5.6, 0, z + 3, 2.8, 4.4, 4, "concrete")
			end
		end
		fence(b, -150, 98, 150, 98, 7, "fence", { { -120, -104 }, { -48, -34 }, { 34, 48 }, { 104, 120 } })
		for _, p in { { -84, -40 }, { 84, -40 }, { 0, -84 }, { -60, 40 }, { 60, 40 }, { 0, 60 }, { -130, 80 }, { 130, 80 }, { -40, 104 }, { 40, 104 } } do
			b:post(p[1], p[2], { h = 22, range = 46, power = 1.9 })
		end
		for i, p in { { -150, 90 }, { 150, 88 }, { -120, 108 }, { 120, 108 }, { -152, -80 }, { 152, -84 }, { -60, -110 }, { 60, -110 }, { -156, 50 }, { 156, 40 } } do
			tree(b, p[1], p[2], 17 + i % 3 * 2, "leaf2", if i % 2 == 0 then "birch" else nil)
		end
		b:spawns("SpawnT", 0, 108, 0, 8, 2, 5)
		b:spawns("SpawnG", -48, -113, 180, 8, 2, 4)
		return b
	end

	-- СЕЛО (15 на 15) ---------------------------------------------------------------------------------------

	function Maps.Village()
		local t = theme({ fence = { { 104, 86, 62 }, "WoodPlanks" }, field = { { 186, 158, 84 }, "Grass" } }, { floor = "grass", walls = { "forest", "hedge" }, cap = false, low = 16, high = 28, seed = 61, chunk = 20, facade = woods })
		local b = Builder.new({ bounds = { -172, -130, 172, 130 }, theme = t })
		b:open(-162, -120, 162, 120)
		b:finish()

		-- главная улица, поперечные дороги и мост через ручей
		local function lane(x, z, w, d)
			b:box(x, 0, z, w, 0.07, d, "dirt", { collide = false, shadow = false })
		end
		b:box(0, 0, 0, 324, 0.05, 16, "water", { collide = false, liquid = "Water" })
		for _, s in { -1, 1 } do
			b:box(0, 0, s * 9, 324, 0.5, 2, "gravel", { collide = false })
		end
		for _, x in { -104, 0, 104 } do
			lane(x, 0, 14, 236)
			b:box(x, 0, 0, 14, 0.5, 20, "planks", { collide = false })
			for _, s in { -1, 1 } do
				b:box(x + s * 7, 0, 0, 0.6, 3.2, 20, "log")
			end
		end
		for _, z in { -58, 58 } do
			lane(0, z, 316, 12)
		end

		-- изба: сени, две комнаты, печь
		local walls = { "log", "logBlue", "logGreen", "logDark", "brick" }
		local function hut(x, z, face, k)
			local x1, z1, x2, z2 = x - 13, z - 9, x + 13, z + 9
			local side = if face > 0 then "s" else "n"
			local doors = { [side] = { x - 7 }, [if face > 0 then "n" else "s"] = { x + 8 } }
			house(b, x1, z1, x2, z2, { h = 9, wall = walls[k % #walls + 1], gable = 6 + k % 3, roof = if k % 2 == 0 then "roofRed" else "roofGreen", trim = "log", doors = doors, inner = { { x, z1, x, z2, { z + face * 5 } } }, step = 8 })
			b:box(x + 4, 0.14, z - face * 1, 4, 5, 4, "white") -- печь
			b:box(x + 4, 5.1, z - face * 1, 1.6, 13, 1.6, "brick")
			desk(b, x - 8, z - face * 5, 4, 3)
			bed(b, x + 10, z + face * 5, false)
			path(b, x - 7, z + face * 2, 4, 6, "carpet")
			-- двор: забор, калитка, поленница, сарай
			local fz = z + face * 17
			fence(b, x - 20, fz, x + 20, fz, 4.2, "fence", { { x - 10, x - 4 }, { x + 12, x + 16 } })
			b:box(x + 16.6, 0, z - face * 4, 3, 4.6, 8, "log")
			b:box(x - 17, 0, z - face * 9, 6, 6.6, 7, "logDark")
			b:box(x - 17, 6.6, z - face * 9, 7.4, 0.4, 8.4, "roofRed", { rx = 7 })
		end
		local k = 0
		for _, x in { -134, -74, -32, 32, 74, 134 } do
			for _, z in { -84, -32, 32, 84 } do
				if not (math.abs(x) == 134 and math.abs(z) == 84) and not (math.abs(x) == 32 and math.abs(z) == 32) and not (math.abs(x) == 134 and z == -32) then
					k += 1
					hut(x, z, if math.abs(z) == 84 then -math.sign(z) else math.sign(z), k)
				end
			end
		end

		-- центр: клуб и магазин у моста
		path(b, 0, 34, 84, 34)
		path(b, 0, -34, 84, 34)
		house(b, -46, 22, -14, 44, { h = 11, wall = "plaster", floor = "lino", gable = 7, roof = "roofGreen", doors = { e = { 33 }, n = { -30 }, s = { -30 } }, step = 9 })
		b:box(-13.2, 9, 33, 0.3, 2, 12, "red", { collide = false, text = { "КЛУБ", "Both", { 255, 240, 210 } } })
		for _, z in { 28, 33, 38 } do
			bench(b, -36, z, true)
		end
		house(b, 16, -44, 46, -24, { h = 10, wall = "brick2", floor = "hall", doors = { w = { -34 }, s = { 32 }, n = { 32 } }, step = 9 })
		b:box(15.2, 8.6, -34, 0.3, 1.8, 11, "blue", { collide = false, text = { "МАГАЗИН", "Both", { 255, 255, 255 } } })
		for _, x in { 24, 31, 38 } do
			cupboard(b, x, -36, 1.8, 9, 5, "white")
		end
		b:zone("HoldZone", 0, 0, 26, 28, 0.5, nil, "yellow")
		b:car(6, -40, 20, "rust")
		b:car(-6, 40, 200, "white")
		b:sandbags(-14, -14, 8, 20, 3)
		b:sandbags(14, 14, 8, 20, 3)

		-- точка А: ферма, точка Б: зерновой ток с элеватором
		lane(-134, -92, 46, 44)
		house(b, -158, -114, -112, -96, { h = 12, wall = "brick2", floor = "dirt", doorWide = 7, doors = { s = { -146, -124 }, e = { -105 }, w = { -105 } }, gable = 7, roof = "roofRed", step = 12, inner = {} })
		for _, x in { -150, -140, -130, -120 } do
			b:box(x, 0.14, -111, 7, 3, 4, "hay")
		end
		b:zone("SiteA", -134, -80, 24, 22, 0.1, "A")
		b:truck(-118, -82, 170, "blue", "hay")
		b:box(-148, 0, -78, 6, 5, 6, "hay", { ry = 12 })
		b:box(-147, 5, -78, 5, 4, 5, "hay", { ry = 30 })
		b:crate(-126, -92, 4.4)
		lane(134, -92, 46, 44)
		for i = 0, 2 do
			b:box(118 + i * 14, 0, -110, 26, 12, 12, "steel", { rz = 90, shape = "Cylinder" })
			b:box(118 + i * 14, 26, -110, 3, 9, 9, "roof", { rz = 90, shape = "Cylinder" })
		end
		b:box(150, 0, -96, 8, 34, 8, "grey")
		b:pipe(132, 30, -104, 36, 2, "x", nil, "grey")
		b:zone("SiteB", 134, -80, 24, 22, 0.1, "Б")
		b:truck(150, -72, 6, "green", "hay")
		b:crate(122, -90, 4.6, { ry = 10 })
		b:sandbags(134, -64, 9, 0, 3)
		b:sandbags(-134, -64, 9, 0, 3)
		b:barrel(118, -76, "Fuel")
		house(b, 118, -44, 150, -22, { h = 11, wall = "logDark", floor = "dirt", doorWide = 7, doors = { n = { 128, 142 }, s = { 134 } }, gable = 7, roof = "roofGreen", step = 11 })
		house(b, -150, -44, -118, -22, { h = 11, wall = "log", floor = "dirt", doorWide = 7, doors = { n = { -142, -128 }, s = { -134 } }, gable = 7, roof = "roofRed", step = 11 })
		b:car(134, -34, 95, "red")
		b:box(-138, 0.14, -34, 7, 5, 5, "hay")

		-- поле со стогами и трактор
		for _, s in { -1, 1 } do
			b:box(s * 134, 0, 92, 48, 0.1, 40, "field", { collide = false, shadow = false })
			for i = 0, 3 do
				b:box(s * (120 + i % 2 * 24), 0, 82 + i // 2 * 20 + i, 6, 5.6, 5.6, "hay", { shape = "Cylinder", ry = 20 * i })
			end
		end
		b:truck(134, 66, 84, "orange", "hay")
		b:car(-126, 60, 96, "blue")
		for _, p in { { -104, 24 }, { 104, -24 }, { 0, -70 }, { 0, 72 }, { -52, 58 }, { 52, -58 }, { 104, 40 }, { -104, -44 }, { -60, -58 }, { 58, 58 } } do
			local r = hash(p[1], p[2], 5)
			if r < 0.35 then
				b:car(p[1], p[2], r * 400, if r < 0.2 then "grey" else "green")
			elseif r < 0.65 then
				b:box(p[1], 0, p[2], 5.6, 4.8, 4.8, "hay", { ry = r * 90 })
			else
				b:sandbags(p[1], p[2], 9, r * 180, 3)
			end
		end
		for i, p in { { -54, -20 }, { 54, 16.4 }, { -90, 16.6 }, { 90, -18 }, { -52, 20 }, { 54, -16.4 }, { -20, 58 }, { 22, -60 }, { -88, 104 }, { 88, 106 }, { 54, 100 }, { -92, -104 }, { 92, -104 }, { -52, -104 }, { -156, 22 }, { 156, 24 }, { 16, 20 }, { -16, -22 } } do
			tree(b, p[1], p[2], 16 + i % 4 * 2, if i % 4 == 0 then "leaf" else "leaf2", if i % 2 == 0 then "birch" else nil)
		end
		for _, x in { -112, -56, 8, 56, 112 } do
			for _, z in { -50, 50 } do
				b:post(x, z, { h = 17, range = 40, power = 1.7, color = { 255, 214, 156 } })
			end
		end
		-- колодец
		b:box(-10, 0, 20, 4, 3, 4, "log")
		b:box(-10, 6.4, 20, 5.4, 0.4, 5.4, "roofRed", { rx = 14 })
		b:box(-12, 0, 20, 0.4, 6.4, 0.4, "log")
		b:box(-8, 0, 20, 0.4, 6.4, 0.4, "log")
		for _, s in { -1, 1 } do -- сенники прикрывают базы
			b:box(s * -46, 0, s * 99, 38, 8, 3, "hay")
			b:box(s * -46, 8, s * 99, 40, 0.5, 5, "roofRed")
			b:box(s * -24, 0, s * 105, 3, 8, 10, "hay")
			b:box(s * -68, 0, s * 105, 3, 8, 10, "hay")
		end
		b:spawns("SpawnT", -46, 110, 0, 8, 2, 4.6)
		b:spawns("SpawnG", 46, -110, 180, 8, 2, 4.6)
		return b
	end
end
