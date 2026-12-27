--!strict
--[[
	AtmosphereService — свет, туман и пост-эффекты по зонам: лобби → ночные джунгли →
	туннели → под водой. Профили лежат в Config.ATMOSPHERE, объекты уже создаёт builder.lua
	(HorrorAtmosphere, HorrorColorCorrection, HorrorBloom, HorrorBlur, HorrorDepthOfField,
	UnderwaterColorCorrection, NightSky) — модуль их настраивает, а не плодит дубли.

	Куда положить: ServerScriptService/Services/AtmosphereService  (ModuleScript)

	Важно: Lighting.Technology нельзя менять из скрипта — поставьте Future вручную
	в свойствах Lighting (см. STAGE-1.md, шаг «Настройки Place»).
]]

local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))
local Util = require(Shared:WaitForChild("Util"))

local AtmosphereService = {}

local currentZone: Config.WorldZone = "Lobby"
local tweenInfo = TweenInfo.new(
	Config.ATMOSPHERE_TWEEN.time,
	Config.ATMOSPHERE_TWEEN.style,
	Config.ATMOSPHERE_TWEEN.direction
)

local function ensureChild(parent: Instance, name: string, className: string): Instance
	local existing = parent:FindFirstChild(name)
	if existing ~= nil and existing.ClassName == className then
		return existing
	end
	if existing ~= nil then
		warn("[AtmosphereService] «" .. name .. "» имеет класс " .. existing.ClassName .. ", ожидался " .. className)
		existing:Destroy()
	end
	local created = Instance.new(className)
	created.Name = name
	created.Parent = parent
	return created
end

local function ensureSoundGroups(): ()
	local soundService = game:GetService("SoundService")
	for _, groupName in ipairs(Config.NAMES.soundGroups) do
		local existing = soundService:FindFirstChild(groupName)
		if existing == nil then
			local group = Instance.new("SoundGroup")
			group.Name = groupName
			group.Parent = soundService
		end
	end
end

function AtmosphereService.init(): ()
	local names = Config.NAMES.lighting
	local atmosphere = ensureChild(Lighting, names.atmosphere, "Atmosphere") :: Atmosphere
	local colorCorrection = ensureChild(Lighting, names.colorCorrection, "ColorCorrectionEffect") :: ColorCorrectionEffect
	local underwater = ensureChild(Lighting, names.underwaterColorCorrection, "ColorCorrectionEffect") :: ColorCorrectionEffect
	local bloom = ensureChild(Lighting, names.bloom, "BloomEffect") :: BloomEffect
	local blur = ensureChild(Lighting, names.blur, "BlurEffect") :: BlurEffect
	local dof = ensureChild(Lighting, names.depthOfField, "DepthOfFieldEffect") :: DepthOfFieldEffect
	ensureChild(Lighting, names.sky, "Sky")

	atmosphere.Decay = Color3.fromRGB(58, 70, 66)
	colorCorrection.Enabled = true
	underwater.Enabled = false
	underwater.TintColor = Color3.fromRGB(128, 186, 186)
	underwater.Saturation = -0.45
	underwater.Contrast = 0.3
	bloom.Enabled = true
	blur.Size = 0
	dof.Enabled = true

	ensureSoundGroups()
	AtmosphereService.applyZoneInstant("Lobby")
end

