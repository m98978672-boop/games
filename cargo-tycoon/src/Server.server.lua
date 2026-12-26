-- Грузовой тайкун: серверная экономика, рейсы, производство и сохранение.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local shared = ReplicatedStorage:WaitForChild("CargoTycoon")
local Config = require(shared:WaitForChild("Config"))
local Rules = require(shared:WaitForChild("Rules"))
local World = require(shared:WaitForChild("WorldData"))
local remotes = shared:WaitForChild("Remotes")
local action = remotes:WaitForChild("Action")
local stateEvent = remotes:WaitForChild("State")
local fxEvent = remotes:WaitForChild("Fx")
local world = Workspace:WaitForChild("CargoTycoon")

local states = {}
local usedPlots = {}
local refreshOrders
local market = { hot = "crates", ends = Workspace:GetServerTimeNow() + Config.MarketInterval }
local store = nil
if not RunService:IsStudio() or Config.AllowStudioDataStore then
	local ok, result = pcall(function() return DataStoreService:GetDataStore(Config.DataStoreName) end)
	if ok then store = result else warn("[CargoTycoon] DataStore недоступен; игра продолжит работать без сохранения.") end
end

local function vector(value) return Vector3.new(value[1], value[2], value[3]) end
local function now() return Workspace:GetServerTimeNow() end
local function toast(player, text, kind) fxEvent:FireClient(player, "Toast", { text = text, kind = kind or "info" }) end
local function dirty(p) p.dirty = true end

local function getRoot(player)
	local character = player.Character
	return character and character:FindFirstChild("HumanoidRootPart")
end
local function getHumanoid(player)
	local character = player.Character
	return character and character:FindFirstChildOfClass("Humanoid")
end

local function setStats(player, profile)
	local stats = player:FindFirstChild("leaderstats")
	if not stats then stats = Instance.new("Folder"); stats.Name = "leaderstats"; stats.Parent = player end
	for _, entry in ipairs({ { "Money", profile.money }, { "Reputation", profile.rep }, { "Level", Rules.level(profile.rep) } }) do
		local value = stats:FindFirstChild(entry[1])
		if not value then value = Instance.new("IntValue"); value.Name = entry[1]; value.Parent = stats end
		value.Value = entry[2]
	end
end

local function setCargo(truck, visible, amount)
	local folder = truck.model:FindFirstChild("Cargo")
	if not folder then return end
	local count = if visible then math.min(6, math.max(1, math.ceil((amount or 1) / 2))) else 0
	for index = 0, 5 do
		local part = folder:FindFirstChild("Cargo" .. tostring(index))
		if part then part.Transparency = if index < count then 0 else 1 end
	end
end

local function setTruckOwned(truck, owned)
	truck.owned = owned
	for _, item in ipairs(truck.model:GetDescendants()) do
		if item:IsA("BasePart") then
			if string.sub(item.Name, 1, 5) == "Cargo" then item.Transparency = 1
			elseif not owned then item.Transparency = if item.Name == "Windshield" then 0.82 else 0.72
			else item.Transparency = if item.Name == "Windshield" then 0.18 else 0 end
			if item.Name == "Chassis" then item.CanCollide = owned end
		elseif item:IsA("ProximityPrompt") then item.Enabled = owned
		end
	end
	if truck.prompt then truck.prompt.Enabled = owned and not truck.job end
	if truck.seat then truck.seat.Disabled = not owned or truck.job ~= nil end
	local job = truck.job
	local cargoVisible = owned and job and ((job.kind == "supply" and job.phase == "return") or (job.kind == "online" and not job.paid))
	setCargo(truck, cargoVisible, if job then (if job.kind == "supply" then job.amount else job.order.quantity) else 0)
end

local function ensureTrucks(p)
	local count = Rules.truckCount(p.profile)
	for index, truck in ipairs(p.trucks) do setTruckOwned(truck, index <= count) end
end

