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
local Audio = require(script.Parent.Audio)
local FX = require(script.Parent.FX)
local UI = require(script.Parent.UI)

local Wounds = {}
local rng = Random.new()
local V3 = Vector3.new

local FLESH, RAW, DEEP = Color3.fromRGB(116, 16, 13), Color3.fromRGB(158, 40, 32), Color3.fromRGB(38, 5, 5)
local BONE = Color3.fromRGB(222, 208, 180)
local MAX_PART, MAX_BODY, FAR = 4, 14, 130
local SOAK = Color3.fromRGB(64, 10, 9)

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
	p.LocalTransparencyModifier = part.LocalTransparencyModifier
	p.CFrame = part.CFrame * cf
	local weld = Instance.new("Weld")
	weld.Part0, weld.Part1, weld.C0 = part, p, cf
	weld.Parent = p
	p.Parent = part.Parent
	return p
end

-- Точка на поверхности детали и направление наружу
local function surface(part: BasePart, pos: Vector3, out: Vector3): CFrame
	local at = part.CFrame:PointToObjectSpace(pos)
	local n = part.CFrame:VectorToObjectSpace(out)
	local half = part.Size / 2
	local face
	if math.abs(n.X) / part.Size.Z > math.abs(n.Z) / part.Size.X then
		face = V3(if n.X > 0 then 1 else -1, 0, 0)
	else
		face = V3(0, 0, if n.Z > 0 then 1 else -1)
	end
	local x = if face.X ~= 0 then face.X * half.X else math.clamp(at.X, -half.X * 0.72, half.X * 0.72)
	local z = if face.Z ~= 0 then face.Z * half.Z else math.clamp(at.Z, -half.Z * 0.72, half.Z * 0.72)
	local spot = V3(x, math.clamp(at.Y, -half.Y * 0.78, half.Y * 0.78), z)
	return CFrame.lookAt(spot, spot + face) * CFrame.Angles(0, 0, rng:NextNumber(0, 6.28))
end

--[[
	Сколько снаряжения лежит поверх этого места. Раньше рана ставилась на само тело и оставалась
	под бронёй и разгрузкой: попадание было, а видно его не было.
]]
local function cover(part: BasePart, at: CFrame): number
	local body, out, most = part.Parent, at.LookVector, 0
	if not body then
		return 0
	end
	for _, d in body:GetChildren() do
		local weld = d:IsA("BasePart") and d.Name ~= "Gore" and not Rig.Sizes[d.Name] and d:FindFirstChildOfClass("Weld")
		if weld and weld.Part0 == part then
			local cf = weld.C0 * weld.C1:Inverse()
			local o, v = cf:PointToObjectSpace(at.Position + out * 0.8), cf:VectorToObjectSpace(-out * 0.8)
			local half = (d :: BasePart).Size / 2
			local near, far = 0, 1
			for _, axis in { "X", "Y", "Z" } do
				local p, s, h = (o :: any)[axis], (v :: any)[axis], (half :: any)[axis]
				if math.abs(s) < 1e-5 then
					if math.abs(p) > h then
						near = 2
					end
				else
					local a, b = (-h - p) / s, (h - p) / s
					near, far = math.max(near, math.min(a, b)), math.min(far, math.max(a, b))
				end
			end
			if near > 0 and near <= far then
				most = math.max(most, 0.8 * (1 - near))
			end
		end
	end
	return most
end

local function onTop(part: BasePart, at: CFrame): CFrame
	return at * CFrame.new(0, 0, -cover(part, at))
end

local function bone(part: BasePart, at: CFrame, len: number)
	stick(part, V3(0.1, 0.1, len), at * CFrame.Angles(rng:NextNumber(-0.7, 0.7), rng:NextNumber(-0.7, 0.7), 0) * CFrame.new(0, 0, -len * 0.3), BONE)
end

local LEG = { LeftUpperLeg = true, RightUpperLeg = true, LeftLowerLeg = true, RightLowerLeg = true }

-- Попадание. dir — куда летела пуля
function Wounds.crater(char: Model, name: string, pos: Vector3, dir: Vector3, amount: number, armored: boolean)
	local part = char:FindFirstChild(name) :: BasePart?
	if not part or not Rig.Sizes[name] or not State.settings.fluids or not Config.Gore.Fluids or amount < 6 then
		return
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
	local k = math.clamp(0.2 + amount / 170, 0.22, 0.52) * (if armored then 0.7 else 1)
	local front = onTop(part, surface(part, pos, -dir))
	stick(part, V3(k * 2.3, k * 1.8, 0.05), front, SOAK) -- одежда вокруг намокла
	stick(part, V3(k * 1.5, k * 1.1, 0.09), front, FLESH)
	stick(part, V3(k * 0.7, k * 0.6, 0.12), front, DEEP)
	if armored then
		return
	end
	if amount >= 22 then -- выход больше входа: рваный, с лоскутами
		local back = onTop(part, surface(part, pos + dir, dir))
		stick(part, V3(k * 2.9, k * 2.4, 0.05), back, SOAK)
		stick(part, V3(k * 2, k * 1.6, 0.1), back, FLESH)
		stick(part, V3(k * 1.1, k * 1.2, 0.13), back, DEEP)
		stick(part, V3(k * 0.6, k * 1.3, 0.05), back * CFrame.new(k * 0.9, 0, -0.08) * CFrame.Angles(0, 0.7, 0), RAW)
		if m.sum[name] >= 45 and name ~= "Head" then
			bone(part, back, 0.3)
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

