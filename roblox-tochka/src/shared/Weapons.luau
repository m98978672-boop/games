--[[
	Арсенал. У каждой команды шесть разделов, как в меню закупки:
	1 — ПП, 2 — автоматы, 3 — винтовки, 4 — пулемёты и пистолеты, 5 — бронежилеты, 6 — гранаты.

	Damage   — урон в грудь без брони        Rpm      — темп стрельбы
	Speed    — скорость пули, стадов/с       Pen      — пробивная сила (см. Ballistics)
	Hip/Aim  — разброс в градусах            Kick     — отдача {вверх, вбок, назад}
	Weight   — множитель скорости бойца      AimTime  — секунд до прицеливания
	Reload   — секунд: {патрон в стволе, пусто}
	Style    — вид перезарядки (см. Anims)   Optic    — прицел, клавиша T
	Дробовики: Pellets — дробин в патроне (Damage — урон одной), Spread — конус дроби в градусах,
	Pump — помповый, Load — секунд: {подготовка, один патрон, завершение}
]]
local Weapons = {}

Weapons.Categories = {
	{ Id = 1, Name = "ПП и дробовики", Short = "ПП / дробовики" },
	{ Id = 2, Name = "Автоматы", Short = "Автоматы" },
	{ Id = 3, Name = "Винтовки", Short = "Винтовки" },
	{ Id = 4, Name = "Пулемёты и пистолеты", Short = "Пулемёты / пистолеты" },
	{ Id = 5, Name = "Бронежилеты", Short = "Броня" },
	{ Id = 6, Name = "Гранаты", Short = "Гранаты" },
}

local list = {}
local order = { T = { {}, {}, {}, {}, {}, {} }, G = { {}, {}, {}, {}, {}, {} } }

local function add(id, def)
	def.Id = id
	list[id] = def
	table.insert(order[def.Team][def.Cat], id)
end

local DOT = { Kind = "Dot", Zoom = 1.25 }

-- ТЕРРОРИСТЫ: оружие СССР ----------------------------------------------------

add("PPSH", {
	Team = "T", Cat = 1, Class = "SMG", Name = "ППШ-41", Caliber = "7,62×25", Price = 1200,
	Damage = 25, Rpm = 900, Auto = true, Mag = 71, Reserve = 142, Speed = 520, Pen = 0.5,
	Hip = 2.8, Aim = 0.85, Kick = { 0.62, 0.42, 0.5 }, Weight = 0.95, AimTime = 0.24, Reload = { 3.1, 3.7 },
	Style = "mag", Path = { 0, -15, -2, 0 }, BoltHand = "R", Optic = DOT,
	Shot = { 9117397684, 1.12, 0.85 }, Info = "Диск на 71 патрон. Поливает коридор и почти не заканчивается.",
})
add("PPS", {
	Team = "T", Cat = 1, Class = "SMG", Name = "ППС-43", Caliber = "7,62×25", Price = 1050,
	Damage = 26, Rpm = 600, Auto = true, Mag = 35, Reserve = 140, Speed = 520, Pen = 0.5,
	Hip = 2.3, Aim = 0.6, Kick = { 0.5, 0.25, 0.42 }, Weight = 0.98, AimTime = 0.2, Reload = { 2.2, 2.8 },
	Style = "mag", Path = { 0, -15, 0, 6 }, BoltHand = "R", Optic = DOT,
	Shot = { 9117396996, 1.05, 0.85 }, Info = "Низкий темп и ровная отдача: легко удержать на одной точке.",
})
add("KEDR", {
	Team = "T", Cat = 1, Class = "SMG", Name = "ПП-71 «Кедр»", Caliber = "9×18", Price = 900,
	Damage = 22, Rpm = 900, Auto = true, Mag = 30, Reserve = 120, Speed = 480, Pen = 0.35,
	Hip = 2.4, Aim = 0.75, Kick = { 0.5, 0.36, 0.35 }, Weight = 1, AimTime = 0.16, Reload = { 1.8, 2.3 },
	Style = "mag", Path = { 0, -16, 0, 0 }, BoltHand = "L", Optic = DOT,
	Shot = { 9117397964, 1.3, 0.8 }, Info = "Самый лёгкий автоматический ствол. С ним не теряешь скорость.",
})

add("MC21", {
	Team = "T", Cat = 1, Class = "Shotgun", Name = "МЦ 21-12", Caliber = "12×70", Price = 1300,
	Damage = 15, Pellets = 8, Spread = 2.5, Rpm = 150, Auto = false, Mag = 5, Reserve = 25, Speed = 400, Pen = 0.3,
	Hip = 1.6, Aim = 0.5, Kick = { 3.1, 0.9, 1.9 }, Weight = 0.95, AimTime = 0.25, Reload = { 0.9, 1.2 }, Load = { 0.42, 0.56, 0.4 },
	Style = "shell", BoltHand = "R", Optic = DOT,
	Shot = { 9112912379, 1, 1 }, Info = "Тульский самозарядный дробовик. В упор сбивает с ног, за полсотни метров почти бесполезен.",
})
add("KS23", {
	Team = "T", Cat = 1, Class = "Shotgun", Name = "КС-23", Caliber = "23×75", Price = 1700,
	Damage = 17, Pellets = 12, Spread = 3, Rpm = 48, Auto = false, Mag = 4, Reserve = 16, Speed = 380, Pen = 0.4,
	Hip = 1.8, Aim = 0.55, Kick = { 4.6, 1.2, 2.8 }, Weight = 0.91, AimTime = 0.3, Reload = { 0.9, 1.2 }, Load = { 0.45, 0.66, 0.42 },
	Style = "shell", BoltHand = "L", Bolt = true, Pump = true, Optic = DOT,
	Shot = { 9112912168, 0.82, 1.15 }, Info = "Карабин калибра 23 мм со стволом от зенитной пушки. Один выстрел в коридоре — и коридор пуст.",
})

