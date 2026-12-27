--!strict
--[[
	PlayerHud — финальный HUD этапа 5.

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/PlayerHud  (ModuleScript)

	Что изменилось по сравнению с этапом 2:
		• HUD больше не рисуется вторым слоем поверх StarterGui/HorrorHUD — наоборот,
		  модуль берёт HorrorHUD (клонируется в PlayerGui из StarterGui) и оживляет
		  элементы по именам: HealthBar/Fill, StaminaBar, OxygenBar, AmmoLabel,
		  BatteryLabel, BatteryBar, ObjectiveLabel, QuestRow/Slot_*, EscapeTimerLabel.
		• Добавлены командные квест-слоты (карта / документы / C4 / записки 1–3),
		  строка цели, красный таймер C4, счётчик жизней и статистика.
		• Кислород, кровотечение и хитмаркер остались, но теперь живут в тех же
		  элементах, что видны в Studio, поэтому HUD одинаков для дизайнера и игрока.

	Логика данных не менялась: единственный источник — пакеты Remotes/PlayerStats
	через LocalPlayerState (сервер считает всё сам).
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Modules = script.Parent
local LocalPlayerState = require(Modules:WaitForChild("LocalPlayerState"))

local PlayerHud = {}

local S = Config.STAGE2
local S3 = Config.STAGE3
local Q = Config.STAGE5.team

local COLORS = {
	panel = Color3.fromRGB(12, 14, 13),
	text = Color3.fromRGB(228, 232, 218),
	muted = Color3.fromRGB(120, 126, 114),
	health = Color3.fromRGB(178, 66, 52),
	stamina = Color3.fromRGB(190, 176, 92),
	battery = Color3.fromRGB(150, 186, 96),
	oxygen = Color3.fromRGB(118, 174, 198),
	ammo = Color3.fromRGB(228, 214, 160),
	danger = Color3.fromRGB(206, 74, 60),
	done = Color3.fromRGB(140, 196, 120),
	questIdle = Color3.fromRGB(150, 148, 128),
}

type Elements = {
	host: Instance?,
	statusPanel: GuiObject?,
	ammoPanel: GuiObject?,
	healthFill: Frame?,
	healthCaption: TextLabel?,
	staminaFill: Frame?,
	staminaCaption: TextLabel?,
	oxygenBar: GuiObject?,
	oxygenFill: Frame?,
	oxygenCaption: TextLabel?,
	batteryFill: Frame?,
	batteryLabel: TextLabel?,
	ammoLabel: TextLabel?,
	objectiveLabel: TextLabel?,
	questRow: GuiObject?,
	escapeTimer: TextLabel?,
	keyHints: GuiObject?,
	crosshair: GuiObject?,
	healthVignette: GuiObject?,
	stanceLabel: TextLabel?,
	livesLabel: TextLabel?,
	reloadLabel: TextLabel?,
	hitMarker: Frame?,
	slots: { [string]: TextLabel },
}

local E: Elements = {
	host = nil,
	statusPanel = nil,
	ammoPanel = nil,
	healthFill = nil,
	healthCaption = nil,
	staminaFill = nil,
	staminaCaption = nil,
	oxygenBar = nil,
	oxygenFill = nil,
	oxygenCaption = nil,
	batteryFill = nil,
	batteryLabel = nil,
	ammoLabel = nil,
	objectiveLabel = nil,
	questRow = nil,
	escapeTimer = nil,
	keyHints = nil,
	crosshair = nil,
	healthVignette = nil,
	stanceLabel = nil,
	livesLabel = nil,
	reloadLabel = nil,
	hitMarker = nil,
	slots = {},
}

local initialized = false
local reloadToken = 0
local hitToken = 0

local function find(root: Instance?, name: string): Instance?
	if root == nil then
		return nil
	end
	return root:FindFirstChild(name, true)
end

local function create(className: string, props: { [string]: any }, parent: Instance?): Instance
	local instance = Instance.new(className)
	for key, value in pairs(props) do
		(instance :: any)[key] = value
	end
	if parent ~= nil then
		instance.Parent = parent
	end
	return instance
end

local function label(parent: Instance, name: string, text: string, position: UDim2, size: UDim2, color: Color3): TextLabel
	local existing = parent:FindFirstChild(name)
	if existing ~= nil and existing:IsA("TextLabel") then
		return existing
	end
	local element = create("TextLabel", {
		Name = name,
		Text = text,
		Position = position,
		Size = size,
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		Font = Enum.Font.RobotoMono,
		TextSize = 14,
		TextColor3 = color,
		TextXAlignment = Enum.TextXAlignment.Left,
		ZIndex = 5,
	}, parent) :: TextLabel
	return element
end

-- Если HorrorHUD почему-то не найден (например, игрок удалил его из StarterGui),
-- собираем минимальный запасной HUD с теми же именами — код ниже не меняется.
local function buildFallback(playerGui: PlayerGui): ScreenGui
	local screen = create("ScreenGui", {
		Name = "HorrorHUD",
		ResetOnSpawn = false,
		IgnoreGuiInset = true,
		DisplayOrder = 10,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
	}, playerGui) :: ScreenGui

	local status = create("Frame", {
		Name = "StatusPanel",
		Position = UDim2.new(0, 24, 1, -112),
		Size = UDim2.fromOffset(260, 88),
		BackgroundColor3 = COLORS.panel,
		BackgroundTransparency = 0.15,
		BorderSizePixel = 0,
	}, screen) :: Frame
	create("UICorner", { CornerRadius = UDim.new(0, 8) }, status)

	local function bar(name: string, y: number, height: number, color: Color3, caption: string): Frame
		local back = create("Frame", {
			Name = name,
			Position = UDim2.fromOffset(0, y),
			Size = UDim2.new(1, 0, 0, height),
			BackgroundColor3 = Color3.fromRGB(12, 12, 10),
			BackgroundTransparency = 0.3,
			BorderSizePixel = 0,
		}, status) :: Frame
		create("Frame", {
			Name = "Fill",
			Size = UDim2.fromScale(1, 1),
			BackgroundColor3 = color,
			BorderSizePixel = 0,
		}, back)
		label(back, "Caption", caption, UDim2.fromOffset(6, 0), UDim2.new(1, -12, 1, 0), COLORS.text).TextSize = 12
		return back
	end

	bar("HealthBar", 0, 20, COLORS.health, "HP 100")
	bar("StaminaBar", 28, 16, COLORS.stamina, "СИЛА")
	bar("OxygenBar", 52, 16, COLORS.oxygen, "КИСЛОРОД").Visible = false

	local ammo = create("Frame", {
		Name = "AmmoPanel",
		Position = UDim2.new(1, -244, 1, -124),
		Size = UDim2.fromOffset(220, 100),
		BackgroundColor3 = COLORS.panel,
		BackgroundTransparency = 0.35,
		BorderSizePixel = 0,
	}, screen) :: Frame
	label(ammo, "AmmoLabel", "7 / 7", UDim2.fromOffset(10, 24), UDim2.fromOffset(120, 42), COLORS.ammo).TextSize = 36
	label(ammo, "BatteryLabel", "100%", UDim2.fromOffset(132, 24), UDim2.fromOffset(80, 42), COLORS.battery).TextSize = 28
	local batteryBar = bar("BatteryBar", 72, 14, COLORS.battery, "")
	batteryBar.Parent = ammo
	batteryBar.Position = UDim2.fromOffset(10, 72)
	batteryBar.Size = UDim2.new(1, -20, 0, 14)

	label(screen, "ObjectiveLabel", "ЦЕЛЬ: —", UDim2.fromOffset(24, 20), UDim2.fromOffset(460, 22), COLORS.text)

	local quest = create("Frame", {
		Name = "QuestRow",
		Position = UDim2.fromOffset(24, 48),
		Size = UDim2.fromOffset(460, 24),
		BackgroundTransparency = 1,
	}, screen) :: Frame
	local layout = create("UIListLayout", {
		FillDirection = Enum.FillDirection.Horizontal,
		Padding = UDim.new(0, 6),
		SortOrder = Enum.SortOrder.LayoutOrder,
	}, quest) :: UIListLayout
	layout.Name = "UIListLayout"

	for index, spec in ipairs({ { "Slot_Map", "КАРТА" }, { "Slot_Documents", "ДОКУМЕНТЫ" }, { "Slot_C4", "C4" }, { "Slot_Notes", "ЗАПИСКИ 0/3" } }) do
		local slot = label(quest, spec[1], spec[2], UDim2.fromOffset(0, 0), UDim2.fromOffset(108, 24), COLORS.questIdle)
		slot.LayoutOrder = index
		slot.TextSize = 12
		slot.TextXAlignment = Enum.TextXAlignment.Center
		slot.BackgroundTransparency = 0.4
		slot.BackgroundColor3 = COLORS.panel
	end

	local timer = label(screen, "EscapeTimerLabel", "45.0", UDim2.new(0.5, -110, 0, 26), UDim2.fromOffset(220, 64), COLORS.danger)
	timer.TextSize = 58
	timer.Font = Enum.Font.Oswald
	timer.TextXAlignment = Enum.TextXAlignment.Center
	timer.Visible = false

	local vignette = create("Frame", {
		Name = "HealthVignette",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = COLORS.danger,
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		ZIndex = 4,
	}, screen) :: Frame
	vignette.Name = "HealthVignette"

	return screen
end

local function bindElements(host: Instance): ()
	E.host = host
	E.statusPanel = find(host, "StatusPanel")
	E.ammoPanel = find(host, "AmmoPanel")
	E.oxygenBar = find(host, "OxygenBar")
	E.questRow = find(host, "QuestRow")
	E.keyHints = find(host, "KeyHints")
	E.crosshair = find(host, "Crosshair")
	E.healthVignette = find(host, "HealthVignette")

	local healthBar = find(host, "HealthBar")
	if healthBar ~= nil then
		E.healthFill = find(healthBar, "Fill") :: Frame?
		E.healthCaption = find(healthBar, "Caption") :: TextLabel?
	end
	local staminaBar = find(host, "StaminaBar")
	if staminaBar ~= nil then
		E.staminaFill = find(staminaBar, "Fill") :: Frame?
		E.staminaCaption = find(staminaBar, "Caption") :: TextLabel?
	end
	if E.oxygenBar ~= nil then
		E.oxygenFill = find(E.oxygenBar, "Fill") :: Frame?
		E.oxygenCaption = find(E.oxygenBar, "Caption") :: TextLabel?
	end
	local batteryBar = find(host, "BatteryBar")
	if batteryBar ~= nil then
		E.batteryFill = find(batteryBar, "Fill") :: Frame?
	end

	E.ammoLabel = find(host, "AmmoLabel") :: TextLabel?
	E.batteryLabel = find(host, "BatteryLabel") :: TextLabel?
	E.objectiveLabel = find(host, "ObjectiveLabel") :: TextLabel?
	E.escapeTimer = find(host, "EscapeTimerLabel") :: TextLabel?

	for _, slotName in ipairs({ "Slot_Map", "Slot_Documents", "Slot_C4", "Slot_Notes" }) do
		local slot = find(host, slotName)
		if slot ~= nil and slot:IsA("TextLabel") then
			E.slots[slotName] = slot
		end
	end

	-- строка стойки/фонаря — единственный элемент, которого нет в StarterGui-макете
	local statusParent: Instance = if E.statusPanel ~= nil then E.statusPanel else host
	E.stanceLabel = label(statusParent, "StanceLabel", "СТОЯ", UDim2.new(0, 8, 1, -20), UDim2.new(1, -16, 0, 18), COLORS.text)
	E.stanceLabel.Name = "StanceLabel"

	-- жизни/убийства/смерти: вторая строка под целью
	E.livesLabel = label(host, "LivesLabel", "", UDim2.fromOffset(24, 76), UDim2.fromOffset(460, 18), COLORS.muted)
	E.livesLabel.TextSize = 13

	-- «Перезарядка…» и хитмаркер рисуем сами: их поведение чисто динамическое
	E.reloadLabel = label(host, "ReloadLabel", "Перезарядка…", UDim2.new(0.5, -110, 0.62, 0), UDim2.fromOffset(220, 24), COLORS.stamina)
	E.reloadLabel.Name = "ReloadLabel"
	E.reloadLabel.Font = Enum.Font.GothamBold
	E.reloadLabel.TextSize = 16
	E.reloadLabel.TextXAlignment = Enum.TextXAlignment.Center
	E.reloadLabel.Visible = false

	if find(host, "HitMarker") == nil then
		local marker = create("Frame", {
			Name = "HitMarker",
			AnchorPoint = Vector2.new(0.5, 0.5),
			Position = UDim2.fromScale(0.5, 0.5),
			Size = UDim2.fromOffset(14, 14),
			BackgroundColor3 = Color3.fromRGB(255, 255, 255),
			BackgroundTransparency = 1,
			BorderSizePixel = 0,
			ZIndex = 30,
		}, host) :: Frame
		create("UICorner", { CornerRadius = UDim.new(0, 7) }, marker)
		E.hitMarker = marker
	else
		E.hitMarker = find(host, "HitMarker") :: Frame?
	end
end

local function setFill(target: Frame?, ratio: number): ()
	if target == nil then
		return
	end
	local clamped = math.clamp(ratio, 0, 1)
	target.Size = UDim2.fromScale(clamped, 1)
end

local function slotText(name: string, owned: boolean, fallback: string): string
	if owned then
		return fallback .. " ✓"
	end
	return fallback .. " —"
end

local function render(stats: LocalPlayerState.Stats): ()
	local healthRatio = if stats.health > 0 then stats.health / 100 else 0
	setFill(E.healthFill, healthRatio)
	if E.healthCaption ~= nil then
		E.healthCaption.Text = "HP " .. tostring(math.max(0, math.floor(stats.health)))
	end

	setFill(E.staminaFill, stats.stamina / math.max(1, stats.staminaMax))
	if E.staminaCaption ~= nil then
		E.staminaCaption.Text = "СИЛА " .. tostring(math.floor(stats.stamina))
	end
	if E.staminaFill ~= nil then
		E.staminaFill.BackgroundColor3 = if stats.stamina < S.stamina * 0.25 then COLORS.danger else COLORS.stamina
	end

	local batteryRatio = math.clamp(stats.battery / math.max(1, stats.batteryMax), 0, 1)
	setFill(E.batteryFill, batteryRatio)
	if E.batteryLabel ~= nil then
		E.batteryLabel.Text = tostring(math.floor(batteryRatio * 100)) .. "%"
		E.batteryLabel.TextColor3 = if stats.flicker then COLORS.danger else COLORS.battery
	end

	if E.ammoLabel ~= nil then
		E.ammoLabel.Text = tostring(stats.ammo) .. " / " .. tostring(stats.reserve)
		E.ammoLabel.TextColor3 = if stats.ammo == 0 then COLORS.danger else COLORS.ammo
	end

	local oxygenRatio = math.clamp(stats.oxygen / math.max(1, stats.oxygenMax), 0, 1)
	setFill(E.oxygenFill, oxygenRatio)
	if E.oxygenCaption ~= nil then
		E.oxygenCaption.Text = "КИСЛОРОД " .. tostring(math.floor(oxygenRatio * 100)) .. "%"
	end
	if E.oxygenFill ~= nil then
		E.oxygenFill.BackgroundColor3 = if oxygenRatio < 0.25 then COLORS.danger else COLORS.oxygen
	end
	local airBar = E.oxygenBar
	if airBar ~= nil then
		airBar.Visible = stats.inMatch and (stats.underwater or stats.oxygen < stats.oxygenMax)
	end

	if E.stanceLabel ~= nil then
		local stanceName = if stats.stance == "Crawl" then "ПОЛЗЁШЬ" elseif stats.stance == "Crouch" then "ПРИСЕЛ" else "СТОЯ"
		local sprintTag = if stats.sprinting then " · БЕГ" else ""
		local lightTag = if stats.flashlight then " · ФОНАРЬ" else ""
		E.stanceLabel.Text = stanceName .. sprintTag .. lightTag
		E.stanceLabel.TextColor3 = if stats.sprinting then COLORS.stamina else COLORS.text
	end

	-- ------------------------------------------------------------ командные квесты
	local notesTarget = Q.notesRequired
	if E.objectiveLabel ~= nil then
		E.objectiveLabel.Text = "ЦЕЛЬ: " .. tostring(stats.objective or "—")
	end
	local mapSlot = E.slots["Slot_Map"]
	if mapSlot ~= nil then
		mapSlot.Text = slotText("map", stats.teamMap == true, "КАРТА")
		mapSlot.TextColor3 = if stats.teamMap then COLORS.done else COLORS.questIdle
	end
	local docsSlot = E.slots["Slot_Documents"]
	if docsSlot ~= nil then
		docsSlot.Text = slotText("docs", stats.teamDocs == true, "ДОКУМЕНТЫ")
		docsSlot.TextColor3 = if stats.teamDocs then COLORS.done else COLORS.questIdle
	end
	local c4Slot = E.slots["Slot_C4"]
	if c4Slot ~= nil then
		c4Slot.Text = slotText("c4", stats.teamC4 == true, "C4")
		c4Slot.TextColor3 = if stats.teamC4 then COLORS.done else COLORS.questIdle
	end
	local notesSlot = E.slots["Slot_Notes"]
	if notesSlot ~= nil then
		local notes = stats.teamNotes or 0
		notesSlot.Text = "ЗАПИСКИ " .. tostring(notes) .. "/" .. tostring(notesTarget)
		notesSlot.TextColor3 = if notes >= notesTarget then COLORS.done else COLORS.questIdle
	end

	local timer = E.escapeTimer
	if timer ~= nil then
		local c4Timer = stats.c4Timer or 0
		if stats.inMatch and c4Timer > 0.05 then
			timer.Visible = true
			timer.Text = string.format("%.1f", c4Timer)
			timer.TextColor3 = if c4Timer <= 10 then Color3.fromRGB(255, 90, 70) else Color3.fromRGB(230, 40, 30)
		else
			timer.Visible = false
		end
	end

	local lives = E.livesLabel
	if lives ~= nil then
		if stats.inMatch then
			lives.Visible = true
			lives.Text = "ЖИЗНИ " .. tostring(stats.lives or 0)
				.. "  ·  УБИЙСТВА " .. tostring(stats.kills or 0)
				.. "  ·  СМЕРТИ " .. tostring(stats.deaths or 0)
		else
			lives.Visible = false
		end
	end

	-- ------------------------------------------------------------ виньетки и видимость
	local vignette = E.healthVignette
	if vignette ~= nil and vignette:IsA("Frame") then
		local target = if not stats.inMatch then 1 elseif stats.bleeding then 0.7 elseif healthRatio < 0.35 then 0.88 else 1
		if math.abs(vignette.BackgroundTransparency - target) > 0.01 then
			TweenService:Create(vignette, TweenInfo.new(0.5), { BackgroundTransparency = target }):Play()
		end
	end

	local show = stats.inMatch
	local panels = { E.statusPanel, E.ammoPanel, E.objectiveLabel, E.questRow, E.keyHints, E.crosshair }
	for _, element in ipairs(panels) do
		if element ~= nil then
			(element :: GuiObject).Visible = show
		end
	end
	if not show and timer ~= nil then
		timer.Visible = false
	end
end

local function flash(target: TextLabel?, from: Color3, to: Color3): ()
	if target == nil then
		return
	end
	target.TextColor3 = from
	TweenService:Create(target, TweenInfo.new(0.45), { TextColor3 = to }):Play()
end

function PlayerHud.init(): ()
	if initialized then
		return
	end
	local player = Players.LocalPlayer
	local playerGui = player:WaitForChild("PlayerGui") :: PlayerGui

	local host = playerGui:FindFirstChild("HorrorHUD")
	if host == nil then
		-- HorrorHUD клонируется из StarterGui при спавне; ждём его, но не бесконечно
		host = playerGui:WaitForChild("HorrorHUD", 5)
	end
	if host == nil then
		host = buildFallback(playerGui)
	end

	bindElements(host)
	initialized = true

	LocalPlayerState.onChange(render)
	render(LocalPlayerState.get())

	local mode = if playerGui:FindFirstChild("HorrorHUD") == host then "StarterGui/HorrorHUD" else "запасной HUD"
	print("[PlayerHud] готов: " .. mode .. " — HP, стамина, кислород, патроны, фонарь, квесты, таймер C4")
end

function PlayerHud.flashAmmo(): ()
	flash(E.ammoLabel, COLORS.danger, COLORS.ammo)
end

function PlayerHud.showReloading(duration: number?): ()
	local labelElement = E.reloadLabel
	if labelElement == nil then
		return
	end
	reloadToken += 1
	local token = reloadToken
	labelElement.Visible = true
	local seconds = duration or S.reloadTime
	task.delay(seconds, function()
		if token == reloadToken and labelElement ~= nil then
			labelElement.Visible = false
		end
	end)
end

function PlayerHud.hideReloading(): ()
	reloadToken += 1
	local labelElement = E.reloadLabel
	if labelElement ~= nil then
		labelElement.Visible = false
	end
end

function PlayerHud.hitmarker(damage: number, killed: boolean): ()
	local marker = E.hitMarker
	if marker == nil then
		return
	end
	hitToken += 1
	local token = hitToken
	marker.BackgroundColor3 = if killed then COLORS.danger else Color3.fromRGB(255, 255, 255)
	marker.BackgroundTransparency = 0.15
	local size = if killed then 22 else 16
	marker.Size = UDim2.fromOffset(size, size)
	task.delay(0.22, function()
		if token == hitToken and marker ~= nil and marker.Parent ~= nil then
			marker.BackgroundTransparency = 1
		end
	end)
	-- хитмаркер не должен зависеть от «живости» HUD: даже при 0 HP игрок видит попадание
	local _damage = damage
end

return PlayerHud
