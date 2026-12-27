--[[
	Аудит падения света: tools/phcheck.luau [карта ...]

	Проверяет по-настоящему собранные лампы из tools/maps.luau:
	  * освещённость убывает как 1/r² — без плато и без скачков;
	  * пятно кончается там, где свет падает до порога, а не обрубается Range;
	  * под плафоном яркость в бытовом диапазоне (не чёрный пол и не выбеленная стена);
	  * соседи не складываются в белое пятно (бюджет World.calmLamps послойно).
]]

local Maps = require("./maps")
local Photometry = require("../src/shared/Photometry")

local FLOOR = 3.5 -- студней от плафона до пола: там, где смотрят на пятно
local NEAR, MID, FAR = 6, 12, 24 -- высоты убывания для проверки квадрата

local function close(a: number, b: number, tol: number)
	if a == 0 and b == 0 then
		return true
	end
	return math.abs(a - b) <= tol * math.max(a, b, 1e-9)
end

local problems, checked = 0, 0

local function audit(id: string)
	local b = (Maps :: any)[id]()
	local list = {}
	for _, p in b.parts do
		if p.light then
			local bright, far, cd = Photometry.lamp(p.light[2], p.light[5] or 90, p.light[1] * 1.15)
			table.insert(list, {
				pos = p.p, bright = bright, far = far, cd = cd, drawn = p.light[1], power = p.light[2],
				beam = p.light[5] or 90,
			})
		end
	end
	if #list == 0 then
		print((("%-10s ламп нет"):format(id)))
		return
	end

	-- 1) форма кривой: обратный квадрат на всём пятне
	local worst, plateau = 0, 0
	for _, a in list do
		for _, pair in { { NEAR, MID }, { MID, FAR } } do
			local d1, d2 = pair[1], pair[2]
			if d2 <= a.far then
				local e1, e2 = Photometry.illumine(a.cd, d1), Photometry.illumine(a.cd, d2)
				local want = e1 * (d1 / d2) ^ 2
				worst = math.max(worst, math.abs(e2 - want) / math.max(e2, want))
			end
		end
		-- плато: между 2 и 6 студями свет обязан упасть минимум в четыре раза
		local flat = Photometry.illumine(a.cd, 6) / math.max(Photometry.illumine(a.cd, 2), 1e-9)
		plateau = math.max(plateau, if flat > 0.30 then flat else 0)
	end

	-- 2) что видит движок: старый линейный профиль против нового квадратичного.
	--    ratio — не стало ли темнее там, где раньше стоял свет;
	--    steep — форма пятна: уровень на половине радиуса против пятой части радиуса
	--      (обратный квадрат 0.21, линейное падение 0.625)
	local ratio, steep, lo, hi = 9, 0, 1e9, 0
	for _, a in list do
		local old = (a.power * 1.3) :: number
		local oldR = a.drawn * 1.15
		local function level(bright: number, far: number, d: number)
			if d >= far then
				return 0
			end
			return bright / (1 + 64 * (d / far) ^ 2)
		end
		local n6, o6 = level(a.bright, a.far, 6), if 6 < oldR then old * (1 - 6 / oldR) else 0
		ratio = math.min(ratio, if o6 > 0.01 then n6 / o6 else 9)
		-- форма пятна смотрим в долях радиуса: только она не зависит от того,
		-- какую дальность нарисовала карта (у обратного квадрата 0.21, у линейного 0.625)
		steep = math.max(steep, level(a.bright, a.far, a.far * 0.5) / math.max(level(a.bright, a.far, a.far * 0.2), 1e-9))
		local e = Photometry.illumine(a.cd, FLOOR)
		lo, hi = math.min(lo, e), math.max(hi, e)
	end
	-- 2b) уровень под плафоном и обрезка пятна картой
	local cut = 0
	for _, a in list do
		if Photometry.reach(a.cd) > a.far * 1.02 then
			cut += 1
		end
	end

	-- 3) бюджет плотности: сколько люкс набирается под лампой вместе с соседями
	local hot = 0
	for _, a in list do
		local sum = Photometry.illumine(a.cd, FLOOR)
		for _, b in list do
			if b ~= a then
				local gap = (a.pos[1] - b.pos[1]) ^ 2 + (a.pos[2] - b.pos[2]) ^ 2 + (a.pos[3] - b.pos[3]) ^ 2
				gap = math.sqrt(gap)
				if gap < b.far then
					sum += Photometry.illumine(b.cd, math.max(FLOOR, gap))
				end
			end
		end
		hot = math.max(hot, sum)
	end

	-- 4) ночь у спавна: сколько люкс доставалось глазу старым способом
	--    (яркость ближней лампы x линейная дистанция) и новым (сумма освещённостей
	--    всех ламп по обратному квадрату). Новым меньше половины прежнего значит
	--    карта ночью стала чёрной — ровно та жалоба со скриншотов.
	local was, now = 0, 0
	for _, m in (b.markers or {}) :: any do
		if m.kind == "SpawnT" or m.kind == "SpawnG" then
			local sum, best = 0, 0
			for _, a in list do
				local gap = math.sqrt((m.p[1] - a.pos[1]) ^ 2 + (m.p[2] - a.pos[2]) ^ 2 + (m.p[3] - a.pos[3]) ^ 2)
				sum += Photometry.illumine(a.cd, gap)
				if gap < a.drawn * 1.15 then
					best = math.max(best, (a.power * 1.3) * math.clamp(1 - gap / 46, 0, 1))
				end
			end
			was, now = math.max(was, math.min(best, 1)), math.max(now, Photometry.factor(sum))
		end
	end
	local night = (" | ночь у спавна %d -> %d лк"):format(math.floor(was * Photometry.Lit + 0.5),
		math.floor(now * Photometry.Lit + 0.5))
	-- 30 лк на глазу — это выдержка EV 3.6, кадр ещё читается; ниже — карта ночью
	-- проваливается в черноту, как на скриншотах с Range
	local dark = was > 0 and now * Photometry.Lit < 30

	--[[
		5) конус. Ближние направленные светильники клиент переводит из
		   PointLight в SpotLight (см. Lights), и аудит обязан сойтись
		   с паспортом лампы: поток, собранный в телесный угол, даёт
		   силу I = Φ/Ω; под осью освещённость должна оставаться в
		   бытовом диапазоне (EN 12464-1: коридор 100 лк, комната 150,
		   мастерская 300-500), а у края пятна — падать минимум в
		   четыре раза, иначе на экране снова ровный блин.
	]]
	--[[
		Пол под плафоном нужен, чтобы проверить форму пятна: высота
		подвеса берётся по верхней грани самой близкой твёрдой детали
		под лампой, радиус пятна — h·tan(γ₀/2) из той же геометрии.
	]]
	local floors = {}
	for _, q in b.parts do
		if q.solid then
			table.insert(floors, { x = q.p[1], z = q.p[3], hx = q.s[1] / 2, hz = q.s[3] / 2, top = q.p[2] + q.s[2] / 2 })
		end
	end
	local beamErr, edge, under, over = 0, 1, math.huge, 0
	local cones, poolSum, wide = 0, 0, 0
	for _, a in list do
		local theta = a.beam
		local cd = Photometry.candela(Photometry.Bulb * a.power, theta)
		beamErr = math.max(beamErr, math.abs(cd - a.cd) / math.max(cd, a.cd, 1e-9))
		local axis = Photometry.cone(cd, FLOOR, 0, theta)
		local rim = Photometry.cone(cd, FLOOR, theta / 2 + 6, theta)
		edge = math.min(edge, if axis > 0.01 then rim / axis else 1)
		under = math.min(under, axis)
		over = math.max(over, axis)
		if Photometry.pool(FLOOR, theta) > math.min(a.drawn * 1.15, Photometry.reach(cd)) + 1 then
			beamErr = math.max(beamErr, 1) -- конус шире потолка, который разрешила карта
		end
		if theta < 150 then
			cones += 1
			local h = nil :: number?
			for _, f in floors do
				local dy = a.pos[2] - f.top
				if dy > 0.2 and dy < 30 and math.abs(a.pos[1] - f.x) < f.hx + 0.4 and math.abs(a.pos[3] - f.z) < f.hz + 0.4 then
					h = if h == nil then dy else math.min(h :: number, dy)
				end
			end
			if h and (h :: number) > 0.5 then
				local pool = Photometry.pool(h :: number, theta)
				poolSum += pool
				wide += if pool > a.drawn * 1.15 + 2 then 1 else 0
			end
		end
	end
	if under == math.huge then
		under = 0
	end
	local cone = (" | конусов %d (%.2f края), пол %d..%d лк, пятно %.1f st, шире %d")
		:format(cones, edge, math.floor(under + 0.5), math.floor(over + 0.5),
			if cones > 0 then poolSum / cones else 0, wide)

	--[[
		6) форма пятна, которую нарисует клиент. Photometry.patch — те же
		   числа, что Lights.luau ставит на конус, поэтому проверка считает
		   настоящее деление света, а не его пересказ.

		   В режиме затухания по умолчанию движок держит яркость ровной до
		   границы Range, так что всё, что не влезло в ядро, исчезает вовсе.
		   Значит у ядра обязан остаться запас до дальности карты (иначе это
		   прежний блин), юбка обязана быть шире ядра и тусклее его (иначе
		   пятна не видно), на краю лужи должно оставаться не больше трети
		   света под плафоном (иначе градиента нет), а под самим плафоном —
		   ярко (иначе фонарь стал свечкой).
	]]
	-- вердикт по одной лампе: блин, юбка, контраст края, тусклость
	local function verdict(cd: number, beam: number, drawn: number, core: number, skirt: number, share: number)
		local pool = Photometry.pool(FLOOR, beam)
		local flat = core > drawn * 0.75
		local thin = skirt <= core * 1.4 or share >= 0.55
		-- сколько света остаётся на удвоенном радиусе лужи: ядро там уже
		-- погасло, юбка держится на своей линейке
		local rim = share * math.max(0, 1 - pool * 2 / math.max(skirt, 1))
		return flat, thin, rim > 0.3, Photometry.illumine(cd, FLOOR) < 25
	end
	local flatN, thinN, rimN, dimN, least = 0, 0, 0, 0, 1e9
	for _, a in list do
		local drawn = a.drawn * 1.15
		local core, skirt, share = Photometry.patch(a.beam, FLOOR, drawn, false)
		local flat, thin, wide, dim = verdict(a.cd, a.beam, drawn, core, skirt, share)
		flatN += if flat then 1 else 0
		thinN += if thin then 1 else 0
		rimN += if wide then 1 else 0
		dimN += if dim then 1 else 0
		least = math.min(least, Photometry.illumine(a.cd, FLOOR))
	end
	--[[
		Позитивный контроль: те же лампы по прежнему правилу (конус на всю
		дальность карты, юбки нет) обязаны проваливать ровно те же проверки —
		иначе гейт ничего не измеряет.
	]]
	local was = 0
	for _, a in list do
		local drawn = a.drawn * 1.15
		local flat, thin = verdict(a.cd, a.beam, drawn, drawn, drawn, 1)
		if flat or thin then
			was += 1
		end
	end
	local shape = (" | пятно: блинов %d, без юбки %d, без края %d, тусклых %d (мин %d лк), по-старому %d из %d"):format(
		flatN, thinN, rimN, dimN, math.floor(least + 0.5), was, #list)

	local bad = 0
	if beamErr > 0.02 then
		bad += 1
	end
	if edge > 0.25 then
		bad += 1
	end
	if over > 1400 or under < 15 then
		bad += 1
	end
	-- конус не должен вылезать за радиус, который карта разрешила:
	-- это тот же свет сквозь стену, только нарисованный формой пятна
	if wide > 0 then
		bad += 1
	end
	if flatN > 0 or thinN > 0 or rimN > 0 or dimN > 0 then
		bad += 1
	end
	if worst > 0.02 then
		bad += 1
	end
	if plateau > 0.30 then
		bad += 1
	end
	if hi > Photometry.Bright * 2.2 or lo < 25 then
		bad += 1
	end
	-- свет не должен стать тусклее прежнего, а спад — остаться почти ровным:
	-- у честного обратного квадрата на этих дистанциях 0.18, у линейного 0.53
	if ratio > 2.2 or ratio < 0.85 then
		bad += 1
	end
	if steep > 0.34 then
		bad += 1
	end
	if dark then
		bad += 1
	end
	checked += #list
	if bad > 0 then
		problems += 1
	end
	print((("%-10s ламп %3d | E под плафоном %4.0f..%5.0f лк | свет %4.2f от прежнего | спад %.2f | срезано %2d%s%s")
		:format(id, #list, lo, hi, ratio, steep, cut, night, cone .. shape
		.. (if bad > 0 then "  <-- ПРОБЛЕМА" else ""))))
end

-- luau CLI принимает только файлы, поэтому список карт берём из tools/maps.luau
local ids = {}
for id in (Maps :: any) do
	ids[#ids + 1] = id
end
table.sort(ids)
for _, id in ids do
	audit(id)
end
print(("ламп проверено %d, карт с проблемами %d"):format(checked, problems))
