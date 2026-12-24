--[[
	Статистика, настройки, жетоны и облики игрока в DataStore.
	Не удалось прочитать профиль — он не сохраняется вовсе: иначе обрыв связи обнулил бы игрока.
	Пока игрок на сервере, профиль занят этим сервером: второй сервер подождёт, чтобы вещи не раздваивались.
	В Studio без «Enable Studio Access to API Services» профиль живёт до выхода.
]]
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Skins = require(Shared.Skins)
local Classes = require(Shared.Classes)

local Owner = require(script.Parent.Owner)

local Profile = {}

local LOCK = 300 -- столько секунд чужая метка считается живой
local cache: { [Player]: any } = {}
local good: { [Player]: boolean } = {} -- профиль прочитан, сохранять можно
local dirty: { [Player]: boolean } = {}
local store: any = nil
pcall(function()
	store = DataStoreService:GetDataStore("Tochka_v1")
end)
local JOB = if game.JobId ~= "" then game.JobId else "studio"

local function fresh()
	return {
		wins = 0, matches = 0, kills = 0, deaths = 0, heads = 0, settings = {},
		coins = Config.Shop.Start, skins = {}, wear = {}, outfits = {}, outfit = {}, bids = {}, sales = {},
		class = "Assault", classes = {}, jammer = 1,
		film = 0, -- до какого времени открыты редкие карты новичка
		quests = { day = 0, n = {}, closed = 0, streak = 0 }, ideas = { day = 0, votes = {} },
		gift = { day = 0, row = 0, win = 0 }, luck = {}, tally = {}, trained = false,
	}
end

local function key(player: Player): string
	return "p" .. player.UserId
end

local function send(player: Player)
	Net.to(player, "Profile", cache[player])
end

function Profile.get(player: Player): any
	return cache[player]
end

-- Хранилище доступно и профиль настоящий: можно торговать с другими
function Profile.safe(player: Player): boolean
	return good[player] == true
end

function Profile.touch(player: Player)
	dirty[player] = true
end

function Profile.changed(player: Player)
	dirty[player] = true
	send(player)
end

function Profile.load(player: Player)
	local data = fresh()
	local ok, saved = false, nil
	if store then
		for try = 1, 6 do
			local held = false
			ok, saved = pcall(function()
				return store:UpdateAsync(key(player), function(old)
					local lock = type(old) == "table" and old.lock
					held = type(lock) == "table" and lock.job ~= JOB and os.time() - (lock.at or 0) < LOCK and try < 6
					if held then
						return nil
					end
					old = if type(old) == "table" then old else {}
					old.lock = { job = JOB, at = os.time() }
					return old
				end)
			end)
			if ok and not held or not player.Parent then
				break
			end
			ok = false
			task.wait(2 + try)
		end
		if ok and type(saved) == "table" then
			for name, value in saved do
				if name ~= "lock" and type(value) == type(data[name]) then
					data[name] = value
				end
			end
		end
	end
	local dev = Owner.is(player) -- вопрос к Roblox может занять время
	if not player.Parent then
		return
	end
	data.coins = math.max(0, math.floor(data.coins))
	if dev then
		Owner.grant(data)
	end
	-- облики, которых больше нет в игре, убираем
	for skin in table.clone(data.skins) do
		if not Skins.parse(skin) then
			data.skins[skin] = nil
		end
	end
	for gun, skin in table.clone(data.wear) do
		if (data.skins[skin] or 0) < 1 then
			data.wear[gun] = nil
		end
	end
	good[player] = ok
	cache[player] = data
	send(player)
	if store and not ok then
		Net.to(player, "Announce", "Профиль не загрузился", "В этот раз прогресс не сохранится, попробуйте зайти позже", "Deny")
	end
end

