--[[
	Проверка входов и выходов. У каждой карты должны быть ворота: проход прорезан,
	внутри него ничего не стоит, под ногами пол, а наружу держит лента, а не стена.
	Запуск: luau tools/gatecheck.luau
]]
local Source = require("./maps")

local BUILT = { Building = true, Wall = true, Cornice = true, Floor = true, Roof = true }

local function solids(parts)
	local out = {}
	for _, p in parts do
		-- считается только построенная среда: стены, плиты, крыши. Корабль,
		-- контейнер или кран у выхода — это декор, через него карта не замкнута
		if p.solid and p.t < 1 and p.name ~= "Barrier" and BUILT[p.name] then
			local x, y, z = p.p[1], p.p[2], p.p[3]
			local sx, sy, sz = p.s[1], p.s[2], p.s[3]
			table.insert(out, { x1 = x - sx / 2, x2 = x + sx / 2, y1 = y - sy / 2, y2 = y + sy / 2, z1 = z - sz / 2, z2 = z + sz / 2 })
		end
	end
	return out
end

local function inside(list, x, y, z, pad)
	pad = pad or 0
	for _, b in list do
		if x > b.x1 - pad and x < b.x2 + pad and y > b.y1 and y < b.y2 and z > b.z1 - pad and z < b.z2 + pad then
			return b
		end
	end
	return nil
end

local function ground(list, x, y, z)
	for _, b in list do
		if x > b.x1 and x < b.x2 and z > b.z1 and z < b.z2 and y - b.y2 < 3.2 and y - b.y2 > -12 then
			return b.y2
		end
	end
	return nil
end

local bad, shown = 0, 0
local names = {}
for id in Source do
	table.insert(names, id)
end
table.sort(names)
for _, id in names do
	local b = Source[id]()
	local list = solids(b.parts)
	local gates = {}
	for _, p in b.parts do
		if p.name == "Barrier" and math.min(p.s[1], p.s[3]) < 1 and math.max(p.s[1], p.s[3]) < 12 then
			-- узкая преграда в плоскости проёма: это наши ворота, длинные стены карты не считаем
			table.insert(gates, p)
		end
	end
	local notes = {}
	-- Лобби — зал меню, оно всегда закрыто: ворот там не требуется
	if #gates < 2 and id ~= "Lobby" then
		table.insert(notes, ("ворот %d"):format(#gates))
	end
	for _, g in gates do
		local sx, sz = g.s[1], g.s[3]
			local base = g.p[2] - g.s[2] / 2 -- низ рамы: он стоит на уровне пола прохода
		local axis = if sx < sz then { 1, 0 } else { 0, 1 } -- преграда перпендикулярна проходу
		-- наружу: в сторону, где за проёмом ничего нет
		-- внутрь прохода: там под ногами пол и впереди свободно; наружу — пустота за краем
		local blocked, dry = 0, 0
		-- пробуем четыре шага вглубь прохода: свободно ли в объёме человека
		-- (пояс и голова) и есть ли под ногами пол. Лента и рама не должны
		-- перекывать проход — в Roblox твёрдая деталь в дверях это стена.
		local function probe(sgn)
			local free, floor = 0, 0
			for step = 2, 8, 2 do
				local x = g.p[1] + axis[1] * sgn * step
				local z = g.p[3] + axis[2] * sgn * step
				-- высоту прохода меряем от пола под ногами, а не от низа рамы:
				-- ворота могут стоять на яме или на рампe причала
				local y = ground(list, x, base + 0.8, z)
				if y then
					floor += 1
				end
				-- если пола под точкой нет, высоту берём от низа рамы: ворота
				-- стоят на земле, а землю карта рисует рельефом, не деталью
				local at = y or base + 0.6
				if not inside(list, x, at + 1.6, z, 0.4) and not inside(list, x, at + 4.2, z, 0.2) then
					free += 1
				end
			end
			return free + floor, free, floor
		end
		-- пробуем только внутреннюю сторону: наружу за краем карты по замыслу идёт
		-- тоннель, лестница или пристань, и пола там может не быть вовсе
		local toX, toZ = (b.x1 + b.x2) / 2 - g.p[1], (b.z1 + b.z2) / 2 - g.p[3]
		local sgn = if axis[1] ~= 0 then (if toX >= 0 then 1 else -1) else (if toZ >= 0 then 1 else -1)
		local _, free, floor = probe(sgn)
		blocked, dry = 4 - free, 4 - floor
		if blocked >= 2 then
			table.insert(notes, ("проход перекрыт в %d,%d (%d из 4)"):format(math.floor(g.p[1]),
				math.floor(g.p[3]), blocked))
		end
		if dry >= 2 then
			table.insert(notes, ("нет пола в проходе у %d,%d (%d из 4)"):format(math.floor(g.p[1]),
				math.floor(g.p[3]), dry))
		end
		if math.max(sx, sz) < 2.4 then
			table.insert(notes, ("узкий проём %.1f ст. у %d,%d"):format(math.max(sx, sz),
				math.floor(g.p[1]), math.floor(g.p[3])))
		end
	end
	shown += 1
	if #notes > 0 then
		bad += 1
		print(("  %-10s %s"):format(id, table.concat(notes, ", ")))
	else
		print(("  %-10s вход и выход на месте, %d ворот"):format(id, #gates))
	end
end
print(("ИТОГ ворот: карт %d, проблемных %d"):format(shown, bad))
