-- TrailerTow (шаблон): кладётся Builder в модель прицепа.
-- Прицеп буксируется тягачом из ObjectValue "TowedBy" в модели прицепа
-- (ставит сервер при прицеплении). Без тягача прицеп стоит на месте.
local model = script.Parent
local root = model:FindFirstChild("TrailerRoot") or model.PrimaryPart
if not root then return end

local spinJoints = {}
for _, d in ipairs(model:GetDescendants()) do
	if d:IsA("Motor6D") and d.Name:sub(1, 4) == "Spin" then table.insert(spinJoints, d) end
end

local function yawOf(cf) return math.atan2(-cf.LookVector.X, -cf.LookVector.Z) end
local heading = yawOf(root.CFrame)
local spinAngle = 0

game:GetService("RunService").Heartbeat:Connect(function(dt)
	local tow = model:FindFirstChild("TowedBy")
	local veh = tow and tow.Value
	if not veh or not veh.Parent then
		root.AssemblyLinearVelocity = Vector3.new(0, root.AssemblyLinearVelocity.Y, 0)
		root.AssemblyAngularVelocity = Vector3.zero
		return
	end
	local chassis = veh:FindFirstChild("Chassis") or veh.PrimaryPart
	if not chassis then return end

	-- точка сцепки на тягаче (атрибут ставит Builder)
	local hitchLocal = chassis:GetAttribute("TT_HitchLocal") or Vector3.new(0, 1.2, 10)
	local hitchPos = (chassis.CFrame * CFrame.new(hitchLocal)).Position

	-- курс прицепа с инерцией (при заднем ходе — плавнее, без «складывания»)
	local vehYaw = yawOf(chassis.CFrame)
	local diff = vehYaw - heading
	while diff > math.pi do diff = diff - math.pi * 2 end
	while diff < -math.pi do diff = diff + math.pi * 2 end
	local fwdSpeed = chassis.AssemblyLinearVelocity:Dot(Vector3.new(chassis.CFrame.LookVector.X, 0, chassis.CFrame.LookVector.Z))
	local reversing = fwdSpeed < -1
	local rate = reversing and 0.8 or 2.4
	heading = heading + math.clamp(diff, -rate * dt, rate * dt)
	if math.abs(diff) > 1.15 and not reversing then heading = vehYaw end

	-- центр прицепа должен быть позади сцепки на полдлины (+ дышло)
	local look = Vector3.new(-math.sin(heading), 0, -math.cos(heading)) -- направление «носа» прицепа
	local halfLen = root:GetAttribute("TT_HalfLen") or 10
	local target = hitchPos - look * (halfLen + 2.4)
	target = Vector3.new(target.X, root.Position.Y, target.Z)

	-- колёса крутятся от пройденного пути
	spinAngle = spinAngle + (math.abs(fwdSpeed) * dt) / 1.8 * (fwdSpeed >= 0 and 1 or -1)
	for _, j in ipairs(spinJoints) do j.Transform = CFrame.Angles(spinAngle, 0, 0) end

	-- мягкая тяга к точке сцепки + доводка курса угловой скоростью
	local pull = (target - root.Position) * 5
	root.AssemblyLinearVelocity = Vector3.new(pull.X, root.AssemblyLinearVelocity.Y, pull.Z)
	root.AssemblyAngularVelocity = Vector3.new(0, diff * 1.5, 0)
end)
