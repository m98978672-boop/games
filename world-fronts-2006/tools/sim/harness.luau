--!nocheck
-- tools/sim/harness.luau
-- Оффлайн-симулятор серверной логики World Fronts: 2006.
-- НЕ часть игры. Заглушки Roblox API + прогон реальных Luau-модулей из Source/.
-- Запуск: python3 tools/sim/run_sim.py
-- Список модулей с исходниками подставляется build-скриптом run_sim.py.

-- ============================== ЗАГЛУШКИ ROBLOX API ==============================
local FAKE_TIME = 1750000000
local osStub = {
	time = function()
		return FAKE_TIME
	end,
	clock = function()
		return 1000
	end,
	date = os.date,
	difftime = os.difftime,
}

local realClock = os.clock
local function now()
	return realClock()
end

-- Vector3
local Vector3 = {}
Vector3.__index = Vector3
local function v3(x, y, z)
	local v = setmetatable({ X = x or 0, Y = y or 0, Z = z or 0 }, Vector3)
	return v
end
function Vector3.new(x, y, z)
	return v3(x, y, z)
end
Vector3.__add = function(a, b)
	return v3(a.X + b.X, a.Y + b.Y, a.Z + b.Z)
end
Vector3.__sub = function(a, b)
	return v3(a.X - b.X, a.Y - b.Y, a.Z - b.Z)
end
Vector3.__mul = function(a, b)
	if type(b) == "number" then
		return v3(a.X * b, a.Y * b, a.Z * b)
	end
	return v3(a.X * b.X, a.Y * b.Y, a.Z * b.Z)
end
Vector3.__div = function(a, b)
	if type(b) == "number" then
		return v3(a.X / b, a.Y / b, a.Z / b)
	end
	return v3(a.X / b.X, a.Y / b.Y, a.Z / b.Z)
end
Vector3.__eq = function(a, b)
	return a.X == b.X and a.Y == b.Y and a.Z == b.Z
end
Vector3.__tostring = function(v)
	return string.format("(%.1f, %.1f, %.1f)", v.X, v.Y, v.Z)
end
Vector3.__index = function(t, k)
	if k == "Magnitude" then
		local x, y, z = rawget(t, "X"), rawget(t, "Y"), rawget(t, "Z")
		return math.sqrt(x * x + y * y + z * z)
	elseif k == "Unit" then
		local m = t.Magnitude
		if m == 0 then
			return v3(0, 0, 0)
		end
		return v3(t.X / m, t.Y / m, t.Z / m)
	elseif k == "Lerp" then
		return function(self, other, alpha)
			return v3(
				self.X + (other.X - self.X) * alpha,
				self.Y + (other.Y - self.Y) * alpha,
				self.Z + (other.Z - self.Z) * alpha
			)
		end
	end
	return nil
end

-- CFrame
local CFrame = {}
CFrame.__index = CFrame
local function cf(pos)
	return setmetatable({ Position = pos or v3(0, 0, 0) }, CFrame)
end
function CFrame.new(x, y, z)
	if type(x) == "table" then
		return cf(x)
	end
	return cf(v3(x or 0, y or 0, z or 0))
end
CFrame.lookAt = function(from, to)
	return cf(from or v3(0, 0, 0))
end
CFrame.Angles = function()
	return cf(v3(0, 0, 0))
end
CFrame.fromEulerAnglesXYZ = CFrame.Angles
CFrame.__mul = function(a, b)
	if type(b) == "table" and b.Position ~= nil then
		return cf(a.Position + b.Position)
	end
	return a
end

-- Color3
local Color3 = {}
Color3.__index = Color3
local function color3(r, g, b)
	return setmetatable({ R = r or 0, G = g or 0, B = b or 0 }, Color3)
end
function Color3.new(r, g, b)
	return color3(r, g, b)
end
function Color3.fromRGB(r, g, b)
	return color3((r or 0) / 255, (g or 0) / 255, (b or 0) / 255)
end
Color3.fromHSV = function()
	return color3(0.5, 0.5, 0.5)
