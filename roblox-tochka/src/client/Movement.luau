-- Ходьба, бег, присед и выносливость. Скорость считает общий Vitals.speed, античит сверяет её.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Classes = require(Shared.Classes)
local Vitals = require(Shared.Vitals)
local Weapons = require(Shared.Weapons)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)

local Movement = {}

local keys = Config.Keys
local toggled = false
local wasAir = false
Movement.touchSprint = false
local sentAt, sentKey = 0, ""

Movement.touchBreath = false
Movement.touchLean = 0 -- наклон с кнопок телефона

local rushAt = 0

function Movement.toggleCrouch()
	toggled = not toggled
	State.prone = false
end

local function busy(): boolean
	return State.pilot or State.menu or not State.alive or (State.char:GetAttribute("Drag") or "") ~= ""
end

-- Лечь и встать. Одежда шуршит, локти стучат о землю
local proneAt = 0
function Movement.toggleProne()
	if busy() or os.clock() - proneAt < 0.45 or Vitals.isDown(State.char) or (State.air and not State.prone) then
		return
	end
	proneAt = os.clock()
	State.prone = not State.prone
	toggled = false
	Audio.foley("cloth")
	task.delay(0.28, Audio.foley, if State.prone then "prone" else "cloth")
end

-- Античит вернул нас на последнюю проверенную точку. Переставить себя должен
-- сам клиент: пока мы держим тело, серверная запись позиции перебивается нашим
-- же следующим шагом, и возврат превращается в дерганье туда-сюда.
function Movement.snap(where: any)
	local root = State.root
	if not root or typeof(where) ~= "CFrame" then
		return
	end
	local pos = (where :: CFrame).Position
	root.CFrame = CFrame.new(pos.X, pos.Y, pos.Z) * (root.CFrame - root.CFrame.Position)
	root.AssemblyLinearVelocity = Vector3.zero
	root.AssemblyAngularVelocity = Vector3.zero
end

function Movement.rise()
	if State.prone then
		Movement.toggleProne()
	end
end

-- Сошкам нужна опора: земля у лежащего или край стены, мешка, подоконника перед стволом
local ledge = RaycastParams.new()
ledge.FilterType = Enum.RaycastFilterType.Exclude
local LEGS = 0.75 -- за столько секунд сошки встают на место
local restAt, stillAt = 0, 0
local spot: Vector3? = nil -- куда встанут ноги
-- Точка на полу, ящике или подоконнике прямо под шарниром сошек. Ближе к себе, если дальше опоры нет
local function footing(): Vector3?
	if not State.weapon or not Weapons.hasBipod(State.weapon.Id) or State.speed > 1.5 or State.air or math.abs(State.leanK) > 0.3 then
		return nil
	end
	ledge.FilterDescendantsInstances = { State.at("Characters"), workspace:FindFirstChild("Effects") :: Instance, workspace.CurrentCamera }
	local turn = CFrame.Angles(0, State.yaw, 0)
	local low = State.downK > 1.6
	for _, near in if low then { 1, 0.8 } else { 1, 0.85, 0.7, 0.55 } do
		local over = State.eye + turn * Vector3.new(State.hinge.X * near, 0, State.hinge.Z * near)
		if workspace:Raycast(State.eye, over - State.eye, ledge) then
			continue -- до этого места стена
		end
		local hit = workspace:Raycast(over, Vector3.new(0, if low then -2.6 else -1.95, 0), ledge)
		if hit and hit.Normal.Y > 0.85 and hit.Distance > 0.35 then
			return hit.Position
		end
	end
	return nil
end
local function canRest(): boolean
	spot = footing()
	return spot ~= nil
end

-- L: разложить там, где ствол ляжет ровно, сложить — где угодно
function Movement.toggleLegs()
	if not State.alive or State.blocked() or busy() or not State.weapon or not Weapons.hasBipod(State.weapon.Id) or (State.legsK > 0.02 and State.legsK < 0.98) then
		return
	elseif State.legs then
		State.legs = false
		Audio.foley("bipodUp")
	elseif canRest() then
		State.legs = true
		Audio.foley("bipod")
		task.delay(LEGS * 0.55, function() -- вторая нога и упор в поверхность
			if State.legs then
				Audio.foley("bipod")
			end
		end)
	else
		Movement.said("Сошки некуда поставить: лягте или подойдите к подоконнику, ящику, мешкам")
	end
end
Movement.said = function(_text: string) end -- подпись ставит HUD

