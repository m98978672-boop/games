-- Свет карты. Ставит его клиент: на одном сервере идёт несколько матчей, и у каждого своё время суток.
local Lighting = game:GetService("Lighting")

local Config = require(script.Parent.Config)
local Photometry = require(script.Parent.Photometry)

local Light = {}
Light.Photometry = Photometry

--[[
	Закон падения Sources: у движка он переключается на всём освещении сразу —
	Lighting.LightAttenuationMode, а не у отдельной лампы (у Light трогать нечего:
	там только Brightness, Color, Enabled, Shadows и Range, и запись несуществующего
	свойства роняет скрипт). Legacy гасит пятно ровно до границы, поэтому света
	хватает на всю комнату сразу; Realistic гасит по обратному квадрату — под
	плафоном ярко, в углу темно.

	Скрипт этот переключатель дёрнуть не может: движок отвечает «The current thread
	cannot write 'LightAttenuationMode' (lacking capability PluginOrOpenCloud)» —
	свойство отдано только плагинам и OpenCloud. Раньше запись стояла здесь,
	ошибка вылетала из Light.apply и рвала весь шаг света на клиенте: за отказом
	не доходило ни до глаза, ни до привыкания к небу, ни до лучей над головой.
	Режим ставится в Studio у Lighting (и там же сохраняется в плейс); значение
	по умолчанию — Legacy, что соответствует Photometry.Realistic = false. Если
	режим меняют, Photometry.aim обязан пересчитать яркость под него, иначе сцена
	станет темнее в десятки раз.
]]

-- Высота солнца над горизонтом в градусах; считается в разделе ГЛАЗ, а свет
-- карты нужен уже здесь, поэтому объявление стоит выше.
local altitude: (number) -> number

-- Насколько на карте ночь: 0 — день, 1 — глухая темнота. По этому же числу хуже видят и боты, см. World.gloom
function Light.night(clock: number): number
	return if clock < 12 then math.clamp((6.4 - clock) / 1.4, 0, 1) else math.clamp((clock - 19) / 2, 0, 1)
end

-- Сколько уже стемнело: 0 — подготовка, 1 — темнее не будет. state — атрибуты матча
function Light.fade(state: Instance): number
	local phase, since = state:GetAttribute("Phase"), state:GetAttribute("LiveAt")
	if phase == "Freeze" or phase == "Loading" or phase == "Lobby" or not since then
		return 0
	end
	return math.clamp((workspace:GetServerTimeNow() - since) / math.max(Config.Night.Fade, 0.1), 0, 1)
end

-- Темнота карты с учётом времени раунда: ночью — полная, днём — сумерки
function Light.gloom(clock: number, fade: number): number
	return math.max(Light.night(clock), Config.Night.Dusk) * fade
end

-- Солнце идёт к своему месту: на ночной карте раунд начинается вечером, на дневной — к вечеру и придёт
-- Возвращает ещё и признак «wound»: дневная карта, которая темнеет
-- движением солнца. Для неё просадку высоты солнца считать второй раз нельзя:
-- свет тускнел дважды и карта к середине раунда становилась ночной под дневным
-- небом — отсюда и «под фонарями темно», и подсказка «Стемнело» в полдень.
local function sun(clock: number, fade: number): (number, boolean)
	local from, to = clock, clock
	local wound = false
	if Light.night(clock) > 0.3 then
		from, to = 17.4, if clock < 12 then clock + 24 else clock
	elseif Config.Night.Dusk > 0 then
		wound = true
		--[[
			Вечерняя карта не стоит на месте. Прежний предел 17.3 для карты, автором
			поставленной в 17.4, был достигнут ещё до старта раунда: небо за весь бой
			не двигалось ни на долю, и «на подготовке светло, потом темнеет» темнело
			только на бумаге. Теперь вечер добавляет Wind часов, но не дальше 17.7:
			после 17.7 небо Roblox рисует чёрное, а боты по часам карты всё ещё
			считают, что день. Основное затемнение идёт не часами, а посадкой солнца
			за крыши — см. SUNSET ниже, там же, где и для ночных карт.
		]]
		to = if clock < 12 then math.min(clock, 6.9) else math.min(math.max(clock, 17.3) + Config.Night.Wind, 17.7)
	end
	return (from + (to - from) * fade) % 24, wound
