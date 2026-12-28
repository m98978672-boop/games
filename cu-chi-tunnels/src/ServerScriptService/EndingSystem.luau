--!nonstrict
--[[
	EndingSystem — пять концовок, экран финала и доска «X / 5» в лагере.
	Путь в Explorer: ServerScriptService/EndingSystem (Script)

	Концовки (GameConfig.Endings):
	1 evac   «ЭВАКУАЦИЯ НА РАССВЕТЕ» — выйти через Exit_True с разведданными;
	2 buried «ПОГРЕБЁННЫЕ ЗАЖИВО»    — весь отряд погиб / не успел выйти;
	3 curse  «ТАЙНА ПРОКЛЯТИЯ»      — выйти с проклятым сердцем из алтаря;
	4 rat    «КРЫСИНАЯ НОРА»        — уползти одному через нору ползком;
	5 false  «ЛОЖНЫЙ ВЫХОД»         — шагнуть в Exit_False.

	Логика:
	* BE_RequestEnding(endingId, player, note) приходит от RoundDirector;
	* игрок сразу видит свой экран (RE_Ending), отряд ждёт остальных;
	* когда все участники определились (вышли или погибли) — раунд
	  закрывается, находятся новые концовки, доска в лагере обновляется,
	  через 9 секунд все возвращаются в лагерь (Deployed = false);
	* найденные концовки сохраняются в DataStore (в Studio без API доступ
	  выключен — тогда прогресс живёт до перезапуска сервера).

	Связь с лобби: ReplicatedStorage/RoundState атрибут EndingsFound и
	StringValue FoundEndings (список id через запятую) — их читает LobbyManager.
]]

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))
local Net = require(Modules:WaitForChild("Net"))
local AudioManager = require(Modules:WaitForChild("AudioManager"))

local ATTR = GameConfig.Attributes
local ENDINGS = GameConfig.Endings
local HOLD_SECONDS = 9

local round = {
	active = false,
	members = {},
	assigned = {}, -- [player] = endingId
	finished = false,
}

local found = {} -- [endingId] = true
local foundCount = 0

local BY_ID = {}
for _, ending in pairs(ENDINGS) do
	if type(ending) == "table" and ending.Id then
		BY_ID[ending.Id] = ending
	end
end

-- ===========================================================================
-- ПРОГРЕСС
-- ===========================================================================
local store = nil
do
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore("CuChiTunnelsEndings_v1")
	end)
	if ok then
		store = result
	end
end

local function syncToReplicated()
	foundCount = 0
	local ids = {}
	for id in pairs(found) do
		foundCount += 1
		table.insert(ids, id)
	end
	table.sort(ids)

	local roundState = ReplicatedStorage:FindFirstChild("RoundState")
	if roundState then
		roundState:SetAttribute("EndingsFound", foundCount)
		local value = roundState:FindFirstChild("FoundEndings")
		if not value then
			value = Instance.new("StringValue")
			value.Name = "FoundEndings"
			value.Parent = roundState
		end
		value.Value = table.concat(ids, ",")
	end

	local lobby = Workspace:FindFirstChild("Map_Lobby")
	local board = lobby and lobby:FindFirstChild("EndingsBoard")
	local label = board and board:FindFirstChild("EndingsText", true)
	if label and label:IsA("TextLabel") then
		label.Text = string.format("ОТКРЫТО КОНЦОВОК: %d / %d", foundCount, ENDINGS.Total)
	end
end

local function loadProgress()
	if not store then
		warn("[EndingSystem] DataStore недоступен (Studio без API?) — прогресс только на этот сервер")
		syncToReplicated()
		return
	end
	local ok, data = pcall(function()
		return store:GetAsync("global")
	end)
	if ok and type(data) == "table" then
		for _, id in ipairs(data) do
			if BY_ID[id] then
				found[id] = true
			end
		end
	elseif not ok then
		warn("[EndingSystem] GetAsync не удался: " .. tostring(data))
	end
	syncToReplicated()
	warn("[EndingSystem] найдено концовок: " .. tostring(foundCount) .. " / " .. tostring(ENDINGS.Total))
end

local function saveProgress()
	if not store then
		return
	end
	local ids = {}
	for id in pairs(found) do
		table.insert(ids, id)
	end
	local ok, err = pcall(function()
		store:SetAsync("global", ids)
	end)
	if not ok then
		warn("[EndingSystem] SetAsync не удался: " .. tostring(err))
	end
end

local function markFound(endingId)
	if found[endingId] then
		return false
	end
	found[endingId] = true
	syncToReplicated()
	task.spawn(saveProgress)
	return true
end

-- ===========================================================================
-- ЭКРАН КОНЦОВКИ
-- ===========================================================================
local SUBTITLES = {
	evac = "Отряд ушёл на поверхность с картами туннелей. Вертолёт забрал вас на рассвете.",
	buried = "Туннели закрылись. Через месяц в Кути пришли другие — и нашли ваши жетоны.",
	curse = "Сердце всё ещё стучит в твоём рюкзаке. И теперь стучит громче, чем твоё.",
	rat = "Ты вылез один, в грязи и без оружия. Остальные остались внизу.",
	["false"] = "Тоннель был слишком ровным. Он никуда не выходил.",
}