function Profile.save(player: Player, leaving: boolean?)
	local data = cache[player]
	if not data or not store or not good[player] then
		return
	end
	dirty[player] = nil
	local copy = table.clone(data)
	copy.lock = if leaving then nil else { job = JOB, at = os.time() }
	local ok = pcall(function()
		store:UpdateAsync(key(player), function(old)
			local lock = type(old) == "table" and old.lock
			if type(lock) == "table" and lock.job ~= JOB and os.time() - (lock.at or 0) < LOCK then
				return nil -- профиль уже у другого сервера
			end
			return copy
		end)
	end)
	if not ok then
		dirty[player] = true
	end
end

function Profile.drop(player: Player)
	Profile.save(player, true)
	cache[player], good[player], dirty[player] = nil, nil, nil
end

function Profile.give(player: Player, skin: string, n: number)
	local data = cache[player]
	if not data then
		return
	end
	if skin == Classes.Lot then -- с аукциона пришёл класс, а не облик
		data.classes.Kamikaze = if n > 0 then true else nil
		return
	end
	local left = (data.skins[skin] or 0) + n
	data.skins[skin] = if left > 0 then left else nil
	if left <= 0 then
		local gun = skin:match("^[%w_]+")
		if gun and data.wear[gun] == skin then
			data.wear[gun] = nil
		end
	end
end

function Profile.skin(ent, gun: string): string?
	if ent.player then
		local data = cache[ent.player]
		return data and data.wear[gun]
	end
	-- у части ботов тоже есть облики, но не реликвии
	local list = Skins.Of[gun]
	if list and ent.seed % 3 == 0 then
		return list[ent.seed // 3 % 9 + 1]
	end
	return nil
end

function Profile.class(ent): (string, number)
	local data = ent.player and cache[ent.player]
	if not data then
		return "Assault", 1
	end
	if data.class == "Kamikaze" and not Config.Kamikaze.On then
		return "Assault", data.jammer
	end
	return if data.class == "Assault" or data.classes[data.class] then data.class else "Assault", data.jammer
end

function Profile.outfit(ent): string?
	local data = ent.player and cache[ent.player]
	return data and data.outfit[ent.team]
end

function Profile.addMatch(ent, won: boolean)
	local data = ent.player and cache[ent.player]
	if data then
		data.matches += 1
		data.wins += if won then 1 else 0
		data.kills += ent.kills
		data.deaths += ent.deaths
		data.heads += ent.heads
		send(ent.player)
		task.spawn(Profile.save, ent.player)
	end
end

local LIMITS = { sens = { 0.05, 3 }, fov = { 70, 100 }, volume = { 0, 1 }, edge = { 0.3, 1 }, touch = { 0.8, 1.2 } }
local FLAGS = { "fluids", "cross", "marks", "bob", "smooth", "tutor", "speech", "fiction" }
local Lang = require(Shared.Lang)

local GRAPHICS = { auto = true, low = true, mid = true, high = true }
function Profile.setSettings(player: Player, raw)
	local data = cache[player]
	if not data then
		return
	end
	local out = {}
	for name, range in LIMITS do
		local v = raw[name]
		if type(v) == "number" and v == v then
			out[name] = math.clamp(v, range[1], range[2])
		end
	end
	for _, name in FLAGS do
		if type(raw[name]) == "boolean" then
			out[name] = raw[name]
		end
	end
	if type(raw.lang) == "string" and Lang.Names[raw.lang] then
		out.lang = raw.lang
	end
	if type(raw.graphics) == "string" and GRAPHICS[raw.graphics] then
		out.graphics = raw.graphics
	end
	data.settings = out
	dirty[player] = true
end

function Profile.start()
	task.spawn(function()
		while true do
			task.wait(100)
			for player in table.clone(cache) do
				-- и без изменений: метка «профиль занят» должна оставаться свежей
				task.spawn(Profile.save, player)
			end
		end
	end)
	game:BindToClose(function()
		local left = 0
		for _, player in Players:GetPlayers() do
			if cache[player] then
				left += 1
				task.spawn(function()
					Profile.drop(player)
					left -= 1
				end)
			end
		end
		local t = os.clock()
		while left > 0 and os.clock() - t < 25 do
			task.wait(0.2)
		end
	end)
end

return Profile