end

local function effect(class: string, name: string): any
	local found = Lighting:FindFirstChild(name)
	if not found then
		found = Instance.new(class)
		found.Name = name
		found.Parent = Lighting
	end
	return found
end

local LOBBY_LIGHT = {
	ClockTime = 19.4, Brightness = 1.2, Ambient = Color3.fromRGB(66, 68, 70), OutdoorAmbient = Color3.fromRGB(80, 80, 84), Exposure = 0.2,
	Air = { Density = 0.3, Offset = 0, Color = Color3.fromRGB(150, 146, 140), Decay = Color3.fromRGB(90, 80, 74), Glare = 0, Haze = 1.4 },
	Grade = { Tint = Color3.fromRGB(255, 246, 234), Contrast = 0.16, Saturation = -0.12 },
}

local EVENING = Color3.fromRGB(134, 128, 126)

-- Потолок солнца в единицах движка: выше белое становится белым пятном, а не стеной
local SUN = 1.8
-- На сколько градусов садится солнце за крыши к концу световой фазы раунда. Часы
-- при этом не двигаются: небо Roblox после 17.7 чёрное, а боты по часам карты всё
-- ещё считают день. 16° — примерно от верхушек дворов до края крыш.
local SUNSET = 16.0

-- Слабое устройство: без теней от солнца, ореола и лучей — это самое дорогое для видеокарты
local lean = false
function Light.lean(on: boolean)
	if on == lean then
		return
	end
	lean = on
	Lighting.GlobalShadows = not on
	effect("SunRaysEffect", "Rays").Enabled = not on
	effect("BloomEffect", "Bloom").Enabled = not on
end

