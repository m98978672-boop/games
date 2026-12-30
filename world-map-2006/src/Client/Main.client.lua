-- Клиент: сервер — источник правды (раздел 3). Карта строится из Shared-данных
-- (раздел 22: рисует клиент), состояние партии приходит снимками StateSnapshot
-- и дельтами StateDelta и здесь применяется к интерфейсу и карте.
-- Этапы 2–3: лобби, игра в реальном времени (без ходов), экономика в TopBar, приказы
-- строительства/найма/походов в панели региона, маркеры армий.

local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local BuildingData = require(Shared:WaitForChild("BuildingData"))
local Config = require(Shared:WaitForChild("Config"))
local MapData = require(Shared:WaitForChild("MapData"))
local MapGen = require(Shared:WaitForChild("MapGen"))
local Format = require(Shared:WaitForChild("Format"))
local UnitData = require(Shared:WaitForChild("UnitData"))
local Fog = require(Shared:WaitForChild("Fog"))

local CameraController = require("./CameraController")
local MapRenderer = require("./MapRenderer")
local UnitRenderer = require("./UnitRenderer")
local BattleFx = require("./BattleFx")
local SoundFX = require("./SoundFX")
local StrategicMap = require("./StrategicMap")
local InputController = require("./InputController")
local TopBar = require("./UI/TopBar")
local RegionPanel = require("./UI/RegionPanel")
local LobbyWindow = require("./UI/LobbyWindow")
local ReportWindow = require("./UI/ReportWindow")
local ProposalWindow = require("./UI/ProposalWindow")
local DiplomacyWindow = require("./UI/DiplomacyWindow")
local HelpWindow = require("./UI/HelpWindow")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local camera = workspace.CurrentCamera

camera.CameraType = Enum.CameraType.Scriptable
camera.FieldOfView = Config.Camera.FieldOfView

local remotesFolder = ReplicatedStorage:WaitForChild("Remotes")
local function getRemote(name: string): RemoteEvent
	return remotesFolder:WaitForChild(name) :: RemoteEvent
end
local requestActionRemote = getRemote("RequestAction")
local stateSnapshotRemote = getRemote("StateSnapshot")
local stateDeltaRemote = getRemote("StateDelta")
local battleFxRemote = getRemote("BattleFx")
local showReportRemote = getRemote("ShowReport")
local showProposalRemote = getRemote("ShowProposal")
local notifyRemote = getRemote("Notify")

local COLOR_BY_INDEX: { Color3 } = {}
for i, item in ipairs(Config.Countries.Colors) do
	if item.hue ~= nil then
		COLOR_BY_INDEX[i] = Color3.fromHSV(item.hue, 0.72, 0.96)
	else
		COLOR_BY_INDEX[i] = BrickColor.new(item.brick).Color
	end
end

-- Состояние с сервера.
local gameState: any = nil
local yourUserId = 0
local isHost = false
local isPaused = false
local turnEndsAt = 0

local cameraController: any = nil
-- Камеру ставим сверху сразу, до сборки runtime-карты: пока строится
-- карта, игрок видит запечённую копию из rbxlx уже с высоты «Вся карта»,
-- а не случайный вид от точки спауна. После сборки карты fitView ниже
-- повторится (окно могло измениться). Ошибки на этом этапе не фатальны.
local earlyCameraOk = pcall(function()
	cameraController = CameraController.new(camera)
end)
if earlyCameraOk and cameraController then
	-- Отдельный pcall: если fitView упадёт, контроллер не теряем,
	-- иначе после сборки карты создастся второй с дублями ввода.
	pcall(function()
		cameraController:fitView()
	end)
end
local renderer = MapRenderer.new()
local rendererReady = false
local generatedMap: any = nil
local selectedRegionId: number? = nil

local soundFx: any = SoundFX.new()
local battleFxRef: any = nil
local strategicMapRef: any = nil
local lastPhase = ""
local ownHintShown = false

local function sendAction(action: { [string]: any })
	-- Короткий звук своих приказов (в реальном времени они уходят сразу).
	if action.type == "attack" or action.type == "move" or action.type == "build"
		or action.type == "buildRoad" or action.type == "recruit" or action.type == "autoOrders" then
		soundFx:play("order")
	end
	requestActionRemote:FireServer(action)
end

local topBar: any = nil
local function showHint(text: string)
	if topBar then
		topBar:setHint(text)
	end
end

local function myCountry(): any
	if not gameState then
		return nil
	end
	for _, country in pairs(gameState.countries) do
		if country.userId == yourUserId then
			return country
		end
	end
	return nil
end

-- Туман войны (этап 8): nil = всё видно (настройка выключена или лобби).
local function fogVisibleRegions(): { [number]: boolean }?
	if not gameState or not generatedMap then
		return nil
	end
	if gameState.phase == "lobby" or not (gameState.settings and gameState.settings.fogOfWar) then
		return nil
	end
	local me = myCountry()
	if not me then
		return nil
	end
	local adjacency: { [number]: { number } } = {}
	local land = generatedMap.landNeighbors
	if land then
		for regionId, list in pairs(land) do
			adjacency[regionId] = {}
			for _, other in ipairs(list) do
				table.insert(adjacency[regionId], other)
			end
		end
	end
	for _, pair in ipairs(generatedMap.manualLinks or {}) do
		local defA = MapData.RegionByName[pair.a]
		local defB = MapData.RegionByName[pair.b]
		local a = if defA then defA.id else nil
		local b = if defB then defB.id else nil
		if a and b then
			adjacency[a] = adjacency[a] or {}
			adjacency[b] = adjacency[b] or {}
			table.insert(adjacency[a], b)
			table.insert(adjacency[b], a)
		end
	end
	return Fog.computeVisibleRegions(gameState, me.id, adjacency)
