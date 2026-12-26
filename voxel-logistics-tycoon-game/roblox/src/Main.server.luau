--!nocheck
-- Сервер: строит карту, хранит компании, проверяет действия, выдаёт машины.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local DataStoreService = game:GetService("DataStoreService")
local RunService = game:GetService("RunService")

local Shared = RS:WaitForChild("Shared")
local Data = require(Shared.Data)
local Rules = require(Shared.Rules)
local B = require(Shared.Builder)
local S = B.S
local SEATS = 5

Players.CharacterAutoLoads = false

local remotes = Instance.new("Folder")
remotes.Name = "Remotes"
local Act = Instance.new("RemoteFunction")
Act.Name = "Act"
Act.Parent = remotes
local StateEv = Instance.new("RemoteEvent")
StateEv.Name = "State"
StateEv.Parent = remotes
remotes.Parent = RS

local store
pcall(function() store = DataStoreService:GetDataStore("CargoTycoon_v1") end)

-- ---------- свет ----------
Lighting.ClockTime = 10
Lighting.Brightness = 2.4
Lighting.Ambient = Color3.fromRGB(118, 122, 128)
Lighting.OutdoorAmbient = Color3.fromRGB(150, 152, 150)
Lighting.EnvironmentDiffuseScale = 0.6
Lighting.ShadowSoftness = 0.5
local atm = Instance.new("Atmosphere")
atm.Density = 0.28
atm.Color = Color3.fromRGB(199, 220, 226)
atm.Decay = Color3.fromRGB(150, 160, 160)
atm.Haze = 1.2
atm.Parent = Lighting

-- ---------- карта ----------
local world = Instance.new("Folder")
world.Name = "World"
world.Parent = workspace
local worldReady = false

-- столкновения только у крупных предметов и заборов, которые стоят на земле
local function solid(w, h, d, cf)
	local wide = (w > 1.2 and d > 1.2) or (math.max(w, d) > 4 and math.min(w, d) > 0.3)
	return h > 2 and wide and cf.Y - h / 2 < 3
end

local function buildWorld()
	for x = -1, 1 do
		for z = -1, 1 do
			local x0, x1 = math.max(-648 * S, x * 2048 - 1024), x * 2048 + 1024
			local g = Instance.new("Part")
			g.Name = "Ground"
			g.Anchored = true
			g.Material = Enum.Material.Grass
			g.Color = Color3.fromRGB(136, 163, 91)
			g.Size = Vector3.new(x1 - x0, 8, 2048)
			g.CFrame = CFrame.new((x0 + x1) / 2, -4.1, z * 2048)
			g.Parent = world
		end
	end
	workspace.Terrain:FillBlock(CFrame.new(-1000 * S, -14, 0), Vector3.new(704 * S, 20, 2000 * S), Enum.Material.Water)
	for i = 1, Data.WORLD_FILES do
		for chunk in string.gmatch(require(Shared.Voxels["World" .. i]), "[^\n]+") do
			local m = Instance.new("Model")
			m.Name = "Chunk"
			B.static(chunk, m, CFrame.new(), nil, solid)
			m.Parent = world
		end
	end
	for _, p in Data.SMOKE do
		local a = Instance.new("Part")
		a.Anchored, a.CanCollide, a.CanQuery, a.Transparency = true, false, false, 1
		a.Size = Vector3.one
		a.Position = Vector3.new(p[1], p[2], p[3]) * S
		local e = Instance.new("ParticleEmitter")
		e.Rate = 3
		e.Lifetime = NumberRange.new(5, 8)
		e.Speed = NumberRange.new(5, 8)
		e.Size = NumberSequence.new(2, 11)
		e.Transparency = NumberSequence.new(0.5, 1)
		e.Acceleration = Vector3.new(1.5, 0, 0.6)
		e.LightInfluence = 1
		e.Parent = a
		a.Parent = world
	end
	worldReady = true
end

