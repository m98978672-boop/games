--!strict
-- Серверный морф R6-персонажа по роли отряда.
-- Шаблоны лежат в ServerStorage/PlayerModels и собираются процедурно, без Toolbox.
-- Humanoid и PlayerState сохраняются, поэтому FirstPersonController, SurvivalService,
-- LoadoutService и система пяти концовок продолжают работать с тем же Player.Character.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local ServerScriptService = game:GetService("ServerScriptService")
local Services: any = nil
local directServices = ServerScriptService:FindFirstChild("Services")
local gameServer = ServerScriptService:FindFirstChild("GameServer")
if directServices ~= nil and directServices:IsA("Folder") then
	Services = directServices :: Folder
elseif gameServer ~= nil and gameServer:FindFirstChild("Services") ~= nil then
	Services = gameServer:WaitForChild("Services") :: Folder
else
	Services = script.Parent.Parent:WaitForChild("Services") :: Folder
end
local PlayerState = require(Services:WaitForChild("PlayerState"))

local SoldierMorphSystem = {}

local roles: { [number]: number } = {}
local applying: { [number]: boolean } = {}
local watched: { [number]: boolean } = {}
local initialized = false

local ROLE_HEALTH = { 100, 110, 120, 130 }
local ROT_ROOT = { -1, 0, 0, 0, 0, 1, 0, 1, 0 }
local ROT_RIGHT = { 0, 0, 1, 0, 1, 0, -1, 0, 0 }
local ROT_LEFT = { 0, 0, -1, 0, 1, 0, 1, 0, 0 }

local function roleDefinition(role: number): { id: number, template: string, name: string, title: string }
	for _, definition in ipairs(Config.STAGE6.soldiers.roles) do
		if definition.id == role then return definition end
	end
	return Config.STAGE6.soldiers.roles[1]
end

local function jointCF(x: number, y: number, z: number, r: { number }): CFrame
	return CFrame.new(x, y, z, r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9])
end

local function part(parent: Instance, name: string, size: Vector3, cframe: CFrame, color: Color3, material: Enum.Material, options: { [string]: any }?): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = cframe
	p.Color = color
	p.Material = material
	p.Anchored = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if options ~= nil then
		for key, value in pairs(options) do
			(p :: any)[key] = value
		end
	end
	p.Parent = parent
	return p
end

local function block(parent: Instance, name: string, size: Vector3, cframe: CFrame, color: Color3, material: Enum.Material?): Part
	return part(parent, name, size, cframe, color, material or Enum.Material.Fabric, { CanCollide = false })
end

local function weld(body: BasePart, accessory: BasePart): ()
	accessory.Anchored = false
	accessory.CanCollide = false
	accessory.CanQuery = false
	accessory.Massless = true
	local constraint = Instance.new("WeldConstraint")
	constraint.Name = "Weld_" .. accessory.Name
	constraint.Part0 = body
	constraint.Part1 = accessory
	constraint.Parent = body
end

local function motor(parent: BasePart, name: string, part0: BasePart, part1: BasePart, c0: CFrame, c1: CFrame): ()
	part1.CFrame = part0.CFrame * c0 * c1:Inverse()
	local joint = Instance.new("Motor6D")
	joint.Name = name
	joint.Part0 = part0
	joint.Part1 = part1
	joint.C0 = c0
	joint.C1 = c1
	joint.Parent = parent
end

local function accessory(model: Model, body: BasePart, name: string, size: Vector3, offset: Vector3, color: Color3, material: Enum.Material?): Part
	local p = block(model, name, size, body.CFrame * CFrame.new(offset.X, offset.Y, offset.Z), color, material)
	weld(body, p)
	return p
end

