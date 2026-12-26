-- CitizenAnim (шаблон): кладётся Builder в модель гражданина R15.
-- Анимация ходьбы через Motor6D.Transform (без Animate-скрипта Roblox)
-- + простой wander-AI вокруг точки спауна.
-- Атрибуты HumanoidRootPart: TT_Static (true = стоит на выставке, не ходит),
-- TT_WalkSpeed (студ/с). Атрибут модели TT_SpawnPos задаёт Builder.
local model = script.Parent
local hum = model:FindFirstChildOfClass("Humanoid")
local root = model:FindFirstChild("HumanoidRootPart")
if not (hum and root) then return end

local J = {}
for _, name in ipairs({
	"LeftShoulder", "RightShoulder", "LeftElbow", "RightElbow",
	"LeftHip", "RightHip", "LeftKnee", "RightKnee", "Waist", "Neck",
}) do
	local j = model:FindFirstChild(name, true)
	if j and j:IsA("Motor6D") then J[name] = j end
end

local isStatic = root:GetAttribute("TT_Static") == true
local walkSpeed = root:GetAttribute("TT_WalkSpeed") or 7
hum.WalkSpeed = walkSpeed
local spawnPos = model:GetAttribute("TT_SpawnPos") or root.Position

local phase = math.random() * 6.28
local waitTime = math.random() * 3
local targetPos = nil

task.spawn(function()
	while model.Parent do
		if isStatic then
			task.wait(1)
		else
			task.wait(math.random(2, 5))
			if model.Parent and hum.Health > 0 then
				local ang = math.random() * math.pi * 2
				local dist = math.random(30, 320)
				local homePos = model:GetAttribute("TT_SpawnPos") or spawnPos
				local p = homePos + Vector3.new(math.cos(ang) * dist, 0, math.sin(ang) * dist)
				targetPos = p
				hum:MoveTo(Vector3.new(p.X, root.Position.Y, p.Z))
			end
		end
	end
end)

game:GetService("RunService").Heartbeat:Connect(function(dt)
	if not model.Parent then return end
	local vel = root.AssemblyLinearVelocity
	local flat = Vector3.new(vel.X, 0, vel.Z).Magnitude
	local moving = flat > 0.6 and hum.MoveDirection.Magnitude > 0.02
	if moving then
		phase = phase + dt * flat * 1.15
		local s = math.sin(phase)
		if J.LeftHip then J.LeftHip.Transform = CFrame.Angles(s * 0.55, 0, 0) end
		if J.RightHip then J.RightHip.Transform = CFrame.Angles(-s * 0.55, 0, 0) end
		if J.LeftKnee then J.LeftKnee.Transform = CFrame.Angles(math.max(0, -math.sin(phase - 0.7)) * 0.75, 0, 0) end
		if J.RightKnee then J.RightKnee.Transform = CFrame.Angles(math.max(0, math.sin(phase - 0.7)) * 0.75, 0, 0) end
		if J.LeftShoulder then J.LeftShoulder.Transform = CFrame.Angles(-s * 0.45, 0, 0) end
		if J.RightShoulder then J.RightShoulder.Transform = CFrame.Angles(s * 0.45, 0, 0) end
		if J.LeftElbow then J.LeftElbow.Transform = CFrame.Angles(-0.35, 0, 0) end
		if J.RightElbow then J.RightElbow.Transform = CFrame.Angles(-0.35, 0, 0) end
	else
		-- покой: лёгкое дыхание и взгляд по сторонам
		local t = os.clock()
		if J.Waist then J.Waist.Transform = CFrame.Angles(math.sin(t * 1.3) * 0.03, 0, 0) end
		if J.Neck then J.Neck.Transform = CFrame.Angles(0, math.sin(t * 0.4) * 0.18, 0) end
		if J.LeftHip then J.LeftHip.Transform = CFrame.identity end
		if J.RightHip then J.RightHip.Transform = CFrame.identity end
		if J.LeftKnee then J.LeftKnee.Transform = CFrame.identity end
		if J.RightKnee then J.RightKnee.Transform = CFrame.identity end
		if J.LeftShoulder then J.LeftShoulder.Transform = CFrame.Angles(0, 0, 0.06) end
		if J.RightShoulder then J.RightShoulder.Transform = CFrame.Angles(0, 0, -0.06) end
		if J.LeftElbow then J.LeftElbow.Transform = CFrame.Angles(-0.12, 0, 0) end
		if J.RightElbow then J.RightElbow.Transform = CFrame.Angles(-0.12, 0, 0) end
	end
end)
