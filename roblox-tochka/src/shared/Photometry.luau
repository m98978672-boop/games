--[[
	Фотометрия источников света.

	Свет считается как в жизни: лампа задаётся световым потоком (люмены), поток
	пересчитывается в силу (канделы) через телесный угол луча, а освещённость
	поверхности падает с расстоянием по обратному квадрату:

		[люкс] = I / [метры²],	метр = 5 студов,	I = F / Ω,	Ω = 2π(1 - cos(θ/2))

	Отсюда и «нормальное падение»: у плафона ярко, в трёх метрах — в девять раз
	темнее, а там, где свет упал до порога видимости, пятно кончается само. Ни
	плато, ни обрубленного края. Раньше яркость и дальность каждой лампы были
	просто двумя числами в файле карты, связанными множителями 1.15 и 1.3, — и
	свет мог лежать ровным блином на всю длину Range.

	Калибровка Fit снята со старых карт: подвесная лампа «мощностью» 2 давала
	2.3 яркости движка, а по люменам это ~520 кандел при угле 90°. С такой
	калибровкой лампа в 2.7 м над полом даёт ~230 лк — как настоящая лампа в
	комнате (нормы: коридор 75 лк, жилая комната 150, мастерская 300-500).
	Аудит по всем картам — tools/phcheck.luau: свет у пола стал в 1.1-1.6 раза
	обильнее прежнего, а форма пятна — обратной квадратичной (0.21 вместо 0.62).
]]

local Photometry = {}

Photometry.Stud = 0.2 -- метр в струт: масштаб Roblox

-- Порог видимости: ниже этих люкс пятно на стене глазом не находится, и именно
-- там свет кончается. 2 лк — столько оставляет после себя уличный фонарь во дворе;
-- с таким порогом луч фонаря и лампа дотягивают ровно туда, куда в жизни.
Photometry.Cut = 2
Photometry.Lit = 260 -- освещённость, при которой поверхность считается залитой (lamp = 1)
Photometry.Bright = 900 -- потолок под плафоном: голая лампа в 0.7 м от пола

-- Обратный квадрат на всём освещении (Lighting.LightAttenuationMode) и скидка,
-- которой платит яркость: движок начинает делить на дистанцию в струтах, поэтому
-- источник усиливается на квадрат опорной дистанции — той, на которой пятно
-- калибровалось при Legacy (плафон в 2.7 м от пола = 13 стутов). На этой
-- дистанции кадр остаётся ровно таким же, темнее становится только дальше — то
-- есть появляется падение, которого в Legacy нет вовсе.
Photometry.Realistic = false
Photometry.Sq = 169

Photometry.Bulb = 480 -- люменов на единицу мощности лампы в файле карты
Photometry.Fit = 0.0044 -- яркость движка на канделу
Photometry.Comp = 2.6 -- во сколько раз усилить ядро: см. шапку про Tail
Photometry.Eps = 1 -- студ, ближе которого источник не считается точечным

--[[
	В Legacy движок гасит по окну 1-(d/R)⁴: до примерно 0.6 дальности почти ровно,
	а потом обрыв. Поэтому Range берётся вдвое больше нарисованного радиуса, а ядро
	усиливается в 2.6 раза: кривая проходит через прежнюю точку на высоте глаз
	(6-8 студов), а за ней гаснет, а не обрывается границей пятна. Сильнее
	растягивать незачем: свет в Roblox не знает про стены, и лампа начинает
	освещать этаж сверху. Настоящий обратный квадрат даёт Photometry.Realistic —
	окно тогда не нужен, но яркость обязана идти через Photometry.gain, иначе
	сцена потемнеет в Photometry.Sq раз.
]]
Photometry.Tail = 2

-- Телесный угол конуса раствора θ (градусы), стерадианы
function Photometry.beam(deg: number)
	local cos = math.cos(math.rad(math.clamp(deg or 90, 1, 179) / 2))
	return math.max(0.0175, 2 * math.pi * (1 - cos))
end

-- Сила источника (канделы) из светового потока (люмены) и угла луча
function Photometry.candela(flux: number, deg: number)
	return flux / Photometry.beam(deg)
end

-- Освещённость (люксы) в d студов от источника силой cd кандел
function Photometry.illumine(cd: number, d: number)
	local m = math.max(Photometry.Eps, math.abs(d or 0)) * Photometry.Stud
	return (cd or 0) / (m * m)
end

-- Дальность пятна: где освещённость падает до порога
function Photometry.reach(cd: number, cut: number)
	return math.sqrt(math.max(cd or 0, 0) / (cut or Photometry.Cut)) / Photometry.Stud
end