local function setPlotVisuals(p)
	local model = p.plotModel
	if not model then return end
	local sign = model:FindFirstChild("PlotSign", true)
	local gui = sign and sign:FindFirstChild("Sign")
	local panel = gui and gui:FindFirstChild("Panel")
	local text = panel and panel:FindFirstChild("Text")
	if text then text.Text = p.plot.name .. " • " .. (p.player.DisplayName ~= "" and p.player.DisplayName or p.player.Name) end
	for _, product in ipairs(Config.ProductOrder) do
		local locked = model:FindFirstChild(product .. "Locked", true)
		if locked then
			local visible = not Rules.productUnlocked(p.profile, product)
			locked.Transparency = if visible then 0 else 1
			local surface = locked:FindFirstChild("Sign")
			if surface then surface.Enabled = visible end
		end
	end
	local expansion = model:FindFirstChild("Expansion", true)
	if expansion then
		for _, item in ipairs(expansion:GetDescendants()) do
			if item:IsA("BasePart") then item.Transparency = if Rules.has(p.profile, "expansion") then 0 else 0.72 end
		end
	end
	ensureTrucks(p)
end

local function resetPlot(p)
	local model = p.plotModel
	if not model then return end
	local sign = model:FindFirstChild("PlotSign", true)
	local gui = sign and sign:FindFirstChild("Sign")
	local panel = gui and gui:FindFirstChild("Panel")
	local text = panel and panel:FindFirstChild("Text")
	if text then text.Text = p.plot.name .. " • СВОБОДНО" end
	for _, truck in ipairs(p.trucks) do setTruckOwned(truck, truck.id == 1); truck.model:PivotTo(CFrame.new(vector(truck.base))); truck.yaw = 0; setCargo(truck, false, 0) end
	for _, product in ipairs(Config.ProductOrder) do
		local locked = model:FindFirstChild(product .. "Locked", true)
		if locked then locked.Transparency = if product == "crates" then 1 else 0; local surface = locked:FindFirstChild("Sign"); if surface then surface.Enabled = product ~= "crates" end end
	end
	local expansion = model:FindFirstChild("Expansion", true)
	if expansion then for _, item in ipairs(expansion:GetDescendants()) do if item:IsA("BasePart") then item.Transparency = 0.72 end end end
end