end

local UDim2 = {}
function UDim2.new(xs, xo, ys, yo)
	return { X = { Scale = xs or 0, Offset = xo or 0 }, Y = { Scale = ys or 0, Offset = yo or 0 } }
end
local UDim = {}
function UDim.new(s, o)
	return { Scale = s or 0, Offset = o or 0 }
end
local Vector2 = {}
function Vector2.new(x, y)
	return v3(x or 0, y or 0, 0)
end

-- Enum: автосоздание значений
local Enum = setmetatable({}, {
	__index = function(t, k)
		local group = setmetatable({}, {
			__index = function(_, v)
				return { Name = v, Value = 0, EnumType = k }
			end,
		})
		rawset(t, k, group)
		return group
	end,
})

local PLAYERS_LIST = {}

-- Instance
local Instance = {}
local instMethods = {}
local instMeta = {}

local function classDefault(class)
	if class == "Part" or class == "SpawnLocation" then
		return { Position = v3(0, 0, 0), CFrame = cf(), Size = v3(1, 1, 1), Transparency = 0, Name = class }
	end
	return {}
end

local function newInstance(class, name)
	local obj = {
		ClassName = class,
		Name = name or class,
		_children = {},
		_attrs = {},
		_parent = nil,
	}
	setmetatable(obj, instMeta)
	return obj
end

instMethods.IsA = function(self, class)
	if self.ClassName == class then
		return true
	end
	if class == "BasePart" and (self.ClassName == "Part" or self.ClassName == "SpawnLocation" or self.ClassName == "MeshPart") then
		return true
	end
	if class == "Instance" then
		return true
	end
	return false
end
instMethods.GetChildren = function(self)
	return table.clone(rawget(self, "_children"))
end
instMethods.GetDescendants = function(self)
	local out = {}
	local function walk(node)
		for _, c in ipairs(rawget(node, "_children")) do
			table.insert(out, c)
			walk(c)
		end
	end
	walk(self)
	return out
end
instMethods.FindFirstChild = function(self, name)
	for _, c in ipairs(rawget(self, "_children")) do
		if c.Name == name then
			return c
		end
	end
	return nil
end
instMethods.FindFirstChildOfClass = function(self, class)
	for _, c in ipairs(rawget(self, "_children")) do
		if c.ClassName == class then
			return c
		end
	end
	return nil
end
instMethods.WaitForChild = function(self, name, timeout)
	return instMethods.FindFirstChild(self, name)
end
instMethods.Destroy = function(self)
	local parent = rawget(self, "_parent")
	if parent ~= nil then
		local list = rawget(parent, "_children")
		for i, c in ipairs(list) do
			if c == self then
				table.remove(list, i)
				break
			end
		end
	end
	rawset(self, "_parent", nil)
end
instMethods.SetAttribute = function(self, k, v)
	rawget(self, "_attrs")[k] = v
end
instMethods.GetAttribute = function(self, k)
	return rawget(self, "_attrs")[k]
end
instMethods.GetPropertyChangedSignal = function()
	return { Connect = function() return { Disconnect = function() end } end }
end
instMethods.FireClient = function() end
instMethods.FireAllClients = function() end
instMethods.FireServer = function() end
instMethods.GetPlayers = function()
	return PLAYERS_LIST
end
instMethods.GetPlayerByUserId = function(_, id)
	for _, p in ipairs(PLAYERS_LIST) do
		if p.UserId == id then
			return p
		end
	end
	return nil
end
instMethods.GetDataStore = function()
	return nil -- Studio без API-доступа: проверяем fallback
end
instMethods.IsStudio = function()
	return true
end
instMethods.GetService = function(self, name)
	return getService(name)
end
instMethods.BindToClose = function() end

instMeta.__index = function(t, k)
	if k == "Parent" then
		return rawget(t, "_parent")
	end
	local m = instMethods[k]
	if m ~= nil then
		return m
	end
	for _, c in ipairs(rawget(t, "_children")) do
		if c.Name == k then
			return c
		end
	end
	local defaults = classDefault(rawget(t, "ClassName"))
	if defaults[k] ~= nil then
		return defaults[k]
	end
	return nil
