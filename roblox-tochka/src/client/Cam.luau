--[[
	Камера от первого лица. Третьего лица в игре нет нигде: ни в бою, ни после гибели —
	там показывается взгляд живого товарища.

	Центр экрана всегда совпадает с направлением выстрела, поэтому отдача, качка и дрожь
	двигают саму камеру, а не только картинку.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Spring = require(Shared.Spring)
local Pose = require(Shared.Pose)
local Vitals = require(Shared.Vitals)
local State = require(script.Parent.State)
local Ride = require(script.Parent.Ride)

local Cam = {}
Cam.menuCF = CFrame.new(0, 600, 0)
Cam.menuFov = 50
Cam.extra = Vector2.zero -- поворот с сенсора и геймпада, в пикселях мыши

local punch = Spring.new(Vector3.zero, 17, 0.6) -- отдача: вверх, вбок, крен
local jolt = Spring.new(Vector3.zero, 28, 0.32) -- встряска
local roll = Spring.new(0, 9, 0.75)
local dip = Spring.new(0, 13, 0.5) -- приземление
local rng = Random.new()

local lastY: number? = nil
local stepOff = 0
local drift = 1
local stoop = 0 -- присел к раненому, заряду или телу
local wasAir = false
local deadAt: number? = nil
local deadFrom = CFrame.identity
local deadFloor = 0
local spectator = { yaw = 0, pitch = 0, lean = 0 } :: any

--[[
	Толчок отдачи. side — со знаком: куда увело ствол. Часть подъёма остаётся на прицеле, own — какая доля.
	Замолчал — руки сами опускают ствол примерно на половину того, что он набрал; стянул прицел мышью — столько
	уже не вернётся, иначе он нырнул бы ниже цели.
]]
local climb, climbAt = 0, 0
function Cam.kick(up: number, side: number, own: number)
	local k = Config.Camera.Shake
	punch:push(Vector3.new(math.rad(up) * 30, -math.rad(side) * 24, -math.rad(side) * 9 + math.rad(up) * 3 * (rng:NextNumber() - 0.5)) * k)
	local rise = math.rad(up * 0.42 * own)
	State.pitch = math.clamp(State.pitch + rise, -1.42, 1.42)
	State.yaw -= math.rad(side * 0.3 * own)
	climb, climbAt = math.min(climb + rise * 0.55, 0.12), os.clock()
end

local function settle(dt: number, pulled: number)
	climb = math.max(0, climb - math.max(0, pulled))
	if climb > 0 and os.clock() - climbAt > 0.13 then
		local back = climb * (1 - math.exp(-dt * 5.5))
		climb -= back
		State.pitch -= back
	end
end

--[[
	Оружие стоит на сошках: шарнир m.hinge неподвижен в мире, а глаз ходит вокруг него по дуге вместе с прикладом.
	Поворот упирается в край хода ствола, в стену за спиной и в пол. Возвращает, где при этом глаз.
]]
local SWING, LOW, HIGH = 0.8, 0.34, 0.3
local walls = RaycastParams.new()
walls.FilterType = Enum.RaycastFilterType.Exclude
local function behind(m, yaw: number, pitch: number): Vector3
	return m.hinge - (CFrame.Angles(0, yaw, 0) * CFrame.Angles(pitch, 0, 0)):VectorToWorldSpace(State.hinge)
end
local function mounted(dt: number, before: number)
	local m = State.mount
	if not m then
		return
	end
	local function wrap(a: number): number
		return (a + math.pi) % (math.pi * 2) - math.pi
	end
	local fast = 3.6 * dt -- тяжёлое оружие и собственное тело рывком не повернуть
	local step = math.clamp(wrap(State.yaw - before), -fast, fast)
	local turned = math.clamp(wrap(before + step - m.yaw), -SWING, SWING)
	State.yaw = (m.yaw + turned) % (math.pi * 2)
	State.pitch = math.clamp(State.pitch, math.min(m.pitch, -LOW), math.max(m.pitch, HIGH))
	local eye = behind(m, State.yaw, State.pitch)
	if eye.Y < m.foot.Y + 0.45 then -- приклад уже у самой земли: выше не задрать
		State.pitch = math.min(State.pitch, m.okPitch or m.pitch)
		eye = behind(m, State.yaw, State.pitch)
	end
	walls.FilterDescendantsInstances = { State.at("Characters"), workspace:FindFirstChild("Effects") :: Instance, workspace.CurrentCamera }
	local from = m.hinge + Vector3.new(0, 0.25, 0)
	local way = eye - from
	if m.okYaw and workspace:Raycast(from, way + way.Unit * 0.5, walls) then -- телу некуда отползти
		State.yaw = m.okYaw
	else
		m.okYaw = State.yaw
	end
	m.okPitch = State.pitch
end

-- Удар толкает голову туда, куда летела пуля: спереди запрокидывает, сбоку разворачивает
function Cam.hit(dir: Vector3, power: number)
	local d = CFrame.Angles(0, State.yaw, 0):VectorToObjectSpace(dir)
	punch:push(Vector3.new(d.Z * 1.1, -d.X * 0.9, -d.X * 1.4) * power * Config.Camera.Shake)
end

function Cam.shake(power: number)
	jolt:push(rng:NextUnitVector() * power * 1.5 * Config.Camera.Shake)
end

function Cam.blast(pos: Vector3, radius: number)
	local camera = workspace.CurrentCamera
	local dist = (camera.CFrame.Position - pos).Magnitude
	Cam.shake(math.clamp(1.4 - dist / (radius * 3), 0, 1) * 4)
end

function Cam.landed(speed: number)
	dip:push(-math.clamp(speed * 0.09, 0, 4.5))
end

local function ease(x: number): number
	return x * x * (3 - 2 * x)
end

local function fieldOfView(): number
	local base = State.settings.fov
	local k = ease(State.aimK)
	if k > 0.001 then
		local zoom = if State.optic then State.optic.Zoom else 1.16
		local tight = math.deg(2 * math.atan(math.tan(math.rad(base) / 2) / zoom))
		base += (tight - base) * k
	end
	return base + State.sprintK * 4
end

--[[
	Поворот мыши за кадр. На низких кадрах мышь копится и отдаётся рывком, поэтому каждый рывок растягивается
	на соседние кадры. Путь не теряется: сколько провели мышью, на столько взгляд и повернётся.
	От 50 кадров в секунду и выше сглаживания нет вовсе, и задержки тоже.
]]
local SMOOTH = 0.045 -- на сколько секунд растягивается рывок при 25 кадрах и ниже
local frame, owed = 1 / 60, Vector2.zero
function Cam.mouse(dt: number): Vector2
	owed += UserInputService:GetMouseDelta() + Cam.extra
	Cam.extra = Vector2.zero
	frame += (math.min(dt, 0.1) - frame) * math.min(1, dt * 3) -- средний кадр: одна заминка ничего не меняет
	local slow = if State.settings.smooth then math.clamp((frame - 1 / 50) / (1 / 25 - 1 / 50), 0, 1) else 0
	local give = if slow < 0.01 or owed.Magnitude < 0.3 then owed else owed * (1 - math.exp(-dt / (SMOOTH * slow)))
	owed -= give
	return give
end

-- Открыли окно: недоданный поворот пропадает, иначе взгляд доедет после закрытия
function Cam.still()
	owed, Cam.extra = Vector2.zero, Vector2.zero
end

local held: any = nil -- опора, с которой ствол снимают: взгляд уходит с неё плавно
local function firstPerson(dt: number, camera: Camera)
	local root = State.root
	local settings = State.settings
	local turn, before = 0, State.yaw
	if not State.blocked() then
		local d = Cam.mouse(dt)
		local k = settings.sens * 0.0032 * (camera.FieldOfView / settings.fov)
		State.yaw = (State.yaw - d.X * k) % (math.pi * 2)
		if State.mount then
			k *= 0.7 -- тяжёлый ствол на опоре ворочают плечом
		end
		State.pitch = math.clamp(State.pitch - d.Y * k, -1.42, 1.42)
		turn = d.X * k
		settle(dt, d.Y * k)
	else
		Cam.still()
	end
	mounted(dt, before)
	local m = State.mount
	if m then -- тело переползает вслед за прикладом
		local eye = behind(m, State.yaw, 0) + CFrame.Angles(0, State.yaw, 0).LookVector * -0.22
		local gap = Vector3.new(eye.X - root.Position.X, 0, eye.Z - root.Position.Z)
		local far = math.min(gap.Magnitude, 10 * dt)
		if far > 0.001 then
			local dir = gap.Unit
			if not workspace:Raycast(root.Position - Vector3.new(0, 1, 0), dir * (far + 1), walls) then
				root.CFrame += dir * far
			end
		end
		m.body = root.Position
		held = m
	elseif State.bipodK < 0.01 then
		held = nil
	end
	root.CFrame = CFrame.new(root.Position) * CFrame.Angles(0, State.yaw, 0)

	-- ступеньки не дёргают взгляд
	local y = root.Position.Y
	if lastY and not State.air and math.abs(y - lastY) < 1.8 then
		stepOff += lastY - y
	end
	lastY = y
	stepOff = math.clamp(stepOff * math.exp(-dt * 13), -2, 2)
	if wasAir and not State.air then
		Cam.landed(math.abs(root.AssemblyLinearVelocity.Y) + 14)
	end
	wasAir = State.air

	local char = State.char
	local bob = if settings.bob then 1 else 0.25
	local ride = Ride.of(char)
	local run = math.clamp((if ride then ride.speed else State.speed) / 14, 0, 1.3) * (1 - State.aimK * 0.7) * bob
	local sin, cos = math.sin(State.phase), math.cos(State.phase)
	local legL, legR = State.attr("LegL"), State.attr("LegR")
	local limp = (legL * math.max(0, -cos) + legR * math.max(0, cos)) * math.min(run * 1.6, 1)
	local lean = (legL * math.max(0, -cos) - legR * math.max(0, cos)) * math.min(run * 1.6, 1)

	local t = os.clock()
	local fear = Vitals.sway(char) - 1
	local breath = math.sin(t * (1.3 + fear * 0.8)) * (0.0012 + fear * 0.0011)
	local tremble = fear * 0.0011
	local wild = Vector3.new(math.noise(t * 5.5, 1.3), math.noise(t * 5.1, 7.7), math.noise(t * 3, 4.4)) * tremble

	-- контузия: мир плавно уводит в сторону, горизонт кренится
	local daze = Vitals.daze(char)
	if daze > 0.01 then
		wild += Vector3.new(math.sin(t * 1.1) * 0.022 + math.sin(t * 2.3) * 0.01, math.sin(t * 0.83 + 1) * 0.034, math.sin(t * 0.7) * 0.11) * daze
	end
	if Vitals.isReeling(char) then
		wild += Vector3.new(math.noise(t * 12, 2) * 0.12, math.noise(t * 11, 5) * 0.16, math.noise(t * 9, 8) * 0.22)
	end

	roll.t = math.clamp(-turn * 1.6, -0.05, 0.05)
	roll:step(dt)
	dip:step(dt)
	local p, j = punch:step(dt), jolt:step(dt)

	-- Прицел живой: ствол тянет вниз своим весом, дыхание водит его восьмёркой. Опора и задержка дыхания успокаивают
	local def = State.weapon
	if State.aimK > 0.05 and def and not State.pilot then
		local rest = if State.bipod then 0.08 elseif State.downK > 1.5 then 0.4 elseif State.crouch then 0.68 else 1
		local weight = 0.6 + (1 - (def.Weight or 1)) * 3.4
		local gasp = (1 + (1 - State.stamina) * 1.5 + State.winded * 1.8) * (if State.breath then 0.16 else 1)
		drift += (rest * weight * gasp * (1 + math.min(State.speed, 10) * 0.12) - drift) * math.min(1, dt * 5)
		local a = 0.0034 * drift * State.aimK / (if State.optic and State.optic.Zoom > 2 then 1.5 else 1)
		wild += Vector3.new(math.sin(t * 1.9) * 0.7 + math.sin(t * 0.83 + 2) * 0.5, math.sin(t * 0.95) + math.noise(t * 0.7, 3.1) * 0.8, 0) * a
	end

	local busy = char and char:GetAttribute("Busy") or ""
	local low = if busy == "Revive" or busy == "Defuse" or busy == "Plant" then 1 elseif busy == "Treat" then 0.35 else 0
	if char and (char:GetAttribute("Drag") or "") ~= "" then
		local k = (State.now() - State.attr("DragAt")) / 0.85
		low = if k < 0.6 then 1 elseif char:GetAttribute("Shield") then 0.1 else 0.3
	end
	stoop += (low - stoop) * math.min(1, dt * 7)
	local eye = Pose.eye(math.max(State.crouchK, stoop * 0.9), State.downK)
	local side = State.leanK * (1 - math.clamp(State.downK - 1, 0, 1) * 0.6)
	local at = (if ride then ride.cf.Position - Vector3.new(0, ride.sit * 0.95, 0) else root.Position) + Vector3.new(0, eye.Y + stepOff + dip.p * 0.22 - limp * 0.2 - math.abs(cos) * 0.07 * run - math.abs(side) * 0.18, 0) + CFrame.Angles(0, State.yaw, 0).RightVector * (side * 0.9)
	local cf = CFrame.new(at)
		* CFrame.Angles(0, State.yaw, 0)
		* CFrame.new(sin * 0.05 * run, 0, -0.22)
		* CFrame.Angles(State.pitch, 0, 0)
		* CFrame.Angles(
			p.X + j.X * 0.05 + wild.X + breath - math.abs(cos) * 0.006 * run,
			p.Y + j.Y * 0.05 + wild.Y,
			p.Z + j.Z * 0.09 + roll.p + wild.Z + lean * 0.05 + sin * 0.008 * run + (if State.prone then 0 else math.min(State.downK, 1) * 0.16) - side * 0.17
		)
	if held then
		-- глаз там, где он за стоящим оружием; само оружие от головы не зависит
		local eye = held.hinge - cf:VectorToWorldSpace(State.hinge)
		if (eye - cf.Position).Magnitude < 3 then
			cf += (eye - cf.Position) * ease(math.clamp(State.bipodK, 0, 1))
		end
	end
	camera.CFrame = cf
	local fov = fieldOfView()
	camera.FieldOfView += (fov - camera.FieldOfView) * math.min(1, dt * 18)
	State.eye = cf.Position
	State.look = cf.LookVector
	Cam.turn = turn / math.max(dt, 1 / 240)
end

-- Регистратор падает вместе с бойцом и остаётся лежать на боку
local function falling(dt: number, camera: Camera)
	local t = os.clock() - (deadAt :: number)
	local k = math.clamp(t / 0.55, 0, 1)
	local drop = k * k
	local rise = if k >= 1 then math.max(0, 0.12 - (t - 0.55) * 0.4) * math.abs(math.sin((t - 0.55) * 18)) else 0
	local pos = deadFrom.Position
	local ground = math.min(pos.Y, deadFloor + 0.55)
	local at = Vector3.new(pos.X, pos.Y + (ground - pos.Y) * drop + rise, pos.Z)
	camera.CFrame = CFrame.new(at) * deadFrom.Rotation * CFrame.Angles(-0.25 * drop, 0.2 * drop, 1.25 * drop)
	camera.FieldOfView += (State.settings.fov - camera.FieldOfView) * math.min(1, dt * 8)
	if t > 2.6 then
		deadAt = nil
	end
end

local hidden: { any } = {}
local function hideHead(char: Model?)
	for _, part in hidden do
		part.LocalTransparencyModifier = 0
	end
	table.clear(hidden)
	if char then
		local head = char:FindFirstChild("Head")
		for _, part in char:GetChildren() do
			if part:IsA("BasePart") then
				local weld = part:FindFirstChildOfClass("Weld")
				if part == head or (weld and weld.Part0 == head) then
					part.LocalTransparencyModifier = 1
					table.insert(hidden, part)
				end
			end
		end
	end
end

local function candidates(): { Model }
	local folder = State.at("Characters")
	local mates, others = {}, {}
	if folder then
		for _, char in folder:GetChildren() do
			if (char:GetAttribute("HP") or 0) > 0 and char:FindFirstChild("HumanoidRootPart") then
				if char:GetAttribute("Team") == State.team() then
					table.insert(mates, char)
				else
					table.insert(others, char)
				end
			end
		end
	end
	return if #mates > 0 then mates else others
end

function Cam.nextTarget()
	local list = candidates()
	if #list == 0 then
		State.spectating = nil
		hideHead(nil)
		return
	end
	local i = table.find(list, State.spectating) or 0
	State.spectating = list[i % #list + 1]
	hideHead(State.spectating)
end

local function spectate(dt: number, camera: Camera)
	local char = State.spectating
	if not char or not char.Parent or (char:GetAttribute("HP") or 0) <= 0 then
		Cam.nextTarget()
		char = State.spectating
	end
	if not char then
		return
	end
	local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not root then
		return
	end
	local _, yaw = root.CFrame:ToOrientation()
	local k = math.min(1, dt * 12)
	local d = (yaw - spectator.yaw + math.pi) % (math.pi * 2) - math.pi
	spectator.yaw += d * k
	spectator.pitch += ((char:GetAttribute("Pitch") or 0) - spectator.pitch) * k
	local crouch = if char:GetAttribute("Crouch") then 1 else 0
	local down = if Vitals.isOut(char) or Vitals.isCrawling(char) or char:GetAttribute("Prone") then 2 elseif Vitals.isDown(char) then 1 else 0
	spectator.lean = (spectator.lean or 0) + ((char:GetAttribute("Lean") or 0) - (spectator.lean or 0)) * k
	local ride = Ride.of(char)
	local stand = if ride then ride.cf.Position - Vector3.new(0, ride.sit * 0.95, 0) else root.Position
	camera.CFrame = CFrame.new(stand + Vector3.new(0, Pose.eye(crouch, down).Y, 0) + root.CFrame.RightVector * spectator.lean * 0.9) * CFrame.Angles(0, spectator.yaw, 0) * CFrame.new(0, 0, -0.1) * CFrame.Angles(spectator.pitch, 0, spectator.lean * -0.17)
	camera.FieldOfView += (State.settings.fov - camera.FieldOfView) * math.min(1, dt * 8)
end

function Cam.step(dt: number)
	local camera = workspace.CurrentCamera
	if camera.CameraType ~= Enum.CameraType.Scriptable then
		camera.CameraType = Enum.CameraType.Scriptable
	end
	if State.menu then
		camera.CFrame = Cam.menuCF
		camera.FieldOfView = Cam.menuFov
	elseif State.alive and State.root then
		firstPerson(dt, camera)
	elseif deadAt then
		falling(dt, camera)
	else
		spectate(dt, camera)
	end
end

function Cam.start()
	State.Spawned:Connect(function()
		deadAt = nil
		State.spectating = nil
		Cam.still()
		hideHead(nil)
		lastY = nil
		stepOff = 0
		punch:snap(Vector3.zero)
		jolt:snap(Vector3.zero)
	end)
	State.Died:Connect(function()
		local camera = workspace.CurrentCamera
		deadAt = os.clock()
		deadFrom = camera.CFrame
		local params = RaycastParams.new()
		params.FilterDescendantsInstances = { State.at("Characters"), workspace:FindFirstChild("Effects") :: Instance }
		local hit = workspace:Raycast(camera.CFrame.Position, Vector3.new(0, -12, 0), params)
		deadFloor = if hit then hit.Position.Y else camera.CFrame.Position.Y - 4.6
		Cam.shake(1.2)
	end)
end

function Cam.isDying(): boolean
	return deadAt ~= nil
end

Cam.turn = 0

return Cam
