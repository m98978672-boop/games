-- Камера строго сверху (раздел 5): Scriptable, поле зрения ~10, высота большая,
-- север всегда вверху экрана. Управление: WASD/стрелки — движение, колесо мыши —
-- зум, правая кнопка мыши — перетаскивание; на телефоне — перетаскивание пальцем
-- и зум двумя пальцами. Камеру нельзя увести далеко за край карты.

local UserInputService = game:GetService("UserInputService")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local HALF_W = Config.Map.WidthStuds / 2
local HALF_H = Config.Map.HeightStuds / 2

local CameraController = {}
CameraController.__index = CameraController

function CameraController.new(camera: Camera)
	local self = setmetatable({}, CameraController)
	self.camera = camera
	self.centerX, self.centerZ = 0, 0
	self.targetX, self.targetZ = 0, 0
	self.height = 6000
	self.targetHeight = 6000
	self.draggingRightMouse = false
	self.lastMouseX, self.lastMouseY = 0, 0
	self.touches = {} -- [InputObject] = Vector3 позиции касания
	self.lastTouchMidX, self.lastTouchMidY = 0, 0
	self.lastTouchDist = 0
	self.connections = {}
	self:bindInput()
	return self
end

function CameraController:getHeight(): number
	return self.height
end

function CameraController:clampTarget()
	local margin = Config.Camera.PanMargin
	self.targetX = math.clamp(self.targetX, -HALF_W - margin, HALF_W + margin)
	self.targetZ = math.clamp(self.targetZ, -HALF_H - margin, HALF_H + margin)
	self.targetHeight = math.clamp(self.targetHeight, Config.Camera.MinHeight, Config.Camera.MaxHeight)
end

-- Видимая высота мира на земле при текущем зуме (FOV вертикальный).
function CameraController:visibleHeight(): number
	local halfFovRad = math.rad(Config.Camera.FieldOfView) / 2
	return 2 * self.height * math.tan(halfFovRad)
end

function CameraController:zoomBy(factor: number)
	self.targetHeight *= factor
	self:clampTarget()
end

function CameraController:panByWorld(dx: number, dz: number)
	self.targetX += dx
	self.targetZ += dz
	self:clampTarget()
end

-- Высота камеры, при которой вся карта целиком помещается в текущем окне.
-- Запас по высоте специально больше: верх карты не должен уезжать под
-- край экрана, когда окно Studio уже/выше обычного.
function CameraController:requiredFitHeight(): number
	local fov = self.camera.FieldOfView
	if fov <= 0 or fov >= 179 then
		fov = Config.Camera.FieldOfView
	end
	local halfFovRad = math.rad(fov) / 2
	local viewport = self.camera.ViewportSize
	local aspect = if viewport.Y > 0 then viewport.X / viewport.Y else 16 / 9
	-- Запасы минимальные: карта должна целиком помещаться в экран
	-- и в небольшом окне Studio, а не только в полноэкранном окне.
	local fitHeight = (Config.Map.HeightStuds * 1.12) / (2 * math.tan(halfFovRad))
	local fitWidth = (Config.Map.WidthStuds * 1.04) / (2 * math.tan(halfFovRad) * aspect)
	return math.max(fitHeight, fitWidth)
end

-- «Вся карта»: вписать мир целиком с небольшим запасом.
function CameraController:fitView()
	self.targetX, self.targetZ = 0, 0
	self.targetHeight = self:requiredFitHeight()
	self:clampTarget()
	-- Сразу применяем, чтобы первый кадр был уже с правильной камерой.
	self.centerX, self.centerZ = self.targetX, self.targetZ
	self.height = self.targetHeight
	self:apply()
end

function CameraController:apply()
	-- CFrame.Angles(-90°, 0, 0): взгляд строго вниз, верх экрана = север (-Z).
	self.camera.CFrame = CFrame.new(self.centerX, self.height, self.centerZ)
		* CFrame.Angles(math.rad(-90), 0, 0)
end

function CameraController:bindInput()
	local uis = UserInputService
	-- Если окно стало уже, а камера всё ещё в режиме «вся карта» у центра,
	-- сразу поднимаем её до новой высоты, чтобы края карты не обрезались.
	table.insert(self.connections, self.camera:GetPropertyChangedSignal("ViewportSize"):Connect(function()
		local required = self:requiredFitHeight()
		if self.targetHeight < required and math.abs(self.targetX) < 1 and math.abs(self.targetZ) < 1 then
			self.targetHeight = required
			self.height = math.max(self.height, required)
			self:apply()
		end
	end))
	table.insert(self.connections, uis.InputBegan:Connect(function(input, gameProcessed)
		if input.UserInputType == Enum.UserInputType.MouseButton2 and not gameProcessed then
			self.draggingRightMouse = true
			self.lastMouseX = input.Position.X
			self.lastMouseY = input.Position.Y
		elseif input.UserInputType == Enum.UserInputType.Touch and not gameProcessed then
			self.touches[input] = input.Position
			self:resetTouchGesture()
		end
	end))
	table.insert(self.connections, uis.InputChanged:Connect(function(input, _gameProcessed)
		if input.UserInputType == Enum.UserInputType.MouseWheel then
			if input.Position.Z > 0 then
				self:zoomBy(0.82)
			elseif input.Position.Z < 0 then
				self:zoomBy(1 / 0.82)
			end
		elseif self.draggingRightMouse and input.UserInputType == Enum.UserInputType.MouseMovement then
			local dx = input.Position.X - self.lastMouseX
			local dy = input.Position.Y - self.lastMouseY
			self.lastMouseX = input.Position.X
			self.lastMouseY = input.Position.Y
			self:dragByPixels(dx, dy)
		elseif input.UserInputType == Enum.UserInputType.Touch and self.touches[input] then
			self.touches[input] = input.Position
		end
	end))
	table.insert(self.connections, uis.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.MouseButton2 then
			self.draggingRightMouse = false
		elseif input.UserInputType == Enum.UserInputType.Touch then
			self.touches[input] = nil
			self:resetTouchGesture()
		end
	end))