add("AKM", {
	Team = "T", Cat = 2, Class = "AR", Name = "АКМ", Caliber = "7,62×39", Price = 2700,
	Damage = 37, Rpm = 600, Auto = true, Mag = 30, Reserve = 90, Speed = 760, Pen = 1.15,
	Hip = 3, Aim = 0.36, Kick = { 1.15, 0.5, 0.85 }, Weight = 0.93, AimTime = 0.27, Reload = { 2.5, 3.2 },
	Style = "mag", Path = { 0, -10, -6, 30 }, BoltHand = "R", Optic = DOT,
	Shot = { 9113193315, 0.95, 1 }, Info = "Тяжёлая пуля пробивает доски и тонкие стены. Задирает ствол.",
})
add("AK74", {
	Team = "T", Cat = 2, Class = "AR", Name = "АК-74", Caliber = "5,45×39", Price = 2900,
	Damage = 31, Rpm = 650, Auto = true, Mag = 30, Reserve = 120, Speed = 900, Pen = 1,
	Hip = 2.8, Aim = 0.26, Kick = { 0.78, 0.36, 0.6 }, Weight = 0.94, AimTime = 0.25, Reload = { 2.4, 3.1 },
	Style = "mag", Path = { 0, -10, -6, 30 }, BoltHand = "R", Optic = DOT,
	Shot = { 9113193653, 1.08, 0.95 }, Info = "Быстрая пуля и дульный тормоз: точнее АКМ на дальней дистанции.",
})
add("VAL", {
	Team = "T", Cat = 2, Class = "AR", Name = "АС «Вал»", Caliber = "9×39", Price = 3100,
	Damage = 35, Rpm = 800, Auto = true, Mag = 20, Reserve = 100, Speed = 540, Pen = 1.1,
	Hip = 2.6, Aim = 0.3, Kick = { 0.72, 0.3, 0.5 }, Weight = 0.96, AimTime = 0.23, Reload = { 2.3, 2.9 }, Quiet = true,
	Style = "mag", Path = { 0, -10, -5, 26 }, BoltHand = "R", Optic = DOT,
	Shot = { 9117399569, 0.82, 0.55 }, Info = "Глушитель и тихая пуля. Враг слышит хлопок, но не понимает откуда.",
})

add("MOSIN", {
	Team = "T", Cat = 3, Class = "Rifle", Name = "Винтовка Мосина", Caliber = "7,62×54R", Price = 1700,
	Damage = 90, Rpm = 50, Auto = false, Mag = 5, Reserve = 30, Speed = 1050, Pen = 2.4, Bolt = true,
	Hip = 5, Aim = 0.05, Kick = { 3.2, 0.7, 2 }, Weight = 0.94, AimTime = 0.34, Reload = { 3.2, 3.4 },
	Style = "clip", BoltHand = "R", Optic = { Kind = "PU", Zoom = 3.2 },
	Shot = { 9118173739, 0.95, 1.1 }, Info = "Затвор передёргивается вручную. Одно попадание решает многое.",
})
add("SKS", {
	Team = "T", Cat = 3, Class = "Rifle", Name = "СКС", Caliber = "7,62×39", Price = 1900,
	Damage = 49, Rpm = 280, Auto = false, Mag = 10, Reserve = 50, Speed = 840, Pen = 1.3,
	Hip = 3.6, Aim = 0.14, Kick = { 1.6, 0.4, 1.1 }, Weight = 0.95, AimTime = 0.27, Reload = { 2.7, 2.9 },
	Style = "clip", BoltHand = "R", Optic = { Kind = "PU", Zoom = 2.6 },
	Shot = { 9118173988, 1.05, 1 }, Info = "Самозарядный карабин: быстрый повторный выстрел с колена.",
})
add("SVD", {
	Team = "T", Cat = 3, Class = "Rifle", Name = "СВД", Caliber = "7,62×54R", Price = 4300,
	Damage = 76, Rpm = 170, Auto = false, Mag = 10, Reserve = 30, Speed = 1000, Pen = 2.4,
	Hip = 5.4, Aim = 0.05, Kick = { 2.6, 0.6, 1.7 }, Weight = 0.9, AimTime = 0.36, Reload = { 2.7, 3.5 },
	Style = "mag", Path = { 0, -10, -5, 24 }, BoltHand = "R", Optic = { Kind = "PSO", Zoom = 4, Default = true },
	Shot = { 9118173992, 0.98, 1.1 }, Info = "Прицел ПСО-1 с дальномерной сеткой. T снимает оптику.",
})

