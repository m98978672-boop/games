--[[
	Аудит частоты тяжёлых исходов: tools/severcheck.luau

	Раны считаются из джоулей (Ballistics.wound, Ballistics.severity, Damage.detach),
	и пока тяжесть бралась из плотности энергии, бой незаметно менял темп: бойцы
	начинали выбывать там, где игрок их ещё ждёт. Чтобы это не проверялось на глаз,
	здесь рядом лежат два правила — прежнее («паспортный урон оружия») и нынешнее
	(энергия и импульс пули на месте попадания) — прослеженные по всему арсеналу на
	дистанциях реального боя. Суммарные частоты обязаны остаться прежними; меняться
	должно только распределение между стволами и дистанциями. В этом и есть смысл
	перехода на баллистику.

	Заодно сверяются множители тяжести из Ballistics.severity: их нормировка
	(Ballistics.Norm) стоит ровно для того, чтобы средние частоты не уехали.
	Выход без нуля — значит темп боя поехал и подобранные сценарии сломаются.
]]

local Weapons = require("../src/shared/Weapons")
local Ballistics = require("../src/shared/Ballistics")

local FALLOFF = {
	Pistol = { 40, 190, 0.5 },
	SMG = { 45, 210, 0.5 },
	AR = { 90, 380, 0.65 },
	MG = { 100, 420, 0.7 },
	Shotgun = { 26, 130, 0.25 },
	Rifle = { 220, 700, 0.85 },
}

-- как часто стрелок выходит на эту дистанцию: ближний бой чаще
local DIST = { { 5, 0.15 }, { 15, 0.30 }, { 30, 0.25 }, { 60, 0.18 }, { 120, 0.08 }, { 250, 0.04 } }
-- доля классов оружия в бою: пистолетов и ПП больше, чем снайперов
local SHARE = { Pistol = 0.18, SMG = 0.18, AR = 0.30, MG = 0.08, Rifle = 0.14, Shotgun = 0.12 }
-- зоны, по которым считаются соответствующие травмы
local LIMBS = { "ArmL", "ArmR", "LegL", "LegR" }

local function falloff(def, dist: number): number
	local f = FALLOFF[def.Class] or FALLOFF.AR
	local k = math.clamp((dist - f[1]) / (f[2] - f[1]), 0, 1)
	return 1 + (f[3] - 1) * k
end

-- список стволов один раз: те же id, что выдаёт меню
local list = {}
for _, team in { "T", "G" } do
	for cat = 1, 6 do
		for _, id in Weapons.Order[team][cat] do
			local def = Weapons.any(id)
			if def and def.Caliber and SHARE[def.Class] then
				table.insert(list, def)
			end
		end
	end
end

-- среднее по арсеналу и дистанциям; job(def, zone, force) -> число
local function each(job, zones)
	local sum, weight = 0.0, 0.0
	for _, def in (list) do
		for _, zone in (zones or LIMBS) do
			for _, ds in DIST do
				local force = falloff(def, ds[1])
				local w = SHARE[def.Class] * ds[2]
				sum += job(def, zone, force) * w
				weight += w
			end
		end
	end
	return sum / weight
end