local function snapshot(player)
	local p = states[player]
	if not p then return end
	local rawCap, goodsCap = Rules.capacities(p.profile, Config)
	local trucks = {}
	for _, truck in ipairs(p.trucks) do
		local status = if not truck.owned then "locked" elseif truck.job then truck.job.kind .. "_" .. truck.job.phase elseif truck.seat and truck.seat.Occupant then "manual" else "idle"
		trucks[#trucks + 1] = { id = truck.id, owned = truck.owned, status = status, job = if truck.job then { kind = truck.job.kind, phase = truck.job.phase, city = truck.job.city, resource = truck.job.resource, amount = truck.job.amount, product = truck.job.order and truck.job.order.product or nil, quantity = truck.job.order and truck.job.order.quantity or nil } else nil }
	end
	stateEvent:FireClient(player, { ready = p.ready, plot = p.plot.id, money = p.profile.money, rep = p.profile.rep, level = Rules.level(p.profile.rep), raw = p.profile.raw, goods = p.profile.goods, rawCap = rawCap, goodsCap = goodsCap, tech = p.profile.tech, production = p.profile.production, stats = p.profile.stats, goalsClaimed = p.profile.goalsClaimed, chapter = p.profile.chapter, chapterStart = p.profile.chapterStart, playTime = p.profile.playTime, finished = p.profile.finished, active = p.active, settings = p.profile.settings, dailyClaimed = p.profile.daily == Rules.dailyKey(os.time()), orders = p.orders, orderRefresh = p.orderRefresh, market = market, trucks = trucks })
end

local function saveProfile(p)
	if not store or not p.canSave or not p.ready or not p.dirty or p.saving then return end
	p.saving = true; p.dirty = false
	local key = "p_" .. tostring(p.player.UserId)
	local success = false
	for attempt = 1, 3 do
		success = pcall(function() store:UpdateAsync(key, function() return Rules.sanitizeProfile(p.profile, Config) end) end)
		if success then break end
		if attempt < 3 then task.wait(attempt) end
	end
	p.saving = false
	if not success then p.dirty = true; warn("[CargoTycoon] Не удалось сохранить профиль " .. key .. "; повторим позже.") elseif p.dirty then task.delay(2, function() if p.player.Parent == Players then saveProfile(p) end end) end
end

local function scheduleSave(p)
	if p.saveScheduled or not store then return end
	p.saveScheduled = true
	task.delay(3, function() p.saveScheduled = false; if p.player.Parent == Players then saveProfile(p) end end)
end

local function loadProfile(p)
	if not store then p.ready = true; snapshot(p.player); return end
	local success, data = false, nil
	for attempt = 1, 3 do
		local ok, result = pcall(function() return store:GetAsync("p_" .. tostring(p.player.UserId)) end)
		if ok then success = true; data = result; break end
		if attempt < 3 then task.wait(attempt) end
	end
	if not success then p.canSave = false; warn("[CargoTycoon] Профиль недоступен; прогресс этой сессии не будет перезаписывать сохранение.") end
	p.profile = Rules.sanitizeProfile(data, Config)
	p.ready = true
	setStats(p.player, p.profile)
	setPlotVisuals(p)
	refreshOrders(p)
	snapshot(p.player)
end

local function teleport(player, position)
	local root = getRoot(player)
	if not root then return end
	root.AssemblyLinearVelocity = Vector3.zero
	root.AssemblyAngularVelocity = Vector3.zero
	root.CFrame = CFrame.new(vector(position))
end

local function orderCity(p, index, used)
	local chapter = Config.Chapters[p.profile.chapter]
	if chapter then
		for _, goal in ipairs(chapter.Goals) do
			if goal.Type == "deliver" and goal.City and not used[goal.City] and Rules.goalProgress(p.profile, goal, Config) < (goal.Target or 1) then return goal.City end
		end
		for _, goal in ipairs(chapter.Goals) do
			if goal.Type == "cities" then
				for _, city in ipairs(Config.CityOrder) do if (p.profile.stats.cities[city] or 0) == 0 and not used[city] then return city end end
			end
		end
	end
	if p.profile.chapter == 1 and index == 1 and not used.hub then return "hub" end
	for offset = 0, #Config.CityOrder - 1 do
		local city = Config.CityOrder[(p.orderGeneration + index + offset - 1) % #Config.CityOrder + 1]
		if not used[city] then return city end
	end
	return Config.CityOrder[(p.orderGeneration + index - 1) % #Config.CityOrder + 1]
end

local function newOrder(p, index, used)
	local city = orderCity(p, index, used); used[city] = true
	local seed = math.floor(now()) + p.plot.id * 1000 + p.orderGeneration * 17
	return Rules.order(p.profile, index, seed, now(), market, Config, city)
end

refreshOrders = function(p)
	p.orderGeneration += 1
	p.orders = {}
	local used = {}
	for index = 1, 3 do p.orders[index] = newOrder(p, index, used) end
	p.orderRefresh = now() + Config.OrderRefresh
end

local function replaceOrder(p, orderId)
	for index, order in ipairs(p.orders) do
		if order.id == orderId then
			p.orderGeneration += 1
			local used = {}
			for otherIndex, entry in ipairs(p.orders) do if otherIndex ~= index then used[entry.city] = true end end
			p.orders[index] = newOrder(p, index, used)
			break
		end
	end
end

local function freeTruck(p)
	for _, truck in ipairs(p.trucks) do if truck.owned and not truck.job and not (truck.seat and truck.seat.Occupant) then return truck end end
	return nil
end

local function incomingRaw(p)
	local total = 0
	for _, truck in ipairs(p.trucks) do if truck.job and truck.job.kind == "supply" and not truck.job.delivered then total += truck.job.amount end end
	return total
end

local function reverse(path)
	local output = {}
	for index = #path, 1, -1 do output[#output + 1] = path[index] end
	return output
end

local function orientTruck(truck, position, nextPoint)
	local target = if nextPoint then vector(nextPoint) else position + Vector3.new(0, 0, -1)
	if (target - position).Magnitude < 0.1 then target = position + (truck.chassis.CFrame.LookVector.Magnitude > 0 and truck.chassis.CFrame.LookVector or Vector3.new(0, 0, -1)) end
	local cf = CFrame.lookAt(position, Vector3.new(target.X, position.Y, target.Z))
	truck.model:PivotTo(cf)
	truck.yaw = math.atan2(-cf.LookVector.X, -cf.LookVector.Z)
end

local function startJob(p, truck, kind, data)
	local route = if kind == "supply" then (p.plot.cityRoutes and p.plot.cityRoutes[Config.Raw[data.resource].City] and p.plot.cityRoutes[Config.Raw[data.resource].City][truck.id] or p.plot.routes.supplier[truck.id]) else (data.order.city and p.plot.cityRoutes and p.plot.cityRoutes[data.order.city] and p.plot.cityRoutes[data.order.city][truck.id] or p.plot.routes.market[truck.id])
	truck.job = { kind = kind, phase = "out", path = Rules.copy(route), segment = 1, progress = 0, wait = 0, city = if kind == "supply" then Config.Raw[data.resource].City else data.order.city, resource = data.resource, amount = data.amount, cost = data.cost, order = data.order, paid = false, delivered = false }
	if truck.prompt then truck.prompt.Enabled = false end
	if truck.seat then truck.seat.Disabled = true end
	setCargo(truck, kind == "online", if kind == "online" then data.order.quantity else 0)
	orientTruck(truck, vector(truck.base), route[2])
	fxEvent:FireClient(p.player, "Dispatch", { kind = kind, truck = truck.id })
	snapshot(p.player)
end

local function startSupply(p, resource, amount)
	local ok, cost = Rules.canSupply(p.profile, resource, amount, incomingRaw(p), Config)
	if not ok then toast(p.player, cost, "warning"); return false end
	local truck = freeTruck(p)
	if not truck then toast(p.player, "Нет свободного грузовика. Дождись рейса или купи второй.", "warning"); return false end
	p.profile.money -= cost
	startJob(p, truck, "supply", { resource = resource, amount = amount, cost = cost })
	dirty(p); scheduleSave(p); snapshot(p.player)
	toast(p.player, "Грузовик отправлен за сырьём: " .. Config.Raw[resource].Name .. " ×" .. tostring(amount), "success")
	return true
end

local function shipOrder(p, orderId)
	local order = nil
	for _, entry in ipairs(p.orders) do if entry.id == orderId then order = entry; break end end
	local ok, message = Rules.canShip(p.profile, order, now(), Config)
	if not ok then toast(p.player, message, "warning"); return end
	if order.taken then toast(p.player, "Этот заказ уже отправлен.", "warning"); return end
	local truck = freeTruck(p)
	if not truck then toast(p.player, "Нет свободного грузовика. Дождись рейса или купи второй.", "warning"); return end
	Rules.reserveOrder(p.profile, order)
	startJob(p, truck, "online", { order = order })
	replaceOrder(p, order.id)
	dirty(p); scheduleSave(p); snapshot(p.player)
	toast(p.player, "Заказ отправлен: " .. Config.Products[order.product].Name .. " ×" .. tostring(order.quantity), "success")
end

local function completeOutbound(p, truck)
	local job = truck.job
	if job.kind == "supply" then
		setCargo(truck, true, job.amount)
	else
		Rules.completeOrder(p.profile, job.order)
		job.paid = true
		setCargo(truck, false, 0)
		fxEvent:FireClient(p.player, "Sale", { amount = job.order.price, online = true })
		toast(p.player, "Интернет-заказ доставлен: +" .. tostring(job.order.price) .. " ₽", "success")
	end
	job.path = reverse(job.path)
	job.segment = 1; job.progress = 0; job.phase = "return"; job.wait = 0
	dirty(p); scheduleSave(p); snapshot(p.player)
end

local function completeReturn(p, truck)
	local job = truck.job
	if job.kind == "supply" then
		p.profile.raw[job.resource] += job.amount
		p.profile.stats.supplyReceived += 1
		job.delivered = true
		toast(p.player, "Сырьё выгружено: " .. Config.Raw[job.resource].Name .. " ×" .. tostring(job.amount), "success")
	end
	truck.job = nil
	setCargo(truck, false, 0)
	truck.model:PivotTo(CFrame.new(vector(truck.base))); truck.yaw = 0
	if truck.prompt then truck.prompt.Enabled = true end
	if truck.seat then truck.seat.Disabled = false end
	dirty(p); scheduleSave(p); snapshot(p.player)
end

local function cancelJobs(p)
	for _, truck in ipairs(p.trucks) do
		local job = truck.job
		if job then
			if job.kind == "supply" and not job.delivered then p.profile.money += job.cost end
			if job.kind == "online" and not job.paid then
				local _, goodsCap = Rules.capacities(p.profile, Config)
				local restore = math.min(job.order.quantity, math.max(0, goodsCap - Rules.totalGoods(p.profile)))
				p.profile.goods[job.order.product] += restore
				if restore < job.order.quantity then p.profile.money += (job.order.quantity - restore) * Config.Products[job.order.product].Price end
			end
			truck.job = nil
			setCargo(truck, false, 0)
			truck.model:PivotTo(CFrame.new(vector(truck.base))); truck.yaw = 0
		end
	end
end

local function blocked(position)
	if position.X < -575 or position.X > 575 or position.Z < -425 or position.Z > 425 then return true end
	for _, plot in ipairs(World.plots) do
		local x = (position.X - plot.position[1]) * plot.side
		local z = position.Z - plot.position[3]
		if (x >= -46 and x <= -24 and z >= 16 and z <= 34) or (x >= 9 and x <= 41 and z >= 9 and z <= 35) or (x >= -38 and x <= 8 and z >= -34 and z <= -2) then return true end
	end
	if (math.abs(position.X + 175) < 18 and math.abs(position.Z + 35) < 17) or (math.abs(position.X - 175) < 18 and math.abs(position.Z - 35) < 17) then return true end
	for _, city in ipairs(World.cities) do
		for row = 0, 2 do for col = 0, 2 do
			if not (city.id == "hub" and row == 1 and col == 1) and math.abs(position.X - (city.position[1] - 29 + col * 29)) < 10 and math.abs(position.Z - (city.position[3] - 22 + row * 23)) < 9 then return true end
		end end
	end
	return false
end

local function driveTruck(p, truck, dt)
	local occupant = truck.seat and truck.seat.Occupant
	if not occupant or truck.job or not truck.owned then return end
	local player = Players:GetPlayerFromCharacter(occupant.Parent)
	if player ~= p.player then occupant.Sit = false; return end
	local throttle = truck.seat.Throttle or 0
	local steer = truck.seat.Steer or 0
	truck.yaw -= steer * dt * 1.8
	local direction = Vector3.new(-math.sin(truck.yaw), 0, -math.cos(truck.yaw))
	local current = truck.chassis.Position
	local nextPosition = current + direction * throttle * dt * 20
	nextPosition = Vector3.new(nextPosition.X, 1.3, nextPosition.Z)
	if not blocked(nextPosition) then truck.model:PivotTo(CFrame.new(nextPosition) * CFrame.Angles(0, truck.yaw, 0)) end
end

local function terminalPrompt(plotModel, name)
	local terminal = plotModel:FindFirstChild(name, true)
	local base = terminal and terminal:FindFirstChild(name .. "Base")
	return base and base:FindFirstChild("Interact")
end

local function connectPlot(p)
	local model = p.plotModel
	if not model then return end
	local map = { OfficeTerminal = "office", OnlineTerminal = "online", SupplyTerminal = "supply", ProductionTerminal = "production", TechTerminal = "tech", FleetTerminal = "fleet" }
	for name, panel in pairs(map) do
		local prompt = terminalPrompt(model, name)
		if prompt then prompt.Triggered:Connect(function(player)
			if states[player] ~= p then toast(player, "Это база другого игрока.", "warning"); return end
			fxEvent:FireClient(player, "Open", { panel = panel })
		end) end
	end
	for _, truck in ipairs(p.trucks) do
		if truck.prompt then truck.prompt.Triggered:Connect(function(player)
			if states[player] ~= p then toast(player, "Это грузовик другого игрока.", "warning"); return end
			if not truck.owned then toast(player, "Сначала купи этот грузовик в дереве прокачек.", "warning"); return end
			if truck.job then toast(player, "Грузовик уже в рейсе.", "warning"); return end
			local humanoid = getHumanoid(player)
			if humanoid then truck.seat:Sit(humanoid); toast(player, "WASD — управление. Пробел — выйти из кабины.", "info") end
		end) end
	end
end

local function rateLimited(p, name, interval)
	local t = os.clock()
	if t - (p.lastAction[name] or -100) < interval then return true end
	p.lastAction[name] = t
	return false
end

local function onAction(player, name, data)
	local p = states[player]
	if not p or type(name) ~= "string" then return end
	if name == "Sync" then if not rateLimited(p, name, 1) then snapshot(player) end; return end
	if name == "Activity" then
		if type(data) == "table" and type(data.active) == "boolean" and p.active ~= data.active then p.active = data.active; snapshot(player) end
		return
	end
	if not p.ready then return end
	if name == "Produce" then
		if rateLimited(p, name, 0.2) or type(data) ~= "table" then return end
		local ok, message = Rules.queueProduction(p.profile, data.product, data.quantity, Config)
		toast(player, message, if ok then "success" else "warning")
		if ok then dirty(p); scheduleSave(p); snapshot(player) end
	elseif name == "AutoProduction" then
		if not Rules.has(p.profile, "automation") then toast(player, "Сначала купи автопроизводство.", "warning"); return end
		p.profile.settings.autoProduction = not p.profile.settings.autoProduction
		dirty(p); scheduleSave(p); snapshot(player)
	elseif name == "AutoSupply" then
		if not Rules.has(p.profile, "autoSupply") then toast(player, "Сначала купи автозакупку.", "warning"); return end
		p.profile.settings.autoSupply = not p.profile.settings.autoSupply
		dirty(p); scheduleSave(p); snapshot(player)
	elseif name == "Supply" then
		if rateLimited(p, name, 0.5) or type(data) ~= "table" then return end
		startSupply(p, data.resource, data.quantity)
	elseif name == "SellOffice" then
		if rateLimited(p, name, 0.3) or type(data) ~= "table" then return end
		local root = getRoot(player)
		if not Rules.has(p.profile, "officeRemote") and (not root or (root.Position - vector(p.plot.office)).Magnitude > 18) then toast(player, "Продажа доступна у терминала офиса. Или открой удалённый офис.", "warning"); return end
		local ok, amount = Rules.sellOffice(p.profile, data.product, data.quantity, market, Config)
		if ok then fxEvent:FireClient(player, "Sale", { amount = amount, online = false }); toast(player, "Продажа в офисе: +" .. tostring(amount) .. " ₽", "success"); dirty(p); scheduleSave(p); setStats(player, p.profile); snapshot(player) else toast(player, amount, "warning") end
	elseif name == "ShipOrder" then
		if rateLimited(p, name, 0.5) or type(data) ~= "table" then return end
		shipOrder(p, data.id)
	elseif name == "BuyTech" then
		if rateLimited(p, name, 0.3) or type(data) ~= "table" then return end
		local ok, message = Rules.buyTech(p.profile, data.id, Config)
		if ok then setPlotVisuals(p); fxEvent:FireClient(player, "Upgrade", { id = data.id }); toast(player, message, "success"); dirty(p); scheduleSave(p); snapshot(player) else toast(player, message, "warning") end
	elseif name == "ClaimGoal" then
		if rateLimited(p, name, 0.3) or type(data) ~= "table" then return end
		local ok, reward = Rules.claimGoal(p.profile, data.id, Config)
		if ok then fxEvent:FireClient(player, "Sale", { amount = reward, online = false }); toast(player, "Задача выполнена: +" .. tostring(reward) .. " ₽", "success"); dirty(p); scheduleSave(p); snapshot(player) else toast(player, reward, "warning") end
	elseif name == "Daily" then
		if p.profile.daily == Rules.dailyKey(os.time()) then toast(player, "Бонус уже получен. Возвращайся завтра.", "info"); return end
		p.profile.daily = Rules.dailyKey(os.time()); p.profile.money += Config.DailyReward; toast(player, "Ежедневный бонус: +" .. tostring(Config.DailyReward) .. " ₽", "success"); dirty(p); scheduleSave(p); snapshot(player)
	elseif name == "Drive" then
		if type(data) ~= "table" then return end
		local truck = p.trucks[data.id]
		local root = getRoot(player)
		if not truck or not truck.owned or truck.job then toast(player, "Грузовик сейчас недоступен.", "warning"); return end
		if not root or (root.Position - truck.chassis.Position).Magnitude > 20 then toast(player, "Подойди к грузовику на парковке.", "warning"); return end
		local humanoid = getHumanoid(player)
		if humanoid then truck.seat:Sit(humanoid); toast(player, "WASD — управление. Пробел — выйти из кабины.", "info") end
	elseif name == "ReturnTruck" then
		if type(data) ~= "table" then return end
		local truck = p.trucks[data.id]
		if not truck or not truck.owned or truck.job then toast(player, "Грузовик сейчас недоступен.", "warning"); return end
		if truck.seat and truck.seat.Occupant then truck.seat.Occupant.Sit = false end
		truck.model:PivotTo(CFrame.new(vector(truck.base))); truck.yaw = 0; toast(player, "Грузовик вернулся на парковку.", "info"); snapshot(player)
	end
end

local function onCharacter(player, p, character)
	local root = character:WaitForChild("HumanoidRootPart", 10)
	local humanoid = character:WaitForChild("Humanoid", 10)
	if not root or not humanoid then return end
	humanoid.WalkSpeed = Config.WalkSpeed; humanoid.UseJumpPower = true; humanoid.JumpPower = Config.JumpPower
	teleport(player, p.plot.spawn)
end

local function onPlayer(player)
	local plot = nil
	for _, candidate in ipairs(World.plots) do if not usedPlots[candidate.id] then plot = candidate; break end end
	if not plot then player:Kick("Все базы заняты."); return end
	usedPlots[plot.id] = true
	local plotModel = world.Plots:FindFirstChild("Plot" .. tostring(plot.id))
	local p = { player = player, plot = plot, plotModel = plotModel, profile = Rules.sanitizeProfile(nil, Config), ready = false, active = true, canSave = true, dirty = false, saving = false, saveScheduled = false, lastAction = {}, orders = {}, orderRefresh = 0, orderGeneration = 0, trucks = {} }
	states[player] = p
	for index = 1, 3 do
		local model = plotModel and plotModel:FindFirstChild("Truck" .. tostring(index), true)
		if model then
			local chassis = model:FindFirstChild("Chassis")
			local seat = model:FindFirstChild("Seat")
			local prompt = seat and seat:FindFirstChild("Drive")
			p.trucks[index] = { id = index, model = model, chassis = chassis, seat = seat, prompt = prompt, base = plot.parking[index], job = nil, owned = index == 1, yaw = 0 }
		end
	end
	setStats(player, p.profile)
	ensureTrucks(p)
	connectPlot(p)
	refreshOrders(p)
	player.CharacterAdded:Connect(function(character) onCharacter(player, p, character) end)
	if player.Character then task.spawn(onCharacter, player, p, player.Character) end
	task.spawn(loadProfile, p)
	setPlotVisuals(p)
	snapshot(player)
end

local function onLeave(player)
	local p = states[player]
	if not p then return end
	cancelJobs(p)
	dirty(p); saveProfile(p)
	resetPlot(p)
	usedPlots[p.plot.id] = nil
	states[player] = nil
end

Players.PlayerAdded:Connect(onPlayer)
Players.PlayerRemoving:Connect(onLeave)
action.OnServerEvent:Connect(onAction)
for _, player in ipairs(Players:GetPlayers()) do task.spawn(onPlayer, player) end

local broadcast = 0
local autoTimer = 0
local saveTimer = 0
RunService.Heartbeat:Connect(function(dt)
	local t = now()
	if t >= market.ends then
		local index = 1
		for i, id in ipairs(Config.ProductOrder) do if id == market.hot then index = i; break end end
		market.hot = Config.ProductOrder[index % #Config.ProductOrder + 1]
		market.ends = t + Config.MarketInterval
	end
	for player, p in pairs(states) do
		if p.ready then
			if p.active then
				local previousSecond = math.floor(p.profile.playTime)
				local completed = Rules.tickProduction(p.profile, dt, Config)
				if #completed > 0 then dirty(p); scheduleSave(p); fxEvent:FireClient(player, "Produced", { products = completed }) end
				local advanced, chapter = Rules.tickCampaign(p.profile, math.min(dt, 1), Config)
				if math.floor(p.profile.playTime) ~= previousSecond then dirty(p) end
				if advanced then
					local message = if p.profile.finished then "Кампания пройдена! Можно продолжать свободную игру." else "Глава " .. tostring(chapter) .. ": " .. Config.Chapters[chapter].Name
					toast(player, message, "success"); fxEvent:FireClient(player, "Upgrade", { chapter = chapter }); dirty(p); scheduleSave(p); setStats(player, p.profile); refreshOrders(p); snapshot(player)
				end
				for _, truck in ipairs(p.trucks) do
					if truck.job then
						local job = truck.job
						if job.phase == "loading" then
							job.wait -= dt
							if job.wait <= 0 then completeOutbound(p, truck) end
						else
							local position, arrived = Rules.advanceRoute(job, dt, Rules.truckSpeed(p.profile, Config))
							if position then
								local nextPoint = job.path[math.min(job.segment + 1, #job.path)]
								orientTruck(truck, vector(position), nextPoint)
							end
							if arrived then
								if job.phase == "out" then job.phase = "loading"; job.wait = Config.LoadTime else completeReturn(p, truck) end
							end
						end
					else driveTruck(p, truck, dt) end
				end
			end
			if t >= p.orderRefresh then refreshOrders(p) end
		end
	end
	autoTimer += dt
	if autoTimer >= 5 then
		autoTimer = 0
		for _, p in pairs(states) do
			if p.ready and p.active and p.profile.settings.autoSupply and Rules.has(p.profile, "autoSupply") then
				for _, resource in ipairs(Config.RawOrder) do
					if p.profile.raw[resource] < 8 then
						local pending = false
						for _, truck in ipairs(p.trucks) do if truck.job and truck.job.kind == "supply" and truck.job.resource == resource and not truck.job.delivered then pending = true end end
						if not pending and freeTruck(p) then
							local ok = Rules.canSupply(p.profile, resource, 8, incomingRaw(p), Config)
							if ok then startSupply(p, resource, 8) end
						end
					end
				end
			end
		end
	end
	broadcast += dt
	if broadcast >= 1 then
		broadcast = 0
		for player, p in pairs(states) do if p.ready then setStats(player, p.profile); snapshot(player) end end
	end
	saveTimer += dt
	if saveTimer >= Config.SaveInterval then
		saveTimer = 0
		for _, p in pairs(states) do if p.canSave then saveProfile(p) end end
	end
end)

local function shutdownSave()
	if not store then return end
	local pending = 0
	for _, p in pairs(states) do if p.canSave and p.dirty then pending += 1; task.spawn(function() saveProfile(p); pending -= 1 end) end end
	local deadline = os.clock() + 25
	while pending > 0 and os.clock() < deadline do task.wait(0.1) end
end

game:BindToClose(shutdownSave)
print("[CargoTycoon] Логистика 2.0: 4 базы, 6 городов, 12 глав, 60 минут активной игры, 3 товара и 16 улучшений.")