add("RPK", {
	Team = "T", Cat = 4, Class = "MG", Name = "РПК", Caliber = "7,62×39", Price = 3400,
	Damage = 35, Rpm = 600, Auto = true, Mag = 45, Reserve = 135, Speed = 820, Pen = 1.2,
	Hip = 3.8, Aim = 0.36, Kick = { 0.82, 0.42, 0.7 }, Weight = 0.88, AimTime = 0.34, Reload = { 2.9, 3.6 },
	Style = "mag", Path = { 0, -11, -7, 30 }, BoltHand = "R", Optic = DOT,
	Shot = { 9113198012, 0.98, 1 }, Info = "Длинный ствол и 45 патронов: автомат, который не хочет молчать.",
})
add("PKM", {
	Team = "T", Cat = 4, Class = "MG", Name = "ПКМ", Caliber = "7,62×54R", Price = 5000,
	Damage = 43, Rpm = 690, Auto = true, Mag = 100, Reserve = 100, Speed = 880, Pen = 2.1,
	Hip = 4.8, Aim = 0.5, Kick = { 1.05, 0.6, 0.9 }, Weight = 0.79, AimTime = 0.44, Reload = { 5.4, 6 },
	Style = "belt", BoltHand = "R", Optic = DOT,
	Shot = { 9116337462, 0.95, 1.1 }, Info = "Лента на сотню. Прошивает укрытия, но бегать с ним тяжело.",
})
add("DP", {
	Team = "T", Cat = 4, Class = "MG", Name = "ДП-27", Caliber = "7,62×54R", Price = 3000,
	Damage = 41, Rpm = 550, Auto = true, Mag = 47, Reserve = 94, Speed = 860, Pen = 2,
	Hip = 4.4, Aim = 0.42, Kick = { 0.95, 0.4, 0.85 }, Weight = 0.83, AimTime = 0.4, Reload = { 3.9, 4.5 },
	Style = "mag", Path = { 0, 16, 2, -10 }, BoltHand = "R", Optic = nil,
	Shot = { 9118174270, 0.92, 1.05 }, Info = "Тот самый «диск» сверху. Стреляет неспешно, зато ровно.",
})

add("PM", {
	Team = "T", Cat = 4, Class = "Pistol", Name = "ПМ", Caliber = "9×18", Price = 0,
	Damage = 27, Rpm = 380, Auto = false, Mag = 8, Reserve = 40, Speed = 420, Pen = 0.3,
	Hip = 1.8, Aim = 0.5, Kick = { 1.1, 0.4, 0.7 }, Weight = 1, AimTime = 0.15, Reload = { 1.5, 1.9 },
	Style = "mag", Path = { 0, -15, 2, 0 }, BoltHand = "L", Slide = true,
	Shot = { 9117402631, 1.1, 0.8 }, Info = "Выдаётся бесплатно каждому.",
})
add("TT", {
	Team = "T", Cat = 4, Class = "Pistol", Name = "ТТ-33", Caliber = "7,62×25", Price = 400,
	Damage = 34, Rpm = 330, Auto = false, Mag = 8, Reserve = 40, Speed = 560, Pen = 0.55,
	Hip = 1.9, Aim = 0.42, Kick = { 1.4, 0.4, 0.9 }, Weight = 1, AimTime = 0.16, Reload = { 1.5, 1.9 },
	Style = "mag", Path = { 0, -16, 1, 0 }, BoltHand = "L", Slide = true,
	Shot = { 9117400892, 1.05, 0.9 }, Info = "Быстрая пуля неплохо проходит сквозь лёгкую броню.",
})
add("APS", {
	Team = "T", Cat = 4, Class = "Pistol", Name = "АПС", Caliber = "9×18", Price = 700,
	Damage = 25, Rpm = 700, Auto = true, Mag = 20, Reserve = 60, Speed = 440, Pen = 0.3,
	Hip = 2.4, Aim = 0.62, Kick = { 0.85, 0.5, 0.6 }, Weight = 0.99, AimTime = 0.17, Reload = { 1.7, 2.1 },
	Style = "mag", Path = { 0, -17, 2, 0 }, BoltHand = "L", Slide = true,
	Shot = { 9117400340, 1.18, 0.85 }, Info = "Пистолет Стечкина стреляет очередями.",
})

-- СИЛЫ ПРАВИТЕЛЬСТВА ----------------------------------------------------------

