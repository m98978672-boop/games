--[[
	Что во что вставлено. Каждая деталь помнит строку карты, из которой её поставили; если твёрдые
	детали двух разных предметов входят друг в друга глубже LIMIT, пара печатается.
	Запуск из roblox-tochka: luau tools/overlap.luau [Карта …]
]]
local Builder = require("./builder")
local LIMIT = 0.7
local current = ""
local plain = Builder.box
local function who(): (string, string)
	local line, last = "?", ""
	for level = 2, 40 do
		local src, l, name = debug.info(level, "sln")
		if not src then
			break
		end
		if name == current then
			line = src:match("(%w+)[^%w]*$") .. ":" .. l
			break
		end
		if name ~= "" and name ~= "part" and name ~= "box" then
			last = name
		end
	end
	return line, last
end
local serial = 0
function Builder:box(...)
	local p = plain(self, ...)
	p.line, p.by = who()
	p.serial = serial
	return p
end
for _, name in { "car", "truck", "container", "crate", "barrel", "sandbags", "stairs" } do
	local fn = Builder[name]
	Builder[name] = function(...)
		serial += 1
		local r = fn(...)
		serial += 1
		return r
	end
end
local Source = require("./maps")

local function axes(p)
	local rx, ry, rz = math.rad(p.r[1]), math.rad(p.r[2]), math.rad(p.r[3])
	local cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
	-- Rx * Ry * Rz, столбцы
	return { { cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz }, { -cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz }, { sy, -sx * cy, cx * cy } }
end
local function dot(a, b)
	return a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
end
-- глубина и ось, по которой легче всего вытащить a из b
local function depth(a, b)
	local best, way = math.huge, nil
	local d = { b.p[1] - a.p[1], b.p[2] - a.p[2], b.p[3] - a.p[3] }
	for _, set in { a.ax, b.ax } do
		for _, n in set do
			local ra, rb = 0, 0
			for i = 1, 3 do
				ra += math.abs(dot(a.ax[i], n)) * a.s[i] / 2
				rb += math.abs(dot(b.ax[i], n)) * b.s[i] / 2
			end
			local at = dot(d, n)
			local gap = ra + rb - math.abs(at)
			if gap <= 0 then
				return 0, nil
			end
			if gap < best then
				best, way = gap, { n[1] * (if at > 0 then -1 else 1), n[2] * (if at > 0 then -1 else 1), n[3] * (if at > 0 then -1 else 1) }
			end
		end
	end
	return best, way
end

for _, id in (if ... then { ... } else { "Sandstone", "Foundry", "Metro", "Harbor", "Polar", "Caravan", "Yard", "Depot", "Roadside", "District", "Airfield", "Village", "School", "Market", "Hospital", "Dacha", "Mall", "Plant", "Front", "Parking", "Rooftop", "Courtyard", "Boomer", "Brat", "Brigada", "Cottage", "Range" }) do
	current = id
	local b = Source[id]()
	local list = {}
	for _, p in b.parts do
		if p.solid and p.t < 1 and p.name ~= "Barrier" and p.name ~= "Floor" and p.name ~= "Roof" and p.name ~= "Cornice" then
			p.ax = axes(p)
			p.rad = math.sqrt(p.s[1] ^ 2 + p.s[2] ^ 2 + p.s[3] ^ 2) / 2
			table.insert(list, p)
		end
	end
	local pairs_ = {}
	for i, a in list do
		for j = i + 1, #list do
			local c = list[j]
			if a.line == c.line and a.serial == c.serial or a.name == "Building" and c.name == "Building" then
				continue
			end
			local far = a.rad + c.rad
			if math.abs(a.p[1] - c.p[1]) > far or math.abs(a.p[3] - c.p[3]) > far then
				continue
			end
			local d, way = depth(a, c)
			if d > LIMIT then
				local A, C = (a.name or a.by) .. "@" .. a.line, (c.name or c.by) .. "@" .. c.line
				local key = A .. " / " .. C .. (if a.serial % 2 == 1 then a.serial else "") .. (if c.serial % 2 == 1 then c.serial else "")
				local w = pairs_[key]
				if not w or d > w.d then
					pairs_[key] = { d = d, a = A, c = C, at = c.p, way = way, s = a.s, q = c.s, m = a.p }
				end
			end
		end
	end
	local out = {}
	for _, w in pairs_ do
		table.insert(out, w)
	end
	table.sort(out, function(x, y)
		return x.d > y.d
	end)
	print("== " .. id .. " " .. #out)
	for _, w in out do
		print(("  %.1f  %s [%.0f %.1f %.0f]  <->  %s [%.0f %.1f %.0f]  (%.1f, %.1f, %.1f)"):format(w.d, w.a, w.s[1], w.s[2], w.s[3], w.c, w.q[1], w.q[2], w.q[3], w.at[1], w.at[2], w.at[3]))
	end
end
