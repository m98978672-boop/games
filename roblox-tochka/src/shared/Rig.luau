--[[
	Персонаж R15 из кубиков. Стандартный аватар не используется: у всех бойцов одинаковые
	пропорции, поэтому хитбоксы честные, а поза не зависит от купленной одежды.
	Суставы — Motor6D с фиксированными C0/C1, их двигает Pose.
]]
local Config = require(script.Parent.Config)
local Weapons = require(script.Parent.Weapons)
local Skins = require(script.Parent.Skins)

local Rig = {}

local V3, CF = Vector3.new, CFrame.new

Rig.Sizes = {
	HumanoidRootPart = V3(2, 2, 1),
	LowerTorso = V3(1.8, 0.5, 0.95),
	UpperTorso = V3(1.9, 1.5, 1),
	Head = V3(1.1, 1.1, 1.1),
	LeftUpperArm = V3(0.84, 1.15, 0.84),
	LeftLowerArm = V3(0.8, 1.1, 0.8),
	LeftHand = V3(0.78, 0.34, 0.82),
	RightUpperArm = V3(0.84, 1.15, 0.84),
	RightLowerArm = V3(0.8, 1.1, 0.8),
	RightHand = V3(0.78, 0.34, 0.82),
	LeftUpperLeg = V3(0.9, 1.2, 0.9),
	LeftLowerLeg = V3(0.86, 1.1, 0.86),
	LeftFoot = V3(0.9, 0.32, 1.15),
	RightUpperLeg = V3(0.9, 1.2, 0.9),
	RightLowerLeg = V3(0.86, 1.1, 0.86),
	RightFoot = V3(0.9, 0.32, 1.15),
}

-- Порядок важен: от корня к кончикам пальцев
Rig.Joints = {
	{ Name = "Root", P0 = "HumanoidRootPart", P1 = "LowerTorso", C0 = CF(0, -1, 0), C1 = CF(0, -0.25, 0) },
	{ Name = "Waist", P0 = "LowerTorso", P1 = "UpperTorso", C0 = CF(0, 0.25, 0), C1 = CF(0, -0.75, 0) },
	{ Name = "Neck", P0 = "UpperTorso", P1 = "Head", C0 = CF(0, 0.75, 0), C1 = CF(0, -0.6, 0) },
	{ Name = "LeftShoulder", P0 = "UpperTorso", P1 = "LeftUpperArm", C0 = CF(-1.37, 0.5, 0), C1 = CF(0, 0.45, 0) },
	{ Name = "LeftElbow", P0 = "LeftUpperArm", P1 = "LeftLowerArm", C0 = CF(0, -0.5, 0), C1 = CF(0, 0.45, 0) },
	{ Name = "LeftWrist", P0 = "LeftLowerArm", P1 = "LeftHand", C0 = CF(0, -0.5, 0), C1 = CF(0, 0.14, 0) },
	{ Name = "RightShoulder", P0 = "UpperTorso", P1 = "RightUpperArm", C0 = CF(1.37, 0.5, 0), C1 = CF(0, 0.45, 0) },
	{ Name = "RightElbow", P0 = "RightUpperArm", P1 = "RightLowerArm", C0 = CF(0, -0.5, 0), C1 = CF(0, 0.45, 0) },
	{ Name = "RightWrist", P0 = "RightLowerArm", P1 = "RightHand", C0 = CF(0, -0.5, 0), C1 = CF(0, 0.14, 0) },
	{ Name = "LeftHip", P0 = "LowerTorso", P1 = "LeftUpperLeg", C0 = CF(-0.48, -0.25, 0), C1 = CF(0, 0.45, 0) },
	{ Name = "LeftKnee", P0 = "LeftUpperLeg", P1 = "LeftLowerLeg", C0 = CF(0, -0.5, 0), C1 = CF(0, 0.4, 0) },
	{ Name = "LeftAnkle", P0 = "LeftLowerLeg", P1 = "LeftFoot", C0 = CF(0, -0.45, 0), C1 = CF(0, 0.04, 0.12) },
	{ Name = "RightHip", P0 = "LowerTorso", P1 = "RightUpperLeg", C0 = CF(0.48, -0.25, 0), C1 = CF(0, 0.45, 0) },
	{ Name = "RightKnee", P0 = "RightUpperLeg", P1 = "RightLowerLeg", C0 = CF(0, -0.5, 0), C1 = CF(0, 0.4, 0) },
	{ Name = "RightAnkle", P0 = "RightLowerLeg", P1 = "RightFoot", C0 = CF(0, -0.45, 0), C1 = CF(0, 0.04, 0.12) },
}

