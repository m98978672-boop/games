-- Client-only Sound playback for server-approved CastleGame audio events.
-- No client script can supply a SoundId or choose gameplay damage/resources.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local shared = ReplicatedStorage:WaitForChild("CastleGame")
local Config = require(shared:WaitForChild("Config"))
local remotes = shared:WaitForChild("Remotes")
local audioRemote = remotes:WaitForChild("CastleAudio")

local active = {}
local activeOrder = {}
local attachments = {}
local warningShown = false

local function clamp(value, minimum, maximum)
	return math.max(minimum, math.min(maximum, value))
end

local function positionOf(value)
	if typeof(value) == "Vector3" then
		return value
	end
	if type(value) == "table"
		and type(value.X) == "number" and type(value.Y) == "number" and type(value.Z) == "number" then
		return Vector3.new(value.X, value.Y, value.Z)
	end
	return nil
end

local function removeFromOrder(sound)
	for index = #activeOrder, 1, -1 do
		if activeOrder[index] == sound then
			table.remove(activeOrder, index)
		end
	end
end

local function cleanup(sound, attachment)
	if not sound then
		return
	end
	attachment = attachment or attachments[sound]
	attachments[sound] = nil
	if active[sound] then
		active[sound] = nil
		removeFromOrder(sound)
	end
	if sound.Parent then
		sound:Destroy()
	end
	if attachment and attachment.Parent then
		attachment:Destroy()
	end
end

local function play(payload)
	if not Config.Audio or not Config.Audio.Enabled or type(payload) ~= "table" then
		return
	end
	local eventName = payload.Event
	local event = type(eventName) == "string" and Config.Audio.Events[eventName] or nil
	if not event or type(event.SoundId) ~= "string" or event.SoundId == "" then
		return
	end
	local position = positionOf(payload.Position)
	if payload.Position ~= nil and not position then
		return
	end

	local maximum = math.max(1, Config.Audio.MaxConcurrent or 12)
	if #activeOrder >= maximum then
		cleanup(activeOrder[1])
	end

	local attachment
	local parent
	if not event.Global and not payload.Global and position then
		attachment = Instance.new("Attachment")
		attachment.Name = "CastleAudioSource"
		attachment.Position = position
		attachment.Parent = Workspace
		parent = attachment
	else
		local ok, soundService = pcall(function()
			return game:GetService("SoundService")
		end)
		parent = ok and soundService or Workspace
	end

	local sound = Instance.new("Sound")
	sound.Name = "CastleAudio_" .. tostring(eventName)
	-- The ID comes only from the server-shared configuration, never payload.
	sound.SoundId = event.SoundId
	sound.Volume = clamp((event.Volume or 0.5) * (Config.Audio.MasterVolume or 1), 0, 1)
	sound.PlaybackSpeed = clamp(event.PlaybackSpeed or 1, 0.5, 2)
	sound.RollOffMinDistance = 0
	sound.RollOffMaxDistance = math.max(1, event.RollOffMaxDistance or 50)
	sound.Looped = false
	sound.Playing = false
	sound.Parent = parent
	active[sound] = true
	table.insert(activeOrder, sound)
	attachments[sound] = attachment

	if sound.Ended then
		sound.Ended:Connect(function()
			cleanup(sound, attachment)
		end)
	end
	local lifetime = 8
	if sound.TimeLength and sound.TimeLength > 0 then
		lifetime = math.min(15, sound.TimeLength + 1)
	end
	task.delay(lifetime, function()
		cleanup(sound, attachment)
	end)

	local ok, err = pcall(function()
		sound:Play()
	end)
	if not ok then
		if not warningShown then
			warningShown = true
			warn("[CastleAudio] Could not play " .. tostring(eventName) .. ": " .. tostring(err)
				.. ". Check the audio asset ID and its permissions in Studio.")
		end
		cleanup(sound, attachment)
	end
end

audioRemote.OnClientEvent:Connect(play)