end

local function countryById(countryId: number): any
	if not gameState then
		return nil
	end
	return gameState.countries[countryId]
end

-- Режимы похода/атаки/прогноза: регион, из которого армии должны двинуться.
local moveFromRegionId: number? = nil
local attackFromRegionId: number? = nil
local forecastFromRegionId: number? = nil
local unitRenderer: any = nil

local function edgeKey(a: number, b: number): string
	if a < b then
		return tostring(a) .. "-" .. tostring(b)
	end
	return tostring(b) .. "-" .. tostring(a)
end

-- Коэффициент снабжения региона (раздел 12) на клиенте — та же Дейкстра,
-- что на сервере: нужна для честной подписи в панели региона.
local function clientSupplyCoeff(regionId: number): number?
	if not gameState or not generatedMap then
		return nil
	end
	local country = myCountry()
	if not country then
		return nil
	end
	local region = gameState.regions[regionId]
	if not region or region.owner ~= country.id then
		return nil
	end
	local roads = gameState.roads or {}
	local dist: { [number]: number } = { [country.capitalRegionId] = 0 }
	local settled: { [number]: boolean } = {}
	while true do
		local current: number? = nil
		local currentDist = math.huge
		for id, d in pairs(dist) do
			if not settled[id] and d < currentDist then
				current = id
				currentDist = d
			end
		end
		if current == nil then
			break
		end
		settled[current] = true
		local cur: number = current
		for _, other in ipairs(generatedMap.neighbors[cur] or {}) do
			local otherRegion = gameState.regions[other]
			if otherRegion and otherRegion.owner == country.id and not settled[other] then
				local cost = Config.Supply.NormalCost
				if roads[edgeKey(cur, other)] then
					cost = Config.Supply.RoadCost
				elseif Config.Supply.RoughTerrains[otherRegion.terrain] then
					cost = Config.Supply.RoughCost
				end
				local via = currentDist + cost
				if dist[other] == nil or via < dist[other] then
					dist[other] = via
				end
			end
		end
	end
	local d = dist[regionId]
	if d == nil then
		return Config.Supply.CutOffCoef
	elseif d <= Config.Supply.MidMaxCost then
		return Config.Supply.FullCoef
	elseif d <= Config.Supply.LowMaxCost then
		return Config.Supply.MidCoef
	end
	return Config.Supply.LowCoef
end

local function emptyRegionInfo(neighborCount: number): RegionPanel.RegionInfo
	return {
		ownerName = "нейтральный регион",
		isCapital = false,
		population = 0,
		buildingsText = "нет построек",
		terrain = "?",
		foodStat = 0,
		metalStat = 0,
		oilStat = 0,
		neighborCount = neighborCount,
		supplyText = "Снабжение: —",
		constructionText = "",
		queueText = "",
		armiesText = "Войск нет",
		canControl = false,
		canMove = false,
		moveActive = false,
		moveButtonText = "В поход: выбрать цель",
		canAttack = false,
		attackActive = false,
		attackButtonText = "Атаковать цель…",
		forecastActive = false,
		forecastButtonText = "Прогноз боя…",
		attackOptions = {},
		buildOptions = {},
		roadOptions = {},
		recruitOptions = {},
	}
end

