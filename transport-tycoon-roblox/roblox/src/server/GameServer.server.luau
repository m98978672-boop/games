-- GameServer: сервер игры «Транспортный Тайкун» (Roblox).
-- Ставит: карту и выставку (Builder.BuildWorld), граждан R15, участки
-- игроков, деньги/DataStore, заказы между городами, магазин техники,
-- прицепы/колёса/аксессуары, заправку и ремонт.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local SSS = game:GetService("ServerScriptService")
local WS = game:GetService("Workspace")
local DSS = game:GetService("DataStoreService")
local Lighting = game:GetService("Lighting")

local Catalog = require(RS:WaitForChild("TT_Shared"):WaitForChild("Catalog"))
local Builder = require(SSS:WaitForChild("TT_Modules"):WaitForChild("Builder"))

local S = 3.4
local DIST_DIV = 17 -- студии -> «километры» (как в браузерной версии)
local FUEL_PRICE = 58
local REPAIR_PRICE = 900

Lighting.ClockTime = 9.6
Lighting.Brightness = 2
Lighting.FogEnd = 5200

local specById, cargoById, trailerById, wheelById, accById = {}, {}, {}, {}, {}
for _, v in ipairs(Catalog.vehicles) do specById[v.id] = v end
for _, c in ipairs(Catalog.cargo) do cargoById[c.id] = c end
for _, t in ipairs(Catalog.trailers) do trailerById[t.id] = t end
for _, w in ipairs(Catalog.wheels) do wheelById[w.id] = w end
for _, a in ipairs(Catalog.accessories) do accById[a.id] = a end

-- готовый .rbxlx содержит статичное превью (TT_PreviewMap + выставка в Workspace):
-- при запуске заменяем его живой постройкой Builder, чтобы не было дублей
for _, nm in ipairs({ "TT_PreviewMap", "TransportTycoon_Models" }) do
	local old = WS:FindFirstChild(nm)
	if old then old:Destroy() end
end

print("[TT] Строим карту и выставку техники…")
local okWorld, errWorld = pcall(function() Builder.BuildWorld() end)
if not okWorld then warn("[TT] Ошибка построения мира: " .. tostring(errWorld)) end

-- выставка техники — в фоне, чтобы игра стартовала сразу после карты
task.defer(function()
	local okDepot, errDepot = pcall(function() Builder.BuildDepot() end)
	if okDepot then
		print("[TT] Выставка техники построена.")
	else
		warn("[TT] Ошибка выставки: " .. tostring(errDepot))
	end
end)

