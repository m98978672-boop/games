--[[
	ТУННЕЛИ КУТИ 1968 — СБОРЩИК МИРА
	Вставить целиком в Command Bar (View -> Command Bar) в режиме РЕДАКТИРОВАНИЯ (не Play) и нажать Enter.
	Повторный запуск безопасен: мир и UI пересоздаются, код в существующих скриптах не трогается.
]]

local RunService = game:GetService("RunService")
if RunService:IsRunning() then print("[Сборщик] Запуск в Play: мир собирается в рантайме") end

local RS = game:GetService("ReplicatedStorage")
local SS = game:GetService("ServerStorage")
local SSS = game:GetService("ServerScriptService")
local SG = game:GetService("StarterGui")
local SP = game:GetService("StarterPlayer")
local Lighting = game:GetService("Lighting")
local CHS = game:GetService("ChangeHistoryService")

local V = Vector3.new
local CF = CFrame.new
local rgb = Color3.fromRGB
local M = Enum.Material
local rad = math.rad
local function ANG(x, y, z) return CFrame.Angles(rad(x), rad(y), rad(z)) end
local rng = Random.new(1968)

---------------------------------------------------------------- БАЗОВЫЕ ПОМОЩНИКИ
local function new(class, props, parent)
	local o = Instance.new(class)
	for k, v in pairs(props or {}) do o[k] = v end
	o.Parent = parent
	return o
end

local function wipe(parent, name)
	for _, c in ipairs(parent:GetChildren()) do
		if c.Name == name then c:Destroy() end
	end
end

local function folder(parent, name)
	wipe(parent, name)
	return new("Folder", {Name = name}, parent)
end

local function part(parent, name, size, cf, mat, color, props)
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Size = size
	p.CFrame = cf
	p.Material = mat or M.Ground
	p.Color = color or rgb(70, 55, 40)
	for k, v in pairs(props or {}) do p[k] = v end
	p.Parent = parent
	return p
end

-- декор: не мешает ходить и не ловит пули
local function deco(parent, name, size, cf, mat, color, props)
	local p = part(parent, name, size, cf, mat, color, props)
	p.CanCollide = false
	p.CanTouch = false
	p.CanQuery = false
	for k, v in pairs(props or {}) do p[k] = v end -- явные свойства важнее значений по умолчанию
	return p
end

local function marker(parent, name, cf, attrs)
	local p = deco(parent, name, V(1, 0.2, 1), cf, M.Ground, rgb(0, 0, 0), {Transparency = 1, CastShadow = false})
	for k, v in pairs(attrs or {}) do p:SetAttribute(k, v) end
	return p
end

local function sphereMesh(p)
	new("SpecialMesh", {MeshType = Enum.MeshType.Sphere}, p)
	return p
end

local function pointLight(p, color, range, brightness, shadows)
	return new("PointLight", {Color = color, Range = range, Brightness = brightness, Shadows = shadows or false}, p)
end

local function prompt(p, action, object, itemId, hold)
	local pp = new("ProximityPrompt", {
		ActionText = action, ObjectText = object, HoldDuration = hold or 0,
		MaxActivationDistance = 7, RequiresLineOfSight = false,
	}, p)
	pp:SetAttribute("ItemId", itemId)
	return pp
end

local function surfaceText(p, face, text, color, font)
	local sg = new("SurfaceGui", {Face = face, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, PixelsPerStud = 40, LightInfluence = 1}, p)
	return new("TextLabel", {
		Name = "Label", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Text = text,
		TextColor3 = color or rgb(230, 225, 200), TextScaled = true, Font = font or Enum.Font.SpecialElite,
	}, sg)
end

-- приварить все части модели к root (вызывать, пока модель в Workspace)
local function weldAll(model, root)
	for _, d in ipairs(model:GetDescendants()) do
		if d:IsA("BasePart") and d ~= root then
			d.Anchored = false
			new("WeldConstraint", {Part0 = root, Part1 = d}, d)
		end
	end
end

---------------------------------------------------------------- ОСВЕЩЕНИЕ
do
	pcall(function() Lighting.Technology = Enum.Technology.ShadowMap end)
	pcall(function() Lighting.LightingStyle = Enum.LightingStyle.Soft end) -- замена ShadowMap в новом освещении
	pcall(function() Lighting.PrioritizeLightingQuality = true end)
	Lighting.Brightness = 0.15
	Lighting.Ambient = rgb(6, 7, 6)
	Lighting.OutdoorAmbient = rgb(22, 27, 32)
	Lighting.ClockTime = 0
	Lighting.GlobalShadows = true
	Lighting.EnvironmentDiffuseScale = 0
	Lighting.EnvironmentSpecularScale = 0
	Lighting.FogColor = rgb(0, 0, 0)
	Lighting.FogStart = 20
	Lighting.FogEnd = 400
	for _, c in ipairs(Lighting:GetChildren()) do
		if c:IsA("Atmosphere") or c:IsA("ColorCorrectionEffect") then c:Destroy() end
	end
	new("Atmosphere", {Density = 0.38, Offset = 0, Color = rgb(34, 42, 36), Decay = rgb(10, 14, 10), Glare = 0, Haze = 2}, Lighting)
	new("ColorCorrectionEffect", {Name = "HorrorGrade", Saturation = -0.3, Contrast = 0.15, TintColor = rgb(214, 222, 188)}, Lighting)
end

---------------------------------------------------------------- REMOTES / BINDABLES
do
	local remotes = folder(RS, "Remotes")
	for _, n in ipairs({
		"CrawlState", "PistolFire", "PistolFX", "DryFire", "FlashlightToggle", "PlaceMark", "Heal",
		"MapData", "Notify", "PlaySound", "CameraShake",
		-- используются во 2-й части
		"LobbyRequest", "LobbyUpdate", "Jumpscare", "ShowEnding",
	}) do
		new("RemoteEvent", {Name = n}, remotes)
	end
	local bind = folder(SS, "Bindables")
	for _, n in ipairs({"DeploySquad", "NoiseEvent", "ShootableHit", "ItemCollected"}) do
		new("BindableEvent", {Name = n}, bind)
	end
end

---------------------------------------------------------------- ПРЕДМЕТЫ (ServerStorage/Items)
local Items = folder(SS, "Items")

local function itemModel(name, itemId, action, label, rootSize, mat, color, hold)
	local m = new("Model", {Name = name}, Items)
	local root = deco(m, "Root", rootSize, CF(0, rootSize.Y / 2, 0), mat, color, {CanQuery = true})
	m.PrimaryPart = root
	m.WorldPivot = CF()
	root.PivotOffset = CF(0, -rootSize.Y / 2, 0)
	if itemId then prompt(root, action, label, itemId, hold) end
	return m, root
end

do
	local m, r = itemModel("RustKey_Crowbar", "RustKey_Crowbar", "Взять", "Ржавый ключ-монтировка", V(0.25, 0.2, 2.6), M.CorrodedMetal, rgb(120, 70, 35))
	deco(m, "Hook", V(0.25, 0.2, 0.7), CF(0.3, 0.1, -1.2) * ANG(0, 55, 0), M.CorrodedMetal, r.Color)
	deco(m, "Ring", V(0.8, 0.15, 0.5), CF(0, 0.1, 1.35), M.CorrodedMetal, rgb(150, 110, 50))
	m:SetAttribute("Objective", "Ключ")

	m = itemModel("AmmoBox", "AmmoBox", "Взять", "Патроны .45 ACP", V(1.1, 0.6, 0.6), M.CorrodedMetal, rgb(70, 78, 45))
	deco(m, "Stripe", V(1.12, 0.1, 0.62), CF(0, 0.45, 0), M.Metal, rgb(190, 160, 60))

	m = itemModel("BatteryPickup", "BatteryPickup", "Взять", "Батарея BA-30", V(0.45, 0.8, 0.45), M.Metal, rgb(150, 120, 50))
	deco(m, "Cap", V(0.2, 0.15, 0.2), CF(0, 0.87, 0), M.Metal, rgb(180, 180, 170))

	m = itemModel("Intel_Documents", "Intel_Documents", "Забрать", "Разведданные", V(1.4, 0.25, 1.1), M.Fabric, rgb(140, 120, 80), 1)
	deco(m, "Paper", V(1.1, 0.06, 0.85), CF(0.08, 0.29, 0.05) * ANG(0, 8, 0), M.Fabric, rgb(205, 195, 160))
	deco(m, "Stamp", V(0.35, 0.02, 0.2), CF(0.2, 0.33, 0.1), M.Fabric, rgb(120, 25, 20))
	m:SetAttribute("Objective", "Разведданные")

	m = itemModel("OldPaperMap_Pickup", "OldPaperMap", "Взять", "Старая карта", V(1.6, 0.08, 1.2), M.Fabric, rgb(170, 148, 102), 0.5)
	deco(m, "Line1", V(1.2, 0.02, 0.06), CF(0, 0.1, -0.2) * ANG(0, 20, 0), M.Fabric, rgb(60, 40, 25))
	deco(m, "Line2", V(0.06, 0.02, 0.8), CF(0.3, 0.1, 0.1), M.Fabric, rgb(60, 40, 25))
	m:SetAttribute("Objective", "Карта")

	for i = 1, 3 do
		m = itemModel("RitualNote_" .. i, "RitualNote_" .. i, "Прочитать", "Ритуальная записка " .. i .. "/3", V(0.9, 0.06, 1.1), M.Fabric, rgb(180, 160, 120), 0.8)
		deco(m, "Sigil", V(0.4, 0.02, 0.4), CF(0, 0.08, 0) * ANG(0, 45, 0), M.Fabric, rgb(90, 10, 10))
		m:SetAttribute("Objective", "Записка")
	end

	m = itemModel("Explosives_C4", "Explosives_C4", "Взять", "Взрывчатка C4", V(1.6, 0.7, 0.9), M.Fabric, rgb(72, 76, 48), 1)
	for i = -1, 1 do deco(m, "Block", V(0.4, 0.25, 0.8), CF(i * 0.5, 0.82, 0), M.Sand, rgb(190, 180, 140)) end
	deco(m, "Wire", V(1.3, 0.08, 0.08), CF(0, 1, 0), M.Metal, rgb(150, 30, 20))
	m:SetAttribute("Objective", "C4")

	m = itemModel("SectorValve", "SectorValve", "Крутить", "Ржавый вентиль", V(0.5, 3, 0.5), M.CorrodedMetal, rgb(100, 60, 35), 3)
	for i = 0, 7 do
		local a = i * math.pi / 4
		deco(m, "Rim", V(0.75, 0.2, 0.2), CF(math.cos(a) * 0.9, 3 + math.sin(a) * 0.9, -0.3) * CFrame.Angles(0, 0, a + math.pi / 2), M.CorrodedMetal, rgb(140, 45, 30))
	end
	deco(m, "SpokeA", V(1.8, 0.15, 0.15), CF(0, 3, -0.3), M.CorrodedMetal, rgb(140, 45, 30))
	deco(m, "SpokeB", V(0.15, 1.8, 0.15), CF(0, 3, -0.3), M.CorrodedMetal, rgb(140, 45, 30))
	m:SetAttribute("Objective", "Вентиль")

	local heart, hr = itemModel("CursedHeart", nil, nil, nil, V(1.3, 1.5, 1.1), M.Slate, rgb(80, 8, 8))
	sphereMesh(hr)
	hr:SetAttribute("Shootable", "CursedHeart")
	pointLight(hr, rgb(190, 10, 10), 10, 1.2)
	for i = 1, 6 do
		deco(heart, "Vein", V(0.12, 1.2, 0.12), CF(rng:NextNumber(-0.6, 0.6), rng:NextNumber(0.4, 1.3), rng:NextNumber(-0.5, 0.5)) * ANG(rng:NextInteger(-60, 60), 0, rng:NextInteger(-60, 60)), M.Slate, rgb(40, 0, 0))
	end

	m = itemModel("Radio", "ExtractionRadio", "Вызвать вертолёт", "Рация", V(1.6, 1.4, 0.8), M.Metal, rgb(68, 74, 48), 3)
	deco(m, "Antenna", V(0.08, 2.4, 0.08), CF(0.6, 2.6, 0), M.Metal, rgb(30, 30, 30))
	deco(m, "Dial", V(0.35, 0.35, 0.05), CF(-0.3, 1, -0.43), M.Metal, rgb(200, 190, 150))
end

local function putItem(name, parent, cf)
	local c = Items[name]:Clone()
	c:PivotTo(cf)
	c.Parent = parent
	return c
end

