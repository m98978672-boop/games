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
local peopleList = root:WaitForChild("PeopleList", 5)
local inviteBox = root:WaitForChild("InviteBox", 5)
local titleLabel = root:FindFirstChild("Title")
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

if inviteBox then
	local acceptBtn = inviteBox:FindFirstChild("Accept")
	local declineBtn = inviteBox:FindFirstChild("Decline")
	if acceptBtn then
		acceptBtn.MouseButton1Click:Connect(function()
			LobbyRequest:FireServer("AcceptInvite", acceptBtn:GetAttribute("InviteId"))
		end)
	end
	if declineBtn then
		declineBtn.MouseButton1Click:Connect(function()
			LobbyRequest:FireServer("DeclineInvite", declineBtn:GetAttribute("InviteId"))
		end)
	end
end

LobbyUpdate.OnClientEvent:Connect(function(data)
	if typeof(data) ~= "table" then return end
	yourRoom = data.yourRoom or 0
	if titleLabel then
		titleLabel.Text = "ОТРЯДЫ · ЛОББИ КУТИ " .. tostring(data.lobbyCount or 0) .. "/" .. tostring(data.lobbyMax or 30)
	end
	if inviteBox then
		local inv = data.invites and data.invites[1]
		inviteBox.Visible = inv ~= nil
		if inv then
			local txt = inviteBox:FindFirstChild("Text")
			if txt then txt.Text = inv.FromName .. ": «" .. inv.RoomName .. "»" end
			local acc = inviteBox:FindFirstChild("Accept")
			local dec = inviteBox:FindFirstChild("Decline")
			if acc then acc:SetAttribute("InviteId", inv.Id) end
			if dec then dec:SetAttribute("InviteId", inv.Id) end
		end
	end
	if peopleList then
		for _, child in ipairs(peopleList:GetChildren()) do
			if child:IsA("GuiObject") and not child:IsA("UIListLayout") then
				child:Destroy()
			end
		end
		local myRoomId = data.yourRoom or 0
		local head = root:FindFirstChild("PeopleHead")
		if head then
			if myRoomId == 0 then
				head.Text = "ЛЮДИ В ЛОББИ — клик по имени позвать в твой отряд (сначала создай отряд ↑)"
			elseif data.isLeader then
				head.Text = "Твой отряд: клик по человеку без отряда — пригласить, ✖ — кикнуть"
			else
				head.Text = "Твой отряд готов — в бой отправляет командир"
			end
		end
		for i, pl in ipairs(data.players or {}) do
			local mine = pl.UserId == player.UserId
			local inMyRoom = myRoomId ~= 0 and pl.InRoom == myRoomId
			local row = Instance.new("Frame")
			row.Name = "Person_" .. tostring(pl.UserId)
			row.Size = UDim2.new(1, -6, 0, 24)
			row.LayoutOrder = i
			row.BackgroundColor3 = inMyRoom and rgb(52, 46, 26) or rgb(30, 28, 18)
			row.BackgroundTransparency = 0.25
			row.BorderSizePixel = 0
			local nameBtn = Instance.new("TextButton")
			nameBtn.Size = UDim2.new(1, -38, 1, 0)
			nameBtn.BackgroundTransparency = 1
			nameBtn.BorderSizePixel = 0
			nameBtn.TextColor3 = Color3.fromRGB(222, 212, 182)
			nameBtn.Font = Enum.Font.SpecialElite
			nameBtn.TextSize = 15
			nameBtn.TextXAlignment = Enum.TextXAlignment.Left
			local suffix = mine and " (ты)" or (inMyRoom and " · в твоём отряде" or (pl.InRoom and pl.InRoom ~= 0 and " · в чужом отряде" or " · без отряда"))
			nameBtn.Text = "  " .. (mine and "► " or "") .. pl.Name .. suffix
			nameBtn.Parent = row
			row.Parent = peopleList
			if not mine and not inMyRoom then
				nameBtn.MouseButton1Click:Connect(function()
					LobbyRequest:FireServer("Invite", pl.UserId)
					nameBtn.Text = "  " .. pl.Name .. " — приглашён ✔"
				end)
			end
			if data.isLeader and inMyRoom and not mine then
				local kickBtn = Instance.new("TextButton")
				kickBtn.Name = "Kick"
				kickBtn.Size = UDim2.fromOffset(34, 24)
				kickBtn.AnchorPoint = Vector2.new(1, 0)
				kickBtn.Position = UDim2.new(1, -2, 0, 0)
				kickBtn.BackgroundColor3 = rgb(122, 46, 36)
				kickBtn.BackgroundTransparency = 0.15
				kickBtn.BorderSizePixel = 0
				kickBtn.Text = "✖"
				kickBtn.TextColor3 = Color3.fromRGB(255, 226, 200)
				kickBtn.Font = Enum.Font.GothamBold
				kickBtn.TextSize = 15
				kickBtn.Parent = row
				kickBtn.MouseButton1Click:Connect(function()
					LobbyRequest:FireServer("Kick", pl.UserId)
				end)
			end
		end
	end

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
