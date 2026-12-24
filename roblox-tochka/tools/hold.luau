--[[
	Опоры висящим деталям. Трубы, вывески, лампы и навесы, которые ни к чему не прикреплены, получают то,
	на чём держались бы в жизни: подвес к потолку, кронштейн к стене или стойку к полу — что ближе.
	hold.loose(parts) перечисляет висящие куски, hold.fix(parts) ставит опоры и возвращает их число.
]]
local hold = {}
local TOUCH = 0.12
local REACH = { up = 18, down = 9, side = 7 }

local function axes(p)
	local rx, ry, rz = math.rad(p.r[1]), math.rad(p.r[2]), math.rad(p.r[3])
	local cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
	return { { cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz }, { -cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz }, { sy, -sx * cy, cx * cy } }
end
local function dot(a, b)
	return a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
end
local function touch(a, b): boolean
	local d = { b.p.p[1] - a.p.p[1], b.p.p[2] - a.p.p[2], b.p.p[3] - a.p.p[3] }
	for _, set in { a.ax, b.ax } do
		for _, n in set do
			local reach = TOUCH
			for i = 1, 3 do
				reach += math.abs(dot(a.ax[i], n)) * a.p.s[i] / 2 + math.abs(dot(b.ax[i], n)) * b.p.s[i] / 2
			end
			if math.abs(dot(d, n)) > reach then
				return false
			end
		end
	end
	return true
end

