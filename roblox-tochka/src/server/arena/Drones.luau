--[[
	FPV-дроны. В режиме 15 на 15 в каждом втором раунде по два случайных бойца команды получают
	дрон с зарядом, раз за матч на человека. Операторам дрон положен в каждом втором раунде везде.
	Глушитель (класс) рвёт связь чужому дрону, если тот держится рядом. Дроном управляет клиент, но верит ему
	сервер только в пределах скорости и луча: сквозь стену не пролететь, быстрее не разогнаться.
	Столкновение, попадание пули, конец батареи — взрыв.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Weapons = require(Shared.Weapons)
local Classes = require(Shared.Classes)
local Entities = require(script.Parent.Entities)
local Damage = require(script.Parent.Damage)
local AntiCheat = require(script.Parent.Parent.AntiCheat)
local Bullets = require(script.Parent.Bullets)

local Drones = {}
local D = Config.Drone
local live: { any } = {}
local folder = Room.Drones

local ray = RaycastParams.new()
ray.FilterType = Enum.RaycastFilterType.Exclude
ray.CollisionGroup = "Bullets"

local function ignore()
	local list: { Instance } = { folder }
	for _, name in { "Characters", "Drops" } do
		local f = (Room :: any)[name]
		if f then
			table.insert(list, f)
		end
	end
	ray.FilterDescendantsInstances = list
end

local function build(cf: CFrame, team: string): BasePart
	local body = Instance.new("Part")
	body.Name = "Drone"
	body.Size = Vector3.new(2, 0.9, 2)
	body.Transparency = 1
	body.Anchored, body.CanCollide, body.CanTouch, body.CastShadow = true, false, false, false
	body.CFrame = cf
	local function bit(size: Vector3, at: CFrame, color: Color3, mat: Enum.Material, clear: number?)
		local p = Instance.new("Part")
		p.Size, p.Color, p.Material, p.Transparency = size, color, mat, clear or 0
		p.CanCollide, p.CanQuery, p.CanTouch, p.Massless = false, false, false, true
		p.CFrame = cf * at
		local w = Instance.new("WeldConstraint")
		w.Part0, w.Part1 = body, p
		w.Parent = p
		p.Parent = body
	end
	local dark, carbon = Color3.fromRGB(28, 29, 31), Enum.Material.Metal
	bit(Vector3.new(0.5, 0.28, 1.1), CFrame.new(), dark, carbon)
	bit(Vector3.new(0.36, 0.3, 0.7), CFrame.new(0, 0.28, 0.1), Color3.fromRGB(56, 74, 98), Enum.Material.SmoothPlastic)
	bit(Vector3.new(0.34, 0.34, 1.5), CFrame.new(0, -0.32, -0.15), Color3.fromRGB(88, 94, 62), carbon) -- заряд
	bit(Vector3.new(0.14, 0.14, 0.1), CFrame.new(0, 0.08, -0.6), if team == "T" then Color3.fromRGB(255, 150, 60) else Color3.fromRGB(90, 170, 255), Enum.Material.Neon)
	for i = 0, 3 do
		local turn = CFrame.Angles(0, math.rad(45 + i * 90), 0)
		bit(Vector3.new(0.12, 0.1, 1.3), turn * CFrame.new(0, 0, -0.65), dark, carbon)
		bit(Vector3.new(0.9, 0.03, 0.9), turn * CFrame.new(0, 0.16, -1.25), Color3.fromRGB(60, 62, 64), Enum.Material.SmoothPlastic, 0.55)
	end
	body:SetAttribute("Team", team)
	body.Parent = folder
	return body
end

local function finish(d, boom: boolean)
	local i = table.find(live, d)
	if not i then
		return
	end
	table.remove(live, i)
	local pos = d.part.Position
	d.part:Destroy()
	if d.ent.drone == d then
		d.ent.drone = nil
	end
	if d.ent.char then
		d.ent.char:SetAttribute("Pilot", nil)
	end
	if d.ent.player then
		Net.to(d.ent.player, "Drone", "End")
	end
	if boom then
		Damage.blast(pos, D.Radius, D.Damage, d.ent, Weapons.get("FPV"))
	end
end

-- Можно ли поднять дрон прямо отсюда
local function pad(ent): Vector3?
	local from = ent.root.Position + Vector3.new(0, 1.5, 0)
	ignore()
	local up = from + Vector3.new(0, 5, 0)
	return if workspace:Raycast(from, up - from, ray) then nil else up
end

function Drones.launch(ent): boolean
	if ent.drone ~= "Ready" or not Damage.Active or not ent.alive or ent.out or ent.reel or ent.using or ent.drag then
		return false
	end
	local at = pad(ent)
	if not at then
		if ent.player then
			Net.to(ent.player, "Announce", "Здесь не взлететь", "Выйдите из-под крыши", "Deny")
		end
		return false
	end
	local now = os.clock()
	local d: any = { ent = ent, part = build(CFrame.new(at) * ent.root.CFrame.Rotation, ent.team), pos = at, vel = Vector3.zero, at = now, born = now, dieAt = now + D.Battery }
	ent.drone = d
	ent.char:SetAttribute("Pilot", true)
	ent.card:SetAttribute("Drone", nil)
	table.insert(live, d)
	if ent.player then
		Net.to(ent.player, "Drone", "Fly", d.part, workspace:GetServerTimeNow() + D.Battery)
	end
	return true
end

-- Сдвинуть дрон: луч вдоль пути и бойцы рядом с ним
local function fly(d, to: Vector3, look: Vector3)
	ignore()
	local seg = to - d.pos
	local hit = if seg.Magnitude > 1e-3 then workspace:Raycast(d.pos, seg, ray) else nil
	if hit then
		to = hit.Position + hit.Normal * 0.4
	end
	for _, foe in Entities.living() do
		if foe.root and foe ~= d.ent and foe.team ~= d.ent.team then
			local line = to - d.pos
			local k = if line.Magnitude > 1e-3 then math.clamp((foe.root.Position - d.pos):Dot(line) / line:Dot(line), 0, 1) else 0
			if (d.pos + line * k - foe.root.Position).Magnitude < 2.8 then
				to, hit = d.pos + line * k, true :: any
				break
			end
		end
	end
	d.pos = to
	d.part.CFrame = CFrame.lookAt(to, to + look)
	if hit then
		finish(d, true)
	end
end

function Drones.move(ent, pos: Vector3, look: Vector3)
	local d = ent.drone
	if type(d) ~= "table" or d.falling then
		return
	end
	local now = os.clock()
	local gap = math.min(now - d.at, 0.6)
	d.at = now
	local seg = pos - d.pos
	local most = D.Speed * 1.15 * gap + 3
	if seg.Magnitude > most then
		if seg.Magnitude > most * 3 + 20 and ent.player then
			AntiCheat.flag(ent.player, "дрон летит быстрее возможного", 6)
		end
		pos = d.pos + seg.Unit * most
	end
	d.vel = (pos - d.pos) / math.max(gap, 0.03)
	fly(d, pos, look)
end

function Drones.boom(ent)
	if type(ent.drone) == "table" then
		finish(ent.drone, true)
	end
end

-- Чужой дрон рядом: по нему стреляют
function Drones.near(pos: Vector3, team: string, reach: number): Vector3?
	for _, d in live do
		if d.ent.team ~= team and (d.pos - pos).Magnitude < reach then
			return d.pos
		end
	end
	return nil
end

-- Пуля попала в корпус
Drones.downed = function(_ent) end
Bullets.struck = function(part: Instance, by)
	for _, d in live do
		if d.part == part then
			if by and by.team ~= d.ent.team then
				Drones.downed(by)
			end
			finish(d, true)
			return
		end
	end
end

-- Бот-оператор: набрать высоту, пройти над крышами, упасть на цель
local function pilot(d, now: number, dt: number)
	local goal
	local foe = d.foe
	if not foe or not foe.alive or foe.out or not foe.root then
		local best = 1e9
		d.foe = nil
		for _, e in Entities.living(Config.Teams[d.ent.team].Enemy) do
			local dist = (e.root.Position - d.pos).Magnitude
			-- цель должна быть под открытым небом
			if dist < best and not workspace:Raycast(e.root.Position + Vector3.new(0, 3, 0), Vector3.new(0, 60, 0), ray) then
				best, d.foe = dist, e
			end
		end
		foe = d.foe
	end
	local top = 52
	if d.pos.Y < top - 6 and not d.dive then
		goal = Vector3.new(d.pos.X, top + 8, d.pos.Z)
	elseif foe then
		local to = foe.root.Position + foe.root.AssemblyLinearVelocity * 0.35
		if Vector3.new(to.X - d.pos.X, 0, to.Z - d.pos.Z).Magnitude < 34 then
			d.dive = true
		end
		goal = if d.dive then to + d.miss else Vector3.new(to.X, top, to.Z)
	else
		goal = d.pos + Vector3.new(0, 0.1, 0)
	end
	local want = goal - d.pos
	local v = if want.Magnitude > 1 then want.Unit * D.Speed * (if d.dive then 0.8 else 0.6) else Vector3.zero
	d.vel = d.vel:Lerp(v, math.min(1, dt * 3))
	fly(d, d.pos + d.vel * dt, if d.vel.Magnitude > 1 then d.vel.Unit else Vector3.new(0, 0, -1))
end

-- Чужие глушители рядом: связь слабеет и через пару секунд рвётся. Очки второго уровня метят дрон своим
local function jam(d, dt: number)
	local J = Classes.Jammer
	local near, marked = 0, false
	for _, foe in Entities.living(Config.Teams[d.ent.team].Enemy) do
		if foe.class == "Jammer" and foe.root then
			local far = (foe.root.Position - d.pos).Magnitude
			near = math.max(near, 1 - far / J.Radius)
			marked = marked or (foe.level >= 2 and far < J.Mark)
		end
	end
	d.jam = math.clamp((d.jam or 0) + (if near > 0 then (0.6 + near) * dt / J.Time else -dt * 0.5), 0, 1)
	local shown = math.round(d.jam * 10) / 10
	if d.part:GetAttribute("Jam") ~= shown then
		d.part:SetAttribute("Jam", shown)
	end
	if d.part:GetAttribute("Mark") ~= marked then
		d.part:SetAttribute("Mark", marked)
	end
	return d.jam >= 1
end

function Drones.step(dt: number)
	local now = os.clock()
	for _, d in live do
		if not d.falling and jam(d, dt) then
			d.dieAt = 0
		end
	end
	for _, d in table.clone(live) do
		local ent = d.ent
		if d.falling or not ent.alive or ent.out or not ent.root or now > d.dieAt then
			-- оператор выбыл или села батарея: дрон падает и рвётся о землю
			if not d.falling then
				d.falling = true
				d.dieAt = now + 5
				if ent.player then
					Net.to(ent.player, "Drone", "End")
				end
			elseif now > d.dieAt then
				finish(d, true)
				continue
			end
			d.vel += Vector3.new(0, -90, 0) * dt
			fly(d, d.pos + d.vel * dt, d.part.CFrame.LookVector)
		elseif ent.bot then
			d.miss = d.miss or Vector3.new(math.random() * 8 - 4, 0, math.random() * 8 - 4)
			ignore()
			pilot(d, now, dt)
		end
	end
	for _, ent in Entities.list do
		if ent.bot and ent.drone == "Ready" and Damage.Active and ent.alive and now > (ent.droneAt or 0) then
			ent.droneAt = now + 2
			Drones.launch(ent)
		end
	end
end

-- Раздать дроны перед раундом. Живым игрокам — в первую очередь
function Drones.round(round: number, siege: boolean)
	Drones.clear()
	if round % 2 ~= 0 then
		return
	end
	for _, ent in Entities.list do
		if ent.team and ent.class == "Operator" then
			ent.drone = "Ready"
			ent.card:SetAttribute("Drone", true)
			if ent.player then
				Net.to(ent.player, "Announce", "Ваш дрон готов", "N — взлёт из-под открытого неба, ЛКМ — подрыв", ent.team)
			end
		end
	end
	if not siege then
		return
	end
	for _, team in { "T", "G", "T", "G" } do -- по два на команду
		local people, bots = {}, {}
		for _, ent in Entities.list do
			if ent.team == team and not ent.hadDrone and not ent.drone then
				table.insert(if ent.player then people else bots, ent)
			end
		end
		local pool = if #people > 0 then people else bots
		if #pool > 0 then
			local ent = pool[math.random(1, #pool)]
			ent.hadDrone, ent.drone = true, "Ready"
			ent.droneAt = os.clock() + Config.Match.FreezeTime + 8 + math.random() * 20
			ent.card:SetAttribute("Drone", if ent.player then true else nil)
			if ent.player then
				Net.to(ent.player, "Announce", "У вас FPV-дрон с зарядом", "N — взлёт из-под открытого неба, ЛКМ — подрыв. Один раз за матч", ent.team)
			end
		end
	end
end

-- «Война»: каждые пять минут дроны получают трое случайных в каждой команде
function Drones.deal(count: number)
	for _, team in { "T", "G" } do
		local pool = {}
		for _, ent in Entities.list do
			if ent.team == team and ent.alive and not ent.out and not ent.drone then
				table.insert(pool, ent)
			end
		end
		for _ = 1, math.min(count, #pool) do
			local ent = table.remove(pool, math.random(1, #pool))
			ent.drone = "Ready"
			ent.droneAt = os.clock() + 5 + math.random() * 40
			ent.card:SetAttribute("Drone", if ent.player then true else nil)
			if ent.player then
				Net.to(ent.player, "Announce", "У вас FPV-дрон с зарядом", "N — взлёт из-под открытого неба, ЛКМ — подрыв", ent.team)
			end
		end
	end
end

function Drones.clear()
	for _, d in table.clone(live) do
		finish(d, false)
	end
	for _, ent in Entities.list do
		ent.drone = nil
		ent.card:SetAttribute("Drone", nil)
	end
end

function Drones.reset()
	Drones.clear()
	for _, ent in Entities.list do
		ent.hadDrone = nil
	end
end

return Drones