-- Какая деталь тела к какой зоне ранений относится
Rig.Zone = {
	Head = "Head",
	UpperTorso = "Chest",
	LowerTorso = "Stomach",
	LeftUpperArm = "ArmL",
	LeftLowerArm = "ArmL",
	LeftHand = "ArmL",
	RightUpperArm = "ArmR",
	RightLowerArm = "ArmR",
	RightHand = "ArmR",
	LeftUpperLeg = "LegL",
	LeftLowerLeg = "LegL",
	LeftFoot = "LegL",
	RightUpperLeg = "LegR",
	RightLowerLeg = "LegR",
	RightFoot = "LegR",
}

-- Что из чего состоит: от корня к кончику. Оторвали деталь — всё ниже неё ушло вместе с ней
Rig.Limb = {
	ArmL = { "LeftUpperArm", "LeftLowerArm", "LeftHand" },
	ArmR = { "RightUpperArm", "RightLowerArm", "RightHand" },
	LegL = { "LeftUpperLeg", "LeftLowerLeg", "LeftFoot" },
	LegR = { "RightUpperLeg", "RightLowerLeg", "RightFoot" },
}

local function shade(c: Color3, k: number): Color3
	return Color3.new(math.clamp(c.R * k, 0, 1), math.clamp(c.G * k, 0, 1), math.clamp(c.B * k, 0, 1))
end

local function gear(char: Model, to: string, name: string, size: Vector3, cf: CFrame, color: Color3, mat: Enum.Material?): Part
	local base = char:FindFirstChild(to) :: BasePart
	local part = Instance.new("Part")
	part.Name = name
	part.Size = size
	part.Color = color
	part.Material = mat or Enum.Material.Fabric
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	part.Massless = true
	-- тень дают тело, каска и жилет: пуговицам и карманам она не видна, а движущаяся тень дорога для видеокарты
	part.CastShadow = math.max(size.X, size.Y, size.Z) >= 1.15
	part.CFrame = base.CFrame * cf
	part:SetAttribute("Gear", true)
	local weld = Instance.new("Weld")
	weld.Part0 = base
	weld.Part1 = part
	weld.C0 = cf
	weld.Parent = part
	part.Parent = char
	return part
end

local function dressFace(char, team, look, variant)
	local skin = Config.Teams[team].Skin
	gear(char, "Head", "Face", V3(0.94, 0.28, 0.06), CF(0, 0.12, -0.54), skin, Enum.Material.SmoothPlastic)
	for _, x in { -0.23, 0.23 } do
		gear(char, "Head", "Eye", V3(0.2, 0.15, 0.04), CF(x, 0.12, -0.565), Color3.fromRGB(236, 236, 230), Enum.Material.SmoothPlastic)
		gear(char, "Head", "Pupil", V3(0.09, 0.13, 0.04), CF(x + 0.01, 0.12, -0.58), Color3.fromRGB(30, 26, 24), Enum.Material.SmoothPlastic)
	end
	if team == "T" then
		if variant == 2 then -- платок
			gear(char, "Head", "Scarf", V3(1.24, 0.34, 1.24), CF(0, -0.44, 0), shade(look.Mask, 0.9))
			gear(char, "UpperTorso", "Scarf", V3(1.2, 0.24, 1.12), CF(0, 0.74, -0.02), look.Mask)
			gear(char, "UpperTorso", "Scarf", V3(0.5, 0.6, 0.12), CF(0.2, 0.4, -0.56) * CFrame.Angles(0, 0, 0.2), shade(look.Mask, 1.1))
		elseif variant == 3 then -- вязаная шапка
			gear(char, "Head", "Cap", V3(1.2, 0.36, 1.2), CF(0, 0.44, 0), shade(look.Jacket, 1.3))
			gear(char, "Head", "Cap", V3(1.24, 0.14, 1.24), CF(0, 0.3, 0), shade(look.Jacket, 0.9))
		end
	end
