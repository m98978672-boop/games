-- Свет карты. Ставит его клиент: на одном сервере идёт несколько матчей, и у каждого своё время суток.
local Lighting = game:GetService("Lighting")

local Config = require(script.Parent.Config)

local Light = {}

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
	local black = Color3.new()
	l = l or LOBBY_LIGHT
	Lighting.ClockTime = if fade then sun(l.ClockTime, k) else l.ClockTime
	-- прямой свет сильнее рассеянного: тогда тени читаются, а углы остаются тёмными
	Lighting.Brightness = (l.Brightness + (2 - l.Brightness) * eve) * 0.9 * (1 - night)
	Lighting.Ambient = l.Ambient:Lerp(EVENING, eve):Lerp(black, 0.18):Lerp(black, night)
	Lighting.OutdoorAmbient = l.OutdoorAmbient:Lerp(EVENING, eve):Lerp(black, 0.08):Lerp(black, night)
	Lighting.EnvironmentDiffuseScale, Lighting.EnvironmentSpecularScale = 0.6, 0.7
	Lighting.ShadowSoftness = if l.Air.Haze > 2.4 then 0.6 else 0.18
	-- выдержка выше нуля вместе с фонарями выжигала белые стены и асфальт добела
	Lighting.ExposureCompensation = math.min(l.Exposure, 0.05) - night * 0.25
	Lighting.GlobalShadows = not lean
	local air = effect("Atmosphere", "Air")
	for key, value in l.Air do
		air[key] = value
	end
	-- даль тонет в темноте, а не светлеет дымкой
	air.Density = math.min(0.5, l.Air.Density + night * 0.2)
	air.Color, air.Decay = l.Air.Color:Lerp(black, night * 1.4), l.Air.Decay:Lerp(black, night * 1.4)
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
	Свет как в жизни: яркость кадра — не свойство карты, а состояние глаза.
	Человек выходит из подвала на солнце и первые секунды ничего не видит; в темноту
	он прозревает медленно, минуты. Выстрел и взрыв выбеливают поле зрения, а ночью
	цвет пропадает: синий глаз различает лучше красного (эффект Пуркинье).
	Всё это считается здесь и стоит пять-шесть записей в Lighting за кадр.
]]
local CLEAR = Color3.fromRGB(255, 255, 255)
local COLD = Color3.fromRGB(188, 206, 228)
local adapted, glare, seen, dark, night = 1, 0, 0, 0, 0
local gradeBase, raysBase, bloomBase, brightBase, expoBase = nil, 0, 0, 1, 0

--[[
	Насколько темно вокруг глаза и насколько вообще ночь за окном: 0 — поле в
	полдень, 1 — подвал без фонаря. Темноту привносит и крыша, и ночь, а вот цвет
	пропадает только с ночью, поэтому числа приходят отдельно.
]]
function Light.watch(value: number, nightfall: number?)
	dark = math.clamp(value, 0, 1)
	night = math.clamp(nightfall or value, 0, 1)
	seen = os.clock()
end

-- Вспышка: выстрел вблизи, взрыв, светошумовая. Дальше глаз слепнет сам
function Light.glare(power: number)
	glare = math.min(1.6, glare + power)
end

-- Сколько слепит прямо сейчас: на это можно, например, белить экран
function Light.blinding(): number
	return glare
end

-- Что карта уже попросила у Lighting: глаз считается от этих чисел, а не вместо них
function Light.applyBase(l: any)
	gradeBase = { Tint = l.Grade.Tint, Contrast = l.Grade.Contrast, Saturation = l.Grade.Saturation }
	brightBase, expoBase = Lighting.Brightness or 1, Lighting.ExposureCompensation or 0
	local rays, bloom = effect("SunRaysEffect", "Rays"), effect("BloomEffect", "Bloom")
	raysBase = rays.Enabled ~= false and (rays.Intensity or 0) or 0
	bloomBase = bloom.Enabled ~= false and (bloom.Intensity or 0) or 0
end

