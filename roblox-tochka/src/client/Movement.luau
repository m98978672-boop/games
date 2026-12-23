-- Ходьба, бег, присед и выносливость. Скорость считает общий Vitals.speed, античит сверяет её.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Vitals = require(Shared.Vitals)
local Weapons = require(Shared.Weapons)
local State = require(script.Parent.State)

local Movement = {}

local keys = Config.Keys
local toggled = false
Movement.touchSprint = false
local sentAt, sentKey = 0, ""

function Movement.toggleCrouch()
	toggled = not toggled
end

local function approach(from: number, to: number, k: number): number
	return from + (to - from) * math.min(1, k)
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

	local isDown = Vitals.isDown(char)
	local reloading = State.attr("ReloadAt") > 0
	local forward = hum.MoveDirection:Dot(root.CFrame.LookVector) > 0.35
	State.crouch = toggled or State.pilot or down(keys.CrouchAlt)
	local wantSprint = (down(keys.Sprint) or Movement.touchSprint) and forward and State.speed > 3
	if wantSprint and toggled then
		toggled = false
		State.crouch = false
	end
	State.slow = down(keys.Slow)
	State.sprint = wantSprint
		and State.stamina > (if State.sprint then 0 else 0.15)
		and not State.aim
		and not State.crouch
		and not reloading
		and Vitals.canSprint(char)

	local tired, lungs = Vitals.breath(char)
	if State.sprint then
		State.stamina = math.max(0, State.stamina - Config.Move.StaminaDrain * tired * dt)
	else
		State.stamina = math.min(math.max(lungs, State.stamina), State.stamina + Config.Move.StaminaRegen / tired * dt)
	end

	State.crouchK = approach(State.crouchK, if State.crouch then 1 else 0, dt * 10)
	State.downK = approach(State.downK, if Vitals.isOut(char) or Vitals.isCrawling(char) then 2 elseif isDown then 1 else 0, dt * 7)
	State.sprintK = approach(State.sprintK, if State.sprint then 1 else 0, dt * 9)

	local vest = Weapons.vest(State.vest)
	local weight = (if State.weapon then State.weapon.Weight else 1) * (if vest then vest.Weight else 1)
	local speed = Vitals.speed(char, weight, { sprint = State.sprint, crouch = State.crouch, slow = State.slow, aim = State.aim })
	if State.menu or State.pilot or (char:GetAttribute("Busy") or "") ~= "" then
		speed = 0
	end
	hum.WalkSpeed = speed
	local hop = Config.Move.JumpHeight
	if isDown or State.crouch or char:GetAttribute("Frozen") or State.menu or State.pilot then
		hop = 0
	elseif Vitals.isLimping(char) then
		hop *= if Vitals.isBroken(char) then 0 else 0.4
	end
	hum.JumpHeight = hop

	local now = os.clock()
	if now - sentAt > 0.05 then
		local flags = (if State.crouch then 1 else 0) + (if State.sprint then 2 else 0) + (if State.aim then 4 else 0) + (if State.slow then 8 else 0)
		local key = flags .. ":" .. math.round(State.pitch * 100)
		if key ~= sentKey or now - sentAt > 0.2 then
			sentAt, sentKey = now, key
			Net.send("State", State.pitch, flags)
		end
	end
end

function Movement.start()
	State.Spawned:Connect(function()
		toggled = false
		State.stamina = 1
		State.crouchK, State.downK, State.sprintK = 0, 0, 0
		State.crouch, State.sprint, State.aim, State.aimK = false, false, false, 0
	end)
end

return Movement
