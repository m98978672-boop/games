--!nocheck
-- Собирает воксельные модели из компактных данных. 1 метр = 3 стада.
local Data = require(script.Parent.Data)
local Voxels = script.Parent.Voxels

local B = {}
B.S = 3
local S = B.S
local K = S / 100 -- данные записаны в сантиметрах

local colors = {}
local function color(hex)
	local c = colors[hex]
	if not c then
		c = Color3.fromHex(hex)
		colors[hex] = c
	end
	return c
end

local proto = Instance.new("Part")
proto.Anchored = true
proto.CanTouch = false
proto.CanQuery = false
proto.CanCollide = false
proto.TopSurface = Enum.SurfaceType.Smooth
proto.BottomSurface = Enum.SurfaceType.Smooth
proto.Material = Enum.Material.SmoothPlastic

--- line: "x,y,z,w,h,d,hex[,1]", y - низ коробки, 1 - светится
function B.part(line, seatColor)
	local v = string.split(line, ",")
	local w, h, d = v[4] * K, v[5] * K, v[6] * K
	local p = proto:Clone()
	p.Size = Vector3.new(math.max(0.05, w), math.max(0.05, h), math.max(0.05, d))
	local c = color(v[7])
	-- пурпурный в данных базы означает цвет компании
	if seatColor and c.G == 0 and c.R == c.B and c.R > 0.1 then c = seatColor:Lerp(Color3.new(), 1 - c.R) end
	p.Color = c
	if v[8] then p.Material = Enum.Material.Neon end
	return p, CFrame.new(v[1] * K, v[2] * K + h / 2, v[3] * K), w, h, d
end

local lines -- строки моделей, индекс = номер модели
local function vehicleLine(i)
	if not lines then
		lines = {}
		for n = 1, Data.VEHICLE_FILES do
			for l in string.gmatch(require(Voxels["Vehicles" .. n]), "[^\n]+") do table.insert(lines, l) end
		end
	end
	return lines[i]
end

local function weld(root, p, cf)
	local w = Instance.new("Weld")
	w.Part0, w.Part1, w.C0 = root, p, cf
	w.Parent = p
	return w
end

-- Готовый зацикленный звук двигателя из Creator Store: "Engine Sound Loop 7" (Czlopek, asset 6667206432).
-- Громкость и тон (PlaybackSpeed) выставляет клиент по скорости и расстоянию.
local function engineSound(parent, pitch)
	local s = Instance.new("Sound")
	s.Name, s.SoundId, s.Looped, s.Volume = "EngineSound", "rbxassetid://6667206432", true, 0
	s.PlaybackSpeed, s.RollOffMinDistance, s.RollOffMaxDistance = pitch or 1, 8, 200
	s.RollOffMode = Enum.RollOffMode.Linear
	s.Parent = parent
	return s
end

local function makeRoot(name, anchored)
	local r = proto:Clone()
	r.Name = name
	r.Size = Vector3.new(1, 1, 1)
	r.Transparency = 1
	r.CastShadow = false
	r.Anchored = anchored
	return r
end

