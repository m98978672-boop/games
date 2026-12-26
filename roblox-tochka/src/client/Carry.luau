--[[
	Раненые и тела глазами игрока: кого можно взять, чем закрыться, как едет груз.
	Живого раненого переносит сервер (Weld), а погибший — это клиентская кукла,
	поэтому её на каждом экране ведёт свой клиент по атрибуту Drag того, кто тащит.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared", 15)
local Config = require(Shared:WaitForChild("Config", 10))
local Net = require(Shared:WaitForChild("Net", 10))
local Classes = require(Shared:WaitForChild("Classes", 10))
local Pose = require(Shared:WaitForChild("Pose", 10))
local Phrases = require(Shared:WaitForChild("Phrases", 10))
local Lang = require(Shared:WaitForChild("Lang", 10))
local State = require(script.Parent:WaitForChild("State", 10))
local Audio = require(script.Parent:WaitForChild("Audio", 10))
local Cam = require(script.Parent:WaitForChild("Cam", 10))
local Ragdoll = require(script.Parent:WaitForChild("Ragdoll", 10))
local FX = require(script.Parent:WaitForChild("FX", 10))
local Wounds = require(script.Parent:WaitForChild("Wounds", 10))
local Sounds = require(Shared:WaitForChild("Sounds", 10))

local Carry = {}

local HOLD = CFrame.new(0.15, 0, -2.9) * CFrame.Angles(0, math.rad(12), 0)
local FRONT = CFrame.new(0, -0.1, -1.45)

--[[
	Пол под куклой: тело, которое тащат, не имеет права уйти сквозь карту. Куклы
	и эффекты из луча исключены, остаётся земля и сама карта.
]]
local ground = RaycastParams.new()
ground.FilterType = Enum.RaycastFilterType.Exclude
local skipGround = { State.at("Characters"), FX.Folder }

local function floorY(at: Vector3): number
	ground.FilterDescendantsInstances = skipGround
	local hit = workspace:Raycast(at + Vector3.new(0, 4, 0), Vector3.new(0, -14, 0), ground)
	return if hit then hit.Position.Y + 1.1 else -math.huge
end

--[[
 Помощь зовут туда, где до человека можно дотянуться: тело под картой, в другой
 комнате или за стеной подсказку не вызывает. Иначе кнопки висят, хотя раненого
 уже несут, бросили или уронили понизу.
]]
local function reachable(at: Vector3): boolean
	local base = floorY(at)
	if base == -math.huge or at.Y < base - 3 then
		return false
	end
	local to = at - State.eye
	if to.Magnitude < 1.5 then
		return true
	end
	local wall = workspace:Raycast(State.eye, to, ground)
	return wall == nil or (wall.Position - at).Magnitude < 2.2
end

local found: any, foundAt = nil, 0

function Carry.busy(): boolean
	return State.char ~= nil and (State.char:GetAttribute("Drag") or "") ~= ""
end

-- Ближайший раненый или погибший, на которого смотрит игрок: { id, hurt, mate }
function Carry.target(): any
	if os.clock() < foundAt then
		return found
	end
	foundAt = os.clock() + 0.12
	found = nil
	if not State.alive or not State.root or Carry.busy() then
		return nil
	end
	local best = 0.55
	-- Лёжачего берут за ближайшую часть тела: у тела, растянутого в дверном
	-- проёме, корень может быть и в девяти студах, а рука — под ногами.
	local parts = { "HumanoidRootPart", "UpperTorso", "LowerTorso", "Head", "LeftHand", "RightHand", "LeftFoot", "RightFoot" }
	local function near(model: Instance): (Vector3?, number)
		local best, gap = nil, 1e9
		for _, name in parts do
			local p = model:FindFirstChild(name) :: BasePart?
			if p then
				local d = (p.Position - State.root.Position).Magnitude
				if d < gap then
					best, gap = p.Position, d
				end
			end
		end
		return best, gap
	end

	local function try(pos: Vector3, make: () -> any)
		local to = pos - State.eye
		local dist = (pos - State.root.Position).Magnitude
		if dist < Config.Care.Reach and to.Magnitude > 0.1 and reachable(pos) then
			local score = to.Unit:Dot(State.look)
			if score > best then
				best, found = score, make()
			end
		end
	end
	for _, char in State.at("Characters"):GetChildren() do
		local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
		if root and char ~= State.char and (char:GetAttribute("Out") or 0) > 0 and (char:GetAttribute("HP") or 0) > 0 and (char:GetAttribute("Carrier") or "") == "" then
			local at = near(char) or (root.Position - Vector3.new(0, 2, 0))
			try(at, function()
				return { id = char:GetAttribute("Eid"), hurt = true, mate = char:GetAttribute("Team") == State.team(), char = char }
			end)
		end
	end
	for _, body in Ragdoll.bodies do
		local torso = body:FindFirstChild("UpperTorso") :: BasePart?
		-- в ров свезено — значит, своё уже сделало: поднимать захороненного
		-- нельзя, тело вылезает из ямы и остаётся висеть над ней
		if torso and body:GetAttribute("Fresh") and not body:GetAttribute("Graved") then
			try(near(body) or torso.Position, function()
				return { id = body:GetAttribute("Eid"), hurt = false, mate = false }
			end)
		end
	end
	return found
end

-- Медику: подстреленный товарищ на ногах, которого можно заштопать
local patient, patientAt = nil :: Model?, 0
function Carry.patient(): Model?
	if os.clock() < patientAt then
		return patient
	end
	patientAt, patient = os.clock() + 0.2, nil
	if State.char and State.root and State.bandages > 0 and State.char:GetAttribute("Class") == "Medic" then
		for _, char in State.at("Characters"):GetChildren() do
			local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
			local hp = char:GetAttribute("HP") or 0
			if root and char ~= State.char and char:GetAttribute("Team") == State.team() and hp > 0 and hp < Classes.Medic.Cap - 12 and (char:GetAttribute("Out") or 0) == 0 and (root.Position - State.root.Position).Magnitude < Classes.Medic.Reach then
				patient = char
			end
		end
	end
	return patient
end

-- F. true — клавиша потрачена, осматривать оружие не надо
function Carry.press(): boolean
	if not State.alive then
		return false
	elseif Carry.busy() then
		Net.send("Drag", "")
		return true
	end
	local target = Carry.target()
	if target and State.current() == "Live" then
		Net.send("Drag", target.id)
		return true
	end
	return false
end

local shield = false
function Carry.shield(on: boolean)
	if on ~= shield then
		shield = on
		Net.send("Shield", on)
		Audio.foley("cloth")
	end
end

-- Цифры 1 и 2 у раненого, которого держат
function Carry.digit(n: number): boolean
	if State.char and State.attr("Out") > 0 then
		if Phrases.Plea[n] and (State.char:GetAttribute("Carrier") or "") ~= "" then
			Net.send("Plea", n)
		end
		return true
	end
	return false
end

-- Куклы погибших едут за теми, кто их тащит
local held: { [Model]: any } = {}
function Carry.step(dt: number)
	if not Carry.busy() then
		shield = false
	end
	for _, char in State.at("Characters"):GetChildren() do
		local id = char:GetAttribute("Drag") or ""
		local root = if id ~= "" then char:FindFirstChild("HumanoidRootPart") :: BasePart? else nil
		if root then
			local body = Ragdoll.find(id)
			if body then
				local h = held[body]
				if not h then
					h = { front = 0, k = 0 }
					held[body] = h
					Ragdoll.pin(body)
				end
				h.seen = os.clock()
				h.root = root
				local last = Ragdoll.lastHit
				if char == State.char and last and last.model == body and last.v > 0.04 then
					-- По телу, которое тащишь, бьют пули: рывок через руки
					-- настоящий, хоть и короткий — импульс снаряда в кг·м/с.
					Ragdoll.lastHit = nil
					Cam.hit(last.dir, math.clamp(last.v * 1.8, 0.15, 1.2))
				end
				h.k = math.min(1, h.k + dt * 3)
				h.front += ((if char:GetAttribute("Shield") then 1 else 0) - h.front) * math.min(1, dt * 9)
				local pose = Pose.solve({ down = 2 * (1 - h.front), back = 1, t = os.clock() * 0.2, ready = 0, legL = 0.6 })
				local hold = root.CFrame * HOLD:Lerp(FRONT, h.front)
				-- ниже пола куклу не опускаем: иначе через кадр она под картой
				local low = floorY(hold.Position)
				local where = hold.Position
				if where.Y < low then
					where = Vector3.new(where.X, low, where.Z)
				end
				Ragdoll.place(body, CFrame.new(where) * (hold - hold.Position), pose, 0.25 + 0.75 * h.k)
				-- окровавленное тело волочится: полоса за тазом и две за ногами
				h.soaked = h.soaked or Wounds.soaked(body)
				if h.soaked > 0 then
					h.keys = h.keys or { LowerTorso = {}, LeftLowerLeg = {}, RightLowerLeg = {} }
					for name, key in h.keys do
						local part = body:FindFirstChild(name) :: BasePart?
						if part then
							FX.smear(key, part.Position, (if name == "LowerTorso" then 1.25 else 0.38) * (0.5 + 0.5 * h.soaked), 0.35 + 0.65 * h.soaked)
						end
					end
				end
			end
		end
	end
	for body, h in held do
		if not body.Parent then
			held[body] = nil
		elseif h.seen < os.clock() - 0.05 then
			-- бросок: тело летит вперёд по дуге, заваливается, глухо падает и чуть подскакивает
			if not h.from then
				h.from = h.root.CFrame * HOLD:Lerp(FRONT, h.front)
				h.t = 0
				h.tip = if h.front > 0.4 then (if math.random() < 0.5 then -0.7 else 0.7) else 0.24
				local look = h.root.CFrame.LookVector
				local params = RaycastParams.new()
				params.FilterDescendantsInstances = { State.at("Characters"), FX.Folder }
				local wall = workspace:Raycast(h.root.Position, look * 5, params)
				local far = h.root.Position + look * (if wall then math.max(0.4, wall.Distance - 1.6) else 3.6)
				local ground = workspace:Raycast(far, Vector3.new(0, -9, 0), params)
				h.to = CFrame.new(Vector3.new(far.X, if ground then ground.Position.Y + 3 else far.Y, far.Z)) * h.root.CFrame.Rotation * CFrame.Angles(0, 0.25, 0)
			end
			h.t += dt
			local k = math.clamp(h.t / 0.46, 0, 1)
			local rise = math.sin(k * math.pi) * 0.55 * h.front + math.sin(k * math.pi) * 0.25
			local pos = h.from.Position:Lerp(h.to.Position, k) + Vector3.new(0, rise - (1 - k) * k * 0.4, 0) :: any
			if k >= 1 then
				local after = h.t - 0.46
				pos += Vector3.new(0, math.max(0, math.sin(after * 15)) * 0.16 * math.exp(-after * 9), 0)
				if not h.landed then
					h.landed = true
					Audio.at(Sounds.BodyFall, pos - Vector3.new(0, 2.6, 0), { max = 80, volume = 1.2 })
					FX.dust(pos - Vector3.new(0, 2.8, 0))
				end
			end
			--[[
				Тело в руках не выпрямляется: отпущенное, оно заваливается на бок и
				оседает, а не стоит секунду столбом. Поза отпускается только вниз.
			]]
			local settle = math.min(1, h.t / 0.26) ^ 0.6
			local down = math.max(2 * (1 - h.front), 2 * settle + (2 * (1 - h.front)) * (1 - settle))
			local tip = (h.tip or 0) * math.min(1, h.t / 0.34) ^ 1.4
			local pose = Pose.solve({ down = down, back = 1, ready = 0, legL = 0.6 + tip * 0.6 })
			local low = floorY(pos)
			if pos.Y < low then
				pos = Vector3.new(pos.X, low, pos.Z)
			end
			Ragdoll.place(body, CFrame.new(pos) * (h.from.Rotation:Lerp(h.to.Rotation, k) * CFrame.Angles(tip * 0.5, 0, tip)), pose, 0.6)
			if h.t > 1.1 then
				held[body] = nil
				Ragdoll.wake(body) -- последние сантиметры до земли делает физика, а не кукла
			end
		end
	end
end

function Carry.start()
	-- Руки не выдержали: выдох и просевшие плечи
	Net.on("Load", function(char: Model?)
		if char then
			Audio.voice(char, "grunt", 1.3) -- натужный выдох под тяжестью
			Audio.foley("cloth", if char == State.char then nil else char:GetPivot().Position)
			if char == State.char then
				Cam.landed(34)
			end
		end
	end)
	Net.on("Speech", function(char: Model?, name: string, _team: string, index: number)
		local line = Phrases.Plea[index]
		if char and line then
			Audio.voice(char, "moan", 0.8) -- мольба звучит стоном, слова видны строкой
			local head = char:FindFirstChild("Head") :: BasePart?
			if head and (head.Position - workspace.CurrentCamera.CFrame.Position).Magnitude < 45 then
				Ragdoll.said(Lang.t(name) .. ": " .. Lang.t(line))
			end
		end
	end)
	-- Раненый возится с собственной раной: что говорит, видно строкой
	Net.on("Aid", function(char: Model?, name: string, stage: string, index: number)
		local line = Phrases.Aid[stage] and Phrases.Aid[stage][index]
		if not char or not char.Parent or not line then
			return
		end
		local head = char:FindFirstChild("Head") :: BasePart?
		-- возится с раной: кряхтит, от боли срывается на крик, в страхе задыхается. Слов голосом нет
		if stage == "Try" then
			Audio.voice(char, "strain", 0.9)
			task.delay(1.9, function()
				if char.Parent and char:GetAttribute("Busy") == "Aid" then
					Audio.voice(char, if math.random() < 0.5 then "moan" else "panic", 0.9)
				end
			end)
		elseif stage == "Fail" then
			Audio.voice(char, ({ "pain", "strain" })[math.random(1, 2)], 1.25)
			task.delay(1.5, function()
				if char.Parent and (char:GetAttribute("HP") or 0) > 0 then
					Audio.voice(char, "panic", 0.9)
				end
			end)
			if char == State.char then
				Cam.shake(0.7)
			end
		else
			Audio.voice(char, "wheeze", 0.9)
		end
		if head and (char == State.char or (head.Position - workspace.CurrentCamera.CFrame.Position).Magnitude < 40) then
			Ragdoll.said(Lang.t(name) .. ": " .. Lang.t(line))
		end
	end)
	State.Spawned:Connect(function()
		shield = false
	end)
end

return Carry