function Light.apply(l: any?, fade: number?)
	-- в меню темнота ни к чему, на ночной карте глаза видят плохо у всех одинаково
	local k = fade or 1
	local night = if l then Light.gloom(l.ClockTime, k) * Config.Night.Look else 0
	-- на ночной карте подготовка идёт при вечернем свете
	local eve = if l then Light.night(l.ClockTime) * (1 - k) else 0
	l = l or LOBBY_LIGHT
	local clock, wound = l.ClockTime, false
	if fade then
		clock, wound = sun(l.ClockTime, k)
	end
	Lighting.ClockTime = clock
	--[[
		Сколько света в небе на самом деле — люксы под открытым небом, делённые
		на ясное полуденное небо. Из этой одной доли растут и яркость солнца, и
		рассеянный свет: у него есть нижняя граница, иначе геометрия в тени
		превращается в чёрный коробок, а глаз потом не вытягивает кадр.
	]]
	--[[
		Раунд идёт — солнце уходит за крыши. Часы мы не крутим (небо Roblox после
		18 просто чёрное), но понижаем высоту солнца: люксы падают по той же кривой,
		что и на настоящем закате, и свет, и тени темнеют вместе.
	]]
	-- Раунд идёт — солнце уходит за крыши. Для карт, которые темнеют движением
	-- солнца (wound), посадку ведём отдельно: часы остаются вечерними, а люксы,
	-- а с ними свет и тени, падают по той же кривой заката.
	local alt = altitude(clock) - (if wound then SUNSET * k else 26 * night)
	Light.alt = alt -- та же высота, что видят поверхности: от неё считает глаз, см. applyBase
	local sky = math.clamp(Light.lux(alt) / 90000, 0.0000005, 1) ^ 0.42
	Light.sky = sky -- честная доля дневного неба: по ней судят подсказки
	local warm = Light.tint(alt)
	-- у Color3 нет умножения на число: затемнение цвета считается по каналам
	local function dim(c: Color3, k: number): Color3
		return Color3.new(c.R * k, c.G * k, c.B * k)
	end
	-- относительная яркость по Rec. 709: оттенок не должен тянуть за
	-- собой освещённость
	local function luma(c: Color3): number
		return 0.2126 * c.R + 0.7152 * c.G + 0.0722 * c.B
	end
	local function tintTo(c: Color3, ref: Color3): Color3
		local k = math.min(2.4, math.max(0.4, luma(ref) / math.max(0.04, luma(c))))
		return Color3.new(math.clamp(c.R * k, 0, 1), math.clamp(c.G * k, 0, 1), math.clamp(c.B * k, 0, 1))
	end
	local cloud = math.clamp((l.Air.Haze - 1.2) / 2.4, 0, 1) + night * 0.35
	local skyT = tintTo(Light.skyTint(alt, math.clamp(cloud, 0, 1)), warm)
	local mapK = math.clamp((l.OutdoorAmbient.R + l.OutdoorAmbient.G + l.OutdoorAmbient.B) / 3 / 0.5, 0.6, 1.3)
	-- Прямой свет сильнее рассеянного: тогда тени читаются, а углы остаются тёмными.
	-- и не выше потолка: Brightness около трёх уже не добавляет света, а отнимает —
	-- белая краска, мел и асфальт уходят в сплошное белое пятно, из которого глаз не
	-- лепит стены обратно. Потолок тот же, что держит слабое устройство ниже
	-- (1.1 + 0.75 на высшем солнце) и что требует проверка прогона. Числа в файлах
	-- карт (до 3.0) считались до фотометрии глаза, когда выдержку никто не трогал.
	Lighting.Brightness = math.min(SUN, (l.Brightness + (2 - l.Brightness) * eve) * (0.42 + 0.58 * sky))
	--[[
		Заливка неба не имеет права спорить с прямым солнцем. Прежние 0.26
		Ambient и 0.5 OutdoorAmbient при солнце 1.8 давали днём кадр, где
		тень от света различается на треть: «когда небо светлое, всё очень
		яркое, не как в реале». При высоком солнце треть заливки уходит в
		контраст, а в сумерках, где солнце с небом не спорит, заливка остаётся
		прежней — иначе вечером картинка провалится в черноту.
	]]
	local wash = 1 - 0.34 * sky
	Lighting.Ambient = dim(skyT, math.min(0.28, mapK * (0.075 + 0.19 * sky) * wash))
	Lighting.OutdoorAmbient = dim(skyT, math.min(0.6, mapK * (0.11 + 0.4 * sky) * wash))
	Lighting.EnvironmentDiffuseScale, Lighting.EnvironmentSpecularScale = 0.62 - 0.24 * sky, 0.7
	--[[
		Мягкость тени считается из размера источника, а не берётся из
		фантазии: у солнца угловой диаметр 0.53°, поэтому край тени у
		предмета резкий, а полутора теневой полосы (пенумбра) растёт
		линейно с расстоянием за преградой — примерно 0.0093 студа на
		студ глубины. Мутная дымка и облачность превращают источник в
		светящийся купол в десятки градусов: тень становится широкой и
		почти исчезает. Поэтому мягкость ведём непрерывно по дымке
		единственной доступной ручкой.
	]]
	local pen = math.clamp((l.Air.Haze - 1.4) / 1.6, 0, 1)
	Lighting.ShadowSoftness = 0.14 + 0.46 * pen
	--[[
		Больше ручек нет: у Lighting существует только ShadowSoftness — ни
		ShadowSoftnessMax, ни ShadowWindowSize движок не знает. Обе строки стояли
		в одном pcall, и падение на первой глушило вторую: размер окна теней не
		выставлялся ни разу за всю игру.
	]]
	-- выдержка выше нуля вместе с фонарями выжигала белые стены и асфальт добела
	Lighting.ExposureCompensation = math.min(l.Exposure, 0.05)
	Lighting.GlobalShadows = not lean
	local air = effect("Atmosphere", "Air")
	for key, value in l.Air do
		air[key] = value
	end
	-- даль тонет в темноте, но не в черноте: ночная дымка — это тёмно-синий
	air.Density = math.min(0.42, l.Air.Density + night * 0.12)
	air.Color = l.Air.Color:Lerp(dim(warm, 0.34), night)
	air.Decay = l.Air.Decay:Lerp(dim(warm, 0.22), night)
	local grade = effect("ColorCorrectionEffect", "Grade")
	grade.TintColor = l.Grade.Tint
	grade.Contrast = l.Grade.Contrast
	grade.Saturation = l.Grade.Saturation
	-- низкое солнце светит вдоль улицы прямо в глаза: ореол и лучи тогда заливали весь экран
	local clockNow = Lighting.ClockTime
	local high = math.clamp(math.min(clockNow - 6.2, 17.8 - clockNow) / 2.2, 0, 1)
	air.Glare = l.Air.Glare * (0.2 + 0.8 * high) * (1 - night)
	air.Haze = math.min(l.Air.Haze, 1.3 + 1.7 * high)
	if lean then -- только на слабом устройстве: там яркое солнце ломает bloom
		Lighting.Brightness = math.min(Lighting.Brightness, 1.1 + 0.75 * high)
		-- без этого потолка на слабом устройстве всё, что светлее, становится
		-- сплошным белым пятном
	end
	local rays = effect("SunRaysEffect", "Rays")
	rays.Intensity, rays.Spread = air.Glare * 0.16, 0.6
	local bloom = effect("BloomEffect", "Bloom")
	bloom.Intensity, bloom.Size, bloom.Threshold = 0.2, 16, 2.8
