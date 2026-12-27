--!strict
--[[
	Ui — весь интерфейс этапа 1 строится кодом (ничего не нужно собирать руками в StarterGui,
	поэтому UI не рассинхронизируется между серверами и не ломается при перезапуске Studio).

	Куда положить: StarterPlayer/StarterPlayerScripts/Modules/Ui  (ModuleScript)
	Что создаёт в PlayerGui:
		GameUI (ScreenGui)
		├── LobbyPanel — панель лобби: заголовок, режим, 4 слота игроков, таймер, кнопки
		├── Toast      — всплывающие сообщения сервера
		├── Hint       — подсказка по управлению
		└── Fade       — полноэкранное затемнение для телепорта (этап 1) и скримеров (этап 5)
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Ui = {}

export type ActionHandler = (action: string, value: any?) -> ()

local COLORS = {
	panel = Color3.fromRGB(13, 15, 14),
	panelStroke = Color3.fromRGB(74, 84, 62),
	accent = Color3.fromRGB(150, 180, 96),
	accentDark = Color3.fromRGB(96, 118, 58),
	danger = Color3.fromRGB(178, 78, 62),
	muted = Color3.fromRGB(118, 124, 112),
	text = Color3.fromRGB(228, 232, 218),
	ready = Color3.fromRGB(126, 196, 106),
	waiting = Color3.fromRGB(214, 176, 84),
	empty = Color3.fromRGB(48, 52, 46),
}

local gui: ScreenGui? = nil
local panel: Frame? = nil
local titleLabel: TextLabel? = nil
local modeLabel: TextLabel? = nil
local countdownLabel: TextLabel? = nil
local slotRows: { { row: Frame, dot: Frame, name: TextLabel, status: TextLabel } } = {}
local readyButton: TextButton? = nil
local startButton: TextButton? = nil
local modeButton: TextButton? = nil
local leaveButton: TextButton? = nil
local toastLabel: TextLabel? = nil
local hintLabel: TextLabel? = nil
local fadeFrame: Frame? = nil
local handler: ActionHandler? = nil
local toastToken: number = 0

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
		BackgroundTransparency = 0.08,
		AutoButtonColor = false,
		Font = Enum.Font.GothamBold,
		TextSize = 14,
		TextColor3 = COLORS.text,
		TextScaled = false,
		BorderSizePixel = 0,
	}, parent) :: TextButton
	corner(created, 8)
	stroke(created, COLORS.panelStroke, 1, 0.55)
	created.MouseEnter:Connect(function()
		created.BackgroundTransparency = 0.0
	end)
	created.MouseLeave:Connect(function()
		created.BackgroundTransparency = 0.08
	end)
	return created
end

local function fire(action: string, value: any?): ()
	local resolved = handler
	if resolved ~= nil then
		resolved(action, value)
	end
end

function Ui.bind(actionHandler: ActionHandler): ()
	handler = actionHandler
end