-- Толчок от пули и взрыва: ноги не сразу гасят скорость, которую дало телу
local thrust, thrustAt = Vector3.zero, 0
local function push(root: BasePart, dt: number)
	local since = os.clock() - thrustAt
	if since > 0.35 or thrust.Magnitude < 0.2 then
		return
	end
	local v = root.AssemblyLinearVelocity
	local k = 1 - since / 0.35
	local flat = Vector3.new(thrust.X, 0, thrust.Z) * k
	root.AssemblyLinearVelocity = Vector3.new(v.X, v.Y, v.Z):Lerp(Vector3.new(flat.X + v.X * 0.4, v.Y, flat.Z + v.Z * 0.4), math.min(1, dt * 30 * k))
end

local function approach(from: number, to: number, k: number): number
	return from + (to - from) * math.min(1, k)
end

-- Клиент получает карту на доли секунды позже, чем себя. Пока коллизии
-- пола нет, боец с сетевым владельцем-клиентом проваливается вниз, и сервер
-- этому не мешает: для него это честное падение, а setback бьёт только по
-- нарушителям. Ушли ниже места высадки и под ногами пусто с секунду —
-- встаём на него сами, без ведома сервера.
local lostAt, lostProbe = 0, RaycastParams.new()
lostProbe.FilterType = Enum.RaycastFilterType.Exclude

local function rescue(dt: number, root: BasePart, char: Model?)
	if char == nil then
		lostAt = 0
		return
	end
	local home = (char :: Model):GetAttribute("Home")
	if typeof(home) ~= "Vector3" then
		return
	end
	lostProbe.FilterDescendantsInstances = { State.at("Characters") }
	local hit = workspace:Raycast(root.Position, Vector3.new(0, -60, 0), lostProbe)
	local gap = if hit then root.Position.Y - (hit :: RaycastResult).Position.Y else 999
	if root.Position.Y > (home :: Vector3).Y - 8 or gap < 40 then
		lostAt = 0
		return
	end
	lostAt += dt
	if lostAt > 1 then
		lostAt = 0
		root.CFrame = CFrame.new((home :: Vector3).X, (home :: Vector3).Y + 3.2, (home :: Vector3).Z)
		root.AssemblyLinearVelocity = Vector3.zero
		root.AssemblyAngularVelocity = Vector3.zero
	end
end

