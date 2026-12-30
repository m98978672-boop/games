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
	local dark = BrickColor.new("Black").Color
	for _, marker in ipairs(markers) do
		local centroid = centroids[marker.regionId]
		if centroid then
			local x = centroid.x + OFFSET_X
			local z = centroid.z + OFFSET_Z
			local plate = makePart("ArmyPlate")
			plate.Size = Vector3.new(7, 0.6, 7)
			plate.Position = Vector3.new(x, 1.3, z)
			plate.Color = marker.color
			plate.TopSurface = Enum.SurfaceType.Studs
			plate.Parent = folder

			local blocks = math.min(marker.kindsPresent, 3)
			for i = 1, blocks do
				local block = makePart("ArmyBlock")
				block.Size = Vector3.new(2.6, 1.6, 2.6)
				block.Position = Vector3.new(x, 2.4 + (i - 1) * 1.7, z)
				block.Color = marker.color
				block.TopSurface = Enum.SurfaceType.Smooth
				block.Parent = folder
			end

			local anchor = makePart("ArmyLabelAnchor")
			anchor.Size = Vector3.new(0.5, 0.5, 0.5)
			anchor.Position = Vector3.new(x, 2.4 + blocks * 1.7 + 1.2, z)
			anchor.Transparency = 1
			anchor.TopSurface = Enum.SurfaceType.Smooth
			local gui = Instance.new("BillboardGui")
			gui.Name = "ArmyLabel"
			gui.Size = UDim2.new(5, 0, 1.8, 0)
			gui.MaxDistance = 12000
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
	local labelsVisible = height < 3400
	for _, gui in ipairs(self.labelGuis) do
		gui.Enabled = labelsVisible
	end
end

return UnitRenderer