end

local function dressHelmet(char, team, look)
	if team == "T" then -- СШ-68
		local c = Color3.fromRGB(78, 86, 58)
		gear(char, "Head", "Helmet", V3(1.32, 0.5, 1.34), CF(0, 0.5, 0), c, Enum.Material.Metal)
		gear(char, "Head", "Helmet", V3(1.06, 0.18, 1.08), CF(0, 0.82, 0), c, Enum.Material.Metal)
		gear(char, "Head", "Helmet", V3(1.46, 0.12, 1.5), CF(0, 0.29, 0), shade(c, 0.85), Enum.Material.Metal)
		gear(char, "Head", "Strap", V3(1.18, 0.6, 0.12), CF(0, -0.1, 0.05), Color3.fromRGB(60, 46, 32))
	else -- современный шлем с рельсами
		local c = shade(look.Vest, 1.1)
		gear(char, "Head", "Helmet", V3(1.32, 0.56, 1.36), CF(0, 0.46, 0.02), c, Enum.Material.SmoothPlastic)
		gear(char, "Head", "Helmet", V3(1.1, 0.16, 1.14), CF(0, 0.8, 0.02), c, Enum.Material.SmoothPlastic)
		gear(char, "Head", "Helmet", V3(1.4, 0.4, 0.62), CF(0, 0.08, 0.28), c, Enum.Material.SmoothPlastic)
		gear(char, "Head", "Mount", V3(0.34, 0.26, 0.14), CF(0, 0.52, -0.72), Color3.fromRGB(24, 25, 27), Enum.Material.Metal)
		gear(char, "Head", "Rail", V3(0.08, 0.14, 0.7), CF(-0.7, 0.42, 0), Color3.fromRGB(24, 25, 27), Enum.Material.Metal)
		gear(char, "Head", "Rail", V3(0.08, 0.14, 0.7), CF(0.7, 0.42, 0), Color3.fromRGB(24, 25, 27), Enum.Material.Metal)
		gear(char, "Head", "Goggles", V3(1.04, 0.28, 0.1), CF(0, 0.42, -0.7), Color3.fromRGB(30, 40, 46), Enum.Material.Glass)
	end
end

