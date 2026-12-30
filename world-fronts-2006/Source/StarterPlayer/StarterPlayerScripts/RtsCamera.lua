--!strict
-- World Fronts: 2006 — StarterPlayerScripts/RtsCamera.lua
-- Изометрическая RTS-камера (модуль): панорамирование, зум, поворот, фокус на территории.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local RtsCamera = {}

RtsCamera.focus = Vector3.new(-20, 0, -20)
RtsCamera.distance = 300
RtsCamera.pitch = math.rad(52)
RtsCamera.yaw = math.rad(-90)
RtsCamera.minDistance = 90
RtsCamera.maxDistance = 560
RtsCamera.dragging = false
RtsCamera.started = false
RtsCamera.isTyping = false

local MAP_LIMIT = 280
local keys: { [Enum.KeyCode]: boolean } = {}

local function isTyping(): boolean
	return UserInputService:GetFocusedTextBox() ~= nil
end

function RtsCamera.focusOn(pos: Vector3, distance: number?)
	RtsCamera.focus = Vector3.new(pos.X, 0, pos.Z)
	if distance ~= nil then
		RtsCamera.distance = math.clamp(distance, RtsCamera.minDistance, RtsCamera.maxDistance)
	end
end

function RtsCamera.start()
	if RtsCamera.started then return end
	RtsCamera.started = true

	local player = Players.LocalPlayer
	local camera = Workspace.CurrentCamera
	while camera == nil do
		Workspace:GetPropertyChangedSignal("CurrentCamera"):Wait()
		camera = Workspace.CurrentCamera
	end

	UserInputService.InputBegan:Connect(function(input: InputObject, processed: boolean)
		if processed or isTyping() then return end
		if input.KeyCode ~= Enum.KeyCode.Unknown then
			keys[input.KeyCode] = true
		end
		if input.UserInputType == Enum.UserInputType.MouseButton2 then
			RtsCamera.dragging = true
		end
	end)

	UserInputService.InputEnded:Connect(function(input: InputObject)
		if input.KeyCode ~= Enum.KeyCode.Unknown then
			keys[input.KeyCode] = false
		end
		if input.UserInputType == Enum.UserInputType.MouseButton2 then
			RtsCamera.dragging = false
		end
	end)

	UserInputService.InputChanged:Connect(function(input: InputObject)
		if isTyping() then return end
		if input.UserInputType == Enum.UserInputType.MouseWheel then
			local d = RtsCamera.distance - input.Position.Z * 28
			RtsCamera.distance = math.clamp(d, RtsCamera.minDistance, RtsCamera.maxDistance)
		elseif input.UserInputType == Enum.UserInputType.MouseMovement and RtsCamera.dragging then
			local delta = UserInputService:GetMouseDelta()
			local speed = RtsCamera.distance * 0.0016
			local right = Vector3.new(math.cos(RtsCamera.yaw), 0, -math.sin(RtsCamera.yaw))
			local forward = Vector3.new(math.sin(RtsCamera.yaw), 0, math.cos(RtsCamera.yaw))
			RtsCamera.focus = RtsCamera.focus - right * delta.X * speed - forward * delta.Y * speed
		end
	end)

	RunService.RenderStepped:Connect(function(dt)
		local cam = Workspace.CurrentCamera
		if cam == nil then return end
		if not isTyping() then
			local move = Vector3.new(0, 0, 0)
			local speed = RtsCamera.distance * 0.55 * dt
			if keys[Enum.KeyCode.W] or keys[Enum.KeyCode.Up] then move += Vector3.new(0, 0, -1) end
			if keys[Enum.KeyCode.S] or keys[Enum.KeyCode.Down] then move += Vector3.new(0, 0, 1) end
			if keys[Enum.KeyCode.A] or keys[Enum.KeyCode.Left] then move += Vector3.new(-1, 0, 0) end
			if keys[Enum.KeyCode.D] or keys[Enum.KeyCode.Right] then move += Vector3.new(1, 0, 0) end
			if keys[Enum.KeyCode.Q] then RtsCamera.yaw -= dt * 1.2 end
			if keys[Enum.KeyCode.E] then RtsCamera.yaw += dt * 1.2 end
			if move.Magnitude > 0 then
				RtsCamera.focus += move.Unit * speed
			end
		end

		RtsCamera.focus = Vector3.new(
			math.clamp(RtsCamera.focus.X, -MAP_LIMIT, MAP_LIMIT),
			0,
			math.clamp(RtsCamera.focus.Z, -MAP_LIMIT, MAP_LIMIT)
		)

		local dist = RtsCamera.distance
		local offset = Vector3.new(
			math.sin(RtsCamera.yaw) * math.cos(RtsCamera.pitch) * dist,
			math.sin(RtsCamera.pitch) * dist,
			math.cos(RtsCamera.yaw) * math.cos(RtsCamera.pitch) * dist
		)
		cam.CameraType = Enum.CameraType.Scriptable
		cam.CFrame = CFrame.lookAt(RtsCamera.focus + offset, RtsCamera.focus)
		cam.FieldOfView = 55
	end)

	-- Камера не следует за персонажем
	local function onCharacter(character: Model)
		local humanoid = character:WaitForChild("Humanoid", 10)
		if humanoid ~= nil and humanoid:IsA("Humanoid") then
			humanoid.CameraOffset = Vector3.new(0, 0, 0)
		end
	end
	if player.Character ~= nil then task.spawn(onCharacter, player.Character) end
	player.CharacterAdded:Connect(onCharacter)
end

return RtsCamera
