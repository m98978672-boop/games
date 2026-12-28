--!strict
-- Client-only settings, localization and lobby presentation.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local ClientUI = {}

local DARK = Color3.fromRGB(18, 19, 15)
local LINE = Color3.fromRGB(126, 118, 86)
local PAPER = Color3.fromRGB(228, 226, 216)
local KHAKI = Color3.fromRGB(196, 176, 120)
local OLIVE = Color3.fromRGB(64, 110, 54)

-- SETTING_ORDER uses the settings payload's PascalCase keys, while the
-- translation dictionary intentionally uses lower-camel display keys.
local SETTING_LABEL_KEYS: { [string]: string } = {
	MasterVolume = "masterVolume",
	AmbienceVolume = "ambienceVolume",
	SFXVolume = "sfxVolume",
	EnemyVolume = "enemyVolume",
	UIScale = "uiScale",
	FieldOfView = "fieldOfView",
	MouseSensitivity = "mouseSensitivity",
	InvertY = "invertY",
	FogEnabled = "fogEnabled",
	FogStart = "fogStart",
	FogEnd = "fogEnd",
	AmbientBrightness = "ambientBrightness",
	ColorSaturation = "colorSaturation",
	ColorContrast = "colorContrast",
	CameraShake = "cameraShake",
	Subtitles = "subtitles",
	Crosshair = "crosshair",
	KeyHints = "keyHints",
	Shadows = "shadows",
	Quality = "quality",
}

local function settingLabelKey(key: string): string
	return SETTING_LABEL_KEYS[key] or key
end

local function make(className: string, props: any, parent: Instance?): Instance
	local instance = Instance.new(className)
	for key, value in pairs(props or {}) do
		instance[key] = value
	end
	if parent then
		instance.Parent = parent
	end
	return instance
end

local function stroke(parent: Instance, color: Color3, thickness: number)
	return make("UIStroke", {
		Color = color,
		Thickness = thickness,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	}, parent)
end

local function corner(parent: Instance, radius: number)
	return make("UICorner", { CornerRadius = UDim.new(0, radius) }, parent)
end

local function label(parent: Instance, name: string, value: string, position: UDim2, size: UDim2, textSize: number, color: Color3?): TextLabel
	return make("TextLabel", {
		Name = name,
		Position = position,
		Size = size,
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		Text = value,
		TextColor3 = color or PAPER,
		TextSize = textSize,
		Font = Enum.Font.RobotoMono,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextYAlignment = Enum.TextYAlignment.Center,
	}, parent) :: TextLabel
end

local function connectButton(button: GuiButton, callback: () -> ())
	-- Activated supports mouse, touch and gamepad activation.  Keep a mouse-only
	-- fallback for lightweight Studio/mock environments without GuiButton events.
	local activated = button.Activated
	if activated then
		activated:Connect(callback)
	else
		button.MouseButton1Click:Connect(callback)
	end
end

local function button(parent: Instance, name: string, value: string, position: UDim2, size: UDim2, color: Color3?, textSize: number?): TextButton
	local result = make("TextButton", {
		Name = name,
		Position = position,
		Size = size,
		BackgroundColor3 = color or DARK,
		BackgroundTransparency = 0.12,
		BorderSizePixel = 0,
		AutoButtonColor = true,
		Active = true,
		Text = value,
		TextColor3 = PAPER,
		TextSize = textSize or 16,
		Font = Enum.Font.RobotoMono,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Center,
		TextYAlignment = Enum.TextYAlignment.Center,
	}, parent) :: TextButton
	stroke(result, LINE, 1)
	corner(result, 3)
	return result
end

