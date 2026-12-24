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
local Room = require(script.Parent.Room)
local Objective = require(script.Parent.Objective)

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

--[[
	Заблудился в миссии. Полминуты не приближается к цели и не воюет — на пол ложатся те же стрелки,
	только янтарные. Гаснут у самой цели или когда цель сменилась.
]]
local STUCK, CLOSE = 28, 16
local lostWay: { [any]: any } = {}
local function goalOf(ent): Vector3?
	local m = Room.folder.Match
	local mode = m:GetAttribute("Mode")
	local bomb = m:GetAttribute("Bomb")
	if m:GetAttribute("Phase") ~= "Live" or mode ~= "Story" and mode ~= "Case" then
		return nil
	end
	local mine = ent.char and ent.char:GetAttribute("Bomb")
	if bomb == "Dropped" or bomb == "Carried" and not mine and (mode == "Case" or ent.team == "G") then
		return m:GetAttribute("BombPos")
	elseif mode == "Case" then
		return if mine then Objective.home(ent.team) else nil
	end
	local goal = m:GetAttribute("Goal")
	return if typeof(goal) == "Vector3" and goal.Magnitude > 0.1 then goal else nil
end

local function lead(ent, now: number)
	local goal = if ent.alive and not ent.out and ent.root and not ent.drag and not trails[ent] then goalOf(ent) else nil
	local w = lostWay[ent]
	if not goal then
		if w then
			lostWay[ent] = nil
			if w.on and not trails[ent] then
				Net.to(ent.player, "Trail", nil)
			end
		end
		return
	end
	local dist = (ent.root.Position - goal).Magnitude
	if not w or (w.goal - goal).Magnitude > 45 then
		if w and w.on then
			Net.to(ent.player, "Trail", nil)
		end
		w = { goal = goal, best = dist, since = now, at = 0 }
		lostWay[ent] = w
	end
	if dist < CLOSE then
		w.since, w.best = now, dist
		if w.on then
			w.on = false
			Net.to(ent.player, "Trail", nil)
		end
	elseif now - (ent.lastHurt or 0) < 8 or not w.on and dist < w.best - 9 then
		w.since, w.best = now, math.min(dist, w.best)
	elseif now - w.since > STUCK then
		w.on = true
	end
	if w.on and not w.busy and now - w.at > 1.6 then
		w.busy, w.at = true, now
		task.spawn(function()
			local points = Nav.path(ent.root.Position, goal, {
				alive = function()
					return lostWay[ent] == w and ent.alive and ent.root ~= nil
				end,
			})
			w.busy = false
			if lostWay[ent] == w and w.on and points and ent.player and not trails[ent] then
				Net.to(ent.player, "Trail", "Goal", "", points)
			end
		end)
	end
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
			lead(ent, now)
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
	for ent, w in lostWay do
		if w.on and ent.player then
			Net.to(ent.player, "Trail", nil)
		end
	end
	for ent in trails do
		if ent.player then
			Net.to(ent.player, "Trail", nil)
		end
	end
	table.clear(trails)
	table.clear(lostWay)
	for _, ent in Entities.list do
		ent.helper = nil
	end
end

return Rescue
