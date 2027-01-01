-- Server-validated preset quick chat. No client-supplied message text is trusted.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

return function(core)
	local Config = core.Config
	local shared = ReplicatedStorage:FindFirstChild("CastleGame")
	local remotes = shared and shared:FindFirstChild("Remotes")
	if not remotes then
		error("CastleGame remotes are required by CastleGameChat.")
	end
	local function ensure(className, name)
		local remote = remotes:FindFirstChild(name)
		if remote then
			assert(remote:IsA(className), "Remotes/" .. name .. " has the wrong class.")
			return remote
		end
		remote = Instance.new(className)
		remote.Name = name
		remote.Parent = remotes
		return remote
	end
	local quickChat = ensure("RemoteFunction", "QuickChat")
	local quickChatMessage = ensure("RemoteEvent", "QuickChatMessage")
	local lastChat = {}
	local started = false

	local function sendToTextChat(player, message)
		-- TextChatService is optional for older Studio places. The replicated
		-- quick-chat event still provides the old-style UI log in that case.
		task.spawn(function()
			local ok, textChat = pcall(function()
				return game:GetService("TextChatService")
			end)
			if not ok or not textChat or not textChat.TextChannels then
				return
			end
			local channel = textChat.TextChannels:FindFirstChild("RBXGeneral")
			if channel then
				pcall(function()
					channel:SendAsync(player, message)
				end)
			end
		end)
	end

	local function start()
		if started then
			return
		end
		quickChat.OnServerInvoke = function(player, index)
			local messages = Config.QuickChat.Messages
			if type(index) ~= "number" or index ~= math.floor(index)
				or index < 1 or index > #messages then
				return { Ok = false, Message = "Unknown quick-chat preset." }
			end
			local now = os.clock()
			local previous = lastChat[player]
			if previous and now - previous < Config.QuickChat.Cooldown then
				return { Ok = false, Message = "Please wait before sending another message." }
			end
			lastChat[player] = now
			local message = messages[index]
			if quickChatMessage.FireAllClients then
				quickChatMessage:FireAllClients(player.Name, message)
			else
				for _, target in ipairs(Players:GetPlayers()) do
					quickChatMessage:FireClient(target, player.Name, message)
				end
			end
			sendToTextChat(player, message)
			return { Ok = true, Message = message }
		end
		Players.PlayerRemoving:Connect(function(player)
			lastChat[player] = nil
		end)
		started = true
	end

	return { start = start }
end