-- ---------- базы ----------
local baseModels = {}
local function drawBase(seat, base)
	local origin = CFrame.new(Data.BASE_X[seat + 1] * S, 0, Data.BASE_Z * S)
	baseModels[seat] = baseModels[seat] or {}
	local have, want = baseModels[seat], {}
	if base then
		want.common = "common"
		for _, k in Rules.BASE_ORDER do want[k] = k .. base[k] end
	end
	for k, q in table.clone(have) do
		if want[k] ~= q.key then
			q.model:Destroy()
			have[k] = nil
		end
	end
	for k, key in want do
		if not have[k] then
			local m = Instance.new("Model")
			m.Name = "Base" .. seat .. "_" .. k
			have[k] = { key = key, model = m }
			m.Parent = world
			B.static(Data.BASE[key], m, origin, Color3.fromHex(Data.SEAT_COLOR[seat + 1]), solid)
		end
	end
end

-- ---------- компании ----------
local companies = {} -- [Player] = { s, seat, truck, last, hits }

local function sendAll()
	local pub = {}
	for p, c in companies do
		if not c.ready then continue end
		local fleet = {}
		for _, t in c.s.fleet do table.insert(fleet, { uid = t.uid, model = t.model, trip = t.trip, active = t.uid == c.s.active }) end
		table.insert(pub, { user = p.UserId, name = c.s.company, seat = c.seat, level = Rules.level(c.s.xp), earned = c.s.stats.earned, staff = #c.s.staff, fleet = fleet })
	end
	for p, c in companies do
		if c.ready then StateEv:FireClient(p, c.s, pub) end
	end
end

local function removeTruck(c)
	if c.truck then c.truck.model:Destroy() end
	c.truck = nil
end

local function spawnTruck(p, c, at)
	removeTruck(c)
	local t = Rules.find(c.s.fleet, "uid", c.s.active)
	if not t then return end
	local m = Data.MODELS[t.model]
	local rig = B.vehicle(t.model, false)
	local root, model = rig.root, rig.model
	model.Name = "Truck_" .. p.UserId
	model:SetAttribute("Model", t.model)
	-- невидимый корпус для столкновений
	local hull = Instance.new("Part")
	hull.Name = "Hull"
	hull.Transparency = 1
	hull.CastShadow = false
	hull.Size = Vector3.new(m.w * S * 0.9, 4, m.l * S * 0.96)
	hull.CustomPhysicalProperties = PhysicalProperties.new(0.6, 0, 0.1, 100, 100)
	local hw = Instance.new("Weld")
	hw.Part0, hw.Part1, hw.C0 = root, hull, CFrame.new(0, 3.6, 0)
	hw.Parent = hull
	hull.Parent = model
	-- сиденье смотрит в -Z, а машина в +Z, поэтому разворот
	local seat = Instance.new("VehicleSeat")
	seat.Name = "Seat"
	seat.Transparency = 1
	seat.Size = Vector3.new(2, 0.6, 2)
	seat.HeadsUpDisplay = false
	seat.CanCollide = false
	seat.Massless = true
	seat.MaxSpeed = 0
	seat.Torque = 0
	local sw = Instance.new("Weld")
	sw.Part0, sw.Part1 = root, seat
	sw.C0 = CFrame.new(-m.w * S * 0.18, if m.w > 1.6 then 3.4 else 2.6, m.l * S * 0.3) * CFrame.Angles(0, math.pi, 0)
	sw.Parent = seat
	seat.Parent = model
	local att = Instance.new("Attachment")
	att.Parent = root
	local lv = Instance.new("LinearVelocity")
	lv.Name = "Move"
	lv.Attachment0 = att
	lv.RelativeTo = Enum.ActuatorRelativeTo.World
	lv.VectorVelocity = Vector3.zero
	lv.Parent = root
	local ao = Instance.new("AlignOrientation")
	ao.Name = "Turn"
	ao.Mode = Enum.OrientationAlignmentMode.OneAttachment
	ao.Attachment0 = att
	ao.Responsiveness = 45
	ao.Parent = root
	local b = Data.STOPS["b" .. c.seat]
	local cf = at or CFrame.new(b.x * S, 0.2, (b.z - 4) * S)
	model:PivotTo(cf)
	model.Parent = workspace
	local mass = root.AssemblyMass
	lv.MaxForce = mass * 1500
	ao.MaxTorque = mass * 60000
	ao.CFrame = cf.Rotation
	c.truck, c.last, c.speed = rig, cf.Position, 0
	seat:GetPropertyChangedSignal("Occupant"):Connect(function()
		local hum = seat.Occupant
		if not hum then return end
		if Players:GetPlayerFromCharacter(hum.Parent) ~= p then
			task.defer(function() hum.Sit = false end) -- чужую машину занять нельзя
		elseif root:CanSetNetworkOwnership() then
			root:SetNetworkOwner(p)
		end
	end)
end

local function sit(p, c)
	local ch = p.Character
	local hum = ch and ch:FindFirstChildOfClass("Humanoid")
	local seat = c.truck and c.truck.model:FindFirstChild("Seat")
	if not hum or not seat then return end
	hum.Sit = false
	task.wait(0.1)
	if ch.Parent and seat.Parent then
		ch:PivotTo(seat.CFrame + Vector3.new(0, 3, 0))
		seat:Sit(hum)
	end
end

local function save(p, c)
	if not store then return end
	local ok, err = pcall(function() store:SetAsync("u" .. p.UserId, c.s) end)
	if not ok then warn("Сохранение не удалось:", err) end
end

local function join(p)
	if companies[p] then return end
	local used, seat = {}, nil
	for _, c in companies do used[c.seat] = true end
	for i = 0, SEATS - 1 do
		if not used[i] then
			seat = i
			break
		end
	end
	if not seat then
		p:Kick("На сервере уже 5 компаний. Зайдите на другой сервер.")
		return
	end
	local c = { seat = seat, hits = 0, busy = 0, speed = 0 }
	companies[p] = c -- место занято до конца загрузки
	local now = workspace:GetServerTimeNow()
	c.s = Rules.newGame(seat, p.DisplayName, now)
	if store then
		local ok, saved = pcall(function() return store:GetAsync("u" .. p.UserId) end)
		if companies[p] ~= c then return end
		if ok and type(saved) == "table" and saved.v == 1 then
			c.s = saved
			c.s.company = p.DisplayName
			Rules.reseat(c.s, seat)
		elseif not ok then
			c.noSave = true -- не затираем прогресс, если загрузка сорвалась
			warn("Загрузка не удалась, прогресс этой сессии не сохранится:", saved)
		end
	end
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	for _, n in { "Деньги", "Уровень" } do
		local v = Instance.new("NumberValue")
		v.Name = n
		v.Parent = ls
	end
	ls.Parent = p
	while not worldReady do task.wait(0.2) end
	if companies[p] ~= c then return end
	drawBase(seat, c.s.base)
	local b = Data.STOPS["b" .. seat]
	p.CharacterAdded:Connect(function(ch)
		task.wait(0.2)
		if ch.Parent then ch:PivotTo(CFrame.new((b.x + 5) * S, 5, (b.z - 4) * S)) end
		local hum = ch:WaitForChild("Humanoid")
		hum.Died:Once(function()
			task.wait(3)
			if p.Parent then p:LoadCharacter() end
		end)
	end)
	p:LoadCharacter()
	if companies[p] ~= c then return end
	Rules.settle(c.s, workspace:GetServerTimeNow())
	spawnTruck(p, c)
	c.ready = true
	sendAll()
	task.wait(1)
	if companies[p] == c then sit(p, c) end
end

local function leave(p)
	local c = companies[p]
	if not c then return end
	companies[p] = nil
	removeTruck(c)
	drawBase(c.seat, nil)
	if c.ready and not c.noSave then
		Rules.settle(c.s, workspace:GetServerTimeNow())
		save(p, c)
	end
end

Players.PlayerAdded:Connect(join)
Players.PlayerRemoving:Connect(leave)
for _, p in Players:GetPlayers() do task.spawn(join, p) end
game:BindToClose(function()
	local n = 0
	for p, c in companies do
		if c.ready and not c.noSave then
			n += 1
			task.spawn(function()
				save(p, c)
				n -= 1
			end)
		end
	end
	local t = os.clock()
	while n > 0 and os.clock() - t < 25 do task.wait() end
end)

--- Ближайшая точка на правой полосе дороги
local function onRoad(q)
	local best, bd = nil, math.huge
	q = Vector3.new(q.X, 0, q.Z)
	for _, e in Data.EDGES do
		local u, v = Vector3.new(e[1], 0, e[2]) * S, Vector3.new(e[3], 0, e[4]) * S
		local d = v - u
		local pt = u + d * math.clamp((q - u):Dot(d) / d:Dot(d), 0, 1)
		local r = (pt - q).Magnitude
		if r < bd then
			bd = r
			best = CFrame.new(pt + Vector3.new(-d.Z, 0, d.X).Unit * 3.1 * S + Vector3.new(0, 0.2, 0)) * CFrame.Angles(0, math.atan2(d.X, d.Z), 0)
		end
	end
	return best
end

Act.OnServerInvoke = function(p, a)
	local c = companies[p]
	if not c or not c.ready or type(a) ~= "table" then return { error = "Игра ещё загружается" } end
	if os.clock() - c.busy < 0.1 then return { error = "Слишком быстро" } end
	c.busy = os.clock()
	local now = workspace:GetServerTimeNow()
	if a.type == "recover" then
		-- с грузом на ближайшую дорогу, пустым на базу
		local at = if c.s.job and c.s.job.stage == "deliver" and c.truck then onRoad(c.truck.root.Position) else nil
		spawnTruck(p, c, at)
		task.spawn(sit, p, c)
		return { ok = if at then "Машина на дороге" else "Машина на базе" }
	end
	-- координаты берём только с сервера
	local root = c.truck and c.truck.root
	local pos = if root then root.Position else Vector3.zero
	local clean = { type = a.type, x = pos.X / S, z = pos.Z / S, model = tonumber(a.model) }
	for _, k in { "uid", "id", "key" } do
		if type(a[k]) == "string" and #a[k] < 24 then clean[k] = a[k] end
	end
	if (a.type == "pickup" or a.type == "deliver") and root and root.AssemblyLinearVelocity.Magnitude > 8 then return { error = "Сначала остановитесь" } end
	Rules.settle(c.s, now)
	local err, ok = Rules.apply(c.s, clean, now)
	if not err then
		if a.type == "select" then
			spawnTruck(p, c)
			task.spawn(sit, p, c)
		elseif a.type == "base" then
			task.spawn(drawBase, c.seat, c.s.base)
		end
	end
	sendAll()
	return { error = err, ok = ok }
end

task.spawn(buildWorld)

-- ---------- такт сервера ----------
local acc, saveAt = 0, os.clock() + 90
RunService.Heartbeat:Connect(function(dt)
	for _, c in companies do
		if c.truck and c.truck.root.Parent then
			local v = c.truck.root.AssemblyLinearVelocity.Magnitude / S
			if c.speed - v > 5 and (c.hitAt or 0) < os.clock() then
				c.hits += 1
				c.hitAt = os.clock() + 0.7
			end
			c.speed = v
		end
	end
	acc += dt
	if acc < 1 then return end
	acc = 0
	local now = workspace:GetServerTimeNow()
	Lighting.ClockTime = 7 + now / 720 % 1 * 13.5 -- от утра до вечера за 12 минут
	for p, c in companies do
		if not c.ready then continue end
		Rules.settle(c.s, now)
		if c.truck and c.truck.root.Parent then
			local q = c.truck.root.Position
			local d = (Vector3.new(q.X, 0, q.Z) - Vector3.new(c.last.X, 0, c.last.Z)).Magnitude / S
			if d < 90 then Rules.drive(c.s, d, c.hits) end
			c.last, c.hits = q, 0
			if q.Y < -40 then spawnTruck(p, c) end
		end
		p.leaderstats["Деньги"].Value = c.s.money
		p.leaderstats["Уровень"].Value = Rules.level(c.s.xp)
	end
	sendAll()
	if os.clock() > saveAt then
		saveAt = os.clock() + 90
		for p, c in companies do
			if c.ready and not c.noSave then task.spawn(save, p, c) end
		end
	end
end)
