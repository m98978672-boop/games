--[[
	Пульт FPV-дрона: полёт от первого лица. Клиент считает полёт сам, чтобы не было задержки,
	и двадцать раз в секунду сообщает серверу, где дрон. Взрывает только сервер.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Sounds = require(Shared.Sounds)
local Lang = require(Shared.Lang)
local Classes = require(Shared.Classes)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local Cam = require(script.Parent.Cam)

local Drone = {}
local D = Config.Drone
local C, F = UI.C, UI.F
local rng = Random.new()

local screen, noise, info, bars, badge
local part: BasePart? = nil
local pos, vel, yaw, pitch, bank = Vector3.zero, Vector3.zero, 0, 0, 0
local endsAt, sentAt, lostAt = 0, 0, 0
local hums: { [Instance]: Sound } = {}

local ray = RaycastParams.new()
ray.FilterType = Enum.RaycastFilterType.Exclude
ray.CollisionGroup = "Bullets"

function Drone.ready(): boolean
	local card = State.card()
	return State.alive and not State.pilot and card ~= nil and card:GetAttribute("Drone") == true and State.current() == "Live"
end

function Drone.launch()
	if Drone.ready() and not State.blocked() then
		Net.send("Drone", "Launch")
	end
end

-- Огонь во время полёта — подрыв
function Drone.fire()
	if State.pilot then
		Net.send("Drone", "Boom")
	end
end

local function stop()
	if State.pilot then
		State.pilot = false
		lostAt = os.clock()
		part = nil
		Audio.play(Sounds.UI.deny or Sounds.UI.click, 0.8, 0.7, true)
	end
end

local function axis(a: Enum.KeyCode, b: Enum.KeyCode): number
	return (if UserInputService:IsKeyDown(a) then 1 else 0) - (if UserInputService:IsKeyDown(b) then 1 else 0)
end

local function fly(dt: number)
	local d = if State.blocked() then Vector2.zero else UserInputService:GetMouseDelta() + Cam.extra
	Cam.extra = Vector2.zero
	local k = State.settings.sens * 0.0032
	yaw = (yaw - d.X * k) % (math.pi * 2)
	pitch = math.clamp(pitch - d.Y * k, -1.45, 1.2)
	local aim = CFrame.Angles(0, yaw, 0) * CFrame.Angles(pitch, 0, 0)
	local go = Vector3.zero
	if not State.blocked() then
		go = aim.LookVector * axis(Enum.KeyCode.W, Enum.KeyCode.S) + aim.RightVector * axis(Enum.KeyCode.D, Enum.KeyCode.A) + Vector3.new(0, axis(Enum.KeyCode.Space, Enum.KeyCode.LeftControl), 0)
		-- телефон и геймпад: левый стик ведёт персонажа, его и читаем
		local move = State.hum and State.hum.MoveDirection or Vector3.zero
		if go.Magnitude < 0.1 and move.Magnitude > 0.1 and State.root then
			local own = State.root.CFrame:VectorToObjectSpace(move)
			go = aim:VectorToWorldSpace(Vector3.new(own.X, 0, own.Z))
		end
	end
	if go.Magnitude > 1 then
		go = go.Unit
	end
	-- винты тянут, воздух тормозит: разгон плавный, остановка с заносом
	vel += (go * D.Speed - vel) * (1 - math.exp(-dt * (if go.Magnitude > 0.05 then 2.1 else 1.3)))
	vel += Vector3.new(0, math.sin(os.clock() * 2.1) * 0.6 - 0.6, 0) * dt * 4
	local seg = vel * dt
	ray.FilterDescendantsInstances = { workspace:FindFirstChild("Characters") :: Instance, workspace:FindFirstChild("Drones") :: Instance, workspace:FindFirstChild("Effects") :: Instance }
	local hit = if seg.Magnitude > 1e-3 then workspace:Raycast(pos, seg.Unit * (seg.Magnitude + 0.7), ray) else nil
	if hit then
		pos = hit.Position + hit.Normal * 0.3
		Net.send("DroneMove", pos + seg.Unit, aim.LookVector)
		Net.send("Drone", "Boom")
	else
		pos += seg
	end
	local side = vel:Dot(aim.RightVector)
	bank += (-side / D.Speed * 0.5 - d.X * k * 3 - bank) * math.min(1, dt * 6)
	local now = os.clock()
	if now - sentAt > 0.05 then
		sentAt = now
		Net.send("DroneMove", pos, aim.LookVector)
	end
	local camera = workspace.CurrentCamera
	local buzz = Vector3.new(math.noise(now * 31, 1), math.noise(now * 29, 5), math.noise(now * 27, 9)) * 0.006 * (0.5 + vel.Magnitude / D.Speed)
	camera.CFrame = CFrame.new(pos) * aim * CFrame.Angles(buzz.X, buzz.Y, bank + buzz.Z)
	camera.FieldOfView = 108
end

local function paint()
	local left = endsAt - State.now()
	local far = if State.root then (pos - State.root.Position).Magnitude else 0
	local signal = math.clamp(1.15 - far / D.Range - (if left < 4 then 0.4 else 0), 0.05, 1)
	local jam = part and part:GetAttribute("Jam") or 0
	signal = math.max(0.03, signal * (1 - jam * 0.95))
	info.Text = Lang.f("БАТАРЕЯ %d с   ВЫСОТА %d м   %d км/ч   СВЯЗЬ %d%%", math.max(0, math.ceil(left)), math.max(0, pos.Y * 0.28), vel.Magnitude * 0.28 * 3.6, signal * 100)
	info.TextColor3 = if left < 8 or signal < 0.4 then C.red else Color3.fromRGB(226, 240, 226)
	for i, bar in bars do -- полосы помех
		local on = rng:NextNumber() > signal * 0.93
		bar.Visible = on
		if on then
			bar.Position = UDim2.fromScale(0, rng:NextNumber())
			bar.Size = UDim2.new(1, 0, 0, rng:NextInteger(1, 4 + i * 3))
			bar.BackgroundTransparency = rng:NextNumber(0.55, 0.95)
		end
	end
	noise.BackgroundTransparency = 1 - (1 - signal) * 0.35 * rng:NextNumber(0.6, 1)
end

-- Очки глушителя: чужой дрон обведён, пока его видно. Метка второго уровня видна всей команде и сквозь стены
local marks: { [Instance]: any } = {}
local markRoot
local seen: { [Instance]: { at: number, on: boolean } } = {}
local function glasses()
	local folder = workspace:FindFirstChild("Drones")
	local camera = workspace.CurrentCamera
	local class = State.char and State.char:GetAttribute("Class")
	for body, m in marks do
		if not body.Parent or not State.alive then
			m.frame:Destroy()
			marks[body], seen[body] = nil, nil
		end
	end
	if not folder or not State.alive or State.menu then
		return
	end
	for _, body in folder:GetChildren() do
		if body:IsA("BasePart") and body ~= part and body:GetAttribute("Team") ~= State.team() then
			local far = (body.Position - camera.CFrame.Position).Magnitude
			local on = body:GetAttribute("Mark") == true
			if not on and class == "Jammer" and far < Classes.Jammer.See then
				local s = seen[body]
				if not s or os.clock() > s.at then
					ray.FilterDescendantsInstances = { workspace:FindFirstChild("Characters") :: Instance, folder, workspace:FindFirstChild("Effects") :: Instance }
					s = { at = os.clock() + 0.15, on = workspace:Raycast(camera.CFrame.Position, body.Position - camera.CFrame.Position, ray) == nil }
					seen[body] = s
				end
				on = s.on
			end
			local at, front = camera:WorldToViewportPoint(body.Position)
			local m = marks[body]
			if on and front and not m then
				local f = UI.new("Frame", { Size = UDim2.fromOffset(46, 46), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, Stroke = { Color3.fromRGB(120, 255, 150), 2 }, Parent = markRoot })
				m = { frame = f, text = UI.text(f, -40, 48, 126, 24, "", 18, { Raw = true, FontFace = F.mono, TextColor3 = Color3.fromRGB(120, 255, 150), TextXAlignment = Enum.TextXAlignment.Center }) }
				marks[body] = m
			end
			if m then
				m.frame.Visible = on and front
				local k = UI.scale(markRoot)
				m.frame.Position = UDim2.fromOffset(at.X / k, at.Y / k)
				m.text.Text = Lang.f("дрон %d м", far * 0.28)
			end
		end
	end
end

function Drone.step(dt: number)
	glasses()
	badge.Visible = Drone.ready() and not State.menu
	if State.pilot and (not part or not part.Parent or not State.alive) then
		stop()
	end
	if State.pilot then
		screen.Enabled = true
		noise.BackgroundColor3 = Color3.fromRGB(180, 190, 180)
		fly(dt)
		paint()
	else
		-- связь оборвалась: белый шум
		local t = os.clock() - lostAt
		screen.Enabled = t < 0.55
		if t < 0.55 then
			noise.BackgroundColor3 = Color3.fromRGB(1, 1, 1):Lerp(Color3.fromRGB(235, 235, 235), rng:NextNumber())
			noise.BackgroundTransparency = t / 0.55
			for _, bar in bars do
				bar.Visible = true
				bar.Position = UDim2.fromScale(0, rng:NextNumber())
			end
		end
	end
	-- гул винтов слышат все: по нему дрон и находят
	local folder = workspace:FindFirstChild("Drones")
	if folder then
		for _, body in folder:GetChildren() do
			local hum = hums[body]
			if not hum then
				hum = Audio.hum(body, Sounds.Drone)
				hums[body] = hum
			end
			hum.PlaybackSpeed = Sounds.Drone[2] * (if body == part then 0.9 + vel.Magnitude / D.Speed * 0.35 else 1.05 + math.noise(os.clock() * 2, body.Position.X) * 0.12)
			hum.Volume = Sounds.Drone[3] * (if body == part then 0.5 else 1)
		end
		for body in hums do
			if not body.Parent then
				hums[body] = nil
			end
		end
	end
end

function Drone.start()
	local root
	root, screen = UI.screen("Drone", 11, 760)
	screen.Enabled = false
	noise = UI.new("Frame", { Size = UDim2.new(2, 0, 2, 0), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, Parent = root })
	bars = {}
	for i = 1, 7 do
		bars[i] = UI.new("Frame", { Size = UDim2.new(1, 0, 0, 3), BackgroundColor3 = Color3.fromRGB(220, 228, 220), BackgroundTransparency = 0.7, Visible = false, Parent = root })
	end
	local mid = Enum.TextXAlignment.Center
	for _, l in { { -46, 0, 26, 2 }, { 46, 0, 26, 2 }, { 0, -34, 2, 16 }, { 0, 34, 2, 16 }, { 0, 0, 4, 4 } } do
		UI.new("Frame", { Size = UDim2.fromOffset(l[3], l[4]), Position = UDim2.new(0.5, l[1], 0.5, l[2]), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = Color3.fromRGB(226, 240, 226), Parent = root })
	end
	info = UI.text(root, 0, 0, 1100, 34, "", 24, { Position = UDim2.new(0.5, 0, 1, -110), AnchorPoint = Vector2.new(0.5, 1), TextXAlignment = mid, FontFace = F.mono })
	UI.text(root, 0, 0, 1100, 30, "ЛКМ — подрыв. Столкновение тоже взрывает. WASD, пробел и Ctrl — полёт", 20, { Position = UDim2.new(0.5, 0, 1, -76), AnchorPoint = Vector2.new(0.5, 1), TextXAlignment = mid })
	local hud = UI.screen("DroneBadge", 11, 700)
	markRoot = UI.screen("DroneMarks", 9)
	badge = UI.new("TextButton", { Size = UDim2.fromOffset(300, 46), Position = UDim2.new(1, -48, 0.5, 60), AnchorPoint = Vector2.new(1, 0.5), BackgroundColor3 = C.back, BackgroundTransparency = 0.2, Text = "N — поднять FPV-дрон", TextSize = 22, FontFace = F.bold, Visible = false, Parent = hud })
	badge.Activated:Connect(Drone.launch)
	Net.on("Drone", function(what: string, body: BasePart?, till: number?)
		if what == "Fly" and body then
			part, endsAt = body, till or State.now() + D.Battery
			pos, vel = body.Position, Vector3.new(0, 6, 0)
			yaw, pitch, bank = State.yaw, 0, 0
			State.pilot = true
			State.aim = false
		else
			stop()
		end
	end)
end

return Drone