local function pixelTexture(body: BasePart, name: string): ()
	-- Встроенный textured particle используется как сетка грязи; внешних Toolbox-ассетов нет.
	-- Pixelated даёт ретро-фильтр даже при небольшом разрешении текстуры.
	local texture = Instance.new("Texture")
	texture.Name = name
	texture.Texture = "rbxasset://textures/particles/smoke_main.dds"
	-- ResampleMode не существует в этой версии Roblox — пропускаем.
	-- Pixelated-фильтр недоступен, но texture всё равно работает.
	texture.StudsPerTileU = 4
	texture.StudsPerTileV = 4
	texture.Transparency = 0.72
	texture.Parent = body
	texture:SetAttribute("RetroFilter", "Pixelated")
end

local function dirt(model: Model, body: BasePart, name: string, offset: Vector3, size: Vector3): ()
	local patch = accessory(model, body, name, size, offset, Color3.fromRGB(45, 38, 25), Enum.Material.Mud)
	patch.CastShadow = false
end

local function addGear(model: Model, rig: { torso: BasePart, head: BasePart, leftArm: BasePart, rightArm: BasePart, leftLeg: BasePart, rightLeg: BasePart }, role: number): ()
	local dark = Color3.fromRGB(40, 40, 30)
	if role == 1 then
		local helmet = accessory(model, rig.head, "Helmet", Vector3.new(2.35, 0.55, 2.25), Vector3.new(0, 0.75, 0), dark, Enum.Material.Metal)
		helmet:SetAttribute("FirstPersonHide", true)
		helmet.LocalTransparencyModifier = 1
		accessory(model, helmet, "HelmetStar", Vector3.new(0.45, 0.45, 0.08), Vector3.new(0, 0, -1.15), Color3.fromRGB(180, 160, 80), Enum.Material.Metal)
		accessory(model, rig.torso, "Binoculars", Vector3.new(0.8, 0.35, 0.35), Vector3.new(0, 0.8, -0.7), dark, Enum.Material.Metal)
		accessory(model, rig.torso, "MapCase", Vector3.new(0.8, 1.1, 0.3), Vector3.new(-0.65, -0.25, 0.62), Color3.fromRGB(105, 91, 55), Enum.Material.Fabric)
	elseif role == 2 then
		local bag = accessory(model, rig.torso, "MedicBag", Vector3.new(1.3, 1.1, 0.65), Vector3.new(0, -0.2, 0.85), Color3.fromRGB(150, 145, 120), Enum.Material.Fabric)
		accessory(model, bag, "MedicCrossV", Vector3.new(0.25, 0.65, 0.06), Vector3.new(0, 0, 0.36), Color3.fromRGB(170, 40, 40), Enum.Material.Fabric)
		accessory(model, bag, "MedicCrossH", Vector3.new(0.65, 0.25, 0.06), Vector3.new(0, 0, 0.36), Color3.fromRGB(170, 40, 40), Enum.Material.Fabric)
		accessory(model, rig.leftArm, "MedicArmband", Vector3.new(1.05, 0.35, 1.05), Vector3.new(0, 0.3, 0), Color3.fromRGB(170, 40, 40), Enum.Material.Fabric)
		accessory(model, rig.torso, "Canteen", Vector3.new(0.45, 0.65, 0.35), Vector3.new(0.75, -0.45, 0.55), Color3.fromRGB( 70,  80,  60), Enum.Material.Metal)
	elseif role == 3 then
		local radio = accessory(model, rig.torso, "FieldRadio", Vector3.new(1.5, 1.8, 0.8), Vector3.new(0, 0.1, 0.9), dark, Enum.Material.Metal)
		accessory(model, radio, "RadioAntenna", Vector3.new(0.08, 3.2, 0.08), Vector3.new(0.5, 2.2, 0), Color3.fromRGB(30, 30, 30), Enum.Material.Metal)
		local headset = accessory(model, rig.head, "RTOHeadset", Vector3.new(2.2, 0.25, 0.3), Vector3.new(0, 0.2, 0), dark, Enum.Material.Metal)
		headset:SetAttribute("FirstPersonHide", true)
		headset.LocalTransparencyModifier = 1
		accessory(model, rig.torso, "RadioHandset", Vector3.new(0.35, 0.8, 0.25), Vector3.new(0.8, 0.1, -0.55), dark, Enum.Material.Metal)
	elseif role == 4 then
		local backpack = accessory(model, rig.torso, "HeavyBackpack", Vector3.new(1.8, 1.8, 0.9), Vector3.new(0, 0, 0.95), dark, Enum.Material.Fabric)
		for index = 1, 3 do
			accessory(model, backpack, "Grenade_" .. index, Vector3.new(0.35, 0.55, 0.35), Vector3.new(-0.55 + index * 0.55, -0.3, 0.55), Color3.fromRGB(60, 70, 40), Enum.Material.Metal)
		end
		accessory(model, rig.torso, "HeavyAmmoPouch", Vector3.new(1.4, 0.55, 0.35), Vector3.new(0, -0.65, -0.65), Color3.fromRGB( 70,  60,  40), Enum.Material.Fabric)
	end
	dirt(model, rig.torso, "DirtPatch", Vector3.new(0.25, -0.2, -0.53), Vector3.new(1.2, 0.55, 0.05))
	dirt(model, rig.leftLeg, "DirtPatch", Vector3.new(0, 0, -0.53), Vector3.new(0.75, 0.45, 0.05))
	dirt(model, rig.rightLeg, "DirtPatch", Vector3.new(0, 0, -0.53), Vector3.new(0.75, 0.45, 0.05))