local function buildRegionInfo(regionId: number): RegionPanel.RegionInfo
	local def = MapData.Regions[regionId]
	local dyn = if gameState then gameState.regions[regionId] else nil
	local neighborCount = if generatedMap then #generatedMap.neighbors[regionId] else 0
	if not def then
		return emptyRegionInfo(neighborCount)
	end
	if not dyn then
		local info = emptyRegionInfo(neighborCount)
		info.population = def.population * Config.Economy.NeutralPopulationPerPoint
		info.terrain = RegionPanel.terrainName(def.terrain)
		info.foodStat = def.food
		info.metalStat = def.metal
		info.oilStat = def.oil
		return info
	end

	local me = myCountry()
	local isMine = me ~= nil and dyn.owner == me.id
	local owner = countryById(dyn.owner)
	local buildingsAny: any = dyn.buildings
	local buildingParts: { string } = {}
	for _, bdef in ipairs(BuildingData.List) do
		local level = buildingsAny[bdef.key] or 0
		if level > 0 then
			table.insert(buildingParts, string.format("%s ур.%d", bdef.name, level))
		end
	end

	local constructionText = ""
	if dyn.construction then
		constructionText = string.format(
			"Строится: %s ур.%d — ещё ~%d с.",
			BuildingData.name(dyn.construction.building),
			dyn.construction.targetLevel,
			dyn.construction.turnsLeft * Config.Realtime.MonthSeconds
		)
	end
	local queueParts: { string } = {}
	for _, job in ipairs(dyn.recruitQueue or {}) do
		table.insert(queueParts, string.format(
			"%s ×%d — ~%d с.",
			UnitData.name(job.kind),
			job.count,
			job.turnsLeft * Config.Realtime.MonthSeconds
		))
	end
	local queueText = if #queueParts > 0 then "В найме: " .. table.concat(queueParts, "; ") else ""

	local armyParts: { string } = {}
	local hasMyArmy = false
	if gameState then
		for _, army in pairs(gameState.armies) do
			if army.regionId == regionId and army.count > 0 then
				local text = UnitData.name(army.kind) .. " ×" .. tostring(army.count)
				if #army.path > 0 then
					text ..= " (в пути)"
				end
				table.insert(armyParts, text)
				if me and army.countryId == me.id then
					hasMyArmy = true
				end
			end
		end
	end
	if dyn.owner == 0 and dyn.neutralGarrison > 0 then
		table.insert(armyParts, string.format(
			"Нейтральный гарнизон: ~%d отрядов",
			math.ceil(dyn.neutralGarrison / 10)
		))
	end
	table.sort(armyParts)
	local armiesText = if #armyParts > 0 then "Войска: " .. table.concat(armyParts, ", ") else "Войск нет"
	local fogSet = fogVisibleRegions()
	if fogSet ~= nil and me and not Fog.isGarrisonVisible(gameState, me.id, regionId, fogSet) then
		armiesText = "Войска: неизвестно (туман войны)"
	end

	local supplyText = "Снабжение: —"
	if isMine then
		local coef = clientSupplyCoeff(regionId)
		if coef then
			if coef == Config.Supply.CutOffCoef then
				supplyText = "Снабжение: НЕТ ПУТИ (40%)"
			else
				supplyText = "Снабжение: " .. tostring(math.floor(coef * 100)) .. "%"
			end
		end
	end

	local canControl = isMine and gameState ~= nil and gameState.phase == "orders"

	local buildOptions: { RegionPanel.BuildOption } = {}
	local constructionBusy = dyn.construction ~= nil
	for _, bdef in ipairs(BuildingData.List) do
		local level = buildingsAny[bdef.key] or 0
		local maxed = level >= Config.Buildings.MaxLevel
		local price = 0
		if not maxed then
			price = math.floor(bdef.basePrice * Config.Buildings.LevelPriceMultipliers[level + 1])
		end
		table.insert(buildOptions, {
			key = bdef.key,
			name = bdef.name,
			level = level,
			maxed = maxed,
			busy = constructionBusy,
			price = price,
		})
	end

	local roadOptions: { RegionPanel.RoadOption } = {}
	if isMine and me and generatedMap and gameState then
		local roads = gameState.roads or {}
		local roadWorks = gameState.roadWorks or {}
		for _, nbId in ipairs(generatedMap.landNeighbors[regionId] or {}) do
			local nbDyn = gameState.regions[nbId]
			if nbDyn and nbDyn.owner == me.id then
				local nbDef = MapData.Regions[nbId]
				local key = edgeKey(regionId, nbId)
				table.insert(roadOptions, {
					neighborId = nbId,
					name = if nbDef then nbDef.name else "?",
					hasRoad = roads[key] == true,
					workTurns = roadWorks[key] or 0,
				})
			end
		end
	end

	local recruitOptions: { RegionPanel.RecruitOption } = {}
	for _, udef in ipairs(UnitData.List) do
		local note = ""
		local requiredLevel = buildingsAny[udef.requires] or 0
		if requiredLevel < 1 then
			note = "нужна: " .. BuildingData.name(udef.requires)
		elseif me and (me.resources.money < udef.priceMoney
			or me.resources.metal < udef.priceMetal
			or me.resources.oil < udef.priceOil) then
			note = "нет ресурсов"
		end
		local priceParts: { string } = {}
		if udef.priceMoney > 0 then
			table.insert(priceParts, tostring(udef.priceMoney) .. "$")
		end
		if udef.priceMetal > 0 then
			table.insert(priceParts, tostring(udef.priceMetal) .. " мет.")
		end
		if udef.priceOil > 0 then
			table.insert(priceParts, tostring(udef.priceOil) .. " неф.")
		end
		table.insert(recruitOptions, {
			kind = udef.kind,
			name = udef.name,
			priceText = table.concat(priceParts, " + "),
			turns = udef.productionTurns * Config.Realtime.MonthSeconds,
			note = note,
		})
	end

	-- Кандидаты для быстрой атаки: соседние чужие/нейтральные регионы.
	-- Союзников и страны с мирным договором не предлагаем.
	local attackOptions: { RegionPanel.AttackOption } = {}
	if canControl and hasMyArmy and me and generatedMap and gameState then
		local hasShipOrPlane = false
		for _, army in pairs(gameState.armies) do
			if army.countryId == me.id and army.regionId == regionId and army.count > 0
				and (army.kind == "ship" or army.kind == "plane") then
				hasShipOrPlane = true
				break
			end
		end
		local candidateSet: { [number]: boolean } = {}
		for _, targetId in ipairs(generatedMap.landNeighbors[regionId] or {}) do
			candidateSet[targetId] = true
		end
		for _, pair in ipairs(generatedMap.manualLinks or {}) do
			local defA = MapData.RegionByName[pair.a]
			local defB = MapData.RegionByName[pair.b]
			if defA and defB then
				if defA.id == regionId then
					candidateSet[defB.id] = true
				elseif defB.id == regionId then
					candidateSet[defA.id] = true
				end
			end
		end
		if hasShipOrPlane then
			for _, targetId in ipairs(generatedMap.neighbors[regionId] or {}) do
				candidateSet[targetId] = true
			end
		end
		local candidateIds: { number } = {}
		for targetId in pairs(candidateSet) do
			table.insert(candidateIds, targetId)
		end
		table.sort(candidateIds)
		for _, targetId in ipairs(candidateIds) do
			local targetDyn = gameState.regions[targetId]
			local targetDef = MapData.Regions[targetId]
			if targetDyn and targetDef and targetDyn.owner ~= me.id then
				local blockedByTreaty = false
				if targetDyn.owner > 0 then
					local rel = (gameState.relations or {})[edgeKey(me.id, targetDyn.owner)]
					if rel and (rel.alliance or (rel.nonAggressionUntil or 0) >= gameState.turn) then
						blockedByTreaty = true
					end
				end
				if not blockedByTreaty then
					local targetCountry = countryById(targetDyn.owner)
					table.insert(attackOptions, {
						targetId = targetId,
						name = targetDef.name,
						ownerName = if targetCountry then targetCountry.name else "нейтралы",
					})
				end
			end
		end
	end

	local moveActive = moveFromRegionId == regionId
	return {
		ownerName = if owner then owner.name else "нейтральный регион",
		isCapital = if owner then owner.capitalRegionId == regionId else false,
		population = dyn.population,
		buildingsText = if #buildingParts > 0 then table.concat(buildingParts, ", ") else "нет построек",
		terrain = RegionPanel.terrainName(dyn.terrain),
		foodStat = dyn.foodStat,
		metalStat = dyn.metalStat,
		oilStat = dyn.oilStat,
		neighborCount = neighborCount,
		supplyText = supplyText,
		constructionText = constructionText,
		queueText = queueText,
		armiesText = armiesText,
		canControl = canControl,
		canMove = canControl and hasMyArmy,
		moveActive = moveActive,
		moveButtonText = if moveActive then "Кликните регион цели… (отмена)" else "В поход: выбрать цель",
		canAttack = canControl and hasMyArmy,
		attackActive = attackFromRegionId == regionId,
		attackButtonText = if attackFromRegionId == regionId
			then "Кликните чужой регион… (отмена)"
			else "Атаковать цель…",
		forecastActive = forecastFromRegionId == regionId,
		forecastButtonText = if forecastFromRegionId == regionId
			then "Кликните регион цели прогноза…"
			else "Прогноз боя…",
		attackOptions = attackOptions,
		buildOptions = buildOptions,
		roadOptions = roadOptions,
		recruitOptions = recruitOptions,
	}
