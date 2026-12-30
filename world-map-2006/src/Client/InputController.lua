-- Выбор региона кликом/тапом (раздел 5): левый клик мыши или тап по карте
-- бросает луч из камеры и смотрит атрибут RegionId детали суши.
-- Пробел — «Готово» (фаза приказов появится на этапе 2, сейчас это подсказка),
-- Esc — закрыть окно региона.

local UserInputService = game:GetService("UserInputService")

local InputController = {}
InputController.__index = InputController

export type Callbacks = {
	onSelect: (regionId: number) -> (),
	onReady: () -> (),
	onCancel: () -> (),
}

function InputController.new(camera: Camera, mapFolder: Folder, callbacks: Callbacks)
	local self = setmetatable({}, InputController)
	self.camera = camera
	self.mapFolder = mapFolder
	self.callbacks = callbacks
	self.connections = {}

	local raycastParams = RaycastParams.new()
	raycastParams.FilterType = Enum.RaycastFilterType.Include
	-- Включаем только детали суши: иначе луч упирался бы в границы,
	-- пунктир и прозрачные якоря названий (они тоже лежат в папке карты).
	local landParts: { Instance } = {}
	for _, child in ipairs(mapFolder:GetChildren()) do
		if child:IsA("BasePart") and child.Name == "RegionPart" then
			table.insert(landParts, child)
		end
	end
	raycastParams.FilterDescendantsInstances = landParts
	raycastParams.RespectCanCollide = false
	self.raycastParams = raycastParams

	table.insert(self.connections, UserInputService.InputBegan:Connect(function(input, gameProcessed)
		if gameProcessed then
			return -- клик по кнопкам интерфейса не выбирает регион
		end
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			self:selectAt(input.Position.X, input.Position.Y)
		elseif input.KeyCode == Enum.KeyCode.Space then
			callbacks.onReady()
		elseif input.KeyCode == Enum.KeyCode.Escape then
			callbacks.onCancel()
		end
	end))
	table.insert(self.connections, UserInputService.TouchTapInWorld:Connect(function(position, _processed)
		self:selectAt(position.X, position.Y)
	end))
	return self
end

function InputController:selectAt(screenX: number, screenY: number)
	local ray = self.camera:ViewportPointToRay(screenX, screenY)
	local result = workspace:Raycast(ray.Origin, ray.Direction * 20000, self.raycastParams)
	if result then
		local regionId = result.Instance:GetAttribute("RegionId")
		if typeof(regionId) == "number" then
			self.callbacks.onSelect(regionId)
		end
	end
end

function InputController:destroy()
	for _, connection in ipairs(self.connections) do
		connection:Disconnect()
	end
	table.clear(self.connections)
end

return InputController
