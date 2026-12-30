--!strict
-- World Fronts: 2006 — Shared/Utilities.lua
local Utilities = {}

function Utilities.clamp(v: number, lo: number, hi: number): number
	if v < lo then return lo end
	if v > hi then return hi end
	return v
end

function Utilities.lerp(a: number, b: number, t: number): number
	return a + (b - a) * t
end

function Utilities.copyBag(bag: { [string]: number }): { [string]: number }
	local out: { [string]: number } = {}
	for k, v in pairs(bag) do out[k] = v end
	return out
end

function Utilities.deepCopy(t: any): any
	if type(t) ~= "table" then return t end
	local out: any = {}
	for k, v in pairs(t) do
		out[k] = Utilities.deepCopy(v)
	end
	return out
end

function Utilities.distance2D(a: Vector3, b: Vector3): number
	local dx = a.X - b.X
	local dz = a.Z - b.Z
	return math.sqrt(dx * dx + dz * dz)
end

-- BFS по графу соседей. graph: {[id]: {ids}}. Возвращает путь {from,...,to} или {}.
function Utilities.findPath(graph: { [number]: { number } }, from: number, to: number): { number }
	if from == to then return { from } end
	local prev: { [number]: number? } = { [from] = nil }
	local queue: { number } = { from }
	local head = 1
	while head <= #queue do
		local cur = queue[head]
		head += 1
		local nbrs = graph[cur]
		if nbrs then
			for _, n in ipairs(nbrs) do
				if prev[n] == nil and n ~= from then
					prev[n] = cur
					if n == to then
						local path: { number } = { to }
						local p: number? = cur
						while p ~= nil do
							table.insert(path, 1, p)
							p = prev[p]
						end
						return path
					end
					table.insert(queue, n)
				end
			end
		end
	end
	return {}
end

function Utilities.isNeighbor(graph: { [number]: { number } }, a: number, b: number): boolean
	local nbrs = graph[a]
	if not nbrs then return false end
	for _, n in ipairs(nbrs) do
		if n == b then return true end
	end
	return false
end

function Utilities.sumCounts(counts: { [string]: number }): number
	local s = 0
	for _, v in pairs(counts) do s += v end
	return s
end

function Utilities.formatInt(n: number): string
	local neg = n < 0
	n = math.abs(math.floor(n + 0.5))
	local s = tostring(n)
	local out = ""
	while #s > 3 do
		out = "," .. string.sub(s, -3) .. out
		s = string.sub(s, 1, #s - 3)
	end
	out = s .. out
	if neg then out = "-" .. out end
	return out
end

function Utilities.now(): number
	return os.time()
end

function Utilities.newId(prefix: string): string
	return prefix .. "_" .. tostring(math.random(1, 999999)) .. "_" .. tostring(os.time() % 100000)
end

return Utilities
