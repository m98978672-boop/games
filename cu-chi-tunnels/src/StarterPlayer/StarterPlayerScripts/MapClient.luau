--!nonstrict
--[[
	MapClient — бумажная карта штаба, кислород, экран концовки, задачи отряда.
	Путь в Explorer: StarterPlayer/StarterPlayerScripts/MapClient (LocalScript)

	Что рисует:
	* OldMapOverlay: настоящую схему сгенерированных туннелей (не картинку!).
	  Данные берутся из ReplicatedStorage/RoundState/MapGraph (JSON от
	  MapGenerator) и, если JSON пуст, — напрямую обходом Workspace/Map_Generated;
	* три вкладки-яруса (Y 1/2/3), метку Exit_True, комнаты HQ/Склад/Медпункт и
	  собственную точку «ты здесь» (обновляется, пока карта открыта);
	* HorrorHUD/OxygenFrame — баллон кислорода в затопленном ярусе;
	* EndingScreenUI — финальный экран с названием концовки и номером X / 5;
	* подводный звук и синий оттенок, когда атрибут InWater = true.

	Ничего не ломает в уже существующем интерфейсе: все элементы находит по
	именам из GameConfig.Ui, новые создаёт только внутри MapCanvas и HorrorHUD.
]]

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local player = Players.LocalPlayer
local ATTR = GameConfig.Attributes
local UI = GameConfig.Ui
local T = GameConfig.Tunnel

local state = {
	sector = 1,
	graph = nil,
	canvas = nil,
	layer = nil,
	caption = nil,
	tabs = {},
	dot = nil,
	lastDraw = 0,
}

local screens = {}

-- ===========================================================================
-- ПОИСК ЭЛЕМЕНТОВ
-- ===========================================================================
local function playerGui()
	return player:FindFirstChildOfClass("PlayerGui")
end

local function cacheScreens()
	local gui = playerGui()
	if not gui then
		return false
	end
	screens.hud = gui:FindFirstChild(UI.Hud)
	screens.overlay = gui:FindFirstChild(UI.MapOverlay)
	screens.ending = gui:FindFirstChild(UI.Ending)

	if screens.overlay then
		local paper = screens.overlay:FindFirstChild("Paper", true)
		state.canvas = paper and paper:FindFirstChild("MapCanvas", true)
		local tabBar = paper and paper:FindFirstChild("TabBar", true)
		if tabBar then
			for index = 1, 3 do
				state.tabs[index] = tabBar:FindFirstChild("Tab_" .. index)
			end
		end
		if state.canvas then
			if not state.layer or not state.layer.Parent then
				state.layer = Instance.new("Frame")
				state.layer.Name = "Layer"
				state.layer.Size = UDim2.fromScale(1, 1)
				state.layer.BackgroundTransparency = 1
				state.layer.BorderSizePixel = 0
				state.layer.ClipsDescendants = true
				state.layer.Parent = state.canvas
			end
			if not state.caption or not state.caption.Parent then
				local caption = Instance.new("TextLabel")
				caption.Name = "SectorCaption"
				caption.AnchorPoint = Vector2.new(0, 1)
				caption.Position = UDim2.new(0, 4, 1, -2)
				caption.Size = UDim2.new(1, -8, 0, 16)
				caption.BackgroundTransparency = 1
				caption.Font = Enum.Font.Code
				caption.TextSize = 12
				caption.TextColor3 = Color3.fromRGB(46, 38, 26)
				caption.TextXAlignment = Enum.TextXAlignment.Left
				caption.Text = ""
				caption.Parent = state.canvas
				state.caption = caption
			end
			if not state.dot or not state.dot.Parent then
				local dot = Instance.new("Frame")
				dot.Name = "YouAreHere"
				dot.AnchorPoint = Vector2.new(0.5, 0.5)
				dot.Size = UDim2.fromOffset(8, 8)
				dot.BackgroundColor3 = Color3.fromRGB(140, 24, 18)
				dot.BorderSizePixel = 0
				dot.Visible = false
				dot.ZIndex = 5
				dot.Parent = state.canvas
				local corner = Instance.new("UICorner")
				corner.CornerRadius = UDim.new(0.5, 0)
				corner.Parent = dot
				state.dot = dot
			end
		end
	end

	if screens.hud then
		local oxygenFrame = screens.hud:FindFirstChild("OxygenFrame")
		local oxygenLabel = screens.hud:FindFirstChild("OxygenLabel")
		local objective = screens.hud:FindFirstChild("ObjectiveLabel")
		if not objective then
			local label = Instance.new("TextLabel")
			label.Name = "ObjectiveLabel"
			label.AnchorPoint = Vector2.new(1, 0)
			label.Position = UDim2.new(1, -18, 0, 16)
			label.Size = UDim2.fromOffset(420, 20)
			label.BackgroundTransparency = 1
			label.Font = Enum.Font.Code
			label.TextSize = 14
			label.TextXAlignment = Enum.TextXAlignment.Right
			label.TextColor3 = Color3.fromRGB(198, 188, 156)
			label.Text = ""
			label.Parent = screens.hud
			local stroke = Instance.new("UIStroke")
			stroke.Thickness = 1.4
			stroke.Color = Color3.fromRGB(8, 8, 8)
			stroke.Parent = label
		end
		screens.oxygenFrame = oxygenFrame
		screens.oxygenLabel = oxygenLabel
	end
	return true
