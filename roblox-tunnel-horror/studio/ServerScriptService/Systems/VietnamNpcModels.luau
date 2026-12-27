--!strict
-- Три полностью процедурных варианта вьетнамских NPC для ServerStorage/Enemies.
-- R6-хитбоксы Head/Torso/Left Arm/Right Arm/Left Leg/Right Leg сохранены;
-- Motor6D позволяет использовать стандартные R6-анимации и процедурные позы.
local ServerStorage = game:GetService("ServerStorage")

local VietnamNpcModels = {}

local PALETTES = {
	Scout = {
		shirt = Color3.fromRGB(57, 66, 43), pants = Color3.fromRGB( 45, 48, 34),
		skin = Color3.fromRGB(177, 142, 101), hat = Color3.fromRGB(103, 94, 63), accent = Color3.fromRGB(120, 111, 75),
	},
	Guard = {
		shirt = Color3.fromRGB(54, 58, 42), pants = Color3.fromRGB(35, 39, 29),
		skin = Color3.fromRGB(165, 127, 89), hat = Color3.fromRGB(47, 50, 33), accent = Color3.fromRGB(92, 81, 52),
	},
	Sapper = {
		shirt = Color3.fromRGB(63, 66, 47), pants = Color3.fromRGB(41, 42, 32),
		skin = Color3.fromRGB(182, 143, 101), hat = Color3.fromRGB(194, 190, 168), accent = Color3.fromRGB(133, 122, 89),
	},
}


local ROT_ROOT = { -1, 0, 0, 0, 0, 1, 0, 1, 0 }
local ROT_RIGHT = { 0, 0, 1, 0, 1, 0, -1, 0, 0 }
local ROT_LEFT = { 0, 0, -1, 0, 1, 0, 1, 0, 0 }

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

local function cylinder(parent: Instance, name: string, size: Vector3, cframe: CFrame, color: Color3, material: Enum.Material?): Part
	return part(parent, name, size, cframe, color, material or Enum.Material.Wood, {
		Shape = Enum.PartType.Cylinder,
		CanCollide = false,
	})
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

local function addFace(model: Model, head: BasePart, skin: Color3): ()
	for _, side in ipairs({ -1, 1 }) do
		accessory(model, head, "Eye", Vector3.new(0.2, 0.1, 0.06), Vector3.new(side * 0.38, 0.18, -0.53), Color3.fromRGB(24, 20, 16), Enum.Material.SmoothPlastic)
		accessory(model, head, "Brow", Vector3.new(0.42, 0.08, 0.06), Vector3.new(side * 0.38, 0.38, -0.53), Color3.fromRGB( 40,  30,  20), Enum.Material.Fabric)
	end
	accessory(model, head, "Face_Scar", Vector3.new(0.07, 0.42, 0.05), Vector3.new(0.52, -0.05, -0.53), Color3.fromRGB(101, 64, 47), Enum.Material.SmoothPlastic)
	accessory(model, head, "Mouth", Vector3.new(0.55, 0.07, 0.05), Vector3.new(0, -0.28, -0.53), Color3.fromRGB( 70,  40,  30), Enum.Material.SmoothPlastic)
end

local function addWeapon(model: Model, arm: BasePart, kind: string): ()
	local gunColor = Color3.fromRGB( 40, 34, 27)
	if kind == "Machete" then
		local blade = accessory(model, arm, "Machete_Blade", Vector3.new(0.1, 0.7, 1.8), Vector3.new(0, -0.8, -0.8), Color3.fromRGB(122, 130, 126), Enum.Material.Metal)
		blade.CanQuery = false
		accessory(model, arm, "Machete_Handle", Vector3.new(0.25, 0.3, 0.65), Vector3.new(0, -0.8, 0.25), Color3.fromRGB( 70,  40,  20), Enum.Material.Wood)
		return
	end
	local length = if kind == "SKS" then 3.8 else if kind == "TT" then 1.5 else 3.3
	local gun = accessory(model, arm, "Weapon_" .. kind, Vector3.new(0.24, 0.28, length), Vector3.new(0, -0.75, -0.85), gunColor, Enum.Material.Metal)
	gun.CanQuery = false
	accessory(model, arm, "Weapon_Stock", Vector3.new(0.3, 0.42, 1.0), Vector3.new(0, -0.82, 0.65), Color3.fromRGB( 90,  60,  30), Enum.Material.Wood)
	if kind ~= "TT" then
		accessory(model, arm, "Weapon_Magazine", Vector3.new(0.2, 0.7, 0.34), Vector3.new(0, -1.15, -0.35), Color3.fromRGB( 30,  30,  20), Enum.Material.Metal)
		accessory(model, arm, "Weapon_Barrel", Vector3.new(0.12, 0.12, 1.4), Vector3.new(0, -0.7, -2.1), Color3.fromRGB( 20, 20, 18), Enum.Material.Metal)
	end
