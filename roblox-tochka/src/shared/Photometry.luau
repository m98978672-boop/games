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

Photometry.Bulb = 480 -- люменов на единицу мощности лампы в файле карты
Photometry.Fit = 0.0044 -- яркость движка на канделу
Photometry.Comp = 2.6 -- во сколько раз усилить ядро: см. шапку про Tail
Photometry.Eps = 1 -- студ, ближе которого источник не считается точечным

--[[
	Кривая движка при FallsOff.InverseSquare — 1/(1 + 64(d/R)²): ядро размыто на
	масштаб R/8, дальше свет и правда падает как 1/d². Поэтому Range берётся вдвое
	больше нарисованного радиуса, а ядро усиливается в 2.6 раза: кривая проходит
	через прежнюю точку на высоте глаз (6-8 студов), а за ней гаснет по-настоящему,
	а не обрывается границей пятна. Сильнее растягивать незачем: свет в Roblox не
	знает про стены, и лампа начинает освещать этаж сверху.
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
	return (l and l.Brightness or 0) / (Photometry.Fit * Photometry.Comp)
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

--[[
	Заставить движок гасить свет по обратному квадрату, а не линейно до границы.
	Рабочий рычаг сегодня — FallsOff; глобальный LightAttenuationMode.Realistic
	ставится на будущее, когда его включат (сейчас он объявлен, но на рендер пока
	не влияет). Заодно запоминаем, сколько источник может дать на полной мощности,
	чтобы по яркости потом восстанавливать силу и дальность пятна.
]]
function Photometry.fall(l: any)
	if not l then
		return
	end
	pcall(function()
		l.FallsOff = Enum.Falloff.InverseSquare
	end)
	pcall(function()
		l.LightAttenuationMode = Enum.LightAttenuationMode.Realistic
	end)
end

-- Параметры источника: яркость, дальность и квадратичное падение одним вызовом
function Photometry.aim(l: any, bright: number, far: number)
	if not l then
		return bright, far
	end
	l.Brightness, l.Range = bright, far
	l:SetAttribute("Want", bright)
	l:SetAttribute("Far", far)
	Photometry.fall(l)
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
	Люксы от набора источников: { {light = ..., d = ...}, ... }. Свет складывается
	по-настоящему: два плафона по 90 лк дают 180 лк, а не «самый яркий». Сила
	берётся из яркости, которая стоит на свете сейчас, — её правит сервер.
--]]
--[[
	Сколько от лампы остаётся при освещённости неба `day` [лк]. В обратную
	сторону от Weber-а: прибавка в 260 лк к 900 лк видна как пятно света, к
	40 000 лк — не видна совсем, и в жизни лампу при таком небе не замечают.
	Отсюда: доля = Lit/(Lit+day). 0.04 — нижняя граница, чтобы ночью в сумерках
	лампа ещё читалась и чтобы у лампы в тени облаков оставался рисунок.
]]
function Photometry.compete(day: number): number
	local e = day or 0
	if e <= 0 then
		return 1
	end
	return math.max(0.04, Photometry.Lit / (Photometry.Lit + e))
end

function Photometry.over(lamps: any, far: number)
	local lux = 0
	for _, a in lamps do
		local cd = Photometry.of(a.light)
		local d = a.gap or a.d -- настоящая дистанция, без штрафа за спиной
		if cd > 0 and d < math.min(far or 1 / 0, Photometry.reach(cd)) then
			lux += Photometry.illumine(cd, d)
		end
	end
	return lux
end

return Photometry