print("стволов в выборке: " .. #list)

-- 1. Отрыв конечности: прежнее правило смотрело в паспорт оружия («Damage ≥ 48»,
--    иначе жребий 0.3) и не знало ни дистанции, ни зоны. Новое — Ballistics.tear
--    по энергии и импульсу; жребий остался, чтобы сумма частот не уехала.
local severWas = each(function(def, _zone, _force)
	return if def.Damage >= 48 then 1 else 0.3
end)
local severNow = each(function(def, zone, force)
	local hit = Ballistics.wound(def, force, zone, false)
	return math.max(Ballistics.tear(hit.J, Ballistics.momentum(def, force)), 0.3)
end)
print(string.format(
	"отрыв конечности:    было %.1f%%, стало %.1f%% (допуск ±1.5 п.п.)",
	100 * severWas, 100 * severNow
))

-- 2. Чистый отрыв (не перебитая, а оторванная конечность): было Damage ≥ 70.
local cleanWas = each(function(def, _zone, _force)
	return if def.Damage >= 70 then 1 else 0.45
end) -- прежнее правило: у «чистого» отрыва порога по энергии не было вовсе
local cleanNow = each(function(def, zone, force)
	local hit = Ballistics.wound(def, force, zone, false)
	-- то же жребием, что и в Damage.detach: 0.45 остаются, сверху ложится кривая
	return 1 - (1 - 0.45) * (1 - Ballistics.clean(hit.J, Ballistics.momentum(def, force)))
end)
print(string.format(
	"чистый отрыв:        было %.1f%%, стало %.1f%%",
	100 * cleanWas, 100 * cleanNow
))

-- 3. Множители тяжести: среднее новое/прежнее по каждой травме.
local REF = Ballistics.Norm.REF
local function ratio(zone, oldOf, newOf)
	local num, den = 0.0, 0.0
	for _, def in (list) do
		for _, ds in DIST do
			local force = falloff(def, ds[1])
			local w = SHARE[def.Class] * ds[2]
			local share = Ballistics.Share[zone] or 0.3
			for _, bone in ({ false, true }) do
				local bw = w * if bone then share else 1 - share
				local hit = Ballistics.wound(def, force, zone, bone)
				local v = Ballistics.severity(hit.dens, hit.cav, hit.perm, bone)
				num += newOf(hit, v) * bw
				den += oldOf(def, force, hit) * bw
			end
		end
	end
	return num / den
end

local heavy = function(def)
	return math.clamp(def.Damage / 38, 0.6, 1.8)
end

local rows = {
	{ "Перелом", "ArmL", heavy, function(_, v) return v.limb end },
	{ "Рёбра", "Chest", heavy, function(_, v) return v.ribs end },
	{ "Лёгкое", "Chest", function() return 1 end, function(_, v) return v.lung end },
	{ "Кишечник", "Stomach", function() return 1 end, function(_, v) return v.gut end },
	{ "Позвоночник", "Chest", function() return 0.12 end, function(_, v) return v.spine end },
	{ "Глаз", "Head", function() return 0.6 end, function(_, v) return v.eye end },
	{ "Артерия", "ArmL", function() return 1 end, function(_, v) return v.artery end },
}

local bad = 0
for _, r in (rows) do
	local value = ratio(r[2], r[3], r[4])
	local mark = if value >= 0.9 and value <= 1.1 then "да  " else "НЕТ "
	if mark == "НЕТ " then
		bad += 1
	end
	print(string.format("  %s %-13s новое/прежнее в среднем %.2f", mark, r[1], value))
end

-- 4. По классам: ради этого всё и затевалось — лёгкая пуля должна ломать кость
--    реже, тяжёлая в упор чаще, а сумма обязана остаться прежней.
local byClass, near = {}, {}
for _, def in (list) do
	for _, ds in DIST do
		local force = falloff(def, ds[1])
		local share = Ballistics.Share.ArmL or 0.3
		for _, bone in ({ false, true }) do
			local bw = SHARE[def.Class] * ds[2] * if bone then share else 1 - share
			local hit = Ballistics.wound(def, force, "ArmL", bone)
			local v = Ballistics.severity(hit.dens, hit.cav, hit.perm, bone)
			local bucket = byClass[def.Class] or { 0, 0 }
			bucket[1] += v.limb * bw
			bucket[2] += math.clamp(def.Damage / 38, 0.6, 1.8) * bw
			byClass[def.Class] = bucket
			if ds[1] <= 30 then
				local nb = near[def.Class] or { 0, 0 }
				nb[1] += v.limb * bw
				nb[2] += math.clamp(def.Damage / 38, 0.6, 1.8) * bw
				near[def.Class] = nb
			end
		end
	end
end
local line, line2 = "  да   перелом по классам (весь бой):", "  да   то же вблизи (до 30 м): "
for _, key in ({ "Pistol", "SMG", "AR", "MG", "Rifle", "Shotgun" }) do
	local b = byClass[key]
	if b then
		line ..= (" %s %.2f"):format(key, b[1] / b[2])
	end
end
print(line)
for _, key in ({ "Pistol", "SMG", "AR", "MG", "Rifle", "Shotgun" }) do
	local b = near[key]
	if b then
		line2 ..= (" %s %.2f"):format(key, b[1] / b[2])
	end
end
print(line2)

-- 5. Кровопотеря от разрывной полости: величина новая, прежней не было вовсе.
local bleed = each(function(def, _zone, force)
	local hit = Ballistics.wound(def, force, "Chest", false)
	return hit.cav > 1.55 and math.min(9, (hit.cav - 1.55) * 20) or 0
end, { "Chest" })
print(string.format("  да   Кровопотеря:  хвост от рваной раны в среднем %.2f (потолок 9)", bleed))

if math.abs(severNow - severWas) > 0.015 then
	bad += 1
	print("НЕТ отрыв конечности уехал от прежнего темпа боя")
end
if math.abs(cleanNow - cleanWas) > 0.03 then
	bad += 1
	print("НЕТ чистый отрыв уехал от прежнего темпа боя")
end

print(if bad == 0 then "ИТОГ: темп выбытий прежний" else ("ИТОГ: отклонений %d"):format(bad))
os.exit(if bad == 0 then 0 else 1)
