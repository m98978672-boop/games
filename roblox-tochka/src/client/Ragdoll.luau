--[[
	Гибель. Клиент снимает с тела копию и отпускает её в физику: суставы становятся шарнирами,
	пуля толкает ту часть, в которую попала. Конечности отстёгиваются целиком, как детали
	конструктора: срез закрыт заглушкой, внутри ничего нет.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Rig = require(Shared.Rig)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local FX = require(script.Parent.FX)
local Wounds = require(script.Parent.Wounds)
local Quality = require(script.Parent.Quality)

local Ragdoll = {}

local rng = Random.new()
local bodies = {}
Ragdoll.bodies = bodies
local gears = setmetatable({}, { __mode = "k" }) -- тело → снаряжение и к чему оно пристёгнуто

-- Перебитый сустав: оба среза закрыты, из них течёт, оторванное улетает
function Ragdoll.sever(ball: any, push: Vector3)
	local a0, a1 = ball.Attachment0 :: Attachment, ball.Attachment1 :: Attachment
	local p0, p1 = a0.Parent :: BasePart, a1.Parent :: BasePart
	local at0, at1 = a0.CFrame, a1.CFrame
	ball:Destroy()
	Ragdoll.stump(p0, at0, 0.5)
	Ragdoll.stump(p1, at1, 0.35)
	p1:ApplyImpulse((push + Vector3.new(0, 9, 0) + rng:NextUnitVector() * 5) * p1.AssemblyMass)
	p1:ApplyAngularImpulse(rng:NextUnitVector() * p1.AssemblyMass * 9)
	Audio.at(Sounds.Pop, p1.Position, { max = 60 })
	Audio.at(Sounds.Bone, p1.Position, { max = 60 })
end

local LIMIT = {
	Waist = 28, Neck = 40, LeftShoulder = 95, RightShoulder = 95, LeftElbow = 70, RightElbow = 70,
	LeftWrist = 25, RightWrist = 25, LeftHip = 65, RightHip = 65, LeftKnee = 60, RightKnee = 60, LeftAnkle = 20, RightAnkle = 20,
}

local function cap(part: BasePart, at: CFrame)
	local plug = Instance.new("Part")
	plug.Name = "Cap"
	plug.Size = Vector3.new(part.Size.X * 0.82, 0.08, part.Size.Z * 0.82)
	plug.Color = if State.settings.fluids then Config.Gore.Color else Color3.fromRGB(70, 66, 62)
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

function Ragdoll.stump(part: BasePart, at: CFrame, power: number)
	cap(part, at)
	drip(part, at * CFrame.Angles(math.pi, 0, 0), 1.6)
	FX.bleed(part, at, power)
end

local awake: { [Model]: number } = setmetatable({}, { __mode = "k" }) :: any
local heldAt: { [Model]: number } = setmetatable({}, { __mode = "k" }) :: any
local watching: { [Model]: boolean } = setmetatable({}, { __mode = "k" }) :: any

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
		if body.Parent then
			Ragdoll.pin(body)
		end
	end)
end

-- Замершее тело снова в физике: в него попали. Одновременно — не больше нескольких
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
		body:SetAttribute("Pinned", nil)
		for _, d in body:GetDescendants() do
			if d:IsA("BasePart") then
				d.Anchored = false
				d.CanCollide = Rig.Sizes[d.Name] ~= nil
			end
		end
	end
	settle(body)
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
	body:SetAttribute("Fresh", true) -- в новом раунде тела уже не взять: сервер их забыл

	local off = {}
	for _, name in info.off or {} do
		off[name] = true
	end
	if not State.settings.fluids then
		table.clear(off) -- мягкий режим: без отрывов
	end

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
				cap(p0, at0)
				cap(p1, at1)
				drip(p0, at0 * CFrame.Angles(math.pi, 0, 0), 1.8)
				drip(p1, at1, 1.2)
				FX.bleed(p1, at1, 0.6)
				FX.bleed(p0, at0, 0.8)
				FX.spray(p1.Position, info.dir, 2)
				p1.AssemblyLinearVelocity = speed
				task.defer(function()
					p1:ApplyImpulse((info.dir + Vector3.new(0, 0.7, 0) + rng:NextUnitVector() * 0.4) * p1.AssemblyMass * 24)
					p1:ApplyAngularImpulse(rng:NextUnitVector() * p1.AssemblyMass * 9)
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
				local loose = Wounds.loose(char, m.Name)
				ball.UpperAngle = if loose then 125 else LIMIT[m.Name] or 45
				ball.TwistLimitsEnabled = true
				ball.TwistLowerAngle, ball.TwistUpperAngle = if loose then -110 else -25, if loose then 110 else 25
				ball.MaxFrictionTorque = if loose then 1 else 6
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
		for _, name in info.pulp or {} do
			Wounds.pulp(body, name, info.dir)
			body:SetAttribute("Gone_" .. name, true)
			if name == "LowerTorso" then
				Wounds.guts(body, info.dir)
			end
		end
	end

	local gear = {}
	for _, d in body:GetChildren() do
		local weld = d:IsA("BasePart") and not Rig.Sizes[d.Name] and d:FindFirstChildOfClass("Weld")
		if weld and weld.Part0 then
			table.insert(gear, { part = d, limb = weld.Part0, cf = weld.C0 * weld.C1:Inverse() })
		end
	end
	gears[body] = gear
	body.Parent = FX.Folder
	for _, d in body:GetChildren() do
		if d:IsA("BasePart") then
			d.AssemblyLinearVelocity = speed
		end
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

function Ragdoll.find(id: string): Model?
	for i = #bodies, 1, -1 do
		if bodies[i]:GetAttribute("Eid") == id and bodies[i]:GetAttribute("Fresh") then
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
	for _, g in gears[body] or {} do
		if g.part.Parent and g.limb.Parent then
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
	for _, body in FX.Folder:GetChildren() do
		if body.Name == "Corpse" then
			body:Destroy()
		end
	end
end

return Ragdoll
