--[[
	Гибель. Клиент снимает с тела копию и отпускает её в физику: суставы становятся шарнирами,
	пуля толкает ту часть, в которую попала. Конечности отстёгиваются целиком, как детали
	конструктора: срез закрыт заглушкой, внутри ничего нет.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared", 15)
local Config = require(Shared:WaitForChild("Config", 10))
local Rig = require(Shared:WaitForChild("Rig", 10))
local Falls = require(Shared:WaitForChild("Falls", 10))
local Sounds = require(Shared:WaitForChild("Sounds", 10))
local State = require(script.Parent:WaitForChild("State", 10))
local Audio = require(script.Parent:WaitForChild("Audio", 10))
local FX = require(script.Parent:WaitForChild("FX", 10))
local Wounds = require(script.Parent:WaitForChild("Wounds", 10))
local Quality = require(script.Parent:WaitForChild("Quality", 10))

local Ragdoll = {}

local rng = Random.new()
local bodies = {}
Ragdoll.bodies = bodies
local cuts: { Model } = {} -- оторванные при жизни руки и ноги: лежат на земле до конца раунда
Ragdoll.cuts = cuts
local gears = setmetatable({}, { __mode = "k" }) -- тело → снаряжение и раны и к чему они пристёгнуты
local copies: { [Model]: Model } = setmetatable({}, { __mode = "k" }) :: any -- боец → его тело

--[[
	Список собирается заново, как только на теле прибавилось деталей. Раньше он снимался один раз,
	в миг гибели: раны, полученные уже телом, в него не попадали и при переноске висели на старом месте.
]]
local function gearOf(body: Model)
	local kids = body:GetChildren()
	local have = gears[body]
	if have and have.count == #kids then
		return have
	end
	have = { count = #kids }
	for _, d in kids do
		local weld = d:IsA("BasePart") and not Rig.Sizes[d.Name] and d:FindFirstChildOfClass("Weld")
		if weld and weld.Part0 then
			table.insert(have, { part = d, limb = weld.Part0, weld = weld, cf = weld.C0 * weld.C1:Inverse() })
		end
	end
	gears[body] = have
	return have
end

-- Тело, которое осталось от этого бойца
function Ragdoll.of(char: Model): Model?
	local body = copies[char]
	return if body and body.Parent then body else nil
end

local trail

-- Перебитый сустав: оба среза закрыты, из них течёт, оторванное улетает
function Ragdoll.sever(ball: any, push: Vector3)
	local a0, a1 = ball.Attachment0 :: Attachment, ball.Attachment1 :: Attachment
	local p0, p1 = a0.Parent :: BasePart, a1.Parent :: BasePart
	local at0, at1 = a0.CFrame, a1.CFrame
	ball:Destroy()
	Ragdoll.stump(p0, p1, at0, at1, 0.5)
	trail(p1, 1.4)
	p1:ApplyImpulse((push + Vector3.new(0, 9, 0) + rng:NextUnitVector() * 5) * p1.AssemblyMass)
	p1:ApplyAngularImpulse(rng:NextUnitVector() * p1.AssemblyMass * 9)
	Audio.at(Sounds.Pop, p1.Position, { max = 60 })
	Audio.at(Sounds.Bone, p1.Position, { max = 60 })
end

--[[
	Живой боец потерял руку или ногу: цепочка деталей снимается с тела целиком и улетает окровавленной,
	а на теле остаётся кулья. Части не удаляются в никуда — их ищут анимация, раны и подсказки, —
	поэтому они просто переезжают в отдельную модель на земле. Возвращает имена суставов, которые
	больше некому двигать: аниматор обязан их отпустить.
]]
function Ragdoll.cut(char: Model, name: string): { string }?
	local part = char:FindFirstChild(name) :: BasePart?
	local motor = part and part:FindFirstChildOfClass("Motor6D")
	if not part or not motor or not motor.Part0 then
		return nil
	end
	local p0 = motor.Part0 :: BasePart
	local at0, at1 = motor.C0, motor.C1
	-- всё, что держится на этой детали: голень со стопой, предплечье с кистью
	local chain, here, names = { part }, { [part] = true }, {}
	local i = 1
	while i <= #chain do
		for _, j in Rig.Joints do
			if j.P0 == chain[i].Name then
				local kid = char:FindFirstChild(j.P1) :: BasePart?
				if kid and not here[kid] then
					here[kid] = true
					table.insert(chain, kid)
				end
				table.insert(names, j.Name)
			end
		end
		i += 1
	end
	-- подсумки, обувь и одежда на этой цепи улетают вместе с ней
	for _, d in char:GetChildren() do
		local weld = d:IsA("BasePart") and not Rig.Sizes[d.Name] and d:FindFirstChildOfClass("Weld")
		if weld and here[weld.Part0] then
			here[d] = true
			table.insert(chain, d)
		end
	end
	--[[
		Улетает копия, а не сам боец. Модель бойца на этом клиенте — только отражение
		серверной: перенесённую в FX ногу сервер держит своим шарниром и каждый кадр
		присылает её положение, оттого конечность дёргается и возвращается на плечо.
		Своя копия принадлежит этому клиенту: её двигает физика, она уносит с собой
		раны и кровь. Оригиналы прячет сервер — см. Trauma.sever.
	]]
	local map: { [Instance]: Instance } = {}
	for _, d in chain do
		local copy = (d :: BasePart):Clone()
		if copy ~= nil then
			copy.Anchored = true
			copy.CanCollide, copy.CanQuery, copy.CanTouch = false, false, false
			map[d :: BasePart] = copy
		end
	end
	local fly = map[part] :: BasePart?
	if fly == nil then
		return names
	end
	local cut = Instance.new("Model")
	cut.Name = "Cut"
	for _, d in chain do
		local copy = map[d] :: BasePart?
		if copy then
			copy.CFrame = d.CFrame
			copy.Parent = cut
		end
	end
	--[[
		Шарниры внутри цепочки переводим на копии — нога остаётся ногой, а не набором
		кусков. Всё, что тянулось к телу, снимаем: иначе оторванная конечность намертво
		привязана к бедру и летает вместе с ним.
	]]
	for _, d in cut:GetDescendants() do
		if d:IsA("Motor6D") or d:IsA("Weld") then
			local joint = d :: Motor6D
			local a, b = joint.Part0 :: BasePart?, joint.Part1 :: BasePart?
			if a ~= nil and map[a] ~= nil then
				a = map[a] :: BasePart
				joint.Part0 = a
			end
			if b ~= nil and map[b] ~= nil then
				b = map[b] :: BasePart
				joint.Part1 = b
			end
			if a == nil or b == nil or map[a] == nil or map[b] == nil then
				joint:Destroy()
			end
		end
	end
	cut.Parent = FX.Folder
	for _, d in chain do
		local copy = map[d] :: BasePart?
		if copy then
			copy.Anchored = false
			copy.CanCollide, copy.CanQuery, copy.CanTouch = true, false, false
			copy.CastShadow, copy.Massless = true, false
			copy.CollisionGroup = "Debris"
		end
	end
	if #cuts > 16 then
		table.remove(cuts, 1):Destroy()
	end
	table.insert(cuts, cut)
	-- рваные срезы с обеих сторон: кулья на теле и кровь на улетевшей детали
	Ragdoll.stump(p0, fly, at0, at1, 0.7)
	trail(fly, 1.6)
	local off = fly.Position - p0.Position
	-- направление может совпасть с началом отсчёта: Unit от нуля даёт NaN,
	-- а с NaN деталь улетает за карту и не возвращается
	local away = (if off.Magnitude > 0.05 then off.Unit * 0.6 else Vector3.yAxis * 0.6)
		+ Vector3.new(0, 0.85, 0) + rng:NextUnitVector() * 0.35
	fly:ApplyImpulse(away * fly.AssemblyMass * rng:NextNumber(24, 44))
	fly:ApplyAngularImpulse(rng:NextUnitVector() * fly.AssemblyMass * 9)
	Audio.at(Sounds.Pop, fly.Position, { max = 70 })
	Audio.at(Sounds.Impact.flesh, fly.Position, { max = 70, min = 6 })
	return names
end

local LIMIT = {
	Waist = 28, Neck = 40, LeftShoulder = 95, RightShoulder = 95, LeftElbow = 70, RightElbow = 70,
	LeftWrist = 25, RightWrist = 25, LeftHip = 65, RightHip = 65, LeftKnee = 60, RightKnee = 60, LeftAnkle = 20, RightAnkle = 20,
}

-- Мягкий режим: ровная заглушка вместо рваной раны
local function cap(part: BasePart, at: CFrame)
	local plug = Instance.new("Part")
	plug.Name = "Cap"
	plug.Size = Vector3.new(part.Size.X * 0.82, 0.08, part.Size.Z * 0.82)
	plug.Color = Color3.fromRGB(70, 66, 62)
	plug.Material = Enum.Material.SmoothPlastic
	plug.CanCollide = false
	plug.CanQuery = false
	plug.CanTouch = false
	plug.Massless = true
	plug.CFrame = part.CFrame * at
	local weld = Instance.new("Weld")
	weld.Part0 = part
	weld.Part1 = plug
	weld.C0 = at
	weld.Parent = plug
	plug.Parent = part.Parent
end

-- Капает, пока тело не успокоится
local function drip(part: BasePart, at: CFrame, time: number)
	task.spawn(function()
		local stop = os.clock() + time
		while os.clock() < stop and part.Parent do
			local cf = part.CFrame * at
			FX.drops(cf.Position, cf.UpVector, 2, 9, 0.9)
			task.wait(0.07)
		end
	end)
end

-- Куда смотрит срез: у плеча — вбок, у пояса — вверх и вниз, у остальных вдоль кости
function Ragdoll.stump(p0: BasePart, p1: BasePart, at0: CFrame, at1: CFrame, power: number)
	if not State.settings.fluids then
		cap(p0, at0)
		cap(p1, at1)
		return
	end
	local waist = p1.Name == "UpperTorso"
	local wide = math.min(p1.Size.X, p1.Size.Z) * (if waist then 1.15 else 0.96)
	local side = if waist then Vector3.new(0, 1, 0) elseif p0.Name == "UpperTorso" then Vector3.new(math.sign(at0.X), 0, 0) else Vector3.new(0, -1, 0)
	local spot = if side.X ~= 0 then Vector3.new(side.X * p0.Size.X / 2, at0.Y, at0.Z) else Vector3.new(at0.X, side.Y * p0.Size.Y / 2, at0.Z)
	local lift = if waist then -1 else 1
	Wounds.stump(p0, spot, side, wide, if waist then 0.3 else 0.42)
	Wounds.stump(p1, Vector3.new(at1.X, lift * p1.Size.Y / 2, at1.Z), Vector3.new(0, lift, 0), wide, 0.24)
	local out0 = CFrame.new(spot) * (if side.X ~= 0 then CFrame.Angles(0, 0, -side.X * math.pi / 2) elseif side.Y < 0 then CFrame.Angles(math.pi, 0, 0) else CFrame.identity)
	drip(p0, out0, 2.4)
	FX.bleed(p0, at0, power)
	FX.bleed(p1, at1, power * 0.7)
	if waist then
		Wounds.guts(p0.Parent :: Model, Vector3.new(rng:NextNumber(-1, 1), 0, rng:NextNumber(-1, 1)))
	end
end

-- Оторванное летит и рисует за собой дорожку, а упав, ещё немного подтекает
function trail(part: BasePart, time: number)
	task.spawn(function()
		local stop = os.clock() + time
		while os.clock() < stop and part.Parent do
			local v = part.AssemblyLinearVelocity
			FX.drops(part.Position, if v.Magnitude > 2 then -v.Unit else Vector3.new(0, 1, 0), if v.Magnitude > 12 then 3 else 1, math.min(8, v.Magnitude * 0.25 + 1), 0.8)
			task.wait(0.06)
		end
	end)
end

local awake: { [Model]: number } = setmetatable({}, { __mode = "k" }) :: any
local heldAt: { [Model]: number } = setmetatable({}, { __mode = "k" }) :: any
local watching: { [Model]: boolean } = setmetatable({}, { __mode = "k" }) :: any

-- Уткнулся ли в землю: торс завален на бок и лежит низко. Мёртвый человек стоит
-- только пока падает — закреплять его в вертикальной позе нельзя
local function lying(body: Model): boolean
	local torso = body:FindFirstChild("UpperTorso") :: BasePart?
	if not torso then
		return true
	end
	if math.abs(torso.CFrame.UpVector.Y) > Config.Gore.Lie then
		return false
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { body, FX.Folder }
	local hit = workspace:Raycast(torso.Position + Vector3.new(0, 0.4, 0), Vector3.new(0, -6, 0), params)
	return hit == nil or torso.Position.Y - hit.Position.Y < 2.1
end

local function settle(body: Model)
	if watching[body] then
		return
	end
	watching[body] = true
	task.spawn(function()
		while body.Parent and os.clock() < (awake[body] or 0) do
			task.wait(0.4)
		end
		watching[body] = nil
		if not body.Parent then
			return
		end
		local until_ = body:GetAttribute("FallBy") or 0
		if not lying(body) and os.clock() < until_ then -- ещё заваливается: даём долететь
			local torso = body:FindFirstChild("UpperTorso") :: BasePart?
			if torso then
				torso:ApplyImpulse(Vector3.new(torso.AssemblyLinearVelocity.X * -0.5, -6, torso.AssemblyLinearVelocity.Z * -0.5) * torso.AssemblyMass)
				torso:ApplyAngularImpulse(Vector3.new(rng:NextNumber(-1, 1), 0, rng:NextNumber(-1, 1)) * torso.AssemblyMass * 3)
			end
			awake[body] = os.clock() + 1.2
			settle(body)
			return
		end
		if not lying(body) then
			Ragdoll.down(body) -- время вышло, а тело стоит: укладываем его сами
		end
		Ragdoll.pin(body)
	end)
end

-- Замершее тело снова в физике: в него попали. Одновременно — не больше нескольких
-- Тело сейчас в руках или только что из них выпало. Переноска и сбор
-- могилы не должны тянуть его в другую точку карты.
function Ragdoll.busy(body: Model): boolean
	return os.clock() - (heldAt[body] or -9) < 6
end

function Ragdoll.wake(body: Model)
	if os.clock() - (heldAt[body] or -9) < 0.4 then
		return -- его несут
	end
	awake[body] = math.max(awake[body] or 0, os.clock() + 3)
	if body:GetAttribute("Pinned") then
		local n = 0
		for other in watching do
			n += if other.Parent then 1 else 0
		end
		if n >= Quality.get("awake") then
			return
		end
		-- Тело лежало намертво приклеенным, нередко внахлёст с грунтом: куча у
		-- рва начинается ниже отметки рва (см. Heap.gather). Если просто снять
		-- якорь внутри пола, физика вытолкнет пересечение ударом в десятки
		-- studs/с — и труп «улетает» со двора. Поэтому тело сначала поднимают
		-- на поверхность, а скорости ему обнуляют.
		local torso = body:FindFirstChild("UpperTorso") :: BasePart?
		local rise = 0.0
		if torso then
			local probe = RaycastParams.new()
			probe.FilterType = Enum.RaycastFilterType.Exclude
			probe.FilterDescendantsInstances = { body, FX.Folder }
			probe.CollisionGroup = "Debris" -- сквозь тела и ошмётки, по одному грунту
			local hit = workspace:Raycast(torso.Position + Vector3.yAxis * 2, Vector3.yAxis * -30, probe)
			if hit then
				rise = math.clamp(hit.Position.Y + 1.1 - torso.Position.Y, 0, 7)
			end
		end
		body:SetAttribute("Pinned", nil)
		for _, d in body:GetDescendants() do
			if d:IsA("BasePart") then
				if rise > 0.05 then
					d.CFrame = d.CFrame + Vector3.yAxis * rise
				end
				d.Anchored = false
				d.CanCollide = Rig.Sizes[d.Name] ~= nil
				d.AssemblyLinearVelocity = Vector3.zero
				d.AssemblyAngularVelocity = Vector3.zero
			end
		end
	end
	settle(body)
end

-- Волна по бесчувственным телам: лёжа человек не приклеен к месту — его подбрасывает
-- и разворачивает туда, куда ударило. Тела, которые сейчас несут, не трогаем.
function Ragdoll.blast(pos: Vector3, radius: number, k: number)
	local reach = radius * 1.6
	for _, body in bodies do
		local root = body:FindFirstChild("HumanoidRootPart") :: BasePart?
		if root then
			local delta = root.Position - pos
			local dist = delta.Magnitude
			if dist < reach then
				local over = (1 - dist / reach) * k
				if over > 0.12 then
					Ragdoll.wake(body)
					local dir = if dist > 0.4 then delta.Unit else Vector3.yAxis
					local push = dir * (26 * over) + Vector3.new(0, 18 * over, 0)
					for _, d in body:GetDescendants() do
						if d:IsA("BasePart") and not d.Anchored then
							d.AssemblyLinearVelocity = d.AssemblyLinearVelocity + push
						end
					end
				end
			end
		end
	end
end

function Ragdoll.make(char: Model, info)
	local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
	local phase = State.current()
	if not root or phase == "Freeze" or phase == "Lobby" then -- весть о гибели опоздала: раунд уже новый
		return
	end
	local speed = root.AssemblyLinearVelocity
	char.Archivable = true
	local body = char:Clone()
	if not body then
		return
	end
	body.Name = "Corpse"
	body:SetAttribute("At", os.clock())
	body:SetAttribute("FallBy", os.clock() + Config.Gore.Fall) -- за это время тело обязано улечься
	body:SetAttribute("Fresh", true) -- в новом раунде тела уже не взять: сервер их забыл

	local off = {}
	for _, name in info.off or {} do
		off[name] = true
	end
	local hang = {} -- перебита, но держится на коже и сухожилиях
	for _, name in info.hang or {} do
		hang[name] = true
	end
	if not State.settings.fluids then
		table.clear(off) -- мягкий режим: без отрывов
		table.clear(hang)
	end

	-- манера падения: см. Falls. Мышцы держат тело ещё мгновение, поэтому одни падают доской, а другие складываются
	local manner, side = Falls.get(info.fall)
	if info.lying or info.from then
		manner = nil -- лежачий уже упал, а взрыв швыряет сам
	end
	local muscles = {}
	local motors = {}
	for _, d in body:GetDescendants() do
		if d:IsA("Motor6D") then
			table.insert(motors, d)
		elseif d:IsA("Humanoid") or d:IsA("Sound") or d:IsA("LuaSourceContainer") then
			d:Destroy()
		end
	end
	local fakeRoot = body:FindFirstChild("HumanoidRootPart")
	for _, m in motors do
		local p0, p1 = m.Part0 :: BasePart, m.Part1 :: BasePart
		if p0 and p1 and p0 ~= fakeRoot then
			if off[p1.Name] then
				local at0, at1 = m.C0, m.C1
				Ragdoll.stump(p0, p1, at0, at1, 0.8)
				trail(p1, 1.6)
				FX.spray(p1.Position, info.dir, 2)
				p1.AssemblyLinearVelocity = speed
				task.defer(function()
					if info.from then -- взрыв: каждая часть летит от него, ближняя быстрее
						local gap = p1.Position - info.from
						local fast = math.clamp(150 / (gap.Magnitude + 1.6), 14, 62) * rng:NextNumber(0.75, 1.2)
						local away = if gap.Magnitude > 0.1 then gap.Unit else Vector3.new(0, 1, 0)
						p1:ApplyImpulse((away + Vector3.new(0, rng:NextNumber(0.25, 0.8), 0) + rng:NextUnitVector() * 0.3) * p1.AssemblyMass * fast)
						p1:ApplyAngularImpulse(rng:NextUnitVector() * p1.AssemblyMass * fast * 0.5)
					else
						p1:ApplyImpulse((info.dir + Vector3.new(0, 0.5, 0) + rng:NextUnitVector() * 0.4) * p1.AssemblyMass * 20)
						p1:ApplyAngularImpulse(rng:NextUnitVector() * p1.AssemblyMass * 7)
					end
				end)
				Audio.at(Sounds.Pop, p1.Position, { max = 60 })
			else
				local a0, a1 = Instance.new("Attachment"), Instance.new("Attachment")
				a0.CFrame, a1.CFrame = m.C0, m.C1
				a0.Parent, a1.Parent = p0, p1
				local ball = Instance.new("BallSocketConstraint")
				ball.Attachment0, ball.Attachment1 = a0, a1
				ball.LimitsEnabled = true
				-- сломанная кость гнётся там, где не должна
				local loose = hang[p1.Name] or Wounds.loose(char, m.Name)
				if hang[p1.Name] then
					Ragdoll.stump(p0, p1, m.C0, m.C1, 0.7)
					Audio.at(Sounds.Bone, p1.Position, { max = 60 })
				end
				ball.UpperAngle = if loose then 125 else LIMIT[m.Name] or 45
				ball.TwistLimitsEnabled = true
				ball.TwistLowerAngle, ball.TwistUpperAngle = if loose then -110 else -25, if loose then 110 else 25
				ball.MaxFrictionTorque = if loose then 1 elseif manner then manner.tone * 20 else 6
				if manner and not loose then
					table.insert(muscles, ball)
				end
				ball.Parent = p1
			end
		end
		m:Destroy()
	end
	if fakeRoot then
		fakeRoot:Destroy()
	end

	-- оружие выпадает из рук, шлем при попадании в голову слетает
	local gun = body:FindFirstChild("Gun")
	local handle = gun and gun:FindFirstChild("Handle") :: BasePart?
	if gun and info.dropped then
		gun:Destroy() -- настоящее оружие уже лежит на земле, его можно подобрать
	elseif gun and handle then
		local grip = handle:FindFirstChild("Grip")
		if grip then
			grip:Destroy()
		end
		handle.Size = Vector3.new(0.3, 0.3, 1.6)
		handle.CanCollide = true
		handle.Massless = false
		handle.CollisionGroup = "Debris"
	end
	for _, d in body:GetDescendants() do
		if d:IsA("BasePart") then
			d.Anchored = false
			d.LocalTransparencyModifier = 0
			d.CollisionGroup = "Debris"
			d.CanQuery = false
			d.CanTouch = false
			if Rig.Sizes[d.Name] then
				d.CanCollide = true
				d.CustomPhysicalProperties = PhysicalProperties.new(1.1, 0.7, 0.05)
			end
		end
	end
	if info.helmet then
		local flew = false
		for _, d in body:GetChildren() do
			if d.Name == "Helmet" or d.Name == "Mount" or d.Name == "Rail" or d.Name == "Goggles" then
				local weld = d:FindFirstChildOfClass("Weld")
				if weld and not flew then
					weld:Destroy()
					flew = true;
					(d :: BasePart).CanCollide = true;
					(d :: BasePart).Massless = false
					task.defer(function()
						(d :: BasePart):ApplyImpulse((info.dir * 10 + Vector3.new(0, 22, 0)) * (d :: BasePart).AssemblyMass)
					end)
				else
					d:Destroy()
				end
			end
		end
	end

	if State.settings.fluids then
		if info.from and #(info.off or {}) > 0 then
			Wounds.scatter(root.Position, info.dir, math.min(2, #info.off / 3))
		end
		for _, name in info.pulp or {} do
			Wounds.pulp(body, name, info.dir)
			body:SetAttribute("Gone_" .. name, true)
			if name == "LowerTorso" then
				Wounds.guts(body, info.dir)
			end
		end
	end

	if info.from then -- волна срывает снаряжение: ближе к взрыву — больше
		local tear = math.clamp(1 - (root.Position - info.from).Magnitude / 12, 0, 0.6)
		for _, d in body:GetChildren() do
			local weld = d:IsA("BasePart") and not Rig.Sizes[d.Name] and d.Name ~= "Gore" and d.Name ~= "Cap" and d:FindFirstChildOfClass("Weld")
			if weld and rng:NextNumber() < tear then
				weld:Destroy()
				local part = d :: BasePart
				part.Massless, part.CanCollide = false, true
				task.defer(function()
					part:ApplyImpulse(((part.Position - info.from).Unit + Vector3.new(0, 0.6, 0) + rng:NextUnitVector() * 0.5) * part.AssemblyMass * rng:NextNumber(16, 44))
				end)
			end
		end
	end

	copies[char] = body
	Wounds.settle(char, body)
	body.Parent = FX.Folder
	for _, d in body:GetChildren() do
		if d:IsA("BasePart") then
			d.AssemblyLinearVelocity = speed
		end
	end
	if manner then
		local toward = root.CFrame:VectorToWorldSpace(Vector3.new(math.sin(side), 0, -math.cos(side)))
		local floor = root.Position.Y - 3
		local right = root.CFrame.RightVector
		local twist = manner.turn * rng:NextNumber(0.8, 1.2)
		local push = manner.push * rng:NextNumber(0.85, 1.15)
		for name in Rig.Sizes do
			local d = body:FindFirstChild(name) :: BasePart?
			if d and not off[name] then
				local gap = d.Position - root.Position
				-- корпус валится вокруг стоп: чем выше, тем быстрее; вдобавок его закручивает
				local v = toward * (push * math.clamp((d.Position.Y - floor) / 3, 0, 1.6)) - Vector3.new(0, manner.drop, 0) + Vector3.new(-gap.Z, 0, gap.X) * twist
				if name:find("LowerLeg") or name:find("Foot") then
					v = speed * -0.6 - toward * manner.kick -- стопы остаются на месте
				elseif name:find("Arm") or name:find("Hand") then
					v += right * (manner.arms * (if name:sub(1, 4) == "Left" then -1 else 1)) + Vector3.new(0, math.abs(manner.arms) * 0.4, 0)
				end
				d.AssemblyLinearVelocity = speed + v
			end
		end
		task.delay(manner.hold * rng:NextNumber(0.8, 1.25), function()
			for _, ball in muscles do
				if ball.Parent then
					ball.MaxFrictionTorque = 6
				end
			end
		end)
	end
	local target = (body:FindFirstChild(info.part) or body:FindFirstChild("UpperTorso")) :: BasePart?
	if target then
		target:ApplyImpulse(info.dir * target.AssemblyMass * (7 + info.power * 7))
	end
	if info.pos then
		-- жидкость течёт из той раны, которая добила
		if target then
			local wound = target.CFrame:PointToObjectSpace(info.pos)
			local half = target.Size / 2
			wound = Vector3.new(math.clamp(wound.X, -half.X, half.X), math.clamp(wound.Y, -half.Y, half.Y), math.clamp(wound.Z, -half.Z, half.Z))
			local face = target.CFrame:VectorToObjectSpace(-info.dir + Vector3.new(0, 0.01, 0))
			FX.bleed(target, CFrame.lookAt(wound, wound + face), 1)
		end
		FX.drops(info.pos, info.dir, math.floor(8 + info.power * 5), 18)
	end

	local torso = body:FindFirstChild("UpperTorso") :: BasePart?
	task.delay(0.42, function()
		if torso and torso.Parent then
			Audio.at(Sounds.BodyFall, torso.Position, { max = 80 })
		end
	end)
	table.insert(bodies, body)
	if #bodies > Config.Gore.Corpses then
		local old = table.remove(bodies, 1)
		if old then
			old:Destroy()
		end
	end
	-- Замерло — закрепляем и облегчаем: лежащее тело почти ничего не стоит
	awake[body] = os.clock() + 6
	settle(body)
	return body
end

--[[
	Тело так и не упало: укладываем его на землю. Плечи разведены, голова повёрнута,
	ноги согнуты — как у того, кого убили стоящим и кого наконец отпустило.
]]
local REST = {
	UpperTorso = CFrame.Angles(math.rad(88), 0, 0), LowerTorso = CFrame.Angles(math.rad(4), 0, math.rad(6)),
	Head = CFrame.Angles(math.rad(84), 0, math.rad(18)),
	RightUpperArm = CFrame.Angles(math.rad(24), 0, math.rad(74)), LeftUpperArm = CFrame.Angles(math.rad(14), 0, math.rad(-62)),
	RightUpperLeg = CFrame.Angles(math.rad(80), 0, math.rad(12)), LeftUpperLeg = CFrame.Angles(math.rad(88), 0, math.rad(-8)),
}

function Ragdoll.down(body: Model)
	local root = body:FindFirstChild("UpperTorso") :: BasePart?
	if not root then
		return
	end
	local probe = RaycastParams.new()
	probe.FilterType = Enum.RaycastFilterType.Exclude
	probe.FilterDescendantsInstances = { FX.Folder, body }
	local on = workspace:Raycast(root.Position + Vector3.new(0, 0.6, 0), Vector3.new(0, -14, 0), probe)
	local floor = on and on.Position.Y or root.Position.Y - 1.2
	local turn = CFrame.Angles(0, math.rad(rng:NextNumber(0, 360)), 0)
	local at = CFrame.new(root.Position.X, floor + 0.4, root.Position.Z) * turn
	for name, cf in REST do
		local part = body:FindFirstChild(name) :: BasePart?
		if part then
			part.CFrame = at * CFrame.new(0, -0.1, 0) * cf
		end
	end
	for _, d in body:GetDescendants() do
		if d:IsA("BasePart") and d ~= root and REST[d.Name] == nil then
			d.CFrame = d.CFrame - Vector3.new(0, root.Position.Y - floor - 0.4, 0)
		end
	end
end


function Ragdoll.pin(body: Model)
	if not body:GetAttribute("Pinned") then
		body:SetAttribute("Pinned", true)
		for _, d in body:GetDescendants() do
			if d:IsA("BasePart") then
				d.Anchored = true
				d.CanCollide = false
				d.CastShadow = Rig.Sizes[d.Name] ~= nil
			end
		end
	end
end

--[[
	На тела рухнула плита. Попавшие под неё вжаты в пол и больше не двигаются: сверху лежит бетон, из-под
	него растекается лужа. Края раны и оторванное рисует Remains, здесь только положение.
]]
function Ragdoll.crush(pos: Vector3, r: number): { Model }
	local out = {}
	for _, body in bodies do
		local torso = body:FindFirstChild("UpperTorso") :: BasePart?
		if not torso then
			continue
		end
		local gap = torso.Position - pos
		if Vector3.new(gap.X, 0, gap.Z).Magnitude < r * 0.95 and gap.Y > -3 and gap.Y < 6 then
			awake[body] = 0
			Ragdoll.pin(body)
			for _, d in body:GetDescendants() do
				if d:IsA("BasePart") then
					local cf = d.CFrame
					local low = pos.Y - 0.6 + math.min(d.Size.X, d.Size.Y, d.Size.Z) * 0.32 + math.max(0, cf.Position.Y - pos.Y) * 0.06
					d.CFrame = CFrame.new(cf.Position.X, math.min(cf.Position.Y, low), cf.Position.Z) * cf.Rotation
				end
			end
			table.insert(out, body)
		end
	end
	return out
end

--[[
	Тело в живом матче лежит не вечно: спустя Config.Gore.Rot секунд оно гаснет и
	исчезает. Иначе к концу раунда двор превращается в склеп, а слабое железо
	начинает терять кадры на трупах, которых уже никто не видит.
]]
local fading: { [Model]: boolean } = setmetatable({}, { __mode = "k" }) :: any

-- Страховка: тело, у которого координата стала NaN или уехала за пределы
-- карты, возвращаем на последнее вменяемое место и закрепляем. Без этого
-- одна неудачная физика оставляла на карте «улетевшую модельку» навсегда.
local saneAt: { [Model]: CFrame } = setmetatable({}, { __mode = "k" }) :: any
local sanePose: { [Model]: { any } } = setmetatable({}, { __mode = "k" }) :: any
local saneT: { [Model]: number } = setmetatable({}, { __mode = "k" }) :: any

local function sound(pos: Vector3): boolean
	return pos.X == pos.X and pos.Y == pos.Y and pos.Z == pos.Z and math.abs(pos.Y) < 3000
end

-- Возвращает false, если тело пришлось возвращать. Позу помним не каждый кадр:
-- переставить двадцать деталей тела — дороже, чем проверить три числа.
function Ragdoll.check(body: Model): boolean
	local root = body:FindFirstChild("UpperTorso") :: BasePart?
	if not root or not body.Parent then
		return true
	end
	local at = root.CFrame
	local was, t = saneAt[body], os.clock()
	if not sound(at.Position) or (was and (at.Position - was.Position).Magnitude > 240) then
		local rel = sanePose[body]
		if not was or not rel then
			return false
		end
		for _, pair in rel do
			if pair[1].Parent then
				pair[1].CFrame = was * pair[2]
				pair[1].AssemblyLinearVelocity = Vector3.zero
				pair[1].AssemblyAngularVelocity = Vector3.zero
			end
		end
		Ragdoll.pin(body)
		return false
	end
	if not was or t - (saneT[body] or 0) > 0.5 then
		saneAt[body], saneT[body] = at, t
		local rel = {}
		for _, d in body:GetDescendants() do
			if d:IsA("BasePart") then
				table.insert(rel, { d, at:ToObjectSpace(d.CFrame) })
			end
		end
		sanePose[body] = rel
	end
	return true
end

function Ragdoll.step(dt: number)
	local now = os.clock()
	for i = #bodies, 1, -1 do
		local body = bodies[i]
		if body.Parent then
			Ragdoll.check(body) -- страховка от улетевшей модельки
		end
		if not body.Parent then
			table.remove(bodies, i)
		elseif now - (body:GetAttribute("At") or now) > Config.Gore.Rot then
			local k = math.clamp((now - (body:GetAttribute("At") or now) - Config.Gore.Rot) / 4, 0, 1)
			if k >= 1 then
				table.remove(bodies, i)
				body:Destroy()
				fading[body] = nil
			elseif k - (fading[body] :: any or 0) > 0.09 then
				-- перекраска всего тела дорога, поэтому гасим ступенями по десятой
				fading[body] = math.floor(k * 10) / 10
				for _, d in body:GetDescendants() do
					if d:IsA("BasePart") and d.Transparency < k then
						d.Transparency = k
					end
				end
			end
		end
	end
end

function Ragdoll.find(id: string): Model?
	for i = #bodies, 1, -1 do
		-- «Свежесть» теперь переживает захоронение, иначе с тела снимали
		-- метку «X»; но в ров тащить мёртвого нельзя.
		if bodies[i]:GetAttribute("Eid") == id and bodies[i]:GetAttribute("Fresh")
			and not bodies[i]:GetAttribute("Graved") then
			return bodies[i]
		end
	end
	return nil
end

-- Поставить закреплённое тело в позу. k — доля пути до неё за этот кадр
function Ragdoll.place(body: Model, at: CFrame, pose: { [string]: CFrame }, k: number)
	heldAt[body] = os.clock()
	for name, cf in pose do
		local part = body:FindFirstChild(name) :: BasePart?
		if part then
			part.CFrame = part.CFrame:Lerp(at * cf, k)
		end
	end
	for _, g in ipairs(gearOf(body)) do
		if g.part.Parent and g.limb.Parent and g.weld.Parent then
			g.part.CFrame = g.limb.CFrame * g.cf
		end
	end
end

function Ragdoll.stale()
	for _, body in bodies do
		body:SetAttribute("Fresh", false)
	end
end

Ragdoll.said = function(_text: string) end -- подпись ставит HUD

function Ragdoll.clear()
	table.clear(bodies)
	table.clear(fading)
	table.clear(cuts)
	for _, body in FX.Folder:GetChildren() do
		if body.Name == "Corpse" or body.Name == "Cut" then
			body:Destroy()
		end
	end
end

--[[
	Пуля бьёт по телу. Импульс берётся настоящий: p = m·v снаряда [кг·м/с], а в
	единицах движка (1 студ = 0.2 м) это 5p. Деталь массой M получает скорость
	5p/M студ/с — доли студ/с: выстрел человека не отбрасывает, конечность
	вздрагивает вокруг сустава. Плечо до центра тела даёт подкрутку, и тело
	качается, а не улетает — так и в жизни.
--]]
Ragdoll.lastHit = nil :: any

function Ragdoll.shock(part: BasePart?, dir: Vector3, p: number): number
	if not part or part.Anchored or part.Transparency > 0.9 then
		return 0
	end
	local model = part:FindFirstAncestorOfClass("Model")
	if not model then
		return 0
	end
	local torso = (model:FindFirstChild("UpperTorso") or model:FindFirstChild("HumanoidRootPart")) :: BasePart?
	if not torso then
		return 0 -- не человек: жесть, доска, техника — у них своя физика в FX
	end
	local m = part.AssemblyMass
	if m <= 0.05 then
		return 0
	end
	local push = dir.Unit * (p * 5)
	part:ApplyImpulse(push)
	local arm = part.Position - torso.Position
	if arm.Magnitude > 0.1 then
		part.AssemblyAngularVelocity += arm.Unit:Cross(dir.Unit) * math.min(4, p * 5 / m * 0.5)
	end
	local dv = push.Magnitude / m
	Ragdoll.lastHit = { model = model, dir = dir.Unit, v = dv, part = part }
	return dv
end

return Ragdoll
