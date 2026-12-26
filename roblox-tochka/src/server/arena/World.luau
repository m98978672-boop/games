-- Загружает карту из ServerStorage.Maps на место своего зала и читает метки.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Maps = require(Shared.Maps)
local Light = require(Shared.Light)
local Sounds = require(Shared.Sounds)
local Photometry = require(Shared.Photometry)
local Breach = require(script.Parent.Breach)
local Smash = require(script.Parent.Smash)
local Signs = require(script.Parent.Signs)
local Tanks = require(script.Parent.Tanks)
local Nav = require(script.Parent.Nav)

local World = {}
World.id = nil :: string?
World.model = nil :: Model?
World.zones = {} :: { [string]: { cf: CFrame, size: Vector3 } }
World.points = {} :: { [string]: CFrame } -- места сцены: остановка, шаги обучения
World.dark = {} :: { Vector3 } -- середины участков, где свет не горит
local DARK = 30
local clock = 12
local lights = {} :: { any }
World.spawns = { T = {}, G = {} } :: { [string]: { CFrame } }
local boxes = {} :: { BasePart } -- музыкальные коробки

--[[
	Фонари стоят часто, и под соседними лампами свет складывался: стена рядом с ними на экране
	становилась сплошным белым пятном. Каждая лампа делится с соседями, а сама не ярче CAP.
]]
-- Фонари стоят часто, и под соседними лампами свет складывался: стена под
-- рядом светильников становилась сплошным белым пятном. Дальше считается по
-- люксам: сколько света и правда приходит под каждую лампу от соседей, и ровно
-- настолько своя лампа уступает. Так яркость остаётся физической, а стена — стеной.
local LIT = Photometry.Bright -- ярче этого стена под плафоном не должна оставаться ни при какой плотности ламп
local FLOOR = 8 -- студней от плафона до пола: там и смотрим на пятно света
local function calmLamps(model: Instance)
	local lamps = {}
	for _, d in model:GetDescendants() do
		if d:IsA("PointLight") and d.Parent and d.Parent:IsA("BasePart") then
			-- сила источника: она стоит в яркости, которую выдала сборка карты
			table.insert(lamps, {
				light = d, pos = d.Parent.Position, base = d.Brightness, range = d.Range,
				cd = Photometry.of(d),
			})
		end
	end
	for _, a in lamps do
		-- сколько приносят соседи туда, где стоит этот плафон
		local others = 0
		for _, b in lamps do
			if b ~= a and b.light.Enabled then
				local gap = (a.pos - b.pos).Magnitude
				if gap < b.range + FLOOR then
					others += Photometry.illumine(b.cd, math.max(FLOOR, gap))
				end
			end
		end
		local mine = Photometry.illumine(a.cd, FLOOR)
		local give = math.clamp((LIT - others) / math.max(mine, 0.01), 0.25, 1)
		-- физическая дальность: там, где свет падает до порога видимости, лампа и гаснет.
		-- Aim здесь не нужен: лампа стоит на месте и яркость её больше не меняется.
		-- Range — единственная ручка, которой движок режет пятно: у Light нет своего
		-- закона затухания, падение включается сразу для всех (Light.attenuation).
		a.light.Brightness = a.base * give
		a.light.Range = math.min(a.range, math.max(6, Photometry.reach(a.cd * give)))
	end
end

function World.unload()
	-- по имени, а не по ссылке: если загрузка прошлой карты оборвалась на полпути, ссылки на неё нет,
	-- и новая карта ложилась прямо поверх неё
	for _, old in Room.model:GetChildren() do
		if old.Name == "Map" then
			old:Destroy()
		end
	end
	Tanks.clear()
	table.clear(boxes)
	World.model = nil
	Nav.clear()
	World.id = nil
	World.zones, World.points = {}, {}
	World.spawns = { T = {}, G = {} }
end

