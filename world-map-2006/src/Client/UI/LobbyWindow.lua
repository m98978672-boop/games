-- Окно лобби (раздел 19): список игроков, выбор цвета и стартового региона
-- (клик по карте), готовность, настройки хоста и кнопка старта.
-- Настройки сложности и тумана войны сохраняются сейчас, применяются
-- на этапах 5 и 8.

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local MapData = require(Shared:WaitForChild("MapData"))

local Style = require("./Style")

local LobbyWindow = {}
LobbyWindow.__index = LobbyWindow

export type Callbacks = {
	onColorIndex: (colorIndex: number) -> (),
	onReady: (ready: boolean) -> (),
	onSetting: (key: string, value: any) -> (),
	onStart: () -> (),
}

function LobbyWindow.new(playerGui: PlayerGui, callbacks: Callbacks)
	local self = setmetatable({}, LobbyWindow)
	self.callbacks = callbacks
	self.takenColors = {} :: { [number]: boolean }
	self.myColorIndex = 1
	local gui = playerGui:FindFirstChild("WorldMap2006Gui")
	assert(gui, "LobbyWindow требует ScreenGui WorldMap2006Gui (создаётся TopBar)")

	local panel, content = Style.makeWindow(gui, "ЛОББИ", UDim2.new(0, 470, 0, 442), nil)
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.new(0.5, 0, 0.52, 0)
	local sizeConstraint = Instance.new("UISizeConstraint")
	sizeConstraint.MinSize = Vector2.new(330, 340)
	sizeConstraint.MaxSize = Vector2.new(540, 500)
	sizeConstraint.Parent = panel
	self.panel = panel

	self.playersLabel = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 84), false, 13)
	self.statusLabel = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 18), true, 13)
	self.statusLabel.Position = UDim2.new(0, 0, 0, 86)

	-- Выбор цвета.
	local colorLabel = Style.makeLabel(content, "Мой цвет:", UDim2.new(0, 92, 0, 24), true, 14)
	colorLabel.Position = UDim2.new(0, 0, 0, 110)
	self.swatch = Instance.new("Frame")
	self.swatch.Name = "ColorSwatch"
	self.swatch.Size = UDim2.new(0, 34, 0, 24)
	self.swatch.Position = UDim2.new(0, 98, 0, 110)
	self.swatch.BorderSizePixel = 2
	self.swatch.BorderColor3 = BrickColor.new("Black").Color
	self.swatch.BackgroundColor3 = BrickColor.new("Bright red").Color
	self.swatch.Parent = content
	self.colorNameLabel = Style.makeLabel(content, "", UDim2.new(0, 130, 0, 24), false, 14)
	self.colorNameLabel.Position = UDim2.new(0, 138, 0, 110)
	local colorPrev = Style.makeButton(content, "<", UDim2.new(0, 40, 0, 26), function()
		self:cycleColor(-1)
	end)
	colorPrev.Position = UDim2.new(0, 276, 0, 110)
	local colorNext = Style.makeButton(content, ">", UDim2.new(0, 40, 0, 26), function()
		self:cycleColor(1)
	end)
	colorNext.Position = UDim2.new(0, 322, 0, 110)

	self.regionLabel = Style.makeLabel(content, "", UDim2.new(1, 0, 0, 20), true, 14)
	self.regionLabel.Position = UDim2.new(0, 0, 0, 142)

	self.readyButton = Style.makeButton(content, "Я готов", UDim2.new(0, 230, 0, 36), function()
		callbacks.onReady(not self.myReady)
	end)
	self.readyButton.Position = UDim2.new(0, 0, 0, 166)
	self.myReady = false

	-- Настройки хоста.
	self.hostFrame = Instance.new("Frame")
	self.hostFrame.Name = "HostSettings"
	self.hostFrame.Size = UDim2.new(1, 0, 0, 126)
	self.hostFrame.Position = UDim2.new(0, 0, 0, 210)
	self.hostFrame.BackgroundTransparency = 1
	self.hostFrame.Parent = content

	local function settingRow(rowIndex: number, title: string, onCycle: () -> ()): TextLabel
		local y = (rowIndex - 1) * 26
		local label = Style.makeLabel(self.hostFrame, title, UDim2.new(0, 170, 0, 24), true, 13)
		label.Position = UDim2.new(0, 0, 0, y)
		local value = Style.makeLabel(self.hostFrame, "", UDim2.new(0, 180, 0, 24), false, 13)
		value.Position = UDim2.new(0, 176, 0, y)
		local button = Style.makeButton(self.hostFrame, "Сменить", UDim2.new(0, 90, 0, 24), onCycle)
		button.Position = UDim2.new(0, 362, 0, y)
		return value
	end

	self.modeValue = settingRow(1, "Режим:", function()
		callbacks.onSetting("mode", self.nextMode)
	end)
	self.botsValue = settingRow(2, "Ботов (0-" .. tostring(Config.Countries.MaxBots) .. "):", function()
		callbacks.onSetting("botCount", self.nextBotCount)
	end)
	self.difficultyValue = settingRow(3, "Сложность:", function()
		callbacks.onSetting("difficulty", self.nextDifficulty)
	end)
	self.durationValue = settingRow(4, "Длительность хода:", function()
		callbacks.onSetting("turnSeconds", self.nextTurnSeconds)
	end)
	self.fogValue = settingRow(5, "Туман войны:", function()
		callbacks.onSetting("fogOfWar", not self.currentFog)
	end)

	self.startButton = Style.makeButton(content, "Начать игру", UDim2.new(0, 240, 0, 38), callbacks.onStart)
	self.startButton.Position = UDim2.new(0, 103, 0, 344)
	panel.Visible = false
	return self
