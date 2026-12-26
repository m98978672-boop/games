-- Свет карты. Ставит его клиент: на одном сервере идёт несколько матчей, и у каждого своё время суток.
local Lighting = game:GetService("Lighting")

local Config = require(script.Parent.Config)
local Photometry = require(script.Parent.Photometry)

local Light = {}
Light.Photometry = Photometry

--[[
	Обратный квадрат включается один раз, при первом применении света: после него
	лампа гаснет с расстоянием по-настоящему, а не линейно до своей границы.
	Старый движок значения не знает — там падение остаётся как было.
]]
function Light.realistic(l: any)
	if not l or typeof(l) ~= "Instance" then
		return
	end
	local done = false
	pcall(function()
		done = l:GetAttribute("Falloff") ~= nil
	end)
	if done then
		return
	end
	local ok = pcall(function()
		l.LightAttenuationMode = Enum.LightAttenuationMode.Realistic
	end)
	l:SetAttribute("Falloff", if ok then "realistic" else "legacy")
end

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
local function sun(clock: number, fade: number): number
	local from, to = clock, clock
	if Light.night(clock) > 0.3 then
		from, to = 17.4, if clock < 12 then clock + 24 else clock
	elseif Config.Night.Dusk > 0 then
		to = if clock < 12 then math.min(clock, 6.9) else math.max(clock, 17.3) -- солнце ещё над крышами: после 18 небо в Roblox чёрное
	end
	return (from + (to - from) * fade) % 24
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

-- Слабое устройство: без теней от солнца, ореола и лучей — это самое дорогое для видеокарты
local lean = false
-- Авторская экспозиция карты без привыкания глаза: Light.step отсчитывает EV от
-- неё, а не от того, что глаз уже выставил для тёмного вечера.
local expoFloor = 0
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
	Lighting.ClockTime = if fade then sun(l.ClockTime, k) else l.ClockTime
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
	local alt = altitude(Lighting.ClockTime) - 26 * night
	local sky = math.clamp(Light.lux(alt) / 90000, 0.0000005, 1) ^ 0.42
	local warm = Light.tint(alt)
	-- у Color3 нет умножения на число: затемнение цвета считается по каналам
	local function dim(c: Color3, k: number): Color3
		return Color3.new(c.R * k, c.G * k, c.B * k)
	end
	local mapK = math.clamp((l.OutdoorAmbient.R + l.OutdoorAmbient.G + l.OutdoorAmbient.B) / 3 / 0.5, 0.6, 1.3)
	-- прямой свет сильнее рассеянного: тогда тени читаются, а углы остаются тёмными
	-- Brightness в Future — множитель солнца, а солнце уже задано часами и
	-- атмосферой: выше ~1.1 при ясном дне небо выбивает в белое, и глаз из
	-- Fixed-экспозиции его не вытянет. Авторская яркость карты остаётся только
	-- оттенком и не перетягивает физический потолок.
	Lighting.Brightness = math.min((l.Brightness + (2 - l.Brightness) * eve) * (0.42 + 0.58 * sky), 0.72 + 0.45 * sky)
	Lighting.Ambient = dim(warm, math.min(0.28, mapK * (0.075 + 0.19 * sky)))
	Lighting.OutdoorAmbient = dim(warm, math.min(0.6, mapK * (0.11 + 0.4 * sky)))
	-- Рассеянный свет неба: у ясного солнца его доля мала (тени читаются), в
	-- сумерках и в облаках небо — почти единственный источник.
	Lighting.EnvironmentDiffuseScale, Lighting.EnvironmentSpecularScale = 0.42 + 0.28 * (1 - sky), 0.7
	Lighting.ShadowSoftness = if l.Air.Haze > 2.4 then 0.6 else 0.18
	-- выдержка выше нуля вместе с фонарями выжигала белые стены и асфальт добела
	-- Экспозиция теперь одна и физическая: чем темнее небо, тем сильнее открыт
	-- зрачок. В бою это считает Light.step по люксам, а вне боя (меню, подготовка)
	-- глаз стоит на этой же кривой, иначе тёмный вечер в Fixed-экспозиции
	-- выглядел бы чёрным квадратом.
	expoFloor = math.min(l.Exposure, 0.05)
	Lighting.ExposureCompensation = math.clamp(expoFloor + (1 - sky) * 1.8, -1, 2.8)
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
	Lighting.Brightness = math.min(Lighting.Brightness, 1.1 + 0.75 * high) -- на слабой графике нет сжатия ярких тонов: всё, что светлее, становится сплошным белым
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