add("MP5", {
	Team = "G", Cat = 1, Class = "SMG", Name = "MP5", Caliber = "9×19", Price = 1300,
	Damage = 25, Rpm = 800, Auto = true, Mag = 30, Reserve = 120, Speed = 500, Pen = 0.4,
	Hip = 2.2, Aim = 0.5, Kick = { 0.46, 0.26, 0.38 }, Weight = 0.98, AimTime = 0.2, Reload = { 2.1, 2.7 },
	Style = "mag", Path = { 0, -14, -2, 12 }, BoltHand = "L", Optic = DOT,
	Shot = { 9117401258, 1.2, 0.8 }, Info = "Ровный и предсказуемый: хорош для комнат и коридоров.",
})
add("UMP", {
	Team = "G", Cat = 1, Class = "SMG", Name = "UMP-45", Caliber = ".45 ACP", Price = 1150,
	Damage = 32, Rpm = 600, Auto = true, Mag = 25, Reserve = 100, Speed = 430, Pen = 0.4,
	Hip = 2.3, Aim = 0.55, Kick = { 0.6, 0.3, 0.5 }, Weight = 0.98, AimTime = 0.21, Reload = { 2.1, 2.7 },
	Style = "mag", Path = { 0, -16, 0, 0 }, BoltHand = "L", Optic = DOT,
	Shot = { 9117401411, 0.95, 0.85 }, Info = "Тяжёлая медленная пуля. Вблизи хватает трёх попаданий.",
})
add("P90", {
	Team = "G", Cat = 1, Class = "SMG", Name = "P90", Caliber = "5,7×28", Price = 1900,
	Damage = 24, Rpm = 900, Auto = true, Mag = 50, Reserve = 100, Speed = 640, Pen = 0.7,
	Hip = 2.4, Aim = 0.55, Kick = { 0.42, 0.34, 0.34 }, Weight = 0.98, AimTime = 0.2, Reload = { 2.6, 3.1 },
	Style = "mag", Path = { 0, 12, 6, -8 }, BoltHand = "L", Optic = { Kind = "Dot", Zoom = 1.25, Default = true },
	Shot = { 9117397547, 1.34, 0.8 }, Info = "Магазин лежит сверху вдоль ствола, пятьдесят патронов.",
})
add("M870", {
	Team = "G", Cat = 1, Class = "Shotgun", Name = "Remington 870", Caliber = "12 / 70", Price = 1200,
	Damage = 16, Pellets = 8, Spread = 2.1, Rpm = 66, Auto = false, Mag = 7, Reserve = 28, Speed = 410, Pen = 0.3,
	Hip = 1.5, Aim = 0.42, Kick = { 3.4, 0.8, 2.1 }, Weight = 0.95, AimTime = 0.25, Reload = { 0.9, 1.2 }, Load = { 0.42, 0.55, 0.4 },
	Style = "shell", BoltHand = "L", Bolt = true, Pump = true, Optic = DOT,
	Shot = { 9112912621, 1, 1 }, Info = "Помповый, кучный и безотказный. Патроны вставляются по одному — зарядку можно прервать выстрелом.",
})
add("M1014", {
	Team = "G", Cat = 1, Class = "Shotgun", Name = "M1014", Caliber = "12 / 70", Price = 1800,
	Damage = 15, Pellets = 8, Spread = 2.4, Rpm = 190, Auto = false, Mag = 6, Reserve = 30, Speed = 410, Pen = 0.3,
	Hip = 1.7, Aim = 0.5, Kick = { 3, 1, 1.8 }, Weight = 0.93, AimTime = 0.27, Reload = { 0.9, 1.2 }, Load = { 0.42, 0.54, 0.4 },
	Style = "shell", BoltHand = "R", Optic = DOT,
	Shot = { 9112912848, 1, 1 }, Info = "Самозарядный. Второй выстрел догоняет первый раньше, чем противник упал.",
})

add("M4", {
	Team = "G", Cat = 2, Class = "AR", Name = "M4A1", Caliber = "5,56×45", Price = 2900,
	Damage = 31, Rpm = 750, Auto = true, Mag = 30, Reserve = 120, Speed = 900, Pen = 0.95,
	Hip = 2.7, Aim = 0.26, Kick = { 0.74, 0.34, 0.58 }, Weight = 0.95, AimTime = 0.24, Reload = { 2.2, 2.8 },
	Style = "mag", Path = { 0, -16, 0, 0 }, BoltHand = "L", Optic = DOT,
	Shot = { 9113193651, 1.03, 0.95 }, Info = "Лёгкий карабин на все случаи. Быстрая перезарядка.",
})
add("G36", {
	Team = "G", Cat = 2, Class = "AR", Name = "G36C", Caliber = "5,56×45", Price = 3000,
	Damage = 32, Rpm = 700, Auto = true, Mag = 30, Reserve = 120, Speed = 880, Pen = 0.95,
	Hip = 2.7, Aim = 0.24, Kick = { 0.7, 0.32, 0.56 }, Weight = 0.95, AimTime = 0.25, Reload = { 2.4, 3 },
	Style = "mag", Path = { 0, -12, -4, 20 }, BoltHand = "L", Optic = { Kind = "Dot", Zoom = 1.6, Default = true },
	Shot = { 9113177786, 1, 0.95 }, Info = "Коллиматор стоит с завода. Магазин прозрачный — видно остаток.",
})
add("FAMAS", {
	Team = "G", Cat = 2, Class = "AR", Name = "FAMAS", Caliber = "5,56×45", Price = 2600,
	Damage = 30, Rpm = 950, Auto = true, Mag = 25, Reserve = 125, Speed = 900, Pen = 0.95,
	Hip = 2.6, Aim = 0.32, Kick = { 0.8, 0.46, 0.55 }, Weight = 0.95, AimTime = 0.23, Reload = { 2.5, 3.1 },
	Style = "mag", Path = { 0, -16, 3, 0 }, BoltHand = "L", Optic = DOT,
	Shot = { 9113177810, 1.15, 0.95 }, Info = "Магазин за рукоятью, бешеный темп. 25 патронов уходят мигом.",
})

