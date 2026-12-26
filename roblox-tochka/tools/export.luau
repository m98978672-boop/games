-- Карта целиком для tools/place.py: всё, что нужно, чтобы собрать её детали в плейсе. luau tools/export.luau -a <карта>
local Photometry = require("../src/shared/Photometry")
local b = require("./maps")[...]()
local function say(...)
	print(table.concat({ ... }, "\t"))
end
local function flag(v)
	return if v then 1 else 0
end
for _, p in b.parts do
	-- те же правила, что в tools/build.luau
	local ask = not (p.query == false or (p.t >= 1 and p.text == nil))
	local shadow = not (p.shadow == false or (not p.solid and math.min(p.s[1], p.s[2], p.s[3]) < 0.7))
	say("P", p.name or "Part", p.s[1], p.s[2], p.s[3], p.p[1], p.p[2], p.p[3], p.r[1], p.r[2], p.r[3], p.c[1], p.c[2], p.c[3], p.m, p.t, p.sh, flag(p.solid), flag(ask), flag(shadow), p.shine or 0, p.liquid or "")
	if p.light then
		-- лампа из люменов: яркость и дальность выходят из обратного квадрата,
		-- а не из двух множителей 1.15 и 1.3 (см. src/shared/Photometry.luau)
		local bright, far = Photometry.lamp(p.light[2], p.light[5] or 90, p.light[1] * 1.15)
		say("L", far, bright, p.light[3][1], p.light[3][2], p.light[3][3])
	end
	if p.text then
		say("T", (p.text[1]:gsub("\n", "\\n")), p.text[2], p.text[3][1], p.text[3][2], p.text[3][3])
	end
end
for _, m in b.markers do
	say("M", m.name, m.kind, m.s[1], m.s[2], m.s[3], m.p[1], m.p[2], m.p[3], m.pitch or 0, m.yaw)
end
