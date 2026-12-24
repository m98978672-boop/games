--[[
	Две поверхности в одной плоскости мерцают: видеокарта не знает, какая ближе («текстуры внахлёст»).
	Здесь такие грани разводятся: меньшая деталь выступает наружу на GAP, поверх неё следующая — ещё на GAP.
	settle.fix(parts) двигает грани, settle.find(parts) только перечисляет, что осталось.
]]
local settle = {}
local GAP = 0.035 -- меньше издалека уже не различить
local CELL = 24

local function axes(p)
	local rx, ry, rz = math.rad(p.r[1]), math.rad(p.r[2]), math.rad(p.r[3])
	local cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
	return { { cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz }, { -cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz }, { sy, -sx * cy, cx * cy } }
end
local function dot(a, b)
	return a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
end

-- Видимые плоские грани
local function facesOf(parts)
	local out = {}
	for i, p in parts do
		if p.t >= 1 and not p.text or p.name == "Barrier" or p.sh == "Ball" then
			continue
		end
		local ax = axes(p)
		for k = 1, 3 do
			if p.sh == "Cylinder" and k ~= 1 or p.sh == "Wedge" and k ~= 1 then
				continue
			end
			local u, v = k % 3 + 1, (k + 1) % 3 + 1
			for _, s in { -1, 1 } do
				local n = { ax[k][1] * s, ax[k][2] * s, ax[k][3] * s }
				local c = { p.p[1] + n[1] * p.s[k] / 2, p.p[2] + n[2] * p.s[k] / 2, p.p[3] + n[3] * p.s[k] / 2 }
				if n[2] < -0.9 and c[2] < 3 then
					continue -- низ у самой земли никто не увидит
				end
				table.insert(out, { p = p, id = i, k = k, n = n, c = c, d = dot(n, c), u = ax[u], v = ax[v], hu = p.s[u] / 2, hv = p.s[v] / 2, area = p.s[u] * p.s[v], move = 0 })
			end
		end
	end
	return out
end

-- Насколько грани накрывают друг друга, в стадах по самой узкой стороне
local function cover(a, b)
	local d = { b.c[1] - a.c[1], b.c[2] - a.c[2], b.c[3] - a.c[3] }
	local least = math.huge
	for _, e in { a.u, a.v, b.u, b.v } do
		local ra = math.abs(dot(a.u, e)) * a.hu + math.abs(dot(a.v, e)) * a.hv
		local rb = math.abs(dot(b.u, e)) * b.hu + math.abs(dot(b.v, e)) * b.hv
		least = math.min(least, ra + rb - math.abs(dot(d, e)))
	end
	return least
end

local function neighbours(list)
	local grid = {}
	for i, f in list do
		local ex = math.abs(f.u[1]) * f.hu + math.abs(f.v[1]) * f.hv
		local ez = math.abs(f.u[3]) * f.hu + math.abs(f.v[3]) * f.hv
		for x = (f.c[1] - ex) // CELL, (f.c[1] + ex) // CELL do
			for z = (f.c[3] - ez) // CELL, (f.c[3] + ez) // CELL do
				local key = x * 10000 + z
				grid[key] = grid[key] or {}
				table.insert(grid[key], i)
			end
		end
	end
	local near = {}
	for i in list do
		near[i] = {}
	end
	for _, ids in grid do
		for a = 1, #ids do
			local f = list[ids[a]]
			for b = a + 1, #ids do
				local g = list[ids[b]]
				-- запас: соседние грани тоже могут подвинуться
				if f.p ~= g.p and dot(f.n, g.n) > 0.9998 and math.abs(f.d - g.d) < 0.6 and not near[ids[a]][ids[b]] and cover(f, g) > 0.06 then
					near[ids[a]][ids[b]], near[ids[b]][ids[a]] = true, true
				end
			end
		end
	end
	return near
end

function settle.find(parts)
	local list, out = facesOf(parts), {}
	for i, others in neighbours(list) do
		for j in others do
			if i < j and math.abs(list[i].d - list[j].d) < GAP - 0.006 then
				table.insert(out, { list[i], list[j] })
			end
		end
	end
	return out
end

local function pass(parts)
	local list = facesOf(parts)
	local near = neighbours(list)
	local order = {}
	for i in list do
		order[i] = i
	end
	table.sort(order, function(a, b)
		if list[a].area ~= list[b].area then
			return list[a].area > list[b].area -- крупное стоит на месте, мелкое ложится сверху
		end
		return a < b
	end)
	local done = {}
	local moved = 0
	for _, i in order do
		local f = list[i]
		local at, again = f.d, true
		while again do
			again = false
			for j in near[i] do
				if done[j] and math.abs(at - list[j].d) < GAP - 0.005 then
					at = list[j].d + GAP
					again = true
				end
			end
		end
		done[i] = true
		if at > f.d then
			local by = at - f.d
			f.d = at
			f.p.s[f.k] += by
			for a = 1, 3 do
				f.p.p[a] += f.n[a] * by / 2
			end
			moved += 1
		end
	end
	return moved
end

-- Подвинутая грань меняет размер соседних, поэтому проходов несколько
function settle.fix(parts)
	local moved = 0
	for _ = 1, 8 do
		local n = pass(parts)
		moved += n
		if n == 0 then
			break
		end
	end
	return moved
end

return settle
