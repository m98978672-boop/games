-- Builder: строит весь мир «Транспортного Тайкуна» в Roblox.
-- Модель игры та же, что в браузерной версии (data.js -> Catalog):
-- карта 6 городовscale studs = метры * 3.4, выставка техники ОТДЕЛЬНО
-- от карты (112 машин, 48 граждан R15, грузы, прицепы, колёса, аксессуары),
-- надстройки GameServer добавляют заказы/магазины/деньги.
local Catalog = require(game:GetService("ReplicatedStorage"):WaitForChild("TT_Shared"):WaitForChild("Catalog")) -- TT_REQUIRE_CATALOG

local Builder = {}
local S = 3.4 -- 1 метр (юнит браузерной карты) = 3.4 студий
local function U(x) return x * S end
local WS = game:GetService("Workspace")
local SSS = game:GetService("ServerScriptService")
local RS = game:GetService("ReplicatedStorage")

local function colr(hex)
	hex = tonumber(hex) or 0xffffff
	return Color3.fromRGB(bit32.extract(hex, 16, 8), bit32.extract(hex, 8, 8), bit32.extract(hex, 0, 8))
end
Builder.colr = colr

local function part(parent, name, size, cf, hex, material, opts)
	opts = opts or {}
	if opts.rot then cf = cf * opts.rot end
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = cf
	p.Color = colr(hex)
	p.Material = material or Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if opts.shape then p.Shape = opts.shape end
	p.Anchored = opts.anchored or false
	p.CanCollide = opts.collide ~= false
	p.CanQuery = opts.canQuery ~= false
	p.CanTouch = opts.touch or false
	p.Transparency = opts.transparency or 0
	p.Massless = opts.massless or false
	p.Parent = parent
	return p
end
local function box(parent, name, sx, sy, sz, x, y, z, hex, material, opts) -- размеры и позиция уже в студиях
	return part(parent, name, Vector3.new(sx, sy, sz), CFrame.new(x, y, z), hex, material, opts)
end
local function weld(rootPart, p)
	local w = Instance.new("WeldConstraint")
	w.Part0 = rootPart; w.Part1 = p; w.Parent = p
	return w
end
-- Motor6D с честной точкой вращения: jointCF — CFrame шарнира в пространстве модели
local function joint(name, p0, p1, jointCF)
	local j = Instance.new("Motor6D")
	j.Name = name; j.Part0 = p0; j.Part1 = p1
	j.C0 = p0.CFrame:Inverse() * jointCF
	j.C1 = p1.CFrame:Inverse() * jointCF
	j.Parent = p0
	return j
end
local function billboard(parentPart, text, wScale, hScale, textColor, yOff)
	local gui = Instance.new("BillboardGui")
	gui.Name = "Label"
	gui.Size = UDim2.fromScale(wScale, hScale)
	gui.StudsOffset = Vector3.new(0, yOff or 0, 0)
	gui.AlwaysOnTop = false
	gui.MaxDistance = 900
	local lbl = Instance.new("TextLabel")
	lbl.Size = UDim2.fromScale(1, 1)
	lbl.BackgroundTransparency = 0.45
	lbl.BackgroundColor3 = Color3.fromRGB(10, 16, 22)
	lbl.TextColor3 = textColor or Color3.new(1, 1, 1)
	lbl.Text = text
	lbl.Font = Enum.Font.GothamBold
	lbl.TextScaled = true
	lbl.TextStrokeTransparency = 0.4
	lbl.Parent = gui
	gui.Parent = parentPart
	return gui
end
local function findTemplate(name)
	local folder = SSS:FindFirstChild("TT_Templates")
	if folder then
		local t = folder:FindFirstChild(name)
		if t then return t end
	end
	local found = SSS:FindFirstChild(name, true)
	return found
end
local warnedTpl = {}
local function cloneTemplate(name, model)
	local t = findTemplate(name)
	if t then
		local c = t:Clone()
		c.Parent = model
		return c
	end
	if not warnedTpl[name] then
		warnedTpl[name] = true
		warn("[TT] Нет шаблона " .. name .. " в ServerScriptService/TT_Templates — используйте Rojo-проект или BUILD_IN_STUDIO.lua")
	end
	return nil
end
local function anchorAll(model)
	for _, d in ipairs(model:GetDescendants()) do
		if d:IsA("BasePart") then d.Anchored = true end
	end
end

-- Поставить модель на землю (groundY — высота поверхности, напр. верх подиума),
-- низ модели считается по bounding box. Модель ещё не в Workspace, стоит в origin.
function Builder.PivotOnGround(model, pos, rotY, groundY)
	local cf, sz = model:GetBoundingBox()
	local minY = cf.Position.Y - sz.Y / 2
	local primary = model.PrimaryPart
	local primaryY = primary and primary.Position.Y or cf.Position.Y
	model:PivotTo(CFrame.new(pos.X, primaryY + ((groundY or 0) - minY), pos.Z) * CFrame.Angles(0, rotY or 0, 0))
end

local CITIES = {}
for _, c in ipairs(Catalog.cities) do CITIES[c.id] = c end
local function cityPos(city) return Vector3.new(city.x * S, 0, city.z * S) end
Builder.cityPos = cityPos
Builder.Cities = CITIES
Builder.CityZones = {} -- [cityId] = Part зоны склада
Builder.GasZones = {} -- {Part}
Builder.RepairZones = {}
Builder.Plots = {} -- {pos=Vector3, slots={Vector3}}
Builder.DEPOT_CENTER = Vector3.new(-1080 * S, 0, 1180 * S)

