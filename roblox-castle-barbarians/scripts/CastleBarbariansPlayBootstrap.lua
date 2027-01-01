-- Castle & Barbarians: regenerate and check the world on server Play.
-- The place also contains a static copy, so it is useful in Studio edit mode.
local Workspace = game:GetService("Workspace")
local ServerStorage = game:GetService("ServerStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local RunService = game:GetService("RunService")

local generator = require(ServerScriptService:WaitForChild("CastleBarbariansGenerator"))
local diagnostics = require(ServerScriptService:WaitForChild("CastleBarbariansDiagnostics"))

generator()
local missing = diagnostics()
if #missing == 0 then
	print("[CastleBarbarians] Play bootstrap complete; run Playtest to check physics and grips.")
else
	warn(string.format("[CastleBarbarians] Play bootstrap finished with %d diagnostic failure(s).", #missing))
end

-- Start the server-authoritative class system after the existing map/assets
-- have been generated. Keep the original prototype playable if this optional
-- module is not installed yet.
local castleGameFolder = ServerScriptService:FindFirstChild("CastleGame")
local castleGameModule = castleGameFolder and castleGameFolder:FindFirstChild("CastleGameServer")
if castleGameModule then
	local gameOk, gameError = pcall(function()
		local castleGame = require(castleGameModule)

		-- All CastleGame gameplay modules are factories. Invoke them with their
		-- server-only core instead of trying to call .start on the function.
		local audio
		local audioModule = castleGameFolder:FindFirstChild("CastleGameAudio")
		if audioModule then
			local audioOk, audioError = pcall(function()
				audio = require(audioModule)(castleGame)
				audio.start()
				castleGame.setSoundPlayer(audio.play)
			end)
			if not audioOk then
				audio = nil
				warn("[CastleGameAudio] Could not start audio: " .. tostring(audioError))
			end
		else
			warn("[CastleGameAudio] Module is not installed; sound events are disabled.")
		end

		castleGame.start()

		local combat
		local combatModule = castleGameFolder:FindFirstChild("CastleGameCombat")
		if combatModule then
			local combatOk, combatError = pcall(function()
				combat = require(combatModule)(castleGame)
				combat.start()
			end)
			if not combatOk then
				combat = nil
				warn("[CastleGameCombat] Could not start combat: " .. tostring(combatError))
			end
		else
			warn("[CastleGameCombat] Module is not installed; melee and gate repair are disabled.")
		end

		local botsModule = castleGameFolder:FindFirstChild("CastleGameBots")
		if botsModule and combat then
			local botsOk, botsError = pcall(function()
				local bots = require(botsModule)(castleGame, combat)
				bots.start()
			end)
			if not botsOk then
				warn("[CastleGameBots] Could not start bots: " .. tostring(botsError))
			end
		elseif botsModule then
			warn("[CastleGameBots] Combat is unavailable; bots are disabled.")
		end

		local chatModule = castleGameFolder:FindFirstChild("CastleGameChat")
		if chatModule then
			local chatOk, chatError = pcall(function()
				local chat = require(chatModule)(castleGame)
				chat.start()
				castleGame.sendQuickChat = chat.send
			end)
			if not chatOk then
				warn("[CastleGameChat] Could not start quick chat: " .. tostring(chatError))
			end
		end
	end)
	if not gameOk then
		warn("[CastleGame] Could not start class system: " .. tostring(gameError))
	end
else
	warn("[CastleGame] CastleGameServer is not installed; class system is disabled.")
end

-- Simple classic-R6 facial animation. The face parts are created by the
-- generator and welded to each Head. This is blinking/mouth motion, not a
-- dynamic-head facial rig (which would require an external head asset).
local activeFaces = {}
local faceSerial = 0

local function registerFace(folder)
	if activeFaces[folder] or not folder.Parent then
		return
	end
	if not folder:GetAttribute("CastleBarbariansFace") then
		return
	end
	local head = folder.Parent
	local left = folder:FindFirstChild("FaceEyeLeft")
	local right = folder:FindFirstChild("FaceEyeRight")
	local mouth = folder:FindFirstChild("FaceMouth")
	if not head:IsA("BasePart") or not left or not right or not mouth then
		return
	end
	faceSerial += 1
	activeFaces[folder] = {
		left = left,
		right = right,
		mouth = mouth,
		mouthSize = mouth.Size,
		phase = faceSerial * 0.37,
	}
end

local function queueFace(folder)
	task.defer(function()
		if folder.Parent then
			registerFace(folder)
		end
	end)
end

local function scanForFaces(root)
	for _, descendant in ipairs(root:GetDescendants()) do
		if descendant.Name == "CastleFace" and descendant:GetAttribute("CastleBarbariansFace") then
			queueFace(descendant)
		end
	end
end

scanForFaces(Workspace)
Workspace.DescendantAdded:Connect(function(descendant)
	if descendant.Name == "CastleFace" and descendant:GetAttribute("CastleBarbariansFace") then
		queueFace(descendant)
	end
end)
Workspace.DescendantRemoving:Connect(function(descendant)
	activeFaces[descendant] = nil
end)

local lastUpdate = 0
RunService.Heartbeat:Connect(function()
	local now = os.clock()
	if now - lastUpdate < 0.08 then
		return
	end
	lastUpdate = now
	for folder, state in pairs(activeFaces) do
		if not folder.Parent then
			activeFaces[folder] = nil
		else
			-- A short blink every few seconds, with a different phase per face.
			local phase = (now + state.phase) % 4.5
			local blinking = phase < 0.12
			if state.blinking ~= blinking then
				state.left.Transparency = blinking and 1 or 0
				state.right.Transparency = blinking and 1 or 0
				state.blinking = blinking
			end
			-- A subtle mouth motion keeps the simple R6 face alive.
			local mouthScale = 1 + 0.08 * math.sin(now * 2 + state.phase)
			local newSize = Vector3.new(
				state.mouthSize.X * mouthScale,
				state.mouthSize.Y,
				state.mouthSize.Z
			)
			if (newSize - state.mouth.Size).Magnitude > 0.001 then
				state.mouth.Size = newSize
			end
		end
	end
end)
