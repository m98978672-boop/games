-- Свет карты. Ставит его клиент: на одном сервере идёт несколько матчей, и у каждого своё время суток.
local Lighting = game:GetService("Lighting")

local Light = {}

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

function Light.apply(l: any?)
	l = l or LOBBY_LIGHT
	Lighting.ClockTime = l.ClockTime
	-- прямой свет сильнее рассеянного: тогда тени читаются, а углы остаются тёмными
	Lighting.Brightness = l.Brightness * 1.15
	Lighting.Ambient = l.Ambient:Lerp(Color3.new(), 0.18)
	Lighting.OutdoorAmbient = l.OutdoorAmbient:Lerp(Color3.new(), 0.08)
	Lighting.EnvironmentDiffuseScale, Lighting.EnvironmentSpecularScale = 0.6, 0.7
	Lighting.ShadowSoftness = if l.Air.Haze > 2.4 then 0.6 else 0.18
	-- выдержка выше нуля вместе с фонарями выжигала белые стены и асфальт добела
	Lighting.ExposureCompensation = math.min(l.Exposure, 0.05)
	Lighting.GlobalShadows = true
	local air = effect("Atmosphere", "Air")
	for key, value in l.Air do
		air[key] = value
	end
	local grade = effect("ColorCorrectionEffect", "Grade")
	grade.TintColor = l.Grade.Tint
	grade.Contrast = l.Grade.Contrast
	grade.Saturation = l.Grade.Saturation
	local rays = effect("SunRaysEffect", "Rays")
	rays.Intensity, rays.Spread = l.Air.Glare * 0.22, 0.7
	local bloom = effect("BloomEffect", "Bloom")
	bloom.Intensity, bloom.Size, bloom.Threshold = 0.28, 20, 2.4
end

return Light
