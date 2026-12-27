--!strict
--[[
	PlayerHud — боевой HUD этапа 2: HP, выносливость, стойка, патроны (7 точек + запас),
	батарея фонаря, «Перезарядка…», хитмаркер и красная рамка кровотечения (этап 3).

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/PlayerHud  (ModuleScript)

	Строится кодом в PlayerGui.PlayerHud — руками в StarterGui ничего собирать не нужно,
	поэтому HUD не ломается при перезапуске Studio и одинаков у всех игроков.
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

local COLORS = {
	panel = Color3.fromRGB(12, 14, 13),
	stroke = Color3.fromRGB(74, 84, 62),
	text = Color3.fromRGB(228, 232, 218),
	muted = Color3.fromRGB(120, 126, 114),
	health = Color3.fromRGB(178, 66, 52),
	stamina = Color3.fromRGB(190, 176, 92),
	battery = Color3.fromRGB(150, 186, 96),
	oxygen = Color3.fromRGB(118, 174, 198),
	ammo = Color3.fromRGB(228, 214, 160),
	dotOn = Color3.fromRGB(232, 214, 148),
	dotOff = Color3.fromRGB(58, 56, 48),
	danger = Color3.fromRGB(206, 74, 60),
}

local gui: ScreenGui? = nil
local healthFill: Frame? = nil
local healthText: TextLabel? = nil
local staminaFill: Frame? = nil
local staminaText: TextLabel? = nil
local oxygenRow: Frame? = nil
local oxygenFill: Frame? = nil
local oxygenText: TextLabel? = nil
local batteryFill: Frame? = nil
local batteryText: TextLabel? = nil
local ammoText: TextLabel? = nil
local reserveText: TextLabel? = nil
local dots: { Frame } = {}
local stanceText: TextLabel? = nil
local reloadText: TextLabel? = nil
local hitMarker: Frame? = nil
local bleedFrame: Frame? = nil
local vitalsPanel: Frame? = nil
local ammoPanel: Frame? = nil
local reloadToken: number = 0
local hitToken: number = 0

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

local function corner(parent: Instance, radius: number): ()
	create("UICorner", { CornerRadius = UDim.new(0, radius) }, parent)
end

local function makeBar(parent: Instance, position: UDim2, size: UDim2, color: Color3): (Frame, TextLabel)
	local back = create("Frame", {
		Position = position,
		Size = size,
		BackgroundColor3 = Color3.fromRGB(26, 30, 27),
		BackgroundTransparency = 0.25,
		BorderSizePixel = 0,
	}, parent) :: Frame
	corner(back, 4)

	local fill = create("Frame", {
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = color,
		BackgroundTransparency = 0.1,
		BorderSizePixel = 0,
	}, back) :: Frame
	corner(fill, 4)

	local text = create("TextLabel", {
		Text = "",
		Size = UDim2.fromScale(1, 1),
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamBold,
		TextSize = 12,
		TextColor3 = COLORS.text,
		TextXAlignment = Enum.TextXAlignment.Center,
		ZIndex = 3,
	}, back) :: TextLabel
	text.Parent = back
	return fill, text
end

local function build(localPlayer: Player): ()
	local playerGui = localPlayer:WaitForChild("PlayerGui") :: PlayerGui
	local screen = create("ScreenGui", {
		Name = "PlayerHud",
		ResetOnSpawn = false,
		IgnoreGuiInset = false,
		DisplayOrder = 15,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
	}, playerGui) :: ScreenGui
	gui = screen

	-- ------------------------------------------------------------ левый нижний блок
	local left = create("Frame", {
		Name = "Vitals",
		AnchorPoint = Vector2.new(0, 1),
		Position = UDim2.new(0, 18, 1, -52),
		Size = UDim2.fromOffset(232, 96),
		BackgroundColor3 = COLORS.panel,
		BackgroundTransparency = 0.35,
		BorderSizePixel = 0,
	}, screen) :: Frame
	vitalsPanel = left
	corner(left, 10)
	create("UIStroke", { Color = COLORS.stroke, Transparency = 0.55, Thickness = 1 }, left)

	local healthLabel = create("TextLabel", {
		Text = "HP",
		Position = UDim2.fromOffset(10, 8),
		Size = UDim2.fromOffset(24, 14),
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamBold,
		TextSize = 12,
		TextColor3 = COLORS.muted,
		TextXAlignment = Enum.TextXAlignment.Left,
	}, left) :: TextLabel
	healthLabel.Text = "HP"

	healthFill, healthText = makeBar(left, UDim2.fromOffset(40, 8), UDim2.new(1, -52, 0, 14), COLORS.health)

	local staminaLabel = create("TextLabel", {
		Text = "СИЛ",
		Position = UDim2.fromOffset(10, 30),
		Size = UDim2.fromOffset(30, 14),
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamBold,
		TextSize = 12,
		TextColor3 = COLORS.muted,
		TextXAlignment = Enum.TextXAlignment.Left,
	}, left) :: TextLabel
	staminaLabel.Text = "СИЛ"

	staminaFill, staminaText = makeBar(left, UDim2.fromOffset(40, 30), UDim2.new(1, -52, 0, 14), COLORS.stamina)

	-- кислород (этап 3): строка появляется только под водой или пока баллон не полон
	oxygenRow = create("Frame", {
		Name = "OxygenRow",
		Position = UDim2.fromOffset(0, 50),
		Size = UDim2.new(1, 0, 0, 16),
		BackgroundTransparency = 1,
		Visible = false,
	}, left) :: Frame

	local oxygenLabel = create("TextLabel", {
		Text = "ВОЗ",
		Position = UDim2.fromOffset(10, 1),
		Size = UDim2.fromOffset(30, 14),
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamBold,
		TextSize = 12,
		TextColor3 = COLORS.muted,
		TextXAlignment = Enum.TextXAlignment.Left,
	}, oxygenRow) :: TextLabel
	oxygenLabel.Text = "ВОЗ"

	oxygenFill, oxygenText = makeBar(oxygenRow, UDim2.fromOffset(40, 1), UDim2.new(1, -52, 0, 14), COLORS.oxygen)

	stanceText = create("TextLabel", {
		Text = "СТОЯ",
		Position = UDim2.fromOffset(10, 72),
		Size = UDim2.new(1, -20, 0, 18),
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamBold,
		TextSize = 13,
		TextColor3 = COLORS.text,
		TextXAlignment = Enum.TextXAlignment.Left,
	}, left) :: TextLabel

	-- ------------------------------------------------------------ правый нижний блок
	local right = create("Frame", {
		Name = "AmmoBox",
		AnchorPoint = Vector2.new(1, 1),
		Position = UDim2.new(1, -18, 1, -52),
		Size = UDim2.fromOffset(230, 74),
		BackgroundColor3 = COLORS.panel,
		BackgroundTransparency = 0.35,
		BorderSizePixel = 0,
	}, screen) :: Frame
	ammoPanel = right
	corner(right, 10)
	create("UIStroke", { Color = COLORS.stroke, Transparency = 0.55, Thickness = 1 }, right)

	ammoText = create("TextLabel", {
		Text = "7",
		Position = UDim2.fromOffset(12, 6),
		Size = UDim2.fromOffset(90, 30),
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamBlack,
		TextSize = 26,
		TextColor3 = COLORS.ammo,
		TextXAlignment = Enum.TextXAlignment.Left,
	}, right) :: TextLabel

	reserveText = create("TextLabel", {
		Text = "запас 0",
		Position = UDim2.fromOffset(96, 14),
		Size = UDim2.fromOffset(120, 20),
		BackgroundTransparency = 1,
		Font = Enum.Font.Gotham,
		TextSize = 13,
		TextColor3 = COLORS.muted,
		TextXAlignment = Enum.TextXAlignment.Left,
	}, right) :: TextLabel

	for index = 1, S.magazine do
		local dot = create("Frame", {
			Name = "Round" .. index,
			Position = UDim2.fromOffset(12 + (index - 1) * 15, 42),
			Size = UDim2.fromOffset(10, 14),
			BackgroundColor3 = COLORS.dotOn,
			BorderSizePixel = 0,
		}, right) :: Frame
		corner(dot, 2)
		table.insert(dots, dot)
	end

	local batteryLabel = create("TextLabel", {
		Text = "ФОН",
		Position = UDim2.fromOffset(12, 54),
		Size = UDim2.fromOffset(30, 14),
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamBold,
		TextSize = 11,
		TextColor3 = COLORS.muted,
		TextXAlignment = Enum.TextXAlignment.Left,
	}, right) :: TextLabel
	batteryLabel.Text = "ФОН"

	batteryFill, batteryText = makeBar(right, UDim2.fromOffset(44, 55), UDim2.new(1, -56, 0, 12), COLORS.battery)

	-- ------------------------------------------------------------ центр: перезарядка и хитмаркер
	reloadText = create("TextLabel", {
		Text = "Перезарядка…",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.62),
		Size = UDim2.fromOffset(220, 24),
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamBold,
		TextSize = 16,
		TextColor3 = COLORS.stamina,
		Visible = false,
	}, screen) :: TextLabel

	hitMarker = create("Frame", {
		Name = "HitMarker",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.fromOffset(14, 14),
		BackgroundColor3 = Color3.fromRGB(255, 255, 255),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
	}, screen) :: Frame
	corner(hitMarker, 7)

	-- ------------------------------------------------------------ красная рамка кровотечения
	bleedFrame = create("Frame", {
		Name = "BleedVignette",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = COLORS.danger,
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		ZIndex = 5,
	}, screen) :: Frame
	local bleedGradient = create("UIGradient", {
		Transparency = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 1),
			NumberSequenceKeypoint.new(0.5, 0.55),
			NumberSequenceKeypoint.new(1, 1),
		}),
	}, bleedFrame)
	bleedGradient.Name = "BleedGradient"