-- граждане ходят по своим городам
local citFolder = Instance.new("Folder"); citFolder.Name = "TT_Citizens"; citFolder.Parent = WS
task.defer(function()
	for _, cs in ipairs(Catalog.citizens) do
		local city = Builder.Cities[cs.homeCity] or Builder.Cities.volzhsk
		local cp = Builder.cityPos(city)
		local m = Builder.BuildCitizen(cs, { static = false })
		local ang = math.random() * math.pi * 2
		local dist = math.random(60, 700)
		local pos = Vector3.new(cp.X + math.cos(ang) * dist, 0, cp.Z + math.sin(ang) * dist)
		Builder.PivotOnGround(m, pos, math.random() * math.pi * 2, 0.6)
		m:SetAttribute("TT_SpawnPos", pos)
		m.PrimaryPart:SetAttribute("TT_Static", false)
		m.Parent = citFolder
	end
	print("[TT] Спавнено граждан: " .. #Catalog.citizens)
end)

-- ---------------- Ремоты ----------------
local remotes = Instance.new("Folder"); remotes.Name = "TT_Remotes"; remotes.Parent = RS
local function mkEvent(name)
	local e = Instance.new("RemoteEvent"); e.Name = name; e.Parent = remotes; return e
end
local function mkFunc(name)
	local f = Instance.new("RemoteFunction"); f.Name = name; f.Parent = remotes; return f
end
local evNotify = mkEvent("TT_Notify")
local fnGetData = mkFunc("TT_GetData")
local fnGetBoard = mkFunc("TT_GetBoard")
local evAccept = mkEvent("TT_AcceptOrder")
local evBuyVehicle = mkEvent("TT_BuyVehicle")
local evSelectVehicle = mkEvent("TT_SelectVehicle")
local evSellVehicle = mkEvent("TT_SellVehicle")
local evBuyTrailer = mkEvent("TT_BuyTrailer")
local evEquipTrailer = mkEvent("TT_EquipTrailer")
local evBuyWheel = mkEvent("TT_BuyWheel")
local evToggleAcc = mkEvent("TT_ToggleAcc")
local evRepaint = mkEvent("TT_Repaint")
local evOffice = mkEvent("TT_OfficeUpgrade")
local evTow = mkEvent("TT_Tow")

-- ---------------- Данные игроков ----------------
local STORE_NAME = "TT_RobloxTycoon_v1"
local store = nil
pcall(function() store = DSS:GetDataStore(STORE_NAME) end)
local storeWarned = false

local function defaultData()
	return {
		money = Catalog.tuning.startMoney,
		rep = 0, delivered = 0, office = 0,
		vehicles = { { specId = Catalog.tuning.starterVehicleId, paint = specById[Catalog.tuning.starterVehicleId].paint, wheelsId = nil, acc = {}, trailerId = nil } },
		trailersOwned = {}, wheelsOwned = {},
		selected = Catalog.tuning.starterVehicleId,
	}
end
local playerData = {} -- [Player] = data
local spawned = {} -- [Player] = { [specId] = Model }
local trailerModels = {} -- [Player] = { [specId] = Model }
local cargoModels = {} -- [Player] = Model (активный груз)
local boards = {} -- [Player] = { orders }
local activeOrders = {} -- [Player] = order
local orderCounter = 0
local prevSpeed = {} -- [Model] = number (для повреждений)
local syncEntries, updateLeaderstats -- forward-объявления (определения ниже)

local function savePlayer(player, silent)
	local data = playerData[player]; if not data then return end
	syncEntries(player)
	if store then
		local okpc, err = pcall(function()
			store:SetAsync("Player_" .. player.UserId, data)
		end)
		if not okpc and not silent then warn("[TT] DataStore save failed: " .. tostring(err)) end
	else
		if not storeWarned then
			storeWarned = true
			warn("[TT] DataStore недоступен (в Studio включите Game Settings -> Security -> Enable Studio Access to API Services). Прогресс хранится только в памяти сервера.")
		end
	end
end

local function loadPlayer(player)
	local data = defaultData()
	if store then
		local okpc, saved = pcall(function() return store:GetAsync("Player_" .. player.UserId) end)
		if okpc and type(saved) == "table" and saved.vehicles and #saved.vehicles > 0 then
			data = saved
		end
	end
	-- нормализация старых/частичных сейвов
	data.money = data.money or Catalog.tuning.startMoney
	data.rep = data.rep or 0; data.delivered = data.delivered or 0; data.office = data.office or 0
	data.trailersOwned = data.trailersOwned or {}
	data.wheelsOwned = data.wheelsOwned or {}
	for _, e in ipairs(data.vehicles) do
		e.acc = e.acc or {}; e.fuel = e.fuel or 50; e.damage = e.damage or 0
		e.paint = e.paint or (specById[e.specId] and specById[e.specId].paint) or 0xffffff
	end
	local selOk = false
	for _, e in ipairs(data.vehicles) do if e.specId == data.selected then selOk = true break end end
	if not selOk and data.vehicles[1] then data.selected = data.vehicles[1].specId end
	playerData[player] = data
	return data
end

function syncEntries(player)
	local data = playerData[player]; if not data then return end
	local sp = spawned[player]; if not sp then return end
	for _, e in ipairs(data.vehicles) do
		local m = sp[e.specId]
		if m then
			local ch = m:FindFirstChild("Chassis")
			if ch then
				e.fuel = ch:GetAttribute("TT_Fuel") or e.fuel
				e.damage = ch:GetAttribute("TT_Damage") or e.damage
			end
		end
	end
end

local function officeOf(player) return Catalog.office[playerData[player].office + 1] or Catalog.office[1] end
local function levelOf(player) return math.floor(math.sqrt(playerData[player].rep / 120)) + 1 end
local function entryOf(player, specId)
	for _, e in ipairs(playerData[player].vehicles) do if e.specId == specId then return e end end
	return nil
end
local function selectedEntry(player) return entryOf(player, playerData[player].selected) end

local function capacityOf(entry)
	if not entry then return 0 end
	local spec = specById[entry.specId]
	local cap = spec.capacity
	for _, id in ipairs(entry.acc or {}) do
		if id == "ac_rack" then cap = cap * 1.05 end
		if id == "ac_roofbox" then cap = cap * 1.08 end
	end
	if entry.trailerId and trailerById[entry.trailerId] then cap = cap + trailerById[entry.trailerId].cap end
	return cap
end
local function cargoFits(cargo, entry)
	if not entry or cargo.mass > capacityOf(entry) then return false end
	local spec = specById[entry.specId]
	for _, k in ipairs(spec.cargoKinds or {}) do if k == cargo.kind then return true end end
	if entry.trailerId and trailerById[entry.trailerId] then
		for _, k in ipairs(trailerById[entry.trailerId].kinds) do if k == cargo.kind then return true end end
	end
	return false
end

local function notify(player, text, kind)
	evNotify:FireClient(player, text, kind or "info")
end

local function plotIndexFor(player)
	if #Builder.Plots == 0 then return 1 end
	return ((player.UserId % #Builder.Plots) + #Builder.Plots) % #Builder.Plots + 1
end
local function slotPosFor(player, entryIndex)
	local plot = Builder.Plots[plotIndexFor(player)]
	if not plot then return Vector3.new(0, 3, 2400) end
	local slot = plot.slots[((entryIndex - 1) % #plot.slots) + 1]
	local row = math.floor((entryIndex - 1) / #plot.slots)
	return slot + Vector3.new(0, row * 120, row * 160)
end

local function destroySpawned(player, specId)
	spawned[player] = spawned[player] or {}
	trailerModels[player] = trailerModels[player] or {}
	local m = spawned[player][specId]
	if m then m:Destroy(); spawned[player][specId] = nil; prevSpeed[m] = nil end
	local tm = trailerModels[player][specId]
	if tm then tm:Destroy(); trailerModels[player][specId] = nil end
end

local function spawnTrailerFor(player, entry, vehModel)
	trailerModels[player] = trailerModels[player] or {}
	local old = trailerModels[player][entry.specId]
	if old then old:Destroy(); trailerModels[player][entry.specId] = nil end
	if not entry.trailerId then return nil end
	local tr = trailerById[entry.trailerId]; if not tr then return nil end
	local spec = specById[entry.specId]
	local tm = Builder.BuildTrailer(tr, {})
	local chassis = vehModel:FindFirstChild("Chassis") or vehModel.PrimaryPart
	local backPos = chassis.Position + chassis.CFrame.LookVector * -(spec.len * S / 2 + tr.len * S / 2 + 14)
	Builder.PivotOnGround(tm, Vector3.new(backPos.X, 0, backPos.Z), math.atan2(-chassis.CFrame.LookVector.X, -chassis.CFrame.LookVector.Z), 1.0)
	local tow = Instance.new("ObjectValue"); tow.Name = "TowedBy"; tow.Value = vehModel; tow.Parent = tm
	tm.Parent = WS
	trailerModels[player][entry.specId] = tm
	return tm
end

local function spawnVehicleFor(player, entry, preserveCF)
	spawned[player] = spawned[player] or {}
	local spec = specById[entry.specId]; if not spec then return nil end
	local m = Builder.BuildVehicle(spec, {
		driveable = true, paint = entry.paint, wheelsId = entry.wheelsId,
		accessories = entry.acc or {}, fuel = entry.fuel, damage = entry.damage,
	})
	if preserveCF then
		m:PivotTo(preserveCF)
	else
		local idx = 1
		for i, e in ipairs(playerData[player].vehicles) do if e == entry then idx = i break end end
		Builder.PivotOnGround(m, slotPosFor(player, idx), math.pi, 1.0)
	end
	m.Parent = WS
	spawned[player][entry.specId] = m
	if entry.trailerId then spawnTrailerFor(player, entry, m) end
	return m
end

local function rebuildSelected(player, why)
	local data = playerData[player]
	local entry = selectedEntry(player); if not entry then return end
	local order = activeOrders[player]
	if order and order.state == "deliver" and order.vehSpecId == entry.specId then
		notify(player, "Сначала довезите груз — тюнинг с грузом запрещён.", "bad") return
	end
	local old = spawned[player] and spawned[player][entry.specId]
	local cf = old and (old.PrimaryPart and old.PrimaryPart.CFrame) or nil
	syncEntries(player)
	destroySpawned(player, entry.specId)
	spawnVehicleFor(player, entry, cf)
	notify(player, why or "Машина пересобрана.", "good")
end

local function cityOfPos(pos)
	local best, bd = nil, math.huge
	for id, city in pairs(Builder.Cities) do
		local cp = Builder.cityPos(city)
		local d = (Vector3.new(pos.X, 0, pos.Z) - cp).Magnitude
		if d < bd then bd = d; best = city end
	end
	return best
end

local function genBoard(player)
	local data = playerData[player]
	local entry = selectedEntry(player)
	local char = player.Character
	local focus = char and char.PrimaryPart and char.PrimaryPart.Position or Vector3.new(0, 0, 2400)
	if spawned[player] and spawned[player][data.selected] then
		local pp = spawned[player][data.selected].PrimaryPart
		if pp then focus = pp.Position end
	end
	local here = cityOfPos(focus)
	local pool = {}
	for _, c in ipairs(Catalog.cargo) do if cargoFits(c, entry) then table.insert(pool, c) end end
	if #pool == 0 then pool = Catalog.cargo end
	local off = officeOf(player)
	local list = {}
	local cityIds = {}
	for id in pairs(Builder.Cities) do if id ~= here.id then table.insert(cityIds, id) end end
	for i = 1, 4 do
		local dest = Builder.Cities[cityIds[math.random(#cityIds)]]
		local hp = Builder.cityPos(here); local dp = Builder.cityPos(dest)
		local distStuds = (dp - hp).Magnitude
		local tries = 0
		while distStuds / DIST_DIV > off.maxKm and tries < 6 do
			dest = Builder.Cities[cityIds[math.random(#cityIds)]]
			distStuds = (hp - Builder.cityPos(dest)).Magnitude
			tries = tries + 1
		end
		local cargo = pool[math.random(#pool)]
		local distKm = distStuds / DIST_DIV
		local pay = math.floor(cargo.payKm * distKm * (1 + off.payBonus) * math.random(90, 120) / 100)
		orderCounter = orderCounter + 1
		table.insert(list, {
			id = tostring(player.UserId) .. "-" .. orderCounter,
			cargoId = cargo.id, from = here.id, to = dest.id,
			distKm = math.floor(distKm), pay = pay,
			deadlineSec = math.max(180, math.floor(distStuds / 8)),
			vehSpecId = data.selected,
		})
	end
	boards[player] = list
	return list
end

local function cleanCargo(player)
	if cargoModels[player] then cargoModels[player]:Destroy(); cargoModels[player] = nil end
end

local function attachCargo(player, order)
	cleanCargo(player)
	local entry = entryOf(player, order.vehSpecId); if not entry then return end
	local veh = spawned[player] and spawned[player][order.vehSpecId]; if not veh then return end
	local cargo = cargoById[order.cargoId]
	local spec = specById[order.vehSpecId]
	local useTrailer = entry.trailerId and trailerModels[player] and trailerModels[player][order.vehSpecId]
		and not (function() for _, k in ipairs(spec.cargoKinds or {}) do if k == cargo.kind then return true end end return false end)()
		and (function() for _, k in ipairs(trailerById[entry.trailerId].kinds) do if k == cargo.kind then return true end end return false end)()
	local m = Builder.BuildCargo(cargo)
	if useTrailer then
		local tm = trailerModels[player][order.vehSpecId]
		local root = tm.PrimaryPart
		local bedLocal = root:GetAttribute("TT_BedLocal") or Vector3.new(0, 4, 0)
		m:PivotTo(root.CFrame * CFrame.new(bedLocal))
		local w = Instance.new("WeldConstraint"); w.Part0 = root; w.Part1 = m.PrimaryPart; w.Parent = m.PrimaryPart
	else
		local chassis = veh:FindFirstChild("Chassis") or veh.PrimaryPart
		local bedLocal = chassis:GetAttribute("TT_BedLocal") or Vector3.new(0, 4, 0)
		m:PivotTo(chassis.CFrame * CFrame.new(bedLocal))
		local w = Instance.new("WeldConstraint"); w.Part0 = chassis; w.Part1 = m.PrimaryPart; w.Parent = m.PrimaryPart
	end
	m.Parent = WS
	cargoModels[player] = m
end

local function completeOrder(player)
	local order = activeOrders[player]; if not order then return end
	syncEntries(player)
	local data = playerData[player]
	local entry = entryOf(player, order.vehSpecId)
	local pay = order.pay
	if order.late then pay = math.floor(pay * 0.8) end
	if entry then pay = pay - math.floor(order.pay * math.clamp(entry.damage or 0, 0, 100) / 100 * 0.5) end
	if order.timeLeft and order.timeLeft > 60 then pay = pay + math.floor(order.pay * 0.1) end
	pay = math.max(100, pay)
	data.money = data.money + pay
	data.delivered = data.delivered + 1
	data.rep = data.rep + 12 + math.floor(order.distKm / 40)
	cleanCargo(player)
	notify(player, "Доставлено! Оплата " .. pay .. " ₽. Заказ завершён.", "good")
	activeOrders[player] = nil
	boards[player] = nil
	updateLeaderstats(player)
	savePlayer(player, true)
end

function updateLeaderstats(player)
	local ls = player:FindFirstChild("leaderstats"); if not ls then return end
	local data = playerData[player]
	if ls:FindFirstChild("Money") then ls.Money.Value = data.money end
	if ls:FindFirstChild("Level") then ls.Level.Value = levelOf(player) end
	if ls:FindFirstChild("Доставки") then ls["Доставки"].Value = data.delivered end
end

-- ---------------- Ремот-обработчики ----------------
local function dataSnapshot(player)
	syncEntries(player)
	local data = playerData[player]
	local vehs = {}
	for _, e in ipairs(data.vehicles) do
		table.insert(vehs, {
			specId = e.specId, paint = e.paint, wheelsId = e.wheelsId,
			acc = table.clone(e.acc or {}), trailerId = e.trailerId,
			fuel = math.floor(e.fuel or 0), damage = math.floor(e.damage or 0),
		})
	end
	return {
		money = data.money, rep = data.rep, delivered = data.delivered,
		office = data.office, level = levelOf(player), selected = data.selected,
		vehicles = vehs, trailersOwned = table.clone(data.trailersOwned or {}),
		wheelsOwned = table.clone(data.wheelsOwned or {}),
		activeOrder = activeOrders[player],
	}
end
fnGetData.OnServerInvoke = function(player) return dataSnapshot(player) end
fnGetBoard.OnServerInvoke = function(player)
	if not boards[player] then genBoard(player) end
	return boards[player]
end

evAccept.OnServerEvent:Connect(function(player, orderId)
	local list = boards[player]
	if not list then genBoard(player); list = boards[player] end
	local found = nil
	for _, o in ipairs(list) do if o.id == orderId then found = o break end end
	if not found then notify(player, "Заказ не найден — обновите доску.", "bad") return end
	if activeOrders[player] then notify(player, "Сначала завершите текущий заказ.", "bad") return end
	local entry = entryOf(player, found.vehSpecId)
	if not entry then notify(player, "Выберите машину в гараже.", "bad") return end
	if not cargoFits(cargoById[found.cargoId], entry) then notify(player, "Машина не подходит под этот груз.", "bad") return end
	activeOrders[player] = {
		id = found.id, cargoId = found.cargoId, from = found.from, to = found.to,
		pay = found.pay, distKm = found.distKm, deadlineSec = found.deadlineSec,
		vehSpecId = found.vehSpecId, state = "pickup", timeLeft = found.deadlineSec, late = false,
	}
	notify(player, "Заказ принят: " .. cargoById[found.cargoId].name .. " → " .. Builder.Cities[found.to].name .. ". Езжайте на склад в " .. Builder.Cities[found.from].name .. ".", "info")
end)

evBuyVehicle.OnServerEvent:Connect(function(player, specId)
	local data = playerData[player]; local spec = specById[tostring(specId)]
	if not data or not spec then return end
	if entryOf(player, spec.id) then notify(player, "Такая машина уже есть.", "bad") return end
	if data.money < spec.price then notify(player, "Не хватает денег.", "bad") return end
	if #data.vehicles >= officeOf(player).slots then notify(player, "Гараж полон — улучшайте офис.", "bad") return end
	data.money = data.money - spec.price
	local entry = { specId = spec.id, paint = spec.paint, wheelsId = nil, acc = {}, trailerId = nil, fuel = spec.tank * 0.6, damage = 0 }
	table.insert(data.vehicles, entry)
	data.selected = spec.id
	spawnVehicleFor(player, entry)
	notify(player, "Куплена: " .. spec.name .. ". Стоит на вашем участке.", "good")
	updateLeaderstats(player); savePlayer(player, true)
end)

evSelectVehicle.OnServerEvent:Connect(function(player, specId)
	local data = playerData[player]; if not data then return end
	local entry = entryOf(player, tostring(specId))
	if not entry then return end
	data.selected = entry.specId
	spawned[player] = spawned[player] or {}
	if not spawned[player][entry.specId] then spawnVehicleFor(player, entry) end
	notify(player, "Выбрана машина: " .. specById[entry.specId].name, "info")
	savePlayer(player, true)
end)

evSellVehicle.OnServerEvent:Connect(function(player, specId)
	local data = playerData[player]; if not data then return end
	if #data.vehicles <= 1 then notify(player, "Нельзя продать последнюю машину.", "bad") return end
	local entry = entryOf(player, tostring(specId)); if not entry then return end
	syncEntries(player)
	destroySpawned(player, entry.specId)
	for i, e in ipairs(data.vehicles) do if e == entry then table.remove(data.vehicles, i) break end end
	if data.selected == entry.specId then data.selected = data.vehicles[1].specId end
	local gain = math.floor(specById[entry.specId].price * 0.6)
	data.money = data.money + gain
	notify(player, "Продана за " .. gain .. " ₽.", "info")
	updateLeaderstats(player); savePlayer(player, true)
end)

evBuyTrailer.OnServerEvent:Connect(function(player, trailerId)
	local data = playerData[player]; local tr = trailerById[tostring(trailerId)]
	if not data or not tr then return end
	if data.money < tr.price then notify(player, "Не хватает денег.", "bad") return end
	if table.find(data.trailersOwned or {}, tr.id) then notify(player, "Такой прицеп уже куплен.", "bad") return end
	local bao = activeOrders[player]
	if bao and bao.state == "deliver" then notify(player, "Сначала довезите груз.", "bad") return end
	data.money = data.money - tr.price
	table.insert(data.trailersOwned, tr.id)
	local entry = selectedEntry(player)
	if entry then
		entry.trailerId = tr.id
		local veh = spawned[player] and spawned[player][entry.specId]
		if veh then spawnTrailerFor(player, entry, veh) end
	end
	notify(player, "Прицеп куплен и прицеплен: " .. tr.name, "good")
	updateLeaderstats(player); savePlayer(player, true)
end)

evEquipTrailer.OnServerEvent:Connect(function(player, trailerId)
	local data = playerData[player]; if not data then return end
	local entry = selectedEntry(player); if not entry then return end
	if trailerId == nil or trailerId == "" then
		entry.trailerId = nil
		local tm = trailerModels[player] and trailerModels[player][entry.specId]
		if tm then tm:Destroy(); trailerModels[player][entry.specId] = nil end
		if cargoModels[player] and activeOrders[player] and activeOrders[player].state == "deliver" then
			cleanCargo(player)
			activeOrders[player].state = "pickup"
			notify(player, "Прицеп отцеплен — груз остался на складе, заберите снова.", "bad")
		end
	else
		local tr = trailerById[tostring(trailerId)]
		if not tr or not table.find(data.trailersOwned or {}, tr.id) then notify(player, "Прицеп не куплен.", "bad") return end
		local eao = activeOrders[player]
		if eao and eao.state == "deliver" then notify(player, "Сначала довезите груз.", "bad") return end
		entry.trailerId = tr.id
		local veh = spawned[player] and spawned[player][entry.specId]
		if veh then spawnTrailerFor(player, entry, veh) end
	end
	savePlayer(player, true)
end)

evBuyWheel.OnServerEvent:Connect(function(player, wheelId)
	local data = playerData[player]; local w = wheelById[tostring(wheelId)]
	if not data or not w then return end
	if data.money < w.price then notify(player, "Не хватает денег.", "bad") return end
	data.money = data.money - w.price
	if not table.find(data.wheelsOwned or {}, w.id) then table.insert(data.wheelsOwned, w.id) end
	local entry = selectedEntry(player)
	if entry then entry.wheelsId = w.id end
	notify(player, "Установлены колёса: " .. w.name, "good")
	updateLeaderstats(player); savePlayer(player, true)
	rebuildSelected(player, "Колёса установлены.")
end)

evToggleAcc.OnServerEvent:Connect(function(player, accId)
	local data = playerData[player]; local a = accById[tostring(accId)]
	if not data or not a then return end
	local entry = selectedEntry(player); if not entry then return end
	entry.acc = entry.acc or {}
	local idx = table.find(entry.acc, a.id)
	if idx then
		table.remove(entry.acc, idx)
		notify(player, "Снято: " .. a.name, "info")
	else
		if data.money < a.price then notify(player, "Не хватает денег.", "bad") return end
		data.money = data.money - a.price
		table.insert(entry.acc, a.id)
		notify(player, "Установлено: " .. a.name, "good")
		updateLeaderstats(player)
	end
	savePlayer(player, true)
	rebuildSelected(player, "Аксессуар " .. a.name .. (idx and " снят." or " установлен."))
end)

evRepaint.OnServerEvent:Connect(function(player, hex)
	local data = playerData[player]; if not data then return end
	local entry = selectedEntry(player); if not entry then return end
	if data.money < 5000 then notify(player, "Перекраска стоит 5 000 ₽.", "bad") return end
	data.money = data.money - 5000
	entry.paint = tonumber(hex) or entry.paint
	notify(player, "Машина перекрашена.", "good")
	updateLeaderstats(player); savePlayer(player, true)
	rebuildSelected(player, "Новая краска!")
end)

evOffice.OnServerEvent:Connect(function(player)
	local data = playerData[player]; if not data then return end
	local next = Catalog.office[data.office + 2]
	if not next then notify(player, "Штаб-квартира уже построена!", "good") return end
	if data.money < next.cost then notify(player, "Не хватает денег на улучшение офиса.", "bad") return end
	data.money = data.money - next.cost
	data.office = data.office + 1
	boards[player] = nil
	notify(player, "Офис улучшен: «" .. next.name .. "»! Гараж: " .. next.slots .. " машин.", "good")
	updateLeaderstats(player); savePlayer(player, true)
end)

evTow.OnServerEvent:Connect(function(player)
	local data = playerData[player]; if not data or data.money < 3000 then notify(player, "Эвакуатор стоит 3 000 ₽.", "bad") return end
	local entry = selectedEntry(player); if not entry then return end
	local veh = spawned[player] and spawned[player][entry.specId]
	if not veh then return end
	local chassis = veh:FindFirstChild("Chassis"); if not chassis then return end
	local best, bd = nil, math.huge
	for _, gz in ipairs(Builder.GasZones) do
		local d = (gz.Position - chassis.Position).Magnitude
		if d < bd then bd = d; best = gz end
	end
	if not best then return end
	data.money = data.money - 3000
	local target = best.Position + Vector3.new(60, 6, 30)
	veh:PivotTo(CFrame.new(target) * CFrame.Angles(0, math.pi, 0))
	notify(player, "Эвакуатор привёз машину на АЗС.", "info")
	updateLeaderstats(player)
end)

-- ---------------- Промпты: заправка и ремонт ----------------
local function addPrompt(zonePart, actionText, objectText, handler)
	local pr = Instance.new("ProximityPrompt")
	pr.ActionText = actionText; pr.ObjectText = objectText
	pr.MaxActivationDistance = 46; pr.RequiresLineOfSight = false
	pr.Parent = zonePart
	pr.Triggered:Connect(function(player)
		local data = playerData[player]; if not data then return end
		local entry = selectedEntry(player); if not entry then return end
		local veh = spawned[player] and spawned[player][entry.specId]
		if not veh then notify(player, "Ваша машина не заспавнена — выберите её в гараже.", "bad") return end
		local chassis = veh:FindFirstChild("Chassis"); if not chassis then return end
		if (chassis.Position - zonePart.Position).Magnitude > 90 then notify(player, "Подгоните машину вплотную к зоне.", "bad") return end
		handler(player, entry, chassis)
	end)
end
for _, gz in ipairs(Builder.GasZones) do
	addPrompt(gz, "Заправить", "АЗС", function(player, entry, chassis)
		local data = playerData[player]
		local spec = specById[entry.specId]
		local fuel = chassis:GetAttribute("TT_Fuel") or 0
		local need = spec.tank - fuel
		if need < 1 then notify(player, "Бак полон.", "info") return end
		local afford = math.min(need, data.money / FUEL_PRICE)
		if afford < 1 then notify(player, "Не хватает денег на топливо.", "bad") return end
		data.money = data.money - math.floor(afford * FUEL_PRICE)
		chassis:SetAttribute("TT_Fuel", math.min(spec.tank, fuel + afford))
		notify(player, "Заправлено " .. math.floor(afford) .. " л.", "info")
		updateLeaderstats(player); savePlayer(player, true)
	end)
end
for _, rz in ipairs(Builder.RepairZones) do
	addPrompt(rz, "Ремонт", "СТО", function(player, entry, chassis)
		local data = playerData[player]
		local dmg = chassis:GetAttribute("TT_Damage") or 0
		if dmg < 1 then notify(player, "Машина в порядке.", "info") return end
		local price = data.office >= 3 and 0.7 or 1
		local cost = math.floor(dmg * REPAIR_PRICE * price)
		if data.money < cost then notify(player, "Нужно " .. cost .. " ₽ на ремонт.", "bad") return end
		data.money = data.money - cost
		chassis:SetAttribute("TT_Damage", 0)
		notify(player, "Ремонт выполнен за " .. cost .. " ₽.", "good")
		updateLeaderstats(player); savePlayer(player, true)
	end)
end

-- ---------------- Цикл заказов и повреждений ----------------
task.spawn(function()
	while true do
		task.wait(0.5)
		for player, data in pairs(playerData) do
			-- повреждения по резкой потере скорости
			local sp = spawned[player]
			if sp then
				for specId, m in pairs(sp) do
					local ch = m:FindFirstChild("Chassis")
					if ch then
						local spd = ch.AssemblyLinearVelocity.Magnitude
						local prev = prevSpeed[m]
						if prev and prev - spd > 42 and spd < prev * 0.6 then
							local dmg = ch:GetAttribute("TT_Damage") or 0
							local add = math.clamp((prev - spd) * 0.12, 1, 18)
							ch:SetAttribute("TT_Damage", math.clamp(dmg + add, 0, 100))
							notify(player, "Удар! Повреждения: " .. math.floor(dmg + add) .. "% — заедьте на СТО.", "bad")
						end
						prevSpeed[m] = spd
					end
				end
			end
			local order = activeOrders[player]
			if order then
				if order.state == "deliver" then
					order.timeLeft = (order.timeLeft or order.deadlineSec) - 0.5
					if order.timeLeft <= 0 and not order.late then
						order.late = true
						notify(player, "Время заказа вышло — оплата снижена на 20%, но довезти груз всё ещё можно.", "bad")
					end
				end
				local veh = spawned[player] and spawned[player][order.vehSpecId]
				local chassis = veh and veh:FindFirstChild("Chassis")
				if chassis then
					local targetCityId = order.state == "pickup" and order.from or order.to
					local zone = Builder.CityZones[targetCityId]
					if zone then
						local zp = zone.Position
						local d = math.sqrt((chassis.Position.X - zp.X) ^ 2 + (chassis.Position.Z - zp.Z) ^ 2)
						local spd = chassis.AssemblyLinearVelocity.Magnitude
						if d < 48 and spd < 7 then
							if order.state == "pickup" then
								attachCargo(player, order)
								order.state = "deliver"
								order.timeLeft = order.deadlineSec
								notify(player, "Груз загружен: " .. cargoById[order.cargoId].name .. ". Курс — " .. Builder.Cities[order.to].name .. ".", "info")
							else
								completeOrder(player)
							end
						end
					end
				end
			end
		end
	end
end)

-- ---------------- Подключение игроков ----------------
local function teleportToPlot(player)
	local char = player.Character; if not char then return end
	local plot = Builder.Plots[plotIndexFor(player)]
	local root = char:FindFirstChild("HumanoidRootPart")
	if plot and root then
		root.CFrame = plot.spawn
	end
end

Players.PlayerAdded:Connect(function(player)
	local ls = Instance.new("Folder"); ls.Name = "leaderstats"; ls.Parent = player
	local m = Instance.new("IntValue"); m.Name = "Money"; m.Parent = ls
	local lv = Instance.new("IntValue"); lv.Name = "Level"; lv.Parent = ls
	local dv = Instance.new("IntValue"); dv.Name = "Доставки"; dv.Parent = ls
	loadPlayer(player)
	spawned[player] = {}; trailerModels[player] = {}
	updateLeaderstats(player)
	local entry = selectedEntry(player)
	if entry then task.defer(function() if player.Parent then spawnVehicleFor(player, entry) end end) end
	player.CharacterAdded:Connect(function() task.defer(function() teleportToPlot(player) end) end)
	task.defer(function()
		notify(player, "Добро пожаловать! Ваш участок — у Волжска. Откройте панель «Заказы» и заберите груз на складе.", "info")
	end)
end)

Players.PlayerRemoving:Connect(function(player)
	savePlayer(player)
	if spawned[player] then for _, m in pairs(spawned[player]) do m:Destroy() end end
	if trailerModels[player] then for _, m in pairs(trailerModels[player]) do m:Destroy() end end
	cleanCargo(player)
	playerData[player] = nil; spawned[player] = nil; trailerModels[player] = nil
	boards[player] = nil; activeOrders[player] = nil
end)

game:BindToClose(function()
	for player in pairs(playerData) do savePlayer(player, true) end
end)

task.spawn(function()
	while true do
		task.wait(150)
		for player in pairs(playerData) do savePlayer(player, true) end
	end
end)

print("[TT] GameServer запущен. Удачи на трассах!")
