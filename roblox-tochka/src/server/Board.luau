--[[
	Доска предложений, общая для всех серверов. Лежит одной записью в DataStore.
	Голоса копятся на сервере и уходят пачкой раз в несколько секунд через UpdateAsync:
	два сервера не затрут друг друга.

	Против накрутки: голос один на аккаунт и записан в профиле, новый аккаунт и тот, кто не сыграл
	ни одного матча, не голосуют, за сутки не больше одной своей идеи. Отметку «нравится» ставит только владелец.
]]
local DataStoreService = game:GetService("DataStoreService")
local GroupService = game:GetService("GroupService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TextService = game:GetService("TextService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Ideas = require(Shared.Ideas)
local Profile = require(script.Parent.Profile)

local Board = {}
local KEY = "board"
local store: any = nil
pcall(function()
	store = DataStoreService:GetDataStore("TochkaIdeas_v1")
end)

local list: { [string]: any } = {} -- id → { t = свой текст, by, v = голоса, dev = 1/-1, at }
local pending: { any } = {}
local readAt = -math.huge

local function apply(all: { [string]: any }, op)
	local idea = all[op.id]
	if op.kind == "add" then
		if not idea then
			all[op.id] = { t = op.text, by = op.by, v = 0, at = op.at }
		end
	elseif idea and op.kind == "vote" then
		idea.v = math.max(0, (idea.v or 0) + op.n)
	elseif idea and op.kind == "dev" then
		idea.dev = op.n
	elseif op.kind == "drop" then
		all[op.id] = nil
	end
end

local function trim(all)
	local ids = {}
	for id in all do
		table.insert(ids, id)
	end
	if #ids > Ideas.Max then
		table.sort(ids, function(a, b)
			local x, y = all[a], all[b]
			return (x.v or 0) + (x.at or 0) / 86400 / 7 > (y.v or 0) + (y.at or 0) / 86400 / 7
		end)
		for i = Ideas.Max + 1, #ids do
			all[ids[i]] = nil
		end
	end
	return all
end

local function flush()
	if not store then
		table.clear(pending)
		return
	end
	local ops = pending
	pending = {}
	local ok, saved = pcall(function()
		if #ops == 0 then
			return store:GetAsync(KEY)
		end
		return store:UpdateAsync(KEY, function(old)
			local all = if type(old) == "table" then old else {}
			for _, op in ops do
				apply(all, op)
			end
			return trim(all)
		end)
	end)
	if ok then
		if type(saved) == "table" then
			list = saved
			for _, op in pending do -- пока ждали ответ, проголосовал кто-то ещё
				apply(list, op)
			end
		end
	else
		for _, op in ops do
			table.insert(pending, op)
		end
	end
end

local owners: { [number]: boolean } = {}
local function isOwner(player: Player): boolean
	local known = owners[player.UserId]
	if known == nil then
		known = false
		if game.CreatorType == Enum.CreatorType.User then
			known = player.UserId == game.CreatorId
		else
			pcall(function()
				known = GroupService:GetGroupInfoAsync(game.CreatorId).Owner.Id == player.UserId
			end)
		end
		owners[player.UserId] = known
	end
	return known
end
Board.isOwner = isOwner

local function push(op)
	apply(list, op)
	table.insert(pending, op)
end

function Board.show(player: Player)
	local data = Profile.get(player)
	local out = {}
	for id, idea in list do
		table.insert(out, { id = id, t = idea.t, by = idea.by, v = idea.v or 0, dev = idea.dev, mine = data ~= nil and data.ideas.votes[id] == true })
	end
	table.sort(out, function(a, b)
		return if a.v == b.v then a.id < b.id else a.v > b.v
	end)
	Net.to(player, "Board", out, isOwner(player))
end

local function refuse(player: Player, why: string)
	Net.to(player, "Shop", "Say", why, false)
	Net.to(player, "Announce", "Не принято", why, "Deny")
end

local function trusted(player: Player, data): boolean
	if player.AccountAge < 3 then
		refuse(player, "Голосовать можно с аккаунта старше трёх дней")
		return false
	elseif data.matches < 1 and not isOwner(player) then
		refuse(player, "Сначала сыграйте один матч до конца")
		return false
	elseif store and not Profile.safe(player) then
		refuse(player, "Профиль не загрузился, голос не сохранится")
		return false
	end
	return true
end

local filtering: { [Player]: boolean } = {}
function Board.act(player: Player, what: string, id: string?, text: string?)
	local data = Profile.get(player)
	if not data then
		return
	elseif what == "List" then
		Board.show(player)
		return
	end
	local mine = data.ideas
	if what == "Vote" and id and list[id] then
		if not trusted(player, data) then
			return
		end
		local on = not mine.votes[id]
		mine.votes[id] = if on then true else nil
		push({ kind = "vote", id = id, n = if on then 1 else -1 })
		Profile.touch(player)
	elseif (what == "Yes" or what == "No") and id and list[id] and isOwner(player) then
		local want = if what == "Yes" then 1 else -1
		push({ kind = "dev", id = id, n = if list[id].dev == want then 0 else want })
	elseif what == "Drop" and id and list[id] and isOwner(player) then
		push({ kind = "drop", id = id })
	elseif what == "Add" then
		if not trusted(player, data) then
			return
		elseif mine.day == os.time() // 86400 and not isOwner(player) then
			refuse(player, "Одна идея в сутки: новую можно завтра")
			return
		end
		local key, clean = id, nil :: string?
		if text and text:gsub("%s", "") ~= "" then
			if filtering[player] then
				return
			end
			filtering[player] = true
			text = text:gsub("[%c]", " "):sub(1, (utf8.offset(text, Ideas.Text + 1) or #text + 1) - 1)
			local ok, result = pcall(function()
				return TextService:FilterStringAsync(text, player.UserId):GetNonChatStringForBroadcastAsync()
			end)
			filtering[player] = nil
			if not player.Parent then
				return
			elseif not ok or type(result) ~= "string" or result:find("##") then
				refuse(player, "Фильтр Roblox не пропустил текст: соберите идею из готовых слов")
				return
			end
			clean = result
			key = `t{player.UserId}_{os.time() // 86400}`
		elseif not key or not Ideas.parse(key) then
			return
		end
		if key then
			push({ kind = "add", id = key, text = clean, by = player.DisplayName, at = os.time() })
			if not mine.votes[key] then -- такая уже есть — это просто голос за неё
				mine.votes[key] = true
				push({ kind = "vote", id = key, n = 1 })
			end
			mine.day = os.time() // 86400
			Profile.touch(player)
		end
	else
		return
	end
	Board.show(player)
end

function Board.start()
	task.spawn(function()
		while true do
			if #pending > 0 or os.clock() - readAt > 60 then
				readAt = os.clock()
				flush()
			end
			task.wait(8)
		end
	end)
	game:BindToClose(function()
		if #pending > 0 then
			flush()
		end
	end)
end

return Board