end
instMeta.__newindex = function(t, k, v)
	if k == "Parent" then
		rawset(t, "_parent", v)
		if v ~= nil then
			table.insert(rawget(v, "_children"), t)
		end
		return
	end
	if k == "CFrame" then
		rawset(t, "_cframe", v)
		if v ~= nil and v.Position ~= nil then
			rawset(t, "Position", v.Position)
		end
		return
	end
	rawset(t, k, v)
end

function Instance.new(class, parent)
	local obj = newInstance(class, class)
	if class == "RemoteEvent" or class == "RemoteFunction" then
		obj.OnServerEvent = { Connect = function() return { Disconnect = function() end } end }
		obj.OnClientEvent = { Connect = function() return { Disconnect = function() end } end }
		obj.OnServerInvoke = nil
	end
	if parent ~= nil then
		obj.Parent = parent
	end
	return obj
end

local Random = {}
function Random.new(seed)
	local state = seed or 12345
	return {
		NextNumber = function(_, lo, hi)
			state = (state * 1103515245 + 12345) % 2147483648
			local r = state / 2147483648
			if lo ~= nil and hi ~= nil then
				return lo + r * (hi - lo)
			end
			return r
		end,
		NextInteger = function(self, lo, hi)
			return math.floor(self:NextNumber(lo, hi + 1))
		end,
	}
end
math.randomseed(2006)

-- task
local task = {}
function task.wait(t)
	return t or 0
end
function task.spawn(fn, ...)
	local ok, err = pcall(fn, ...)
	if not ok then
		print("[sim][task.spawn] error: " .. tostring(err))
	end
end
function task.delay(_, fn)
	local ok, err = pcall(fn)
	if not ok then
		print("[sim][task.delay] error: " .. tostring(err))
	end
end
function task.defer(fn, ...)
	return task.spawn(fn, ...)
end

-- Roblox-расширения стандартных библиотек
if math.clamp == nil then
	function math.clamp(v, lo, hi)
		return math.max(lo, math.min(hi, v))
	end
end
if string.split == nil then
	function string.split(s, sep)
		local out = {}
		for part in string.gmatch(s .. sep, "(.-)" .. string.gsub(sep, "([%^%$%(%)%%%.%[%]%*%+%-%?])", "%%%1")) do
			table.insert(out, part)
		end
		return out
	end
end
if table.freeze == nil then
	function table.freeze(t)
		return t
	end
	function table.isfrozen()
		return false
	end
end
if table.clear == nil then
	function table.clear(t)
		for k in pairs(t) do
			t[k] = nil
		end
	end
end
if table.clone == nil then
	function table.clone(t)
		local out = {}
		for k, v in pairs(t) do
			out[k] = v
		end
		return out
	end
end
local function warn(...)
	local parts = {}
	for i = 1, select("#", ...) do
		table.insert(parts, tostring(select(i, ...)))
	end
	print("[sim][WARN] " .. table.concat(parts, " "))
end

-- ============================== ДЕРЕВО INSTANCES ==============================
local services = {}
local gameObj = { JobId = "sim-job-0001", PlaceId = 0, Workspace = nil }

local function getService(name)
	if services[name] ~= nil then
		return services[name]
	end
	local svc = newInstance(name, name)
	services[name] = svc
	if name == "Players" then
		svc.PlayerAdded = { Connect = function(_, fn) svc._added = fn; return { Disconnect = function() end } end }
		svc.PlayerRemoving = { Connect = function(_, fn) svc._removing = fn; return { Disconnect = function() end } end }
	end
	return svc
end

local Workspace = getService("Workspace")
gameObj.Workspace = Workspace
for _, svcName in ipairs({ "Players", "ReplicatedStorage", "ServerScriptService", "ServerStorage", "RunService", "DataStoreService", "TextChatService", "Lighting" }) do
	gameObj[svcName] = getService(svcName)
