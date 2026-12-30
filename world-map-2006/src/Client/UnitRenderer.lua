-- Маркеры армий на карте (раздел 10, графика 2006 — только Part):
-- в каждом регионе с войсками — основание цвета страны, стопка кубиков
-- по числу представленных видов войск (не больше трёх) и табличка
-- с общим числом отрядов. Армия в пути показывается в последнем
-- пройденном ею регионе; точная интерполяция появится вместе с боями.

local UnitRenderer = {}
UnitRenderer.__index = UnitRenderer

export type ArmyMarker = {
	regionId: number,
	color: Color3,
	total: number,
	kindsPresent: number,
}

local OFFSET_X = 9
local OFFSET_Z = 9

local function makePart(name: string): Part
	local part = Instance.new("Part")
	part.Name = name
	part.Anchored = true
	part.CanCollide = false
	part.Material = Enum.Material.Plastic
	return part
end

function UnitRenderer.new(parentFolder: Folder)
	local self = setmetatable({}, UnitRenderer)
	local folder = Instance.new("Folder")
	folder.Name = "Armies"
	folder.Parent = parentFolder
	self.folder = folder
	self.labelGuis = {} :: { BillboardGui }
	self.currentHeight = 6000
	self.lodBucket = -1
	self.labelsVisible = true
	return self
end

function UnitRenderer:refresh(markers: { ArmyMarker }, centroids: { { x: number, z: number } })
	local folder = self.folder
	if not folder then
		return
	end
	for _, child in ipairs(folder:GetChildren()) do
		child:Destroy()
	end
	self.labelGuis = {}
	-- Новые таблички создаются обычным размером; следующий setLOD
	-- (в RenderStepped) обязан их перенастроить под текущую высоту.
	self.lodBucket = -1
	local dark = BrickColor.new("Black").Color
	for _, marker in ipairs(markers) do
		local centroid = centroids[marker.regionId]
		if centroid then
			local x = centroid.x + OFFSET_X
			local z = centroid.z + OFFSET_Z
		local plate = makePart("ArmyPlate")
		plate.Size = Vector3.new(9, 0.6, 9)
		plate.Position = Vector3.new(x, 1.3, z)
			plate.Color = marker.color
			plate.TopSurface = Enum.SurfaceType.Studs
			plate.Parent = folder

			local blocks = math.min(marker.kindsPresent, 3)
			for i = 1, blocks do
			local block = makePart("ArmyBlock")
			block.Size = Vector3.new(3.4, 1.8, 3.4)
			block.Position = Vector3.new(x, 2.5 + (i - 1) * 1.9, z)
				block.Color = marker.color
				block.TopSurface = Enum.SurfaceType.Smooth
				block.Parent = folder
			end

			local anchor = makePart("ArmyLabelAnchor")
			anchor.Size = Vector3.new(0.5, 0.5, 0.5)
		anchor.Position = Vector3.new(x, 2.5 + blocks * 1.9 + 1.4, z)
		anchor.Transparency = 1
		anchor.TopSurface = Enum.SurfaceType.Smooth
		local gui = Instance.new("BillboardGui")
		gui.Name = "ArmyLabel"
			gui.Size = UDim2.new(6, 0, 2.2, 0)
			gui.MaxDistance = 40000
			gui.AlwaysOnTop = false
			gui.Adornee = anchor
			local label = Instance.new("TextLabel")
			label.Name = "Text"
			label.Size = UDim2.fromScale(1, 1)
			label.BackgroundTransparency = 1
			label.Font = Enum.Font.ArialBold
			label.TextScaled = true
			label.TextColor3 = marker.color:Lerp(dark, 0.45)
			label.TextStrokeTransparency = 0.4
			label.TextStrokeColor3 = Color3.fromRGB(255, 255, 255)
			label.Text = tostring(marker.total)
			label.Parent = gui
			gui.Parent = anchor
			anchor.Parent = folder
			table.insert(self.labelGuis, gui)
		end
	end
end

function UnitRenderer:setLOD(height: number)
	self.currentHeight = height
	-- Таблички с числами видны и на «Вся карта» (высота там бывает выше
	-- прежнего порога 7600 — в узком окне Studio), но сверху увеличиваются
	-- пропорционально высоте, иначе цифра в 6 stud нечитаема. Размеры
	-- пересчитываем только на ступенях высоты x1.25, не каждый кадр.
	local labelsVisible = height < 15000
	local bucket = math.floor(math.log(math.max(height, 1)) / math.log(1.25))
	if bucket == self.lodBucket and labelsVisible == self.labelsVisible then
		return
	end
	self.lodBucket = bucket
	self.labelsVisible = labelsVisible
	local width = if height < 7600 then 6 else math.clamp(height * 0.006, 6, 60)
	for _, gui in ipairs(self.labelGuis) do
		gui.Enabled = labelsVisible
		gui.Size = UDim2.new(width, 0, width * 0.367, 0)
	end
end

return UnitRenderer