end

function LobbyWindow:cycleColor(direction: number)
	local count = #Config.Countries.Colors
	local index = self.myColorIndex
	for _ = 1, count do
		index = (index - 1 + direction) % count + 1
		if not self.takenColors[index] or index == self.myColorIndex then
			self.callbacks.onColorIndex(index)
			return
		end
	end
end

function LobbyWindow:setVisible(visible: boolean)
	self.panel.Visible = visible
end

local function modeLabel(key: string): string
	for _, mode in ipairs(Config.Lobby.Modes) do
		if mode.key == key then
			return mode.label
		end
	end
	return key
end

local function colorOfIndex(colorIndex: number): Color3
	local item = Config.Countries.Colors[colorIndex]
	if item and item.hue ~= nil then
		return Color3.fromHSV(item.hue, 0.72, 0.96)
	elseif item and item.brick then
		return BrickColor.new(item.brick).Color
	end
	return BrickColor.new("Bright red").Color
end

-- Обновление по снимку состояния (серверная таблица GameState).
function LobbyWindow:update(gameState: any, isHost: boolean, yourUserId: number)
	if not gameState then
		return
	end
	local lobby = gameState.lobby or {}
	local entries: { any } = {}
	for _, entry in pairs(lobby) do
		table.insert(entries, entry)
	end
	table.sort(entries, function(a: any, b: any)
		if a.host ~= b.host then
			return a.host
		end
		return a.userId < b.userId
	end)

	-- Заполняем следующие значения настроек для кнопок «Сменить».
	local settings = gameState.settings
	local modeIndex = 1
	for i, mode in ipairs(Config.Lobby.Modes) do
		if mode.key == settings.mode then
			modeIndex = i
		end
	end
	self.nextMode = Config.Lobby.Modes[modeIndex % #Config.Lobby.Modes + 1].key
	local presentCount = 0
	for _, entry in ipairs(entries) do
		if entry.present then
			presentCount += 1
		end
	end
	-- В мультиплеере ботов ограничат свободные цвета; кнопка не должна
	-- предлагать значение, которое сервер при старте всё равно обрежет.
	local effectiveMaxBots = math.max(
		0,
		math.min(Config.Countries.MaxBots, #Config.Countries.Colors - presentCount)
	)
	self.nextBotCount = math.min(settings.botCount + 1, effectiveMaxBots)
	if settings.botCount >= effectiveMaxBots then
		self.nextBotCount = 0
	end
	self.nextDifficulty = settings.difficulty % #Config.Lobby.Difficulties + 1
	local durationIndex = 1
	for i, option in ipairs(Config.Turn.DurationOptions) do
		if option == settings.turnSeconds then
			durationIndex = i
		end
	end
	self.nextTurnSeconds = Config.Turn.DurationOptions[durationIndex % #Config.Turn.DurationOptions + 1]
	self.currentFog = settings.fogOfWar

	self.modeValue.Text = modeLabel(settings.mode)
	self.botsValue.Text = string.format("%d (макс. %d)", settings.botCount, effectiveMaxBots)
	self.difficultyValue.Text = Config.Lobby.Difficulties[settings.difficulty] or "?"
	self.durationValue.Text = tostring(settings.turnSeconds) .. " с"
	self.fogValue.Text = if settings.fogOfWar then "Вкл" else "Выкл"
	self.hostFrame.Visible = isHost
	self.startButton.Visible = isHost

	self.takenColors = {}
	local lines: { string } = {}
	local myEntry: any = nil
	local allReady = true
	local anyPresent = false
	for _, entry in ipairs(entries) do
		if entry.userId == yourUserId then
			myEntry = entry
		end
		if entry.present then
			anyPresent = true
			self.takenColors[entry.colorIndex] = entry.userId ~= yourUserId
			local colorName = Config.Countries.Colors[entry.colorIndex].name
			local regionName = "не выбран"
			if entry.regionId ~= 0 then
				local def = MapData.Regions[entry.regionId]
				regionName = def and def.name or "?"
			end
			local readyText = if entry.ready then "Готов" else "не готов"
			local hostText = if entry.host then " [хозяин]" else ""
			table.insert(lines, string.format("%s%s — %s — %s — %s", entry.name, hostText, colorName, regionName, readyText))
			if not entry.ready or entry.regionId == 0 then
				allReady = false
			end
		end
	end
	self.playersLabel.Text = table.concat(lines, "\n")

	if myEntry then
		self.myColorIndex = myEntry.colorIndex
		self.myReady = myEntry.ready
		self.swatch.BackgroundColor3 = colorOfIndex(myEntry.colorIndex)
		self.colorNameLabel.Text = Config.Countries.Colors[myEntry.colorIndex].name
		self.readyButton.Text = if myEntry.ready then "Готов! (отменить)" else "Я готов"
		self.readyButton.BackgroundColor3 = if myEntry.ready
			then BrickColor.new("Bright yellow").Color
			else BrickColor.new("Medium stone grey").Color
		if myEntry.regionId ~= 0 then
			local def = MapData.Regions[myEntry.regionId]
			self.regionLabel.Text = "Стартовый регион: " .. (def and def.name or "?")
		else
			self.regionLabel.Text = "Стартовый регион: не выбран — кликните регион на карте"
		end
	end

	if not anyPresent then
		self.statusLabel.Text = "Ждём игроков…"
	elseif allReady then
		self.statusLabel.Text = if isHost then "Все готовы! Нажмите «Начать игру»." else "Все готовы, ждём хозяина…"
	elseif isHost then
		self.statusLabel.Text = "Нажмите «Начать игру» — недостающие столицы подберутся автоматически."
	elseif myEntry and myEntry.regionId == 0 then
		self.statusLabel.Text = "Кликните свой стартовый регион на карте."
	elseif myEntry and not myEntry.ready then
		self.statusLabel.Text = "Нажмите «Я готов»."
	else
		self.statusLabel.Text = "Ждём остальных игроков…"
	end
end

return LobbyWindow