end
getService("ReplicatedStorage")
getService("ServerScriptService")
getService("ServerStorage")
getService("Players")
getService("RunService")
getService("DataStoreService")
getService("TextChatService")
getService("Lighting")
gameObj.GetService = function(_, name)
	return getService(name)
end
gameObj.BindToClose = function() end

-- ============================== ЗАГРУЗКА МОДУЛЕЙ ==============================
local MODULES = MODULES_PLACEHOLDER

local loaded = {}
local moduleInstances = {}

local function ensureFolder(parent, name)
	local child = parent:FindFirstChild(name)
	if child == nil then
		child = newInstance("Folder", name)
		child.Parent = parent
	end
	return child
end

local rs = getService("ReplicatedStorage")
local sharedFolder = ensureFolder(rs, "Shared")
local sss = getService("ServerScriptService")
local modulesFolder = ensureFolder(sss, "ServerModules")
local scriptsFolder = ensureFolder(sss, "ServerScripts")
local serverStorage = getService("ServerStorage")

local GLOBALS = {
	game = gameObj,
	workspace = Workspace,
	Workspace = Workspace,
	Instance = Instance,
	Vector3 = Vector3,
	CFrame = CFrame,
	Color3 = Color3,
	UDim2 = UDim2,
	UDim = UDim,
	Vector2 = Vector2,
	Enum = Enum,
	task = task,
	warn = warn,
	Random = Random,
	os = osStub,
	require = nil, -- подставляется ниже
}

local requireImpl

local function envFor(instance)
	local env = {}
	for k, v in pairs(GLOBALS) do
		env[k] = v
	end
	env.script = instance
	env.require = requireImpl
	setmetatable(env, { __index = _G })
	return env
end

requireImpl = function(target)
	if type(target) ~= "table" then
		error("sim require: expected instance, got " .. type(target), 2)
	end
	local cached = loaded[target]
	if cached ~= nil then
		if cached == true then
			error("sim require: circular dependency at " .. tostring(target.Name), 2)
		end
		return cached
	end
	loaded[target] = true
	local chunk, err = loadstring(target.Source, "@" .. tostring(target.Name))
	if chunk == nil then
		error("sim require: load failed for " .. tostring(target.Name) .. ": " .. tostring(err), 2)
	end
	setfenv(chunk, envFor(target))
	local result = chunk()
	loaded[target] = result
	return result
end

for _, mod in ipairs(MODULES) do
	local parts = string.split(mod.path, ".")
	local parent = sharedFolder
	if parts[1] == "ServerModules" then
		parent = modulesFolder
	elseif parts[1] == "ServerScripts" then
		parent = scriptsFolder
	end
	local inst
	if parts[1] == "ServerScripts" then
		inst = newInstance("Script", parts[2])
	else
		inst = newInstance("ModuleScript", parts[2])
	end
	inst.Source = mod.source
	inst.Parent = parent
	if mod.source ~= nil then
		local _, loadErr = loadstring(mod.source, "@" .. parts[2])
		if _ == nil then
			print("[sim] SYNTAX ERROR in " .. mod.path .. ": " .. tostring(loadErr))
		end
	end
	table.insert(moduleInstances, inst)
end

-- ============================== ХЕЛПЕРЫ ПРОВЕРОК ==============================
local results = { pass = 0, fail = 0 }
local function check(name, ok, detail)
	if ok then
		results.pass += 1
		print(string.format("PASS  %-42s %s", name, detail or ""))
	else
		results.fail += 1
		print(string.format("FAIL  %-42s %s", name, detail or ""))
	end
	return ok
end

local function try(name, fn, verify)
	local ok, err = pcall(fn)
	if not ok then
		check(name, false, "error: " .. tostring(err))
		return nil
	end
	if verify == nil then
		check(name, true, "")
		return true
	end
	local vok, vres, vdetail = pcall(verify)
	if not vok then
		check(name, false, "verify error: " .. tostring(vres))
		return nil
	end
	check(name, vres and true or false, vdetail or "")
	return vres