end

-- ===========================================================================
-- ДАННЫЕ КАРТЫ
-- ===========================================================================
local function readGraphJson()
	local roundState = ReplicatedStorage:FindFirstChild("RoundState")
	local value = roundState and roundState:FindFirstChild("MapGraph")
	if not value or not value:IsA("StringValue") then
		return nil
	end
	if value.Value == nil or value.Value == "" or value.Value == "{}" then
		return nil
	end
	local ok, decoded = pcall(function()
		return HttpService:JSONDecode(value.Value)
	end)
	if ok and type(decoded) == "table" and decoded.sectors then
		return decoded
	end
	return nil
end

--- Резервный путь: строим схему прямо по сгенерированным моделям в Workspace.
local function graphFromWorkspace()
	local generated = Workspace:FindFirstChild("Map_Generated")
	if not generated then
		return nil
	end
	local graph = { sectors = {}, objectives = { exits = {} } }
	for sector = 1, 3 do
		local folder = generated:FindFirstChild("Sector_" .. sector)
		local rooms = {}
		if folder then
			for _, model in ipairs(folder:GetChildren()) do
				if model:IsA("Model") then
					local cf, size = model:GetBoundingBox()
					table.insert(rooms, {
						n = model.Name,
						x = cf.Position.X,
						y = cf.Position.Y,
						z = cf.Position.Z,
						w = size.X,
						d = size.Z,
						t = model:GetAttribute("PrefabType") or "Room",
					})
				end
			end
		end
		graph.sectors[sector] = { rooms = rooms }
	end

	for _, descendant in ipairs(generated:GetDescendants()) do
		if descendant.Name == "Exit_True" and descendant:IsA("BasePart") then
			graph.objectives.exits.exitTrue = {
				x = descendant.Position.X,
				y = descendant.Position.Y,
				z = descendant.Position.Z,
			}
		end
	end
	return graph
end

-- ===========================================================================
-- РИСОВАНИЕ
-- ===========================================================================
local TYPE_COLORS = {
	corridor = Color3.fromRGB(120, 108, 78),
	corner = Color3.fromRGB(104, 92, 66),
	crawl = Color3.fromRGB(96, 88, 70),
	room = Color3.fromRGB(148, 132, 96),
	deadend = Color3.fromRGB(88, 80, 60),
	exit = Color3.fromRGB(74, 96, 62),
	Transition = Color3.fromRGB(112, 96, 70),
	Chamber = Color3.fromRGB(112, 96, 70),
	Corridor = Color3.fromRGB(120, 108, 78),
	Crawl = Color3.fromRGB(96, 88, 70),
	Room = Color3.fromRGB(148, 132, 96),
}

local ROOM_LABELS = {
	Room_HQ = "ШТАБ",
	Room_Warehouse = "СКЛАД",
	Room_Medbay = "МЕДПУНКТ",
	Room_Torture = "ДОПРОС",
	Room_DeepSector = "ГЛУБОКИЙ",
	Room_Barracks = "КАЗАРМА",
	Room_Radio = "РАДИО",
	Room_Collapse = "ОБВАЛ",
	SecretAltarRoom = "АЛТАРЬ",
	Exit_True = "ВЫХОД",
	Exit_False = "?",
}

local function shortLabel(name)
	for key, label in pairs(ROOM_LABELS) do
		if name:find(key) then
			return label
		end
	end
	return nil
end

local function clearLayer()
	if not state.layer then
		return
	end
	for _, child in ipairs(state.layer:GetChildren()) do
		if child:IsA("Frame") or child:IsA("TextLabel") then
			child:Destroy()
		end
	end
end

