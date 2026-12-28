--!nonstrict
--[[
	EquipmentInput — клиентская половина снаряжения.
	Путь в Explorer:
	StarterPlayer/StarterPlayerScripts/EquipmentInput (LocalScript)

	Что делает:
	* ЛКМ — выстрел из M1911 (если пистолет в руках), иначе переключение фонаря;
	* F — фонарь (сервер считает батарею), локальный источник света идёт за камерой;
	* G — колесо значков мела (WallMarkWheel). Пока колесо открыто, атрибут
	  UIOpen освобождает курсор, чтобы кнопки реально нажимались;
	* M — старая карта (OldMapOverlay) + запрос данных у сервера;
	* 1/2/3/4 — быстрый выбор значка при открытом колесе;
	* Escape — закрыть любое меню (и никаких невидимых кнопок поверх игры);
	* нижний HUD: патроны, батарея, фонарь, мел, ярус.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local player = Players.LocalPlayer
local camera = Workspace.CurrentCamera
local ATTR = GameConfig.Attributes
local UI = GameConfig.Ui
local KEYS = GameConfig.Keys

local state = {
	menu = nil, -- "map" | "wheel" | nil
	lastFire = 0,
	glyph = "arrow",
	rig = nil,
	localSpot = nil,
	headSpotSuppressed = nil,
}

local screens = {}
local hud = nil
local hudParts = {}

-- ===========================================================================
-- ИНТЕРФЕЙС
-- ===========================================================================
local function getPlayerGui()
	return player:FindFirstChildOfClass("PlayerGui")
end

local function cacheScreens()
	local playerGui = getPlayerGui()
	if not playerGui then
		return
	end
	hud = playerGui:FindFirstChild(UI.Hud)
	screens.mapOverlay = playerGui:FindFirstChild(UI.MapOverlay)
	screens.wheel = playerGui:FindFirstChild(UI.MarkWheel)
	screens.ending = playerGui:FindFirstChild(UI.Ending)
	for key, screen in pairs(screens) do
		if screen and key ~= "ending" then
			screen.Enabled = false
		end
	end
	if hud then
		hudParts.ammo = hud:FindFirstChild("AmmoLabel")
		hudParts.batteryFill = hud:FindFirstChild("BatteryFill")
		hudParts.batteryLabel = hud:FindFirstChild("BatteryLabel")
		hudParts.flashlight = hud:FindFirstChild("FlashlightLabel")
		hudParts.chalk = hud:FindFirstChild("ChalkLabel")
		hudParts.sector = hud:FindFirstChild("SectorLabel")
		hudParts.hint = hud:FindFirstChild("HintLabel")
	end
end

local function isMenuOpen()
	return state.menu ~= nil
end

local function closeMenu(silent)
	if state.menu == nil then
		return
	end
	state.menu = nil
	if screens.mapOverlay then
		screens.mapOverlay.Enabled = false
	end
	if screens.wheel then
		screens.wheel.Enabled = false
	end
	player:SetAttribute(ATTR.UIOpen, "")
	if not silent then
		AudioManager.PlayUI("MapClose")
	end
end

local function openMenu(kind)
	if state.menu == kind then
		closeMenu()
		return
	end
	closeMenu(true)
	state.menu = kind
	if kind == "map" then
		if screens.mapOverlay then
			screens.mapOverlay.Enabled = true
		end
		player:SetAttribute(ATTR.UIOpen, "Map")
		Net.Event("MapRequest"):FireServer()
		AudioManager.PlayUI("MapOpen")
	elseif kind == "wheel" then
		if screens.wheel then
			screens.wheel.Enabled = true
		end
		player:SetAttribute(ATTR.UIOpen, "WallMark")
		AudioManager.PlayUI("UiOpenPaper")
	end
end

local function updateHud()
	if not hud then
		return
	end
	local ammo = player:GetAttribute(ATTR.Ammo) or 0
	local battery = player:GetAttribute(ATTR.Battery) or 0
	local flashlightOn = player:GetAttribute(ATTR.FlashlightOn) == true
	local chalkCount = player:GetAttribute(ATTR.ChalkCount) or 0
	local sector = player:GetAttribute(ATTR.Sector) or 0

	if hudParts.ammo then
		hudParts.ammo.Text = string.format("M1911  %d / %d", ammo, GameConfig.Pistol.M1911Magazine)
		hudParts.ammo.TextColor3 = ammo > 0 and Color3.fromRGB(226, 220, 198) or Color3.fromRGB(170, 60, 48)
	end
	if hudParts.batteryFill and hudParts.batteryFill:IsA("GuiObject") then
		hudParts.batteryFill.Size = UDim2.fromScale(math.clamp(battery, 0, 1), 1)
		hudParts.batteryFill.BackgroundColor3 = battery > 0.2 and Color3.fromRGB(150, 158, 106) or Color3.fromRGB(158, 62, 40)
	end
	if hudParts.batteryLabel then
		hudParts.batteryLabel.Text = string.format("БАТАРЕЯ  %d%%", math.floor(battery * 100 + 0.5))
	end
	if hudParts.flashlight then
		hudParts.flashlight.Text = flashlightOn and "ФОНАРЬ: ВКЛ" or "ФОНАРЬ: ВЫКЛ"
	end
	if hudParts.chalk then
		hudParts.chalk.Text = string.format("МЕЛ  %d/%d", chalkCount, GameConfig.Chalk.MaxMarksPerPlayer)
	end
	if hudParts.sector then
		if sector and sector > 0 then
			hudParts.sector.Text = string.format("ЯРУС %d — %s", sector, GameConfig.GetSectorName(sector))
		else
			hudParts.sector.Text = ""
		end
	end
end

local function setHint(text, seconds)
	if not hudParts.hint then
		return
	end
	hudParts.hint.Text = text or ""
	hudParts.hint.Visible = text ~= nil and text ~= ""
	if text and seconds and seconds > 0 then
		task.delay(seconds, function()
			if hudParts.hint and hudParts.hint.Text == text then
				hudParts.hint.Text = ""
				hudParts.hint.Visible = false
			end
		end)
	end
end

-- ===========================================================================
-- ЛОКАЛЬНЫЙ ФОНАРЬ (идёт строго за камерой)
-- ===========================================================================
local function ensureLocalRig()
	if state.rig and state.rig.Parent then
		return
	end
	local rig = Instance.new("Part")
	rig.Name = "LocalFlashlightRig"
	rig.Anchored = true
	rig.CanCollide = false
	rig.CanTouch = false
	rig.CanQuery = false
	rig.CastShadow = false
	rig.Transparency = 1
	rig.Size = Vector3.new(0.2, 0.2, 0.2)
	rig.Parent = Workspace

	local spot = Instance.new("SpotLight")
	spot.Name = "LocalFlashlight"
	spot.Face = Enum.NormalId.Front
	spot.Range = GameConfig.Flashlight.Range
	spot.Angle = GameConfig.Flashlight.Angle
	spot.Brightness = GameConfig.Flashlight.Brightness
	spot.Shadows = GameConfig.Flashlight.Shadows
	spot.Color = Color3.fromRGB(255, 240, 205)
	spot.Enabled = false
	spot.Parent = rig

	state.rig = rig
	state.localSpot = spot
end

local function suppressOwnHeadSpot()
	-- Свет на голове нужен другим игрокам; себе рисуем локальный, идущий за камерой.
	local character = player.Character
	local head = character and character:FindFirstChild("Head")
	if not head then
		return
	end
	local spot = head:FindFirstChild("CharacterFlashlight")
	if not spot or spot == state.headSpotSuppressed then
		return
	end
	state.headSpotSuppressed = spot
	spot.Enabled = false
	spot:GetPropertyChangedSignal("Enabled"):Connect(function()
		if spot.Enabled then
			spot.Enabled = false
		end
	end)
end

local function updateLocalFlashlight()
	if not state.rig then
		return
	end
	if not camera or camera.Parent == nil then
		camera = Workspace.CurrentCamera
	end
	if not camera then
		return
	end
	state.rig.CFrame = camera.CFrame * CFrame.new(0.12, -0.14, 0)
	local battery = player:GetAttribute(ATTR.Battery) or 0
	local on = player:GetAttribute(ATTR.FlashlightOn) == true and battery > 0.001
	state.localSpot.Enabled = on
	if on then
		state.localSpot.Brightness = GameConfig.Flashlight.Brightness * (battery < GameConfig.Flashlight.LowBatteryThreshold and (0.45 + battery) or 1)
	end
	suppressOwnHeadSpot()
end

-- ===========================================================================
-- СТРЕЛЬБА
-- ===========================================================================
local function isPistolEquipped()
	local character = player.Character
	if not character then
		return false
	end
	local tool = character:FindFirstChildOfClass("Tool")
	return tool ~= nil and tool.Name == GameConfig.Pistol.Name
end

local function firePistol()
	local now = os.clock()
	if now - state.lastFire < GameConfig.Pistol.FireCooldown then
		return
	end
	state.lastFire = now
	local ammo = player:GetAttribute(ATTR.Ammo) or 0
	if ammo <= 0 then
		AudioManager.PlayLocal("PistolDryFire")
		return
	end
	if not camera then
		camera = Workspace.CurrentCamera
	end
	if not camera then
		return
	end
	local spread = math.rad(GameConfig.Pistol.SpreadDegrees)
	local direction = (camera.CFrame * CFrame.Angles(
		(math.random() - 0.5) * 2 * spread,
		(math.random() - 0.5) * 2 * spread,
		0
	)).LookVector
	Net.Event("Fire"):FireServer(camera.CFrame.Position, direction)
end

local function toggleFlashlight()
	Net.Event("Flashlight"):FireServer()
end

-- ===========================================================================
-- МЕЛ
-- ===========================================================================
local function placeChalk(glyph)
	if not camera or camera.Parent == nil then
		camera = Workspace.CurrentCamera
	end
	if not camera then
		return
	end
	closeMenu(true)
	player:SetAttribute(ATTR.ChalkGlyph, glyph)
	Net.Event("Chalk"):FireServer(glyph, camera.CFrame.Position, camera.CFrame.LookVector)
end

local function bindWheelButtons()
	local wheel = screens.wheel
	if not wheel then
		return
	end
	if wheel == nil then
		warn("[EquipmentInput] в PlayerGui нет " .. UI.MarkWheel .. " — колесо значков не подключено")
		return
	end
	for _, glyph in ipairs(GameConfig.Chalk.Glyphs) do
		local button = wheel:FindFirstChild("Glyph_" .. glyph, true)
		if button and button:IsA("TextButton") then
			button.MouseButton1Click:Connect(function()
				placeChalk(glyph)
			end)
		else
			warn("[EquipmentInput] WallMarkWheel: нет кнопки Glyph_" .. glyph)
		end
	end
	local closeButton = wheel:FindFirstChild("Btn_Close", true)
	if closeButton and closeButton:IsA("TextButton") then
		closeButton.MouseButton1Click:Connect(function()
			closeMenu()
		end)
	end
end

-- ===========================================================================
-- ВВОД
-- ===========================================================================
local function isDeployed()
	return player:GetAttribute(ATTR.Deployed) == true
end

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end
	local key = input.KeyCode

	if key == KEYS.CloseMenu then
		if isMenuOpen() then
			closeMenu()
		end
		return
	end

	if key == KEYS.Crawl or key == KEYS.CrawlAlt then
		return -- ползанием занимается FirstPersonController
	end

	if key == KEYS.Flashlight then
		if not isMenuOpen() then
			toggleFlashlight()
		end
		return
	end

	if key == KEYS.MarkWheel then
		if isDeployed() then
			openMenu("wheel")
		end
		return
	end

	if key == KEYS.Map then
		if isDeployed() then
			openMenu("map")
		end
		return
	end

	if isMenuOpen() and state.menu == "wheel" then
		local glyph = KEYS.GlyphKeys[key]
		if glyph then
			placeChalk(glyph)
		end
		return
	end

	if input.UserInputType == Enum.UserInputType.MouseButton1 then
		if isMenuOpen() or not isDeployed() then
			return
		end
		if isPistolEquipped() then
			firePistol()
		else
			toggleFlashlight()
		end
	end
end)

-- Стрельба не использует Tool.Activated: в первом лице с запертым курсором
-- надёжнее явный InputBegan. Пистолет при этом остаётся настоящим Tool,
-- поэтому его модель видна в руках и не ломается при смерти/респавне.

-- ===========================================================================
-- СОБЫТИЯ СЕРВЕРА
-- ===========================================================================
Net.OnEvent("Notify", function(kind, a, b)
	if kind == GameConfig.Remotes.NotifyKinds.Message then
		setHint(tostring(a or ""), tonumber(b) or 2.5)
	elseif kind == GameConfig.Remotes.NotifyKinds.DryFire then
		AudioManager.PlayLocal("PistolDryFire")
	end
end)

Net.OnEvent("MapData", function(payload)
	if screens.mapOverlay == nil then
		return
	end
	local status = screens.mapOverlay:FindFirstChild("MapStatus", true)
	local empty = (payload == nil or payload == "" or payload == "{}")
	if status and status:IsA("TextLabel") then
		if empty then
			status.Text = "СХЕМА НЕДОСТУПНА — карта осталась в Штабе"
		else
			status.Text = "КАРТА ОТРЯДА"
		end
	end
end)

Net.OnEvent("Ending", function()
	closeMenu(true)
end)

-- ===========================================================================
-- ПОДПИСКИ НА АТРИБУТЫ
-- ===========================================================================
local function bindAttributes()
	updateHud()
	for _, attribute in ipairs({
		ATTR.Ammo,
		ATTR.Battery,
		ATTR.FlashlightOn,
		ATTR.ChalkCount,
		ATTR.Sector,
	}) do
		player:GetAttributeChangedSignal(attribute):Connect(updateHud)
	end
	player:GetAttributeChangedSignal(ATTR.UIOpen):Connect(function()
		if player:GetAttribute(ATTR.UIOpen) == "" and state.menu then
			closeMenu(true)
		end
	end)
end

-- ===========================================================================
-- ИНИЦИАЛИЗАЦИЯ
-- ===========================================================================
local playerGui = getPlayerGui() or player:WaitForChild("PlayerGui")
playerGui.ChildAdded:Connect(function()
	task.wait(0.1)
	cacheScreens()
	bindWheelButtons()
	updateHud()
end)

cacheScreens()
bindWheelButtons()
bindAttributes()
ensureLocalRig()
updateHud()

Workspace:GetPropertyChangedSignal("CurrentCamera"):Connect(function()
	if Workspace.CurrentCamera then
		camera = Workspace.CurrentCamera
	end
end)

RunService.RenderStepped:Connect(function()
	updateLocalFlashlight()
end)

task.defer(function()
	AudioManager.Preload()
end)

_G.CuChiEquipment = {
	Fire = firePistol,
	Flashlight = toggleFlashlight,
	Map = function()
		openMenu("map")
	end,
	Wheel = function()
		openMenu("wheel")
	end,
}
