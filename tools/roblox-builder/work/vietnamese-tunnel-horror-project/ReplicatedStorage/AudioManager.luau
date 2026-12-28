-- ReplicatedStorage/AudioManager (ModuleScript, клиентский)
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local SoundService = game:GetService("SoundService")
local ContentProvider = game:GetService("ContentProvider")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("AudioConfig"))
local GameConfig = require(ReplicatedStorage:WaitForChild("GameConfig"))

local AudioManager = {}
local templates = {}
local worldGroup, reverb, muffle
local started = false

local function build()
	if worldGroup then return end
	worldGroup = Instance.new("SoundGroup")
	worldGroup.Name = "World"
	worldGroup.Parent = SoundService

	reverb = Instance.new("ReverbSoundEffect")
	reverb.DecayTime = 2.2
	reverb.Density = 0.8
	reverb.WetLevel = -8
	reverb.DryLevel = 0
	reverb.Enabled = false
	reverb.Parent = worldGroup

	muffle = Instance.new("EqualizerSoundEffect")
	muffle.HighGain = -40
	muffle.MidGain = -18
	muffle.LowGain = 4
	muffle.Enabled = false
	muffle.Parent = worldGroup

	for name, info in pairs(Config) do
		local sound = Instance.new("Sound")
		sound.Name = name
		sound.SoundId = info.Id
		sound.Volume = info.Volume
		sound.PlaybackSpeed = info.Speed
		sound.Looped = info.Looped
		sound.RollOffMaxDistance = info.MaxDistance
		sound.RollOffMinDistance = 8
		sound.SoundGroup = worldGroup
		sound.Parent = worldGroup
		templates[name] = sound
		if info.Id == "" then
			warn("[AudioMissing]: пустой SoundId", name)
		else
			task.spawn(function()
				pcall(ContentProvider.PreloadAsync, ContentProvider, {sound})
			end)
			task.delay(5, function()
				if not sound.IsLoaded then
					warn("[AudioMissing]: не загрузился за 5 сек", name)
				end
			end)
		end
	end
end

-- position == nil -> звук в голове игрока (2D)
function AudioManager.Play(name, position)
	build()
	local template = templates[name]
	if not template then
		warn("[AudioMissing]: нет записи в AudioConfig", name)
		return nil
	end
	local sound = template:Clone()
	local holder
	if position then
		holder = Instance.new("Attachment")
		holder.Parent = workspace.Terrain
		holder.WorldPosition = position
		sound.Parent = holder
	else
		sound.Parent = worldGroup
	end
	sound:Play()
	if not sound.Looped then
		task.delay(8, function()
			if holder then holder:Destroy() else sound:Destroy() end
		end)
	elseif position then
		-- позиционный луп (гул монстра и т.п.) не должен висеть вечно
		task.delay(15, function()
			if holder then holder:Destroy() else sound:Destroy() end
		end)
	end
	return sound
end

local function isWater(position)
	local corner = Vector3.new(math.floor(position.X / 4), math.floor(position.Y / 4), math.floor(position.Z / 4)) * 4
	local region = Region3.new(corner, corner + Vector3.one * 4) -- ровно тот воксель, где камера
	local materials = workspace.Terrain:ReadVoxels(region, 4)
	return materials[1][1][1] == Enum.Material.Water
end