local function drawSector(sector)
	if not state.canvas or not state.layer then
		return
	end
	clearLayer()

	local graph = state.graph
	local sectorData = graph and graph.sectors and graph.sectors[sector]
	local rooms = sectorData and sectorData.rooms or {}
	if #rooms == 0 then
		if state.caption then
			state.caption.Text = "ЯРУС " .. sector .. ": данных нет — найдите карту в штабе"
		end
		return
	end

	local minX, maxX, minZ, maxZ = math.huge, -math.huge, math.huge, -math.huge
	for _, room in ipairs(rooms) do
		local hw, hd = (room.w or 6) / 2, (room.d or 6) / 2
		minX = math.min(minX, room.x - hw)
		maxX = math.max(maxX, room.x + hw)
		minZ = math.min(minZ, room.z - hd)
		maxZ = math.max(maxZ, room.z + hd)
	end

	local size = state.canvas.AbsoluteSize
	local width = math.max(size.X, 200)
	local height = math.max(size.Y, 160)
	local spanX = math.max(maxX - minX, 1)
	local spanZ = math.max(maxZ - minZ, 1)
	local scale = math.min((width - 18) / spanX, (height - 26) / spanZ)

	local function toOffset(x, z)
		return (x - minX) * scale + 9, (z - minZ) * scale + 6
	end

	for _, room in ipairs(rooms) do
		local roomWidth = math.max((room.w or 6) * scale, 3)
		local roomHeight = math.max((room.d or 6) * scale, 3)
		local x, z = toOffset(room.x - (room.w or 6) / 2, room.z - (room.d or 6) / 2)

		local frame = Instance.new("Frame")
		frame.Name = "Room_" .. tostring(room.n)
		frame.Position = UDim2.fromOffset(x, z)
		frame.Size = UDim2.fromOffset(roomWidth, roomHeight)
		frame.BackgroundColor3 = TYPE_COLORS[room.t or "corridor"] or TYPE_COLORS.corridor
		frame.BorderSizePixel = 0
		frame.BackgroundTransparency = 0.15
		frame.ZIndex = 2
		frame.Parent = state.layer

		local stroke = Instance.new("UIStroke")
		stroke.Thickness = 1
		stroke.Color = Color3.fromRGB(52, 44, 30)
		stroke.Transparency = 0.35
		stroke.Parent = frame

		local label = shortLabel(room.n)
		if label and roomWidth > 26 and roomHeight > 12 then
			local text = Instance.new("TextLabel")
			text.Size = UDim2.fromScale(1, 1)
			text.BackgroundTransparency = 1
			text.Font = Enum.Font.Code
			text.TextSize = 10
			text.TextColor3 = Color3.fromRGB(42, 34, 24)
			text.Text = label
			text.ZIndex = 3
			text.Parent = frame
		end
	end

	-- Метка истинного выхода (только на своём ярусе).
	local exits = graph and graph.objectives and graph.objectives.exits
	local exitTrue = exits and exits.exitTrue
	if exitTrue then
		local exitY = exitTrue.y or 0
		local sectorFloor = T.SectorY[sector] or 0
		if math.abs(exitY - sectorFloor) < 20 then
			local x, z = toOffset(exitTrue.x, exitTrue.z)
			local marker = Instance.new("Frame")
			marker.Name = "ExitMarker"
			marker.AnchorPoint = Vector2.new(0.5, 0.5)
			marker.Position = UDim2.fromOffset(x, z)
			marker.Size = UDim2.fromOffset(12, 12)
			marker.BackgroundColor3 = Color3.fromRGB(64, 108, 58)
			marker.BorderSizePixel = 0
			marker.ZIndex = 6
			marker.Parent = state.layer
			local stroke = Instance.new("UIStroke")
			stroke.Thickness = 1.6
			stroke.Color = Color3.fromRGB(28, 46, 24)
			stroke.Parent = marker
		end
	end

	if state.caption then
		local name = GameConfig.GetSectorName(sector)
		state.caption.Text = string.format("ЯРУС %d · %s · глубина %d", sector, name, math.floor(T.SectorY[sector] or 0))
	end
end

local function updateTabs()
	for index, tab in pairs(state.tabs) do
		if tab and tab:IsA("TextButton") then
			if index == state.sector then
				tab.BackgroundColor3 = Color3.fromRGB(206, 190, 152)
				tab.TextColor3 = Color3.fromRGB(28, 24, 18)
				tab.Font = Enum.Font.Code
			else
				tab.BackgroundColor3 = Color3.fromRGB(168, 152, 118)
				tab.TextColor3 = Color3.fromRGB(58, 48, 34)
			end
		end
	end
end