---------------------------------------------------------------- ИНСТРУМЕНТЫ (ServerStorage/Tools)
do
	local Tools = folder(SS, "Tools")
	local function tool(name, tip, handleSize, mat, color)
		local t = new("Tool", {Name = name, ToolTip = tip, CanBeDropped = false, RequiresHandle = true}, nil)
		local h = part(t, "Handle", handleSize, CF(0, 50, 0), mat, color)
		h.Anchored = false
		t.Parent = workspace
		h.Anchored = true -- чтобы не упал во время сборки
		return t, h
	end
	local function add(t, h, name, size, offset, mat, color)
		local p = part(t, name, size, h.CFrame * offset, mat, color)
		return p
	end
	local function cyl(t, h, name, d, len, offset, mat, color)
		local p = add(t, h, name, V(d, d, len), offset * ANG(90, 0, 0), mat, color)
		new("SpecialMesh", {MeshType = Enum.MeshType.Cylinder}, p)
		return p
	end
	local function finish(t, h)
		for _, d in ipairs(t:GetChildren()) do
			if d:IsA("BasePart") then
				d.CanCollide = false
				d.CanTouch = false
				d.CanQuery = false
				d.Massless = true
				if d ~= h then
					d.Anchored = false
					new("WeldConstraint", {Part0 = h, Part1 = d}, d)
				end
			end
		end
		h.Anchored = false
		t.Parent = Tools
	end

	local black, steel = rgb(32, 32, 34), rgb(78, 78, 80)
	local t, h = tool("Pistol", "M1911", V(0.28, 0.8, 0.35), M.WoodPlanks, rgb(82, 48, 28))
	add(t, h, "Slide", V(0.3, 0.3, 1.25), CF(0, 0.48, -0.42), M.Metal, steel)
	add(t, h, "SlideRib", V(0.1, 0.06, 1.1), CF(0, 0.65, -0.42), M.Metal, black)
	add(t, h, "Frame", V(0.26, 0.14, 0.95), CF(0, 0.28, -0.3), M.Metal, black)
	add(t, h, "TriggerGuard", V(0.08, 0.05, 0.42), CF(0, 0.02, -0.35), M.Metal, black)
	add(t, h, "Trigger", V(0.06, 0.2, 0.08), CF(0, 0.14, -0.3) * ANG(25, 0, 0), M.Metal, steel)
	add(t, h, "Hammer", V(0.12, 0.24, 0.18), CF(0, 0.62, 0.3) * ANG(20, 0, 0), M.Metal, black)
	add(t, h, "Sight", V(0.06, 0.1, 0.08), CF(0, 0.67, -0.98), M.Metal, black)
	add(t, h, "RearSightL", V(0.07, 0.12, 0.07), CF(-0.09, 0.68, 0.14), M.Metal, black)
	add(t, h, "RearSightR", V(0.07, 0.12, 0.07), CF(0.09, 0.68, 0.14), M.Metal, black)
	add(t, h, "GripPanelL", V(0.06, 0.62, 0.3), CF(-0.17, -0.05, 0.08), M.Wood, rgb(112, 70, 38))
	add(t, h, "GripPanelR", V(0.06, 0.62, 0.3), CF(0.17, -0.05, 0.08), M.Wood, rgb(112, 70, 38))
	add(t, h, "MagBase", V(0.3, 0.1, 0.38), CF(0, -0.42, 0.12), M.Metal, black)
	cyl(t, h, "Barrel", 0.17, 0.5, CF(0, 0.5, -1.18), M.Metal, rgb(52, 52, 56))
	cyl(t, h, "MuzzleRing", 0.23, 0.12, CF(0, 0.5, -1.36), M.Metal, black)
	new("Attachment", {Name = "Muzzle", Position = V(0, 0.5, -1.45)}, h)
	t.Grip = CF(0, -0.15, 0.1)
	finish(t, h)

	t, h = tool("Flashlight", "Фонарь TL-122", V(0.34, 0.34, 1.2), M.Metal, rgb(70, 76, 45))
	cyl(t, h, "Body", 0.52, 1.25, CF(0, 0, 0), M.Metal, rgb(70, 76, 45))
	cyl(t, h, "Head", 0.74, 0.5, CF(0, 0, -0.85), M.Metal, rgb(60, 64, 40))
	cyl(t, h, "LensRing", 0.66, 0.1, CF(0, 0, -1.12), M.Metal, black)
	cyl(t, h, "Lens", 0.56, 0.08, CF(0, 0, -1.18), M.Glass, rgb(245, 238, 200))
	cyl(t, h, "TailCap", 0.54, 0.2, CF(0, 0, 0.68), M.Metal, black)
	for _, z in ipairs({-0.38, 0, 0.38}) do
		cyl(t, h, "GripRib", 0.57, 0.09, CF(0, 0, z), M.Metal, rgb(44, 48, 30))
	end
	add(t, h, "Switch", V(0.16, 0.16, 0.3), CF(0, 0.3, -0.25), M.Metal, black)
	add(t, h, "Strap", V(0.08, 0.55, 0.14), CF(0, -0.42, 0.72) * ANG(15, 0, 0), M.Fabric, rgb(90, 78, 52))
	finish(t, h)

	t, h = tool("Chalk", "Мел / уголь", V(0.2, 0.2, 0.5), M.Wood, rgb(110, 84, 52))
	cyl(t, h, "Holder", 0.34, 0.55, CF(0, 0, 0.18), M.Wood, rgb(110, 84, 52))
	cyl(t, h, "HolderBand", 0.37, 0.09, CF(0, 0, -0.05), M.Metal, rgb(120, 105, 70))
	cyl(t, h, "ChalkStick", 0.21, 0.5, CF(0, 0, -0.38), M.Sand, rgb(232, 228, 212))
	cyl(t, h, "ChalkTip", 0.13, 0.22, CF(0, 0, -0.7), M.Sand, rgb(245, 242, 230))
	cyl(t, h, "TailCap", 0.3, 0.16, CF(0, 0, 0.52), M.Metal, rgb(140, 120, 80))
	finish(t, h)
end

---------------------------------------------------------------- 4 СОЛДАТА США (ServerStorage/Soldiers)
local Soldiers = folder(SS, "Soldiers")
local olive, oliveDark, canvas = rgb(78, 86, 52), rgb(58, 64, 40), rgb(112, 104, 70)
do
	local function soldier(index, name, title, sleeves)
		local m = new("Model", {Name = name}, Soldiers)
		m:SetAttribute("Index", index)
		m:SetAttribute("Title", title)
		m:SetAttribute("RolledSleeves", sleeves)
		return m
	end
	local function gear(m, attach, name, size, offset, mat, color, hide, sphere)
		local p = deco(m, name, size, offset, mat, color, {Massless = true})
		p:SetAttribute("AttachTo", attach)
		p:SetAttribute("Offset", offset)
		if hide then p:SetAttribute("HideInFirstPerson", true) end
		if sphere then sphereMesh(p) end
		return p
	end
	local function helmet(m)
		-- купол шире головы (голова 1.2): кромка-полочка на уровне лба, а не шар внутри головы
		gear(m, "Head", "M1_Dome", V(1.8, 1.1, 1.8), CF(0, 0.5, 0.02), M.Metal, olive, true, true)
		gear(m, "Head", "M1_Brim", V(2.0, 0.18, 2.0), CF(0, 0.16, 0.02), M.Metal, oliveDark, true, true)
	end
	local function webbing(m)
		for _, x in ipairs({-0.6, 0.6}) do
			gear(m, "Torso", "Strap", V(0.22, 1.65, 1.08), CF(x, 0, 0), M.Fabric, canvas)
		end
		gear(m, "Waist", "Belt", V(2.1, 0.28, 1.1), CF(0, 0.05, 0), M.Fabric, canvas)
		gear(m, "Waist", "PouchL", V(0.45, 0.5, 0.3), CF(-0.6, -0.05, -0.65), M.Fabric, canvas)
		gear(m, "Waist", "PouchR", V(0.45, 0.5, 0.3), CF(0.6, -0.05, -0.65), M.Fabric, canvas)
		gear(m, "Waist", "Canteen", V(0.55, 0.7, 0.4), CF(-0.75, -0.2, 0.7), M.Fabric, oliveDark)
		gear(m, "LeftHand", "BracerL", V(0.98, 0.55, 0.98), CF(0, 0.55, 0), M.Leather, rgb(52, 40, 26))
		gear(m, "RightHand", "BracerR", V(0.98, 0.55, 0.98), CF(0, 0.55, 0), M.Leather, rgb(52, 40, 26))
		gear(m, "LeftHand", "GloveL", V(1.06, 0.3, 1.06), CF(0, 0.05, 0), M.Leather, rgb(40, 32, 24))
		gear(m, "RightHand", "GloveR", V(1.06, 0.3, 1.06), CF(0, 0.05, 0), M.Leather, rgb(40, 32, 24))
	end

	local m = soldier(1, "Commander", "Командир", true)
	helmet(m)
	webbing(m)
	gear(m, "Head", "CamoBand", V(1.88, 0.16, 1.88), CF(0, 0.66, 0.02), M.Grass, rgb(70, 74, 38), true, true)
	gear(m, "Head", "Cigarettes", V(0.14, 0.3, 0.4), CF(0.82, 0.58, 0.18), M.Fabric, rgb(215, 210, 190), true)
	gear(m, "Torso", "Binoculars", V(0.6, 0.35, 0.3), CF(0, 0.05, -0.68), M.Metal, rgb(35, 35, 35))
	gear(m, "Torso", "OfficerStar", V(0.34, 0.34, 0.06), CF(0.55, 0.55, -0.7) * ANG(0, 0, 45), M.Metal, rgb(210, 170, 70))
	gear(m, "Torso", "BinocularStrap", V(0.16, 1.5, 0.05), CF(-0.2, 0.05, -0.62) * ANG(0, 0, 32), M.Fabric, rgb(80, 58, 34))
	gear(m, "Waist", "MapCase", V(0.32, 0.85, 0.95), CF(1.15, -0.15, 0.15), M.Leather, rgb(96, 64, 34))
	gear(m, "Torso", "CmdBackPanel", V(1.25, 0.9, 0.08), CF(0, 0.15, 0.6), M.Fabric, rgb(112, 98, 62))
	gear(m, "Torso", "CmdChevron1", V(0.7, 0.13, 0.1), CF(0, 0.28, 0.65), M.Metal, rgb(210, 170, 70))
	gear(m, "Torso", "CmdChevron2", V(0.7, 0.13, 0.1), CF(0, 0.02, 0.65), M.Metal, rgb(210, 170, 70))

	m = soldier(2, "Medic", "Медик", false)
	helmet(m)
	webbing(m)
	gear(m, "Head", "CrossBack", V(0.55, 0.55, 0.05), CF(0, 0.6, -0.9), M.Fabric, rgb(185, 180, 165), true)
	gear(m, "Head", "CrossV", V(0.13, 0.4, 0.04), CF(0, 0.6, -0.94), M.Fabric, rgb(120, 40, 35), true)
	gear(m, "Head", "CrossH", V(0.4, 0.13, 0.04), CF(0, 0.6, -0.95), M.Fabric, rgb(120, 40, 35), true)
	gear(m, "Waist", "MedBag", V(0.5, 0.9, 1), CF(1.3, -0.3, 0), M.Fabric, canvas)
	gear(m, "Waist", "MedBagCross", V(0.04, 0.35, 0.12), CF(1.57, -0.2, 0), M.Fabric, rgb(120, 40, 35))
	gear(m, "Waist", "MedBagCross2", V(0.05, 0.12, 0.35), CF(1.57, -0.2, 0), M.Fabric, rgb(120, 40, 35))
	gear(m, "Torso", "Bandage", V(0.35, 0.35, 0.22), CF(-0.6, 0.35, -0.64), M.Fabric, rgb(205, 200, 180))
	-- белый чехол каски и кресты спереди/сзади/сверху + медпакет с крестом на спине
	gear(m, "Head", "HelmetCover", V(1.9, 1.16, 1.9), CF(0, 0.52, 0.02), M.Fabric, rgb(205, 198, 175), true, true)
	gear(m, "Head", "CrossFrontV", V(0.14, 0.42, 0.05), CF(0, 0.62, -0.98), M.Fabric, rgb(150, 35, 28), true)
	gear(m, "Head", "CrossFrontH", V(0.42, 0.14, 0.05), CF(0, 0.62, -0.98), M.Fabric, rgb(150, 35, 28), true)
	gear(m, "Head", "CrossRearPanel", V(0.55, 0.55, 0.05), CF(0, 0.6, 0.92), M.Fabric, rgb(225, 220, 200), true)
	gear(m, "Head", "CrossRearV", V(0.14, 0.42, 0.05), CF(0, 0.6, 0.97), M.Fabric, rgb(150, 35, 28), true)
	gear(m, "Head", "CrossRearH", V(0.42, 0.14, 0.05), CF(0, 0.6, 0.97), M.Fabric, rgb(150, 35, 28), true)
	gear(m, "Head", "CrossTopPad", V(0.62, 0.05, 0.62), CF(0, 1.08, 0.02), M.Fabric, rgb(225, 220, 200), true)
	gear(m, "Head", "CrossTopV", V(0.44, 0.06, 0.14), CF(0, 1.12, 0.02), M.Fabric, rgb(150, 35, 28), true)
	gear(m, "Head", "CrossTopH", V(0.14, 0.06, 0.44), CF(0, 1.12, 0.02), M.Fabric, rgb(150, 35, 28), true)
	gear(m, "Torso", "MedPack", V(1.35, 1.45, 0.5), CF(0, -0.05, 0.82), M.Fabric, rgb(190, 182, 158))
	gear(m, "Torso", "MedPackPanel", V(0.85, 0.85, 0.06), CF(0, -0.02, 1.09), M.Fabric, rgb(225, 220, 200))
	gear(m, "Torso", "MedPackCrossV", V(0.16, 0.62, 0.08), CF(0, -0.02, 1.13), M.Fabric, rgb(150, 35, 28))
	gear(m, "Torso", "MedPackCrossH", V(0.62, 0.16, 0.08), CF(0, -0.02, 1.13), M.Fabric, rgb(150, 35, 28))

	m = soldier(3, "RTO", "Радист", false)
	webbing(m)
	gear(m, "Head", "Boonie_Crown", V(1.32, 0.55, 1.32), CF(0, 0.58, 0), M.Fabric, olive, true, true)
	gear(m, "Head", "Boonie_Brim", V(2.1, 0.1, 2.1), CF(0, 0.34, 0), M.Fabric, oliveDark, true, true)
	gear(m, "Torso", "PRC25", V(1.5, 1.5, 0.65), CF(0, 0, 0.85), M.Metal, rgb(66, 72, 46), true)
	gear(m, "Torso", "PRC25_Panel", V(1.3, 0.3, 0.55), CF(0, 0.9, 0.85), M.Metal, rgb(40, 42, 32), true)
	gear(m, "Torso", "Antenna", V(0.07, 3, 0.07), CF(0.55, 2.3, 0.95) * ANG(8, 0, -6), M.Metal, rgb(25, 25, 25), true)
	gear(m, "Torso", "Handset", V(0.22, 0.65, 0.25), CF(-0.7, 0.45, -0.65), M.Metal, rgb(30, 30, 28))
	gear(m, "Torso", "RadioStripe", V(1.0, 0.16, 0.06), CF(0, 0.48, 1.2), M.Metal, rgb(120, 190, 190), true)
	gear(m, "Torso", "RadioCable", V(0.09, 1.5, 0.09), CF(0.72, 0.1, 0.62) * ANG(0, 0, -24), M.Metal, rgb(25, 25, 25), true)
	gear(m, "Torso", "AntennaTip", V(0.16, 0.22, 0.16), CF(0.78, 3.82, 0.92), M.Metal, rgb(180, 60, 40), true)
	gear(m, "Head", "EarCupL", V(0.18, 0.42, 0.42), CF(-0.68, 0.05, 0), M.Metal, rgb(35, 35, 38), true)
	gear(m, "Head", "EarCupR", V(0.18, 0.42, 0.42), CF(0.68, 0.05, 0), M.Metal, rgb(35, 35, 38), true)
	gear(m, "Head", "HeadsetBand", V(1.45, 0.12, 0.18), CF(0, 0.48, 0), M.Metal, rgb(35, 35, 38), true)
	gear(m, "Head", "MicBoom", V(0.08, 0.08, 0.55), CF(0.55, -0.28, -0.55) * ANG(0, 18, 0), M.Metal, rgb(35, 35, 38), true)

	m = soldier(4, "Assault", "Штурмовик", true)
	helmet(m)
	webbing(m)
	for i = -1, 1 do
		gear(m, "Head", "Tally", V(0.05, 0.26, 0.05), CF(i * 0.13, 0.66, -0.9) * ANG(0, 0, 12), M.Metal, rgb(200, 195, 175), true)
	end
	gear(m, "Torso", "FlakFront", V(1.95, 1.55, 0.22), CF(0, -0.02, -0.57), M.Fabric, rgb(92, 96, 62))
	gear(m, "Torso", "FlakBack", V(1.95, 1.55, 0.22), CF(0, -0.02, 0.57), M.Fabric, rgb(92, 96, 62))
	gear(m, "Torso", "FlakZip", V(0.07, 1.5, 0.04), CF(0, -0.02, -0.7), M.Metal, rgb(45, 45, 35))
	gear(m, "Waist", "AmmoPouch", V(0.9, 0.55, 0.35), CF(0, -0.05, 0.7), M.Fabric, canvas)
	gear(m, "Torso", "VestStripe1", V(1.5, 0.14, 0.07), CF(0, 0.35, -0.72), M.Fabric, rgb(34, 38, 24))
	gear(m, "Torso", "VestStripe2", V(1.5, 0.14, 0.07), CF(0, 0, -0.72), M.Fabric, rgb(34, 38, 24))
	gear(m, "Torso", "VestStripe3", V(1.5, 0.14, 0.07), CF(0, -0.35, -0.72), M.Fabric, rgb(34, 38, 24))
	gear(m, "Torso", "GrenadeL", V(0.34, 0.55, 0.3), CF(-0.72, -0.15, -0.66), M.Metal, rgb(70, 84, 48))
	gear(m, "Torso", "GrenadeR", V(0.34, 0.55, 0.3), CF(0.72, -0.15, -0.66), M.Metal, rgb(70, 84, 48))
	gear(m, "Torso", "AssaultBackPanel", V(1.25, 0.95, 0.08), CF(0, 0.1, 0.71), M.Fabric, rgb(40, 46, 28))
	gear(m, "Torso", "AssaultBackMark1", V(0.8, 0.16, 0.08), CF(0, 0.24, 0.76), M.Fabric, rgb(205, 200, 175))
	gear(m, "Torso", "AssaultBackMark2", V(0.8, 0.16, 0.08), CF(0, -0.04, 0.76), M.Fabric, rgb(205, 200, 175))
	gear(m, "Head", "HelmetStripeL", V(0.06, 0.3, 1.1), CF(-0.92, 0.5, 0.02), M.Fabric, rgb(205, 200, 175), true)
	gear(m, "Head", "HelmetStripeR", V(0.06, 0.3, 1.1), CF(0.92, 0.5, 0.02), M.Fabric, rgb(205, 200, 175), true)