--[[
	Пелена глаза поверх кадра. Виньетка (темные края) и белизна после вспышки —
	единственное, чего Lighting не умеет. Две рамки с радиальным градиентом:
	никаких шейдеров, работает и на слабом железе.
	Важно: числа градиента — это ПРОЗРАЧНОСТЬ, 0 = залито, 1 = чисто. Итог перемножается
	с прозрачностью самой рамки, поэтому форма живёт в градиенте, а сила — в рамке.
]]
local eyeGui, vignette, whiteout
local function ramp(list: { number }): NumberSequence
	local keys = {}
	for i, v in list do
		keys[i] = NumberSequenceKeypoint.new((i - 1) / (#list - 1), v)
	end
	return NumberSequence.new(keys)
end

-- центр не тронут, к краям темнеет; белая пелена наоборот — плотнее в центре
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
		f.BackgroundTransparency = 1 -- пока глаз не сказал иначе, пелены нет
		f.Size = UDim2.fromScale(1, 1)
		f.Parent = eyeGui
		local g = Instance.new("UIGradient")
		g.Type = Enum.GradientType.Radial
		g.Offset = Vector2.new(0.5, 0.5) -- без этого центр радиального градиента стоит у левого края
		g.Rotation = 0
		g.Transparency = shape
		g.Parent = f
		return f
	end
	vignette = veil("Vignette", Color3.fromRGB(8, 11, 16), EDGE)
	whiteout = veil("Whiteout", Color3.fromRGB(236, 238, 242), HOLE)
end

-- Каждый кадр: глаз догоняет свет. К яркому привыкает быстро, к темноте — медленно
function Light.step(dt: number)
	if not eyeGui or not eyeGui.Parent then
		return -- клиент не подключил глаз: значит, мы не в бою
	end
	local up = if dark < adapted then 6.5 else 0.9 -- из подвала на солнце — почти мгновенно
	adapted += (dark - adapted) * math.min(1, dt * up)
	glare = math.max(0, glare - dt * (1.6 + glare * 2.4)) -- вспышка гаснет за полсекунды
	local dim = 1 - adapted -- насколько глаз уже привык к темноте
	--[[
		Глаз меняет чувствительность, а не солнце: яркость карты остаётся той, какую
		попросила карта, а привыкание рисуют выдержка и поправка света. Иначе ночью
		адаптированный глаз видел бы ярче полудня, и сумерки превратились бы в день.
	]]
	Lighting.ExposureCompensation = expoBase + dim * 1.1 - glare * 0.35
	Lighting.Brightness = brightBase
	if gradeBase then
		local grade = effect("ColorCorrectionEffect", "Grade")
		grade.Brightness = math.clamp(dim * 0.2 + glare * 0.45, 0, 0.8)
		-- ночь: тёплый оттенок уходит, остаётся синий, цвет падает (Пуркинье)
		grade.TintColor = gradeBase.Tint:Lerp(COLD, night * 0.4):Lerp(CLEAR, glare * 0.7)
		grade.Saturation = gradeBase.Saturation - night * 0.18 - glare * 0.35
		grade.Contrast = math.clamp(gradeBase.Contrast + dim * 0.08 - glare * 0.25, -0.4, 0.9)
	end
	-- сила пелены: форма в градиенте, здесь только плотность рамки
	vignette.BackgroundTransparency = 1 - math.clamp(0.1 + night * 0.12 + dim * 0.1 + glare * 0.16, 0, 0.42)
	whiteout.BackgroundTransparency = 1 - math.clamp(glare * 0.8, 0, 0.8)
	if not lean then
		effect("SunRaysEffect", "Rays").Intensity = raysBase * (0.8 + dim * 0.5) + glare * 0.25
		local bloom = effect("BloomEffect", "Bloom")
		bloom.Intensity = bloomBase * (1 + glare * 1.6) + night * 0.05
		bloom.Threshold = 2.8 - glare * 1.4
	end
end

-- База, от которой шаг считает глаз: apply отдаёт сюда то, что посчитал по карте
local saved = Light.apply
function Light.apply(l: any?, fade: number?)
	saved(l, fade)
	Light.applyBase(l or LOBBY_LIGHT)
end

return Light
