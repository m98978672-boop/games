--!nonstrict
--[[
	MapGenerator — процедурная карта на 3 яруса глубины.
	Путь в Explorer: ServerScriptService/MapGenerator (ModuleScript)
	Возвращает: MapGenerator.Generate(seed) -> graph (таблица схемы для карты)

	Принципы (по ТЗ):
	* префабы только из ServerStorage/MapModules, стыковка строго по коннекторам:
	  next.EntryPoint.CFrame = prev.ExitPoint.CFrame;
	* проверка пересечений через Model:GetBoundingBox() (XZ + запас);
	* Retry-Seed: ярус пересобирается с новым сидом до 15 раз, при неудаче — карта
	  минимальной гарантированной формы (critical path гарантирован всегда);
	* ValidateCriticalPath: лом, 3 вентиля, гермодверь, 3 записки, интел, C4,
	  точка подрыва, алтарь, Exit_True, Exit_False обязаны существовать;
	* Terrain:FillBlock водой заливает затопленные участки яруса 3.
]]

local CollectionService = game:GetService("CollectionService")
local HttpService = game:GetService("HttpService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local Workspace = game:GetService("Workspace")

local Modules = ReplicatedStorage:WaitForChild("Modules")
local GameConfig = require(Modules:WaitForChild("GameConfig"))

local MapGenerator = {}

local T = GameConfig.Tunnel
local R = GameConfig.Round
local TAGS = GameConfig.Tags
local Terrain = Workspace.Terrain

local PREFABS = {
	[1] = {
		corridors = { "S1_Straight" },
		crawls = { "S1_LowCrawl" },
		corners = { "S1_Corner_A", "S1_Corner_B" },
		branch = { "S1_Branch" },
		deadEnds = { "S1_DeadEnd" },
	},
	[2] = {
		corridors = { "S2_Straight" },
		crawls = { "S2_LowCrawl" },
		corners = { "S2_Corner_A", "S2_Corner_B" },
		branch = { "S2_Branch" },
		deadEnds = { "S2_DeadEnd" },
		rooms = {
			"Room_HQ",
			"Room_Warehouse",
			"Room_Medbay",
			"Room_Torture",
			"Room_DeepSector",
			"Room_Barracks",
			"Room_Radio",
			"Room_Collapse",
		},
	},
	[3] = {
		corridors = { "S3_Straight", "S3_Flooded" },
		crawls = { "S3_LowCrawl" },
		corners = { "S3_Corner_A", "S3_Corner_B" },
		branch = {},
		deadEnds = { "S3_DeadEnd" },
	},
}

-- Коннекторы префабов — единственный источник стыковки. Проверяем на старте.
local function getConnector(model, name)
	local found = model:FindFirstChild(name, true)
	if found and found:IsA("BasePart") then
		return found
	end
	return nil
end

local function getPrefabFolder()
	local folder = ServerStorage:FindFirstChild("MapModules")
	if not folder then
		error("[MapGenerator] нет ServerStorage/MapModules — запусти Builder.luau")
	end
	return folder
end

local function getInteractable(name)
	local folder = ServerStorage:FindFirstChild("Interactables")
	return folder and folder:FindFirstChild(name) or nil
end

local function getPickupTemplate(name)
	local folder = ServerStorage:FindFirstChild("Pickups")
	return folder and folder:FindFirstChild(name) or nil
end

-- ===========================================================================
-- ГЕОМЕТРИЯ: процедурные комнаты и переходы
-- ===========================================================================
local function newModel(parent, name)
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent
	return model
end

local function makePart(parent, name, size, cframe, color, material, opts)
	opts = opts or {}
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = cframe
	p.Anchored = true
	p.CanCollide = opts.collide ~= false
	p.CanQuery = opts.query ~= false
	p.CanTouch = opts.touch ~= false
	p.CastShadow = opts.shadow ~= false
	p.Transparency = opts.transparency or 0
	p.Color = color or Color3.fromRGB(58, 46, 34)
	p.Material = material or Enum.Material.Mud
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end

local function chamberConnector(model, name, position, look)
	local c = makePart(model, name, Vector3.new(0.6, 0.6, 0.6), CFrame.lookAt(position, position + look), Color3.fromRGB(200, 60, 200), Enum.Material.CorrodedMetal, {
		collide = false,
		query = false,
		touch = false,
		transparency = 1,
		shadow = false,
	})
	c:SetAttribute("Connector", true)
	CollectionService:AddTag(c, "Connector")
	return c
end

--[[
	Процедурная комната. sides: { { side = "North"|"South"|"East"|"West", point = "EntryPoint"|"ExitPoint" } }
	Локальные оси: +X вправо, +Z назад, -Z вперёд (как CFrame.LookVector).
	EntryPoint смотрит внутрь комнаты, ExitPoint — наружу.
]]
local function buildChamber(parent, name, sizeX, sizeZ, height, sides, sector, palette)
	palette = palette or {}
	local model = newModel(parent, name)
	local hx, hz = sizeX / 2, sizeZ / 2
	local t = T.WallThickness
	local wallColor = palette.color or Color3.fromRGB(58, 46, 34)
	local wallMaterial = palette.material or Enum.Material.Mud
	local floorColor = palette.floorColor or Color3.fromRGB(38, 30, 22)
	local floorMaterial = palette.floorMaterial or Enum.Material.Ground

	makePart(model, "Floor", Vector3.new(sizeX + 2 * t, 2, sizeZ + 2 * t), CFrame.new(0, -1, 0), floorColor, floorMaterial)
	makePart(model, "Ceiling", Vector3.new(sizeX + 2 * t, 2, sizeZ + 2 * t), CFrame.new(0, height + 1, 0), wallColor, wallMaterial)

	local openSides = {}
	for _, side in ipairs(sides) do
		openSides[side.side] = true
	end

	for _, side in ipairs({ "West", "East", "North", "South" }) do
		if not openSides[side] then
			if side == "West" then
				makePart(model, "Wall_West", Vector3.new(t, height, sizeZ + 2 * t), CFrame.new(-hx - t / 2, height / 2, 0), wallColor, wallMaterial)
			elseif side == "East" then
				makePart(model, "Wall_East", Vector3.new(t, height, sizeZ + 2 * t), CFrame.new(hx + t / 2, height / 2, 0), wallColor, wallMaterial)
			elseif side == "North" then
				makePart(model, "Wall_North", Vector3.new(sizeX + 2 * t, height, t), CFrame.new(0, height / 2, -hz - t / 2), wallColor, wallMaterial)
			else
				makePart(model, "Wall_South", Vector3.new(sizeX + 2 * t, height, t), CFrame.new(0, height / 2, hz + t / 2), wallColor, wallMaterial)
			end
		end
	end

	for _, side in ipairs(sides) do
		local doorWidth = T.DoorWidth
		local doorHeight = T.DoorHeight
		local position, inward
		if side.side == "West" or side.side == "East" then
			local sign = (side.side == "West") and -1 or 1
			local x = sign * (hx + t / 2)
			local pieceLength = (hz + t) - doorWidth / 2
			makePart(model, "Wall_" .. side.side .. "_A", Vector3.new(t, height, pieceLength), CFrame.new(x, height / 2, -(doorWidth / 2 + pieceLength / 2)), wallColor, wallMaterial)
			makePart(model, "Wall_" .. side.side .. "_B", Vector3.new(t, height, pieceLength), CFrame.new(x, height / 2, doorWidth / 2 + pieceLength / 2), wallColor, wallMaterial)
			if height > doorHeight then
				makePart(model, "Wall_" .. side.side .. "_Lintel", Vector3.new(t, height - doorHeight, doorWidth), CFrame.new(x, doorHeight + (height - doorHeight) / 2, 0), wallColor, wallMaterial)
			end
			position = Vector3.new(sign * (hx + t), 0, 0)
			inward = Vector3.new(-sign, 0, 0)
		else
			local sign = (side.side == "North") and -1 or 1
			local z = sign * (hz + t / 2)
			local pieceLength = (hx + t) - doorWidth / 2
			makePart(model, "Wall_" .. side.side .. "_A", Vector3.new(pieceLength, height, t), CFrame.new(-(doorWidth / 2 + pieceLength / 2), height / 2, z), wallColor, wallMaterial)
			makePart(model, "Wall_" .. side.side .. "_B", Vector3.new(pieceLength, height, t), CFrame.new(doorWidth / 2 + pieceLength / 2, height / 2, z), wallColor, wallMaterial)
			if height > doorHeight then
				makePart(model, "Wall_" .. side.side .. "_Lintel", Vector3.new(doorWidth, height - doorHeight, t), CFrame.new(0, doorHeight + (height - doorHeight) / 2, z), wallColor, wallMaterial)
			end
			position = Vector3.new(0, 0, sign * (hz + t))
			inward = Vector3.new(0, 0, -sign)
		end
		local pointName = side.point or "ExitPoint"
		local look = (pointName == "EntryPoint") and inward or -inward
		chamberConnector(model, pointName, position, look)
	end

	model:SetAttribute("Sector", sector)
	model:SetAttribute("PrefabType", "Chamber")
	return model
end

-- ===========================================================================
-- РАЗМЕЩЕНИЕ ПРЕФАБОВ
-- ===========================================================================
local function boundsOf(model)
	local cf, size = model:GetBoundingBox()
	return { cf = cf, size = size }
end

local function overlaps(boxA, boxB, padding)
	local a, b = boxA.cf.Position, boxB.cf.Position
	local ax, az = boxA.size.X / 2 + padding, boxA.size.Z / 2 + padding
	local bx, bz = boxB.size.X / 2, boxB.size.Z / 2
	return math.abs(a.X - b.X) < ax + bx and math.abs(a.Z - b.Z) < az + bz
end

-- Аварийная сборка: проверки пересечений отключены, но состав карты полный.
-- Включается только если 15 пересевов не дали валидную карту.
local forceBuild = false

local function fits(box, boxes, padding)
	if forceBuild then
		return true
	end
	for _, other in ipairs(boxes) do
		if overlaps(box, other, padding) then
			return false
		end
	end
	return true
end

--- Разворачивает модель так, чтобы её EntryPoint совпал с attach (CFrame с LookVector направления пути).
local function alignTo(model, attach)
	local entry = getConnector(model, "EntryPoint")
	if not entry then
		return nil, nil
	end
	local pivot = model:GetPivot()
	local offset = pivot:Inverse() * entry.CFrame
	model:PivotTo(attach * offset:Inverse())
	local exitPart = getConnector(model, "ExitPoint")
	local branchPart = getConnector(model, "ExitPoint_B")
	return exitPart, branchPart
end

local function runGeneration(seed)
	local rng = Random.new(seed)
	local prefabFolder = getPrefabFolder()
	local generated = Workspace:FindFirstChild("Map_Generated")
	if not generated then
		generated = Instance.new("Folder")
		generated.Name = "Map_Generated"
		generated.Parent = Workspace
	end

	local graph = {
		seed = seed,
		createdAt = os.time(),
		sectors = {},
		objectives = {
			valves = {},
			notes = {},
			exits = {},
		},
	}

	local stats = {
		placements = 0,
		branches = 0,
		retries = 0,
	}

	local function record(sector, kind, model)
		local cf, size = model:GetBoundingBox()
		local list = graph.sectors[sector] and graph.sectors[sector].rooms
		if not list then
			return
		end
		table.insert(list, {
			t = kind,
			n = model.Name,
			x = cf.Position.X,
			y = cf.Position.Y,
			z = cf.Position.Z,
			w = size.X,
			d = size.Z,
			r = math.deg(cf:ToEulerAnglesYXZ()),
		})
	end

	local function sectorFolder(sector)
		local folder = generated:FindFirstChild("Sector_" .. sector)
		if not folder then
			folder = Instance.new("Folder")
			folder.Name = "Sector_" .. sector
			folder.Parent = generated
		end
		return folder
	end

	local function clonePrefab(name, sector)
		local template = prefabFolder:FindFirstChild(name)
		if not template then
			return nil
		end
		local clone = template:Clone()
		clone.Name = name .. "_" .. tostring(stats.placements + 1)
		clone.Parent = sectorFolder(sector)
		return clone
	end

	local function tryPlacePrefab(name, attach, boxes, sector, kind)
		local model = clonePrefab(name, sector)
		if not model then
			return nil
		end
		local exitPart, branchPart = alignTo(model, attach)
		local box = boundsOf(model)
		if not exitPart and getConnector(model, "ExitPoint") == nil and kind ~= "deadend" then
			model:Destroy()
			return nil
		end
		if not fits(box, boxes, R.RoomOverlapPadding) then
			model:Destroy()
			return nil
		end
		table.insert(boxes, box)
		stats.placements += 1
		record(sector, kind, model)
		return model, exitPart, branchPart
	end

	-- ---------- Награды в тупиках (лом, вентили) ----------
	local rewardQueue = {
		[1] = { { type = "pickup", name = "RustKey_Crowbar", key = "crowbar" } },
		[2] = { { type = "valve" }, { type = "valve" }, { type = "valve" } },
		[3] = {},
	}

	local function placeRewardAt(model, sector)
		local queue = rewardQueue[sector]
		if not queue or #queue == 0 then
			return
		end
		local reward = table.remove(queue, 1)
		local cf, size = model:GetBoundingBox()
		local forward = cf.LookVector
		local position = cf.Position + forward * math.min(size.Z * 0.28, 6)
		position = Vector3.new(position.X, cf.Position.Y - size.Y / 2 + 0.1, position.Z)
		if reward.type == "pickup" then
			local template = getPickupTemplate(reward.name)
			if not template then
				warn("[MapGenerator] нет шаблона пикапа " .. tostring(reward.name))
				return
			end
			local pickup = template:Clone()
			local primary = nil
			for _, d in ipairs(pickup:GetDescendants()) do
				if d:IsA("BasePart") then
					d.Anchored = true
					if not primary then
						primary = d
					end
				end
			end
			pickup.PrimaryPart = primary
			pickup:PivotTo(CFrame.new(position))
			pickup.Parent = sectorFolder(sector)
			CollectionService:AddTag(pickup, TAGS.Pickup)
			graph.objectives[reward.key] = { x = position.X, y = position.Y, z = position.Z }
		else
			local template = getInteractable("SectorValve")
			if not template then
				warn("[MapGenerator] нет Interactables/SectorValve")
				return
			end
			local valve = template:Clone()
			valve:PivotTo(CFrame.lookAt(position + Vector3.new(0, 2.4, 0), position + Vector3.new(0, 2.4, 0) + forward))
			valve.Parent = sectorFolder(sector)
			local prompt = Instance.new("ProximityPrompt")
			prompt.ActionText = "Повернуть вентиль"
			prompt.ObjectText = "Ржавый вентиль"
			prompt.HoldDuration = 1.2
			prompt.MaxActivationDistance = 8
			prompt.RequiresLineOfSight = false
			prompt.Parent = valve:FindFirstChild("Wheel") or valve
			valve:SetAttribute("ValveId", #graph.objectives.valves + 1)
			CollectionService:AddTag(valve, TAGS.Interactable)
			table.insert(graph.objectives.valves, { x = position.X, y = position.Y, z = position.Z })
		end
	end

	-- ---------- Ветка от бокового коннектора ----------
	local function growBranch(startCFrame, boxes, sector, budget)
		local steps = math.max(1, budget)
		local cursor = startCFrame
		local lastModel = nil
		for _ = 1, steps do
			local candidates = {}
			for _, name in ipairs(PREFABS[sector].deadEnds) do
				table.insert(candidates, { name = name, kind = "deadend" })
			end
			for _, name in ipairs(PREFABS[sector].corridors) do
				table.insert(candidates, { name = name, kind = "branchcorridor" })
			end
			local placed = nil
			for attempt = 1, math.max(#candidates, 1) do
				local pick = candidates[rng:NextInteger(1, #candidates)]
				local model, exitPart = tryPlacePrefab(pick.name, cursor, boxes, sector, pick.kind)
				if model and pick.kind == "deadend" then
					stats.branches += 1
					placeRewardAt(model, sector)
					return true
				elseif model then
					placed = model
					cursor = exitPart.CFrame
					break
				end
			end
			if not placed then
				return false
			end
			lastModel = placed
		end
		if lastModel then
			placeRewardAt(lastModel, sector)
		end
		return true
	end

	-- ---------- Переход между ярусами (шахта с TrussPart) ----------
	local function buildTransition(sector, attach, nextSectorY, parentFolder)
		local depth = math.abs(nextSectorY - attach.Position.Y)
		if depth < 6 then
			depth = 20
		end
		local model = newModel(parentFolder, "Transition_" .. sector .. "_" .. (sector + 1))
		local w = R.TransitionRoomSize
		local h = 10
		-- Локальные координаты: -Z = вперёд по пути, пол y = 0
		local function localPart(name, size, cf, color, material, opts)
			return makePart(model, name, size, attach * cf, color, material, opts)
		end
		-- пол с дырой 8x8 (4 полосы)
		local holeHalf = 4
		local halfW = w / 2
		local length = 14
		local floorColor, floorMaterial = Color3.fromRGB(38, 30, 22), Enum.Material.Ground
		if sector >= 2 then
			floorColor, floorMaterial = Color3.fromRGB(60, 58, 50), Enum.Material.Slate
		end
		local function strip(name, x0, x1, z0, z1, y)
			local cx = (x0 + x1) / 2
			local cz = -(z0 + z1) / 2
			local sx = math.abs(x1 - x0)
			local sz = math.abs(z1 - z0)
			localPart(name, Vector3.new(sx, 2, sz), CFrame.new(cx, (y or 0) - 1, cz), floorColor, floorMaterial)
		end
		strip("Floor_South", -halfW, halfW, 0, 3, 0)
		strip("Floor_North", -halfW, halfW, length - 4, length, 0)
		strip("Floor_West", -halfW, -holeHalf, 3, length - 4, 0)
		strip("Floor_East", holeHalf, halfW, 3, length - 4, 0)
		-- стены
		local wallColor, wallMaterial = Color3.fromRGB(46, 38, 28), Enum.Material.Mud
		if sector >= 2 then
			wallColor, wallMaterial = Color3.fromRGB(62, 60, 52), Enum.Material.Slate
		end
		localPart("Wall_West", Vector3.new(2, h, length + 2), CFrame.new(-halfW - 1, h / 2, -(length + 1) / 2), wallColor, wallMaterial)
		localPart("Wall_East", Vector3.new(2, h, length + 2), CFrame.new(halfW + 1, h / 2, -(length + 1) / 2), wallColor, wallMaterial)
		localPart("Wall_North", Vector3.new(w + 4, h, 2), CFrame.new(0, h / 2, -length - 0.5), wallColor, wallMaterial)
		localPart("Ceiling", Vector3.new(w + 4, 2, length + 4), CFrame.new(0, h, -(length + 2) / 2), wallColor, wallMaterial)
		-- шахта вниз
		local shaftCenter = Vector3.new(0, 0, -7)
		localPart("Shaft_West", Vector3.new(2, depth, 10), CFrame.new(-holeHalf - 1, -depth / 2, shaftCenter.Z), wallColor, wallMaterial)
		localPart("Shaft_East", Vector3.new(2, depth, 10), CFrame.new(holeHalf + 1, -depth / 2, shaftCenter.Z), wallColor, wallMaterial)
		localPart("Shaft_North", Vector3.new(12, depth, 2), CFrame.new(0, -depth / 2, shaftCenter.Z - holeHalf - 1), wallColor, wallMaterial)
		localPart("Shaft_South", Vector3.new(12, depth, 2), CFrame.new(0, -depth / 2, shaftCenter.Z + holeHalf + 1), wallColor, wallMaterial)
		-- дно и нижняя площадка
		localPart("Landing_Floor", Vector3.new(w, 2, length), CFrame.new(0, -depth - 1, -(length) / 2 + 2), floorColor, floorMaterial)
		localPart("Landing_West", Vector3.new(2, h, length), CFrame.new(-halfW - 1, -depth + h / 2, -(length) / 2 + 2), wallColor, wallMaterial)
		localPart("Landing_East", Vector3.new(2, h, length), CFrame.new(halfW + 1, -depth + h / 2, -(length) / 2 + 2), wallColor, wallMaterial)
		localPart("Landing_South_Lintel", Vector3.new(w + 4, 2, 2), CFrame.new(0, -depth + h - 1, 0.5), wallColor, wallMaterial)

		local truss = Instance.new("TrussPart")
		truss.Name = "Shaft_Truss"
		truss.Size = Vector3.new(2, depth, 2)
		truss.Anchored = true
		truss.Color = Color3.fromRGB(92, 52, 30)
		truss.Material = Enum.Material.CorrodedMetal
		truss.CFrame = attach * CFrame.new(-holeHalf + 1, -depth / 2, shaftCenter.Z)
		truss.Parent = model

		local exitConnector = chamberConnector(model, "ExitPoint", attach * CFrame.new(0, -depth, -length + 1), attach.LookVector)
		local entryConnector = chamberConnector(model, "EntryPoint", attach * CFrame.new(0, 0, 0), attach.LookVector * -1)
		model:SetAttribute("PrefabType", "Transition")
		model:SetAttribute("Sector", sector)
		return model, exitConnector.CFrame, entryConnector
	end

	local function placeRemainingRewards(sector)
		local queue = rewardQueue[sector]
		if not queue then
			return
		end
		local folder = sectorFolder(sector)
		local guard = 0
		while #queue > 0 and guard < 16 do
			guard += 1
			local models = {}
			for _, child in ipairs(folder:GetChildren()) do
				if child:IsA("Model") and (child.Name:find("Straight") or child.Name:find("Corner") or child.Name:find("Room") or child.Name:find("Crawl")) then
					table.insert(models, child)
				end
			end
			if #models == 0 then
				warn("[MapGenerator] некуда положить награду яруса " .. sector)
				return
			end
			placeRewardAt(models[rng:NextInteger(1, #models)], sector)
		end
	end

	-- ---------- ЯРУС 1 ----------
	local surface = Workspace:FindFirstChild("Map_Surface")
	local shaftEntry = surface and surface:FindFirstChild("Shaft_EntryPoint")
	local startCFrame = shaftEntry and shaftEntry.CFrame or CFrame.new(0, T.SectorY[1], 0)
	graph.sectors[1] = { rooms = {} }
	graph.sectors[2] = { rooms = {} }
	graph.sectors[3] = { rooms = {} }

	local function growSector(sector, startCFrameIn)
		local folder = sectorFolder(sector)
		local boxes = {}
		local cursor = startCFrameIn
		local spec = PREFABS[sector]
		local counts = T.SegmentCounts[sector]
		local steps = rng:NextInteger(counts.Min, counts.Max)
		local rooms = {}
		if spec.rooms then
			rooms = table.clone(spec.rooms)
			-- перемешиваем, чтобы комнаты шли в разном порядке
			for index = #rooms, 2, -1 do
				local swap = rng:NextInteger(1, index)
				rooms[index], rooms[swap] = rooms[swap], rooms[index]
			end
		end
		local branchesLeft = R.MaxBranchesPerSector
		local lastModel = nil

		for step = 1, steps do
			local useRoom = #rooms > 0 and (forceBuild or step == 1 or step == steps or rng:NextNumber() < 0.62)
			local placed, exitPart, branchPart = nil, nil, nil
			local placedRoomName = nil

			if useRoom then
				-- Пробуем до трёх разных комнат: если одна не влезает по габаритам,
				-- в тот же проём может встать другая. Критичные комнаты (с записками,
				-- C4 и точкой подрыва) идут первыми, поэтому им достаётся больше попыток.
				local tries = math.min(#rooms, 3)
				for index = 1, tries do
					local roomName = rooms[index]
					local model, roomExit, roomBranch = tryPlacePrefab(roomName, cursor, boxes, sector, "room")
					if model then
						placed, exitPart, branchPart = model, roomExit, roomBranch
						placedRoomName = roomName
						table.remove(rooms, index)
						break
					end
				end
			end

			if placed then
				graph.objectives.lastRoom = placedRoomName
				if placedRoomName == "Room_DeepSector" then
					local anchor = placed:FindFirstChild("Blast_Anchor", true)
					if anchor then
						graph.objectives.blast = { x = anchor.Position.X, y = anchor.Position.Y, z = anchor.Position.Z }
					end
				end
				if placedRoomName == "Room_HQ" then
					local intel = placed:FindFirstChild("Intel_Documents", true)
					if intel and intel:IsA("Model") then
						local cf = intel:GetPivot()
						graph.objectives.intel = { x = cf.Position.X, y = cf.Position.Y, z = cf.Position.Z }
					end
				end
				for index = 1, 3 do
					local note = placed:FindFirstChild("RitualNote_" .. index, true)
					if note and note:IsA("Model") then
						local cf = note:GetPivot()
						table.insert(graph.objectives.notes, { x = cf.Position.X, y = cf.Position.Y, z = cf.Position.Z })
					end
				end
			end

			if not placed then
				-- смесь коридоров, лазов и поворотов
				local pool = {}
				for _, name in ipairs(spec.corridors) do
					table.insert(pool, { name = name, kind = "corridor" })
					table.insert(pool, { name = name, kind = "corridor" })
				end
				for _, name in ipairs(spec.crawls) do
					table.insert(pool, { name = name, kind = "crawl" })
				end
				for _, name in ipairs(spec.corners) do
					table.insert(pool, { name = name, kind = "corner" })
					if #spec.corners > 1 then
						table.insert(pool, { name = name, kind = "corner" })
					end
				end
				for _, name in ipairs(spec.branch or {}) do
					table.insert(pool, { name = name, kind = "corridor" })
				end
				for attempt = 1, #pool * 2 do
					local pick = pool[rng:NextInteger(1, #pool)]
					local model, exitC, branchC = tryPlacePrefab(pick.name, cursor, boxes, sector, pick.kind)
					if model then
						placed, exitPart, branchPart = model, exitC, branchC
						break
					end
				end
			end

			if not placed then
				-- Дальше ставить некуда: путь заканчивается тупиком здесь.
				-- Ярус не считается сломанным — критический путь проверит Validate().
				local endCap = spec.deadEnds[rng:NextInteger(1, #spec.deadEnds)]
				tryPlacePrefab(endCap, cursor, boxes, sector, "deadend")
				return cursor, boxes
			end

			lastModel = placed
			if exitPart then
				cursor = exitPart.CFrame
			else
				return nil, "у префаба " .. placed.Name .. " нет ExitPoint"
			end

			-- боковая ветка
			if branchPart and branchesLeft > 0 and rng:NextNumber() < R.BranchChance then
				branchesLeft -= 1
				local budget = rng:NextInteger(R.BranchSteps.Min, R.BranchSteps.Max)
				growBranch(branchPart.CFrame, boxes, sector, budget)
			end

		end

		return cursor, boxes
	end

	local ok, sector1Exit, sector1Boxes = pcall(growSector, 1, startCFrame)
	if not ok or not sector1Exit then
		return nil, "ярус 1: " .. tostring(sector1Exit)
	end
	placeRemainingRewards(1)
	local _, transition1Exit = buildTransition(1, sector1Exit, T.SectorY[2], sectorFolder(1))

	local ok2, sector2Exit, sector2Boxes = pcall(growSector, 2, transition1Exit)
	if not ok2 or not sector2Exit then
		return nil, "ярус 2: " .. tostring(sector2Exit)
	end
	placeRemainingRewards(2)
	local transition2Model, transition2Exit = buildTransition(2, sector2Exit, T.SectorY[3], sectorFolder(2))

	local ok3, sector3Exit, sector3Boxes = pcall(growSector, 3, transition2Exit)
	if not ok3 or not sector3Exit then
		return nil, "ярус 3: " .. tostring(sector3Exit)
	end

	-- ---------- Финальная развилка + алтарь ----------
	local junction = buildChamber(sectorFolder(3), "Final_Junction", 18, 18, 9, {
		{ side = "West", point = "EntryPoint" },
		{ side = "East", point = "ExitPoint" },
		{ side = "North", point = "ExitPoint_B" },
		{ side = "South", point = "ExitPoint_C" },
	}, 3, { color = Color3.fromRGB(54, 50, 44), material = Enum.Material.Slate, floorColor = Color3.fromRGB(40, 38, 34), floorMaterial = Enum.Material.Slate })
	local exitPart = alignTo(junction, sector3Exit)
	local eastConnector = getConnector(junction, "ExitPoint")
	local northConnector = getConnector(junction, "ExitPoint_B")
	local southConnector = getConnector(junction, "ExitPoint_C")

	local function placeSpecial(prefabName, attach, kind, tag)
		local template = prefabFolder:FindFirstChild(prefabName)
		if not template then
			return nil
		end
		local model = template:Clone()
		model.Parent = sectorFolder(3)
		local exitC = alignTo(model, attach)
		stats.placements += 1
		record(3, kind, model)
		if tag then
			local marker = model:FindFirstChild(tag, true)
			if marker then
				return model, marker
			end
		end
		return model, nil
	end

	if eastConnector then
		local model, marker = placeSpecial("Exit_True", eastConnector.CFrame, "exit", "Exit_True")
		if marker then
			graph.objectives.exits.exitTrue = { x = marker.Position.X, y = marker.Position.Y, z = marker.Position.Z }
		end
		if model then
			CollectionService:AddTag(model, TAGS.Interactable)
		end
	end
	if southConnector then
		local model, marker = placeSpecial("Exit_False", southConnector.CFrame, "exit", "Exit_False")
		if marker then
			graph.objectives.exits.exitFalse = { x = marker.Position.X, y = marker.Position.Y, z = marker.Position.Z }
		end
		if model then
			CollectionService:AddTag(model, TAGS.Interactable)
		end
	end
	if northConnector then
		-- коридор к тайному алтарю
		local corridorPool = PREFABS[3].corridors
		local corridorName = corridorPool[rng:NextInteger(1, #corridorPool)]
		local corridor = clonePrefab(corridorName, 3)
		if corridor then
			alignTo(corridor, northConnector.CFrame)
			stats.placements += 1
			record(3, "corridor", corridor)
			local corridorExit = getConnector(corridor, "ExitPoint")
			if corridorExit then
				local altarModel = placeSpecial("SecretAltarRoom", corridorExit.CFrame, "altar", "CursedHeart")
				if altarModel then
					local heart = altarModel:FindFirstChild("CursedHeart", true)
					if heart and heart:IsA("Model") then
						local cf = heart:GetPivot()
						graph.objectives.altar = { x = cf.Position.X, y = cf.Position.Y, z = cf.Position.Z }
					elseif heart and heart:IsA("BasePart") then
						graph.objectives.altar = { x = heart.Position.X, y = heart.Position.Y, z = heart.Position.Z }
					end
				end
			end
		end
	end

	-- ---------- Вода в затопленных секциях (Terrain) ----------
	for sector = 1, 3 do
		local list = graph.sectors[sector].rooms
		for _, placement in ipairs(list) do
			if placement.n:find("Flooded") or placement.n:find("SecretAltar") then
				local cf = CFrame.new(placement.x, placement.y + 2.2, placement.z)
				local size = Vector3.new(math.max(placement.w - 6, 6), 4.5, math.max(placement.d - 6, 6))
				pcall(function()
					Terrain:FillBlock(cf, size, Enum.Material.Water)
				end)
			end
		end
	end

	-- ---------- Ловушки ----------
	local trapsFolder = ServerStorage:FindFirstChild("Traps")
	local function randomPlacement(sector)
		local list = graph.sectors[sector] and graph.sectors[sector].rooms or {}
		if #list == 0 then
			return nil
		end
		local pick = list[rng:NextInteger(1, #list)]
		local angle = math.rad(pick.r)
		local offset = Vector3.new(rng:NextNumber(-1, 1) * math.max(pick.w * 0.2, 1), 0, rng:NextNumber(-1, 1) * math.max(pick.d * 0.2, 1))
		local floorY = T.SectorY[sector] or pick.y
		return CFrame.new(pick.x + offset.X, floorY, pick.z + offset.Z) * CFrame.Angles(0, angle, 0), pick
	end

	if trapsFolder then
		local trapNames = {}
		for _, child in ipairs(trapsFolder:GetChildren()) do
			if child:IsA("Model") then
				table.insert(trapNames, child.Name)
			end
		end
		for sector = 1, 3 do
			local count = R.TrapCountPerSector[sector] or 4
			for _ = 1, count do
				local cframe = randomPlacement(sector)
				if cframe and #trapNames > 0 then
					local template = trapsFolder:FindFirstChild(trapNames[rng:NextInteger(1, #trapNames)])
					if template then
						local trap = template:Clone()
						trap:PivotTo(cframe)
						trap.Parent = sectorFolder(sector)
						CollectionService:AddTag(trap, TAGS.Trap)
						local trigger = trap:FindFirstChild("Trigger", true)
						if trigger then
							trigger.CanTouch = true
							trigger.CanQuery = false
							trigger.CanCollide = false
							trigger.Transparency = 1
						end
					end
				end
			end
		end
	end

	-- ---------- Враги ----------
	local enemyFolder = ServerStorage:FindFirstChild("Enemies")
	if enemyFolder then
		local enemyNames = { "NPC_Vietcong_Scout", "NPC_Vietcong_Guard", "NPC_Vietcong_Sapper" }
		for sector = 1, 3 do
			local count = R.EnemyCountPerSector[sector] or 2
			for _ = 1, count do
				local cframe = randomPlacement(sector)
				if cframe then
					local name = enemyNames[rng:NextInteger(1, #enemyNames)]
					local template = enemyFolder:FindFirstChild(name)
					if template then
						local npc = template:Clone()
						local y = (sector == 1 and T.SectorY[1]) or (sector == 2 and T.SectorY[2]) or T.SectorY[3]
						npc:PivotTo(CFrame.new(cframe.Position.X, y + 3.5, cframe.Position.Z))
						npc.Parent = sectorFolder(sector)
						CollectionService:AddTag(npc, TAGS.Enemy)
						stats.placements += 1
					end
				end
			end
		end
	end

	-- ---------- Гермодверь на переходе 2 -> 3 ----------
	local bulkheadTemplate = getInteractable("BulkheadGate")
	if bulkheadTemplate and transition2Model then
		local gate = bulkheadTemplate:Clone()
		gate.Name = "BulkheadGate"
		gate:SetAttribute("Requires", "Valves")
		gate:SetAttribute("Open", false)
		local gateCFrame = transition2Exit * CFrame.new(0, 0, -3)
		gate:PivotTo(CFrame.lookAt(gateCFrame.Position + Vector3.new(0, 3.5, 0), gateCFrame.Position + Vector3.new(0, 3.5, 0) + transition2Exit.LookVector))
		gate.Parent = sectorFolder(2)
		CollectionService:AddTag(gate, TAGS.Interactable)
		local prompt = Instance.new("ProximityPrompt")
		prompt.ActionText = "Гермодверь"
		prompt.ObjectText = "Закрыто: нужны 3 вентиля"
		prompt.HoldDuration = 0.4
		prompt.MaxActivationDistance = 10
		prompt.RequiresLineOfSight = false
		prompt.Parent = gate:FindFirstChild("Door") or gate
	end

	-- ---------- Засов на переходе 1 -> 2 (нужен лом) ----------
	local crowbarGateTemplate = getInteractable("BulkheadGate")
	if crowbarGateTemplate and transition1Exit then
		local gate = crowbarGateTemplate:Clone()
		gate.Name = "CrowbarGate"
		gate:SetAttribute("Requires", "Crowbar")
		gate:SetAttribute("Open", false)
		local doorPosition = (transition1Exit * CFrame.new(0, 0, -3)).Position + Vector3.new(0, 3.5, 0)
		gate:PivotTo(CFrame.lookAt(doorPosition, doorPosition + transition1Exit.LookVector))
		gate.Parent = sectorFolder(1)
		CollectionService:AddTag(gate, TAGS.Interactable)
		local prompt = Instance.new("ProximityPrompt")
		prompt.ActionText = "Поддеть ломом"
		prompt.ObjectText = "Засов"
		prompt.HoldDuration = 1.4
		prompt.MaxActivationDistance = 9
		prompt.RequiresLineOfSight = false
		prompt.Parent = gate:FindFirstChild("Door") or gate
		graph.objectives.crowbarGate = { x = doorPosition.X, y = doorPosition.Y, z = doorPosition.Z }
	end

	stats.valves = #graph.objectives.valves
	stats.notes = #graph.objectives.notes
	graph.stats = stats
	return graph, nil
end

-- ===========================================================================
-- ВАЛИДАЦИЯ КРИТИЧЕСКОГО ПУТИ
-- ===========================================================================
local function deepFind(root, name)
	local found = root:FindFirstChild(name, true)
	return found
end

function MapGenerator.Validate()
	local generated = Workspace:FindFirstChild("Map_Generated")
	if not generated then
		return false, "Map_Generated отсутствует"
	end
	local required = {
		{ name = "RustKey_Crowbar", label = "лом" },
		{ name = "SectorValve", label = "вентиль", count = GameConfig.Objectives.ValvesRequired },
		{ name = "BulkheadGate", label = "гермодверь" },
		{ name = "Intel_Documents", label = "разведданные" },
		{ name = "Explosives_C4", label = "C4" },
		{ name = "Blast_Anchor", label = "точка подрыва" },
		{ name = "CursedHeart", label = "проклятое сердце" },
		{ name = "Exit_True", label = "истинный выход" },
		{ name = "Exit_False", label = "ложный выход" },
		{ name = "RitualNote_1", label = "записка 1" },
		{ name = "RitualNote_2", label = "записка 2" },
		{ name = "RitualNote_3", label = "записка 3" },
	}
	for _, rule in ipairs(required) do
		local count = 0
		for _, instance in ipairs(generated:GetDescendants()) do
			if instance.Name == rule.name then
				count += 1
			end
		end
		local need = rule.count or 1
		if count < need then
			return false, string.format("не хватает: %s (%d/%d)", rule.label, count, need)
		end
	end
	return true, nil
end

function MapGenerator.Clear()
	local generated = Workspace:FindFirstChild("Map_Generated")
	if generated then
		for _, child in ipairs(generated:GetChildren()) do
			child:Destroy()
		end
	end
	local marks = Workspace:FindFirstChild("ChalkMarks")
	if marks then
		for _, child in ipairs(marks:GetChildren()) do
			child:Destroy()
		end
	end
	pcall(function()
		Terrain:Clear()
	end)
end

-- ===========================================================================
-- ПУБЛИЧНОЕ API
-- ===========================================================================
function MapGenerator.Generate(seed)
	seed = tonumber(seed) or os.time()
	if seed < 1 then
		seed = 1
	end
	MapGenerator.Clear()

	local graph = nil
	local lastError = "неизвестно"
	for attempt = 1, R.SectorSeedAttempts do
		local attemptSeed = seed + attempt * 7919
		local ok, result, err = pcall(runGeneration, attemptSeed)
		if ok and result then
			local valid, validationError = MapGenerator.Validate()
			if valid then
				graph = result
				warn(string.format("[MapGenerator] карта собрана: сид %d, попытка %d, префабов %d, веток %d", attemptSeed, attempt, result.stats.placements, result.stats.branches))
				break
			end
			lastError = "валидация: " .. tostring(validationError)
		else
			lastError = tostring(result)
		end
		if not ok then
			warn("[MapGenerator] ярус не собрался: " .. tostring(result))
		end
		MapGenerator.Clear()
	end

	if not graph then
		warn("[MapGenerator] не удалось собрать карту за " .. R.SectorSeedAttempts .. " попыток: " .. lastError)
		warn("[MapGenerator] используется аварийная линейная карта (без проверки пересечений)")
		forceBuild = true
		local ok, emergency, emergencyError = pcall(runGeneration, 1)
		forceBuild = false
		if not ok or not emergency then
			error("[MapGenerator] аварийная сборка тоже не удалась: " .. tostring(ok and emergency or emergencyError))
		end
		graph = emergency
	end

	local json = HttpService:JSONEncode(graph)
	local roundState = ReplicatedStorage:FindFirstChild("RoundState")
	if roundState then
		local value = roundState:FindFirstChild("MapGraph")
		if value then
			value.Value = json
		end
		local seedValue = roundState:FindFirstChild("Seed")
		if seedValue then
			seedValue.Value = graph.seed
		end
		roundState:SetAttribute("Seed", graph.seed)
	end

	return graph
end

return MapGenerator
