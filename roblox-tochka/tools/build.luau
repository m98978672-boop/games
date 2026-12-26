--[[
	Сборка: lune run tools/build.luau (из папки roblox).
	Делает build/Maps.rbxm и build/Lobby.rbxm для Rojo и JSON с картами и оружием для сайта.
]]
local fs = require("@lune/fs")
local serde = require("@lune/serde")
local roblox = require("@lune/roblox")
local luau = require("@lune/luau")
local MapSource = require("./maps")
local Photometry = require("../src/shared/Photometry")

local Instance, Vector3, CFrame, Color3, Enum = roblox.Instance, roblox.Vector3, roblox.CFrame, roblox.Color3, roblox.Enum

local function color(c)
	return Color3.fromRGB(c[1], c[2], c[3])
end

local FACES = { Top = { "Top" }, Front = { "Front", "Back" }, Both = { "Front", "Back" }, Back = { "Back" } }

local function toPart(p)
	local part = Instance.new("Part")
	part.Name = p.name or "Part"
	part.Anchored = true
	part.Size = Vector3.new(p.s[1], p.s[2], p.s[3])
	part.CFrame = CFrame.new(p.p[1], p.p[2], p.p[3]) * CFrame.Angles(math.rad(p.r[1]), math.rad(p.r[2]), math.rad(p.r[3]))
	part.Color = color(p.c)
	part.Material = Enum.Material[p.m]
	part.Transparency = p.t
	part.Shape = Enum.PartType[p.sh]
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.CanCollide = p.solid
	part.CanTouch = false
	if p.query == false or (p.t >= 1 and p.text == nil) then
		part.CanQuery = false
	end
	-- мелкий накладной декор тени не даёт: на вид то же, видеокарте вдвое легче
	if p.shadow == false or (not p.solid and math.min(p.s[1], p.s[2], p.s[3]) < 0.7) then
		part.CastShadow = false
	end
	if p.shine then
		part.Reflectance = p.shine
	end
	if p.liquid then
		part:SetAttribute("Liquid", p.liquid)
	end
	--[[
		Лампа описывается световым потоком и углом луча, как настоящий светильник в
		своем паспорте: мощность из карты переводится в люмены, люмены — в канделы, а
		из кандел выходят и яркость, и дальность по обратному квадрату. Дальность из
		карты остаётся только потолком: плафон в нише не светит на весь этаж.
	]]
	if p.light then
		local light = Instance.new("PointLight")
		local beam = p.light[5] or 90
		-- угол луча нужен и клиенту: по нему ближний светильник
		-- переворачивается в конус (см. Lights), иначе он светил бы
		-- во все стороны, хотя сила в нём посчитана на 90°
		light:SetAttribute("Beam", beam)
		local bright, far = Photometry.lamp(p.light[2], beam, p.light[1] * 1.15)
		light.Range = far
		light.Brightness = bright
		light.Color = color(p.light[3])
		light.Shadows = false
		light.Parent = part
	end
	if p.text then
		for _, face in FACES[p.text[2]] do
			local gui = Instance.new("SurfaceGui")
			gui.Face = Enum.NormalId[face]
			gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
			gui.PixelsPerStud = 40
			gui.LightInfluence = 1
			local label = Instance.new("TextLabel")
			label.Size = roblox.UDim2.fromScale(1, 1)
			label.BackgroundTransparency = 1
			label.TextScaled = true
			label.Text = p.text[1]
			label.TextColor3 = color(p.text[3])
			label.FontFace = roblox.Font.new("rbxasset://fonts/families/RobotoCondensed.json", Enum.FontWeight.Bold)
			label.Parent = gui
			gui.Parent = part
		end
	end
	return part
end

local function toModel(name, b)
	local model = Instance.new("Model")
	model.Name = name
	local geometry = Instance.new("Folder")
	geometry.Name = "Geometry"
	geometry.Parent = model
	for _, p in b.parts do
		toPart(p).Parent = geometry
	end
	local markers = Instance.new("Folder")
	markers.Name = "Markers"
	markers.Parent = model
	for _, m in b.markers do
		local part = Instance.new("Part")
		part.Name = m.name
		part.Anchored = true
		part.CanCollide = false
		part.CanQuery = false
		part.CanTouch = false
		part.CastShadow = false
		part.Transparency = 1
		part.Size = Vector3.new(m.s[1], m.s[2], m.s[3])
		part.CFrame = CFrame.new(m.p[1], m.p[2], m.p[3]) * CFrame.Angles(0, math.rad(m.yaw), 0) * CFrame.Angles(math.rad(m.pitch or 0), 0, 0)
		part.Color = Color3.fromRGB(80, 200, 120)
		part:SetAttribute("Kind", m.kind)
		part.Parent = markers
	end
	return model
end

local function r2(n)
	return math.round(n * 100) / 100
end

