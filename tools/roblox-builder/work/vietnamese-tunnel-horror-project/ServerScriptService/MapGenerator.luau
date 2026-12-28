-- ServerScriptService/MapGenerator (ModuleScript)
-- Процедурная сборка карты забега в Workspace/Map_Runtime из префабов ServerStorage/MapModules.
-- Коннекторы: EntryPoint модуля в (0,0,0), движение вперёд по -Z; ExitPoint — куда ставить следующий модуль.
-- Вызывается LobbyManager перед высадкой: MapGenerator.Generate() -> true/false.
-- Гарантирует критический путь: RustKey_Crowbar (Сектор 1), 3 вентиля + все комнаты (Сектор 2),
-- Exit_True/Exit_False и SecretAltarRoom (Сектор 3). При неудаче — Retry-Seed до 25 попыток.
-- Сектор 2 собирается детерминированным каркасом-«змейкой» (комнаты на критическом пути,
-- вентили в боковых тупиках): старая очередь терминалов физически не могла выдать все комнаты.
-- Также ведёт кислород: атрибуты игрока Underwater/Oxygen по объёмам WaterVolume/AirPocket.

local Players = game:GetService("Players")
local ServerStorage = game:GetService("ServerStorage")

local MapGenerator = {}

local templates = {} -- имя -> Model-префаб из ServerStorage/MapModules
local placedBoxes = {} -- занятые AABB {min, max}
local records = {} -- {name, sector, folder, markers}
local rng = Random.new(1968)
local generated = false
local seedUsed = 0
local oxygenStarted = false
local inWater, inAir = {}, {}

local MARKERS = {
	TrapPoint = true, CrawlTrapPoint = true, ItemPoint = true, EnemySpawn = true,
	KeyPoint = true, ValvePoint = true, ScreamerPoint = true,
}

local FILLERS = {
	[1] = {"S1_Straight", "S1_Straight", "S1_Long", "S1_Crawl", "S1_TurnL", "S1_TurnR"},
	[2] = {"S2_Straight", "S2_Straight", "S2_Long", "S2_Crawl", "S2_TurnL", "S2_TurnR"},
	[3] = {"S3_Straight", "S3_Straight", "S3_TurnL", "S3_TurnR"},
}
local TRAPS = {
	[1] = {"Trap_PunjiPit", "Trap_TripwireGrenade", "Trap_CartridgeSpike", "Trap_BambooWhip"},
	[2] = {"Trap_SpikedPendulum", "Trap_PunjiPit", "Trap_TripwireGrenade", "Trap_BambooViper", "Trap_SpiderHole"},
	[3] = {"Trap_PunjiPit", "Trap_SpiderHole", "Trap_BambooViper", "Trap_FalseCollapse"},
}
local ENEMIES = {
	[1] = {"Scout", "Scout"},
	[2] = {"Guard", "Guard", "Sapper"},
	[3] = {"Sapper", "Scout"},
}
local ENEMY_TEMPLATE = {
	Scout = "NPC_Vietcong_Scout", Guard = "NPC_Vietcong_Guard", Sapper = "NPC_Vietcong_Sapper",
}