end

local function setFill(target: Frame?, ratio: number): ()
	if target == nil then
		return
	end
	local clamped = math.clamp(ratio, 0, 1)
	target.Size = UDim2.fromScale(clamped, 1)
end

local function render(stats: LocalPlayerState.Stats): ()
	if gui == nil then
		return
	end

	local healthRatio = if stats.health > 0 then stats.health / 100 else 0
	setFill(healthFill, healthRatio)
	if healthText ~= nil then
		healthText.Text = tostring(math.max(0, math.floor(stats.health)))
	end

	setFill(staminaFill, stats.stamina / math.max(1, stats.staminaMax))
	if staminaText ~= nil then
		staminaText.Text = tostring(math.floor(stats.stamina))
	end
	if staminaFill ~= nil then
		staminaFill.BackgroundColor3 = if stats.stamina < S.stamina * 0.25 then COLORS.danger else COLORS.stamina
	end

	local batteryRatio = math.clamp(stats.battery / math.max(1, stats.batteryMax), 0, 1)
	setFill(batteryFill, batteryRatio)
	if batteryText ~= nil then
		batteryText.Text = tostring(math.floor(batteryRatio * 100)) .. "%"
	end
	if batteryFill ~= nil then
		batteryFill.BackgroundColor3 = if stats.flicker then COLORS.danger else COLORS.battery
	end

	if ammoText ~= nil then
		ammoText.Text = tostring(stats.ammo)
		ammoText.TextColor3 = if stats.ammo == 0 then COLORS.danger else COLORS.ammo
	end
	if reserveText ~= nil then
		reserveText.Text = "запас " .. tostring(stats.reserve)
	end
	for index, dot in ipairs(dots) do
		dot.BackgroundColor3 = if index <= stats.ammo then COLORS.dotOn else COLORS.dotOff
	end

	local oxygenRatio = math.clamp(stats.oxygen / math.max(1, stats.oxygenMax), 0, 1)
	setFill(oxygenFill, oxygenRatio)
	if oxygenText ~= nil then
		oxygenText.Text = tostring(math.floor(oxygenRatio * 100)) .. "%"
	end
	if oxygenFill ~= nil then
		oxygenFill.BackgroundColor3 = if oxygenRatio < 0.25 then COLORS.danger else COLORS.oxygen
	end
	local airRow = oxygenRow
	if airRow ~= nil then
		airRow.Visible = stats.inMatch and (stats.underwater or stats.oxygen < stats.oxygenMax)
	end

	if stanceText ~= nil then
		local stanceName = if stats.stance == "Crawl" then "ПОЛЗЁШЬ" elseif stats.stance == "Crouch" then "ПРИСЕЛ" else "СТОЯ"
		local sprintTag = if stats.sprinting then " · БЕГ" else ""
		local lightTag = if stats.flashlight then " · ФОНАРЬ" else ""
		stanceText.Text = stanceName .. sprintTag .. lightTag
		stanceText.TextColor3 = if stats.sprinting then COLORS.stamina else COLORS.text
	end

	local bleed = bleedFrame
	if bleed ~= nil then
		local target = if stats.bleeding then 0.72 else 1
		if math.abs(bleed.BackgroundTransparency - target) > 0.01 then
			TweenService:Create(bleed, TweenInfo.new(0.6), { BackgroundTransparency = target }):Play()
		end
	end

	-- в лобби боевой HUD скрыт (там панель лобби), в матче — показан
	local show = stats.inMatch
	local vitals = vitalsPanel
	local ammoBox = ammoPanel
	if vitals ~= nil then
		vitals.Visible = show
	end
	if ammoBox ~= nil then
		ammoBox.Visible = show
	end
	local bleed = bleedFrame
	if bleed ~= nil and not show then
		bleed.BackgroundTransparency = 1
	end
