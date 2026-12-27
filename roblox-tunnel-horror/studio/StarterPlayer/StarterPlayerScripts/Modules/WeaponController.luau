--!strict
--[[
	WeaponController — старый пистолет на клиенте: нажатие ЛКМ по инструменту, отдача камеры,
	вспышка у ствола, трассер и звук выстрела для всех, кто его слышит.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/WeaponController  (ModuleScript)

	Клиент НЕ хранит патроны: он только просит сервер выстрелить (Remotes/FirePistol).
	Сервер отвечает пакетами CombatFx — по ним рисуются вспышка, трассер, «щелчок» и хитмаркер.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))

local Modules = script.Parent
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))
local SoundController = require(Modules:WaitForChild("SoundController"))
local CameraFx = require(Modules:WaitForChild("CameraFx"))
local PlayerHud = require(Modules:WaitForChild("PlayerHud"))
local AnimationController = require(Modules:WaitForChild("AnimationController"))

local WeaponController = {}

local S = Config.STAGE2
local TOOL_NAME = "Pistol"
local player = Players.LocalPlayer

local pistol: Tool? = nil
local muzzleLight: PointLight? = nil
local lastShotAt: number = 0

-- ---------------------------------------------------------------- звук в точке мира
local function playAt(name: string, position: Vector3, volume: number): ()
	local base = SoundService:FindFirstChild(name, true)
	if base == nil or not base:IsA("Sound") then
		return
	end
	local emitter = Instance.new("Part")
	emitter.Name = "SfxEmitter"
	emitter.Size = Vector3.new(0.2, 0.2, 0.2)
	emitter.Transparency = 1
	emitter.Anchored = true
	emitter.CanCollide = false
	emitter.CanQuery = false
	emitter.CanTouch = false
	emitter.Position = position
	emitter.Parent = Workspace

	local sound = base:Clone()
	sound.Looped = false
	sound.Volume = volume
	sound.Parent = emitter
	sound:Play()
	sound.Ended:Once(function()
		emitter:Destroy()
	end)
	task.delay(4, function()
		if emitter.Parent ~= nil then
			emitter:Destroy()
		end
	end)
end

-- ---------------------------------------------------------------- визуал выстрела
local function drawTracer(origin: Vector3, target: Vector3): ()
	local delta = target - origin
	local distance = delta.Magnitude
	if distance < 0.5 then
		return
	end
	local tracer = Instance.new("Part")
	tracer.Name = "Tracer"
	tracer.Size = Vector3.new(0.06, 0.06, distance)
	tracer.CFrame = CFrame.lookAt(origin + delta * 0.5, target)
	tracer.Anchored = true
	tracer.CanCollide = false
	tracer.CanQuery = false
	tracer.CastShadow = false
	tracer.Material = Enum.Material.Neon
	tracer.Color = Color3.fromRGB(255, 216, 150)
	tracer.Transparency = 0.35
	tracer.Parent = Workspace
	task.delay(0.06, function()
		tracer:Destroy()
	end)

	local spark = Instance.new("Part")
	spark.Name = "ImpactSpark"
	spark.Size = Vector3.new(0.2, 0.2, 0.2)
	spark.Transparency = 1
	spark.Anchored = true
	spark.CanCollide = false
	spark.CanQuery = false
	spark.Position = target
	spark.Parent = Workspace
	local light = Instance.new("PointLight")
	light.Brightness = 3
	light.Range = 8
	light.Color = Color3.fromRGB(255, 200, 130)
	light.Parent = spark
	task.delay(0.07, function()
		spark:Destroy()
	end)
end

local function ensureMuzzle(tool: Tool): ()
	local handle = tool:FindFirstChild("Handle")
	if handle == nil or not handle:IsA("BasePart") then
		return
	end
	local existing = handle:FindFirstChild("MuzzleLight")
	if existing ~= nil and existing:IsA("PointLight") then
		muzzleLight = existing
		return
	end
	local light = Instance.new("PointLight")
	light.Name = "MuzzleLight"
	light.Brightness = 0
	light.Range = 16
	light.Color = Color3.fromRGB(255, 214, 150)
	light.Shadows = false
	light.Parent = handle
	muzzleLight = light