local function updateDot()
	if not state.canvas or not state.dot or not state.layer then
		return
	end
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	local graph = state.graph
	local sectorData = graph and graph.sectors and graph.sectors[state.sector]
	if not root or not sectorData or #sectorData.rooms == 0 or not screens.overlay or not screens.overlay.Enabled then
		if state.dot then
			state.dot.Visible = false
		end
		return
	end

	local rooms = sectorData.rooms
	local minX, maxX, minZ, maxZ = math.huge, -math.huge, math.huge, -math.huge
	for _, room in ipairs(rooms) do
		local hw, hd = (room.w or 6) / 2, (room.d or 6) / 2
		minX = math.min(minX, room.x - hw)
		maxX = math.max(maxX, room.x + hw)
		minZ = math.min(minZ, room.z - hd)
		maxZ = math.max(maxZ, room.z + hd)
	end
	local size = state.canvas.AbsoluteSize
	local spanX = math.max(maxX - minX, 1)
	local spanZ = math.max(maxZ - minZ, 1)
	local scale = math.min((math.max(size.X, 200) - 18) / spanX, (math.max(size.Y, 160) - 26) / spanZ)
	local position = root.Position
	local onThisLevel = math.abs(position.Y - (T.SectorY[state.sector] or position.Y)) < 22
	state.dot.Visible = onThisLevel
	if onThisLevel then
		state.dot.Position = UDim2.fromOffset((position.X - minX) * scale + 9, (position.Z - minZ) * scale + 6)
	end
end

local function redraw()
	if not state.graph then
		state.graph = readGraphJson() or graphFromWorkspace()
	end
	drawSector(state.sector)
	updateTabs()
	updateDot()
end

-- ===========================================================================
-- ВКЛАДКИ И КНОПКА ЗАКРЫТИЯ
-- ===========================================================================
local function bindOverlay()
	if not screens.overlay then
		return
	end
	for index, tab in pairs(state.tabs) do
		if tab and tab:IsA("TextButton") and not tab:GetAttribute("Bound") then
			tab:SetAttribute("Bound", true)
			tab.MouseButton1Click:Connect(function()
				state.sector = index
				AudioManager.PlayUI("UiClick")
				redraw()
			end)
		end
	end
	screens.overlay:GetPropertyChangedSignal("Enabled"):Connect(function()
		if screens.overlay.Enabled then
			state.sector = player:GetAttribute(ATTR.Sector) or state.sector
			state.graph = state.graph or readGraphJson() or graphFromWorkspace()
			redraw()
		end
	end)

	local close = screens.overlay:FindFirstChild("Btn_Close", true)
	if close and close:IsA("TextButton") and not close:GetAttribute("Bound") then
		close:SetAttribute("Bound", true)
		close.MouseButton1Click:Connect(function()
			screens.overlay.Enabled = false
			player:SetAttribute(ATTR.UIOpen, "")
			AudioManager.PlayUI("MapClose")
		end)
	end
end

-- ===========================================================================
-- КИСЛОРОД
-- ===========================================================================
local oxygenTick = 0
local function updateOxygenHud()
	if not screens.oxygenFrame or not screens.oxygenLabel then
		return
	end
	local oxygen = player:GetAttribute(ATTR.Oxygen) or 1
	local inWater = player:GetAttribute(ATTR.InWater) == true
	local sector = player:GetAttribute(ATTR.Sector) or 1
	local show = inWater or oxygen < 0.995 or (sector == 3 and player:GetAttribute(ATTR.Deployed) == true)
	screens.oxygenFrame.Visible = show
	screens.oxygenLabel.Visible = show

	local fill = screens.oxygenFrame:FindFirstChild("OxygenFill")
	if fill then
		fill.Size = UDim2.fromScale(math.clamp(oxygen, 0, 1), 1)
		local color = Color3.fromRGB(120, 190, 200)
		if oxygen < GameConfig.Round.LowOxygenThreshold then
			color = Color3.fromRGB(198, 92, 70)
		elseif oxygen < 0.6 then
			color = Color3.fromRGB(184, 176, 120)
		end
		fill.BackgroundColor3 = color
	end
	if screens.oxygenLabel then
		screens.oxygenLabel.Text = string.format("КИСЛОРОД %d%%", math.floor(oxygen * 100 + 0.5))
	end
end

local function bindOxygen()
	updateOxygenHud()
	player:GetAttributeChangedSignal(ATTR.Oxygen):Connect(updateOxygenHud)
	player:GetAttributeChangedSignal(ATTR.InWater):Connect(function()
		local inWater = player:GetAttribute(ATTR.InWater) == true
		AudioManager.SetUnderwater(inWater)
		updateOxygenHud()
	end)
	player:GetAttributeChangedSignal(ATTR.Sector):Connect(updateOxygenHud)