end

function CameraController:resetTouchGesture()
	local points: { Vector3 } = {}
	for _, pos in pairs(self.touches) do
		table.insert(points, pos)
	end
	if #points >= 1 then
		local sumX, sumY = 0, 0
		for _, pos in ipairs(points) do
			sumX += pos.X
			sumY += pos.Y
		end
		self.lastTouchMidX = sumX / #points
		self.lastTouchMidY = sumY / #points
	end
	if #points >= 2 then
		local a, b = points[1], points[2]
		self.lastTouchDist = (a - b).Magnitude
	else
		self.lastTouchDist = 0
	end
end

-- Перетаскивание «за мир»: двигаем камеру противоположно движению мыши.
function CameraController:dragByPixels(dxPixels: number, dyPixels: number)
	local viewport = self.camera.ViewportSize
	if viewport.X <= 0 or viewport.Y <= 0 then
		return
	end
	local visibleH = self:visibleHeight()
	local visibleW = visibleH * viewport.X / viewport.Y
	local studsPerPixelX = visibleW / viewport.X
	local studsPerPixelY = visibleH / viewport.Y
	self:panByWorld(-dxPixels * studsPerPixelX, -dyPixels * studsPerPixelY)
end

function CameraController:update(dt: number)
	-- Клавиатура: WASD и стрелки (опрос каждый кадр надёжнее событий).
	local uis = UserInputService
	local speed = self:visibleHeight() * Config.Camera.KeyboardSpeed * dt
	if uis:IsKeyDown(Enum.KeyCode.W) or uis:IsKeyDown(Enum.KeyCode.Up) then
		self.targetZ -= speed
	end
	if uis:IsKeyDown(Enum.KeyCode.S) or uis:IsKeyDown(Enum.KeyCode.Down) then
		self.targetZ += speed
	end
	if uis:IsKeyDown(Enum.KeyCode.A) or uis:IsKeyDown(Enum.KeyCode.Left) then
		self.targetX -= speed
	end
	if uis:IsKeyDown(Enum.KeyCode.D) or uis:IsKeyDown(Enum.KeyCode.Right) then
		self.targetX += speed
	end
	-- Сенсор: один палец — перетаскивание, два — щипок (зум) + перетаскивание.
	local count = 0
	for _ in pairs(self.touches) do
		count += 1
	end
	if count >= 1 then
		local sumX, sumY = 0, 0
		local minX, minY = math.huge, math.huge
		local maxX, maxY = -math.huge, -math.huge
		local first: Vector3? = nil
		local second: Vector3? = nil
		for _, pos in pairs(self.touches) do
			sumX += pos.X
			sumY += pos.Y
			minX = math.min(minX, pos.X)
			maxX = math.max(maxX, pos.X)
			minY = math.min(minY, pos.Y)
			maxY = math.max(maxY, pos.Y)
			if not first then
				first = pos
			elseif not second then
				second = pos
			end
		end
		local midX, midY = sumX / count, sumY / count
		self:dragByPixels(midX - self.lastTouchMidX, midY - self.lastTouchMidY)
		if count >= 2 and first and second then
			local dist = ((first :: Vector3) - (second :: Vector3)).Magnitude
			if self.lastTouchDist > 0 and dist > 0 then
				-- Пальцы разошлись (dist выросла) — приближаем (высота меньше).
				self:zoomBy(math.clamp(self.lastTouchDist / dist, 0.8, 1.25))
			end
			self.lastTouchDist = dist
		end
		self.lastTouchMidX, self.lastTouchMidY = midX, midY
	end
	self:clampTarget()
	-- Плавное движение к цели (зависит от dt, не от частоты кадров).
	local kPos = 1 - math.exp(-12 * dt)
	local kZoom = 1 - math.exp(-10 * dt)
	self.centerX += (self.targetX - self.centerX) * kPos
	self.centerZ += (self.targetZ - self.centerZ) * kPos
	self.height += (self.targetHeight - self.height) * kZoom
	self:apply()
end

function CameraController:destroy()
	for _, connection in ipairs(self.connections) do
		connection:Disconnect()
	end
	table.clear(self.connections)
end

return CameraController