end

---------------------------------------------------------------- ВЬЕТНАМЦЫ И МОНСТР (ServerStorage/Enemies)
local Enemies = folder(SS, "Enemies")

local function r6Rig(name, skin, shirt, pants, armLen)
	armLen = armLen or 2
	local m = new("Model", {Name = name}, workspace)
	local function limb(n, size, pos, color, mat)
		return part(m, n, size, CF(pos), mat or M.Fabric, color, {CanCollide = false})
	end
	local root = limb("HumanoidRootPart", V(2, 2, 1), V(0, 3, 0), shirt)
	root.Transparency = 1
	root.CanCollide = true
	local torso = limb("Torso", V(2, 2, 1), V(0, 3, 0), shirt)
	local head = limb("Head", V(1.2, 1.2, 1.2), V(0, 4.6, 0), skin, M.Leather)
	local ra = limb("Right Arm", V(0.9, armLen, 0.9), V(1.45, 4 - armLen / 2, 0), shirt)
	local la = limb("Left Arm", V(0.9, armLen, 0.9), V(-1.45, 4 - armLen / 2, 0), shirt)
	local rl = limb("Right Leg", V(0.95, 2, 0.95), V(0.5, 1, 0), pants)
	local ll = limb("Left Leg", V(0.95, 2, 0.95), V(-0.5, 1, 0), pants)
	local function motor(n, p0, p1, c0, c1)
		new("Motor6D", {Name = n, Part0 = p0, Part1 = p1, C0 = c0, C1 = c1}, p0)
	end
	local rootRot = ANG(-90, 0, 180)
	motor("RootJoint", root, torso, rootRot, rootRot)
	motor("Neck", torso, head, CF(0, 1, 0) * rootRot, CF(0, -0.6, 0) * rootRot)
	motor("Right Shoulder", torso, ra, CF(1, 0.5, 0) * ANG(0, 90, 0), CF(-0.45, armLen / 2 - 0.5, 0) * ANG(0, 90, 0))
	motor("Left Shoulder", torso, la, CF(-1, 0.5, 0) * ANG(0, -90, 0), CF(0.45, armLen / 2 - 0.5, 0) * ANG(0, -90, 0))
	motor("Right Hip", torso, rl, CF(1, -1, 0) * ANG(0, 90, 0), CF(0.5, 1, 0) * ANG(0, 90, 0))
	motor("Left Hip", torso, ll, CF(-1, -1, 0) * ANG(0, -90, 0), CF(-0.5, 1, 0) * ANG(0, -90, 0))
	new("Humanoid", {RigType = Enum.HumanoidRigType.R6, DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None, MaxHealth = 100, Health = 100}, m)
	m.PrimaryPart = root
	return m
end

local function finishRig(m)
	for _, d in ipairs(m:GetChildren()) do
		if d:IsA("BasePart") and d:GetAttribute("Gear") then
			local host = m[d:GetAttribute("Gear")]
			d.Anchored = false
			new("WeldConstraint", {Part0 = host, Part1 = d}, d)
		end
	end
	for _, d in ipairs(m:GetChildren()) do
		if d:IsA("BasePart") then d.Anchored = false end
	end
	m.Parent = Enemies
end

local function rigGear(m, host, name, size, cf, mat, color, sphere)
	local p = deco(m, name, size, cf, mat, color, {Massless = true, CanQuery = false})
	p:SetAttribute("Gear", host)
	if sphere then sphereMesh(p) end
	return p
end