-- Мгновенная установка профиля (первый кадр после загрузки, без твинов).
function AtmosphereService.applyZoneInstant(zone: Config.WorldZone): ()
	local profile = Config.ATMOSPHERE[zone]
	if profile == nil then
		return
	end
	local names = Config.NAMES.lighting
	currentZone = zone

	Lighting.ClockTime = profile.clockTime
	Lighting.Brightness = profile.brightness
	Lighting.Ambient = profile.ambient
	Lighting.OutdoorAmbient = profile.outdoorAmbient
	Lighting.ExposureCompensation = profile.exposureCompensation
	Lighting.FogStart = profile.fogStart
	Lighting.FogEnd = profile.fogEnd
	Lighting.FogColor = profile.fogColor
	Lighting.GlobalShadows = true

	local atmosphere = Lighting:FindFirstChild(names.atmosphere)
	if atmosphere ~= nil and atmosphere:IsA("Atmosphere") then
		atmosphere.Density = profile.atmosphereDensity
		atmosphere.Haze = profile.atmosphereHaze
		atmosphere.Decay = profile.atmosphereDecay
		atmosphere.Color = profile.fogColor
	end

	local colorCorrection = Lighting:FindFirstChild(names.colorCorrection)
	if colorCorrection ~= nil and colorCorrection:IsA("ColorCorrectionEffect") then
		colorCorrection.TintColor = profile.tint
		colorCorrection.Contrast = profile.contrast
		colorCorrection.Saturation = profile.saturation
		colorCorrection.Brightness = profile.colorBrightness
	end

	local bloom = Lighting:FindFirstChild(names.bloom)
	if bloom ~= nil and bloom:IsA("BloomEffect") then
		bloom.Threshold = profile.bloomThreshold
		bloom.Intensity = profile.bloomIntensity
	end

	local blur = Lighting:FindFirstChild(names.blur)
	if blur ~= nil and blur:IsA("BlurEffect") then
		blur.Size = profile.blurSize
	end

	local dof = Lighting:FindFirstChild(names.depthOfField)
	if dof ~= nil and dof:IsA("DepthOfFieldEffect") then
		dof.FarIntensity = profile.dofFarIntensity
		dof.FocusDistance = profile.dofFocusDistance
	end

	local underwater = Lighting:FindFirstChild(names.underwaterColorCorrection)
	if underwater ~= nil and underwater:IsA("ColorCorrectionEffect") then
		underwater.Enabled = zone == "Underwater"
	end
end

-- Плавный переход зоны + оповещение клиентов (там переключается эмбиент).
function AtmosphereService.applyZone(zone: Config.WorldZone): ()
	local profile = Config.ATMOSPHERE[zone]
	if profile == nil then
		return
	end
	local names = Config.NAMES.lighting
	currentZone = zone

	Util.tween(Lighting, tweenInfo, {
		ClockTime = profile.clockTime,
		Brightness = profile.brightness,
		Ambient = profile.ambient,
		OutdoorAmbient = profile.outdoorAmbient,
		ExposureCompensation = profile.exposureCompensation,
		FogStart = profile.fogStart,
		FogEnd = profile.fogEnd,
		FogColor = profile.fogColor,
	})

	local atmosphere = Lighting:FindFirstChild(names.atmosphere)
	if atmosphere ~= nil and atmosphere:IsA("Atmosphere") then
		Util.tween(atmosphere, tweenInfo, {
			Density = profile.atmosphereDensity,
			Haze = profile.atmosphereHaze,
			Decay = profile.atmosphereDecay,
			Color = profile.fogColor,
		})
	end

	local colorCorrection = Lighting:FindFirstChild(names.colorCorrection)
	if colorCorrection ~= nil and colorCorrection:IsA("ColorCorrectionEffect") then
		Util.tween(colorCorrection, tweenInfo, {
			TintColor = profile.tint,
			Contrast = profile.contrast,
			Saturation = profile.saturation,
			Brightness = profile.colorBrightness,
		})
	end

	local bloom = Lighting:FindFirstChild(names.bloom)
	if bloom ~= nil and bloom:IsA("BloomEffect") then
		Util.tween(bloom, tweenInfo, {
			Threshold = profile.bloomThreshold,
			Intensity = profile.bloomIntensity,
		})
	end

	local blur = Lighting:FindFirstChild(names.blur)
	if blur ~= nil and blur:IsA("BlurEffect") then
		Util.tween(blur, tweenInfo, { Size = profile.blurSize })
	end

	local dof = Lighting:FindFirstChild(names.depthOfField)
	if dof ~= nil and dof:IsA("DepthOfFieldEffect") then
		Util.tween(dof, tweenInfo, {
			FarIntensity = profile.dofFarIntensity,
			FocusDistance = profile.dofFocusDistance,
		})
	end

	local underwater = Lighting:FindFirstChild(names.underwaterColorCorrection)
	if underwater ~= nil and underwater:IsA("ColorCorrectionEffect") then
		task.delay(Config.ATMOSPHERE_TWEEN.time, function()
			underwater.Enabled = zone == "Underwater"
		end)
	end

	Net.zoneChanged():FireAllClients(zone)
end

function AtmosphereService.getZone(): Config.WorldZone
	return currentZone
end

return AtmosphereService
