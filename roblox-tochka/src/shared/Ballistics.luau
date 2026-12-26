--[[
	Баллистика, общая для сервера и клиента.
	Сервер считает по ней настоящие попадания, клиент — видимый полёт пули.
	Одинаковые входные данные дают одинаковую траекторию, поэтому картинка совпадает с уроном.
]]
local Ballistics = {}

-- В игре эти два типа даёт движок. Вне Roblox (tools/*.luau — аудит энергии,
-- частот и света) остаются те же таблицы, иначе модуль не загрузить headless.
local Vector3 = Vector3 or { new = function(x, y, z) return { x, y, z } end }
local Enum = Enum or {
	Material = setmetatable({}, { __index = function(_, k) return k end }),
	RaycastFilterType = { Include = 0, Exclude = 1 },
}
Ballistics.Gravity = Vector3.new(0, -34, 0)
Ballistics.Drag = 0.16
Ballistics.MaxDistance = 700
-- Пуля отскакивает один раз и быстро гаснет. Раньше отскоков было до трёх подряд, а по металлу
-- вскользь они выпадали почти всегда, поэтому очередь звенела и искрила без конца.
Ballistics.MaxRicochets = 1
Ballistics.RicochetSpeed = 0.42
Ballistics.RicochetReach = 45 -- дальше отскочившая пуля не летит

export type Surface = { hard: number, rico: number, fx: string }

local M = Enum.Material
local function group(list, hard, rico, fx, out)
	for _, mat in list do
		out[mat] = { hard = hard, rico = rico, fx = fx }
	end
end

-- hard — сколько «пробивной силы» съедает один стад толщины, rico — склонность к рикошету
local SURFACES: { [Enum.Material]: Surface } = {}
group({ M.Concrete, M.Brick, M.Sandstone, M.Slate, M.Granite, M.Marble, M.Cobblestone, M.Pavement, M.Limestone, M.Basalt, M.Rock, M.Asphalt, M.Plaster, M.CeramicTiles }, 1.6, 0.24, "stone", SURFACES)
group({ M.Wood, M.WoodPlanks, M.Cardboard }, 0.4, 0.03, "wood", SURFACES)
group({ M.Metal, M.DiamondPlate, M.CorrodedMetal, M.Foil }, 2.2, 0.34, "metal", SURFACES)
group({ M.Glass, M.ForceField }, 0.1, 0, "glass", SURFACES)
group({ M.Sand, M.Ground, M.Grass, M.LeafyGrass, M.Mud, M.Salt }, 1, 0.05, "dirt", SURFACES)
group({ M.Snow, M.Ice, M.Glacier }, 0.7, 0.05, "snow", SURFACES)
group({ M.Fabric, M.Carpet, M.Leather, M.Rubber }, 0.25, 0, "cloth", SURFACES)
group({ M.Plastic, M.SmoothPlastic, M.Neon }, 0.6, 0.08, "plastic", SURFACES)
local DEFAULT: Surface = { hard = 1.2, rico = 0.1, fx = "stone" }

function Ballistics.surface(material: Enum.Material): Surface
	return SURFACES[material] or DEFAULT
end

-- Один шаг полёта: сопротивление воздуха + падение пули.
function Ballistics.step(pos: Vector3, vel: Vector3, dt: number): (Vector3, Vector3)
	local v1 = vel * math.exp(-Ballistics.Drag * dt) + Ballistics.Gravity * dt
	return pos + (vel + v1) * (0.5 * dt), v1
end

-- Разброс из общего зерна: клиент и сервер отклоняют пулю одинаково.
function Ballistics.spread(look: Vector3, degrees: number, seed: number): Vector3
	if degrees <= 0.001 then
		return look.Unit
	end
	local rng = Random.new(seed)
	local r = rng:NextNumber() * math.rad(degrees)
	local a = rng:NextNumber() * math.pi * 2
	local up = if math.abs(look.Unit.Y) > 0.98 then Vector3.xAxis else Vector3.yAxis
	local base = CFrame.lookAt(Vector3.zero, look, up)
	return (base * CFrame.Angles(math.sin(a) * r, math.cos(a) * r, 0)).LookVector
end

-- Направления дробин: пучок вокруг оси выстрела. Сервер и клиент получают его из одного зерна
function Ballistics.pellets(def, dir: Vector3, seed: number): { Vector3 }
	if not def.Pellets then
		return { dir }
	end
	local out = {}
	for i = 1, def.Pellets do
		out[i] = Ballistics.spread(dir, def.Spread * (if i <= 2 then 0.35 else 1), seed + i * 101)
	end
	return out
end

-- Луч против повёрнутого бокса. Возвращает долю пути 0…1 и нормаль.
function Ballistics.rayBox(from: Vector3, dir: Vector3, cf: CFrame, half: Vector3): (number?, Vector3?)
	local o = cf:PointToObjectSpace(from)
	local d = cf:VectorToObjectSpace(dir)
	local t0, t1 = 0, 1
	local normal = Vector3.zero
	local os, ds, hs = { o.X, o.Y, o.Z }, { d.X, d.Y, d.Z }, { half.X, half.Y, half.Z }
	local axes = { Vector3.xAxis, Vector3.yAxis, Vector3.zAxis }
	for i = 1, 3 do
		if math.abs(ds[i]) < 1e-7 then
			if math.abs(os[i]) > hs[i] then
				return nil, nil
			end
		else
			local a = (-hs[i] - os[i]) / ds[i]
			local b = (hs[i] - os[i]) / ds[i]
			local sign = -1
			if a > b then
				a, b = b, a
				sign = 1
			end
			if a > t0 then
				t0 = a
				normal = axes[i] * sign
			end
			t1 = math.min(t1, b)
			if t0 > t1 then
				return nil, nil
			end
		end
	end
	if normal == Vector3.zero then
		normal = -d.Unit
	end
	return t0, cf:VectorToWorldSpace(normal)
end

-- Расстояние от точки до отрезка: по нему считается свист пули и испуг.
function Ballistics.pointToSegment(p: Vector3, a: Vector3, b: Vector3): (number, Vector3)
	local ab = b - a
	local len2 = ab:Dot(ab)
	local t = if len2 > 1e-6 then math.clamp((p - a):Dot(ab) / len2, 0, 1) else 0
	local c = a + ab * t
	return (p - c).Magnitude, c
end

-- Толщина преграды по ходу пули (nil — толще, чем пуля способна пройти).
function Ballistics.thickness(hit: RaycastResult, dir: Vector3, max: number): number?
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = { hit.Instance }
	local back = workspace:Raycast(hit.Position + dir * max, -dir * max, params)
	if back then
		return math.max(0.02, (back.Position - hit.Position).Magnitude)
	end
	return nil
end

--[[
	Встреча с преградой. Возвращает "ricochet", "pass" или "stop", остаток силы и толщину.
	power — пробивная сила пули до удара, seed — общее зерно выстрела.
]]
function Ballistics.interact(hit: RaycastResult, dir: Vector3, power: number, seed: number, ricochets: number?): (string, number, number)
	local s = Ballistics.surface(hit.Material)
	local cos = math.abs(dir:Dot(hit.Normal))
	if cos < 0.3 and s.rico > 0 and (ricochets or 0) < Ballistics.MaxRicochets then
		local roll = Random.new(seed + 77):NextNumber()
		if roll < s.rico * (1.5 - cos * 3) then
			return "ricochet", power * 0.3, 0
		end
	end
	local thick = Ballistics.thickness(hit, dir, math.min(6, power / s.hard + 0.3))
	if thick then
		local cost = thick * s.hard
		if cost < power then
			return "pass", power - cost, thick
		end
	end
	return "stop", 0, 0
end

function Ballistics.reflect(dir: Vector3, normal: Vector3): Vector3
	return (dir - normal * (2 * dir:Dot(normal))).Unit
end

--[[
	Конечная баллистика: что пуля делает с телом.

	Снаружи сюда приходит одно число — force, доля дульной энергии, которая у
	пули ещё осталась (её считает Bullets: падение на дистанции, стены, стекло).
	Дальше всё выводится из паспорта патрона: массы, скорости и формы пули.

	Формулы учебные, останавливающее действие считают именно так:
	  v      = v0 * sqrt(force)        энергия пропорциональна квадрату скорости
	  E      = m * v^2 / 2             джоули
	  lambda = m / (rho * Cd * A)      путь, на котором пуля отдаёт телу энергию
	  dump   = E * (1 - exp(-L/lambda)) сколько ушло в ткань на глубине L
	  dens   = dump / L                энергия на сантиметр раны: из неё растёт
	                                     временная полость, которая рвёт ткань
	                                     вокруг канала в разы шире самой пули

	Из этих четырёх строк выходит всё разнообразие ран:
	  Лёгкая винтовочная (5,45/5,56) на скорости выше ~620 м/с в первые два
	  сантиметра ложится бортом и рвётся — плотность энергии 60-70 Дж/см,
	  разорванная рана, выход втрое шире входа. На 300 метрах та же пуля идёт
	  носом до конца, dens падает до 10 Дж/см и рана становится пистолетной.
	  Тяжёлая тупая (.45 ACP, 9x39) тормозит плавно: канал широкий, но короткий,
	  рвана мало, кость ломает надёжно, в теле остаётся чаще.
	  Быстрая маленькая (7,62x25, 5,7x28) проходит навылет и оставляет щель:
	  энергии мало, плотность тоже, зато пробитие большое.
]]

-- Толщина тела по анатомии, в сантиметрах. Деталь в игре тоньше человека,
-- но рану считает человек: иначе в «плече» из двух студей пуля вела бы себя
-- как в груди.
Ballistics.Flesh = {
	Head = 15, Chest = 21, Stomach = 19, Pelvis = 19, Back = 20, Shoulder = 13,
	ArmL = 9, ArmR = 9, LegL = 14, LegR = 14, Hand = 5, Foot = 7,
}

-- Сколько джоулей уходит на то, чтобы сломать кость в этой зоне, и насколько
-- кость тормозит пулю сверх мягких тканей (в долях той же длины торможения).
Ballistics.Bone = {
	Head = { J = 65, cost = 3.2, cm = 1.2 }, Chest = { J = 40, cost = 2.4, cm = 1.6 },
	Stomach = { J = 35, cost = 2.2, cm = 1.4 }, Pelvis = { J = 60, cost = 2.8, cm = 2 },
	Back = { J = 40, cost = 2.4, cm = 1.6 }, Shoulder = { J = 50, cost = 2.6, cm = 1.4 },
	ArmL = { J = 45, cost = 2.6, cm = 1.1 }, ArmR = { J = 45, cost = 2.6, cm = 1.1 },
	LegL = { J = 95, cost = 3, cm = 2.2 }, LegR = { J = 95, cost = 3, cm = 2.2 },
	Hand = { J = 25, cost = 2, cm = 1 }, Foot = { J = 30, cost = 2, cm = 1.2 },
}

-- Паспорта патронов: масса пули в граммах, дульная скорость, диаметр. Цифры
-- взяты из штатных боеприпасов, а не подобраны под баланс.
Ballistics.Rounds = {
	["9×18"] = { g = 5.7, v = 295, mm = 9.2, tip = "RN" }, -- 57-Н-181, тупая, лёгкая
	["9×19"] = { g = 8.0, v = 360, mm = 9.01, tip = "RN" }, -- 124 gr FMJ
	["7,62×25"] = { g = 5.5, v = 430, mm = 7.83, tip = "SP" }, -- ТТ/ППШ: острая и быстрая
	[".45 ACP"] = { g = 15.0, v = 255, mm = 11.43, tip = "RN" }, -- тяжёлый брусок, дозвук
	["5,7×28"] = { g = 2.0, v = 715, mm = 5.7, tip = "AP" }, -- SS190: сердечник, не ложится
	["5,45×39"] = { g = 3.4, v = 900, mm = 5.6, tip = "SP" }, -- 7Н6: лёгкая, рвётся на куски
	["5,56×45"] = { g = 3.6, v = 880, mm = 5.7, tip = "SP" }, -- M193: то же у американцев
	["7,62×39"] = { g = 7.9, v = 715, mm = 7.92, tip = "SP" }, -- 57-Н-231: тяжёлая, кувыркается
	["7,62×54R"] = { g = 9.6, v = 820, mm = 7.92, tip = "SP" }, -- ЛПС: СВД, ПКМ, Мосин
	["7,62×51"] = { g = 9.5, v = 840, mm = 7.82, tip = "SP" }, -- M80
	["9×39"] = { g = 16.2, v = 290, mm = 9.3, tip = "SP", yaw = 2.4, turn = 190 }, -- СП-6: короткий и тяжёлый, ложится сразу
	[".338 LM"] = { g = 16.2, v = 900, mm = 8.6, tip = "SP" }, -- магнум
	[".50 AE"] = { g = 19.4, v = 470, mm = 12.7, tip = "HP" }, -- экспансивный «пятдесятый»
	["12×70"] = { g = 3.3, v = 400, mm = 8.4, tip = "PB" }, -- одна дробина #00
	["12 / 70"] = { g = 3.3, v = 400, mm = 8.4, tip = "PB" },
	["23×75"] = { g = 2.0, v = 390, mm = 6.2, tip = "PB" }, -- «Звезда»: дробь 23-го калибра
}

-- Форма пули: лобовое сопротивление носом, как быстро ложится бортом (см) и с
-- какой скорости это начинается, длина в калибрах для бортовой площади.
local TIP = {
	RN = { cd = 0.55, yaw = 6.0, turn = 180, eta = 0.5, long = 1.7 }, -- круглая: рыскает сразу, но поздно
	SP = { cd = 0.30, yaw = 1.8, turn = 620, eta = 0.35, long = 3.0 }, -- острая: ложится бортом на высокой скорости
	HP = { cd = 0.60, yaw = 1.2, turn = 150, eta = 0.55, long = 1.6 }, -- экспансивная: раскрывается и остаётся
	AP = { cd = 0.28, yaw = 12.0, turn = 950, eta = 0.12, long = 3.4 }, -- бронебойная: идёт как по маслу
	PB = { cd = 0.70, yaw = 1.5, turn = 120, eta = 0.3, long = 1.2 }, -- шарик дроби
}
-- eta — какая доля пути пуля идёт бортом: переворот не мгновенный, тяжёлая
-- длинная пуля успевает сделать несколько колебаний и выправиться, а лёгкая
-- разваливается. Отсюда разница: 7,62×39 проходит корпус насквозь, а 5,45 на
-- той же скорости остаётся внутри.
local RHO = 1040
local EXIT = 14 -- джоулей достаточно, чтобы пробить кожу с обратной стороны
local cache: { [string]: any } = {}

-- Паспорт патрона по оружию: масса, скорость, форма. Считается один раз на
-- калибр и живёт в таблице.
function Ballistics.round(def): any
	local key = if def and def.Caliber then def.Caliber .. (if def.Pellets then "#" else "") else "?"
	local hit = cache[key]
	if hit then
		return hit
	end
	local r = (def and def.Caliber and Ballistics.Rounds[def.Caliber])
		or { g = 8, v = 400, mm = 9, tip = "RN" }
	local t = TIP[r.tip] or TIP.RN
	local mass = r.g / 1000
	local nose = math.pi * (r.mm / 2000) ^ 2
	local side = (r.mm / 1000) * (r.mm / 1000) * t.long
	local out = {
		g = r.g, mm = r.mm, v0 = r.v, tip = r.tip, mass = mass,
		nose = nose, side = side, cd = t.cd, yawed = 0,
		-- путь до переворота: чем быстрее пуля, тем раньше её разворачивает
		yaw = r.yaw or t.yaw, turn = r.turn or t.turn,
		eta = t.eta,
		-- лёгкая тонкая оболочка на большой скорости рвётся (5,45/5,56)
		frag = r.mm <= 6.1 and r.tip == "SP",
		E0 = 0.5 * mass * r.v * r.v,
	}
	cache[key] = out
	return out
end

-- Скорость и энергия в момент удара. force — доля энергии, значит скорость
-- падает как корень: после стены с половиной энергии пуля летит в 0,7 раза
-- медленнее, а не вдвое.
function Ballistics.impact(def, force: number?): (number, number)
	local r = Ballistics.round(def)
	local v = r.v0 * math.sqrt(math.clamp(force or 1, 0.02, 1))
	return v, 0.5 * r.mass * v * v
end

--[[
	Класс раны. zone — куда вошло, bone — задела ли кость на пути (сервер знает
	это по детали), deep — сколько сантиметров ткани осталось за спиной.
	Возвращает: cav — во сколько раз рана шире канала пули (временная полость),
	perm — диаметр постоянного канала в миллиметрах, dump — сколько джоулей
	осталось в теле, resid — что вышло с другой стороны, exit — навылет ли.
]]
function Ballistics.wound(def, force: number?, zone: string?, bone: boolean?, deep: number?)
	local r = Ballistics.round(def)
	local v, e = Ballistics.impact(def, force)
	local L = (deep or Ballistics.Flesh[zone] or 18)
	local lam = r.mass / (RHO * r.cd * r.nose) * 100 -- в сантиметрах
	local rest, dump = e, 0
	-- первый участок: пуля ещё идёт носом вперёд
	local straight = r.turn <= v and math.min(L, r.yaw) or L
	local gain = 1 - math.exp(-straight / lam)
	dump += e * gain
	rest = e - dump
	-- второй участок: лёгшая бортом пуля тормозит в разы резче, а лёгкая
	-- оболочка на этом же месте рвётся и сыплет осколки вперёд
	local turned = false
	if r.turn <= v and L > straight then
		turned = true
		-- бортовая площадь не выключает носовую: пуля идёт бортом не весь путь,
		-- поэтому берём смесь eta — доля пути, пройденного поперёк
		local area = r.nose + r.eta * (r.side - r.nose)
		local cd = r.cd + r.eta * (1.1 - r.cd)
		local side = r.mass / (RHO * cd * area) * 100
		if r.frag and v > 780 then
			side *= 0.35 -- оболочка рвалась: осколки тормозят сразу и веером
		end
		local part = 1 - math.exp(-(L - straight) / side)
		dump += rest * part
		rest -= rest * part
	end
	-- кость: свой участок пути со своим торможением
	local b = Ballistics.Bone[zone] or Ballistics.Bone.Chest
	if bone then
		-- кость отнимает свою долю энергии и тормозит пулю сильнее ткани
		local cost = math.min(rest * 0.7, b.J)
		dump += cost
		rest -= cost
		L += b.cm * 2.4
	end
	local dens = dump / math.max(L, 1)
	return {
		mm = r.mm, v = v, J = e, L = L,
		dump = dump, resid = rest, dens = dens,
		-- временная полость: 1 — пуля проделала ровно свой канал, 2 — разорвала
		-- ткань вдвое шире. Насыщение purposely мягкое: выше 2,2 рваной раны не
		-- бывает, даже у магнума.
		cav = 1 + 1.25 * dens / (dens + 70),
		perm = r.mm * (if r.tip == "HP" and v > 240 then 1.9 elseif turned then 1.3 else 1),
		frag = r.frag and v > 780,
		tumble = turned, bone = bone == true, tip = r.tip, g = r.g,
		-- на выходе нужно не только пробить кожу: чем глубже рана и тяжелее
		-- ткань на пути, тем больше энергии должно остаться
		exit = rest > EXIT + (L - 12) * 0.9,
	}
end

--[[
	Какая доля попаданий в зону приходится на кость. Бедро — это в основном
	кость, живот — костей не имеет вовсе, в груди пуля встречает рёбра. По этому
	же числу сервер решает, тратить энергию на перелом или ткань идёт целиком.
--]]
Ballistics.Share = {
	Head = 0.6, Chest = 0.34, Stomach = 0.12, Pelvis = 0.5, Back = 0.36, Shoulder = 0.4,
	ArmL = 0.26, ArmR = 0.26, LegL = 0.4, LegR = 0.4, Hand = 0.55, Foot = 0.5,
	Neck = 0.5,
}

-- Импульс удара, кг·м/с: по нему решают, толкнёт ли человека назад. .45 ACP
-- несёт вдвое больше импульса, чем 5,7×28, при той же дырке в ткани.
function Ballistics.momentum(def, force: number?): number
	local v = Ballistics.impact(def, force)
	return Ballistics.round(def).mass * v
end

-- Плотность энергии удара: по ней решают, сломается ли кость и порвётся ли
-- сосуд. Возвращает Дж, Дж/см и класс раны одним вызовом.
function Ballistics.strike(def, force: number?, zone: string?, bone: boolean?)
	local w = Ballistics.wound(def, force, zone, bone)
	return w.J, w.dens, w
end

--[[
	Тяжесть раны: множители, которые сервер подставляет в прежние формулы
	травм (см. Trauma.hurt). Живут они здесь, а не в серверном модуле: считаются
	они из терминальной баллистики, и проверять их должен тот же код, который
	играет, — tools/severcheck.luau грузит этот модуль без Roblox.

	Нормировка. Плотность энергии устроена так, что лёгкое и кишечник от
	винтовки в упор рвутся заметнее, чем давала прежняя шкала «тяжести пули».
	Суммарно это сдвигало выбытия вперёд на несколько секунд и ломало подогнанные
	сценарии, поэтому множители приравнены к прежним в среднем по арсеналу:
	сверка по 34 стволам на дистанциях 5..250 м даёт Перелом 0.93, Рёбра 0.93,
	Лёгкое 0.99, Кишечник 1.00, Позвоночник 1.01, Глаз 1.05, Артерия 0.92.
	Разница между стволами при этом остаётся — и именно она и есть физика:
	9 мм ломает кость в 0.84 раза реже прежнего, автомат 5,45 — в 1.2 раза
	чаще, снайперская пуля на дистанции, наоборот, реже (0.67): прежнее правило
	смотрело только в паспорт оружия и не знало ни про дальность, ни про то, что
	на 200 метрах 7,62×54R уже не кувыркается в ткани.
--]]
Ballistics.Norm = {
	REF = 55, -- Дж/см: плотность энергии АК-74 в упор, от неё считается масштаб
	-- Кость ломается не линейно по энергии: зависимость заметно сплюснута —
	-- exponent 0.35 вместо 0.5. Иначе 5,45 с её кувырканием на 25 метрах давала
	-- перелом в 1.4 раза чаще прежнего и бой уходил вперёд графика.
	Power = 0.28,
	Floor = 0.7,
	Ceiling = 1.12,
	Bone = 1.15, -- кость на пути: та же пуля делает рану в разы серьёзнее
	Miss = 0.92, -- и немного реже ломает, когда прошла мимо кости
	Lung = 0.92,
	Gut = 0.92,
	Drum = 0.9,
	-- отрыв конечности: порог и насыщение по энергии (Дж) и импульсу (кг·м/с)
	Sever = 1600,
	SeverSpan = 1600,
	Push = 3.8,
	PushSpan = 4,
	-- отрыв начисто: энергия и импульс должны не только разорвать, но и утащить
	-- конечность — от 2200 Дж (7,62×39 в упор) и от 4 кг·м/с, насыщение к 4500 Дж
	CleanJ = 2200,
	CleanSpan = 2300,
	CleanPush = 4,
	CleanPushSpan = 2,
	Eye = 1, -- прежняя частота выбитого глаза по арсеналу — 0.6
}

--[[
	Вероятность отрыва конечности: 0 у пистолета, 1 у винтовки в упор.
	Начисто (не перебитая, а утащённая) — отдельная кривая: ей нужно удвоенное
	ускорение ткани, а не просто пробитая насквозь рука.
--]]
function Ballistics.tear(joule: number, push: number): number
	local n = Ballistics.Norm
 return math.clamp((joule - n.Sever) / n.SeverSpan, 0, 1) * math.clamp((push - n.Push) / n.PushSpan,
 0, 1)
end

--[[
	Множители тяжести по классу раны. d — плотность энергии (Дж/см), cav —
	относительный объём временной полости, perm — постоянный канал в миллиметрах,
	bone — встретила ли пуля кость. Возвращается всё, что нужно серверу, чтобы
	не переписывать формулы во втором месте.
--]]
function Ballistics.clean(joule: number, push: number): number
	local n = Ballistics.Norm
	return math.clamp((joule - n.CleanJ) / n.CleanSpan, 0, 1)
		* math.clamp((push - n.CleanPush) / n.CleanPushSpan, 0, 1)
end

function Ballistics.severity(d: number, cav: number, perm: number, bone: boolean)
	local n = Ballistics.Norm
	local k = math.clamp((d / n.REF) ^ n.Power, n.Floor, n.Ceiling) * (if bone then n.Bone else n.Miss)
	return {
		k = k,
		limb = k, -- перелом руки или ноги
		ribs = k, -- сломанные рёбра; через броню удар тоже доходит
		lung = math.clamp(k + (cav - 1) * 0.5, 0.7, 1.35) * n.Lung,
		gut = math.clamp(k + (cav - 1) * 0.55, 0.7, 1.4) * n.Gut,
		-- позвоночник держит удар, только если пуля реально долбила в кость
		spine = if bone and d > 60 then 0.4 elseif d > 25 then 0.18 else 0,
		spineHead = if bone and d > 60 then 0.22 elseif d > 25 then 0.1 else 0,
		eye = math.clamp(0.4 + (d - 10) / 150, 0.4, 0.8) * n.Eye,
		drum = math.clamp(0.3 + d / 110, 0.35, 0.72) * n.Drum,
		artery = k * 1.07 + math.max(0, perm - 9) / 260,
		-- кровопотеря от разрывной полости: нарочно хвост, а не самостоятельный исход
		bleed = if cav > 1.55 then math.min(9, (cav - 1.55) * 20) else 0,
	}
end

return Ballistics