do
	local skin = rgb(176, 130, 92)
	local function face(m)
		-- белки, зрачки, грозные брови, нос и рот — лицо читается с пары метров
		rigGear(m, "Head", "EyeWhiteL", V(0.3, 0.24, 0.04), CF(-0.27, 4.72, -0.6), M.SmoothPlastic, rgb(228, 222, 205))
		rigGear(m, "Head", "EyeWhiteR", V(0.3, 0.24, 0.04), CF(0.27, 4.72, -0.6), M.SmoothPlastic, rgb(228, 222, 205))
		rigGear(m, "Head", "EyeL", V(0.14, 0.17, 0.05), CF(-0.27, 4.72, -0.63), M.Slate, rgb(12, 8, 6))
		rigGear(m, "Head", "EyeR", V(0.14, 0.17, 0.05), CF(0.27, 4.72, -0.63), M.Slate, rgb(12, 8, 6))
		rigGear(m, "Head", "BrowL", V(0.36, 0.08, 0.05), CF(-0.27, 4.93, -0.62) * ANG(0, 0, 18), M.Slate, rgb(35, 24, 16))
		rigGear(m, "Head", "BrowR", V(0.36, 0.08, 0.05), CF(0.27, 4.93, -0.62) * ANG(0, 0, -18), M.Slate, rgb(35, 24, 16))
		rigGear(m, "Head", "Nose", V(0.12, 0.18, 0.07), CF(0, 4.52, -0.63), M.SmoothPlastic, rgb(150, 105, 75))
		rigGear(m, "Head", "Mouth", V(0.44, 0.1, 0.05), CF(0, 4.27, -0.61), M.Slate, rgb(60, 28, 24))
	end
	local function scarf(m, color)
		rigGear(m, "Torso", "Scarf", V(1.5, 0.35, 1.15), CF(0, 3.95, 0), M.Fabric, color)
		rigGear(m, "Torso", "ScarfTail", V(0.35, 0.9, 0.08), CF(0.25, 3.5, -0.56), M.Fabric, color)
	end
	local function rifle(m, curvedMag)
		rigGear(m, "Right Arm", "Stock", V(0.25, 0.4, 1), CF(1.45, 2.05, 0.45), M.Wood, rgb(100, 60, 30))
		rigGear(m, "Right Arm", "Receiver", V(0.25, 0.35, 1.1), CF(1.45, 2.1, -0.55), M.Metal, rgb(35, 35, 35))
		rigGear(m, "Right Arm", "Barrel", V(0.14, 0.14, 1.5), CF(1.45, 2.2, -1.8), M.Metal, rgb(35, 35, 35))
		if curvedMag then
			rigGear(m, "Right Arm", "Mag", V(0.2, 0.75, 0.35), CF(1.45, 1.65, -0.8) * ANG(25, 0, 0), M.Metal, rgb(45, 40, 32))
		end
	end

	local m = r6Rig("NPC_Vietcong_Scout", skin, rgb(28, 28, 30), rgb(22, 22, 24))
	face(m)
	scarf(m, rgb(150, 140, 120))
	for i = 0, 3 do -- нон ла: конус из дисков
		rigGear(m, "Head", "NonLa", V(2.3 - i * 0.55, 0.2, 2.3 - i * 0.55), CF(0, 5.2 + i * 0.16, 0), M.Sand, rgb(172, 148, 95), true)
	end
	rigGear(m, "Right Arm", "MacheteGrip", V(0.18, 0.22, 0.6), CF(1.45, 2, -0.3), M.Wood, rgb(70, 45, 25))
	rigGear(m, "Right Arm", "MacheteBlade", V(0.08, 0.4, 1.8), CF(1.45, 2.05, -1.5), M.Metal, rgb(120, 110, 100))
	m:SetAttribute("Weapon", "Machete")
	finishRig(m)

	m = r6Rig("NPC_Vietcong_Guard", skin, rgb(52, 56, 40), rgb(40, 44, 32))
	face(m)
	scarf(m, rgb(120, 30, 25))
	rigGear(m, "Head", "MuCoi", V(1.5, 0.85, 1.55), CF(0, 5.2, 0), M.Fabric, rgb(92, 100, 64), true)
	rigGear(m, "Head", "MuCoiBrim", V(1.75, 0.14, 1.85), CF(0, 5.08, 0), M.Fabric, rgb(82, 90, 58), true)
	rifle(m, true)
	m:SetAttribute("Weapon", "AK47")
	finishRig(m)

	m = r6Rig("NPC_Vietcong_Sapper", skin, rgb(58, 46, 34), rgb(26, 24, 22))
	face(m)
	scarf(m, rgb(40, 40, 40))
	rigGear(m, "Head", "Headband", V(1.26, 0.25, 1.26), CF(0, 5, 0), M.Fabric, rgb(130, 120, 100))
	rigGear(m, "Torso", "Satchel", V(1, 1, 0.5), CF(-0.5, 2.6, 0.75), M.Fabric, rgb(90, 80, 50))
	rifle(m, false)
	m:SetAttribute("Weapon", "SKS")
	finishRig(m)

	local pale = rgb(125, 118, 100)
	local mon = r6Rig("Monster_TunnelHorror", pale, rgb(58, 46, 38), rgb(45, 34, 28), 2.9)
	for _, n in ipairs({"Torso", "Right Arm", "Left Arm", "Right Leg", "Left Leg"}) do
		mon[n].Material = M.Mud
	end
	for i = 0, 3 do
		rigGear(mon, "Torso", "Rib", V(1.7 - i * 0.1, 0.12, 0.1), CF(0, 3.6 - i * 0.32, -0.54), M.Slate, rgb(160, 148, 125))
		rigGear(mon, "Torso", "Spine", V(0.25, 0.25, 0.4), CF(0, 3.7 - i * 0.4, 0.6) * ANG(45, 0, 0), M.Slate, rgb(150, 135, 110))
	end
	rigGear(mon, "Head", "SocketL", V(0.38, 0.34, 0.06), CF(-0.27, 4.78, -0.6), M.Slate, rgb(5, 2, 2))
	rigGear(mon, "Head", "SocketR", V(0.38, 0.34, 0.06), CF(0.27, 4.78, -0.6), M.Slate, rgb(5, 2, 2))
	rigGear(mon, "Head", "EyeL", V(0.16, 0.2, 0.05), CF(-0.27, 4.78, -0.64), M.Neon, rgb(210, 175, 105))
	rigGear(mon, "Head", "EyeR", V(0.16, 0.2, 0.05), CF(0.27, 4.78, -0.64), M.Neon, rgb(210, 175, 105))
	rigGear(mon, "Head", "BrowL", V(0.44, 0.12, 0.07), CF(-0.28, 5.02, -0.62) * ANG(0, 0, 24), M.Slate, rgb(30, 22, 16))
	rigGear(mon, "Head", "BrowR", V(0.44, 0.12, 0.07), CF(0.28, 5.02, -0.62) * ANG(0, 0, -24), M.Slate, rgb(30, 22, 16))
	rigGear(mon, "Head", "Nose", V(0.14, 0.2, 0.07), CF(0, 4.55, -0.63), M.SmoothPlastic, rgb(105, 95, 78))
	rigGear(mon, "Head", "Maw", V(0.7, 0.5, 0.07), CF(0, 4.2, -0.6), M.Slate, rgb(25, 0, 0))
	for i = -2, 2 do
		rigGear(mon, "Head", "Tooth", V(0.07, 0.18, 0.05), CF(i * 0.13, 4.38 - (i % 2) * 0.34, -0.66), M.Slate, rgb(200, 185, 140))
	end
	for _, x in ipairs({-1.45, 1.45}) do
		local host = x > 0 and "Right Arm" or "Left Arm"
		for i = -1, 1 do
			rigGear(mon, host, "Claw", V(0.12, 0.6, 0.12), CF(x + i * 0.25, 0.85, -0.3) * ANG(30, 0, 0), M.Slate, rgb(35, 28, 20))
		end
	end
	local anchor = rigGear(mon, "Head", "JumpscareCamAnchor", V(0.2, 0.2, 0.2), CF(0, 4.6, -2.3) * ANG(0, 180, 0), M.Slate, pale)
	anchor.Transparency = 1
	finishRig(mon)
end

---------------------------------------------------------------- 8 ЛОВУШЕК (ServerStorage/Traps)
do
	local Traps = folder(SS, "Traps")
	local wood, dirt, steel = rgb(96, 68, 40), rgb(62, 47, 32), rgb(75, 62, 50)
	local bamboo = rgb(142, 126, 66)
	local function trap(name, triggerSize, triggerCF)
		local m = new("Model", {Name = name}, Traps)
		m:SetAttribute("TrapType", name)
		local t = deco(m, "Trigger", triggerSize, triggerCF, M.Ground, dirt, {Transparency = 1, CanTouch = true})
		m.PrimaryPart = t
		t.PivotOffset = triggerCF:Inverse() -- точка установки = центр на полу
		return m
	end

	local m = trap("Trap_PunjiPit", V(4, 1, 4), CF(0, 0.6, 0))
	deco(m, "Cover", V(4.4, 0.12, 4.4), CF(0, 0.07, 0), M.Grass, rgb(72, 66, 36))
	deco(m, "PitShadow", V(4, 0.04, 4), CF(0, 0.02, 0), M.Slate, rgb(8, 6, 4))
	for x = -1.5, 1.5, 1 do
		for z = -1.5, 1.5, 1 do
			deco(m, "Stake", V(0.18, 1.1, 0.18), CF(x, -0.65, z) * ANG(rng:NextInteger(-9, 9), 0, rng:NextInteger(-9, 9)), M.Wood, bamboo, {Transparency = 1})
		end
	end

	m = trap("Trap_BambooWhip", V(6, 0.5, 0.4), CF(0, 2.6, 0))
	deco(m, "Wire", V(6, 0.04, 0.04), CF(0, 2.6, 0), M.Metal, rgb(130, 125, 110))
	local pole = deco(m, "Pole", V(0.35, 5.5, 0.35), CF(2.8, 2.75, 0.6), M.Wood, bamboo)
	for i = 0, 3 do
		deco(m, "Spike", V(0.9, 0.12, 0.12), pole.CFrame * CF(-0.55, 0.4 + i * 0.3, 0), M.Wood, rgb(160, 140, 80))
	end

	m = trap("Trap_SpikedPendulum", V(5, 4, 1), CF(0, 2, 0))
	local pivot = deco(m, "Pivot", V(0.6, 0.4, 0.6), CF(0, 5.8, -2), M.CorrodedMetal, steel)
	deco(m, "Arm", V(0.2, 3.4, 0.2), CF(0, 4, -2), M.Wood, wood, {Transparency = 1})
	local log = deco(m, "Log", V(3.6, 0.9, 0.9), CF(0, 2.3, -2), M.Wood, wood, {Transparency = 1})
	for x = -1.5, 1.5, 0.75 do
		deco(m, "Spike", V(0.14, 0.14, 1.7), log.CFrame * CF(x, 0, 0), M.CorrodedMetal, steel, {Transparency = 1})
	end
	pivot:SetAttribute("Length", 3.5)

	m = trap("Trap_TripwireGrenade", V(6, 0.6, 0.4), CF(0, 0.55, 0))
	deco(m, "Wire", V(6, 0.04, 0.04), CF(0, 0.55, 0), M.Metal, rgb(140, 135, 115))
	deco(m, "StakeL", V(0.2, 0.8, 0.2), CF(-2.85, 0.4, 0), M.Wood, wood)
	sphereMesh(deco(m, "Grenade", V(0.45, 0.6, 0.45), CF(2.7, 0.55, 0), M.CorrodedMetal, rgb(65, 72, 40)))
	deco(m, "Spoon", V(0.1, 0.45, 0.08), CF(2.7, 0.65, -0.26), M.Metal, rgb(120, 120, 110))

	m = trap("Trap_CartridgeSpike", V(1.2, 0.6, 1.2), CF(0, 0.3, 0))
	deco(m, "Tube", V(0.3, 0.3, 0.3), CF(0, 0.05, 0), M.Wood, bamboo)
	deco(m, "Cartridge", V(0.14, 0.3, 0.14), CF(0, 0.22, 0), M.Metal, rgb(180, 140, 60))
	deco(m, "Leaves", V(1.3, 0.06, 1.3), CF(0, 0.03, 0) * ANG(0, 30, 0), M.Grass, rgb(70, 62, 34))

	m = trap("Trap_SpiderHole", V(6, 3, 6), CF(0, 1.5, 0))
	deco(m, "Hole", V(2.6, 0.04, 2.6), CF(1.6, 0.03, -1), M.Slate, rgb(5, 4, 3))
	deco(m, "Lid", V(2.8, 0.2, 2.8), CF(1.6, 0.14, -1), M.WoodPlanks, wood)
	deco(m, "LidDirt", V(2.6, 0.08, 2.6), CF(1.6, 0.27, -1), M.Ground, dirt)
	marker(m, "AmbushPoint", CF(1.6, 0.1, -1))

	m = trap("Trap_BambooViper", V(4, 3, 1.5), CF(0, 1.5, 0))
	deco(m, "Nest", V(1.6, 0.5, 0.6), CF(0, 2.95, 0), M.Wood, bamboo)
	for i = 0, 6 do
		sphereMesh(deco(m, "Snake", V(0.26, 0.26, 0.42), CF(math.sin(i) * 0.14, 2.9 - i * 0.14, -0.1), M.Grass, rgb(78, 130, 40)))
	end

	m = trap("Trap_FalseCollapse", V(2, 2, 2), CF(0, 1, 0))
	deco(m, "Bait", V(1.1, 0.6, 0.6), CF(0, 0.3, 0), M.CorrodedMetal, rgb(70, 78, 45))
	marker(m, "BaitPoint", CF(0, 0.7, 0))
	for i = 1, 4 do
		deco(m, "Beam", V(6, 0.45, 0.5), CF(0, 5.7, -3 + i * 1.2) * ANG(0, rng:NextInteger(-10, 10), 0), M.Wood, wood)
	end
	for i = 1, 8 do
		deco(m, "Debris", V(1.6, 1.4, 1.6), CF(rng:NextNumber(0.8, 2.2), rng:NextNumber(0.6, 3), rng:NextNumber(-2, 2)), M.Ground, dirt, {Transparency = 1})
	end
end

---------------------------------------------------------------- МОДУЛИ КАРТЫ (ServerStorage/MapModules)
-- Правило коннекторов: EntryPoint в (0,0,0), движение вперёд по -Z. LookVector коннектора = направление движения.
-- Проходы 6x6, лаз 5 x 3.2. Декор CanCollide=false, чтобы игрок ни за что не цеплялся.
local Modules = folder(SS, "MapModules")
local S1F, S2F, S3F, RoomsF = folder(Modules, "Sector1"), folder(Modules, "Sector2"), folder(Modules, "Sector3"), folder(Modules, "Rooms")

local PAL = {
	[1] = {wall = rgb(66, 48, 32), floor = rgb(50, 38, 26), wm = M.Ground, fm = M.Mud},
	[2] = {wall = rgb(58, 50, 40), floor = rgb(66, 48, 30), wm = M.Ground, fm = M.WoodPlanks},
	[3] = {wall = rgb(42, 48, 44), floor = rgb(30, 36, 30), wm = M.Slate, fm = M.Mud},
}
local woodC = rgb(84, 58, 34)

local function module(parent, name, sector, kind)
	local m = new("Model", {Name = name}, parent)
	m:SetAttribute("Sector", sector)
	m:SetAttribute("Kind", kind or "Corridor")
	m:SetAttribute("ModuleName", name)
	local e = marker(m, "EntryPoint", CF())
	m.PrimaryPart = e
	return m, PAL[sector]
end

local function exitPoint(m, cf, index)
	return marker(m, "ExitPoint", cf, {Index = index or 1})
end

