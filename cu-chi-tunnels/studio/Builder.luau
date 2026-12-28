--!nonstrict
--[[
	=========================================================================
	CU CHI 1968 — ПОЛНЫЙ ПОСТРОИТЕЛЬ ПЛЕЙСА (Command Bar / Script в Studio)
	=========================================================================
	Куда вставлять:
	  Вариант A (быстро): View → Command Bar → вставить целиком → Enter.
	  Вариант B (если Command Bar не принимает длинный текст):
	    ServerScriptService → Script → вставить этот же код → Play → Stop → удалить Script.

	Что создаёт:
	  * Lighting, Atmosphere, ColorCorrection, Bloom, туман;
	  * ReplicatedStorage: Modules (папка для ModuleScript), Remotes (16 событий + 4
	    BindableFunction ровно по именам из GameConfig), Tools/Pistol, RoundState;
	  * Workspace: Map_Lobby (30 игроков), Map_Surface (ночная поляна + люк + TrussPart),
	    Map_Generated, ChalkMarks, Effects;
	  * ServerStorage: MapModules (префабы 3 ярусов с коннекторами EntryPoint/ExitPoint),
	    SoldierKits (4 солдата), Enemies (3 вьетнамца + Монстр), Traps (8 ловушек), Pickups;
	  * StarterGui: HorrorHUD, LobbyUI, OldMapOverlay, WallMarkWheel, EndingScreenUI;
	  * настройки StarterPlayer под R15 и первое лицо.

	ВАЖНО: скрипты (GameConfig, Net, AudioConfig, AudioManager, FirstPersonController,
	EquipmentSystem, EquipmentInput) НЕ создаются автоматически — их нужно вставить
	из cu-chi-tunnels/src по путям из README.md. Пустых заглушек в проекте нет.
	Скрипт идемпотентен: повторный запуск пересоздаёт всё, кроме ReplicatedStorage/Modules.
]]

local CollectionService = game:GetService("CollectionService")
local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local StarterGui = game:GetService("StarterGui")
local StarterPlayer = game:GetService("StarterPlayer")
local Workspace = game:GetService("Workspace")

-- ===========================================================================
-- 0. КОНСТАНТЫ (совпадают с GameConfig.luau)
-- ===========================================================================
local T = {
	InnerWidth = 6,
	WalkHeight = 7,
	CrawlWidth = 5,
	CrawlHeight = 3.6,
	WallThickness = 2,
	SegmentLength = 24,
	DoorWidth = 7,
	DoorHeight = 7,
}

local C = {
	Mud = Color3.fromRGB(58, 46, 34),
	MudDark = Color3.fromRGB(38, 30, 22),
	Clay = Color3.fromRGB(76, 58, 40),
	Wood = Color3.fromRGB(74, 54, 34),
	WoodDark = Color3.fromRGB(46, 34, 22),
	Concrete = Color3.fromRGB(74, 72, 64),
	Steel = Color3.fromRGB(60, 58, 52),
	Rust = Color3.fromRGB(92, 52, 30),
	Olive = Color3.fromRGB(66, 72, 46),
	Canvas = Color3.fromRGB(84, 76, 52),
	Grass = Color3.fromRGB(36, 44, 26),
	Skin = Color3.fromRGB(122, 88, 60),
	Cloth = Color3.fromRGB(32, 34, 24),
	Paper = Color3.fromRGB(198, 184, 152),
	Ink = Color3.fromRGB(38, 32, 24),
	Blood = Color3.fromRGB(112, 20, 16),
	Black = Color3.fromRGB(8, 8, 8),
	White = Color3.fromRGB(226, 222, 206),
}

-- ===========================================================================
-- 1. ХЕЛПЕРЫ
-- ===========================================================================
local function wipe(parent, name)
	local existing = parent:FindFirstChild(name)
	if existing then
		existing:Destroy()
	end
end

local function keep(parent, name, className)
	local existing = parent:FindFirstChild(name)
	if existing and existing.ClassName == className then
		return existing
	end
	if existing then
		existing:Destroy()
	end
	local inst = Instance.new(className)
	inst.Name = name
	inst.Parent = parent
	return inst
end

local function fresh(parent, name, className)
	wipe(parent, name)
	local inst = Instance.new(className or "Folder")
	inst.Name = name
	inst.Parent = parent
	return inst
end

local function model(parent, name)
	local mdl = Instance.new("Model")
	mdl.Name = name
	mdl.Parent = parent
	return mdl
end

local function part(parent, name, size, cframe, color, material, opts)
	opts = opts or {}
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = cframe
	p.Anchored = opts.anchored ~= false
	p.CanCollide = opts.collide ~= false
	p.CanTouch = opts.touch ~= false
	p.CanQuery = opts.query ~= false
	p.CastShadow = opts.shadow ~= false
	p.Color = color or C.Mud
	p.Material = material or Enum.Material.Mud
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Transparency = opts.transparency or 0
	if opts.shape then
		p.Shape = opts.shape
	end
	if opts.attribute then
		p:SetAttribute(opts.attribute[1], opts.attribute[2])
	end
	p.Parent = parent
	return p
end

local function weld(partA, partB)
	local w = Instance.new("WeldConstraint")
	w.Part0 = partA
	w.Part1 = partB
	w.Parent = partA
	return w
end

local function gearPart(parent, name, size, position, color, material, mount)
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Position = position
	p.Anchored = false
	p.CanCollide = false
	p.CanTouch = false
	p.CanQuery = false
	p.Massless = true
	p.CastShadow = false
	p.Color = color
	p.Material = material or Enum.Material.Ground
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p:SetAttribute("HideInFirstPerson", true)
	p.Parent = parent
	if mount then
		weld(p, mount)
	end
	return p
end

local function surfaceText(parentPart, face, text, color, name)
	local gui = Instance.new("SurfaceGui")
	gui.Name = "BoardGui"
	gui.Face = face
	gui.LightInfluence = 0.15
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 64
	gui.Parent = parentPart
	local label = Instance.new("TextLabel")
	label.Name = name or "BoardText"
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Text = text
	label.TextColor3 = color or C.Paper
	label.Font = Enum.Font.Code
	label.TextScaled = true
	label.TextWrapped = true
	label.Parent = gui
	return label
end

local function ui(parent, className, name, props)
	local inst = Instance.new(className)
	inst.Name = name
	for key, value in pairs(props or {}) do
		inst[key] = value
	end
	inst.Parent = parent
	return inst
end

local function roundCorners(guiObject, radius)
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, radius or 3)
	corner.Parent = guiObject
end

-- ===========================================================================
-- 2. ОСВЕЩЕНИЕ И ПОСТ-ЭФФЕКТЫ (ретро-реалистика 2000-х)
-- ===========================================================================
warn("[Builder] 1/7 освещение")
Lighting.Brightness = 0.15
Lighting.Ambient = Color3.fromRGB(9, 11, 8)
Lighting.OutdoorAmbient = Color3.fromRGB(17, 21, 15)
Lighting.ClockTime = 2.4
Lighting.GeographicLatitude = 11
Lighting.ExposureCompensation = -0.35
Lighting.FogColor = Color3.fromRGB(9, 12, 8)
Lighting.FogStart = 6
Lighting.FogEnd = 52
Lighting.GlobalShadows = true
Lighting.EnvironmentDiffuseScale = 0.12
Lighting.EnvironmentSpecularScale = 0.05
local technologyOk = pcall(function()
	Lighting.Technology = Enum.Technology.ShadowMap
end)
if not technologyOk then
	warn("[Builder] Lighting.Technology нельзя выставить из скрипта — поставь ShadowMap вручную в Properties")
end

wipe(Lighting, "CuChi_ColorCorrection")
local colorCorrection = Instance.new("ColorCorrectionEffect")
colorCorrection.Name = "CuChi_ColorCorrection"
colorCorrection.Brightness = -0.02
colorCorrection.Contrast = 0.15
colorCorrection.Saturation = -0.3
colorCorrection.TintColor = Color3.fromRGB(220, 230, 184)
colorCorrection.Parent = Lighting

wipe(Lighting, "CuChi_Bloom")
local bloom = Instance.new("BloomEffect")
bloom.Name = "CuChi_Bloom"
bloom.Intensity = 0.35
bloom.Size = 26
bloom.Threshold = 1.4
bloom.Parent = Lighting

wipe(Lighting, "CuChi_Atmosphere")
local atmosphere = Instance.new("Atmosphere")
atmosphere.Name = "CuChi_Atmosphere"
atmosphere.Density = 0.42
atmosphere.Offset = 0.15
atmosphere.Color = Color3.fromRGB(68, 78, 62)
atmosphere.Decay = Color3.fromRGB(30, 34, 28)
atmosphere.Glare = 0.15
atmosphere.Haze = 3.5
atmosphere.Parent = Lighting

Workspace.Gravity = 196.2
Workspace.FallenPartsDestroyHeight = -320

-- ===========================================================================
-- 3. REPLICATEDSTORAGE: Modules, Remotes, Tools, RoundState
-- ===========================================================================
warn("[Builder] 2/7 ReplicatedStorage")

-- Modules НИКОГДА не пересоздаём: там уже могут лежать вставленные ModuleScript.
keep(ReplicatedStorage, "Modules", "Folder")

local remotes = fresh(ReplicatedStorage, "Remotes", "Folder")

local remoteEvents = {
	"RE_SetCrawl",
	"RE_Fire",
	"RE_Flashlight",
	"RE_Chalk",
	"RE_MapRequest",
	"RE_Interact",
	"RE_Pickup",
	"RE_LobbyAction",
	"RE_MapData",
	"RE_Notify",
	"RE_LobbyState",
	"RE_Jumpscare",
	"RE_Objective",
	"RE_Ending",
	"RE_EnemyAlert",
	"RE_ChalkPaint",
}
for _, name in ipairs(remoteEvents) do
	local remote = Instance.new("RemoteEvent")
	remote.Name = name
	remote.Parent = remotes
end

local bindableNames = { "BE_GiveAmmo", "BE_GiveBattery", "BE_HealPlayer", "BE_SetDeployed" }
for _, name in ipairs(bindableNames) do
	local fn = Instance.new("BindableFunction")
	fn.Name = name
	fn.Parent = remotes
end

local bindableEventNames = { "BE_StartRound", "BE_RequestEnding", "BE_RoundPhase" }
for _, name in ipairs(bindableEventNames) do
	local event = Instance.new("BindableEvent")
	event.Name = name
	event.Parent = remotes
end

-- Пистолет M1911: настоящий Tool (не ломается: всё приварено, CanCollide=false)
local toolsFolder = fresh(ReplicatedStorage, "Tools", "Folder")
local pistol = Instance.new("Tool")
pistol.Name = "Pistol"
pistol.RequiresHandle = true
pistol.CanBeDropped = false
pistol.ToolTip = "M1911 — 7 патронов"
pistol.Parent = toolsFolder

local handle = Instance.new("Part")
handle.Name = "Handle"
handle.Size = Vector3.new(0.34, 0.5, 1.25)
handle.Position = Vector3.new(0, 0, 0)
handle.Anchored = false
handle.CanCollide = false
handle.CanQuery = false
handle.CanTouch = false
handle.Massless = true
handle.Color = Color3.fromRGB(46, 42, 38)
handle.Material = Enum.Material.CorrodedMetal
handle.TopSurface = Enum.SurfaceType.Smooth
handle.BottomSurface = Enum.SurfaceType.Smooth
handle.Parent = pistol

local slide = Instance.new("Part")
slide.Name = "Slide"
slide.Size = Vector3.new(0.3, 0.26, 1.35)
slide.Position = Vector3.new(0, 0.34, -0.1)
slide.Anchored = false
slide.CanCollide = false
slide.CanQuery = false
slide.CanTouch = false
slide.Massless = true
slide.Color = Color3.fromRGB(58, 56, 50)
slide.Material = Enum.Material.CorrodedMetal
slide.TopSurface = Enum.SurfaceType.Smooth
slide.BottomSurface = Enum.SurfaceType.Smooth
slide.Parent = pistol
weld(handle, slide)

local grip = Instance.new("Part")
grip.Name = "Grip"
grip.Size = Vector3.new(0.3, 0.7, 0.42)
grip.Position = Vector3.new(0, -0.5, 0.28)
grip.Anchored = false
grip.CanCollide = false
grip.CanQuery = false
grip.Massless = true
grip.Color = Color3.fromRGB(40, 30, 22)
grip.Material = Enum.Material.WoodPlanks
grip.TopSurface = Enum.SurfaceType.Smooth
grip.BottomSurface = Enum.SurfaceType.Smooth
grip.Parent = pistol
weld(handle, grip)

local trigger = Instance.new("Part")
trigger.Name = "Trigger"
trigger.Size = Vector3.new(0.12, 0.22, 0.14)
trigger.Position = Vector3.new(0, -0.2, 0.36)
trigger.Anchored = false
trigger.CanCollide = false
trigger.CanQuery = false
trigger.Massless = true
trigger.Color = Color3.fromRGB(30, 28, 24)
trigger.Material = Enum.Material.CorrodedMetal
trigger.Parent = pistol
weld(handle, trigger)

local muzzle = Instance.new("Attachment")
muzzle.Name = "Muzzle"
muzzle.Position = Vector3.new(0, 0.34, -0.85)
muzzle.Parent = handle

local roundState = fresh(ReplicatedStorage, "RoundState", "Folder")
local mapGraph = Instance.new("StringValue")
mapGraph.Name = "MapGraph"
mapGraph.Value = ""
mapGraph.Parent = roundState
local roundSeed = Instance.new("NumberValue")
roundSeed.Name = "Seed"
roundSeed.Value = 0
roundSeed.Parent = roundState

local function buildInterface()
-- ===========================================================================
-- 4. STARTERGUI: HorrorHUD
-- ===========================================================================
warn("[Builder] 3/7 интерфейс")
local function clearStarterGui(name)
	local existing = StarterGui:FindFirstChild(name)
	if existing then
		existing:Destroy()
	end
end

clearStarterGui("HorrorHUD")
local hud = Instance.new("ScreenGui")
hud.Name = "HorrorHUD"
hud.ResetOnSpawn = false
hud.IgnoreGuiInset = true
hud.DisplayOrder = 20
hud.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
hud.Parent = StarterGui

-- Точка-прицел 6x6 с чёрной обводкой
local reticle = ui(hud, "Frame", "Reticle", {
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.5),
	Size = UDim2.fromOffset(6, 6),
	BackgroundColor3 = C.White,
	BorderSizePixel = 0,
	BackgroundTransparency = 0.05,
})
local reticleStroke = Instance.new("UIStroke")
reticleStroke.Thickness = 2
reticleStroke.Color = Color3.fromRGB(0, 0, 0)
reticleStroke.Transparency = 0
reticleStroke.Parent = reticle

-- Виньетка из четырёх градиентов (без внешних картинок)
local vignette = ui(hud, "Frame", "Vignette", {
	Size = UDim2.fromScale(1, 1),
	BackgroundTransparency = 1,
})
local function vignetteStrip(name, size, position, rotation)
	local strip = ui(vignette, "Frame", name, {
		Size = size,
		Position = position,
		BackgroundColor3 = Color3.fromRGB(0, 0, 0),
		BorderSizePixel = 0,
	})
	local gradient = Instance.new("UIGradient")
	gradient.Rotation = rotation
	gradient.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 0.05),
		NumberSequenceKeypoint.new(0.55, 0.55),
		NumberSequenceKeypoint.new(1, 1),
	})
	gradient.Parent = strip
	return strip
end
vignetteStrip("Top", UDim2.new(1, 0, 0.24, 0), UDim2.fromScale(0, 0), 90)
vignetteStrip("Bottom", UDim2.new(1, 0, 0.28, 0), UDim2.fromScale(0, 0.72), 270)
vignetteStrip("Left", UDim2.new(0.18, 0, 1, 0), UDim2.fromScale(0, 0), 0)
vignetteStrip("Right", UDim2.new(0.18, 0, 1, 0), UDim2.fromScale(0.82, 0), 180)

local damage = ui(hud, "Frame", "DamageOverlay", {
	Size = UDim2.fromScale(1, 1),
	BackgroundColor3 = C.Blood,
	BorderSizePixel = 0,
	BackgroundTransparency = 1,
})
local damageGradient = Instance.new("UIGradient")
damageGradient.Rotation = 90
damageGradient.Transparency = NumberSequence.new({
	NumberSequenceKeypoint.new(0, 1),
	NumberSequenceKeypoint.new(0.5, 0.35),
	NumberSequenceKeypoint.new(1, 1),
})
damageGradient.Parent = damage

