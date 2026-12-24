--[[
	Вид карт сверху для меню. Запуск из папки roblox-tochka: luau tools/mini.luau > src/shared/Mini.luau
	Каждая деталь — шесть чисел: x, z, ширина, глубина, поворот, номер цвета.
]]
local Source = require("./maps")
print("-- Сделано tools/mini.luau, руками не править: вид карт сверху\nreturn {")
for _, id in { "Sandstone", "Foundry", "Metro", "Harbor", "Polar", "Caravan", "Yard", "Depot", "Roadside", "District", "Airfield", "Village", "School", "Market", "Hospital", "Dacha", "Mall", "Plant", "Front", "Parking", "Rooftop", "Courtyard", "Boomer", "Brat", "Brigada", "Cottage", "Range" } do
	local b = Source[id]()
	local list = {}
	local wx, wz = b.x2 - b.x1, b.z2 - b.z1
	for _, p in b.parts do
		local sx, sz = p.s[1], p.s[3]
		if p.sh == "Cylinder" and math.abs(p.r[3]) == 90 then
			sx = p.s[2]
		end
		local covers = p.name == "Building" or p.name == "Cornice"
		local flat = p.name == "Floor" or (p.name ~= "Roof" and p.s[2] < 0.3 and sx * sz > 300)
		local tall = p.solid and p.p[2] < 12 and p.p[2] + p.s[2] / 2 > 2.4 and sx * sz > 14 and p.name ~= "Roof"
		if (covers or flat or tall) and p.t < 0.9 and math.max(sx, sz) > 3 then
			table.insert(list, { p.p[1], p.p[3], sx, sz, p.r[2], p.c, if covers then 1e3 elseif flat then p.p[2] + p.s[2] / 2 - 50 else p.p[2] })
		end
	end
	for i, l in list do
		l[8] = i
	end
	table.sort(list, function(a, c)
		if a[7] == c[7] then
			return a[8] < c[8]
		end
		return a[7] < c[7]
	end)
	local colors, index, out = {}, {}, {}
	for _, l in list do
		local key = l[6][1] * 65536 + l[6][2] * 256 + l[6][3]
		if not index[key] then
			table.insert(colors, key)
			index[key] = #colors
		end
		for _, v in { l[1], l[2], l[3], l[4], l[5] } do
			table.insert(out, tostring(math.round(v)))
		end
		table.insert(out, tostring(index[key]))
	end
	local marks = {}
	for _, m in b.markers do
		if m.kind == "Zone" then
			table.insert(marks, `{m.name} = \{ {m.p[1]}, {m.p[3]}, {m.s[1]}, {m.s[3]} \}`)
		end
	end
	for _, side in { "SpawnT", "SpawnG" } do
		local x, z, n = 0, 0, 0
		for _, m in b.markers do
			if m.kind == side then
				x, z, n = x + m.p[1], z + m.p[3], n + 1
			end
		end
		table.insert(marks, `{side} = \{ {math.round(x / n)}, {math.round(z / n)} \}`)
	end
	print(`\t{id} = \{ box = \{ {b.x1}, {b.z1}, {wx}, {wz} \}, colors = \{ {table.concat(colors, ", ")} \}, marks = \{ {table.concat(marks, ", ")} \}, parts = \{ {table.concat(out, ", ")} \} \},`)
	assert(#list < 700, id .. ": слишком много деталей на миникарте " .. #list)
end
print("}")
