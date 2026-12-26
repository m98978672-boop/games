-- Чистая логика экономики, прогрессии и маршрутов; проверяется без Roblox Studio.
local Rules = {}

local function finite(value, fallback)
	if type(value) ~= "number" or value ~= value or value == math.huge or value == -math.huge then return fallback end
	return value
end

function Rules.integer(value, minimum, maximum, fallback)
	return math.clamp(math.floor(finite(value, fallback)), minimum, maximum)
end

function Rules.copy(source)
	if type(source) ~= "table" then return {} end
	local output = {}
	for key, value in pairs(source) do output[key] = if type(value) == "table" then Rules.copy(value) else value end
	return output
end

function Rules.dailyKey(now)
	local date = os.date("!*t", now)
	return string.format("%04d-%02d-%02d", date.year, date.month, date.day)
end

function Rules.level(rep)
	return 1 + math.floor(math.max(0, rep or 0) / 100)
end

function Rules.has(profile, id)
	return profile.tech and profile.tech[id] == true
end

function Rules.productUnlocked(profile, product)
	if product == "crates" then return true end
	return Rules.has(profile, product)
end

function Rules.capacities(profile, config)
	local raw, goods = config.RawCapacity, config.GoodsCapacity
	if Rules.has(profile, "warehouse1") then raw += 40; goods += 20 end
	if Rules.has(profile, "warehouse2") then raw += 80; goods += 40 end
	if Rules.has(profile, "expansion") then raw += 60; goods += 30 end
	return raw, goods
end

function Rules.truckCount(profile)
	return 1 + (if Rules.has(profile, "fleet2") then 1 else 0) + (if Rules.has(profile, "fleet3") then 1 else 0)
end

function Rules.truckCapacity(profile, config)
	return config.TruckCapacity + (if Rules.has(profile, "capacity1") then 12 else 0)
end

function Rules.truckSpeed(profile, config)
	return config.TruckSpeed * (if Rules.has(profile, "speed1") then 1.25 else 1)
end

function Rules.cycleTime(profile, product, config)
	local entry = config.Products[product]
	if not entry then return 0 end
	return entry.Time * (if Rules.has(profile, "production2") then 0.75 else 1)
end

function Rules.totalRaw(profile)
	local total = 0
	for _, value in pairs(profile.raw) do total += value end
	return total
end

function Rules.totalGoods(profile)
	local total = 0
	for _, value in pairs(profile.goods) do total += value end
	return total
end

function Rules.totalQueued(profile)
	local total = 0
	for _, line in pairs(profile.production) do total += line.queue end
	return total
end

function Rules.techStatus(profile, id, config)
	local entry = config.TechById[id]
	if not entry then return false, "Неизвестное улучшение." end
	if Rules.has(profile, id) then return false, "Уже куплено." end
	for _, prerequisite in ipairs(entry.Requires) do
		if not Rules.has(profile, prerequisite) then return false, "Сначала открой: " .. config.TechById[prerequisite].Name .. "." end
	end
	if profile.money < entry.Cost then return false, "Не хватает денег." end
	return true, "Доступно"
end

function Rules.buyTech(profile, id, config)
	local ok, message = Rules.techStatus(profile, id, config)
	if not ok then return false, message end
	local entry = config.TechById[id]
	profile.money -= entry.Cost
	profile.tech[id] = true
	profile.stats.upgrades += 1
	return true, entry.Name .. " куплено."
end

function Rules.canQueue(profile, product, quantity, config)
	local entry = config.Products[product]
	if not entry then return false, "Неизвестный товар." end
	if not Rules.productUnlocked(profile, product) then return false, "Сначала открой линию в дереве прокачек." end
	if type(quantity) ~= "number" or quantity ~= math.floor(quantity) or quantity < 1 or quantity > 10 then return false, "Можно поставить от 1 до 10 товаров." end
	local _, goodsCap = Rules.capacities(profile, config)
	if Rules.totalGoods(profile) + Rules.totalQueued(profile) + quantity > goodsCap then return false, "Склад готовой продукции заполнен." end
	for resource, amount in pairs(entry.Recipe) do
		if (profile.raw[resource] or 0) < amount * quantity then return false, "Не хватает: " .. config.Raw[resource].Name .. "." end
	end
	return true, "Готово"