--- Возвращает таблицу: model, root, trailer, part, wheels, hitch, kind, pivot.
-- anchored = true: декоративная машина, которую двигает клиент
function B.vehicle(id, anchored)
	local m = Data.MODELS[id] or Data.PASSENGER[id - #Data.MODELS] -- легковые и автобусы трафика идут после 700 грузовых
	local f = string.split(vehicleLine(id), "|")
	local model = Instance.new("Model")
	model.Name = m.name
	local root = makeRoot("Root", anchored)
	root.Parent = model
	model.PrimaryPart = root
	local rig = { model = model, root = root, wheels = {}, hitch = f[5] * K, spin = 0 }
	rig.sound = engineSound(root, if id <= #Data.MODELS then 1 else 1.35)
	local function group(data, to)
		for l in string.gmatch(data, "[^;]+") do
			local p, cf = B.part(l)
			p.Anchored = false
			p.Massless = true
			weld(to, p, cf)
			p.Parent = model
		end
	end
	group(f[1], root)
	local function sub(name, c0)
		local r = makeRoot(name, false)
		r.Massless = true
		r.Parent = model
		return r, weld(root, r, c0)
	end
	if f[2] ~= "" then
		rig.trailer, rig.trailerWeld = sub("Trailer", CFrame.new(0, 0, rig.hitch))
		group(f[2], rig.trailer)
	end
	if f[3] ~= "" then
		local q = string.split(f[6], ",")
		rig.kind = q[1]
		rig.pivot = CFrame.new(q[2] * K, q[3] * K, q[4] * K)
		rig.part, rig.partWeld = sub("Moving", rig.pivot)
		group(f[3], rig.part)
	end
	local maxZ, minZ = -math.huge, math.huge
	for l in string.gmatch(f[4], "[^;]+") do
		local v = string.split(l, ",")
		if v[6] ~= "1" then maxZ = math.max(maxZ, v[3] * K); minZ = math.min(minZ, v[3] * K) end
	end
	rig.wb = math.max(1.2, maxZ - minZ) -- колёсная база для руля
	for l in string.gmatch(f[4], "[^;]+") do
		local v = string.split(l, ",")
		local r, wd = v[4] * K, v[5] * K
		local w = proto:Clone()
		w.Shape = Enum.PartType.Cylinder
		w.Size = Vector3.new(wd, r * 2, r * 2)
		w.Color = Color3.fromRGB(38, 40, 42)
		w.Anchored = false
		w.Massless = true
		local at = CFrame.new(v[1] * K, v[2] * K, v[3] * K)
		local joint = weld(if v[6] == "1" then rig.trailer else root, w, at)
		w.Parent = model
		local hub = proto:Clone()
		hub.Size = Vector3.new(wd + 0.12, r * 1.1, r * 0.35)
		hub.Color = Color3.fromRGB(176, 182, 184)
		hub.Anchored = false
		hub.Massless = true
		weld(w, hub, CFrame.new())
		hub.Parent = model
		table.insert(rig.wheels, { joint = joint, at = at, r = r, front = v[6] ~= "1" and v[3] * K >= maxZ - 0.01 })
	end
	-- лампочки: фары и поворотники спереди, габариты/стопы/поворотники сзади (на прицепе, если есть)
	local lampProto = proto:Clone()
	lampProto.Material = Enum.Material.Neon
	lampProto.Anchored, lampProto.Massless, lampProto.CanCollide = false, true, false
	lampProto.TopSurface, lampProto.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	local function lamp(parent, x, y, z, wdt, name)
		local lp = lampProto:Clone()
		lp.Name = name
		lp.Size = Vector3.new(wdt, 0.7, 0.3)
		weld(parent, lp, CFrame.new(x, y, z))
		lp.Parent = model
		return lp
	end
	local fx, fz = m.w * S * 0.5 - 1.3, m.l * S * 0.5 + 0.15
	local L = {}
	L.headL, L.headR = lamp(root, -fx, 3.1, fz, 1.7, "HeadL"), lamp(root, fx, 3.1, fz, 1.7, "HeadR")
	L.indFL, L.indFR = lamp(root, -fx - 1.15, 3.1, fz, 0.9, "IndFL"), lamp(root, fx + 1.15, 3.1, fz, 0.9, "IndFR")
	local rear = rig.trailer or root
	local rz = if rig.trailer then -((m.trailer or 8) * S) + 0.6 else -(m.l * S * 0.5) - 0.15
	L.tailL, L.tailR = lamp(rear, -fx, 3.1, rz, 1.7, "TailL"), lamp(rear, fx, 3.1, rz, 1.7, "TailR")
	L.indRL, L.indRR = lamp(rear, -fx - 1.15, 3.1, rz, 0.9, "IndRL"), lamp(rear, fx + 1.15, 3.1, rz, 0.9, "IndRR")
	rig.lampParts = L
	local beamPart = proto:Clone()
	beamPart.Name, beamPart.Size = "Beam", Vector3.new(1, 1, 1)
	beamPart.Transparency, beamPart.Anchored, beamPart.Massless, beamPart.CanCollide, beamPart.CanTouch, beamPart.CanQuery = 1, false, true, false, false, false
	beamPart.CastShadow = false
	local beam = Instance.new("SpotLight")
	beam.Name, beam.Angle, beam.Range, beam.Brightness = "BeamLight", 42, 95, 0
	beam.Color, beam.Shadows = Color3.fromHex("ffedb5"), false
	beam.Parent = beamPart
	weld(root, beamPart, CFrame.new(0, 3.2, fz) * CFrame.Angles(0, math.pi, 0))
	beamPart.Parent = model
	rig.beam = beam
	return rig
end

--- Подвижная деталь: барабан, самосвальный кузов, стрела, маячок
function B.animatePart(rig, t, work)
	if not rig.partWeld then return end
	local k, r = rig.kind, CFrame.new()
	if k == "spin" then
		r = CFrame.Angles(0, 0, t * 0.9)
	elseif k == "beacon" then
		r = CFrame.Angles(0, t * 5, 0)
	elseif k == "tilt" then
		r = CFrame.Angles(-0.75 * work, 0, 0)
	elseif k == "sway" then
		r = CFrame.Angles(0, work * 1.3 * math.sin(t * 0.5), 0)
	end
	rig.partWeld.C0 = rig.pivot * r
end

function B.spinWheels(rig, studs, steer)
	rig.spin += studs / rig.wheels[1].r
	for _, w in rig.wheels do
		if w.front and steer then w.joint.C0 = w.at * CFrame.Angles(0, steer, 0) * CFrame.Angles(rig.spin, 0, 0)
		else w.joint.C0 = w.at * CFrame.Angles(rig.spin, 0, 0) end
	end
end

--- Динамика лампочек: o = { head, brake, left, right, hazard } (left/right/hazard уже мигают по фазе снаружи)
local C_HEAD_ON, C_HEAD_OFF = Color3.fromHex("fff0b3"), Color3.fromHex("6b6852")
local C_BRAKE, C_TAIL, C_TAIL_OFF = Color3.fromHex("ff2a18"), Color3.fromHex("c4170d"), Color3.fromHex("571109")
local C_IND_ON, C_IND_OFF = Color3.fromHex("ffa018"), Color3.fromHex("7a4a08")
function B.lamps(rig, o)
	local L = rig.lampParts
	if not L then return end
	local hc = if o.head then C_HEAD_ON else C_HEAD_OFF
	L.headL.Color, L.headR.Color = hc, hc
	local tc = if o.brake then C_BRAKE elseif o.head then C_TAIL else C_TAIL_OFF
	L.tailL.Color, L.tailR.Color = tc, tc
	local li = if o.hazard or o.left then C_IND_ON else C_IND_OFF
	local ri = if o.hazard or o.right then C_IND_ON else C_IND_OFF
	L.indFL.Color, L.indRL.Color = li, li
	L.indFR.Color, L.indRR.Color = ri, ri
	if rig.beam then rig.beam.Brightness = if o.head then 2.6 else 0 end
end

--- Строит группу закреплённых коробок. solid решает, нужны ли столкновения
function B.static(data, parent, origin, seatColor, solid)
	local n = 0
	for l in string.gmatch(data, "[^;]+") do
		local p, cf, w, h, d = B.part(l, seatColor)
		p.CFrame = origin * cf
		if solid(w, h, d, cf) then p.CanCollide = true end
		if math.max(w, h, d) < 4 or h < 0.7 then p.CastShadow = false end
		p.Parent = parent
		n += 1
		if n % 500 == 0 then task.wait() end
	end
end

--- Путь "x,z;x,z" в дециметрах -> { pts, cum, len } в стадах
function B.path(str)
	local pts, cum, len = {}, {}, 0
	for a, b in string.gmatch(str, "(-?%d+),(-?%d+)") do
		local p = Vector3.new(a * S / 10, 0, b * S / 10)
		if #pts > 0 then len += (p - pts[#pts]).Magnitude end
		table.insert(pts, p)
		table.insert(cum, len)
	end
	return { pts = pts, cum = cum, len = len }
end
function B.sample(path, s)
	local pts, cum = path.pts, path.cum
	if s <= 0 then return pts[1] + (pts[1] - pts[2]).Unit * -s end
	if s >= path.len then return pts[#pts] end
	local lo, hi = 1, #cum
	while hi - lo > 1 do
		local m = (lo + hi) // 2
		if cum[m] <= s then lo = m else hi = m end
	end
	return pts[lo]:Lerp(pts[hi], (s - cum[lo]) / math.max(0.001, cum[hi] - cum[lo]))
end

return B
