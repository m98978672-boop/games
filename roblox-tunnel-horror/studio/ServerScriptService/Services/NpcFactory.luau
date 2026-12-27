--!strict
--[[
	NpcFactory — этап 4: изготовление NPC, навигация и общие помощники для EnemyService
	и MonsterService. Один файл, чтобы риг, патрулирование и слух не разъезжались.

	Куда положить: ServerScriptService/GameServer/Services/NpcFactory  (ModuleScript)

	Как задать «настоящую» модель (по желанию, но так красивее):
		ReplicatedStorage/Assets/Enemies/Vietcong  — Model с Humanoid и HumanoidRootPart
		ReplicatedStorage/Assets/Enemies/Monster   — Model с Humanoid и HumanoidRootPart
		(любой риг из Toolbox: R6 или R15; скрипты сами находят Humanoid/RootPart)
	Если модели нет — фабрика собирает блочный R6-риг прямо в коде, поэтому этап 4
	работает сразу после вставки скриптов, без единого ассета.

	Анимации (необязательно, как в этапах 2–3): ReplicatedStorage/Animations
		Enemy_Walk, Enemy_Idle, Enemy_Fire, Monster_Walk, Monster_Attack
	Пустой AnimationId = предупреждение в Output и NPC просто ходит без анимации.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local PathfindingService = game:GetService("PathfindingService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local NpcFactory = {}

export type Bot = {
	model: Model,
	humanoid: Humanoid,
	root: BasePart,
	waypoints: { Vector3 },
	wpIndex: number,
	nextRepathAt: number,
}

export type BuildOptions = {
	name: string,
	scale: number?,
	health: number?,
	walkSpeed: number?,
	shirt: Color3?,
	pants: Color3?,
	skin: Color3?,
	eyes: boolean?,
	rifle: boolean?,
}

local agentParams = {
	AgentRadius = 2,
	AgentHeight = 5,
	AgentCanJump = true,
	AgentMaxSlope = 45,
	WaypointSpacing = 6,
	Costs = {},
}

local tracks: { [Model]: { [string]: AnimationTrack } } = {}
local warnedAnimations: { [string]: boolean } = {}

-- ---------------------------------------------------------------- звук из точки мира
local function findSound(name: string): Sound?
	for _, groupName in ipairs(Config.NAMES.soundGroups) do
		local group = SoundService:FindFirstChild(groupName)
		if group ~= nil then
			local sound = group:FindFirstChild(name)
			if sound ~= nil and sound:IsA("Sound") then
				return sound
			end
		end
	end
	return nil
end

function NpcFactory.playSoundAt(name: string, position: Vector3, volume: number, range: number): ()
	local template = findSound(name)
	if template == nil then
		return
	end
	local holder = Instance.new("Part")
	holder.Name = "NpcSfx"
	holder.Anchored = true
	holder.CanCollide = false
	holder.CanTouch = false
	holder.CanQuery = false
	holder.CastShadow = false
	holder.Transparency = 1
	holder.Size = Vector3.new(0.2, 0.2, 0.2)
	holder.CFrame = CFrame.new(position)

	local sound = template:Clone()
	sound.Name = name
	sound.Looped = false
	sound.Volume = volume
	sound.RollOffMinDistance = 8
	sound.RollOffMaxDistance = range
	sound.RollOffMode = Enum.RollOffMode.InverseTapered
	sound.Parent = holder
	holder.Parent = Workspace
	sound:Play()

	sound.Ended:Once(function()
		holder:Destroy()
	end)
	task.delay(12, function()
		if holder.Parent ~= nil then
			holder:Destroy()
		end
	end)
end

-- ---------------------------------------------------------------- сборка R6-рига
local function makePart(
	parent: Instance,
	name: string,
	size: Vector3,
	color: Color3,
	material: Enum.Material,
	transparency: number?
): Part
	local part = Instance.new("Part")
	part.Name = name
	part.Size = size
	part.Color = color
	part.Material = material
	part.Transparency = transparency or 0
	part.Anchored = false
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.CanCollide = true
	part.Parent = parent
	return part
end

local function motor(parent: BasePart, name: string, part0: BasePart, part1: BasePart, c0: CFrame, c1: CFrame): ()
	local joint = Instance.new("Motor6D")
	joint.Name = name
	joint.Part0 = part0
	joint.Part1 = part1
	joint.C0 = c0
	joint.C1 = c1
	joint.Parent = parent
end

local function buildPlaceholder(options: BuildOptions): Model
	local scale = options.scale or 1
	local model = Instance.new("Model")
	model.Name = options.name

	local skin = options.skin or Color3.fromRGB(196, 168, 128)
	local shirt = options.shirt or Color3.fromRGB(58, 72, 44)
	local pants = options.pants or Color3.fromRGB(44, 44, 38)

	-- Классический R6-риг: Humanoid понимает его без анимаций и без Toolbox-модели.
	-- Все размеры и смещения сразу умножаются на scale, чтобы Motor6D остались валидными.
	local root = makePart(
		model,
		"HumanoidRootPart",
		Vector3.new(2, 2, 1) * scale,
		Color3.new(),
		Enum.Material.SmoothPlastic,
		1
	)
	root.CanCollide = true
	root.CFrame = CFrame.new(0, 4 * scale, 0)

	local torso = makePart(model, "Torso", Vector3.new(2, 2, 1) * scale, shirt, Enum.Material.Fabric)
	local head = makePart(model, "Head", Vector3.new(2, 1, 1) * scale, skin, Enum.Material.SmoothPlastic)
	local leftArm = makePart(model, "Left Arm", Vector3.new(1, 2, 1) * scale, shirt, Enum.Material.Fabric)
	local rightArm = makePart(model, "Right Arm", Vector3.new(1, 2, 1) * scale, shirt, Enum.Material.Fabric)
	local leftLeg = makePart(model, "Left Leg", Vector3.new(1, 2, 1) * scale, pants, Enum.Material.Fabric)
	local rightLeg = makePart(model, "Right Leg", Vector3.new(1, 2, 1) * scale, pants, Enum.Material.Fabric)

	head.CanCollide = false
	leftArm.CanCollide = false
	rightArm.CanCollide = false

	torso.CFrame = root.CFrame
	head.CFrame = torso.CFrame * CFrame.new(0, 1.5 * scale, 0)
	leftArm.CFrame = torso.CFrame * CFrame.new(-1.5 * scale, 0, 0)
	rightArm.CFrame = torso.CFrame * CFrame.new(1.5 * scale, 0, 0)
	leftLeg.CFrame = torso.CFrame * CFrame.new(-0.5 * scale, -2 * scale, 0)
	rightLeg.CFrame = torso.CFrame * CFrame.new(0.5 * scale, -2 * scale, 0)

	motor(root, "RootJoint", root, torso, CFrame.new(0, 0, 0), CFrame.new(0, 0, 0))
	motor(torso, "Neck", torso, head, CFrame.new(0, 1 * scale, 0), CFrame.new(0, -0.5 * scale, 0))
	motor(
		torso,
		"Left Shoulder",
		torso,
		leftArm,
		CFrame.new(-1 * scale, 0.5 * scale, 0),
		CFrame.new(0.5 * scale, 0.5 * scale, 0)
	)
	motor(
		torso,
		"Right Shoulder",
		torso,
		rightArm,
		CFrame.new(1 * scale, 0.5 * scale, 0),
		CFrame.new(-0.5 * scale, 0.5 * scale, 0)
	)
	motor(torso, "Left Hip", torso, leftLeg, CFrame.new(-0.5 * scale, -1 * scale, 0), CFrame.new(0, 1 * scale, 0))
	motor(torso, "Right Hip", torso, rightLeg, CFrame.new(0.5 * scale, -1 * scale, 0), CFrame.new(0, 1 * scale, 0))

	local humanoid = Instance.new("Humanoid")
	humanoid.MaxHealth = options.health or 100
	humanoid.Health = humanoid.MaxHealth
	humanoid.WalkSpeed = options.walkSpeed or 12
	humanoid.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	humanoid.BreakJointsOnDeath = true
	humanoid.Parent = model

	model.PrimaryPart = root

	if options.rifle then
		local rifle = makePart(model, "Rifle", Vector3.new(0.3, 0.3, 2.6) * scale, Color3.fromRGB(38, 30, 24), Enum.Material.Wood)
		rifle.CanCollide = false
		rifle.CFrame = rightArm.CFrame * CFrame.new(0, -0.9 * scale, -0.9 * scale) * CFrame.Angles(math.rad(90), 0, 0)
		local weld = Instance.new("WeldConstraint")
		weld.Part0 = rightArm
		weld.Part1 = rifle
		weld.Parent = rifle
	end

	if options.eyes then
		for _, side in ipairs({ -1, 1 }) do
			local eye = makePart(model, "Eye", Vector3.new(0.28, 0.28, 0.12) * scale, Color3.fromRGB(255, 60, 40), Enum.Material.Neon)
			eye.CanCollide = false
			eye.CFrame = head.CFrame * CFrame.new(side * 0.3 * scale, 0.1 * scale, -0.55 * scale)
			local glow = Instance.new("PointLight")
			glow.Color = Color3.fromRGB(255, 70, 45)
			glow.Range = 6 * scale
			glow.Brightness = 1.2
			glow.Parent = eye
			local weld = Instance.new("WeldConstraint")
			weld.Part0 = head
			weld.Part1 = eye
			weld.Parent = eye
		end
	end

	return model
end

-- ---------------------------------------------------------------- публичная сборка
function NpcFactory.build(kind: string, position: Vector3, options: BuildOptions): Model
	local model: Model? = nil

	local assets = ReplicatedStorage:FindFirstChild("Assets")
	local enemies = if assets ~= nil then assets:FindFirstChild("Enemies") else nil
	local template = if enemies ~= nil then enemies:FindFirstChild(kind) else nil
	if template ~= nil and template:IsA("Model") and template:FindFirstChildOfClass("Humanoid") ~= nil then
		model = template:Clone()
	else
		model = buildPlaceholder(options)
	end

	local humanoid = (model :: Model):FindFirstChildOfClass("Humanoid")
	if humanoid == nil then
		warn("[NpcFactory] у модели «" .. kind .. "» нет Humanoid — NPC не побежит")
		return model :: Model
	end

	local botModel = model :: Model
	botModel.Name = options.name
	humanoid.MaxHealth = options.health or 100
	humanoid.Health = humanoid.MaxHealth
	humanoid.WalkSpeed = options.walkSpeed or 12
	humanoid.UseJumpPower = true
	humanoid.JumpPower = 40
	humanoid.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	humanoid.AutoRotate = true

	-- рост рига: ноги уходят вниз примерно на 3 * scale, поэтому поднимаем на 4 * scale
	local lift = 4 * (options.scale or 1)
	botModel:PivotTo(CFrame.new(position + Vector3.new(0, lift, 0)))

	local folder = Workspace:FindFirstChild(Config.STAGE4.enemiesFolder)
	if folder == nil then
		local created = Instance.new("Folder")
		created.Name = Config.STAGE4.enemiesFolder
		created.Parent = Workspace
		folder = created
	end
	botModel.Parent = folder
	return botModel
end

-- ---------------------------------------------------------------- бот: запись и навигация
function NpcFactory.makeBot(model: Model): Bot?
	local humanoid = model:FindFirstChildOfClass("Humanoid")
	local root = model:FindFirstChild("HumanoidRootPart")
	if humanoid == nil or root == nil or not root:IsA("BasePart") then
		return nil
	end
	return {
		model = model,
		humanoid = humanoid,
		root = root,
		waypoints = {},
		wpIndex = 1,
		nextRepathAt = 0,
	}
end

-- Строит путь PathfindingService и двигает Humanoid по точкам. Возвращает «дошёл?».
function NpcFactory.moveTo(bot: Bot, target: Vector3, now: number, repathInterval: number, arriveDistance: number): boolean
	if (bot.root.Position - target).Magnitude <= arriveDistance then
		return true
	end

	if now >= bot.nextRepathAt or #bot.waypoints == 0 then
		bot.nextRepathAt = now + repathInterval
		local path = PathfindingService:CreatePath(agentParams)
		local ok = pcall(function()
			path:ComputeAsync(bot.root.Position, target)
		end)
		table.clear(bot.waypoints)
		bot.wpIndex = 1
		if ok and path.Status == Enum.PathStatus.Success then
			for _, waypoint in ipairs(path:GetWaypoints()) do
				table.insert(bot.waypoints, waypoint.Position)
			end
		else
			table.insert(bot.waypoints, target) -- fallback: идём напрямую
		end
	end

	local point = bot.waypoints[bot.wpIndex]
	while point ~= nil and (bot.root.Position - point).Magnitude <= arriveDistance do
		bot.wpIndex += 1
		point = bot.waypoints[bot.wpIndex]
	end
	if point == nil then
		return true
	end
	bot.humanoid:MoveTo(point)
	return false
end

function NpcFactory.stop(bot: Bot): ()
	bot.humanoid:MoveTo(bot.root.Position)
	table.clear(bot.waypoints)
	bot.wpIndex = 1
end

-- Разворот корпуса в сторону цели (для стрельбы на месте).
function NpcFactory.face(bot: Bot, position: Vector3): ()
	local flat = Vector3.new(position.X, bot.root.Position.Y, position.Z)
	if (flat - bot.root.Position).Magnitude < 0.5 then
		return
	end
	bot.root.CFrame = CFrame.lookAt(bot.root.Position, flat)
end

-- ---------------------------------------------------------------- восприятие
function NpcFactory.raycast(from: Vector3, to: Vector3, ignore: { Instance }): RaycastResult?
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = ignore
	params.IgnoreWater = true
	local direction = to - from
	if direction.Magnitude < 0.1 then
		return nil
	end
	return Workspace:Raycast(from, direction, params)
end

-- Виден ли персонаж: луч не должен встретить ничего, кроме самого персонажа.
function NpcFactory.canSee(from: Vector3, target: BasePart, ignore: { Instance }): boolean
	local result = NpcFactory.raycast(from, target.Position, ignore)
	if result == nil then
		return true
	end
	return result.Instance ~= nil and result.Instance:IsDescendantOf(target.Parent :: Instance)
end

-- ---------------------------------------------------------------- анимация
function NpcFactory.playAnimation(model: Model, animationName: string, loop: boolean): AnimationTrack?
	local humanoid = model:FindFirstChildOfClass("Humanoid")
	if humanoid == nil then
		return nil
	end
	local animations = ReplicatedStorage:FindFirstChild("Animations")
	local animation = if animations ~= nil then animations:FindFirstChild(animationName) else nil
	if animation == nil or not animation:IsA("Animation") then
		return nil
	end
	if animation.AnimationId == "" then
		if not warnedAnimations[animationName] then
			warnedAnimations[animationName] = true
			warn("[NpcFactory] у Animation «" .. animationName .. "» пустой AnimationId — пропущено")
		end
		return nil
	end

	local perModel = tracks[model]
	if perModel == nil then
		perModel = {}
		tracks[model] = perModel
	end
	local track = perModel[animationName]
	if track == nil then
		track = humanoid:LoadAnimation(animation)
		track.Looped = loop
		perModel[animationName] = track
	end
	if not track.IsPlaying then
		track:Play(0.2)
	end
	return track
end

function NpcFactory.stopAnimations(model: Model): ()
	local perModel = tracks[model]
	if perModel == nil then
		return
	end
	for _, track in pairs(perModel) do
		track:Stop(0.2)
	end
	tracks[model] = nil
end

return NpcFactory