end


--[[ ============================== ГЛАЗ ======================================
	Свет здесь считается фотометрией, а не подобранными числами:

		часы -> высота солнца h -> оптическая масса воздуха (Kasten & Young, 1989)
		     -> прямой луч 1361 * 0.7^AM^0.678 Вт/м² (Мейнель) -> люксы (93 лм/Вт)
		     -> яркость Lambert-поверхности L = E * rho / pi   [кд/м²]
		яркость -> экспозиция EV100 = log2(L * S / K), S = 100, K = 12.5
		привыкание -> логарифмический интерполятор (Вебер-Фехнер): к светлому глаз
			приходит за полсекунды, к темноте — десятками секунд
		цвет -> планковская температура солнца по его высоте (Tanner Helland),
			ночью преобладает синий: палочки чувствительнее к 507 нм (Пуркинье)
		виньетка -> cos^4: в темноте зрачок шире, поэтому края кадра темнее
		ослепление -> спад 1/(1 + t/tau): сначала белое пятно, потом ещё долго
			мешается остаточный след — так светошумовая и работает

	Стоит это пять-шесть записей в Lighting за кадр, без шейдеров и без чтения
	картинки, поэтому доступно и на слабом железе.
]]
local E0 = 1361 -- Вт/м² вне атмосферы
local LM = 93 -- световая отдача дневного света, лм/Вт
local RHO = 0.18 -- средняя альбедо сцены: асфальт, дерево, земля
local CLEAR = Color3.fromRGB(255, 255, 255)
local COLD = Color3.fromRGB(188, 206, 228)
local LN2 = math.log(2)

-- Суточная дуга для средних широт: ноль в 6:00 и в 18:00, максимум ~64° в полдень.
altitude = function(clock: number): number
	return 64 * math.sin((clock - 6) / 12 * math.pi)
end

-- Оптическая масса воздуха — сколько слоёв атмосферы проходит луч.
function Light.airMass(alt: number): number
	local s = math.sin(math.rad(math.clamp(alt, -0.25, 90)))
	local k = 0.50572 * (math.clamp(alt, 0.05, 90) + 6.07995) ^ -1.6364
	return math.clamp(1 / math.max(0.026, s + k), 0.6, 40)
end

-- Освещённость горизонтальной поверхности в люксах: прямой луч плюс небо.
function Light.lux(alt: number): number
	-- Небо после захода горит экспонентой по глубине солнца под горизонтом:
	-- 0° — ~1200 лк, −6° (гражданские сумерки) — ~120 лк, −12° — ~12 лк,
	-- −18° (астрономические) — ~1 лк, дальше — доли люкса на безлунное небо.
	local glow = 1200 * math.exp(-math.abs(alt) / 2.6)
	if alt <= -6.5 then
		return glow + 0.0012
	end
	local sin = math.max(0, math.sin(math.rad(alt)))
	local direct = E0 * LM * 0.7 ^ (Light.airMass(alt) ^ 0.678) * sin
	-- рассеянный свет неба: около 12% прямого у горизонта и больше в зените
	local sky = direct * 0.12 * math.sqrt(math.max(0.02, sin))
	return math.max(direct + sky, glow) + 0.0012