function Movement.step(dt: number)
	local hum, char, root = State.hum, State.char, State.root
	if not State.alive or not hum or not root then
		State.speed, State.sprintK = 0, 0
		return
	end
	local typing = UserInputService:GetFocusedTextBox() ~= nil
	local function down(key: Enum.KeyCode): boolean
		return not typing and UserInputService:IsKeyDown(key)
	end
	local vel = root.AssemblyLinearVelocity
	State.speed = Vector3.new(vel.X, 0, vel.Z).Magnitude
	State.air = hum.FloorMaterial == Enum.Material.Air
	if State.air and not State.menu then
		rescue(dt, root, char)
	end
	--[[
		Пока тело отдано физике (ragdoll после сбива с ног), управлением не
		занимаемся: толкать кости в нарисованную позу значит отменять
		падение. Окно короткое — Config.Care.Ragdoll секунд.
	]]
	local rag = char ~= nil and char:GetAttribute("RagUntil") or 0
	if type(rag) == "number" and (rag :: number) > workspace:GetServerTimeNow() then
		State.speed = 0
		return
	end

	local isDown = Vitals.isDown(char)
	local reloading = State.attr("ReloadAt") > 0
	local forward = hum.MoveDirection:Dot(root.CFrame.LookVector) > 0.35
	State.crouch = not State.prone and (toggled or State.pilot or down(keys.Crouch))
	if State.prone and (isDown or busy()) then
		State.prone = false
	end
	local wantSprint = (down(keys.Sprint) or Movement.touchSprint) and forward and State.speed > 3 and not State.mount
	if wantSprint and (toggled or State.prone) and not down(keys.Crouch) then
		toggled = false
		State.crouch = false
		Movement.rise()
	end
	State.slow = down(keys.Slow) and not State.aim
	State.breath = (down(keys.Slow) or Movement.touchBreath) and State.aimK > 0.7 and State.winded <= 0
	local lean = if State.blocked() or State.pilot or isDown or State.mount then 0 else (if down(keys.LeanR) then 1 else 0) - (if down(keys.LeanL) then 1 else 0) + Movement.touchLean
	if lean ~= State.lean and lean ~= 0 then
		Audio.foley("lean")
	end
	State.lean = math.clamp(lean, -1, 1)
	State.sprint = wantSprint
		and not State.spent
		and State.stamina > (if State.sprint then 0 else 0.15)
		and not State.aim
		and not State.crouch
		and not State.prone
		and not reloading
		and Vitals.canSprint(char)

	local tired, lungs = Vitals.breath(char)
	State.load = Weapons.load(State.slots, State.vest, State.bandages)
	local extra = math.max(0, State.load - Config.Move.LoadFree)
	tired *= (1 + extra * Config.Move.LoadTire) * Classes.tire(State.char and State.char:GetAttribute("Class"))
	State.tire = tired
	local rush = State.attr("Rush")
	if rush > rushAt then -- штурмовик после удачного выстрела переводит дух
		rushAt, State.winded = rush, 0
		State.stamina = math.min(1, State.stamina + 0.35)
	end
	State.winded = math.max(0, State.winded - dt * 0.4)
	if State.air and not wasAir and vel.Y > 8 then
		State.stamina = math.max(0, State.stamina - Config.Move.StaminaJump * tired * (1 + extra * 0.04))
	end
	wasAir = State.air
	local hauling = (char:GetAttribute("Drag") or "") ~= ""
	--[[
		Усталость копится весь раунд: от бега, а с тяжёлым грузом и от быстрой ходьбы. Она опускает потолок,
		до которого можно отдышаться: в броне, с автоматом и зарядом вечно не бегают.
	]]
	local move = Config.Move
	local toil = if State.sprint then 1 elseif State.speed > 8 then math.min(0.6, extra * 0.03) else 0
	if toil > 0 then
		State.fatigue = math.min(move.FatigueMax, State.fatigue + move.Fatigue * toil * tired * dt)
	elseif State.speed < 2 then
		State.fatigue = math.max(0, State.fatigue - move.FatigueRest * (if State.crouch or State.prone then 1.5 else 1) * dt)
	end
	lungs = math.min(lungs, 1 - State.fatigue)
	if State.breath then
		State.stamina = math.max(0, State.stamina - Config.Move.StaminaBreath * dt)
		if State.stamina <= 0 then
			State.winded = 1 -- воздух кончился: ствол ходит ещё пару секунд
		end
	elseif State.sprint then
		State.stamina = math.max(0, State.stamina - Config.Move.StaminaDrain * tired * dt)
	elseif hauling and State.speed > 1.5 then -- тащит человека: дыхание уходит, как на бегу
		State.stamina = math.max(0, State.stamina - Config.Move.StaminaDrain * 0.5 * tired * dt)
	else
		-- стоя и сидя дышится легче, чем на ходу
		local rest = if State.speed > 8 then math.max(-0.35, 0.3 - extra * 0.035) elseif State.speed > 1.5 then 0.85 elseif State.prone or State.crouch then 1.55 else 1.25
		State.stamina = math.clamp(State.stamina + Config.Move.StaminaRegen * rest / math.sqrt(tired) * dt, if rest < 0 then math.min(State.stamina, 0.12) else 0, math.max(lungs, State.stamina))
	end
	-- выдохся до конца: пока не отдышится, бежать не может
	if State.stamina <= 0.01 then
		State.spent = true
	elseif State.spent and State.stamina > math.min(0.34, lungs * 0.7) then
		State.spent = false
	end

	State.crouchK = approach(State.crouchK, if State.crouch then 1 else 0, dt * 10)
	State.downK = approach(State.downK, if Vitals.isOut(char) or Vitals.isCrawling(char) or State.prone then 2 elseif isDown then 1 else 0, dt * (if State.prone then 5 else 7))
	State.sprintK = approach(State.sprintK, if State.sprint then 1 else 0, dt * 9)

	-- наклон не проносит голову сквозь стену
	local room = 1
	if State.lean ~= 0 then
		ledge.FilterDescendantsInstances = { State.at("Characters"), workspace:FindFirstChild("Effects") :: Instance, workspace.CurrentCamera }
		local head = root.Position + Vector3.new(0, math.max(-1.6, State.eye.Y - root.Position.Y), 0)
		local wall = workspace:Raycast(head, root.CFrame.RightVector * State.lean * 1.5, ledge)
		room = if wall then math.clamp((wall.Distance - 0.55) / 0.95, 0, 1) else 1
	end
	State.leanK = approach(State.leanK, State.lean * room, dt * 9)
	local fits = State.weapon ~= nil and Weapons.hasBipod(State.weapon.Id)
	if os.clock() > restAt then
		restAt = os.clock() + 0.15
		State.restable = fits and canRest()
	end
	if State.legs and (not fits or State.sprint and not State.mount) then -- на бегу и в другом оружии их складывают сами
		State.legs = false
		if fits then
			Audio.foley("bipodUp")
		end
	end
	State.legsK = if fits then math.clamp(State.legsK + (if State.legs then dt else -dt) / LEGS, 0, 1) else 0
	--[[
		Ноги сошек стоят на одном месте в мире, что бы ни делало тело: ствол качается вокруг шарнира, а боец
		переползает вокруг приклада (см. Cam). Пошёл, встал, оттолкнуло взрывом — поднял оружие вместе
		с разложенными ногами; остановился у опоры — поставил снова.
	]]
	local m = State.mount
	local moves = hum.MoveDirection.Magnitude > 0.3
	if moves or State.speed > 1 or State.air then
		stillAt = os.clock()
	end
	if m and (moves or State.air or not fits or not State.legs or busy() or isDown or (State.downK > 1.2) ~= m.low or State.crouch ~= m.crouch or (root.Position - m.body).Magnitude > 1.3) then
		m = nil
		Audio.foley("bipodUp")
	elseif not m and State.legs and fits and State.legsK > 0.95 and State.restable and spot and os.clock() - stillAt > 0.3 and not busy() and not isDown and (State.downK < 0.05 or State.downK > 1.9) then
		m = {
			foot = spot,
			hinge = spot + Vector3.new(0, State.tall, 0),
			body = root.Position,
			yaw = State.yaw,
			pitch = State.pitch,
			low = State.downK > 1.2,
			crouch = State.crouch,
		}
		Audio.foley("bipod")
	end
	State.mount = m
	local rest = m ~= nil
	State.bipod = rest
	State.bipodK = approach(State.bipodK, if rest then 1 else 0, dt * 9)

	local vest = Weapons.vest(State.vest)
	local weight = (if State.weapon then State.weapon.Weight else 1) * (if vest then vest.Weight else 1)
	local speed = Vitals.speed(char, weight, { sprint = State.sprint, prone = State.prone or State.downK > 1.2, crouch = State.crouch, slow = State.slow, aim = State.aim })
	if not State.sprint then -- уставшие ноги не идут
		speed *= 0.78 + 0.22 * math.clamp(State.stamina / 0.3, 0, 1)
	end
	if State.menu or State.pilot or m or (char:GetAttribute("Busy") or "") ~= "" then
		speed = 0
	end
	hum.WalkSpeed = speed
	local hop = Config.Move.JumpHeight
	if isDown or State.crouch or State.downK > 0.6 or State.stamina < 0.06 or char:GetAttribute("Frozen") or State.menu or State.pilot then
		hop = 0
	elseif Vitals.isLimping(char) then
		hop *= if Vitals.isBroken(char) then 0 else 0.4
	end
	hum.JumpHeight = hop * Vitals.burden(char)
	push(root, dt)

	local now = os.clock()
	if now - sentAt > 0.05 then
		local flags = (if State.crouch then 1 else 0) + (if State.sprint then 2 else 0) + (if State.aim then 4 else 0) + (if State.slow then 8 else 0)
			+ (if State.prone then 16 else 0) + (if State.lean < 0 then 32 elseif State.lean > 0 then 64 else 0) + (if State.bipod then 128 else 0)
		local key = flags .. ":" .. math.round(State.pitch * 100)
		if key ~= sentKey or now - sentAt > 0.2 then
			sentAt, sentKey = now, key
			Net.send("State", State.pitch, flags)
		end
	end
end

function Movement.start()
	Net.on("Push", function(v: Vector3)
		local root = State.root
		if State.alive and root and typeof(v) == "Vector3" then
			thrust, thrustAt = v, os.clock()
			if v.Y > 1 then
				root.AssemblyLinearVelocity += Vector3.new(0, v.Y, 0)
			end
		end
	end)
	State.Spawned:Connect(function()
		toggled = false
		State.stamina, State.spent, State.fatigue = 1, false, 0
		thrust = Vector3.zero
		State.crouchK, State.downK, State.sprintK = 0, 0, 0
		State.prone, State.lean, State.leanK, State.bipod, State.bipodK, State.winded = false, 0, 0, false, 0, 0
		State.legs, State.legsK, State.restable, State.mount = false, 0, false, nil
		State.crouch, State.sprint, State.aim, State.aimK = false, false, false, 0
	end)
end

return Movement
