-- ServerScriptService/SoldierMorphSystem (ModuleScript)
-- Head и Neck не удаляются никогда: мы только красим тело и навешиваем снаряжение.
local ServerStorage = game:GetService("ServerStorage")

local Soldiers = ServerStorage:WaitForChild("Soldiers")

local OLIVE = Color3.fromRGB(78, 86, 52)
local TROUSERS = Color3.fromRGB(58, 64, 40)
local BOOTS = Color3.fromRGB(30, 24, 18)
local SKIN = Color3.fromRGB(190, 142, 104)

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

local function paint(character, rolled)
	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Accessory") or child:IsA("Shirt") or child:IsA("Pants") or child:IsA("ShirtGraphic") or child:IsA("BodyColors") then
			child:Destroy()
		end
	end
	for _, d in ipairs(character:GetChildren()) do
		if not d:IsA("BasePart") or d.Name == "HumanoidRootPart" then continue end
		local n = d.Name
		local color
		if n == "Head" then
			color = SKIN
		elseif string.find(n, "Hand") or (rolled and string.find(n, "LowerArm")) then
			-- R6: вся рука одной деталью — красим её в цвет рубашки (рукав), голыми остаются только кисти R15
			color = SKIN
		elseif string.find(n, "Foot") then
			color = BOOTS
		elseif string.find(n, "Leg") or n == "LowerTorso" then
			color = TROUSERS
		else
			color = OLIVE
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

local function ensureFace(character)
	local head = character:FindFirstChild("Head")
	if not head or head:FindFirstChildOfClass("Decal") then return end
	local decal = Instance.new("Decal")
	decal.Name = "face"
	decal.Texture = "rbxasset://textures/face.png"
	decal.Face = Enum.NormalId.Front
	decal.Transparency = 0.1
	decal.Parent = head
end

function SoldierMorphSystem.Apply(character, roleId)
	local template = Soldiers:FindFirstChild(roleId)
	if not template then
		warn("[SoldierMorph] нет модели", roleId)
		return
	end
	local old = character:FindFirstChild("SoldierGear")
	if old then old:Destroy() end

	paint(character, template:GetAttribute("RolledSleeves"))
	ensureFace(character)

	local folder = Instance.new("Folder")
	folder.Name = "SoldierGear"
	folder.Parent = character

	for _, source in ipairs(template:GetChildren()) do
		local host, hostName = resolve(character, source:GetAttribute("AttachTo"))
		if not host then continue end
		local offset = source:GetAttribute("Offset")
		-- R6: торс и руки одна часть, смещаем пояс и перчатки
		if hostName == "Torso" and source:GetAttribute("AttachTo") == "Waist" then
			offset = CFrame.new(0, -0.9, 0) * offset
		elseif hostName == "Left Arm" or hostName == "Right Arm" then
			offset = CFrame.new(0, -0.9, 0) * offset
		end
		local piece = source:Clone()
		piece.CanCollide = false
		piece.CanTouch = false
		piece.CanQuery = false
		piece.Massless = true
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
