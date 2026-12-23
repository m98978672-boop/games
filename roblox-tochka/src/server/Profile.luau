--[[
	Статистика и настройки игрока в DataStore.
	В Studio без включённого «Enable Studio Access to API Services» просто живёт до выхода.
]]
local DataStoreService = game:GetService("DataStoreService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)

local Profile = {}

local cache: { [Player]: any } = {}
local store = nil
pcall(function()
	store = DataStoreService:GetDataStore("Tochka_v1")
end)

local function fresh()
	return { wins = 0, matches = 0, kills = 0, deaths = 0, heads = 0, settings = {} }
end

function Profile.load(player: Player)
	local data = fresh()
	if store then
		local ok, saved = pcall(function()
			return (store :: any):GetAsync("p" .. player.UserId)
		end)
		if ok and type(saved) == "table" then
			for key, value in saved do
				if type(value) == type(data[key]) then
					data[key] = value
				end
			end
		end
	end
	cache[player] = data
	Net.to(player, "Profile", data)
end

function Profile.save(player: Player)
	local data = cache[player]
	if data and store then
		pcall(function()
			(store :: any):SetAsync("p" .. player.UserId, data)
		end)
	end
end

function Profile.drop(player: Player)
	Profile.save(player)
	cache[player] = nil
end

function Profile.addMatch(ent, won: boolean)
	local data = ent.player and cache[ent.player]
	if data then
		data.matches += 1
		data.wins += if won then 1 else 0
		data.kills += ent.kills
		data.deaths += ent.deaths
		data.heads += ent.heads
		Net.to(ent.player, "Profile", data)
		task.spawn(Profile.save, ent.player)
	end
end

local LIMITS = { sens = { 0.05, 3 }, fov = { 70, 100 }, volume = { 0, 1 }, edge = { 0.3, 1 } }
local FLAGS = { "fluids", "cross", "marks", "bob" }
local Lang = require(Shared.Lang)

function Profile.setSettings(player: Player, raw)
	local data = cache[player]
	if not data then
		return
	end
	local out = {}
	for key, range in LIMITS do
		local v = raw[key]
		if type(v) == "number" and v == v then
			out[key] = math.clamp(v, range[1], range[2])
		end
	end
	for _, key in FLAGS do
		if type(raw[key]) == "boolean" then
			out[key] = raw[key]
		end
	end
	if type(raw.lang) == "string" and Lang.Names[raw.lang] then
		out.lang = raw.lang
	end
	data.settings = out
end

return Profile
