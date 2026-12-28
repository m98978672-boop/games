--!nonstrict
--[[
	AudioManager — единая точка проигрывания любых звуков.
	Путь в Explorer: ReplicatedStorage/Modules/AudioManager (ModuleScript)

	Модуль безопасен и на сервере, и на клиенте:
	* сервер создаёт Sound в мире (Parent = деталь) — звук слышат все и он
	  пространственно позиционирован;
	* клиент использует PlayLocal для интерфейса и собственных эффектов.

	Возможности:
	* звуковые группы (Ambience / World / Voice / Gunshot / Impact / UI) с
	  готовыми эффектами: эхо туннелей, глухой звук под водой, «жесть» выстрела;
	* защита от перегрузки (AudioConfig.MaxConcurrent3D);
	* обязательный warn("[AudioMissing]: ...") если SoundId не прогрузился за
	  AudioConfig.LoadTimeoutSeconds, с подстановкой гарантированного звука.
]]

local ContentProvider = game:GetService("ContentProvider")
local Debris = game:GetService("Debris")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local Workspace = game:GetService("Workspace")

local AudioConfig = require(script.Parent:WaitForChild("AudioConfig"))

local AudioManager = {}

local groups = {}
local effectCache = {}
local reportedMissing = {}
local activeCount = 0
local groupsReady = false
local underwater = false
local audioFolder = nil
local rng = Random.new(os.time() * 7919)

-- ===========================================================================
-- СЛУЖЕБНОЕ
-- ===========================================================================
local function getAudioFolder()
	if audioFolder and audioFolder.Parent ~= nil then
		return audioFolder
	end
	local existing = Workspace:FindFirstChild("AudioSources")
	if existing then
		audioFolder = existing
		return audioFolder
	end
	local folder = Instance.new("Folder")
	folder.Name = "AudioSources"
	folder.Parent = Workspace
	audioFolder = folder
	return audioFolder
end

local function applyEffects(group, defs)
	effectCache[group] = effectCache[group] or {}
	for _, def in ipairs(defs or {}) do
		local key = def.Class
		local effect = effectCache[group][key]
		if effect == nil or effect.Parent == nil then
			effect = group:FindFirstChildOfClass(key)
			if effect == nil then
				local ok, created = pcall(Instance.new, key)
				if ok and created then
					created.Parent = group
					effect = created
				end
			end
			effectCache[group][key] = effect
		end
		if effect then
			for property, value in pairs(def.Properties or {}) do
				pcall(function()
					effect[property] = value
				end)
			end
		end
	end
end

local function ensureGroup(def)
	local group = SoundService:FindFirstChild(def.Name)
	if group == nil or not group:IsA("SoundGroup") then
		if group ~= nil then
			group:Destroy()
		end
		group = Instance.new("SoundGroup")
		group.Name = def.Name
		group.Parent = SoundService
	end
	group.Volume = def.Volume or 1
	applyEffects(group, def.Effects)
	return group
end

function AudioManager.EnsureGroups()
	if groupsReady then
		return
	end
	for key, def in pairs(AudioConfig.Groups) do
		if key ~= "Underwater" then
			groups[key] = ensureGroup(def)
		end
	end
	-- Подводный эффект живёт на Master и просто включается/выключается.
	local master = groups.Master
	if master then
		local eq = master:FindFirstChildOfClass("EqualizerSoundEffect")
		if eq == nil then
			eq = Instance.new("EqualizerSoundEffect")
			eq.Name = "UnderwaterEQ"
			eq.LowGain = 8
			eq.MidGain = -18
			eq.HighGain = -26
			eq.Enabled = false
			eq.Parent = master
		end
		local reverb = master:FindFirstChild("UnderwaterReverb")
		if reverb == nil then
			reverb = Instance.new("ReverbSoundEffect")
			reverb.Name = "UnderwaterReverb"
			reverb.DecayTime = 2.2
			reverb.Density = 1
			reverb.Diffusion = 1
			reverb.DryLevel = -4
			reverb.WetLevel = -8
			reverb.Enabled = false
			reverb.Parent = master
		end
	end
	groupsReady = true
end