local function dressVest(char, team, look, vest)
	local c = look.Vest
	local level = vest and vest.Level or 0
	-- ремень и подсумки есть всегда
	gear(char, "LowerTorso", "Belt", V3(1.86, 0.16, 1.02), CF(0, 0.12, 0), Color3.fromRGB(38, 32, 26))
	gear(char, "LowerTorso", "Pouch", V3(0.4, 0.4, 0.24), CF(-0.62, -0.06, -0.56), shade(c, 0.8))
	gear(char, "LowerTorso", "Holster", V3(0.24, 0.7, 0.42), CF(1, -0.24, 0), Color3.fromRGB(30, 27, 24))
	if level == 0 then
		if team == "T" then
			for i = -1, 1 do -- нагрудный «лифчик» под магазины
				gear(char, "UpperTorso", "Rig", V3(0.44, 0.66, 0.24), CF(i * 0.5, -0.2, -0.6), shade(c, 1 - math.abs(i) * 0.08))
			end
			gear(char, "UpperTorso", "Rig", V3(1.94, 0.16, 1.04), CF(0, 0.1, 0), shade(c, 0.8))
		else
			gear(char, "UpperTorso", "Rig", V3(1.94, 0.2, 1.04), CF(0, 0.28, 0), shade(c, 0.8))
			gear(char, "UpperTorso", "Badge", V3(0.36, 0.26, 0.06), CF(-0.5, 0.36, -0.53), Color3.fromRGB(196, 200, 204), Enum.Material.Metal)
		end
	else
		local t = 0.1 + level * 0.05
		gear(char, "UpperTorso", "Plate", V3(1.6, 1.34, t), CF(0, -0.02, -0.5 - t / 2), c)
		gear(char, "UpperTorso", "Plate", V3(1.6, 1.34, t), CF(0, -0.02, 0.5 + t / 2), c)
		gear(char, "UpperTorso", "Strap", V3(0.36, 0.14, 1.1), CF(-0.6, 0.72, 0), shade(c, 0.85))
		gear(char, "UpperTorso", "Strap", V3(0.36, 0.14, 1.1), CF(0.6, 0.72, 0), shade(c, 0.85))
		if level >= 2 then
			gear(char, "UpperTorso", "Side", V3(0.12, 0.9, 0.9), CF(-1, -0.2, 0), shade(c, 0.9))
			gear(char, "UpperTorso", "Side", V3(0.12, 0.9, 0.9), CF(1, -0.2, 0), shade(c, 0.9))
			for i = -1, 1 do
				gear(char, "UpperTorso", "Pouch", V3(0.42, 0.52, 0.2), CF(i * 0.48, -0.34, -0.6 - t), shade(c, 0.86 + i * 0.03))
			end
		end
		if level >= 3 then
			gear(char, "UpperTorso", "Collar", V3(1.3, 0.3, 1.24), CF(0, 0.82, 0.04), shade(c, 0.92))
			gear(char, "LowerTorso", "Groin", V3(0.8, 0.6, 0.12), CF(0, -0.3, -0.54), c)
			gear(char, "LeftUpperArm", "Pad", V3(0.94, 0.5, 0.96), CF(0, 0.3, 0), shade(c, 0.95))
			gear(char, "RightUpperArm", "Pad", V3(0.94, 0.5, 0.96), CF(0, 0.3, 0), shade(c, 0.95))
		end
	end
	if team == "G" then
		-- нагрудный регистратор: с него и «снимает» камера
		gear(char, "UpperTorso", "BodyCam", V3(0.26, 0.34, 0.12), CF(0.42, 0.42, -0.66), Color3.fromRGB(18, 18, 20), Enum.Material.SmoothPlastic)
		gear(char, "UpperTorso", "Lens", V3(0.12, 0.12, 0.04), CF(0.42, 0.48, -0.73), Color3.fromRGB(60, 80, 100), Enum.Material.Glass)
		gear(char, "UpperTorso", "Lamp", V3(0.05, 0.05, 0.03), CF(0.5, 0.33, -0.73), Color3.fromRGB(255, 50, 40), Enum.Material.Neon)
		gear(char, "UpperTorso", "Radio", V3(0.26, 0.5, 0.24), CF(-0.74, 0.4, 0.62), Color3.fromRGB(26, 27, 28), Enum.Material.SmoothPlastic)
		gear(char, "UpperTorso", "Antenna", V3(0.05, 0.9, 0.05), CF(-0.74, 1, 0.62), Color3.fromRGB(20, 20, 20), Enum.Material.SmoothPlastic)
		for _, side in { "Left", "Right" } do
			gear(char, side .. "LowerLeg", "Knee", V3(0.7, 0.4, 0.14), CF(0, 0.36, -0.46), shade(look.Vest, 0.8), Enum.Material.SmoothPlastic)
		end
	else
		gear(char, "UpperTorso", "Pack", V3(1.2, 0.9, 0.42), CF(0, 0, 0.74 + level * 0.05), shade(look.Vest, 0.72))
		gear(char, "UpperTorso", "Pack", V3(0.8, 0.4, 0.2), CF(0, -0.14, 1.02 + level * 0.05), shade(look.Vest, 0.62))
	end
end