end

local function buildTemplate(role: number): Model
	local definition = roleDefinition(role)
	local model = Instance.new("Model")
	model.Name = definition.template
	local rootCf = CFrame.new(0, 4, 0)
	local uniform = if role == 4 then Color3.fromRGB(50, 60, 40) elseif role == 2 then Color3.fromRGB(105, 112, 70) else Color3.fromRGB(70, 78, 50)
	local pants = Color3.fromRGB(40, 40, 30)
	local skin = Color3.fromRGB(190, 150, 112)
	local root = part(model, "HumanoidRootPart", Vector3.new(2, 2, 1), rootCf, Color3.fromRGB(80, 80, 80), Enum.Material.SmoothPlastic, {
		Transparency = 1, CanCollide = true, CanQuery = false,
	})
	local torso = block(model, "Torso", Vector3.new(2, 2, 1), rootCf, uniform)
	local head = block(model, "Head", Vector3.new(2, 1, 1), rootCf, skin, Enum.Material.SmoothPlastic)
	head:SetAttribute("FirstPersonHide", true)
	head.LocalTransparencyModifier = 1
	local leftArm = block(model, "Left Arm", Vector3.new(1, 2, 1), rootCf, uniform)
	local rightArm = block(model, "Right Arm", Vector3.new(1, 2, 1), rootCf, uniform)
	local leftLeg = block(model, "Left Leg", Vector3.new(1, 2, 1), rootCf, pants)
	local rightLeg = block(model, "Right Leg", Vector3.new(1, 2, 1), rootCf, pants)
	torso:SetAttribute("FirstPersonBodyHide", true)
	leftArm:SetAttribute("FirstPersonBodyHide", true)
	rightArm:SetAttribute("FirstPersonBodyHide", true)

	motor(root, "RootJoint", root, torso, jointCF(0, 0, 0, ROT_ROOT), jointCF(0, 0, 0, ROT_ROOT))
	motor(torso, "Neck", torso, head, jointCF(0, 1, 0, ROT_ROOT), jointCF(0, -0.5, 0, ROT_ROOT))
	motor(torso, "Right Shoulder", torso, rightArm, jointCF(1, 0.5, 0, ROT_RIGHT), jointCF(-0.5, 0.5, 0, ROT_RIGHT))
	motor(torso, "Left Shoulder", torso, leftArm, jointCF(-1, 0.5, 0, ROT_LEFT), jointCF(0.5, 0.5, 0, ROT_LEFT))
	motor(torso, "Right Hip", torso, rightLeg, jointCF(0.5, -1, 0, ROT_RIGHT), jointCF(0, 1, 0, ROT_RIGHT))
	motor(torso, "Left Hip", torso, leftLeg, jointCF(-0.5, -1, 0, ROT_LEFT), jointCF(0, 1, 0, ROT_LEFT))

	local humanoid = Instance.new("Humanoid")
	humanoid.Name = "Humanoid"
	humanoid.RigType = Enum.HumanoidRigType.R6
	humanoid.MaxHealth = ROLE_HEALTH[role]
	humanoid.Health = humanoid.MaxHealth
	humanoid.WalkSpeed = Config.PLAYER.defaultWalkSpeed
	humanoid.JumpPower = Config.PLAYER.defaultJumpPower
	humanoid.BreakJointsOnDeath = false
	humanoid.Parent = model
	model.PrimaryPart = root
	model:SetAttribute("IsTemplate", true)
	model:SetAttribute("SoldierRole", role)
	model:SetAttribute("TemplateName", definition.template)
	model:SetAttribute("RetroStyle", "US Army 1968 / dirty low-poly / Pixelated")

	local rig = { torso = torso, head = head, leftArm = leftArm, rightArm = rightArm, leftLeg = leftLeg, rightLeg = rightLeg }
	for _, body in ipairs({ torso, head, leftArm, rightArm, leftLeg, rightLeg }) do
		pixelTexture(body, "RetroFabric")
	end
	addGear(model, rig, role)
	local weapon = block(model, "ServiceRifle", Vector3.new(0.28, 0.35, if role == 4 then 3.4 else 2.8), rightArm.CFrame * CFrame.new(0, -0.8, -0.8), Color3.fromRGB(40, 30, 20), Enum.Material.Metal)
	weld(rightArm, weapon)
	return model
