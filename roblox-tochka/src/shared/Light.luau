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
	Lighting.Brightness = (l.Brightness + (2 - l.Brightness) * eve) * 0.75 * (1 - night)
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
	цвет пропадает: глаз различает синий лучше красного (эффект Пуркинье). Всё это
	считается здесь, потому что дешёвое: пять-шесть записей в Lighting за кадр, без
	шейдеров и без чтения кадра.
]]
local CLEAR = Color3.fromRGB(255, 255, 255)
local WARM = Color3.fromRGB(255, 244, 222) -- солнце в зените: тени холодные, свет тёплый
local COLD = Color3.fromRGB(186, 208, 232)
local adapted, want, glare, seen, dark = 1, 1, 0, 0, 0
local gradeBase, raysBase, bloomBase, brightBase, expoBase = nil, 0, 0, 1, 0

-- Насколько темно вокруг глаза: 0 — поле днём, 1 — подвал без фонаря. Ставит клиент
function Light.watch(value: number)
	dark = math.clamp(value, 0, 1)
	seen = os.clock()
end

-- Вспышка: выстрел вблизи, взрыв, светошумовая. Дальше глаз слепнет сам, см. step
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
	raysBase, bloomBase = rays.Enabled ~= false and (rays.Intensity or 0) or 0, bloom.Enabled ~= false and (bloom.Intensity or 0) or 0
end

--[[
	Пелена глаза поверх кадра. Затемнение по краям (виньетка) и белая пелена после
	вспышки — единственное, чего Lighting не умеет, а глаз без этого выглядит как
	рендер движка. Рисуется двумя рамками с радиальным градиентом: никаких шейдеров,
	работает и на слабом железе.
]]
local eyeGui, vignette, whiteout
local EDGE = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.55, 0.02), NumberSequenceKeypoint.new(1, 0.62) })
local HOLE = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.25), NumberSequenceKeypoint.new(1, 0) })

function Light.eye(parent: Instance)
	if eyeGui and eyeGui.Parent == parent then
		return
	end
	if not parent then
		return
	end
	eyeGui = Instance.new("ScreenGui")
	eyeGui.Name = "Iris"
	eyeGui.DisplayOrder, eyeGui.IgnoreGuiInset, eyeGui.ResetOnSpawn = 4, true, false
	eyeGui.Parent = parent
	local function veil(name: string, color: Color3, ramp: NumberSequence)
		local f = Instance.new("Frame")
		f.Name = name
		f.BackgroundColor3 = color
		f.BorderSizePixel = 0
		f.Size = UDim2.fromScale(1, 1)
		f.Parent = eyeGui
		local g = Instance.new("UIGradient")
		g.Type = Enum.GradientType.Radial
		g.Transparency = ramp
		g.Parent = f
		return f
	end
	vignette = veil("Vignette", Color3.fromRGB(6, 9, 14), EDGE)
	whiteout = veil("Whiteout", Color3.fromRGB(238, 240, 244), HOLE)
	whiteout.BackgroundTransparency = 1
end

-- Каждый кадр: глаз догоняет свет. К яркому привыкает быстро, к темноте — медленно
function Light.step(dt: number)
	if os.clock() - seen > 2.5 then
		return -- клиент нас не кормит: значит, мы не в бою
	end
	want = dark
	local up = if want < adapted then 6.5 else 0.9 -- из темноты на свет — почти мгновенно
	adapted += (want - adapted) * math.min(1, dt * up)
	glare = math.max(0, glare - dt * (1.6 + glare * 2.4)) -- вспышка гаснет за полсекунды
	local night = math.clamp(dark, 0, 1)
	-- выдержка: в темноте глаз открывает диафрагму, на свету прикрывает
	Lighting.ExposureCompensation = expoBase + (1 - adapted) * 0.55 - glare * 0.35
	Lighting.Brightness = math.clamp(brightBase * (0.82 + (1 - adapted) * 0.5 - glare * 0.12), 0.05, 2.4)
	-- Fill: в подвале не чёрная яма, а синий полумрак — иначе на слабой графике всё сливается
	if gradeBase then
		local grade = effect("ColorCorrectionEffect", "Grade")
		local lift = math.clamp((1 - adapted) * 0.5 + glare * 0.8, 0, 1)
		grade.Brightness = math.clamp(-0.02 + (1 - adapted) * 0.14 + glare * 0.5, -0.12, 0.85)
		-- ночью тёплый tint исчезает, синий остаётся; днём split-tone: тёплый свет, холодные тени
		grade.TintColor = gradeBase.Tint:Lerp(COLD, night * 0.55):Lerp(CLEAR, glare * 0.75)
		grade.Saturation = gradeBase.Saturation - night * 0.26 - glare * 0.4
		grade.Contrast = math.clamp(gradeBase.Contrast + (1 - adapted) * 0.1 - glare * 0.25, -0.4, 0.9)
	end
	if eyeGui and eyeGui.Parent then -- пелена поверх кадра: виньетка и белизна после вспышки
		vignette.BackgroundTransparency = math.clamp(1 - (0.45 + (1 - adapted) * 0.4 + glare * 0.3), 0, 1)
		whiteout.BackgroundTransparency = math.clamp(1 - glare * 0.85, 0, 1)
	end
	if not lean then
		effect("SunRaysEffect", "Rays").Intensity = raysBase * (0.7 + (1 - adapted) * 0.6) + glare * 0.25
		local bloom = effect("BloomEffect", "Bloom")
		bloom.Intensity = bloomBase * (1 + glare * 1.6) + night * 0.06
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
