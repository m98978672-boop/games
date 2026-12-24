--[[
	Редкие карты по мотивам кино. Когда они появляются, решает часы: одинаково на всех серверах и без
	хранилища, но наперёд не угадать. При самом первом входе игрок видит все сразу — на семь минут.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Maps = require(Shared.Maps)
local Profile = require(script.Parent.Profile)

local Films = {}
local SLOT = 25 * 60 -- на столько карта появляется
local CHANCE = 0.07 -- примерно полтора раза в сутки каждая

local function roll(id: string, slot: number): number
	local h = slot * 7919 + 13
	for i = 1, #id do
		h = (h * 31 + id:byte(i)) % 2147483647
	end
	return Random.new(h):NextNumber()
end

-- До какого времени (os.time) карта открыта для всех. 0 — закрыта
function Films.till(id: string): number
	local slot = os.time() // SLOT
	return if roll(id, slot) < CHANCE then (slot + 1) * SLOT else 0
end

function Films.open(player: Player, id: string): boolean
	local data = Profile.get(player)
	return Films.till(id) > os.time() or (data ~= nil and (data.dev == true or data.film > os.time()))
end

-- Клиенту: сколько секунд осталось каждой карте
function Films.tell(player: Player)
	local data = Profile.get(player)
	if not data then
		return
	end
	if data.film == 0 then
		data.film = os.time() + Config.Halls.Reveal
		Profile.touch(player)
	end
	for _, id in Maps.Film do
		local left = if data.dev then 7 * 86400 else math.max(Films.till(id), data.film) - os.time()
		player:SetAttribute("Film_" .. id, if left > 0 then workspace:GetServerTimeNow() + left else 0)
	end
end

return Films