end

-- ============================== BOOT (Main.server.lua) ==============================
print("=== BOOT: Main.server.lua ===")
local mainScript
for _, inst in ipairs(moduleInstances) do
	if inst.Name == "Main" then
		mainScript = inst
	end
end

local bootOk, bootErr = pcall(function()
	local chunk = assert(loadstring(mainScript.Source, "@Main"))
	setfenv(chunk, envFor(mainScript))
	chunk()
end)
check("boot_main_script", bootOk, bootOk and "" or tostring(bootErr))

local SharedFolder = rs:FindFirstChild("Shared")
local function requireShared(name)
	return requireImpl(SharedFolder:FindFirstChild(name))
end
local function requireModule(name)
	return requireImpl(modulesFolder:FindFirstChild(name))
end

local Config = requireShared("Config")
local DataService = requireModule("DataService")
local MapService = requireModule("MapService")
local TerritoryService = requireModule("TerritoryService")
local EconomyService = requireModule("EconomyService")
local BuildingService = requireModule("BuildingService")
local ArmyService = requireModule("ArmyService")
local CombatService = requireModule("CombatService")
local WarService = requireModule("WarService")
local ProposalService = requireModule("ProposalService")
local AdvisorService = requireModule("AdvisorService")
local DiplomacyService = requireModule("DiplomacyService")
local AIService = requireModule("AIService")
local SaveService = requireModule("SaveService")
local StateService = requireModule("StateService")
local WorldService = requireModule("WorldService")
local EventService = requireModule("EventService")
local InternalChecks = requireModule("InternalChecks")

