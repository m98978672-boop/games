--[[
	Помощь раненому. Кто-то упал и ждёт перевязку: ближайший свободный бот своей команды сам
	отправляется к нему, а живым товарищам прямо по полу ложатся стрелки — тем же путём,
	каким прошёл бы бот. Раненый видит, кто к нему идёт и сколько осталось.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Entities = require(script.Parent.Entities)
local Nav = require(script.Parent.Nav)

local Rescue = {}
local REACH = 260 -- дальше за отведённое время не добежать
local EVERY = 0.4

-- Свободен ли бот. Подставляет Bots
Rescue.free = function(_ent, _mate): boolean
	return false
end
Rescue.fighting = function(_ent): boolean
	return false
end
Rescue.said = function(_ent) end
Rescue.shout = function(_ent) end

local trails: { [any]: any } = {} -- игрок → { mate, at, busy }

local function gap(a, b): number
	return (a.root.Position - b.root.Position).Magnitude
end

local function supplied(ent, mate): boolean
	return (ent.bandages or 0) > 0 or (mate.bandages or 0) > 0
end

local function helperFor(mate)
	local best, near = nil, REACH
	for _, ent in Entities.living(mate.team) do
		if ent.bot and ent ~= mate and ent.root and not ent.out and not ent.crawl and supplied(ent, mate) and Rescue.free(ent, mate) then
			local taken = false
			for _, other in Entities.list do
				taken = taken or (other ~= mate and other.out ~= nil and other.helper == ent)
			end
			local far = gap(ent, mate) + (if Rescue.fighting(ent) then 50 else 0)
			if not taken and far < near then
				best, near = ent, far
			end
		end
	end
	return best
end

local function mark(ent, name: string, value: any)
	if ent.char and ent.char:GetAttribute(name) ~= value then
		ent.char:SetAttribute(name, value)
	end
end

local function guide(ent, now: number)
	local mate, near = nil, REACH
	if ent.alive and not ent.out and ent.root and not ent.drag then
		for _, other in Entities.list do
			if other ~= ent and other.team == ent.team and other.alive and other.out and other.root and not other.carrier and gap(ent, other) < near then
				mate, near = other, gap(ent, other)
			end
		end
	end
	local trail = trails[ent]
	if not mate then
		if trail then
			trails[ent] = nil
			Net.to(ent.player, "Trail", nil)
		end
		return
	end
	if not trail then
		trail = { at = 0 }
		trails[ent] = trail
	end
	if trail.busy or (trail.mate == mate and now - trail.at < 1.1) then
		return
	end
	trail.busy = true
	trail.mate, trail.at = mate, now
	task.spawn(function()
		local points = Nav.path(ent.root.Position, mate.root.Position, {
			alive = function()
				return trails[ent] == trail and ent.alive and mate.out ~= nil and ent.root ~= nil and mate.root ~= nil
			end,
		})
		trail.busy = false
		if trails[ent] == trail and mate.out and mate.root and ent.player then
			Net.to(ent.player, "Trail", mate.char, mate.name, points or { mate.root.Position })
		end
	end)
end

local wait = 0
function Rescue.step(dt: number)
	wait += dt
	if wait < EVERY then
		return
	end
	wait = 0
	local now = os.clock()
	for _, ent in table.clone(Entities.list) do
		if ent.out and ent.alive and ent.root then
			local h = ent.helper
			if h and (not h.alive or h.out or not h.root or not Rescue.free(h, ent)) then
				ent.helper, h = nil, nil
			end
			if not h and not ent.carrier then
				h = helperFor(ent)
				ent.helper = h
				if h and ent.player then
					Rescue.said(h)
				end
			end
			if ent.bot and now > (ent.shoutAt or 0) then
				ent.shoutAt = now + 9 + math.random() * 9
				Rescue.shout(ent)
			end
			-- живой товарищ с бинтом, который уже рядом, важнее
			local who, near = h, if h then gap(h, ent) else 30
			for _, mate in Entities.living(ent.team) do
				if mate.player and mate ~= ent and not mate.out and mate.root and supplied(mate, ent) and gap(mate, ent) < near then
					who, near = mate, gap(mate, ent)
				end
			end
			mark(ent, "Helper", if who then who.name else "")
			mark(ent, "HelperGap", if who then math.floor(near * 0.3 + 0.5) else 0) -- 1 стад ≈ 0,3 м
		elseif ent.helper then
			ent.helper = nil
			mark(ent, "Helper", "")
		end
		if ent.player then
			guide(ent, now)
		end
	end
	for ent in trails do
		if not table.find(Entities.list, ent) then
			trails[ent] = nil
		end
	end
end

-- Кого этот бот отправлен спасать
function Rescue.task(ent): any
	for _, mate in Entities.list do
		if mate.helper == ent and mate.out and mate.alive and mate.root and not mate.carrier then
			return mate
		end
	end
	return nil
end

function Rescue.clear()
	for ent in trails do
		if ent.player then
			Net.to(ent.player, "Trail", nil)
		end
	end
	table.clear(trails)
	for _, ent in Entities.list do
		ent.helper = nil
	end
end

return Rescue
