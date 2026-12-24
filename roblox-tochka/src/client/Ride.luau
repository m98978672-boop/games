--[[
	Приезд на автобусе (карты, у которых в Maps есть Ride). Пока идёт закупка, правительство едет к дому:
	автобус тормозит, дверь отъезжает, бойцы встают и выходят по одному. Всё это только картинка: на сервере
	каждый уже стоит там, где окажется, а едет его изображение. Поэтому поездку нечему сломать — ни
	задержке, ни физике, — и у всех она идёт по одним часам: атрибут RideAt матча.
	Место в салоне — атрибут Seat бойца, последнее — за рулём.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)

local Ride = {}
local V3, CF = Vector3.new, CFrame.new

local DRIVE, BRAKE = 7.6, 3.2 -- сколько едет и сколько из этого тормозит
local OPEN, NEXT = 0.9, 0.7 -- дверь; через сколько встаёт следующий
local WALK, RISE = 6.6, 0.7
local FLOOR = 1.5
local SHUT = 3.9 -- дверь закрыта: на столько она впереди своего места
local SEATS = { V3(1.7, FLOOR, 2.4), V3(-1.7, FLOOR, -2.4), V3(-1.7, FLOOR, 2.8), V3(1.7, FLOOR, 7.2), V3(-1.7, FLOOR, 7.4), V3(1.7, FLOOR, -2.2) }
local WHEEL = V3(-1.95, FLOOR, -7.6)

export type Place = { cf: CFrame, sit: number, speed: number }

local bus: any = nil -- { base, length, parts }
local places: { [Model]: Place } = {}
local held: { BasePart } = {}
local engine: Sound? = nil
local told = 0
local over = 0 -- RideAt поездки, которая уже кончилась: второй раз её не показываем

local function smooth(x: number): number
	x = math.clamp(x, 0, 1)
	return x * x * (3 - 2 * x)
end

local function clock(): number?
	local at = State.match:GetAttribute("RideAt") or 0
	if at <= 0 or at == over or State.current() ~= "Freeze" then
		return nil
	end
	return State.now() - at
end

local function build(): any
	local map = State.map()
	local marks, geometry = map and map:FindFirstChild("Markers"), map and map:FindFirstChild("Geometry")
	local stop = marks and marks:FindFirstChild("BusStop") :: BasePart?
	local from = marks and marks:FindFirstChild("BusFrom") :: BasePart?
	if not stop or not from or not geometry then
		return nil
	end
	local out: any = { base = stop.CFrame, length = (stop.Position - from.Position).Magnitude, parts = {}, map = map }
	for _, d in geometry:GetDescendants() do
		if d:IsA("BasePart") and (d.Name == "Bus" or d.Name == "BusDoor" or d.Name == "BusWheel") then
			table.insert(out.parts, { part = d, home = d.CFrame, rel = out.base:ToObjectSpace(d.CFrame), kind = d.Name })
			out.body = out.body or d
		end
	end
	return if out.body then out else nil
end

-- Где автобус на этой секунде: сколько осталось до остановки, с какой скоростью, дверь
local function run(t: number): (number, number)
	local top = bus.length / (DRIVE - BRAKE / 2)
	local left = DRIVE - t
	if left <= 0 then
		return 0, 0
	elseif left < BRAKE then
		return top * left * left / (2 * BRAKE), top * left / BRAKE
	end
	return top * BRAKE / 2 + top * (left - BRAKE), top
end

local function frame(t: number): CFrame
	local gap, speed = run(t)
	local k = math.min(1, speed / 12)
	-- кочки, клевок носом при торможении и отдача, когда встал
	local bump = (math.noise(t * 5.1, 3.3) * 0.16 + math.abs(math.noise(t * 1.3, 9.1)) * 0.1) * k
	local nod = if t < DRIVE - BRAKE then 0 elseif t < DRIVE then -0.022 * smooth((t - DRIVE + BRAKE) / 0.6) else 0.02 * math.exp(-(t - DRIVE) * 2.6) * math.cos((t - DRIVE) * 7)
	return bus.base * CF(0, bump, gap) * CFrame.Angles(nod, 0, math.noise(t * 2.2, 6.4) * 0.03 * k)
end

-- Путь бойца от сиденья до своего места на обочине. Точки в мире, y — под ногами
local function route(seat: Vector3, spot: Vector3): { Vector3 }
	local b = bus.base
	return {
		b * seat,
		b * V3(0, FLOOR, math.min(seat.Z - 1.2, 2)),
		b * V3(0.2, FLOOR, -8.2),
		b * V3(3.3, FLOOR, -8.5),
		b * V3(4.7, 0.75, -8.5),
		b * V3(5.6, 0, -8.5),
		spot,
	}
end

local function walkTo(line: { Vector3 }, far: number): (Vector3, Vector3, boolean)
	for i = 1, #line - 1 do
		local d = line[i + 1] - line[i]
		local len = d.Magnitude
		if far <= len then
			return line[i] + d * (far / math.max(len, 0.01)), d, false
		end
		far -= len
	end
	return line[#line], line[#line] - line[#line - 1], true
end

local function stand(char: Model, root: BasePart, t: number, count: number): Place?
	local n = char:GetAttribute("Seat") or 0
	if n <= 0 then
		return nil
	end
	local seat = if n >= count then WHEEL else SEATS[(n - 1) % #SEATS + 1]
	local up = DRIVE + OPEN + (n - 1) * NEXT
	if t < up then
		-- на кочках и при торможении бойцов качает
		local sway = math.noise(t * 2.4, n * 3.1) * 0.05 * math.min(1, select(2, run(t)) / 10)
		return { cf = frame(t) * CF(seat + V3(0, 3, 0)) * CFrame.Angles(sway, sway * 0.5, sway), sit = 1, speed = 0 }
	end
	local line = route(seat, root.Position - V3(0, 3, 0))
	local rise = smooth((t - up) / RISE)
	local at, way, done = walkTo(line, math.max(0, t - up - RISE * 0.6) * WALK)
	local flat = V3(way.X, 0, way.Z)
	local place = places[char]
	local was = if place then place.cf.LookVector else bus.base.LookVector
	local look = if done then root.CFrame.LookVector elseif flat.Magnitude > 0.05 then flat.Unit else was
	look = was:Lerp(look, 0.16)
	look = V3(look.X, 0, look.Z)
	return {
		cf = CFrame.lookAt(at + V3(0, 3, 0), at + V3(0, 3, 0) + (if look.Magnitude > 0.05 then look else V3(0, 0, -1))),
		sit = 1 - rise,
		speed = if done or t < up + RISE * 0.6 then 0 else WALK,
	}
end

local function finish()
	over = State.match:GetAttribute("RideAt") or 0
	for _, p in bus.parts do
		if p.part.Parent then
			p.part.CFrame = p.home
		end
	end
	for _, root in held do
		root.Anchored = false
	end
	table.clear(held)
	table.clear(places)
	if engine then
		engine:Destroy()
		engine = nil
	end
	bus = nil
end

-- Где показывать бойца. nil — там, где он есть
function Ride.of(char: Model?): Place?
	return char and places[char]
end

function Ride.step()
	local t = clock()
	if not t or State.menu and bus == nil then
		if bus then
			finish()
		end
		return
	end
	if bus and bus.map ~= State.map() then
		finish()
	end
	if not bus then
		bus = build()
		if not bus then
			return
		end
		told = 0
		if t < DRIVE then
			engine = Audio.attach(bus.body, Sounds.Bus.Engine, 150, 9)
		end
	end
	local cf = frame(t)
	local gap, speed = run(t)
	local open = smooth((t - DRIVE - 0.15) / OPEN)
	for _, p in bus.parts do
		if p.part.Parent then
			if p.kind == "BusDoor" then
				p.part.CFrame = cf * CF(0, 0, -SHUT * (1 - open)) * p.rel
			elseif p.kind == "BusWheel" then
				p.part.CFrame = bus.base * CF(0, 0, gap) * p.rel * CFrame.Angles(gap / 1.4, 0, 0)
			else
				p.part.CFrame = cf * p.rel
			end
		end
	end
	local spot = cf * V3(4, 3, -8)
	if engine then
		engine.PlaybackSpeed = 0.42 + speed / 60
		engine.Volume = if t > DRIVE + 6 then 0 else 0.5 + math.min(0.4, speed / 40)
	end
	for i, cue in { { DRIVE - 1.6, Sounds.Bus.Brake }, { DRIVE + 0.05, Sounds.Bus.Air }, { DRIVE + 0.2, Sounds.Bus.Door } } do
		if told < i and t >= cue[1] then
			told = i
			if t < cue[1] + 0.7 then -- вошёл посреди поездки: старое не догоняем
				Audio.at(cue[2], spot, { max = 120, min = 8, wall = false })
			end
		end
	end
	local folder = State.at("Characters")
	local count = 0
	for _, char in folder:GetChildren() do
		count = math.max(count, char:GetAttribute("Seat") or 0)
	end
	for char in places do
		if not char.Parent then
			places[char] = nil
		end
	end
	for _, char in folder:GetChildren() do
		local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
		if root and (char:GetAttribute("HP") or 0) > 0 then
			places[char] = stand(char, root, t, count)
			if char == State.char and bus.faced ~= char and places[char] then
				local _, yaw = bus.base:ToOrientation()
				State.yaw, State.pitch, bus.faced = yaw, -0.05, char -- смотрит вперёд, на дорогу
			end
			if places[char] and not root.Anchored then
				-- настоящее тело стоит на месте; без физики его изображение можно увезти куда угодно
				root.Anchored = true
				table.insert(held, root)
			end
		end
	end
end

return Ride
