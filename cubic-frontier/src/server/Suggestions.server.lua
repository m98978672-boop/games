-- Persistent non-chat bulletin board. Filtering and rate limiting are mandatory.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TextService = game:GetService("TextService")
local TextChatService = game:GetService("TextChatService")
local HttpService = game:GetService("HttpService")
local Board = require(script.Parent:WaitForChild("SuggestionBoard"))
local storeOK, store = pcall(function()
    return game:GetService("DataStoreService"):GetDataStore("CubicSuggestions_v1")
end)
local remote = Instance.new("RemoteEvent")
remote.Name = "CubicSuggestions"
remote.Parent = ReplicatedStorage
local world = workspace:FindFirstChild("CubicFrontierWorld")
local scenery = world and world:FindFirstChild("Scenery")
local kiosk = scenery and scenery:FindFirstChild("IdeaStandBoard")
if kiosk then
    local sign = Instance.new("BillboardGui")
    sign.Size = UDim2.fromOffset(200, 32)
    sign.StudsOffset = Vector3.new(0, 4, 0)
    sign.AlwaysOnTop = true
    sign.Parent = kiosk
    local title = Instance.new("TextLabel")
    title.Size = UDim2.fromScale(1, 1)
    title.BackgroundTransparency = 1
    title.Text = "ИДЕИ И ГОЛОСОВАНИЕ"
    title.TextColor3 = Color3.fromRGB(245, 237, 213)
    title.TextStrokeTransparency = 0.2
    title.Font = Enum.Font.GothamBold
    title.TextScaled = true
    title.Parent = sign
    local prompt = Instance.new("ProximityPrompt")
    prompt.ActionText = "Открыть"
    prompt.ObjectText = "Предложения игроков"
    prompt.MaxActivationDistance = 12
    prompt.RequiresLineOfSight = false
    prompt.Parent = kiosk
    prompt.Triggered:Connect(function(player)
        if player:GetAttribute("InMatch") ~= true then remote:FireClient(player, "Open") end
    end)
end
local busy, rates = {}, {}
local function allowed(player, key, cooldown)
    local now = os.clock()
    rates[player] = rates[player] or {}
    if now < (rates[player][key] or 0) then return false end
    rates[player][key] = now + cooldown
    return true
end
local function notify(player, message) remote:FireClient(player, "Status", message) end
local function filtered(raw, author)
    local ok, value = pcall(function()
        return TextService:FilterStringAsync(raw, author):GetNonChatStringForBroadcastAsync()
    end)
    if not ok or type(value) ~= "string" then return nil end
    return value
end
local function show(player, board)
    local output = {}
    for _, row in ipairs(Board.ranked(board, player.UserId)) do
        -- Re-filter stored user text each time it is retrieved. Never send raw text.
        local preset = row.author == 0 and row.id:match("^preset_(%w+)$")
        local text = preset and Board.presets[preset] or filtered(row.text, row.author)
        table.insert(output, {id = row.id, text = text or "[Текст временно недоступен]",
            votes = row.votes, voted = row.voted})
    end
    if player.Parent == Players then remote:FireClient(player, "List", output) end
end
local function readBoard(player)
    if not storeOK then notify(player, "Хранилище недоступно. Проверьте DataStore и настройки Studio."); return end
    local ok, value = pcall(function() return store:GetAsync("board") end)
    if not ok then notify(player, "Не удалось загрузить предложения. Попробуйте позже."); return end
    show(player, value)
end
remote.OnServerEvent:Connect(function(player, action, value)
    if player:GetAttribute("InMatch") == true or type(action) ~= "string" then return end
    if action ~= "Read" and action ~= "Submit" and action ~= "Vote" then return end
    if busy[player] or not allowed(player, action, action == "Read" and 5 or 3) then return end
    if not storeOK then notify(player, "Хранилище недоступно. Проверьте DataStore и настройки Studio."); return end
    busy[player] = true
    local ok, err = pcall(function()
        if action == "Read" then readBoard(player); return end
        if action == "Submit" then
            if type(value) ~= "string" or #value > 400 then notify(player, "Предложение слишком длинное."); return end
            local text = value:gsub("[%c]", " "):match("^%s*(.-)%s*$")
            local length = utf8.len(text)
            if not length or length < 3 or length > 100 then notify(player, "Введите от 3 до 100 символов."); return end
            -- Respect platform communication restrictions; a board is not a chat workaround.
            local canOK, canChat = pcall(function() return TextChatService:CanUserChatAsync(player.UserId) end)
            if not canOK or not canChat then notify(player, "Ввод текста недоступен из-за ограничений Roblox. Голосовать можно."); return end
            if not allowed(player, "SubmitMinute", 60) then notify(player, "Отправлять можно не чаще раза в минуту."); return end
            if not filtered(text, player.UserId) then notify(player, "Фильтр текста недоступен. Попробуйте позже."); return end
            local id, now = HttpService:GenerateGUID(false), os.time()
            local saved = store:UpdateAsync("board", function(old) return Board.submit(old, player.UserId, id, text, now) end)
            local added = false
            for _, row in ipairs(Board.ranked(saved, player.UserId)) do if row.id == id then added = true; break end end
            notify(player, added and "Предложение отправлено." or "Доска заполнена или ещё не прошла минута.")
            show(player, saved)
        elseif action == "Vote" then
            if type(value) ~= "string" or #value > 80 then return end
            local saved = store:UpdateAsync("board", function(old) return Board.vote(old, player.UserId, value) end)
            show(player, saved)
        end
    end)
    busy[player] = nil
    if not ok then
        warn("[Кубический рубеж] Ошибка доски предложений: " .. tostring(err))
        notify(player, "Не удалось сохранить или загрузить данные. Попробуйте позже.")
    end
end)
Players.PlayerRemoving:Connect(function(player) busy[player] = nil; rates[player] = nil end)