end

local panelRef: any = nil
local lobbyRef: any = nil
local reportRef: any = nil
local proposalRef: any = nil
local diplomacyRef: any = nil
local helpRef: any = nil
local proposalIsDiplo = false

local function refreshSelectedPanel()
	if selectedRegionId and panelRef then
		local def = MapData.Regions[selectedRegionId]
		if def then
			panelRef:show(selectedRegionId, def.name, buildRegionInfo(selectedRegionId))
		end
	end
end

-- Маркеры армий (реальное время): каждая армия — отдельный маркер;
-- идущая армия получает позицию между центрами её региона и следующего,
-- неподвижные раскладываются сеткой по региону, чтобы не слипались.
local function refreshUnitsOnly()
	if not (rendererReady and unitRenderer and generatedMap and gameState) then
		return
	end
	local visibleRegions = fogVisibleRegions()
	local meForFog = myCountry()
	local armyIds: { number } = {}
	for id in pairs(gameState.armies) do
		table.insert(armyIds, id)
	end
	table.sort(armyIds)
	local slotByRegion: { [number]: number } = {}
	local markers: { any } = {}
	for _, armyId in ipairs(armyIds) do
		local army = gameState.armies[armyId]
		if army and army.count > 0 then
			local fogOk = visibleRegions == nil or meForFog == nil
				or Fog.isArmyVisible(gameState, meForFog.id, army.countryId, army.regionId, visibleRegions)
			local cent = generatedMap.regionCentroids[army.regionId]
			if fogOk and cent then
				local country = countryById(army.countryId)
				local color = Color3.new(1, 1, 1)
				if country then
					color = COLOR_BY_INDEX[country.colorIndex] or color
				end
				local x, z
				local nextId = if army.path then army.path[1] else 0
				if nextId and nextId ~= 0 and generatedMap.regionCentroids[nextId] then
					local c2 = generatedMap.regionCentroids[nextId]
					local t = math.clamp(army.travel or 0, 0, 1)
					x = cent.x + (c2.x - cent.x) * t + 9
					z = cent.z + (c2.z - cent.z) * t + 9
				else
					local slot = slotByRegion[army.regionId] or 0
					slotByRegion[army.regionId] = slot + 1
					x = cent.x + 9 + ((slot % 3) - 1) * 10
					z = cent.z + 9 + ((math.floor(slot / 3) % 3) - 1) * 10
				end
				table.insert(markers, {
					key = "a" .. tostring(army.id),
					regionId = army.regionId,
					color = color,
					total = army.count,
					kindsPresent = 1,
					x = x,
					z = z,
				})
			end
		end
	end
	unitRenderer:refresh(markers, generatedMap.regionCentroids)
