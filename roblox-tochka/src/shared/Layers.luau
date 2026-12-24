--[[
	Грани в одной плоскости мерцают («текстуры внахлёст»). У карт их разводит tools/settle.luau при сборке,
	а у мелких моделей (оружие) — этот модуль: меньшая деталь чуть выступает над большей.
	Деталь: { size = Vector3, cf = CFrame, shape = "Block" | "Cylinder" }.
]]
local Layers = {}

local AXES = { Vector3.xAxis, Vector3.yAxis, Vector3.zAxis }
local function pick(v: Vector3, k: number): number
	return if k == 1 then v.X elseif k == 2 then v.Y else v.Z
end

local function faces(parts: { any }): { any }
	local out = {}
	for _, p in parts do
		for k = 1, 3 do
			if p.shape == "Cylinder" and k ~= 1 then
				continue
			end
			local a, b = k % 3 + 1, (k + 1) % 3 + 1
			for s = -1, 1, 2 do
				local n = p.cf:VectorToWorldSpace(AXES[k] * s)
				local c = p.cf.Position + n * pick(p.size, k) / 2
				table.insert(out, { p = p, k = k, s = s, n = n, c = c, d = n:Dot(c), u = p.cf:VectorToWorldSpace(AXES[a]), v = p.cf:VectorToWorldSpace(AXES[b]), hu = pick(p.size, a) / 2, hv = pick(p.size, b) / 2 })
			end
		end
	end
	return out
end

local function cover(a: any, b: any): number
	local d, least = b.c - a.c, math.huge
	for _, e in { a.u, a.v, b.u, b.v } do
		local ra = math.abs(a.u:Dot(e)) * a.hu + math.abs(a.v:Dot(e)) * a.hv
		local rb = math.abs(b.u:Dot(e)) * b.hu + math.abs(b.v:Dot(e)) * b.hv
		least = math.min(least, ra + rb - math.abs(d:Dot(e)))
	end
	return least
end

-- Пары граней, которые мерцают: gap — какой зазор уже различим
function Layers.find(parts: { any }, gap: number): { any }
	local list, out = faces(parts), {}
	for i, f in list do
		for j = i + 1, #list do
			local g = list[j]
			if f.p ~= g.p and math.abs(f.d - g.d) < gap * 0.8 and f.n:Dot(g.n) > 0.9998 and cover(f, g) > gap then
				table.insert(out, { f, g })
			end
		end
	end
	return out
end

function Layers.settle(parts: { any }, gap: number)
	for _ = 1, 12 do
		local bad = Layers.find(parts, gap)
		if #bad == 0 then
			return
		end
		local done = {}
		for _, pair in bad do
			local f, g = pair[1], pair[2]
			local low = if f.hu * f.hv <= g.hu * g.hv then f else g
			local other = if low == f then g else f
			local key = low.p
			if not done[key] then
				done[key] = true
				local by = other.d + gap - low.d
				low.p.size += AXES[low.k] * by
				low.p.cf *= CFrame.new(AXES[low.k] * low.s * by / 2)
			end
		end
	end
end

return Layers