end

--[[
	Планковская температура прямого солнца — по измерениям, а не по
	угадавке: Hernandez-Andres, Pieri & Pattanaik (2016) снимали
	хроматичность прямого солнечного света и получили 1856 K у самого
	горизонта, 3071 K на 10°, 4370 K на 30° и 5780 K в зените. Прежняя
	формула (1900 + 4100·sin^0.4) давала верные крайние значения, но на
	20-30° завышала температуру на 800-1000 K: закат выходил грязно
	оранжевым вместо глубокого красного, утро — желтоватым.
	Таблица интерполируется линейно по высоте солнца.
]]
local CCT: { { number } } = {
	{ 0, 1856 }, { 2, 2074 }, { 5, 2412 }, { 10, 3071 }, { 15, 3498 },
	{ 20, 3790 }, { 30, 4370 }, { 40, 4816 }, { 50, 5143 }, { 60, 5386 },
	{ 75, 5660 }, { 90, 5780 },
}

local function sunTemp(alt: number): number
	local a = math.clamp(alt, 0, 90)
	for i = 2, #CCT do
		if a <= CCT[i][1] then
			local lo, hi = CCT[i - 1], CCT[i]
			return lo[2] + (hi[2] - lo[2]) * (a - lo[1]) / (hi[1] - lo[1])
		end
	end
	return (CCT[#CCT][2] :: number)
end

-- Кельвины -> RGB, приближение Танера-Хелланда.
local function kelvin(t: number): Color3
	local n = t / 100
	local r = if n <= 66 then 255 else math.clamp(329.698727446 * (n - 60) ^ -0.1332047592, 0, 255)
	local g = if n <= 66 then math.clamp(99.4708025861 * math.log(n) - 161.1195681661, 0, 255)
		else math.clamp(288.1221695283 * (n - 60) ^ -0.0755148492, 0, 255)
	local b = if n >= 66 then 255 elseif n <= 19 then 0
		else math.clamp(138.5177312231 * math.log(n - 10) - 305.0447927307, 0, 255)
	return Color3.fromRGB(math.round(r), math.round(g), math.round(b))
end

--[[
	Цвет рассеянного света неба — другой закон. Прямой луч краснеет из-за
	поглощения (масса воздуха), а небо синеет из-за рэлеевского
	рассеяния (I ∝ 1/λ⁴): по серии CIE D диффузный дневной свет —
	~7000 K у горизонта и до ~20000 K в зените ясного дня. Облако всё
	выравнивает до ~7400 K: капля воды рассеивает по Ми почти независимо
	от длины волны. Это оттенок, а не яркость — светимость цвета
	сохраняется ниже (tintTo), иначе «синее небо» значило бы «тёмная
	сцена», а этого делать нельзя.
]]
function Light.skyTint(alt: number, cloud: number): Color3
	local clear = 6800 + 9000 * math.clamp(math.sin(math.rad(math.clamp(alt, 0, 90))) ^ 0.6, 0, 1)
	local k = if cloud > 0 then clear - (clear - 7400) * math.clamp(cloud, 0, 1) else clear
	return kelvin(math.clamp(k, 4000, 20000))
end

function Light.tint(alt: number): Color3
	if alt < -1 then
		return kelvin(13500) -- под горизонтом светит только верхняя атмосфера: она синяя
	end
	return kelvin(sunTemp(alt))
end

local eye = Config.Eye
local shade, lamp, skyview = 0, 0, 1 -- небо над глазами, лампа рядом, видно ли небо в кадре
local la = 400 -- яркость, к которой привык глаз, кд/м²
local peak, at, sting = 0, -9, 0 -- вспышка: пик, момент, остаточный след
local cause, caption = "", nil -- чем именно ослепило и где это подписать
local veilText, veilAt = "", 0.0 -- подпись пелены обновляем не каждый кадр
local gradeBase, raysBase, bloomBase, brightBase, expoBase, baseLux = nil, 0, 0, 1, 0, 1000
local sunTint = Color3.fromRGB(255, 250, 240) -- оттенок солнца по его планковской температуре

-- Что видит глаз: 0 — открытое небо, 1 — комната без окон; lamp — 0…1 от лампы;
-- open — есть ли в кадре яркое небо (1) или взгляд упёрся в стену (0).
function Light.watch(blocked: number, fromLamp: number, open: number?)
	shade = math.clamp(blocked, 0, 1)
	lamp = math.clamp(fromLamp or 0, 0, 1)
	skyview = math.clamp(open == nil and 1 or open, 0, 1)
end

-- Вспышка рядом: выстрел в темном коридоре, взрыв, светошумовая у самых глаз.
function Light.glare(power: number, why: string?)
	local now = os.clock()
	peak = math.max(peak * math.exp(-(now - at) / 1.4), power)
		if power >= peak * 0.7 and why then
			cause = why
		end
	at, sting = now, math.min(1.6, sting + power * 0.6) -- без этой строки глаз не слепнет вовсе
end

-- Сколько слепит сейчас: на это белят экран и снижают точность.
function Light.blinding(): number
	local now = os.clock()
	return math.clamp(peak / (1 + (now - at) / 1.6) + sting * 0.4, 0, 2)
end

-- Ослеплён ли игрок и чем: секунды до конца пелены и её причина. Экран белеет
-- молча, и игрок не понимает, что с ним, — поэтому пелену подписываем прямо на экране.
function Light.veil(): (number, string)
	local g = Light.blinding()
	if g < 0.3 then
		return 0, ""
	end
	-- той же формулой, что и шаг глаза: пик спадает гиперболой, пятно — линейно
	local p, s, left = peak, sting, 0.0
	while left < 90 do
		local dt = 0.25
		p = p / (1 + dt / 1.6) * (1 - dt / 8)
		s = math.max(0, s - dt * (3 / Config.Eye.Rest))
		if p + s * 0.45 < 0.3 then
			break
		end
		left += dt
	end
	return left, if cause ~= "" then cause else "Вспышка"
end

-- Доля колбочкового зрения: 1 днём, 0 в кромешной тьме (тогда цвета нет).
local function photopic(luminance: number): number
	return math.clamp((math.log(math.max(0.0004, luminance), 10) + 3) / 3.5, 0, 1)
end

-- Что карта уже попросила у Lighting: глаз считается от этих чисел, а не вместо них
function Light.applyBase(l: any)
	gradeBase = { Tint = l.Grade.Tint, Contrast = l.Grade.Contrast, Saturation = l.Grade.Saturation }
	brightBase, expoBase = Lighting.Brightness or 1, Lighting.ExposureCompensation or 0
	-- глаз обязан привыкать к той же высоте солнца, что стоит на кадре: сажать
	-- солнце за крыши и при этом мерить выдержку по полудню — значит делать
	-- вечер пересвета, а ночь черноты
	baseLux = Light.lux(Light.alt or altitude(Lighting.ClockTime or l.ClockTime))
	local rays, bloom = effect("SunRaysEffect", "Rays"), effect("BloomEffect", "Bloom")
	raysBase = rays.Enabled ~= false and (rays.Intensity or 0) or 0
	bloomBase = bloom.Enabled ~= false and (bloom.Intensity or 0) or 0
end

--[[
	Пелена глаза поверх кадра: виньетка и белизна после вспышки. Числа NumberSequence —
	это ПРОЗРАЧНОСТЬ (0 = залито, 1 = чисто), и она перемножается с прозрачностью
	самой рамки, поэтому форма живёт в градиенте, а сила — в рамке.
]]
local eyeGui, vignette, whiteout
local function ramp(list: { number }): NumberSequence
	local keys = {}
	for i, v in list do
		keys[i] = NumberSequenceKeypoint.new((i - 1) / (#list - 1), v)
	end
	return NumberSequence.new(keys)
end

local EDGE = ramp({ 1, 0.97, 0.86, 0.58, 0.34 })
local HOLE = ramp({ 0.3, 0.42, 0.6, 0.78, 0.9 })

function Light.eye(parent: Instance)
	if eyeGui and eyeGui.Parent == parent then
		return
	end
	if eyeGui then
		eyeGui:Destroy()
	end
	if not parent then
		return
	end
	eyeGui = Instance.new("ScreenGui")
	eyeGui.Name = "Iris"
	eyeGui.DisplayOrder, eyeGui.IgnoreGuiInset, eyeGui.ResetOnSpawn = 4, true, false
	eyeGui.Parent = parent
	local function veil(name: string, color: Color3, shape: NumberSequence)
		local f = Instance.new("Frame")
		f.Name = name
		f.BackgroundColor3 = color
		f.BorderSizePixel = 0
		f.BackgroundTransparency = 1 -- пока глаз не посчитал первый кадр, пелены нет
		f.Size = UDim2.fromScale(1.1, 1.1) -- с запасом за край: иначе виден угол рамки
		f.Position = UDim2.fromScale(-0.05, -0.05)
		f.AnchorPoint = Vector2.new(0, 0)
		f.Parent = eyeGui
		local g = Instance.new("UIGradient")
		g.Type = Enum.GradientType.Radial
		g.Offset = Vector2.new(0.5, 0.5) -- без этого центр радиуса стоит у левого края
		g.Rotation = 0
		g.Transparency = shape
		g.Parent = f
		return f
	end
	vignette = veil("Vignette", Color3.fromRGB(8, 11, 16), EDGE)
	whiteout = veil("Whiteout", Color3.fromRGB(236, 238, 242), HOLE)
	caption = Instance.new("TextLabel")
	caption.Name, caption.Size, caption.Position, caption.AnchorPoint = "Veil", UDim2.fromScale(1, 0.16), UDim2.new(0, 0, 0.72, 0), Vector2.new(0.5, 0.5)
	caption.BackgroundTransparency, caption.BorderSizePixel = 1, 0
	caption.Font, caption.TextSize, caption.TextColor3 = Enum.Font.SourceSansBold, 25, Color3.fromRGB(250, 250, 248)
	caption.TextStrokeTransparency, caption.Text, caption.TextWrapped = 0.4, "", true
	caption.Visible, caption.Parent = false, eyeGui
end

--[[
	Экспозиция глаза для яркости сцены L (кд/м²): EV100 = log2(L·S/K), S = 100,
	K = 12.5, дальше логарифмическое сжатие разницы и границы, за которыми глаз
	уже не тянет. Одна формула на случай «куда глаз пришёл бы здесь» и на случай
	«куда глаз пришёл бы под открытым небом в тот же час» — второй нужен, чтобы
	тень не могла стать ярче солнца.
]]
local function expose(l: number): number
	local ev = math.log(math.max(0.0006, l) * 8) / LN2
	local raw = (eye.Ref - ev) * eye.Gain
	return math.clamp((if raw < 0 then -1 else 1) * math.log(1 + math.abs(raw) * 1.6), eye.Min, eye.Max)
end

-- Сколько адаптации к темноте оставляет небо в кадре: яркое небо — самый
-- светлый объект кадра, и глаз усредняет по нему. 0.72 — под навесом остаётся
-- примерно четверть вытягивания, в комнате без окон — вся.
local SKY_WEIGHT = 0.72

-- Каждый кадр: глаз догоняет свет
function Light.step(dt: number)
	if not eyeGui or not eyeGui.Parent then
		return -- клиент не подключил глаз: значит, мы не в бою
	end
	-- L = E * rho / pi: сколько света шлют поверхности под ногами
	-- вклад ламп приходит уже в люксах: Lights считает сумму I/r² по всем источникам
	local lux = baseLux * (1 - shade * 0.93) + lamp * Photometry.Lit
	local target = math.max(0.0006, lux * RHO / math.pi)
	-- логарифмическое привыкание: к светлому — полсекунды, к темноте — секунды
	local tau = if target > la then eye.Fast else eye.Slow
	local f = math.clamp(dt / tau, 0, 1)
	la = math.exp(math.log(la) + (math.log(target) - math.log(la)) * f)
	local gain = expose(la)
	--[[
		Тень не имеет права стать ярче солнца. Прежний потолок eye.Max считался от
		нуля: в тени навес глаз брал +4.6 EV, экран под навесом становился светлее
		улицы, а шаг на улицу — «всё темнее», как и просил игрок. Теперь потолок
		меряется от той же выдержки, что глаз взял бы под открытым небом в этот час:
		пока небо в кадре, вытягивать тень можно лишь частично.
	]]
	local lift = expose(baseLux * RHO / math.pi)
	local skyIn = if shade >= 0.999 then 0 else math.min(1, (1 - shade) * 5) * skyview
	gain = math.min(gain, lift + (eye.Max - lift) * (1 - SKY_WEIGHT * skyIn))
	local p = photopic(la)
	-- вспышка: пик сразу, спад гиперболой, остаточное пятно — десятки секунд
	peak = peak / (1 + dt / 1.6) * (1 - dt / 8)
	sting = math.max(0, sting - dt * (3 / eye.Rest))
	local glareVis = math.min(1.7, peak + sting * 0.45)
	Lighting.ExposureCompensation = expoBase + gain - glareVis * 0.4
	Lighting.Brightness = brightBase -- глаз меняет чувствительность, а не солнце
	if gradeBase then
		local grade = effect("ColorCorrectionEffect", "Grade")
		grade.Brightness = math.clamp(gain * 0.05 + (1 - p) * 0.04 + glareVis * 0.4, -0.1, 0.7)
		-- ночь: тёплый оттенок уходит в синий (Пуркинье), цвет падает вместе с яркостью
		grade.TintColor = gradeBase.Tint:Lerp(sunTint, 0.2 * p):Lerp(COLD, (1 - p) * 0.42):Lerp(CLEAR, glareVis * 0.55)
		grade.Saturation = gradeBase.Saturation - (1 - p) * 0.4 - glareVis * 0.35
		grade.Contrast = math.clamp(gradeBase.Contrast + (1 - p) * 0.05 - glareVis * 0.22, -0.4, 0.9)
	end
	-- виньетка = cos^4: шире зрачок — темнее углы
	vignette.BackgroundTransparency = 1 - math.clamp(0.08 + (1 - p) * 0.2 + glareVis * 0.12, 0, 0.42)
	whiteout.BackgroundTransparency = 1 - math.clamp(glareVis * 0.75, 0, 0.8)
	-- Белое пятно на весь экран игрок обязан понимать: подписываем причину и срок.
	if caption and caption.Parent then
		if glareVis > 0.45 then
			if os.clock() - veilAt > 0.4 then
				veilAt = os.clock()
				local left, why = Light.veil()
				veilText = ("%s: перед глазами белёсое пятно, зрение вернётся через %d с"):format(why, math.ceil(left))
			end
			caption.Visible, caption.Text = true, veilText
		else
			caption.Visible = false
			if glareVis < 0.2 and sting == 0 then
				cause = "" -- пелена сошла: следующий раз назовём заново
			end
		end
	end
	if not lean then
		local rays = effect("SunRaysEffect", "Rays")
		rays.Intensity = raysBase * (0.85 + (1 - p) * 0.25) + glareVis * 0.3
		local bloom = effect("BloomEffect", "Bloom")
		bloom.Intensity = bloomBase * (1 + glareVis * 1.6) + (1 - p) * 0.04
		bloom.Threshold = 2.8 - glareVis * 1.4
	end
end

-- Свет карты: туда, где уместно, приходит физика — цвет солнца по его высоте и
-- оттенок дымки от той же температуры, а не на глаз.
local saved = Light.apply
function Light.apply(l: any?, fade: number?)
	saved(l, fade)
	local alt = Light.alt or altitude(Lighting.ClockTime) - 26 * math.clamp(1 - Light.lux(altitude(Lighting.ClockTime)) / 900, 0, 1)
	local tint = Light.tint(alt) -- У SunRaysEffect нет цвета, поэтому оттенок солнца уходит в дымку и в коррекцию кадра
	sunTint = tint
	local air = effect("Atmosphere", "Air")
	local nightness = math.clamp(1 - Light.lux(alt) / 900, 0, 1)
	air.Color = air.Color:Lerp(tint, 0.22 * (1 - nightness))
	Light.applyBase(l or LOBBY_LIGHT)
end

return Light