end

local function modelsFolder(): Folder
	local existing = ServerStorage:FindFirstChild(Config.STAGE6.soldiers.folder)
	if existing ~= nil and existing:IsA("Folder") then return existing end
	local created = Instance.new("Folder")
	created.Name = Config.STAGE6.soldiers.folder
	created.Parent = ServerStorage
	return created
end

local function validTemplate(model: Instance?): boolean
	return model ~= nil and model:IsA("Model") and model:FindFirstChildOfClass("Humanoid") ~= nil
		and model:FindFirstChild("HumanoidRootPart") ~= nil and model:FindFirstChild("Torso") ~= nil
end

function SoldierMorphSystem.getTemplate(role: number): Model
	local definition = roleDefinition(role)
	local folder = modelsFolder()
	local existing = folder:FindFirstChild(definition.template)
	if validTemplate(existing) then return existing :: Model end
	if existing ~= nil then existing:Destroy() end
	local model = buildTemplate(role)
	model.Parent = folder
	return model
end

function SoldierMorphSystem.installTemplates(): ()
	for role = 1, Config.SQUAD_SIZE do
		SoldierMorphSystem.getTemplate(role)
	end
end

local function awaitCharacter(player: Player, timeout: number): Model?
	local deadline = os.clock() + timeout
	while os.clock() < deadline do
		local character = player.Character
		if character ~= nil and character:FindFirstChildOfClass("Humanoid") ~= nil and character.PrimaryPart ~= nil then
			return character
		end
		task.wait(0.1)
	end
	return player.Character
end

local function clearServerTransparency(model: Model): ()
	for _, descendant in ipairs(model:GetDescendants()) do
		if descendant:IsA("BasePart") then
			(descendant :: BasePart).LocalTransparencyModifier = 0
		end
	end
end

local function applyStanceAfterMorph(player: Player): ()
	local survival = Services:FindFirstChild("SurvivalService")
	if survival ~= nil then
		local ok, module = pcall(require, survival)
		if ok and typeof(module) == "table" then
			local character = player.Character
			-- Сбросить кэш rig-оригиналов: тело внутри Model поменялось на клон.
			if character ~= nil and module.forgetRig ~= nil then
				module.forgetRig(character)
			end
			if module.applyStance ~= nil then
				local state = PlayerState.tryGet(player)
				if state ~= nil then module.applyStance(state) end
			end
		end
	end