-- Плёночное зерно: встроенная текстура клиента, тайлится, полупрозрачная
local filmGrain = ui(hud, "ImageLabel", "FilmGrain", {
	Size = UDim2.fromScale(1, 1),
	BackgroundTransparency = 1,
	Image = "rbxasset://textures/particles/smoke_main.dds",
	ImageTransparency = 0.92,
	ScaleType = Enum.ScaleType.Tile,
	TileSize = UDim2.fromOffset(220, 220),
	Active = false,
})
filmGrain.ResampleMode = Enum.ResampleMode.Pixelated

-- Нижняя панель: патроны / фонарь / батарея / мел
local ammoLabel = ui(hud, "TextLabel", "AmmoLabel", {
	AnchorPoint = Vector2.new(0, 1),
	Position = UDim2.new(0, 18, 1, -18),
	Size = UDim2.fromOffset(220, 22),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	TextSize = 17,
	TextXAlignment = Enum.TextXAlignment.Left,
	TextColor3 = C.White,
	Text = "M1911  7 / 7",
})
local ammoStroke = Instance.new("UIStroke")
ammoStroke.Thickness = 1.6
ammoStroke.Color = C.Black
ammoStroke.Parent = ammoLabel

local flashlightLabel = ui(hud, "TextLabel", "FlashlightLabel", {
	AnchorPoint = Vector2.new(0, 1),
	Position = UDim2.new(0, 18, 1, -42),
	Size = UDim2.fromOffset(220, 20),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	TextSize = 15,
	TextXAlignment = Enum.TextXAlignment.Left,
	TextColor3 = Color3.fromRGB(196, 190, 168),
	Text = "ФОНАРЬ: ВЫКЛ",
})
local flashlightStroke = Instance.new("UIStroke")
flashlightStroke.Thickness = 1.4
flashlightStroke.Color = C.Black
flashlightStroke.Parent = flashlightLabel

local batteryLabel = ui(hud, "TextLabel", "BatteryLabel", {
	AnchorPoint = Vector2.new(1, 1),
	Position = UDim2.new(1, -18, 1, -44),
	Size = UDim2.fromOffset(200, 18),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	TextSize = 14,
	TextXAlignment = Enum.TextXAlignment.Right,
	TextColor3 = Color3.fromRGB(196, 190, 168),
	Text = "БАТАРЕЯ  100%",
})
local batteryStroke = Instance.new("UIStroke")
batteryStroke.Thickness = 1.4
batteryStroke.Color = C.Black
batteryStroke.Parent = batteryLabel

local batteryFrame = ui(hud, "Frame", "BatteryFrame", {
	AnchorPoint = Vector2.new(1, 1),
	Position = UDim2.new(1, -18, 1, -20),
	Size = UDim2.fromOffset(200, 12),
	BackgroundColor3 = Color3.fromRGB(28, 26, 22),
	BorderSizePixel = 0,
	BackgroundTransparency = 0.25,
})
roundCorners(batteryFrame, 2)
local batteryFill = ui(batteryFrame, "Frame", "BatteryFill", {
	Size = UDim2.fromScale(1, 1),
	BackgroundColor3 = Color3.fromRGB(150, 158, 106),
	BorderSizePixel = 0,
})
roundCorners(batteryFill, 2)

local chalkLabel = ui(hud, "TextLabel", "ChalkLabel", {
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -20),
	Size = UDim2.fromOffset(200, 18),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	TextSize = 14,
	TextColor3 = Color3.fromRGB(176, 172, 150),
	Text = "МЕЛ  0/24",
})
local chalkStroke = Instance.new("UIStroke")
chalkStroke.Thickness = 1.4
chalkStroke.Color = C.Black
chalkStroke.Parent = chalkLabel

local sectorLabel = ui(hud, "TextLabel", "SectorLabel", {
	Position = UDim2.fromOffset(18, 16),
	Size = UDim2.fromOffset(520, 20),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	TextSize = 15,
	TextXAlignment = Enum.TextXAlignment.Left,
	TextColor3 = Color3.fromRGB(188, 182, 158),
	Text = "",
})
local sectorStroke = Instance.new("UIStroke")
sectorStroke.Thickness = 1.4
sectorStroke.Color = C.Black
sectorStroke.Parent = sectorLabel

local oxygenFrame = ui(hud, "Frame", "OxygenFrame", {
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 22),
	Size = UDim2.fromOffset(240, 16),
	BackgroundColor3 = Color3.fromRGB(24, 30, 34),
	BorderSizePixel = 0,
	BackgroundTransparency = 0.35,
	Visible = false,
})
roundCorners(oxygenFrame, 3)
local oxygenFill = ui(oxygenFrame, "Frame", "OxygenFill", {
	Size = UDim2.fromScale(1, 1),
	BackgroundColor3 = Color3.fromRGB(120, 190, 200),
	BorderSizePixel = 0,
})
roundCorners(oxygenFill, 3)
local oxygenLabel = ui(hud, "TextLabel", "OxygenLabel", {
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 2),
	Size = UDim2.fromOffset(240, 18),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	TextSize = 13,
	TextColor3 = Color3.fromRGB(196, 214, 214),
	Text = "КИСЛОРОД 100%",
	Visible = false,
})
local oxygenStroke = Instance.new("UIStroke")
oxygenStroke.Thickness = 1.4
oxygenStroke.Color = C.Black
oxygenStroke.Parent = oxygenLabel

local hintLabel = ui(hud, "TextLabel", "HintLabel", {
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -90),
	Size = UDim2.fromOffset(620, 22),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	TextSize = 16,
	TextColor3 = Color3.fromRGB(214, 206, 178),
	Text = "",
	Visible = false,
})
local hintStroke = Instance.new("UIStroke")
hintStroke.Thickness = 1.6
hintStroke.Color = C.Black
hintStroke.Parent = hintLabel

-- ===========================================================================
-- 5. STARTERGUI: OldMapOverlay (старая бумажная карта)
-- ===========================================================================
clearStarterGui("OldMapOverlay")
local mapOverlay = Instance.new("ScreenGui")
mapOverlay.Name = "OldMapOverlay"
mapOverlay.ResetOnSpawn = false
mapOverlay.IgnoreGuiInset = true
mapOverlay.DisplayOrder = 30
mapOverlay.Enabled = false
mapOverlay.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
mapOverlay.Parent = StarterGui

local paper = ui(mapOverlay, "Frame", "Paper", {
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.5),
	Size = UDim2.fromScale(0.62, 0.84),
	BackgroundColor3 = C.Paper,
	BorderSizePixel = 0,
})
roundCorners(paper, 2)
local paperShade = Instance.new("UIGradient")
paperShade.Rotation = 28
paperShade.Color = ColorSequence.new({
	ColorSequenceKeypoint.new(0, Color3.fromRGB(206, 192, 160)),
	ColorSequenceKeypoint.new(0.48, Color3.fromRGB(176, 160, 126)),
	ColorSequenceKeypoint.new(0.52, Color3.fromRGB(208, 194, 162)),
	ColorSequenceKeypoint.new(1, Color3.fromRGB(166, 150, 116)),
})
paperShade.Parent = paper
local paperGrain = ui(paper, "ImageLabel", "PaperGrain", {
	Size = UDim2.fromScale(1, 1),
	BackgroundTransparency = 1,
	Image = "rbxasset://textures/particles/smoke_main.dds",
	ImageTransparency = 0.82,
	ScaleType = Enum.ScaleType.Tile,
	TileSize = UDim2.fromOffset(160, 160),
	Active = false,
})
paperGrain.ResampleMode = Enum.ResampleMode.Pixelated

local mapTitle = ui(paper, "TextLabel", "MapTitle", {
	Position = UDim2.fromScale(0.04, 0.02),
	Size = UDim2.new(0.92, 0, 0.08, 0),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	Text = "СТАРАЯ КАРТА — ТУННЕЛИ КУТИ",
	TextColor3 = C.Ink,
	TextSize = 22,
	TextXAlignment = Enum.TextXAlignment.Left,
})

local tabBar = ui(paper, "Frame", "TabBar", {
	Position = UDim2.fromScale(0.04, 0.11),
	Size = UDim2.new(0.92, 0, 0.07, 0),
	BackgroundTransparency = 1,
})
for index = 1, 3 do
	local tab = ui(tabBar, "TextButton", "Tab_" .. index, {
		Position = UDim2.fromScale((index - 1) * 0.26, 0),
		Size = UDim2.fromScale(0.24, 1),
		BackgroundColor3 = Color3.fromRGB(168, 152, 118),
		BorderSizePixel = 0,
		Font = Enum.Font.Code,
		Text = "ЯРУС " .. index,
		TextColor3 = C.Ink,
		TextSize = 16,
		AutoButtonColor = true,
	})
	roundCorners(tab, 2)
end

local mapCanvas = ui(paper, "Frame", "MapCanvas", {
	Position = UDim2.fromScale(0.04, 0.2),
	Size = UDim2.new(0.92, 0, 0.7, 0),
	BackgroundColor3 = Color3.fromRGB(186, 172, 138),
	BorderSizePixel = 0,
	ClipsDescendants = true,
	BackgroundTransparency = 1,
})

local mapStatus = ui(paper, "TextLabel", "MapStatus", {
	Position = UDim2.fromScale(0.04, 0.91),
	Size = UDim2.new(0.68, 0, 0.06, 0),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	Text = "КАРТА ОТРЯДА",
	TextColor3 = C.Ink,
	TextSize = 14,
	TextXAlignment = Enum.TextXAlignment.Left,
})

local mapClose = ui(paper, "TextButton", "Btn_Close", {
	AnchorPoint = Vector2.new(1, 0),
	Position = UDim2.new(0.96, 0, 0.91, 0),
	Size = UDim2.fromScale(0.2, 0.06),
	BackgroundColor3 = Color3.fromRGB(150, 134, 102),
	BorderSizePixel = 0,
	Font = Enum.Font.Code,
	Text = "ЗАКРЫТЬ [M]",
	TextColor3 = C.Ink,
	TextSize = 13,
})

-- ===========================================================================
-- 6. STARTERGUI: WallMarkWheel
-- ===========================================================================
clearStarterGui("WallMarkWheel")
local markWheel = Instance.new("ScreenGui")
markWheel.Name = "WallMarkWheel"
markWheel.ResetOnSpawn = false
markWheel.IgnoreGuiInset = true
markWheel.DisplayOrder = 32
markWheel.Enabled = false
markWheel.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
markWheel.Parent = StarterGui

local wheelRoot = ui(markWheel, "Frame", "Wheel", {
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.5),
	Size = UDim2.fromOffset(420, 300),
	BackgroundColor3 = Color3.fromRGB(18, 17, 14),
	BackgroundTransparency = 0.08,
	BorderSizePixel = 0,
})
roundCorners(wheelRoot, 6)
local wheelStroke = Instance.new("UIStroke")
wheelStroke.Thickness = 2
wheelStroke.Color = Color3.fromRGB(96, 92, 74)
wheelStroke.Parent = wheelRoot

local wheelTitle = ui(wheelRoot, "TextLabel", "Title", {
	Position = UDim2.new(0, 14, 0, 10),
	Size = UDim2.new(1, -28, 0, 28),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	Text = "МЕЛ — ВЫБЕРИ ЗНАК (1-4)",
	TextColor3 = C.Paper,
	TextSize = 17,
	TextXAlignment = Enum.TextXAlignment.Left,
})

local glyphLayout = {
	{ key = "arrow", text = "→  ВПЕРЁД", position = UDim2.fromOffset(14, 52) },
	{ key = "cross", text = "✖  ОПАСНО", position = UDim2.fromOffset(212, 52) },
	{ key = "skull", text = "☠  СМЕРТЬ", position = UDim2.fromOffset(14, 104) },
	{ key = "check", text = "✔  ЧИСТО", position = UDim2.fromOffset(212, 104) },
}
for _, glyph in ipairs(glyphLayout) do
	local button = ui(wheelRoot, "TextButton", "Glyph_" .. glyph.key, {
		Position = glyph.position,
		Size = UDim2.fromOffset(190, 44),
		BackgroundColor3 = Color3.fromRGB(44, 42, 34),
		BorderSizePixel = 0,
		Font = Enum.Font.Code,
		Text = glyph.text,
		TextColor3 = C.Paper,
		TextSize = 16,
		AutoButtonColor = true,
	})
	roundCorners(button, 3)
	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 1.5
	stroke.Color = Color3.fromRGB(96, 92, 74)
	stroke.Parent = button
end

local wheelHint = ui(wheelRoot, "TextLabel", "Hint", {
	Position = UDim2.fromOffset(14, 158),
	Size = UDim2.new(1, -28, 0, 40),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	Text = "Наведись на стену и нажми знак. Отметку увидят все бойцы отряда.",
	TextColor3 = Color3.fromRGB(176, 170, 148),
	TextSize = 13,
	TextWrapped = true,
	TextXAlignment = Enum.TextXAlignment.Left,
})

local wheelClose = ui(wheelRoot, "TextButton", "Btn_Close", {
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.fromScale(0.5, 0.95),
	Size = UDim2.fromOffset(160, 30),
	BackgroundColor3 = Color3.fromRGB(56, 30, 26),
	BorderSizePixel = 0,
	Font = Enum.Font.Code,
	Text = "ОТМЕНА [ESC]",
	TextColor3 = C.Paper,
	TextSize = 14,
})
roundCorners(wheelClose, 3)

-- ===========================================================================
-- 7. STARTERGUI: EndingScreenUI
-- ===========================================================================
clearStarterGui("EndingScreenUI")
local endingGui = Instance.new("ScreenGui")
endingGui.Name = "EndingScreenUI"
endingGui.ResetOnSpawn = false
endingGui.IgnoreGuiInset = true
endingGui.DisplayOrder = 40
endingGui.Enabled = false
endingGui.Parent = StarterGui

local endingBack = ui(endingGui, "Frame", "Back", {
	Size = UDim2.fromScale(1, 1),
	BackgroundColor3 = C.Black,
	BorderSizePixel = 0,
	BackgroundTransparency = 0.02,
})
local endingTitle = ui(endingBack, "TextLabel", "EndingTitle", {
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.42),
	Size = UDim2.fromScale(0.8, 0.16),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	Text = "КОНЦОВКА",
	TextColor3 = Color3.fromRGB(206, 194, 164),
	TextScaled = true,
})
local endingSubtitle = ui(endingBack, "TextLabel", "EndingSubtitle", {
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.56),
	Size = UDim2.fromScale(0.7, 0.1),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	Text = "",
	TextColor3 = Color3.fromRGB(150, 142, 122),
	TextSize = 18,
	TextWrapped = true,
})
local endingButton = ui(endingBack, "TextButton", "Btn_Lobby", {
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.74),
	Size = UDim2.fromOffset(240, 44),
	BackgroundColor3 = Color3.fromRGB(52, 50, 40),
	BorderSizePixel = 0,
	Font = Enum.Font.Code,
	Text = "ВЕРНУТЬСЯ В ЛАГЕРЬ",
	TextColor3 = C.Paper,
	TextSize = 16,
})
roundCorners(endingButton, 4)

-- ===========================================================================
-- 8. STARTERGUI: LobbyUI (30 игроков, комнаты, пароль, состав отряда)
-- ===========================================================================
clearStarterGui("LobbyUI")
local lobbyGui = Instance.new("ScreenGui")
lobbyGui.Name = "LobbyUI"
lobbyGui.ResetOnSpawn = false
lobbyGui.IgnoreGuiInset = true
lobbyGui.DisplayOrder = 25
lobbyGui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
lobbyGui.Parent = StarterGui

local lobbyPanel = ui(lobbyGui, "Frame", "Panel", {
	AnchorPoint = Vector2.new(0, 0.5),
	Position = UDim2.new(0, 24, 0.5, 0),
	Size = UDim2.fromOffset(430, 560),
	BackgroundColor3 = Color3.fromRGB(16, 18, 14),
	BackgroundTransparency = 0.06,
	BorderSizePixel = 0,
})
roundCorners(lobbyPanel, 6)
local lobbyStroke = Instance.new("UIStroke")
lobbyStroke.Thickness = 2
lobbyStroke.Color = Color3.fromRGB(74, 82, 52)
lobbyStroke.Parent = lobbyPanel

local lobbyTitle = ui(lobbyPanel, "TextLabel", "Title", {
	Position = UDim2.fromOffset(18, 14),
	Size = UDim2.new(1, -36, 0, 30),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	Text = "CU CHI 1968 — ЛАГЕРЬ ОТРЯДА",
	TextColor3 = Color3.fromRGB(214, 204, 170),
	TextSize = 19,
	TextXAlignment = Enum.TextXAlignment.Left,
})
local lobbySubtitle = ui(lobbyPanel, "TextLabel", "Subtitle", {
	Position = UDim2.fromOffset(18, 44),
	Size = UDim2.new(1, -36, 0, 20),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	Text = "Отряд 1–4 бойца. Комнаты: публичные, для друзей, по паролю.",
	TextColor3 = Color3.fromRGB(140, 146, 116),
	TextSize = 12,
	TextXAlignment = Enum.TextXAlignment.Left,
})

