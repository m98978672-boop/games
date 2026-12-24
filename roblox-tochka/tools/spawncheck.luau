--[[
	Проверка баз: видят ли точки появления друг друга и через сколько секунд бега
	враг впервые оказывается там, откуда базу видно. Запуск: luau tools/spawncheck.luau
]]
local Source = require("./maps")
local RUN, CELL = 16, 2

local function check(id: string)
	local b = Source[id]()
	local solid, base = {}, { SpawnT = {}, SpawnG = {} }
	for _, p in b.parts do
		if p.solid and p.t < 1 and p.p[2] + p.s[2] / 2 > 1 and p.p[2] - p.s[2] / 2 < 9 then
			local turned = if p.sh == "Cylinder" and p.r[3] == 90 then { p.s[2], p.s[1], p.s[3] } else p.s
			local a = math.rad(p.r[2])
			table.insert(solid, { x = p.p[1], z = p.p[3], lo = p.p[2] - turned[2] / 2, hi = p.p[2] + turned[2] / 2, hx = turned[1] / 2, hz = turned[3] / 2, c = math.cos(a), s = math.sin(a) })
		end
	end
	for _, m in b.markers do
		if base[m.kind] then
			table.insert(base[m.kind], { m.p[1], m.p[2] + 5, m.p[3] })
		end
	end
	-- луч между точками: проверка с каждой коробкой в её осях
	local function sees(p, q): boolean
		for _, o in solid do
			local dx, dz = q[1] - p[1], q[3] - p[3]
			local rx, rz = p[1] - o.x, p[3] - o.z
			local ox, oz = rx * o.c - rz * o.s, rx * o.s + rz * o.c
			local vx, vz = dx * o.c - dz * o.s, dx * o.s + dz * o.c
			local t0, t1 = 0, 1
			for _, axis in { { ox, vx, -o.hx, o.hx }, { oz, vz, -o.hz, o.hz }, { p[2], q[2] - p[2], o.lo, o.hi } } do
				if math.abs(axis[2]) < 1e-6 then
					if axis[1] < axis[3] or axis[1] > axis[4] then
						t0 = 2
					end
				else
					local a, c = (axis[3] - axis[1]) / axis[2], (axis[4] - axis[1]) / axis[2]
					t0, t1 = math.max(t0, math.min(a, c)), math.min(t1, math.max(a, c))
				end
			end
			if t0 <= t1 then
				return false
			end
		end
		return true
	end
	local function blocked(x, z): boolean
		for _, o in solid do
			if o.hi > 2.9 and o.lo < 5 then
				local rx, rz = x - o.x, z - o.z
				if math.abs(rx * o.c - rz * o.s) < o.hx + 0.9 and math.abs(rx * o.s + rz * o.c) < o.hz + 0.9 then
					return true
				end
			end
		end
		return false
	end
	local cross = 0
	for _, t in base.SpawnT do
		for _, g in base.SpawnG do
			cross += if sees(t, g) then 1 else 0
		end
	end
	local out = {}
	for _, pair in { { "SpawnT", "SpawnG" }, { "SpawnG", "SpawnT" } } do
		local home, foes = base[pair[1]], base[pair[2]]
		local from = foes[math.ceil(#foes / 2)]
		local queue, seen, head = { { from[1], from[3], 0 } }, {}, 1
		local first, spot = nil, nil
		while head <= #queue and not first do
			local n = queue[head]
			head += 1
			for _, h in home do
				if sees({ n[1], 5, n[2] }, h) then
					first, spot = n[3] * CELL / RUN, n
					break
				end
			end
			for _, d in { { CELL, 0 }, { -CELL, 0 }, { 0, CELL }, { 0, -CELL } } do
				local x, z = n[1] + d[1], n[2] + d[2]
				local key = x .. "," .. z
				if not seen[key] then
					seen[key] = true
					if not blocked(x, z) then
						table.insert(queue, { x, z, n[3] + 1 })
					end
				end
			end
		end
		table.insert(out, ("%s под огнём через %.1f с (%.0f, %.0f)"):format(pair[1], first or -1, if spot then spot[1] else 0, if spot then spot[2] else 0))
	end
	print(("%-10s прямых линий база-база: %d; %s"):format(id, cross, table.concat(out, "; ")))
	return cross
end

local bad = 0
for _, id in (if ... then { ... } else { "Sandstone", "Foundry", "Metro", "Harbor", "Polar", "Caravan", "Yard", "Depot", "Roadside", "District", "Airfield", "Village", "School", "Market", "Hospital", "Dacha", "Mall", "Plant", "Front", "Parking", "Rooftop", "Courtyard", "Boomer", "Brat", "Brigada", "Cottage" }) do
	bad += check(id)
end
print("проблемных линий: " .. bad)