end

function SoldierMorphSystem.applyRole(player: Player, role: number?): ()
	local resolved = role or SoldierMorphSystem.getRole(player)
	resolved = math.floor(resolved)
	if resolved < 1 or resolved > Config.SQUAD_SIZE or applying[player.UserId] then return end
	roles[player.UserId] = resolved
	player:SetAttribute("SoldierRole", resolved)
	applying[player.UserId] = true
	task.spawn(function()
		local character = awaitCharacter(player, Config.TELEPORT.characterTimeout)
		if character == nil or player.Parent ~= Players then
			applying[player.UserId] = false
			return
		end
		local humanoid = character:FindFirstChildOfClass("Humanoid")
		local oldRoot = character:FindFirstChild("HumanoidRootPart")
		if humanoid == nil or oldRoot == nil or not oldRoot:IsA("BasePart") then
			applying[player.UserId] = false
			return
		end
		if character:GetAttribute("SoldierMorphed") == true and character:GetAttribute("SoldierRole") == resolved then
			applying[player.UserId] = false
			return
		end

		local oldCFrame = oldRoot.CFrame
		local oldHealth = humanoid.Health
		local oldMaxHealth = math.max(1, humanoid.MaxHealth)
		local oldWalkSpeed = humanoid.WalkSpeed
		local oldJumpPower = humanoid.JumpPower
		local oldJumpHeight = humanoid.JumpHeight
		local oldUseJumpPower = humanoid.UseJumpPower
		local backpack = player:FindFirstChildOfClass("Backpack")
		local toolsToReturn: { Tool } = {}
		for _, child in ipairs(character:GetChildren()) do
			if child:IsA("Tool") then
				table.insert(toolsToReturn, child :: Tool)
				if backpack ~= nil then child.Parent = backpack end
			end
		end

		local template = SoldierMorphSystem.getTemplate(resolved)
		local clone = template:Clone()
		local templateHumanoid = clone:FindFirstChildOfClass("Humanoid")
		if templateHumanoid ~= nil then templateHumanoid:Destroy() end
		clearServerTransparency(clone)
		local cloneRoot = clone:FindFirstChild("HumanoidRootPart")
		if cloneRoot ~= nil and cloneRoot:IsA("BasePart") then
			local delta = oldCFrame * cloneRoot.CFrame:Inverse()
			for _, descendant in ipairs(clone:GetDescendants()) do
				if descendant:IsA("BasePart") then
					(descendant :: BasePart).CFrame = delta * (descendant :: BasePart).CFrame
				end
			end
		end

		for _, child in ipairs(character:GetChildren()) do
			if child ~= humanoid then child:Destroy() end
		end
		local newRoot: BasePart? = nil
		for _, child in ipairs(clone:GetChildren()) do
			if child:IsA("BasePart") and child.Name == "HumanoidRootPart" then newRoot = child :: BasePart end
			child.Parent = character
		end
		character.PrimaryPart = newRoot
		pcall(function() humanoid.RigType = Enum.HumanoidRigType.R6 end)
		humanoid.MaxHealth = ROLE_HEALTH[resolved]
		if oldHealth > 0 then
			humanoid.Health = math.clamp((oldHealth / oldMaxHealth) * humanoid.MaxHealth, 1, humanoid.MaxHealth)
		else
			humanoid.Health = 0
		end
		humanoid.WalkSpeed = oldWalkSpeed
		humanoid.JumpPower = oldJumpPower
		humanoid.JumpHeight = oldJumpHeight
		humanoid.UseJumpPower = oldUseJumpPower
		character:SetAttribute("SoldierMorphed", true)
		character:SetAttribute("SoldierRole", resolved)
		character:SetAttribute("SoldierTemplate", roleDefinition(resolved).template)
		for _, tool in ipairs(toolsToReturn) do
			if tool.Parent == nil then tool.Parent = character end
		end
		clone:Destroy()
		local pivoted = pcall(function() character:PivotTo(oldCFrame) end)
		if not pivoted and newRoot ~= nil then newRoot.CFrame = oldCFrame end
		applying[player.UserId] = false
		PlayerState.broadcast(PlayerState.ensure(player), true)
		applyStanceAfterMorph(player)
	end)
