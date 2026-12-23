-- Детали карты простым текстом (для рендера вне Studio)
local Source = require("./maps")
local id = (...) 
for _, p in Source[id]().parts do
	print(table.concat({ "P", p.p[1], p.p[2], p.p[3], p.s[1], p.s[2], p.s[3], p.r[1], p.r[2], p.r[3], p.c[1], p.c[2], p.c[3], p.t, if p.sh == "Cylinder" then 1 else 0, if p.m == "Neon" then 1 else 0 }, " "))
end
