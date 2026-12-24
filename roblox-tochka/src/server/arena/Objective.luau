--[[
	Цели раунда.
	Bomb — заряд: носит один мятежник, закладка и обезвреживание на удержании E.
	Hold — точка: шкала растёт, пока на ней только мятежники, и медленно тает без них.
	Elim — целей нет, решают живые.
	Case — портфель посреди карты: побеждает команда, которая донесла его до своей базы.
	Story — миссия на карте по мотивам кино: три шага подряд, каждый идёт по правилам Hold или Case.
	War — высота в центре: шкала ползёт к той команде, что её держит. Решает, только если вышло время.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Config = require(Shared.Config)
local Maps = require(Shared.Maps)
local Net = require(Shared.Net)
local GunModels = require(Shared.GunModels)
local Entities = require(script.Parent.Entities)
local World = require(script.Parent.World)
local Nav = require(script.Parent.Nav)
local Damage = require(script.Parent.Damage)
local Arsenal = require(script.Parent.Arsenal)

local Objective = {}
Objective.mode = "Elim"
Objective.live = false
Objective.plan = "SiteA" -- куда ведут заряд в этом раунде (для ботов)
Objective.bomb = { state = "None" } :: any
Objective.hold = 0
Objective.done = function(_ent) end -- заложил или обезвредил
Objective.reserve = false -- «Война»: павшие ещё вернутся, раунд не кончается
Objective.yielded = nil :: string? -- команда, чей последний боец сдался

Objective.story = nil :: any -- шаги миссии, см. Maps
Objective.stage = 0
Objective.relief = false -- шаг сделан: пора вернуть павших и добавить времени
local places = {} :: any -- места карты, как они заданы: миссия переставляет HoldZone с шага на шаг
local goal = Vector3.zero -- куда нести портфель
local won = false

local M = Config.Match
local SITE_NAME = { SiteA = "А", SiteB = "Б" }
Objective.SiteName = SITE_NAME

local state: Folder
function Objective.bind(folder: Folder)
	state = folder
end

local function show()
	local bomb = Objective.bomb
	state:SetAttribute("Bomb", bomb.state)
	state:SetAttribute("BombSite", bomb.site and SITE_NAME[bomb.site] or "")
	state:SetAttribute("BombPos", bomb.pos or Vector3.zero)
	state:SetAttribute("BombEndsAt", bomb.endsAt or 0)
end

local function dropModel()
	local bomb = Objective.bomb
	if bomb.model then
		bomb.model:Destroy()
		bomb.model = nil
	end
end

local floor = RaycastParams.new()
floor.FilterType = Enum.RaycastFilterType.Exclude

local function place(pos: Vector3, name: string)
	dropModel()
	floor.FilterDescendantsInstances = { Room.Characters :: Instance }
	local down = workspace:Raycast(pos + Vector3.new(0, 1, 0), Vector3.new(0, -14, 0), floor)
	local at = if down then down.Position else pos - Vector3.new(0, 2.8, 0)
	local model = Instance.new("Model")
	model.Name = "Bomb"
	local cf = CFrame.new(at + Vector3.new(0, 0.19, 0)) * CFrame.Angles(0, math.random() * 6, 0)
	for _, p in GunModels.parts(if Objective.mode == "Case" then "CASE" else "C4") do
		local part = Instance.new("Part")
		part.Size = p.size * 1.7
		part.Color = p.color
		part.Material = p.material
		part.Anchored = true
		part.CanCollide = false
		part.CanQuery = false
		part.CanTouch = false
		part.CFrame = cf * CFrame.new(p.cf.Position * 1.7) * p.cf.Rotation
		part.Parent = model
	end
	model:SetAttribute("State", name)
	model.Parent = World.model or Room.model
	Objective.bomb.model = model
	Objective.bomb.pos = at
	return at
end

-- Место в зоне, до которого можно дойти: в середине может стоять машина
local function reachable(zone: string): Vector3
	for _ = 1, 16 do
		local p = World.randomPoint(zone, 0.6)
		local id = p and Nav.node(p, p.Y - 1, 2)
		if id then
			return Nav.pos(id) + Vector3.new(0, 1, 0)
		end
	end
	return World.zones[zone].cf.Position
end

-- Следующий шаг миссии. Боты ничего о миссиях не знают: для них это обычные Hold и Case
local function advance()
	local step = Objective.story[Objective.stage + 1]
	if not step then
		won = true
		return
	end
	Objective.stage += 1
	Objective.relief = Objective.stage > 1
	Objective.reserve = Objective.stage < #Objective.story -- до последнего шага павшие возвращаются
	Objective.hold = 0
	dropModel()
	Objective.bomb = { state = "None" }
	World.zones.HoldZone = places[step.At or step.Bag]
	local spot = World.zones.HoldZone.cf.Position
	if step.Bag then
		Objective.mode = "Case"
		Objective.bomb.state = "Dropped"
		spot = reachable("HoldZone")
		place(spot, "Dropped")
		goal = reachable(step.To)
	else
		Objective.mode = "Hold"
		goal = spot
	end
	state:SetAttribute("Hold", 0)
	state:SetAttribute("HoldBy", "")
	state:SetAttribute("BombTeam", "")
	state:SetAttribute("Goal", goal)
	state:SetAttribute("Stage", Objective.stage)
	show()
	for _, player in Room.players do
		local ent = Entities.byPlayer[player]
		if ent and ent.team then
			Net.to(player, "Announce", if ent.team == "T" then step.Do else step.Stop, if Objective.stage == 1 then "Миссия началась" elseif Objective.reserve then "Павшие вернулись на базу" else "Последний шаг: павшие больше не вернутся", ent.team)
		end
	end
end

function Objective.start(mode: string)
	dropModel()
	if Objective.story and places.map == World.id and places.HoldZone then
		World.zones.HoldZone = places.HoldZone
	end
	Objective.story, Objective.stage, Objective.relief, won = nil, 0, false, false
	state:SetAttribute("Stage", 0)
	Objective.mode = mode
	Objective.live = false
	Objective.yielded = nil
	Objective.hold = if mode == "War" then 0.5 else 0
	Objective.reserve = false
	Objective.plan = if math.random() < 0.5 then "SiteA" else "SiteB"
	Objective.bomb = { state = "None" }
	state:SetAttribute("Hold", Objective.hold)
	state:SetAttribute("BombTeam", "")
	state:SetAttribute("HoldBy", "")
	show()
	local map = Maps.get(World.id)
	if mode == "Story" and map and map.Story then
		places = table.clone(World.zones)
		places.map = World.id
		Objective.story = map.Story
		advance()
	end
end

-- Обучение: взведённый заряд уже лежит. toy — только пищит, взорвёт его тот, кто положил
function Objective.prime(pos: Vector3, len: number, toy: boolean?)
	Objective.start("Bomb")
	Objective.live = true
	local bomb = Objective.bomb
	bomb.state, bomb.site = "Planted", "SiteA"
	bomb.endsAt = workspace:GetServerTimeNow() + len
	bomb.explodeAt = if toy then math.huge else os.clock() + len
	place(pos + Vector3.new(0, 2, 0), "Planted")
	show()
end

-- Портфель лежит посреди карты
function Objective.layCase()
	Objective.bomb.state = "Dropped"
	-- на карте, где точка у самой базы, портфель лежит в другом месте
	place(if World.points.Case then World.points.Case.Position + Vector3.new(0, 2, 0) else World.zones.HoldZone.cf.Position, "Dropped")
	show()
end

function Objective.giveBomb(ent)
	Objective.bomb.state = "Carried"
	Objective.bomb.carrier = ent
	Objective.bomb.pos = nil
	dropModel()
	ent.inv[3] = { id = if Objective.mode == "Case" then "CASE" else "C4", mag = 0, reserve = 0, optic = false, fresh = false }
	if ent.char then
		ent.char:SetAttribute("Bomb", true)
	end
	Arsenal.sync(ent)
	if Objective.mode == "Case" then
		state:SetAttribute("BombTeam", ent.team)
		Room.all("Announce", if ent.team == "T" then "Портфель у мятежников" else "Портфель у сил правительства", if Objective.story then "" else "Несут на свою базу", ent.team)
	elseif ent.player then
		Net.to(ent.player, "Announce", "Заряд у вас", "Донесите его до точки А или Б и держите F", "T")
	end
	show()
end

local function stopUse(ent)
	ent.using = false
	ent.use = nil
	if ent.char then
		ent.char:SetAttribute("Busy", "")
	end
	if Objective.bomb.worker == ent then
		Objective.bomb.worker = nil
	end
end
Objective.stopUse = stopUse

function Objective.dropFrom(ent)
	stopUse(ent)
	if Objective.bomb.carrier == ent and Objective.bomb.state == "Carried" then
		ent.inv[3] = nil
		Objective.bomb.carrier = nil
		Objective.bomb.state = "Dropped"
		place(if ent.root then ent.root.Position else World.zones.HoldZone.cf.Position, "Dropped")
		if ent.char then
			ent.char:SetAttribute("Bomb", false)
		end
		show()
		state:SetAttribute("BombTeam", "")
		Room.all("Announce", if Objective.mode == "Case" then "Портфель на земле" else "Заряд на земле", "", "T")
	end
end

-- G с зарядом в руках: кладёт его перед собой, секунды три сам не подберёт
function Objective.toss(ent): boolean
	if Objective.bomb.carrier ~= ent or ent.slot ~= 3 or ent.using then
		return false
	end
	Objective.bomb.skip, Objective.bomb.skipUntil = ent, os.clock() + 3
	Objective.dropFrom(ent)
	Arsenal.best(ent)
	return true
end

local function siteAt(pos: Vector3): string?
	for name in SITE_NAME do
		if World.inZone(name, pos) then
			return name
		end
	end
	return nil
end

-- E нажата или отпущена
function Objective.use(ent, on: boolean): boolean
	if not on then
		stopUse(ent)
		return true
	end
	if not Objective.live or not ent.alive or ent.using or Objective.mode ~= "Bomb" then
		return false
	end
	local bomb = Objective.bomb
	local kind, len = nil, 0
	if ent.team == "T" and bomb.state == "Carried" and bomb.carrier == ent then
		if siteAt(ent.root.Position) then
			kind, len = "Plant", M.PlantTime
		end
	elseif ent.team == "G" and bomb.state == "Planted" and not bomb.worker then
		if (ent.root.Position - bomb.pos).Magnitude < 6.5 then
			kind, len = "Defuse", M.DefuseTime * (if ent.kit then M.KitTime else 1)
			bomb.worker = ent
		end
	end
	if kind then
		ent.using = true
		ent.use = { kind = kind, at = os.clock(), len = len, from = ent.root.Position }
		ent.char:SetAttribute("BusyAt", workspace:GetServerTimeNow())
		ent.char:SetAttribute("BusyLen", len)
		ent.char:SetAttribute("Busy", kind)
		if kind == "Plant" and ent.inv[3] and ent.slot ~= 3 then
			Arsenal.equip(ent, 3) -- заряд виден в руках
		end
		return true
	end
	return false
end

local function finishUse(ent)
	local bomb = Objective.bomb
	local kind = ent.use.kind
	stopUse(ent)
	if kind == "Plant" then
		local site = siteAt(ent.root.Position)
		if not site then
			return
		end
		ent.inv[3] = nil
		ent.char:SetAttribute("Bomb", false)
		bomb.state = "Planted"
		bomb.carrier = nil
		bomb.site = site
		bomb.planter = ent
		bomb.endsAt = workspace:GetServerTimeNow() + M.BombTime
		bomb.explodeAt = os.clock() + M.BombTime
		place(ent.root.Position, "Planted")
		Entities.pay(ent, M.ObjectiveMoney)
		Objective.done(ent)
		if ent.slot == 3 then
			Arsenal.best(ent)
		else
			Arsenal.sync(ent)
		end
		show()
		Room.all("Announce", if site == "SiteA" then "Заряд заложен на точке А" else "Заряд заложен на точке Б", ("До взрыва %d секунд"):format(M.BombTime), "T")
	else
		bomb.state = "Defused"
		bomb.endsAt = 0
		Entities.pay(ent, M.ObjectiveMoney)
		Objective.done(ent)
		if bomb.model then
			bomb.model:SetAttribute("State", "Defused")
		end
		show()
	end
end

local function stepBomb()
	local bomb = Objective.bomb
	local now = os.clock()
	for _, ent in Entities.living() do
		if ent.use and (ent.use.kind == "Plant" or ent.use.kind == "Defuse") then
			local moved = (ent.root.Position - ent.use.from).Magnitude > 2.2
			if moved or now < ent.downUntil then
				stopUse(ent)
			elseif now - ent.use.at >= ent.use.len then
				finishUse(ent)
			end
		end
	end
	-- Носильщик полминуты не отходит от базы — кладёт заряд, чтобы раунд не застрял
	local carrier = bomb.carrier
	if bomb.state == "Carried" and carrier and carrier.root then
		if not bomb.from or (carrier.root.Position - bomb.from).Magnitude > 10 then
			bomb.from, bomb.since = carrier.root.Position, now
		elseif carrier.player and now - bomb.since > 30 then
			bomb.skip, bomb.skipUntil = carrier, now + 15
			Objective.dropFrom(carrier)
		end
	end
	if bomb.state == "Dropped" then
		for _, ent in Entities.living("T") do
			if ent == bomb.skip and now < bomb.skipUntil then
				continue
			end
			if (ent.root.Position - bomb.pos).Magnitude < 5 then
				Objective.giveBomb(ent)
				break
			end
		end
	elseif bomb.state == "Planted" and now >= bomb.explodeAt then
		bomb.state = "Exploded"
		show()
		dropModel()
		Damage.blast(bomb.pos + Vector3.new(0, 1, 0), M.BlastRadius, 260, bomb.planter)
	end
end

-- Где база команды: туда несут портфель
function Objective.home(team: string): Vector3
	if Objective.story then
		return goal
	end
	local points = World.spawns[team]
	return if points[1] then points[1].Position else World.zones.HoldZone.cf.Position
end

local HOME = 16
local function stepCase()
	local bomb = Objective.bomb
	local now = os.clock()
	local ent = bomb.carrier
	if bomb.state == "Dropped" then
		for _, near in Entities.living() do
			if not (near == bomb.skip and now < bomb.skipUntil) and not (Objective.story and near.team == "G") and not near.crawl and (near.root.Position - bomb.pos).Magnitude < 5 then
				Objective.giveBomb(near)
				break
			end
		end
	elseif ent and ent.root then
		if now > (bomb.tellAt or 0) then -- рация выдаёт, где несут: иначе портфель не найти
			bomb.tellAt = now + 4
			bomb.pos = ent.root.Position
			show()
		end
		local gap = ent.root.Position - Objective.home(ent.team)
		if math.abs(gap.Y) < 9 and Vector3.new(gap.X, 0, gap.Z).Magnitude < HOME then
			Entities.pay(ent, M.ObjectiveMoney)
			Objective.done(ent)
			if Objective.story then
				ent.inv[3] = nil
				ent.char:SetAttribute("Bomb", false)
				Arsenal.best(ent)
				advance()
				return
			end
			bomb.state = "Home"
			bomb.team = ent.team
		end
	end
end

local function stepWar(dt: number)
	local t, g = 0, 0
	for _, ent in Entities.living() do
		if World.inZone("HoldZone", ent.root.Position) then
			if ent.team == "T" then
				t += 1
			else
				g += 1
			end
		end
	end
	Objective.hold = math.clamp(Objective.hold + math.clamp(t - g, -3, 3) * dt / 90, 0, 1)
	state:SetAttribute("HoldBy", if t > 0 and g > 0 then "Mixed" elseif t > 0 then "T" elseif g > 0 then "G" else "")
	state:SetAttribute("Hold", math.floor(Objective.hold * 200) / 200)
end

local function stepHold(dt: number)
	local t, g = 0, 0
	for _, ent in Entities.living() do
		if World.inZone("HoldZone", ent.root.Position) then
			if ent.team == "T" then
				t += 1
			else
				g += 1
			end
		end
	end
	local by = ""
	local len = if Objective.story then Objective.story[Objective.stage].Time else M.HoldTime
	if t > 0 and g > 0 then
		by = "Mixed"
	elseif t > 0 then
		by = "T"
		Objective.hold += dt / len * (1 + math.min(t - 1, 2) * 0.12)
	elseif g > 0 then
		by = "G"
		Objective.hold -= dt / len * (if Objective.story then 0.3 else 0.8)
	elseif not Objective.story then
		Objective.hold -= dt / M.HoldTime * 0.2
	end
	Objective.hold = math.clamp(Objective.hold, 0, 1)
	state:SetAttribute("HoldBy", by)
	state:SetAttribute("Hold", math.floor(Objective.hold * 200) / 200)
	if Objective.story and Objective.hold >= 1 then
		for _, ent in Entities.living("T") do
			if World.inZone("HoldZone", ent.root.Position) then
				Entities.pay(ent, M.ObjectiveMoney)
				Objective.done(ent)
			end
		end
		advance()
	end
end

function Objective.step(dt: number)
	if not Objective.live then
		return
	end
	if Objective.mode == "Bomb" then
		stepBomb()
	elseif Objective.mode == "Hold" then
		stepHold(dt)
	elseif Objective.mode == "Case" then
		stepCase()
	elseif Objective.mode == "War" then
		stepWar(dt)
	end
end

-- Победитель и причина, либо nil. timeUp — время раунда вышло.
function Objective.outcome(timeUp: boolean): (string?, string?)
	local t, g = #Entities.living("T"), #Entities.living("G")
	local bomb = Objective.bomb
	if Objective.yielded then
		return Config.Teams[Objective.yielded].Enemy, "Последний боец сложил оружие"
	end
	if Objective.story then
		if won then
			return "T", Objective.story.Win
		elseif Objective.reserve or Objective.relief or t > 0 and g > 0 then
			if timeUp then
				return "G", "Время вышло: дело сорвано"
			end
			return nil, nil
		end
	elseif Objective.mode == "Bomb" then
		if bomb.state == "Exploded" then
			return "T", if bomb.site == "SiteA" then "Точка А взорвана" else "Точка Б взорвана"
		elseif bomb.state == "Defused" then
			return "G", "Заряд обезврежен"
		elseif bomb.state == "Planted" then
			if g == 0 then
				return "T", "Все бойцы правительства выбыли"
			end
			return nil, nil
		end
	elseif Objective.mode == "Hold" and Objective.hold >= 1 then
		return "T", "Точка удержана"
	elseif Objective.mode == "Case" then
		if bomb.state == "Home" then
			return bomb.team, "Портфель на базе"
		elseif timeUp and bomb.carrier then
			return bomb.carrier.team, "Время вышло, портфель у них"
		end
	elseif Objective.mode == "War" then
		if Objective.reserve and not timeUp then
			return nil, nil
		elseif t > 0 and g > 0 and timeUp then
			return if Objective.hold >= 0.5 then "T" else "G", "Время вышло: высота за ними"
		end
	end
	if t == 0 then
		return "G", "Все мятежники выбыли"
	elseif g == 0 then
		return "T", "Все бойцы правительства выбыли"
	end
	if timeUp then
		if Objective.mode == "Elim" or Objective.mode == "Case" then
			if t ~= g then
				return if t > g then "T" else "G", "Время вышло: живых больше"
			end
			return "G", "Время вышло"
		end
		return "G", if Objective.mode == "Bomb" then "Время вышло, точки целы" else "Время вышло, точка не удержана"
	end
	return nil, nil
end

return Objective