-- пятна камуфляжа поверх купленной формы
local function dressCamo(char, look)
	local list = look.Camo
	if not list then
		return
	end
	local n = 0
	for _, name in { "UpperTorso", "LowerTorso", "LeftUpperArm", "RightUpperArm", "LeftLowerArm", "RightLowerArm", "LeftUpperLeg", "RightUpperLeg", "LeftLowerLeg", "RightLowerLeg" } do
		local s = Rig.Sizes[name]
		for i = 0, 1 do
			n += 1
			local r = (math.sin(n * 12.9898) * 43758.5453) % 1
			gear(char, name, "Camo", V3(s.X * (0.4 + r * 0.3), s.Y * (0.24 + r * 0.16), s.Z + 0.03), CF((r - 0.5) * s.X * 0.5, (i - 0.5) * s.Y * 0.46, 0), list[n % #list + 1])
			gear(char, name, "Camo", V3(s.X + 0.03, s.Y * 0.2, s.Z * (0.35 + r * 0.3)), CF(0, (0.5 - i) * s.Y * 0.4, (r - 0.5) * s.Z * 0.4), list[(n + 1) % #list + 1])
		end
	end
end

-- По снаряжению видно, кто перед вами: медик, оператор дрона или глушитель
local function dressClass(char, team, look, class)
	local dark, metal, plastic = Color3.fromRGB(24, 25, 27), Enum.Material.Metal, Enum.Material.SmoothPlastic
	if class == "Medic" then
		local white, red = Color3.fromRGB(222, 220, 212), Color3.fromRGB(178, 32, 28)
		for _, s in { -1, 1 } do
			local arm = if s < 0 then "LeftUpperArm" else "RightUpperArm"
			gear(char, arm, "Patch", V3(0.06, 0.36, 0.36), CF(s * 0.45, 0.12, 0), white)
			gear(char, arm, "Cross", V3(0.08, 0.28, 0.09), CF(s * 0.45, 0.12, 0), red)
			gear(char, arm, "Cross", V3(0.08, 0.09, 0.28), CF(s * 0.45, 0.12, 0), red)
		end
		gear(char, "LowerTorso", "MedBag", V3(0.5, 0.62, 0.72), CF(-1.12, -0.12, 0.1), shade(look.Vest, 0.9))
		gear(char, "LowerTorso", "MedBag", V3(0.06, 0.3, 0.09), CF(-1.39, -0.12, 0.1), red)
		gear(char, "LowerTorso", "MedBag", V3(0.06, 0.09, 0.3), CF(-1.39, -0.12, 0.1), red)
		gear(char, "UpperTorso", "Sling", V3(0.16, 2.1, 1.12), CF(0.1, -0.1, 0) * CFrame.Angles(0, 0, 0.6), shade(look.Vest, 0.7))
	elseif class == "Operator" then
		for _, s in { -1, 1 } do
			gear(char, "Head", "Phones", V3(0.16, 0.42, 0.36), CF(s * 0.66, -0.02, 0.02), dark, plastic)
		end
		gear(char, "Head", "Phones", V3(1.36, 0.08, 0.16), CF(0, 0.86, 0.02), dark, plastic)
		gear(char, "Head", "FPV", V3(0.86, 0.3, 0.3), CF(0, 0.62, -0.62), dark, plastic) -- очки подняты на лоб
		gear(char, "UpperTorso", "Pult", V3(0.72, 0.5, 0.16), CF(-0.1, -0.5, -0.86) * CFrame.Angles(-0.5, 0, 0), dark, plastic)
		gear(char, "UpperTorso", "Pult", V3(0.05, 0.42, 0.05), CF(-0.36, -0.12, -0.92), dark, metal)
		gear(char, "UpperTorso", "Case", V3(1.3, 1.1, 0.5), CF(0, 0.05, 0.98), shade(look.Vest, 0.6), plastic)
	elseif class == "Demo" then -- сумка с шашками, катушка провода на бедре, пояс с карабинами
		local wax = Color3.fromRGB(176, 142, 84)
		gear(char, "UpperTorso", "TntBag", V3(1.36, 1, 0.56), CF(0, 0.02, 0.98), shade(look.Vest, 0.75))
		for i = -1, 1 do
			gear(char, "UpperTorso", "Stick", V3(0.24, 0.66, 0.24), CF(i * 0.32, 0.72, 0.98), wax)
		end
		gear(char, "UpperTorso", "Tape", V3(1.06, 0.1, 0.3), CF(0, 0.76, 0.98), dark, plastic)
		gear(char, "LowerTorso", "Reel", V3(0.2, 0.56, 0.56), CF(1.12, -0.12, 0), Color3.fromRGB(186, 60, 44), plastic).Shape = Enum.PartType.Cylinder
		gear(char, "LowerTorso", "Reel", V3(0.26, 0.22, 0.22), CF(1.12, -0.12, 0), dark, metal).Shape = Enum.PartType.Cylinder
		gear(char, "UpperTorso", "Pult", V3(0.34, 0.5, 0.16), CF(0.42, 0.1, -0.86), dark, plastic)
	elseif class == "Kamikaze" then
		-- снаряд поперёк груди, примотан ремнями и изолентой, от телефона тянутся провода
		local shell, brass, tape = Color3.fromRGB(86, 92, 62), Color3.fromRGB(186, 146, 70), Color3.fromRGB(150, 152, 150)
		local tilt = CF(0, -0.12, -0.98) * CFrame.Angles(0, 0, 0.42)
		gear(char, "UpperTorso", "Shell", V3(1.5, 0.62, 0.62), tilt * CF(-0.12, 0, 0), shell, metal).Shape = Enum.PartType.Cylinder
		gear(char, "UpperTorso", "Shell", V3(0.2, 0.66, 0.66), tilt * CF(-0.72, 0, 0), brass, metal).Shape = Enum.PartType.Cylinder
		gear(char, "UpperTorso", "Shell", V3(0.34, 0.5, 0.5), tilt * CF(0.78, 0, 0), shell, metal).Shape = Enum.PartType.Cylinder
		gear(char, "UpperTorso", "Shell", V3(0.3, 0.34, 0.34), tilt * CF(1.06, 0, 0), shell, metal).Shape = Enum.PartType.Cylinder
		gear(char, "UpperTorso", "Shell", V3(0.18, 0.2, 0.2), tilt * CF(1.26, 0, 0), brass, metal).Shape = Enum.PartType.Cylinder
		gear(char, "UpperTorso", "Shell", V3(0.07, 0.65, 0.65), tilt * CF(0.5, 0, 0), Color3.fromRGB(190, 40, 32), plastic).Shape = Enum.PartType.Cylinder
		for _, x in { -0.42, 0.24 } do
			gear(char, "UpperTorso", "Tape", V3(0.2, 0.7, 0.7), tilt * CF(x, 0, 0), tape, plastic).Shape = Enum.PartType.Cylinder
			gear(char, "UpperTorso", "Sling", V3(0.18, 2.1, 1.24), CF(x * 1.2, -0.05, 0) * CFrame.Angles(0, 0, 0.42), dark)
		end
		gear(char, "UpperTorso", "Fuse", V3(0.34, 0.5, 0.16), CF(-0.42, 0.56, -0.8), dark, plastic)
		gear(char, "UpperTorso", "Fuse", V3(0.24, 0.16, 0.05), CF(-0.42, 0.64, -0.9), Color3.fromRGB(150, 210, 120), Enum.Material.Neon)
		for i, c in { Color3.fromRGB(190, 40, 34), Color3.fromRGB(52, 92, 190), Color3.fromRGB(214, 184, 60) } do
			gear(char, "UpperTorso", "Wire", V3(0.05, 0.62, 0.05), CF(-0.5 + i * 0.1, 0.18, -1.06 - i * 0.05) * CFrame.Angles(0.5, 0, 0.25 * (i - 2)), c, plastic)
		end
	elseif class == "Jammer" then
		local level = char:GetAttribute("Level") or 1
		gear(char, "Head", "Visor", V3(1.06, 0.32, 0.24), CF(0, 0.12, -0.62), dark, plastic)
		for _, s in { -1, 1 } do
			gear(char, "Head", "VisorLens", V3(0.34, 0.22, 0.08), CF(s * 0.26, 0.12, -0.76), if level >= 2 then Color3.fromRGB(110, 255, 150) else Color3.fromRGB(90, 190, 255), Enum.Material.Neon)
		end
		gear(char, "Head", "Visor", V3(1.2, 0.12, 1.2), CF(0, 0.12, 0), dark, Enum.Material.Fabric)
		gear(char, "UpperTorso", "Station", V3(1.2, 1.3, 0.56), CF(0, 0, 1), Color3.fromRGB(70, 76, 60), metal)
		gear(char, "UpperTorso", "Station", V3(0.9, 0.16, 0.1), CF(0, 0.3, 1.31), dark, plastic)
		gear(char, "UpperTorso", "StationLamp", V3(0.08, 0.08, 0.06), CF(-0.36, 0.05, 1.3), Color3.fromRGB(120, 255, 120), Enum.Material.Neon)
		for i, x in { -0.46, -0.16, 0.16, 0.46 } do
			gear(char, "UpperTorso", "Horn", V3(0.07, 1.1 + i % 2 * 0.4, 0.07), CF(x, 1.15 + i % 2 * 0.2, 1), dark, metal)
		end
	end
end

local function lookOf(team: string, seed: number, outfit: string?)
	local bought = Skins.outfit(outfit)
	if bought and bought.Team == team then
		return bought, 1
	end
	local uniforms = Config.Teams[team].Uniforms
	local variant = seed % #uniforms + 1
	return uniforms[variant], variant
end

-- Снаряжение поверх тела. Вызывается заново, если бронежилет куплен уже после появления.
function Rig.dress(char: Model, team: string, vestId: string?, seed: number)
	for _, part in char:GetChildren() do
		if part:GetAttribute("Gear") then
			part:Destroy()
		end
	end
	local look, variant = lookOf(team, seed, char:GetAttribute("Outfit") :: string?)
	dressCamo(char, look)
	local vest = Weapons.vest(vestId)
	dressFace(char, team, look, variant)
	dressVest(char, team, look, vest)
	if vest and vest.Helmet then
		dressHelmet(char, team, look)
	end
	dressClass(char, team, look, char:GetAttribute("Class"))
end

--[[
	opts: Name, Team ("T"/"G"), Vest (id или nil), Seed (число — вариант формы)
]]
function Rig.build(opts): Model
	local look = lookOf(opts.Team, opts.Seed or 0, opts.Outfit)

	local char = Instance.new("Model")
	if opts.Outfit then
		char:SetAttribute("Outfit", opts.Outfit)
	end
	char:SetAttribute("Class", opts.Class)
	char:SetAttribute("Level", opts.Level)
	char.Name = opts.Name or "Боец"

	local colors = {
		HumanoidRootPart = look.Jacket,
		LowerTorso = look.Pants,
		UpperTorso = look.Jacket,
		Head = look.Mask,
		LeftUpperArm = look.Jacket,
		LeftLowerArm = look.Jacket,
		LeftHand = look.Gloves,
		RightUpperArm = look.Jacket,
		RightLowerArm = look.Jacket,
		RightHand = look.Gloves,
		LeftUpperLeg = look.Pants,
		LeftLowerLeg = look.Pants,
		LeftFoot = look.Boots,
		RightUpperLeg = look.Pants,
		RightLowerLeg = look.Pants,
		RightFoot = look.Boots,
	}

	for name, size in Rig.Sizes do
		local part = Instance.new("Part")
		part.Name = name
		part.Size = size
		part.Color = colors[name]
		part.Material = Enum.Material.Fabric
		part.TopSurface = Enum.SurfaceType.Smooth
		part.BottomSurface = Enum.SurfaceType.Smooth
		part.CanTouch = false
		part.CanCollide = name == "HumanoidRootPart" or name == "UpperTorso" or name == "LowerTorso" or name == "Head"
		if name == "HumanoidRootPart" then
			part.Transparency = 1
			part.CanQuery = false
		end
		part.Parent = char
	end
	char.PrimaryPart = char:FindFirstChild("HumanoidRootPart") :: BasePart

	for _, joint in Rig.Joints do
		local p0 = char:FindFirstChild(joint.P0) :: BasePart
		local p1 = char:FindFirstChild(joint.P1) :: BasePart
		p1.CFrame = p0.CFrame * joint.C0 * joint.C1:Inverse()
		local motor = Instance.new("Motor6D")
		motor.Name = joint.Name
		motor.Part0 = p0
		motor.Part1 = p1
		motor.C0 = joint.C0
		motor.C1 = joint.C1
		motor.Parent = p1
	end

	Rig.dress(char, opts.Team, opts.Vest, opts.Seed or 0)

	local hum = Instance.new("Humanoid")
	hum.RigType = Enum.HumanoidRigType.R15
	hum.HipHeight = 2
	hum.RequiresNeck = false
	hum.BreakJointsOnDeath = false
	hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	hum.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff
	hum.UseJumpPower = false
	hum.JumpHeight = Config.Move.JumpHeight
	hum.WalkSpeed = Config.Move.Run
	hum.AutoRotate = false
	hum.MaxSlopeAngle = 60
	hum.Parent = char

	return char
end

return Rig
