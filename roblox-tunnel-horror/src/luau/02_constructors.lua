
	---------------------------------------------------------------------------
	-- 4. КОНСТРУКТОРЫ КАРТЫ
	--    Сеть туннелей описывается как граф: узлы (развилки / комнаты) и
	--    соединения. connect() сам вычисляет точки дверей и длину коридора,
	--    а buildRoom() вырезает проёмы ровно под примыкающие коридоры —
	--    поэтому щелей между секциями быть не может.
	---------------------------------------------------------------------------
	local NODES, NODE_ORDER, CORRIDORS = {}, {}, {}

	-- подвесной фонарь-керосинка с PointLight
	local function lantern(parent, name, pos, range, brightness, color)
		local model = make("Model", { Name = name }, parent)
		block(model, "Hook", V(0.12, 0.9, 0.12), at(pos.X, pos.Y + 0.85, pos.Z), C.MetalDark, M.Metal)
		local top = block(model, "Cap_Top", V(0.7, 0.15, 0.7), at(pos.X, pos.Y + 0.38, pos.Z), C.Rust, M.CorrodedMetal)
		block(model, "Cap_Bottom", V(0.7, 0.15, 0.7), at(pos.X, pos.Y - 0.38, pos.Z), C.Rust, M.CorrodedMetal)
		local glass = block(model, "Glass", V(0.5, 0.6, 0.5), CFrame.new(pos), color or C.Lamp, M.Neon)
		light(glass, "PointLight", color or C.Lamp, range or 16, brightness or 0.9)
		tag(glass, "TunnelLamp")
		attrs(glass, { Flicker = true, BaseBrightness = brightness or 0.9 })
		weldModel(model, top, "Prop")
		return model
	end

	-- buildCorridor: прямая секция между точками a и b (центры пола на торцах).
	-- Работает и для наклонных спусков (ориентация через CFrame.lookAt).
	--   opts.w / opts.h — внутренняя ширина / высота
	--   opts.gaps       — { {at = расстояние от a, len = длина} } проёмы в полу под ямы
	--   opts.lamp       — повесить фонарь в середине
	--   opts.noBeams    — без деревянных подпорок
	local function buildCorridor(parent, name, a, b, opts)
		opts = opts or {}
		local w, h = opts.w or WALK_W, opts.h or WALK_H
		local crawl = h < 4
		local len = (b - a).Magnitude
		local half = len / 2
		local cf = CFrame.lookAt((a + b) / 2, b)
		local model = make("Model", { Name = name }, parent)

		-- пол (с проёмами под ямы-ловушки)
		local segments, cursor = {}, 0
		for _, gap in ipairs(opts.gaps or {}) do
			table.insert(segments, { cursor, gap.at - gap.len / 2 })
			cursor = gap.at + gap.len / 2
		end
		table.insert(segments, { cursor, len })
		local primary
		for i, s in ipairs(segments) do
			local segLen = s[2] - s[1]
			if segLen > 0.05 then
				local f = block(model, "Floor_" .. i, V(w + WALL_T * 2, WALL_T, segLen), cf * at(0, -WALL_T / 2, half - (s[1] + s[2]) / 2), opts.floorColor or C.DirtFloor, M.Mud)
				f:SetAttribute("Surface", "Floor")
				primary = primary or f
			end
		end
		-- стены и потолок
		block(model, "Wall_L", V(WALL_T, h, len), cf * at(-(w / 2 + WALL_T / 2), h / 2, 0), C.DirtWall, M.Ground)
		block(model, "Wall_R", V(WALL_T, h, len), cf * at(w / 2 + WALL_T / 2, h / 2, 0), C.DirtWall, M.Ground)
		local ceil = block(model, "Ceiling", V(w + WALL_T * 2, WALL_T, len), cf * at(0, h + WALL_T / 2, 0), C.DirtCeil, M.Ground)
		ceil:SetAttribute("Surface", "Ceiling")

		-- деревянные балки-подпорки
		if not opts.noBeams then
			local count = math.max(1, math.floor(len / 8))
			local bt = crawl and 0.4 or 0.7
			for i = 1, count do
				local d = len * (i - 0.5) / count
				local overGap = false
				for _, gap in ipairs(opts.gaps or {}) do
					if math.abs(d - gap.at) < gap.len / 2 + 1 then
						overGap = true
					end
				end
				if not overGap then
					local z = half - d
					block(model, "Beam_Post_L", V(bt, h, bt), cf * at(-(w / 2 - bt / 2), h / 2, z), C.WoodDark, M.Wood)
					block(model, "Beam_Post_R", V(bt, h, bt), cf * at(w / 2 - bt / 2, h / 2, z), C.WoodDark, M.Wood)
					block(model, "Beam_Top", V(w, bt, bt), cf * at(0, h - bt / 2, z), C.Wood, M.Wood)
				end
			end
		end

		-- зона принудительного ползания для узких лазов
		if crawl then
			local cz = zone(model, "CrawlZone", V(w, h, len), cf * at(0, h / 2, 0))
			tag(cz, "CrawlZone")
			attrs(cz, { ForceCrawl = true, Height = h })
		end

		attrs(model, { Kind = crawl and "Crawl" or "Walk", Width = w, Height = h, Length = math.floor(len * 10 + 0.5) / 10 })
		tag(model, "TunnelSection")
		if crawl then
			tag(model, "CrawlSection")
		end
		weldModel(model, primary, "Static")

		if opts.lamp then
			lantern(parent, name .. "_Lantern", (cf * at(0, h - 1.3, 0)).Position, 15, 0.8)
		end
		table.insert(CORRIDORS, { name = name, a = a, b = b, w = w, h = h, crawl = crawl, flooded = opts.flooded == true, hidden = opts.hidden == true })
		return model, cf, len
	end

	-- объявление узла графа (развилка-ячейка или комната). center — центр пола.
	local function declareNode(name, kind, center, sx, sz, h, opts)
		local n = { name = name, kind = kind, c = center, sx = sx, sz = sz, h = h, opts = opts or {}, doors = {}, links = {} }
		NODES[name] = n
		table.insert(NODE_ORDER, n)
		return n
	end
	local function cell(name, x, z, opts)
		return declareNode(name, "Junction", V(x, TUNNEL_Y, z), 8, 8, 7, opts)
	end

	-- точка двери на ВНЕШНЕЙ грани стены узла (уровень пола)
	local function doorPoint(n, side, lateral)
		if side == "N" then
			return V(lateral, n.c.Y, n.c.Z - n.sz / 2 - WALL_T)
		elseif side == "S" then
			return V(lateral, n.c.Y, n.c.Z + n.sz / 2 + WALL_T)
		elseif side == "E" then
			return V(n.c.X + n.sx / 2 + WALL_T, n.c.Y, lateral)
		end
		return V(n.c.X - n.sx / 2 - WALL_T, n.c.Y, lateral)
	end

	-- connect: соединяет два узла коридором и регистрирует проёмы в обоих узлах.
	--   opts.crawl = true — узкий лаз 3.5 x 3.2; иначе коридор 6 x 6
	local function connect(parent, name, A, sideA, B, sideB, opts)
		opts = opts or {}
		local w = opts.w or (opts.crawl and CRAWL_W or WALK_W)
		local h = opts.h or (opts.crawl and CRAWL_H or WALK_H)
		local lateral = opts.lateral
		if not lateral then
			if sideA == "N" or sideA == "S" then
				lateral = (A.sx <= B.sx) and A.c.X or B.c.X
			else
				lateral = (A.sz <= B.sz) and A.c.Z or B.c.Z
			end
		end
		table.insert(A.doors, { side = sideA, at = lateral, w = w, h = h })
		table.insert(B.doors, { side = sideB, at = lateral, w = w, h = h })
		table.insert(A.links, B.name)
		table.insert(B.links, A.name)
		local pa, pb = doorPoint(A, sideA, lateral), doorPoint(B, sideB, lateral)
		if math.abs(pa.Y - pb.Y) > 0.01 then
			-- наклонный спуск: слегка заводим торцы в проёмы, чтобы не было клиновидных щелей
			local dir = (pb - pa).Unit
			pa = pa - dir * 0.75
			pb = pb + dir * 0.75
		end
		opts.w, opts.h = w, h
		local model = buildCorridor(parent, name, pa, pb, opts)
		attrs(model, { From = A.name, To = B.name })
		return model, pa, pb
	end

	-- стена с проёмами: alongX — стена тянется вдоль X при z = fixed, иначе вдоль Z при x = fixed
	local function wallRun(model, name, alongX, fixed, from, to, y0, h, doors, color, material)
		local function piece(pname, a, b, yb, yt)
			if b - a < 0.05 or yt - yb < 0.05 then
				return
			end
			if alongX then
				block(model, pname, V(b - a, yt - yb, WALL_T), at((a + b) / 2, (yb + yt) / 2, fixed), color, material)
			else
				block(model, pname, V(WALL_T, yt - yb, b - a), at(fixed, (yb + yt) / 2, (a + b) / 2), color, material)
			end
		end
		table.sort(doors, function(p, q)
			return p.at < q.at
		end)
		local cursor = from
		for i, d in ipairs(doors) do
			piece(name .. "_Seg" .. i, cursor, d.at - d.w / 2, y0, y0 + h)
			piece(name .. "_Lintel" .. i, d.at - d.w / 2, d.at + d.w / 2, y0 + d.h, y0 + h)
			cursor = d.at + d.w / 2
		end
		piece(name .. "_Seg" .. (#doors + 1), cursor, to, y0, y0 + h)
	end

	-- buildRoom: строит оболочку узла (пол, потолок, 4 стены с проёмами под все connect()).
	--   opts.noCeiling, opts.floorColor / wallColor / ceilColor, opts.floorMat / wallMat
	local function buildRoom(parent, n)
		local o = n.opts
		local c, sx, sz, h = n.c, n.sx, n.sz, n.h
		local model = make("Model", { Name = n.name }, parent)
		local wallColor, wallMat = o.wallColor or C.DirtWall, o.wallMat or M.Ground
		local floor = block(model, "Floor", V(sx + WALL_T * 2, WALL_T, sz + WALL_T * 2), at(c.X, c.Y - WALL_T / 2, c.Z), o.floorColor or C.DirtFloor, o.floorMat or M.Mud)
		floor:SetAttribute("Surface", "Floor")
		if not o.noCeiling then
			local ceil = block(model, "Ceiling", V(sx + WALL_T * 2, WALL_T, sz + WALL_T * 2), at(c.X, c.Y + h + WALL_T / 2, c.Z), o.ceilColor or C.DirtCeil, wallMat)
			ceil:SetAttribute("Surface", "Ceiling")
		end
		local bySide = { N = {}, S = {}, E = {}, W = {} }
		for _, d in ipairs(n.doors) do
			table.insert(bySide[d.side], d)
		end
		wallRun(model, "Wall_N", true, c.Z - sz / 2 - WALL_T / 2, c.X - sx / 2 - WALL_T, c.X + sx / 2 + WALL_T, c.Y, h, bySide.N, wallColor, wallMat)
		wallRun(model, "Wall_S", true, c.Z + sz / 2 + WALL_T / 2, c.X - sx / 2 - WALL_T, c.X + sx / 2 + WALL_T, c.Y, h, bySide.S, wallColor, wallMat)
		wallRun(model, "Wall_W", false, c.X - sx / 2 - WALL_T / 2, c.Z - sz / 2, c.Z + sz / 2, c.Y, h, bySide.W, wallColor, wallMat)
		wallRun(model, "Wall_E", false, c.X + sx / 2 + WALL_T / 2, c.Z - sz / 2, c.Z + sz / 2, c.Y, h, bySide.E, wallColor, wallMat)

		if n.kind == "Room" and not o.plain then
			-- угловые стойки и потолочные лаги (деревянный каркас комнаты)
			for i, s in ipairs({ { -1, -1 }, { 1, -1 }, { 1, 1 }, { -1, 1 } }) do
				block(model, "CornerPost_" .. i, V(0.9, h, 0.9), at(c.X + s[1] * (sx / 2 - 0.45), c.Y + h / 2, c.Z + s[2] * (sz / 2 - 0.45)), C.WoodDark, M.Wood)
			end
			if not o.noCeiling then
				local joists = math.floor(sx / 7)
				for i = 1, joists do
					block(model, "Joist_" .. i, V(0.7, 0.7, sz), at(c.X - sx / 2 + sx * i / (joists + 1), c.Y + h - 0.35, c.Z), C.Wood, M.Wood)
				end
			end
		end
		if n.kind == "Room" then
			local rz = zone(model, "RoomZone", V(sx, h, sz), at(c.X, c.Y + h / 2, c.Z))
			tag(rz, "RoomZone")
			attrs(rz, { RoomName = n.name })
		end
		attrs(model, { NodeKind = n.kind, InnerSizeX = sx, InnerSizeZ = sz, InnerHeight = h, Links = table.concat(n.links, ",") })
		tag(model, o.tag or (n.kind == "Room" and "TunnelRoom" or "TunnelJunction"))
		weldModel(model, floor, "Static")
		n.model = model
		return model
	end

	-- вертикальная шахта над узлом без потолка: 4 стены до поверхности + TrussPart-лестница
	local function buildShaft(parent, name, n, groundY, trussSide)
		local c = n.c
		local y0, y1 = c.Y + n.h, groundY - 4
		local hh, midY = y1 - y0, (y0 + y1) / 2
		local ox, oz = n.sx / 2 + WALL_T / 2, n.sz / 2 + WALL_T / 2
		local model = make("Model", { Name = name }, parent)
		local first = block(model, "Shaft_N", V(n.sx + WALL_T * 2, hh, WALL_T), at(c.X, midY, c.Z - oz), C.DirtWall, M.Ground)
		block(model, "Shaft_S", V(n.sx + WALL_T * 2, hh, WALL_T), at(c.X, midY, c.Z + oz), C.DirtWall, M.Ground)
		block(model, "Shaft_W", V(WALL_T, hh, n.sz), at(c.X - ox, midY, c.Z), C.DirtWall, M.Ground)
		block(model, "Shaft_E", V(WALL_T, hh, n.sz), at(c.X + ox, midY, c.Z), C.DirtWall, M.Ground)
		for i = 1, 3 do
			local y = y0 + hh * i / 4
			block(model, "Brace_N_" .. i, V(n.sx, 0.5, 0.5), at(c.X, y, c.Z - n.sz / 2 + 0.25), C.WoodDark, M.Wood)
			block(model, "Brace_S_" .. i, V(n.sx, 0.5, 0.5), at(c.X, y, c.Z + n.sz / 2 - 0.25), C.WoodDark, M.Wood)
		end
		local tx, tz = c.X, c.Z
		if trussSide == "W" then
			tx = c.X - n.sx / 2 + 1
		elseif trussSide == "E" then
			tx = c.X + n.sx / 2 - 1
		elseif trussSide == "N" then
			tz = c.Z - n.sz / 2 + 1
		else
			tz = c.Z + n.sz / 2 - 1
		end
		local trussH = (groundY + 2) - c.Y
		local truss = rawPart("TrussPart", model, "Ladder", V(2, trussH, 2), at(tx, c.Y + trussH / 2, tz), C.WoodDark, M.Wood)
		tag(truss, "Ladder")
		attrs(model, { ShaftHeight = trussH, Node = n.name })
		weldModel(model, first, "Static")
		return model
	end

	-- плита грунта с квадратным проёмом (под люк / шахту)
	local function buildGroundWithHole(parent, name, cx, cz, sx, sz, thickness, hx, hz, hs, color, material)
		local model = make("Model", { Name = name }, parent)
		local x0, x1, z0, z1 = cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2
		local hx0, hx1, hz0, hz1 = hx - hs / 2, hx + hs / 2, hz - hs / 2, hz + hs / 2
		local function slab(sname, ax, bx, az, bz)
			-- Вырожденную плиту не создаём: если проём прижат к краю плиты грунта,
			-- ширина/глубина выходит в 0, а Part нулевого размера Roblox зажимает
			-- до 0.05 и пишет предупреждение в Output (было на Map_Extraction: Ground_W).
			if bx - ax <= 0.05 or bz - az <= 0.05 then
				return nil
			end
			local p = block(model, sname, V(bx - ax, thickness, bz - az), at((ax + bx) / 2, -thickness / 2, (az + bz) / 2), color, material)
			p:SetAttribute("Surface", "Ground")
			return p
		end
		local slabs = {
			{ "Ground_W", x0, hx0, z0, z1 },
			{ "Ground_E", hx1, x1, z0, z1 },
			{ "Ground_N", hx0, hx1, z0, hz0 },
			{ "Ground_S", hx0, hx1, hz1, z1 },
		}
		local primary
		for _, s in ipairs(slabs) do
			local p = slab(s[1], s[2], s[3], s[4], s[5])
			if p and not primary then
				primary = p -- PrimaryPart — первая реально созданная плита
			end
		end
		tag(model, "SurfaceGround")
		if not primary then
			warn("[" .. BUILD_NAME .. "] " .. name .. ": все плиты грунта вырождены, проверьте проём")
			return model
		end
		weldModel(model, primary, "Static")
		return model
	end

	---------------------------------------------------------------------------
	-- 4.1 ПРОПСЫ (примитивы-заглушки под замену на ассеты)
	---------------------------------------------------------------------------
	local LEGS = { { -1, -1 }, { 1, -1 }, { 1, 1 }, { -1, 1 } }

	local function crate(parent, name, pos, size, yawDeg, color)
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local body = block(model, "Body", size, base * at(0, size.Y / 2, 0), color or C.Wood, M.WoodPlanks)
		block(model, "Band_Top", V(size.X + 0.14, 0.2, size.Z + 0.14), base * at(0, size.Y - 0.22, 0), C.WoodDark, M.Wood)
		block(model, "Band_Bottom", V(size.X + 0.14, 0.2, size.Z + 0.14), base * at(0, 0.22, 0), C.WoodDark, M.Wood)
		tag(model, "Prop")
		weldModel(model, body, "Prop")
		return model
	end

	local function barrel(parent, name, pos, color)
		local model = make("Model", { Name = name }, parent)
		local body = cylY(model, "Body", 3, 2, at(pos.X, pos.Y + 1.5, pos.Z), color or C.OliveDark, M.Metal)
		cylY(model, "Ring_1", 0.16, 2.14, at(pos.X, pos.Y + 0.9, pos.Z), C.Rust, M.CorrodedMetal)
		cylY(model, "Ring_2", 0.16, 2.14, at(pos.X, pos.Y + 2.1, pos.Z), C.Rust, M.CorrodedMetal)
		tag(model, "Prop")
		weldModel(model, body, "Prop")
		return model
	end

	-- возвращает модель и CFrame поверхности столешницы
	local function tableProp(parent, name, pos, sx, sz, yawDeg, height)
		local hgt = height or 2.6
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local top = block(model, "Top", V(sx, 0.3, sz), base * at(0, hgt, 0), C.Wood, M.WoodPlanks)
		for i, s in ipairs(LEGS) do
			block(model, "Leg_" .. i, V(0.35, hgt - 0.15, 0.35), base * at(s[1] * (sx / 2 - 0.3), (hgt - 0.15) / 2, s[2] * (sz / 2 - 0.3)), C.WoodDark, M.Wood)
		end
		tag(model, "Prop")
		weldModel(model, top, "Prop")
		return model, base * at(0, hgt + 0.15, 0)
	end

	local function chair(parent, name, pos, yawDeg)
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local seat = block(model, "Seat", V(1.5, 0.2, 1.5), base * at(0, 1.5, 0), C.Wood, M.WoodPlanks)
		block(model, "Back", V(1.5, 1.7, 0.2), base * at(0, 2.45, 0.65), C.Wood, M.WoodPlanks)
		for i, s in ipairs(LEGS) do
			block(model, "Leg_" .. i, V(0.2, 1.4, 0.2), base * at(s[1] * 0.6, 0.7, s[2] * 0.6), C.WoodDark, M.Wood)
		end
		tag(model, "Prop")
		weldModel(model, seat, "Prop")
		return model
	end

	local function shelf(parent, name, pos, yawDeg, width, height, seed)
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local side = block(model, "Side_L", V(0.3, height, 1.6), base * at(-width / 2, height / 2, 0), C.WoodDark, M.Wood)
		block(model, "Side_R", V(0.3, height, 1.6), base * at(width / 2, height / 2, 0), C.WoodDark, M.Wood)
		for i = 1, 3 do
			local y = height * i / 3 - 0.3
			block(model, "Board_" .. i, V(width, 0.25, 1.6), base * at(0, y, 0), C.Wood, M.WoodPlanks)
			for j = 1, 3 do
				local r = rnd(seed + i * 7 + j * 13)
				if r > 0.3 and i < 3 then
					local bs = 0.7 + r * 0.7
					block(model, "Box", V(bs * 1.3, bs, 1.1), base * at(-width / 2 + width * j / 4, y + 0.125 + bs / 2, 0), (j % 2 == 0) and C.Olive or C.Khaki, M.WoodPlanks)
				end
			end
		end
		tag(model, "Prop")
		weldModel(model, side, "Prop")
		return model
	end

	local function cot(parent, name, pos, yawDeg)
		local base = CFrame.new(pos) * yaw(yawDeg or 0)
		local model = make("Model", { Name = name }, parent)
		local frame = block(model, "Frame", V(3, 0.3, 6.6), base * at(0, 1.2, 0), C.WoodDark, M.Wood)
		block(model, "Mattress", V(2.8, 0.35, 6.3), base * at(0, 1.52, 0), C.Cloth, M.Fabric)
		block(model, "Pillow", V(2, 0.3, 1.2), base * at(0, 1.82, -2.4), C.White, M.Fabric)
		block(model, "BloodStain", V(1.4, 0.04, 1.8), base * at(0.3, 1.72, 0.6), C.Blood, M.Fabric)
		for i, s in ipairs(LEGS) do
			block(model, "Leg_" .. i, V(0.3, 1.05, 0.3), base * at(s[1] * 1.3, 0.525, s[2] * 3.1), C.WoodDark, M.Wood)
		end
		tag(model, "Prop")
		weldModel(model, frame, "Prop")
		return model
	end

	local function tree(parent, name, pos, height, seed)
		local base = CFrame.new(pos) * CFrame.Angles((rnd(seed) - 0.5) * 0.14, rnd(seed + 1) * 6.28, (rnd(seed + 2) - 0.5) * 0.14)
		local model = make("Model", { Name = name }, parent)
		local trunk = cylY(model, "Trunk", height, 1.4 + rnd(seed + 3) * 0.8, base * at(0, height / 2, 0), C.WoodDark, M.Wood)
		block(model, "Root", V(3, 1.2, 3), base * at(0, 0.4, 0) * yaw(45), C.WoodDark, M.Wood)
		ball(model, "Crown_1", 10 + rnd(seed + 4) * 3, base * at(0, height + 1, 0), C.LeafDark, M.LeafyGrass, { CanCollide = false })
		ball(model, "Crown_2", 7 + rnd(seed + 5) * 2, base * at(3.2, height - 1.5, 1.4), C.Leaf, M.LeafyGrass, { CanCollide = false })
		ball(model, "Crown_3", 6 + rnd(seed + 6) * 2, base * at(-2.8, height - 0.5, -2.2), C.Leaf, M.LeafyGrass, { CanCollide = false })
		tag(model, "Foliage")
		weldModel(model, trunk, "Prop")
		return model
	end

	local function bamboo(parent, name, pos, seed)
		local model = make("Model", { Name = name }, parent)
		local first
		for i = 1, 5 do
			local hgt = 13 + rnd(seed + i) * 9
			local base = CFrame.new(pos + V((rnd(seed + i * 3) - 0.5) * 3, 0, (rnd(seed + i * 5) - 0.5) * 3)) * CFrame.Angles((rnd(seed + i * 7) - 0.5) * 0.16, 0, (rnd(seed + i * 9) - 0.5) * 0.16)
			local stalk = cylY(model, "Stalk_" .. i, hgt, 0.5, base * at(0, hgt / 2, 0), C.Bamboo, M.Wood)
			ball(model, "Tuft_" .. i, 2.6, base * at(0, hgt, 0), C.Leaf, M.LeafyGrass, { CanCollide = false })
			first = first or stalk
		end
		tag(model, "Foliage")
		weldModel(model, first, "Prop")
		return model
	end

	local function bush(parent, name, pos, seed)
		local model = make("Model", { Name = name }, parent)
		local first = ball(model, "Leaves_1", 4 + rnd(seed) * 2, at(pos.X, pos.Y + 1, pos.Z), C.LeafDark, M.LeafyGrass, { CanCollide = false })
		ball(model, "Leaves_2", 3 + rnd(seed + 1) * 2, at(pos.X + 1.8, pos.Y + 0.7, pos.Z + 0.8), C.Leaf, M.LeafyGrass, { CanCollide = false })
		ball(model, "Leaves_3", 3 + rnd(seed + 2) * 1.5, at(pos.X - 1.4, pos.Y + 0.6, pos.Z - 1.2), C.Grass, M.LeafyGrass, { CanCollide = false })
		tag(model, "Foliage")
		weldModel(model, first, "Prop")
		return model
	end

	local function rock(parent, name, pos, size, seed)
		return block(parent, name, size, CFrame.new(pos) * CFrame.Angles(rnd(seed) * 0.5, rnd(seed + 1) * 6.28, rnd(seed + 2) * 0.5), C.Stone, M.Slate)
	end

	-- кольцо джунглей по периметру поляны
	--   avoid = { x, z, radius } — не сажать деревья рядом с дырой выхода
	local function jungleRing(parent, cx, cz, radius, count, seed, avoid)
		for i = 1, count do
			local ang = (i / count) * math.pi * 2 + rnd(seed + i) * 0.2
			local r = radius + (rnd(seed + i * 2) - 0.5) * 12
			local pos = V(cx + math.cos(ang) * r, 0, cz + math.sin(ang) * r)
			if avoid and (pos - V(avoid[1], 0, avoid[2])).Magnitude < avoid[3] then
				-- пропуск: слишком близко к проёму
			elseif i % 4 == 0 then
				bamboo(parent, "Bamboo_" .. i, pos, seed + i * 17)
			else
				tree(parent, "Tree_" .. i, pos, 16 + rnd(seed + i * 3) * 12, seed + i * 31)
			end
		end
	end

	---------------------------------------------------------------------------
	-- 4.2 ЛОВУШКИ
	---------------------------------------------------------------------------
	-- яма под проёмом в полу коридора; cf — центр проёма на уровне верха пола,
	-- локальная ось Z направлена вдоль коридора
	local function buildPit(model, cf, w, len, depth)
		block(model, "Pit_Wall_L", V(WALL_T, depth, len), cf * at(-(w / 2 + WALL_T / 2), -depth / 2, 0), C.DirtWall, M.Ground)
		block(model, "Pit_Wall_R", V(WALL_T, depth, len), cf * at(w / 2 + WALL_T / 2, -depth / 2, 0), C.DirtWall, M.Ground)
		block(model, "Pit_Wall_Front", V(w + WALL_T * 2, depth - WALL_T, WALL_T), cf * at(0, -WALL_T - (depth - WALL_T) / 2, -(len / 2 + WALL_T / 2)), C.DirtWall, M.Ground)
		block(model, "Pit_Wall_Back", V(w + WALL_T * 2, depth - WALL_T, WALL_T), cf * at(0, -WALL_T - (depth - WALL_T) / 2, len / 2 + WALL_T / 2), C.DirtWall, M.Ground)
		return block(model, "Pit_Bottom", V(w + WALL_T * 2, WALL_T, len + WALL_T * 2), cf * at(0, -depth - WALL_T / 2, 0), C.Mud, M.Mud)
	end

	-- buildTrap(parent, kind, name, pos, axis)
	--   kind: "PunjiPit" | "Tripwire" | "SpiderHole";  pos — точка на оси коридора на уровне пола
	--   axis: "X" или "Z" — направление коридора
	local function buildTrap(parent, kind, name, pos, axis)
		local model = make("Model", { Name = name }, parent)
		local cf = CFrame.new(pos)
		if axis == "X" then
			cf = cf * yaw(90)
		end
		local w = WALK_W
		local primary
		local skip = {} -- подвижные детали (крышка люка) остаются Anchored и не привариваются

		if kind == "PunjiPit" then
			local len, depth = 6, 7
			primary = buildPit(model, cf, w, len, depth)
			local i = 0
			for ix = -2, 2 do
				for iz = -2, 2 do
					i = i + 1
					local hgt = 2 + rnd(i + pos.X) * 1.4
					local spike = wedge(model, "Spike", V(0.35, hgt, 0.5), cf * at(ix * 1.15 + (rnd(i * 3) - 0.5) * 0.4, -depth + hgt / 2, iz * 1.1 + (rnd(i * 7) - 0.5) * 0.4) * yaw(rnd(i * 11) * 360), C.Bamboo, M.Wood)
					tag(spike, "PunjiSpike")
				end
			end
			local lid = block(model, "Lid", V(w, 0.3, len), cf * at(0, -0.15, 0), C.DirtFloor, M.Mud)
			attrs(lid, { Fragile = true, BreakDelay = 0.15 })
			tag(lid, "TrapLid")
			for j = 1, 3 do
				block(model, "LeafCover_" .. j, V(1.8, 0.05, 1.1), cf * at((j - 2) * 1.7, 0.03, (rnd(j + pos.Z) - 0.5) * 3) * yaw(rnd(j) * 180), C.LeafDark, M.LeafyGrass, { CanCollide = false })
			end
			local trig = zone(model, "TouchTrigger", V(w, 2.5, len - 1), cf * at(0, 1.25, 0))
			tag(trig, "TrapTrigger")
			attrs(trig, { TrapType = "PunjiPit" })
			local dmg = zone(model, "DamageZone", V(w, 2.5, len), cf * at(0, -depth + 1.25, 0))
			tag(dmg, "DamageZone")
			attrs(dmg, { Damage = 60, Bleed = true })
			local rescue = zone(model, "RescueAnchor", V(1, 0.2, 1), cf * at(0, 0.1, -(len / 2 + 1.5)))
			local rp = prompt(rescue, "Вытащить напарника", "Яма Пунджи", 2, 9)
			rp.Enabled = false
			tag(rescue, "RescuePoint")
			attrs(model, { TrapType = "PunjiPit", Damage = 60, Armed = true, Depth = depth })
			tag(model, "Trap", "Trap_PunjiPit")
		elseif kind == "Tripwire" then
			local gx = w / 2 - 0.35
			primary = cylY(model, "Stake_L", 1.4, 0.3, cf * at(-gx, 0.7, 0), C.Bamboo, M.Wood)
			cylY(model, "Stake_R", 1.4, 0.3, cf * at(gx, 0.7, 0), C.Bamboo, M.Wood)
			local wire = block(model, "Wire", V(w - 0.7, 0.05, 0.05), cf * at(0, 0.7, 0), C.Rope, M.Fabric, { CanCollide = false })
			tag(wire, "Tripwire")
			local grenade = ball(model, "Grenade_Body", 0.7, cf * at(gx, 1.1, 0.35), C.OliveDark, M.Metal)
			cylY(model, "Grenade_Fuse", 0.35, 0.25, cf * at(gx, 1.55, 0.35), C.MetalDark, M.Metal)
			block(model, "Grenade_Lever", V(0.1, 0.5, 0.12), cf * at(gx - 0.22, 1.35, 0.35), C.Metal, M.Metal)
			prompt(grenade, "Обезвредить", "Растяжка с гранатой", 2.5, 6)
			tag(grenade, "DefusePoint")
			local trig = zone(model, "TouchTrigger", V(w, 1.2, 0.6), cf * at(0, 0.6, 0))
			tag(trig, "TrapTrigger")
			attrs(trig, { TrapType = "Tripwire" })
			local blast = ball(model, "BlastZone", 20, cf * at(0, 2, 0), C.Red, M.ForceField, { Transparency = 0.85, CanCollide = false, CanQuery = false, CastShadow = false })
			tag(blast, "BlastZone")
			attrs(blast, { Radius = 10, Damage = 80 })
			attrs(model, { TrapType = "Tripwire", Damage = 80, Armed = true, Defused = false, BlastRadius = 10 })
			tag(model, "Trap", "Trap_Tripwire")
		else
			local len, depth = 4, 5
			primary = buildPit(model, cf, w, len, depth)
			local lid = block(model, "HatchLid", V(w, 0.35, len), cf * at(0, -0.175, 0), C.DirtFloor, M.Mud)
			tag(lid, "SpiderHoleLid")
			local planks = block(model, "HatchPlanks", V(w - 0.4, 0.2, len - 0.4), cf * at(0, -0.45, 0), C.WoodDark, M.WoodPlanks)
			skip[lid], skip[planks] = true, true
			local hinge = zone(model, "HingeTarget", V(w, 0.3, 0.3), cf * at(0, -0.15, len / 2))
			attrs(hinge, { OpenAngle = 100, OpenTime = 0.12, HingeAxis = "X" })
			tag(hinge, "HingeTarget")
			make("Attachment", { Name = "HingePivot" }, hinge)
			local spawn = block(model, "AmbushSpawn", V(2, 0.4, 2), cf * at(0, -depth + 0.2, 0), C.Red, M.Neon, { Transparency = 0.6, CanCollide = false })
			tag(spawn, "EnemySpawn", "AmbushSpawn")
			attrs(spawn, { EnemyType = "NPC_Vietcong", Ambush = true })
			local trig = zone(model, "TouchTrigger", V(w, 4, len + 12), cf * at(0, 2, 0))
			tag(trig, "TrapTrigger")
			attrs(trig, { TrapType = "SpiderHole" })
			attrs(model, { TrapType = "SpiderHole", Damage = 25, Armed = true, Depth = depth })
			tag(model, "Trap", "Trap_SpiderHole")
		end
		weldModel(model, primary, "Prop", skip)
		return model
	end