end

function SoldierMorphSystem.getRole(player: Player): number
	local role = roles[player.UserId]
	if role == nil and player.Character ~= nil then
		role = player.Character:GetAttribute("SoldierRole")
	end
	if role == nil then role = player:GetAttribute("SoldierRole") end
	if typeof(role) ~= "number" then return 1 end
	return math.clamp(math.floor(role :: number), 1, Config.SQUAD_SIZE)
end

function SoldierMorphSystem.setRole(player: Player, role: number): ()
	if role < 1 or role > Config.SQUAD_SIZE then return end
	roles[player.UserId] = math.floor(role)
	player:SetAttribute("SoldierRole", roles[player.UserId])
end

function SoldierMorphSystem.restoreFromTeleportData(data: any): ()
	if typeof(data) ~= "table" then return end
	if typeof(data.roleList) == "table" then
		for _, entry in ipairs(data.roleList :: { any }) do
			if typeof(entry) == "table" and typeof(entry.userId) == "number" then
				local player = Players:GetPlayerByUserId(entry.userId :: number)
				local role = tonumber(entry.role) or 1
				if player ~= nil then
					SoldierMorphSystem.setRole(player, role)
					SoldierMorphSystem.applyRole(player, role)
				end
			end
		end
	elseif typeof(data.roles) == "table" then
		for userId, role in pairs(data.roles :: { [any]: any }) do
			local player = Players:GetPlayerByUserId(tonumber(userId) or 0)
			if player ~= nil then SoldierMorphSystem.setRole(player, tonumber(role) or 1) end
		end
	end
end

function SoldierMorphSystem.isMedic(player: Player): boolean
	return SoldierMorphSystem.getRole(player) == 2
end

function SoldierMorphSystem.getHealMultiplier(player: Player): number
	return if SoldierMorphSystem.isMedic(player) then Config.STAGE6.traps.bambooViper.medicHealMultiplier else 1
end

function SoldierMorphSystem.getMapHintAccuracy(player: Player): number
	return if SoldierMorphSystem.getRole(player) == 3 then 0.95 else 0.65
end

local function watchPlayer(player: Player): ()
	if watched[player.UserId] then return end
	watched[player.UserId] = true
	player.CharacterAdded:Connect(function()
		local role = roles[player.UserId]
		if role ~= nil then task.defer(SoldierMorphSystem.applyRole, player, role) end
	end)
end

function SoldierMorphSystem.init(matchApi: any): ()
	if initialized then return end
	initialized = true
	SoldierMorphSystem.installTemplates()
	matchApi.onMatchStart(function(roster: { any }, _mode: Config.LobbyMode): ()
		for _, entry in ipairs(roster) do
			local role = tonumber(entry.role) or entry.slot or 1
			SoldierMorphSystem.setRole(entry.player, role)
			SoldierMorphSystem.applyRole(entry.player, role)
		end
	end)
	matchApi.onMatchEnd(function(): ()
		for userId in pairs(roles) do roles[userId] = nil end
	end)
	Players.PlayerAdded:Connect(watchPlayer)
	for _, player in ipairs(Players:GetPlayers()) do watchPlayer(player) end
	Players.PlayerRemoving:Connect(function(player: Player)
		roles[player.UserId] = nil
		applying[player.UserId] = nil
		watched[player.UserId] = nil
	end)
	print("[SoldierMorphSystem] готов: 4 procedural US Army 1968 template, роли 1–4")
end

return SoldierMorphSystem
