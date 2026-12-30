-- Индикаторы боёв на карте: пульсирующий красный «крест» (две скрещённые
-- плашки + ядро) над регионом, где идёт бой. Виден с любой высоты,
-- живёт несколько секунд и гаснет. Ставит сервер событием BattleFx
-- в момент боя по прибытии атакующих.

local BattleFx = {}
BattleFx.__index = BattleFx

local LIFETIME = 5 -- секунд виден индикатор боя

local function makePart(name: string, size: Vector3, color: Color3, x: number, y: number, z: number, rotY: number): Part
	local part = Instance.new("Part")
	part.Name = name
	part.Anchored = true
	part.CanCollide = false
	part.Material = Enum.Material.Plastic
	part.Size = size
	part.Color = color
	part.TopSurface = Enum.SurfaceType.Smooth
	part.CFrame = CFrame.new(x, y, z) * CFrame.Angles(0, math.rad(rotY), 0)
	return part
end

function BattleFx.new(parentFolder: Folder, centroids: { { x: number, z: number } })
	local self = setmetatable({}, BattleFx)
	local folder = Instance.new("Folder")
	folder.Name = "Battles"
	folder.Parent = parentFolder
	self.folder = folder
	self.centroids = centroids
	self.views = {} -- [regionId] = {entries={part,sx,sy,sz}, expires}
	return self
end

local function destroyView(self: any, regionId: number)
	local view = self.views[regionId]
	if view then
		for _, entry in ipairs(view.entries) do
			entry.part:Destroy()
		end
		self.views[regionId] = nil
	end
end

-- Показать (или обновить) индикатор боя в регионе.
-- captured=true: атакующие захватили регион (жёлтое ядро), иначе бой отбит.
function BattleFx:show(regionId: number, captured: boolean)
	local centroid = self.centroids[regionId]
	if not centroid then
		return
	end
	destroyView(self, regionId)
	local black = BrickColor.new("Black").Color
	local red = BrickColor.new("Really red").Color
	local coreColor = if captured then BrickColor.new("Bright yellow").Color else red
	local entries: { any } = {}
	local function add(part: Part, sx: number, sy: number, sz: number): Part
		part.Parent = self.folder
		table.insert(entries, { part = part, sx = sx, sy = sy, sz = sz })
		return part
	end
	-- Чёрная подложка креста, затем красные плашки поверх, ядро в центре.
	add(makePart("BattleXShadow", Vector3.new(19, 0.7, 4.8), black, centroid.x, 2.0, centroid.z, 45), 19, 0.7, 4.8)
	add(makePart("BattleXShadow", Vector3.new(19, 0.7, 4.8), black, centroid.x, 2.0, centroid.z, -45), 19, 0.7, 4.8)
	add(makePart("BattleX", Vector3.new(17, 0.8, 3.4), red, centroid.x, 2.35, centroid.z, 45), 17, 0.8, 3.4)
	add(makePart("BattleX", Vector3.new(17, 0.8, 3.4), red, centroid.x, 2.35, centroid.z, -45), 17, 0.8, 3.4)
	local core = makePart("BattleCore", Vector3.new(4.6, 4.6, 4.6), coreColor, centroid.x, 3.2, centroid.z, 0)
	core.Shape = Enum.PartType.Ball
	add(core, 4.6, 4.6, 4.6)
	self.views[regionId] = { entries = entries, expires = os.clock() + LIFETIME }
end

-- Пульсация и исчезновение по истечении срока (вызывается каждый кадр).
function BattleFx:update()
	local now = os.clock()
	local expired: { number } = {}
	for regionId, view in pairs(self.views) do
		local remaining = view.expires - now
		if remaining <= 0 then
			table.insert(expired, regionId)
		else
			local pulse = 1 + 0.22 * math.sin(now * 9)
			local fade = if remaining < 1 then remaining else 1
			for _, entry in ipairs(view.entries) do
				entry.part.Size = Vector3.new(entry.sx * pulse, entry.sy, entry.sz * pulse)
				entry.part.Transparency = 1 - fade
			end
		end
	end
	for _, regionId in ipairs(expired) do
		destroyView(self, regionId)
	end
end

return BattleFx
