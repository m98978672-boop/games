--[[
	Сколько на карте тяг, у которых есть что держать. Проверка та же,
	что и на сервере (Breach.scanRods): металл, сечение до 0.42 студа,
	длина от 1 студа, прикреплена. Заодно смотрим, найдётся ли рядом с
	концом тяги деталь большего объёма — если нет, связь мёртвая, и
	фичта на этой карте не работает.
	Запуск: luau tools/supports.luau
]]
local Maps = require("./maps")
local ROD, HEAVYD = 0.42, 90

local function vol(s)
	return s[1] * s[2] * s[3]
end

local function audit(id: string)
	local b = (Maps :: any)[id]()
	local rods, pieces = {}, {}
	for _, p in b.parts do
		local long = math.max(p.s[1], p.s[2], p.s[3])
		local thin = math.min(p.s[1], p.s[2], p.s[3])
		if p.m == "Metal" and thin <= ROD and long >= 1 and vol(p.s) <= 6 then
			table.insert(rods, p)
		end
		if p.solid and thin > ROD and vol(p.s) <= HEAVYD and long <= 14 then
			table.insert(pieces, p)
		end
	end
	local tied = 0
	for _, r in rods do
		for _, q in pieces do
			local dx, dy, dz = q.p[1] - r.p[1], q.p[2] - r.p[2], q.p[3] - r.p[3]
			local reach = math.max(r.s[1], r.s[2], r.s[3]) / 2 + 1.9
			if math.abs(dx) < reach + q.s[1] / 2 and math.abs(dy) < reach + q.s[2] / 2 and math.abs(dz) < reach + q.s[3] / 2 then
				tied += 1
				break
			end
		end
	end
	print((("%-10s тяг %3d, из них с деталью %3d"):format(id, #rods, tied)))
	return #rods, tied
end

local ids = {}
for id in (Maps :: any) do
	ids[#ids + 1] = id
end
table.sort(ids)
local allRods, allTied = 0, 0
for _, id in ids do
	local a, b = audit(id)
	allRods += a
	allTied += b
end
print(("всего тяг %d, привязанных %d"):format(allRods, allTied))