end

local function addHeadgear(model: Model, head: BasePart, variant: string, colors: any): ()
	if variant == "Scout" then
		-- Nón lá: широкий конический головной убор из пяти ступеней.
		for i = 0, 4 do
			local diameter = 3.5 - i * 0.65
			local hat = cylinder(model, "NonLa_Tier_" .. i, Vector3.new(diameter, 0.16, diameter), head.CFrame * CFrame.new(0, 0.65 + i * 0.18, 0), colors.hat, Enum.Material.Fabric)
			hat.CanQuery = false
			weld(head, hat)
		end
	elseif variant == "Guard" then
		-- Mũ cối: мягкая кепка и короткий козырёк.
		accessory(model, head, "MuCoi_Cap", Vector3.new(2.15, 0.35, 2.1), Vector3.new(0, 0.65, 0), colors.hat, Enum.Material.Fabric)
		accessory(model, head, "MuCoi_Visor", Vector3.new(1.7, 0.1, 0.8), Vector3.new(0, 0.45, -1.05), colors.hat, Enum.Material.Fabric)
	else
		-- Повязка сапёра и khăn rằn на шее.
		accessory(model, head, "HeadBandage", Vector3.new(2.08, 0.28, 1.08), Vector3.new(0, 0.45, 0), colors.hat, Enum.Material.Fabric)
	end
end

local function buildRig(model: Model, rootCf: CFrame, colors: any, health: number, walkSpeed: number): { root: BasePart, torso: BasePart, head: BasePart, leftArm: BasePart, rightArm: BasePart, leftLeg: BasePart, rightLeg: BasePart }
	local root = part(model, "HumanoidRootPart", Vector3.new(2, 2, 1), rootCf, Color3.fromRGB(80, 80, 80), Enum.Material.SmoothPlastic, {
		Transparency = 1, CanCollide = true, CanQuery = false,
	})
	local torso = block(model, "Torso", Vector3.new(2, 2, 1), rootCf, colors.shirt)
	torso.CanCollide = true
	local head = block(model, "Head", Vector3.new(2, 1, 1), rootCf, colors.skin, Enum.Material.SmoothPlastic)
	head.CanCollide = false
	local leftArm = block(model, "Left Arm", Vector3.new(1, 2, 1), rootCf, colors.shirt)
	local rightArm = block(model, "Right Arm", Vector3.new(1, 2, 1), rootCf, colors.shirt)
	local leftLeg = block(model, "Left Leg", Vector3.new(1, 2, 1), rootCf, colors.pants)
	local rightLeg = block(model, "Right Leg", Vector3.new(1, 2, 1), rootCf, colors.pants)

	motor(root, "RootJoint", root, torso, jointCF(0, 0, 0, ROT_ROOT), jointCF(0, 0, 0, ROT_ROOT))
	motor(torso, "Neck", torso, head, jointCF(0, 1, 0, ROT_ROOT), jointCF(0, -0.5, 0, ROT_ROOT))
	motor(torso, "Right Shoulder", torso, rightArm, jointCF(1, 0.5, 0, ROT_RIGHT), jointCF(-0.5, 0.5, 0, ROT_RIGHT))
	motor(torso, "Left Shoulder", torso, leftArm, jointCF(-1, 0.5, 0, ROT_LEFT), jointCF(0.5, 0.5, 0, ROT_LEFT))
	motor(torso, "Right Hip", torso, rightLeg, jointCF(0.5, -1, 0, ROT_RIGHT), jointCF(0, 1, 0, ROT_RIGHT))
	motor(torso, "Left Hip", torso, leftLeg, jointCF(-0.5, -1, 0, ROT_LEFT), jointCF(0, 1, 0, ROT_LEFT))

	local humanoid = Instance.new("Humanoid")
	humanoid.Name = "Humanoid"
	humanoid.RigType = Enum.HumanoidRigType.R6
	humanoid.MaxHealth = health
	humanoid.Health = health
	humanoid.WalkSpeed = walkSpeed
	humanoid.JumpPower = 40
	humanoid.HipHeight = 0
	humanoid.BreakJointsOnDeath = false
	humanoid.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	humanoid.Parent = model
	model.PrimaryPart = root
	return { root = root, torso = torso, head = head, leftArm = leftArm, rightArm = rightArm, leftLeg = leftLeg, rightLeg = rightLeg }
end

local function normalizeVariant(kind: string): string
	local value = string.gsub(kind, "^NPC_Vietcong_", "")
	if value == "Scout" or value == "Guard" or value == "Sapper" then return value end
	return "Guard"
end