-- Планковская температура цвета солнца: у горизонта 1900 K, в зените ~6000 K.
local function sunTemp(alt: number): number
	return 1900 + 4100 * math.clamp(math.sin(math.rad(math.clamp(alt, 0, 90))) ^ 0.4, 0, 1)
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

Light.tint = function(alt: number): Color3
	if alt < -1 then
		return kelvin(13500) -- под горизонтом светит только верхняя атмосфера: она синяя
	end
	return kelvin(sunTemp(alt))
end

local eye = Config.Eye
local shade, lamp = 0, 0 -- насколько небо закрыто над глазами и сколько рядом лампы
local la = 400 -- яркость, к которой привык глаз, кд/м²
local peak, at, sting = 0, -9, 0 -- вспышка: пик, момент, остаточный след
local cause, caption = "", nil -- чем именно ослепило и где это подписать
local veilText, veilAt = "", 0.0 -- подпись пелены обновляем не каждый кадр
local gradeBase, raysBase, bloomBase, brightBase, expoBase, baseLux = nil, 0, 0, 1, 0, 1000
local sunTint = Color3.fromRGB(255, 250, 240) -- оттенок солнца по его планковской температуре

-- Что видит глаз: 0 — открытое небо, 1 — комната без окон; lamp — 0…1 от лампы.
function Light.watch(blocked: number, fromLamp: number)
	shade = math.clamp(blocked, 0, 1)
	lamp = math.clamp(fromLamp or 0, 0, 1)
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
-- Люксы под открытым небом прямо сейчас: по этой величине лампа понимает,
-- стоит ей спорить с солнцем или нет (см. Photometry.compete).
function Light.sun(): number
	local alt = altitude(Lighting.ClockTime or 12)
	return Light.lux(if alt < -6.5 then alt else math.max(alt, 0))
end

local function photopic(luminance: number): number
	return math.clamp((math.log(math.max(0.0004, luminance), 10) + 3) / 3.5, 0, 1)
end

-- Что карта уже попросила у Lighting: глаз считается от этих чисел, а не вместо них
function Light.applyBase(l: any)
	Light.realistic(l)
	-- Экспозиция теперь одна и наша: Light.step считает EV по люксах и
	-- выставленному Compensation. В Histogram движок досветил кадр сам, поверх
	-- нашей модели, — от этого дневное небо и меню в меню-сцене выбивало в белое.
	pcall(function()
		Lighting.ExposureMode = Enum.ExposureMode.Fixed
	end)
	gradeBase = { Tint = l.Grade.Tint, Contrast = l.Grade.Contrast, Saturation = l.Grade.Saturation }
	brightBase, expoBase = Lighting.Brightness or 1, expoFloor
	baseLux = Light.lux(altitude(Lighting.ClockTime or l.ClockTime))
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
	-- экспозиция: EV100 = log2(L * S / K), S = 100, K = 12.5
	local ev = math.log(la * 8) / LN2
	local raw = (eye.Ref - ev) * eye.Gain
	local gain = (if raw < 0 then -1 else 1) * math.log(1 + math.abs(raw) * 1.6)
	gain = math.clamp(gain, eye.Min, eye.Max)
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
	local alt = altitude(Lighting.ClockTime) - 26 * math.clamp(1 - Light.lux(altitude(Lighting.ClockTime)) / 900, 0, 1)
	local tint = Light.tint(alt) -- У SunRaysEffect нет цвета, поэтому оттенок солнца уходит в дымку и в коррекцию кадра
	sunTint = tint
	local air = effect("Atmosphere", "Air")
	local nightness = math.clamp(1 - Light.lux(alt) / 900, 0, 1)
	air.Color = air.Color:Lerp(tint, 0.22 * (1 - nightness))
	Light.applyBase(l or LOBBY_LIGHT)
end

return Light