function AudioManager.Start()
	build()
	if started then return end
	started = true
	local player = Players.LocalPlayer
	local remotes = ReplicatedStorage:WaitForChild("Remotes")

	remotes:WaitForChild("PlaySound").OnClientEvent:Connect(function(name, position)
		AudioManager.Play(name, position)
	end)

	local loops = {}
	local function loop(name, active)
		if active and not loops[name] then
			loops[name] = AudioManager.Play(name)
		elseif not active and loops[name] then
			loops[name]:Destroy()
			loops[name] = nil
		end
	end

	local stepDistance = {}
	local nextAmbient, envTimer = 0, 0
	RunService.Heartbeat:Connect(function(dt)
		local camera = workspace.CurrentCamera
		local camPos = camera.CFrame.Position
		local underground = camPos.Y < GameConfig.TunnelDepth

		envTimer += dt
		if envTimer > 0.2 then
			envTimer = 0
			local underwater = underground and isWater(camPos)
			reverb.Enabled = underground and not underwater
			muffle.Enabled = underwater
			loop("Bubbles", underwater)
			local deployed = player:GetAttribute("Deployed") == true
			loop("TunnelDrone", deployed and underground)
			loop("HeliFar", deployed and not underground)
			-- сердцебиение: мало здоровья / мало кислорода / монстр рядом (FlickerUntil)
			local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
			local health = hum and hum.Health or 100
			local o2 = player:GetAttribute("Oxygen") or 100
			local flickerUntil = workspace:GetAttribute("FlickerUntil")
			local monsterNear = flickerUntil ~= nil and workspace:GetServerTimeNow() < flickerUntil
			loop("Heartbeat", deployed and (health < 35 or o2 < 30 or monsterNear))
			loop("MonsterBreath", deployed and monsterNear)
		end

		if os.clock() > nextAmbient and player:GetAttribute("Deployed") then
			if underground then
				nextAmbient = os.clock() + math.random(20, 60) / 10
				local offset = Vector3.new(math.random(-18, 18), math.random(-2, 4), math.random(-18, 18))
				AudioManager.Play("Drip", camPos + offset)
			else
				nextAmbient = os.clock() + math.random(3, 12) / 10
				AudioManager.Play("Crickets", camPos + Vector3.new(math.random(-30, 30), 0, math.random(-30, 30)))
			end
		end

		-- шаги всех игроков считаются локально по пройденному расстоянию
		for _, other in ipairs(Players:GetPlayers()) do
			local character = other.Character
			local humanoid = character and character:FindFirstChildOfClass("Humanoid")
			local root = character and character:FindFirstChild("HumanoidRootPart")
			if humanoid and root and humanoid.Health > 0 then
				local velocity = root.AssemblyLinearVelocity
				local speed = Vector3.new(velocity.X, 0, velocity.Z).Magnitude
				local crawling = character:GetAttribute("Crawling") == true
				local swimming = humanoid:GetState() == Enum.HumanoidStateType.Swimming
				if speed > 1 and (swimming or humanoid.FloorMaterial ~= Enum.Material.Air) then
					local travelled = (stepDistance[other] or 0) + speed * dt
					local stride = crawling and 2.6 or (swimming and 5 or 4.2)
					if travelled >= stride then
						travelled = 0
						local name = "StepMud"
						if swimming then
							name = "Swim"
						elseif crawling then
							name = "Crawl"
						elseif humanoid.FloorMaterial == Enum.Material.WoodPlanks then
							name = "StepWood"
						end
						AudioManager.Play(name, root.Position - Vector3.new(0, 1, 0))
					end
					stepDistance[other] = travelled
				end
			end
		end
	end)

	-- встроенные "пластиковые" шаги Roblox отключаем
	local function quiet(character)
		local root = character:WaitForChild("HumanoidRootPart", 10)
		if not root then return end
		local function mute(child)
			if child:IsA("Sound") and child.Name == "Running" then
				child.SoundId = ""
			end
		end
		for _, child in ipairs(root:GetChildren()) do mute(child) end
		root.ChildAdded:Connect(mute)
	end
	local function hook(other)
		other.CharacterAdded:Connect(quiet)
		if other.Character then task.spawn(quiet, other.Character) end
	end
	Players.PlayerAdded:Connect(hook)
	for _, other in ipairs(Players:GetPlayers()) do hook(other) end
	Players.PlayerRemoving:Connect(function(other) stepDistance[other] = nil end)
end

return AudioManager