local function toJson(b)
	local out, materials, index = {}, {}, {}
	for _, p in b.parts do
		if p.name ~= "Barrier" then
			if not index[p.m] then
				table.insert(materials, p.m)
				index[p.m] = #materials - 1
			end
			local row = { r2(p.s[1]), r2(p.s[2]), r2(p.s[3]), r2(p.p[1]), r2(p.p[2]), r2(p.p[3]), r2(p.r[1]), r2(p.r[2]), r2(p.r[3]), p.c[1] * 65536 + p.c[2] * 256 + p.c[3], index[p.m], r2(p.t), if p.sh == "Cylinder" then 1 else 0, if p.name == "Roof" then 1 elseif p.name == "Floor" then 2 else 0, if p.solid then 1 else 0 }
			table.insert(out, row)
		end
	end
	local zones, lights = {}, {}
	for _, m in b.markers do
		table.insert(zones, { m.name, r2(m.p[1]), r2(m.p[2]), r2(m.p[3]), r2(m.s[1]), r2(m.s[3]), m.yaw })
	end
	for _, p in b.parts do
		if p.light then
			table.insert(lights, { r2(p.p[1]), r2(p.p[2]), r2(p.p[3]), p.light[1], p.light[2], p.light[3][1] * 65536 + p.light[3][2] * 256 + p.light[3][3] })
		end
	end
	return { parts = out, materials = materials, marks = zones, lights = lights }
end

for _, dir in { "build", "../src/data" } do
	if not fs.isDir(dir) then
		fs.writeDir(dir)
	end
end

local maps = Instance.new("Folder")
maps.Name = "Maps"
local json = {}
for _, id in { "Sandstone", "Foundry", "Metro", "Harbor", "Polar", "Caravan", "Yard", "Depot", "Roadside", "District", "Airfield", "Village", "School", "Market", "Hospital", "Dacha", "Mall", "Plant", "Front", "Parking", "Rooftop", "Courtyard", "Boomer", "Brat", "Brigada", "Cottage", "Range" } do
	local b = MapSource[id]()
	toModel(id, b).Parent = maps
	json[id] = toJson(b)
	print(("%-10s %4d деталей, %3d ламп, %2d меток"):format(id, #b.parts, #json[id].lights, #b.markers))
end
fs.writeFile("build/Maps.rbxm", roblox.serializeModel({ maps }))
local lobby = MapSource.Lobby()
fs.writeFile("build/Lobby.rbxm", roblox.serializeModel({ toModel("Lobby", lobby) }))
json.Lobby = toJson(lobby)

-- Табличка, которую видно при открытии файла в Studio. При запуске игра её убирает.
do
	local model = Instance.new("Model")
	model.Name = "ReadMe"
	local function plate(size, cf, c, material)
		local part = Instance.new("Part")
		part.Anchored = true
		part.Size, part.CFrame, part.Color, part.Material = size, cf, color(c), Enum.Material[material]
		part.Parent = model
		return part
	end
	plate(Vector3.new(60, 1, 40), CFrame.new(0, -0.5, 0), { 92, 96, 92 }, "Concrete")
	local board = plate(Vector3.new(34, 15, 1), CFrame.new(0, 8.5, -8), { 34, 37, 35 }, "SmoothPlastic")
	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Back
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 30
	local label = Instance.new("TextLabel")
	label.Size = roblox.UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.TextSize = 50
	label.TextWrapped = true
	label.TextColor3 = color({ 233, 235, 226 })
	label.FontFace = roblox.Font.new("rbxasset://fonts/families/RobotoCondensed.json", Enum.FontWeight.Bold)
	label.Text = "ТОЧКА\nНажмите Play (F5) — игра сразу запустится с ботами.\nКарты: ServerStorage → Maps\nНастройки: ReplicatedStorage → Shared → Config\nОружие: ReplicatedStorage → Shared → Weapons"
	label.Parent = gui
	gui.Parent = board
	fs.writeFile("build/ReadMe.rbxm", roblox.serializeModel({ model }))
end
fs.writeFile("../src/data/maps.json", serde.encode("json", json))

-- Оружие для сайта: те же модули игры, выполненные в Lune
local env = {}
for k, v in roblox do
	env[k] = v
end
local cache = {}
local function load(name)
	if cache[name] then
		return cache[name]
	end
	local source = fs.readFile("src/shared/" .. name .. ".luau")
	local scope = table.clone(env)
	scope.script = { Parent = setmetatable({}, {
		__index = function(_, key)
			return key
		end,
	}) }
	scope.require = load
	cache[name] = luau.load(source, { debugName = name, environment = scope, injectGlobals = true })()
	return cache[name]
end
local Weapons, GunModels = load("Weapons"), load("GunModels")
local guns = {}
for _, team in { "T", "G" } do
	for cat = 1, 5 do
		for _, id in Weapons.Order[team][cat] do
			local def = Weapons.any(id)
			local row = { id = id, team = team, cat = cat, name = def.Name, price = def.Price, info = def.Info }
			if def.IsVest then
				row.vest = { def.Plate, def.Armor, def.Weight, def.Helm ~= nil }
			else
				row.class = def.Class
				row.stats = { def.Damage, def.Rpm, def.Mag, def.Reserve, def.Speed, def.Pen, def.Aim, def.Weight, def.Reload[1] }
				row.caliber = def.Caliber
				row.auto = def.Auto
				row.parts = {}
				local kind = def.Optic and def.Optic.Default and def.Optic.Kind or nil
				for _, p in GunModels.parts(id, kind) do
					local m = { p.cf:GetComponents() }
					for i, v in m do
						m[i] = math.round(v * 1000) / 1000
					end
					local c = p.color
					table.insert(row.parts, { { r2(p.size.X * 100) / 100, r2(p.size.Y * 100) / 100, r2(p.size.Z * 100) / 100 }, m, math.round(c.R * 255) * 65536 + math.round(c.G * 255) * 256 + math.round(c.B * 255), if p.shape == "Cylinder" then 1 else 0, p.transparency, p.material.Name })
				end
			end
			table.insert(guns, row)
		end
	end
end
fs.writeFile("../src/data/guns.json", serde.encode("json", guns))
print("Оружие:", #guns)
