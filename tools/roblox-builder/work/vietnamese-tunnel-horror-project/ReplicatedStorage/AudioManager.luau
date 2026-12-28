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
local lastStepAt = {} -- троттлинг шагов: один сэмпл не должен накладываться сам на себя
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

-- position == nil -> звук в голове игрока (2D); options = {volume=множитель, speed=множитель, pan=-1..1}
local STEP_NAMES = {StepMud = true, StepWood = true, Crawl = true, MonsterStep = true}
function AudioManager.Play(name, position, options)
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
	if options then
		if options.volume then sound.Volume *= options.volume end
		if options.speed then sound.PlaybackSpeed *= options.speed end
		if options.pan then sound.Pan = math.clamp(options.pan, -1, 1) end
	elseif STEP_NAMES[name] then
		-- одинаковый сэмпл шагов подряд звучит как «повтор»; каждый шаг чуть разный
		sound.PlaybackSpeed *= 0.92 + math.random() * 0.16
		sound.Volume *= 0.85 + math.random() * 0.3
	end
	if STEP_NAMES[name] then
		local nowStep = os.clock()
		if nowStep - (lastStepAt[name] or 0) < 0.06 then
			if holder then holder:Destroy() else sound:Destroy() end
			return nil
		end
		lastStepAt[name] = nowStep
		sound.TimePosition = math.random() * 0.06 -- старт не с нуля: клип не звучит одинаково
	end
	sound:Play()
	if not sound.Looped then
		-- не держим холдер 8 секунд: короткий шаг живёт по своей длине, без «эха» наложений
		local life = STEP_NAMES[name] and math.clamp((sound.TimeLength or 0.35) + 0.35, 0.5, 3) or 8
		task.delay(life, function()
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

	local stepState = {} -- [player] = {pos, acc, stride, side, lastAt, char}
	local function muteRunning(character)
		if not character then return end
		for _, d in ipairs(character:GetDescendants()) do
			if d:IsA("Sound") and d.Name == "Running" then
				if d.Volume ~= 0 then d.Volume = 0 end
				if d.SoundId ~= "" then d.SoundId = "" end
				if d.Playing then d.Playing = false end
				if not d:GetAttribute("MuteHooked") then
					-- движок может вернуть SoundId/Volume на следующем шаге — перехватываем сразу
					d:SetAttribute("MuteHooked", true)
					local function remute()
						if d.Volume ~= 0 then d.Volume = 0 end
						if d.SoundId ~= "" then d.SoundId = "" end
					end
					d:GetPropertyChangedSignal("Volume"):Connect(remute)
					d:GetPropertyChangedSignal("SoundId"):Connect(remute)
				end
			end
		end
	end
	local nextAmbient, envTimer = 0, 0
	RunService.Heartbeat:Connect(function(dt)
		local camera = workspace.CurrentCamera
		local camPos = camera.CFrame.Position
		local underground = camPos.Y < GameConfig.TunnelDepth

		envTimer += dt
		if envTimer > 0.2 then
			envTimer = 0
			for _, other in ipairs(Players:GetPlayers()) do muteRunning(other.Character) end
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

		-- шаги всех игроков: по ФАКТИЧЕСКОМУ перемещению корня. Раньше считали velocity*dt:
		-- у стены/в упоре скорость оставалась >0, и шаги «повторялись», хотя персонаж стоял.
		for _, other in ipairs(Players:GetPlayers()) do
			local character = other.Character
			local humanoid = character and character:FindFirstChildOfClass("Humanoid")
			local root = character and character:FindFirstChild("HumanoidRootPart")
			if humanoid and root and humanoid.Health > 0 then
				local crawling = character:GetAttribute("Crawling") == true
				local swimming = humanoid:GetState() == Enum.HumanoidStateType.Swimming
				local grounded = swimming or humanoid.FloorMaterial ~= Enum.Material.Air
				local state = stepState[other]
				if not state or state.char ~= character then
					state = {pos = root.Position, acc = 0, stride = 4.2, side = 1, lastAt = 0, char = character}
					stepState[other] = state
				end
				local delta = root.Position - state.pos
				local moved = Vector3.new(delta.X, 0, delta.Z).Magnitude
				state.pos = root.Position
				local velSpeed = Vector3.new(root.AssemblyLinearVelocity.X, 0, root.AssemblyLinearVelocity.Z).Magnitude
				if moved > 12 or not grounded then
					state.acc = 0 -- телепорт/падение: не шагаем
				elseif moved > 0.02 then -- фактическое движение; velocity чужого персонажа может не реплицироваться
					state.acc += moved
					local now = os.clock()
					if state.acc >= state.stride and now - state.lastAt > 0.17 then
						state.acc = 0
						state.lastAt = now
						state.side = -state.side -- чередуем левую/правую ногу
						local baseStride = crawling and 2.6 or (swimming and 5 or (velSpeed > 16 and 5.4 or 4.2))
						state.stride = baseStride * (0.85 + math.random() * 0.35)
						local name = "StepMud"
						if swimming then
							name = "Swim"
						elseif crawling then
							name = "Crawl"
						elseif humanoid.FloorMaterial == Enum.Material.WoodPlanks then
							name = "StepWood"
						end
						local pos = root.Position + root.CFrame.RightVector * (state.side * 0.55) - Vector3.new(0, 1, 0)
						AudioManager.Play(name, pos, {volume = 0.8 + math.random() * 0.4, speed = 0.9 + math.random() * 0.2})
					end
				end
			end
		end
	end)

	-- встроенные "пластиковые" шаги Roblox отключаем
	local function quiet(character)
		muteRunning(character)
		if character:GetAttribute("RunningMutedHook") then return end
		character:SetAttribute("RunningMutedHook", true)
		character.DescendantAdded:Connect(function(d)
			if d:IsA("Sound") and d.Name == "Running" then muteRunning(character) end
		end)
	end
	local function hook(other)
		other.CharacterAdded:Connect(quiet)
		if other.Character then task.spawn(quiet, other.Character) end
	end
	Players.PlayerAdded:Connect(hook)
	for _, other in ipairs(Players:GetPlayers()) do hook(other) end
	Players.PlayerRemoving:Connect(function(other) stepState[other] = nil end)
end

return AudioManager
