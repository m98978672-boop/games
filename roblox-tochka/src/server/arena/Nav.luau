--!optimize 2
--[[
	Навигация ботов. При загрузке карты по её деталям считается сетка проходимости: где можно
	стоять, насколько далеко стена и куда с этой клетки шагнуть. Лучи и PathfindingService не нужны,
	поэтому маршрут есть всегда, если до места вообще можно дойти, и он не прижимается к стенам.

	Nav.path   — маршрут A*. У каждого бота свой «вкус» (seed), поэтому отряд не идёт гуськом.
	Nav.cover  — ближайшее укрытие от врага и место рядом, откуда из него можно выглянуть.
	Nav.flat   — можно ли пройти по прямой, не задев угла.
	Расчёт режется на куски: за кадр просматривается не больше SLICE клеток.
]]
local Nav = {}

local RADIUS = 0.95 -- полуширина бойца; от стен дальше держит WALL_COST
local HEIGHT = 5.2
local STEP_UP = 1.35 -- на такую ступеньку боец поднимается без прыжка
local STEP_DOWN = 6
local BUCKET = 4
local SLICE = 1400
local WALL_COST = { 16, 6, 2, 0, 0 } -- чем ближе стена, тем дороже клетка

local cell = 1
local px: { number }, py: { number }, pz: { number } = {}, {}, {}
local adj: { number } = {} -- по восемь соседей на клетку, 0 — прохода нет
local wide: { number } = {} -- сколько клеток до стены, 1…5
local at: { [number]: { number } } = {} -- ключ клетки → номера этажей в ней
local total = 0
local token = {}
Nav.ready = false

local DX = { 1, -1, 0, 0, 1, 1, -1, -1 }
local DZ = { 0, 0, 1, -1, 1, -1, 1, -1 }
local STEP_COST = { 10, 10, 10, 10, 14, 14, 14, 14 }
-- какие прямые соседи должны быть свободны, чтобы срезать по диагонали
local NEED = { [5] = { 1, 3 }, [6] = { 1, 4 }, [7] = { 2, 3 }, [8] = { 2, 4 } }

local function keyOf(i: number, j: number): number
	return i * 65536 + j
end

-- Построение ---------------------------------------------------------------------------

local function collect(model: Instance)
	local buckets: { [number]: { any } } = {}
	for _, d in model:GetDescendants() do
		if d:IsA("BasePart") and d.CanCollide then
			local cf, s = d.CFrame, d.Size
			local r, u, l = cf.RightVector, cf.UpVector, cf.LookVector
			local hx, hy, hz = s.X / 2, s.Y / 2, s.Z / 2
			local ex = math.abs(r.X) * hx + math.abs(u.X) * hy + math.abs(l.X) * hz
			local ez = math.abs(r.Z) * hx + math.abs(u.Z) * hy + math.abs(l.Z) * hz
			local ey = math.abs(r.Y) * hx + math.abs(u.Y) * hy + math.abs(l.Y) * hz
			local p = cf.Position
			local b = { x = p.X, y = p.Y, z = p.Z, axes = { { r.X, r.Y, r.Z, hx }, { u.X, u.Y, u.Z, hy }, { l.X, l.Y, l.Z, hz } }, top = p.Y + ey, low = p.Y - ey }
			for i = math.floor((p.X - ex - RADIUS) / BUCKET), math.floor((p.X + ex + RADIUS) / BUCKET) do
				for j = math.floor((p.Z - ez - RADIUS) / BUCKET), math.floor((p.Z + ez + RADIUS) / BUCKET) do
					local k = keyOf(i, j)
					local list = buckets[k]
					if not list then
						list = {}
						buckets[k] = list
					end
					table.insert(list, b)
				end
			end
		end
	end
	return buckets
end

-- Отрезок вертикали над точкой, который занимает деталь (расширенная на grow вбок)
local function span(b, x: number, z: number, grow: number): (number?, number?)
	local ox, oz = x - b.x, z - b.z
	local t0, t1 = -1e6, 1e6
	for _, a in b.axes do
		local o, d = ox * a[1] + oz * a[3], a[2]
		local h = a[4] + grow * (1 - math.abs(d))
		if math.abs(d) < 0.02 then
			if math.abs(o) > h then
				return nil, nil
			end
		else
			local u, v = (-h - o) / d, (h - o) / d
			if u > v then
				u, v = v, u
			end
			t0, t1 = math.max(t0, u), math.min(t1, v)
			if t0 > t1 then
				return nil, nil
			end
		end
	end
	return b.y + t0, b.y + t1