local function block(m, pal, name, x0, x1, y0, y1, z0, z1, isFloor)
	return part(m, name, V(math.abs(x1 - x0), math.abs(y1 - y0), math.abs(z1 - z0)), CF((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
		isFloor and pal.fm or pal.wm, isFloor and pal.floor or pal.wall)
end

local function frame(m, z)
	deco(m, "PostL", V(0.35, 6, 0.45), CF(-2.82, 3, z), M.Wood, woodC)
	deco(m, "PostR", V(0.35, 6, 0.45), CF(2.82, 3, z), M.Wood, woodC)
	deco(m, "Beam", V(6, 0.35, 0.5), CF(0, 5.82, z), M.Wood, woodC)
end

local function lumps(m, pal, z0, z1)
	for _ = 1, 8 do
		local side = rng:NextInteger(0, 1) * 2 - 1
		deco(m, "Lump", V(rng:NextNumber(0.3, 0.7), rng:NextNumber(0.5, 1.6), rng:NextNumber(0.8, 2)),
			CF(side * 3, rng:NextNumber(0.3, 5.4), rng:NextNumber(z1 + 1, z0 - 1)) * ANG(rng:NextInteger(-20, 20), 0, rng:NextInteger(-20, 20)),
			pal.wm, pal.wall:Lerp(rgb(0, 0, 0), rng:NextNumber(0, 0.25)))
	end
end

-- прямой участок вдоль -Z от z0 до z1 (z1 < z0)
local function corridor(m, pal, z0, z1, skipLeft)
	block(m, pal, "Floor", -4, 4, -1, 0, z0, z1, true)
	block(m, pal, "Ceiling", -4, 4, 6, 7, z0, z1)
	if not skipLeft then block(m, pal, "WallL", -4, -3, 0, 6, z0, z1) end
	block(m, pal, "WallR", 3, 4, 0, 6, z0, z1)
	for z = z0 - 2, z1 + 1, -6 do frame(m, z) end
	lumps(m, pal, z0, z1)
end

local function straight(parent, name, sector, length, kind)
	local m, pal = module(parent, name, sector, kind)
	corridor(m, pal, 0, -length)
	exitPoint(m, CF(0, 0, -length))
	marker(m, "TrapPoint", CF(0, 0, -length / 2))
	marker(m, "EnemySpawn", CF(0, 0, -length + 2))
	marker(m, "ItemPoint", CF(2.1, 0, -length / 2 - 2))
	return m
end

local function crawl(parent, name, sector)
	local m, pal = module(parent, name, sector, "Crawl")
	corridor(m, pal, 0, -3)
	corridor(m, pal, -13, -16)
	block(m, pal, "Floor", -4, 4, -1, 0, -3, -13, true)
	block(m, pal, "CrawlCeiling", -2.5, 2.5, 3.2, 7, -3, -13)
	block(m, pal, "CrawlL", -4, -2.5, 0, 7, -3, -13)
	block(m, pal, "CrawlR", 2.5, 4, 0, 7, -3, -13)
	deco(m, "LintelA", V(5, 0.25, 0.3), CF(0, 3.33, -3), M.Wood, woodC)
	deco(m, "LintelB", V(5, 0.25, 0.3), CF(0, 3.33, -13), M.Wood, woodC)
	exitPoint(m, CF(0, 0, -16))
	marker(m, "CrawlTrapPoint", CF(0, 0, -8))
	return m
end

-- квадратная клетка 8x8 с выбором выходов
local function junction(parent, name, sector, exits, kind)
	local m, pal = module(parent, name, sector, kind or "Junction")
	block(m, pal, "Floor", -4, 4, -1, 0, 0, -8, true)
	block(m, pal, "Ceiling", -4, 4, 6, 7, 0, -8)
	-- угловые столбы
	block(m, pal, "CornerFL", -4, -3, 0, 6, 0, -1)
	block(m, pal, "CornerFR", 3, 4, 0, 6, 0, -1)
	block(m, pal, "CornerBL", -4, -3, 0, 6, -7, -8)
	block(m, pal, "CornerBR", 3, 4, 0, 6, -7, -8)
	local index = 0
	if exits.L then index += 1; exitPoint(m, CF(-4, 0, -4) * ANG(0, 90, 0), index)
	else block(m, pal, "WallL", -4, -3, 0, 6, -1, -7) end
	if exits.R then index += 1; exitPoint(m, CF(4, 0, -4) * ANG(0, -90, 0), index)
	else block(m, pal, "WallR", 3, 4, 0, 6, -1, -7) end
	if exits.F then index += 1; exitPoint(m, CF(0, 0, -8), index)
	else block(m, pal, "WallF", -3, 3, 0, 6, -7, -8) end
	marker(m, "EnemySpawn", CF(0, 0, -4))
	marker(m, "TrapPoint", CF(0, 0, -4))
	return m
end

local function deadEnd(parent, name, sector)
	local m, pal = module(parent, name, sector, "DeadEnd")
	corridor(m, pal, 0, -6)
	block(m, pal, "EndWall", -4, 4, 0, 6, -6, -7)
	marker(m, "ItemPoint", CF(0, 0, -4.5))
	marker(m, "KeyPoint", CF(0, 0, -3.5))
	marker(m, "ValvePoint", CF(0, 0, -5.4))
	return m
end

local function cap(parent, name, sector)
	local m, pal = module(parent, name, sector, "Cap")
	block(m, pal, "CapWall", -4, 4, -1, 7, 0, -1)
	return m
end

local function gate(parent, name, sector, gateName, mat, color)
	local m, pal = module(parent, name, sector, "Gate")
	corridor(m, pal, 0, -10)
	local g = new("Model", {Name = gateName}, m)
	local door = part(g, "Door", V(6, 6, 0.8), CF(0, 3, -5), mat, color)
	g.PrimaryPart = door
	for _, y in ipairs({1.2, 4.8}) do
		deco(g, "Band", V(6, 0.4, 0.15), CF(0, y, -4.52), M.CorrodedMetal, rgb(80, 55, 35))
	end
	exitPoint(m, CF(0, 0, -10))
	return m, g, door
end

-- сектор 1
straight(S1F, "S1_Straight", 1, 12)
straight(S1F, "S1_Long", 1, 18)
crawl(S1F, "S1_Crawl", 1)
junction(S1F, "S1_TurnL", 1, {L = true}, "Turn")
junction(S1F, "S1_TurnR", 1, {R = true}, "Turn")
junction(S1F, "S1_Fork", 1, {L = true, R = true})
junction(S1F, "S1_Cross", 1, {L = true, R = true, F = true})
deadEnd(S1F, "S1_DeadEnd", 1)
cap(S1F, "S1_Cap", 1)
do
	local _, g, door = gate(S1F, "S1_Gate", 1, "Gate_RustKey", M.WoodPlanks, rgb(72, 48, 28))
	g:SetAttribute("RequiresItem", "RustKey_Crowbar")
	prompt(door, "Отпереть засов", "Запертая дверь", "Gate_RustKey", 2)
end

-- сектор 2
straight(S2F, "S2_Straight", 2, 12)
straight(S2F, "S2_Long", 2, 18)
crawl(S2F, "S2_Crawl", 2)
junction(S2F, "S2_TurnL", 2, {L = true}, "Turn")
junction(S2F, "S2_TurnR", 2, {R = true}, "Turn")
junction(S2F, "S2_Fork", 2, {L = true, R = true})
deadEnd(S2F, "S2_DeadEnd", 2)
cap(S2F, "S2_Cap", 2)
do
	local _, g, door = gate(S2F, "S2_Gate", 2, "BulkheadGate", M.CorrodedMetal, rgb(86, 66, 48))
	g:SetAttribute("ValvesRequired", 3)
	prompt(door, "Осмотреть", "Гермодверь: нужны вентили", "BulkheadGate", 0)
end

-- переход на ярус ниже (40 studs по лестнице)
local function shaft(parent, name, sector)
	local m, pal = module(parent, name, sector, "Shaft")
	block(m, pal, "TopFloor", -4, 4, -1, 0, 0, -2, true)
	block(m, pal, "TopCeiling", -4, 4, 6, 7, 0, -10)
	block(m, pal, "WallL", -4, -3, -40, 6, 0, -10)
	block(m, pal, "WallR", 3, 4, -40, 6, 0, -10)
	block(m, pal, "FrontWall", -3, 3, -40, -1, -1, -2)
	block(m, pal, "BackWall", -3, 3, -34, 6, -9, -10)
	block(m, pal, "BottomFloor", -4, 4, -41, -40, -1, -10, true)
	new("TrussPart", {Name = "Ladder", Anchored = true, Size = V(2, 42, 2), CFrame = CF(0, -19, -3), Material = M.Wood, Color = woodC}, m)
	exitPoint(m, CF(0, -40, -10))
	return m
end
shaft(S1F, "S1_Shaft", 1)
shaft(S2F, "S2_Shaft", 2)

-- комнаты 22x22, высота 9
local function room(parent, name, sector, kind, hasExit)
	local m, pal = module(parent, name, sector, kind)
	block(m, pal, "Floor", -12, 12, -1, 0, 0, -24, true)
	block(m, pal, "Ceiling", -12, 12, 9, 10, 0, -24)
	block(m, pal, "WallL", -12, -11, 0, 9, 0, -24)
	block(m, pal, "WallR", 11, 12, 0, 9, 0, -24)
	for _, z in ipairs({{0, -1}, {-23, -24}}) do
		local open = z[1] == 0 or hasExit
		if open then
			block(m, pal, "DoorL", -11, -3, 0, 9, z[1], z[2])
			block(m, pal, "DoorR", 3, 11, 0, 9, z[1], z[2])
			block(m, pal, "Lintel", -3, 3, 6, 9, z[1], z[2])
		else
			block(m, pal, "Wall", -11, 11, 0, 9, z[1], z[2])
		end
	end
	for _, x in ipairs({-10.6, 10.6}) do
		for _, z in ipairs({-6, -12, -18}) do
			deco(m, "Pillar", V(0.7, 9, 0.7), CF(x, 4.5, z), M.Wood, woodC)
		end
	end
	for _, z in ipairs({-6, -12, -18}) do
		deco(m, "RoofBeam", V(22, 0.5, 0.6), CF(0, 8.75, z), M.Wood, woodC)
	end
	local lamp = deco(m, "Lamp", V(0.5, 0.7, 0.5), CF(0, 8, -12), M.Glass, rgb(255, 190, 110), {Transparency = 0.3})
	pointLight(lamp, rgb(255, 165, 80), 18, 0.8, true)
	deco(m, "LampWire", V(0.05, 0.7, 0.05), CF(0, 8.65, -12), M.Metal, rgb(20, 20, 20))
	marker(m, "EnemySpawn", CF(4, 0, -17))
	marker(m, "ItemPoint", CF(-8, 0, -19))
	if hasExit then exitPoint(m, CF(0, 0, -24)) end
	return m, pal
end

local function tableAt(m, x, z)
	part(m, "TableTop", V(5, 0.35, 3), CF(x, 2.8, z), M.WoodPlanks, rgb(92, 64, 38))
	for _, o in ipairs({{-2.2, -1.2}, {2.2, -1.2}, {-2.2, 1.2}, {2.2, 1.2}}) do
		part(m, "TableLeg", V(0.3, 2.65, 0.3), CF(x + o[1], 1.32, z + o[2]), M.Wood, woodC)
	end
end
local function crate(m, x, y, z, s)
	part(m, "Crate", V(s, s, s), CF(x, y + s / 2, z) * ANG(0, rng:NextInteger(-12, 12), 0), M.WoodPlanks, rgb(84, 68, 40))
end
local function cot(m, x, z, color)
	part(m, "Cot", V(3, 0.3, 6), CF(x, 1.3, z), M.Fabric, color or rgb(110, 100, 70))
	for _, dz in ipairs({-2.8, 2.8}) do part(m, "CotLeg", V(3, 1.15, 0.3), CF(x, 0.575, z + dz), M.Wood, woodC) end
end
local TOP = 3 -- высота столешницы

do
	local m = room(RoomsF, "Room_HQ", 2, "Room_HQ", true)
	tableAt(m, -6.5, -10)
	tableAt(m, 6.5, -14)
	putItem("Intel_Documents", m, CF(-7.5, TOP, -10))
	putItem("OldPaperMap_Pickup", m, CF(-5.2, TOP, -10) * ANG(0, 15, 0))
	putItem("RitualNote_1", m, CF(6.5, TOP, -14))
	local flag = deco(m, "Flag", V(0.15, 3.5, 5.5), CF(-10.9, 5.5, -12), M.Fabric, rgb(120, 25, 20))
	deco(m, "Star", V(0.05, 1.2, 1.2), flag.CFrame * CF(0.11, 0, 0) * ANG(45, 0, 0), M.Fabric, rgb(200, 160, 50))

	m = room(RoomsF, "Room_Warehouse", 2, "Room_Warehouse", true)
	for _, z in ipairs({-5, -9, -16, -20}) do
		crate(m, -8.5, 0, z, 3.4)
		crate(m, 8.5, 0, z, 3)
	end
	crate(m, -8.5, 3.4, -9, 2.4)
	tableAt(m, 6, -12.5)
	putItem("Explosives_C4", m, CF(6, TOP, -12.5))
	marker(m, "ItemPoint", CF(-5.5, 0, -14))
	marker(m, "ItemPoint", CF(5.5, 0, -19))

	m = room(RoomsF, "Room_Medbay", 2, "Room_Medbay", true)
	for _, z in ipairs({-5.5, -13}) do cot(m, -8, z); cot(m, 8, z) end
	deco(m, "Blood", V(3, 0.04, 2), CF(-6, 0.03, -16), M.Mud, rgb(70, 8, 6))
	tableAt(m, 6.5, -19.5)
	putItem("RitualNote_2", m, CF(6.5, TOP, -19.5))

	m = room(RoomsF, "Room_Torture", 2, "Room_Torture", true)
	part(m, "Chair", V(2, 0.3, 2), CF(-6.5, 1.8, -13), M.Wood, rgb(60, 30, 20))
	part(m, "ChairBase", V(1.8, 1.65, 1.8), CF(-6.5, 0.83, -13), M.Wood, rgb(50, 28, 18))
	part(m, "ChairBack", V(2, 3, 0.3), CF(-6.5, 3.4, -13.85), M.Wood, rgb(60, 30, 20))
	for i = 1, 5 do
		deco(m, "Chain", V(0.12, rng:NextNumber(2.5, 4.5), 0.12), CF(rng:NextNumber(3.5, 9), 7, rng:NextNumber(-20, -4)), M.CorrodedMetal, rgb(80, 60, 45))
	end
	deco(m, "Blood", V(4, 0.04, 3.5), CF(-6.5, 0.03, -12), M.Mud, rgb(65, 5, 4))
	tableAt(m, 6.5, -17)
	putItem("RitualNote_3", m, CF(6.5, TOP, -17))
	marker(m, "ScreamerPoint", CF(-6.5, 0, -18))

	m = room(RoomsF, "Room_DeepSector", 2, "Room_DeepSector", true)
	for _, x in ipairs({-7, 7}) do
		part(m, "Support", V(2, 9, 2), CF(x, 4.5, -12), M.Slate, rgb(55, 55, 50))
	end
	local anchor = part(m, "Blast_Anchor", V(1.6, 1.6, 0.6), CF(-7, 3, -10.7), M.CorrodedMetal, rgb(150, 50, 30))
	anchor:SetAttribute("Objective", "Точка подрыва")
	prompt(anchor, "Заложить C4", "Несущая опора", "Blast_Anchor", 4)

	m = room(RoomsF, "Room_Barracks", 2, "Room_Mini", true)
	for _, z in ipairs({-5.5, -12.5, -19}) do cot(m, -8, z, rgb(72, 66, 46)); cot(m, 8, z, rgb(72, 66, 46)) end

	m = room(RoomsF, "Room_Radio", 2, "Room_Mini", true)
	tableAt(m, -7, -12)
	putItem("Radio", m, CF(-7, TOP, -12) * ANG(0, -90, 0)):FindFirstChildWhichIsA("ProximityPrompt", true):Destroy()
	crate(m, 8, 0, -18, 3)

	m = room(RoomsF, "Room_Collapse", 2, "Room_Mini", true)
	for i = 1, 14 do
		local side = rng:NextInteger(0, 1) * 2 - 1
		part(m, "Rubble", V(rng:NextNumber(1.5, 3.5), rng:NextNumber(1, 2.5), rng:NextNumber(1.5, 3.5)),
			CF(side * rng:NextNumber(6.5, 9.5), rng:NextNumber(0.4, 1.5), rng:NextNumber(-20, -4)) * ANG(rng:NextInteger(-25, 25), rng:NextInteger(0, 180), 0), M.Ground, rgb(58, 44, 30))
	end
	deco(m, "FallenBeam", V(0.8, 0.8, 13), CF(7, 3.5, -12) * ANG(22, 8, 0), M.Wood, woodC)

	m = room(RoomsF, "SecretAltarRoom", 3, "SecretAltarRoom", false)
	part(m, "AltarStep", V(8, 0.8, 5), CF(0, 0.4, -18), M.Slate, rgb(38, 36, 34))
	part(m, "Altar", V(5, 2.2, 2.6), CF(0, 1.9, -18.5), M.Slate, rgb(48, 40, 38))
	putItem("CursedHeart", m, CF(0, 3, -18.5))
	for _, x in ipairs({-2.1, 2.1}) do
		local c = deco(m, "Candle", V(0.25, 0.8, 0.25), CF(x, 3.4, -18.2), M.Sand, rgb(200, 180, 130))
		pointLight(c, rgb(255, 120, 40), 8, 0.7)
		new("Fire", {Size = 1, Heat = 2}, c)
	end
end

-- сектор 3
straight(S3F, "S3_Straight", 3, 12)
junction(S3F, "S3_TurnL", 3, {L = true}, "Turn")
junction(S3F, "S3_TurnR", 3, {R = true}, "Turn")
junction(S3F, "S3_Fork", 3, {L = true, R = true})
deadEnd(S3F, "S3_DeadEnd", 3)
cap(S3F, "S3_Cap", 3)

local function water(m, cf, size)
	local w = marker(m, "WaterVolume", cf)
	w.Size = size
end
do
	local m = straight(S3F, "S3_Flooded", 3, 16, "Flooded")
	water(m, CF(0, 1.4, -8), V(6, 2.8, 16))

	local pal
	m, pal = module(S3F, "S3_Submerged", 3, "Submerged")
	corridor(m, pal, 0, -8)
	corridor(m, pal, -16, -24)
	block(m, pal, "Floor", -4, 4, -1, 0, -8, -16, true)
	block(m, pal, "WallL", -4, -3, 0, 10, -8, -16)
	block(m, pal, "WallR", 3, 4, 0, 10, -8, -16)
	block(m, pal, "PocketRoof", -4, 4, 10, 11, -8, -16)
	block(m, pal, "PocketA", -3, 3, 7, 10, -7, -8)
	block(m, pal, "PocketB", -3, 3, 7, 10, -16, -17)
	water(m, CF(0, 3, -12), V(6, 6, 24))
	marker(m, "AirPocket", CF(0, 8, -12))
	exitPoint(m, CF(0, 0, -24))

	-- проход с боковым подводным лазом в алтарь (выход Index=2)
	m, pal = module(S3F, "S3_SecretPassage", 3, "SecretPassage")
	corridor(m, pal, 0, -16, true)
	block(m, pal, "LeftA", -4, -3, 0, 6, 0, -5)
	block(m, pal, "LeftB", -4, -3, 0, 6, -11, -16)
	block(m, pal, "LeftTop", -4, -3, 6, 7, -5, -11)
	water(m, CF(0, 2.5, -8), V(6, 5, 16))
	exitPoint(m, CF(0, 0, -16), 1)
	exitPoint(m, CF(-4, 0, -8) * ANG(0, 90, 0), 2)

	junction(S3F, "FinalFork", 3, {L = true, R = true}, "FinalFork")

	for _, name in ipairs({"Exit_True", "Exit_False"}) do
		local e, p = module(S3F, name, 3, name)
		corridor(e, p, 0, -14)
		block(e, p, "EndWall", -4, 4, 0, 6, -14, -15)
		new("TrussPart", {Name = "Ladder", Anchored = true, Size = V(2, 6, 2), CFrame = CF(0, 3, -13), Material = M.Wood, Color = woodC}, e)
		local t = deco(e, "ExitTrigger", V(6, 6, 3), CF(0, 3, -11), M.Ground, rgb(0, 0, 0), {Transparency = 1, CanTouch = true})
		t:SetAttribute("ExitType", name)
		if name == "Exit_True" then t:SetAttribute("Objective", "Выход") end
		local glow = deco(e, "Glow", V(3, 0.2, 2), CF(0, 5.9, -12), M.Glass, name == "Exit_True" and rgb(120, 140, 170) or rgb(150, 110, 70), {Transparency = 0.4})
		pointLight(glow, glow.Color, 10, 0.7)
	end
end

---------------------------------------------------------------- WORKSPACE
for _, n in ipairs({"Map_Lobby", "Map_Surface", "Map_Extraction", "Map_TestTunnel", "Map_Runtime", "Marks"}) do
	wipe(workspace, n)
end
for _, c in ipairs(workspace:GetChildren()) do
	if (c.Name == "Baseplate" and c:IsA("BasePart")) or c:IsA("SpawnLocation") then c:Destroy() end
end
new("Folder", {Name = "Map_Runtime"}, workspace)
new("Folder", {Name = "Marks"}, workspace)

local function tree(parent, pos)
	local h = rng:NextNumber(14, 24)
	part(parent, "Trunk", V(1.4, h, 1.4), CF(pos + V(0, h / 2, 0)) * ANG(rng:NextInteger(-4, 4), rng:NextInteger(0, 90), rng:NextInteger(-4, 4)), M.Wood, rgb(48, 36, 24))
	for _ = 1, 3 do
		local s = rng:NextNumber(7, 11)
		sphereMesh(deco(parent, "Leaves", V(s, s * 0.55, s), CF(pos + V(rng:NextNumber(-3, 3), h + rng:NextNumber(-2, 2), rng:NextNumber(-3, 3))), M.Grass, rgb(30, 48, 24)))
	end
end
local function sandbags(parent, cf, count, rows)
	for r = 0, rows - 1 do
		for i = 0, count - 1 do
			part(parent, "Sandbag", V(3, 1, 1.6), cf * CF(i * 3 + (r % 2) * 1.5, 0.5 + r, 0) * ANG(0, rng:NextInteger(-5, 5), 0), M.Fabric, rgb(128, 112, 76))
		end
	end
end
local function huey(parent, cf)
	local m = new("Model", {Name = "Huey"}, parent)
	local c = rgb(52, 58, 38)
	local body = part(m, "Body", V(8, 6, 12), cf * CF(0, 4.5, 0), M.CorrodedMetal, c)
	m.PrimaryPart = body
	part(m, "Nose", V(7, 4.5, 4), cf * CF(0, 3.8, -8), M.CorrodedMetal, c)
	deco(m, "Glass", V(6.8, 2, 0.2), cf * CF(0, 5, -10), M.Glass, rgb(30, 40, 45), {Transparency = 0.4})
	part(m, "Tail", V(2, 2, 14), cf * CF(0, 5.5, 13), M.CorrodedMetal, c)
	part(m, "Fin", V(0.5, 5, 2.5), cf * CF(0, 8, 19.5), M.CorrodedMetal, c)
	part(m, "Mast", V(1, 2, 1), cf * CF(0, 8.5, 0), M.CorrodedMetal, rgb(30, 30, 30))
	deco(m, "Rotor", V(34, 0.2, 1.4), cf * CF(0, 9.6, 0) * ANG(0, 25, 0), M.Metal, rgb(30, 30, 30))
	for _, x in ipairs({-3.5, 3.5}) do
		part(m, "Skid", V(0.5, 0.5, 14), cf * CF(x, 0.25, -1), M.CorrodedMetal, rgb(30, 30, 30))
		for _, z in ipairs({-4, 3}) do part(m, "Strut", V(0.3, 1.4, 0.3), cf * CF(x, 1.1, z), M.CorrodedMetal, rgb(30, 30, 30)) end
	end
	return m
end
local function lantern(parent, pos, range)
	part(parent, "LanternPost", V(0.35, 6, 0.35), CF(pos + V(0, 3, 0)), M.Wood, woodC)
	local l = deco(parent, "Lantern", V(0.8, 1, 0.8), CF(pos + V(0, 6.5, 0)), M.Glass, rgb(255, 185, 100), {Transparency = 0.3})
	pointLight(l, rgb(255, 170, 90), range or 24, 1.4, true)
end
local function invisibleWalls(parent, center, half)
	for _, d in ipairs({V(half, 0, 0), V(-half, 0, 0), V(0, 0, half), V(0, 0, -half)}) do
		local size = d.X ~= 0 and V(1, 40, half * 2) or V(half * 2, 40, 1)
		part(parent, "Border", size, CF(center + d + V(0, 20, 0)), M.Ground, rgb(0, 0, 0), {Transparency = 1, CastShadow = false})
	end
end

-- ЛОББИ на 30 игроков
do
	local L = new("Model", {Name = "Map_Lobby"}, workspace)
	local o = V(1500, 0, 0)
	part(L, "Ground", V(130, 2, 130), CF(o + V(0, -1, 0)), M.Ground, rgb(72, 60, 40))
	invisibleWalls(L, o, 56)
	for i = 0, 29 do
		new("SpawnLocation", {
			Name = "LobbySpawn", Anchored = true, CanCollide = false, Transparency = 1, Size = V(3, 0.4, 3),
			CFrame = CF(o + V(-12.5 + (i % 6) * 5, 0.2, 14 + math.floor(i / 6) * 5)), Neutral = true, Duration = 0, CanTouch = false,
		}, L)
	end
	for _, side in ipairs({
		CF(o + V(-48, 0, -50)), CF(o + V(-48, 0, 50)),
		CF(o + V(-50, 0, 48)) * ANG(0, 90, 0), CF(o + V(50, 0, 48)) * ANG(0, 90, 0),
	}) do
		sandbags(L, side, 33, 4)
	end
	for _, p in ipairs({V(-18, 0, -8), V(18, 0, -8), V(-18, 0, 28), V(18, 0, 28), V(0, 0, -30)}) do lantern(L, o + p, 30) end
	for _ = 1, 18 do crate(L, o.X + rng:NextNumber(-46, -30), 0, rng:NextNumber(-44, 44), rng:NextNumber(2.5, 4)) end
	for i = 0, 3 do
		local c = CF(o + V(36, 0, -30 + i * 18))
		part(L, "TentL", V(0.4, 9, 12), c * CF(-3.5, 3, 0) * ANG(0, 0, -50), M.Fabric, oliveDark)
		part(L, "TentR", V(0.4, 9, 12), c * CF(3.5, 3, 0) * ANG(0, 0, 50), M.Fabric, oliveDark)
	end
	tableAt(L, o.X, -4)
	putItem("OldPaperMap_Pickup", L, CF(o + V(-1, TOP, -4))):FindFirstChildWhichIsA("ProximityPrompt", true):Destroy()
	local radio = putItem("Radio", L, CF(o + V(1.5, TOP, -4)) * ANG(0, 180, 0))
	local pp = radio:FindFirstChildWhichIsA("ProximityPrompt", true)
	pp.ActionText, pp.ObjectText, pp.HoldDuration = "Высадить отряд (тест)", "Рация штаба", 1
	pp:SetAttribute("ItemId", "QuickDeploy")
	huey(L, CF(o + V(-5, 0, -72)) * ANG(0, 60, 0))
	local lampPos = o + V(24, 0, -36)
	part(L, "SearchBase", V(2, 4, 2), CF(lampPos + V(0, 2, 0)), M.CorrodedMetal, oliveDark)
	local head = part(L, "Searchlight", V(3, 3, 2), CFrame.lookAt(lampPos + V(0, 5.5, 0), o + V(0, 8, -70)), M.CorrodedMetal, oliveDark)
	new("SpotLight", {Range = 60, Brightness = 5, Angle = 30, Face = Enum.NormalId.Front, Shadows = true, Color = rgb(220, 225, 255)}, head)
	local board = part(L, "EndingsBoard", V(14, 6, 0.5), CF(o + V(0, 6, -44)) * ANG(0, 180, 0), M.WoodPlanks, rgb(66, 46, 28))
	surfaceText(board, Enum.NormalId.Front, "Открыто концовок: 0 / 5")
	part(L, "BoardPostL", V(0.6, 3, 0.6), CF(o + V(-6, 1.5, -44)), M.Wood, woodC)
	part(L, "BoardPostR", V(0.6, 3, 0.6), CF(o + V(6, 1.5, -44)), M.Wood, woodC)
	local bl = deco(L, "BoardLamp", V(2, 0.4, 0.4), CF(o + V(0, 9.6, -42)), M.Glass, rgb(255, 190, 110))
	pointLight(bl, rgb(255, 180, 100), 14, 1.2)
	for i, s in ipairs(Soldiers:GetChildren()) do
		local idx = s:GetAttribute("Index") or i
		local base = o + V(-15 + (idx - 1) * 10, 0, -22)
		local man = new("Model", {Name = "Mannequin_" .. s.Name}, L)
		local turn = CF(base) * ANG(0, 180, 0)
		local function body(n, size, off, color) return part(man, n, size, turn * off, M.Fabric, color) end
		local torso = body("Torso", V(2, 1.6, 1), CF(0, 3.2, 0), olive)
		local waist = body("Waist", V(2, 0.4, 1), CF(0, 2.2, 0), oliveDark)
		local headP = body("Head", V(1.2, 1.2, 1.2), CF(0, 4.6, 0), rgb(196, 150, 112))
		local skinOrSleeve = s:GetAttribute("RolledSleeves") and rgb(196, 150, 112) or olive
		body("LA", V(0.9, 2, 0.9), CF(-1.45, 3, 0), skinOrSleeve)
		body("RA", V(0.9, 2, 0.9), CF(1.45, 3, 0), skinOrSleeve)
		body("LL", V(0.95, 2, 0.95), CF(-0.5, 1, 0), oliveDark)
		body("RL", V(0.95, 2, 0.95), CF(0.5, 1, 0), oliveDark)
		local map = {Head = headP.CFrame, Torso = torso.CFrame, Waist = waist.CFrame, LeftHand = turn * CF(-1.45, 2.1, 0), RightHand = turn * CF(1.45, 2.1, 0)}
		for _, g in ipairs(s:GetChildren()) do
			local c = g:Clone()
			c.CFrame = map[g:GetAttribute("AttachTo")] * g:GetAttribute("Offset")
			c.Parent = man
		end
		local plate = deco(man, "NamePlate", V(4, 1, 0.2), turn * CF(0, 0.8, -2.2), M.WoodPlanks, rgb(60, 44, 26))
		surfaceText(plate, Enum.NormalId.Front, idx .. ". " .. s:GetAttribute("Title"))
	end
end

-- ПОВЕРХНОСТЬ: поляна и люк
do
	local S = new("Model", {Name = "Map_Surface"}, workspace)
	local grass = rgb(42, 56, 28)
	part(S, "GroundN", V(160, 2, 77), CF(0, -1, -41.5), M.Grass, grass)
	part(S, "GroundS", V(160, 2, 77), CF(0, -1, 41.5), M.Grass, grass)
	part(S, "GroundW", V(77, 2, 6), CF(-41.5, -1, 0), M.Grass, grass)
	part(S, "GroundE", V(77, 2, 6), CF(41.5, -1, 0), M.Grass, grass)
	local wall = rgb(60, 44, 30)
	-- шахта от -25 до 0, на дне выход в сторону -Z
	part(S, "ShaftW", V(1, 24, 8), CF(-3.5, -14, 0), M.Ground, wall)
	part(S, "ShaftE", V(1, 24, 8), CF(3.5, -14, 0), M.Ground, wall)
	part(S, "ShaftS", V(6, 24, 1), CF(0, -14, 3.5), M.Ground, wall)
	part(S, "ShaftN", V(6, 17, 1), CF(0, -10.5, -3.5), M.Ground, wall)
	part(S, "BottomW", V(1, 6, 8), CF(-3.5, -22, 0), M.Ground, wall)
	part(S, "BottomE", V(1, 6, 8), CF(3.5, -22, 0), M.Ground, wall)
	part(S, "BottomS", V(6, 6, 1), CF(0, -22, 3.5), M.Ground, wall)
	part(S, "BottomFloor", V(8, 1, 7), CF(0, -25.5, 0.5), M.Mud, rgb(50, 38, 26))
	new("TrussPart", {Name = "Ladder", Anchored = true, Size = V(2, 26, 2), CFrame = CF(0, -12, 2), Material = M.Wood, Color = woodC}, S)
	part(S, "HatchLid", V(6.4, 0.5, 6.4), CF(-7, 1.6, 0) * ANG(0, 0, -28), M.WoodPlanks, woodC)
	for _, x in ipairs({-3.3, 3.3}) do deco(S, "HatchRim", V(0.6, 0.3, 7.2), CF(x, 0.15, 0), M.Wood, woodC) end
	for i = 1, 4 do
		marker(S, "Spawn" .. i, CF(-9 + (i - 1) * 6, 0.1, 18))
	end
	for _ = 1, 110 do
		local a, d = rng:NextNumber(0, math.pi * 2), rng:NextNumber(30, 72)
		tree(S, V(math.cos(a) * d, 0, math.sin(a) * d))
	end
	for _ = 1, 160 do
		local p = V(rng:NextNumber(-60, 60), 0, rng:NextNumber(-60, 60))
		if p.Magnitude > 9 then
			deco(S, "Fern", V(rng:NextNumber(1, 3), rng:NextNumber(0.8, 2.2), 0.15), CF(p + V(0, 0.6, 0)) * ANG(rng:NextInteger(-30, 30), rng:NextInteger(0, 180), 0), M.Grass, rgb(48, 70, 30))
		end
	end
	invisibleWalls(S, V(0, 0, 0), 62)
	huey(S, CF(22, -1, 34) * ANG(12, 40, 18))
	local ember = deco(S, "Wreck_Fire", V(1, 0.5, 1), CF(17, 0.3, 30), M.Slate, rgb(60, 30, 10))
	new("Fire", {Size = 5, Heat = 8}, ember)
	pointLight(ember, rgb(255, 130, 50), 30, 1.5, true)
	lantern(S, V(6, 0, 4), 16)
end

-- ЭВАКУАЦИЯ
do
	local E = new("Model", {Name = "Map_Extraction"}, workspace)
	local o = V(-1500, 0, 0)
	part(E, "Ground", V(140, 2, 140), CF(o + V(0, -1, 0)), M.Grass, rgb(46, 60, 30))
	invisibleWalls(E, o, 60)
	for i = 0, 3 do marker(E, "Spawn" .. (i + 1), CF(o + V(-6 + i * 4, 0.1, 40))) end
	for _ = 1, 90 do
		local a, d = rng:NextNumber(0, math.pi * 2), rng:NextNumber(34, 68)
		tree(E, o + V(math.cos(a) * d, 0, math.sin(a) * d))
	end
	huey(E, CF(o + V(0, 0, -20)))
	putItem("Radio", E, CF(o + V(10, 0, 8)))
	local zone = deco(E, "BoardingZone", V(14, 6, 10), CF(o + V(0, 3, -12)), M.Ground, rgb(0, 0, 0), {Transparency = 1, CanTouch = true})
	zone:SetAttribute("Zone", "Boarding")
	for _, p in ipairs({V(-12, 0, -8), V(12, 0, -8), V(0, 0, 22)}) do lantern(E, o + p, 26) end
end

-- ТЕСТОВЫЙ УЧАСТОК (генератор из Части 2 удаляет его перед построением лабиринта)
do
	local T = new("Folder", {Name = "Map_TestTunnel"}, workspace)
	local function place(src, cf)
		local c = src:Clone()
		c:PivotTo(cf)
		c.Parent = T
		local exits = {}
		for _, d in ipairs(c:GetChildren()) do
			if d.Name == "ExitPoint" then exits[d:GetAttribute("Index")] = d.CFrame end
		end
		return c, exits
	end
	local _, e = place(S1F.S1_Straight, CF(0, -25, -3))
	_, e = place(S1F.S1_Crawl, e[1])
	_, e = place(S1F.S1_Fork, e[1])
	local left, right = e[1], e[2]
	local _, l = place(S1F.S1_Long, left)
	local dead = place(S1F.S1_DeadEnd, l[1])
	putItem("AmmoBox", dead, dead.ItemPoint.CFrame)
	putItem("BatteryPickup", dead, dead.ItemPoint.CFrame * CF(1.6, 0, 0))
	local _, r = place(S1F.S1_Straight, right)
	local hq, h = place(RoomsF.Room_HQ, r[1])
	place(S1F.S1_Cap, h[1])
	local target = Enemies.NPC_Vietcong_Guard:Clone()
	target.Name = "TargetDummy"
	target.PrimaryPart.Anchored = true
	target:PivotTo(hq.EnemySpawn.CFrame * CF(0, 3, 0) * ANG(0, 180, 0))
	target.Parent = T
end

---------------------------------------------------------------- UI
do
	local function gui(name, order, enabled)
		wipe(SG, name)
		return new("ScreenGui", {Name = name, DisplayOrder = order, ResetOnSpawn = false, IgnoreGuiInset = true,
			Enabled = enabled ~= false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling}, SG)
	end
	local function frame(parent, name, size, pos, color, trans, anchor)
		return new("Frame", {Name = name, Size = size, Position = pos, AnchorPoint = anchor or Vector2.new(0, 0),
			BackgroundColor3 = color or rgb(0, 0, 0), BackgroundTransparency = trans or 0, BorderSizePixel = 0, Active = false}, parent)
	end
	local function label(parent, name, text, size, pos, anchor, tsize, color, font)
		return new("TextLabel", {Name = name, Text = text, Size = size, Position = pos, AnchorPoint = anchor or Vector2.new(0, 0),
			BackgroundTransparency = 1, TextColor3 = color or rgb(222, 214, 186), TextSize = tsize or 18,
			Font = font or Enum.Font.SpecialElite, TextWrapped = true, TextStrokeTransparency = 0.5}, parent)
	end
	local function button(parent, name, text, size, pos, anchor, modal)
		local b = new("TextButton", {Name = name, Text = text, Size = size, Position = pos, AnchorPoint = anchor or Vector2.new(0, 0),
			BackgroundColor3 = rgb(52, 46, 32), BorderSizePixel = 0, TextColor3 = rgb(230, 220, 190), TextSize = 20,
			Font = Enum.Font.SpecialElite, Modal = modal or false}, parent)
		new("UIStroke", {Color = rgb(150, 135, 90), Thickness = 1.5, ApplyStrokeMode = Enum.ApplyStrokeMode.Border}, b)
		return b
	end
	local full = UDim2.fromScale(1, 1)
	local mid = Vector2.new(0.5, 0.5)

	local hud = gui("HorrorHUD", 100)
	local vig = frame(hud, "Vignette", full, UDim2.new(), nil, 1)
	vig.ZIndex = 1
	local function edge(name, size, pos, rot)
		local f = frame(vig, name, size, pos, rgb(0, 0, 0), 0)
		new("UIGradient", {Rotation = rot, Transparency = NumberSequence.new(0.45, 1)}, f)
	end
	edge("Top", UDim2.fromScale(1, 0.18), UDim2.fromScale(0, 0), 90)
	edge("Bottom", UDim2.fromScale(1, 0.18), UDim2.fromScale(0, 0.82), 270)
	edge("Left", UDim2.fromScale(0.12, 1), UDim2.fromScale(0, 0), 0)
	edge("Right", UDim2.fromScale(0.12, 1), UDim2.fromScale(0.88, 0), 180)
	local dmgFlash = frame(hud, "DamageFlash", full, UDim2.new(), rgb(130, 0, 0), 1)
	dmgFlash.ZIndex = 30
	local cross = frame(hud, "Crosshair", UDim2.fromOffset(6, 6), UDim2.fromScale(0.5, 0.5), rgb(255, 255, 255), 0, mid)
	new("UICorner", {CornerRadius = UDim.new(1, 0)}, cross)
	new("UIStroke", {Color = rgb(0, 0, 0), Thickness = 1.5}, cross)
	cross.ZIndex = 40
	cross.Visible = false
	local stats = frame(hud, "Stats", full, UDim2.new(), nil, 1)
	stats.ZIndex = 50 -- весь текст ПОВЕРХ виньетки: по краям читается всегда
	stats.Visible = false
	frame(stats, "BackL", UDim2.fromOffset(392, 84), UDim2.new(0, 14, 1, -150), rgb(8, 8, 6), 0.35)
	frame(stats, "BackR", UDim2.fromOffset(292, 84), UDim2.new(1, -14, 1, -134), rgb(8, 8, 6), 0.35, Vector2.new(1, 0))
	label(stats, "RoleLabel", "", UDim2.fromOffset(360, 24), UDim2.new(0, 28, 1, -126))
	label(stats, "HealthLabel", "", UDim2.fromOffset(360, 24), UDim2.new(0, 28, 1, -98))
	label(stats, "AmmoLabel", "", UDim2.fromOffset(260, 30), UDim2.new(1, -28, 1, -112), Vector2.new(1, 0), 24)
	label(stats, "BatteryLabel", "", UDim2.fromOffset(260, 24), UDim2.new(1, -28, 1, -76), Vector2.new(1, 0))
	label(stats, "Hint", "[F] фонарь  [C] ползти  [G] мел  [M] карта  [H] бинт  [1-3] инвентарь", UDim2.new(1, 0, 0, 22), UDim2.new(0, 0, 0, 122), nil, 15, rgb(205, 198, 170))
	for _, n in ipairs({"RoleLabel", "HealthLabel", "AmmoLabel", "BatteryLabel", "Hint"}) do
		stats[n].TextStrokeTransparency = 0.2
	end
	for _, n in ipairs({"RoleLabel", "HealthLabel"}) do stats[n].TextXAlignment = Enum.TextXAlignment.Left end
	for _, n in ipairs({"AmmoLabel", "BatteryLabel"}) do stats[n].TextXAlignment = Enum.TextXAlignment.Right end
	local o2 = frame(stats, "OxygenBar", UDim2.fromOffset(240, 10), UDim2.new(0.5, 0, 0.76, 0), rgb(20, 20, 20), 0.3, mid) -- выше нижней кромки виньетки
	frame(o2, "Fill", full, UDim2.new(), rgb(120, 170, 190), 0)
	o2.Visible = false
	local msgLabel = label(hud, "Message", "", UDim2.new(0.7, 0, 0, 70), UDim2.fromScale(0.5, 0.7), mid, 22)
	msgLabel.ZIndex = 55
	msgLabel.TextStrokeTransparency = 0.15

	local grain = gui("FilmGrain", 90)
	local holder = frame(grain, "FilmGrain", full, UDim2.new(), nil, 1)
	for i = 1, 220 do
		local v = rng:NextInteger(60, 255)
		frame(holder, "Grain", UDim2.fromOffset(rng:NextInteger(2, 4), rng:NextInteger(2, 4)), UDim2.fromScale(rng:NextNumber(), rng:NextNumber()), rgb(v, v, v), 0.92)
	end

	local mapGui = gui("OldMapOverlay", 110)
	local root = frame(mapGui, "Root", full, UDim2.new(), rgb(0, 0, 0), 0.35)
	root.Visible = false
	local paper = frame(root, "Paper", UDim2.fromScale(0.62, 0.82), UDim2.fromScale(0.5, 0.5), rgb(186, 164, 118), 0, mid)
	new("UIStroke", {Color = rgb(92, 72, 44), Thickness = 4}, paper)
	new("UIGradient", {Rotation = 35, Color = ColorSequence.new({
		ColorSequenceKeypoint.new(0, rgb(215, 205, 180)), ColorSequenceKeypoint.new(0.45, rgb(255, 250, 235)),
		ColorSequenceKeypoint.new(0.7, rgb(220, 205, 175)), ColorSequenceKeypoint.new(1, rgb(180, 160, 130))})}, paper)
	for _ = 1, 14 do
		local s = rng:NextInteger(18, 90)
		local st = frame(paper, "Stain", UDim2.fromOffset(s, math.floor(s * rng:NextNumber(0.6, 1))), UDim2.fromScale(rng:NextNumber(0, 0.85), rng:NextNumber(0, 0.85)), rgb(110, 78, 40), rng:NextNumber(0.75, 0.9))
		new("UICorner", {CornerRadius = UDim.new(1, 0)}, st)
	end
	frame(paper, "FoldV", UDim2.new(0, 2, 1, 0), UDim2.fromScale(0.5, 0), rgb(110, 90, 58), 0.4)
	frame(paper, "FoldH", UDim2.new(1, 0, 0, 2), UDim2.fromScale(0, 0.52), rgb(110, 90, 58), 0.4)
	local ink = rgb(55, 36, 20)
	label(paper, "Title", "СХЕМА ТУННЕЛЕЙ — КУТИ", UDim2.new(1, 0, 0, 34), UDim2.fromOffset(0, 8), nil, 24, ink).TextStrokeTransparency = 1
	for i = 1, 3 do
		button(paper, "Tier" .. i, "Ярус " .. i, UDim2.new(0.18, 0, 0, 30), UDim2.new(0.2 + (i - 1) * 0.21, 0, 0, 48))
	end
	local cv = frame(paper, "Canvas", UDim2.new(0.92, 0, 1, -150), UDim2.new(0.04, 0, 0, 90), rgb(0, 0, 0), 1)
	cv.ClipsDescendants = true
	label(paper, "Legend", "✚ — вы   ★ — настоящий выход", UDim2.new(0.6, 0, 0, 24), UDim2.new(0.04, 0, 1, -50), nil, 15, ink).TextStrokeTransparency = 1
	label(paper, "Radio", "", UDim2.new(0.6, 0, 0, 24), UDim2.new(0.04, 0, 1, -28), nil, 17, rgb(125, 30, 20)).TextStrokeTransparency = 1
	button(paper, "Close", "Закрыть [M]", UDim2.fromOffset(150, 34), UDim2.new(1, -14, 1, -12), Vector2.new(1, 1), true)

	local wheel = gui("WallMarkWheel", 111)
	local wr = frame(wheel, "Root", full, UDim2.new(), rgb(0, 0, 0), 0.55)
	wr.Visible = false
	label(wr, "Title", "Что нацарапать на стене?  [G] — отмена", UDim2.new(1, 0, 0, 30), UDim2.new(0, 0, 0.5, -170), nil, 22)
	for _, b in ipairs({
		{"Arrow", "➔\nСтрелка", 0, -90}, {"Danger", "✖\nОпасность", 110, 0},
		{"Skull", "☠\nЧереп", 0, 90}, {"Checked", "✔\nПроверено", -110, 0},
	}) do
		button(wr, b[1], b[2], UDim2.fromOffset(100, 80), UDim2.new(0.5, b[3], 0.5, b[4]), mid, true)
	end

	local lobby = gui("LobbyUI", 130, false) -- поверх HorrorHUD: виньетка не накрывает кнопки отрядов
	local panel = frame(lobby, "Root", UDim2.fromOffset(420, 640), UDim2.new(1, -24, 0.5, 0), rgb(26, 26, 18), 0.08, Vector2.new(1, 0.5))
	label(panel, "Title", "ОТРЯДЫ · ЛОББИ КУТИ", UDim2.new(1, 0, 0, 34), UDim2.new(), nil, 24)
	button(panel, "ModePublic", "Публичная", UDim2.fromOffset(128, 30), UDim2.fromOffset(10, 40))
	button(panel, "ModeFriends", "Друзья", UDim2.fromOffset(128, 30), UDim2.fromOffset(146, 40))
	button(panel, "ModePassword", "Пароль", UDim2.fromOffset(128, 30), UDim2.fromOffset(282, 40))
	new("TextBox", {Name = "PasswordBox", PlaceholderText = "4 цифры", Text = "", Size = UDim2.fromOffset(190, 30), Position = UDim2.fromOffset(10, 78),
		BackgroundColor3 = rgb(15, 15, 10), TextColor3 = rgb(230, 220, 190), Font = Enum.Font.Code, TextSize = 20, ClearTextOnFocus = false}, panel)
	button(panel, "SizeButton", "Мест: 4", UDim2.fromOffset(200, 30), UDim2.fromOffset(210, 78))
	button(panel, "Create", "Создать отряд", UDim2.fromOffset(400, 34), UDim2.fromOffset(10, 116))
	label(panel, "Hint", "Как играть: создай отряд или кликни готовый в списке → позови людей ниже → командир жмёт «В БОЙ»", UDim2.new(1, -20, 0, 14), UDim2.fromOffset(10, 152), nil, 12, rgb(176, 168, 140))
	local list = new("ScrollingFrame", {Name = "RoomList", Size = UDim2.fromOffset(400, 142), Position = UDim2.fromOffset(10, 168),
		BackgroundTransparency = 0.6, BackgroundColor3 = rgb(0, 0, 0), BorderSizePixel = 0, ScrollBarThickness = 6,
		AutomaticCanvasSize = Enum.AutomaticSize.Y, CanvasSize = UDim2.new()}, panel)
	new("UIListLayout", {Padding = UDim.new(0, 4), SortOrder = Enum.SortOrder.LayoutOrder}, list)
	label(panel, "PeopleHead", "ЛЮДИ В ЛОББИ — КЛИКНИ, ЧТОБЫ ПОЗВАТЬ В СВОЙ ОТРЯД", UDim2.new(1, -20, 0, 18), UDim2.fromOffset(10, 318), nil, 12, rgb(214, 196, 140))
	local people = new("ScrollingFrame", {Name = "PeopleList", Size = UDim2.fromOffset(400, 190), Position = UDim2.fromOffset(10, 340),
		BackgroundTransparency = 0.6, BackgroundColor3 = rgb(0, 0, 0), BorderSizePixel = 0, ScrollBarThickness = 6,
		AutomaticCanvasSize = Enum.AutomaticSize.Y, CanvasSize = UDim2.new()}, panel)
	new("UIListLayout", {Padding = UDim.new(0, 3), SortOrder = Enum.SortOrder.LayoutOrder}, people)
	button(panel, "Start", "Начать высадку", UDim2.fromOffset(195, 36), UDim2.fromOffset(10, 540))
	button(panel, "Leave", "Выйти", UDim2.fromOffset(195, 36), UDim2.fromOffset(215, 540))
	local inviteBox = frame(panel, "InviteBox", UDim2.fromOffset(400, 52), UDim2.fromOffset(10, 582), rgb(44, 36, 20), 0.05)
	inviteBox.Visible = false
	label(inviteBox, "Text", "", UDim2.new(1, -200, 0, 52), UDim2.new(0, 8, 0, 0), nil, 13, rgb(232, 214, 158))
	button(inviteBox, "Accept", "ПРИНЯТЬ", UDim2.fromOffset(92, 36), UDim2.fromOffset(204, 8))
	button(inviteBox, "Decline", "ОТКЛОНИТЬ", UDim2.fromOffset(92, 36), UDim2.fromOffset(302, 8))

	local ending = gui("EndingScreenUI", 120)
	local er = frame(ending, "Root", full, UDim2.new(), rgb(0, 0, 0), 0)
	er.Visible = false
	label(er, "Title", "", UDim2.new(0.8, 0, 0, 60), UDim2.fromScale(0.5, 0.35), mid, 40)
	label(er, "Description", "", UDim2.new(0.6, 0, 0, 160), UDim2.fromScale(0.5, 0.52), mid, 22)
	button(er, "Continue", "В лагерь", UDim2.fromOffset(220, 44), UDim2.fromScale(0.5, 0.75), mid, true)
end

---------------------------------------------------------------- НАСТРОЙКИ И ПУСТЫЕ ОБЪЕКТЫ СКРИПТОВ
do
	SP.CameraMode = Enum.CameraMode.Classic
	SP.CameraMaxZoomDistance = 20
	SP.CameraMinZoomDistance = 0.5
	SP.EnableMouseLockOption = false
	local SPS = SP:WaitForChild("StarterPlayerScripts")
	local function ensure(parent, class, name)
		local found = parent:FindFirstChild(name)
		if found and found.ClassName ~= class then
			warn("[Сборщик] " .. name .. " имеет тип " .. found.ClassName .. ", нужен " .. class)
		elseif not found then
			new(class, {Name = name}, parent)
		end
	end
	ensure(RS, "ModuleScript", "GameConfig")
	ensure(RS, "ModuleScript", "AudioConfig")
	ensure(RS, "ModuleScript", "AudioManager")
	ensure(RS, "ModuleScript", "CameraFX")
	ensure(SSS, "ModuleScript", "SoldierMorphSystem")
	ensure(SSS, "Script", "EquipmentSystem")
	ensure(SPS, "LocalScript", "FirstPersonController")
	ensure(SPS, "LocalScript", "EquipmentClient")
end

pcall(function() CHS:SetWaypoint("Cu Chi tunnels build") end)
print("[Сборщик] Готово. Мир, префабы и UI на месте, код скриптов из .rbxlx уже внутри.")
