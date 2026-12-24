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

return Light