end

-- Где в этой клетке можно стоять
local function levels(buckets, i: number, j: number): { number }
	local x, z = i * cell, j * cell
	local near = buckets[keyOf(math.floor(x / BUCKET), math.floor(z / BUCKET))]
	local out = {}
	if not near then
		return out
	end
	local tops, lows, highs = {}, {}, {}
	for _, b in near do
		local _, top = span(b, x, z, 0)
		if top then
			table.insert(tops, top)
		end
		local low, high = span(b, x, z, RADIUS)
		if low then
			table.insert(lows, low)
			table.insert(highs, high)
		end
	end
	for _, top in tops do
		local free = true
		for n = 1, #lows do
			if highs[n] > top + STEP_UP + 0.1 and lows[n] < top + HEIGHT then
				free = false
				break
			end
		end
		if free then
			table.insert(out, top)
		end
	end
	table.sort(out)
	-- ступенька поверх пола перекрывает его
	for n = #out - 1, 1, -1 do
		if out[n + 1] - out[n] < STEP_UP + 0.1 then
			table.remove(out, n)
		end
	end
	return out
end

-- seeds — точки, от которых карта «заливается»: недостижимые места в сетку не попадают
function Nav.build(model: Instance, seeds: { Vector3 }, size: number?)
	local mine = {}
	token = mine
	Nav.ready = false
	cell = size or 1
	table.clear(px)
	table.clear(py)
	table.clear(pz)
	table.clear(adj)
	table.clear(wide)
	table.clear(at)
	total = 0
	local buckets = collect(model)
	local floors: { [number]: { number } } = {}
	local ids: { [number]: { number } } = {} -- номера клеток на тех же местах, что и этажи
	local function floorsOf(i, j)
		local k = keyOf(i, j)
		local list = floors[k]
		if not list then
			list = levels(buckets, i, j)
			floors[k] = list
			ids[k] = table.create(#list, 0)
		end
		return list, ids[k]
	end
	local queue: { number } = {}
	local ci: { number }, cj: { number } = {}, {}
	local function node(i, j, n, list, idList): number
		local id = idList[n]
		if id == 0 then
			total += 1
			id = total
			idList[n] = id
			px[id], py[id], pz[id], ci[id], cj[id] = i * cell, list[n], j * cell, i, j
			table.insert(queue, id)
		end
		return id
	end
	for _, seed in seeds do
		local i, j = math.round(seed.X / cell), math.round(seed.Z / cell)
		local list, idList = floorsOf(i, j)
		for n, y in list do
			if math.abs(y - seed.Y) < 4 then
				node(i, j, n, list, idList)
			end
		end
	end
	local head = 1
	while head <= #queue do
		local id = queue[head]
		head += 1
		local base = (id - 1) * 8
		local y = py[id]
		for d = 1, 8 do
			adj[base + d] = 0
			local need = NEED[d]
			if need and (adj[base + need[1]] == 0 or adj[base + need[2]] == 0) then
				continue
			end
			local i, j = ci[id] + DX[d], cj[id] + DZ[d]
			local list, idList = floorsOf(i, j)
			local best, gap = 0, math.huge
			for n, other in list do
				local dy = other - y
				if dy <= STEP_UP * (if need then 1 else cell) and dy > -STEP_DOWN and math.abs(dy) < gap then
					best, gap = n, math.abs(dy)
				end
			end
			if best > 0 then
				adj[base + d] = node(i, j, best, list, idList)
			end
		end
		if head % 700 == 0 then
			task.wait()
			if token ~= mine then
				return
			end
		end
	end
	-- удалённость от стен: волна от клеток, у которых нет соседа
	local wave = {}
	for id = 1, total do
		local base = (id - 1) * 8
		local edge = false
		for d = 1, 8 do
			local to = adj[base + d]
			if to == 0 or py[to] < py[id] - STEP_UP then
				edge = true
				break
			end
		end
		wide[id] = if edge then 1 else 5
		if edge then
			table.insert(wave, id)
		end
	end
	local n = 1
	while n <= #wave do
		local id = wave[n]
		n += 1
		local w = wide[id] + 1
		if w < 5 then
			for d = 1, 4 do
				local to = adj[(id - 1) * 8 + d]
				if to ~= 0 and wide[to] > w then
					wide[to] = w
					table.insert(wave, to)
				end
			end
		end
	end
	for id = 1, total do
		local k = keyOf(ci[id], cj[id])
		local list = at[k]
		if list then
			table.insert(list, id)
		else
			at[k] = { id }
		end
	end
	Nav.ready = true
end

function Nav.clear()
	token = {}
	Nav.ready = false
	total = 0
	table.clear(at)
end

function Nav.size(): number
	return total
end

-- Пола здесь больше нет: клетки в круге на высоте от low до high выпадают из сетки, маршруты идут в обход
function Nav.shut(pos: Vector3, reach: number, low: number, high: number)
	if not Nav.ready then
		return
	end
	local i, j, n = math.round(pos.X / cell), math.round(pos.Z / cell), math.ceil(reach / cell)
	local dead = {}
	for a = -n, n do
		for b = -n, n do
			local list = at[keyOf(i + a, j + b)]
			for k = if list and (a * a + b * b) * cell * cell <= (reach + cell) ^ 2 then #list else 0, 1, -1 do
				local id = list[k]
				if py[id] >= low and py[id] <= high then
					dead[id] = true
					table.remove(list, k)
				end
			end
		end
	end
	if not next(dead) then
		return
	end
	for a = -n - 1, n + 1 do
		for b = -n - 1, n + 1 do
			for _, id in at[keyOf(i + a, j + b)] or {} do
				local base = (id - 1) * 8
				for d = 1, 8 do
					if dead[adj[base + d]] then
						adj[base + d], wide[id] = 0, 1
					end
				end
			end
		end
	end
	for id in dead do
		for d = 1, 8 do
			adj[(id - 1) * 8 + d] = 0
		end
		py[id] = -1e4 -- случайную точку здесь больше не выберут, см. Nav.random
	end
end

-- Есть ли рядом клетка, где можно стоять, на высоте от low до high
function Nav.near(pos: Vector3, reach: number, low: number, high: number): boolean
	if not Nav.ready then
		return false
	end
	local i, j, n = math.round(pos.X / cell), math.round(pos.Z / cell), math.ceil(reach / cell)
	for a = -n, n do
		for b = -n, n do
			for _, id in at[keyOf(i + a, j + b)] or {} do
				if py[id] >= low and py[id] <= high then
					return true
				end
			end
		end
	end
	return false
end

-- Поиск клетки ---------------------------------------------------------------------------

-- Клетка под точкой; если там стена — ближайшая рядом. feet — высота подошв
function Nav.node(pos: Vector3, feet: number?, reach: number?): number?
	if not Nav.ready then
		return nil
	end
	local i, j, y = math.round(pos.X / cell), math.round(pos.Z / cell), feet or pos.Y - 3
	local best, bestScore = nil, math.huge
	for ring = 0, math.ceil((reach or 6) / cell) do
		if best and ring * cell > bestScore then
			break
		end
		for a = -ring, ring do
			for b = -ring, ring do
				if math.max(math.abs(a), math.abs(b)) == ring then
					local list = at[keyOf(i + a, j + b)]
					if list then
						for _, id in list do
							local dy = math.abs(py[id] - y)
							local score = math.sqrt(a * a + b * b) * cell + (if dy > 1.6 then dy * 2 else 0)
							if score < bestScore then
								best, bestScore = id, score
							end
						end
					end
				end
			end
		end
	end
	return best
end

function Nav.pos(id: number): Vector3
	return Vector3.new(px[id], py[id], pz[id])
end

-- Случайная клетка, до которой можно дойти. gap — насколько далеко от стен
function Nav.random(gap: number?): Vector3?
	if not Nav.ready then
		return nil
	end
	for _ = 1, 12 do
		local id = math.random(1, total)
		if wide[id] >= (gap or 2) and py[id] > -9000 then
			return Nav.pos(id)
		end
	end
	local id = math.random(1, total)
	return if py[id] > -9000 then Nav.pos(id) else nil
end

-- Прямая по сетке от клетки a до клетки b: все клетки на ней не ближе gap к стене
local function straight(a: number, b: number, gap: number): boolean
	local x, z = px[a], pz[a]
	local dx, dz = px[b] - x, pz[b] - z
	local steps = math.ceil(math.max(math.abs(dx), math.abs(dz)) / cell * 2)
	local id = a
	local i, j = math.round(x / cell), math.round(z / cell)
	for n = 1, steps do
		local k = n / steps
		local ni, nj = math.round((x + dx * k) / cell), math.round((z + dz * k) / cell)
		if ni ~= i or nj ~= j then
			local di, dj = ni - i, nj - j
			local d = if dj == 0 then (if di > 0 then 1 else 2) elseif di == 0 then (if dj > 0 then 3 else 4) elseif di > 0 then (if dj > 0 then 5 else 6) else (if dj > 0 then 7 else 8)
			local to = adj[(id - 1) * 8 + d]
			if to == 0 or wide[to] < gap or py[to] < py[id] - STEP_UP then
				return false
			end
			id, i, j = to, ni, nj
		end
	end
	return id == b
end

-- Можно ли пройти по прямой между двумя точками мира (y — центр бойца)
function Nav.flat(from: Vector3, to: Vector3, gap: number?): boolean
	local a, b = Nav.node(from, nil, 2), Nav.node(to, nil, 1.5)
	return a ~= nil and b ~= nil and straight(a, b, gap or 1)
end

-- Маршрут ------------------------------------------------------------------------------------

local cost: { number } = {}
local came: { number } = {}
local stamp: { number } = {}
local shut: { number } = {}
local round = 0
local busy = false

local function smooth(list: { number }): { Vector3 }
	local out = {}
	local i = 1
	while i < #list do
		local far = i + 1
		local jump = 4
		while far < #list do
			local try = math.min(#list, far + jump)
			local gap = math.min(2, wide[list[i]], wide[list[try]])
			if straight(list[i], list[try], gap) then
				far = try
			elseif jump > 1 then
				jump = 1
			else
				break
			end
		end
		-- спуск и подъём обходим по клеткам: на ступеньке срезать нельзя
		table.insert(out, Nav.pos(list[far]))
		i = far
	end
	if #out == 0 then
		out[1] = Nav.pos(list[1])
	end
	return out
end

export type Trip = { seed: number?, avoid: { { pos: Vector3, reach: number, cost: number } }?, alive: (() -> boolean)? }

-- Вызывать из отдельного потока: на длинном пути функция ждёт следующих кадров
function Nav.path(from: Vector3, to: Vector3, trip: Trip?): { Vector3 }?
	while busy do
		task.wait()
	end
	local o: Trip = trip or {}
	if o.alive and not o.alive() then
		return nil
	end
	local start, goal = Nav.node(from, nil, 8), Nav.node(to, nil, 10)
	if not start or not goal then
		return nil
	end
	if start == goal then
		return { Nav.pos(goal) }
	end
	busy = true
	local mine = token
	round += 1
	local now = round
	local gx, gz = px[goal], pz[goal]
	local seed = o.seed or 0
	local avoid = o.avoid
	local taste: { [number]: number } = {}
	local open: { [number]: { number } } = {}
	local function guess(id: number): number
		local a, b = math.abs(px[id] - gx) / cell, math.abs(pz[id] - gz) / cell
		return math.floor(math.max(a, b) * 10 + math.min(a, b) * 4)
	end
	cost[start], came[start], stamp[start] = 0, 0, now
	local f = guess(start)
	open[f] = { start }
	local waiting, seen, found = 1, 0, false
	while waiting > 0 do
		local list = open[f]
		if not list or #list == 0 then
			f += 1
			continue
		end
		local id = table.remove(list) :: number
		waiting -= 1
		if shut[id] == now then
			continue
		end
		shut[id] = now
		if id == goal then
			found = true
			break
		end
		seen += 1
		if seen % SLICE == 0 then
			task.wait()
			if token ~= mine then
				busy = false
				return nil
			end
		end
		local base, g = (id - 1) * 8, cost[id]
		for d = 1, 8 do
			local next = adj[base + d]
			if next ~= 0 and shut[next] ~= now then
				local c = g + STEP_COST[d] + WALL_COST[wide[next]]
				if py[next] < py[id] - STEP_UP then
					c += 25
				end
				if seed > 0 then
					-- районы карты каждый бот оценивает по-своему: одному ближе переулок, другому площадь
					local qx, qz = px[next] // 14, pz[next] // 14
					local key = qx * 8192 + qz
					local add = taste[key]
					if not add then
						local h = math.sin(qx * 12.9 + qz * 78.2 + seed) * 4375.5
						add = math.floor((h - math.floor(h)) * 9)
						taste[key] = add
					end
					c += add
				end
				if avoid then
					for _, a in avoid do
						local dx, dz = px[next] - a.pos.X, pz[next] - a.pos.Z
						if dx * dx + dz * dz < a.reach * a.reach then
							c += a.cost
						end
					end
				end
				if stamp[next] ~= now or c < cost[next] then
					cost[next], came[next], stamp[next] = c, id, now
					local b = c + guess(next)
					if b < f then
						b = f
					end
					local bucket = open[b]
					if bucket then
						table.insert(bucket, next)
					else
						open[b] = { next }
					end
					waiting += 1
				end
			end
		end
	end
	local out = nil
	if found then
		local list = {}
		local id = goal
		while id ~= 0 do
			table.insert(list, id)
			id = came[id]
		end
		for a = 1, #list // 2 do
			list[a], list[#list + 1 - a] = list[#list + 1 - a], list[a]
		end
		out = smooth(list)
	end
	busy = false
	return out
end

-- Укрытия --------------------------------------------------------------------------------------

export type Cover = { hide: Vector3, peek: Vector3?, way: { Vector3 }, cost: number }

--[[
	Обходит клетки вокруг бойца в порядке удаления и ищет ту, которую враг не видит.
	hidden(pos) — закрыта ли точка от врага: луч бросает вызывающий.
	toward — куда бот в итоге идёт: из двух укрытий берётся то, что ближе к цели.
]]
function Nav.cover(from: Vector3, reach: number, hidden: (Vector3) -> boolean, toward: Vector3?, away: Vector3?): Cover?
	local start = Nav.node(from, nil, 4)
	if not start then
		return nil
	end
	local queue, parent, dist = { start }, { [start] = 0 }, { [start] = 0 }
	local head, rays = 1, 0
	local best: any, bestScore = nil, math.huge
	local limit = reach / cell
	local home = if toward then Vector3.new(from.X - toward.X, 0, from.Z - toward.Z).Magnitude else 0
	while head <= #queue and rays < 34 do
		local id = queue[head]
		head += 1
		local steps = dist[id]
		if best and steps * cell > bestScore + 6 then
			break
		end
		-- укрытие — это клетка у стены; проверяем их вразбивку, лучи не бесплатны
		if wide[id] <= 2 and (steps < 4 or (id * 7) % 3 == 0) then
			local pos = Nav.pos(id)
			rays += 1
			if hidden(pos) then
				local score = steps * cell
				if toward then
					score += (Vector3.new(pos.X - toward.X, 0, pos.Z - toward.Z).Magnitude - home) * 0.8
				end
				if away then
					score += math.max(0, 16 - Vector3.new(pos.X - away.X, 0, pos.Z - away.Z).Magnitude) * 1.5
				end
				if score < bestScore then
					best, bestScore = id, score
				end
			end
		end
		if steps < limit then
			for d = 1, 4 do
				local to = adj[(id - 1) * 8 + d]
				if to ~= 0 and not parent[to] then
					parent[to], dist[to] = id, steps + 1
					table.insert(queue, to)
				end
			end
		end
	end
	if not best then
		return nil
	end
	-- откуда выглянуть: ближайшая открытая клетка рядом с укрытием
	local peek = nil
	for ring = 1, 3 do
		for d = 1, 8 do
			local id = best
			for _ = 1, math.ceil(ring / cell) do
				id = if id ~= 0 then adj[(id - 1) * 8 + d] else 0
			end
			if id ~= 0 and math.abs(py[id] - py[best]) < 1 and not hidden(Nav.pos(id)) then
				peek = Nav.pos(id)
				break
			end
		end
		if peek then
			break
		end
	end
	local list = {}
	local id = best
	while id ~= 0 do
		table.insert(list, 1, id)
		id = parent[id]
	end
	return { hide = Nav.pos(best), peek = peek, way = smooth(list), cost = dist[best] * cell }
end

return Nav
