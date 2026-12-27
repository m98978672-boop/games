--!strict
--[[\
	QuickChat — клиентский быстрый чат.

	Куда положить: StarterPlayer/StarterPlayerScripts/Modules/QuickChat  (ModuleScript)
	Зачем: игрок с заблокированным чатом (ChatService:SetEnabled(false), бан,
	ограничение сообщества) не может написать ни слова в обычный чат. Быстрый чат
        даёт готовые фразы: клиент шлёт ИНДЕКС фразы на сервер (Remotes/QuickChat),
        сервер проверяет антиспам и раздаёт текст всем — каждый клиент переводит
        его на свой язык (Localization) и показывает в окне чата.

	Окно чата — собственный UI (PlayerGui/GameUI/QuickChatWindow), поэтому
        сообщения видны даже при полном отключении встроенного чата.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))
local Localization = require(Shared:WaitForChild("Localization"))

local Ui = require(script.Parent:WaitForChild("Ui"))

local QuickChat = {}

local COLORS = {
	panel = Color3.fromRGB(13, 15, 14),
	stroke = Color3.fromRGB(74, 84, 62),
	accent = Color3.fromRGB(150, 180, 96),
	text = Color3.fromRGB(228, 232, 218),
	muted = Color3.fromRGB(118, 124, 112),
	own = Color3.fromRGB(126, 196, 106),
}

local uiGui: ScreenGui? = nil
local window: Frame? = nil
local messagesHolder: Frame? = nil
local phraseButtons: { TextButton } = {}
local lastByUser: { [number]: number } = {}
local visibleCount = 0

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

-- ------------------------------------------------------------------ окно сообщений
local function buildWindow(playerGui: PlayerGui): ()
	local screen = Ui.getScreenGui()
	if screen == nil then
		return
	end
	local frame = create("Frame", {
		Name = "QuickChatWindow",
		AnchorPoint = Vector2.new(1, 1),
		Position = UDim2.new(1, -18, 1, -18),
		Size = UDim2.fromOffset(360, 96),
		BackgroundColor3 = COLORS.panel,
		BackgroundTransparency = 0.1,
		BorderSizePixel = 0,
		Visible = false,
		ZIndex = 50,
	}, screen) :: Frame
	corner(frame, 10)
	stroke(frame, COLORS.stroke, 1, 0.4)

	local holder = create("Frame", {
		Name = "Messages",
		Position = UDim2.fromOffset(10, 8),
		Size = UDim2.new(1, -20, 0, 76),
		BackgroundTransparency = 1,
	}, frame) :: Frame
	create("UIListLayout", {
		Padding = UDim.new(0, 2),
		SortOrder = Enum.SortOrder.LayoutOrder,
		FillDirection = Enum.FillDirection.BottomUp,
	}, holder)
	messagesHolder = holder
	window = frame
end

