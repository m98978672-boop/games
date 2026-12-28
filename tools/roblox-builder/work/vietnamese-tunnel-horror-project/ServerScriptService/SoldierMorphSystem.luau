-- ServerScriptService/SoldierMorphSystem (ModuleScript)
-- Head и Neck не удаляются никогда: мы только красим тело и навешиваем снаряжение.
local ServerStorage = game:GetService("ServerStorage")

local Soldiers = ServerStorage:WaitForChild("Soldiers")

local OLIVE = Color3.fromRGB(78, 86, 52)
local TROUSERS = Color3.fromRGB(58, 64, 40)
local BOOTS = Color3.fromRGB(30, 24, 18)
local SKIN = Color3.fromRGB(190, 142, 104)

-- форма красит тело ПОД КЛАСС: силуэт/знаки даёт шаблон в ServerStorage/Soldiers,
-- а цвет формы, ботинок и кожи различает классы даже без снаряжения
local ROLE_STYLES = {
	Commander = {shirt = Color3.fromRGB(96, 84, 54), trousers = Color3.fromRGB(66, 58, 38), boots = Color3.fromRGB(52, 36, 22), skin = Color3.fromRGB(196, 150, 110), gloves = Color3.fromRGB(64, 46, 28)},
	Medic = {shirt = Color3.fromRGB(126, 118, 90), trousers = Color3.fromRGB(88, 84, 64), boots = Color3.fromRGB(60, 44, 28), skin = Color3.fromRGB(210, 170, 130), gloves = Color3.fromRGB(70, 52, 32)},
	RTO = {shirt = Color3.fromRGB(64, 78, 64), trousers = Color3.fromRGB(50, 60, 48), boots = Color3.fromRGB(34, 30, 24), skin = Color3.fromRGB(176, 128, 92), gloves = Color3.fromRGB(38, 36, 30)},
	Assault = {shirt = Color3.fromRGB(56, 64, 40), trousers = Color3.fromRGB(44, 50, 32), boots = Color3.fromRGB(24, 22, 18), skin = Color3.fromRGB(188, 140, 102), gloves = Color3.fromRGB(28, 26, 22)},
}
local DEFAULT_STYLE = {shirt = OLIVE, trousers = TROUSERS, boots = BOOTS, skin = SKIN, gloves = Color3.fromRGB(48, 38, 26)}

local SoldierMorphSystem = {}

local function resolve(character, key)
	local names = {
		Head = {"Head"},
		Torso = {"UpperTorso", "Torso"},
		Waist = {"LowerTorso", "Torso"},
		LeftHand = {"LeftHand", "Left Arm"},
		RightHand = {"RightHand", "Right Arm"},
	}
	for _, name in ipairs(names[key] or {}) do
		local found = character:FindFirstChild(name)
		if found then return found, name end
	end
	return nil
end

local function paint(character, rolled, style)
	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Accessory") or child:IsA("Shirt") or child:IsA("Pants") or child:IsA("ShirtGraphic") or child:IsA("BodyColors") then
			child:Destroy()
		end
	end
	for _, d in ipairs(character:GetChildren()) do
		if not d:IsA("BasePart") or d.Name == "HumanoidRootPart" then continue end
		local n = d.Name
		local color
		if n == "Head" or n == "Neck" then
			color = style.skin
		elseif string.find(n, "Hand") then
			color = style.gloves -- кисти всегда в перчатках; R6-рука красится ниже как рукав
		elseif rolled and string.find(n, "LowerArm") then
			color = style.skin -- засученные рукава R15: предплечье голое
		elseif string.find(n, "Foot") then
			color = style.boots
		elseif string.find(n, "Leg") or n == "LowerTorso" then
			color = style.trousers
		else
			color = style.shirt
		end
		d.Color = color
		if n ~= "Head" then
			d.Material = Enum.Material.Fabric
			if d:IsA("MeshPart") then d.TextureID = "" end
			local appearance = d:FindFirstChildOfClass("SurfaceAppearance")
			if appearance then appearance:Destroy() end
		end
	end
end