local function lobbyButton(name, text, position, size, color)
	local button = ui(lobbyPanel, "TextButton", name, {
		Position = position,
		Size = size,
		BackgroundColor3 = color or Color3.fromRGB(40, 46, 32),
		BorderSizePixel = 0,
		Font = Enum.Font.Code,
		Text = text,
		TextColor3 = C.Paper,
		TextSize = 14,
	})
	roundCorners(button, 3)
	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 1.4
	stroke.Color = Color3.fromRGB(86, 94, 62)
	stroke.Parent = button
	return button
end

lobbyButton("Btn_CreateSquad", "СОЗДАТЬ ОТРЯД", UDim2.fromOffset(18, 74), UDim2.fromOffset(190, 36))
lobbyButton("Btn_Visibility", "ПУБЛИЧНАЯ", UDim2.fromOffset(222, 74), UDim2.fromOffset(190, 36), Color3.fromRGB(34, 40, 30))
lobbyButton("Btn_FriendsOnly", "ТОЛЬКО ДРУЗЬЯ", UDim2.fromOffset(18, 118), UDim2.fromOffset(190, 36), Color3.fromRGB(34, 40, 30))
lobbyButton("Btn_Refresh", "ОБНОВИТЬ СПИСОК", UDim2.fromOffset(222, 118), UDim2.fromOffset(190, 36), Color3.fromRGB(34, 40, 30))

local passwordBox = ui(lobbyPanel, "TextBox", "PasswordBox", {
	Position = UDim2.fromOffset(18, 164),
	Size = UDim2.fromOffset(120, 32),
	BackgroundColor3 = Color3.fromRGB(28, 30, 24),
	BorderSizePixel = 0,
	Font = Enum.Font.Code,
	PlaceholderText = "КОД 4 ЦИФРЫ",
	Text = "",
	TextColor3 = C.Paper,
	TextSize = 14,
	ClearTextOnFocus = false,
})
roundCorners(passwordBox, 3)
lobbyButton("Btn_FindPassword", "ВОЙТИ ПО КОДУ", UDim2.fromOffset(150, 164), UDim2.fromOffset(262, 32), Color3.fromRGB(44, 38, 28))

local roomList = ui(lobbyPanel, "ScrollingFrame", "RoomList", {
	Position = UDim2.fromOffset(18, 206),
	Size = UDim2.new(1, -36, 0, 190),
	BackgroundColor3 = Color3.fromRGB(22, 24, 19),
	BorderSizePixel = 0,
	CanvasSize = UDim2.new(0, 0, 0, 0),
	ScrollBarThickness = 5,
	ScrollingDirection = Enum.ScrollingDirection.Y,
})
roundCorners(roomList, 3)
local roomListLayout = Instance.new("UIListLayout")
roomListLayout.Padding = UDim.new(0, 4)
roomListLayout.Parent = roomList
local roomListPadding = Instance.new("UIPadding")
roomListPadding.PaddingTop = UDim.new(0, 6)
roomListPadding.PaddingLeft = UDim.new(0, 6)
roomListPadding.PaddingRight = UDim.new(0, 6)
roomListPadding.Parent = roomList

local squadBar = ui(lobbyPanel, "Frame", "SquadBar", {
	Position = UDim2.fromOffset(18, 408),
	Size = UDim2.new(1, -36, 0, 56),
	BackgroundColor3 = Color3.fromRGB(22, 24, 19),
	BorderSizePixel = 0,
})
roundCorners(squadBar, 3)
for index = 1, 4 do
	local slot = ui(squadBar, "TextLabel", "Slot_" .. index, {
		Position = UDim2.fromOffset(8 + (index - 1) * 98, 6),
		Size = UDim2.fromOffset(92, 44),
		BackgroundColor3 = Color3.fromRGB(34, 38, 28),
		BorderSizePixel = 0,
		Font = Enum.Font.Code,
		Text = "СЛОТ " .. index,
		TextColor3 = Color3.fromRGB(140, 146, 116),
		TextSize = 12,
		TextWrapped = true,
	})
	roundCorners(slot, 3)
end

lobbyButton("Btn_Start", "ВЫСАДКА В ТУННЕЛИ", UDim2.fromOffset(18, 476), UDim2.fromOffset(256, 40), Color3.fromRGB(60, 44, 28))
lobbyButton("Btn_Leave", "ПОКИНУТЬ ОТРЯД", UDim2.fromOffset(286, 476), UDim2.fromOffset(126, 40), Color3.fromRGB(38, 30, 28))

local lobbyStatus = ui(lobbyPanel, "TextLabel", "Status", {
	Position = UDim2.fromOffset(18, 522),
	Size = UDim2.new(1, -36, 0, 24),
	BackgroundTransparency = 1,
	Font = Enum.Font.Code,
	Text = "Открыто концовок: 0 / 5",
	TextColor3 = Color3.fromRGB(178, 168, 138),
	TextSize = 13,
	TextXAlignment = Enum.TextXAlignment.Left,
})

warn("[Builder] интерфейс готов")
end

buildInterface()

local function buildPrefabs()
-- ===========================================================================
-- 9. ГЕОМЕТРИЯ: комнаты и коридоры с коннекторами
-- ===========================================================================
warn("[Builder] 4/7 префабы туннелей")
local mapModules = fresh(ServerStorage, "MapModules", "Folder")

local function connector(mdl, name, position, lookDirection)
	local c = part(mdl, name, Vector3.new(0.6, 0.6, 0.6), CFrame.lookAt(position, position + lookDirection), Color3.fromRGB(200, 60, 200), Enum.Material.CorrodedMetal, {
		collide = false,
		touch = false,
		query = false,
		shadow = false,
		transparency = 1,
	})
	c:SetAttribute("Connector", true)
	CollectionService:AddTag(c, "Connector")
	return c
end

-- side: "West" (-X), "East" (+X), "North" (-Z), "South" (+Z)
local function sideInfo(side, hx, hz, t)
	if side == "West" then
		return Vector3.new(-hx - t, 0, 0), Vector3.new(1, 0, 0)
	elseif side == "East" then
		return Vector3.new(hx + t, 0, 0), Vector3.new(-1, 0, 0)
	elseif side == "North" then
		return Vector3.new(0, 0, -hz - t), Vector3.new(0, 0, 1)
	else
		return Vector3.new(0, 0, hz + t), Vector3.new(0, 0, -1)
	end
end

local function wallOnSide(mdl, side, hx, hz, height, doorWidth, doorHeight, color, material)
	local t = T.WallThickness
	local wallColor = color
	local wallMaterial = material
	if side == "West" or side == "East" then
		local x = (side == "West") and (-hx - t / 2) or (hx + t / 2)
		local zSpan = hz + t
		local pieceLength = zSpan - doorWidth / 2
		part(mdl, "Wall_" .. side .. "_A", Vector3.new(t, height, pieceLength), CFrame.new(x, height / 2, -(doorWidth / 2 + pieceLength / 2)), wallColor, wallMaterial)
		part(mdl, "Wall_" .. side .. "_B", Vector3.new(t, height, pieceLength), CFrame.new(x, height / 2, doorWidth / 2 + pieceLength / 2), wallColor, wallMaterial)
		if height > doorHeight then
			part(mdl, "Wall_" .. side .. "_Lintel", Vector3.new(t, height - doorHeight, doorWidth), CFrame.new(x, doorHeight + (height - doorHeight) / 2, 0), wallColor, wallMaterial)
		end
	else
		local z = (side == "North") and (-hz - t / 2) or (hz + t / 2)
		local xSpan = hx + t
		local pieceLength = xSpan - doorWidth / 2
		part(mdl, "Wall_" .. side .. "_A", Vector3.new(pieceLength, height, t), CFrame.new(-(doorWidth / 2 + pieceLength / 2), height / 2, z), wallColor, wallMaterial)
		part(mdl, "Wall_" .. side .. "_B", Vector3.new(pieceLength, height, t), CFrame.new(doorWidth / 2 + pieceLength / 2, height / 2, z), wallColor, wallMaterial)
		if height > doorHeight then
			part(mdl, "Wall_" .. side .. "_Lintel", Vector3.new(doorWidth, height - doorHeight, t), CFrame.new(0, doorHeight + (height - doorHeight) / 2, z), wallColor, wallMaterial)
		end
	end
end

--- Комната/поворот: внутренний размер sizeX x sizeZ, высота height.
--- openings = { { side = "West", point = "EntryPoint" }, ... }
local function buildRoom(prefabName, sizeX, sizeZ, height, opts)
	opts = opts or {}
	local mdl = model(mapModules, prefabName)
	local hx, hz = sizeX / 2, sizeZ / 2
	local t = T.WallThickness
	local wallColor = opts.color or C.Mud
	local wallMaterial = opts.material or Enum.Material.Mud
	local floorColor = opts.floorColor or C.MudDark
	local floorMaterial = opts.floorMaterial or Enum.Material.Ground

	part(mdl, "Floor", Vector3.new(sizeX + 2 * t, 2, sizeZ + 2 * t), CFrame.new(0, -1, 0), floorColor, floorMaterial)
	part(mdl, "Ceiling", Vector3.new(sizeX + 2 * t, 2, sizeZ + 2 * t), CFrame.new(0, height + 1, 0), opts.ceilingColor or wallColor, opts.ceilingMaterial or wallMaterial)

	local openingsBySide = {}
	for _, opening in ipairs(opts.openings or {}) do
		openingsBySide[opening.side] = true
	end
	for _, side in ipairs({ "West", "East", "North", "South" }) do
		if not openingsBySide[side] then
			local position = Vector3.new(0, 0, 0)
			if side == "West" or side == "East" then
				local x = (side == "West") and (-hx - t / 2) or (hx + t / 2)
				part(mdl, "Wall_" .. side, Vector3.new(t, height, sizeZ + 2 * t), CFrame.new(x, height / 2, 0), wallColor, wallMaterial)
			else
				local z = (side == "North") and (-hz - t / 2) or (hz + t / 2)
				part(mdl, "Wall_" .. side, Vector3.new(sizeX + 2 * t, height, t), CFrame.new(0, height / 2, z), wallColor, wallMaterial)
			end
		end
	end
	for _, opening in ipairs(opts.openings or {}) do
		wallOnSide(mdl, opening.side, hx, hz, height, opening.width or T.DoorWidth, opening.doorHeight or T.DoorHeight, wallColor, wallMaterial)
		local position, inward = sideInfo(opening.side, hx, hz, t)
		local name = opening.point or "ExitPoint"
		-- EntryPoint смотрит ВНУТРЬ комнаты, ExitPoint — НАРУЖУ:
		-- правило проекта: prev.ExitPoint.CFrame = next.EntryPoint.CFrame
		local look = (name == "EntryPoint") and inward or -inward
		connector(mdl, name, position, look)
	end

	mdl:SetAttribute("Sector", opts.sector or 1)
	mdl:SetAttribute("PrefabType", opts.prefabType or "Room")
	return mdl
end

--- Прямой коридор: пол/стены/потолок, коннекторы на торцах.
local function buildCorridor(prefabName, length, opts)
	opts = opts or {}
	local mdl = model(mapModules, prefabName)
	local t = T.WallThickness
	local width = opts.width or T.InnerWidth
	local height = opts.height or T.WalkHeight
	local crawl = opts.crawl == true
	local floorColor = opts.floorColor or C.MudDark
	local wallColor = opts.color or C.Mud
	local wallMaterial = opts.material or Enum.Material.Mud

	part(mdl, "Floor", Vector3.new(width + 2 * t, 2, length), CFrame.new(0, -1, 0), floorColor, opts.floorMaterial or Enum.Material.Ground)
	local ceiling = part(mdl, "Ceiling", Vector3.new(width + 2 * t, 2, length), CFrame.new(0, height + 1, 0), wallColor, opts.ceilingMaterial or wallMaterial, {
		collide = not crawl, -- низкий лаз: потолок не блокирует стоящего, ползание форсит CrawlZone
		query = true,
	})
	part(mdl, "Wall_Left", Vector3.new(t, height, length), CFrame.new(-(width / 2 + t / 2), height / 2, 0), wallColor, wallMaterial)
	part(mdl, "Wall_Right", Vector3.new(t, height, length), CFrame.new(width / 2 + t / 2, height / 2, 0), wallColor, wallMaterial)

	if crawl then
		CollectionService:AddTag(ceiling, "CrawlCeiling")
		ceiling:SetAttribute("CrawlCeiling", true)
		local zone = part(mdl, "CrawlZone", Vector3.new(width - 1.5, 3, length - 3), CFrame.new(0, 1.5, 0), Color3.fromRGB(80, 180, 220), Enum.Material.CorrodedMetal, {
			collide = false,
			query = false,
			touch = true,
			shadow = false,
			transparency = 1,
		})
		CollectionService:AddTag(zone, "CrawlZone")
	end

	connector(mdl, "EntryPoint", Vector3.new(0, 0, -length / 2), Vector3.new(0, 0, 1))
	if not opts.deadEnd then
		connector(mdl, "ExitPoint", Vector3.new(0, 0, length / 2), Vector3.new(0, 0, 1))
	end

	if opts.branchSide then
		-- Проём в боковой стене + ветка
		local sign = (opts.branchSide == "East") and 1 or -1
		local x = sign * (width / 2 + t / 2)
		local wall = mdl:FindFirstChild(sign > 0 and "Wall_Right" or "Wall_Left")
		if wall then
			wall:Destroy()
		end
		local doorWidth = T.DoorWidth
		local pieceLength = (length / 2 - doorWidth / 2)
		part(mdl, "BranchWall_A", Vector3.new(t, height, pieceLength), CFrame.new(x, height / 2, -(doorWidth / 2 + pieceLength / 2)), wallColor, wallMaterial)
		part(mdl, "BranchWall_B", Vector3.new(t, height, pieceLength), CFrame.new(x, height / 2, doorWidth / 2 + pieceLength / 2), wallColor, wallMaterial)
		connector(mdl, "ExitPoint_B", Vector3.new(sign * (width / 2 + t), 0, 0), Vector3.new(sign, 0, 0))
	end

	if opts.deadEnd then
		part(mdl, "DeadEndCap", Vector3.new(width + 2 * t, height, t), CFrame.new(0, height / 2, length / 2 + t / 2), wallColor, wallMaterial)
	end

	mdl:SetAttribute("Sector", opts.sector or 1)
	mdl:SetAttribute("PrefabType", crawl and "Crawl" or "Corridor")
	return mdl
end

-- ===========================================================================
-- 10. ПОДБОРЫ (Pickups) — реальные модели, которые генератор ставит в комнаты
-- ===========================================================================
local pickupsFolder = fresh(ServerStorage, "Pickups", "Folder")

local function pickupModel(name, pickupType, buildFn)
	local mdl = model(pickupsFolder, name)
	mdl:SetAttribute("PickupType", pickupType)
	CollectionService:AddTag(mdl, "Pickup")
	buildFn(mdl)
	-- ProximityPrompt работает только внутри BasePart/Attachment. Родитель-модель
	-- молча не реагирует на нажатие, поэтому вешаем промпт на первую деталь.
	local hostPart = nil
	for _, descendant in ipairs(mdl:GetDescendants()) do
		if descendant:IsA("BasePart") then
			hostPart = descendant
			break
		end
	end
	if hostPart then
		local prompt = Instance.new("ProximityPrompt")
		prompt.Name = "PickupPrompt"
		prompt.ActionText = "Взять"
		prompt.ObjectText = name
		prompt.HoldDuration = 0.15
		prompt.MaxActivationDistance = 9
		prompt.RequiresLineOfSight = false
		prompt.Parent = hostPart
	end
	return mdl
end

local function solidProp(mdl, name, size, position, color, material, shape)
	local p = part(mdl, name, size, CFrame.new(position), color, material, { shape = shape, collide = true, query = false })
	return p
end

pickupModel("AmmoBox", "AmmoBox", function(mdl)
	solidProp(mdl, "Crate", Vector3.new(1.6, 0.9, 1.1), Vector3.new(0, 0.45, 0), C.Wood, Enum.Material.WoodPlanks)
	solidProp(mdl, "Lid", Vector3.new(1.5, 0.16, 1.0), Vector3.new(0, 0.95, 0), C.WoodDark, Enum.Material.WoodPlanks)
	for index = 1, 3 do
		solidProp(mdl, "Round_" .. index, Vector3.new(0.12, 0.12, 0.5), Vector3.new(-0.4 + index * 0.3, 1.02, 0), Color3.fromRGB(188, 152, 72), Enum.Material.CorrodedMetal, Enum.PartType.Cylinder)
	end
end)

