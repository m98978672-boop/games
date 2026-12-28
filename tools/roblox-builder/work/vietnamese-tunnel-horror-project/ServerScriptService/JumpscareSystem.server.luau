-- ServerScriptService/JumpscareSystem (Script)
-- Скримеры среды: галлюцинация-силуэт в Комнате пыток (ScreamerPoint), подводный силуэт при кислороде <30%,
-- редкие далёкие шёпоты под землёй. Захват Монстра и ловушечные скримеры шлют EnemyAI/TrapSystem напрямую.
-- Клиентскую часть (призрак, вспышки, тряска) выполняет StarterPlayerScripts/JumpscareClient.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local GameConfig = require(ReplicatedStorage:WaitForChild("GameConfig"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local PlaySoundRemote = Remotes:WaitForChild("PlaySound")
local CameraShakeRemote = Remotes:WaitForChild("CameraShake")
local JumpscareRemote = Remotes:WaitForChild("Jumpscare")

local rng = Random.new(13)
local processed = setmetatable({}, {__mode = "k"})
local screamerCd = {}

local function playerOfHit(hit)
	if hit.Name ~= "HumanoidRootPart" then return nil end
	local character = hit:FindFirstAncestorOfClass("Model")
	if not character then return nil end
	local player = Players:GetPlayerFromCharacter(character)
	if not player or not player:GetAttribute("Deployed") then return nil end
	return player
end

local function tryScreamer(part)
	if processed[part] then return end
	processed[part] = true
	part.CanTouch = true
	part.Touched:Connect(function(hit)
		local player = playerOfHit(hit)
		if not player then return end
		if os.clock() < (screamerCd[player] or 0) then return end
		screamerCd[player] = os.clock() + 25
		JumpscareRemote:FireClient(player, "Hallucination", part.CFrame)
		PlaySoundRemote:FireClient(player, "Whisper", part.Position)
		CameraShakeRemote:FireClient(player, 0.3, 0.6)
	end)
end

local runtime = workspace:WaitForChild("Map_Runtime", 30)
if runtime then
	for _, d in ipairs(runtime:GetDescendants()) do
		if d:IsA("BasePart") and d.Name == "ScreamerPoint" then tryScreamer(d) end
	end
	runtime.DescendantAdded:Connect(function(d)
		if d:IsA("BasePart") and d.Name == "ScreamerPoint" then tryScreamer(d) end
	end)
end

-- подводный силуэт: кислород ниже 30%
local underwaterWarnedAt = {}
task.spawn(function()
	while true do
		task.wait(1)
		for _, p in ipairs(Players:GetPlayers()) do
			if p:GetAttribute("Deployed") then
				local o2 = p:GetAttribute("Oxygen")
				if o2 ~= nil and o2 < 30 and o2 > 0 and os.clock() >= (underwaterWarnedAt[p] or 0) then
					underwaterWarnedAt[p] = os.clock() + 12
					JumpscareRemote:FireClient(p, "Underwater")
					local root = p.Character and p.Character:FindFirstChild("HumanoidRootPart")
					if root then
						PlaySoundRemote:FireClient(p, "Heartbeat", root.Position)
					end
				end
			end
		end
	end
end)

-- редкие далёкие шёпоты под землёй: силуэт мелькает впереди по туннелю
task.spawn(function()
	while true do
		task.wait(rng:NextInteger(80, 160))
		local candidates = {}
		for _, p in ipairs(Players:GetPlayers()) do
			if p:GetAttribute("Deployed") then
				local root = p.Character and p.Character:FindFirstChild("HumanoidRootPart")
				if root and root.Position.Y < GameConfig.TunnelDepth then
					table.insert(candidates, p)
				end
			end
		end
		if #candidates > 0 then
			local p = candidates[rng:NextInteger(1, #candidates)]
			local root = p.Character:FindFirstChild("HumanoidRootPart")
			local pos = root.Position + root.LookVector * 14 + Vector3.new(0, 1, 0)
			JumpscareRemote:FireClient(p, "Hallucination", CFrame.new(pos, root.Position))
			PlaySoundRemote:FireClient(p, "Whisper", pos)
			CameraShakeRemote:FireClient(p, 0.2, 0.5)
		end
	end
end)

-- фонарь долго выключен под землёй: тьма начинает подсовывать силуэты
local flashOffSince = {}
task.spawn(function()
	while true do
		task.wait(2)
		for _, p in ipairs(Players:GetPlayers()) do
			if not p:GetAttribute("Deployed") then
				flashOffSince[p] = nil
				continue
			end
			local root = p.Character and p.Character:FindFirstChild("HumanoidRootPart")
			local underground = root and root.Position.Y < GameConfig.TunnelDepth
			if underground and p:GetAttribute("FlashOn") ~= true then
				if not flashOffSince[p] then flashOffSince[p] = os.clock() end
				if os.clock() - flashOffSince[p] > 150 and os.clock() >= (screamerCd[p] or 0) then
					flashOffSince[p] = os.clock()
					screamerCd[p] = os.clock() + 90
					local pos = root.Position + root.LookVector * 12 + Vector3.new(0, 1, 0)
					JumpscareRemote:FireClient(p, "Hallucination", CFrame.new(pos, root.Position))
					PlaySoundRemote:FireClient(p, "Whisper", pos)
					CameraShakeRemote:FireClient(p, 0.4, 0.7)
				end
			else
				flashOffSince[p] = nil
			end
		end
	end
end)

print("[JumpscareSystem] Готов: ScreamerPoint/подводные силуэты/шёпоты активны")
