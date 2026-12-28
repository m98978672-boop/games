-- StarterPlayer/StarterPlayerScripts/LobbyClient (LocalScript)
-- Оживляет готовый StarterGui/LobbyUI из Command Bar сборщика: режимы отряда, пароль, размер,
-- список комнат (LobbyUpdate с сервера), создание/вход/старт. В высадке панель скрыта (атрибут Deployed).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui", 15)
local gui = playerGui and playerGui:WaitForChild("LobbyUI", 180)
if not gui then
	warn("[LobbyClient] Нет StarterGui/LobbyUI — сначала запусти Command Bar сборщик (01_CommandBar_Build)")
	return
end
local root = gui:WaitForChild("Root", 10)
if not root then
	warn("[LobbyClient] В LobbyUI нет Root — пересоберите мир через 01_CommandBar_Build")
	return
end

local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local LobbyRequest = Remotes:WaitForChild("LobbyRequest")
local LobbyUpdate = Remotes:WaitForChild("LobbyUpdate")

local modeButtons = {
	Public = root:WaitForChild("ModePublic", 5),
	Friends = root:WaitForChild("ModeFriends", 5),
	Password = root:WaitForChild("ModePassword", 5),
}
local passwordBox = root:WaitForChild("PasswordBox", 5)
local sizeButton = root:WaitForChild("SizeButton", 5)
local createButton = root:WaitForChild("Create", 5)
local listFrame = root:WaitForChild("RoomList", 5)
local startButton = root:WaitForChild("Start", 5)
local leaveButton = root:WaitForChild("Leave", 5)
if not (passwordBox and sizeButton and createButton and listFrame and startButton and leaveButton) then
	warn("[LobbyClient] В LobbyUI не хватает элементов — пересоберите мир через 01_CommandBar_Build")
	return
end

local ACTIVE = Color3.fromRGB(92, 74, 42)
local IDLE = Color3.fromRGB(52, 46, 32)
local mode = "Public"
local sizes = {4, 3, 2, 1}
local sizeIndex = 1
local yourRoom = 0

local function refreshMode()
	for name, btn in pairs(modeButtons) do
		if btn then btn.BackgroundColor3 = name == mode and ACTIVE or IDLE end
	end
	passwordBox.Visible = mode == "Password"
end

for name, btn in pairs(modeButtons) do
	if btn then
		btn.MouseButton1Click:Connect(function()
			mode = name
			refreshMode()
		end)
	end
end
refreshMode()

sizeButton.MouseButton1Click:Connect(function()
	sizeIndex = sizeIndex % #sizes + 1
	sizeButton.Text = "Мест: " .. sizes[sizeIndex]
end)

createButton.MouseButton1Click:Connect(function()
	local password = mode == "Password" and passwordBox.Text or ""
	LobbyRequest:FireServer("Create", mode, password, sizes[sizeIndex])
end)

startButton.MouseButton1Click:Connect(function()
	LobbyRequest:FireServer("Start")
end)

leaveButton.MouseButton1Click:Connect(function()
	LobbyRequest:FireServer("Leave")
end)

LobbyUpdate.OnClientEvent:Connect(function(data)
	if typeof(data) ~= "table" then return end
	yourRoom = data.yourRoom or 0

	if yourRoom ~= 0 then
		local label = "Отряд: " .. tostring(data.memberCount or 1) .. "/" .. tostring(data.maxSize or 4)
		startButton.Text = (data.isLeader and "НАЧАТЬ ВЫСАДКУ\n" or "Ждём командира\n") .. label
	else
		startButton.Text = "Начать высадку"
	end

	for _, child in ipairs(listFrame:GetChildren()) do
		if child:IsA("GuiObject") and not child:IsA("UIListLayout") then
			child:Destroy()
		end
	end

	local rooms = data.rooms or {}
	for i, room in ipairs(rooms) do
		local suffix = ""
		if room.HasPassword then suffix ..= " [пароль]" end
		if room.Visibility == "Friends" then suffix ..= " [друзья]" end
		local isMine = room.Id == yourRoom
		if isMine then suffix ..= " [ты]" end

		local row = Instance.new("TextButton")
		row.Name = "Room_" .. room.Id
		row.Size = UDim2.new(1, -6, 0, 34)
		row.LayoutOrder = i
		row.BackgroundColor3 = isMine and ACTIVE or IDLE
		row.BorderSizePixel = 0
		row.TextColor3 = Color3.fromRGB(230, 220, 190)
		row.Font = Enum.Font.SpecialElite
		row.TextSize = 17
		row.AutoButtonColor = not isMine
		row.Text = room.Name .. "  [" .. room.Count .. "/" .. room.Max .. "]" .. suffix
		row.Parent = listFrame

		if not isMine then
			local roomId = room.Id
			row.MouseButton1Click:Connect(function()
				LobbyRequest:FireServer("Join", roomId, passwordBox.Text)
			end)
		end
	end
end)

local function updateVisibility()
	gui.Enabled = player:GetAttribute("Deployed") ~= true
	if gui.Enabled then
		LobbyRequest:FireServer("List")
	end
end
player:GetAttributeChangedSignal("Deployed"):Connect(updateVisibility)
updateVisibility()

task.delay(1, function()
	LobbyRequest:FireServer("List")
end)

print("[LobbyClient] Готов: LobbyUI оживлён")