local function addFace(character, folder)
	local head = character:FindFirstChild("Head")
	if not head then return end
	for _, d in ipairs(head:GetChildren()) do
		if d:IsA("Decal") then d:Destroy() end
	end
	local sx, sy, sz = head.Size.X, head.Size.Y, head.Size.Z
	local function piece(name, size, offset, color, rotZ)
		local part = Instance.new("Part")
		part.Name = name
		part.Size = size
		part.Material = Enum.Material.SmoothPlastic
		part.Color = color
		part.CanCollide = false
		part.CanTouch = false
		part.CanQuery = false
		part.CastShadow = false
		part.Massless = true
		part.Anchored = false
		local cf = CFrame.new(offset) * CFrame.Angles(0, 0, rotZ or 0)
		part.CFrame = head.CFrame * cf
		part.Parent = folder
		local weld = Instance.new("WeldConstraint")
		weld.Part0 = head
		weld.Part1 = part
		weld.Parent = part
	end
	-- детали утоплены в голову наполовину и выступают наружу: лицо не висит в воздухе и не тонет в каске
	local z = -sz / 2
	local white, dark = Color3.fromRGB(240, 234, 216), Color3.fromRGB(14, 9, 6)
	piece("EyeWhiteL", Vector3.new(sx * 0.28, sy * 0.2, 0.1), Vector3.new(-sx * 0.23, sy * 0.06, z - 0.01), white)
	piece("EyeWhiteR", Vector3.new(sx * 0.28, sy * 0.2, 0.1), Vector3.new(sx * 0.23, sy * 0.06, z - 0.01), white)
	piece("EyeL", Vector3.new(sx * 0.14, sy * 0.17, 0.11), Vector3.new(-sx * 0.23, sy * 0.06, z - 0.045), dark)
	piece("EyeR", Vector3.new(sx * 0.14, sy * 0.17, 0.11), Vector3.new(sx * 0.23, sy * 0.06, z - 0.045), dark)
	piece("BrowL", Vector3.new(sx * 0.34, sy * 0.09, 0.1), Vector3.new(-sx * 0.23, sy * 0.23, z - 0.03), Color3.fromRGB(36, 24, 14), math.rad(16))
	piece("BrowR", Vector3.new(sx * 0.34, sy * 0.09, 0.1), Vector3.new(sx * 0.23, sy * 0.23, z - 0.03), Color3.fromRGB(36, 24, 14), -math.rad(16))
	piece("Nose", Vector3.new(sx * 0.13, sy * 0.19, 0.15), Vector3.new(0, -sy * 0.09, z - 0.04), Color3.fromRGB(168, 122, 90))
	piece("Mouth", Vector3.new(sx * 0.4, sy * 0.11, 0.1), Vector3.new(0, -sy * 0.3, z - 0.02), Color3.fromRGB(72, 36, 28))
end

function SoldierMorphSystem.Apply(character, roleId)
	local template = Soldiers:FindFirstChild(roleId)
	if not template then
		warn("[SoldierMorph] нет модели", roleId)
		return
	end
	local old = character:FindFirstChild("SoldierGear")
	if old then old:Destroy() end

	local style = ROLE_STYLES[roleId] or DEFAULT_STYLE
	paint(character, template:GetAttribute("RolledSleeves"), style)

	local folder = Instance.new("Folder")
	folder.Name = "SoldierGear"
	folder.Parent = character
	addFace(character, folder) -- лицо из геометрии: видно в третьем лице, в первом скрыто FPC

	for _, source in ipairs(template:GetChildren()) do
		local host, hostName = resolve(character, source:GetAttribute("AttachTo"))
		if not host then continue end
		local offset = source:GetAttribute("Offset")
		-- R6: торс и руки одна часть, смещаем пояс и перчатки
		if hostName == "Torso" and source:GetAttribute("AttachTo") == "Waist" then
			offset = CFrame.new(0, -0.9, 0) * offset
		elseif hostName == "Left Arm" or hostName == "Right Arm" then
			offset = CFrame.new(0, -0.9, 0) * offset
		elseif hostName == "LowerTorso" and offset then
			offset = CFrame.new(0, 0.95, 0) * offset -- R15: центр LowerTorso на ~1 stud ниже R6-торса
		end
		local piece = source:Clone()
		piece.CanCollide = false
		piece.CanTouch = false
		piece.CanQuery = false
		piece.Massless = true
		if (hostName == "LeftHand" or hostName == "RightHand")
			and (string.sub(piece.Name, 1, 5) == "Glove" or string.sub(piece.Name, 1, 6) == "Bracer") then
			piece.Size = Vector3.new(0.58, 0.42, 0.58) -- R15-кисть меньше R6-руки: не кубы-кулаки
		end
		-- головные детали (каска, кресты, наушники) масштабируем под РЕАЛЬНУЮ голову:
		-- шаблоны рисовались под голову 1.2³, у R6 голова 2×1×1 — без масштаба каска тонет в ней шаром
		if source:GetAttribute("AttachTo") == "Head" and offset then
			local hs = host.Size
			local k = Vector3.new(hs.X / 1.2, hs.Y / 1.2, hs.Z / 1.2)
			local op = offset.Position
			offset = CFrame.new(op.X * k.X, op.Y * k.Y, op.Z * k.Z) * (offset - op)
			piece.Size = Vector3.new(piece.Size.X * k.X, piece.Size.Y * k.Y, piece.Size.Z * k.Z)
		end
		piece.CFrame = host.CFrame * offset
		piece:SetAttribute("Gear", true)
		piece.Anchored = false
		piece.Parent = folder
		local weld = Instance.new("WeldConstraint")
		weld.Part0 = host
		weld.Part1 = piece
		weld.Parent = piece
	end
end

return SoldierMorphSystem