local function sendEnding(player, endingId, isNew)
	local ending = BY_ID[endingId] or ENDINGS.Buried
	local payload = {
		id = ending.Id,
		title = ending.Title,
		number = ending.Number,
		found = foundCount,
		total = ENDINGS.Total,
		subtitle = SUBTITLES[ending.Id] or "",
		isNew = isNew == true,
	}
	player:SetAttribute(ATTR.EndingId, ending.Id)
	Net.Event("Ending"):FireClient(player, payload)
	Net.Notify(player, GameConfig.Remotes.NotifyKinds.Flash, Color3.fromRGB(0, 0, 0), 1.4)
	AudioManager.Play3D("EndingSting", player.Character and player.Character:FindFirstChild("HumanoidRootPart"))
end

-- ===========================================================================
-- ФИНАЛ РАУНДА
-- ===========================================================================
local function aliveMemberCount()
	local count = 0
	for _, player in ipairs(round.members) do
		if player.Parent then
			local character = player.Character
			local humanoid = character and character:FindFirstChildOfClass("Humanoid")
			if humanoid and humanoid.Health > 0 and round.assigned[player] == nil then
				count += 1
			end
		end
	end
	return count
end

local function assignMissing(endingId)
	for _, player in ipairs(round.members) do
		if player.Parent and round.assigned[player] == nil then
			round.assigned[player] = endingId
			sendEnding(player, endingId)
		end
	end
end

local function returnToLobby(player)
	if not player.Parent then
		return
	end
	player:SetAttribute(ATTR.Deployed, false)
	player:SetAttribute(ATTR.SafeZone, true)
	player:SetAttribute(ATTR.Downed, false)
	player:SetAttribute(ATTR.Crawling, false)
	player:SetAttribute(ATTR.Oxygen, 1)
	player:SetAttribute(ATTR.InWater, false)
	player:SetAttribute(ATTR.Escaped, false)
	player:SetAttribute(ATTR.C4Placed, false)
	player:SetAttribute(ATTR.C4Timer, 0)
	pcall(function()
		player:LoadCharacter()
	end)
end

local function finishRound(reason)
	if round.finished then
		return
	end
	round.finished = true

	assignMissing(ENDINGS.Buried.Id)
	for _, player in ipairs(round.members) do
		local endingId = round.assigned[player]
		if endingId then
			markFound(endingId)
		end
	end

	Net.BindableEvent("RoundPhase"):Fire("over", { reason = reason })
	warn("[EndingSystem] раунд закрыт: " .. tostring(reason) .. ", открыто концовок " .. tostring(foundCount) .. "/" .. tostring(ENDINGS.Total))

	local members = table.clone(round.members)
	task.delay(HOLD_SECONDS, function()
		for _, player in ipairs(members) do
			returnToLobby(player)
		end
		round.active = false
		round.members = {}
		round.assigned = {}
		round.finished = false
	end)
end

-- ===========================================================================
-- ПРИЁМ ЗАПРОСОВ
-- ===========================================================================
local function requestEnding(endingId, player, note)
	if type(endingId) ~= "string" then
		return
	end
	if not BY_ID[endingId] then
		warn("[EndingSystem] неизвестная концовка: " .. endingId)
		return
	end

	if not round.active then
		-- Концовка вне раунда (например, тест из Command Bar) — просто показываем.
		if player and player.Parent then
			sendEnding(player, endingId)
		end
		return
	end

	if round.finished then
		return
	end

	if player and player.Parent then
		if round.assigned[player] then
			return
		end
		round.assigned[player] = endingId
		local wasFound = found[endingId] == true
		markFound(endingId)
		sendEnding(player, endingId, not wasFound)
		if not wasFound then
			local ending = BY_ID[endingId]
			Net.Notify(player, GameConfig.Remotes.NotifyKinds.Message,
				"НОВАЯ КОНЦОВКА: " .. ending.Number .. "/" .. ENDINGS.Total .. " — " .. ending.Title, 6)
		end
		AudioManager.Play3D("HelicopterArrive", player.Character and player.Character:FindFirstChild("HumanoidRootPart"))

		if aliveMemberCount() == 0 then
			finishRound(note or endingId)
		end
		return
	end

	-- Концовка для всего отряда (отряд погиб, время вышло, C4 не успели).
	markFound(endingId)
	assignMissing(endingId)
	finishRound(note or endingId)
end

Net.BindableEvent("RequestEnding").Event:Connect(function(endingId, player, note)
	requestEnding(endingId, player, note)
end)

Net.BindableEvent("StartRound").Event:Connect(function(roomId, members, seed)
	round.active = true
	round.members = table.clone(members or {})
	round.assigned = {}
	round.finished = false
	warn("[EndingSystem] новый раунд " .. tostring(roomId) .. ", участников " .. tostring(#round.members))
end)

Players.PlayerRemoving:Connect(function(player)
	local index = table.find(round.members, player)
	if index then
		table.remove(round.members, index)
	end
	round.assigned[player] = nil
end)

-- ===========================================================================
-- ЗАГРУЗКА
-- ===========================================================================
task.spawn(function()
	loadProgress()
	local lobby = Workspace:FindFirstChild("Map_Lobby")
	if not lobby then
		Workspace.ChildAdded:Wait()
		lobby = Workspace:FindFirstChild("Map_Lobby")
	end
	task.wait(1)
	syncToReplicated()
end)

warn("[EndingSystem] готов: 5 концовок, доска в лагере, сохранение прогресса")