local function watchLoad(sound, key, soundId)
	task.spawn(function()
		local deadline = os.clock() + (AudioConfig.LoadTimeoutSeconds or 5)
		while os.clock() < deadline do
			if sound.Parent == nil then
				return
			end
			if sound.IsLoaded then
				return
			end
			task.wait(0.2)
		end
		if sound.Parent == nil then
			return
		end
		if sound.IsLoaded then
			return
		end
		if not reportedMissing[key] then
			reportedMissing[key] = true
			warn("[AudioMissing]:", key, soundId)
		end
		local fallback = AudioConfig.FallbackSoundId
		if fallback and fallback ~= "" and sound.SoundId ~= fallback then
			pcall(function()
				sound.SoundId = fallback
				sound:Play()
			end)
		end
	end)
end

local function applyProperties(sound, key, def, overrides)
	overrides = overrides or {}
	sound.Name = key
	sound.SoundId = overrides.Id or def.Id
	sound.Volume = overrides.Volume or def.Volume or 0.5
	sound.RollOffMinDistance = overrides.RollOffMin or def.RollOffMin or 4
	sound.RollOffMaxDistance = overrides.RollOffMax or def.RollOffMax or 60
	sound.RollOffMode = Enum.RollOffMode.InverseTapered
	sound.Looped = (overrides.Looped ~= nil and overrides.Looped) or (def.Looped == true)
	sound.PlayOnRemove = false
	local groupKey = overrides.Group or def.Group or "World"
	sound.SoundGroup = groups[groupKey] or groups.World or groups.Master
	if overrides.Pitch then
		sound.PlaybackSpeed = overrides.Pitch
	elseif def.Pitch then
		sound.PlaybackSpeed = rng:NextNumber(def.Pitch[1], def.Pitch[2])
	else
		sound.PlaybackSpeed = 1
	end
	if overrides.TimePosition then
		pcall(function()
			sound.TimePosition = overrides.TimePosition
		end)
	end
end

local function releaseSlot()
	activeCount = math.max(0, activeCount - 1)
end

local function makeSource(positionOrPart)
	if typeof(positionOrPart) == "Vector3" then
		local part = Instance.new("Part")
		part.Name = "AudioSource"
		part.Anchored = true
		part.CanCollide = false
		part.CanTouch = false
		part.CanQuery = false
		part.CastShadow = false
		part.Transparency = 1
		part.Size = Vector3.new(0.4, 0.4, 0.4)
		part.CFrame = CFrame.new(positionOrPart)
		part.Parent = getAudioFolder()
		return part, true
	elseif typeof(positionOrPart) == "CFrame" then
		return makeSource(positionOrPart.Position)
	elseif typeof(positionOrPart) == "Instance" and positionOrPart:IsA("BasePart") then
		return positionOrPart, false
	elseif typeof(positionOrPart) == "Instance" and positionOrPart:IsA("Attachment") then
		local attachmentPart = positionOrPart.Parent
		if attachmentPart and attachmentPart:IsA("BasePart") then
			return attachmentPart, false
		end
	end
	return nil, false
end

-- ===========================================================================
-- ПУБЛИЧНОЕ API
-- ===========================================================================
function AudioManager.GetGroup(name)
	AudioManager.EnsureGroups()
	return groups[name]
end

--- Проиграть 3D-звук в точке (Vector3) или на детали (BasePart/Attachment).
--- Возвращает Sound или nil.
function AudioManager.Play3D(name, positionOrPart, overrides)
	local key, def = AudioConfig.Resolve(name)
	if not def then
		warn("[AudioMissing]:", tostring(name), "нет такой записи в AudioConfig")
		return nil
	end
	AudioManager.EnsureGroups()
	if activeCount >= (AudioConfig.MaxConcurrent3D or 28) then
		return nil
	end
	local source, isTemp = makeSource(positionOrPart)
	if not source then
		return nil
	end
	local sound = Instance.new("Sound")
	applyProperties(sound, key, def, overrides)
	sound.Parent = source
	activeCount += 1

	local released = false
	local function release()
		if released then
			return
		end
		released = true
		releaseSlot()
	end

	local looping = sound.Looped == true

	if looping then
		-- Зацикленный источник живёт до явного Destroy (Sound уничтожит и свою точку).
		sound.Destroying:Connect(function()
			release()
			if isTemp and source.Parent then
				source:Destroy()
			end
		end)
		if isTemp then
			warn("[AudioMissing]:", key, "зацикленный звук создан в точке — лучше передать BasePart")
		end
	else
		sound.Destroying:Connect(release)
		sound.Ended:Connect(function()
			release()
			if sound.Parent then
				sound:Destroy()
			end
		end)
		if isTemp then
			local lifetime = overrides and overrides.Lifetime or def.Lifetime
			if type(lifetime) == "number" and lifetime > 0 then
				Debris:AddItem(source, lifetime)
			else
				Debris:AddItem(source, 30)
			end
		end
	end

	watchLoad(sound, key, sound.SoundId)
	return sound
