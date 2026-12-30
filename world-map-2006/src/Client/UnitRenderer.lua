-- Маркеры армий на карте (раздел 10, графика 2006 — только Part):
-- в каждом регионе с войсками — основание цвета страны, кубик отряда
-- и табличка с числом отрядов. В реальном времени маркер идёт между
-- центрами регионов: клиент плавно ведёт его к позиции из последнего
-- снимка сервера (поле travel у армии), поэтому войска буквально
-- ходят по карте, а не прыгают от региона к региону.

local UnitRenderer = {}
UnitRenderer.__index = UnitRenderer

export type ArmyMarker = {
	key: string, -- стабильный ключ (по id армии), чтобы маркер не пересоздавался
	regionId: number,
	color: Color3,
	total: number,
	kindsPresent: number,
	x: number?, -- целевая мировая позиция (центр региона или интерполяция пути)
	z: number?,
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
	self.views = {} -- [key] = {plate, block, anchor, gui, label, curX, curZ, targetX, targetZ, text}
	self.currentHeight = 6000
	self.lodBucket = -1
	self.labelsVisible = true
	self.markerScale = 1
	return self
end

local function createView(self: any, marker: ArmyMarker, x: number, z: number): any
	local folder = self.folder
	local dark = BrickColor.new("Black").Color

	local plate = makePart("ArmyPlate")
	plate.Size = Vector3.new(9 * self.markerScale, 0.6, 9 * self.markerScale)
	plate.Position = Vector3.new(x, 1.3, z)
	plate.Color = marker.color
	plate.TopSurface = Enum.SurfaceType.Studs
	plate.Parent = folder

	local block = makePart("ArmyBlock")
	block.Size = Vector3.new(3.4 * self.markerScale, 1.8, 3.4 * self.markerScale)
	block.Position = Vector3.new(x, 2.5, z)
	block.Color = marker.color
	block.TopSurface = Enum.SurfaceType.Smooth
	block.Parent = folder

	local anchor = makePart("ArmyLabelAnchor")
	anchor.Size = Vector3.new(0.5, 0.5, 0.5)
	anchor.Position = Vector3.new(x, 5.8, z)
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

	return {
		plate = plate,
		block = block,
		anchor = anchor,
		gui = gui,
		label = label,
		curX = x,
		curZ = z,
		targetX = x,
		targetZ = z,
		text = tostring(marker.total),
		color = marker.color,
	}
end

function UnitRenderer:refresh(markers: { ArmyMarker }, centroids: { { x: number, z: number } })
	local dark = BrickColor.new("Black").Color
	local seen: { [string]: boolean } = {}
	for _, marker in ipairs(markers) do
		local centroid = centroids[marker.regionId]
		if centroid then
			local x = marker.x or (centroid.x + OFFSET_X)
			local z = marker.z or (centroid.z + OFFSET_Z)
			local key = marker.key
			seen[key] = true
			local view = self.views[key]
			if not view then
				view = createView(self, marker, x, z)
				self.views[key] = view
				-- Новый маркер сразу настраиваем под текущую высоту.
				self.lodBucket = -1
			end
			view.targetX = x
			view.targetZ = z
			-- Частые обновления позиций не дёргают цвета впустую.
			if view.color ~= marker.color then
				view.color = marker.color
				view.plate.Color = marker.color
				view.block.Color = marker.color
				view.label.TextColor3 = marker.color:Lerp(dark, 0.45)
			end
			local text = tostring(marker.total)
			if view.text ~= text then
				view.text = text
				view.label.Text = text
			end
		end
	end
	for key, view in pairs(self.views) do
		if not seen[key] then
			view.plate:Destroy()
			view.block:Destroy()
			view.anchor:Destroy() -- унесёт gui и подпись с собой
			self.views[key] = nil
		end
	end
end

-- Плавное движение маркеров к целевым позициям (вызывается каждый кадр).
function UnitRenderer:update(dt: number)
	if dt <= 0 then
		return
	end
	local k = 1 - math.exp(-8 * dt)
	for _, view in pairs(self.views) do
		local dx = view.targetX - view.curX
		local dz = view.targetZ - view.curZ
		if math.abs(dx) > 0.05 or math.abs(dz) > 0.05 then
			view.curX += dx * k
			view.curZ += dz * k
			view.plate.Position = Vector3.new(view.curX, 1.3, view.curZ)
			view.block.Position = Vector3.new(view.curX, 2.5, view.curZ)
			view.anchor.Position = Vector3.new(view.curX, 5.8, view.curZ)
		end
	end
end

function UnitRenderer:setLOD(height: number)
	self.currentHeight = height
	-- Размер маркеров и табличек растёт с высотой, иначе сверху их не видно.
	self.markerScale = math.clamp(height / 6000, 1, 2.6)
	local labelsVisible = height < 15000
	local bucket = math.floor(math.log(math.max(height, 1)) / math.log(1.25))
	if bucket == self.lodBucket and labelsVisible == self.labelsVisible then
		return
	end
	self.lodBucket = bucket
	self.labelsVisible = labelsVisible
	local width = if height < 7600 then 6 else math.clamp(height * 0.006, 6, 60)
	for _, view in pairs(self.views) do
		view.gui.Enabled = labelsVisible
		view.gui.Size = UDim2.new(width, 0, width * 0.367, 0)
		view.plate.Size = Vector3.new(9 * self.markerScale, 0.6, 9 * self.markerScale)
		view.block.Size = Vector3.new(3.4 * self.markerScale, 1.8, 3.4 * self.markerScale)
	end
end

-- Текущие мировые позиции маркеров (для 2D-оверлея стратегической карты).
function UnitRenderer:getPositions(): { { x: number, z: number, color: Color3 } }
	local out: { { x: number, z: number, color: Color3 } } = {}
	for _, view in pairs(self.views) do
		table.insert(out, { x = view.curX, z = view.curZ, color = view.color or view.plate.Color })
	end
	return out
end

return UnitRenderer