end

function PlayerHud.init(): ()
	local player = Players.LocalPlayer
	build(player)
	LocalPlayerState.onChange(render)
	render(LocalPlayerState.get())
	print("[PlayerHud] готов: HP, стамина, стойка, патроны, батарея")
end

function PlayerHud.flashAmmo(): ()
	local target = ammoText
	if target == nil then
		return
	end
	target.TextColor3 = COLORS.danger
	task.delay(0.25, function()
		if target.Parent ~= nil then
			target.TextColor3 = COLORS.ammo
		end
	end)
end

function PlayerHud.showReloading(duration: number?): ()
	local target = reloadText
	if target == nil then
		return
	end
	reloadToken += 1
	local token = reloadToken
	target.Visible = true
	local waitTime = tonumber(duration) or S.reloadTime
	task.delay(waitTime + 0.05, function()
		if reloadToken == token and target.Parent ~= nil then
			target.Visible = false
		end
	end)
end

function PlayerHud.hideReloading(): ()
	reloadToken += 1
	local target = reloadText
	if target ~= nil then
		target.Visible = false
	end
end

function PlayerHud.hitmarker(damage: number, killed: boolean): ()
	local target = hitMarker
	if target == nil then
		return
	end
	hitToken += 1
	local token = hitToken
	target.BackgroundColor3 = if killed then COLORS.danger else Color3.fromRGB(255, 255, 255)
	target.BackgroundTransparency = 0.15
	target.Size = if killed then UDim2.fromOffset(22, 22) else UDim2.fromOffset(16, 16)
	task.delay(0.12, function()
		if hitToken ~= token or target.Parent == nil then
			return
		end
		target.BackgroundTransparency = 1
	end)
end

return PlayerHud