-- Грудь вскрыта: полость и рёбра, часть обломана
local function ribs(torso: BasePart, side: number)
	-- бронежилет не должен закрывать вскрытую грудь
	local z = (torso.Size.Z / 2 + math.min(0.3, cover(torso, CFrame.lookAt(V3(0, 0.1, torso.Size.Z / 2 * side), V3(0, 0.1, torso.Size.Z * side))))) * side
	stick(torso, V3(1.25, 1.05, 0.08), CFrame.new(0, 0.08, z), FLESH)
	stick(torso, V3(1.02, 0.86, 0.12), CFrame.new(0, 0.08, z), DEEP)
	stick(torso, V3(0.15, 0.8, 0.1), CFrame.new(0, 0.1, z + 0.07 * side), BONE)
	for i = 0, 3 do
		for s = -1, 1, 2 do
			local len = if rng:NextNumber() < 0.4 then 0.24 else 0.48
			stick(torso, V3(len, 0.08, 0.09), CFrame.new(s * (0.08 + len / 2), 0.38 - i * 0.2, z + 0.08 * side) * CFrame.Angles(0, s * side * rng:NextNumber(-0.7, 0.1), s * -0.2), BONE)
		end
	end
end

-- Рваный срез: мясо, обломок кости, лоскуты кожи и одежды по краю, жилы. n — куда смотрит срез
function Wounds.stump(part: BasePart, spot: Vector3, n: Vector3, wide: number, long: number)
	local turn = if math.abs(n.X) > 0.5 then CFrame.Angles(0, -math.pi / 2 * math.sign(n.X), 0) else CFrame.Angles(math.pi / 2 * math.sign(n.Y), 0, 0)
	local at = CFrame.new(spot) * turn
	stick(part, V3(wide, wide, 0.12), at, FLESH)
	stick(part, V3(wide * 0.62, wide * 0.5, 0.18), at * CFrame.Angles(rng:NextNumber(-0.2, 0.2), rng:NextNumber(-0.2, 0.2), rng:NextNumber(0, 3)), DEEP)
	local pair = part.Name:find("Lower") ~= nil and part.Name ~= "LowerTorso" -- в предплечье и голени костей две
	for i = 1, if pair then 2 else 1 do
		local len = long * rng:NextNumber(0.6, 1.15)
		local tilt = at * CFrame.new(if pair then (i - 1.5) * wide * 0.34 else 0, 0, 0) * CFrame.Angles(rng:NextNumber(-0.25, 0.25), rng:NextNumber(-0.25, 0.25), 0.4 * i)
		stick(part, V3(0.13, 0.13, len), tilt * CFrame.new(0, 0, -len / 2), BONE)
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
			stick(part, V3(0.24, 0.24, 0.5), CFrame.new(-0.6 + i * 0.24, rng:NextNumber(-0.1, 0.12), -size.Z / 2) * CFrame.Angles(rng:NextNumber(-0.8, 0.8), rng:NextNumber(-1.2, 1.2), 0), if i % 2 == 0 then RAW else FLESH)
		end
		return
	end
	-- на кости висит то, что осталось от мышц. Сама деталь делается тоньше: физика тела та же
	part.Size = V3(size.X * 0.42, size.Y, size.Z * 0.42)
	part.Color = FLESH
	part.Material = Enum.Material.SmoothPlastic
	stick(part, V3(0.17, size.Y * 1.02, 0.17), CFrame.new(size.X * 0.16, 0, 0) * CFrame.Angles(0, 0, 0.08), BONE)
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
	local out = nil
	for name, j in JOINT do
		local v = char:GetAttribute(name)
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
						stick(part, V3(0.42, 0.13, 0.13), CFrame.new(out * (part.Size.X / 2 + 0.1), 0.12, 0) * CFrame.Angles(0, 0.3, out * 0.7), BONE)
					end
				end
			end
			was = v
		end)
	end
end

-- Свой экран: залитый кровью глаз -----------------------------------------------------------

local veil: any
local function stepEye()
	local v = if State.alive and State.char then State.attr("Eye") else 0
	if not veil then
		if v <= 0 then
			return
		end
		local screen = UI.screen("Eye", 4)
		veil = UI.new("Frame", { Size = UDim2.fromScale(0.5, 1), BackgroundColor3 = Color3.fromRGB(64, 4, 4), BackgroundTransparency = 1, Parent = screen })
		local g = Instance.new("UIGradient")
		g.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.45, 0.42), NumberSequenceKeypoint.new(1, 1) })
		g.Parent = veil
	end
	veil.Visible = v > 0
	veil.BackgroundTransparency = 1 - v * (0.72 + 0.06 * math.sin(os.clock() * 1.7))
end

-- Кровь толчками из артерии, кровь изо рта при пробитом лёгком
function Wounds.step(_dt: number)
	stepEye()
	local now = os.clock()
	for char, w in watched do
		if not char.Parent then
			watched[char] = nil
		elseif (char:GetAttribute("HP") or 0) > 0 then
			if now > w.at and (char:GetAttribute("Artery") or 0) > 0 then
				w.at = now + 0.62
				local part = char:FindFirstChild(SPOT[char:GetAttribute("ArteryAt")] or "UpperTorso") :: BasePart?
				if part then
					FX.drops(part.Position + part.CFrame.LookVector * 0.5, part.CFrame.LookVector + V3(0, 0.7, 0), 5, 13, 0.9)
				end
			end
			if now > w.cough and (char:GetAttribute("Lung") or 0) > 0 then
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