pickupModel("BatteryPickup", "BatteryPickup", function(mdl)
	solidProp(mdl, "Cell", Vector3.new(0.5, 1.1, 0.5), Vector3.new(0, 0.55, 0), Color3.fromRGB(48, 52, 44), Enum.Material.CorrodedMetal, Enum.PartType.Cylinder)
	solidProp(mdl, "Terminal", Vector3.new(0.22, 0.16, 0.22), Vector3.new(0, 1.15, 0), Color3.fromRGB(160, 148, 96), Enum.Material.CorrodedMetal, Enum.PartType.Cylinder)
end)

pickupModel("Intel_Documents", "Intel_Documents", function(mdl)
	solidProp(mdl, "Folder", Vector3.new(1.1, 0.06, 0.8), Vector3.new(0, 0.04, 0), Color3.fromRGB(120, 104, 74), Enum.Material.Ground)
	solidProp(mdl, "Pages", Vector3.new(1.0, 0.05, 0.72), Vector3.new(0.03, 0.09, 0), C.Paper, Enum.Material.Slate)
	solidProp(mdl, "Stamp", Vector3.new(0.3, 0.02, 0.2), Vector3.new(-0.22, 0.12, 0.15), C.Blood, Enum.Material.Slate)
end)

pickupModel("OldPaperMap_Pickup", "OldPaperMap_Pickup", function(mdl)
	solidProp(mdl, "Roll", Vector3.new(0.24, 1.4, 0.24), Vector3.new(0, 0.12, 0), C.Paper, Enum.Material.Slate, Enum.PartType.Cylinder)
	solidProp(mdl, "Tie", Vector3.new(0.28, 0.1, 0.28), Vector3.new(0, 0.12, 0.3), Color3.fromRGB(96, 84, 60), Enum.Material.Ground, Enum.PartType.Cylinder)
end)

pickupModel("Explosives_C4", "Explosives_C4", function(mdl)
	solidProp(mdl, "Block", Vector3.new(1.2, 0.4, 0.7), Vector3.new(0, 0.2, 0), Color3.fromRGB(96, 88, 62), Enum.Material.Ground)
	solidProp(mdl, "Timer", Vector3.new(0.35, 0.16, 0.28), Vector3.new(0.35, 0.48, 0), Color3.fromRGB(40, 40, 36), Enum.Material.CorrodedMetal)
	solidProp(mdl, "Wire_Red", Vector3.new(0.05, 0.05, 0.7), Vector3.new(-0.3, 0.44, 0), Color3.fromRGB(140, 30, 24), Enum.Material.Ground)
end)

pickupModel("RustKey_Crowbar", "RustKey_Crowbar", function(mdl)
	solidProp(mdl, "Bar", Vector3.new(0.14, 0.14, 2.0), Vector3.new(0, 0.1, 0), C.Rust, Enum.Material.CorrodedMetal)
	solidProp(mdl, "Hook", Vector3.new(0.14, 0.5, 0.14), Vector3.new(0, 0.32, -0.95), C.Rust, Enum.Material.CorrodedMetal)
end)

for index = 1, 3 do
	pickupModel("RitualNote_" .. index, "RitualNote_" .. index, function(mdl)
		local sheet = solidProp(mdl, "Sheet", Vector3.new(0.8, 0.03, 1.0), Vector3.new(0, 0.03, 0), C.Paper, Enum.Material.Slate)
		sheet.CFrame = sheet.CFrame * CFrame.Angles(0, math.rad(index * 12), 0)
		for line = 1, 4 do
			solidProp(mdl, "Ink_" .. line, Vector3.new(0.55, 0.01, 0.05), Vector3.new(0, 0.06, -0.3 + line * 0.18), C.Ink, Enum.Material.Slate)
		end
	end)
end

pickupModel("CursedHeart", "CursedHeart", function(mdl)
	solidProp(mdl, "Heart", Vector3.new(0.8, 0.9, 0.8), Vector3.new(0, 0.9, 0), Color3.fromRGB(120, 16, 20), Enum.Material.Slate, Enum.PartType.Ball)
	solidProp(mdl, "Vein_A", Vector3.new(0.1, 0.7, 0.1), Vector3.new(0.35, 1.1, 0), Color3.fromRGB(72, 10, 12), Enum.Material.Slate)
	solidProp(mdl, "Vein_B", Vector3.new(0.1, 0.5, 0.1), Vector3.new(-0.3, 0.7, 0.2), Color3.fromRGB(72, 10, 12), Enum.Material.Slate)
end)

local function placePickup(parentModel, templateName, cframe)
	local template = pickupsFolder:FindFirstChild(templateName)
	if not template then
		warn("[Builder] нет шаблона пикапа " .. tostring(templateName))
		return nil
	end
	local clone = template:Clone()
	local primary = nil
	for _, descendant in ipairs(clone:GetDescendants()) do
		if descendant:IsA("BasePart") then
			descendant.Anchored = true
			if primary == nil then
				primary = descendant
			end
		end
	end
	clone.PrimaryPart = primary
	clone:PivotTo(cframe)
	clone.Parent = parentModel
	return clone
end

-- ===========================================================================
-- 11. ПРЕФАБЫ СЕКТОРА 1 — «ЗЕМЛЯНЫЕ ЛАЗЫ» (Y = -25)
-- ===========================================================================
local function prop(mdl, name, size, cframe, color, material, opts)
	opts = opts or {}
	opts.collide = opts.collide ~= false
	if opts.query == nil then
		opts.query = false
	end
	return part(mdl, name, size, cframe, color, material, opts)
end

local function propAt(mdl, name, size, position, color, material, opts)
	return prop(mdl, name, size, CFrame.new(position), color, material, opts)
end

local function addSupports(mdl, length, height, width, color, material)
	local step = 6
	local z = -length / 2 + 3
	while z < length / 2 - 2 do
		part(mdl, "Support_L_" .. tostring(math.floor(z)), Vector3.new(0.4, height, 0.4), CFrame.new(-width / 2 + 0.3, height / 2, z), color, material, { collide = false, query = false })
		part(mdl, "Support_R_" .. tostring(math.floor(z)), Vector3.new(0.4, height, 0.4), CFrame.new(width / 2 - 0.3, height / 2, z), color, material, { collide = false, query = false })
		part(mdl, "Support_Top_" .. tostring(math.floor(z)), Vector3.new(width, 0.4, 0.4), CFrame.new(0, height - 0.4, z), color, material, { collide = false, query = false })
		z += step
	end
end

local s1Straight = buildCorridor("S1_Straight", 24, { sector = 1, color = C.Mud, material = Enum.Material.Mud, floorMaterial = Enum.Material.Ground, floorColor = C.MudDark })
addSupports(s1Straight, 24, T.WalkHeight, T.InnerWidth, C.WoodDark, Enum.Material.WoodPlanks)

local s1Corner = buildRoom("S1_Corner", 12, 12, 7, {
	sector = 1,
	color = C.Mud,
	material = Enum.Material.Mud,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "South", point = "ExitPoint" },
	},
})
local s1CornerA = buildRoom("S1_Corner_A", 12, 12, 7, {
	sector = 1,
	color = C.Mud,
	material = Enum.Material.Mud,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "South", point = "ExitPoint" },
	},
})
local s1CornerB = buildRoom("S1_Corner_B", 12, 12, 7, {
	sector = 1,
	color = C.Mud,
	material = Enum.Material.Mud,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "North", point = "ExitPoint" },
	},
})
propAt(s1Corner, "Root", Vector3.new(0.6, 0.9, 0.6), Vector3.new(-4, 0.45, 4), C.WoodDark, Enum.Material.WoodPlanks, { collide = false })

local s1Crawl = buildCorridor("S1_LowCrawl", 18, {
	sector = 1,
	crawl = true,
	width = 5,
	height = 3.6,
	color = C.Mud,
	material = Enum.Material.Mud,
	floorMaterial = Enum.Material.Ground,
	floorColor = C.Clay,
})

local s1Branch = buildCorridor("S1_Branch", 24, { sector = 1, branchSide = "East", color = C.Mud, material = Enum.Material.Mud })
addSupports(s1Branch, 24, T.WalkHeight, T.InnerWidth, C.WoodDark, Enum.Material.WoodPlanks)

buildCorridor("S1_DeadEnd", 12, { sector = 1, deadEnd = true, color = C.Mud, material = Enum.Material.Mud })

-- ===========================================================================
-- 12. ПРЕФАБЫ СЕКТОРА 2 — «ПОДЗЕМНЫЙ КОМПЛЕКС» (Y = -65)
-- ===========================================================================
local s2Straight = buildCorridor("S2_Straight", 24, {
	sector = 2,
	color = C.WoodDark,
	material = Enum.Material.WoodPlanks,
	floorMaterial = Enum.Material.WoodPlanks,
	floorColor = C.Wood,
})
addSupports(s2Straight, 24, T.WalkHeight, T.InnerWidth, C.Wood, Enum.Material.WoodPlanks)

buildCorridor("S2_LowCrawl", 20, {
	sector = 2,
	crawl = true,
	width = 5,
	height = 3.6,
	color = C.WoodDark,
	material = Enum.Material.WoodPlanks,
	floorColor = C.Wood,
	floorMaterial = Enum.Material.WoodPlanks,
})

local s2Branch = buildCorridor("S2_Branch", 24, {
	sector = 2,
	branchSide = "West",
	color = C.WoodDark,
	material = Enum.Material.WoodPlanks,
})
addSupports(s2Branch, 24, T.WalkHeight, T.InnerWidth, C.Wood, Enum.Material.WoodPlanks)

buildCorridor("S2_DeadEnd", 10, { sector = 2, deadEnd = true, color = C.WoodDark, material = Enum.Material.WoodPlanks })

buildRoom("S2_Corner_A", 12, 12, 7, {
	sector = 2,
	color = C.WoodDark,
	material = Enum.Material.WoodPlanks,
	floorColor = C.Wood,
	floorMaterial = Enum.Material.WoodPlanks,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "South", point = "ExitPoint" },
	},
})
buildRoom("S2_Corner_B", 12, 12, 7, {
	sector = 2,
	color = C.WoodDark,
	material = Enum.Material.WoodPlanks,
	floorColor = C.Wood,
	floorMaterial = Enum.Material.WoodPlanks,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "North", point = "ExitPoint" },
	},
})

-- --- Штаб -----------------------------------------------------------------
local hq = buildRoom("Room_HQ", 26, 20, 9, {
	sector = 2,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Wood,
	floorMaterial = Enum.Material.WoodPlanks,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "East", point = "ExitPoint" },
	},
})
propAt(hq, "Table_Top", Vector3.new(7, 0.3, 3.6), Vector3.new(0, 3.1, 0), C.Wood, Enum.Material.WoodPlanks)
for _, offset in ipairs({ Vector3.new(-3, 0, -1.4), Vector3.new(3, 0, -1.4), Vector3.new(-3, 0, 1.4), Vector3.new(3, 0, 1.4) }) do
	propAt(hq, "Table_Leg", Vector3.new(0.3, 3, 0.3), Vector3.new(0, 1.5, 0) + offset, C.WoodDark, Enum.Material.WoodPlanks)
end
propAt(hq, "Table_Paper", Vector3.new(4.6, 0.05, 2.6), Vector3.new(-0.6, 3.28, 0), C.Paper, Enum.Material.Slate)
propAt(hq, "Radio_Box", Vector3.new(1.2, 1.1, 0.9), Vector3.new(2.4, 3.8, 0), C.Olive, Enum.Material.CorrodedMetal)
propAt(hq, "Radio_Antenna", Vector3.new(0.08, 2.4, 0.08), Vector3.new(2.9, 5.2, 0), C.Steel, Enum.Material.CorrodedMetal)
propAt(hq, "Lamp_Housing", Vector3.new(0.6, 0.3, 0.6), Vector3.new(0, 8.6, 0), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
local hqLamp = Instance.new("PointLight")
hqLamp.Brightness = 2.4
hqLamp.Range = 26
hqLamp.Color = Color3.fromRGB(255, 208, 140)
hqLamp.Shadows = true
hqLamp.Parent = hq:FindFirstChild("Lamp_Housing")
for index = 1, 3 do
	propAt(hq, "Shelf_" .. index, Vector3.new(6, 0.2, 1.2), Vector3.new(-9, 2 + index * 1.5, -8), C.Wood, Enum.Material.WoodPlanks)
end
propAt(hq, "Sandbag_A", Vector3.new(2.6, 1.2, 1.4), Vector3.new(8, 0.6, -7), C.Canvas, Enum.Material.Ground)
propAt(hq, "Sandbag_B", Vector3.new(2.6, 1.2, 1.4), Vector3.new(8, 1.8, -7), C.Canvas, Enum.Material.Ground)
placePickup(hq, "Intel_Documents", CFrame.new(0.4, 3.3, 0))
placePickup(hq, "OldPaperMap_Pickup", CFrame.new(-2.2, 3.42, 0.4))
placePickup(hq, "RitualNote_1", CFrame.new(-9, 5.2, -8))

-- --- Склад ---------------------------------------------------------------
local warehouse = buildRoom("Room_Warehouse", 22, 18, 8, {
	sector = 2,
	color = C.WoodDark,
	material = Enum.Material.WoodPlanks,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
	openings = {
		{ side = "North", point = "EntryPoint" },
		{ side = "East", point = "ExitPoint" },
	},
})
for index = 1, 6 do
	local x = -6 + (index % 3) * 5
	local z = -4 + math.floor((index - 1) / 3) * 6
	propAt(warehouse, "Crate_" .. index, Vector3.new(3, 3, 3), Vector3.new(x, 1.5, z), C.Wood, Enum.Material.WoodPlanks)
end
propAt(warehouse, "Crate_Stack", Vector3.new(2.4, 2.4, 2.4), Vector3.new(2, 4.2, 2), C.WoodDark, Enum.Material.WoodPlanks)
propAt(warehouse, "Barrel_A", Vector3.new(1.6, 2.2, 1.6), Vector3.new(-8, 1.1, 6), C.Rust, Enum.Material.CorrodedMetal, { shape = Enum.PartType.Cylinder })
placePickup(warehouse, "Explosives_C4", CFrame.new(2, 5.55, 2))
placePickup(warehouse, "AmmoBox", CFrame.new(-6, 3.05, -4))
placePickup(warehouse, "BatteryPickup", CFrame.new(-8, 2.25, 6))

-- --- Медпункт -------------------------------------------------------------
local medbay = buildRoom("Room_Medbay", 18, 16, 8, {
	sector = 2,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "South", point = "ExitPoint" },
	},
})
for index = 1, 2 do
	local z = -4 + (index - 1) * 5
	propAt(medbay, "Cot_Frame_" .. index, Vector3.new(6, 0.3, 2.2), Vector3.new(-4, 1.6, z), C.Steel, Enum.Material.CorrodedMetal)
	propAt(medbay, "Cot_Leg_" .. index, Vector3.new(0.2, 1.6, 0.2), Vector3.new(-6.6, 0.8, z), C.Steel, Enum.Material.CorrodedMetal)
	propAt(medbay, "Cot_Sheet_" .. index, Vector3.new(5.6, 0.2, 2), Vector3.new(-4, 1.75, z), C.White, Enum.Material.Ground)
end
propAt(medbay, "Cabinet", Vector3.new(2, 4, 1), Vector3.new(6, 2, -6), C.White, Enum.Material.CorrodedMetal)
propAt(medbay, "Table", Vector3.new(3, 0.2, 2), Vector3.new(4, 2.6, 4), C.Wood, Enum.Material.WoodPlanks)
placePickup(medbay, "RitualNote_2", CFrame.new(4, 2.75, 4))

-- --- Комната пыток --------------------------------------------------------
local torture = buildRoom("Room_Torture", 18, 18, 9, {
	sector = 2,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.MudDark,
	floorMaterial = Enum.Material.Slate,
	openings = {
		{ side = "East", point = "EntryPoint" },
		{ side = "North", point = "ExitPoint" },
	},
})
propAt(torture, "Chair_Seat", Vector3.new(2, 0.3, 2), Vector3.new(0, 2.4, 0), C.WoodDark, Enum.Material.WoodPlanks)
propAt(torture, "Chair_Back", Vector3.new(2, 2.4, 0.3), Vector3.new(0, 3.6, 1), C.WoodDark, Enum.Material.WoodPlanks)
for _, offset in ipairs({ Vector3.new(-0.8, 0, -0.8), Vector3.new(0.8, 0, -0.8), Vector3.new(-0.8, 0, 0.8), Vector3.new(0.8, 0, 0.8) }) do
	propAt(torture, "Chair_Leg", Vector3.new(0.2, 2.4, 0.2), Vector3.new(0, 1.2, 0) + offset, C.WoodDark, Enum.Material.WoodPlanks)