-- Сколько света дошло до глаза: 0 в полной тьме, 1 при Photometry.Lit люкс.
-- Степень 0.62 — то, как глаз различает освещённость (закон Стивенса).
function Photometry.factor(lux: number)
	if not lux or lux <= 0 then
		return 0
	end
	return math.clamp((lux / Photometry.Lit) ^ 0.62, 0, 1)
end

--[[
	Что попросить у движка для источника силой cd: яркость по калибровке Fit с
	компенсацией нормировки и дальность — туда, где свет падает до порога.
	ceil, если задан, — нарисованная картой граница пятна; запас Tail к ней нужен,
	чтобы кривая погасла сама, а не оборвалась на ровном месте.
]]
function Photometry.authored(cd: number, ceil: number, tail: number)
	local bright, far = cd * Photometry.Fit * Photometry.Comp, Photometry.reach(cd)
	if ceil and ceil > 0 then
		-- Вспышке запас не дают: свет в Roblox не знает про стены, и короткая
		-- дульная вспышка с радиусом в 40 студов показывала бы позицию сквозь дом.
		far = math.min(far, ceil * (tail or Photometry.Tail))
	end
	return bright, math.max(6, far)
end

-- Сила источника по той яркости, которая стоит на свете в игре. Так клиент
-- узнаёт канделы карты, не требуя отдельного атрибута: яркость и так реплицируется.
function Photometry.of(l: any)
	return (l and l.Brightness or 0) / (Photometry.Fit * Photometry.Comp * Photometry.gain())
end

-- Лампа из файла карты: мощность -> поток -> сила -> (яркость, дальность)
function Photometry.lamp(power: number, deg: number, ceil: number)
	local cd = Photometry.candela(Photometry.Bulb * (power or 1), deg or 90)
	local bright, far = Photometry.authored(cd, ceil)
	return bright, far, cd
end

-- Lumens источников, которых нет в файле карты: берутся из их паспортов
Photometry.Torch = 90 -- лм в луч 25° — ручной фонарь с отражателем
Photometry.Spill = 200 -- лм вокруг рукоятки: то, что уходит в стороны
-- Lumens для приборов, которых нет в файле карты; вспышки и пожары остаются
-- с той яркостью, которую просит художник, — для них важнее форма пятна
Photometry.Muzzle = 2100 -- лм дульной вспышки автомата в конус 120°
Photometry.Fire = 17000 -- лм горящей бочки: пламя ~1 МВт, из которых светят проценты

-- Поток в силу и дальше в параметры движка: вспышки, фонари, огонь
function Photometry.at(lm: number, deg: number, ceil: number, tail: number)
	local cd = Photometry.candela(lm, deg)
	local bright, far = Photometry.authored(cd, ceil, tail)
	return bright, far, cd
end

-- Сколько умножить яркость в этом режиме падения
function Photometry.gain(): number
	return if Photometry.Realistic then Photometry.Sq else 1
end

--[[
	Дальность здесь — не украшение: закон падения у движка либо «ровно до границы»
	(Legacy), либо обратный квадрат (Realistic), и больше выбирать нечем — у Light
	позволяет только Brightness, Color, Enabled, Shadows и Range. Поэтому Range ставится
	равным дистанции, на которой поток падает до Photometry.Cut: пятно обрывается
	там, где оно должно кончаться, а не там, где кончился множитель в файле карты.
]]

-- Параметры источника: яркость и дальность одним вызовом, с памятью о желаемом
function Photometry.aim(l: any, bright: number, far: number)
	if not l then
		return bright, far
	end
	l.Brightness, l.Range = bright * Photometry.gain(), far
	l:SetAttribute("Want", bright)
	l:SetAttribute("Far", far)
	return bright, far
end

--[[
	Дальность пятна от теперешней яркости. Источник тускнеет — пятно сжимается:
	граница там, где освещённость равна порогу, а она зависит от силы как √I.
	Вызывается после Glow, который гонит яркость вспышек общим пределом.
]]
function Photometry.shape(l: any)
	if not l then
		return
	end
	local want, far = l:GetAttribute("Want"), l:GetAttribute("Far")
	if type(want) ~= "number" or type(far) ~= "number" or want <= 0 then
		return
	end
	l.Range = math.max(6, far * math.sqrt(math.clamp((l.Brightness or 0) / want, 0.04, 1)))
end

