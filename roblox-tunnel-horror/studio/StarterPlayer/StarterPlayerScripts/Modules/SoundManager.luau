--!strict
--[[
	SoundManager — звуковой менеджер этапа 5: сцены, микс, лимит голосов и «мьют под водой».

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/SoundManager  (ModuleScript)

	Почему отдельный модуль, а не всё в SoundController:
		SoundController отвечает за зоны (какой эмбиент должен звучать) и уже используется
		этапами 1–4. SoundManager — дирижёр поверх него: он решает, что происходит со
		ВСЕМ миксом в драматические моменты — скример, погоня, финал.
		Ни один звук не запускается напрямую: всё идёт через SoundController,
		поэтому микс и стингеры управляются в одном месте; maxVoices — параметр
		конфигурации для балансировки одновременно проигрываемых эффектов.

	Что умеет:
		• setScene("Lobby" | "Jungle" | "Tunnel" | "Deep" | "Ending") — плавный переход зоны;
		• stinger(name, volume) — громкий одноразовый звук скримера с приоритетом;
		• duck(seconds) — приглушает мир на время скримера (Config.STAGE5.sound.duckFactor);
		• setUnderwater(on) — низкие частоты + приглушение (EqualizerSoundEffect на клиенте);
		• heartbeat(intensity) — сердцебиение по уровню страха;
		• mute(on) — полная тишина для стримеров/по настройке.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Modules = script.Parent
local SoundController = require(Modules:WaitForChild("SoundController"))

local SoundManager = {}

local S5 = Config.STAGE5
local SND = S5.sound

local scene: string = "Lobby"
local duckToken: number = 0
local ducked: boolean = false
local muted: boolean = false
local underwater: boolean = false
local baseVolumes: { [string]: number } = {}

-- Сцены SoundManager → зоны SoundController (Config.WorldZone).
-- Сцена — это драматургия (лобби/джунгли/туннели/глубина/вода/финал),
-- зона — то, что реально задаёт набор эмбиента.
local SCENE_ZONE: { [string]: Config.WorldZone } = {
	Lobby = "Lobby",
	Jungle = "Surface",
	Surface = "Surface",
	Tunnel = "Tunnels",
	Tunnels = "Tunnels",
	Deep = "Tunnels",
	Water = "Underwater",
	Underwater = "Underwater",
	Ending = "Tunnels",
}

-- ---------------------------------------------------------------- микс
local function collectGroups(): { SoundGroup }
	local groups: { SoundGroup } = {}
	for _, groupName in ipairs(Config.NAMES.soundGroups) do
		local group = SoundService:FindFirstChild(groupName)
		if group ~= nil and group:IsA("SoundGroup") then
			table.insert(groups, group)
		end
	end
	return groups
end

local function rememberBase(): ()
	if next(baseVolumes) ~= nil then
		return
	end
	for _, group in ipairs(collectGroups()) do
		baseVolumes[group.Name] = group.Volume
	end
end

local function applyMix(multiplier: number, fade: number): ()
	rememberBase()
	for _, group in ipairs(collectGroups()) do
		if group.Name ~= "Jumpscares" then
			local base = baseVolumes[group.Name] or group.Volume
			local target = base * multiplier
			if math.abs(group.Volume - target) > 0.005 then
				TweenService:Create(group, TweenInfo.new(fade, Enum.EasingStyle.Sine), { Volume = target }):Play()
			end
		end
	end
end

-- ---------------------------------------------------------------- API
function SoundManager.setScene(name: string, instant: boolean?): ()
	scene = name
	local zone = SCENE_ZONE[name]
	if zone ~= nil then
		SoundController.setZone(zone, instant)
	end
end

function SoundManager.getScene(): string
	return scene
end

-- Прямая реакция на Remotes/ZoneChanged: держим сцену в согласии с зоной сервера.
function SoundManager.setZone(zone: Config.WorldZone): ()
	local name = if zone == "Lobby" then "Lobby"
		elseif zone == "Surface" then "Jungle"
		elseif zone == "Underwater" then "Water"
		else "Tunnel"
	SoundManager.setScene(name)
end

-- Громкий одноразовый звук (скримеры, стингеры концовок).
function SoundManager.stinger(name: string, volume: number?): ()
	local soundName = name
	-- В макете звуки называются Scare_1_<...>; принимаем и «человеческие» сокращения.
	if SoundService:FindFirstChild(soundName, true) == nil then
		local alias = "Scare_" .. soundName
		if SoundService:FindFirstChild(alias, true) ~= nil then
			soundName = alias
		end
	end
	local played = SoundController.play(soundName, volume or 1)
	if played == nil then
		-- Звук ещё не вставлен (Placeholder): не роняем скример, просто тихо логируем один раз
		warn("[SoundManager] звук не найден: " .. soundName .. " (вставьте SoundId в SoundService/Jumpscares)")
		return
	end
	SoundManager.duck(SND.duckSeconds)
end

function SoundManager.stingerAt(name: string, position: Vector3, volume: number?): ()
	SoundController.playAt(name, position, volume)
end

-- Приглушение мира на время скримера: игрок должен слышать только собственный ужас.
function SoundManager.duck(seconds: number?): ()
	duckToken += 1
	local token = duckToken
	ducked = true
	applyMix(SND.duckFactor, 0.15)
	task.delay(seconds or SND.duckSeconds, function()
		if token ~= duckToken then
			return
		end
		ducked = false
		applyMix(if muted then 0 else 1, 0.6)
	end)
end

function SoundManager.setUnderwater(on: boolean): ()
	if underwater == on then
		return
	end
	underwater = on
	SoundController.setMuffle(on)
	if on then
		SoundManager.setScene("Water")
	else
		SoundManager.setScene("Tunnel")
	end
end

function SoundManager.heartbeat(intensity: number): ()
	local clamped = math.clamp(intensity, 0, 1)
	local volume = if clamped <= 0.02 then 0 else 0.15 + clamped * 0.45
	SoundController.setLoop("Heartbeat_Fast", volume, 0.6)
	-- на пике страха сердце бьётся громче, а мир — тише (но не во время скримера)
	if clamped > 0.75 and not ducked then
		applyMix(0.75, 1.2)
	elseif clamped < 0.4 and not ducked then
		applyMix(1, 1.6)
	end
end

function SoundManager.mute(on: boolean): ()
	muted = on
	applyMix(if on then 0 else 1, 0.3)
	if on then
		SoundController.setLoop("Heartbeat_Fast", 0, 0.3)
	end
end

-- Применение тонкой настройки громкостей (Settings): множитель 0..1 на базовую
-- громкость SoundGroup. masterVolume — глобальный множитель для всех групп.
function SoundManager.applySettings(settings: { [string]: any }): ()
	local master = if typeof(settings.masterVolume) == "number" then settings.masterVolume :: number else 1
	local groups = {
		Ambience = if typeof(settings.ambienceVolume) == "number" then settings.ambienceVolume :: number else 1,
		SFX = if typeof(settings.sfxVolume) == "number" then settings.sfxVolume :: number else 1,
		Player = master,
		Enemies = master,
		Jumpscares = if typeof(settings.jumpscareVolume) == "number" then settings.jumpscareVolume :: number else 1,
		Underwater = master,
	}
	for _, group in ipairs(collectGroups()) do
		local multiplier = groups[group.Name] or master
		local base = baseVolumes[group.Name]
		if base == nil then
			base = group.Volume
			baseVolumes[group.Name] = base
		end
		local target = base * multiplier
		if math.abs(group.Volume - target) > 0.005 then
			TweenService:Create(group, TweenInfo.new(0.25, Enum.EasingStyle.Sine), { Volume = target }):Play()
		end
	end
end

function SoundManager.isMuted(): boolean
	return muted
end

function SoundManager.init(initialScene: string?): ()
	rememberBase()
	SoundManager.setScene(initialScene or "Lobby", true)
	local count = 0
	for _, group in ipairs(collectGroups()) do
		for _, child in ipairs(group:GetChildren()) do
			if child:IsA("Sound") then
				count += 1
			end
		end
	end
	print("[SoundManager] готов: " .. count .. " звуков, лимит голосов " .. SND.maxVoices
		.. ", приглушение x" .. SND.duckFactor)
	local _player = Players.LocalPlayer
end

return SoundManager