-- ============================================================
-- МАШИНА (витринная anchored либо ездимая с VehicleDrive)
-- Модель повёрнута носом в -Z (как смотрит VehicleSeat).
-- ============================================================
function Builder.BuildVehicle(spec, opts)
	opts = opts or {}
	local driveable = opts.driveable or false
	local paint = opts.paint or spec.paint
	local wheelSpec = opts.wheelsId and Catalog.wheelsById and Catalog.wheelsById[opts.wheelsId] or nil
	if not wheelSpec and opts.wheelsId then
		for _, w in ipairs(Catalog.wheels) do if w.id == opts.wheelsId then wheelSpec = w end end
	end
	local acc = {}
	for _, id in ipairs(opts.accessories or {}) do acc[id] = true end

	local model = Instance.new("Model")
	model.Name = spec.id
	local L, W = U(spec.len), U(spec.wid)
	local rU = wheelSpec and math.clamp(0.22 + wheelSpec.size * 0.016, 0.34, 0.64) or (spec.cls == "truck" and 0.55 or (spec.cls == "gazelle" and 0.42 or 0.37))
	local r = U(rU)
	local tw = U(spec.cls == "truck" and 0.42 or 0.3)
	local rimHex = wheelSpec and wheelSpec.color or 0x9aa0a8
	local axleF = -(L / 2 - (L * 0.2 + U(0.7)))
	local axleR = (L / 2 - (L * 0.24 + U(0.7)))

	-- шасси — корень сборки
	local chassis = part(model, "Chassis", Vector3.new(W * 0.86, U(0.5), L * 0.98),
		CFrame.new(0, U(rU + 0.28), 0), 0x2b2f34, Enum.Material.Metal)

	-- колёса: передние — на рулевых шарнирах Steer*, все — на Spin*
	local function addWheel(name, x, z, front)
		local cf = CFrame.new(x, r, z)
		local wheel = part(model, "Wheel" .. name, Vector3.new(tw, r * 2, r * 2), cf,
			0x17181a, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Cylinder })
		local rim = part(model, "Rim" .. name, Vector3.new(tw + U(0.07), r * 1.1, r * 1.1), cf,
			rimHex, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(wheel, rim)
		local hub = part(model, "Hub" .. name, Vector3.new(tw + U(0.12), r * 0.42, r * 0.42), cf,
			0x3a3f45, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(wheel, hub)
		if front then
			local pivot = part(model, "SteerPivot" .. name, Vector3.new(U(0.3), U(0.3), U(0.3)), cf,
				0xffffff, Enum.Material.SmoothPlastic, { transparency = 1, collide = false, massless = true })
			joint("Steer" .. name, chassis, pivot, cf)
			joint("Spin" .. name, pivot, wheel, cf)
		else
			joint("Spin" .. name, chassis, wheel, cf)
		end
	end
	addWheel("FL", -W / 2 - U(0.05), axleF, true)
	addWheel("FR", W / 2 + U(0.05), axleF, true)
	addWheel("RL", -W / 2 - U(0.05), axleR, false)
	addWheel("RR", W / 2 + U(0.05), axleR, false)
	if spec.cls == "truck" then
		addWheel("R2L", -W / 2 - U(0.05), axleR + U(1.7), false)
		addWheel("R2R", W / 2 + U(0.05), axleR + U(1.7), false)
	end

	-- кузов и кабина по классам (перед — минус Z)
	local bodyY = U(rU + 0.32)
	local lowBody = box(model, "BodyLow", W, U(0.55), L, 0, bodyY + U(0.28), 0, paint, Enum.Material.SmoothPlastic)
	weld(chassis, lowBody)
	local function panel(name, sx, sy, sz, x, y, z, hex, mat, o)
		o = o or {}
		local p = part(model, name, Vector3.new(sx, sy, sz), CFrame.new(x, y, z), hex, mat or Enum.Material.SmoothPlastic, o)
		weld(chassis, p)
		return p
	end
	-- бамперы, фары, номер
	panel("BumperF", W * 0.96, U(0.42), U(0.22), 0, U(rU + 0.35), -L / 2 - U(0.02), 0x1d1f22, Enum.Material.Metal)
	panel("BumperR", W * 0.96, U(0.35), U(0.2), 0, U(rU + 0.32), L / 2 + U(0.02), 0x1d1f22, Enum.Material.Metal)
	panel("LightFL", U(0.5), U(0.22), U(0.1), -W * 0.32, U(rU + 0.62), -L / 2 - U(0.06), 0xfff6cf, Enum.Material.Neon, { collide = false })
	panel("LightFR", U(0.5), U(0.22), U(0.1), W * 0.32, U(rU + 0.62), -L / 2 - U(0.06), 0xfff6cf, Enum.Material.Neon, { collide = false })
	panel("LightRL", U(0.45), U(0.2), U(0.08), -W * 0.35, U(rU + 0.58), L / 2 + U(0.06), 0xd81414, Enum.Material.Neon, { collide = false })
	panel("LightRR", U(0.45), U(0.2), U(0.08), W * 0.35, U(rU + 0.58), L / 2 + U(0.06), 0xd81414, Enum.Material.Neon, { collide = false })
	panel("Plate", U(1.1), U(0.3), U(0.06), 0, U(rU + 0.45), L / 2 + U(0.14), 0xf2f3f4, Enum.Material.SmoothPlastic, { collide = false })

	local bedLocal
	local seatPos
	if spec.cls == "car" then
		panel("BodyUp", W * 0.92, U(0.5), L * 0.42, 0, U(rU + 0.85), L * 0.04, paint)
		panel("CabinGlass", W * 0.86, U(0.42), L * 0.36, 0, U(rU + 1.28), L * 0.05, 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		panel("Roof", W * 0.88, U(0.09), L * 0.34, 0, U(rU + 1.53), L * 0.05, paint)
		panel("Grille", W * 0.8, U(0.16), U(0.5), 0, U(rU + 0.72), -L / 2 + U(0.3), 0xd8dde2, Enum.Material.Metal)
		bedLocal = Vector3.new(0, U(rU + 0.6), 0)
		seatPos = Vector3.new(-W * 0.22, U(rU + 0.95), L * 0.08)
	elseif spec.cls == "pickup" then
		panel("Cab", W * 0.94, U(0.95), L * 0.44, 0, U(rU + 1.0), -L * 0.24, paint)
		panel("CabGlass", W * 0.88, U(0.5), L * 0.34, 0, U(rU + 1.45), -L * 0.26, 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		panel("CabRoof", W * 0.9, U(0.09), L * 0.32, 0, U(rU + 1.74), -L * 0.26, paint)
		panel("Grille", W * 0.8, U(0.18), U(0.5), 0, U(rU + 0.75), -L / 2 + U(0.28), 0xd8dde2, Enum.Material.Metal)
		panel("BedFloor", W * 0.92, U(0.14), L * 0.42, 0, U(rU + 0.62), L * 0.26, 0x1d1f22)
		panel("BedWallL", U(0.12), U(0.55), L * 0.42, -W * 0.46, U(rU + 0.9), L * 0.26, paint)
		panel("BedWallR", U(0.12), U(0.55), L * 0.42, W * 0.46, U(rU + 0.9), L * 0.26, paint)
		panel("Tailgate", W * 0.92, U(0.55), U(0.12), 0, U(rU + 0.9), L * 0.47, paint)
		bedLocal = Vector3.new(0, U(rU + 0.7), L * 0.26)
		seatPos = Vector3.new(-W * 0.22, U(rU + 1.05), -L * 0.22)
	elseif spec.cls == "gazelle" then
		panel("Cab", W * 0.94, U(1.0), L * 0.3, 0, U(rU + 1.05), -L * 0.33, paint)
		panel("CabGlass", W * 0.88, U(0.55), L * 0.2, 0, U(rU + 1.62), -L * 0.37, 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		panel("CabRoof", W * 0.92, U(0.1), L * 0.26, 0, U(rU + 1.92), -L * 0.33, paint)
		local idx = tonumber(spec.id:match("_(%d+)$")) or 1
		if idx % 2 == 1 then
			panel("VanBox", W * 0.98, U(spec.hgt - 0.4), L * 0.6, 0, U(rU + 0.6) + U(spec.hgt - 0.4) / 2, L * 0.16, paint)
			panel("VanStripe", W, U(0.3), L * 0.6, 0, U(rU + 0.85), L * 0.16, 0xf2f3f4)
		else
			panel("Deck", W * 0.94, U(0.16), L * 0.56, 0, U(rU + 0.66), L * 0.18, 0x2b2f34, Enum.Material.Metal)
			for _, s in ipairs({ -1, 1 }) do
				for i = 0, 2 do
					panel("BoardSide", U(0.1), U(0.22), L * 0.54, s * W * 0.47, U(rU + 0.95) + i * U(0.3), L * 0.18, paint)
				end
			end
		end
		bedLocal = Vector3.new(0, U(rU + 0.78), L * 0.16)
		seatPos = Vector3.new(-W * 0.22, U(rU + 1.1), -L * 0.3)
	else -- truck
		local cabZ = -(L / 2 - U(1.35))
		panel("Cab", W * 0.96, U(1.65), U(2.1), 0, U(rU + 1.25), cabZ, paint)
		panel("CabGlass", W * 0.9, U(0.62), U(0.9), 0, U(rU + 1.72), cabZ - U(0.75), 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		panel("Grille", W * 0.9, U(0.55), U(1.0), 0, U(rU + 0.72), cabZ - U(1.06), 0xd8dde2, Enum.Material.Metal)
		panel("CabRoof", W * 0.92, U(0.12), U(1.7), 0, U(rU + 2.12), cabZ, paint)
		panel("Deflector", W * 0.9, U(1.5), U(0.12), 0, U(rU + 2.5), cabZ + U(1.05), paint, Enum.Material.SmoothPlastic, { rot = CFrame.Angles(0.35, 0, 0) })
		panel("MirrorL", U(0.08), U(0.5), U(0.3), -W / 2 - U(0.28), U(rU + 1.8), cabZ - U(0.9), 0x1d1f22, Enum.Material.Metal, { collide = false })
		panel("MirrorR", U(0.08), U(0.5), U(0.3), W / 2 + U(0.28), U(rU + 1.8), cabZ - U(0.9), 0x1d1f22, Enum.Material.Metal, { collide = false })
		local tank = part(model, "FuelTank", Vector3.new(U(1.8), U(0.84), U(0.84)),
			CFrame.new(-W / 2 + U(0.35), U(rU + 0.45), cabZ + U(1.6)) * CFrame.Angles(0, math.rad(90), 0),
			0xd8dde2, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(chassis, tank)
		local stack = part(model, "Exhaust", Vector3.new(U(2.6), U(0.22), U(0.22)),
			CFrame.new(W / 2 - U(0.2), U(rU + 1.9), cabZ + U(1.15)) * CFrame.Angles(0, 0, math.rad(90)),
			0xd8dde2, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(chassis, stack)
		local idx = tonumber(spec.id:match("_(%d+)$")) or 1
		local deckZ, deckLen = L * 0.2, L * 0.52
		if idx % 3 == 0 then
			panel("Deck", W * 0.96, U(0.18), deckLen, 0, U(rU + 0.85), deckZ, 0x2b2f34, Enum.Material.Metal)
			for _, s in ipairs({ -1, 1 }) do
				for i = 0, 2 do
					panel("DeckBoard", U(0.1), U(0.22), deckLen, s * W * 0.48, U(rU + 1.2) + i * U(0.32), deckZ, paint)
				end
			end
			panel("DeckBack", W * 0.96, U(0.9), U(0.12), 0, U(rU + 1.3), deckZ + deckLen / 2, paint)
		elseif idx % 3 == 1 then
			panel("Box", W * 0.98, U(2.1), deckLen, 0, U(rU + 1.95), deckZ, paint)
			panel("BoxStripe", W, U(0.35), deckLen, 0, U(rU + 1.15), deckZ, 0xf2f3f4)
		else
			panel("Tipper", W * 0.94, U(1.15), deckLen, 0, U(rU + 1.5), deckZ, 0xe07b39, Enum.Material.Metal)
		end
		bedLocal = Vector3.new(0, U(rU + 0.98), deckZ)
		seatPos = Vector3.new(-W * 0.22, U(rU + 1.35), cabZ + U(0.3))
	end

	-- аксессуары (визуал)
	if acc.ac_bullbar or acc.ac_lights then
		panel("BullbarTop", W * 0.7, U(0.14), U(0.14), 0, U(rU + 0.95), -L / 2 - U(0.42), 0xd8dde2, Enum.Material.Metal, { collide = false })
		panel("BullbarBot", W * 0.7, U(0.14), U(0.14), 0, U(rU + 0.45), -L / 2 - U(0.42), 0xd8dde2, Enum.Material.Metal, { collide = false })
		panel("BullbarL", U(0.14), U(0.8), U(0.14), -W * 0.34, U(rU + 0.7), -L / 2 - U(0.42), 0xd8dde2, Enum.Material.Metal, { collide = false })
		panel("BullbarR", U(0.14), U(0.8), U(0.14), W * 0.34, U(rU + 0.7), -L / 2 - U(0.42), 0xd8dde2, Enum.Material.Metal, { collide = false })
	end
	if acc.ac_lights then
		panel("AuxLightL", U(0.34), U(0.34), U(0.22), -W * 0.22, U(rU + 1.35), -L / 2 - U(0.3), 0xfff6cf, Enum.Material.Neon, { collide = false })
		panel("AuxLightR", U(0.34), U(0.34), U(0.22), W * 0.22, U(rU + 1.35), -L / 2 - U(0.3), 0xfff6cf, Enum.Material.Neon, { collide = false })
	end
	if acc.ac_winch then panel("Winch", U(0.9), U(0.4), U(0.4), 0, U(rU + 0.5), -L / 2 - U(0.3), 0x22252a, Enum.Material.Metal) end
	if acc.ac_hitch then panel("Hitch", U(0.5), U(0.3), U(0.6), 0, U(rU + 0.4), L / 2 + U(0.3), 0x22252a, Enum.Material.Metal) end
	if acc.ac_roofbox then panel("RoofBox", W * 0.6, U(0.42), L * 0.3, 0, U(spec.hgt) + U(0.3), spec.cls == "car" and 0 or -L * 0.2, 0x1d1f22) end
	if acc.ac_beacon then panel("Beacon", U(0.32), U(0.3), U(0.32), 0, U(spec.hgt) + U(0.3), spec.cls == "truck" and -(L / 2 - U(1.35)) or -L * 0.2, 0xff9a1c, Enum.Material.Neon, { collide = false }) end
	if acc.ac_snorkel and spec.cls ~= "gazelle" then panel("Snorkel", U(0.18), U(1.3), U(0.18), W / 2 + U(0.08), U(rU + 1.7), spec.cls == "truck" and -(L / 2 - U(0.6)) or -L * 0.42, 0x1d1f22, Enum.Material.SmoothPlastic, { collide = false }) end
	if acc.ac_spoiler and (spec.cls == "car" or spec.cls == "pickup") then
		panel("Spoiler", W * 0.8, U(0.1), U(0.5), 0, U(rU + 1.45), L / 2 - U(0.35), 0x1d1f22, Enum.Material.SmoothPlastic, { collide = false })
	end
	if acc.ac_mudflaps then
		panel("MudL", W * 0.24, U(0.5), U(0.08), -W * 0.4, U(rU * 0.7), axleR + r + U(0.2), 0x1d1f22, Enum.Material.SmoothPlastic, { collide = false })
		panel("MudR", W * 0.24, U(0.5), U(0.08), W * 0.4, U(rU * 0.7), axleR + r + U(0.2), 0x1d1f22, Enum.Material.SmoothPlastic, { collide = false })
	end
	if acc.ac_tank then
		local at = part(model, "ExtraTank", Vector3.new(U(1.4), U(0.72), U(0.72)),
			CFrame.new(W / 2 - U(0.1), U(rU + 0.3), 0) * CFrame.Angles(0, math.rad(90), 0),
			0xd8dde2, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(chassis, at)
	end
	if acc.ac_decals then
		panel("DecalL", U(0.06), U(0.3), L * 0.7, -W / 2 - U(0.03), U(rU + 0.95), -L * 0.08, 0xf2b544, Enum.Material.SmoothPlastic, { collide = false })
		panel("DecalR", U(0.06), U(0.3), L * 0.7, W / 2 + U(0.03), U(rU + 0.95), -L * 0.08, 0xf2b544, Enum.Material.SmoothPlastic, { collide = false })
	end
	if acc.ac_rack and spec.cls == "pickup" then
		panel("Rack1", W * 0.9, U(0.1), U(0.18), 0, U(rU + 1.55), L * 0.12, 0xd8dde2, Enum.Material.Metal, { collide = false })
		panel("Rack2", W * 0.9, U(0.1), U(0.18), 0, U(rU + 1.55), L * 0.42, 0xd8dde2, Enum.Material.Metal, { collide = false })
	end

	-- водительское сиденье
	local seatPart = Instance.new("VehicleSeat")
	seatPart.Name = "DriveSeat"
	seatPart.Size = Vector3.new(U(1.1), U(0.5), U(1.1))
	seatPart.CFrame = CFrame.new(seatPos)
	seatPart.Color = colr(0x3a3f45)
	seatPart.Material = Enum.Material.SmoothPlastic
	seatPart.CanCollide = false
	seatPart.MaxSpeed = 0 -- движение ведёт VehicleDrive, не штатный мотор сиденья
	seatPart.Torque = 0
	seatPart.Parent = model
	weld(chassis, seatPart)

	-- атрибуты для VehicleDrive и GameServer
	chassis:SetAttribute("TT_SpecId", spec.id)
	chassis:SetAttribute("TT_TopSpeed", spec.top * S / 3.6)
	chassis:SetAttribute("TT_Accel", spec.accel * 15)
	chassis:SetAttribute("TT_Cons", spec.cons)
	chassis:SetAttribute("TT_Tank", spec.tank)
	chassis:SetAttribute("TT_Fuel", opts.fuel or spec.tank * 0.6)
	chassis:SetAttribute("TT_Damage", opts.damage or 0)
	chassis:SetAttribute("TT_WheelR", r)
	chassis:SetAttribute("TT_BedLocal", bedLocal)
	chassis:SetAttribute("TT_HitchLocal", Vector3.new(0, U(rU + 0.35), L / 2 + U(0.9)))
	chassis:SetAttribute("TT_Driving", driveable)
	model:SetAttribute("TT_SpecId", spec.id)
	model:SetAttribute("TT_Paint", paint)

	model.PrimaryPart = chassis
	if driveable then
		cloneTemplate("VehicleDrive", model)
	else
		-- выставочная машина: всё anchored, скрипт езды не нужен
		seatPart.MaxSpeed = 0
		anchorAll(model)
	end
	return model
end

-- ============================================================
-- ПРИЦЕП (перед (дышло) — минус Z, как у тягача)
-- ============================================================
function Builder.BuildTrailer(tr, opts)
	opts = opts or {}
	local model = Instance.new("Model")
	model.Name = tr.id
	local L, W = U(tr.len), U(2.5)
	local r = U(0.48)
	local root = part(model, "TrailerRoot", Vector3.new(W, U(0.35), L), CFrame.new(0, U(0.65), 0), 0x2b2f34, Enum.Material.Metal)
	local function wheelAt(x, z, name)
		local cf = CFrame.new(x, r, z)
		local w = part(model, "Wheel" .. name, Vector3.new(U(0.4), r * 2, r * 2), cf, 0x17181a, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Cylinder })
		local rim = part(model, "Rim" .. name, Vector3.new(U(0.47), r * 1.1, r * 1.1), cf, 0x9aa0a8, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(w, rim)
		joint("Spin" .. name, root, w, cf)
	end
	wheelAt(-W / 2 - U(0.1), L * 0.22, "L1"); wheelAt(W / 2 + U(0.1), L * 0.22, "R1")
	wheelAt(-W / 2 - U(0.1), L * 0.38, "L2"); wheelAt(W / 2 + U(0.1), L * 0.38, "R2")
	local function panel(name, sx, sy, sz, x, y, z, hex, mat, o)
		local p = part(model, name, Vector3.new(sx, sy, sz), CFrame.new(x, y, z), hex, mat or Enum.Material.SmoothPlastic, o)
		weld(root, p); return p
	end
	panel("Drawbar", U(0.4), U(0.25), U(2.4), 0, U(0.75), -L / 2 - U(1.0), 0x2b2f34, Enum.Material.Metal)
	panel("HitchCup", U(0.5), U(0.4), U(0.5), 0, U(0.85), -L / 2 - U(2.0), 0xd8dde2, Enum.Material.Metal)
	panel("LightL", U(0.5), U(0.2), U(0.1), -W * 0.4, U(0.95), L / 2 + U(0.05), 0xd81414, Enum.Material.Neon, { collide = false })
	panel("LightR", U(0.5), U(0.2), U(0.1), W * 0.4, U(0.95), L / 2 + U(0.05), 0xd81414, Enum.Material.Neon, { collide = false })
	local bedY = U(0.85)
	if tr.id == "tr_tent" then
		panel("Tent", W, U(2.3), L * 0.82, 0, U(2.0), L * 0.05, tr.color, Enum.Material.Fabric)
		local top = part(model, "TentTop", Vector3.new(L * 0.82, U(2.5), U(2.5)),
			CFrame.new(0, U(3.0), L * 0.05) * CFrame.Angles(0, math.rad(90), 0), tr.color, Enum.Material.Fabric, { shape = Enum.PartType.Cylinder })
		weld(root, top)
	elseif tr.id == "tr_fridge" then
		panel("Fridge", W, U(2.5), L * 0.84, 0, U(2.05), L * 0.05, 0xf2f3f4)
		panel("FridgeUnit", U(1.6), U(1.2), U(0.5), 0, U(2.1), -L * 0.42, 0x9fd8e8, Enum.Material.Metal)
	elseif tr.id == "tr_tank" then
		local t = part(model, "Tank", Vector3.new(L * 0.8, U(2.5), U(2.5)),
			CFrame.new(0, U(2.0), L * 0.05) * CFrame.Angles(0, math.rad(90), 0), tr.color, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(root, t)
		panel("TankCap", U(1.0), U(0.5), U(1.0), 0, U(3.3), L * 0.05, 0xd8dde2, Enum.Material.Metal)
	elseif tr.id == "tr_cont" then
		panel("Container", U(2.45), U(2.5), L * 0.9, 0, U(2.05), L * 0.05, 0xc7512c, Enum.Material.Metal)
	elseif tr.id == "tr_logs" then
		panel("StakeL", U(0.18), U(1.6), L * 0.85, -W / 2 + U(0.15), U(1.6), L * 0.05, 0x2b2f34, Enum.Material.Metal)
		panel("StakeR", U(0.18), U(1.6), L * 0.85, W / 2 - U(0.15), U(1.6), L * 0.05, 0x2b2f34, Enum.Material.Metal)
	elseif tr.id == "tr_car" then
		panel("DeckLow", W, U(0.25), L * 0.9, 0, U(1.1), L * 0.05, tr.color, Enum.Material.Metal)
		panel("DeckUp", W, U(0.25), L * 0.9, 0, U(2.3), L * 0.05, tr.color, Enum.Material.Metal)
		for _, sx in ipairs({ -1, 1 }) do
			panel("PostF", U(0.18), U(1.3), U(0.18), sx * (W / 2 - U(0.2)), U(1.7), -L * 0.3, 0x2b2f34, Enum.Material.Metal)
			panel("PostR", U(0.18), U(1.3), U(0.18), sx * (W / 2 - U(0.2)), U(1.7), L * 0.35, 0x2b2f34, Enum.Material.Metal)
		end
		bedY = U(2.45)
	elseif tr.id == "tr_lowbed" then
		panel("LowDeck", W, U(0.3), L * 0.92, 0, U(0.55), L * 0.05, 0x22252a, Enum.Material.Metal)
		bedY = U(0.75)
	elseif tr.id == "tr_dump" then
		panel("DumpBox", W, U(1.5), L * 0.84, 0, U(1.6), L * 0.05, tr.color, Enum.Material.Metal)
	elseif tr.id == "tr_grain" then
		panel("GrainBox", W, U(1.7), L * 0.84, 0, U(1.7), L * 0.05, tr.color, Enum.Material.Metal)
		panel("GrainTop", W * 0.8, U(0.2), L * 0.7, 0, U(2.6), L * 0.05, 0x1d1f22)
	elseif tr.id == "tr_panel" then
		panel("FrameL", U(0.2), U(2.4), L * 0.8, -U(0.7), U(1.9), L * 0.05, 0x2b2f34, Enum.Material.Metal, { rot = CFrame.Angles(0, 0, 0.5) })
		panel("FrameR", U(0.2), U(2.4), L * 0.8, U(0.7), U(1.9), L * 0.05, 0x2b2f34, Enum.Material.Metal, { rot = CFrame.Angles(0, 0, -0.5) })
	elseif tr.id == "tr_pipes" then
		panel("CradleL", U(0.18), U(1.1), L * 0.85, -W / 2 + U(0.15), U(1.4), L * 0.05, 0x2b2f34, Enum.Material.Metal)
		panel("CradleR", U(0.18), U(1.1), L * 0.85, W / 2 - U(0.15), U(1.4), L * 0.05, 0x2b2f34, Enum.Material.Metal)
	else
		panel("FlatBox", W, U(1.1), L * 0.84, 0, U(1.4), L * 0.05, tr.color, Enum.Material.Metal)
	end
	root:SetAttribute("TT_HalfLen", L / 2)
	root:SetAttribute("TT_BedLocal", Vector3.new(0, bedY, L * 0.05))
	model.PrimaryPart = root
	model:SetAttribute("TT_TrailerId", tr.id)
	cloneTemplate("TrailerTow", model)
	if opts.display then anchorAll(model) end
	return model
end

-- ============================================================
-- ГРУЗ (корень — палета CargoRoot, низ модели на y=0)
-- ============================================================
function Builder.BuildCargo(cargo)
	local model = Instance.new("Model")
	model.Name = "Cargo_" .. cargo.id
	local r = part(model, "CargoRoot", Vector3.new(U(2.3), U(0.3), U(3.6)), CFrame.new(0, U(0.15), 0), 0x8a6b45, Enum.Material.Wood)
	local function panel(name, sx, sy, sz, x, y, z, hex, mat, o)
		local p = part(model, name, Vector3.new(sx, sy, sz), CFrame.new(x, y, z), hex, mat or Enum.Material.SmoothPlastic, o)
		weld(r, p); return p
	end
	local function cyl(name, d, len, x, y, z, hex, mat, rotY, rotZ)
		local p = part(model, name, Vector3.new(len, d, d), CFrame.new(x, y, z) * CFrame.Angles(rotY or 0, 0, rotZ or 0),
			hex, mat or Enum.Material.SmoothPlastic, { shape = Enum.PartType.Cylinder })
		weld(r, p); return p
	end
	local kind = cargo.kind
	if kind == "container" then
		panel("Cont", U(2.3), U(2.3), U(4.6), 0, U(1.45), 0, cargo.color, Enum.Material.Metal)
		for i = -1, 1 do panel("ContDoor", U(2.0), U(2.0), U(0.15), 0, U(1.45), i * U(1.6), 0x22252a, Enum.Material.Metal, { collide = false }) end
	elseif kind == "crates" or kind == "furniture" or kind == "food" or kind == "electronics" then
		local base = kind == "electronics" and 0x2e3a46 or (kind == "food" and 0xeef2ee or 0xc8a165)
		for i = 0, 5 do
			panel("Crate", U(0.95), U(0.8), U(0.95), U(-0.55 + (i % 2) * 1.1), U(0.7 + math.floor(i / 2) * 0.82), U(-0.9 + (i % 3) * 0.9), i % 2 == 0 and base or cargo.color, Enum.Material.Wood)
		end
		if kind == "food" then panel("FoodStripe", U(2.3), U(0.3), U(2.6), 0, U(1.3), 0, 0x57d977, Enum.Material.SmoothPlastic, { collide = false }) end
		if kind == "electronics" then panel("ServerStripe", U(2.3), U(0.25), U(2.6), 0, U(1.2), 0, 0x7cc7ff, Enum.Material.Neon, { collide = false }) end
	elseif kind == "barrels" then
		for i = 0, 5 do cyl("Barrel", U(0.84), U(1.15), U(-0.7 + (i % 3) * 0.7), U(0.88), U(-0.9 + math.floor(i / 3) * 1.5), i % 2 == 0 and cargo.color or 0x2b5fb3, Enum.Material.Metal, 0, math.rad(90)) end
	elseif kind == "pipes" then
		for i = 0, 4 do cyl("Pipe", U(0.6), U(4.4), U(-0.7 + (i % 3) * 0.7), U(0.6 + math.floor(i / 3) * 0.55), 0, 0xd8dde2, Enum.Material.Metal, math.rad(90), 0) end
	elseif kind == "logs" then
		for i = 0, 4 do cyl("Log", U(0.68), U(4.6), U(-0.75 + (i % 3) * 0.75), U(0.64 + math.floor(i / 3) * 0.6), 0, 0x8a6b45, Enum.Material.Wood, math.rad(90), 0) end
	elseif kind == "blocks" or kind == "concrete" then
		for i = 0, 7 do panel("Block", U(1.0), U(0.5), U(1.6), U(-0.55 + (i % 2) * 1.1), U(0.55 + math.floor(i / 2) * 0.52), U(-0.9 + (i % 4) * 0.55), 0xb8bcc0, Enum.Material.Concrete) end
		if kind == "concrete" then panel("Slab", U(2.2), U(0.25), U(3.4), 0, U(2.4), 0, 0xc4c8cc, Enum.Material.Concrete) end
	elseif kind == "boards" then
		for i = 0, 5 do panel("Board", U(2.2), U(0.22), U(3.8), 0, U(0.42 + i * 0.24), 0, i % 2 == 0 and 0xd8b078 or 0xc8a165, Enum.Material.Wood) end
	elseif kind == "tanks" or kind == "fuel" then
		cyl("Tank", U(1.9), U(3.8), 0, U(1.4), 0, kind == "fuel" and 0xd8432b or 0xf2f3f4, Enum.Material.Metal, math.rad(90), 0)
		panel("TankBase", U(2.0), U(0.5), U(3.4), 0, U(0.55), 0, 0x2b2f34, Enum.Material.Metal)
		cyl("TankCap", U(0.7), U(0.4), 0, U(2.5), U(-0.8), 0xd8dde2, Enum.Material.Metal, 0, math.rad(90))
	elseif kind == "car" then
		panel("MiniBody", U(1.9), U(0.62), U(4.4), 0, U(0.85), 0, cargo.color)
		panel("MiniCabin", U(1.7), U(0.5), U(2.0), 0, U(1.4), U(0.2), 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		for _, px in ipairs({ -1, 1 }) do for _, pz in ipairs({ -1, 1 }) do
			cyl("MiniWheel", U(0.66), U(0.28), px * U(0.95), U(0.33), pz * U(1.45), 0x17181a, Enum.Material.SmoothPlastic, 0, 0)
		end end
	elseif kind == "grain" then
		panel("Bunker", U(2.3), U(0.9), U(4.2), 0, U(0.75), 0, cargo.color, Enum.Material.Metal)
		local mound = part(model, "Mound", Vector3.new(U(2.2), U(1.0), U(3.6)), CFrame.new(0, U(1.5), 0), 0xe3c878, Enum.Material.Sand, { shape = Enum.PartType.Ball })
		weld(r, mound)
	elseif kind == "metal" then
		panel("MetalBase", U(2.2), U(0.4), U(3.6), 0, U(0.5), 0, 0x2b2f34, Enum.Material.Metal)
		cyl("Roll1", U(1.7), U(1.8), U(-0.4), U(1.35), U(-0.8), 0xd8dde2, Enum.Material.Metal, 0, 0)
		cyl("Roll2", U(1.7), U(1.8), U(-0.4), U(1.35), U(1.1), 0xd8dde2, Enum.Material.Metal, 0, 0)
	elseif kind == "tires" then
		for i = 0, 4 do
			local x = U(-0.55 + (i % 2) * 1.1)
			cyl("Tire", U(1.1), U(0.5), x, U(0.55 + math.floor(i / 2) * 0.55), 0, 0x17181a, Enum.Material.SmoothPlastic, 0, 0)
			cyl("TireHole", U(0.55), U(0.54), x, U(0.55 + math.floor(i / 2) * 0.55), 0, 0x2b2f34, Enum.Material.SmoothPlastic, 0, 0)
		end
	elseif kind == "glass" then
		panel("GlassPane", U(2.2), U(2.0), U(0.18), 0, U(1.3), 0, 0xa8d8e8, Enum.Material.Glass, { transparency = 0.45 })
		panel("GlassFrameB", U(2.4), U(0.25), U(0.5), 0, U(0.42), 0, 0x6b4a2f, Enum.Material.Wood)
		panel("GlassFrameT", U(2.4), U(0.25), U(0.5), 0, U(2.25), 0, 0x6b4a2f, Enum.Material.Wood)
	elseif kind == "machinery" then
		panel("Machine", U(2.1), U(1.7), U(3.2), 0, U(1.15), 0, cargo.color, Enum.Material.Metal)
		cyl("MachineTop", U(0.8), U(2.4), 0, U(2.3), 0, 0xd8dde2, Enum.Material.Metal, math.rad(90), 0)
		panel("MachineBox", U(1.2), U(0.7), U(1.2), 0, U(2.3), U(0.8), 0x2b2f34, Enum.Material.Metal)
	else -- small
		panel("Small1", U(1.5), U(0.9), U(2.2), 0, U(0.75), 0, cargo.color)
		panel("Small2", U(1.1), U(0.7), U(1.4), U(0.15), U(1.55), U(-0.2), 0xd8d3c5)
	end
	model.PrimaryPart = r
	model:SetAttribute("TT_CargoId", cargo.id)
	model:SetAttribute("TT_CargoKind", kind)
	return model
end

-- ============================================================
-- ГРАЖДАНИН R15 (честные Motor6D-имена и точки вращения)
-- ============================================================
function Builder.BuildCitizen(spec, opts)
	opts = opts or {}
	local hs = spec.height or 1
	local model = Instance.new("Model")
	model.Name = spec.id
	local function P(name, sx, sy, sz, x, y, z, hex, mat, o)
		o = o or {}
		local p = part(model, name, Vector3.new(sx * hs, sy * hs, sz * hs), CFrame.new(x * hs, y * hs, z * hs), hex, mat or Enum.Material.SmoothPlastic, o)
		return p
	end
	local function J(name, p0, p1, jx, jy, jz)
		joint(name, p0, p1, CFrame.new(jx * hs, jy * hs, jz * hs))
	end
	-- ноги (перед — минус Z, стопа вперёд)
	local parts = {}
	for _, side in ipairs({ { "Left", -1 }, { "Right", 1 } }) do
		local sName, sgn = side[1], side[2]
		local x = sgn * 0.5
		parts[sName .. "Foot"] = P(sName .. "Foot", 1, 0.6, 1.4, x, 0.3, -0.15, spec.shoes)
		parts[sName .. "LowerLeg"] = P(sName .. "LowerLeg", 1, 1, 1, x, 1.1, 0, spec.pants)
		parts[sName .. "UpperLeg"] = P(sName .. "UpperLeg", 1, 1, 1, x, 2.1, 0, spec.pants)
	end
	parts.LowerTorso = P("LowerTorso", 2, 1, 1, 0, 3.1, 0, spec.pants)
	parts.UpperTorso = P("UpperTorso", 2, 1, 1, 0, 4.1, 0, spec.shirt)
	for _, side in ipairs({ { "Left", -1 }, { "Right", 1 } }) do
		local sName, sgn = side[1], side[2]
		local x = sgn * 1.5
		parts[sName .. "UpperArm"] = P(sName .. "UpperArm", 1, 1, 1, x, 4.1, 0, spec.shirt)
		parts[sName .. "LowerArm"] = P(sName .. "LowerArm", 1, 1, 1, x, 3.1, 0, spec.skin)
		parts[sName .. "Hand"] = P(sName .. "Hand", 1, 1, 1, x, 2.1, 0, spec.skin)
	end
	parts.Head = P("Head", 1.2, 1.2, 1.2, 0, 5.3, 0, spec.skin)
	local hrp = P("HumanoidRootPart", 2, 2, 1, 0, 3.1, 0, 0xffffff, Enum.Material.SmoothPlastic, { transparency = 1, collide = false })
	-- лицо: глаза и рот на передней грани (-Z)
	for _, sx in ipairs({ -0.28, 0.28 }) do
		local eye = P("Eye", 0.14, 0.18, 0.05, sx, 5.42, -0.61, 0x17181a, Enum.Material.SmoothPlastic, { collide = false, massless = true })
		weld(parts.Head, eye)
	end
	local mouth = P("Mouth", 0.4, 0.08, 0.05, 0, 5.05, -0.61, 0x17181a, Enum.Material.SmoothPlastic, { collide = false, massless = true })
	weld(parts.Head, mouth)
	-- волосы / головные уборы
	if spec.hairStyle == "hair" or spec.hairStyle == "bun" then
		local hair = P("Hair", 1.3, 0.4, 1.3, 0, 5.95, 0.05, spec.hairColor, Enum.Material.SmoothPlastic, { collide = false, massless = true })
		weld(parts.Head, hair)
		local back = P("HairBack", 1.3, 0.8, 0.25, 0, 5.6, 0.55, spec.hairColor, Enum.Material.SmoothPlastic, { collide = false, massless = true })
		weld(parts.Head, back)
		if spec.hairStyle == "bun" then
			local bun = part(model, "Bun", Vector3.new(0.45 * hs, 0.45 * hs, 0.45 * hs), CFrame.new(0, 6.25 * hs, 0.45 * hs), spec.hairColor, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Ball, collide = false, massless = true })
			weld(parts.Head, bun)
		end
	end
	if spec.hat == "cap" then
		local capHex = spec.role == "Полицейский" and 0x27435e or spec.shirt
		local cap = part(model, "Cap", Vector3.new(0.5 * hs, 1.35 * hs, 1.35 * hs), CFrame.new(0, 6.0 * hs, 0) * CFrame.Angles(0, 0, math.rad(90)), capHex, Enum.Material.Fabric, { shape = Enum.PartType.Cylinder, collide = false, massless = true })
		weld(parts.Head, cap)
		local brim = P("CapBrim", 0.9, 0.12, 0.7, 0, 5.88, -0.85, capHex, Enum.Material.Fabric, { collide = false, massless = true })
		weld(parts.Head, brim)
	elseif spec.hat == "hardhat" then
		local dome = part(model, "Hardhat", Vector3.new(1.5 * hs, 0.85 * hs, 1.5 * hs), CFrame.new(0, 5.95 * hs, 0), 0xf2b544, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Ball, collide = false, massless = true })
		weld(parts.Head, dome)
		local brim = part(model, "HardhatBrim", Vector3.new(0.14 * hs, 1.7 * hs, 1.7 * hs), CFrame.new(0, 5.82 * hs, 0) * CFrame.Angles(0, 0, math.rad(90)), 0xf2b544, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Cylinder, collide = false, massless = true })
		weld(parts.Head, brim)
	end
	if spec.role == "Грузчик" or spec.role == "Строитель" or spec.role == "Портовый рабочий" then
		local vest = P("Vest", 2.04, 0.45, 1.04, 0, 4.25, 0, 0xd8e8f0, Enum.Material.Neon, { collide = false, massless = true, transparency = 0.25 })
		weld(parts.UpperTorso, vest)
	end
	-- суставы R15
	J("Root", hrp, parts.LowerTorso, 0, 3.1, 0)
	J("Waist", parts.LowerTorso, parts.UpperTorso, 0, 3.6, 0)
	J("Neck", parts.UpperTorso, parts.Head, 0, 4.6, 0)
	for _, side in ipairs({ { "Left", -1 }, { "Right", 1 } }) do
		local sName, sgn = side[1], side[2]
		local x = sgn * 1.5
		J(sName .. "Shoulder", parts.UpperTorso, parts[sName .. "UpperArm"], x, 4.6, 0)
		J(sName .. "Elbow", parts[sName .. "UpperArm"], parts[sName .. "LowerArm"], x, 3.6, 0)
		J(sName .. "Wrist", parts[sName .. "LowerArm"], parts[sName .. "Hand"], x, 2.6, 0)
		local lx = sgn * 0.5
		J(sName .. "Hip", parts.LowerTorso, parts[sName .. "UpperLeg"], lx, 2.6, 0)
		J(sName .. "Knee", parts[sName .. "UpperLeg"], parts[sName .. "LowerLeg"], lx, 1.6, 0)
		J(sName .. "Ankle", parts[sName .. "LowerLeg"], parts[sName .. "Foot"], lx, 0.6, 0)
	end
	local hum = Instance.new("Humanoid")
	hum.RigType = Enum.HumanoidRigType.R15
	hum.DisplayName = spec.name
	hum.NameDisplayDistance = 70
	hum.HipHeight = 2.7 * hs
	hum.WalkSpeed = 8
	hum.Parent = model
	local num = tonumber(spec.id:match("(%d+)$")) or 1
	hrp:SetAttribute("TT_Static", opts.static or false)
	hrp:SetAttribute("TT_WalkSpeed", 6 + (num % 5))
	model:SetAttribute("TT_CitizenId", spec.id)
	model.PrimaryPart = hrp
	cloneTemplate("CitizenAnim", model)
	return model
end

-- ============================================================
-- КАРТА И ВЫСТАВКА
-- ============================================================
local function roadDistStuds(x, z)
	for _, pair in ipairs(Catalog.roads) do
		local A, B = CITIES[pair[1]], CITIES[pair[2]]
		local ax, az, bx, bz = A.x * S, A.z * S, B.x * S, B.z * S
		local dx, dz = bx - ax, bz - az
		local L2 = dx * dx + dz * dz
		local t = math.clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1)
		local d = math.sqrt((x - (ax + dx * t)) ^ 2 + (z - (az + dz * t)) ^ 2)
		if d < 170 then return d end
	end
	return 1e9
end

function Builder.BuildWorld()
	local old = WS:FindFirstChild("TT_Map")
	if old then old:Destroy() end
	local oldD = WS:FindFirstChild("TT_DepotModels")
	if oldD then oldD:Destroy() end
	Builder.CityZones = {}; Builder.GasZones = {}; Builder.RepairZones = {}; Builder.Plots = {}

	local map = Instance.new("Folder"); map.Name = "TT_Map"; map.Parent = WS
	local ground = part(map, "Ground", Vector3.new(12500, 4, 12500), CFrame.new(0, -2, 0), 0x6f9a52, Enum.Material.Grass, { anchored = true })

	-- дороги с разметкой
	for _, pair in ipairs(Catalog.roads) do
		local A, B = CITIES[pair[1]], CITIES[pair[2]]
		local a, b = cityPos(A), cityPos(B)
		local dir = b - a; local len = dir.Magnitude
		local yaw = math.atan2(dir.X, dir.Z)
		local mid = (a + b) / 2
		local road = part(map, "Road_" .. pair[1] .. "_" .. pair[2], Vector3.new(38, 0.9, len),
			CFrame.new(mid.X, -0.2, mid.Z) * CFrame.Angles(0, yaw, 0), 0x3c4046, Enum.Material.Asphalt, { anchored = true, collide = false })
		road.CanCollide = true
		local step = 140
		for d = 140, len - 140, step do
			local p = a + dir.Unit * d
			local dash = part(map, "Dash", Vector3.new(2.2, 0.16, 16), CFrame.new(p.X, 0.34, p.Z) * CFrame.Angles(0, yaw, 0),
				0xf2f2ea, Enum.Material.SmoothPlastic, { anchored = true, collide = false })
		end
		-- фонари
		for d = 320, len - 200, 560 do
			for _, sgn in ipairs({ -1, 1 }) do
				local p = a + dir.Unit * d + Vector3.new(dir.Unit.Z, 0, -dir.Unit.X) * (26 * sgn)
				local pole = part(map, "LampPole", Vector3.new(22, 0.8, 0.8), CFrame.new(p.X, 11, p.Z) * CFrame.Angles(0, 0, math.rad(90)), 0x2b2f34, Enum.Material.Metal, { anchored = true, shape = Enum.PartType.Cylinder })
				local head = part(map, "LampHead", Vector3.new(4, 0.9, 1.6), CFrame.new(p.X, 22.2, p.Z) * CFrame.Angles(0, yaw, 0), 0xfff2cf, Enum.Material.Neon, { anchored = true, collide = false })
			end
		end
	end

	-- города
	local palette = { 0xcfc8ba, 0xb7c2cc, 0xd8c3a5, 0xc4b8a8, 0xd9c9a8, 0xbccbbe }
	for _, city in ipairs(Catalog.cities) do
		local c = cityPos(city)
		local r = Random.new(math.floor(city.x * 3 + city.z * 7 + 1000))
		local plaza = part(map, "Plaza_" .. city.id, Vector3.new(0.7, 720, 720), CFrame.new(c.X, 0.1, c.Z) * CFrame.Angles(0, 0, math.rad(90)),
			0xa9adb2, Enum.Material.Concrete, { anchored = true, shape = Enum.PartType.Cylinder })
		local n = city.home and 26 or 18
		for i = 1, n do
			local ang = (i / n) * math.pi * 2 + r:NextNumber(-0.12, 0.12)
			local dist = r:NextNumber(510, 1120)
			local x, z = c.X + math.cos(ang) * dist, c.Z + math.sin(ang) * dist
			if math.abs(x - (c.X + 323)) < 220 and math.abs(z - (c.Z + 211)) < 220 then continue end
			local w, d = U(r:NextNumber(18, 38)), U(r:NextNumber(18, 38))
			local h = U(r:NextNumber(14, city.home and 58 or 46))
			local bcol = palette[r:NextInteger(1, #palette)]
			part(map, "Building_" .. city.id, Vector3.new(w, h, d),
				CFrame.new(x, h / 2, z) * CFrame.Angles(0, -ang + math.pi / 2, 0), bcol, r:NextNumber() < 0.5 and Enum.Material.Concrete or Enum.Material.SmoothPlastic, { anchored = true })
			part(map, "Roof", Vector3.new(w * 1.04, 3, d * 1.04), CFrame.new(x, h + 1, z) * CFrame.Angles(0, -ang + math.pi / 2, 0), 0x3a3f45, Enum.Material.Slate, { anchored = true })
		end
		-- склад + зона заказа
		local whX, whZ = c.X + 323, c.Z + 211
		local whYaw = math.atan2(c.X - whX, c.Z - whZ)
		local wh = part(map, "Warehouse_" .. city.id, Vector3.new(U(52), U(17), U(32)),
			CFrame.new(whX, U(8.5), whZ) * CFrame.Angles(0, whYaw, 0), 0xb7c2cc, Enum.Material.Concrete, { anchored = true })
		part(map, "WhRoof", Vector3.new(U(56), 2.5, U(36)), CFrame.new(whX, U(17.8), whZ) * CFrame.Angles(0, whYaw, 0), 0xb33a2b, Enum.Material.SmoothPlastic, { anchored = true })
		local doorPos = Vector3.new(whX, U(5.5), whZ) - Vector3.new(math.sin(whYaw), 0, math.cos(whYaw)) * U(16.5)
		part(map, "WhDoor", Vector3.new(U(20), U(11), 1.6), CFrame.new(doorPos.X, U(5.5), doorPos.Z) * CFrame.Angles(0, whYaw, 0), 0x707880, Enum.Material.Metal, { anchored = true })
		billboard(wh, "СКЛАД · " .. city.name:upper(), 26, 5, Color3.fromRGB(1, 0.85, 0.5), U(19))
		local dirToCenter = (c - Vector3.new(whX, 0, whZ)); dirToCenter = Vector3.new(dirToCenter.X, 0, dirToCenter.Z).Unit
		local zonePos = Vector3.new(whX, 0, whZ) + dirToCenter * 118
		local zone = part(map, "DeliveryZone_" .. city.id, Vector3.new(72, 1.2, 72), CFrame.new(zonePos.X, 0.7, zonePos.Z),
			0x57d977, Enum.Material.Neon, { anchored = true, collide = false, transparency = 0.55 })
		zone:SetAttribute("ZoneType", "delivery")
		zone:SetAttribute("CityId", city.id)
		Builder.CityZones[city.id] = zone
		-- АЗС
		local gasX, gasZ = c.X - 333, c.Z - 245
		local canopy = part(map, "GasCanopy_" .. city.id, Vector3.new(U(30), 3, U(18)), CFrame.new(gasX, 24, gasZ), 0xd8432b, Enum.Material.SmoothPlastic, { anchored = true })
		for _, off in ipairs({ { -44, -24 }, { 44, -24 }, { -44, 24 }, { 44, 24 } }) do
			part(map, "GasPillar", Vector3.new(23, 1.6, 1.6), CFrame.new(gasX + off[1], 11.5, gasZ + off[2]) * CFrame.Angles(0, 0, math.rad(90)), 0xf2f3f4, Enum.Material.SmoothPlastic, { anchored = true, shape = Enum.PartType.Cylinder })
		end
		for _, off in ipairs({ { -20, 0 }, { 20, 0 } }) do
			part(map, "Pump", Vector3.new(5, 11, 3), CFrame.new(gasX + off[1], 5.5, gasZ + off[2]), 0xd8432b, Enum.Material.Metal, { anchored = true })
		end
		local gasZone = part(map, "GasZone_" .. city.id, Vector3.new(80, 1.2, 80), CFrame.new(gasX, 0.7, gasZ), 0x3f9ae0, Enum.Material.Neon, { anchored = true, collide = false, transparency = 0.55 })
		gasZone:SetAttribute("ZoneType", "gas")
		table.insert(Builder.GasZones, gasZone)
		billboard(canopy, "АЗС", 12, 3, Color3.fromRGB(0.55, 0.8, 1), 8)
		-- СТО в Заводске и Волжске
		if city.id == "zavodsk" or city.home then
			local stoX, stoZ = c.X - 544, c.Z + 408
			part(map, "STO_" .. city.id, Vector3.new(U(28), U(11), U(18)), CFrame.new(stoX, U(5.5), stoZ), 0xb7c2cc, Enum.Material.Concrete, { anchored = true })
			local rz = part(map, "RepairZone_" .. city.id, Vector3.new(84, 1.2, 84), CFrame.new(stoX, 0.7, stoZ), 0xf2b544, Enum.Material.Neon, { anchored = true, collide = false, transparency = 0.55 })
			rz:SetAttribute("ZoneType", "repair")
			table.insert(Builder.RepairZones, rz)
		end
		-- табличка города
		local signPole = part(map, "CitySignPole", Vector3.new(30, 1.2, 1.2), CFrame.new(c.X, 15, c.Z) * CFrame.Angles(0, 0, math.rad(90)), 0x2b2f34, Enum.Material.Metal, { anchored = true, shape = Enum.PartType.Cylinder })
		billboard(signPole, city.name:upper(), 26, 5.5, Color3.new(1, 1, 1), 20)
	end

	-- офис декоративный в домашнем городе
	local home = CITIES.volzhsk
	local hc = cityPos(home)
	local office = part(map, "MainOffice", Vector3.new(U(30), U(26), U(22)), CFrame.new(hc.X - 265, U(13), hc.Z + 293), 0xcfc8ba, Enum.Material.Concrete, { anchored = true })
	billboard(office, "ОФИС КОМПАНИИ", 24, 4.5, Color3.fromRGB(0.55, 1, 0.7), U(21))

	-- река, порт, аэропорт
	part(map, "River", Vector3.new(1150, 1, 12500), CFrame.new(4520, -0.3, 0), 0x2b7fb3, Enum.Material.Glass, { anchored = true, transparency = 0.15, collide = false })
	local port = CITIES.port; local pc = cityPos(port)
	for i = 0, 2 do
		local cx, cz = pc.X + 646 + i * 157, pc.Z + 442
		for _, off in ipairs({ { -24, -24 }, { 24, -24 }, { -24, 24 }, { 24, 24 } }) do
			part(map, "CraneLeg", Vector3.new(6, 143, 6), CFrame.new(cx + off[1], 71, cz + off[2]), 0xe0a41c, Enum.Material.Metal, { anchored = true })
		end
		part(map, "CraneBoom", Vector3.new(10, 10, 218), CFrame.new(cx, 146, cz + 60), 0xe0a41c, Enum.Material.Metal, { anchored = true })
	end
	local rport = Random.new(991)
	for i = 1, 16 do
		part(map, "PortContainer", Vector3.new(U(13), U(5), U(5.4)),
			CFrame.new(pc.X + rport:NextNumber(510, 1090), U(2.6) + (i % 4 == 0 and U(5.2) or 0), pc.Z + rport:NextNumber(204, 680)) * CFrame.Angles(0, rport:NextNumber(-0.2, 0.2), 0),
			palette[rport:NextInteger(1, #palette)], Enum.Material.Metal, { anchored = true })
	end
	local air = CITIES.airport; local ac = cityPos(air)
	part(map, "Runway", Vector3.new(782, 1.4, 88), CFrame.new(ac.X + 782, 0.4, ac.Z - 714) * CFrame.Angles(0, 0.5, 0), 0x3c4046, Enum.Material.Asphalt, { anchored = true })
	local plane = Instance.new("Model"); plane.Name = "Plane"; plane.Parent = map
	local fus = part(plane, "Fuselage", Vector3.new(U(40), U(6.4), U(6.4)), CFrame.new(ac.X + 850, 31, ac.Z - 629) * CFrame.Angles(0, 0.5 + math.pi, 0), 0xf2f3f4, Enum.Material.SmoothPlastic, { anchored = true, shape = Enum.PartType.Cylinder })
	part(plane, "Wing", Vector3.new(U(42), 3, U(7)), CFrame.new(ac.X + 850, 28, ac.Z - 636) * CFrame.Angles(0, 0.5, 0), 0xb33a2b, Enum.Material.SmoothPlastic, { anchored = true })
	part(plane, "Tail", Vector3.new(3, U(10), U(6)), CFrame.new(ac.X + 850 - math.sin(0.5) * U(19), 45, ac.Z - 629 + math.cos(0.5) * U(19)) * CFrame.Angles(0, 0.5, 0), 0xb33a2b, Enum.Material.SmoothPlastic, { anchored = true })

	-- деревья и горы
	local rt = Random.new(555)
	local placed, tries = 0, 0
	while placed < 160 and tries < 4000 do
		tries = tries + 1
		local x, z = rt:NextNumber(-5600, 5600), rt:NextNumber(-5600, 5600)
		if x > 3900 then continue end
		local nearCity = false
		for _, city in ipairs(Catalog.cities) do local cp = cityPos(city); if (Vector3.new(x, 0, z) - cp).Magnitude < 1250 then nearCity = true break end end
		if nearCity then continue end
		if roadDistStuds(x, z) < 80 then continue end
		local dc = Builder.DEPOT_CENTER
		if math.abs(x - dc.X) < 1500 and math.abs(z - dc.Z) < 950 then continue end
		local s = rt:NextNumber(0.8, 1.6)
		part(map, "Trunk", Vector3.new(7.5 * s, 1.3 * s, 1.3 * s), CFrame.new(x, 3.7 * s, z) * CFrame.Angles(0, 0, math.rad(90)), 0x6b4a2f, Enum.Material.Wood, { anchored = true, shape = Enum.PartType.Cylinder })
		part(map, "Pine", Vector3.new(10 * s, 13 * s, 10 * s), CFrame.new(x, 12 * s, z), rt:NextNumber() < 0.5 and 0x35663a or 0x4a7a3f, Enum.Material.Grass, { anchored = true, shape = Enum.PartType.Ball })
		placed = placed + 1
	end
	for i = 0, 13 do
		local ang = (i / 14) * math.pi * 2
		local d = rt:NextNumber(5600, 6100)
		local x, z = math.cos(ang) * d, math.sin(ang) * d
		local mh = rt:NextNumber(500, 950)
		part(map, "Mountain", Vector3.new(rt:NextNumber(700, 1050), mh, rt:NextNumber(700, 1050)), CFrame.new(x, mh * 0.22, z), 0x8a8f96, Enum.Material.Rock, { anchored = true, shape = Enum.PartType.Ball })
		part(map, "SnowCap", Vector3.new(280, mh * 0.32, 280), CFrame.new(x, mh * 0.62, z), 0xf4f7fa, Enum.Material.SmoothPlastic, { anchored = true, shape = Enum.PartType.Ball })
	end

	-- участки игроков вокруг Волжска
	local plotOffsets = {
		{ 900, 500 }, { 900, -450 }, { -950, 350 }, { -950, -550 },
		{ 300, 1150 }, { -450, 1150 }, { 1350, 50 }, { 300, -1000 },
	}
	for i, off in ipairs(plotOffsets) do
		local px, pz = hc.X + off[1], hc.Z + off[2]
		local plate = part(map, "Plot_" .. i, Vector3.new(680, 1.5, 560), CFrame.new(px, 0.2, pz), 0xa9adb2, Enum.Material.Concrete, { anchored = true })
		local spawn = Instance.new("SpawnLocation")
		spawn.Name = "PlotSpawn_" .. i
		spawn.Size = Vector3.new(24, 1.5, 24)
		spawn.CFrame = CFrame.new(px - 260, 1.6, pz - 200)
		spawn.Anchored = true
		spawn.Neutral = true
		spawn.AllowTeamChangeOnTouch = false
		spawn.Transparency = 0.4
		spawn.Color = Color3.fromRGB(0.96, 0.71, 0.27)
		spawn.Parent = map
		billboard(plate, "УЧАСТОК " .. i, 16, 3.2, Color3.fromRGB(1, 0.85, 0.5), 26)
		local slots = {}
		for sIdx = 1, 4 do
			local sx, sz = px - 120 + (sIdx - 1) * 85, pz + 120
			part(map, "GarageSlot_" .. i .. "_" .. sIdx, Vector3.new(52, 0.5, 86), CFrame.new(sx, 1.1, sz), 0x3c4046, Enum.Material.Asphalt, { anchored = true, collide = false })
			table.insert(slots, Vector3.new(sx, 3, sz))
		end
		table.insert(Builder.Plots, { pos = Vector3.new(px, 0, pz), spawn = spawn.CFrame * CFrame.new(0, 4, 0), slots = slots })
	end

	-- Выставку (BuildDepot) GameServer строит отложенно через task.defer:
	-- карта и зоны готовы сразу, детальные модели выставки догружаются в фоне.
	print("[TT] Карта построена: города, дороги, участки.")
end

-- Выставка ВСЕХ моделей — отдельно от карты (юго-запад), как в ТЗ
function Builder.BuildDepot()
	local old = WS:FindFirstChild("TT_DepotModels")
	if old then old:Destroy() end
	local folder = Instance.new("Folder"); folder.Name = "TT_DepotModels"; folder.Parent = WS
	local C = Builder.DEPOT_CENTER
	local pad = part(folder, "DepotPad", Vector3.new(U(760), 2, U(460)), CFrame.new(C.X, 0.4, C.Z), 0xa9adb2, Enum.Material.Concrete, { anchored = true })
	billboard(pad, "ВЫСТАВКА ТЕХНИКИ · МОДЕЛИ ОТДЕЛЬНО ОТ КАРТЫ", 90, 10, Color3.fromRGB(1, 0.85, 0.5), 60)

	local rows = {
		{ cls = "truck", z = -150, label = "ГРУЗОВИКИ · 28" },
		{ cls = "pickup", z = -60, label = "ПИКАПЫ · 28" },
		{ cls = "gazelle", z = 30, label = "ГАЗЕЛИ И ФУРГОНЫ · 28" },
		{ cls = "car", z = 120, label = "ЛЕГКОВЫЕ · 28" },
	}
	for _, row in ipairs(rows) do
		local list = {}
		for _, v in ipairs(Catalog.vehicles) do if v.cls == row.cls then table.insert(list, v) end end
		local signPart = part(folder, "RowSign", Vector3.new(2, 2, 2), CFrame.new(C.X - U(350), 8, C.Z + U(row.z)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
		billboard(signPart, row.label, 34, 6, Color3.new(1, 1, 1), 8)
		for i, spec in ipairs(list) do
			local m = Builder.BuildVehicle(spec, { driveable = false })
			local pos = Vector3.new(C.X + U(-330 + (i - 1) * 24.5), 0, C.Z + U(row.z))
			Builder.PivotOnGround(m, pos, math.rad(90), 1.4)
			m.Parent = folder
		end
		print("[TT] Выставка: ряд " .. row.label .. " готов")
	end

	-- граждане R15 на подиумах
	local signPart = part(folder, "CitizenSign", Vector3.new(2, 2, 2), CFrame.new(C.X, 8, C.Z + U(215)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
	billboard(signPart, "ГРАЖДАНЕ · R15 · 48 МОДЕЛЕЙ", 36, 6, Color3.fromRGB(0.5, 1, 0.7), 10)
	for i, cs in ipairs(Catalog.citizens) do
		local m = Builder.BuildCitizen(cs, { static = true })
		local col = (i - 1) % 24
		local rowZ = i <= 24 and 188 or 222
		local pos = Vector3.new(C.X + U(-345 + col * 29), 0, C.Z + U(rowZ))
		Builder.PivotOnGround(m, pos, math.pi, 2.4)
		m.Parent = folder
		local pod = part(folder, "Podium", Vector3.new(2, U(2.2), U(2.2)), CFrame.new(pos.X, 1.4, pos.Z) * CFrame.Angles(0, 0, math.rad(90)), 0x2b2f34, Enum.Material.Metal, { anchored = true, shape = Enum.PartType.Cylinder })
		local hp = m.PrimaryPart
		if hp then billboard(hp, cs.name, 7, 1.4, Color3.new(1, 1, 1), 5) end
	end
	print("[TT] Выставка: 48 граждан R15 готовы")

	-- грузовой двор (все 20 грузов)
	local glab = part(folder, "CargoSign", Vector3.new(2, 2, 2), CFrame.new(C.X + U(430), 8, C.Z - U(120)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
	billboard(glab, "ВСЕ ВИДЫ ГРУЗА · 20", 32, 5.5, Color3.fromRGB(0.55, 0.8, 1), 9)
	for i, cargo in ipairs(Catalog.cargo) do
		local m = Builder.BuildCargo(cargo)
		anchorAll(m)
		local pos = Vector3.new(C.X + U(360 + (i - 1) % 5 * 34), 0, C.Z + U(-150 + math.floor((i - 1) / 5) * 34))
		Builder.PivotOnGround(m, pos, ((i - 1) % 4) * 0.3, 1.4)
		m.Parent = folder
		local rp = m.PrimaryPart
		if rp then billboard(rp, cargo.name, 13, 2.4, Color3.new(1, 1, 1), 10) end
	end
	print("[TT] Выставка: 20 грузов готовы")

	-- прицепы (12)
	local tlab = part(folder, "TrailerSign", Vector3.new(2, 2, 2), CFrame.new(C.X + U(430), 8, C.Z + U(110)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
	billboard(tlab, "ПРИЦЕПЫ · 12", 28, 5, Color3.fromRGB(1, 0.85, 0.5), 9)
	for i, tr in ipairs(Catalog.trailers) do
		local m = Builder.BuildTrailer(tr, { display = true })
		local pos = Vector3.new(C.X + U(350 + (i - 1) % 6 * 40), 0, C.Z + U(80 + math.floor((i - 1) / 6) * 44))
		Builder.PivotOnGround(m, pos, math.rad(90), 1.4)
		m.Parent = folder
		local rp = m.PrimaryPart
		if rp then billboard(rp, tr.name, 14, 2.4, Color3.new(1, 1, 1), 11) end
	end
	print("[TT] Выставка: 12 прицепов готовы")

	-- стена колёс + стенд аксессуаров
	local wlab = part(folder, "WheelSign", Vector3.new(2, 2, 2), CFrame.new(C.X - U(430), 10, C.Z - U(160)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
	billboard(wlab, "КОЛЁСА 12 · АКСЕССУАРЫ 16 · АПГРЕЙДЫ ОФИСА 6", 44, 6, Color3.fromRGB(1, 0.72, 0.85), 10)
	part(folder, "WheelWall", Vector3.new(U(150), U(10), 3), CFrame.new(C.X - U(430), U(5), C.Z - U(185)), 0x2b2f34, Enum.Material.Metal, { anchored = true })
	for i, wh in ipairs(Catalog.wheels) do
		local r = U(math.clamp(0.22 + wh.size * 0.016, 0.34, 0.64))
		local x = C.X + U(-495 + (i - 1) * 11.5)
		local tire = part(folder, "Wheel_" .. wh.id, Vector3.new(U(0.34), r * 2, r * 2), CFrame.new(x, U(6.5), C.Z - U(182)), 0x17181a, Enum.Material.SmoothPlastic, { anchored = true, shape = Enum.PartType.Cylinder })
		part(folder, "WheelRim_" .. wh.id, Vector3.new(U(0.4), r * 1.1, r * 1.1), CFrame.new(x, U(6.5), C.Z - U(182)), wh.color, Enum.Material.Metal, { anchored = true, shape = Enum.PartType.Cylinder })
		billboard(tire, wh.name, 11, 2, Color3.new(1, 1, 1), r + 3)
	end
	local accCols = { 0xf2b544, 0x2b5fb3, 0xd8432b, 0x57d977, 0xe8e8e6 }
	for i, a in ipairs(Catalog.accessories) do
		local x = C.X + U(-495 + (i - 1) % 8 * 18)
		local z = C.Z + U(-175 + math.floor((i - 1) / 8) * 12)
		local bx = part(folder, "Acc_" .. a.id, Vector3.new(U(6), U(3), U(2)), CFrame.new(x, U(2 + math.floor((i - 1) / 8) * 4), z), accCols[(i - 1) % #accCols + 1], Enum.Material.SmoothPlastic, { anchored = true })
		billboard(bx, a.name, 11, 2, Color3.new(1, 1, 1), 5)
	end
	-- макеты уровней офиса
	for i, off in ipairs(Catalog.office) do
		local x = C.X + U(-495 + (i - 1) * 24)
		local z = C.Z + U(-120)
		local hgt = U(8 + i * 5)
		local bld = part(folder, "OfficeMock_" .. i, Vector3.new(U(16), hgt, U(12)), CFrame.new(x, hgt / 2 + 1.4, z), 0xcfc8ba, Enum.Material.Concrete, { anchored = true })
		billboard(bld, "ОФИС " .. off.level .. ": " .. off.name, 15, 2.6, Color3.fromRGB(1, 0.85, 0.5), hgt / 2 + 5)
	end
	print("[TT] Выставка: колёса, аксессуары и офисы готовы")
end

return Builder
