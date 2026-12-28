--!nonstrict
--[[
	SoldierMorphSystem — превращение стандартного аватара в солдата США 1968 года.
	Путь в Explorer: ServerScriptService/SoldierMorphSystem (ModuleScript)

	Что делает:
	* берёт набор снаряжения из ServerStorage/SoldierKits/<Role> (создан Builder'ом);
	* вешает каску/панаму/бронежилет/рацию/сумку на Head и UpperTorso (R6: Torso)
	  через WeldConstraint — части не падают, не мешают движению и не ломают Tool;
	* каждая деталь снаряжения: CanCollide = false, CanTouch = false, Massless = true,
	  CanQuery = false и атрибут HideInFirstPerson = true (клиент прячет их в 1-м лице);
	* красит тело по роли (оливковая форма, кожа, ботинки), убирает чужие шляпы;
	* НИКОГДА не удаляет Head/Neck/Torso и не пересоздаёт персонажа — морг
	  применяется к уже существующему R15/R6 персонажу, поэтому пистолет-Tool,
	  ползание и камера продолжают работать.

	Правило проекта: 100% официальный API (WeldConstraint, GetPivot, Attributes).
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))

local SoldierMorphSystem = {}

local KIT_BY_ROLE = {
	Commander = "Soldier_Commander",
	Medic = "Soldier_Medic",
	RTO = "Soldier_RTO",
	Assault = "Soldier_Assault",
}

-- Палитра формы: слегка разные оттенки, чтобы бойцы отличались в темноте.
local PALETTE = {
	Commander = {
		skin = Color3.fromRGB(126, 92, 64),
		shirt = Color3.fromRGB(78, 84, 56),
		pants = Color3.fromRGB(64, 70, 46),
	},
	Medic = {
		skin = Color3.fromRGB(132, 100, 72),
		shirt = Color3.fromRGB(86, 92, 62),
		pants = Color3.fromRGB(70, 76, 50),
	},
	RTO = {
		skin = Color3.fromRGB(118, 86, 60),
		shirt = Color3.fromRGB(72, 80, 54),
		pants = Color3.fromRGB(58, 64, 44),
	},
	Assault = {
		skin = Color3.fromRGB(120, 88, 62),
		shirt = Color3.fromRGB(70, 76, 48),
		pants = Color3.fromRGB(56, 62, 40),
	},
}

local RIG_PART_NAMES = {
	"Head",
	"UpperTorso",
	"LowerTorso",
	"Torso",
	"LeftUpperArm",
	"RightUpperArm",
	"LeftLowerArm",
	"RightLowerArm",
	"Left Arm",
	"Right Arm",
	"LeftUpperLeg",
	"RightUpperLeg",
	"LeftLowerLeg",
	"RightLowerLeg",
	"Left Leg",
	"Right Leg",
}

-- ===========================================================================
-- СЛУЖЕБНОЕ
-- ===========================================================================
local function getKitFolder()
	local folder = ServerStorage:FindFirstChild("SoldierKits")
	if not folder then
		warn("[SoldierMorph] нет ServerStorage/SoldierKits — запусти Builder.luau")
	end
	return folder
end

local function findBodyPart(character, name)
	local direct = character:FindFirstChild(name)
	if direct and direct:IsA("BasePart") then
		return direct
	end
	-- R6: у набора MountTo = "UpperTorso", но тело называется Torso.
	if name == "UpperTorso" then
		local torso = character:FindFirstChild("Torso")
		if torso and torso:IsA("BasePart") then
			return torso
		end
	end
	return nil
end

local function weldTo(part, bodyPart)
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = bodyPart
	weld.Part1 = part
	weld.Parent = part
	return weld
end

--- Красит тело и убирает чужие аксессуары (шляпы, рюкзаки) — они лезут в кадр.
local function dressBody(character, role)
	local palette = PALETTE[role] or PALETTE.Assault

	for _, child in ipairs(character:GetChildren()) do
		if child:IsA("Accessory") or child:IsA("Hat") then
			local handle = child:FindFirstChild("Handle")
			local isOurKit = handle ~= nil and handle:GetAttribute("SoldierKit") == true
			if not isOurKit then
				child:Destroy()
			end
		elseif child:IsA("Shirt") or child:IsA("Pants") or child:IsA("ShirtGraphic") then
			-- Стандартная одежда аватара перекрывает камуфляж — убираем.
			child:Destroy()
		end
	end

	for _, partName in ipairs(RIG_PART_NAMES) do
		local bodyPart = character:FindFirstChild(partName)
		if bodyPart and bodyPart:IsA("BasePart") then
			if partName == "Head" then
				bodyPart.Color = palette.skin
			elseif partName:find("Leg") then
				bodyPart.Color = palette.pants
			elseif partName:find("Arm") then
				bodyPart.Color = palette.shirt
			else
				bodyPart.Color = palette.shirt
			end
			bodyPart.Material = Enum.Material.Ground
		end
	end

	-- Шея/лицо: убираем стандартное «лицо» Roblox, ставим затемнённый вариант.
	local head = character:FindFirstChild("Head")
	if head then
		for _, child in ipairs(head:GetChildren()) do
			if child:IsA("Decal") then
				child.Transparency = 0.35
			end
		end
	end
end

--- Снимает ранее надетое снаряжение (идемпотентность при повторном морфе).
function SoldierMorphSystem.Clear(character)
	if not character then
		return
	end
	for _, child in ipairs(character:GetChildren()) do
		if child:GetAttribute("SoldierKit") == true then
			child:Destroy()
		end
	end
end

--- Вешает один набор снаряжения (Mount_Head / Mount_UpperTorso) на персонажа.
local function applyKit(character, kitTemplate, role)
	local kitName = kitTemplate.Name
	local worn = 0

	for _, mount in ipairs(kitTemplate:GetChildren()) do
		if mount:IsA("Model") then
			local bodyPartName = mount:GetAttribute("MountTo") or "UpperTorso"
			local bodyPart = findBodyPart(character, bodyPartName)
			if bodyPart then
				local clone = mount:Clone()
				clone.Name = "Kit_" .. mount.Name
				clone:SetAttribute("SoldierKit", true)
				clone:SetAttribute("Role", role)

				for _, gear in ipairs(clone:GetChildren()) do
					if gear:IsA("BasePart") then
						-- Ключевой момент: снаряжение не должно ломать персонажа и Tool.
						gear.Anchored = false
						gear.CanCollide = false
						gear.CanTouch = false
						gear.CanQuery = false
						gear.Massless = true
						gear.CastShadow = true
						gear:SetAttribute("HideInFirstPerson", true)
						gear:SetAttribute("SoldierKit", true)
						gear.CFrame = bodyPart.CFrame * gear.CFrame
						weldTo(gear, bodyPart)
						worn += 1
					end
				end

				clone.Parent = character
			end
		end
	end

	return worn, kitName
end

--- Основная точка входа.
--- Возвращает: true, "<role>" — морф применён; false, "<причина>" — нет.
function SoldierMorphSystem.Apply(player, character, role)
	if not character or not character.Parent then
		return false, "нет персонажа"
	end

	local folder = getKitFolder()
	if not folder then
		return false, "нет ServerStorage/SoldierKits"
	end

	role = role or (player and player:GetAttribute(GameConfig.Attributes.Role)) or "Assault"
	local kitName = KIT_BY_ROLE[role] or KIT_BY_ROLE.Assault
	local template = folder:FindFirstChild(kitName)
	if not template then
		return false, "нет набора " .. kitName
	end

	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if not humanoid then
		humanoid = character:WaitForChild("Humanoid", 10)
	end
	if not humanoid then
		return false, "нет Humanoid"
	end

	-- На первом кадре CharacterAdded части тела могут ещё не доехать.
	if not character:FindFirstChild("Head") then
		character:WaitForChild("Head", 5)
	end
	if not character:FindFirstChild("UpperTorso") and not character:FindFirstChild("Torso") then
		character:WaitForChild("HumanoidRootPart", 5)
	end

	SoldierMorphSystem.Clear(character)
	dressBody(character, role)
	local worn, appliedName = applyKit(character, template, role)

	if player then
		player:SetAttribute(GameConfig.Attributes.Role, role)
	end
	character:SetAttribute(GameConfig.Attributes.Role, role)
	character:SetAttribute("MorphKit", appliedName)

	if worn == 0 then
		warn("[SoldierMorph] набор " .. kitName .. " не дал ни одной детали (нет Head/UpperTorso?)")
	end
	return true, role
end

--- Роль по номеру слота отряда (1..4).
function SoldierMorphSystem.GetRoleForSlot(slot)
	return GameConfig.Roles[math.clamp(tonumber(slot) or 1, 1, 4)] or "Assault"
end

--- Все роли в порядке слотов.
function SoldierMorphSystem.GetRoleNames()
	local names = {}
	for slot = 1, 4 do
		table.insert(names, SoldierMorphSystem.GetRoleForSlot(slot))
	end
	return names
end

return SoldierMorphSystem
