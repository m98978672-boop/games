--[[
	Бочки, цистерны, трубы и колонки. Уровень жидкости считает сервер, поэтому он один для всех
	и держится весь матч.

	Течь. Дыра спускает жидкость только до своей высоты; пробили ниже — уйдёт ниже; дыра у самого
	пола осушает бочку. Выше уровня ничего не течёт. Скорость — по закону Торричелли: чем больше
	жидкости над дырой, тем сильнее струя.

	Топливо. Полная бочка от первой пули не взрывается: из неё течёт. Искра от следующих попаданий
	в мокрое железо или в лужу поджигает разлитое. Огонь греет бочку, и через несколько секунд её
	рвёт; чем меньше в ней топлива и больше паров, тем раньше и сильнее. Если вверху много дыр,
	пары выходят факелами и бочка выгорает без взрыва. Граната рядом поджигает или рвёт сразу.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Entities = require(script.Parent.Entities)
local Damage = require(script.Parent.Damage)
local Breach = require(script.Parent.Breach)

local Tanks = {}
local F = Config.Fuel
local STEP = 0.1
local FLOW = 0.275 -- полная бочка через одну дыру у пола вытекает примерно за 45 секунд
local MAX_HOLES = 10

local folder = Instance.new("Folder")
folder.Name = "Tanks" -- по одному ObjectValue на пробитую ёмкость, клиенты рисуют по его атрибутам
folder.Parent = Room.folder

local rng = Random.new()
local tanks: { [Instance]: any } = {}
local active: { any } = {}
local fires: { any } = {} -- горящая земля: { pos, radius, till, by }
local era = 0 -- отложенные взрывы прошлого раунда не срабатывают
Tanks.fires = fires

-- Насколько ёмкость уходит вверх и вниз от середины, в каком бы положении она ни лежала
local function measure(part: BasePart): (number, number)
	local s, cf = part.Size, part.CFrame
	if (part :: Part).Shape == Enum.PartType.Cylinder then
		local tilt = math.min(1, math.abs(cf.RightVector.Y))
		local r = math.min(s.Y, s.Z) / 2
		return tilt * s.X / 2 + math.sqrt(1 - tilt * tilt) * r, math.pi * r * r * s.X
	end
	return (math.abs(cf.RightVector.Y) * s.X + math.abs(cf.UpVector.Y) * s.Y + math.abs(cf.LookVector.Y) * s.Z) / 2, s.X * s.Y * s.Z
end

function Tanks.scan(model: Instance)
	Tanks.clear()
	local small = {}
	for _, d in model:GetDescendants() do
		local kind = d:IsA("BasePart") and d:GetAttribute("Liquid")
		if kind and kind ~= "Steam" and (d :: BasePart).CanCollide then
			local part = d :: BasePart
			local half, volume = measure(part)
			local bottom, top = part.Position.Y - half, part.Position.Y + half
			local t = {
				part = part, kind = kind, bottom = bottom, top = top, volume = volume,
				area = (volume / (half * 2)) ^ 0.75, -- большие ёмкости текут дольше, но не весь матч
				level = bottom + half * 2 * rng:NextNumber(0.93, 0.97),
				holes = {}, trim = {}, wide = math.max(part.Size.X, part.Size.Z) / 2,
			}
			t.full = t.level
			tanks[part] = t
			if part.Size.X < 4 and (part :: Part).Shape == Enum.PartType.Cylinder then -- бочка: обручи и знак уйдут вместе с ней
				t.barrel = true
				t.wide = part.Size.Y / 2
				table.insert(small, t)
			end
		end
	end
	for _, d in model:GetDescendants() do
		if #small > 0 and d:IsA("BasePart") and not d.CanCollide and d.Size.Magnitude < 5 then
			for _, t in small do
				if (d.Position - t.part.Position).Magnitude < 1.9 then
					table.insert(t.trim, d)
					break
				end
			end
		end
	end
end

function Tanks.clear()
	era += 1
	table.clear(tanks)
	table.clear(active)
	table.clear(fires)
	folder:ClearAllChildren()
end

local function show(t)
	if not t.card then
		local card = Instance.new("ObjectValue")
		card.Name = t.kind
		card.Value = t.part
		card:SetAttribute("Bottom", t.bottom)
		card:SetAttribute("Volume", t.volume)
		card:SetAttribute("Height", t.top - t.bottom)
		card:SetAttribute("Full", t.full)
		card:SetAttribute("Level", t.level)
		card:SetAttribute("Pos", t.part.Position)
		card:SetAttribute("Wide", t.wide)
		card:SetAttribute("Fire", false)
		card.Parent = folder
		t.card = card
		t.sent = t.level
		table.insert(active, t)
	end
	return t.card
end

local function ground(t): Vector3
	return Vector3.new(t.part.Position.X, t.bottom, t.part.Position.Z)
end

local function reach(t): number
	return t.wide + 2.6 + math.min(4, math.sqrt(math.max(0, t.full - t.level) / (t.top - t.bottom) * t.volume) * 0.45)
end

-- Поджечь ёмкость. Дальше её судьбу решает step
local function ignite(t, by)
	if t.kind ~= "Fuel" or t.fire or t.dead then
		return
	end
	local now = os.clock()
	local fill = (t.level - t.bottom) / (t.top - t.bottom)
	t.fire = now
	t.by = by
	t.boomAt = now + rng:NextNumber(F.Heat[1], F.Heat[2]) * (0.6 + fill * 0.7) * (if t.volume > 60 then 1.6 else 1)
	show(t):SetAttribute("Fire", true)
end

local function burnt(t)
	t.dead, t.fire = true, nil
	t.level = t.bottom
	local card = show(t)
	card:SetAttribute("Fire", false)
	card:SetAttribute("Level", t.bottom)
	card:SetAttribute("Dead", true)
	local part = t.part
	part.Material = Enum.Material.CorrodedMetal
	part.Color = part.Color:Lerp(Color3.fromRGB(26, 23, 21), 0.86)
	part.Reflectance = 0
	for _, d in t.trim do
		if d.Parent then
			d.Material = Enum.Material.CorrodedMetal
			d.Color = Color3.fromRGB(30, 27, 25)
		end
	end
end

local side = RaycastParams.new()
side.FilterType = Enum.RaycastFilterType.Exclude

local function boom(t)
	local part = t.part
	local fill = math.clamp((t.level - t.bottom) / (t.top - t.bottom), 0, 1)
	local radius = math.clamp(F.Radius + t.volume ^ (1 / 3) * 5, F.Radius, F.RadiusMax) * (1.1 - fill * 0.25)
	local at, base, by = part.Position, ground(t), t.by
	burnt(t)
	if t.barrel then
		-- дно вышибло: пустая бочка валится набок
		for _, d in t.trim do
			d:Destroy()
		end
		table.clear(t.trim)
		side.FilterDescendantsInstances = { part, Room.Characters :: Instance }
		local r = part.Size.Y / 2
		for turn = 0, 3 do
			local lie = CFrame.new(base + Vector3.new(0, r, 0)) * CFrame.Angles(0, turn * math.pi / 4 + rng:NextNumber(-0.2, 0.2), 0)
			if not workspace:Raycast(lie.Position, lie.RightVector * 2, side) and not workspace:Raycast(lie.Position, lie.RightVector * -2, side) then
				part.CFrame = lie
				break
			end
		end
	end
	table.insert(fires, { pos = base, radius = math.clamp(radius * 0.24, 5, 13), till = os.clock() + rng:NextNumber(F.Burn[1], F.Burn[2]), by = by })
	local f = fires[#fires]
	Room.all("Blaze", f.pos, f.radius, f.till - os.clock())
	Damage.blast(at, radius, F.Damage * (1.25 - fill * 0.35), by, nil, "Fuel")
end

local function later(sec: number, fn: (any, any) -> (), t, by)
	local mine = era
	task.delay(sec, function()
		if era == mine and not t.dead then
			fn(t, by)
		end
	end)
end

-- Пуля или осколок пробили стенку. normal смотрит наружу
function Tanks.hit(part: Instance, pos: Vector3, normal: Vector3, power: number, by)
	local t = tanks[part]
	if not t then
		return
	end
	if not t.dead then
		local wet = t.level < t.full - 0.02 or #t.holes > 0
		local low = pos.Y - t.bottom < 0.4
		local hole = { y = if low then t.bottom else pos.Y, size = math.clamp(power / 40, 0.5, 2) }
		local at = nil
		for i, other in t.holes do -- очередь в одну точку только расширяет дыру
			if (other.pos - pos).Magnitude < 0.16 then
				at = i
				hole.y = math.min(hole.y, other.y)
				hole.size = math.min(3, other.size + 0.3)
			end
		end
		if not at and #t.holes >= MAX_HOLES then -- жертвуем самой высокой: она первой и пересохнет
			at = 1
			for i, other in t.holes do
				if other.y > t.holes[at].y then
					at = i
				end
			end
			if t.holes[at].y < hole.y then
				at = nil
			end
		end
		if at or #t.holes < MAX_HOLES then
			at = at or #t.holes + 1
			hole.pos, hole.out = pos, normal
			t.holes[at :: number] = hole
			local card = show(t)
			card:SetAttribute("S" .. at, hole.size)
			card:SetAttribute("H" .. at, CFrame.lookAt(pos, pos + normal, if math.abs(normal.Y) > 0.95 then Vector3.xAxis else Vector3.yAxis))
			t.calm = false
		end
		if t.kind == "Fuel" and rng:NextNumber() < (if wet then F.Spark else F.Spark * 0.15) * math.clamp(power / 35, 0.3, 2.2) then
			ignite(t, by)
		end
	end
end

-- Пуля чиркнула по полу: разлитое рядом топливо может вспыхнуть
function Tanks.graze(pos: Vector3, by)
	for _, t in active do
		if t.kind == "Fuel" and not t.dead and not t.fire and t.level < t.full - 0.15 then
			local d = pos - ground(t)
			if math.abs(d.Y) < 1.2 and Vector3.new(d.X, 0, d.Z).Magnitude < reach(t) and rng:NextNumber() < F.Spark * 0.8 then
				ignite(t, by)
			end
		end
	end
end

-- Взрыв рядом: ближнюю бочку рвёт, дальнюю поджигает
function Tanks.heat(pos: Vector3, radius: number, by)
	for part, t in tanks do
		if t.kind == "Fuel" and not t.dead and (part :: BasePart).Parent then
			local gap = ((part :: BasePart).Position - pos).Magnitude - t.wide
			if gap < radius * 0.62 then
				local skip = table.clone(t.trim)
				table.insert(skip, part)
				table.insert(skip, Room.Characters :: Instance)
				side.FilterDescendantsInstances = skip
				local up = pos + Vector3.new(0, 0.6, 0)
				if not workspace:Raycast(up, (part :: BasePart).Position - up, side) then
					if gap < radius * 0.26 then
						later(rng:NextNumber(0.12, 0.5), function(tank, who)
							tank.by = who
							boom(tank)
						end, t, by)
					else
						later(rng:NextNumber(0.2, 0.9), ignite, t, by)
					end
				end
			end
		end
	end
end

-- Откуда боту пора уходить
function Tanks.danger(pos: Vector3): Vector3?
	for _, f in fires do
		if (f.pos - pos).Magnitude < f.radius + 4 then
			return f.pos
		end
	end
	for _, t in active do
		if t.fire and (t.part.Position - pos).Magnitude < 20 then
			return ground(t)
		end
	end
	return nil
end

local LEGS = { "LegL", "LegR", "LegL", "LegR", "Stomach", "ArmL", "ArmR" }
local PART = { LegL = "LeftLowerLeg", LegR = "RightLowerLeg", Stomach = "LowerTorso", ArmL = "LeftLowerArm", ArmR = "RightLowerArm" }
local function scorch(pos: Vector3, radius: number, by)
	for _, ent in table.clone(Entities.list) do
		if ent.alive and ent.root then
			local d = ent.root.Position - Vector3.new(0, 3, 0) - pos
			if d.Y > -2 and d.Y < 4 and Vector3.new(d.X, 0, d.Z).Magnitude < radius then
				local zone = LEGS[rng:NextInteger(1, #LEGS)]
				Damage.apply(ent, {
					amount = F.Fire * 0.5, cause = "Fire", zone = zone, part = PART[zone],
					attacker = if by and by.team ~= ent.team then by else nil,
					pos = ent.root.Position, dir = Vector3.yAxis,
				})
			end
		end
	end
end

-- Льёт ли на предмет: лужа под ним или струя, которая бьёт из дыры по дуге
local function wets(t, part: BasePart): boolean
	local at, base = part.Position, ground(t)
	local side = Vector3.new(at.X - base.X, 0, at.Z - base.Z).Magnitude
	if side > 14 then
		return false
	elseif side < reach(t) and at.Y - part.Size.Y / 2 - base.Y < 0.5 and at.Y > base.Y - 1 then
		return true
	end
	for _, hole in t.holes do
		local head = t.level - hole.y
		local out = Vector3.new(hole.out.X, 0, hole.out.Z)
		if head > 0.05 and out.Magnitude > 0.3 then
			out = out.Unit
			local along = (at - hole.pos):Dot(out)
			local off = Vector3.new(at.X - hole.pos.X, 0, at.Z - hole.pos.Z) - out * along
			if along > 0 and off.Magnitude < 0.7 + part.Size.X * 0.4 and math.abs(hole.pos.Y - along * along / (4 * head) - at.Y) < part.Size.Y / 2 + 0.5 then
				return true
			end
		end
	end
	return false
end

local wait, tick2 = 0, 0
function Tanks.step(dt: number)
	wait += dt
	if wait < STEP then
		return
	end
	local h = math.min(wait, 0.3)
	wait = 0
	tick2 += h
	local hurt = tick2 >= 0.5
	if hurt then
		tick2 = 0
	end
	local now = os.clock()
	for i = #fires, 1, -1 do
		local f = fires[i]
		if now > f.till then
			table.remove(fires, i)
		elseif hurt then
			scorch(f.pos, f.radius, f.by)
		end
	end
	if hurt and #active > 0 then
		Breach.soak(function(part)
			for _, t in active do
				if not t.dead and t.level < t.full - 0.06 and wets(t, part) then
					return true
				end
			end
			return false
		end)
	end
	for _, t in table.clone(active) do
		if t.dead then
			continue
		end
		if not t.calm then
			local flow, low = 0, math.huge
			for _, hole in t.holes do
				local head = t.level - hole.y
				if head > 0 then
					flow += math.sqrt(head) * hole.size
				end
				low = math.min(low, hole.y)
			end
			if t.level - low < 0.03 then
				t.level = math.min(t.level, low)
				t.calm = true -- дальше течь нечему, пока не пробьют ниже
			else
				t.level = math.max(low, t.level - FLOW * flow / t.area * h)
			end
			if t.calm or t.sent - t.level > 0.04 then
				t.sent = t.level
				t.card:SetAttribute("Level", t.level)
			end
		end
		if t.fire then
			local vents = 0
			for _, hole in t.holes do
				vents += if hole.y > t.level then hole.size else 0
			end
			if vents >= F.Vents then
				-- пары выходят факелами: давление не копится, бочка просто выгорает
				t.boomAt = math.huge
				t.outAt = t.outAt or now + rng:NextNumber(14, 22)
			end
			if t.outAt and now > t.outAt then
				burnt(t)
			elseif now > t.boomAt then
				boom(t)
			elseif hurt then
				scorch(ground(t), reach(t), t.by)
				for _, other in tanks do -- соседние бочки разогреваются от огня
					if other ~= t and other.kind == "Fuel" and not other.fire and not other.dead and (other.part.Position - t.part.Position).Magnitude < reach(t) + other.wide + 1 then
						other.warm = (other.warm or 0) + 0.5
						if other.warm > 4 then
							ignite(other, t.by)
						end
					end
				end
			end
		end
	end
end

-- Новый раунд: огонь потушен, горевшее выгорело. Дыры и уровень остаются
function Tanks.calm()
	era += 1
	table.clear(fires)
	for _, t in active do
		if t.fire then
			burnt(t)
		end
	end
end

-- для проверок
function Tanks.of(part: Instance): any
	return tanks[part]
end
function Tanks.all(): { [Instance]: any }
	return tanks
end
Tanks.ignite = ignite

Damage.spill = Tanks.hit
Damage.heat = Tanks.heat

return Tanks