end

local function refreshAll()
	if not gameState then
		return
	end
	if gameState.phase ~= lastPhase then
		if lastPhase == "lobby" and gameState.phase ~= "lobby" and cameraController then
			cameraController:fitView()
		end
		lastPhase = gameState.phase
	end
	if lobbyRef then
		lobbyRef:setVisible(gameState.phase == "lobby")
		if gameState.phase == "lobby" then
			lobbyRef:update(gameState, isHost, yourUserId)
		end
	end
	if rendererReady then
		local colorByRegion: { [number]: Color3 } = {}
		local ownerByRegion: { [number]: number } = {}
		local capitals: { [number]: Color3 } = {}
		for _, country in pairs(gameState.countries) do
			local color = COLOR_BY_INDEX[country.colorIndex] or Color3.new(1, 1, 1)
			for regionId, region in pairs(gameState.regions) do
				if region.owner == country.id then
					colorByRegion[regionId] = color
					ownerByRegion[regionId] = country.id
				end
			end
			if country.alive and country.capitalRegionId ~= 0 then
				capitals[country.capitalRegionId] = color
			end
		end
		local alliedPairs: { [string]: boolean } = {}
		for relKey, rel in pairs(gameState.relations or {}) do
			if rel.alliance then
				alliedPairs[relKey] = true
			end
		end
		local meForColors = myCountry()
		renderer:setRegionColors(colorByRegion, ownerByRegion, if meForColors then meForColors.id else 0)
		renderer:setCapitals(capitals)
		renderer:refreshCountryBorders(ownerByRegion, alliedPairs)
		if strategicMapRef then
			strategicMapRef:setRegionColors(colorByRegion, ownerByRegion, if meForColors then meForColors.id else 0)
			strategicMapRef:setCapitals(capitals)
		end
		refreshUnitsOnly()
	end

	local country = myCountry()
	if topBar then
		if country then
			if not ownHintShown then
				ownHintShown = true
				local ownColor = Config.Countries.Colors[country.colorIndex]
				showHint("Ваша страна — " .. (if ownColor then ownColor.name else "?")
					.. ": её земли светлее прочих. Кликните свой регион и ведите войска!")
			end
			local populationTotal = 0
			for _, region in pairs(gameState.regions) do
				if region.owner == country.id then
					populationTotal += region.population
				end
			end
			local income = country.lastIncome
			local expenses = country.lastExpenses
			topBar:setResourcesText(string.format(
				"Деньги %s (%s) · Еда %s (%s)\nМеталл %s (%s) · Нефть %s (%s)\nЛюди %s тыс. · Довольство %d%s",
				Format.int(country.resources.money),
				Format.delta(income.money - expenses.money),
				Format.int(country.resources.food),
				Format.delta(income.food - expenses.food),
				Format.int(country.resources.metal),
				Format.delta(income.metal - expenses.metal),
				Format.int(country.resources.oil),
				Format.delta(income.oil - expenses.oil),
				Format.int(populationTotal / 1000),
				country.happiness,
				if country.starving then " · ГОЛОД" else ""
			))
			topBar:setTax(country.tax)
			topBar:setAutoReady(false, gameState.phase == "orders")
		else
			topBar:setResourcesText("Деньги — · Еда —\nМеталл — · Нефть —\nЛюди — · Довольство —")
			topBar:setTax("medium")
			topBar:setAutoReady(false, false)
		end
		topBar:setPauseVisible(isHost and gameState.phase == "orders")
		topBar:setPaused(isPaused)
	end
	refreshSelectedPanel()
end

local function applySnapshot(payload: any)
	if type(payload) ~= "table" or type(payload.state) ~= "table" then
		return
	end
	gameState = payload.state
	yourUserId = payload.yourUserId or 0
	isHost = payload.isHost == true
	isPaused = payload.paused == true
	turnEndsAt = payload.turnEndsAt or 0
	refreshAll()
end

local function applyDelta(payload: any)
	if type(payload) ~= "table" then
		return
	end
	isPaused = payload.paused == true
	turnEndsAt = payload.turnEndsAt or turnEndsAt
	if not gameState then
		sendAction({ type = "requestSnapshot" })
		return
	end
	local changes = payload.changes or {}
	local prevOwners: { [string]: number } = {}
	if type(changes.regions) == "table" then
		for regionKey in pairs(changes.regions) do
			local oldRegion = gameState.regions[regionKey]
			prevOwners[regionKey] = if oldRegion then oldRegion.owner else -1
		end
	end
	local onlyArmies = true
	local hasChanges = false
	for key, value in pairs(changes) do
		hasChanges = true
		if key ~= "armies" then
			onlyArmies = false
		end
		if key == "countries" or key == "regions" or key == "armies" then
			for id, entry in pairs(value) do
				gameState[key][id] = entry
			end
		else
			gameState[key] = value
		end
	end
	if not onlyArmies and type(changes.regions) == "table" then
		local meNow = myCountry()
		if meNow then
			for regionKey, entry in pairs(changes.regions) do
				local before = prevOwners[regionKey]
				if before ~= nil and entry and before ~= entry.owner then
					if entry.owner == meNow.id then
						soundFx:play("capture")
					elseif before == meNow.id then
						soundFx:play("lose")
					end
				end
			end
		end
	end
	if hasChanges and onlyArmies then
		-- Частые позиции идущих армий: перекрашивать всю карту не нужно,
		-- двигаем только маркеры (плавно, в UnitRenderer:update).
		refreshUnitsOnly()
	else
		refreshAll()
	end