-- Ночные карты: в нескольких местах лампы не горят, каждый матч в других
local function blackout(model: Instance, count: number)
	local lamps = {}
	for _, d in model:GetDescendants() do
		if d:IsA("BasePart") and Smash.lampOf(d) then
			table.insert(lamps, d)
		end
	end
	for _ = 1, 40 do
		if #World.dark >= count or #lamps == 0 then
			break
		end
		local at = lamps[math.random(1, #lamps)].Position
		local far = true
		for _, other in World.dark do
			far = far and (other - at).Magnitude > DARK * 2
		end
		for _, side in World.spawns do -- базы освещены
			far = far and (not side[1] or (side[1].Position - at).Magnitude > DARK * 1.4)
		end
		if far then
			table.insert(World.dark, at)
		end
	end
	for _, lamp in lamps do
		if World.isDark(lamp.Position) then
			(Smash.lampOf(lamp) :: Light).Enabled = false
			if lamp.Material == Enum.Material.Neon then
				lamp.Material = Enum.Material.SmoothPlastic
				lamp.Color = Color3.fromRGB(52, 52, 54)
			end
		end
	end
end

function World.isDark(pos: Vector3): boolean
	for _, at in World.dark do
		if (at - pos).Magnitude < DARK then
			return true
		end
	end
	return false
end

--[[
	Музыкальная коробка: магнитола на ящике у каждой базы. Песня и время её начала — атрибуты, поэтому
	все рядом слышат одно и то же место; дальше песни меняются сами, см. Radio у клиента.
]]
local function musicBox(model: Instance, spawns: { CFrame }, ignore: RaycastParams)
	if #spawns == 0 then
		return
	end
	local mid = Vector3.zero
	for _, cf in spawns do
		mid += cf.Position / #spawns
	end
	mid += Vector3.new(0, 3, 0) -- метки стоят на самом полу
	-- свободное место у края базы: видно от неё, стоит на том же полу и никому не мешает встать
	local spot, look = nil, nil
	for i = 0, 63 do
		local a, r = i * 2.4, 7 + i * 0.35
		local dir = Vector3.new(math.cos(a), 0, math.sin(a))
		local p = mid + dir * r
		local down = workspace:Raycast(p, Vector3.new(0, -7, 0), ignore)
		if not down or down.Normal.Y < 0.95 or down.Instance.Size.X < 6 or workspace:Raycast(mid, dir * (r + 3), ignore) or workspace:Raycast(mid - Vector3.new(0, 1.8, 0), dir * (r + 3), ignore) then
			continue
		end
		local free = true
		for _, cf in spawns do
			local gap = cf.Position - p
			free = free and Vector3.new(gap.X, 0, gap.Z).Magnitude > 5
		end
		if free then
			spot, look = down.Position, dir
			break
		end
	end
	if not spot then
		return
	end
	local base = CFrame.lookAt(spot, spot - look)
	local box = Instance.new("Model")
	box.Name = "Music"
	local function part(name: string, size: Vector3, at: CFrame, color: Color3, material: Enum.Material, solid: boolean): Part
		local p = Instance.new("Part")
		p.Name, p.Size, p.CFrame, p.Color, p.Material = name, size, base * at, color, material
		p.Anchored, p.CanCollide, p.CanTouch = true, solid, false
		p.CanQuery = solid
		p.Parent = box
		return p
	end
	local dark, metal = Color3.fromRGB(34, 35, 38), Color3.fromRGB(150, 152, 156)
	part("Crate", Vector3.new(3.4, 1.7, 1.9), CFrame.new(0, 0.85, 0), Color3.fromRGB(104, 82, 56), Enum.Material.WoodPlanks, true)
	local body = part("MusicBox", Vector3.new(2.8, 1.4, 0.9), CFrame.new(0, 2.4, 0), dark, Enum.Material.SmoothPlastic, true)
	part("Deck", Vector3.new(0.8, 0.5, 0.06), CFrame.new(0, 2.25, -0.47), metal, Enum.Material.Metal, false)
	part("Dial", Vector3.new(0.9, 0.16, 0.06), CFrame.new(0, 2.8, -0.47), Color3.fromRGB(255, 176, 84), Enum.Material.Neon, false)
	part("Handle", Vector3.new(2, 0.14, 0.2), CFrame.new(0, 3.35, 0), metal, Enum.Material.Metal, false)
	for _, x in { -0.93, 0.93 } do
		part("Post", Vector3.new(0.14, 0.3, 0.2), CFrame.new(x, 3.2, 0), metal, Enum.Material.Metal, false)
		for _, ring in { { 0.86, metal, -0.46 }, { 0.68, Color3.fromRGB(16, 16, 18), -0.5 } } do
			local cone = part("Speaker", Vector3.new(0.1, ring[1], ring[1]), CFrame.new(x, 2.4, ring[3]) * CFrame.Angles(0, math.pi / 2, 0), ring[2], Enum.Material.SmoothPlastic, false)
			cone.Shape = Enum.PartType.Cylinder
		end
	end
	body:SetAttribute("Song", math.random(1, #Sounds.Box))
	body:SetAttribute("At", workspace:GetServerTimeNow())
	body:SetAttribute("On", true)
	box.Parent = model
	table.insert(boxes, body)
	Breach.add(body)
	Breach.add(box:FindFirstChild("Crate") :: BasePart)
end

-- F рядом с коробкой: следующая песня. Разбитая не играет больше: чинить нечего
local tunedAt = 0
function World.nextSong(pos: Vector3): boolean
	for _, body in boxes do
		if body.Parent and (body.Position - pos).Magnitude < 7 and os.clock() > tunedAt then
			tunedAt = os.clock() + 0.6
			if body:GetAttribute("On") then
				body:SetAttribute("Song", Sounds.boxSong(body, workspace:GetServerTimeNow()) % #Sounds.Box + 1)
			end
			body:SetAttribute("At", workspace:GetServerTimeNow())
			body:SetAttribute("On", true)
			return true
		end
	end
	return false
end

Breach.guard = function(part: BasePart): boolean
	return Tanks.of(part) ~= nil
end

function World.load(id: string)
	World.unload()
	local source = (ServerStorage:FindFirstChild("Maps") or error("В месте нет папки ServerStorage.Maps")):FindFirstChild(id)
	assert(source, "Карта не найдена в ServerStorage.Maps: " .. id)
	local model = source:Clone()
	model.Name = "Map"
	if Room.origin ~= Vector3.zero then -- у каждого зала своё место в мире
		for _, d in model:GetDescendants() do
			if d:IsA("BasePart") then
				d.CFrame += Room.origin
			end
		end
	end
	local markers = model:FindFirstChild("Markers")
	if markers then
		for _, mark in markers:GetChildren() do
			local kind = mark:GetAttribute("Kind")
			if kind == "SpawnT" then
				table.insert(World.spawns.T, mark.CFrame)
			elseif kind == "SpawnG" then
				table.insert(World.spawns.G, mark.CFrame)
			elseif kind == "Zone" then
				World.zones[mark.Name] = { cf = mark.CFrame, size = mark.Size }
			elseif kind == "Point" then
				World.points[mark.Name] = mark.CFrame
			end
		end
	end
	table.clear(World.dark)
	if Maps.get(id).Dark then
		blackout(model, Maps.get(id).Dark)
	end
	calmLamps(model)
	Signs.dress(model)
	Signs.sites(model, World.zones) -- точки размечены краской: буква на полу и на стене
	clock = Maps.get(id).Light.ClockTime
	table.clear(lights)
	for _, d in model:GetDescendants() do
		if d:IsA("PointLight") and d.Parent and d.Parent:IsA("BasePart") then
			table.insert(lights, { light = d, pos = d.Parent.Position, range = d.Range })
		end
	end
	World.model = model
	World.id = id
	model.Parent = Room.model
	-- сбой в одной из этих служб не должен оставить матч без остальных
	for name, scan in { Smash = Smash.scan, Tanks = Tanks.scan, Breach = Breach.scan } do
		local ok, why = pcall(scan, model)
		if not ok then
			warn("карта", id, name, why)
		end
	end
	if Maps.get(id).Main ~= "Duel" and Maps.get(id).Main ~= "Train" then -- в дуэли слушают шаги
		local ignore = RaycastParams.new()
		ignore.FilterType = Enum.RaycastFilterType.Exclude
		ignore.FilterDescendantsInstances = { Room.Characters :: Instance, markers :: Instance }
		musicBox(model, World.spawns.T, ignore)
		musicBox(model, World.spawns.G, ignore)
	end
	-- сетка для ботов строится, пока идёт загрузка
	local seeds = {}
	for _, side in World.spawns do
		for _, cf in side do
			table.insert(seeds, cf.Position)
		end
	end
	task.spawn(Nav.build, model, seeds, Maps.get(id).NavCell)
end

function World.inZone(name: string, pos: Vector3): boolean
	local zone = World.zones[name]
	if not zone then
		return false
	end
	local p = zone.cf:PointToObjectSpace(pos)
	return math.abs(p.X) <= zone.size.X / 2 and math.abs(p.Z) <= zone.size.Z / 2 and math.abs(p.Y) <= zone.size.Y / 2 + 1
end

--[[
	Темно ли в точке: 0 — видно как днём, 1 — ничего не разобрать. Ночь темна везде, кроме пятен
	под горящими лампами; разбитая лампа света не даёт. Участки без света темны и на дневной карте.
]]
function World.gloom(pos: Vector3): number
	local night = Light.gloom(clock, Light.fade(Room.folder:FindFirstChild("Match") :: Instance))
	local dark = if World.isDark(pos) then math.max(night, 0.8) else night
	if dark <= 0 then
		return 0
	end
	local lit = 0
	for _, lamp in lights do
		local gap = (lamp.pos - pos).Magnitude
		if gap < lamp.range and lamp.light.Enabled and lamp.light.Parent then
			lit = math.max(lit, (1 - gap / lamp.range) * 1.5 * math.min(1, lamp.light.Brightness))
		end
	end
	return dark * (1 - math.min(1, lit))
end

-- Случайная точка внутри зоны, k — какую её долю использовать
function World.randomPoint(name: string, k: number?): Vector3?
	local zone = World.zones[name]
	if not zone then
		return nil
	end
	local s = k or 0.8
	return (zone.cf * CFrame.new(
		(math.random() - 0.5) * zone.size.X * s,
		-zone.size.Y / 2 + 1,
		(math.random() - 0.5) * zone.size.Z * s
	)).Position
end

return World