local function deadEndName(sector) return "S" .. sector .. "_DeadEnd" end
local function pickFiller(sector)
	local pool = FILLERS[sector]
	return pool[rng:NextInteger(1, #pool)]
end
-- прямые участки без поворотов: для каркаса Сектора 2 и боковых ответвлений к тупикам
local STRAIGHTISH = {
	[1] = {"S1_Straight", "S1_Straight", "S1_Long", "S1_Crawl"},
	[2] = {"S2_Straight", "S2_Straight", "S2_Long", "S2_Crawl"},
	[3] = {"S3_Straight", "S3_Straight"},
}
local function pickStraightish(sector)
	local pool = STRAIGHTISH[sector]
	return pool[rng:NextInteger(1, #pool)]
end
local function pickFork(sector)
	if sector == 1 and rng:NextNumber() < 0.5 then return "S1_Cross" end
	return "S" .. sector .. "_Fork"
end

---------------------------------------------------------------- ПАПКИ / ШАБЛОНЫ
local function runtimeFolder()
	local f = workspace:FindFirstChild("Map_Runtime")
	if not f then
		f = Instance.new("Folder")
		f.Name = "Map_Runtime"
		f.Parent = workspace
	end
	return f
end

local function sectorFolder(sector)
	local root = runtimeFolder()
	local f = root:FindFirstChild("Sector" .. sector)
	if not f then
		f = Instance.new("Folder")
		f.Name = "Sector" .. sector
		f:SetAttribute("Sector", sector)
		f.Parent = root
	end
	return f
end

local function loadTemplates()
	local root = ServerStorage:FindFirstChild("MapModules")
	if not root then
		warn("[MapGenerator] Нет ServerStorage/MapModules — мир ещё строится или не собран")
		return false
	end
	-- перечитываем каждый раз: во время авто-сборки мира набор может быть частичным,
	-- кэшировать его нельзя (иначе Generate навсегда останется с полупустым набором)
	templates = {}
	for _, d in ipairs(root:GetDescendants()) do
		if d:IsA("Model") and d:GetAttribute("ModuleName") then
			templates[d.Name] = d
		end
	end
	local count = 0
	for _ in pairs(templates) do count += 1 end
	if count < 20 then
		warn(("[MapGenerator] Префабов карты только %d (норма ~45) — мир ещё строится, подожди и попробуй ещё раз"):format(count))
		return false
	end
	return true
end

---------------------------------------------------------------- ГЕОМЕТРИЯ
local function boxFromCF(cf, size)
	local min = Vector3.new(math.huge, math.huge, math.huge)
	local max = Vector3.new(-math.huge, -math.huge, -math.huge)
	local hx, hy, hz = size.X / 2, size.Y / 2, size.Z / 2
	for _, sx in ipairs({-1, 1}) do
		for _, sy in ipairs({-1, 1}) do
			for _, sz in ipairs({-1, 1}) do
				local p = cf * Vector3.new(sx * hx, sy * hy, sz * hz)
				min = Vector3.new(math.min(min.X, p.X), math.min(min.Y, p.Y), math.min(min.Z, p.Z))
				max = Vector3.new(math.max(max.X, p.X), math.max(max.Y, p.Y), math.max(max.Z, p.Z))
			end
		end
	end
	-- небольшая усадка: стыки коннекторов合法но касаются/перекрываются на <1 stud
	local s = Vector3.new(0.8, 0.8, 0.8)
	return {min = min + s, max = max - s}
end

local function overlaps(a, b)
	return a.min.X < b.max.X and b.min.X < a.max.X
		and a.min.Y < b.max.Y and b.min.Y < a.max.Y
		and a.min.Z < b.max.Z and b.min.Z < a.max.Z
end

-- Классификация выходов по направлению: L / R / F относительно входа модуля
local function classifyExits(exits, baseCF)
	local out = {}
	local right = baseCF.RightVector
	for _, e in ipairs(exits) do
		local d = e.cf.LookVector:Dot(right)
		local dir = d > 0.5 and "R" or (d < -0.5 and "L" or "F")
		if not out[dir] then out[dir] = e.cf end
	end
	return out
end

local function pickMainDir(cls)
	if cls.F then return "F" end
	local dirs = {}
	for d in pairs(cls) do table.insert(dirs, d) end
	return dirs[rng:NextInteger(1, #dirs)]
end

---------------------------------------------------------------- ВОДА / КИСЛОРОД
local function playerOfPart(hit)
	local character = hit:FindFirstAncestorOfClass("Model")
	if not character then return nil end
	return Players:GetPlayerFromCharacter(character)
end

local function watchVolume(part, store, resize)
	if resize then part.Size = resize end
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = true
	part.Transparency = 1
	part.Touched:Connect(function(hit)
		if hit.Name ~= "HumanoidRootPart" then return end
		local p = playerOfPart(hit)
		if p then store[p] = (store[p] or 0) + 1 end
	end)
	part.TouchEnded:Connect(function(hit)
		if hit.Name ~= "HumanoidRootPart" then return end
		local p = playerOfPart(hit)
		if p and store[p] then
			store[p] -= 1
			if store[p] <= 0 then store[p] = nil end
		end
	end)
end

local function startOxygen()
	if oxygenStarted then return end
	oxygenStarted = true
	local function resetPlayer(p)
		p:SetAttribute("Oxygen", 100)
		p:SetAttribute("Underwater", false)
		p.CharacterAdded:Connect(function()
			p:SetAttribute("Oxygen", 100)
			p:SetAttribute("Underwater", false)
		end)
	end
	Players.PlayerAdded:Connect(resetPlayer)
	for _, p in ipairs(Players:GetPlayers()) do resetPlayer(p) end
	local bindables = ServerStorage:WaitForChild("Bindables", 10)
	local deploy = bindables and bindables:FindFirstChild("DeploySquad")
	if deploy then
		deploy.Event:Connect(function(squad)
			for _, p in ipairs(squad) do
				p:SetAttribute("Oxygen", 100)
				p:SetAttribute("Underwater", false)
			end
		end)
	end
	task.spawn(function()
		while true do
			task.wait(0.25)
			for _, p in ipairs(Players:GetPlayers()) do
				if p:GetAttribute("Deployed") then
					local uw = (inWater[p] or 0) > 0 and (inAir[p] or 0) == 0
					p:SetAttribute("Underwater", uw)
					local o2 = p:GetAttribute("Oxygen") or 100
					if uw then o2 = math.max(0, o2 - 1.75) else o2 = math.min(100, o2 + 6.25) end
					p:SetAttribute("Oxygen", o2)
					if o2 <= 0 then
						local hum = p.Character and p.Character:FindFirstChildOfClass("Humanoid")
						if hum and hum.Health > 0 then hum:TakeDamage(2) end
					end
				end
			end
		end
	end)
end

---------------------------------------------------------------- УСТАНОВКА МОДУЛЕЙ
local function placeModule(name, linkCF, folder, ignoreOverlap)
	local prefab = templates[name]
	if not prefab then
		warn("[MapGenerator] Нет префаба модуля: " .. name)
		return nil
	end
	if not ignoreOverlap then
		local pcf, psize = prefab:GetBoundingBox()
		local cand = boxFromCF(linkCF * pcf, psize)
		for _, b in ipairs(placedBoxes) do
			if overlaps(cand, b) then return nil end
		end
	end

	local clone = prefab:Clone()
	local exits, markers, volumes = {}, {}, {}
	for _, d in ipairs(clone:GetDescendants()) do
		if d:IsA("BasePart") then
			if d.Name == "ExitPoint" then
				table.insert(exits, {cf = linkCF * d.CFrame, index = d:GetAttribute("Index") or 1})
			elseif d.Name == "WaterVolume" then
				table.insert(volumes, {part = d, store = inWater})
			elseif d.Name == "AirPocket" then
				table.insert(volumes, {part = d, store = inAir, resize = Vector3.new(5, 2.5, 10)})
			elseif MARKERS[d.Name] then
				markers[d.Name] = markers[d.Name] or {}
				table.insert(markers[d.Name], linkCF * d.CFrame)
				if d.Name == "ScreamerPoint" then d.CanTouch = true end
			end
		end
	end

	clone:PivotTo(linkCF)
	clone.Parent = folder
	for _, v in ipairs(volumes) do watchVolume(v.part, v.store, v.resize) end

	local cf, size = clone:GetBoundingBox()
	table.insert(placedBoxes, boxFromCF(cf, size))
	table.insert(records, {
		name = name,
		sector = folder:GetAttribute("Sector"),
		folder = folder,
		model = clone,
		markers = markers,
	})
	return clone, exits
end

local function placeTry(name, linkCF, folder)
	local clone, exits = placeModule(name, linkCF, folder, false)
	if clone then return clone, exits, true end
	clone, exits = placeModule(name, linkCF, folder, true)
	return clone, exits, false
end

local function capAt(exitCF, folder, sector)
	placeModule("S" .. sector .. "_Cap", exitCF, folder, true)
end

---------------------------------------------------------------- ВЕТКИ И ЦЕПОЧКИ
local branch -- forward declaration

local function placeTerminus(name, linkCF, folder, state)
	local clone = placeModule(name, linkCF, folder, false)
	if clone then
		if string.sub(name, 1, 5) == "Room_" or name == "SecretAltarRoom" then
			state.rooms[name] = true
		end
		return clone
	end
	return nil
end

branch = function(exitCF, sector, folder, terminusName, depth, state)
	local link = exitCF
	-- развилка в начале ветки: умножает слоты под терминальные модули
	if depth < 2 and #state.terminiQueue > 0 then
		local forkName = pickFork(sector)
		local clone, exits = placeModule(forkName, link, folder, false)
		if clone then
			local cls = classifyExits(exits, link)
			local main = pickMainDir(cls)
			for dir, cf in pairs(cls) do
				if dir ~= main then
					local nextT = table.remove(state.terminiQueue, 1)
					if nextT then
						branch(cf, sector, folder, nextT, depth + 1, state)
					else
						capAt(cf, folder, sector)
					end
				end
			end
			link = cls[main]
		end
	end
	-- 0-1 модуль-филлер перед терминальным
	if rng:NextNumber() < 0.6 then
		local clone, exits = placeModule(pickFiller(sector), link, folder, false)
		if clone and exits[1] then link = exits[1].cf end
	end
	-- терминальный модуль
	local clone = placeTerminus(terminusName, link, folder, state)
	if not clone and terminusName == "S3_SecretPassage" then
		clone = placeModule(terminusName, link, folder, true) -- критический путь: стык важнее AABB
	end
	if not clone then
		local dn = deadEndName(sector)
		if terminusName ~= dn then
			clone = placeTerminus(dn, link, folder, state)
		end
		if not clone and terminusName == dn then
			clone = placeModule(dn, link, folder, true) -- тупик с ключом/вентилем не теряем из-за AABB
		end
		if not clone then capAt(link, folder, sector) end
		return
	end
	-- потайной проход: фронт закрываем, боковой лаз ведёт в алтарь
	if terminusName == "S3_SecretPassage" then
		local spExits = {}
		for _, e in ipairs(clone:GetDescendants()) do
			if e:IsA("BasePart") and e.Name == "ExitPoint" then
				table.insert(spExits, {cf = e.CFrame, index = e:GetAttribute("Index") or 1})
			end
		end
		local cls = classifyExits(spExits, link)
		if cls.F then capAt(cls.F, folder, sector) end
		for _, dir in ipairs({"L", "R"}) do
			local cf = cls[dir]
			if cf then
				if not state.altarPlaced then
					local altar = placeTerminus("SecretAltarRoom", cf, folder, state)
					if not altar then
						altar = placeModule("SecretAltarRoom", cf, folder, true) -- fallback: стык важнее AABB
					end
					if altar then
						state.altarPlaced = true
					else
						capAt(cf, folder, sector)
					end
				else
					capAt(cf, folder, sector)
				end
			end
		end
	end
end

local function spine(sector, folder, startLink, template, state)
	local link = startLink
	for _, token in ipairs(template) do
		local name = token
		if token == "RAND" then name = pickFiller(sector)
		elseif token == "FORK" then name = pickFork(sector) end

		local clone, exits = placeModule(name, link, folder, false)
		if not clone then clone, exits = placeModule(name, link, folder, true) end
		if not clone or #exits == 0 then return nil end

		local cls = classifyExits(exits, link)
		local main = pickMainDir(cls)
		for dir, cf in pairs(cls) do
			if dir ~= main then
				local nextT = table.remove(state.terminiQueue, 1)
				if nextT then
					branch(cf, sector, folder, nextT, 0, state)
				elseif rng:NextNumber() < 0.7 then
					branch(cf, sector, folder, deadEndName(sector), 0, state)
				else
					capAt(cf, folder, sector)
				end
			end
		end
		link = cls[main]
	end
	return link
end

local function expectExit(name, link, folder)
	local clone, exits = placeTry(name, link, folder)
	if not clone or #exits == 0 then return nil end
	local cls = classifyExits(exits, link)
	local main = pickMainDir(cls)
	return cls[main]
end

local function hatchLink()
	local surface = workspace:FindFirstChild("Map_Surface")
	local hatch = surface and surface:FindFirstChild("HatchLid", true)
	if hatch and hatch:IsA("BasePart") then
		local cf = hatch.CFrame
		local yaw = math.atan2(-cf.LookVector.X, -cf.LookVector.Z)
		return CFrame.new(cf.Position.X, 0, cf.Position.Z) * CFrame.Angles(0, yaw, 0)
	end
	warn("[MapGenerator] Не нашёл HatchLid на Map_Surface — стартую с (-7,0,0)")
	return CFrame.new(-7, 0, 0)
end

---------------------------------------------------------------- СБОРКА ЗАБЕГА
local function shuffle(list)
	for i = #list, 2, -1 do
		local j = rng:NextInteger(1, i)
		list[i], list[j] = list[j], list[i]
	end
	return list
end

---------------------------------------------------------------- КАРКАС СЕКТОРА 2 (гарантированный)
-- Старая схема (очередь терминалов + вложенные развилки) не могла выдать все комнаты:
-- две FORK на спину порождали максимум 6 слотов при очереди из 7, а Room_DeepSector
-- стояла последней и не назначалась никогда. Здесь критический путь фиксирован:
-- шахта -> HQ -> (прямая -> развилка R/L -> прямая -> комната) x4 -> затвор -> шахта.
-- Направления поворотов чередуются R,L,R,L: путь идёт змейкой по широким ячейкам (~36 studs),
-- комнаты 24x24 не перекрываются. Случайность — длины/типы прямых участков, порядок комнат
-- (кроме HQ) и длина боковых ответвлений к тупикам с вентилями.
local function buildSector2(startLink, folder, state)
	local roomOrder = shuffle({"Room_Warehouse", "Room_Medbay", "Room_Torture", "Room_DeepSector"})
	local function straight(link) return expectExit(pickStraightish(2), link, folder) end
	local function roomAt(link, index)
		local name = roomOrder[index]
		state.rooms[name] = true
		return expectExit(name, link, folder)
	end
	local function forkTurn(link, mainDir)
		local clone, exits = placeTry("S2_Fork", link, folder)
		if not clone or #exits == 0 then return nil end
		local cls = classifyExits(exits, link)
		local mainCF = cls[mainDir]
		local sideCF = cls[mainDir == "L" and "R" or "L"]
		if not mainCF or not sideCF then return nil end
		-- боковое ответвление: короткий прямой участок (иногда лаз) и тупик — там вентиль
		local sideLink = sideCF
		if rng:NextNumber() < 0.75 then
			local sideClone, sideExits = placeTry(pickStraightish(2), sideLink, folder)
			if sideClone and sideExits[1] then sideLink = sideExits[1].cf end
		end
		placeTry(deadEndName(2), sideLink, folder)
		return mainCF
	end

	local link = straight(startLink)
	if not link then return nil end
	state.rooms.Room_HQ = true
	link = expectExit("Room_HQ", link, folder)
	for i = 1, 4 do
		if not link then return nil end
		link = straight(link)
		if not link then return nil end
		link = forkTurn(link, i % 2 == 1 and "R" or "L")
		if not link then return nil end
		link = straight(link)
		if not link then return nil end
		link = roomAt(link, i)
	end
	return link
end

local function buildSectors(seed)
	rng = Random.new(seed)
	placedBoxes = {}
	records = {}

	local root = runtimeFolder()
	for _, c in ipairs(root:GetChildren()) do c:Destroy() end
	local f1, f2, f3 = sectorFolder(1), sectorFolder(2), sectorFolder(3)

	local state = {terminiQueue = {}, rooms = {}, altarPlaced = false, exitsPlaced = false}

	local link = hatchLink()
	link = expectExit("S1_Shaft", link, f1)
	if not link then return false end

	state.terminiQueue = {"S1_DeadEnd"}
	link = spine(1, f1, link, {"RAND", "RAND", "FORK", "RAND", "RAND"}, state)
	if not link then return false end
	link = expectExit("S1_Gate", link, f1)
	if not link then return false end
	link = expectExit("S1_Shaft", link, f1)
	if not link then return false end

	link = buildSector2(link, f2, state)
	if not link then return false end
	link = expectExit("S2_Gate", link, f2)
	if not link then return false end
	link = expectExit("S2_Shaft", link, f2)
	if not link then return false end

	state.terminiQueue = {"S3_SecretPassage", "S3_DeadEnd"} -- проход с алтарём назначаем первым
	link = spine(3, f3, link, {"RAND", "S3_Submerged", "RAND", "FORK"}, state)
	if not link then return false end

	-- финальная развилка: налево Exit_True, направо Exit_False
	local ffClone, ffExits = placeTry("FinalFork", link, f3)
	if not ffClone then return false end
	local cls = classifyExits(ffExits, link)
	local placedTrue, placedFalse = false, false
	if cls.L then placedTrue = placeModule("Exit_True", cls.L, f3, false) ~= nil or placeModule("Exit_True", cls.L, f3, true) ~= nil end
	if cls.R then placedFalse = placeModule("Exit_False", cls.R, f3, false) ~= nil or placeModule("Exit_False", cls.R, f3, true) ~= nil end
	state.exitsPlaced = placedTrue and placedFalse

	return true, state
end

---------------------------------------------------------------- РАССТАНОВКА СОДЕРЖИМОГО
local function placeItemClone(itemName, cf, folder)
	local items = ServerStorage:FindFirstChild("Items")
	local prefab = items and items:FindFirstChild(itemName)
	if not prefab then return nil end
	local clone = prefab:Clone()
	clone:PivotTo(cf)
	clone.Parent = folder
	return clone
end

local function placeTrapClone(trapName, cf, folder)
	local traps = ServerStorage:FindFirstChild("Traps")
	local prefab = traps and traps:FindFirstChild(trapName)
	if not prefab then return nil end
	local clone = prefab:Clone()
	clone:PivotTo(cf)
	clone.Parent = folder
	return clone
end

local function placeEnemyClone(kind, cf, folder, sector)
	local enemies = ServerStorage:FindFirstChild("Enemies")
	local prefab = enemies and enemies:FindFirstChild(ENEMY_TEMPLATE[kind])
	if not prefab then return nil end
	local clone = prefab:Clone()
	clone:PivotTo(cf * CFrame.Angles(0, math.rad(180), 0))
	clone:SetAttribute("EnemyKind", kind)
	clone:SetAttribute("Sector", sector)
	clone.Parent = folder
	return clone
end

local function furnish(state)
	state.keyPlaced = false
	state.valvesPlaced = 0

	-- ключ от затвора Сектора 1 — в первом тупике ветки
	for _, rec in ipairs(records) do
		if rec.name == "S1_DeadEnd" and rec.markers.KeyPoint then
			if placeItemClone("RustKey_Crowbar", rec.markers.KeyPoint[1], rec.folder) then
				state.keyPlaced = true
			end
			break
		end
	end
	if not state.keyPlaced then
		-- запасная точка: любая размеченная точка Сектора 1 (критический путь важнее тупика)
		for _, key in ipairs({"ItemPoint", "EnemySpawn", "TrapPoint", "CrawlTrapPoint"}) do
			if state.keyPlaced then break end
			for _, rec in ipairs(records) do
				if rec.sector == 1 and rec.markers[key] then
					if placeItemClone("RustKey_Crowbar", rec.markers[key][1], rec.folder) then
						state.keyPlaced = true
					end
					break
				end
			end
		end
	end

	-- 3 вентиля Сектора 2
	local valvePoints = {}
	for _, rec in ipairs(records) do
		if rec.sector == 2 and rec.markers.ValvePoint then
			for _, cf in ipairs(rec.markers.ValvePoint) do table.insert(valvePoints, {cf = cf, folder = rec.folder}) end
		end
	end
	shuffle(valvePoints)
	for i = 1, math.min(3, #valvePoints) do
		if placeItemClone("SectorValve", valvePoints[i].cf, valvePoints[i].folder) then
			state.valvesPlaced += 1
		end
	end
	if state.valvesPlaced < 3 then
		local extra = {}
		for _, rec in ipairs(records) do
			if rec.sector == 2 then
				for _, key in ipairs({"ItemPoint", "EnemySpawn", "TrapPoint"}) do
					local points = rec.markers[key]
					if points then
						for _, cf in ipairs(points) do table.insert(extra, {cf = cf, folder = rec.folder}) end
					end
				end
			end
		end
		shuffle(extra)
		for _, pt in ipairs(extra) do
			if state.valvesPlaced >= 3 then break end
			if placeItemClone("SectorValve", pt.cf, pt.folder) then
				state.valvesPlaced += 1
			end
		end
	end

	-- расходка по ItemPoint
	for _, rec in ipairs(records) do
		local points = rec.markers.ItemPoint
		if points then
			for _, cf in ipairs(points) do
				if rng:NextNumber() < 0.45 then
					local itemName = rng:NextNumber() < 0.55 and "AmmoBox" or "BatteryPickup"
					placeItemClone(itemName, cf, rec.folder)
				end
			end
		end
	end

	-- ловушки
	local trapChance = {[1] = 0.3, [2] = 0.45, [3] = 0.4}
	for _, rec in ipairs(records) do
		if rec.markers.TrapPoint then
			for _, cf in ipairs(rec.markers.TrapPoint) do
				if rng:NextNumber() < trapChance[rec.sector] then
					local pool = TRAPS[rec.sector]
					placeTrapClone(pool[rng:NextInteger(1, #pool)], cf, rec.folder)
				end
			end
		end
		if rec.markers.CrawlTrapPoint and rng:NextNumber() < 0.5 then
			local pool = {"Trap_BambooWhip", "Trap_CartridgeSpike"}
			placeTrapClone(pool[rng:NextInteger(1, #pool)], rec.markers.CrawlTrapPoint[1], rec.folder)
		end
	end

	-- враги по EnemySpawn с квотами по секторам
	for sector = 1, 3 do
		local points = {}
		for _, rec in ipairs(records) do
			if rec.sector == sector and rec.markers.EnemySpawn then
				for _, cf in ipairs(rec.markers.EnemySpawn) do
					table.insert(points, {cf = cf, folder = rec.folder})
				end
			end
		end
		shuffle(points)
		for i, kind in ipairs(ENEMIES[sector]) do
			local pt = points[i]
			if pt then placeEnemyClone(kind, pt.cf, pt.folder, sector) end
		end
	end
end

---------------------------------------------------------------- ПУБЛИЧНЫЙ API
function MapGenerator.Generate(seed)
	if generated then
		print("[MapGenerator] Карта этого сервера уже готова — отряд высаживается в неё же")
		return true, nil
	end
	if not loadTemplates() then return false, "Нет префабов карты (ServerStorage/MapModules пуст)" end
	startOxygen()

	local baseSeed = seed or (math.floor(os.clock() * 1000) % 100000000 + 1)
	for attempt = 1, 25 do
		local ok, state = buildSectors(baseSeed + attempt - 1)
		if ok then
			furnish(state)
			-- проверяем по фактически поставленным модулям: Room_HQ ставится через spine
			-- (не через placeTerminus) и в state.rooms не попадал — раньше проверка всегда была false
			local placed = {}
			for _, rec in ipairs(records) do placed[rec.name] = true end
			local roomsOk = placed.Room_HQ and placed.Room_Warehouse and placed.Room_Medbay
				and placed.Room_Torture and placed.Room_DeepSector
			local altarOk = placed.SecretAltarRoom == true
			local exitsOk = placed.Exit_True and placed.Exit_False
			if state.keyPlaced and state.valvesPlaced >= 3 and roomsOk and exitsOk and altarOk then
				generated = true
				seedUsed = baseSeed + attempt - 1
				print(("[MapGenerator] Карта готова (seed %d, попытка %d)"):format(seedUsed, attempt))
				return true, nil
			end
			warn(("[MapGenerator] Попытка %d: не собран критический путь (key=%s valves=%d rooms=%s exits=%s altar=%s)"):format(
				attempt, tostring(state.keyPlaced), state.valvesPlaced, tostring(roomsOk), tostring(exitsOk), tostring(altarOk)))
		else
			warn(("[MapGenerator] Попытка %d: цепочка модулей оборвалась, повторяю с новым seed"):format(attempt))
		end
	end
	generated = false
	return false, "Не удалось собрать критический путь карты за 25 попыток"
end

function MapGenerator.IsGenerated() return generated end
function MapGenerator.GetSeed() return seedUsed end

return MapGenerator
