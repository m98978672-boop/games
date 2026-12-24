--[[
	Что висит в воздухе: куски карты, которые ни через что не держатся за землю (опоры ставит tools/hold.luau).
	Запуск из roblox-tochka: luau tools/float.luau [-a Карта …]
]]
local Source = require("./maps")
local hold = require("./hold")
local ids = { ... }
if #ids == 0 then
	for id in Source do
		table.insert(ids, id)
	end
	table.sort(ids)
end
local total = 0
for _, id in ids do
	local b = Source[id]()
	local loose = hold.loose(b.parts)
	total += #loose
	print(("%-10s висит %d, опор поставлено %d"):format(id, #loose, b.rods or 0))
	for _, g in loose do
		local e = g[1]
		local p = e.p
		print(("  %-10s ×%d  [%.1f %.1f %.1f] (%.1f, %.1f, %.1f) %s низ %.2f"):format(p.name or "Part", #g, p.s[1], p.s[2], p.s[3], p.p[1], p.p[2], p.p[3], p.m, p.p[2] - e.rad[2]))
	end
end
print("всего", total)
