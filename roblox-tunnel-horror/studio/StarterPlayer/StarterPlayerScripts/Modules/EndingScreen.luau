--!strict
--[[
	EndingScreen — финальный экран этапа 5 (StarterGui/EndingScreenUI).

	Куда положить: StarterPlayer/StarterPlayerScripts/ClientBootstrap/Modules/EndingScreen  (ModuleScript)

	Сервер (EndingService) присылает Remotes/TriggerEnding с готовым текстом концовки,
	статистикой команды и прогрессом «открыто N/5». Клиент только показывает:
		• EndingIndexLabel / EndingTitle / Divider / EndingDescription — текст концовки;
		• StatsFrame — кто сколько убил, умер и сколько жизней осталось;
		• ProgressLabel — прогресс открытых концовок (по данным DataStore с сервера);
		• BadgeNotice — плашка «НОВАЯ КОНЦОВКА» для впервые увиденной;
		• ReturnToLobbyButton — просит сервер не ждать таймер и вернуть команду в лобби.

	Тексты концовок не дублируются в коде: они лежат в
	StarterGui/EndingScreenUI/EndingsData/Ending_1..5 (Title/Description), сервер их и читает.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared:WaitForChild("Net"))

local Modules = script.Parent
local SoundManager = require(Modules:WaitForChild("SoundManager"))

local EndingScreen = {}

local COLORS = {
	paper = Color3.fromRGB(228, 220, 196),
	khaki = Color3.fromRGB(168, 160, 128),
	blood = Color3.fromRGB(168, 34, 26),
	gold = Color3.fromRGB(216, 176, 60),
	done = Color3.fromRGB(140, 196, 120),
}

type Elements = {
	host: ScreenGui?,
	index: TextLabel?,
	title: TextLabel?,
	divider: Frame?,
	description: TextLabel?,
	survivors: TextLabel?,
	time: TextLabel?,
	marks: TextLabel?,
	badge: Frame?,
	badgeLabel: TextLabel?,
	progress: TextLabel?,
	button: TextButton?,
}

local E: Elements = {
	host = nil,
	index = nil,
	title = nil,
	divider = nil,
	description = nil,
	survivors = nil,
	time = nil,
	marks = nil,
	badge = nil,
	badgeLabel = nil,
	progress = nil,
	button = nil,
}

local visible = false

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

-- Запасной вариант, если игрок удалил EndingScreenUI из StarterGui.
local function build(playerGui: PlayerGui): ScreenGui
	local screen = create("ScreenGui", {
		Name = "EndingScreenUI",
		ResetOnSpawn = false,
		IgnoreGuiInset = true,
		DisplayOrder = 60,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
		Enabled = false,
	}, playerGui) :: ScreenGui

	local back = create("Frame", {
		Name = "Background",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = Color3.fromRGB(6, 6, 5),
		BackgroundTransparency = 0.12,
		BorderSizePixel = 0,
	}, screen) :: Frame

	local function text(name: string, content: string, position: UDim2, size: UDim2, textSize: number, color: Color3): TextLabel
		return create("TextLabel", {
			Name = name,
			Text = content,
			Position = position,
			Size = size,
			BackgroundTransparency = 1,
			BorderSizePixel = 0,
			Font = Enum.Font.SpecialElite,
			TextSize = textSize,
			TextColor3 = color,
			TextWrapped = true,
			TextXAlignment = Enum.TextXAlignment.Center,
		}, back) :: TextLabel
	end

	text("EndingIndexLabel", "КОНЦОВКА", UDim2.new(0, 0, 0.12, 0), UDim2.new(1, 0, 0, 20), 16, COLORS.khaki)
	text("EndingTitle", "", UDim2.new(0, 0, 0.16, 0), UDim2.new(1, 0, 0, 58), 44, COLORS.paper)
	create("Frame", {
		Name = "Divider",
		Position = UDim2.new(0.35, 0, 0.27, 0),
		Size = UDim2.new(0.3, 0, 0, 2),
		BackgroundColor3 = COLORS.blood,
		BorderSizePixel = 0,
	}, back)
	text("EndingDescription", "", UDim2.new(0.15, 0, 0.3, 0), UDim2.new(0.7, 0, 0.16, 0), 19, COLORS.paper)

	local stats = create("Frame", {
		Name = "StatsFrame",
		Position = UDim2.new(0.25, 0, 0.48, 0),
		Size = UDim2.new(0.5, 0, 0.2, 0),
		BackgroundColor3 = Color3.fromRGB(14, 14, 12),
		BackgroundTransparency = 0.25,
		BorderSizePixel = 0,
	}, back) :: Frame
	create("UIListLayout", { Padding = UDim.new(0, 2), SortOrder = Enum.SortOrder.LayoutOrder }, stats)
	create("UIPadding", { PaddingTop = UDim.new(0, 6), PaddingLeft = UDim.new(0, 10) }, stats)
	local function statLine(name: string, order: number): TextLabel
		local line = text(name, "", UDim2.new(0, 0, 0, 0), UDim2.new(1, -16, 0, 20), 14, COLORS.paper)
		line.LayoutOrder = order
		line.TextXAlignment = Enum.TextXAlignment.Left
		line.TextScaled = false
		return line
	end
	statLine("Stat_Survivors", 1)
	statLine("Stat_Time", 2)
	statLine("Stat_Marks", 3)

	local badge = create("Frame", {
		Name = "BadgeNotice",
		Position = UDim2.new(0, 0, 0.7, 0),
		Size = UDim2.new(1, 0, 0, 26),
		BackgroundTransparency = 1,
		Visible = false,
	}, back) :: Frame
	text("BadgeLabel", "НОВАЯ КОНЦОВКА", UDim2.new(0, 0, 0, 0), UDim2.new(1, 0, 1, 0), 18, COLORS.gold).Parent = badge
	text("ProgressLabel", "ОТКРЫТО КОНЦОВОК: 0/5", UDim2.new(0, 0, 0.75, 0), UDim2.new(1, 0, 0, 20), 15, COLORS.khaki)

	local button = create("TextButton", {
		Name = "ReturnToLobbyButton",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.new(0.5, 0, 0.84, 0),
		Size = UDim2.fromOffset(240, 44),
		BackgroundColor3 = Color3.fromRGB(86, 90, 54),
		BorderSizePixel = 0,
		Font = Enum.Font.SpecialElite,
		TextSize = 20,
		TextColor3 = COLORS.paper,
		Text = "ВЕРНУТЬСЯ В ЛОББИ",
	}, back) :: TextButton
	create("UIStroke", { Color = COLORS.khaki, Thickness = 1, Transparency = 0.4 }, button)

	return screen
end

local function survivorLine(rows: { any }): string
	local names: { string } = {}
	local fallen = 0
	for _, row in ipairs(rows) do
		if row.alive == true then
			table.insert(names, tostring(row.name or "Игрок"))
		else
			fallen += 1
		end
	end
	if #names == 0 then
		return "ВЫЖИВШИХ НЕТ — туннели забрали всех"
	end
	return "ВЫЖИЛИ: " .. table.concat(names, ", ") .. (if fallen > 0 then ("   ·   ПОГИБЛО: " .. fallen) else "")
end

local function totalsLine(rows: { any }): string
	local kills = 0
	local deaths = 0
	for _, row in ipairs(rows) do
		kills += tonumber(row.kills) or 0
		deaths += tonumber(row.deaths) or 0
	end
	return "УБИЙСТВА: " .. kills .. "   ·   СМЕРТИ: " .. deaths
end

local function setVisible(on: boolean): ()
	local host = E.host
	if host == nil then
		return
	end
	visible = on
	host.Enabled = on
end

function EndingScreen.show(payload: { [string]: any }): ()
	if not visible then
		setVisible(true)
	end

	local endingId = tonumber(payload.endingId) or 0
	local title = tostring(payload.title or "Финал")
	local description = tostring(payload.description or "")
	local progress = tostring(payload.progress or "0/5")
	local elapsed = tonumber(payload.elapsed) or 0
	local minutes = math.floor(elapsed / 60)
	local seconds = math.floor(elapsed % 60)

	if E.index ~= nil then
		E.index.Text = if endingId > 0 then ("КОНЦОВКА " .. endingId .. " ИЗ 5") else "ФИНАЛ ВЫЛАЗКИ"
	end
	if E.title ~= nil then
		E.title.Text = string.upper(title)
	end
	if E.description ~= nil then
		E.description.Text = description
	end
	if E.progress ~= nil then
		E.progress.Text = "ОТКРЫТО КОНЦОВОК: " .. progress
	end

	local rows: { any } = if typeof(payload.stats) == "table" then payload.stats :: { any } else {}
	if E.survivors ~= nil then
		E.survivors.Text = survivorLine(rows)
	end
	if E.time ~= nil then
		E.time.Text = "ВРЕМЯ В ТУННЕЛЯХ: " .. minutes .. ":" .. string.format("%02d", seconds)
	end
	if E.marks ~= nil then
		E.marks.Text = totalsLine(rows)
	end

	local badge = E.badge
	if badge ~= nil then
		badge.Visible = true
		local badgeLabel = E.badgeLabel
		if badgeLabel ~= nil then
			badgeLabel.Text = if endingId > 0 then "НОВАЯ КОНЦОВКА ОТКРЫТА" else "КОМАНДА ПОГИБЛА"
			badgeLabel.TextColor3 = if endingId > 0 then COLORS.gold else COLORS.blood
		end
	end

	-- атмосфера: экран концовки глушит мир и играет финальный стингер
	SoundManager.duck(4)
	if endingId == 5 then
		SoundManager.stinger("Scare_Ending5Stinger", 1)
	end
end

local function requestReturn(): ()
	Net.lobbyAction():FireServer({ action = "returnFromEnding" })
	if E.button ~= nil then
		E.button.Text = "ВОЗВРАЩАЕМСЯ…"
		E.button.AutoButtonColor = false
	end
end

local function bind(playerGui: PlayerGui): ()
	local host = playerGui:FindFirstChild("EndingScreenUI")
	if host == nil then
		host = playerGui:WaitForChild("EndingScreenUI", 5)
	end
	if host == nil or not host:IsA("ScreenGui") then
		host = build(playerGui)
	end
	E.host = host :: ScreenGui
	E.index = find(host, "EndingIndexLabel") :: TextLabel?
	E.title = find(host, "EndingTitle") :: TextLabel?
	E.divider = find(host, "Divider") :: Frame?
	E.description = find(host, "EndingDescription") :: TextLabel?
	local statsFrame = find(host, "StatsFrame")
	if statsFrame ~= nil then
		E.survivors = find(statsFrame, "Stat_Survivors") :: TextLabel?
		E.time = find(statsFrame, "Stat_Time") :: TextLabel?
		E.marks = find(statsFrame, "Stat_Marks") :: TextLabel?
	end
	local badge = find(host, "BadgeNotice")
	if badge ~= nil and badge:IsA("Frame") then
		E.badge = badge
		local badgeLabel = badge:FindFirstChild("BadgeLabel", true)
		E.badgeLabel = if badgeLabel ~= nil and badgeLabel:IsA("TextLabel") then badgeLabel else nil
	end
	E.progress = find(host, "ProgressLabel") :: TextLabel?
	E.button = find(host, "ReturnToLobbyButton") :: TextButton?

	-- экран не должен висеть при спавне: показываем только по TriggerEnding
	local screen = host :: ScreenGui
	screen.Enabled = false

	local button = E.button
	if button ~= nil then
		button.Activated:Connect(requestReturn)
	end
end

function EndingScreen.hide(): ()
	setVisible(false)
	if E.button ~= nil then
		E.button.Text = "ВЕРНУТЬСЯ В ЛОББИ"
		E.button.AutoButtonColor = true
	end
end

function EndingScreen.init(): ()
	local player = Players.LocalPlayer
	local playerGui = player:WaitForChild("PlayerGui") :: PlayerGui
	bind(playerGui)

	Net.triggerEnding().OnClientEvent:Connect(function(payload: any)
		if typeof(payload) ~= "table" then
			return
		end
		EndingScreen.show(payload :: { [string]: any })
	end)

	-- как только сервер вернул всех в лобби (фаза Waiting), экран убираем
	Net.lobbyAction().OnClientEvent:Connect(function(payload: any)
		if typeof(payload) ~= "table" then
			return
		end
		local data = payload :: { [string]: any }
		if data.kind ~= "state" then
			return
		end
		local snapshot = data.snapshot
		if typeof(snapshot) == "table" and (snapshot :: { [string]: any }).phase == "Waiting" and visible then
			EndingScreen.hide()
			SoundManager.setScene("Lobby")
		end
	end)

	print("[EndingScreen] готов: экран концовки, статистика команды, прогресс 0/5, кнопка возврата")
end

return EndingScreen