--[[
	Распределение силы света в конусе. Светильник задают кривой
	I(γ) = I₀·cosⁿ(γ) от оси: n = 1 — голая лампа как ламбертовский
	диффузор, n = 1.6-2.5 — отражатель бытового даунлайтера (типовые
	кривые светораспределения, CIE 124), n > 3 — узкий прожектор.
	На границе угла сила уходит в ноль плавно, множителем
	(1 - (γ/γ₀)^4): иначе пятно кончается «ножом», и глаз читает
	нарисованный круг вместо света. Освещённость горизонтальной
	плоскости под осью — E = I·cos³γ / d²: два косинуса, закон
	Ламберта для приёма и геометрия падения луча.
]]
Photometry.Lambert = 1.8
--[[
	Доля силы Света вне конуса (отражённый от потолка и стен свет). Названа
	Wash, а не Spill: Spill — это люмены раструбного света фонаря (см. выше),
	и когда-то обе величины вписались в одно поле: вторая запись молча стёрла
	первую, и раструб фонарика погас до 0.14 люмена.
]]
Photometry.Wash = 0.14 -- доля потока, уходящая в потолок и стены: тёмной стороны у конуса нет

-- Доля силы в направлении gamma (градусы) от оси конуса раствора theta
function Photometry.offaxis(gamma: number, theta: number, n: number): number
	local half = math.rad(math.clamp(theta or 180, 4, 179) / 2)
	local g = math.rad(math.abs(gamma or 0))
	if g >= half then
		return Photometry.Wash
	end
	return math.max(Photometry.Wash, (math.cos(g) ^ (n or Photometry.Lambert)) * (1 - (g / half) ^ 4))
end

-- Освещённость (люксы) в точке от конусного источника: d — дистанция,
-- gamma — отклонение направления на точку от оси светильника
function Photometry.cone(cd: number, d: number, gamma: number, theta: number): number
	return Photometry.illumine((cd or 0) * Photometry.offaxis(gamma, theta), d)
end

-- Радиус светового пятна на полу под плафоном высотой h студов
function Photometry.pool(h: number, theta: number): number
	return (h or 0) * math.tan(math.rad(math.clamp(theta or 90, 4, 179) / 2))
end

--[[
	Как конус делит свет: ядро пятна и юбка вокруг.

	Движок в режиме затухания по умолчанию держит яркость почти ровной до
	самой границы Range и обрывает её там (в Realistic такой беды нет, см.
	Photometry.Realistic). Значит Range и есть размер пятна: оставь
	дальность, которую нарисовала карта, — и по всей улице ляжет ровный
	блин, а под плафоном не станет светлее, чем в двадцати студах от него.
	Тому, что игрок назвал «под лампой не светло», цена именно эта
	плоскость: лужа есть, но она одинакова всюду.

	Поэтому ядру достаётся полтора радиуса лужи, а дальше свет дорисовывает
	второй конус — втрое слабее. Получается то, что видно у настоящего
	фонаря: яркое пятно под плафоном и чуть светлее вокруг.
]]
Photometry.Glow = 16 -- ближе этого ядро не ставим: пятно размера столешницы
Photometry.Hang = 3.5 -- высота подвеса, когда пола под плафоном не нашли
Photometry.Under = 1.5 -- во сколько раз ядро шире лужи
Photometry.Around = 3 -- во сколько раз юбка шире лужи
Photometry.Share = 0.3 -- сколько яркости достаётся юбке под открытым небом
Photometry.Washed = 0.42 -- и под перекрытием: стены и потолок отражают половину потока

-- theta — раствор плафона, drop — высота над полом, drawn — дальность карты,
-- covered — есть ли над плафоном перекрытие. Отдаёт ядро, юбку и долю юбки.
function Photometry.patch(theta: number, drop: number, drawn: number, covered: boolean): (number, number, number)
	local half = math.rad(math.clamp(theta or 90, 20, 160) / 2)
	-- гипотенуза лужи: от плафона до края светлого круга на полу
	local pool = math.max(drop or Photometry.Hang, 1) / math.cos(half)
	local far = math.max(drawn or pool * 4, pool * 2) -- дальность карты, но не уже двух луж
	local core = math.min(math.max(pool * Photometry.Under, Photometry.Glow), far * 0.55)
	local skirt = math.min(math.max(core * 1.8, pool * Photometry.Around), far)
	return core, skirt, if covered then Photometry.Washed else Photometry.Share
end

--[[
	Люксы от набора источников: { {light = ..., d = ...}, ... }. Свет складывается
	по-настоящему: два плафона по 90 лк дают 180 лк, а не «самый яркий». Сила
	берётся из яркости, которая стоит на свете сейчас, — её правит сервер.
--]]
function Photometry.over(lamps: any, far: number)
	local lux = 0
	for _, a in lamps do
		local cd = Photometry.of(a.light)
		local d = a.gap or a.d -- настоящая дистанция, без штрафа за спиной
		if cd > 0 and d < math.min(far or 1 / 0, Photometry.reach(cd)) then
			-- конусный светильник считает освещённость по своей кривой:
			-- под осью полная сила, у края пятна — почти ничего
			lux += if a.theta and a.gamma then Photometry.cone(cd, d, a.gamma, a.theta) else Photometry.illumine(cd, d)
		end
	end
	return lux
end

return Photometry