function VietnamNpcModels.build(kind: string, position: Vector3, options: { name: string?, health: number?, walkSpeed: number? }?): Model
	local variant = normalizeVariant(kind)
	local colors = PALETTES[variant]
	local model = Instance.new("Model")
	model.Name = if options ~= nil and options.name ~= nil then options.name :: string else "NPC_Vietcong_" .. variant
	local rootCf = CFrame.new(position.X, position.Y + 4, position.Z)
	local health = if options ~= nil and options.health ~= nil then options.health :: number else 100
	local walkSpeed = if options ~= nil and options.walkSpeed ~= nil then options.walkSpeed :: number else 9
	local rig = buildRig(model, rootCf, colors, health, walkSpeed)

	-- Грязная пижама, пояс, подсумки и сандалии — видимая геометрия, не пустой шаблон.
	accessory(model, rig.torso, "Belt", Vector3.new(2.15, 0.22, 1.15), Vector3.new(0, -0.65, 0), Color3.fromRGB(72, 54, 33), Enum.Material.Fabric)
	for _, side in ipairs({ -1, 1 }) do
		accessory(model, rig.torso, "AmmoPouch", Vector3.new(0.5, 0.65, 0.25), Vector3.new(side * 0.6, -0.45, -0.62), colors.accent, Enum.Material.Fabric)
	end
	accessory(model, rig.torso, "Bandolier", Vector3.new(0.3, 2.2, 0.15), Vector3.new(0, 0, -0.56), Color3.fromRGB(89, 72, 43), Enum.Material.Fabric)
	for _, leg in ipairs({ rig.leftLeg, rig.rightLeg }) do
		accessory(model, leg, "Sandals", Vector3.new(1.15, 0.18, 1.8), Vector3.new(0, -1.05, -0.25), Color3.fromRGB(78, 57, 35), Enum.Material.Wood)
		accessory(model, leg, "LegWrap", Vector3.new(1.06, 0.35, 1.06), Vector3.new(0, -0.55, 0), colors.accent, Enum.Material.Fabric)
		accessory(model, leg, "DirtPatch", Vector3.new(0.75, 0.45, 0.05), Vector3.new(0, 0, -0.53), Color3.fromRGB(45, 38, 25), Enum.Material.Mud)
	end
	accessory(model, rig.torso, "DirtPatch", Vector3.new(1.2, 0.55, 0.05), Vector3.new(0.25, -0.2, -0.53), Color3.fromRGB(45, 38, 25), Enum.Material.Mud)
	addFace(model, rig.head, colors.skin)
	addHeadgear(model, rig.head, variant, colors)
	if variant == "Sapper" then
		accessory(model, rig.torso, "KhanRan", Vector3.new(2.5, 0.45, 1.4), Vector3.new(0, 1.05, 0), colors.accent, Enum.Material.Fabric)
	end
	local weapon = if variant == "Scout" then "AK-47" elseif variant == "Guard" then "SKS" else "Machete"
	addWeapon(model, rig.rightArm, weapon)
	if variant == "Sapper" then
		-- У сапёра также есть ТТ для дистанционной обороны.
		addWeapon(model, rig.leftArm, "TT")
	end

	model:SetAttribute("ProceduralRig", true)
	model:SetAttribute("GroundAligned", true)
	model:SetAttribute("NpcVariant", variant)
	model:SetAttribute("Weapon", weapon)
	model:SetAttribute("WalkAnimation", "NPC_Walk")
	model:SetAttribute("CrouchAnimation", "NPC_Crouch")
	model:SetAttribute("AimAnimation", "NPC_Aim")
	model:SetAttribute("MeleeAnimation", "NPC_Melee")
	model:SetAttribute("Headgear", if variant == "Scout" then "Nón lá" elseif variant == "Guard" then "Mũ cối" else "Повязка + Khăn rằn")
	return model
end

function VietnamNpcModels.install(): ()
	local folder = ServerStorage:FindFirstChild("Enemies")
	if folder == nil then
		folder = Instance.new("Folder")
		folder.Name = "Enemies"
		folder.Parent = ServerStorage
	elseif not folder:IsA("Folder") then
		error("ServerStorage/Enemies существует, но не является Folder")
	end
	for _, variant in ipairs({ "Scout", "Guard", "Sapper" }) do
		local name = "NPC_Vietcong_" .. variant
		local existing = folder:FindFirstChild(name)
		if existing ~= nil and existing:IsA("Model") and existing:FindFirstChildOfClass("Humanoid") ~= nil then
			continue
		end
		if existing ~= nil then existing:Destroy() end
		local model = VietnamNpcModels.build(variant, Vector3.new(0, -1000, 0), { name = name })
		model.Parent = folder
	end
end

return VietnamNpcModels