end

-- ===========================================================================
-- ЗАДАЧИ ОТРЯДА
-- ===========================================================================
Net.OnEvent("Objective", function(payload)
	if type(payload) ~= "table" or not screens.hud then
		return
	end
	local label = screens.hud:FindFirstChild("ObjectiveLabel")
	if label and label:IsA("TextLabel") then
		local text = tostring(payload.text or "")
		if payload.valvesTotal and payload.valves and payload.valvesTotal > 0 and payload.valves < payload.valvesTotal then
			text = string.format("%s  (вентили %d/%d)", text, payload.valves, payload.valvesTotal)
		end
		label.Text = text
	end
end)

-- ===========================================================================
-- ЭКРАН КОНЦОВКИ
-- ===========================================================================
local function showEnding(payload)
	if not screens.ending then
		return
	end
	local back = screens.ending:FindFirstChild("Back", true)
	local title = back and back:FindFirstChild("EndingTitle", true)
	local subtitle = back and back:FindFirstChild("EndingSubtitle", true)
	if title and title:IsA("TextLabel") then
		title.Text = string.format("КОНЦОВКА %d / %d\n%s", payload.number or 1, payload.total or 5, tostring(payload.title or ""))
	end
	if subtitle and subtitle:IsA("TextLabel") then
		subtitle.Text = tostring(payload.subtitle or "")
	end
	screens.ending.Enabled = true
	AudioManager.PlayUI("EndingSting")

	local button = back and back:FindFirstChild("Btn_Lobby", true)
	if button and button:IsA("TextButton") and not button:GetAttribute("Bound") then
		button:SetAttribute("Bound", true)
		button.MouseButton1Click:Connect(function()
			screens.ending.Enabled = false
			AudioManager.PlayUI("UiClick")
		end)
	end
end

Net.OnEvent("Ending", function(payload)
	if type(payload) ~= "table" then
		return
	end
	showEnding(payload)
end)

-- ===========================================================================
-- ДАННЫЕ КАРТЫ ОТ СЕРВЕРА
-- ===========================================================================
Net.OnEvent("MapData", function(payload)
	if type(payload) ~= "string" or payload == "" or payload == "{}" then
		return
	end
	local ok, decoded = pcall(function()
		return HttpService:JSONDecode(payload)
	end)
	if ok and type(decoded) == "table" and decoded.sectors then
		state.graph = decoded
		state.sector = player:GetAttribute(ATTR.Sector) or 1
		redraw()
	end
end)

-- ===========================================================================
-- ЦИКЛ
-- ===========================================================================
RunService.RenderStepped:Connect(function(dt)
	if not state.dot then
		return
	end
	if screens.overlay and screens.overlay.Enabled then
		updateDot()
	elseif state.dot.Visible then
		state.dot.Visible = false
	end

	oxygenTick += dt
	if oxygenTick >= 0.25 then
		oxygenTick = 0
		updateOxygenHud()
	end
end)

-- ===========================================================================
-- ИНИЦИАЛИЗАЦИЯ
-- ===========================================================================
if not cacheScreens() then
	local gui = player:WaitForChild("PlayerGui")
	gui.ChildAdded:Connect(function()
		task.wait(0.2)
		if cacheScreens() then
			bindOverlay()
			bindOxygen()
			redraw()
		end
	end)
else
	bindOverlay()
	bindOxygen()
	redraw()
end

-- Новая карта = новая схема.
task.spawn(function()
	while true do
		task.wait(2)
		local roundState = ReplicatedStorage:FindFirstChild("RoundState")
		local value = roundState and roundState:FindFirstChild("MapGraph")
		if value and value:IsA("StringValue") then
			if value.Value ~= state.lastJson then
				state.lastJson = value.Value
				state.graph = nil
				if screens.overlay and screens.overlay.Enabled then
					redraw()
				end
			end
		end
	end
end)

player:GetAttributeChangedSignal(ATTR.Sector):Connect(function()
	state.sector = player:GetAttribute(ATTR.Sector) or state.sector
	if screens.overlay and screens.overlay.Enabled then
		redraw()
	end
end)

player:GetAttributeChangedSignal(ATTR.Deployed):Connect(function()
	if player:GetAttribute(ATTR.Deployed) ~= true and screens.ending then
		screens.ending.Enabled = false
	end
end)

warn("[MapClient] готов: схема туннелей, кислород, концовки")