function ClientUI.Create(context: any): any
	local Shared = context.Shared
	local player = Players.LocalPlayer
	local playerGui = player:WaitForChild("PlayerGui")
	local remotes = ReplicatedStorage:WaitForChild("Remotes")
	local settingsSave = remotes:WaitForChild("TunnelRatsSettingsSave") :: RemoteEvent
	local roleRequest = remotes:WaitForChild("TunnelRatsRoleRequest") :: RemoteEvent
	local readyRequest = remotes:WaitForChild("TunnelRatsReadyRequest") :: RemoteEvent
	local modeRequest = remotes:WaitForChild("TunnelRatsModeRequest") :: RemoteEvent
	local returnRequest = remotes:WaitForChild("TunnelRatsReturnRequest") :: RemoteEvent
	local badgeRequest = remotes:WaitForChild("TunnelRatsBadgeRequest") :: RemoteEvent

	local settings: any = Shared.SanitizeSettings(nil, Shared.DEFAULTS)
	local language = "en"
	local languageChosen = false
	local settingsOpen = false
	local keyCache: { [Instance]: string } = {}
	local baseTextSizes: { [Instance]: number } = {}
	local settingControls: { [string]: any } = {}
	local languageButtons: { [string]: TextButton } = {}
	local roleButtons: { [string]: TextButton } = {}
	local messageSerial = 0
	local api: any = {}
	local refreshControls: () -> () = function() end
	local chooseLanguage: (string) -> () = function() end
	local promptActionKeys: { [Instance]: string } = {}
	local promptObjectKeys: { [Instance]: string } = {}
	local lastLobbyEntries: any = nil
	local lastEndingArgs: any = nil

	local screen = make("ScreenGui", {
		Name = "TunnelRatsSettingsUI",
		ResetOnSpawn = false,
		IgnoreGuiInset = true,
		DisplayOrder = 500,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
	}, playerGui) :: ScreenGui

	local function setKey(instance: Instance, key: string, suffix: string?)
		keyCache[instance] = key
		instance:SetAttribute("TunnelRatsKey", key)
		instance:SetAttribute("TunnelRatsSuffix", suffix)
	end

	local function translated(key: string): string
		return Shared.Translate(key, language)
	end

	local function localizeInstance(instance: Instance)
		if instance:GetAttribute("TunnelRatsDynamic") == true then
			return
		end
		if instance:IsA("TextLabel") or instance:IsA("TextButton") then
			local textObject = instance :: TextLabel
			local key = keyCache[instance] or instance:GetAttribute("TunnelRatsKey") or Shared.KeyForText(textObject.Text)
			if key then
				keyCache[instance] = key
				local suffix = instance:GetAttribute("TunnelRatsSuffix") or ""
				textObject.Text = Shared.Translate(key, language) .. suffix
			end
		elseif instance:IsA("ProximityPrompt") then
			local prompt = instance :: ProximityPrompt
			local actionKey = promptActionKeys[instance] or Shared.KeyForPrompt(prompt.ActionText)
			local objectKey = promptObjectKeys[instance] or Shared.KeyForPrompt(prompt.ObjectText)
			if actionKey then
				promptActionKeys[instance] = actionKey
				prompt.ActionText = Shared.TranslatePrompt(actionKey, language)
			end
			if objectKey then
				promptObjectKeys[instance] = objectKey
				prompt.ObjectText = Shared.TranslatePrompt(objectKey, language)
			end
		end
	end

	local function localizeRoot(root: Instance)
		localizeInstance(root)
		for _, child in ipairs(root:GetChildren()) do
			localizeRoot(child)
		end
	end

	local function applyTextScale()
		local function visit(instance: Instance)
			if instance:IsA("TextLabel") or instance:IsA("TextButton") or instance:IsA("TextBox") then
				local textObject = instance :: TextLabel
				if baseTextSizes[instance] == nil then
					baseTextSizes[instance] = textObject.TextSize
				end
				textObject.TextSize = math.clamp(baseTextSizes[instance] * settings.UIScale, 8, 72)
			end
			for _, child in ipairs(instance:GetChildren()) do
				visit(child)
			end
		end
		visit(screen)
		for _, name in ipairs({ "HorrorHUD", "LobbyUI", "EndingScreenUI" }) do
			local gui = playerGui:FindFirstChild(name)
			if gui then
				visit(gui)
			end
		end
	end

	local function localizeAll()
		localizeRoot(screen)
		for _, child in ipairs(playerGui:GetChildren()) do
			localizeRoot(child)
		end
		applyTextScale()
	end

	local launcher = button(screen, "SettingsButton", translated("settings") .. " [P]", UDim2.new(1, -16, 0, 16), UDim2.new(0, 150, 0, 38), DARK, 15)
	launcher.AnchorPoint = Vector2.new(1, 0)
	setKey(launcher, "settings", " [P]")
	local launcherHelp = label(screen, "SettingsButtonHelp", translated("settingsHelp"), UDim2.new(1, -166, 0, 56), UDim2.new(0, 150, 0, 30), 11, KHAKI)
	launcherHelp.AnchorPoint = Vector2.new(1, 0)
	setKey(launcherHelp, "settingsHelp")

	local layer = make("Frame", {
		Name = "SettingsLayer",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = Color3.fromRGB(0, 0, 0),
		BackgroundTransparency = 0.68,
		BorderSizePixel = 0,
		Visible = false,
		ZIndex = 100,
	}, screen) :: Frame
	corner(layer, 0)

	local panel = make("Frame", {
		Name = "SettingsPanel",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.new(0.82, 0, 0.9, 0),
		BackgroundColor3 = DARK,
		BackgroundTransparency = 0.04,
		BorderSizePixel = 0,
	}, layer) :: Frame
	stroke(panel, LINE, 2)
	corner(panel, 5)

	local title = label(panel, "Title", translated("settingsTitle"), UDim2.new(0, 20, 0, 12), UDim2.new(1, -150, 0, 34), 22, KHAKI)
	setKey(title, "settingsTitle")
	local closeButton = button(panel, "CloseButton", translated("close"), UDim2.new(1, -126, 0, 12), UDim2.new(0, 106, 0, 34), DARK, 15)
	setKey(closeButton, "close")

	local languageCaption = label(panel, "LanguageCaption", translated("language"), UDim2.new(0, 20, 0, 54), UDim2.new(1, -40, 0, 22), 15, KHAKI)
	setKey(languageCaption, "language")
	local languageRow = make("Frame", {
		Name = "LanguageRow",
		Position = UDim2.new(0, 20, 0, 80),
		Size = UDim2.new(1, -40, 0, 38),
		BackgroundTransparency = 1,
	}, panel) :: Frame
	make("UIListLayout", {
		FillDirection = Enum.FillDirection.Horizontal,
		Padding = UDim.new(0, 5),
		SortOrder = Enum.SortOrder.LayoutOrder,
	}, languageRow)
	for index, languageInfo in ipairs(Shared.LANGUAGES) do
		local languageButton = button(languageRow, "Language_" .. languageInfo.Code, languageInfo.Native, UDim2.new(0, 0, 0, 0), UDim2.new(0.16, -6, 1, 0), DARK, 14)
		languageButton.LayoutOrder = index
		languageButtons[languageInfo.Code] = languageButton
		local languageCode = languageInfo.Code
		connectButton(languageButton, function()
			chooseLanguage(languageCode)
		end)
	end

	local scroll = make("ScrollingFrame", {
		Name = "SettingsScroll",
		Position = UDim2.new(0, 20, 0, 130),
		Size = UDim2.new(1, -40, 1, -228),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		AutomaticCanvasSize = Enum.AutomaticSize.Y,
		CanvasSize = UDim2.new(0, 0, 0, 0),
		ScrollBarThickness = 5,
		ScrollingEnabled = true,
	}, panel) :: ScrollingFrame
	-- The scroll viewport ends above the footer help, not underneath it.
	make("UIListLayout", {
		FillDirection = Enum.FillDirection.Vertical,
		Padding = UDim.new(0, 6),
		SortOrder = Enum.SortOrder.LayoutOrder,
	}, scroll)

	local function formatNumber(value: number): string
		if value == math.floor(value) then
			return tostring(value)
		end
		local formatted = string.format("%.2f", value)
		formatted = formatted:gsub("0+$", "")
		formatted = formatted:gsub("%.$", "")
		return formatted
	end

	local function commit()
		if context.OnSettingsChanged then
			context.OnSettingsChanged(settings)
		end
		settingsSave:FireServer(settings)
		refreshControls()
	end

	local function changeNumber(key: string, delta: number)
		local limits = Shared.LIMITS[key]
		local current = tonumber(settings[key]) or Shared.DEFAULTS[key]
		settings[key] = math.clamp(current + delta, limits[1], limits[2])
		commit()
	end

	local function makeNumberRow(key: string, index: number)
		local row = make("Frame", {
			Name = "Setting_" .. key,
			Size = UDim2.new(1, 0, 0, 70),
			LayoutOrder = index,
			BackgroundColor3 = Color3.fromRGB(28, 30, 24),
			BackgroundTransparency = 0.25,
			BorderSizePixel = 0,
		}, scroll) :: Frame
		corner(row, 2)
		local labelKey = settingLabelKey(key)
		local caption = label(row, "Caption", translated(labelKey), UDim2.new(0, 10, 0, 5), UDim2.new(0.53, -10, 0, 22), 15, PAPER)
		setKey(caption, labelKey)
		local help = label(row, "Help", translated(labelKey .. "Help"), UDim2.new(0, 10, 0, 31), UDim2.new(0.53, -10, 0, 32), 11, KHAKI)
		setKey(help, labelKey .. "Help")
		local minus = button(row, "Minus", "−", UDim2.new(0.57, 0, 0.5, -16), UDim2.new(0, 32, 0, 32), DARK, 20)
		local value = make("TextBox", {
			Name = "Value",
			Position = UDim2.new(0.57, 36, 0.5, -16),
			Size = UDim2.new(0, 82, 0, 32),
			BackgroundColor3 = Color3.fromRGB(8, 9, 7),
			BorderSizePixel = 0,
			Text = formatNumber(settings[key]),
			TextColor3 = PAPER,
			TextSize = 15,
			Font = Enum.Font.RobotoMono,
			TextXAlignment = Enum.TextXAlignment.Center,
			TextYAlignment = Enum.TextYAlignment.Center,
			TextEditable = true,
			ClearTextOnFocus = false,
		}, row) :: TextBox
		local plus = button(row, "Plus", "+", UDim2.new(0.57, 124, 0.5, -16), UDim2.new(0, 32, 0, 32), DARK, 20)
		local limits = Shared.LIMITS[key]
		local steps = {
			MasterVolume = 0.05, AmbienceVolume = 0.05, SFXVolume = 0.05, EnemyVolume = 0.05,
			UIScale = 0.05, FieldOfView = 5, MouseSensitivity = 0.1, FogStart = 5, FogEnd = 5,
			AmbientBrightness = 0.05, ColorSaturation = 0.05, ColorContrast = 0.05, CameraShake = 0.05,
		}
		local step = steps[key] or 0.05
		connectButton(minus, function()
			changeNumber(key, -step)
		end)
		connectButton(plus, function()
			changeNumber(key, step)
		end)
		value.FocusLost:Connect(function(enterPressed)
			local entered = tonumber(value.Text)
			if entered then
				settings[key] = math.clamp(entered, limits[1], limits[2])
				commit()
			else
				value.Text = formatNumber(settings[key])
			end
		end)
		settingControls[key] = { Value = value, Caption = caption, Help = help }
	end

	local function makeBooleanRow(key: string, index: number)
		local row = make("Frame", {
			Name = "Setting_" .. key,
			Size = UDim2.new(1, 0, 0, 70),
			LayoutOrder = index,
			BackgroundColor3 = Color3.fromRGB(28, 30, 24),
			BackgroundTransparency = 0.25,
			BorderSizePixel = 0,
		}, scroll) :: Frame
		corner(row, 2)
		local labelKey = settingLabelKey(key)
		local caption = label(row, "Caption", translated(labelKey), UDim2.new(0, 10, 0, 5), UDim2.new(0.62, -10, 0, 22), 15, PAPER)
		setKey(caption, labelKey)
		local help = label(row, "Help", translated(labelKey .. "Help"), UDim2.new(0, 10, 0, 31), UDim2.new(0.62, -10, 0, 32), 11, KHAKI)
		setKey(help, labelKey .. "Help")
		local toggle = button(row, "Toggle", "", UDim2.new(0.68, 0, 0.5, -16), UDim2.new(0.28, 0, 0, 32), DARK, 14)
		connectButton(toggle, function()
			settings[key] = not settings[key]
			commit()
		end)
		settingControls[key] = { Toggle = toggle, Caption = caption, Help = help }
	end

	local function makeQualityRow(index: number)
		local key = "Quality"
		local row = make("Frame", {
			Name = "Setting_Quality",
			Size = UDim2.new(1, 0, 0, 70),
			LayoutOrder = index,
			BackgroundColor3 = Color3.fromRGB(28, 30, 24),
			BackgroundTransparency = 0.25,
			BorderSizePixel = 0,
		}, scroll) :: Frame
		corner(row, 2)
		local labelKey = settingLabelKey(key)
		local caption = label(row, "Caption", translated(labelKey), UDim2.new(0, 10, 0, 5), UDim2.new(0.48, -10, 0, 22), 15, PAPER)
		setKey(caption, labelKey)
		local help = label(row, "Help", translated(labelKey .. "Help"), UDim2.new(0, 10, 0, 31), UDim2.new(0.48, -10, 0, 32), 11, KHAKI)
		setKey(help, labelKey .. "Help")
		local choices: { [string]: TextButton } = {}
		for choiceIndex, quality in ipairs({ "Low", "Medium", "High" }) do
			local choice = button(row, quality, translated(quality:lower()), UDim2.new(0.53, (choiceIndex - 1) * 74, 0.5, -15), UDim2.new(0, 68, 0, 30), DARK, 12)
			local qualityName = quality
			connectButton(choice, function()
				settings.Quality = qualityName
				commit()
			end)
			choices[quality] = choice
		end
		settingControls[key] = { Choices = choices, Caption = caption, Help = help }
	end

	for index, key in ipairs(Shared.SETTING_ORDER) do
		if key == "InvertY" or key == "FogEnabled" or key == "Subtitles" or key == "Crosshair" or key == "KeyHints" or key == "Shadows" then
			makeBooleanRow(key, index)
		elseif key == "Quality" then
			makeQualityRow(index)
		else
			makeNumberRow(key, index)
		end
	end

	local footer = make("Frame", {
		Name = "Footer",
		Position = UDim2.new(0, 20, 1, -88),
		Size = UDim2.new(1, -40, 0, 76),
		BackgroundTransparency = 1,
	}, panel) :: Frame
	local saveButton = button(footer, "SaveButton", translated("save"), UDim2.new(0, 0, 0, 0), UDim2.new(0.25, 0, 0, 32), OLIVE, 16)
	setKey(saveButton, "save")
	local resetButton = button(footer, "ResetButton", translated("defaults"), UDim2.new(0.27, 0, 0, 0), UDim2.new(0.25, 0, 0, 32), DARK, 14)
	setKey(resetButton, "defaults")
	local status = label(footer, "Status", "", UDim2.new(0.54, 0, 0, 0), UDim2.new(0.46, 0, 0, 32), 13, KHAKI)
	local footerHelp = label(footer, "FooterHelp", translated("settingsFooterHelp"), UDim2.new(0, 0, 0, 39), UDim2.new(1, 0, 0, 34), 11, KHAKI)
	setKey(footerHelp, "settingsFooterHelp")
	connectButton(saveButton, function()
		settingsSave:FireServer(settings)
		status.Text = translated("saved")
	end)
	connectButton(resetButton, function()
		local selectedLanguage = settings.Language
		settings = Shared.SanitizeSettings(nil, Shared.DEFAULTS)
		settings.Language = selectedLanguage
		commit()
	end)
	connectButton(closeButton, function()
		settingsOpen = false
		layer.Visible = false
		if context.OnSettingsClosed then
			context.OnSettingsClosed()
		end
	end)
	connectButton(launcher, function()
		api.ToggleSettings()
	end)

	-- First-entry language gate. It intentionally has no close button: the
	-- player must make a choice before entering the game.
	local splash = make("Frame", {
		Name = "LanguageSplash",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = Color3.fromRGB(5, 6, 5),
		BackgroundTransparency = 0.08,
		BorderSizePixel = 0,
		Visible = true,
		ZIndex = 200,
	}, screen) :: Frame
	local splashPanel = make("Frame", {
		Name = "LanguagePanel",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.new(0.72, 0, 0.62, 0),
		BackgroundColor3 = DARK,
		BorderSizePixel = 0,
	}, splash) :: Frame
	stroke(splashPanel, LINE, 2)
	corner(splashPanel, 5)
	local splashTitle = label(splashPanel, "Title", translated("chooseLanguage"), UDim2.new(0.08, 0, 0.1, 0), UDim2.new(0.84, 0, 0.12, 0), 28, PAPER)
	setKey(splashTitle, "chooseLanguage")
	local splashDescription = label(splashPanel, "Description", translated("firstEntry"), UDim2.new(0.08, 0, 0.25, 0), UDim2.new(0.84, 0, 0.18, 0), 16, KHAKI)
	setKey(splashDescription, "firstEntry")
	local splashButtons = make("Frame", {
		Name = "Buttons",
		Position = UDim2.new(0.08, 0, 0.48, 0),
		Size = UDim2.new(0.84, 0, 0.42, 0),
		BackgroundTransparency = 1,
	}, splashPanel) :: Frame
	make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }, splashButtons)
	for index, languageInfo in ipairs(Shared.LANGUAGES) do
		local choice = button(splashButtons, "Language_" .. languageInfo.Code, languageInfo.Native, UDim2.new(0, 0, 0, 0), UDim2.new(0.16, -6, 1, 0), DARK, 14)
		choice.LayoutOrder = index
		local languageCode = languageInfo.Code
		connectButton(choice, function()
			chooseLanguage(languageCode)
		end)
	end

	chooseLanguage = function(code: string)
		if not Shared.IsLanguage(code) then
			return
		end
		languageChosen = true
		settings.Language = code
		language = code
		splash.Visible = false
		api.ApplySettings(settings, false)
		settingsSave:FireServer(settings)
		if context.OnSettingsChanged then
			context.OnSettingsChanged(settings)
		end
	end

	-- Lobby role selector and the existing ready/mode/ending buttons.
	local lobbyGui = playerGui:FindFirstChild("LobbyUI") or playerGui:WaitForChild("LobbyUI", 5)
	local rolePanel: Frame? = nil
	local function connectModeButton(modeButton: Instance?, mode: string)
		if not modeButton or not (modeButton:IsA("TextButton") or modeButton:IsA("ImageButton"))
			or modeButton:GetAttribute("TunnelRatsModeConnected") == true then
			return
		end
		modeButton:SetAttribute("TunnelRatsModeConnected", true)
		connectButton(modeButton :: GuiButton, function()
			modeRequest:FireServer(mode)
		end)
	end
	if lobbyGui then
		rolePanel = make("Frame", {
			Name = "TunnelRatsRolePanel",
			Position = UDim2.new(0, 32, 1, -154),
			Size = UDim2.new(0, 380, 0, 126),
			BackgroundColor3 = DARK,
			BackgroundTransparency = 0.15,
			BorderSizePixel = 0,
		}, lobbyGui) :: Frame
		stroke(rolePanel, LINE, 1)
		rolePanel.ZIndex = 5
		local roleCaption = label(rolePanel, "Caption", translated("role"), UDim2.new(0, 10, 0, 4), UDim2.new(1, -20, 0, 20), 13, KHAKI)
		setKey(roleCaption, "role")
		local roleRow = make("Frame", { Name = "Roles", Position = UDim2.new(0, 10, 0, 30), Size = UDim2.new(1, -20, 1, -34), BackgroundTransparency = 1 }, rolePanel) :: Frame
		make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 4), SortOrder = Enum.SortOrder.LayoutOrder }, roleRow)
		for index, role in ipairs({ "Rifleman", "Medic", "RadioOperator", "Demolitions" }) do
			local roleButton = button(roleRow, role, translated(role == "RadioOperator" and "radioOperator" or role == "Demolitions" and "demolitions" or role:lower()), UDim2.new(0, 0, 0, 0), UDim2.new(0.25, -4, 1, 0), DARK, 11)
			roleButton.LayoutOrder = index
			local roleKey = role == "RadioOperator" and "radioOperator" or role == "Demolitions" and "demolitions" or role:lower()
			setKey(roleButton, roleKey)
			roleButtons[role] = roleButton
			local roleName = role
			connectButton(roleButton, function()
				roleRequest:FireServer(roleName)
			end)
		end
		local readyButton = lobbyGui:FindFirstChild("ReadyButton", true)
		if readyButton and (readyButton:IsA("TextButton") or readyButton:IsA("ImageButton")) then
			connectButton(readyButton :: GuiButton, function()
				readyRequest:FireServer(player:GetAttribute("TunnelRatsReady") ~= true)
			end)
		end
		for _, modeName in ipairs({ "FriendsButton", "PublicButton" }) do
			connectModeButton(lobbyGui:FindFirstChild(modeName, true), modeName == "PublicButton" and "Public" or "Friends")
		end
	end

	-- SurfaceGui buttons can live in Workspace in older places, or in PlayerGui
	-- after the injector relocates them for Roblox input delivery.  Walk both
	-- locations; the connection attribute prevents duplicate handlers.
	local function connectSurfaceModeButtons(root: Instance)
		for _, descendant in ipairs(root:GetDescendants()) do
			if descendant:IsA("SurfaceGui") then
				for _, child in ipairs(descendant:GetDescendants()) do
					if child:IsA("TextButton") or child:IsA("ImageButton") then
						descendant.Active = true
						if child.Name == "FriendsButton" then
							connectModeButton(child, "Friends")
						elseif child.Name == "PublicButton" then
							connectModeButton(child, "Public")
						end
					end
				end
			end
		end
	end
	local worldLobby = Workspace:FindFirstChild("Map_Lobby")
	if worldLobby then
		connectSurfaceModeButtons(worldLobby)
		localizeRoot(worldLobby)
	end
	connectSurfaceModeButtons(playerGui)
	if lobbyGui then
		local controlsHelp = label(lobbyGui, "ControlsHelp", translated("lobbyControlsHelp"), UDim2.new(1, -420, 0, 20), UDim2.new(0, 388, 0, 58), 12, KHAKI)
		setKey(controlsHelp, "lobbyControlsHelp")
	end

	local endingGui = playerGui:FindFirstChild("EndingScreenUI") or playerGui:WaitForChild("EndingScreenUI", 5)
	local returnButton = endingGui and endingGui:FindFirstChild("ReturnToLobbyButton", true)
	if returnButton and (returnButton:IsA("TextButton") or returnButton:IsA("ImageButton")) then
		connectButton(returnButton :: GuiButton, function()
			returnRequest:FireServer()
		end)
	end

	function api.ToggleSettings()
		if not languageChosen then
			return
		end
		settingsOpen = not settingsOpen
		layer.Visible = settingsOpen
		if context.OnSettingsToggled then
			context.OnSettingsToggled(settingsOpen)
		end
	end

	function api.CloseSettings()
		settingsOpen = false
		layer.Visible = false
		if context.OnSettingsClosed then
			context.OnSettingsClosed()
		end
	end

	function api.ApplySettings(incoming: any, hasSaved: boolean)
		settings = Shared.SanitizeSettings(incoming, settings)
		language = settings.Language
		if hasSaved then
			languageChosen = true
		end
		if not languageChosen then
			splash.Visible = true
			layer.Visible = false
			settingsOpen = false
		else
			splash.Visible = false
		end
		refreshControls()
		localizeAll()
		if lastLobbyEntries then
			api.SetLobby(lastLobbyEntries)
		end
		if lastEndingArgs and endingGui and endingGui.Enabled then
			api.ShowEnding(lastEndingArgs[1], lastEndingArgs[2], lastEndingArgs[3], lastEndingArgs[4], true)
		end
		if context.OnSettingsChanged then
			context.OnSettingsChanged(settings)
		end
	end

	function api.GetSettings(): any
		return settings
	end

	function api.GetLanguage(): string
		return language
	end

	function api.IsLanguageChosen(): boolean
		return languageChosen
	end

	function api.IsSettingsOpen(): boolean
		return settingsOpen
	end

	function api.LocalizeAll()
		localizeAll()
	end

	function api.ShowLobby()
		if lobbyGui then
			lobbyGui.Enabled = true
		end
		if rolePanel then
			rolePanel.Visible = true
		end
		local hud = playerGui:FindFirstChild("HorrorHUD")
		if hud then
			hud.Enabled = false
		end
		local ending = playerGui:FindFirstChild("EndingScreenUI")
		if ending then
			ending.Enabled = false
		end
	end

	function api.ShowLobbyCountdown(value: number?)
		if not lobbyGui then
			return
		end
		if type(value) ~= "number" or value <= 0 then
			if lastLobbyEntries then
				api.SetLobby(lastLobbyEntries)
			end
			return
		end
		lobbyGui.Enabled = true
		local statusLabel = lobbyGui:FindFirstChild("StatusLabel", true)
		if statusLabel and statusLabel:IsA("TextLabel") then
			statusLabel:SetAttribute("TunnelRatsDynamic", true)
			statusLabel.Text = tostring(math.ceil(value)) .. " ..."
		end
	end

	function api.SetGameStarted()
		if lobbyGui then
			lobbyGui.Enabled = false
		end
		-- A previous ending must not remain as a closed-but-still-enabled
		-- modal layer when a new match starts.
		if endingGui then
			endingGui.Enabled = false
		end
		if rolePanel then
			rolePanel.Visible = false
		end
		local hud = playerGui:FindFirstChild("HorrorHUD")
		if hud then
			hud.Enabled = true
		end
	end

	function api.SetLobby(entries: any)
		if type(entries) ~= "table" then
			return
		end
		lastLobbyEntries = entries
		local localEntry: any = nil
		for _, entry in ipairs(entries) do
			if entry.UserId == player.UserId then
				localEntry = entry
				break
			end
		end
		if lobbyGui then
			for index = 1, 4 do
				local slot = lobbyGui:FindFirstChild("PlayerSlot_" .. index, true)
				if slot then
					local nameLabel = slot:FindFirstChild("NameLabel")
					local readyLabel = slot:FindFirstChild("ReadyLabel")
					local entry = entries[index]
					slot:SetAttribute("UserId", entry and entry.UserId or 0)
					slot:SetAttribute("Ready", entry and entry.Ready == true)
					if nameLabel and nameLabel:IsA("TextLabel") then
						if entry then
							keyCache[nameLabel] = nil
							nameLabel:SetAttribute("TunnelRatsDynamic", true)
							nameLabel.Text = entry.Name
						else
							nameLabel:SetAttribute("TunnelRatsDynamic", false)
							setKey(nameLabel, "waitingPlayer")
						end
					end
					if readyLabel and (readyLabel:IsA("TextButton") or readyLabel:IsA("TextLabel")) then
						local isReady = entry and entry.Ready == true
						setKey(readyLabel, isReady and "readyStatus" or "notReadyStatus")
					end
				end
			end
			local statusLabel = lobbyGui:FindFirstChild("StatusLabel", true)
			if statusLabel and statusLabel:IsA("TextLabel") then
				keyCache[statusLabel] = nil
				statusLabel:SetAttribute("TunnelRatsDynamic", true)
				statusLabel.Text = string.format("%s: %d/4", translated("players"), #entries)
			end
			local endingsLabel = lobbyGui:FindFirstChild("EndingsLabel", true)
			if endingsLabel and endingsLabel:IsA("TextLabel") then
				local count = tonumber(localEntry and localEntry.UnlockedEndings) or 0
				endingsLabel:SetAttribute("TunnelRatsDynamic", true)
				endingsLabel.Text = (translated("endingsProgress"):gsub("%d+/5", tostring(count) .. "/5"))
			end
		end
		for role, roleButton in pairs(roleButtons) do
			local selectedRole = localEntry and localEntry.Role or player:GetAttribute("TunnelRatsRole")
			roleButton.BackgroundColor3 = selectedRole == role and OLIVE or DARK
		end
		local readyButton = lobbyGui and lobbyGui:FindFirstChild("ReadyButton", true)
		if readyButton and readyButton:IsA("TextButton") then
			local isReady = localEntry and localEntry.Ready == true or player:GetAttribute("TunnelRatsReady") == true
			setKey(readyButton, isReady and "ready" or "notReady")
		end
		local selectedMode = localEntry and localEntry.Mode or player:GetAttribute("TunnelRatsGameMode") or "Friends"
		for _, modeName in ipairs({ "FriendsButton", "PublicButton" }) do
			local modeButton = lobbyGui and lobbyGui:FindFirstChild(modeName, true)
			if modeButton and modeButton:IsA("TextButton") then
				local mode = modeName == "PublicButton" and "Public" or "Friends"
				modeButton.BackgroundColor3 = selectedMode == mode and OLIVE or DARK
			end
		end
		localizeAll()
	end

	function api.ShowMessage(key: string)
		messageSerial += 1
		local serial = messageSerial
		local hud = playerGui:FindFirstChild("HorrorHUD")
		local subtitle = hud and hud:FindFirstChild("SubtitleLabel", true)
		if subtitle and subtitle:IsA("TextLabel") then
			keyCache[subtitle] = nil
			subtitle:SetAttribute("TunnelRatsDynamic", true)
			subtitle.Text = translated(key)
			subtitle.Visible = settings.Subtitles
			task.delay(4, function()
				if serial == messageSerial and subtitle.Parent then
					subtitle.Text = ""
				end
			end)
		end
	end

	function api.ShowSubtitle(value: string)
		messageSerial += 1
		local hud = playerGui:FindFirstChild("HorrorHUD")
		local subtitle = hud and hud:FindFirstChild("SubtitleLabel", true)
		if subtitle and subtitle:IsA("TextLabel") then
			keyCache[subtitle] = nil
			subtitle:SetAttribute("TunnelRatsDynamic", true)
			subtitle.Text = value
			subtitle.Visible = settings.Subtitles
		end
	end

	function api.ShowEnding(endingId: number, survivors: number?, elapsed: number?, unlocked: number?, refreshOnly: boolean?)
		lastEndingArgs = { endingId, survivors, elapsed, unlocked }
		if not endingGui then
			endingGui = playerGui:FindFirstChild("EndingScreenUI")
		end
		if not endingGui then
			return
		end
		endingGui.Enabled = true
		local background = endingGui:FindFirstChild("Background")
		if not background then
			return
		end
		local indexLabel = background:FindFirstChild("EndingIndexLabel")
		local titleLabel = background:FindFirstChild("EndingTitle")
		local descriptionLabel = background:FindFirstChild("EndingDescription")
		if indexLabel and indexLabel:IsA("TextLabel") then
			keyCache[indexLabel] = nil
			indexLabel:SetAttribute("TunnelRatsDynamic", true)
			indexLabel.Text = (translated("endingIndex"):gsub("1 / 5", endingId .. " / 5"))
		end
		local titleKey = endingId == 1 and "extraction" or "ending" .. endingId .. "Title"
		local descriptionKey = endingId == 1 and "endingExtractionDescription" or "ending" .. endingId .. "Description"
		if titleLabel and titleLabel:IsA("TextLabel") then
			setKey(titleLabel, titleKey)
		end
		if descriptionLabel and descriptionLabel:IsA("TextLabel") then
			setKey(descriptionLabel, descriptionKey)
		end
		local survivorLabel = background:FindFirstChild("Stat_Survivors", true)
		if survivorLabel and survivorLabel:IsA("TextLabel") then
			survivorLabel:SetAttribute("TunnelRatsDynamic", true)
			survivorLabel.Text = (translated("survivors"):gsub("%d+/4", tostring(survivors or 0) .. "/4", 1))
		end
		local timeLabel = background:FindFirstChild("Stat_Time", true)
		if timeLabel and timeLabel:IsA("TextLabel") then
			local seconds = math.max(0, elapsed or 0)
			local timeText = string.format("%02d:%02d", math.floor(seconds / 60), math.floor(seconds % 60))
			timeLabel:SetAttribute("TunnelRatsDynamic", true)
			timeLabel.Text = (translated("time"):gsub("%d%d:%d%d", timeText))
		end
		local marksLabel = background:FindFirstChild("Stat_Marks", true)
		if marksLabel and marksLabel:IsA("TextLabel") then
			local markCount = tonumber(Workspace:GetAttribute("TunnelRatsTotalMarks")) or 0
			marksLabel:SetAttribute("TunnelRatsDynamic", true)
			marksLabel.Text = (translated("marks"):gsub("%d+", tostring(markCount), 1))
		end
		local progressLabel = background:FindFirstChild("ProgressLabel")
		if progressLabel and progressLabel:IsA("TextLabel") then
			local count = unlocked or tonumber(player:GetAttribute("TunnelRatsUnlockedEndings")) or endingId
			progressLabel:SetAttribute("TunnelRatsDynamic", true)
			progressLabel.Text = (translated("endingsProgress"):gsub("%d+/5", tostring(count) .. "/5"))
		end
		local badge = background:FindFirstChild("BadgeNotice")
		if badge then
			local endingsData = endingGui:FindFirstChild("EndingsData")
			local endingConfig = endingsData and endingsData:FindFirstChild("Ending_" .. tostring(endingId))
			local badgeId = tonumber(endingConfig and endingConfig:GetAttribute("BadgeId"))
				or tonumber(badge:GetAttribute("BadgeId")) or 0
			badge:SetAttribute("BadgeId", badgeId)
			badge:SetAttribute("TunnelRatsDynamic", true)
			local badgeLabel = badge:FindFirstChild("BadgeLabel", true)
			if badgeLabel and badgeLabel:IsA("TextLabel") then
				badgeLabel:SetAttribute("TunnelRatsDynamic", true)
			end
			if not refreshOnly then
				badge.Visible = false
				badge:SetAttribute("TunnelRatsBadgeAwarded", false)
				if badgeId > 0 then
					badgeRequest:FireServer(endingId)
				else
					badge.Visible = true
					if badgeLabel and badgeLabel:IsA("TextLabel") then
						badgeLabel.Text = Shared.Translate("badgeUnavailable", language)
					end
				end
			elseif badge.Visible and badgeLabel and badgeLabel:IsA("TextLabel") then
				local awarded = badge:GetAttribute("TunnelRatsBadgeAwarded") == true
				badgeLabel.Text = Shared.Translate(awarded and "badge" or "badgeUnavailable", language)
			end
		end
		localizeAll()
	end

	function api.NotifySaved()
		status.Text = translated("saved")
	end

	refreshControls = function()
		for key, control in pairs(settingControls) do
			local labelKey = settingLabelKey(key)
			if control.Caption then
				setKey(control.Caption, labelKey)
				control.Caption.Text = translated(labelKey)
			end
			if control.Help then
				setKey(control.Help, labelKey .. "Help")
				control.Help.Text = translated(labelKey .. "Help")
			end
			if control.Value then
				control.Value.Text = formatNumber(settings[key])
			end
			if control.Toggle then
				local onKey = settings[key] and "on" or "off"
				setKey(control.Toggle, onKey)
				control.Toggle.Text = translated(onKey)
			end
			if control.Choices then
				for quality, choice in pairs(control.Choices) do
					choice.BackgroundColor3 = settings.Quality == quality and OLIVE or DARK
					setKey(choice, quality:lower())
					choice.Text = translated(quality:lower())
				end
			end
		end
		for code, languageButton in pairs(languageButtons) do
			languageButton.BackgroundColor3 = settings.Language == code and OLIVE or DARK
		end
		if status then
			status.Text = ""
		end
	end

	-- Initialize controls after all functions have been declared.
	refreshControls()
	localizeAll()
	return api
end

return ClientUI
