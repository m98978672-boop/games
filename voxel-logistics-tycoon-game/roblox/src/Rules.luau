--!nocheck
-- Правила экономики. Чистая логика без обращений к Roblox API, выполняется на сервере.
-- Цены, шансы и уровни меняйте здесь.
local Data = require(script.Parent.Data)

local R = {}

R.MAX_LEVEL = 6
R.GARAGE = { 2, 4, 7, 11, 16, 25 }
R.OFFICE = { 1, 3, 6, 10, 15, 24 }
R.FUEL_PRICE = 62
R.OFFLINE_CAP = 8 * 3600
R.BASE_ORDER = { "garage", "office", "warehouse", "fuel", "workshop", "training" }
R.BASE = {
	garage = { name = "Гараж", cost = 26000, text = function(l) return "Мест для машин: " .. R.GARAGE[l] end },
	office = { name = "Офис", cost = 22000, text = function(l) return "Водителей в штате: до " .. R.OFFICE[l] end },
	warehouse = { name = "Склад", cost = 30000, text = function(l) return if l > 1 then "Оплата рейсов: +" .. (l - 1) * 6 .. "%" else "Обычная оплата рейсов" end },
	fuel = { name = "Топливный парк", cost = 18000, text = function(l) return if l > 1 then "Топливо дешевле на " .. (l - 1) * 10 .. "%" else "Обычная цена топлива" end },
	workshop = { name = "Мастерская", cost = 20000, text = function(l) return if l > 1 then "Износ и ремонт: −" .. (l - 1) * 12 .. "%" else "Обычный износ и ремонт" end },
	training = { name = "Учебная площадка", cost = 24000, text = function(l) return if l > 1 then "Водители быстрее на " .. (l - 1) * 7 .. "%" else "Обычная скорость водителей" end },
}
R.UP_ORDER = { "engine", "tank", "cargo" }
R.UP = { engine = "Двигатель", tank = "Бак", cargo = "Кузов" }

local FIRST = { "Андрей", "Марина", "Олег", "Тимур", "Светлана", "Игорь", "Руслан", "Нина", "Павел", "Дамир", "Елена", "Степан", "Юлия", "Артур", "Галина", "Михаил" }
local LAST = { "Дорохов", "Ким", "Литвин", "Ахмедов", "Гончар", "Ткач", "Шевчук", "Бойко", "Рогач", "Мельник", "Черных", "Седых", "Коваль", "Белых", "Глушко", "Долгих" }
local MASS = { box = 6, flat = 10, fridge = 8, bulk = 14, tank = 12, cont = 20, cars = 10, heavy = 40 }

local function round(n, k)
	k = k or 1
	return math.floor(n / k + 0.5) * k
end
R.round = round

function R.rub(n)
	local s = tostring(math.abs(round(n)))
	local out = s:reverse():gsub("(%d%d%d)", "%1 "):reverse():gsub("^ ", "")
	return (if n < 0 then "-" else "") .. out .. " ₽"
end

local cargoById, siteById = {}, {}
for _, c in Data.CARGO do cargoById[c.id] = c end
for _, s in Data.SITES do siteById[s.id] = s end
R.cargo, R.site = cargoById, siteById

function R.stopName(id)
	if siteById[id] then return siteById[id].name end
	return "База " .. (tonumber(id:sub(2)) + 1)
end

function R.level(xp) return math.min(16, 1 + math.floor((xp / 150) ^ 0.62)) end
function R.baseCost(k, l) return round(R.BASE[k].cost * 2.7 ^ (l - 1), 1000) end
function R.upCost(t, k) return round(Data.MODELS[t.model].price * 0.09 * (t.up[k] + 1) + 1500, 100) end
function R.hireCost(d) return 4000 + d.skill * 3500 end
function R.sellPrice(t)
	local p = Data.MODELS[t.model].price
	return round(p * (0.45 + 0.2 * t.cond / 100) + (t.up.engine + t.up.tank + t.up.cargo) * p * 0.04, 100)
end