add("M24", {
	Team = "G", Cat = 3, Class = "Rifle", Name = "M24", Caliber = "7,62×51", Price = 2100,
	Damage = 92, Rpm = 48, Auto = false, Mag = 5, Reserve = 30, Speed = 1020, Pen = 2.3, Bolt = true,
	Hip = 5.2, Aim = 0.04, Kick = { 3, 0.6, 1.9 }, Weight = 0.93, AimTime = 0.35, Reload = { 3.2, 3.4 },
	Style = "clip", BoltHand = "R", Optic = { Kind = "X6", Zoom = 5, Default = true },
	Shot = { 9118174272, 0.98, 1.1 }, Info = "Ручной затвор и шестикратная оптика.",
})
add("M14", {
	Team = "G", Cat = 3, Class = "Rifle", Name = "M14", Caliber = "7,62×51", Price = 2300,
	Damage = 53, Rpm = 290, Auto = false, Mag = 20, Reserve = 60, Speed = 960, Pen = 2,
	Hip = 3.8, Aim = 0.12, Kick = { 1.75, 0.45, 1.2 }, Weight = 0.92, AimTime = 0.3, Reload = { 2.6, 3.2 },
	Style = "mag", Path = { 0, -11, -5, 24 }, BoltHand = "R", Optic = { Kind = "X4", Zoom = 3 },
	Shot = { 9118173999, 1.04, 1 }, Info = "Самозарядная, 20 патронов. Компромисс между темпом и силой.",
})
add("AWM", {
	Team = "G", Cat = 3, Class = "Rifle", Name = "AWM", Caliber = ".338 LM", Price = 4700,
	Damage = 124, Rpm = 41, Auto = false, Mag = 5, Reserve = 20, Speed = 1150, Pen = 3.4, Bolt = true,
	Hip = 6, Aim = 0.03, Kick = { 4, 0.7, 2.6 }, Weight = 0.86, AimTime = 0.42, Reload = { 3.1, 3.9 },
	Style = "mag", Path = { 0, -13, -2, 8 }, BoltHand = "R", Optic = { Kind = "X8", Zoom = 6.5, Default = true },
	Shot = { 9118174539, 0.86, 1.2 }, Info = "Пуля проходит через двух бойцов и кирпичную стенку.",
})

add("M249", {
	Team = "G", Cat = 4, Class = "MG", Name = "M249", Caliber = "5,56×45", Price = 4800,
	Damage = 33, Rpm = 750, Auto = true, Mag = 100, Reserve = 100, Speed = 880, Pen = 1.1,
	Hip = 4.5, Aim = 0.45, Kick = { 0.8, 0.5, 0.7 }, Weight = 0.81, AimTime = 0.42, Reload = { 5.2, 5.8 },
	Style = "belt", BoltHand = "R", Optic = DOT,
	Shot = { 9116335036, 1.02, 1 }, Info = "Лента в коробе, терпимая отдача. Удобно закрывать проход.",
})
add("M60", {
	Team = "G", Cat = 4, Class = "MG", Name = "M60", Caliber = "7,62×51", Price = 4400,
	Damage = 44, Rpm = 550, Auto = true, Mag = 100, Reserve = 100, Speed = 860, Pen = 2,
	Hip = 4.8, Aim = 0.5, Kick = { 1.1, 0.5, 0.95 }, Weight = 0.79, AimTime = 0.44, Reload = { 5.4, 6 },
	Style = "belt", BoltHand = "R", Optic = DOT,
	Shot = { 9116335315, 0.84, 1.1 }, Info = "Медленный и тяжёлый. Каждая пуля чувствуется.",
})
add("MG3", {
	Team = "G", Cat = 4, Class = "MG", Name = "MG3", Caliber = "7,62×51", Price = 5200,
	Damage = 41, Rpm = 1050, Auto = true, Mag = 100, Reserve = 100, Speed = 880, Pen = 2,
	Hip = 5.4, Aim = 0.65, Kick = { 1, 0.75, 0.85 }, Weight = 0.77, AimTime = 0.46, Reload = { 5.2, 5.8 },
	Style = "belt", BoltHand = "R", Optic = DOT,
	Shot = { 9113180341, 0.97, 1.05 }, Info = "Самый быстрый темп в игре: сотня патронов за шесть секунд.",
})

add("GLOCK", {
	Team = "G", Cat = 4, Class = "Pistol", Name = "Glock 17", Caliber = "9×19", Price = 0,
	Damage = 25, Rpm = 400, Auto = false, Mag = 17, Reserve = 51, Speed = 440, Pen = 0.3,
	Hip = 1.8, Aim = 0.5, Kick = { 1, 0.4, 0.65 }, Weight = 1, AimTime = 0.15, Reload = { 1.5, 1.9 },
	Style = "mag", Path = { 0, -16, 2, 0 }, BoltHand = "L", Slide = true,
	Shot = { 9114715210, 1.06, 0.85 }, Info = "Выдаётся бесплатно каждому.",
})
add("M9", {
	Team = "G", Cat = 4, Class = "Pistol", Name = "Beretta M9", Caliber = "9×19", Price = 400,
	Damage = 29, Rpm = 380, Auto = false, Mag = 15, Reserve = 45, Speed = 450, Pen = 0.35,
	Hip = 1.8, Aim = 0.42, Kick = { 1.1, 0.35, 0.7 }, Weight = 1, AimTime = 0.16, Reload = { 1.5, 1.9 },
	Style = "mag", Path = { 0, -16, 2, 0 }, BoltHand = "L", Slide = true,
	Shot = { 9114720234, 1, 0.85 }, Info = "Чуть точнее и злее «Глока».",
})
add("DEAGLE", {
	Team = "G", Cat = 4, Class = "Pistol", Name = "Desert Eagle", Caliber = ".50 AE", Price = 800,
	Damage = 58, Rpm = 190, Auto = false, Mag = 7, Reserve = 28, Speed = 540, Pen = 0.9,
	Hip = 2.8, Aim = 0.4, Kick = { 3, 0.7, 1.7 }, Weight = 0.98, AimTime = 0.2, Reload = { 1.8, 2.3 },
	Style = "mag", Path = { 0, -18, 2, 0 }, BoltHand = "L", Slide = true,
	Shot = { 9119296692, 0.9, 1 }, Info = "Бьёт как винтовка, лягается так же.",
})