-- Висящие куски и всё остальное
function hold.loose(parts)
	local list = {}
	for _, p in parts do
		if p.t < 1 then
			local e = { p = p, ax = axes(p), rad = { 0, 0, 0 } }
			for k = 1, 3 do
				for i = 1, 3 do
					e.rad[k] += math.abs(e.ax[i][k]) * p.s[i] / 2
				end
			end
			table.insert(list, e)
		end
	end
	table.sort(list, function(x, y)
		return x.p.p[1] - x.rad[1] < y.p.p[1] - y.rad[1]
	end)
	local root = {}
	for i in list do
		root[i] = i
	end
	local function find(i)
		while root[i] ~= i do
			root[i] = root[root[i]]
			i = root[i]
		end
		return i
	end
	for i, a in list do
		for j = i + 1, #list do
			local c = list[j]
			if c.p.p[1] - c.rad[1] > a.p.p[1] + a.rad[1] + TOUCH then
				break
			end
			if math.abs(a.p.p[2] - c.p.p[2]) < a.rad[2] + c.rad[2] + TOUCH and math.abs(a.p.p[3] - c.p.p[3]) < a.rad[3] + c.rad[3] + TOUCH and find(i) ~= find(j) and touch(a, c) then
				root[find(i)] = find(j)
			end
		end
	end
	local held, groups = {}, {}
	for i, e in list do
		local r = find(i)
		groups[r] = groups[r] or {}
		table.insert(groups[r], e)
		if e.p.name == "Floor" or e.p.name == "Building" or e.p.p[2] - e.rad[2] < 0.1 then
			held[r] = true
		end
	end
	local loose, firm = {}, {}
	for r, g in groups do
		if held[r] then
			table.move(g, 1, #g, #firm + 1, firm)
		else
			table.insert(loose, g)
		end
	end
	table.sort(loose, function(a, b)
		local p, q = a[1].p.p, b[1].p.p
		if p[1] ~= q[1] then
			return p[1] < q[1]
		elseif p[3] ~= q[3] then
			return p[3] < q[3]
		end
		return p[2] < q[2]
	end)
	return loose, firm
end

local function cast(from, dir, far, firm)
	local best
	for _, e in firm do
		local lo, hi = 0, far
		for k = 1, 3 do
			local n = e.ax[k]
			local o = (from[1] - e.p.p[1]) * n[1] + (from[2] - e.p.p[2]) * n[2] + (from[3] - e.p.p[3]) * n[3]
			local v, h = dot(dir, n), e.p.s[k] / 2
			if math.abs(v) < 1e-6 then
				if math.abs(o) > h then
					hi = -1
				end
			else
				local a, b = (-h - o) / v, (h - o) / v
				lo, hi = math.max(lo, math.min(a, b)), math.min(hi, math.max(a, b))
			end
			if hi < lo then
				break
			end
		end
		if hi >= lo and lo > 0 then
			far = lo
			best = lo
		end
	end
	return best
end

local WAYS = { { { 0, 1, 0 }, "up", 1 }, { { 0, -1, 0 }, "down", 1.6 }, { { 1, 0, 0 }, "side", 1 }, { { -1, 0, 0 }, "side", 1 }, { { 0, 0, 1 }, "side", 1 }, { { 0, 0, -1 }, "side", 1 } }

function hold.fix(parts)
	local added = 0
	for _ = 1, 4 do
		local loose, firm = hold.loose(parts)
		if #loose == 0 then
			break
		end
		local before = added
		for _, g in loose do
			local main = g[1]
			for _, e in g do
				if e.p.s[1] * e.p.s[2] * e.p.s[3] > main.p.s[1] * main.p.s[2] * main.p.s[3] then
					main = e
				end
			end
			-- самая длинная сторона, лежащая почти горизонтально
			local long, len = nil, 2.4
			for k = 1, 3 do
				if math.abs(main.ax[k][2]) < 0.5 and main.p.s[k] > len then
					long, len = main.ax[k], main.p.s[k]
				end
			end
			local n = if long then math.clamp(math.floor(len / 20) + 1, 2, 12) else 1
			local best
			for _, way in WAYS do
				local rods, sum = {}, 0
				if long and math.abs(dot(way[1], long)) > 0.7 then
					continue
				end
				for i = 1, n do
					local at = if n == 1 then 0 else ((i - 1) / (n - 1) - 0.5) * len * 0.84
					local from = table.clone(main.p.p)
					if long then
						for k = 1, 3 do
							from[k] += long[k] * at
						end
					end
					local far = cast(from, way[1], REACH[way[2]] , firm)
					if far then
						table.insert(rods, { from, far })
						sum += far
					end
				end
				if #rods > 0 then
					local cost = sum / #rods * way[3] + (n - #rods) / n * 20
					if not best or cost < best.cost then
						best = { cost = cost, rods = rods, dir = way[1] }
					end
				end
			end
			if long and (not best or best.cost > 8) then -- провод или балка: дотянуть концы до стен
				for _, s in { -1, 1 } do
					local dir = { long[1] * s, 0, long[3] * s }
					if math.abs(dir[1]) < 0.999 and math.abs(dir[3]) < 0.999 then
						break
					end
					dir = { math.round(dir[1]), 0, math.round(dir[3]) }
					local from = table.clone(main.p.p)
					for k = 1, 3 do
						from[k] += dir[k] * len / 2
					end
					local far = cast(from, dir, 40, firm)
					if far then
						best = if best and best.ends then best else { ends = {}, rods = {}, dir = dir }
						table.insert(best.ends, { from, far, dir })
					end
				end
			end
			if best then
				if best.ends then
					best.rods = best.ends
				end
				local thick = if best.ends then math.min(main.p.s[2], 0.3) elseif len > 12 then 0.3 else 0.16
				for _, r in best.rods do
					local from, far, d = r[1], r[2] + 0.06, r[3] or best.dir
					added += 1
					table.insert(parts, {
						s = { if d[1] ~= 0 then far else thick, if d[2] ~= 0 then far else thick, if d[3] ~= 0 then far else thick },
						p = { from[1] + d[1] * far / 2, from[2] + d[2] * far / 2, from[3] + d[3] * far / 2 },
						r = { 0, 0, 0 },
						c = { 46, 48, 52 },
						m = "Metal",
						t = 0,
						sh = "Block",
						solid = false,
						shadow = false,
					})
				end
			end
		end
		if added == before then
			break
		end
	end
	return added
end

return hold
