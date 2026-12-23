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

local Ragdoll = {}

local rng = Random.new()
local bodies = {}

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

function Ragdoll.make(char: Model, info)
	local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not root then
		return
	end
	local speed = root.AssemblyLinearVelocity
	char.Archivable = true
	local body = char:Clone()
	if not body then
		return
	end
	body.Name = "Corpse"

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
				ball.UpperAngle = LIMIT[m.Name] or 45
				ball.TwistLimitsEnabled = true
				ball.TwistLowerAngle, ball.TwistUpperAngle = -25, 25
				ball.MaxFrictionTorque = 6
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
	if gun and handle then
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
		FX.drops(info.pos, info.dir, math.floor(8 + info.power * 5), 18)
	end

	local torso = body:FindFirstChild("UpperTorso") :: BasePart?
	task.delay(0.42, function()
		if torso and torso.Parent then
			Audio.at(Sounds.BodyFall, torso.Position, { max = 80 })
		end
	end)
	task.delay(1.6, function()
		if torso and torso.Parent and Config.Gore.Fluids and State.settings.fluids then
			FX.puddle(torso.Position, rng:NextNumber(2.6, 4.2), Config.Gore.Color:Lerp(Color3.new(0.05, 0, 0), 0.25), Config.Gore.CorpseTime)
		end
	end)

	table.insert(bodies, body)
	if #bodies > 12 then
		local old = table.remove(bodies, 1)
		if old then
			old:Destroy()
		end
	end
	task.delay(6, function() -- замерло — закрепляем, чтобы не грузить физику
		for _, d in body:GetDescendants() do
			if d:IsA("BasePart") then
				d.Anchored = true
			end
		end
	end)
	task.delay(Config.Gore.CorpseTime, function()
		body:Destroy()
	end)
	return body
end

function Ragdoll.clear()
	for _, body in bodies do
		body:Destroy()
	end
	table.clear(bodies)
end

return Ragdoll