-- Обрез есть только на редких картах по мотивам кино
list.OBREZ = {
	Id = "OBREZ", Team = "T", Cat = 1, Class = "Shotgun", Name = "Обрез", Caliber = "12×70", Price = 600, Film = true,
	Damage = 16, Pellets = 9, Spread = 5.2, Rpm = 260, Auto = false, Mag = 2, Reserve = 24, Speed = 360, Pen = 0.25,
	Hip = 2.2, Aim = 0.9, Kick = { 5.2, 1.6, 3 }, Weight = 1, AimTime = 0.14, Reload = { 0.7, 0.9 }, Load = { 0.4, 0.45, 0.35 },
	Style = "shell", BoltHand = "R",
	Shot = { 9112912106, 0.92, 1.1 }, Info = "Двустволка, которой укоротили жизнь. Два выстрела в упор — и нужно бежать.",
}

-- Кнопочный телефон «Камикадзе»: седьмой слот
list.PHONE = {
	Id = "PHONE", Team = "T", Cat = 0, Class = "Bomb", Name = "Телефон", Caliber = "", Price = 0,
	Damage = 0, Rpm = 60, Auto = false, Mag = 0, Reserve = 0, Speed = 0, Pen = 0, Hip = 0, Aim = 0, Kick = { 0, 0, 0 },
	Weight = 1, AimTime = 0.2, Reload = { 1, 1 }, Style = "mag", BoltHand = "L", Info = "Кнопочный аппарат из девяностых. Один звонок.",
}

list.CASE = {
	Id = "CASE", Team = "T", Cat = 0, Class = "Bomb", Name = "Портфель", Caliber = "", Price = 0,
	Damage = 0, Rpm = 60, Auto = false, Mag = 0, Reserve = 0, Speed = 0, Pen = 0, Hip = 0, Aim = 0, Kick = { 0, 0, 0 },
	Weight = 0.9, AimTime = 0.2, Reload = { 1, 1 }, Style = "mag", BoltHand = "L", Info = "Портфель с бумагами. Донесите его до своей базы.",
}

-- Заряд: занимает третий слот у одного из мятежников
list.C4 = {
	Id = "C4", Team = "T", Cat = 0, Class = "Bomb", Name = "Заряд", Caliber = "", Price = 0,
	Damage = 0, Rpm = 60, Auto = false, Mag = 0, Reserve = 0, Speed = 0, Pen = 0, Hip = 0, Aim = 0, Kick = { 0, 0, 0 },
	Weight = 0.98, AimTime = 0.2, Reload = { 1, 1 }, Style = "mag", BoltHand = "L", Info = "Закладывается на точке А или Б клавишей F.",
}

-- ГРАНАТЫ -----------------------------------------------------------------
-- Slot — ячейка в руках (4–6), Carry — сколько можно нести, Fuse — секунд до подрыва.

local function nade(id, team, kind, slot, def)
	def.Id, def.Team, def.Kind, def.Slot = id, team, kind, slot
	def.Cat, def.Class, def.Caliber = 6, "Grenade", "граната"
	def.Rpm, def.Auto, def.Mag, def.Reserve, def.Speed, def.Pen, def.Hip, def.Aim = 60, false, 1, 0, 0, 0.3, 0, 0
	def.Kick, def.Weight, def.AimTime, def.Reload, def.Style, def.BoltHand = { 0, 0, 0 }, 1, 0.2, { 1, 1 }, "mag", "L"
	def.Damage = def.Damage or 0
	list[id] = def
	table.insert(order[team][6], id)
end
nade("F1", "T", "Frag", 4, { Name = "Ф-1", Price = 300, Damage = 165, Radius = 34, Fuse = 3.4, Carry = 1, Info = "Осколочная. Бьёт всех, кто не за укрытием, отскакивает от стен." })
nade("RDG", "T", "Smoke", 5, { Name = "РДГ-2", Price = 250, Radius = 13, Fuse = 2.2, Time = 17, Carry = 1, Info = "Дым на 15 секунд. Боты сквозь него тоже не видят." })
nade("ZARYA", "T", "Flash", 6, { Name = "Заря-2", Price = 200, Radius = 75, Fuse = 1.7, Carry = 2, Info = "Слепит и глушит. Отвернитесь перед взрывом." })
nade("M67", "G", "Frag", 4, { Name = "M67", Price = 300, Damage = 160, Radius = 36, Fuse = 3.4, Carry = 1, Info = "Осколочная. Круглая, далеко катится." })
nade("M18", "G", "Smoke", 5, { Name = "M18", Price = 250, Radius = 13, Fuse = 2.2, Time = 17, Carry = 1, Info = "Дымовая завеса для штурма точки." })
nade("M84", "G", "Flash", 6, { Name = "M84", Price = 200, Radius = 75, Fuse = 1.7, Carry = 2, Info = "Свето-шумовая. Бросайте за угол, потом входите." })