end
propAt(torture, "Drain", Vector3.new(3, 0.2, 3), Vector3.new(0, 0.1, -4), C.MudDark, Enum.Material.Slate)
propAt(torture, "Hook_Beam", Vector3.new(8, 0.4, 0.4), Vector3.new(0, 8.4, -6), C.Rust, Enum.Material.CorrodedMetal)
propAt(torture, "Hook", Vector3.new(0.15, 1.2, 0.15), Vector3.new(0, 7.6, -6), C.Rust, Enum.Material.CorrodedMetal)
propAt(torture, "Skull", Vector3.new(0.7, 0.8, 0.7), Vector3.new(2, 0.5, -4.4), Color3.fromRGB(196, 190, 168), Enum.Material.Slate, { shape = Enum.PartType.Ball })
placePickup(torture, "RitualNote_3", CFrame.new(-5, 0.4, 5))

-- --- Глубокий сектор (точка подрыва) --------------------------------------
local deep = buildRoom("Room_DeepSector", 24, 24, 10, {
	sector = 2,
	color = C.MudDark,
	material = Enum.Material.Slate,
	floorColor = C.MudDark,
	floorMaterial = Enum.Material.Slate,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "East", point = "ExitPoint" },
	},
})
local blastAnchor = propAt(deep, "Blast_Anchor", Vector3.new(4, 0.4, 4), Vector3.new(0, 0.2, 0), Color3.fromRGB(150, 40, 120), Enum.Material.Slate, { query = true })
blastAnchor:SetAttribute("Objective", "Blast_Anchor")
propAt(deep, "Rubble_A", Vector3.new(4, 2, 4), Vector3.new(-8, 1, 7), C.MudDark, Enum.Material.Slate)
propAt(deep, "Rubble_B", Vector3.new(3, 1.4, 3), Vector3.new(6, 0.7, -8), C.MudDark, Enum.Material.Slate)

-- --- Казарма / Радиорубка / Обвал ----------------------------------------
local barracks = buildRoom("Room_Barracks", 16, 14, 8, {
	sector = 2,
	color = C.WoodDark,
	material = Enum.Material.WoodPlanks,
	floorColor = C.Wood,
	floorMaterial = Enum.Material.WoodPlanks,
	openings = {
		{ side = "South", point = "EntryPoint" },
		{ side = "East", point = "ExitPoint" },
	},
})
for index = 1, 2 do
	local x = -3 + (index - 1) * 6
	propAt(barracks, "Bunk_" .. index, Vector3.new(2.4, 0.2, 5.4), Vector3.new(x, 1.4, 0), C.Wood, Enum.Material.WoodPlanks)
	propAt(barracks, "Bunk_Top_" .. index, Vector3.new(2.4, 0.2, 5.4), Vector3.new(x, 3.4, 0), C.Wood, Enum.Material.WoodPlanks)
	propAt(barracks, "Bunk_Mattress_" .. index, Vector3.new(2.2, 0.3, 5), Vector3.new(x, 1.6, 0), C.Canvas, Enum.Material.Ground)
end

local radioRoom = buildRoom("Room_Radio", 14, 14, 8, {
	sector = 2,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "North", point = "ExitPoint" },
	},
})
propAt(radioRoom, "Rack", Vector3.new(1, 6, 6), Vector3.new(-5.5, 3, 0), C.Steel, Enum.Material.CorrodedMetal)
propAt(radioRoom, "Radio_Unit", Vector3.new(0.9, 1.2, 2), Vector3.new(-4.9, 4, 0), C.Olive, Enum.Material.CorrodedMetal)
propAt(radioRoom, "Antenna", Vector3.new(0.1, 6, 0.1), Vector3.new(0, 8.5, 0), C.Steel, Enum.Material.CorrodedMetal, { collide = false })

local collapse = buildRoom("Room_Collapse", 16, 16, 8, {
	sector = 2,
	color = C.Mud,
	material = Enum.Material.Mud,
	floorColor = C.MudDark,
	floorMaterial = Enum.Material.Ground,
	openings = {
		{ side = "North", point = "EntryPoint" },
		{ side = "South", point = "ExitPoint" },
	},
})
for index = 1, 5 do
	propAt(collapse, "Beam_" .. index, Vector3.new(0.6, 8, 0.6), Vector3.new(-4 + index * 1.8, 4, -2 + index), C.Wood, Enum.Material.WoodPlanks)
end
propAt(collapse, "Rubble", Vector3.new(8, 3, 6), Vector3.new(0, 1.5, 2), C.MudDark, Enum.Material.Ground)

-- ===========================================================================
-- 13. ПРЕФАБЫ СЕКТОРА 3 — «ЗАТОПЛЕННЫЕ КАТАКОМБЫ» (Y = -105)
-- ===========================================================================
local s3Straight = buildCorridor("S3_Straight", 24, {
	sector = 3,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
})
addSupports(s3Straight, 24, T.WalkHeight, T.InnerWidth, C.Rust, Enum.Material.CorrodedMetal)

local s3Flooded = buildCorridor("S3_Flooded", 24, {
	sector = 3,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
})
local water = part(s3Flooded, "WaterVolume", Vector3.new(T.InnerWidth, 4, 24), CFrame.new(0, 2, 0), Color3.fromRGB(30, 70, 70), Enum.Material.Slate, {
	collide = false,
	query = false,
	touch = true,
	transparency = 0.55,
})
water:SetAttribute("IsWater", true)
water:SetAttribute("WaterDepth", 4)
CollectionService:AddTag(water, "WaterVolume")

local s3Crawl = buildCorridor("S3_LowCrawl", 18, {
	sector = 3,
	crawl = true,
	width = 5,
	height = 3.6,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
})

buildRoom("S3_Corner_A", 12, 12, 7, {
	sector = 3,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "South", point = "ExitPoint" },
	},
})
buildRoom("S3_Corner_B", 12, 12, 7, {
	sector = 3,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
	openings = {
		{ side = "West", point = "EntryPoint" },
		{ side = "North", point = "ExitPoint" },
	},
})

buildCorridor("S3_DeadEnd", 10, {
	sector = 3,
	deadEnd = true,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
})

local altar = buildRoom("SecretAltarRoom", 14, 14, 8, {
	sector = 3,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
	openings = {
		{ side = "North", point = "EntryPoint" },
	},
	prefabType = "Secret",
})
propAt(altar, "Altar", Vector3.new(5, 1.4, 3), Vector3.new(0, 0.7, -3), C.Concrete, Enum.Material.Slate)
propAt(altar, "Altar_Top", Vector3.new(5.6, 0.3, 3.6), Vector3.new(0, 1.55, -3), Color3.fromRGB(96, 90, 74), Enum.Material.Slate)
for index = 1, 4 do
	local angle = (index - 1) * math.pi / 2
	local candle = propAt(altar, "Candle_" .. index, Vector3.new(0.18, 0.6, 0.18), Vector3.new(math.cos(angle) * 2.2, 2, -3 + math.sin(angle) * 1.2), C.Paper, Enum.Material.Slate)
	local light = Instance.new("PointLight")
	light.Brightness = 1.4
	light.Range = 14
	light.Color = Color3.fromRGB(255, 170, 90)
	light.Shadows = true
	light.Parent = candle
end
local altarWater = part(altar, "AltarWater", Vector3.new(14, 5, 14), CFrame.new(0, 2.5, 0), Color3.fromRGB(26, 62, 66), Enum.Material.Slate, {
	collide = false,
	query = false,
	touch = true,
	transparency = 0.55,
})
altarWater:SetAttribute("IsWater", true)
altarWater:SetAttribute("WaterDepth", 5)
CollectionService:AddTag(altarWater, "WaterVolume")
placePickup(altar, "CursedHeart", CFrame.new(0, 2.1, -3))

local exitTrue = buildRoom("Exit_True", 14, 14, 9, {
	sector = 3,
	color = C.Concrete,
	material = Enum.Material.Slate,
	floorColor = C.Concrete,
	floorMaterial = Enum.Material.Slate,
	openings = {
		{ side = "West", point = "EntryPoint" },
	},
	prefabType = "Exit",
})
local exitTrueMarker = propAt(exitTrue, "Exit_True", Vector3.new(6, 8, 0.5), Vector3.new(5, 4, 5), Color3.fromRGB(120, 190, 120), Enum.Material.Slate, { query = true, transparency = 0.55 })
exitTrueMarker:SetAttribute("Objective", "Exit_True")
local ladder = Instance.new("TrussPart")
ladder.Name = "EscapeLadder"
ladder.Size = Vector3.new(2, 30, 2)
ladder.Anchored = true
ladder.CFrame = CFrame.new(0, 15, 5)
ladder.Color = C.Rust
ladder.Material = Enum.Material.CorrodedMetal
ladder.Parent = exitTrue

local exitFalse = buildRoom("Exit_False", 14, 14, 9, {
	sector = 3,
	color = C.Mud,
	material = Enum.Material.Mud,
	floorColor = C.MudDark,
	floorMaterial = Enum.Material.Ground,
	openings = {
		{ side = "East", point = "EntryPoint" },
	},
	prefabType = "Exit",
})
local exitFalseMarker = propAt(exitFalse, "Exit_False", Vector3.new(6, 8, 0.5), Vector3.new(-5, 4, 5), Color3.fromRGB(200, 60, 50), Enum.Material.Slate, { query = true, transparency = 0.55 })
exitFalseMarker:SetAttribute("Objective", "Exit_False")
propAt(exitFalse, "FakeLadder_Base", Vector3.new(3, 0.4, 3), Vector3.new(-5, 0.2, 5), C.WoodDark, Enum.Material.WoodPlanks)

-- --- Карта эвакуации (поляна) --------------------------------------------
local extraction = model(mapModules, "Map_Extraction")
part(extraction, "Ground", Vector3.new(160, 2, 160), CFrame.new(0, -1, 0), C.Grass, Enum.Material.Grass)
part(extraction, "Pad", Vector3.new(40, 1, 40), CFrame.new(0, 0.2, 0), C.Concrete, Enum.Material.Slate, { query = false })
for index = 1, 12 do
	local angle = (index / 12) * math.pi * 2
	part(extraction, "Smoke_" .. index, Vector3.new(0.6, 0.6, 0.6), CFrame.new(math.cos(angle) * 18, 0.9, math.sin(angle) * 18), Color3.fromRGB(255, 140, 60), Enum.Material.Slate, { collide = false, query = false, transparency = 0.3 })