end

stateSnapshotRemote.OnClientEvent:Connect(applySnapshot)
stateDeltaRemote.OnClientEvent:Connect(applyDelta)
showReportRemote.OnClientEvent:Connect(function(payload: any)
	if reportRef and type(payload) == "table" then
		reportRef:show(payload.turn or 0, payload.lines or {})
	end
end)
battleFxRemote.OnClientEvent:Connect(function(payload: any)
	if battleFxRef and type(payload) == "table" and type(payload.regionId) == "number" then
		battleFxRef:show(payload.regionId, payload.captured == true)
		if strategicMapRef then
			strategicMapRef:showBattle(payload.regionId, payload.captured == true)
		end
		soundFx:play("battle")
		soundFx:play("sword")
		if payload.captured == true then
			soundFx:play("capture")
		end
	end
end)
showProposalRemote.OnClientEvent:Connect(function(payload: any)
	if proposalRef and type(payload) == "table" then
		soundFx:play("ping")
		proposalIsDiplo = payload.diplo == true
		-- Кнопка «Отложить» активна только при первом вручении.
		local me = myCountry()
		payload.canLater = not (me and me.proposalLaterUsed)
		proposalRef:show(payload)
	end
end)
notifyRemote.OnClientEvent:Connect(function(message: any)
	if type(message) == "string" then
		showHint(message)
	end
end)

-- Просим снимок, пока не получили первый (сервер мог отправить до подключения).
task.spawn(function()
	while not gameState do
		sendAction({ type = "requestSnapshot" })
		task.wait(2)
	end
end)

local function pressReady()
	if not gameState then
		return
	end
	if gameState.phase == "lobby" then
		local entry = gameState.lobby[tostring(yourUserId)]
		if entry then
			sendAction({ type = "lobbySetReady", ready = not entry.ready })
		end
	elseif gameState.phase == "orders" then
		-- Реальное время: приказы выполняются сразу, «Готово» не существует.
		-- Пробел в игре ничего не делает.
	end
end

topBar = TopBar.new(playerGui, {
	onFitView = function()
		if cameraController then
			cameraController:fitView()
		end
	end,
	onZoomIn = function()
		if cameraController then
			cameraController:zoomBy(0.75)
		end
	end,
	onZoomOut = function()
		if cameraController then
			cameraController:zoomBy(1 / 0.75)
		end
	end,
	onReady = pressReady,
	onAutoOrders = function()
		sendAction({ type = "autoOrders" })
		showHint("ИИ-приказы отданы: войска двинулись по карте.")
	end,
	onPause = function()
		sendAction({ type = "setPaused", paused = not isPaused })
	end,
	onTax = function(level: string)
		sendAction({ type = "setTax", level = level })
	end,
	onHelp = function()
		if helpRef then
			helpRef:show()
		end
	end,
	onDiplomacy = function()
		if diplomacyRef and gameState then
			local me = myCountry()
			diplomacyRef:show(gameState, if me then me.id else 0)
		else
			showHint("Дипломатия доступна после начала игры.")
		end
	end,
})

panelRef = RegionPanel.new(playerGui, function()
	renderer:setSelected(nil)
	selectedRegionId = nil
	moveFromRegionId = nil
	attackFromRegionId = nil
	forecastFromRegionId = nil
end, {
	onBuild = function(buildingKey: string)
		if selectedRegionId then
			sendAction({ type = "build", regionId = selectedRegionId, building = buildingKey })
		end
	end,
	onBuildRoad = function(neighborId: number)
		if selectedRegionId then
			sendAction({ type = "buildRoad", regionId = selectedRegionId, neighborId = neighborId })
		end
	end,
	onRecruit = function(kind: string, count: number)
		if selectedRegionId then
			sendAction({ type = "recruit", regionId = selectedRegionId, unit = kind, count = count })
		end
	end,
	onMoveToggle = function()
		if not selectedRegionId then
			return
		end
		if moveFromRegionId == selectedRegionId then
			moveFromRegionId = nil
			showHint("Поход отменён.")
		else
			moveFromRegionId = selectedRegionId
			attackFromRegionId = nil
			forecastFromRegionId = nil
			showHint("Кликните регион назначения (свои земли).")
		end
		refreshSelectedPanel()
	end,
	onAttackToggle = function()
		if not selectedRegionId then
			return
		end
		if attackFromRegionId == selectedRegionId then
			attackFromRegionId = nil
			showHint("Режим атаки отменён.")
		else
			attackFromRegionId = selectedRegionId
			moveFromRegionId = nil
			forecastFromRegionId = nil
			showHint("Кликните регион атаки (чужой — атака, свой — поход).")
		end
		refreshSelectedPanel()
	end,
	onForecastToggle = function()
		if not selectedRegionId then
			return
		end
		if forecastFromRegionId == selectedRegionId then
			forecastFromRegionId = nil
			showHint("Режим прогноза отменён.")
		else
			forecastFromRegionId = selectedRegionId
			moveFromRegionId = nil
			attackFromRegionId = nil
			showHint("Кликните регион, по которому нужен прогноз боя.")
		end
		refreshSelectedPanel()
	end,
	onQuickAttack = function(targetId: number)
		if not selectedRegionId then
			return
		end
		local targetDef = MapData.Regions[targetId]
		sendAction({
			type = "attack",
			fromRegionId = selectedRegionId,
			targetRegionId = targetId,
		})
		if targetDef then
			showHint("Быстрая атака «" .. targetDef.name .. "» приказана.")
		end
	end,
})