function Ui.init(localPlayer: Player): ()
	if gui ~= nil then
		return
	end
	local playerGui = localPlayer:WaitForChild("PlayerGui") :: PlayerGui

	local screen = create("ScreenGui", {
		Name = "GameUI",
		ResetOnSpawn = false,
		IgnoreGuiInset = false,
		DisplayOrder = 20,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
	}, playerGui) :: ScreenGui
	gui = screen

	-- ---------------------------------------------------------------- панель лобби
	local panelFrame = create("Frame", {
		Name = "LobbyPanel",
		AnchorPoint = Vector2.new(0.5, 1),
		Position = UDim2.new(0.5, 0, 1, -22),
		Size = UDim2.fromOffset(438, 312),
		BackgroundColor3 = COLORS.panel,
		BackgroundTransparency = 0.06,
		BorderSizePixel = 0,
		Visible = true,
	}, screen) :: Frame
	corner(panelFrame, 14)
	stroke(panelFrame, COLORS.panelStroke, 1, 0.35)
	panel = panelFrame

	titleLabel = label(panelFrame, "КОМНАТА ОЖИДАНИЯ", UDim2.new(1, -28, 0, 22), UDim2.fromOffset(16, 12), Enum.Font.GothamBold, 16, COLORS.text)
	modeLabel = label(panelFrame, "Режим: Открытое · 0/4 игроков", UDim2.new(1, -140, 0, 18), UDim2.fromOffset(16, 34), Enum.Font.Gotham, 13, COLORS.muted)
	countdownLabel = label(panelFrame, "", UDim2.fromOffset(96, 40), UDim2.new(1, -112, 0, 10), Enum.Font.GothamBold, 30, COLORS.accent)
	countdownLabel.TextXAlignment = Enum.TextXAlignment.Right

	local slotsHolder = create("Frame", {
		Name = "Slots",
		Position = UDim2.fromOffset(16, 62),
		Size = UDim2.new(1, -32, 0, 148),
		BackgroundTransparency = 1,
	}, panelFrame) :: Frame
	create("UIListLayout", {
		Padding = UDim.new(0, 6),
		SortOrder = Enum.SortOrder.LayoutOrder,
	}, slotsHolder)

	for index = 1, Config.MAX_PLAYERS do
		local row = create("Frame", {
			Name = "Slot" .. index,
			Size = UDim2.new(1, 0, 0, 34),
			BackgroundColor3 = Color3.fromRGB(19, 22, 20),
			BackgroundTransparency = 0.15,
			BorderSizePixel = 0,
			LayoutOrder = index,
		}, slotsHolder) :: Frame
		corner(row, 8)

		local dot = create("Frame", {
			Name = "Dot",
			Position = UDim2.fromOffset(10, 12),
			Size = UDim2.fromOffset(10, 10),
			BackgroundColor3 = COLORS.empty,
			BorderSizePixel = 0,
		}, row) :: Frame
		corner(dot, 6)

		local nameLabel = label(row, "", UDim2.new(1, -130, 1, 0), UDim2.fromOffset(30, 0), Enum.Font.GothamMedium, 14, COLORS.text)
		local statusLabel = label(row, "", UDim2.fromOffset(96, 34), UDim2.new(1, -106, 0, 0), Enum.Font.Gotham, 12, COLORS.muted)
		statusLabel.TextXAlignment = Enum.TextXAlignment.Right

		table.insert(slotRows, { row = row, dot = dot, name = nameLabel, status = statusLabel })
	end

	readyButton = button(panelFrame, "Готов", UDim2.new(0, 16, 1, -50), UDim2.new(0.25, -20, 0, 36), COLORS.accentDark)
	startButton = button(panelFrame, "Старт сейчас", UDim2.new(0.25, 0, 1, -50), UDim2.new(0.25, -20, 0, 36), Color3.fromRGB(46, 54, 44))
	modeButton = button(panelFrame, "Режим", UDim2.new(0.5, 0, 1, -50), UDim2.new(0.25, -20, 0, 36), Color3.fromRGB(40, 46, 40))
	leaveButton = button(panelFrame, "Выйти", UDim2.new(0.75, 0, 1, -50), UDim2.new(0.25, -16, 0, 36), Color3.fromRGB(60, 32, 28))

	readyButton.Activated:Connect(function()
		fire("toggleReady")
	end)
	startButton.Activated:Connect(function()
		fire("startNow")
	end)
	modeButton.Activated:Connect(function()
		-- режим переключаем по кругу; сервер проверит, что игрок — хост
		local current = modeButton:GetAttribute("Mode")
		fire("setMode", if current == "Friends" then "Public" else "Friends")
	end)
	leaveButton.Activated:Connect(function()
		fire("leave")
	end)

	-- ---------------------------------------------------------------- тост
	local toast = label(screen, "", UDim2.new(0, 420, 0, 34), UDim2.new(0.5, -210, 0, 18), Enum.Font.GothamMedium, 15, COLORS.text)
	toast.TextXAlignment = Enum.TextXAlignment.Center
	toast.BackgroundColor3 = COLORS.panel
	toast.BackgroundTransparency = 0.15
	toast.Visible = false
	corner(toast, 8)
	toastLabel = toast

	-- ---------------------------------------------------------------- подсказка
	local hint = label(screen, "E — войти в лобби · Готов/Старт — панель снизу", UDim2.new(0, 460, 0, 20), UDim2.new(0, 18, 1, -24), Enum.Font.Gotham, 12, COLORS.muted)
	hint.TextXAlignment = Enum.TextXAlignment.Left
	hintLabel = hint

	-- ---------------------------------------------------------------- затемнение
	local fade = create("Frame", {
		Name = "Fade",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = Color3.new(0, 0, 0),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		ZIndex = 100,
		Visible = true,
	}, screen) :: Frame
	fadeFrame = fade

	print("[Ui] интерфейс собран: GameUI (LobbyPanel, Toast, Hint, Fade)")
end

-- Подсветка кнопки готовности и доступности «Старт сейчас».
local function styleButton(target: TextButton, enabled: boolean, emphasized: boolean): ()
	target.Active = enabled
	target.AutoButtonColor = false
	target.BackgroundColor3 = if emphasized then COLORS.accentDark else Color3.fromRGB(40, 46, 40)
	target.TextColor3 = if enabled then COLORS.text else COLORS.muted
	target.BackgroundTransparency = if enabled then 0.08 else 0.35
end

