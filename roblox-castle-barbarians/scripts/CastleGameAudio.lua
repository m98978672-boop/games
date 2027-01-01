-- Server-authoritative audio event dispatcher.
-- The client owns Sound instances; this module never trusts client audio data.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

return function(core)
	local Config = core.Config
	local shared = ReplicatedStorage:FindFirstChild("CastleGame")
	if not shared or not shared:IsA("Folder") then
		error("ReplicatedStorage.CastleGame folder is required by CastleGameAudio.")
	end
	local remotes = shared:FindFirstChild("Remotes")
	if not remotes then
		remotes = Instance.new("Folder")
		remotes.Name = "Remotes"
		remotes.Parent = shared
	elseif not remotes:IsA("Folder") then
		error("ReplicatedStorage.CastleGame.Remotes must be a Folder.")
	end
	local audioRemote = remotes:FindFirstChild("CastleAudio")
	if audioRemote then
		assert(audioRemote:IsA("RemoteEvent"), "Remotes/CastleAudio has the wrong class.")
	else
		audioRemote = Instance.new("RemoteEvent")
		audioRemote.Name = "CastleAudio"
		audioRemote.Parent = remotes
	end

	local lastEventAt = {}
	local started = false

	local function actorPosition(actor)
		if not actor or not core.getRoot then
			return nil
		end
		local root = core.getRoot(actor)
		return root and root.Position or nil
	end

	local function broadcast(payload)
		if audioRemote.FireAllClients then
			audioRemote:FireAllClients(payload)
		else
			for _, player in ipairs(Players:GetPlayers()) do
				audioRemote:FireClient(player, payload)
			end
		end
	end

	local function play(actor, eventName, options)
		if not Config.Audio or not Config.Audio.Enabled then
			return false
		end
		local event = type(eventName) == "string" and Config.Audio.Events[eventName] or nil
		if not event or type(event.SoundId) ~= "string" or event.SoundId == "" then
			return false
		end
		options = options or {}
		local now = os.clock()
		local actorKey = actor or "World"
		local actorEvents = lastEventAt[actorKey]
		local minimum = event.MinInterval or 0
		if minimum > 0 and actorEvents and actorEvents[eventName]
			and now - actorEvents[eventName] < minimum then
			return false
		end
		if minimum > 0 then
			actorEvents = actorEvents or {}
			lastEventAt[actorKey] = actorEvents
			actorEvents[eventName] = now
		end

		local sourceName = actor and actor.Name or "World"
		if actor and actor.GetAttribute and actor:GetAttribute("CastleNPC") then
			sourceName = "NPC · " .. tostring(sourceName)
		end
		local position = options.Position or actorPosition(actor)
		broadcast({
			Event = eventName,
			Position = position,
			Source = sourceName,
			Global = event.Global or false,
		})
		return true
	end

	local function start()
		if started then
			return
		end
		assert(audioRemote:IsA("RemoteEvent"), "CastleAudio must be a RemoteEvent.")
		started = true
	end

	return {
		start = start,
		play = play,
	}
end