end
local radioTower = part(extraction, "Radio_Mast", Vector3.new(0.4, 18, 0.4), CFrame.new(0, 9, 12), C.Steel, Enum.Material.CorrodedMetal)
part(extraction, "Radio_Box", Vector3.new(1.4, 1.2, 1), CFrame.new(1.4, 0.6, 12), C.Olive, Enum.Material.CorrodedMetal)
local beacon = Instance.new("PointLight")
beacon.Brightness = 2
beacon.Range = 40
beacon.Color = Color3.fromRGB(160, 220, 255)
beacon.Parent = radioTower
local heli = model(extraction, "Helicopter_Evac")
part(heli, "Body", Vector3.new(5, 4, 12), CFrame.new(0, 6, -22), C.Olive, Enum.Material.CorrodedMetal, { collide = false })
part(heli, "Tail", Vector3.new(1.4, 1.4, 8), CFrame.new(0, 6.6, -30), C.Olive, Enum.Material.CorrodedMetal, { collide = false })
part(heli, "Rotor", Vector3.new(22, 0.2, 1), CFrame.new(0, 8.6, -22), Color3.fromRGB(40, 40, 40), Enum.Material.CorrodedMetal, { collide = false, query = false, transparency = 0.35 })
part(heli, "Skid_A", Vector3.new(0.6, 0.6, 9), CFrame.new(-2, 3.4, -22), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
part(heli, "Skid_B", Vector3.new(0.6, 0.6, 9), CFrame.new(2, 3.4, -22), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
extraction:SetAttribute("PrefabType", "Extraction")

-- --- Интерактивные объекты ------------------------------------------------
local interactables = fresh(ServerStorage, "Interactables", "Folder")

local bulkhead = model(interactables, "BulkheadGate")
bulkhead:SetAttribute("Objective", "BulkheadGate")
part(bulkhead, "Frame_Top", Vector3.new(9, 1, 2), CFrame.new(0, 7.5, 0), C.Steel, Enum.Material.CorrodedMetal)
part(bulkhead, "Frame_Left", Vector3.new(1, 8, 2), CFrame.new(-4, 4, 0), C.Steel, Enum.Material.CorrodedMetal)
part(bulkhead, "Frame_Right", Vector3.new(1, 8, 2), CFrame.new(4, 4, 0), C.Steel, Enum.Material.CorrodedMetal)
local doorPanel = part(bulkhead, "Door", Vector3.new(7, 7, 0.6), CFrame.new(0, 3.5, 0), C.Rust, Enum.Material.CorrodedMetal)
doorPanel:SetAttribute("GatePart", true)
for index = 1, 4 do
	part(bulkhead, "Rivet_" .. index, Vector3.new(0.3, 0.3, 0.8), CFrame.new(-2.6 + index * 1.3, 4.6, 0.35), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
end
bulkhead.PrimaryPart = doorPanel

local valve = model(interactables, "SectorValve")
valve:SetAttribute("Objective", "SectorValve")
local valveBase = part(valve, "Base", Vector3.new(1, 1, 0.6), CFrame.new(0, 0, 0), C.Rust, Enum.Material.CorrodedMetal)
local wheel = part(valve, "Wheel", Vector3.new(1.8, 1.8, 0.25), CFrame.new(0, 0, -0.45), C.Steel, Enum.Material.CorrodedMetal, { shape = Enum.PartType.Cylinder })
wheel.CFrame = wheel.CFrame * CFrame.Angles(0, 0, math.rad(90))
for index = 1, 4 do
	part(valve, "Spoke_" .. index, Vector3.new(1.8, 0.16, 0.16), CFrame.new(0, 0, -0.45) * CFrame.Angles(0, 0, math.rad(45 * index)), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
end
valve.PrimaryPart = wheel

local blastAnchorModel = model(interactables, "Blast_Anchor")
blastAnchorModel:SetAttribute("Objective", "Blast_Anchor")
local anchorPlate = part(blastAnchorModel, "Plate", Vector3.new(3, 0.4, 3), CFrame.new(0, 0.2, 0), Color3.fromRGB(140, 40, 110), Enum.Material.Slate, { query = true })
blastAnchorModel.PrimaryPart = anchorPlate

end

buildPrefabs()

local function buildMaps()
-- ===========================================================================
-- 14. WORKSPACE: ЛАГЕРЬ-ЛОББИ (30 игроков)
-- ===========================================================================
warn("[Builder] 5/7 лобби и поверхность")
local lobby = fresh(Workspace, "Map_Lobby", "Model")
lobby:SetAttribute("MapType", "Lobby")

part(lobby, "Ground", Vector3.new(220, 2, 220), CFrame.new(0, -1, 0), C.Grass, Enum.Material.Grass)
local pad = part(lobby, "Pad", Vector3.new(130, 1, 130), CFrame.new(0, -0.2, 0), C.Concrete, Enum.Material.Slate, { query = false })
pad.TopSurface = Enum.SurfaceType.Smooth

local spawnLocation = Instance.new("SpawnLocation")
spawnLocation.Name = "LobbySpawn"
spawnLocation.Size = Vector3.new(16, 1, 16)
spawnLocation.CFrame = CFrame.new(0, 0.6, 34)
spawnLocation.Anchored = true
spawnLocation.CanCollide = true
spawnLocation.Transparency = 0.25
spawnLocation.Color = C.Concrete
spawnLocation.Material = Enum.Material.Slate
spawnLocation.Neutral = true
spawnLocation.Duration = 0
spawnLocation.TopSurface = Enum.SurfaceType.Smooth
spawnLocation.Parent = lobby

-- Мешки с песком по периметру
local sandbagRows = {
	{ from = Vector3.new(-46, 0.6, -46), to = Vector3.new(46, 0.6, -46) },
	{ from = Vector3.new(-46, 0.6, 46), to = Vector3.new(46, 0.6, 46) },
	{ from = Vector3.new(-46, 0.6, -46), to = Vector3.new(-46, 0.6, 46) },
	{ from = Vector3.new(46, 0.6, -46), to = Vector3.new(46, 0.6, 46) },
}
for _, row in ipairs(sandbagRows) do
	local distance = (row.to - row.from).Magnitude
	local count = math.floor(distance / 3)
	for index = 0, count do
		local position = row.from:Lerp(row.to, index / count)
		local bag = part(lobby, "Sandbag_" .. tostring(math.random(1000, 9999)), Vector3.new(3, 1.2, 1.6), CFrame.new(position) * CFrame.Angles(0, math.rad(math.random(-6, 6)), 0), C.Canvas, Enum.Material.Ground)
		bag.CanCollide = true
		if index % 2 == 0 then
			part(lobby, "Sandbag_Top_" .. tostring(math.random(1000, 9999)), Vector3.new(3, 1.2, 1.6), CFrame.new(position + Vector3.new(0, 1.2, 0)), C.Canvas, Enum.Material.Ground)
		end
	end
end

-- Ящики, стол с картой, палатка
for index = 1, 6 do
	local x = -22 + ((index - 1) % 3) * 4
	local z = -18 + math.floor((index - 1) / 3) * 4
	part(lobby, "Crate_" .. index, Vector3.new(3, 3, 3), CFrame.new(x, 1.5, z) * CFrame.Angles(0, math.rad(index * 7), 0), C.Wood, Enum.Material.WoodPlanks)
end

local mapTable = part(lobby, "MapTable_Top", Vector3.new(8, 0.3, 4), CFrame.new(8, 3.1, -6), C.Wood, Enum.Material.WoodPlanks)
for _, offset in ipairs({ Vector3.new(-3.4, 0, -1.6), Vector3.new(3.4, 0, -1.6), Vector3.new(-3.4, 0, 1.6), Vector3.new(3.4, 0, 1.6) }) do
	part(lobby, "MapTable_Leg", Vector3.new(0.3, 3, 0.3), CFrame.new(Vector3.new(8, 1.5, -6) + offset), C.WoodDark, Enum.Material.WoodPlanks)
end
local tableMap = part(lobby, "MapTable_Paper", Vector3.new(6.4, 0.06, 3), CFrame.new(8, 3.28, -6), C.Paper, Enum.Material.Slate)
surfaceText(tableMap, Enum.NormalId.Top, "КУТИ — СЕКТОР 1-3\nВХОД: ЛЮК НА ПОЛЯНЕ", C.Ink, "MapTableText")
local tableLamp = part(lobby, "Table_Lamp", Vector3.new(0.5, 0.8, 0.5), CFrame.new(11, 3.6, -6), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
local lampLight = Instance.new("PointLight")
lampLight.Brightness = 2.2
lampLight.Range = 22
lampLight.Color = Color3.fromRGB(255, 200, 130)
lampLight.Shadows = true
lampLight.Parent = tableLamp

part(lobby, "Tent_Left", Vector3.new(0.3, 6, 10), CFrame.new(-16, 3, -22) * CFrame.Angles(0, 0, math.rad(18)), C.Canvas, Enum.Material.Ground)
part(lobby, "Tent_Right", Vector3.new(0.3, 6, 10), CFrame.new(-12, 3, -22) * CFrame.Angles(0, 0, math.rad(-18)), C.Canvas, Enum.Material.Ground)
part(lobby, "Tent_Pole", Vector3.new(0.3, 6.4, 0.3), CFrame.new(-14, 3.2, -26.8), C.WoodDark, Enum.Material.WoodPlanks)

-- Прожектор на вышке
local towerBase = part(lobby, "Tower_Base", Vector3.new(8, 0.6, 8), CFrame.new(30, 0.3, -30), C.Steel, Enum.Material.CorrodedMetal)
part(lobby, "Tower_Leg_A", Vector3.new(0.5, 14, 0.5), CFrame.new(27, 7, -33), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
part(lobby, "Tower_Leg_B", Vector3.new(0.5, 14, 0.5), CFrame.new(33, 7, -33), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
part(lobby, "Tower_Leg_C", Vector3.new(0.5, 14, 0.5), CFrame.new(27, 7, -27), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
part(lobby, "Tower_Leg_D", Vector3.new(0.5, 14, 0.5), CFrame.new(33, 7, -27), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
local searchHead = part(lobby, "Searchlight_Head", Vector3.new(3, 3, 3), CFrame.new(30, 14.5, -30), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
local searchSpot = Instance.new("SpotLight")
searchSpot.Face = Enum.NormalId.Front
searchSpot.Angle = 55
searchSpot.Range = 140
searchSpot.Brightness = 2.6
searchSpot.Shadows = true
searchSpot.Color = Color3.fromRGB(240, 240, 210)
searchSpot.Enabled = true
searchSpot.Parent = searchHead

-- Доска концовок
local board = part(lobby, "EndingsBoard", Vector3.new(12, 6, 0.4), CFrame.new(20, 4, 8) * CFrame.Angles(0, math.rad(-30), 0), C.WoodDark, Enum.Material.WoodPlanks)
local boardLabel = surfaceText(board, Enum.NormalId.Front, "ОТКРЫТО КОНЦОВОК: 0 / 5", C.Paper, "EndingsText")
boardLabel.TextSize = 42
local boardStroke = Instance.new("UIStroke")
boardStroke.Thickness = 2
boardStroke.Color = C.Ink
boardStroke.Parent = boardLabel
part(lobby, "Board_Post_A", Vector3.new(0.4, 5, 0.4), CFrame.new(15, 2, 9), C.WoodDark, Enum.Material.WoodPlanks)
part(lobby, "Board_Post_B", Vector3.new(0.4, 5, 0.4), CFrame.new(25, 2, 6), C.WoodDark, Enum.Material.WoodPlanks)

-- Вертушка вдалеке (силуэт)
local heliSilhouette = model(lobby, "Helicopter_Distant")
part(heliSilhouette, "Body", Vector3.new(6, 5, 16), CFrame.new(-95, 32, -120), C.Olive, Enum.Material.CorrodedMetal, { collide = false, query = false, shadow = false })
part(heliSilhouette, "Tail", Vector3.new(1.6, 1.6, 10), CFrame.new(-95, 32, -131), C.Olive, Enum.Material.CorrodedMetal, { collide = false, query = false, shadow = false })
part(heliSilhouette, "Rotor", Vector3.new(28, 0.2, 1.2), CFrame.new(-95, 35, -120), Color3.fromRGB(30, 30, 30), Enum.Material.CorrodedMetal, { collide = false, query = false, shadow = false, transparency = 0.4 })

-- Ночные огни лагеря
for index = 1, 4 do
	local angle = (index / 4) * math.pi * 2
	local pole = part(lobby, "Lamp_Pole_" .. index, Vector3.new(0.4, 10, 0.4), CFrame.new(math.cos(angle) * 42, 5, math.sin(angle) * 42), C.Steel, Enum.Material.CorrodedMetal, { collide = false })
	local light = Instance.new("PointLight")
	light.Brightness = 1.6
	light.Range = 34
	light.Color = Color3.fromRGB(255, 196, 120)
	light.Shadows = false
	light.Parent = pole
end
part(lobby, "Sign", Vector3.new(10, 2.4, 0.3), CFrame.new(0, 4, 44) * CFrame.Angles(0, math.rad(180), 0), C.WoodDark, Enum.Material.WoodPlanks)
local signLabel = surfaceText(lobby:FindFirstChild("Sign"), Enum.NormalId.Front, "CU CHI FIREBASE — 1968", C.Paper, "SignText")

-- ===========================================================================
-- 15. WORKSPACE: ПОВЕРХНОСТЬ — НОЧНАЯ ПОЛЯНА С ЛЮКОМ
-- ===========================================================================
local surface = fresh(Workspace, "Map_Surface", "Model")
surface:SetAttribute("MapType", "Surface")

-- Лагерь и поляна НЕ должны стоять в одной точке: иначе пад лобби перекрывает
-- люк, и отряд не может спуститься в туннели. Выносим игровую поверхность на
-- 700 стадов по X. Все координаты секции ниже записаны в локальных осях
-- (0,0,0 = центр люка), а surfacePart() добавляет SURFACE_ORIGIN.
local SURFACE_ORIGIN = Vector3.new(700, 0, 0)
local function surfacePart(name, size, cframe, color, material, opts)
	return surfacePart( name, size, cframe + SURFACE_ORIGIN, color, material, opts)
end

-- Земля сделана четырьмя плитами, чтобы в центре остался настоящий проём под люк 16x16
surfacePart("Ground_North", Vector3.new(240, 2, 112), CFrame.new(0, -1, -64), C.Grass, Enum.Material.Grass)
surfacePart("Ground_South", Vector3.new(240, 2, 112), CFrame.new(0, -1, 64), C.Grass, Enum.Material.Grass)
surfacePart("Ground_West", Vector3.new(112, 2, 16), CFrame.new(-64, -1, 0), C.Grass, Enum.Material.Grass)
surfacePart("Ground_East", Vector3.new(112, 2, 16), CFrame.new(64, -1, 0), C.Grass, Enum.Material.Grass)
surfacePart("DirtPath", Vector3.new(14, 0.4, 90), CFrame.new(0, 0.15, 55), C.Mud, Enum.Material.Ground, { query = false })

-- Шахта вниз: 12x12, от 0 до -25
local shaftDepth = 25
surfacePart("Shaft_Wall_North", Vector3.new(16, shaftDepth, 2), CFrame.new(0, -shaftDepth / 2, -7), C.MudDark, Enum.Material.Ground)
surfacePart("Shaft_Wall_West", Vector3.new(2, shaftDepth, 16), CFrame.new(-7, -shaftDepth / 2, 0), C.MudDark, Enum.Material.Ground)
surfacePart("Shaft_Wall_East", Vector3.new(2, shaftDepth, 16), CFrame.new(7, -shaftDepth / 2, 0), C.MudDark, Enum.Material.Ground)
-- Южная стена с настоящим дверным проёмом 7x7 на уровне дна шахты:
-- иначе первый коридор Сектора 1 упирался бы в стену.
surfacePart("Shaft_Wall_South_A", Vector3.new(4.5, shaftDepth, 2), CFrame.new(-5.75, -shaftDepth / 2, 7), C.MudDark, Enum.Material.Ground)
surfacePart("Shaft_Wall_South_B", Vector3.new(4.5, shaftDepth, 2), CFrame.new(5.75, -shaftDepth / 2, 7), C.MudDark, Enum.Material.Ground)
surfacePart("Shaft_Wall_South_Lintel", Vector3.new(7, shaftDepth - T.DoorHeight, 2), CFrame.new(0, -shaftDepth / 2 + T.DoorHeight / 2, 7), C.MudDark, Enum.Material.Ground)
surfacePart("Shaft_Floor", Vector3.new(16, 2, 16), CFrame.new(0, -shaftDepth - 1, 0), C.MudDark, Enum.Material.Mud)
local shaftEntry = surfacePart("Shaft_EntryPoint", Vector3.new(0.6, 0.6, 0.6), CFrame.lookAt(Vector3.new(0, -shaftDepth, 8), Vector3.new(0, -shaftDepth, 10)), Color3.fromRGB(200, 60, 200), Enum.Material.CorrodedMetal, { collide = false, query = false, touch = false, transparency = 1 })
shaftEntry:SetAttribute("Connector", true)
CollectionService:AddTag(shaftEntry, "Connector")

local ladderTruss = Instance.new("TrussPart")
ladderTruss.Name = "Shaft_Ladder"
ladderTruss.Size = Vector3.new(2, shaftDepth + 1, 2)
ladderTruss.Anchored = true
ladderTruss.CFrame = CFrame.new(-5.5, -(shaftDepth + 1) / 2 + 0.5, 0) + SURFACE_ORIGIN
ladderTruss.Color = C.Rust
ladderTruss.Material = Enum.Material.CorrodedMetal
ladderTruss.Parent = surface

-- Люк: две створки, открытые наружу
local hatchLeft = surfacePart("Hatch_Left", Vector3.new(7, 0.3, 7), CFrame.new(-3.5, 0.4, -13) * CFrame.Angles(math.rad(-70), 0, 0), C.Rust, Enum.Material.CorrodedMetal)
local hatchRight = surfacePart("Hatch_Right", Vector3.new(7, 0.3, 7), CFrame.new(3.5, 0.4, -13) * CFrame.Angles(math.rad(-70), 0, 0), C.Rust, Enum.Material.CorrodedMetal)
surfacePart("Hatch_Lip", Vector3.new(18, 0.6, 18), CFrame.new(0, 0.1, 0), C.MudDark, Enum.Material.Ground, { query = false })

-- Земляной бруствер вокруг люка
for index = 1, 10 do
	local angle = (index / 10) * math.pi * 2
	surfacePart("Berm_" .. index, Vector3.new(4, 1.4, 3), CFrame.new(math.cos(angle) * 11, 0.7, math.sin(angle) * 11) * CFrame.Angles(0, math.rad(index * 36), 0), C.MudDark, Enum.Material.Ground)
end

-- Джунгли: деревья и бамбук
for index = 1, 18 do
	local angle = (index / 18) * math.pi * 2 + 0.4
	local radius = 40 + (index % 4) * 12
	local position = Vector3.new(math.cos(angle) * radius, 0, math.sin(angle) * radius)
	local trunk = surfacePart("Tree_Trunk_" .. index, Vector3.new(1.6, 28 + (index % 3) * 6, 1.6), CFrame.new(position + Vector3.new(0, 14, 0)), Color3.fromRGB(46, 36, 26), Enum.Material.WoodPlanks, { shape = Enum.PartType.Cylinder })
	trunk.CFrame = trunk.CFrame * CFrame.Angles(0, 0, math.rad(90))
	local canopy = surfacePart("Tree_Canopy_" .. index, Vector3.new(18, 12, 18), CFrame.new(position + Vector3.new(0, 30, 0)), Color3.fromRGB(24, 32, 18), Enum.Material.Grass, { shape = Enum.PartType.Ball, collide = false, query = false })
end
for index = 1, 10 do
	local angle = (index / 10) * math.pi * 2 + 1.1
	surfacePart("Bamboo_" .. index, Vector3.new(0.5, 14, 0.5), CFrame.new(math.cos(angle) * 26, 7, math.sin(angle) * 26) * CFrame.Angles(0, 0, math.rad((index % 3) * 3)), Color3.fromRGB(74, 82, 46), Enum.Material.Grass, { shape = Enum.PartType.Cylinder })
end

-- 4 точки спавна отряда на поверхности (включаются Part 2 при высадке)
for index = 1, 4 do
	local angle = (index / 4) * math.pi * 2
	local spawnMarker = surfacePart("Spawn_Surface_" .. index, Vector3.new(3, 0.4, 3), CFrame.new(math.cos(angle) * 16, 0.3, math.sin(angle) * 16), Color3.fromRGB(120, 160, 120), Enum.Material.Grass, { collide = false, query = true, transparency = 0.55 })
	spawnMarker:SetAttribute("SpawnPoint", index)
end

-- Столбы и колючая проволока у входа
for index = 1, 4 do
	surfacePart("Fence_Post_" .. index, Vector3.new(0.4, 4, 0.4), CFrame.new(-14 + index * 9, 2, 14), C.WoodDark, Enum.Material.WoodPlanks)
end
surfacePart("Fence_Wire", Vector3.new(36, 0.06, 0.06), CFrame.new(0, 3, 14), C.Steel, Enum.Material.CorrodedMetal, { collide = false, query = false })

end

buildMaps()

local function buildCharacters()
-- ===========================================================================
-- 16. ЧЕТЫРЕ УНИКАЛЬНЫХ СОЛДАТА США 1968 (шаблоны для SoldierMorphSystem)
-- ===========================================================================
warn("[Builder] 6/7 солдаты, враги, ловушки")
local soldierKits = fresh(ServerStorage, "SoldierKits", "Folder")

-- Контракт: внутри набора есть Model "Mount_Head" и "Mount_UpperTorso".
-- Детали внутри расположены ОТНОСИТЕЛЬНО центра соответствующей части тела,
-- с атрибутом HideInFirstPerson = true, CanCollide = false, Massless = true.
local function kitMount(kit, mountName, bodyPartName)
	local mount = model(kit, mountName)
	mount:SetAttribute("MountTo", bodyPartName)
	return mount
end

local function mountGear(mount, name, size, localCFrame, color, material, shape)
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = localCFrame
	p.Anchored = false
	p.CanCollide = false
	p.CanTouch = false
	p.CanQuery = false
	p.Massless = true
	p.CastShadow = true
	p.Color = color
	p.Material = material or Enum.Material.Ground
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if shape then
		p.Shape = shape
	end
	p:SetAttribute("HideInFirstPerson", true)
	p.Parent = mount
	return p
end

-- --- 1. КОМАНДИР: M1 с камуфляжной лентой и пачкой сигарет ---------------
local commander = model(soldierKits, "Soldier_Commander")
commander:SetAttribute("Role", "Commander")
local cHead = kitMount(commander, "Mount_Head", "Head")
local cTorso = kitMount(commander, "Mount_UpperTorso", "UpperTorso")
mountGear(cHead, "M1_Dome", Vector3.new(2.2, 1.3, 2.4), CFrame.new(0, 0.42, 0), Color3.fromRGB(74, 78, 50), Enum.Material.CorrodedMetal, Enum.PartType.Ball)
mountGear(cHead, "M1_Brim", Vector3.new(0.16, 2.7, 2.7), CFrame.new(0, 0.05, -0.18) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(64, 68, 44), Enum.Material.CorrodedMetal)
mountGear(cHead, "Camo_Band", Vector3.new(0.3, 2.3, 2.3), CFrame.new(0, 0.38, 0) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(58, 66, 40), Enum.Material.Ground)
mountGear(cHead, "Cig_Pack", Vector3.new(0.34, 0.12, 0.46), CFrame.new(0.72, 0.5, -0.42) * CFrame.Angles(math.rad(12), 0, 0), Color3.fromRGB(206, 198, 180), Enum.Material.Ground)
mountGear(cTorso, "Chest_Rig", Vector3.new(2.1, 1.2, 0.34), CFrame.new(0, 0.1, -0.56), Color3.fromRGB(62, 66, 44), Enum.Material.Ground)
mountGear(cTorso, "Strap_L", Vector3.new(0.22, 1.9, 0.22), CFrame.new(-0.7, 0.4, -0.4) * CFrame.Angles(0, 0, math.rad(12)), Color3.fromRGB(52, 56, 36), Enum.Material.Ground)
mountGear(cTorso, "Strap_R", Vector3.new(0.22, 1.9, 0.22), CFrame.new(0.7, 0.4, -0.4) * CFrame.Angles(0, 0, math.rad(-12)), Color3.fromRGB(52, 56, 36), Enum.Material.Ground)
mountGear(cTorso, "Canteen", Vector3.new(0.5, 0.9, 0.4), CFrame.new(0.86, -0.35, 0.5), Color3.fromRGB(58, 62, 42), Enum.Material.Ground)
mountGear(cTorso, "Map_Case", Vector3.new(0.16, 0.5, 0.36), CFrame.new(-0.9, -0.2, 0.4), Color3.fromRGB(96, 82, 58), Enum.Material.Ground)

-- --- 2. МЕДИК: M1 с выцветшим крестом, сумка, бинты ----------------------
local medic = model(soldierKits, "Soldier_Medic")
medic:SetAttribute("Role", "Medic")
local mHead = kitMount(medic, "Mount_Head", "Head")
local mTorso = kitMount(medic, "Mount_UpperTorso", "UpperTorso")
mountGear(mHead, "M1_Dome", Vector3.new(2.2, 1.3, 2.4), CFrame.new(0, 0.42, 0), Color3.fromRGB(72, 76, 50), Enum.Material.CorrodedMetal, Enum.PartType.Ball)
mountGear(mHead, "M1_Brim", Vector3.new(0.16, 2.7, 2.7), CFrame.new(0, 0.05, -0.18) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(62, 66, 44), Enum.Material.CorrodedMetal)
mountGear(mHead, "Medic_Pad", Vector3.new(0.7, 0.7, 0.12), CFrame.new(0, 0.55, -1.1), Color3.fromRGB(196, 190, 172), Enum.Material.Ground)
mountGear(mHead, "Medic_Cross_V", Vector3.new(0.16, 0.46, 0.06), CFrame.new(0, 0.55, -1.17), Color3.fromRGB(140, 58, 52), Enum.Material.Ground)
mountGear(mHead, "Medic_Cross_H", Vector3.new(0.44, 0.16, 0.06), CFrame.new(0, 0.55, -1.17), Color3.fromRGB(140, 58, 52), Enum.Material.Ground)
mountGear(mTorso, "Medic_Bag", Vector3.new(1.5, 1.3, 0.7), CFrame.new(0.3, -0.2, 0.72), Color3.fromRGB(74, 78, 52), Enum.Material.Ground)
mountGear(mTorso, "Bandage_Roll", Vector3.new(0.28, 0.5, 0.28), CFrame.new(-0.75, 0.2, -0.5) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(206, 200, 182), Enum.Material.Ground)
mountGear(mTorso, "Bandage_Roll_2", Vector3.new(0.24, 0.44, 0.24), CFrame.new(-0.75, -0.25, -0.5) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(196, 190, 172), Enum.Material.Ground)

-- --- 3. РАДИСТ (RTO): панама джунглей + PRC-25 с антенной ----------------
local rto = model(soldierKits, "Soldier_RTO")
rto:SetAttribute("Role", "RTO")
local rHead = kitMount(rto, "Mount_Head", "Head")
local rTorso = kitMount(rto, "Mount_UpperTorso", "UpperTorso")
mountGear(rHead, "Boonie_Dome", Vector3.new(2.2, 1.1, 2.3), CFrame.new(0, 0.4, 0), Color3.fromRGB(70, 76, 48), Enum.Material.Ground, Enum.PartType.Ball)
mountGear(rHead, "Boonie_Brim", Vector3.new(0.14, 3.1, 3.1), CFrame.new(0, 0.12, 0) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(62, 68, 42), Enum.Material.Ground)
mountGear(rTorso, "PRC25_Body", Vector3.new(1.4, 1.8, 0.8), CFrame.new(0, 0.1, 0.78), Color3.fromRGB(58, 66, 42), Enum.Material.CorrodedMetal)
mountGear(rTorso, "PRC25_Panel", Vector3.new(0.9, 0.7, 0.12), CFrame.new(0, 0.5, 1.16), Color3.fromRGB(34, 38, 28), Enum.Material.CorrodedMetal)
mountGear(rTorso, "Antenna", Vector3.new(0.07, 3.2, 0.07), CFrame.new(0.45, 2.1, 0.8), Color3.fromRGB(28, 30, 24), Enum.Material.CorrodedMetal)
mountGear(rTorso, "Handset", Vector3.new(0.24, 0.4, 0.2), CFrame.new(-0.85, 0.5, -0.42), Color3.fromRGB(28, 30, 24), Enum.Material.CorrodedMetal)
mountGear(rTorso, "Antenna_Tip", Vector3.new(0.12, 0.16, 0.12), CFrame.new(0.45, 3.72, 0.8), Color3.fromRGB(140, 40, 36), Enum.Material.CorrodedMetal)

-- --- 4. ШТУРМОВИК: бронежилет M52, каска с зарубками, подсумки ----------
local assault = model(soldierKits, "Soldier_Assault")
assault:SetAttribute("Role", "Assault")
local aHead = kitMount(assault, "Mount_Head", "Head")
local aTorso = kitMount(assault, "Mount_UpperTorso", "UpperTorso")
mountGear(aHead, "M1_Dome", Vector3.new(2.2, 1.3, 2.4), CFrame.new(0, 0.42, 0), Color3.fromRGB(68, 72, 48), Enum.Material.CorrodedMetal, Enum.PartType.Ball)
mountGear(aHead, "M1_Brim", Vector3.new(0.16, 2.7, 2.7), CFrame.new(0, 0.05, -0.18) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(58, 62, 42), Enum.Material.CorrodedMetal)
for index = 1, 3 do
	mountGear(aHead, "Notch_" .. index, Vector3.new(0.1, 0.16, 0.5), CFrame.new(-0.9 + index * 0.5, 0.95, -0.4), Color3.fromRGB(44, 46, 34), Enum.Material.CorrodedMetal)
end
mountGear(aTorso, "Flak_Vest", Vector3.new(2.2, 1.7, 0.5), CFrame.new(0, 0, -0.46), Color3.fromRGB(56, 60, 40), Enum.Material.Ground)
mountGear(aTorso, "Pouch_A", Vector3.new(0.5, 0.6, 0.3), CFrame.new(-0.6, -0.4, -0.78), Color3.fromRGB(48, 52, 34), Enum.Material.Ground)
mountGear(aTorso, "Pouch_B", Vector3.new(0.5, 0.6, 0.3), CFrame.new(0, -0.4, -0.78), Color3.fromRGB(48, 52, 34), Enum.Material.Ground)
mountGear(aTorso, "Pouch_C", Vector3.new(0.5, 0.6, 0.3), CFrame.new(0.6, -0.4, -0.78), Color3.fromRGB(48, 52, 34), Enum.Material.Ground)
mountGear(aTorso, "Glove_L", Vector3.new(0.36, 0.4, 0.36), CFrame.new(-0.9, -0.9, 0.1), Color3.fromRGB(34, 32, 26), Enum.Material.Ground)
mountGear(aTorso, "Glove_R", Vector3.new(0.36, 0.4, 0.36), CFrame.new(0.9, -0.9, 0.1), Color3.fromRGB(34, 32, 26), Enum.Material.Ground)

-- ===========================================================================
-- 17. ВРАГИ: три вьетнамца и Монстр (R6-риги, готовые к PathfindingService)
-- ===========================================================================
local enemies = fresh(ServerStorage, "Enemies", "Folder")

local function r6Rig(name, config)
	local mdl = model(enemies, name)
	local skin = config.skin or C.Skin
	local cloth = config.cloth or C.Cloth

	local function limb(partName, size, position, color, material)
		local p = Instance.new("Part")
		p.Name = partName
		p.Size = size
		p.CFrame = CFrame.new(position)
		p.Anchored = false
		p.CanCollide = true
		p.Color = color
		p.Material = material or Enum.Material.Ground
		p.TopSurface = Enum.SurfaceType.Smooth
		p.BottomSurface = Enum.SurfaceType.Smooth
		p.Parent = mdl
		return p
	end

	local hrp = limb("HumanoidRootPart", Vector3.new(2, 2, 1), Vector3.new(0, 3, 0), Color3.fromRGB(120, 120, 120))
	hrp.Transparency = 1
	hrp.CanCollide = false
	hrp.Massless = true
	local torso = limb("Torso", Vector3.new(2, 2, 1), Vector3.new(0, 3, 0), cloth)
	local head = limb("Head", Vector3.new(2, 1, 1), Vector3.new(0, 4, 0), skin)
	local leftArm = limb("Left Arm", Vector3.new(1, 2, 1), Vector3.new(-1.5, 3, 0), config.sleeves or cloth)
	local rightArm = limb("Right Arm", Vector3.new(1, 2, 1), Vector3.new(1.5, 3, 0), config.sleeves or cloth)
	local leftLeg = limb("Left Leg", Vector3.new(1, 2, 1), Vector3.new(-0.5, 1, 0), config.pants or cloth)
	local rightLeg = limb("Right Leg", Vector3.new(1, 2, 1), Vector3.new(0.5, 1, 0), config.pants or cloth)

	local function motor(jointName, part0, part1, c0, c1)
		local m = Instance.new("Motor6D")
		m.Name = jointName
		m.Part0 = part0
		m.Part1 = part1
		m.C0 = c0
		m.C1 = c1
		m.Parent = part0
		return m
	end
	local flat = CFrame.Angles(-math.pi / 2, 0, math.pi)
	motor("RootJoint", hrp, torso, flat, flat)
	motor("Neck", torso, head, CFrame.new(0, 1, 0) * flat, CFrame.new(0, -0.5, 0) * flat)
	motor("Left Shoulder", torso, leftArm, CFrame.new(-1, 0.5, 0) * CFrame.Angles(0, -math.pi / 2, 0), CFrame.new(0.5, 0.5, 0) * CFrame.Angles(0, -math.pi / 2, 0))
	motor("Right Shoulder", torso, rightArm, CFrame.new(1, 0.5, 0) * CFrame.Angles(0, math.pi / 2, 0), CFrame.new(-0.5, 0.5, 0) * CFrame.Angles(0, math.pi / 2, 0))
	motor("Left Hip", torso, leftLeg, CFrame.new(-1, -1, 0) * CFrame.Angles(0, -math.pi / 2, 0), CFrame.new(-0.5, 1, 0) * CFrame.Angles(0, -math.pi / 2, 0))
	motor("Right Hip", torso, rightLeg, CFrame.new(1, -1, 0) * CFrame.Angles(0, math.pi / 2, 0), CFrame.new(0.5, 1, 0) * CFrame.Angles(0, math.pi / 2, 0))

	local humanoid = Instance.new("Humanoid")
	humanoid.MaxHealth = config.health or 50
	humanoid.Health = config.health or 50
	humanoid.WalkSpeed = config.walkSpeed or 9
	humanoid.JumpPower = 0
	humanoid.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	humanoid.BreakJointsOnDeath = true
	humanoid.Parent = mdl

	mdl.PrimaryPart = torso
	mdl:SetAttribute("IsEnemy", true)
	mdl:SetAttribute("EnemyKind", config.kind)
	mdl:SetAttribute("SightRange", config.sightRange or 50)
	mdl:SetAttribute("HearingRadius", config.hearing or 45)
	mdl:SetAttribute("Damage", config.damage or 10)
	CollectionService:AddTag(mdl, "Enemy")
	return mdl, {
		torso = torso,
		head = head,
		leftArm = leftArm,
		rightArm = rightArm,
		leftLeg = leftLeg,
		rightLeg = rightLeg,
		humanoid = humanoid,
	}
end

local function gearOn(rig, part, name, size, offset, color, material, shape)
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = part.CFrame * offset
	p.Anchored = false
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Massless = true
	p.Color = color
	p.Material = material or Enum.Material.Ground
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if shape then
		p.Shape = shape
	end
	p.Parent = rig
	weld(p, part)
	return p
end

-- --- Разведчик: Áo bà ba, Nón lá, АК-47 -----------------------------------
local scout, scoutRig = r6Rig("NPC_Vietcong_Scout", {
	kind = "Scout",
	health = 40,
	walkSpeed = 10,
	damage = 9,
	sleeves = Color3.fromRGB(28, 30, 22),
	pants = Color3.fromRGB(24, 26, 20),
	cloth = Color3.fromRGB(30, 32, 24),
})
gearOn(scout, scoutRig.head, "NonLa_A", Vector3.new(0.18, 3.2, 3.2), CFrame.new(0, 0.55, 0) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(174, 158, 108), Enum.Material.Ground, Enum.PartType.Cylinder)
gearOn(scout, scoutRig.head, "NonLa_B", Vector3.new(0.16, 2.4, 2.4), CFrame.new(0, 0.72, 0) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(184, 168, 118), Enum.Material.Ground, Enum.PartType.Cylinder)
gearOn(scout, scoutRig.head, "NonLa_C", Vector3.new(0.14, 1.4, 1.4), CFrame.new(0, 0.86, 0) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(192, 176, 126), Enum.Material.Ground, Enum.PartType.Cylinder)
gearOn(scout, scoutRig.torso, "Scarf", Vector3.new(0.9, 0.3, 0.9), CFrame.new(0, 0.95, 0), Color3.fromRGB(120, 30, 24), Enum.Material.Ground)
gearOn(scout, scoutRig.torso, "Ammo_Pouch", Vector3.new(0.7, 0.5, 0.25), CFrame.new(0, -0.3, -0.6), Color3.fromRGB(58, 52, 34), Enum.Material.Ground)
gearOn(scout, scoutRig.rightArm, "AK_Body", Vector3.new(0.22, 0.24, 2.2), CFrame.new(0, -0.55, -0.6), Color3.fromRGB(38, 34, 28), Enum.Material.CorrodedMetal)
gearOn(scout, scoutRig.rightArm, "AK_Mag", Vector3.new(0.18, 0.6, 0.28), CFrame.new(0, -0.85, -0.6) * CFrame.Angles(math.rad(18), 0, 0), Color3.fromRGB(46, 40, 32), Enum.Material.CorrodedMetal)

-- --- Охранник: Mũ cối, СКС -----------------------------------------------
local guard, guardRig = r6Rig("NPC_Vietcong_Guard", {
	kind = "Guard",
	health = 70,
	walkSpeed = 8.5,
	damage = 13,
	sleeves = Color3.fromRGB(52, 56, 38),
	pants = Color3.fromRGB(44, 48, 34),
	cloth = Color3.fromRGB(54, 58, 40),
})
gearOn(guard, guardRig.head, "MuCoi_Dome", Vector3.new(2.2, 1.2, 2.2), CFrame.new(0, 0.45, 0), Color3.fromRGB(56, 62, 40), Enum.Material.CorrodedMetal, Enum.PartType.Ball)
gearOn(guard, guardRig.head, "MuCoi_Brim", Vector3.new(0.16, 2.8, 2.8), CFrame.new(0, 0.1, 0) * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(50, 56, 36), Enum.Material.CorrodedMetal)
gearOn(guard, guardRig.torso, "Webbing", Vector3.new(2.1, 0.9, 0.3), CFrame.new(0, 0, -0.56), Color3.fromRGB(44, 48, 32), Enum.Material.Ground)
gearOn(guard, guardRig.rightArm, "SKS_Body", Vector3.new(0.2, 0.22, 2.9), CFrame.new(0, -0.55, -0.8), Color3.fromRGB(52, 38, 26), Enum.Material.WoodPlanks)
gearOn(guard, guardRig.rightArm, "SKS_Barrel", Vector3.new(0.1, 0.1, 1.4), CFrame.new(0, -0.55, -2.4), Color3.fromRGB(38, 36, 32), Enum.Material.CorrodedMetal)

-- --- Сапёр: повязка, мачете, сумка с зарядом -----------------------------
local sapper, sapperRig = r6Rig("NPC_Vietcong_Sapper", {
	kind = "Sapper",
	health = 55,
	walkSpeed = 12,
	damage = 22,
	sleeves = Color3.fromRGB(26, 28, 20),
	pants = Color3.fromRGB(22, 24, 18),
	cloth = Color3.fromRGB(28, 30, 22),
})
gearOn(sapper, sapperRig.head, "Headband", Vector3.new(2.05, 0.3, 1.05), CFrame.new(0, 0.3, 0), Color3.fromRGB(112, 32, 26), Enum.Material.Ground)
gearOn(sapper, sapperRig.torso, "Charge_Bag", Vector3.new(1.2, 1.1, 0.6), CFrame.new(0, -0.1, 0.7), Color3.fromRGB(62, 56, 36), Enum.Material.Ground)
gearOn(sapper, sapperRig.rightArm, "Machete_Blade", Vector3.new(0.06, 0.34, 1.6), CFrame.new(0, -0.8, -0.5), Color3.fromRGB(150, 150, 142), Enum.Material.CorrodedMetal)
gearOn(sapper, sapperRig.rightArm, "Machete_Grip", Vector3.new(0.12, 0.12, 0.5), CFrame.new(0, -0.8, 0.3), Color3.fromRGB(40, 32, 24), Enum.Material.WoodPlanks)

-- --- Монстр (Monster_TunnelHorror) ---------------------------------------
local monster, monsterRig = r6Rig("Monster_TunnelHorror", {
	kind = "Monster",
	health = 100000,
	walkSpeed = 17,
	damage = 80,
	skin = Color3.fromRGB(56, 54, 48),
	cloth = Color3.fromRGB(26, 26, 24),
	sleeves = Color3.fromRGB(30, 30, 28),
	pants = Color3.fromRGB(24, 24, 22),
})
monster:ScaleTo(1.45)
monsterRig.humanoid.MaxHealth = 100000
monsterRig.humanoid.Health = 100000
monsterRig.humanoid.DisplayName = "???"
monster:SetAttribute("Monster", true)
CollectionService:AddTag(monster, "Monster")
gearOn(monster, monsterRig.head, "Face_Void", Vector3.new(1.4, 1.0, 0.16), CFrame.new(0, 0, -0.52), Color3.fromRGB(6, 6, 6), Enum.Material.Slate)
gearOn(monster, monsterRig.head, "Eye_L", Vector3.new(0.26, 0.26, 0.1), CFrame.new(-0.4, 0.2, -0.6), Color3.fromRGB(190, 220, 150), Enum.Material.Slate, Enum.PartType.Ball)
gearOn(monster, monsterRig.head, "Eye_R", Vector3.new(0.26, 0.26, 0.1), CFrame.new(0.4, 0.2, -0.6), Color3.fromRGB(190, 220, 150), Enum.Material.Slate, Enum.PartType.Ball)
gearOn(monster, monsterRig.rightArm, "Claw_A", Vector3.new(0.08, 0.6, 0.08), CFrame.new(0, -1.35, -0.2), Color3.fromRGB(180, 176, 160), Enum.Material.Slate)
gearOn(monster, monsterRig.leftArm, "Claw_B", Vector3.new(0.08, 0.6, 0.08), CFrame.new(0, -1.35, -0.2), Color3.fromRGB(180, 176, 160), Enum.Material.Slate)
local anchorAttachment = Instance.new("Part")
anchorAttachment.Name = "JumpscareCamAnchor"
anchorAttachment.Size = Vector3.new(0.4, 0.4, 0.4)
anchorAttachment.Transparency = 1
anchorAttachment.CanCollide = false
anchorAttachment.CanQuery = false
anchorAttachment.CanTouch = false
anchorAttachment.Anchored = false
anchorAttachment.Massless = true
anchorAttachment.CFrame = monsterRig.head.CFrame * CFrame.new(0, -0.2, -2.2)
anchorAttachment.Parent = monster
weld(anchorAttachment, monsterRig.head)
anchorAttachment:SetAttribute("JumpscareAnchor", true)

-- ===========================================================================
-- 18. ВОСЕМЬ ИСТОРИЧЕСКИХ ЛОВУШЕК ТУННЕЛЕЙ КУТИ
-- ===========================================================================
local traps = fresh(ServerStorage, "Traps", "Folder")

local function trapModel(name, trapType)
	local mdl = model(traps, name)
	mdl:SetAttribute("TrapType", trapType)
	CollectionService:AddTag(mdl, "Trap")
	return mdl
end

local function trapTrigger(mdl, size, cframe)
	local trigger = part(mdl, "Trigger", size, cframe, Color3.fromRGB(200, 60, 60), Enum.Material.CorrodedMetal, {
		collide = false,
		query = false,
		touch = true,
		shadow = false,
		transparency = 1,
	})
	trigger:SetAttribute("TrapTrigger", true)
	return trigger
end

-- 1. Пунджи-яма
local punji = trapModel("Trap_PunjiPit", "PunjiPit")
part(punji, "PitFrame", Vector3.new(6, 0.4, 6), CFrame.new(0, -0.2, 0), C.MudDark, Enum.Material.Ground)
for index = 1, 6 do
	local x = -2 + ((index - 1) % 3) * 2
	local z = -1 + math.floor((index - 1) / 3) * 2
	local spike = part(punji, "Spike_" .. index, Vector3.new(0.16, 2.2, 0.16), CFrame.new(x, -1.1, z) * CFrame.Angles(math.rad(6), 0, math.rad(-4)), Color3.fromRGB(96, 74, 44), Enum.Material.WoodPlanks, { shape = Enum.PartType.Cylinder })
	spike.CFrame = spike.CFrame * CFrame.Angles(0, 0, math.rad(90))
end
local punjiLid = part(punji, "FragileLid", Vector3.new(6, 0.12, 6), CFrame.new(0, 0.06, 0), C.Mud, Enum.Material.Ground)
punjiLid:SetAttribute("FragileLid", true)
trapTrigger(punji, Vector3.new(6.5, 3, 6.5), CFrame.new(0, 1.2, 0))
part(punji, "EscapeAnchor", Vector3.new(0.4, 0.4, 0.4), CFrame.new(0, 0.4, 3.2), Color3.fromRGB(80, 80, 200), Enum.Material.CorrodedMetal, { collide = false, query = false, touch = false, transparency = 1 })

-- 2. Бамбуковый хлыст
local whip = trapModel("Trap_BambooWhip", "BambooWhip")
part(whip, "Base_Log", Vector3.new(1.2, 1.2, 1.2), CFrame.new(-2.6, 0.6, 0), C.WoodDark, Enum.Material.WoodPlanks, { shape = Enum.PartType.Cylinder })
local whipArm = part(whip, "WhipArm", Vector3.new(0.24, 0.24, 5.6), CFrame.new(0, 3.2, 0) * CFrame.Angles(math.rad(62), 0, 0), Color3.fromRGB(122, 104, 60), Enum.Material.WoodPlanks)
whipArm:SetAttribute("WhipArm", true)
part(whip, "Wire", Vector3.new(5.4, 0.05, 0.05), CFrame.new(0.4, 1.4, 0), Color3.fromRGB(150, 140, 120), Enum.Material.CorrodedMetal, { collide = false, query = false })
trapTrigger(whip, Vector3.new(6, 3.4, 2.4), CFrame.new(0, 1.6, 0))
whip:SetAttribute("SafeCrawlHeight", 1.2)

-- 3. Шипастый маятник
local pendulum = trapModel("Trap_SpikedPendulum", "SpikedPendulum")
part(pendulum, "Pivot_Mount", Vector3.new(1.2, 0.4, 1.2), CFrame.new(0, 6.6, 0), C.Steel, Enum.Material.CorrodedMetal)
part(pendulum, "Rod", Vector3.new(0.2, 4.4, 0.2), CFrame.new(0, 4.4, 0), C.Rust, Enum.Material.CorrodedMetal)
local ball = part(pendulum, "SpikedBall", Vector3.new(1.5, 1.5, 1.5), CFrame.new(0, 1.9, 0), C.Rust, Enum.Material.CorrodedMetal, { shape = Enum.PartType.Ball })
ball:SetAttribute("PendulumHead", true)
for index = 1, 6 do
	local angle = (index / 6) * math.pi * 2
	part(pendulum, "PendulumSpike_" .. index, Vector3.new(0.12, 0.7, 0.12), CFrame.new(math.cos(angle) * 0.85, 1.9, math.sin(angle) * 0.85) * CFrame.Angles(math.rad(90), 0, angle), C.Steel, Enum.Material.CorrodedMetal, { collide = false, query = false })
end
trapTrigger(pendulum, Vector3.new(6, 7, 2.4), CFrame.new(0, 3, 0))

-- 4. Растяжка с гранатой
local grenade = trapModel("Trap_TripwireGrenade", "TripwireGrenade")
part(grenade, "Post_A", Vector3.new(0.2, 2, 0.2), CFrame.new(-2.8, 1, 0), C.WoodDark, Enum.Material.WoodPlanks)
part(grenade, "Post_B", Vector3.new(0.2, 2, 0.2), CFrame.new(2.8, 1, 0), C.WoodDark, Enum.Material.WoodPlanks)
part(grenade, "Wire", Vector3.new(5.6, 0.04, 0.04), CFrame.new(0, 1.2, 0), Color3.fromRGB(160, 150, 130), Enum.Material.CorrodedMetal, { collide = false, query = false })
local grenadeBody = part(grenade, "Grenade", Vector3.new(0.5, 0.7, 0.5), CFrame.new(2.6, 1.7, 0), Color3.fromRGB(62, 70, 44), Enum.Material.CorrodedMetal, { shape = Enum.PartType.Ball })
grenadeBody:SetAttribute("Grenade", true)
trapTrigger(grenade, Vector3.new(6, 3, 2), CFrame.new(0, 1.4, 0))

-- 5. Патрон-шип в ногу
local cartridge = trapModel("Trap_CartridgeSpike", "CartridgeSpike")
part(cartridge, "Tube", Vector3.new(0.4, 0.8, 0.4), CFrame.new(0, 0.1, 0), C.Steel, Enum.Material.CorrodedMetal, { shape = Enum.PartType.Cylinder })
local cartridgeSpike = part(cartridge, "Spike", Vector3.new(0.1, 1.2, 0.1), CFrame.new(0, 0.6, 0), Color3.fromRGB(180, 150, 90), Enum.Material.CorrodedMetal)
cartridgeSpike:SetAttribute("CartridgeSpike", true)
trapTrigger(cartridge, Vector3.new(3, 1.6, 3), CFrame.new(0, 0.8, 0))

-- 6. Паучий люк-засада
local spider = trapModel("Trap_SpiderHole", "SpiderHole")
part(spider, "HatchFrame", Vector3.new(3.4, 0.2, 3.4), CFrame.new(0, 0.1, 0), C.MudDark, Enum.Material.Slate)
local spiderHatch = part(spider, "Hatch", Vector3.new(3, 0.12, 3), CFrame.new(0, 0.18, 0), C.WoodDark, Enum.Material.WoodPlanks)
spiderHatch:SetAttribute("Hatch", true)
part(spider, "Hole", Vector3.new(2.6, 0.1, 2.6), CFrame.new(0, 0.05, 0), C.Black, Enum.Material.Slate, { collide = false, query = false })
trapTrigger(spider, Vector3.new(4, 1.4, 4), CFrame.new(0, 0.7, 0))
local ambush = part(spider, "AmbushAnchor", Vector3.new(0.4, 0.4, 0.4), CFrame.new(0, -2.6, 0), Color3.fromRGB(200, 60, 60), Enum.Material.CorrodedMetal, { collide = false, query = false, touch = false, transparency = 1 })
ambush:SetAttribute("AmbushAnchor", true)

-- 7. Бамбуковая гадюка над лазом
local viper = trapModel("Trap_BambooViper", "BambooViper")
local viperTube = part(viper, "BambooTube", Vector3.new(0.7, 3, 0.7), CFrame.new(0, 3.2, -1.6), Color3.fromRGB(112, 116, 60), Enum.Material.WoodPlanks, { shape = Enum.PartType.Cylinder })
viperTube.CFrame = viperTube.CFrame * CFrame.Angles(0, 0, math.rad(90))
local snake = model(viper, "Viper")
part(snake, "Body_A", Vector3.new(0.42, 0.42, 1.3), CFrame.new(0, 3.4, -0.6), Color3.fromRGB(64, 76, 40), Enum.Material.Ground, { shape = Enum.PartType.Ball })
part(snake, "Body_B", Vector3.new(0.36, 0.36, 1.0), CFrame.new(0, 3.3, 0.4), Color3.fromRGB(58, 70, 36), Enum.Material.Ground, { shape = Enum.PartType.Ball })
local snakeHead = part(snake, "Head", Vector3.new(0.5, 0.34, 0.7), CFrame.new(0, 3.26, 1.0), Color3.fromRGB(72, 84, 44), Enum.Material.Ground)
snakeHead:SetAttribute("SnakeHead", true)
trapTrigger(viper, Vector3.new(4, 4, 4), CFrame.new(0, 2, 0))

-- 8. Ложный обвал
local collapseTrap = trapModel("Trap_FalseCollapse", "FalseCollapse")
for index = 1, 4 do
	part(collapseTrap, "Beam_" .. index, Vector3.new(0.5, 6, 0.5), CFrame.new(-2.4 + index * 1.2, 3, -0.4 + index * 0.3) * CFrame.Angles(math.rad(8), 0, math.rad(-6 + index * 2)), C.Wood, Enum.Material.WoodPlanks)
end
part(collapseTrap, "Rubble_A", Vector3.new(3, 1.2, 2.4), CFrame.new(-1.4, 0.6, 1.6), C.MudDark, Enum.Material.Ground)
part(collapseTrap, "Rubble_B", Vector3.new(2.2, 0.9, 2), CFrame.new(1.6, 0.45, 1.8), C.MudDark, Enum.Material.Ground)
trapTrigger(collapseTrap, Vector3.new(6, 4, 4), CFrame.new(0, 2, 0))

end

buildCharacters()

-- ===========================================================================
-- 19. СЛУЖЕБНЫЕ ПАПКИ И НАСТРОЙКИ STARTERPLAYER
-- ===========================================================================
fresh(Workspace, "Map_Generated", "Folder")
fresh(Workspace, "ChalkMarks", "Folder")
fresh(Workspace, "Effects", "Folder")
fresh(Workspace, "AudioSources", "Folder")

StarterPlayer.CharacterUseJumpPower = true
StarterPlayer.CharacterJumpPower = 42
StarterPlayer.CharacterWalkSpeed = 13
StarterPlayer.EnableMouseLockOption = false
StarterPlayer.CameraMode = Enum.CameraMode.Classic
StarterPlayer.CameraMinZoomDistance = 0.5
StarterPlayer.CameraMaxZoomDistance = 40
StarterPlayer.EnableCameraOcclusion = true

-- ===========================================================================
-- 20. ОТЧЁТ
-- ===========================================================================
local function countDescendants(root)
	local counter = 0
	for _ in root:GetDescendants() do
		counter += 1
	end
	return counter
end

warn("[Builder] 7/7 готово")
warn(string.format(
	"[Builder] Серверные объекты созданы. Экземпляров: Workspace=%d, ServerStorage=%d, ReplicatedStorage=%d, StarterGui=%d",
	countDescendants(Workspace),
	countDescendants(ServerStorage),
	countDescendants(ReplicatedStorage),
	countDescendants(StarterGui)
))
warn("[Builder] Теперь вставь скрипты из cu-chi-tunnels/src по путям из README.md и нажми Play.")
warn("[Builder] Проверка размеров: коридор " .. T.InnerWidth .. "x" .. T.WalkHeight .. ", лаз " .. T.CrawlWidth .. "x" .. T.CrawlHeight .. " (R15 проходит ползком), двери " .. T.DoorWidth .. "x" .. T.DoorHeight)