end

function Rules.queueProduction(profile, product, quantity, config)
	local ok, message = Rules.canQueue(profile, product, quantity, config)
	if not ok then return false, message end
	local entry = config.Products[product]
	for resource, amount in pairs(entry.Recipe) do profile.raw[resource] -= amount * quantity end
	profile.production[product].queue += quantity
	return true, "В очередь: " .. tostring(quantity) .. " × " .. entry.Name .. "."
end

function Rules.tickProduction(profile, dt, config)
	local completed = {}
	local _, goodsCap = Rules.capacities(profile, config)
	for _, product in ipairs(config.ProductOrder) do
		if Rules.productUnlocked(profile, product) then
			local line = profile.production[product]
			if line.queue <= 0 and profile.settings.autoProduction and Rules.has(profile, "automation") and Rules.totalGoods(profile) + Rules.totalQueued(profile) < goodsCap then
				Rules.queueProduction(profile, product, 1, config)
			end
			if line.queue > 0 then
				line.progress += dt
				local cycle = Rules.cycleTime(profile, product, config)
				while line.progress >= cycle and line.queue > 0 do
					line.progress -= cycle
					line.queue -= 1
					profile.goods[product] += 1
					profile.stats.produced += 1
					profile.stats.byProduct[product] = (profile.stats.byProduct[product] or 0) + 1
					completed[#completed + 1] = product
				end
				if line.queue == 0 then line.progress = 0 end
			end
		end
	end
	return completed
end

function Rules.officePrice(profile, product, market, config)
	local entry = config.Products[product]
	if not entry then return 0 end
	local demand = if market and market.hot == product then 1.12 else 0.95
	local bonus = if Rules.has(profile, "logistics") then 1.15 else 1
	return math.max(1, math.floor(entry.Price * demand * bonus + 0.5))
end

function Rules.sellOffice(profile, product, quantity, market, config)
	local entry = config.Products[product]
	if not entry then return false, "Неизвестный товар." end
	local stock = profile.goods[product] or 0
	if quantity == 0 then quantity = stock end
	if type(quantity) ~= "number" or quantity ~= math.floor(quantity) or quantity < 1 or quantity > stock then return false, "Нет такого количества товара." end
	local amount = Rules.officePrice(profile, product, market, config) * quantity
	profile.goods[product] -= quantity
	profile.money += amount
	profile.stats.officeSold += quantity
	profile.rep += quantity
	return true, amount
end

function Rules.supplyCost(resource, quantity, config)
	local entry = config.Raw[resource]
	if not entry or type(quantity) ~= "number" then return nil end
	return entry.Price * quantity + 15
end

function Rules.canSupply(profile, resource, quantity, incoming, config)
	if not config.Raw[resource] then return false, "Неизвестное сырьё." end
	if type(quantity) ~= "number" or quantity ~= math.floor(quantity) or quantity < 1 or quantity > Rules.truckCapacity(profile, config) then return false, "Не помещается в кузов грузовика." end
	local rawCap = Rules.capacities(profile, config)
	if Rules.totalRaw(profile) + (incoming or 0) + quantity > rawCap then return false, "На складе нет места." end
	local cost = Rules.supplyCost(resource, quantity, config)
	if profile.money < cost then return false, "Не хватает денег на закупку и доставку." end
	return true, cost
end

function Rules.order(profile, index, seed, now, market, config, forcedCity)
	local product = config.ProductOrder[(index - 1) % #config.ProductOrder + 1]
	if not Rules.productUnlocked(profile, product) then product = "crates" end
	local entry = config.Products[product]
	local quantity = 2 + ((seed + index * 3) % 4)
	if profile.chapter == 1 then quantity = 2 end
	if Rules.has(profile, "contracts") and index == 3 then quantity += 3 end
	local multiplier = 1.28 + ((seed + index) % 4) * 0.07
	if Rules.has(profile, "market1") then multiplier += 0.10 end
	if Rules.has(profile, "contracts") and index == 3 then multiplier += 0.12 end
	if market and market.hot == product then multiplier += 0.10 end
	if Rules.has(profile, "logistics") then multiplier *= 1.15 end
	local gross = math.floor(entry.Price * quantity * multiplier + 0.5)
	local cities = config.CityOrder; local city = if type(forcedCity) == "string" and config.CityNames[forcedCity] then forcedCity elseif index == 1 and (profile.chapter or 1) == 1 then "hub" else cities[(seed + index) % #cities + 1]
	return { id = tostring(seed) .. "_" .. tostring(index), city = city, product = product, quantity = quantity, price = gross - 20, multiplier = multiplier, expires = now + config.OrderTTL, premium = index == 3 and Rules.has(profile, "contracts") }
end

function Rules.canShip(profile, order, now, config)
	if not order or not config.Products[order.product] then return false, "Заказ недоступен." end
	if order.taken then return false, "Этот заказ уже отправлен." end
	if order.expires <= now then return false, "Срок заказа истёк." end
	if not Rules.productUnlocked(profile, order.product) then return false, "Сначала открой производство этого товара." end
	if (profile.goods[order.product] or 0) < order.quantity then return false, "Не хватает готового товара." end
	if order.quantity > Rules.truckCapacity(profile, config) then return false, "Заказ не помещается в кузов." end
	return true, "Готово"
end

function Rules.reserveOrder(profile, order)
	profile.goods[order.product] -= order.quantity
	order.taken = true
end

function Rules.completeOrder(profile, order)
	profile.money += order.price
	profile.stats.onlineDelivered += 1
	profile.stats.shippedUnits += order.quantity
	if type(order.city) == "string" then profile.stats.cities[order.city] = (profile.stats.cities[order.city] or 0) + 1 end
	profile.rep += 8 + order.quantity * 2
end

function Rules.chapterCounters(profile, config)
	local stats = profile.stats or {}; local base = profile.chapterStart or {}
	local byProduct, cities = {}, {}
	for _, id in ipairs(config.ProductOrder) do byProduct[id] = math.max(0, ((stats.byProduct or {})[id] or 0) - ((base.byProduct or {})[id] or 0)) end
	for _, id in ipairs(config.CityOrder) do cities[id] = math.max(0, ((stats.cities or {})[id] or 0) - ((base.cities or {})[id] or 0)) end
	return { produced = math.max(0, (stats.produced or 0) - (base.produced or 0)), supplied = math.max(0, (stats.supplyReceived or 0) - (base.supplyReceived or 0)), delivered = math.max(0, (stats.onlineDelivered or 0) - (base.onlineDelivered or 0)), byProduct = byProduct, cities = cities }
end

function Rules.goalProgress(profile, goal, config)
	if goal.Stat then return math.min((profile.stats[goal.Stat] or 0), goal.Target) end
	local counters = Rules.chapterCounters(profile, config)
	local value = 0
	if goal.Type == "tech" then value = if Rules.has(profile, goal.Id) then 1 else 0
	elseif goal.Type == "time" then value = profile.playTime or 0
	elseif goal.Type == "cities" then
		for _, id in ipairs(config.CityOrder) do if ((profile.stats.cities or {})[id] or 0) > 0 then value += 1 end end
	elseif goal.Type == "deliver" then value = if goal.City then counters.cities[goal.City] or 0 else counters.delivered
	elseif goal.Type == "produce" then value = if goal.Product then counters.byProduct[goal.Product] or 0 else counters.produced
	elseif goal.Type == "supply" then value = counters.supplied end
	return math.min(value, goal.Target or 1)
end

function Rules.chapterReady(profile, config)
	local chapter = config.Chapters[profile.chapter or 1]
	if not chapter then return false end
	for _, goal in ipairs(chapter.Goals) do if Rules.goalProgress(profile, goal, config) < (goal.Target or 1) then return false end end
	return true
end

function Rules.captureChapter(profile)
	return { produced = profile.stats.produced, supplyReceived = profile.stats.supplyReceived, onlineDelivered = profile.stats.onlineDelivered, byProduct = Rules.copy(profile.stats.byProduct), cities = Rules.copy(profile.stats.cities) }
end

function Rules.tickCampaign(profile, dt, config)
	if profile.finished then return false, profile.chapter end
	profile.playTime = math.min(config.CampaignSeconds, (profile.playTime or 0) + math.max(0, finite(dt, 0)))
	local advanced = false
	while not profile.finished and Rules.chapterReady(profile, config) do
		local current = config.Chapters[profile.chapter]
		profile.money += current.Reward; profile.rep += 40; advanced = true
		if profile.chapter == #config.Chapters then profile.finished = true; break end
		profile.chapter += 1
		profile.chapterStart = Rules.captureChapter(profile)
	end
	return advanced, profile.chapter
end

function Rules.claimGoal(profile, id, config)
	local goal = nil
	for _, entry in ipairs(config.Goals) do if entry.Id == id then goal = entry; break end end
	if not goal then return false, "Неизвестная задача." end
	if profile.goalsClaimed[id] then return false, "Награда уже получена." end
	if Rules.goalProgress(profile, goal) < goal.Target then return false, "Задача ещё не выполнена." end
	profile.goalsClaimed[id] = true
	profile.money += goal.Reward
	profile.rep += goal.XP
	return true, goal.Reward
end

function Rules.advanceRoute(job, dt, speed)
	if not job.path or #job.path < 2 then return nil, true end
	local distance = math.max(0, dt) * speed
	job.segment = job.segment or 1
	job.progress = job.progress or 0
	while distance > 0 and job.segment < #job.path do
		local a, b = job.path[job.segment], job.path[job.segment + 1]
		local length = math.sqrt((b[1] - a[1]) ^ 2 + (b[3] - a[3]) ^ 2)
		if length < 0.01 then job.segment += 1; job.progress = 0; continue end
		local remaining = (1 - job.progress) * length
		if distance + 0.0001 >= remaining then
			distance -= remaining
			job.segment += 1
			job.progress = 0
		else
			job.progress += distance / length
			distance = 0
		end
	end
	if job.segment >= #job.path then return job.path[#job.path], true end
	local a, b = job.path[job.segment], job.path[job.segment + 1]
	local t = job.progress
	return { a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t }, false
end

function Rules.sanitizeProfile(raw, config)
	local source = if type(raw) == "table" then raw else {}
	local tech = {}
	for _, entry in ipairs(config.Tech) do
		if type(source.tech) == "table" and source.tech[entry.Id] == true then tech[entry.Id] = true end
	end
	local changed = true
	while changed do
		changed = false
		for _, entry in ipairs(config.Tech) do
			if tech[entry.Id] then
				for _, prerequisite in ipairs(entry.Requires) do
					if not tech[prerequisite] then tech[entry.Id] = nil; changed = true; break end
				end
			end
		end
	end
	local profile = {
		money = Rules.integer(source.money, 0, 100000000, config.StartMoney), rep = Rules.integer(source.rep, 0, 100000000, 0),
		tech = tech, raw = {}, goods = {}, production = {}, stats = {}, goalsClaimed = {}, daily = if type(source.daily) == "string" then source.daily else "",
		chapter = Rules.integer(source.chapter, 1, #config.Chapters, 1), playTime = math.clamp(finite(source.playTime, 0), 0, config.CampaignSeconds), finished = false,
		settings = { autoProduction = type(source.settings) == "table" and source.settings.autoProduction == true or false, autoSupply = type(source.settings) == "table" and source.settings.autoSupply == true or false },
	}
	local rawCap, goodsCap = Rules.capacities(profile, config)
	local defaults = { wood = 12, steel = 8, plastic = 8 }
	for _, id in ipairs(config.RawOrder) do profile.raw[id] = Rules.integer(type(source.raw) == "table" and source.raw[id] or nil, 0, rawCap, defaults[id]) end
	for _, id in ipairs(config.ProductOrder) do profile.goods[id] = Rules.integer(type(source.goods) == "table" and source.goods[id] or nil, 0, goodsCap, if id == "crates" then 2 else 0) end
	for _, id in ipairs(config.ProductOrder) do
		local line = if type(source.production) == "table" and type(source.production[id]) == "table" then source.production[id] else {}
		profile.production[id] = { queue = Rules.integer(line.queue, 0, 10, 0), progress = math.clamp(finite(line.progress, 0), 0, config.Products[id].Time) }
	end
	for _, key in ipairs({ "produced", "officeSold", "supplyReceived", "onlineDelivered", "shippedUnits", "upgrades" }) do
		profile.stats[key] = Rules.integer(type(source.stats) == "table" and source.stats[key] or nil, 0, 100000000, 0)
	end
	profile.stats.byProduct = {}; profile.stats.cities = {}
	for _, id in ipairs(config.ProductOrder) do profile.stats.byProduct[id] = Rules.integer(type(source.stats) == "table" and type(source.stats.byProduct) == "table" and source.stats.byProduct[id] or nil, 0, 100000000, 0) end
	for _, id in ipairs(config.CityOrder) do profile.stats.cities[id] = Rules.integer(type(source.stats) == "table" and type(source.stats.cities) == "table" and source.stats.cities[id] or nil, 0, 100000000, 0) end
	profile.chapterStart = { produced = 0, supplyReceived = 0, onlineDelivered = 0, byProduct = {}, cities = {} }
	for _, id in ipairs(config.ProductOrder) do profile.chapterStart.byProduct[id] = 0 end
	for _, id in ipairs(config.CityOrder) do profile.chapterStart.cities[id] = 0 end
	if type(source.chapterStart) == "table" then
		local base = source.chapterStart
		for _, key in ipairs({ "produced", "supplyReceived", "onlineDelivered" }) do profile.chapterStart[key] = Rules.integer(base[key], 0, profile.stats[key], 0) end
		for _, id in ipairs(config.ProductOrder) do profile.chapterStart.byProduct[id] = Rules.integer(type(base.byProduct) == "table" and base.byProduct[id] or nil, 0, profile.stats.byProduct[id], 0) end
		for _, id in ipairs(config.CityOrder) do profile.chapterStart.cities[id] = Rules.integer(type(base.cities) == "table" and base.cities[id] or nil, 0, profile.stats.cities[id], 0) end
	end
	if source.finished == true and profile.chapter == #config.Chapters and profile.playTime >= config.CampaignSeconds and Rules.chapterReady(profile, config) then profile.finished = true end
	if type(source.goalsClaimed) == "table" then
		for _, goal in ipairs(config.Goals) do if source.goalsClaimed[goal.Id] == true then profile.goalsClaimed[goal.Id] = true end end
	end
	for _, id in ipairs(config.ProductOrder) do
		if not Rules.productUnlocked(profile, id) then profile.production[id].queue = 0; profile.production[id].progress = 0 end
	end
	local queueRoom = math.max(0, goodsCap - Rules.totalGoods(profile))
	for _, id in ipairs(config.ProductOrder) do
		local queue = math.min(profile.production[id].queue, queueRoom); profile.production[id].queue = queue; queueRoom -= queue
		if queue == 0 then profile.production[id].progress = 0 end
	end
	local rawOverflow = Rules.totalRaw(profile) - rawCap
	for index = #config.RawOrder, 1, -1 do
		local id = config.RawOrder[index]
		local remove = math.min(profile.raw[id], math.max(0, rawOverflow)); profile.raw[id] -= remove; rawOverflow -= remove
	end
	local goodsOverflow = Rules.totalGoods(profile) - goodsCap
	for index = #config.ProductOrder, 1, -1 do
		local id = config.ProductOrder[index]
		local remove = math.min(profile.goods[id], math.max(0, goodsOverflow)); profile.goods[id] -= remove; goodsOverflow -= remove
	end
	if not Rules.has(profile, "automation") then profile.settings.autoProduction = false end
	if not Rules.has(profile, "autoSupply") then profile.settings.autoSupply = false end
	return profile
end

return Rules