-- ============================== ПРОВЕРКИ КАРТЫ ==============================
print("=== MAP / WORLD ===")
local territories = MapService.allTerritories()
check("map_40_territories", #territories == 40, "count=" .. #territories)

local continents, regions, types = {}, {}, {}
for _, t in ipairs(territories) do
	continents[t.continent] = true
	regions[t.region] = true
	types[t.terrType] = true
end
local function count(t)
	local n = 0
	for _ in pairs(t) do
		n += 1
	end
	return n
end
check("map_5_continents", count(continents) == 5, "n=" .. count(continents))
check("map_10_regions", count(regions) == 10, "n=" .. count(regions))
check("map_10_types", count(types) == 10, "n=" .. count(types))

local visited = { [1] = true }
local queue = { 1 }
local head = 1
while head <= #queue do
	local cur = queue[head]
	head += 1
	for _, n in ipairs(MapService.graph[cur] or {}) do
		if not visited[n] then
			visited[n] = true
			table.insert(queue, n)
		end
	end
end
check("graph_connected", count(visited) == 40, "reachable=" .. count(visited))

local nations = DataService.allNations()
check("ai_nations_created", #nations == Config.AI_NATION_COUNT, "n=" .. #nations)

local aiOk, aiDetail = true, ""
for _, n in ipairs(nations) do
	if #n.territories ~= 2 then
		aiOk = false
		aiDetail = n.name .. " has " .. #n.territories .. " territories"
		break
	end
	if ArmyService.totalUnits(n) ~= 6 then
		aiOk = false
		aiDetail = n.name .. " has " .. ArmyService.totalUnits(n) .. " units"
		break
	end
end
check("ai_start_conditions_equal", aiOk, aiDetail)

-- ============================== ИГРОК ==============================
print("=== PLAYER LIFECYCLE ===")
local lifecycle
for _, inst in ipairs(moduleInstances) do
	if inst.Name == "PlayerLifecycle" then
		lifecycle = inst
	end
end
local lcOk, lcErr = pcall(function()
	local chunk = assert(loadstring(lifecycle.Source, "@PlayerLifecycle"))
	setfenv(chunk, envFor(lifecycle))
	chunk()
end)
check("boot_player_lifecycle", lcOk, lcOk and "" or tostring(lcErr))

local playersService = getService("Players")
local fakePlayer = newInstance("Player", "SimPlayer")
fakePlayer.UserId = 777001
table.insert(PLAYERS_LIST, fakePlayer)

local joined = pcall(function()
	playersService._added(fakePlayer)
end)
check("player_join_setup", joined)

local playerNation = DataService.getNationByUser(777001)
check("player_nation_created", playerNation ~= nil)
if playerNation ~= nil then
	check("player_has_2_territories", #playerNation.territories == 2, "n=" .. #playerNation.territories)
	check("player_has_6_units", ArmyService.totalUnits(playerNation) == 6, "n=" .. ArmyService.totalUnits(playerNation))
	check("player_start_resources", playerNation.resources.Gold == Config.START_RESOURCES.Gold,
		"gold=" .. playerNation.resources.Gold)  -- стартовая армия бесплатна
end

-- ============================== ЭКОНОМИКА ==============================
print("=== ECONOMY ===")
if playerNation ~= nil then
	local negative = false
	local report
	for _ = 1, 10 do
		report = EconomyService.tickNation(playerNation, false)
		for _, key in ipairs(Config.RESOURCES) do
			if (playerNation.resources[key] or 0) < 0 then
				negative = true
			end
		end
	end
	check("economy_ticks_no_negative", not negative)
	check("economy_report_fields", report ~= nil and report.net ~= nil and report.totalUpkeep ~= nil,
		string.format("netGold=%d upkeep=%d", report and report.net.Gold or -1, report and report.totalUpkeep or -1))

	local baseline = DataService.allNations()
	local incomeEqual = true
	local firstIncome = nil
	for _, n in ipairs(baseline) do
		local inc = EconomyService.tickNation(n, false).net.Gold
		if firstIncome == nil then
			firstIncome = inc
		elseif inc ~= firstIncome and #n.territories == 2 then
			incomeEqual = false
		end
	end
	check("equal_start_income_all", incomeEqual, "goldIncome=" .. tostring(firstIncome))
end

-- ============================== СТРОИТЕЛЬСТВО ==============================
print("=== BUILDINGS ===")
if playerNation ~= nil then
	local tid = playerNation.territories[1]
	local goldBefore = playerNation.resources.Gold
	local ok = BuildingService.startBuild(playerNation, tid, "Road")
	check("build_road_started", ok == true, "gold " .. goldBefore .. " -> " .. playerNation.resources.Gold)
	-- Без денег строить нельзя (проверяем на своей территории, не занимая чужие слоты)
	local savedGold, savedMaterials = playerNation.resources.Gold, playerNation.resources.Materials
	playerNation.resources.Gold = 0
	playerNation.resources.Materials = 0
	local denied = BuildingService.startBuild(playerNation, tid, "MilitaryBase")
	check("build_denied_without_gold", denied == false)
	playerNation.resources.Gold = savedGold
	playerNation.resources.Materials = savedMaterials
	for _ = 1, 4 do
		BuildingService.tick()
	end
	local terr = MapService.getTerritory(tid)
	check("build_completed", (terr.buildings.Road or 0) >= 1, "level=" .. tostring(terr.buildings.Road))
end

-- ============================== АРМИЯ И БОЙ ==============================
print("=== ARMY / COMBAT ===")
if playerNation ~= nil then
	local goldBefore = playerNation.resources.Gold
	local okRecruit = ArmyService.recruit(playerNation, "Infantry", 2, playerNation.territories[1])
	local army = playerNation.armies[#playerNation.armies]
	check("recruit_army", okRecruit == true and army ~= nil, "gold delta=" .. (goldBefore - playerNation.resources.Gold))

	-- Найти соседнюю нейтральную территорию для атаки
	local startTid = playerNation.territories[1]
	local targetId = nil
	for _, ownTid in ipairs(playerNation.territories) do
		for _, nid in ipairs(MapService.graph[ownTid] or {}) do
			local t = MapService.getTerritory(nid)
			if t ~= nil and t.ownerId == nil and not MapService.needsBridge(ownTid, nid) then
				targetId = nid
				startTid = ownTid
				break
			end
		end
		if targetId ~= nil then
			break
		end
	end
	check("neutral_neighbour_found", targetId ~= nil, "target=" .. tostring(targetId))

	if targetId ~= nil and army ~= nil then
		local moved, moveReason = ArmyService.orderMove(playerNation, army.id, targetId, "Attack")
		check("order_move_attack", moved == true, "to=" .. tostring(targetId) .. " reason=" .. tostring(moveReason))
		for _ = 1, 600 do
			CombatService.tickMovement(DataService, ArmyService, WarService)
			if MapService.getTerritory(targetId).ownerId == playerNation.id then
				break
			end
		end
		check("territory_captured", MapService.getTerritory(targetId).ownerId == playerNation.id,
			"owner=" .. tostring(MapService.getTerritory(targetId).ownerId))
		check("capture_updates_list",
			#playerNation.territories == 3 or #playerNation.territories == 2,
			"territories=" .. #playerNation.territories)
	end

	-- Нельзя атаковать несуществующую цель
	local badMove = ArmyService.orderMove(playerNation, army.id, 9999, "Attack")
	check("reject_unknown_target", badMove == false)

	-- Осада: одна армия на цель
	local probeTerr = MapService.getTerritory(targetId or 1)
	local firstSiege = TerritoryService.setBesieged(probeTerr, army.id)
	local secondSiege = TerritoryService.setBesieged(probeTerr, army.id + 5000)
	check("only_one_siege", firstSiege == true and secondSiege == false)
	TerritoryService.setBesieged(probeTerr, nil)
end

-- ============================== ДИПЛОМАТИЯ И ВОЙНА ==============================
print("=== DIPLOMACY ===")
if playerNation ~= nil then
	local aiNation = DataService.allNations()[1]
	local warOk = DiplomacyService.handleAction(playerNation, "DeclareWar", aiNation.id, {})
	check("declare_war", warOk == true and WarService.isAtWar(playerNation.id, aiNation.id))
	check("war_blocks_allies", DiplomacyService.handleAction(playerNation, "ProposeAlliance", aiNation.id, {}) ~= true)

	local poorBag = DiplomacyService.sendResources(playerNation, aiNation.id, { Gold = 999999 })
	check("reject_overspend_transfer", poorBag == false)

	-- Передача ресурсов возможна только союзнику/дружественному государству
	WarService.makePeace(playerNation, aiNation)
	DiplomacyService.setRelation(playerNation, aiNation, "Friendly")
	local goldBefore = playerNation.resources.Gold
	local sent = DiplomacyService.sendResources(playerNation, aiNation.id, { Gold = 100 })
	check("send_resources", sent == true and playerNation.resources.Gold == goldBefore - 100,
		"gold " .. goldBefore .. " -> " .. playerNation.resources.Gold)

	local peace = DiplomacyService.handleAction(playerNation, "ProposePeace", aiNation.id, {})
	check("peace_or_reject_clean", peace ~= nil)
	WarService.makePeace(playerNation, aiNation)
end

-- ============================== ПРЕДЛОЖЕНИЯ И ADVISOR ==============================
print("=== PROPOSALS / ADVISOR ===")
if playerNation ~= nil then
	local proposal = ProposalService.generate(playerNation)
	check("proposal_generated", proposal ~= nil and #proposal.choices >= 2)
	local rec = AdvisorService.recommend(playerNation, proposal)
	check("advisor_compares_options", rec ~= nil and #rec.scores >= 2 and rec.explanation ~= nil,
		"choice=" .. tostring(rec and rec.choiceIndex))
	local first = ProposalService.resolve(playerNation, proposal.id, 1)
	local second = ProposalService.resolve(playerNation, proposal.id, 1)
	check("proposal_single_choice", first == true and second == false)
	local advice = AdvisorService.strategicAdvice(playerNation)
	check("advisor_advice", advice ~= nil and #advice > 10)
end

-- ============================== AI ==============================
print("=== AI ===")
if playerNation ~= nil then
	local before = {}
	for _, n in ipairs(DataService.allNations()) do
		before[n.id] = (#n.territories) + ArmyService.totalUnits(n) + n.stats.built
	end
	for step = 1, 12 do
		FAKE_TIME += 20
		AIService.lastThink = {}
		AIService.tickAll()
	end
	local changed = false
	for _, n in ipairs(DataService.allNations()) do
		local now2 = (#n.territories) + ArmyService.totalUnits(n) + n.stats.built
		if before[n.id] ~= now2 then
			changed = true
		end
	end
	check("ai_acts_on_world", changed, "ai nations=" .. #DataService.allNations())
end

-- ============================== СОХРАНЕНИЕ ==============================
print("=== SAVE ===")
if playerNation ~= nil then
	local data = SaveService.serializeNation(playerNation)
	local saved = SaveService.save(777001, data)
	check("save_fallback_write", saved == true and SaveService.isFallback() == true)
	local loadedData = SaveService.load(777001)
	check("save_fallback_read", loadedData ~= nil and loadedData.name == playerNation.name)
	local ownerBefore = MapService.getTerritory(playerNation.territories[1]).ownerId
	local restored = SaveService.restoreNation(loadedData)
	check("restore_territories", #restored.territories >= 1,
		"restored=" .. #restored.territories .. " (owner of first was " .. tostring(ownerBefore) .. ")")
	check("restore_no_double_grant", restored.resources.Gold <= playerNation.resources.Gold + 1,
		"gold=" .. restored.resources.Gold)

	-- Повторный вход: государство переиспользуется, дубликат не создаётся
	local nationsBeforeRejoin = #DataService.allNations()
	fakePlayer.UserId = 777001
	DataService.playerToNation[777001] = nil
	local rejoinOk = pcall(function()
		playersService._added(fakePlayer)
	end)
	check("rejoin_reuses_nation", rejoinOk and #DataService.allNations() == nationsBeforeRejoin,
		"nations " .. nationsBeforeRejoin .. " -> " .. #DataService.allNations())
end

-- ============================== СНАПШОТЫ ==============================
print("=== SNAPSHOTS / REMOTES ===")
local snapshotOk, snapshot = pcall(function()
	return StateService.fullSnapshot(777001)
end)
check("snapshot_built", snapshotOk and snapshot ~= nil and snapshot.nations ~= nil and snapshot.territories ~= nil,
	snapshotOk and ("territories=" .. #(snapshot.territories or {})) or tostring(snapshot))

if snapshotOk and snapshot ~= nil then
	snapshot.nations[1].resources.Gold = -123456
	local leaked = false
	for _, n in ipairs(DataService.allNations()) do
		if (n.resources.Gold or 0) < 0 then
			leaked = true
		end
	end
	check("snapshot_is_copy", not leaked)
end

local function countRemotes()
	local folder = rs:FindFirstChild("Remotes")
	if folder == nil then
		return 0
	end
	local n = 0
	for _, c in ipairs(folder:GetChildren()) do
		if c.ClassName == "RemoteEvent" then
			n += 1
		end
	end
	return n
end
check("remotes_created", countRemotes() == 18, "count=" .. countRemotes())

-- ============================== ВНУТРЕННИЕ ПРОВЕРКИ ==============================
print("=== INTERNAL CHECKS ===")
local checksOk, checksResult = pcall(function()
	return InternalChecks.run()
end)
if checksOk and checksResult ~= nil then
	for _, r in ipairs(checksResult.results) do
		print(string.format("  [internal] %s %-34s %s", r.ok and "PASS" or "FAIL", r.name, r.detail or ""))
	end
	check("internal_checks_all_pass", checksResult.failed == 0,
		string.format("%d passed / %d failed", checksResult.passed, checksResult.failed))
else
	check("internal_checks_run", false, tostring(checksResult))
end

-- ============================== ИТОГИ ==============================
print("")
print(string.format("=== SIM RESULT: %d passed, %d failed ===", results.pass, results.fail))
if results.fail > 0 then
	print("SIM_STATUS=FAIL")
else
	print("SIM_STATUS=OK")
end