lobbyRef = LobbyWindow.new(playerGui, {
	onColorIndex = function(colorIndex: number)
		sendAction({ type = "lobbySetColor", colorIndex = colorIndex })
	end,
	onReady = function(ready: boolean)
		sendAction({ type = "lobbySetReady", ready = ready })
	end,
	onSetting = function(key: string, value: any)
		sendAction({ type = "lobbySetSetting", key = key, value = value })
	end,
	onStart = function()
		sendAction({ type = "lobbyStart" })
	end,
})

reportRef = ReportWindow.new(playerGui)
proposalRef = ProposalWindow.new(playerGui, function(answer: string)
	if proposalIsDiplo then
		-- Дипломатическое предложение: только «да»/«нет», без судьи и отложить.
		sendAction({ type = "diploAnswer", answer = if answer == "yes" then "yes" else "no" })
		showHint("Ответ по дипломатии отправлен.")
		return
	end
	sendAction({ type = "proposalAnswer", answer = answer })
	if answer ~= "later" then
		showHint("Решение по предложению отправлено. Итог — в ближайший месячный тик.")
	else
		showHint("Предложение отложено: оно вернётся позже.")
	end
end)
helpRef = HelpWindow.new(playerGui)
diplomacyRef = DiplomacyWindow.new(playerGui, function(
	targetId: number, offerType: string, giveKind: string, giveAmount: number, wantKind: string, wantAmount: number)
	sendAction({
		type = "diploOffer",
		targetCountryId = targetId,
		offerType = offerType,
		giveKind = giveKind,
		giveAmount = giveAmount,
		wantKind = wantKind,
		wantAmount = wantAmount,
	})
	showHint("Дипломатическое предложение отправлено.")
end, function(targetId: number, treatyType: string)
	sendAction({ type = "breakTreaty", targetCountryId = targetId, treatyType = treatyType })
	showHint("Договор разорван: отношения и репутация пострадали.")
end)