local function showMessage(packet: { [string]: any }): ()
	if messagesHolder == nil then
		return
	end
	local userId = packet.userId
	if typeof(userId) ~= "number" then
		return
	end
	local name = if typeof(packet.name) == "string" then packet.name :: string else "?"
	local key = if typeof(packet.key) == "string" then packet.key :: string else nil
	-- Текст сервера — на серверном языке; клиент переводит на свой.
	local text = if key ~= nil then Localization.phrase(key) else (if typeof(packet.text) == "string" then packet.text :: string else "")
	if text == "" then
		return
	end
	local isOwn = userId == Players.LocalPlayer.UserId
	local label = create("TextLabel", {
		Text = (if isOwn then "[Вы] " else "[" .. name .. "] ") .. text,
		Size = UDim2.new(1, 0, 0, 18),
		BackgroundTransparency = 1,
		Font = Enum.Font.Gotham,
		TextSize = 12,
		TextColor3 = if isOwn then COLORS.own else COLORS.text,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextYAlignment = Enum.TextYAlignment.Center,
		RichText = true,
	}, messagesHolder) :: TextLabel

	-- убираем старое сообщение того же автора, чтобы не дублировать
	local previous = lastByUser[userId]
	if previous ~= nil then
		local old = messagesHolder:FindFirstChild("Message_" .. previous)
		if old ~= nil then
			old:Destroy()
			visibleCount -= 1
		end
	end
	label.Name = "Message_" .. tostring(os.clock() * 1000)
	lastByUser[userId] = label.Name
	visibleCount += 1

	while visibleCount > Config.QUICK_CHAT.maxVisible do
		local oldest = messagesHolder:FindFirstChildWhichIsA("TextLabel", true)
		if oldest == nil then
			break
		end
		local key = tostring(oldest.Name)
		for userIdKey, nameValue in pairs(lastByUser) do
			if nameValue == key then
				lastByUser[userIdKey] = nil
			end
		end
		oldest:Destroy()
		visibleCount -= 1
	end

	if window ~= nil then
		window.Visible = true
	end
	task.delay(Config.QUICK_CHAT.windowSeconds, function()
		if messagesHolder == nil then
			return
		end
		local target = messagesHolder:FindFirstChild(label.Name)
		if target == nil then
			return
		end
		-- не скрываем окно, если других сообщений всё ещё видно
		local alive = 0
		for _, child in ipairs(messagesHolder:GetChildren()) do
			if child:IsA("TextLabel") then
				alive += 1
			end
		end
		target:Destroy()
		visibleCount -= 1
		if alive <= 1 and window ~= nil then
			window.Visible = false
		end
	end)
end

-- ------------------------------------------------------------------ кнопки фраз
local function buildButtons(playerGui: PlayerGui): ()
	local screen = Ui.getScreenGui()
	if screen == nil then
		return
	end
	local holder = create("Frame", {
		Name = "QuickChatButtons",
		AnchorPoint = Vector2.new(1, 1),
		Position = UDim2.new(1, -18, 1, -122),
		Size = UDim2.fromOffset(360, 54),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
	}, screen) :: Frame
	local rows = Config.QUICK_CHAT.phrases
	local perRow = 5
	local rowsCount = math.ceil(#rows / perRow)
	for index, key in ipairs(rows) do
		local row = math.floor((index - 1) / perRow)
		local column = (index - 1) % perRow
		local button = create("TextButton", {
			Name = "Phrase_" .. tostring(index),
			Text = Localization.phrase(key),
			Position = UDim2.new(column / perRow, 4, 1, -4 - row * 26),
			Size = UDim2.new(1 / perRow - 0.02, 0, 0, 22),
			BackgroundColor3 = COLORS.panel,
			BackgroundTransparency = 0.12,
			AutoButtonColor = false,
			Font = Enum.Font.Gotham,
			TextSize = 10,
			TextColor3 = COLORS.text,
			TextScaled = false,
			BorderSizePixel = 0,
		}, holder) :: TextButton
		corner(button, 6)
		stroke(button, COLORS.stroke, 1, 0.4)
		button.MouseEnter:Connect(function()
			button.BackgroundTransparency = 0.0
		end)
		button.MouseLeave:Connect(function()
			button.BackgroundTransparency = 0.12
		end)
		button.Activated:Connect(function()
			Net.quickChat():FireServer({ index = index })
		end)
		table.insert(phraseButtons, button)
	end
end

function QuickChat.init(): ()
	local playerGui = Players.LocalPlayer:WaitForChild("PlayerGui") :: PlayerGui
	buildWindow(playerGui)
	buildButtons(playerGui)
	Net.quickChat().OnClientEvent:Connect(showMessage)
	print("[QuickChat] готов: " .. #Config.QUICK_CHAT.phrases .. " фраз, окно чата работает при заблокированном чате")
end

-- Перерисовка текстов кнопок при смене языка.
function QuickChat.refreshLanguage(): ()
	for index, button in ipairs(phraseButtons) do
		local key = Config.QUICK_CHAT.phrases[index]
		if key ~= nil then
			button.Text = Localization.phrase(key)
		end
	end
end

return QuickChat