-- Дрон не купить: он выпадает в режиме 15 на 15. Здесь лежит описание его заряда
nade("FPV", "T", "Frag", 4, { Name = "FPV-дрон", Price = 0, Damage = 210, Radius = 30, Fuse = 0, Carry = 0, Info = "" })
table.remove(order.T[6])

-- БРОНЕЖИЛЕТЫ -----------------------------------------------------------------
-- Предел защиты в той же шкале, что и сила патрона (THREAT): Soft — мягкая часть, Plate — пластина
-- спереди, Back — сзади, Helm — каска, Side — есть бока. Armor — запас прочности пластины.
-- Как это считается при попадании, см. server/arena/Armor.

local vests = {}
local function vest(id, def)
	def.Id = id
	def.Cat = 5
	def.IsVest = true
	def.Helmet = def.Helm ~= nil
	vests[id] = def
	if def.Team then
		table.insert(order[def.Team][5], id)
	end
end

-- Сила патрона вблизи: чем пробивают сталь и керамику
local THREAT = {
	["12×70"] = 0.8, ["12 / 70"] = 0.8, ["23×75"] = 0.95, ["9×18"] = 1, [".45 ACP"] = 1.1, ["9×19"] = 1.3, ["7,62×25"] = 1.75, [".50 AE"] = 2,
	["5,7×28"] = 2.2, ["9×39"] = 2.9, ["5,45×39"] = 3.2, ["5,56×45"] = 3.2, ["7,62×39"] = 3.3, ["7,62×51"] = 4.6, ["7,62×54R"] = 4.7, [".338 LM"] = 6.5,
}
function Weapons.threat(def): number
	return THREAT[def and def.Caliber or ""] or 1.2 -- осколки
end

-- Самый сильный патрон, который держит эта защита: 0 — только осколки … 4 — винтовка
Weapons.HOLDS = { [0] = "осколки", "слабый пистолет", "пистолет и ПП", "автомат", "винтовку" }
function Weapons.holds(rating: number?): number
	local r = rating or 0
	return if r >= 4.8 then 4 elseif r >= 3.4 then 3 elseif r >= 1.9 then 2 elseif r >= 1.3 then 1 else 0
end

vest("V6B2", { Team = "T", Level = 1, Name = "6Б2", Price = 650, Soft = 1.4, Plate = 1.95, Back = 1.95, Armor = 45, Weight = 1, Info = "Тонкий титан в ткани: осколки и пистолет. Автомат шьёт его насквозь." })
vest("V6B3", { Team = "T", Level = 2, Name = "6Б3 + СШ-68", Price = 1000, Soft = 1.5, Plate = 3.45, Back = 3, Helm = 1.35, Armor = 75, Weight = 0.97, Info = "Титановые пластины и стальная каска. Одну автоматную пулю в грудь держит, вторую вряд ли." })
vest("V6B5", { Team = "T", Level = 3, Name = "6Б5-19 + СШ-68", Price = 1600, Soft = 1.6, Plate = 4.85, Back = 3.5, Helm = 1.5, Armor = 110, Side = true, Weight = 0.93, Info = "Керамика. Держит несколько автоматных пуль или одну винтовочную, но заметно тяжелее." })
vest("PASGT", { Team = "G", Level = 1, Name = "PASGT", Price = 650, Soft = 1.95, Plate = 1.95, Back = 1.95, Armor = 45, Weight = 1, Info = "Мягкий кевлар: осколки и пистолет. От автомата не спасёт." })
vest("OTV", { Team = "G", Level = 2, Name = "Interceptor + шлем", Price = 1000, Soft = 1.6, Plate = 3.45, Back = 3, Helm = 1.5, Armor = 75, Weight = 0.97, Info = "Жилет с плитами и шлем с креплением под прибор. Автомат держит один раз." })
vest("IOTV", { Team = "G", Level = 3, Name = "IOTV + шлем", Price = 1600, Soft = 1.7, Plate = 4.85, Back = 3.5, Helm = 1.7, Armor = 110, Side = true, Weight = 0.93, Info = "Керамика спереди, сзади и с боков. Руки, шею и лицо не закрывает ни один жилет." })

-- Броня «Камикадзе»: не продаётся, приходит с классом. Full — пластины с головы до ног
vest("SUIT", { Level = 3, Name = "Штурмовой панцирь", Price = 0, Soft = 6, Plate = 6, Back = 6, Helm = 6, Armor = 420, Weight = 1.12, Kg = 0, Full = true, Info = "Титан и керамика с головы до ног. Весит как куртка: в нём бегают быстрее всех." })

