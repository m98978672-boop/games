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
	Commander = {shirt = Color3.fromRGB(128, 104, 52), trousers = Color3.fromRGB(88, 72, 42), boots = Color3.fromRGB(58, 38, 20), skin = Color3.fromRGB(198, 152, 112), gloves = Color3.fromRGB(104, 76, 38)},
	Medic = {shirt = Color3.fromRGB(164, 150, 110), trousers = Color3.fromRGB(114, 104, 80), boots = Color3.fromRGB(66, 48, 30), skin = Color3.fromRGB(212, 172, 132), gloves = Color3.fromRGB(126, 100, 66)},
	RTO = {shirt = Color3.fromRGB(44, 64, 76), trousers = Color3.fromRGB(36, 50, 62), boots = Color3.fromRGB(30, 28, 26), skin = Color3.fromRGB(176, 128, 92), gloves = Color3.fromRGB(30, 34, 36)},
	Assault = {shirt = Color3.fromRGB(42, 52, 28), trousers = Color3.fromRGB(32, 40, 22), boots = Color3.fromRGB(20, 18, 16), skin = Color3.fromRGB(188, 140, 102), gloves = Color3.fromRGB(22, 20, 18)},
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
	-- аватар нестандартный (не чистый R6/R15): ищем хосты по подстрокам и объёму,
	-- чтобы снаряжение всё равно приварилось к телу, а не висело в воздухе / не пропадало
	if key == "Head" then
		for _, d in ipairs(character:GetChildren()) do
			if d:IsA("BasePart") and d.Name ~= "HumanoidRootPart" and string.find(d.Name, "Head") then
				return d, d.Name
			end
		end
	elseif key == "Torso" or key == "Waist" then
		local best, bestVol
		for _, d in ipairs(character:GetChildren()) do
			if d:IsA("BasePart") and d.Name ~= "HumanoidRootPart" and not string.find(d.Name, "Head") then
				local v = d.Size.X * d.Size.Y * d.Size.Z
				if not bestVol or v > bestVol then best, bestVol = d, v end
			end
		end
		if best then return best, best.Name end
	elseif key == "LeftHand" or key == "RightHand" then
		local side = key == "LeftHand" and "Left" or "Right"
		for _, d in ipairs(character:GetChildren()) do
			if d:IsA("BasePart") and string.find(d.Name, side) and (string.find(d.Name, "Arm") or string.find(d.Name, "Hand")) then
				return d, d.Name
			end
		end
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
		if n == "Head" or n == "Neck" or string.find(n, "Head") then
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

local function addFace(character, folder, style)
	local head = character:FindFirstChild("Head")
	if not head then return end
	for _, d in ipairs(head:GetChildren()) do
		if d:IsA("Decal") or d.Name == "MorphFace" then d:Destroy() end
	end
	-- лицо рисуем прямо на передней грани головы (SurfaceGui): гарантированно на месте,
	-- не висит в воздухе и не тонет. В первом лице FPC его отключает вместе с головой.
	local sg = Instance.new("SurfaceGui")
	sg.Name = "MorphFace"
	sg.Face = Enum.NormalId.Front
	sg.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	sg.PixelsPerStud = 60
	sg.LightInfluence = 0.4
	sg.Parent = head
	local function box(name, size, pos, color, rot)
		local f = Instance.new("Frame")
		f.Name = name
		f.Size = size
		f.Position = pos
		f.AnchorPoint = Vector2.new(0.5, 0.5)
		f.BackgroundColor3 = color
		f.BackgroundTransparency = 0
		f.BorderSizePixel = 0
		f.Rotation = rot or 0
		f.Parent = sg
		return f
	end
	local white = Color3.fromRGB(238, 232, 212)
	local dark = Color3.fromRGB(16, 10, 7)
	box("EyeWhiteL", UDim2.fromScale(0.17, 0.13), UDim2.fromScale(0.32, 0.42), white)
	box("EyeWhiteR", UDim2.fromScale(0.17, 0.13), UDim2.fromScale(0.68, 0.42), white)
	box("EyeL", UDim2.fromScale(0.08, 0.09), UDim2.fromScale(0.32, 0.43), dark)
	box("EyeR", UDim2.fromScale(0.08, 0.09), UDim2.fromScale(0.68, 0.43), dark)
	box("BrowL", UDim2.fromScale(0.22, 0.045), UDim2.fromScale(0.32, 0.32), Color3.fromRGB(38, 26, 15), 14)
	box("BrowR", UDim2.fromScale(0.22, 0.045), UDim2.fromScale(0.68, 0.32), Color3.fromRGB(38, 26, 15), -14)
	box("Nose", UDim2.fromScale(0.07, 0.13), UDim2.fromScale(0.5, 0.56), style.skin:Lerp(Color3.new(0, 0, 0), 0.28))
	box("Mouth", UDim2.fromScale(0.3, 0.06), UDim2.fromScale(0.5, 0.74), Color3.fromRGB(70, 36, 28))
	-- уши по бокам головы: силуэт читается сбоку и в три четверти
	local sx, sy, sz = head.Size.X, head.Size.Y, head.Size.Z
	for i, side in ipairs({-1, 1}) do
		local ear = Instance.new("Part")
		ear.Name = i == 1 and "EarL" or "EarR"
		ear.Size = Vector3.new(0.1, sy * 0.24, sz * 0.34)
		ear.Material = Enum.Material.SmoothPlastic
		ear.Color = style.skin:Lerp(Color3.new(0, 0, 0), 0.12)
		ear.CanCollide = false
		ear.CanTouch = false
		ear.CanQuery = false
		ear.CastShadow = false
		ear.Massless = true
		ear.CFrame = head.CFrame * CFrame.new(side * (sx / 2 + 0.03), -sy * 0.02, 0)
		ear.Parent = folder
		local weld = Instance.new("WeldConstraint")
		weld.Part0 = head
		weld.Part1 = ear
		weld.Parent = ear
	end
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
	addFace(character, folder, style)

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
		local EXPECTED = {Torso = Vector3.new(2, 2, 1), UpperTorso = Vector3.new(2, 2, 1), LowerTorso = Vector3.new(2, 1, 1),
			["Left Arm"] = Vector3.new(1, 2, 1), ["Right Arm"] = Vector3.new(1, 2, 1),
			LeftHand = Vector3.new(1, 1, 1), RightHand = Vector3.new(1, 1, 1)}
		local exp = EXPECTED[hostName]
		if exp and offset and source:GetAttribute("AttachTo") ~= "Head" then
			local hs = host.Size
			local k = Vector3.new(hs.X / exp.X, hs.Y / exp.Y, hs.Z / exp.Z)
			local op = offset.Position
			offset = CFrame.new(op.X * k.X, op.Y * k.Y, op.Z * k.Z) * (offset - op)
			piece.Size = Vector3.new(piece.Size.X * k.X, piece.Size.Y * k.Y, piece.Size.Z * k.Z)
		end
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