end

local function flashMuzzle(): ()
	local tool = pistol
	if tool == nil then
		return
	end
	local handle = tool:FindFirstChild("Handle")
	if handle ~= nil then
		local emitter = handle:FindFirstChild("MuzzleFlash")
		if emitter ~= nil and emitter:IsA("ParticleEmitter") then
			emitter:Emit(10)
		end
		local smoke = handle:FindFirstChild("MuzzleSmoke")
		if smoke ~= nil and smoke:IsA("ParticleEmitter") then
			smoke:Emit(4)
		end
	end
	local light = muzzleLight
	if light == nil then
		return
	end
	light.Brightness = 6
	task.delay(0.05, function()
		if light ~= nil and light.Parent ~= nil then
			light.Brightness = 0
		end
	end)
end

-- ---------------------------------------------------------------- выстрел
local function requestShot(): ()
	local stats = LocalPlayerState.get()
	if not stats.inMatch then
		return
	end
	local now = os.clock()
	if now - lastShotAt < S.fireCooldown then
		return
	end
	lastShotAt = now

	local camera = Workspace.CurrentCamera
	local direction = if camera ~= nil then camera.CFrame.LookVector else Vector3.new(0, 0, -1)
	Net.firePistol():FireServer({ action = "fire", direction = direction })

	-- отдача: короткий толчок камеры + анимация Player_PistolFire (если AnimationId задан)
	CameraFx.shake(0.55, 0.13)
	AnimationController.playOnce("Player_PistolFire")
end

local function bindTool(tool: Tool): ()
	if tool.Name ~= TOOL_NAME then
		return
	end
	pistol = tool
	ensureMuzzle(tool)
	tool.Activated:Connect(requestShot)
	print("[WeaponController] пистолет в руках")
end

local function unbindTool(tool: Tool): ()
	if tool.Name ~= TOOL_NAME then
		return
	end
	if pistol == tool then
		pistol = nil
		muzzleLight = nil
	end
end

local function watchCharacter(character: Model): ()
	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Tool") then
			bindTool(child)
		end
	end
	character.ChildAdded:Connect(function(child: Instance)
		if child:IsA("Tool") then
			bindTool(child)
		end
	end)
	character.ChildRemoved:Connect(function(child: Instance)
		if child:IsA("Tool") then
			unbindTool(child)
		end
	end)
end

-- ---------------------------------------------------------------- события сервера
local function onCombatFx(packet: any): ()
	if typeof(packet) ~= "table" then
		return
	end
	local kind = packet.kind
	if kind == "shot" then
		local origin = packet.origin
		local hit = packet.hit
		if typeof(origin) ~= "Vector3" then
			return
		end
		playAt("Pistol_Fire", origin :: Vector3, 0.8)
		if typeof(hit) == "Vector3" then
			drawTracer(origin :: Vector3, hit :: Vector3)
		end
		if packet.userId == player.UserId then
			flashMuzzle()
		end
	elseif kind == "empty" then
		SoundController.play("Pistol_EmptyClick", 0.55)
		PlayerHud.flashAmmo()
	elseif kind == "reload" then
		SoundController.play("Pistol_EmptyClick", 0.4)
		PlayerHud.showReloading(packet.time)
	elseif kind == "reloaded" then
		PlayerHud.hideReloading()
	elseif kind == "hitmarker" then
		local damage = tonumber(packet.damage) or 0
		local killed = packet.killed == true
		PlayerHud.hitmarker(damage, killed)
	end
end

function WeaponController.init(): ()
	Net.combatFx().OnClientEvent:Connect(onCombatFx)

	player.CharacterAdded:Connect(function(character: Model)
		pistol = nil
		muzzleLight = nil
		task.defer(watchCharacter, character)
	end)
	if player.Character ~= nil then
		watchCharacter(player.Character)
	end

	UserInputService.InputBegan:Connect(function(input: InputObject, processed: boolean)
		if processed then
			return
		end
		if input.KeyCode == S.keys.reload then
			Net.firePistol():FireServer({ action = "reload" })
		end
	end)

	print("[WeaponController] готов: ЛКМ — выстрел, R — перезарядка")
end

return WeaponController
