--!strict
--[[
	SoundController — эмбиент по зонам (лобби → ночные джунгли → туннели → вода).
	Звуки уже созданы builder.lua внутри SoundService/<группа>, сюда приходят только
	команды зоны с сервера (Remotes/ZoneChanged). Громкость меняем твином, поэтому
	никаких щелчков при переходе и никакой рассинхронизации между игроками.

	Куда положить: StarterPlayer/StarterPlayerScripts/Modules/SoundController  (ModuleScript)
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local Workspace = game:GetService("Workspace")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local SoundController = {}

local FADE_TIME = 2.5

local known: { [string]: Sound } = {}
local loops: { [string]: Sound } = {}
local currentZone: Config.WorldZone = "Lobby"

-- Все Sound из групп Ambience/SFX/... Индекс по имени, чтобы не искать каждый кадр.
local function indexSounds(): ()
	known = {}
	for _, groupName in ipairs(Config.NAMES.soundGroups) do
		local group = SoundService:FindFirstChild(groupName)
		if group ~= nil then
			for _, child in ipairs(group:GetChildren()) do
				if child:IsA("Sound") then
					known[child.Name] = child
					child.Looped = true
					child.Volume = 0
				end
			end
		end
	end
end

local function targetVolume(zone: Config.WorldZone, soundName: string): number
	local volumes = Config.NAMES.ambienceVolume[zone]
	if volumes == nil then
		return 0
	end
	return (volumes :: { [string]: number })[soundName] or 0
end

function SoundController.setZone(zone: Config.WorldZone, instant: boolean?): ()
	currentZone = zone
	for soundName, sound in pairs(known) do
		local wanted = targetVolume(zone, soundName)
		if wanted > 0 and not sound.IsPlaying then
			sound:Play()
		end
		if instant then
			sound.Volume = wanted
		else
			TweenService:Create(sound, TweenInfo.new(FADE_TIME, Enum.EasingStyle.Sine), { Volume = wanted }):Play()
		end
	end

	if not instant then
		-- после затухания останавливаем то, что не нужно в новой зоне (экономия голосов)
		task.delay(FADE_TIME + 0.15, function()
			for soundName, sound in pairs(known) do
				if targetVolume(currentZone, soundName) == 0 and sound.Volume <= 0.01 and sound.IsPlaying then
					sound:Stop()
				end
			end
		end)
	end
end

-- Разовый звук по имени (выстрел, щелчок фонарика, скример — этапы 2–5).
function SoundController.play(name: string, volume: number?): Sound?
	local sound = known[name]
	if sound == nil then
		return nil
	end
	if sound.Looped then
		-- одноразовый проигрыш копией: не ломаем эмбиент, у которого Looped = true
		local clone = sound:Clone()
		clone.Looped = false
		clone.Volume = volume or 0.7
		clone.Parent = sound.Parent
		clone.Ended:Once(function()
			clone:Destroy()
		end)
		clone:Play()
		return clone
	end
	sound.Volume = volume or 0.7
	sound:Play()
	return sound
end

-- Долгий звук с управляемой громкостью (дыхание, ползание, шаги монстра на этапе 4).
-- Один клон на имя: сколько бы раз ни вызывали, голосовых каналов не жрёт.
function SoundController.setLoop(name: string, volume: number, fadeTime: number?): ()
	local base = known[name]
	if base == nil then
		return
	end
	local sound = loops[name]
	if sound == nil or sound.Parent == nil then
		sound = base:Clone()
		sound.Name = name .. "_Loop"
		sound.Looped = true
		sound.Volume = 0
		sound.Parent = base.Parent
		loops[name] = sound
	end

	local target = math.clamp(volume, 0, 1)
	local fade = fadeTime or 0.5
	if target > 0 and not sound.IsPlaying then
		sound:Play()
	end
	if math.abs(sound.Volume - target) > 0.01 then
		TweenService:Create(sound, TweenInfo.new(fade), { Volume = target }):Play()
	end
	if target <= 0 then
		task.delay(fade + 0.1, function()
			local current = loops[name]
			if current ~= nil and current.Volume <= 0.01 and current.IsPlaying then
				current:Stop()
			end
		end)
	end
end

-- Разовый звук в точке мира: одноразовая невидимая «колонка», чтобы выстрел или взрыв
-- доносился из нужной стороны (и глох по расстоянию). Убирается сама.
function SoundController.playAt(name: string, position: Vector3, volume: number?): Sound?
	local base = SoundService:FindFirstChild(name, true)
	if base == nil or not base:IsA("Sound") then
		return nil
	end
	local emitter = Instance.new("Part")
	emitter.Name = "SfxEmitter"
	emitter.Size = Vector3.new(0.2, 0.2, 0.2)
	emitter.Transparency = 1
	emitter.Anchored = true
	emitter.CanCollide = false
	emitter.CanQuery = false
	emitter.CanTouch = false
	emitter.CastShadow = false
	emitter.Position = position
	emitter.Parent = Workspace

	local sound = base:Clone()
	sound.Looped = false
	sound.Volume = volume or 0.7
	sound.RollOffMinDistance = 6
	sound.RollOffMaxDistance = 90
	sound.RollOffMode = Enum.RollOffMode.InverseTapered
	sound.Parent = emitter
	sound:Play()

	sound.Ended:Once(function()
		emitter:Destroy()
	end)
	task.delay(8, function()
		if emitter.Parent ~= nil then
			emitter:Destroy()
		end
	end)
	return sound
end

-- Приглушение мира под водой: EqualizerSoundEffect живёт только на клиенте,
-- поэтому «вату в ушах» слышит лишь тот, кто действительно погрузился.
function SoundController.setMuffle(on: boolean): ()
	for _, groupName in ipairs(Config.NAMES.soundGroups) do
		local group = SoundService:FindFirstChild(groupName)
		if group ~= nil and group:IsA("SoundGroup") then
			local existing = group:FindFirstChild("UnderwaterLowpass")
			if on then
				if existing == nil then
					local eq = Instance.new("EqualizerSoundEffect")
					eq.Name = "UnderwaterLowpass"
					eq.HighGain = -42
					eq.MidGain = -18
					eq.LowGain = 5
					eq.Parent = group
				end
			elseif existing ~= nil then
				existing:Destroy()
			end
		end
	end
end

function SoundController.getZone(): Config.WorldZone
	return currentZone
end

function SoundController.init(initialZone: Config.WorldZone?): ()
	indexSounds()
	SoundController.setZone(initialZone or "Lobby", true)
end

return SoundController
