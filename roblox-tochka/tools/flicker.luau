-- Мерцающие грани: luau tools/flicker.luau -a [Карта …]. Ноль у каждой карты — всё в порядке.
local settle = require("./settle")
local Source = require("./maps")
local names = { ... }
if #names == 0 then
	for id in Source do
		table.insert(names, id)
	end
	table.sort(names)
end
local all, was = 0, 0
for _, id in names do
	local b = Source[id]()
	local bad = settle.find(b.parts)
	all += #bad
	was += b.flicker
	print(("%-10s %5d деталей, мерцало %4d, сдвинуто граней %4d, осталось %d"):format(id, #b.parts, b.flicker, b.settled, #bad))
	for i = 1, math.min(#bad, 4) do
		local f, g = bad[i][1], bad[i][2]
		print(("    %s %s / %s %s в точке %.1f %.1f %.1f, зазор %.3f"):format(f.p.name or "", f.p.m, g.p.name or "", g.p.m, g.c[1], g.c[2], g.c[3], f.d - g.d))
	end
end
print("было", was, "осталось", all)