end

function AudioManager.PlayOn(name, part, overrides)
	return AudioManager.Play3D(name, part, overrides)
end

--- Зацикленный звук, живущий на объекте. Возвратить: AudioManager.Stop(handle).
function AudioManager.PlayLoop(name, parent, overrides)
	local merged = {}
	if overrides then
		for k, v in pairs(overrides) do
			merged[k] = v
		end
	end
	merged.Looped = true
	return AudioManager.Play3D(name, parent, merged)
end

function AudioManager.Stop(sound)
	if sound and sound.Parent then
		sound:Stop()
		sound:Destroy()
	end
end

--- Локальный (не пространственный) звук — только на клиенте, для UI и эффектов камеры.
function AudioManager.PlayLocal(name, overrides)
	local key, def = AudioConfig.Resolve(name)
	if not def then
		warn("[AudioMissing]:", tostring(name), "нет такой записи в AudioConfig")
		return nil
	end
	AudioManager.EnsureGroups()
	local sound = Instance.new("Sound")
	applyProperties(sound, key, def, overrides)
	sound.SoundGroup = groups.Ui or groups.Master
	sound.Parent = SoundService
	sound:Play()
	local finished = false
	sound.Ended:Once(function()
		if finished then
			return
		end
		finished = true
		if sound.Parent then
			sound:Destroy()
		end
	end)
	watchLoad(sound, key, sound.SoundId)
	Debris:AddItem(sound, (overrides and overrides.Lifetime) or 12)
	return sound
end

function AudioManager.PlayUI(name, overrides)
	return AudioManager.PlayLocal(name, overrides)
end

--- Шаги: сам выбирает звук по поверхности и состоянию ползания.
function AudioManager.PlayFootstep(kind, positionOrPart, isCrawling)
	if isCrawling then
		return AudioManager.Play3D("CrawlDrag", positionOrPart)
	end
	if kind == "water" then
		return AudioManager.Play3D("FootstepWater", positionOrPart)
	elseif kind == "wood" then
		return AudioManager.Play3D("FootstepWood", positionOrPart)
	end
	return AudioManager.Play3D("FootstepMud", positionOrPart)
end

--- Глухой звук под водой (все группы разом).
function AudioManager.SetUnderwater(state)
	AudioManager.EnsureGroups()
	underwater = state == true
	local master = groups.Master
	if not master then
		return
	end
	local eq = master:FindFirstChild("UnderwaterEQ")
	local reverb = master:FindFirstChild("UnderwaterReverb")
	if eq then
		eq.Enabled = underwater
	end
	if reverb then
		reverb.Enabled = underwater
	end
end

function AudioManager.IsUnderwater()
	return underwater
end

--- Прогрев звуков (не блокирует вызывающий поток).
function AudioManager.Preload()
	if not AudioConfig.Preload then
		return
	end
	task.spawn(function()
		AudioManager.EnsureGroups()
		local holder = Instance.new("Folder")
		holder.Name = "AudioPreload"
		holder.Parent = SoundService
		local list = {}
		for _, name in ipairs(AudioConfig.GetAllNames()) do
			local def = AudioConfig.Sounds[name]
			if def and def.Id and def.Id ~= "" then
				local sound = Instance.new("Sound")
				sound.Name = name
				sound.SoundId = def.Id
				sound.Volume = 0
				sound.Parent = holder
				table.insert(list, sound)
			end
		end
		pcall(function()
			ContentProvider:PreloadAsync(list)
		end)
		for _, sound in ipairs(list) do
			if not sound.IsLoaded and not reportedMissing[sound.Name] then
				reportedMissing[sound.Name] = true
				warn("[AudioMissing]:", sound.Name, sound.SoundId)
			end
		end
		holder:Destroy()
	end)
end

return AudioManager
