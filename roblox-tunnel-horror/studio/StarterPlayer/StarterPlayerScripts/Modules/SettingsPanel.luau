--!strict
--[[\
	SettingsPanel — панель тонкой настройки и выбора языка.

	Куда положить: StarterPlayer/StarterPlayerScripts/Modules/SettingsPanel  (ModuleScript)
	Зачем: кнопка-шестерёнка в правом верхнем углу открывает панель с
		slider-ами (громкости, FOV) и переключателями (подсказки, подписи,
		трёшка камеры, подсветка лобби), а также выбором языка. Все изменения
		сразу сохраняются в UserSettings (Settings / Localization) — навсегда.

	Сервер настроек не читает: настройки — чистые клиентские предпочтения.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Localization = require(Shared:WaitForChild("Localization"))
local Settings = require(Shared:WaitForChild("Settings"))

local Ui = require(script.Parent:WaitForChild("Ui"))

local SettingsPanel = {}

local COLORS = {
	panel = Color3.fromRGB(13, 15, 14),
	stroke = Color3.fromRGB(74, 84, 62),
	accent = Color3.fromRGB(150, 180, 96),
	accentDark = Color3.fromRGB(96, 118, 58),
	text = Color3.fromRGB(228, 232, 218),
	muted = Color3.fromRGB(118, 124, 112),
	danger = Color3.fromRGB(178, 78, 62),
}

local gearButton: TextButton? = nil
local panel: Frame? = nil
local open = false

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

local function corner(parent: Instance, radius: number): UICorner
	return create("UICorner", { CornerRadius = UDim.new(0, radius) }, parent) :: UICorner
end

local function stroke(parent: Instance, color: Color3, thickness: number, transparency: number): UIStroke
	return create("UIStroke", {
		Color = color,
		Thickness = thickness,
		Transparency = transparency,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	}, parent) :: UIStroke
end

local function label(parent: Instance, text: string, size: UDim2, position: UDim2, font: Enum.Font, textSize: number, color: Color3): TextLabel
	return create("TextLabel", {
		Text = text,
		Size = size,
		Position = position,
		BackgroundTransparency = 1,
		Font = font,
		TextSize = textSize,
		TextColor3 = color,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextYAlignment = Enum.TextYAlignment.Center,
		RichText = true,
	}, parent) :: TextLabel
end

local function button(parent: Instance, text: string, position: UDim2, size: UDim2, background: Color3): TextButton
	local created = create("TextButton", {
		Text = text,
		Position = position,
		Size = size,
		BackgroundColor3 = background,
		BackgroundTransparency = 0.1,
		AutoButtonColor = false,
		Font = Enum.Font.GothamBold,
		TextSize = 12,
		TextColor3 = COLORS.text,
		TextScaled = false,
		BorderSizePixel = 0,
	}, parent) :: TextButton
	corner(created, 6)
	stroke(created, COLORS.stroke, 1, 0.4)
	created.MouseEnter:Connect(function()
		created.BackgroundTransparency = 0.0
	end)
	created.MouseLeave:Connect(function()
		created.BackgroundTransparency = 0.1
	end)
	return created
end

-- ------------------------------------------------------------------ slider
local function slider(parent: Instance, textKey: string, key: any, min: number, max: number, step: number): (TextLabel, TextLabel, TextButton, TextButton)
	local row = create("Frame", {
		Name = "SettingRow",
		Size = UDim2.new(1, 0, 0, 30),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
	}, parent) :: Frame
	row:SetAttribute("TextKey", textKey)
	local nameLabel = label(row, Localization.t(textKey), UDim2.new(0, 130, 0, 30), UDim2.fromOffset(0, 0), Enum.Font.Gotham, 12, COLORS.text)
	local valueLabel = label(row, "", UDim2.new(1, -130, 0, 30), UDim2.fromOffset(4, 0), Enum.Font.GothamBold, 12, COLORS.accent)
	valueLabel.TextXAlignment = Enum.TextXAlignment.Right

	local dec = button(row, "−", UDim2.new(1, -56, 0, 0), UDim2.fromOffset(24, 2), Color3.fromRGB(40, 46, 40))
	dec.TextSize = 14
	local inc = button(row, "+", UDim2.new(1, -30, 0, 0), UDim2.fromOffset(24, 2), Color3.fromRGB(40, 46, 40))
	inc.TextSize = 14

	local current = Settings.get(key :: any)
	local function renderValue(): ()
		local value = Settings.get(key :: any)
		if typeof(value) == "number" then
			valueLabel.Text = string.format("%.2f", value)
		end
	end
	renderValue()

	local function change(delta: number): ()
		local value = Settings.get(key :: any)
		if typeof(value) ~= "number" then
			return
		end
		Settings.set(key :: any, value + delta)
		renderValue()
	end

	dec.Activated:Connect(function() change(-step) end)
	inc.Activated:Connect(function() change(step) end)

	return nameLabel, valueLabel, dec, inc
end

-- ------------------------------------------------------------------ toggle
local function toggle(parent: Instance, textKey: string, key: any, onChange: ((boolean) -> ())?): (TextLabel, TextButton)
	local row = create("Frame", {
		Name = "ToggleRow",
		Size = UDim2.new(1, 0, 0, 30),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
	}, parent) :: Frame
	row:SetAttribute("TextKey", textKey)
	local nameLabel = label(row, Localization.t(textKey), UDim2.new(0, 130, 0, 30), UDim2.fromOffset(0, 0), Enum.Font.Gotham, 12, COLORS.text)
	local stateButton = button(row, "", UDim2.new(1, -60, 0, 4), UDim2.fromOffset(52, 2), Color3.fromRGB(40, 46, 40))

	local function render(): ()
		local value = Settings.get(key :: any)
		local enabled = value == true
		stateButton.Text = if enabled then Localization.t("on") else Localization.t("off")
		stateButton.BackgroundColor3 = if enabled then COLORS.accentDark else Color3.fromRGB(40, 46, 40)
	end
	render()

	stateButton.Activated:Connect(function()
		local value = Settings.get(key :: any)
		local nextValue = value ~= true
		Settings.set(key :: any, nextValue)
		render()
		if onChange ~= nil then
			onChange(nextValue)
		end
	end)

	return nameLabel, stateButton
end

-- ------------------------------------------------------------------ панель
local function buildPanel(screen: ScreenGui): ()
	local frame = create("Frame", {
		Name = "SettingsPanel",
		AnchorPoint = Vector2.new(0, 0),
		Position = UDim2.new(0, 50, 0, 48),
		Size = UDim2.fromOffset(380, 320),
		BackgroundColor3 = COLORS.panel,
		BackgroundTransparency = 0.08,
		BorderSizePixel = 0,
		Visible = false,
		ZIndex = 60,
	}, screen) :: Frame
	corner(frame, 12)
	stroke(frame, COLORS.stroke, 1, 0.4)
	panel = frame

	label(frame, Localization.t("settings"), UDim2.new(1, -100, 0, 26), UDim2.fromOffset(14, 8), Enum.Font.GothamBold, 15, COLORS.text)

	local closeButton = button(frame, Localization.t("close"), UDim2.new(1, -86, 0, 8), UDim2.fromOffset(74, 8), Color3.fromRGB(60, 32, 28))
	closeButton.Activated:Connect(function() SettingsPanel.setOpen(false) end)

	local content = create("Frame", {
		Name = "Content",
		Position = UDim2.fromOffset(12, 38),
		Size = UDim2.new(1, -24, 0, 230),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
	}, frame) :: Frame
	create("UIListLayout", {
		Padding = UDim.new(0, 4),
		SortOrder = Enum.SortOrder.LayoutOrder,
	}, content)

	-- громкости и FOV
	local soundHeader = label(content, Localization.t("masterVolume"), UDim2.new(0, 0, 0, 22), UDim2.fromOffset(0, 0), Enum.Font.GothamBold, 11, COLORS.muted)
	soundHeader.Name = "SectionSound"
	slider(content, "masterVolume", "masterVolume", 0, 1, 0.05)
	slider(content, "ambienceVolume", "ambienceVolume", 0, 1, 0.05)
	slider(content, "sfxVolume", "sfxVolume", 0, 1, 0.05)
	slider(content, "jumpscareVolume", "jumpscareVolume", 0, 1, 0.05)

	local cameraHeader = label(content, Localization.t("cameraFov"), UDim2.new(0, 0, 0, 22), UDim2.fromOffset(0, 0), Enum.Font.GothamBold, 11, COLORS.muted)
	cameraHeader.Name = "SectionCamera"
	slider(content, "cameraFov", "cameraFovScale", 0.8, 1.3, 0.05)

	local uiHeader = label(content, Localization.t("ui"), UDim2.new(0, 0, 0, 22), UDim2.fromOffset(0, 0), Enum.Font.GothamBold, 11, COLORS.muted)
	uiHeader.Name = "SectionUI"
	toggle(content, "hints", "hintsEnabled")
	toggle(content, "subtitles", "subtitlesEnabled")
	toggle(content, "screenShake", "screenShakeEnabled")
	toggle(content, "lobbyHighlights", "lobbyHighlightsEnabled")

	-- язык
	local langHeader = label(frame, Localization.t("language"), UDim2.new(1, -100, 0, 240), UDim2.fromOffset(14, 264), Enum.Font.GothamBold, 12, COLORS.text)
	langHeader.Name = "SectionLanguage"
	local langRow = create("Frame", {
		Name = "LanguageRow",
		Position = UDim2.fromOffset(14, 284),
		Size = UDim2.fromOffset(352, 26),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
	}, frame) :: Frame
	create("UIListLayout", {
		Padding = UDim.new(0, 4),
		SortOrder = Enum.SortOrder.LayoutOrder,
	}, langRow)
	local languageButtons: { TextButton } = {}
	local languageIndex = 1
	for _, language in ipairs(Localization.languages()) do
		local btn = button(langRow, Localization.languageName(language), UDim2.new(0, 0, 0, 0), UDim2.new(0, 0, 0, 26), COLORS.accentDark)
		btn.TextSize = 11
		btn.Name = "Button_" .. tostring(languageIndex)
		table.insert(languageButtons, btn)
		btn.Activated:Connect(function()
			Localization.setLanguage(language)
			SettingsPanel.refreshLanguage()
		end)
		languageIndex += 1
	end

	SettingsPanel.refreshLanguage()
end

-- ------------------------------------------------------------------ шестерёнка
local function buildGear(screen: ScreenGui): ()
	gearButton = button(screen, "⚙", UDim2.new(0, 18, 0, 8), UDim2.fromOffset(26, 26), Color3.fromRGB(40, 46, 40))
	gearButton.TextSize = 16
	gearButton.Font = Enum.Font.GothamBold
	gearButton.Activated:Connect(function()
		SettingsPanel.setOpen(not open)
	end)
end

function SettingsPanel.setOpen(value: boolean): ()
	if panel == nil then
		return
	end
	if open == value then
		return
	end
	open = value
	panel.Visible = value
	if gearButton ~= nil then
		gearButton.BackgroundColor3 = if value then COLORS.accentDark else Color3.fromRGB(40, 46, 40)
	end
end

function SettingsPanel.isOpen(): boolean
	return open
end

-- Перерисовка текста панели при смене языка.
function SettingsPanel.refreshLanguage(): ()
	if panel == nil then
		return
	end
	for _, child in ipairs(panel:GetChildren()) do
		if child:IsA("Frame") and child.Name == "Content" then
			for _, row in ipairs(child:GetChildren()) do
				if row:IsA("Frame") and (row.Name == "SettingRow" or row.Name == "ToggleRow") then
					local nameLabel = row:FindFirstChildOfClass("TextLabel")
					local textKey = row:GetAttribute("TextKey")
					if nameLabel ~= nil and typeof(textKey) == "string" then
						nameLabel.Text = Localization.t(textKey)
					end
				end
			end
		end
	end
	-- заголовки секций
	local sectionSound = panel:FindFirstChild("SectionSound")
	if sectionSound ~= nil and sectionSound:IsA("TextLabel") then
		sectionSound.Text = Localization.t("masterVolume")
	end
	local sectionCamera = panel:FindFirstChild("SectionCamera")
	if sectionCamera ~= nil and sectionCamera:IsA("TextLabel") then
		sectionCamera.Text = Localization.t("cameraFov")
	end
	local sectionUi = panel:FindFirstChild("SectionUI")
	if sectionUi ~= nil and sectionUi:IsA("TextLabel") then
		sectionUi.Text = Localization.t("ui")
	end
	-- языковые кнопки
	local langRow = panel:FindFirstChild("LanguageRow")
	if langRow ~= nil then
		local index = 1
		for _, language in ipairs(Localization.languages()) do
			local btn = langRow:FindFirstChild("Button_" .. tostring(index))
			if btn ~= nil and btn:IsA("TextButton") then
				btn.Text = Localization.languageName(language)
				if Localization.getLanguage() == language then
					btn.BackgroundColor3 = COLORS.accent
				else
					btn.BackgroundColor3 = COLORS.accentDark
				end
			end
			index += 1
		end
	end
end

-- ------------------------------------------------------------------ выбор языка при заходе
local entryOverlay: Frame? = nil
local entryShown = false

local function buildEntryOverlay(screen: ScreenGui): ()
	local frame = create("Frame", {
		Name = "LanguageEntryOverlay",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = Color3.new(0, 0, 0),
		BackgroundTransparency = 0.6,
		BorderSizePixel = 0,
		ZIndex = 80,
		Visible = false,
	}, screen) :: Frame
	corner(frame, 0)

	local box = create("Frame", {
		Name = "LanguageEntryBox",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.new(0.5, 0, 0.5, 0),
		Size = UDim2.fromOffset(360, 170),
		BackgroundColor3 = COLORS.panel,
		BackgroundTransparency = 0.1,
		BorderSizePixel = 0,
	}, frame) :: Frame
	corner(box, 14)
	stroke(box, COLORS.stroke, 1, 0.4)

	label(box, Localization.t("language"), UDim2.new(1, -120, 0, 28), UDim2.fromOffset(20, 18), Enum.Font.GothamBold, 16, COLORS.text)

	local row = create("Frame", {
		Name = "LanguageEntryRow",
		Position = UDim2.fromOffset(20, 52),
		Size = UDim2.fromOffset(320, 30),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
	}, box) :: Frame
	create("UIListLayout", {
		Padding = UDim.new(0, 6),
		SortOrder = Enum.SortOrder.LayoutOrder,
	}, row)

	local languageIndex = 1
	for _, language in ipairs(Localization.languages()) do
		local btn = button(row, Localization.languageName(language), UDim2.new(0, 0, 0, 0), UDim2.new(0, 0, 0, 28), COLORS.accentDark)
		btn.Name = "EntryButton_" .. tostring(languageIndex)
		btn.TextSize = 12
		if Localization.getLanguage() == language then
			btn.BackgroundColor3 = COLORS.accent
		end
		btn.Activated:Connect(function()
			Localization.setLanguage(language)
			SettingsPanel.refreshLanguage()
			SettingsPanel.refreshEntryOverlay()
		end)
		languageIndex += 1
	end

	local startButton = button(box, Localization.t("apply"), UDim2.new(0.5, 0, 1, -24), UDim2.new(0.5, -20, 0, 34), COLORS.accent)
	startButton.Activated:Connect(function()
		SettingsPanel.hideEntryOverlay()
	end)

	entryOverlay = frame
end

function SettingsPanel.showEntryOverlay(): ()
	local screen = Ui.getScreenGui()
	if screen == nil or entryOverlay ~= nil then
		return
	end
	buildEntryOverlay(screen)
	entryOverlay.Visible = true
	entryShown = true
end

function SettingsPanel.hideEntryOverlay(): ()
	if entryOverlay ~= nil then
		entryOverlay.Visible = false
	end
end

function SettingsPanel.refreshEntryOverlay(): ()
	if entryOverlay == nil then
		return
	end
	local row = entryOverlay:FindFirstChild("LanguageEntryRow")
	if row == nil then
		return
	end
	local index = 1
	for _, language in ipairs(Localization.languages()) do
		local btn = row:FindFirstChild("EntryButton_" .. tostring(index))
		if btn ~= nil and btn:IsA("TextButton") then
			if Localization.getLanguage() == language then
				btn.BackgroundColor3 = COLORS.accent
			else
				btn.BackgroundColor3 = COLORS.accentDark
			end
		end
		index += 1
	end
end

function SettingsPanel.init(): ()
	local screen = Ui.getScreenGui()
	if screen == nil then
		return
	end
	buildGear(screen)
	buildPanel(screen)
end

return SettingsPanel
