--[[
	Простая память ботов. Карта разбита на клетки; для каждой запоминается, откуда живые игроки
	выбивали врагов и где погибали сами. Дальше боты ведут себя по этой памяти: обходят простреливаемые
	места, проверяют любимые углы игроков и сами садятся там, откуда у людей получалось.

	Ещё запоминается сила игроков: если они выбивают ботов вдвое чаще, чем гибнут, боты быстрее
	реагируют, и наоборот. Память копится между серверами и понемногу забывается.
]]
local DataStoreService = game:GetService("DataStoreService")
local Room = require(script.Parent.Room)

local Learn = {}
local CELL = 20
local KEEP = 0.9 -- столько остаётся от старого после каждого матча
local store: any = nil
pcall(function()
	store = DataStoreService:GetDataStore("TochkaMind_v1")
end)

local map = ""
local nest: { [string]: number } = {} -- откуда люди убивают
local grave: { [string]: number } = {} -- где люди гибнут
local fresh = { nest = {} :: { [string]: number }, grave = {} :: { [string]: number }, won = 0, lost = 0 }
local won, lost = 6, 6
Learn.edge = 1 -- множитель реакции ботов: больше — играют сильнее

-- Память общая для всех серверов, поэтому места считаются от начала карты, а не мира
local function key(pos: Vector3): string
	pos -= Room.origin
	return `{math.floor(pos.X / CELL)}:{math.floor(pos.Y / 12)}:{math.floor(pos.Z / CELL)}`
end

local function place(k: string): Vector3
	local x, y, z = k:match("^(-?%d+):(-?%d+):(-?%d+)$")
	return Room.origin + Vector3.new(((tonumber(x) or 0) + 0.5) * CELL, (tonumber(y) or 0) * 12 + 3, ((tonumber(z) or 0) + 0.5) * CELL)
end

local function weigh()
	Learn.edge = math.clamp(0.75 + won / math.max(1, won + lost) * 0.5, 0.82, 1.2)
end

local spots: { { pos: Vector3, n: number } } = {}
local function sum()
	table.clear(spots)
	for k, n in nest do
		if n >= 1.5 then
			table.insert(spots, { pos = place(k), n = n })
		end
	end
	table.sort(spots, function(a, b)
		return a.n > b.n
	end)
	for i = #spots, 25, -1 do
		spots[i] = nil
	end
end

function Learn.load(id: string)
	map = id
	nest, grave = {}, {}
	fresh = { nest = {}, grave = {}, won = 0, lost = 0 }
	table.clear(spots)
	if store then
		task.spawn(function()
			local ok, saved = pcall(function()
				return store:GetAsync(id)
			end)
			if ok and type(saved) == "table" and map == id then
				nest, grave = saved.nest or {}, saved.grave or {}
				won, lost = saved.won or 6, saved.lost or 6
				weigh()
				sum()
			end
		end)
	end
end

-- Кто-то выбыл. Учимся только на живых игроках: у самих себя боты ничему не научатся
function Learn.saw(killer, victim)
	if killer and killer.player and killer.root and not victim.player then
		local k = key(killer.root.Position)
		nest[k] = (nest[k] or 0) + 1
		fresh.nest[k] = (fresh.nest[k] or 0) + 1
		fresh.won += 1
		won += 1
	elseif victim.player and victim.root then
		local k = key(victim.root.Position)
		grave[k] = (grave[k] or 0) + 1
		fresh.grave[k] = (fresh.grave[k] or 0) + 1
		fresh.lost += 1
		lost += 1
	end
	won, lost = won * 0.98, lost * 0.98
	weigh()
	sum()
end

-- Опасные места между ботом и целью: Nav обойдёт их, если крюк невелик
function Learn.avoid(goal: Vector3, caution: number, out: { any })
	for i = 1, math.min(#spots, 6) do
		local s = spots[i]
		if (s.pos - goal).Magnitude > 26 then
			table.insert(out, { pos = s.pos, reach = 14, cost = math.floor(math.min(s.n, 8) * caution * 1.6) })
		end
	end
end

-- Куда глянуть или где сесть: место, которое любят люди. near — не дальше reach
function Learn.nest(near: Vector3, reach: number): Vector3?
	local total, pool = 0, {}
	for _, s in spots do
		if (s.pos - near).Magnitude < reach and math.abs(s.pos.Y - near.Y) < 14 then
			total += s.n
			table.insert(pool, s)
		end
	end
	if total <= 0 then
		return nil
	end
	local roll = math.random() * total
	for _, s in pool do
		roll -= s.n
		if roll <= 0 then
			return s.pos
		end
	end
	return nil
end

-- Конец матча: складываем с памятью остальных серверов
function Learn.save()
	local new, id = fresh, map
	if not store or id == "" or new.won + new.lost < 3 then
		return
	end
	fresh = { nest = {}, grave = {}, won = 0, lost = 0 }
	task.spawn(pcall, function()
		store:UpdateAsync(id, function(old)
			old = if type(old) == "table" then old else {}
			local function mix(name: string)
				local out, count = {}, 0
				for k, n in old[name] or {} do
					if n * KEEP > 0.4 and count < 400 then
						out[k] = math.floor(n * KEEP * 100) / 100
						count += 1
					end
				end
				for k, n in (new :: any)[name] do
					out[k] = math.min(60, (out[k] or 0) + n)
				end
				return out
			end
			return { nest = mix("nest"), grave = mix("grave"), won = (old.won or 6) * KEEP + new.won, lost = (old.lost or 6) * KEEP + new.lost }
		end)
	end)
end

return Learn
