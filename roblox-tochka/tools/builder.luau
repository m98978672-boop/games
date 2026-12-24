--[[
	Строитель карт. Карта — прямоугольник, из которого «вырезаются» улицы и комнаты.
	Всё, что не вырезано, становится зданиями, поэтому за край карты не выпасть.
	Результат — плоский список деталей без типов Roblox: его читают и сборка плейса, и сайт.
]]
local Builder = {}
Builder.__index = Builder

local CELL = 2

local function hash(a, b, c)
	local h = math.sin(a * 127.1 + b * 311.7 + (c or 0) * 74.7) * 43758.5453
	return h - math.floor(h)
end
Builder.hash = hash

function Builder.new(o)
	local self = setmetatable({}, Builder)
	self.x1, self.z1, self.x2, self.z2 = o.bounds[1], o.bounds[2], o.bounds[3], o.bounds[4]
	self.theme = o.theme
	self.nx = (self.x2 - self.x1) // CELL
	self.nz = (self.z2 - self.z1) // CELL
	self.grid = {}
	self.parts = {}
	self.markers = {}
	self.oy = o.y or 0
	return self
end

-- Одна деталь. y — низ детали. opts: rx, ry, rz, shape, t, collide, liquid, light, text, shadow, name
function Builder:box(x, y, z, sx, sy, sz, mat, o)
	o = o or {}
	if o.text and o.text[2] ~= "Top" and sx < sz then -- надпись ложится на широкую сторону, а не на торец
		sx, sz, o.ry = sz, sx, (o.ry or 0) + 90
	end
	local look = self.theme.mats[mat] or error("нет материала " .. tostring(mat))
	table.insert(self.parts, {
		s = { sx, sy, sz },
		-- цилиндр Roblox лежит вдоль X: поставленный на торец, он высотой sx, а не sy
		p = { x, y + (if o.shape == "Cylinder" and o.rz == 90 then sx else sy) / 2 + self.oy, z },
		r = { o.rx or 0, o.ry or 0, o.rz or 0 },
		c = o.color or look[1],
		m = look[2],
		t = o.t or look[3] or 0,
		sh = o.shape or "Block",
		solid = o.collide ~= false,
		liquid = o.liquid,
		light = o.light,
		text = o.text,
		shine = look[4],
		name = o.name,
		shadow = o.shadow,
		query = o.query,
	})
	return self.parts[#self.parts]
end

-- Вырезать пространство. o: y — пол, roof — высота потолка, cap — до какой высоты над ним здание
function Builder:open(x1, z1, x2, z2, o)
	o = o or {}
	local cell = { y = o.y or 0, floor = o.floor or self.theme.floor, roof = o.roof, cap = o.cap or (o.roof and o.roof + 8), ceil = o.ceil or self.theme.ceil, plain = o.plain }
	for i = (x1 - self.x1) // CELL, (x2 - self.x1) // CELL - 1 do
		for j = (z1 - self.z1) // CELL, (z2 - self.z1) // CELL - 1 do
			self.grid[i .. "," .. j] = cell
		end
	end
end

function Builder:cell(i, j)
	return self.grid[i .. "," .. j]
end

-- Жадное слияние одинаковых клеток в прямоугольники
local function merge(nx, nz, key, emit)
	local used = {}
	for j = 0, nz - 1 do
		for i = 0, nx - 1 do
			local k = key(i, j)
			if k and not used[j * nx + i] then
				local w = 1
				while i + w < nx and key(i + w, j) == k and not used[j * nx + i + w] do
					w += 1
				end
				local h = 1
				while j + h < nz do
					local ok = true
					for a = i, i + w - 1 do
						if key(a, j + h) ~= k or used[(j + h) * nx + a] then
							ok = false
							break
						end
					end
					if not ok then
						break
					end
					h += 1
				end
				for b = j, j + h - 1 do
					for a = i, i + w - 1 do
						used[b * nx + a] = true
					end
				end
				emit(k, i, j, w, h)
			end
		end
	end
end

function Builder:finish()
	local theme = self.theme
	local nx, nz = self.nx, self.nz
	local function world(i, j, w, h)
		return self.x1 + (i + w / 2) * CELL, self.z1 + (j + h / 2) * CELL, w * CELL, h * CELL
	end

	-- Полы и потолки
	merge(nx, nz, function(i, j)
		local c = self:cell(i, j)
		return c and (c.y .. "|" .. c.floor)
	end, function(k, i, j, w, h)
		local y, floor = k:match("^(.-)|(.+)$")
		local x, z, sx, sz = world(i, j, w, h)
		self:box(x, tonumber(y) - 6, z, sx, 6, sz, floor, { name = "Floor" })
	end)
	merge(nx, nz, function(i, j)
		local c = self:cell(i, j)
		return c and c.roof and (c.roof .. "|" .. c.cap .. "|" .. c.ceil)
	end, function(k, i, j, w, h)
		local roof, cap, ceil = k:match("^(.-)|(.-)|(.+)$")
		local x, z, sx, sz = world(i, j, w, h)
		self:box(x, tonumber(roof), z, sx, tonumber(cap) - tonumber(roof), sz, ceil, { name = "Roof" })
	end)

	-- Здания: крупные блоки нарезаем, чтобы высота и цвет менялись
	local chunk = theme.chunk or 14
	merge(nx, nz, function(i, j)
		if self:cell(i, j) then
			return nil
		end
		return (i // chunk) .. ":" .. (j // chunk)
	end, function(_, i, j, w, h)
		local x, z, sx, sz = world(i, j, w, h)
		local r = hash(i // chunk, j // chunk, theme.seed)
		local top = theme.low + (theme.high - theme.low) * r
		-- рядом с высоким потолком здание не должно быть ниже его
		for a = i - 1, i + w do
			for b = j - 1, j + h do
				local c = self:cell(a, b)
				if c and c.roof then
					top = math.max(top, c.cap)
				end
			end
		end
		top = math.floor(top * 2) / 2
		local mat = theme.walls[1 + math.floor(hash(i // chunk, j // chunk, theme.seed + 3) * #theme.walls)]
		self:box(x, -6, z, sx, top + 6, sz, mat, { name = "Building" })
		if theme.cap then
			self:box(x, top, z, sx + 0.8, theme.capHeight or 0.8, sz + 0.8, theme.cap, { name = "Cornice" })
		end
	end)

	-- Фасады: длинные прямые участки стен
	local runs = {}
	local function scan(count, length, at, normal)
		for a = 0, count - 1 do
			local start = nil
			for b = 0, length do
				local cell, solid = nil, false
				if b < length then
					cell, solid = at(a, b)
				end
				local on = cell ~= nil and solid
				if on and not start then
					start = { b = b, cell = cell }
				elseif start and (not on or cell ~= start.cell) then
					if b - start.b >= 2 then
						table.insert(runs, { a = a, b1 = start.b, b2 = b, n = normal, cell = start.cell })
					end
					start = if on then { b = b, cell = cell } else nil
				end
			end
		end
	end
	scan(nz, nx, function(j, i)
		return self:cell(i, j), not self:cell(i, j - 1)
	end, { 0, 1 })
	scan(nz, nx, function(j, i)
		return self:cell(i, j), not self:cell(i, j + 1)
	end, { 0, -1 })
	scan(nx, nz, function(i, j)
		return self:cell(i, j), not self:cell(i - 1, j)
	end, { 1, 0 })
	scan(nx, nz, function(i, j)
		return self:cell(i, j), not self:cell(i + 1, j)
	end, { -1, 0 })
	for _, r in runs do
		local len = (r.b2 - r.b1) * CELL
		local mid = (r.b1 + r.b2) / 2 * CELL
		local x, z, yaw
		if r.n[2] ~= 0 then
			x = self.x1 + mid
			z = self.z1 + (r.a + (if r.n[2] > 0 then 0 else 1)) * CELL
			yaw = if r.n[2] > 0 then 180 else 0
		else
			x = self.x1 + (r.a + (if r.n[1] > 0 then 0 else 1)) * CELL
			z = self.z1 + mid
			yaw = if r.n[1] > 0 then 270 else 90
		end
		if not r.cell.plain and theme.facade then
			theme.facade(self, { x = x, z = z, len = len, yaw = yaw, nx = r.n[1], nz = r.n[2], cell = r.cell, y = r.cell.y, seed = r.a * 31 + r.b1 })
		end
	end
	return self
end

-- Деталь на стене: along — вдоль стены, y — низ, out — на сколько выступает
function Builder:onWall(run, along, y, w, h, depth, mat, o)
	o = o or {}
	local tx, tz = -run.nz, run.nx
	local off = (o.out or 0) + depth / 2
	o.ry = run.yaw
	return self:box(run.x + tx * along + run.nx * off, y, run.z + tz * along + run.nz * off, w, h, depth, mat, o)
end

-- Метки -------------------------------------------------------------------------

function Builder:spawns(kind, x, z, yaw, cols, rows, gap, y)
	for r = 0, rows - 1 do
		for c = 0, cols - 1 do
			table.insert(self.markers, { name = kind, kind = kind, p = { x + (c - (cols - 1) / 2) * gap, (y or 0) + self.oy, z + (r - (rows - 1) / 2) * gap }, s = { 2, 0.4, 2 }, yaw = yaw })
		end
	end
end

function Builder:zone(name, x, z, w, d, y, label, mat)
	y = y or 0
	table.insert(self.markers, { name = name, kind = "Zone", p = { x, y + 4 + self.oy, z }, s = { w, 8, d }, yaw = 0 })
	local t = 0.7
	mat = mat or "paint"
	self:box(x, y + 0.01, z - d / 2 + t / 2, w, 0.06, t, mat, { collide = false, shadow = false })
	self:box(x, y + 0.01, z + d / 2 - t / 2, w, 0.06, t, mat, { collide = false, shadow = false })
	self:box(x - w / 2 + t / 2, y + 0.01, z, t, 0.06, d, mat, { collide = false, shadow = false })
	self:box(x + w / 2 - t / 2, y + 0.01, z, t, 0.06, d, mat, { collide = false, shadow = false })
	if label then
		self:box(x, y + 0.02, z, 6, 0.05, 6, mat, { collide = false, shadow = false, t = 1, text = { label, "Top", self.theme.mats[mat][1] } })
	end
end

function Builder:mark(name, x, y, z, rx, ry)
	table.insert(self.markers, { name = name, kind = "Point", p = { x, y + self.oy, z }, s = { 1, 1, 1 }, yaw = ry or 0, pitch = rx or 0 })
end

-- Мебель карты ----------------------------------------------------------------------

function Builder:crate(x, z, s, o)
	o = o or {}
	local y, ry = o.y or 0, o.ry or 0
	self:box(x, y, z, s, s, s, o.mat or "crate", { ry = ry })
	self:box(x, y + s * 0.08, z, s + 0.12, s * 0.1, s + 0.12, "crateEdge", { ry = ry, collide = false })
	self:box(x, y + s * 0.82, z, s + 0.12, s * 0.1, s + 0.12, "crateEdge", { ry = ry, collide = false })
end

function Builder:barrel(x, z, liquid, o)
	o = o or {}
	local y = o.y or 0
	local mat = o.mat or (if liquid == "Water" then "barrelBlue" elseif liquid == "Fuel" then "barrelRed" else "barrelDark")
	-- цилиндр Roblox лежит по X, поэтому ставим его поворотом вокруг Z
	self:box(x, y + 0.6, z, 3.7, 2.5, 2.5, mat, { rz = 90, shape = "Cylinder", liquid = liquid })
	self:box(x, y + 0, z, 0.24, 2.7, 2.7, mat, { rz = 90, shape = "Cylinder", collide = false })
	self:box(x, y + 1.15, z, 0.24, 2.7, 2.7, mat, { rz = 90, shape = "Cylinder", collide = false })
	-- поправка: у повёрнутого цилиндра низ считается по диаметру
	local n = #self.parts
	self.parts[n - 2].p[2] = y + 1.85 + self.oy
	self.parts[n - 1].p[2] = y + 1.2 + self.oy
	self.parts[n].p[2] = y + 2.5 + self.oy
	if liquid == "Fuel" then -- ромб «огнеопасно» с двух сторон
		for _, s in { -1, 1 } do
			self:box(x, y + 1.42, z + s * 1.262, 0.86, 0.86, 0.03, "signWhite", { rz = 45, collide = false, shadow = false })
			self:box(x, y + 1.47, z + s * 1.276, 0.76, 0.76, 0.03, "signRed", { rz = 45, collide = false, shadow = false })
			self:box(x, y + 1.45, z + s * 1.29, 0.8, 0.8, 0.03, "signWhite", { collide = false, shadow = false, t = 1, text = { "🔥", if s > 0 then "Back" else "Front", { 255, 255, 255 } } })
		end
	end
end

-- Труба вдоль X или Z
function Builder:pipe(x, y, z, len, d, axis, liquid, mat)
	self:box(x, y, z, len, d, d, mat or "pipe", { shape = "Cylinder", ry = if axis == "z" then 90 else 0, liquid = liquid })
end

function Builder:lamp(x, y, z, o)
	o = o or {}
	self:box(x, y, z, o.w or 2.4, 0.3, o.d or 0.7, o.mat or "glow", { collide = false, shadow = false, light = { o.range or 26, o.power or 1.4, o.color or { 255, 236, 200 } } })
	self:box(x, y + 0.3, z, (o.w or 2.4) + 0.3, 0.25, (o.d or 0.7) + 0.3, "dark", { collide = false })
end

function Builder:post(x, z, o)
	o = o or {}
	local h = o.h or 15
	self:box(x, 0, z, 0.6, h, 0.6, "dark")
	self:box(x + (o.dx or 1.4), h - 0.3, z + (o.dz or 0), if o.dz then 0.5 else 3.4, 0.35, if o.dz then 3.4 else 0.5, "dark", { collide = false })
	self:box(x + (o.dx or 1.4) * 1.8, h - 0.75, z + (o.dz or 0) * 1.8, 1.3, 0.4, 1.3, "glow", { collide = false, shadow = false, light = { o.range or 34, o.power or 1.6, o.color or { 255, 224, 170 } } })
end

-- Лестница: dir — "+x", "-x", "+z", "-z", подъём от y
function Builder:stairs(x, z, dir, width, rise, y, mat, o)
	o = o or {}
	local n = math.ceil(rise / 0.8)
	local step, run = rise / n, o.run or 1.15
	local dx = if dir == "+x" then 1 elseif dir == "-x" then -1 else 0
	local dz = if dir == "+z" then 1 elseif dir == "-z" then -1 else 0
	for i = 1, n do
		local cx, cz = x + dx * (i - 0.5) * run, z + dz * (i - 0.5) * run
		local h = if o.thin then 0.4 else step * i
		local yy = if o.thin then y + step * i - 0.4 else y
		self:box(cx, yy, cz, if dx ~= 0 then run + 0.02 else width, h, if dz ~= 0 then run + 0.02 else width, mat)
		if o.thin then -- подступенок: иначе каждая ступень висит сама по себе
			local fx, fz = x + dx * ((i - 1) * run + 0.08), z + dz * ((i - 1) * run + 0.08)
			self:box(fx, y + step * (i - 1) - 0.05, fz, if dx ~= 0 then 0.1 else width - 0.3, step - 0.3, if dz ~= 0 then 0.1 else width - 0.3, mat, { collide = false, shadow = false })
		end
	end
	return n * run
end

function Builder:sandbags(x, z, len, ry, rows)
	rows = rows or 3
	local a = math.rad(ry or 0)
	for r = 0, rows - 1 do
		local n = math.floor(len / 1.9)
		for i = 0, n - 1 do
			local off = (i - (n - 1) / 2) * 1.9 + (if r % 2 == 1 then 0.5 else -0.4)
			self:box(x + math.cos(a) * off, r * 0.85, z - math.sin(a) * off, 1.84, 0.86, 1.3, "bag", { ry = (ry or 0) + (hash(i, r, x) - 0.5) * 7 })
		end
	end
end

function Builder:car(x, z, ry, mat, o)
	o = o or {}
	local a = math.rad(ry)
	local function part(dx, y, dz, sx, sy, sz, m, extra)
		extra = extra or {}
		extra.ry = ry
		self:box(x + math.cos(a) * dx + math.sin(a) * dz, y, z - math.sin(a) * dx + math.cos(a) * dz, sx, sy, sz, m, extra)
	end
	part(0, 0.9, 0, 5.6, 1.9, 13, mat)
	part(0, 2.8, 0.7, 5, 1.8, 6.6, "glassDark", { t = 0.35 })
	part(0, 4.5, 0.7, 5.1, 0.35, 6.4, mat)
	for _, zz in { -2.5, 3.9 } do
		part(-2.45, 2.8, zz, 0.3, 1.8, 0.4, mat, { collide = false })
		part(2.45, 2.8, zz, 0.3, 1.8, 0.4, mat, { collide = false })
	end
	for _, wx in { -2.6, 2.6 } do
		for _, wz in { -4, 4 } do
			part(wx, 0, wz, 0.9, 2.2, 2.2, "rubber", { shape = "Cylinder" })
		end
	end
	part(-1.9, 1.7, -6.55, 0.9, 0.5, 0.12, if o.lit then "glow" else "glassDark", { collide = false, light = if o.lit then { 22, 1.2, { 255, 240, 210 } } else nil })
	part(1.9, 1.7, -6.55, 0.9, 0.5, 0.12, if o.lit then "glow" else "glassDark", { collide = false })
	part(0, 1, -6.6, 5.7, 0.6, 0.3, "dark", { collide = false })
	part(0, 1, 6.6, 5.7, 0.6, 0.3, "dark", { collide = false })
end

function Builder:truck(x, z, ry, mat, cloth)
	local a = math.rad(ry)
	local function part(dx, y, dz, sx, sy, sz, m, extra)
		extra = extra or {}
		extra.ry = ry
		self:box(x + math.cos(a) * dx + math.sin(a) * dz, y, z - math.sin(a) * dx + math.cos(a) * dz, sx, sy, sz, m, extra)
	end
	part(0, 1.4, 0, 6.6, 0.8, 20, "dark")
	part(0, 2.2, -7, 6.6, 4.6, 5.4, mat)
	part(0, 4.2, -9.76, 5.6, 2, 0.15, "glassDark", { collide = false })
	part(-3.35, 4.2, -7.6, 0.15, 2, 2.8, "glassDark", { collide = false })
	part(3.35, 4.2, -7.6, 0.15, 2, 2.8, "glassDark", { collide = false })
	part(0, 2.2, 3, 7, 2.2, 13.4, mat)
	part(0, 4.4, 3, 7, 4.2, 13.2, cloth or "cloth")
	for _, wx in { -3.1, 3.1 } do
		for _, wz in { -7, 3.4, 7.4 } do
			part(wx, 0, wz, 1.1, 2.9, 2.9, "rubber", { shape = "Cylinder" })
		end
	end
end

function Builder:container(x, z, along, mat, level)
	for l = 0, (level or 1) - 1 do
		local y = l * 8.6
		local sx, sz = if along == "x" then 20 else 8, if along == "x" then 8 else 20
		local m = if type(mat) == "table" then mat[l + 1] or mat[1] else mat
		self:box(x, y, z, sx, 8.5, sz, m)
		self:box(x, y, z, sx + 0.3, 0.5, sz + 0.3, "dark", { collide = false })
		self:box(x, y + 8.05, z, sx + 0.3, 0.5, sz + 0.3, "dark", { collide = false })
		for i = -4, 4, 2 do
			if along == "x" then
				self:box(x + i * 2, y + 0.5, z, 0.7, 7.5, sz + 0.34, m, { collide = false })
			else
				self:box(x, y + 0.5, z + i * 2, sx + 0.34, 7.5, 0.7, m, { collide = false })
			end
		end
	end
end

function Builder:wall(x1, z1, x2, z2, h, t, mat, gaps, y)
	-- gaps: { от, до, низ, верх } в долях длины стены (стады от начала)
	y = y or 0
	local len = math.abs(x2 - x1) + math.abs(z2 - z1)
	local alongX = z1 == z2
	local sign = if (x2 - x1) + (z2 - z1) >= 0 then 1 else -1
	local function piece(a, b, lo, hi)
		if b - a < 0.05 or hi - lo < 0.05 then
			return
		end
		local mid = (a + b) / 2 * sign
		self:box(if alongX then x1 + mid else x1, y + lo, if alongX then z1 else z1 + mid, if alongX then b - a else t, hi - lo, if alongX then t else b - a, mat)
	end
	local at = 0
	for _, g in gaps or {} do
		piece(at, g[1], 0, h)
		piece(g[1], g[2], 0, g[3] or 0)
		piece(g[1], g[2], g[4] or h, h)
		at = g[2]
	end
	piece(at, len, 0, h)
end

return Builder