-- Генерация и отрисовка карты в фоне.
task.spawn(function()
	local startedAt = os.clock()
	generatedMap = MapGen.generate(function()
		task.wait()
	end)
	local folder = renderer:render(generatedMap)
	rendererReady = true
	unitRenderer = UnitRenderer.new(folder)
	battleFxRef = BattleFx.new(folder, generatedMap.regionCentroids)

	cameraController = cameraController or CameraController.new(camera)
	local fitOk, fitErr = pcall(function()
		cameraController:fitView()
	end)
	if not fitOk then
		warn("[Карта мира 2006] Не удалось выполнить «Вся карта»: " .. tostring(fitErr))
	end
	print(string.format("[Карта мира 2006] Клиент: карта готова за %.2f с", os.clock() - startedAt))
	refreshAll()

	local function handleRegionPick(regionId: number)
		local region = MapData.Regions[regionId]
		if region then
			-- Быстрая атака прямым кликом: если своим регионом уже выбраны
			-- войска, клик по соседнему чужому региону сразу отдаёт приказ.
			local meDirect = myCountry()
			if forecastFromRegionId == nil and attackFromRegionId == nil and moveFromRegionId == nil
				and selectedRegionId ~= nil and selectedRegionId ~= regionId
				and gameState and gameState.phase == "orders" and meDirect and generatedMap then
				local sourceDyn = gameState.regions[selectedRegionId]
				local targetDyn = gameState.regions[regionId]
				if sourceDyn and targetDyn and sourceDyn.owner == meDirect.id and targetDyn.owner ~= meDirect.id then
					local rel = if targetDyn.owner > 0
						then (gameState.relations or {})[edgeKey(meDirect.id, targetDyn.owner)]
						else nil
					local blockedByTreaty = rel ~= nil
						and (rel.alliance or (rel.nonAggressionUntil or 0) >= gameState.turn)
					local hasArmy = false
					local hasShipOrPlane = false
					for _, army in pairs(gameState.armies) do
						if army.countryId == meDirect.id and army.regionId == selectedRegionId and army.count > 0 then
							hasArmy = true
							if army.kind == "ship" or army.kind == "plane" then
								hasShipOrPlane = true
							end
						end
					end
					local adjacent = false
					for _, neighborId in ipairs(generatedMap.landNeighbors[selectedRegionId] or {}) do
						if neighborId == regionId then
							adjacent = true
							break
						end
					end
					if not adjacent then
						for _, pair in ipairs(generatedMap.manualLinks or {}) do
							local defA = MapData.RegionByName[pair.a]
							local defB = MapData.RegionByName[pair.b]
							if defA and defB
								and ((defA.id == selectedRegionId and defB.id == regionId)
									or (defB.id == selectedRegionId and defA.id == regionId)) then
								adjacent = true
								break
							end
						end
					end
					if not adjacent and hasShipOrPlane then
						for _, neighborId in ipairs(generatedMap.neighbors[selectedRegionId] or {}) do
							if neighborId == regionId then
								adjacent = true
								break
							end
						end
					end
					if adjacent and hasArmy and not blockedByTreaty then
						sendAction({
							type = "attack",
							fromRegionId = selectedRegionId,
							targetRegionId = regionId,
						})
						showHint("Быстрая атака «" .. region.name .. "» приказана.")
						refreshSelectedPanel()
						return
					end
				end
			end
			-- Режим прогноза: клик по цели спрашивает сервер расчёт боя.
			if forecastFromRegionId ~= nil and forecastFromRegionId ~= regionId
				and gameState and gameState.phase == "orders" then
				sendAction({
					type = "forecast",
					fromRegionId = forecastFromRegionId,
					targetRegionId = regionId,
				})
				showHint("Прогноз боя за «" .. region.name .. "» — в подсказке сверху.")
				forecastFromRegionId = nil
			-- Режим атаки: клик по чужому региону — приказ атаки,
			-- по своему — обычный поход (удобно не выходить из режима).
			elseif attackFromRegionId ~= nil and attackFromRegionId ~= regionId
				and gameState and gameState.phase == "orders" then
				local targetDyn = gameState.regions[regionId]
				local me = myCountry()
				if targetDyn and me and targetDyn.owner == me.id then
					sendAction({
						type = "move",
						fromRegionId = attackFromRegionId,
						targetRegionId = regionId,
					})
					showHint("Свой регион: обычный поход в «" .. region.name .. "».")
				else
					sendAction({
						type = "attack",
						fromRegionId = attackFromRegionId,
						targetRegionId = regionId,
					})
					showHint("Атака «" .. region.name .. "» приказана (приказ ушёл серверу).")
				end
				attackFromRegionId = nil
			-- Режим похода: только свои регионы (этап 3).
			elseif moveFromRegionId ~= nil and moveFromRegionId ~= regionId
				and gameState and gameState.phase == "orders" then
				sendAction({
					type = "move",
					fromRegionId = moveFromRegionId,
					targetRegionId = regionId,
				})
				showHint("Войска идут в «" .. region.name .. "» (приказ ушёл серверу).")
				moveFromRegionId = nil
			end
			selectedRegionId = regionId
			renderer:setSelected(regionId)
			panelRef:show(regionId, region.name, buildRegionInfo(regionId))
			if gameState and gameState.phase == "lobby" then
				sendAction({ type = "lobbySetRegion", regionId = regionId })
				showHint("Стартовый регион: " .. region.name)
			elseif forecastFromRegionId ~= nil then
				showHint("Кликните регион, по которому нужен прогноз боя.")
			elseif attackFromRegionId ~= nil then
				showHint("Кликните регион атаки (чужой — атака, свой — поход).")
			elseif moveFromRegionId ~= nil then
				showHint("Кликните регион назначения (свои земли).")
			else
				showHint("Выбран регион: " .. region.name)
			end
		end
	end

	local inputController = InputController.new(camera, folder, {
		onSelect = handleRegionPick,
		onReady = pressReady,
		onCancel = function()
			moveFromRegionId = nil
			attackFromRegionId = nil
			forecastFromRegionId = nil
			panelRef:hide()
			renderer:setSelected(nil)
			selectedRegionId = nil
		end,
	})
	local _ = inputController
	strategicMapRef = StrategicMap.new(generatedMap, handleRegionPick)

	showHint("Лобби: кликните стартовый регион и нажмите «Я готов».")
	local lastOverlayVisible = false
	RunService.RenderStepped:Connect(function(dt)
		cameraController:update(dt)
		renderer:setLOD(cameraController:getHeight())
		if unitRenderer then
			unitRenderer:setLOD(cameraController:getHeight())
			unitRenderer:update(dt)
		end
		if battleFxRef then
			battleFxRef:update()
		end
		if strategicMapRef then
			local positions = if unitRenderer then unitRenderer:getPositions() else {}
			local autoAllowed = gameState ~= nil and gameState.phase ~= "lobby"
			strategicMapRef:update(dt, cameraController:getHeight(), positions, autoAllowed)
			local overlayVisible = strategicMapRef:isVisible()
			if overlayVisible ~= lastOverlayVisible then
				lastOverlayVisible = overlayVisible
				renderer:setVisible(not overlayVisible)
			end
		end
		if topBar then
			if not gameState or gameState.phase == "lobby" then
				topBar:setTurnText("Лобби")
			elseif gameState.phase == "finished" then
				local w = countryById(gameState.winner)
				topBar:setTurnText("Игра окончена. Победитель: " .. (if w then w.name else "?"))
			elseif isPaused then
				topBar:setTurnText("Пауза")
			else
				local meNow = myCountry()
				local who = ""
				if meNow then
					local colorItem = Config.Countries.Colors[meNow.colorIndex]
					who = "Вы: " .. (if colorItem then colorItem.name else "?") .. " · "
				end
				topBar:setTurnText(who .. "Игра в реальном времени")
			end
		end
	end)
end)
