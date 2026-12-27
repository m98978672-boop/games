--[[
	Вид ран. Рана — это несколько кубиков на теле: рваный край, тёмная дыра, при сильном попадании
	осколок кости или рёбра. Они приварены к детали тела, поэтому переходят и на лежащее тело.
	Сломанная рука или нога согнута не там, где сустав, и болтается на ходу. Мелочь живёт только
	у клиента: на попадания и на сеть она не влияет.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Rig = require(Shared.Rig)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Vitals = require(Shared.Vitals)
local Audio = require(script.Parent.Audio)
local FX = require(script.Parent.FX)
local EyeWound = require(script.Parent.EyeWound)

local Wounds = {}
local rng = Random.new()
local V3 = Vector3.new

local FLESH, RAW, DEEP = Color3.fromRGB(116, 16, 13), Color3.fromRGB(158, 40, 32), Color3.fromRGB(38, 5, 5)
local BONE = Color3.fromRGB(222, 208, 180)
local MAX_PART, MAX_BODY, FAR = 4, 14, 130
local SOAK = Color3.fromRGB(64, 10, 9)
local DENT = Color3.fromRGB(58, 56, 52)

local marks: { [Model]: any } = setmetatable({}, { __mode = "k" }) :: any
local watched: { [Model]: any } = {}
local unseen: { [Model]: { any } } = setmetatable({}, { __mode = "k" }) :: any -- раны, которых на живом теле не рисовали: лягут на погибшего

-- Кубик на детали тела. cf — в её системе координат
local function stick(part: BasePart, size: Vector3, cf: CFrame, color: Color3)
	local p = Instance.new("Part")
	p.Name = "Gore"
	p.Size = size
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Reflectance = if color == BONE then 0 else 0.08
	p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow, p.Massless = false, false, false, false, true
	p.CollisionGroup = "Debris"
	-- деталь ампутрована и спрятана сервером: сгусток на её месте повис бы в воздухе
	p.LocalTransparencyModifier = if part.Transparency >= 1 then 1 else part.LocalTransparencyModifier
	p.CFrame = part.CFrame * cf
	local weld = Instance.new("Weld")
	weld.Part0, weld.Part1, weld.C0 = part, p, cf
	weld.Parent = p
	p.Parent = part.Parent
	return p
end

-- Круглое пятно: d — поперечник, deep — толщина. cf смотрит из тела наружу
local ROUND = CFrame.Angles(0, math.pi / 2, 0)
local function disc(part: BasePart, d: number, deep: number, cf: CFrame, color: Color3)
	local p = stick(part, V3(deep, d, d), cf * ROUND, color)
	p.Shape = Enum.PartType.Cylinder
	return p
end

--[[
	Место раны на теле. Пятно не шире грани, на которой лежит, и целиком на неё помещается: раньше
	большая рана на тонкой руке торчала по бокам. Возвращает плоскость раны и во сколько раз
	ужать её ширину и высоту.
]]
local function surface(part: BasePart, pos: Vector3, out: Vector3, w: number, h: number): (CFrame, number, number)
	local at = part.CFrame:PointToObjectSpace(pos)
	local n = part.CFrame:VectorToObjectSpace(out)
	local half = part.Size / 2
	local side = math.abs(n.X) / part.Size.Z > math.abs(n.Z) / part.Size.X
	local wide = if side then half.Z else half.X
	local kx, ky = math.min(1, wide * 1.8 / w), math.min(1, half.Y * 1.8 / h)
	local freeX, freeY = math.max(0, wide - w * kx / 2 - 0.02), math.max(0, half.Y - h * ky / 2 - 0.02)
	local y = math.clamp(at.Y, -freeY, freeY)
	local face, spot
	if side then
		face = V3(if n.X > 0 then 1 else -1, 0, 0)
		spot = V3(face.X * half.X, y, math.clamp(at.Z, -freeX, freeX))
	else
		face = V3(0, 0, if n.Z > 0 then 1 else -1)
		spot = V3(math.clamp(at.X, -freeX, freeX), y, face.Z * half.Z)
	end
	return CFrame.lookAt(spot, spot + face), kx, ky
end

--[[
	Рана поверх снаряжения. Жилет или подсумок закрывает это место — рана ложится на него и ужимается
	до его размера: иначе пятно висело бы в воздухе вокруг маленькой сумки.
]]
local function onTop(part: BasePart, at: CFrame, w: number, h: number): (CFrame, number, number, number?)
	local body, out, most = part.Parent, at.LookVector, 0
	local box, frame = nil, nil
	if not body then
		return at, 1, 1
	end
	for _, d in body:GetChildren() do
		local weld = d:IsA("BasePart") and d.Name ~= "Gore" and d.Transparency < 1 and not Rig.Sizes[d.Name] and d:FindFirstChildOfClass("Weld")
		if weld and weld.Part0 == part then
			local cf = weld.C0 * weld.C1:Inverse()
			local o, v = cf:PointToObjectSpace(at.Position + out * 0.8), cf:VectorToObjectSpace(-out * 0.8)
			local half = (d :: BasePart).Size / 2
			local near, far = 0, 1
			for _, axis in { "X", "Y", "Z" } do
				local p, s, k = (o :: any)[axis], (v :: any)[axis], (half :: any)[axis]
				if math.abs(s) < 1e-5 then
					if math.abs(p) > k then
						near = 2
					end
				else
					local a, b = (-k - p) / s, (k - p) / s
					near, far = math.max(near, math.min(a, b)), math.min(far, math.max(a, b))
				end
			end
			if near > 0 and near <= far and 0.8 * (1 - near) > most then
				most, box, frame = 0.8 * (1 - near), d, cf
			end
		end
	end
	if not box then
		return at, 1, 1
	end
	local size = (box :: BasePart).Size
	local r, u = frame:VectorToObjectSpace(at.RightVector), frame:VectorToObjectSpace(at.UpVector)
	local ex = (math.abs(r.X) * size.X + math.abs(r.Y) * size.Y + math.abs(r.Z) * size.Z) / 2
	local ey = (math.abs(u.X) * size.X + math.abs(u.Y) * size.Y + math.abs(u.Z) * size.Z) / 2
	local kx, ky = math.min(1, ex * 1.8 / w), math.min(1, ey * 1.8 / h)
	local mid = at:PointToObjectSpace(frame.Position)
	local fx, fy = math.max(0, ex - w * kx / 2), math.max(0, ey - h * ky / 2)
	local y = math.clamp(0, mid.Y - fy, mid.Y + fy)
	return at * CFrame.new(math.clamp(0, mid.X - fx, mid.X + fx), y, -most), kx, ky, y - mid.Y + ey -- последнее: сколько ткани ниже раны
end

-- Пятно раны: w и h — самый широкий слой
local function place(part: BasePart, pos: Vector3, out: Vector3, w: number, h: number): (CFrame, number, number, number?)
	local at, kx, ky = surface(part, pos, out, w, h)
	local top, tx, ty, below = onTop(part, at, w * kx, h * ky)
	return top, kx * tx, ky * ty, below
end

-- Наружу торчит только скол: круглая кость и острый край
local function bone(part: BasePart, at: CFrame, len: number)
	local tilt = at * CFrame.Angles(rng:NextNumber(-0.5, 0.5), rng:NextNumber(-0.5, 0.5), 0)
	disc(part, 0.085, len, tilt * CFrame.new(0, 0, -len * 0.2), BONE)
	stick(part, V3(0.03, 0.07, len * 0.5), tilt * CFrame.new(0.02, 0, -len * 0.45) * CFrame.Angles(0.15, 0.2, 0), BONE)
end

local WET = Color3.fromRGB(96, 9, 9)
-- Кровь стекает по телу из раны: тонкие дорожки с каплей на конце. w и h — сколько места на грани
local function runs(part: BasePart, at: CFrame, n: number, long: number, wide: number, below: number?)
	local room = math.max(0, math.min(part.Size.Y / 2 + at.Position.Y, below or math.huge) - 0.04) -- ниже края тела или сумки не потечёт
	for _ = 1, n do
		local len = math.min(long * rng:NextNumber(0.5, 1.2), room)
		if len > 0.12 then
			local x = rng:NextNumber(-0.5, 0.5) * wide
			stick(part, V3(rng:NextNumber(0.03, 0.055), len, 0.022), at * CFrame.new(x, -len / 2, 0) * CFrame.Angles(0, 0, rng:NextNumber(-0.06, 0.06)), WET)
			disc(part, 0.075, 0.03, at * CFrame.new(x, -len, 0), WET)
		end
	end
end

local LEG = { LeftUpperLeg = true, RightUpperLeg = true, LeftLowerLeg = true, RightLowerLeg = true }

-- Попадание. dir — куда летела пуля
-- класс раны пришёл с сервера из Ballistics.wound: cav — временная полость,
-- perm — канал пули в миллиметрах, exit — вышла ли пуля с другой стороны
export type WoundClass = { cav: number?, perm: number?, exit: boolean? }

function Wounds.crater(char: Model, name: string, pos: Vector3, dir: Vector3, amount: number, armored: boolean, class: WoundClass?)
	local part = char:FindFirstChild(name) :: BasePart?
	if not part or not Rig.Sizes[name] or not State.settings.fluids or not Config.Gore.Fluids or amount < 6 then
		return
	end
	if part.Transparency >= 1 then
		return -- конечности на теле больше нет: рану на ней рисовать не на чем
	end
	-- своё тело из камеры видно только снизу, далёкое не видно вовсе. Но погибший покажет все раны
	if watched[char] and ((char == State.char and not LEG[name]) or (pos - workspace.CurrentCamera.CFrame.Position).Magnitude > FAR) then
		local list = unseen[char] or {}
		unseen[char] = list
		if #list < MAX_BODY then
			table.insert(list, { name = name, pos = part.CFrame:PointToObjectSpace(pos), dir = part.CFrame:VectorToObjectSpace(dir), amount = amount, armored = armored })
		end
		return
	end
	local m = marks[char] or { total = 0, part = {}, sum = {} }
	marks[char] = m
	m.sum[name] = (m.sum[name] or 0) + amount
	if m.total >= MAX_BODY or (m.part[name] or 0) >= MAX_PART then
		return
	end
	m.total += 1
	m.part[name] = (m.part[name] or 0) + 1
	if armored then -- пластина держит: вмятина и содранная ткань, крови нет
		local at, kx, ky = place(part, pos, -dir, 0.3, 0.26)
		stick(part, V3(0.3 * kx, 0.26 * ky, 0.04), at, DENT)
		stick(part, V3(0.13 * kx, 0.13 * ky, 0.07), at, Color3.fromRGB(20, 20, 20))
		return
	end
	--[[
		Вход: маленькая круглая дырка с тёмным ободком, вокруг намокла одежда. Выход у винтовочной и автоматной пули
		шире и рваный: края вывернуты наружу. Рёбра и кости пуля не раскрывает, она прошивает; см. Weapons.tear.
	]]
	--[[
		Класс раны по терминальной баллистике: cav — во сколько раз временная
		полость шире канала пули, perm — сам канал в миллиметрах. От пистолета
		дырка круглая и чистая, от винтовки накоротке — рваная и втрое шире.
	]]
	local tear = if class then math.clamp((class.cav or 1) * 0.55 + (class.perm or 9) / 20, 0.7, 1.9) else 1
	local bore = if class then math.clamp((class.perm or 9) / 9, 0.62, 2.4) else 1
	local k = math.clamp(0.2 + amount * tear / 170, 0.22, 0.52)
	local front, x, y, below = place(part, pos, -dir, k * 1.9, k * 1.9)
	local fit = math.min(x, y)
	local spin = rng:NextNumber(0, 6.28)
	disc(part, k * 1.5 * fit, 0.03, front, SOAK) -- одежда вокруг намокла неровно
	disc(part, k * 0.95 * fit, 0.034, front * CFrame.new(math.cos(spin) * k * 0.45 * fit, math.sin(spin) * k * 0.45 * fit, 0), SOAK)
	local hole = (0.1 + k * 0.2) * fit * bore
	disc(part, hole * 1.75, 0.046, front, FLESH)
	disc(part, hole * 1.3, 0.056, front, RAW)
	disc(part, hole, 0.066, front, DEEP)
	if amount * tear >= 14 then
		-- рваные края появляются там, где ткань растянула временная полость
		runs(part, front, if amount * tear >= 30 or tear > 1.5 then 2 else 1, 0.35 + k * 0.9, hole, below)
	end
	if amount * tear >= 22 or (class and class.exit) then
		local back
		back, x, y, below = place(part, pos + dir, dir, k * 2.6, k * 2.6)
		fit = math.min(x, y)
		disc(part, k * 2.1 * fit, 0.03, back, SOAK)
		spin = rng:NextNumber(0, 6.28)
		disc(part, k * 1.2 * fit, 0.034, back * CFrame.new(math.cos(spin) * k * 0.7 * fit, math.sin(spin) * k * 0.7 * fit, 0), SOAK)
		local torn = k * 0.62 * fit
		disc(part, torn * 1.35, 0.05, back, FLESH)
		disc(part, torn * 0.8, 0.07, back, DEEP)
		local flaps = if amount >= 40 then 5 else 3
		for i = 1, flaps do -- края вывернуты наружу
			local turn = spin + i * 6.283 / flaps + rng:NextNumber(-0.3, 0.3)
			local size = torn * rng:NextNumber(0.35, 0.6)
			stick(part, V3(size, size * 0.75, 0.03), back * CFrame.Angles(0, 0, turn) * CFrame.new(torn * 0.62, 0, -0.045) * CFrame.Angles(0, rng:NextNumber(0.5, 1), 0), if i % 2 == 0 then RAW else FLESH)
		end
		runs(part, back, 2, 0.5 + k, torn, below)
		-- осколок наружу — только из руки или ноги и только после тяжёлого попадания: там кость тонкая и под самой кожей
		if amount >= 34 and m.sum[name] >= 60 and name ~= "Head" and not name:find("Torso") then
			bone(part, back, 0.2)
		end
	end
end

-- Боец погиб, с него снята копия: на неё ложатся и те раны, что при жизни не рисовались
function Wounds.settle(char: Model, body: Model)
	for _, w in unseen[char] or {} do
		local part = body:FindFirstChild(w.name) :: BasePart?
		if part then
			Wounds.crater(body, w.name, part.CFrame:PointToWorldSpace(w.pos), part.CFrame:VectorToWorldSpace(w.dir), w.amount, w.armored)
		end
	end
	unseen[char] = nil
end

-- Грудь вскрыта взрывом или картечью в упор: полость, в ней лёгкое, поверх дуги рёбер — часть обломана — и рваный край
local LUNG = Color3.fromRGB(150, 74, 70)
local function ribs(torso: BasePart, side: number)
	-- бронежилет не должен закрывать вскрытую грудь
	local top = onTop(torso, CFrame.lookAt(V3(0, 0.1, torso.Size.Z / 2 * side), V3(0, 0.1, torso.Size.Z * side)), 0.1, 0.1)
	local z = math.min(torso.Size.Z / 2 + 0.3, math.abs(top.Position.Z))
	local at = CFrame.lookAt(V3(0, 0.08, z * side), V3(0, 0.08, (z + 1) * side))
	local off = rng:NextNumber(-0.18, 0.18) -- рвёт не ровно посередине
	disc(torso, 1.15, 0.05, at * CFrame.new(off, 0, 0), SOAK)
	disc(torso, 0.92, 0.07, at * CFrame.new(off, 0.05, 0), FLESH)
	disc(torso, 0.7, 0.07, at * CFrame.new(off * 0.4, -0.16, 0), FLESH)
	disc(torso, 0.78, 0.09, at * CFrame.new(off, 0.03, 0), DEEP)
	disc(torso, 0.34, 0.12, at * CFrame.new(off - 0.18, 0.02, 0), LUNG)
	disc(torso, 0.26, 0.13, at * CFrame.new(off + 0.2, -0.08, 0), RAW)
	for i = 0, 3 do
		for s = -1, 1, 2 do
			local y = 0.27 - i * 0.17
			local whole = rng:NextNumber() < 0.55
			-- ребро — дуга из двух кусков: от края к середине и наружу; сломанное обрывается сколом
			disc(torso, 0.06, 0.24, at * CFrame.new(off + s * 0.33, y - 0.03, -0.055) * CFrame.Angles(0, math.pi / 2 + s * 0.25, 0) * CFrame.Angles(s * 0.2, 0, 0), BONE)
			if whole then
				disc(torso, 0.055, 0.2, at * CFrame.new(off + s * 0.13, y, -0.085) * CFrame.Angles(0, math.pi / 2, 0) * CFrame.Angles(s * 0.12, 0, 0), BONE)
			end
		end
	end
	for i = 1, 9 do -- лоскуты ткани и кожи по краю
		local turn = i * 0.7 + rng:NextNumber(-0.2, 0.2)
		local size = rng:NextNumber(0.14, 0.27)
		stick(torso, V3(size, size * 0.8, 0.035), at * CFrame.new(off, 0, 0) * CFrame.Angles(0, 0, turn) * CFrame.new(0.42, 0, -0.06) * CFrame.Angles(0, rng:NextNumber(0.3, 1), 0), if i % 3 == 0 then torso.Color:Lerp(SOAK, 0.6) elseif i % 2 == 0 then RAW else FLESH)
	end
	runs(torso, at, 4, 0.8, 0.7)
end

-- Рваный срез: мясо, обломок кости, лоскуты кожи и одежды по краю, жилы. n — куда смотрит срез
-- одна культя на деталь: и на живом теле, и на теле после смерти срез рисует один раз,
-- иначе каждое новое ранение в ту же кость плодит по десятку сгустков
local stumps: { [BasePart]: boolean } = setmetatable({}, { __mode = "k" }) :: any

function Wounds.stump(part: BasePart, spot: Vector3, n: Vector3, wide: number, long: number)
	if stumps[part] or part.Transparency >= 1 then
		return
	end
	stumps[part] = true
	local turn = if math.abs(n.X) > 0.5 then CFrame.Angles(0, -math.pi / 2 * math.sign(n.X), 0) else CFrame.Angles(math.pi / 2 * math.sign(n.Y), 0, 0)
	local at = CFrame.new(spot) * turn
	stick(part, V3(wide, wide, 0.12), at, FLESH)
	disc(part, wide * 0.86, 0.15, at, RAW)
	disc(part, wide * 0.55, 0.18, at * CFrame.Angles(rng:NextNumber(-0.15, 0.15), rng:NextNumber(-0.15, 0.15), 0), DEEP)
	local pair = part.Name:find("Lower") ~= nil and part.Name ~= "LowerTorso" -- в предплечье и голени костей две
	for i = 1, if pair then 2 else 1 do
		local len = long * rng:NextNumber(0.6, 1.15)
		local tilt = at * CFrame.new(if pair then (i - 1.5) * wide * 0.34 else 0, 0, 0) * CFrame.Angles(rng:NextNumber(-0.25, 0.25), rng:NextNumber(-0.25, 0.25), 0.4 * i)
		disc(part, 0.14, len, tilt * CFrame.new(0, 0, -len / 2), BONE)
		disc(part, 0.07, 0.02, tilt * CFrame.new(0, 0, -len - 0.005), RAW) -- мозг в середине
		stick(part, V3(0.07, 0.12, len * 0.35), tilt * CFrame.new(0.05, 0.02, -len) * CFrame.Angles(0, 0.3, 0), BONE) -- острый скол
	end
	local turnBy = rng:NextNumber(0, 6.28)
	for i = 1, 5 do
		local size = rng:NextNumber(0.16, 0.42) * wide
		local flap = at * CFrame.Angles(0, 0, turnBy + i * 1.26) * CFrame.new(wide * 0.44, 0, -size * 0.3) * CFrame.Angles(0, rng:NextNumber(-0.5, 0.9), 0)
		stick(part, V3(0.06, size * 1.2, size), flap, if i % 2 == 0 then part.Color:Lerp(FLESH, 0.45) else RAW)
	end
	for _ = 1, 2 do
		local len = rng:NextNumber(0.2, 0.5) * wide + 0.12
		stick(part, V3(0.045, 0.045, len), at * CFrame.new(rng:NextNumber(-0.25, 0.25) * wide, rng:NextNumber(-0.25, 0.25) * wide, -len / 2) * CFrame.Angles(rng:NextNumber(-0.6, 0.6), rng:NextNumber(-0.6, 0.6), 0), RAW)
	end
end

-- Ошмётки от разрыва разлетаются от места взрыва и пачкают всё, обо что ударились
function Wounds.scatter(pos: Vector3, dir: Vector3, power: number)
	for _ = 1, math.floor(7 + power * 12) do
		local s = rng:NextNumber(0.08, 0.26)
		local tone = if rng:NextNumber() < 0.18 then BONE else FLESH:Lerp(RAW, rng:NextNumber())
		FX.chip(pos + rng:NextUnitVector() * 0.8, (dir + V3(0, 0.55, 0) + rng:NextUnitVector() * 0.7) * rng:NextNumber(14, 26 + power * 34), V3(s, s * 0.7, s * 1.3), tone, Enum.Material.SmoothPlastic, { life = rng:NextNumber(4, 7), bounce = 0.14, splat = if tone == BONE then nil else FLESH })
	end
end

-- От части тела остались клочья
function Wounds.pulp(body: Model, name: string, dir: Vector3)
	local part = body:FindFirstChild(name) :: BasePart?
	if not part then
		return
	end
	local size = part.Size
	Audio.at(Sounds.Bone, part.Position, { max = 70 })
	for _ = 1, 9 do
		local s = rng:NextNumber(0.1, 0.3)
		local spot = part.CFrame * V3(rng:NextNumber(-0.5, 0.5) * size.X, rng:NextNumber(-0.5, 0.5) * size.Y, rng:NextNumber(-0.5, 0.5) * size.Z)
		local tone = if rng:NextNumber() < 0.22 then BONE else FLESH:Lerp(RAW, rng:NextNumber())
		FX.chip(spot, (dir + V3(0, 0.5, 0) + rng:NextUnitVector() * 0.9) * rng:NextNumber(7, 24), V3(s, s * 0.7, s * 1.2), tone, Enum.Material.SmoothPlastic, { life = rng:NextNumber(3, 6), bounce = 0.12, splat = if tone == BONE then nil else FLESH })
	end
	FX.drops(part.Position, dir + V3(0, 0.6, 0), 16, 20, 1.3)
	if name == "UpperTorso" then
		local front = part.CFrame.LookVector:Dot(-dir) > 0
		ribs(part, if front then -1 else 1)
		return
	elseif name == "LowerTorso" then
		for i = 1, 4 do -- живот вскрыт
			stick(part, V3(0.22, 0.22, 0.36), CFrame.new(-0.6 + i * 0.24, rng:NextNumber(-0.1, 0.12), -size.Z / 2 + 0.06) * CFrame.Angles(rng:NextNumber(-0.8, 0.8), rng:NextNumber(-1.2, 1.2), 0), if i % 2 == 0 then RAW else FLESH)
		end
		return
	end
	-- на кости висит то, что осталось от мышц. Сама деталь делается тоньше: физика тела та же
	part.Size = V3(size.X * 0.42, size.Y, size.Z * 0.42)
	part.Color = FLESH
	part.Material = Enum.Material.SmoothPlastic
	disc(part, 0.17, size.Y * 1.02, CFrame.new(size.X * 0.16, 0, 0) * CFrame.Angles(math.pi / 2, 0, 0), BONE)
	for i = 1, 4 do
		stick(part, V3(rng:NextNumber(0.2, 0.42), rng:NextNumber(0.16, 0.34), rng:NextNumber(0.2, 0.42)), CFrame.new(rng:NextNumber(-0.16, 0.16), size.Y * (i / 4 - 0.62), rng:NextNumber(-0.16, 0.16)) * CFrame.Angles(rng:NextNumber(-0.6, 0.6), rng:NextNumber(0, 3), 0), if i % 2 == 0 then RAW else DEEP)
	end
	for _, d in body:GetChildren() do -- снаряжение с неё сорвало
		local weld = d.Name ~= "Gore" and not Rig.Sizes[d.Name] and d:IsA("BasePart") and d:FindFirstChildOfClass("Weld")
		if weld and weld.Part0 == part then
			d:Destroy()
		end
	end
end

-- Живот вскрыт: петли ложатся на землю рядом с телом, когда оно упало
local LOOP, LOOP2 = Color3.fromRGB(172, 92, 84), Color3.fromRGB(148, 66, 62)
function Wounds.guts(body: Model, dir: Vector3)
	if not State.settings.fluids then
		return
	end
	task.delay(1.3, function()
		local belly = body:FindFirstChild("LowerTorso") :: BasePart?
		if not body.Parent or not belly then
			return
		end
		local flat = V3(dir.X, 0, dir.Z)
		local angle = if flat.Magnitude > 0.1 then math.atan2(flat.Z, flat.X) else rng:NextNumber(0, 6.28)
		local pos = belly.Position
		local thick = rng:NextNumber(0.13, 0.17)
		local params = RaycastParams.new()
		params.FilterDescendantsInstances = { FX.Folder, State.at("Characters") }
		params.CollisionGroup = "Bullets"
		for i = 1, 15 do
			angle += rng:NextNumber(-1.15, 1.15)
			local step = rng:NextNumber(0.2, 0.34)
			local to = pos + V3(math.cos(angle), 0, math.sin(angle)) * step
			local ground = workspace:Raycast(to + V3(0, 0.8, 0), V3(0, -4, 0), params)
			if ground then
				to = V3(to.X, math.max(ground.Position.Y + thick * 0.5, to.Y - 0.6), to.Z)
			end
			local p = FX.part("Puddle") -- уйдёт вместе с лужами в начале раунда
			p.Shape = Enum.PartType.Cylinder
			p.Material = Enum.Material.SmoothPlastic
			p.Reflectance = 0.14
			p.Color = if i % 3 == 0 then LOOP2 else LOOP
			p.Size = V3((to - pos).Magnitude + thick * 0.7, thick, thick)
			p.CFrame = CFrame.lookAt((pos + to) / 2, to) * CFrame.Angles(0, math.pi / 2, 0)
			pos = to
		end
		FX.bleed(belly, CFrame.new(0, 0, -belly.Size.Z / 2), 1.1)
	end)
end

-- Переломы ---------------------------------------------------------------------------------

local JOINT = {
	BreakArmL = { "LeftElbow", CFrame.Angles(0.1, 0.5, -0.42), "LeftWrist" },
	BreakArmR = { "RightElbow", CFrame.Angles(0.06, -0.16, 0.14), "RightWrist" }, -- на этой руке держится оружие
	BreakLegL = { "LeftKnee", CFrame.Angles(0, 0.5, -0.36), "LeftAnkle" },
	BreakLegR = { "RightKnee", CFrame.Angles(0, -0.5, 0.36), "RightAnkle" },
}

function Wounds.bent(char: Model, speed: number, phase: number): { [string]: CFrame }?
	local out, seen = nil, Vitals.mirror(char)
	for name, j in JOINT do
		local v = seen[name]
		if v and v > 0 then
			out = out or {}
			local k = (if v < 1 then 0.4 else 1) * (1 + math.sin(phase * 2) * math.min(0.25, speed * 0.03))
			out[j[1]] = CFrame.identity:Lerp(j[2], math.min(1.2, k))
		end
	end
	return out
end

function Wounds.loose(char: Model, joint: string): boolean
	for name, j in JOINT do
		if (j[1] == joint or j[3] == joint) and (char:GetAttribute(name) or 0) > 0 then
			return true
		end
	end
	return false
end

local SPOT = { ArmL = "LeftLowerArm", ArmR = "RightLowerArm", LegL = "LeftUpperLeg", LegR = "RightUpperLeg" }
local CRACK = {
	BreakArmL = "LeftLowerArm", BreakArmR = "RightLowerArm", BreakLegL = "LeftLowerLeg", BreakLegR = "RightLowerLeg", Ribs = "UpperTorso", Spine = "LowerTorso",
}

-- Культя: та деталь, на которой держалась улетевшая часть. Кровь идёт с неё, а не с пустоты
function Wounds.stumped(char: Model, zone: string, gone: string): BasePart?
	local chain = Rig.Limb[zone]
	local at = chain and table.find(chain, gone)
	if not at then
		return char:FindFirstChild(SPOT[zone]) :: BasePart?
	elseif at > 1 then
		return char:FindFirstChild(chain[at - 1]) :: BasePart?
	end
	for _, j in Rig.Joints do
		if j.P1 == gone then
			return char:FindFirstChild(j.P0) :: BasePart?
		end
	end
	return nil
end

function Wounds.watch(char: Model)
	watched[char] = { at = 0, cough = 0 }
	for name, where in CRACK do
		local was = char:GetAttribute(name) or 0
		char:GetAttributeChangedSignal(name):Connect(function()
			local v = char:GetAttribute(name) or 0
			if v == 1 and was == 0 then
				local part = char:FindFirstChild(where) :: BasePart?
				if part then
					Audio.at(Sounds.Bone, part.Position, { max = 55, min = 5, volume = if char == State.char then 1.3 else 1 })
					if name:sub(1, 5) == "Break" and char ~= State.char and State.settings.fluids then
						-- открытый перелом: кость вышла наружу
						local out = if where:sub(1, 4) == "Left" then -1 else 1
						stick(part, V3(0.05, 0.4, 0.36), CFrame.new(out * part.Size.X / 2, 0.12, 0), FLESH)
						stick(part, V3(0.34, 0.11, 0.11), CFrame.new(out * (part.Size.X / 2 - 0.03), 0.12, 0) * CFrame.Angles(0, 0.2, out * 0.8), BONE)
					end
				end
			end
			was = v
		end)
	end
end

--[[
	Залитый глаз видно не только самому раненому. На голове держатся два приставных
	куска: тёмное пятно под веком и потёк по щеке. Оба растут вместе с раной, темнеют,
	когда кровь сворачивается, и исчезают, когда глаз промыли. Тело умирающего — клон
	модели, поэтому разбитый глаз остаётся на трупе сам собой.
]]
local eyes = setmetatable({} :: { [any]: any }, { __mode = "k" })
local BLOODY, CLOTTED = Color3.fromRGB(96, 8, 6), Color3.fromRGB(38, 4, 4)

local function graft(head: BasePart, size: Vector3, at: CFrame): BasePart
	local p = Instance.new("Part")
	p.Name = "Gore"
	p.Anchored = false
	p.Massless = true
	p.CanCollide, p.CanQuery, p.CanTouch = false, false, false
	p.CastShadow = false
	p.Material = Enum.Material.SmoothPlastic
	p.Reflectance = 0.22 -- мокрая кровь блестит
	p.Color = BLOODY
	p.Size = size
	p.CFrame = head.CFrame * at
	local weld = Instance.new("WeldConstraint")
	weld.Part0, weld.Part1 = head, p
	weld.Parent = p
	p.Parent = head
	return p
end

function Wounds.eye(char: Model)
	local head = char:FindFirstChild("Head") :: BasePart?
	local v = head and math.clamp((char:GetAttribute("Eye") or 0) + (char:GetAttribute("Blind") or 0) * 0.45, 0, 1.5) or 0
	local kit = eyes[char]
	if v <= 0.04 then
		if kit then
			kit.patch:Destroy()
			kit.run:Destroy()
			eyes[char] = nil
		end
		return
	end
	if not kit then
		-- у одного бойца залит левый глаз, у другого правый: сторону задаёт имя
		local left = #(char.Name) % 2 == 0
		local side = if left then -1 else 1
		kit = {
			head = head, left = left,
			patch = graft(head, Vector3.new(0.3, 0.2, 0.05), CFrame.new(side * head.Size.X * 0.2, head.Size.Y * 0.04, head.Size.Z * 0.46)),
			run = graft(head, Vector3.new(0.11, 0.3, 0.04), CFrame.new(side * head.Size.X * 0.2, -head.Size.Y * 0.2, head.Size.Z * 0.45)),
		}
		eyes[char] = kit
	end
	if kit.head ~= head then -- голову пересобрали: крепим заново
		kit.patch.Parent, kit.run.Parent = nil, nil
		eyes[char] = nil
		return Wounds.eye(char)
	end
	-- чем сильнее рана, тем шире пятно и длиннее потёк; свернувшаяся кровь темнее
	local k = math.clamp(v, 0, 1.4)
	kit.patch.Size = Vector3.new(0.2 + k * 0.22, 0.14 + k * 0.2, 0.05)
	kit.patch.Color = BLOODY:Lerp(CLOTTED, math.clamp(k - 0.7, 0, 1))
	kit.patch.Transparency = math.clamp(0.34 - k * 0.3, 0, 0.4)
	kit.run.Size = Vector3.new(0.08 + k * 0.05, 0.12 + k * 0.5, 0.04)
	kit.run.CFrame = kit.head.CFrame * CFrame.new((if kit.left then -1 else 1) * kit.head.Size.X * 0.2,
		-kit.head.Size.Y * 0.12 - kit.run.Size.Y * 0.5 + 0.06, kit.head.Size.Z * 0.45)
	kit.run.Color = BLOODY:Lerp(CLOTTED, math.clamp(k - 0.9, 0, 1))
	kit.run.Transparency = kit.patch.Transparency
end

-- Сколько крови на теле: 0…1. По ней тело, которое тащат, оставляет след
function Wounds.soaked(model: Model): number
	local n = 0
	for _, d in model:GetChildren() do
		if d.Name == "Gore" then
			n += 1
		end
	end
	return math.clamp((n - 5) / 22, 0, 1)
end

-- Нога в крови: рана не обязательно ещё болит. side — "Left" или "Right"
function Wounds.leg(char: Model, side: string): number
	local m = marks[char]
	return if m then math.clamp(((m.sum[side .. "UpperLeg"] or 0) + (m.sum[side .. "LowerLeg"] or 0)) / 40, 0, 1) else 0
end

-- Кровь толчками из артерии, кровь изо рта при пробитом лёгком
function Wounds.step(dt: number)
	EyeWound.step(dt)
	for char in watched do
		Wounds.eye(char)
	end
	local now = os.clock()
	for char, w in watched do
		if not char.Parent then
			watched[char] = nil
			Vitals.forget(char)
			continue
		end
		local seen = Vitals.mirror(char)
		if (seen.HP or 0) > 0 then
			if now > w.at and (seen["Artery"] or 0) > 0 then
				w.at = now + 0.62
				local where = seen["ArteryAt"]
				local part = char:FindFirstChild(SPOT[where] or "UpperTorso") :: BasePart?
				if not part and where then
					-- конечность улетела: артерия открыта на культе
					local gone = char:GetAttribute("Lost_" .. where)
					part = if type(gone) == "string" and gone ~= "" then Wounds.stumped(char, where :: any, gone :: any) else nil
				end
				if part then
					FX.drops(part.Position + part.CFrame.LookVector * 0.5, part.CFrame.LookVector + V3(0, 0.7, 0), 5, 13, 0.9)
				end
			end
			local ribs = seen["Ribs"] or 0
			if ribs > 0 and now > (w.gasp or 0) and (seen["Lung"] or 0) <= 0 then
				-- вдох обрывается на боли: короткий, со стоном
				local first = w.gasp == nil
				w.gasp = now + rng:NextNumber(3.5, 6) * (if ribs < 1 then 2 else 1)
				if not first then
					Audio.voice(char, if rng:NextNumber() < 0.6 then "wheeze" elseif ribs >= 1 then "pain" else "strain", 0.5 + ribs * 0.3)
				end
			elseif now > w.cough and (seen["Air"] or 1) < 0.35 then
				w.cough = now + rng:NextNumber(1.6, 3)
				Audio.voice(char, "choke", 1)
			elseif now > w.cough and (seen["Lung"] or 0) > 0 then
				w.cough = now + rng:NextNumber(4, 8)
				Audio.voice(char, "cough", 0.9)
				local head = char:FindFirstChild("Head") :: BasePart?
				if head and char ~= State.char then
					FX.drops(head.Position + head.CFrame.LookVector * 0.6 - V3(0, 0.25, 0), head.CFrame.LookVector, 4, 6, 0.8)
				end
			end
		end
	end
end

return Wounds