function Ui.render(snapshot: Config.Snapshot, localUserId: number): ()
	if panel == nil then
		return
	end
	local me: Config.MemberPublic? = nil
	for _, member in ipairs(snapshot.members) do
		if member.userId == localUserId then
			me = member
			break
		end
	end

	panel.Visible = snapshot.phase ~= "InMatch"
	if titleLabel ~= nil then
		titleLabel.Text = if snapshot.phase == "Loading" then "МАТЧ НАЧИНАЕТСЯ…" else "КОМНАТА ОЖИДАНИЯ"
	end
	if modeLabel ~= nil then
		local modeText = if snapshot.mode == "Friends" then "Только друзья" else "Открытое"
		modeLabel.Text = "Режим: " .. modeText .. " · " .. #snapshot.members .. "/" .. snapshot.maxPlayers .. " игроков"
	end

	for index, row in ipairs(slotRows) do
		local member = snapshot.members[index]
		if member == nil then
			row.row.BackgroundTransparency = 0.55
			row.dot.BackgroundColor3 = COLORS.empty
			row.name.Text = "— свободный слот —"
			row.name.TextColor3 = COLORS.muted
			row.status.Text = ""
		else
			row.row.BackgroundTransparency = 0.15
			row.dot.BackgroundColor3 = if member.ready then COLORS.ready else COLORS.waiting
			row.name.Text = (if member.isHost then "★ " else "") .. member.displayName .. (if member.userId == localUserId then " (вы)" else "")
			row.name.TextColor3 = COLORS.text
			row.status.Text = if member.ready then "готов" else "не готов"
			row.status.TextColor3 = if member.ready then COLORS.ready else COLORS.muted
		end
	end

	local rb, sb, mb, lb = readyButton, startButton, modeButton, leaveButton
	if rb ~= nil and sb ~= nil and mb ~= nil and lb ~= nil then
		if me == nil then
			rb.Text = "Войти в лобби"
			styleButton(rb, true, true)
		else
			rb.Text = if me.ready then "Не готов" else "Готов"
			styleButton(rb, snapshot.phase ~= "Loading", not me.ready)
		end
		lb.Visible = me ~= nil

		sb.Visible = me ~= nil and me.isHost
		styleButton(sb, snapshot.canStartNow and snapshot.phase ~= "Loading", false)

		mb.Visible = me ~= nil and me.isHost
		mb.Text = if snapshot.mode == "Friends" then "Режим: друзья" else "Режим: открытое"
		mb:SetAttribute("Mode", snapshot.mode)
		styleButton(mb, true, false)
	end

	if hintLabel ~= nil then
		hintLabel.Text = if snapshot.phase == "InMatch"
			then "C — ползти · Ctrl — присесть · Shift — бежать · F — фонарь · ЛКМ — выстрел · R — перезарядка · под водой следи за ВОЗДУХОМ"
			else "E — войти в лобби · кнопки «Готов»/«Старт сейчас» — на панели снизу"
	end
end

function Ui.setCountdown(text: string, active: boolean): ()
	local target = countdownLabel
	if target == nil then
		return
	end
	target.Text = text
	target.TextColor3 = if active then COLORS.accent else COLORS.muted
end

function Ui.notice(text: string, tone: Config.NoticeTone?): ()
	local target = toastLabel
	if target == nil then
		return
	end
	toastToken += 1
	local token = toastToken
	target.Text = text
	target.TextColor3 = if tone == "error"
		then COLORS.danger
		elseif tone == "warn" then COLORS.waiting
		else COLORS.text
	target.Visible = true
	target.TextTransparency = 0
	target.BackgroundTransparency = 0.15
	task.delay(Config.NOTICE_TIME, function()
		if toastToken ~= token then
			return
		end
		local tween = game:GetService("TweenService"):Create(target, TweenInfo.new(0.5), { TextTransparency = 1, BackgroundTransparency = 1 })
		tween:Play()
		tween.Completed:Wait()
		if toastToken == token then
			target.Visible = false
		end
	end)
end

function Ui.fade(targetTransparency: number, duration: number): ()
	local target = fadeFrame
	if target == nil then
		return
	end
	local clamped = math.clamp(targetTransparency, 0, 1)
	-- надпись «Спуск в туннели…» живёт только на чёрном экране
	local fadeText = target:FindFirstChild("FadeText")
	if fadeText ~= nil and fadeText:IsA("TextLabel") then
		fadeText.Visible = clamped < 0.99
	end
	local tween = game:GetService("TweenService"):Create(target, TweenInfo.new(duration, Enum.EasingStyle.Quad), { BackgroundTransparency = clamped })
	tween:Play()
end

function Ui.setFadeText(text: string): ()
	-- надпись по центру затемнения («Спуск в туннели…»)
	local target = fadeFrame
	if target == nil then
		return
	end
	local existing = target:FindFirstChild("FadeText")
	local fadeText: TextLabel
	if existing ~= nil and existing:IsA("TextLabel") then
		fadeText = existing
	else
		fadeText = label(target, text, UDim2.new(1, 0, 0, 30), UDim2.new(0, 0, 0.5, -15), Enum.Font.GothamBold, 20, Color3.fromRGB(198, 206, 186))
		fadeText.Name = "FadeText"
		fadeText.TextXAlignment = Enum.TextXAlignment.Center
		fadeText.ZIndex = 101
	end
	fadeText.Text = text
end

function Ui.getScreenGui(): ScreenGui?
	return gui
end

function Ui.getPlayerGui(): PlayerGui?
	local localPlayer = Players.LocalPlayer
	return localPlayer:FindFirstChildOfClass("PlayerGui")
end

return Ui