-- Бинт: не занимает руки, H — себе, E — лежащему товарищу
list.BANDAGE = {
	Id = "BANDAGE", Cat = 5, Class = "Medic", Name = "Бинт", Caliber = "", Price = 200, Carry = 2,
	Damage = 0, Rpm = 60, Auto = false, Mag = 1, Reserve = 0, Speed = 0, Pen = 0, Hip = 0, Aim = 0, Kick = { 0, 0, 0 },
	Weight = 1, AimTime = 0.2, Reload = { 1, 1 }, Style = "mag", BoltHand = "L", Info = "H — перевязать себя. F рядом с раненым товарищем — поднять его на ноги.",
}
table.insert(order.T[5], "BANDAGE")
table.insert(order.G[5], "BANDAGE")

-- Набор сапёра: только спецназу и только там, где закладывают заряд. Вдвое быстрее, места не занимает
list.KIT = {
	Id = "KIT", Team = "G", Cat = 5, Class = "Medic", Kit = true, Name = "Набор сапёра", Caliber = "", Price = 400, Carry = 1,
	Damage = 0, Rpm = 60, Auto = false, Mag = 1, Reserve = 0, Speed = 0, Pen = 0, Hip = 0, Aim = 0, Kick = { 0, 0, 0 },
	Weight = 1, AimTime = 0.2, Reload = { 1, 1 }, Style = "mag", BoltHand = "L", Info = "Кусачки и щупы: заряд снимается вдвое быстрее. Подойдите к заряду и держите F.",
}
table.insert(order.G[5], "KIT")

Weapons.List = list
Weapons.Vests = vests
Weapons.Order = order

-- Что продают команде. На кино-картах выбор свой: стволы того времени и одинаковые для обеих сторон
local shelves = {}
function Weapons.shelf(team: string, arms: { string }?): { { string } }
	if not arms then
		return order[team]
	end
	local key = team .. table.concat(arms, ",")
	local out = shelves[key]
	if not out then
		out = { {}, {}, {}, {}, order[team][5], order[team][6] }
		for _, id in arms do
			local def = list[id]
			if def.Price > 0 or def.Team == team then
				table.insert(out[def.Cat], id)
			end
		end
		shelves[key] = out
	end
	return out
end

function Weapons.sold(id: string, team: string, arms: { string }?): boolean
	for _, row in Weapons.shelf(team, arms) do
		if table.find(row, id) then
			return true
		end
	end
	return false
end

Weapons.Default = { T = "PM", G = "GLOCK" }

function Weapons.get(id: string?): any
	return id and list[id] or nil
end

-- Пулемёты и снайперские с сошками
local BIPOD = { RPK = true, PKM = true, DP = true, AWM = true, M249 = true, M60 = true, MG3 = true }
--[[
	Насколько сильно пуля рвёт тело, а не прошивает его насквозь. Автоматная оставляет узкий канал: рёбра она
	не раскроет, сколько ни стреляй. Вскрывают грудь картечь в упор, винтовка крупного калибра и взрыв.
]]
function Weapons.tear(def: any): number
	if not def or def.Pellets then
		return 1
	elseif def.Damage and def.Damage >= 110 then
		return 1.1
	elseif def.Class == "Rifle" then
		return 0.45
	elseif def.Class == "MG" or def.Class == "AR" then
		return 0.28
	end
	return 0.15
end

function Weapons.hasBipod(id: string?): boolean
	return id ~= nil and BIPOD[id] == true
end

-- Вес в килограммах: сколько боец несёт на себе
local MASS = { Pistol = 1, SMG = 3, AR = 4, Rifle = 5, MG = 9, Shotgun = 3.6, Grenade = 0.5, Bomb = 9 }
function Weapons.load(slots: { any }, vestId: string?, bandages: number?): number
	local vest = Weapons.vest(vestId)
	local kg = 3 + (if vest then vest.Kg or vest.Level * 3 else 0) + (bandages or 0) * 0.2
	for i = 1, 6 do
		local w = slots[i]
		local def = w and Weapons.get(w.id)
		if def then
			kg += (MASS[def.Class] or 1) * (if def.Class == "Grenade" then w.mag or 1 else 1)
			if def.Mag > 0 and def.Class ~= "Grenade" then
				kg += (w.reserve or 0) * (if def.Class == "Rifle" or def.Class == "MG" then 0.024 else 0.014)
			end
		end
	end
	return kg
end

function Weapons.vest(id: string?): any
	return id and vests[id] or nil
end

-- Сколько времени займёт перезарядка: патроны дробовика вставляются по одному
function Weapons.reloadTime(def, empty: boolean, shells: number?): number
	if def.Load then
		return def.Load[1] + def.Load[2] * (shells or 1) + def.Load[3] * (if empty and def.Style == "shell" then 1.4 else 1)
	end
	return def.Reload[if empty then 2 else 1]
end

function Weapons.any(id: string?): any
	return id and (list[id] or vests[id]) or nil
end

-- Ячейка, которую занимает предмет
function Weapons.slot(def): number
	return if def.Class == "Grenade" then def.Slot elseif def.Class == "Pistol" then 2 elseif def.Class == "Bomb" then 3 else 1
end

function Weapons.isPistol(def): boolean
	return def.Class == "Pistol"
end

return Weapons
