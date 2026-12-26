-- VehicleDrive (шаблон): кладётся Builder внутрь каждой игровой машины.
-- Аркадная физика: LinearVelocity + AlignOrientation из VehicleSeat.
-- Атрибуты машины (ставит Builder на Chassis): TT_TopSpeed (студ/с),
-- TT_Accel (студ/с^2), TT_Cons (л/100 км), TT_Tank (л), TT_Fuel (л),
-- TT_WheelR (радиус колеса, студии), TT_EngineSoundId (необязательно),
-- TT_Driving (false = заглушить, напр. на выставке).
local model = script.Parent
local seat = model:FindFirstChild("DriveSeat", true)
local chassis = model:FindFirstChild("Chassis") or model.PrimaryPart
if not (seat and chassis) then return end

local topSpeed = chassis:GetAttribute("TT_TopSpeed") or 90
local accel = chassis:GetAttribute("TT_Accel") or 26
local cons = chassis:GetAttribute("TT_Cons") or 20
local tank = chassis:GetAttribute("TT_Tank") or 100
local wheelR = chassis:GetAttribute("TT_WheelR") or 1.5
if chassis:GetAttribute("TT_Fuel") == nil then chassis:SetAttribute("TT_Fuel", tank * 0.6) end

local att = Instance.new("Attachment"); att.Name = "DriveAtt"; att.Parent = chassis
local lv = Instance.new("LinearVelocity")
lv.Attachment0 = att; lv.RelativeTo = Enum.UnitSpace.World
lv.MaxForce = 1e6; lv.Parent = chassis; lv.Enabled = false
local ao = Instance.new("AlignOrientation")
ao.Attachment0 = att; ao.RigidityEnabled = true
ao.Parent = chassis; ao.Enabled = false

local function yawOf(cf) return math.atan2(-cf.LookVector.X, -cf.LookVector.Z) end

local spinJoints, steerJoints = {}, {}
for _, d in ipairs(model:GetDescendants()) do
	if d:IsA("Motor6D") then
		if d.Name:sub(1, 4) == "Spin" then table.insert(spinJoints, d)
		elseif d.Name:sub(1, 5) == "Steer" then table.insert(steerJoints, d) end
	end
end

local speed = 0
local yaw = yawOf(chassis.CFrame) -- накопленный курс (AlignOrientation держит корпус ровно)
local spinAngle = 0
local lastPos = chassis.Position
local fuelAccum = 0
local steerVis = 0

local snd = Instance.new("Sound")
snd.Name = "EngineSound"; snd.Looped = true; snd.Volume = 0.35
snd.SoundId = chassis:GetAttribute("TT_EngineSoundId") or ""
snd.Parent = chassis
if snd.SoundId ~= "" then snd:Play() end

game:GetService("RunService").Heartbeat:Connect(function(dt)
	if chassis:GetAttribute("TT_Driving") == false then
		lv.Enabled = false; ao.Enabled = false; speed = 0
		return
	end
	local occ = seat.Occupant
	local throttle, steer = 0, 0
	if occ then
		throttle = seat.ThrottleFloat
		steer = seat.SteerFloat
	end
	local fuel = chassis:GetAttribute("TT_Fuel") or 0
	if fuel <= 0.05 then throttle = 0 end

	-- скорость: разгон/торможение к целевой (S = задний ход до 35% макс.)
	local target = throttle * topSpeed
	if throttle < 0 then target = math.max(target, -topSpeed * 0.35) end
	local rate = accel * ((math.abs(target) > math.abs(speed)) and 1 or 2.6)
	if throttle == 0 then rate = accel * 0.55 end
	if speed < target then speed = math.min(speed + rate * dt, target)
	else speed = math.max(speed - rate * dt, target) end

	-- курс: SteerFloat > 0 = руль вправо (клавиша D). Положительный yaw в Roblox
	-- поворачивает влево, поэтому знак минус; при заднем ходе знак меняется.
	local speedFactor = math.clamp(math.abs(speed) / 45, 0, 1)
	local dirSign = (speed < -0.5) and -1 or 1
	if math.abs(speed) > 0.6 then
		yaw = yaw - steer * 1.35 * speedFactor * dirSign * dt
	end
	steerVis = steerVis + (steer - steerVis) * math.clamp(dt * 8, 0, 1)

	lv.Enabled = true; ao.Enabled = true
	local cf = chassis.CFrame
	local flatLook = Vector3.new(cf.LookVector.X, 0, cf.LookVector.Z)
	if flatLook.Magnitude > 0.01 then flatLook = flatLook.Unit end
	local cur = chassis.AssemblyLinearVelocity
	lv.VectorVelocity = flatLook * speed + Vector3.new(0, cur.Y, 0)
	ao.CFrame = CFrame.new(chassis.Position) * CFrame.Angles(0, yaw, 0)

	-- колёса: вращение всех + поворот передних шарниров
	local dist = (chassis.Position - lastPos).Magnitude
	lastPos = chassis.Position
	-- нос машины смотрит в -Z: качение вперёд = вращение вокруг X с минусом
	spinAngle = spinAngle - (speed * dt) / math.max(0.001, wheelR)
	for _, j in ipairs(spinJoints) do j.Transform = CFrame.Angles(spinAngle, 0, 0) end
	for _, j in ipairs(steerJoints) do j.Transform = CFrame.Angles(0, steerVis * 0.45, 0) end

	-- топливо: пройденные студии -> километры (/17, как в браузерной версии)
	if fuel > 0 and dist > 0 then
		fuelAccum = fuelAccum + dist
		if fuelAccum >= 17 then
			local used = (cons / 100) * (fuelAccum / 17) * (throttle ~= 0 and 1.25 or 0.85)
			chassis:SetAttribute("TT_Fuel", math.max(0, fuel - used))
			fuelAccum = 0
		end
	end

	if snd.SoundId ~= "" then
		snd.PlaybackSpeed = 0.55 + math.clamp(math.abs(speed) / math.max(1, topSpeed), 0, 1) * 1.35 + math.abs(throttle) * 0.12
		if occ and not snd.IsPlaying then snd:Play() end
	end
end)