function R.stats(t)
	local m = Data.MODELS[t.model]
	local weak = if t.cond < 25 then 0.6 else 1
	return {
		cap = round(m.cap * (1 + t.up.cargo * 0.07), 0.1),
		tank = round(m.tank * (1 + t.up.tank * 0.2)),
		speed = m.kmh / 3.6 * (1 + t.up.engine * 0.08) * weak,
		accel = m.accel * (1 + t.up.engine * 0.08) * weak,
		use = m.use,
		cls = m.cls,
	}
end
function R.fuelPrice(s) return round(R.FUEL_PRICE * (1 - (s.base.fuel - 1) * 0.1) * (0.85 + (((R.dayOf(os.time()) * 2654435761) % 1000) / 1000) * 0.35)) end
function R.repairPrice(s, t)
	return round((100 - t.cond) * (18 + Data.MODELS[t.model].price * 0.0009) * (1 - (s.base.workshop - 1) * 0.12))
end
function R.jobPay(cargo, mass, km) return (1600 + mass ^ 0.75 * km * 3300) * cargoById[cargo].mult end
function R.dayOf(now) return math.floor(now / 86400) end
function R.hotCargo(now) return Data.CARGO[((R.dayOf(now) * 5 + 3) % #Data.CARGO) + 1].id end
function R.coldCargo(now) return Data.CARGO[((R.dayOf(now) * 5 + 8) % #Data.CARGO) + 1].id end
function R.demandMult(cargo, now)
	if cargo == R.hotCargo(now) then return 1.35 end
	if cargo == R.coldCargo(now) then return 0.8 end
	return 1
end
function R.km(a, b) return Data.KM[a .. ">" .. b] or 1.2 end

local function find(list, key, v)
	for i, q in list do
		if q[key] == v then return q, i end
	end
	return nil
end
R.find = find

local function nextId(s, p)
	s.seq += 1
	return p .. s.seq
end

local function newDriver(s)
	local top = math.min(5, 2 + math.floor(R.level(s.xp) / 3))
	return { id = nextId(s, "d"), name = FIRST[math.random(#FIRST)] .. " " .. LAST[math.random(#LAST)], skill = math.random(top), runs = 0 }
end

function R.makeOffers(s)
	s.offers = {}
	local active = find(s.fleet, "uid", s.active)
	for i = 1, 9 do
		-- четыре заказа под текущую машину, два под парк, три случайных
		local t = if i <= 4 then active elseif i <= 6 then s.fleet[math.random(#s.fleet)] else nil
		local st = if t then R.stats(t) else nil
		local pool = {}
		for _, c in Data.CARGO do
			if not st or c.cls == st.cls then table.insert(pool, c) end
		end
		local cargo
		do
			local tot, ws = 0, {}
			for _, c in pool do local w = R.demandMult(c.id, s.last); ws[c] = w; tot += w end
			local roll = math.random() * tot
			for _, c in pool do roll -= ws[c]; if roll <= 0 then cargo = c; break end end
			cargo = cargo or pool[1]
		end
		local from, to = {}, {}
		for _, q in Data.SITES do
			if table.find(q.out, cargo.id) then table.insert(from, q) end
		end
		local a = from[math.random(#from)]
		for _, q in Data.SITES do
			if q.id ~= a.id and (i % 3 == 0 or q.city ~= a.city) then table.insert(to, q) end
		end
		local b = to[math.random(#to)]
		local mass = if st then st.cap * (0.55 + math.random() * 0.45) else MASS[cargo.cls] * (0.4 + math.random())
		mass = math.max(0.2, round(mass, 0.1))
		if st then mass = math.min(mass, st.cap) end
		local km, fragile = R.km(a.id, b.id), math.random() < 0.25
		local chain = 1
		if ((s.rep or 50) >= 25 or R.level(s.xp) >= 2) and math.random() < 0.15 then chain = math.random(2, 4) end
		table.insert(s.offers, {
			id = nextId(s, "o"), cargo = cargo.id, from = a.id, to = b.id, mass = mass, fragile = fragile, chain = chain,
			pay = round(R.jobPay(cargo.id, mass, km) * (if fragile then 1.2 else 1) * (0.92 + math.random() * 0.2) * R.demandMult(cargo.id, s.last) * (0.9 + math.min(100, s.rep or 50) / 500) * (if km > 650 then 1.15 else 1), 50),
			limit = round(35 + km * 1000 / 11),
		})
	end
end

function R.newGame(seat, company, now)
	local m = Data.MODELS[Data.STARTER]
	local s = {
		v = 1, company = company, money = 30000, xp = 0, rep = 50, seat = seat, seq = 1, last = now,
		base = { garage = 1, warehouse = 1, fuel = 1, workshop = 1, office = 1, training = 1 },
		fleet = { { uid = "t1", model = Data.STARTER, fuel = m.tank, cond = 100, up = { engine = 0, tank = 0, cargo = 0 }, loc = "b" .. seat } },
		active = "t1", staff = {}, pool = {}, offers = {}, stats = { own = 0, staff = 0, km = 0, earned = 0 },
	}
	for _ = 1, 3 do table.insert(s.pool, newDriver(s)) end
	R.makeOffers(s)
	return s
end

--- Меняет место игрока на сервере: рейсы, начатые со старой базы, стартуют с новой
function R.reseat(s, seat)
	local old, new = "b" .. s.seat, "b" .. seat
	s.seat = seat
	for _, t in s.fleet do
		if t.loc == old then t.loc = new end
		if t.trip and t.trip.from == old then t.trip.from = new end
	end
end

local function fits(id, cls)
	local out, q = {}, siteById[id]
	if q then
		for _, c in q.out do
			if cargoById[c].cls == cls then table.insert(out, c) end
		end
	end
	return out
end

local function nextTrip(s, t, d, start)
	local st = R.stats(t)
	local here, opts = fits(t.loc, st.cls), {}
	for _, q in Data.SITES do
		if q.id ~= t.loc and (#here > 0 or #fits(q.id, st.cls) > 0) then table.insert(opts, q.id) end
	end
	local to = opts[math.random(#opts)]
	local cargo = if #here > 0 then here[math.random(#here)] else nil
	local km = R.km(t.loc, to)
	local v = math.min(st.speed, 25) * (0.5 + d.skill * 0.05) * (1 + (s.base.training - 1) * 0.07)
	local gross = if cargo then R.jobPay(cargo, st.cap * (0.6 + math.random() * 0.35), km) * (1 + (s.base.warehouse - 1) * 0.06) * (0.6 + d.skill * 0.05) else 0
	return {
		from = t.loc, to = to, cargo = cargo, start = start, dur = km * 1000 / v + 6,
		pay = round(gross), cost = round(km * st.use * R.fuelPrice(s) * 0.5 + gross * 0.16),
	}
end

--- Нога рейса бота: порожняя к погрузке или с грузом к заказчику. Скорость — как у водителя средней руки.
local function legTrip(s, t, from, to, cargo, start)
	local st, km = R.stats(t), R.km(from, to)
	local v = math.min(st.speed, 27) * 0.8
	return { from = from, to = to, cargo = cargo, start = start, dur = km * 1000 / v + 10, pay = 0, cost = 0, lag = 0 }
end

--- Учёт одной завершённой ноги рейса: топливо, износ, пробег
local function applyLeg(s, t, tr)
	local st, km = R.stats(t), R.km(tr.from, tr.to)
	t.fuel = math.max(0, t.fuel - km * st.use)
	t.cond = math.max(5, t.cond - km * 0.8 * (1 - (s.base.workshop - 1) * 0.12))
	s.stats.km += km
	t.km = (t.km or 0) + km
	if t.cond < 35 then
		s.money -= R.repairPrice(s, t)
		t.cond = 100
	end
end

--- Миграция старых сейвов: заказ без uid, рейсы без lag
function R.migrate(s)
	s.rep = math.clamp(s.rep or 50, 0, 100)
	if s.job then
		if not s.job.offer then
			s.job = nil
		else
			if not s.job.uid or not find(s.fleet, "uid", s.job.uid) then
				s.job.uid = if find(s.fleet, "uid", s.active) then s.active else s.fleet[1].uid
			end
			s.job.legsLeft = math.max(1, s.job.legsLeft or 1)
			s.job.chainTot = math.max(s.job.legsLeft, s.job.chainTot or s.job.legsLeft)
		end
	end
	for _, t in s.fleet do
		if t.trip and t.trip.lag == nil then t.trip.lag = 0 end
	end
end

--- Доигрывает заказ игрока (машиной ведёт бот) до момента now
local function settleJob(s, now)
	local j = s.job
	if not j then return end
	R.migrate(s)
	j = s.job
	if not j then return end
	local tk = find(s.fleet, "uid", j.uid)
	if not tk then s.job = nil; return end
	local guard = 0
	while s.job and guard < 4 do
		guard += 1
		if not tk.trip then
			local to = if j.stage == "pickup" then j.offer.from else j.offer.to
			local from = if j.stage == "pickup" then tk.loc else j.offer.from
			tk.trip = legTrip(s, tk, from, to, if j.stage == "pickup" then "" else j.offer.cargo, math.max(s.last, now - 900))
			if tk.trip.start + tk.trip.dur + (tk.trip.lag or 0) < now and j.stage == "deliver" then tk.trip.start = now - tk.trip.dur - 2 end
		end
		local tr = tk.trip
		local endAt = tr.start + tr.dur + (tr.lag or 0)
		if endAt > now then return end
		applyLeg(s, tk, tr)
		if j.stage == "pickup" then
			j.stage, j.loaded = "deliver", endAt
			tk.loc = tr.to
			tk.trip = legTrip(s, tk, tr.to, j.offer.to, j.offer.cargo, endAt)
		else
			local sec = endAt - (j.loaded or endAt)
			local k = 1 + (s.base.warehouse - 1) * 0.06
			if sec <= j.offer.limit * 0.5 then k += 0.2 end
			if sec <= j.offer.limit then k += 0.25 end
			if j.offer.fragile then k -= math.min(0.5, j.hits * 0.05) end
			local sum = round(j.offer.pay * k)
			s.rep = math.clamp((s.rep or 50) + 1, 0, 100)
			tk.loc = tr.to
			if s.dayBonusDay ~= R.dayOf(endAt) then
				s.dayBonusDay = R.dayOf(endAt)
				sum += round(sum * 0.15)
			end
			s.money += sum
			s.xp += 12 + round(sum / 320)
			s.stats.own += 1
			s.stats.earned += sum
			if (j.legsLeft or 1) > 1 then
				local cls = cargoById[j.offer.cargo].cls
				local outs = {}
				for _, q in Data.SITES do
					if q.id ~= tr.to then
						for _, cid in q.out do
							if cargoById[cid].cls == cls then table.insert(outs, q); break end
						end
					end
				end
				local dest = outs[math.random(#outs)]
				if dest then
					local cargo2
					for _, cid in dest.out do
						if cargoById[cid].cls == cls then cargo2 = cid; break end
					end
					local km2 = R.km(tr.to, dest.id)
					j.offer = { id = nextId(s, "o"), cargo = cargo2, from = tr.to, to = dest.id, mass = j.offer.mass, fragile = math.random() < 0.25, pay = round(R.jobPay(cargo2, j.offer.mass, km2) * (0.92 + math.random() * 0.2) * R.demandMult(cargo2, endAt) * (0.9 + s.rep / 500) * (if km2 > 650 then 1.15 else 1), 50), limit = round(35 + km2 * 1000 / 11) }
					j.legsLeft -= 1
					j.stage, j.loaded, j.hits = "pickup", nil, 0
					tk.trip = legTrip(s, tk, tr.to, dest.id, "", endAt)
					return
				end
			end
			if (j.chainTot or 1) > 1 then
				local bonus = round(j.offer.pay * 0.3)
				s.money += bonus
				s.stats.earned += bonus
				s.rep = math.min(100, s.rep + 2)
			end
			tk.trip = nil
			s.job = nil
			R.makeOffers(s)
			return
		end
	end
end

--- ДТП с машиной игрока: повреждения всегда, штраф — если виновата наша машина
function R.incident(s, uid, sev, fault, now)
	local tk = find(s.fleet, "uid", uid)
	if not tk then return end
	local sv = math.max(1, math.min(4, round(sev or 1)))
	tk.cond = math.max(5, tk.cond - (2 + sv * 3.5) * (1 - (s.base.workshop - 1) * 0.12))
	if s.job and s.job.uid == uid then s.job.hits += 1 end
	if fault then
		local drv = tk.driver and find(s.staff, "id", tk.driver)
		local disc = if drv then 1 - 0.06 * (drv.skill - 1) else 1
		s.money -= round(math.min(math.max(0, s.money), Data.MODELS[tk.model].price * (0.006 + sv * 0.009)) * disc)
		s.rep = math.max(0, (s.rep or 50) - 3)
	end
end

--- Доигрывает рейсы водителей до момента now
function R.settle(s, now)
	local from = math.max(s.last, now - R.OFFLINE_CAP)
	for _, t in s.fleet do
		if s.job and s.job.uid == t.uid then continue end
		local d = t.driver and find(s.staff, "id", t.driver)
		if not d then
			t.driver, t.trip = nil, nil
			continue
		end
		if not t.trip then t.trip = nextTrip(s, t, d, from) end
		if t.trip.start + t.trip.dur < from then t.trip.start = from - t.trip.dur end
		local guard = 0
		while t.trip.start + t.trip.dur <= now and guard < 1200 do
			guard += 1
			local tr = t.trip
			s.money += tr.pay - tr.cost
			s.stats.earned += tr.pay - tr.cost
			s.stats.km += R.km(tr.from, tr.to)
			if tr.cargo then
				d.runs += 1
				s.stats.staff += 1
				s.xp += round(tr.pay / 900)
				if d.skill < 5 and d.runs % 40 == 0 then d.skill += 1 end
			end
			t.loc = tr.to
			t.cond -= 1.1 * (1 - (s.base.workshop - 1) * 0.12)
			if t.cond < 35 then
				s.money -= R.repairPrice(s, t)
				t.cond = 100
			end
			t.trip = nextTrip(s, t, d, tr.start + tr.dur)
		end
	end
	settleJob(s, now)
	s.money = round(s.money)
	s.last = now
end

--- Средний доход водителей в минуту с учётом порожних рейсов
function R.rate(s)
	local v, km = 0, 1.2
	for _, t in s.fleet do
		local d = t.driver and find(s.staff, "id", t.driver)
		if not d then continue end
		local st, sum, n, with = R.stats(t), 0, 0, 0
		for _, c in Data.CARGO do
			if c.cls == st.cls then
				sum += c.mult
				n += 1
			end
		end
		for _, q in Data.SITES do
			if #fits(q.id, st.cls) > 0 then with += 1 end
		end
		local gross = (1600 + (st.cap * 0.775) ^ 0.75 * km * 3300) * sum / n * (1 + (s.base.warehouse - 1) * 0.06) * (0.6 + d.skill * 0.05)
		local speed = math.min(st.speed, 25) * (0.5 + d.skill * 0.05) * (1 + (s.base.training - 1) * 0.07)
		v += (gross * 0.84 / (2 - with / #Data.SITES) - km * st.use * R.fuelPrice(s) * 0.5) / ((km * 1000 / speed + 6) / 60)
	end
	return math.max(0, round(v, 100))
end

local function near(id, x, z, r)
	local p = Data.STOPS[id]
	return (p.x - x) ^ 2 + (p.z - z) ^ 2 < r * r
end
function R.atBase(s, x, z) return near("b" .. s.seat, x, z, 45) end
function R.atFuel(s, x, z)
	return R.atBase(s, x, z) or near("f0", x, z, 24) or near("f1", x, z, 24) or near("f2", x, z, 24)
end

local A = {}

function A.buy(s, a)
	local m = Data.MODELS[a.model]
	if not m then return "Нет такой модели" end
	if R.level(s.xp) < m.level then return "Откроется на уровне " .. m.level end
	if #s.fleet >= R.GARAGE[s.base.garage] then return "В гараже нет места. Расширьте гараж" end
	if s.money < m.price then return "Не хватает " .. R.rub(m.price - s.money) end
	s.money -= m.price
	table.insert(s.fleet, { uid = nextId(s, "t"), model = a.model, fuel = m.tank, cond = 100, up = { engine = 0, tank = 0, cargo = 0 }, loc = "b" .. s.seat })
	return nil, m.name .. " стоит на вашей базе"
end
function A.sell(s, a)
	local t, i = find(s.fleet, "uid", a.uid)
	if not t then return "Машина не найдена" end
	if #s.fleet < 2 then return "Последнюю машину продать нельзя" end
	if t.driver then return "Сначала снимите водителя" end
	if t.trip or (s.job and s.job.uid == t.uid) then return "Машина занята рейсом" end
	local p = R.sellPrice(t)
	s.money += p
	table.remove(s.fleet, i)
	if s.active == t.uid then s.active = s.fleet[1].uid end
	return nil, "Продано за " .. R.rub(p)
end
function A.select(s, a)
	local t = find(s.fleet, "uid", a.uid)
	if not t then return "Машина не найдена" end
	s.active = t.uid
	return nil, "Слежка за машиной: " .. Data.MODELS[t.model].name
end
function A.accept(s, a, now)
	local o, i = find(s.offers, "id", a.id)
	if not o then return "Заказ уже недоступен" end
	if s.job then return "Сначала завершите текущий заказ" end
	local free, fit = {}, {}
	for _, t in s.fleet do
		if not t.driver and not t.trip then
			table.insert(free, t)
			local st = R.stats(t)
			if st.cls == cargoById[o.cargo].cls and st.cap >= o.mass then table.insert(fit, t) end
		end
	end
	if #fit == 0 then
		if #free == 0 then return "Нет свободной машины: все заняты" end
		local st = R.stats(free[1])
		if st.cls ~= cargoById[o.cargo].cls then return "Нужен другой тип кузова" end
		return "Груз слишком тяжёлый для этой машины"
	end
	local t = find(fit, "uid", s.active) or fit[1]
	if not find(fit, "uid", s.active) then
		local best = -1
		for _, q in fit do
			local cap = R.stats(q).cap
			if cap > best then best, t = cap, q end
		end
	end
	s.job = { offer = o, stage = "pickup", accepted = now, hits = 0, uid = t.uid, legsLeft = o.chain or 1, chainTot = o.chain or 1 }
	t.trip = legTrip(s, t, t.loc, o.from, "", now)
	table.remove(s.offers, i)
	return nil, "Заказ принят: машина выехала на погрузку"
end
function A.cancel(s)
	if not s.job then return "Нет активного заказа" end
	local fine = if s.job.stage == "deliver" then math.min(math.max(0, s.money), round(s.job.offer.pay * 0.15)) else 0
	s.money -= fine
	s.rep = math.max(0, (s.rep or 50) - 6)
	local jt = find(s.fleet, "uid", s.job.uid)
	if jt then jt.trip, jt.loc = nil, "b" .. s.seat end
	s.job = nil
	R.makeOffers(s)
	return nil, if fine > 0 then "Заказ отменён, штраф " .. R.rub(fine) else "Заказ отменён"
end
function A.refuel(s, a)
	local t = find(s.fleet, "uid", a.uid)
	if not t then return "Машина не найдена" end
	local want = R.stats(t).tank - t.fuel
	if want < 0.5 then return "Бак полный" end
	local price = R.fuelPrice(s) * (if R.atFuel(s, a.x, a.z) or not (s.job and t.uid == s.job.uid) then 1 else 2.2)
	local l = math.min(want, math.max(0, s.money) / price)
	if l < 1 then
		t.fuel = math.max(t.fuel, math.min(R.stats(t).tank, 8))
		return nil, "Коллеги поделились канистрой: 8 л"
	end
	s.money -= round(l * price)
	t.fuel += l
	return nil, "Залито " .. round(l) .. " л за " .. R.rub(l * price)
end
function A.repair(s, a)
	local t = find(s.fleet, "uid", a.uid)
	if not t then return "Машина не найдена" end
	if t.cond > 99 then return "Машина исправна" end
	local c = R.repairPrice(s, t) * (if R.atBase(s, a.x, a.z) or not (s.job and t.uid == s.job.uid) then 1 else 2)
	if s.money < c then return "Не хватает " .. R.rub(c - s.money) end
	s.money -= c
	t.cond = 100
	return nil, "Ремонт выполнен, " .. R.rub(c)
end
function A.upgrade(s, a)
	local t = find(s.fleet, "uid", a.uid)
	if not t or not R.UP[a.key] then return "Машина не найдена" end
	if t.up[a.key] >= 5 then return "Улучшено до предела" end
	local c = R.upCost(t, a.key)
	if s.money < c then return "Не хватает " .. R.rub(c - s.money) end
	s.money -= c
	t.up[a.key] += 1
	return nil, R.UP[a.key] .. ": ступень " .. t.up[a.key]
end
function A.base(s, a)
	if not R.BASE[a.key] then return "Нет такой постройки" end
	local l = s.base[a.key]
	if l >= R.MAX_LEVEL then return "Построено полностью" end
	local c = R.baseCost(a.key, l)
	if s.money < c then return "Не хватает " .. R.rub(c - s.money) end
	s.money -= c
	s.base[a.key] = l + 1
	return nil, R.BASE[a.key].name .. ": уровень " .. (l + 1)
end
function A.hire(s, a)
	local d, i = find(s.pool, "id", a.id)
	if not d then return "Кандидат уже ушёл" end
	if #s.staff >= R.OFFICE[s.base.office] then return "Нет рабочих мест. Расширьте офис" end
	local c = R.hireCost(d)
	if s.money < c then return "Не хватает " .. R.rub(c - s.money) end
	s.money -= c
	table.remove(s.pool, i)
	table.insert(s.staff, d)
	table.insert(s.pool, newDriver(s))
	return nil, d.name .. " в штате. Назначьте машину"
end
local function release(s, id, except)
	for _, t in s.fleet do
		if t.driver == id and t ~= except then t.driver, t.trip, t.loc = nil, nil, "b" .. s.seat end
	end
end
function A.fire(s, a)
	local d, i = find(s.staff, "id", a.id)
	if not d then return "Водитель не найден" end
	release(s, d.id)
	table.remove(s.staff, i)
	return nil, "Договор расторгнут"
end
function A.assign(s, a, now)
	local d = find(s.staff, "id", a.id)
	if not d then return "Водитель не найден" end
	local t = a.uid and find(s.fleet, "uid", a.uid)
	if a.uid and not t then return "Машина не найдена" end
	if t and (t.trip or (s.job and t.uid == s.job.uid)) then return "Сначала завершите текущий заказ" end
	if t and t.driver and t.driver ~= d.id then return "Машина уже занята" end
	release(s, d.id, t)
	if t and t.driver ~= d.id then
		t.driver, t.loc = d.id, "b" .. s.seat
		t.trip = nextTrip(s, t, d, now)
	end
	return nil, d.name .. (if t then " выехал в рейс" else " отдыхает")
end
function A.refresh(s)
	if s.money < 300 then return "Не хватает денег" end
	s.money -= 300
	R.makeOffers(s)
	return nil, "Новые заказы получены"
end

--- Возвращает (ошибка, сообщение)
function R.apply(s, a, now)
	local f = type(a) == "table" and type(a.type) == "string" and A[a.type]
	if not f then return "Неизвестное действие" end
	return f(s, a, now)
end

return R
