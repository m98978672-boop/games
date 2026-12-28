--!nonstrict
--[[
	LobbyClient — клиентская половина лагеря (LobbyUI).
	Путь в Explorer: StarterPlayer/StarterPlayerScripts/LobbyClient (LocalScript)

	Что делает:
	* рисует список комнат (публичные, «только друзья», по коду);
	* создаёт комнату, входит по коду, меняет роль (слоты 1..4), запускает высадку;
	* показывает состав отряда и счётчик открытых концовок X / 5;
	* скрывает лагерный интерфейс, когда отряд уже в туннелях, и возвращает его
	  после концовки (атрибут Deployed).

	Связь с сервером: RE_LobbyAction (FireServer), RE_LobbyState (OnClientEvent).
	Формат таблицы состояния описан в LobbyManager.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local player = Players.LocalPlayer
local ATTR = GameConfig.Attributes
local UI = GameConfig.Ui

local ui = nil
local parts = {}
local state = {
	visibility = "public",
	payload = nil,
	lastStart = 0,
}

-- ===========================================================================
-- ПОИСК ЭЛЕМЕНТОВ
-- ===========================================================================
local function getPlayerGui()
	return player:FindFirstChildOfClass("PlayerGui")
end

local function cacheUi()
	local playerGui = getPlayerGui()
	if not playerGui then
		return false
	end
	local gui = playerGui:FindFirstChild(UI.Lobby)
	if not gui then
		return false
	end
	ui = gui
	local panel = gui:FindFirstChild("Panel", true)
	parts.panel = panel
	parts.create = panel and panel:FindFirstChild("Btn_CreateSquad")
	parts.visibility = panel and panel:FindFirstChild("Btn_Visibility")
	parts.friends = panel and panel:FindFirstChild("Btn_FriendsOnly")
	parts.refresh = panel and panel:FindFirstChild("Btn_Refresh")
	parts.password = panel and panel:FindFirstChild("PasswordBox")
	parts.findPassword = panel and panel:FindFirstChild("Btn_FindPassword")
	parts.roomList = panel and panel:FindFirstChild("RoomList")
	parts.squadBar = panel and panel:FindFirstChild("SquadBar")
	parts.start = panel and panel:FindFirstChild("Btn_Start")
	parts.leave = panel and panel:FindFirstChild("Btn_Leave")
	parts.status = panel and panel:FindFirstChild("Status")
	parts.subtitle = panel and panel:FindFirstChild("Subtitle")
	return true
end

local function setStatus(text)
	if parts.status and parts.status:IsA("TextLabel") then
		parts.status.Text = tostring(text or "")
	end
end

local function click()
	AudioManager.PlayUI("UiClick")
end

-- ===========================================================================
-- СПИСОК КОМНАТ
-- ===========================================================================
local function clearRoomButtons()
	if not parts.roomList then
		return
	end
	for _, child in ipairs(parts.roomList:GetChildren()) do
		if child:IsA("TextButton") or child:IsA("Frame") then
			child:Destroy()
		end
	end
end

local function roomButton(summary, index)
	local button = Instance.new("TextButton")
	button.Name = "Room_" .. tostring(summary.id)
	button.Size = UDim2.new(1, -8, 0, 34)
	button.BackgroundColor3 = Color3.fromRGB(38, 44, 32)
	button.BorderSizePixel = 0
	button.Font = Enum.Font.Code
	button.TextSize = 13
	button.TextColor3 = Color3.fromRGB(214, 204, 170)
	button.TextXAlignment = Enum.TextXAlignment.Left
	button.Text = string.format("  %s  %d/%d  %s", summary.id, summary.players, summary.max, summary.host)
	button.AutoButtonColor = true
	button.LayoutOrder = index
	button.Parent = parts.roomList

	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 1.2
	stroke.Color = Color3.fromRGB(86, 94, 62)
	stroke.Parent = button

	local joinButton = Instance.new("TextButton")
	joinButton.Name = "Join"
	joinButton.AnchorPoint = Vector2.new(1, 0.5)
	joinButton.Position = UDim2.new(1, -4, 0.5, 0)
	joinButton.Size = UDim2.fromOffset(74, 26)
	joinButton.BackgroundColor3 = Color3.fromRGB(60, 74, 44)
	joinButton.BorderSizePixel = 0
	joinButton.Font = Enum.Font.Code
	joinButton.TextSize = 12
	joinButton.TextColor3 = Color3.fromRGB(226, 220, 196)
	joinButton.Text = "ВОЙТИ"
	joinButton.Parent = button

	joinButton.MouseButton1Click:Connect(function()
		click()
		Net.Event("LobbyAction"):FireServer("join", summary.id, nil)
	end)
	button.MouseButton1Click:Connect(function()
		click()
		Net.Event("LobbyAction"):FireServer("join", summary.id, nil)
	end)
	return button
end

local function rebuildRoomList()
	if not parts.roomList then
		return
	end
	clearRoomButtons()
	local list = state.payload and state.payload.rooms or {}
	if #list == 0 then
		local empty = Instance.new("TextLabel")
		empty.Name = "Empty"
		empty.Size = UDim2.new(1, -8, 0, 30)
		empty.BackgroundTransparency = 1
		empty.Font = Enum.Font.Code
		empty.TextSize = 13
		empty.TextColor3 = Color3.fromRGB(140, 146, 116)
		empty.TextXAlignment = Enum.TextXAlignment.Left
		empty.Text = "  Комнат нет — создай свою."
		empty.Parent = parts.roomList
		return
	end
	for index, summary in ipairs(list) do
		roomButton(summary, index)
	end
end

-- ===========================================================================
-- СОСТАВ ОТРЯДА
-- ===========================================================================
local ROLE_NAMES = {
	Commander = "КОМАНДИР",
	Medic = "МЕДИК",
	RTO = "РАДИСТ",
	Assault = "ШТУРМОВИК",
}

local function rebuildSquad()
	if not parts.squadBar then
		return
	end
	local bySlot = {}
	for _, member in ipairs(state.payload and state.payload.squad or {}) do
		bySlot[member.slot] = member
	end
	for slot = 1, GameConfig.Session.MaxSquad do
		local label = parts.squadBar:FindFirstChild("Slot_" .. slot)
		if label and label:IsA("TextLabel") then
			local member = bySlot[slot]
			if member then
				local roleName = ROLE_NAMES[member.role] or member.role
				local prefix = member.isHost and "★ " or ""
				label.Text = string.format("%d. %s%s\n%s", slot, prefix, member.name, roleName)
				label.TextColor3 = Color3.fromRGB(226, 220, 196)
				label.TextSize = 11
			else
				label.Text = string.format("СЛОТ %d\nсвободен", slot)
				label.TextColor3 = Color3.fromRGB(140, 146, 116)
			end
		end
	end
end

local function applyPayload(payload)
	if type(payload) ~= "table" then
		return
	end
	state.payload = payload

	local deployed = payload.deployed == true or player:GetAttribute(ATTR.Deployed) == true
	if ui then
		ui.Enabled = not deployed
	end
	local hud = getPlayerGui() and getPlayerGui():FindFirstChild(UI.Hud)
	if hud then
		hud.Enabled = deployed
	end

	rebuildRoomList()
	rebuildSquad()

	local endings = payload.endings or { found = 0, total = GameConfig.Endings.Total }
	if parts.subtitle and parts.subtitle:IsA("TextLabel") then
		parts.subtitle.Text = string.format("Отряд 1–4 бойца · концовок открыто %d / %d", endings.found or 0, endings.total or 5)
	end

	if payload.roomId then
		local visibilityName = payload.visibility == "password" and "ПО КОДУ" or (payload.visibility == "friends" and "ДРУЗЬЯ" or "ПУБЛИЧНАЯ")
		setStatus(string.format("Комната %s · %s · %s", payload.roomId, visibilityName, payload.isHost and "ты хозяин" or "ты в отряде"))
	else
		setStatus(payload.status ~= "" and payload.status or "Создай отряд или войди в чужой")
	end
	if payload.status and payload.status ~= "" then
		setStatus(payload.status)
	end

	if parts.start then
		parts.start.Text = payload.isHost and "ВЫСАДКА В ТУННЕЛИ" or "ЖДЁМ ХОЗЯИНА"
		parts.start.BackgroundColor3 = payload.isHost and Color3.fromRGB(60, 44, 28) or Color3.fromRGB(34, 34, 30)
	end
end

-- ===========================================================================
-- КНОПКИ
-- ===========================================================================
local function bindUi()
	if not parts.create then
		return
	end

	parts.create.MouseButton1Click:Connect(function()
		click()
		local visibility = state.visibility
		local password = parts.password and parts.password.Text or ""
		Net.Event("LobbyAction"):FireServer("create", visibility, password)
	end)

	parts.visibility.MouseButton1Click:Connect(function()
		click()
		local order = { "public", "friends", "password" }
		local index = table.find(order, state.visibility) or 1
		state.visibility = order[(index % #order) + 1]
		local names = { public = "ПУБЛИЧНАЯ", friends = "ДРУЗЬЯ", password = "ПО КОДУ" }
		parts.visibility.Text = names[state.visibility]
		if state.payload and state.payload.roomId then
			Net.Event("LobbyAction"):FireServer("visibility", state.visibility, parts.password and parts.password.Text or "")
		end
	end)

	parts.friends.MouseButton1Click:Connect(function()
		click()
		state.visibility = "friends"
		if parts.visibility then
			parts.visibility.Text = "ДРУЗЬЯ"
		end
		Net.Event("LobbyAction"):FireServer("create", "friends", nil)
	end)

	parts.refresh.MouseButton1Click:Connect(function()
		click()
		Net.Event("LobbyAction"):FireServer("refresh", nil, nil)
	end)

	parts.findPassword.MouseButton1Click:Connect(function()
		click()
		local code = parts.password and parts.password.Text or ""
		if not tostring(code):match("^%d%d%d%d$") then
			setStatus("Код комнаты — ровно 4 цифры")
			return
		end
		Net.Event("LobbyAction"):FireServer("joincode", code, nil)
	end)

	parts.start.MouseButton1Click:Connect(function()
		click()
		if os.clock() - state.lastStart < 1.5 then
			return
		end
		state.lastStart = os.clock()
		Net.Event("LobbyAction"):FireServer("start", nil, nil)
	end)

	parts.leave.MouseButton1Click:Connect(function()
		click()
		Net.Event("LobbyAction"):FireServer("leave", nil, nil)
	end)

	if parts.password and parts.password:IsA("TextBox") then
		parts.password:GetPropertyChangedSignal("Text"):Connect(function()
			local digits = string.gsub(parts.password.Text, "%D", "")
			digits = string.sub(digits, 1, GameConfig.Session.PasswordDigits)
			if digits ~= parts.password.Text then
				parts.password.Text = digits
			end
		end)
	end

	-- Слоты: клик по слоту меняет роль (1..4).
	if parts.squadBar then
		for slot = 1, GameConfig.Session.MaxSquad do
			local label = parts.squadBar:FindFirstChild("Slot_" .. slot)
			if label and label:IsA("TextLabel") then
				label.Active = true
				label.InputBegan:Connect(function(input)
					if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
						click()
						Net.Event("LobbyAction"):FireServer("role", slot, nil)
					end
				end)
			end
		end
	end
end

-- ===========================================================================
-- СОБЫТИЯ
-- ===========================================================================
Net.OnEvent("LobbyState", function(payload)
	applyPayload(payload)
end)

player:GetAttributeChangedSignal(ATTR.Deployed):Connect(function()
	local deployed = player:GetAttribute(ATTR.Deployed) == true
	if ui then
		ui.Enabled = not deployed
	end
	local hud = getPlayerGui() and getPlayerGui():FindFirstChild(UI.Hud)
	if hud then
		hud.Enabled = deployed
	end
	if not deployed then
		Net.Event("LobbyAction"):FireServer("refresh", nil, nil)
	end
end)

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end
	if input.KeyCode == Enum.KeyCode.Escape then
		if parts.password and parts.password:IsA("TextBox") then
			parts.password:ReleaseFocus()
		end
	end
end)

-- ===========================================================================
-- ИНИЦИАЛИЗАЦИЯ
-- ===========================================================================
if not cacheUi() then
	local playerGui = player:WaitForChild("PlayerGui")
	playerGui.ChildAdded:Connect(function()
		task.wait(0.15)
		if cacheUi() then
			bindUi()
			Net.Event("LobbyAction"):FireServer("refresh", nil, nil)
		end
	end)
else
	bindUi()
	Net.Event("LobbyAction"):FireServer("refresh", nil, nil)
end

task.defer(function()
	local deployed = player:GetAttribute(ATTR.Deployed) == true
	if ui then
		ui.Enabled = not deployed
	end
	setStatus("Подключение к лагерю…")
end)
