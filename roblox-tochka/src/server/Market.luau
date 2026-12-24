--[[
	Рынок. Держит цены, чтобы вещи со временем не дешевели.

	1. Уровень цен (Money.level) раз в сутки растёт сам и никогда не снижается. Чем больше жетонов
	   заработали и не потратили, тем быстрее, но не выше Config.Shop.Market.Most в день.
	2. Фонд игры: сюда идут комиссия торгов и часть денег за лоты игры. Из него игра всегда готова выкупить
	   реликвию или лимит по твёрдой цене. Обычные облики держит сам магазин: дешевле там не бывает.
	3. Предложение: не разобрали лоты игры — в следующий раз их меньше, разобрали все — больше.
	4. Лот нельзя выставить дешевле доли Floor от рыночной цены: обвалить рынок нечем.

	Состояние одно на все серверы, в DataStore. Сервер копит изменения и раз в пять минут добавляет свои.
	Выкуп считается от базовой цены, а не от последней сделки: иначе двое друзей накрутят её и опустошат фонд.
]]
local DataStoreService = game:GetService("DataStoreService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Skins = require(Shared.Skins)
local Money = require(Shared.Money)

local Market = {}
local M = Config.Shop.Market

local store: any = nil
pcall(function()
	store = DataStoreService:GetDataStore("TochkaMarket_v1")
end)

local state: any = { level = 1, day = 0, minted = 0, burned = 0, fund = M.Fund, worth = {}, past = {}, plan = {} }
Market.state = function()
	return state
end

local minted, burned, fund = 0, 0, 0
local deals: { any } = {}
local rng = Random.new()

local function publish(new)
	state = new
	ReplicatedStorage:SetAttribute("Market", math.max(Money.level(), new.level))
end

-- Сутки прошли: насколько подросли цены. Отдельно от хранилища, чтобы проверять
function Market.roll(s, today: number)
	if s.day == 0 or s.day > today then
		s.day = today
	end
	s.day = math.max(s.day, today - 60) -- игру забросили надолго: не догоняем годы
	while s.day < today do
		local spare = if s.minted > 0 then math.clamp((s.minted - s.burned) / s.minted, 0, 1) else 0
		s.level = math.min(M.Cap, s.level * (1 + M.Least + (M.Most - M.Least) * spare))
		s.minted, s.burned = 0, 0
		s.day += 1
		table.insert(s.past, math.floor(s.level * 10000 + 0.5) / 10000)
		if #s.past > 30 then
			table.remove(s.past, 1)
		end
	end
end

-- Сделка тянет рыночную цену вещи вверх, но не больше чем на Jump за раз. Вниз — никогда
function Market.learn(s, skin: string, amount: number)
	local base = Skins.Rarity[Skins.rarity(skin)].Price * s.level
	local was = math.max(base, s.worth[skin] or 0)
	if amount > was then
		s.worth[skin] = math.floor(math.min(was + (amount - was) * 0.35, was * (1 + M.Jump), base * M.High))
	end
end

local flushing = false
function Market.flush()
	if not store then
		return
	end
	while flushing do
		task.wait(0.1)
	end
	flushing = true
	local a, b, c, list = minted, burned, fund, deals
	deals = {}
	local ok, new = pcall(function()
		return store:UpdateAsync("state", function(old)
			local s = if type(old) == "table" then old else { level = 1, day = 0, minted = 0, burned = 0, fund = M.Fund, worth = {}, past = {}, plan = {} }
			Market.roll(s, os.time() // 86400)
			s.minted += a
			s.burned += b
			s.fund = math.min(M.FundMax, s.fund + c)
			for _, deal in list do
				Market.learn(s, deal[1], deal[2])
			end
			return s
		end)
	end)
	if ok and new then
		minted -= a
		burned -= b
		fund -= c
		publish(new)
	else -- связь пропала: сделки и суммы уйдут в следующий раз
		for _, deal in list do
			table.insert(deals, deal)
		end
	end
	flushing = false
end

-- Награда по сегодняшним ценам. Доли жетона не теряются: 10,3 — это 10, а в трёх случаях из десяти 11
function Market.earn(base: number): number
	local n = math.floor(base * Money.level() + rng:NextNumber() * 0.999)
	minted += n
	return n
end

function Market.burn(n: number)
	burned += n
end

-- Вещь продана на торгах. house — лот игры: эти жетоны уходят из оборота, часть — в фонд
function Market.deal(skin: string, amount: number, house: boolean)
	if Skins.parse(skin) and Skins.rare(skin) then
		table.insert(deals, { skin, amount })
	end
	if house then
		fund += math.floor(amount * M.Share)
		burned += amount
	else
		local fee = math.floor(amount * Config.Shop.Auction.Fee)
		fund += fee
		burned += fee
	end
end

-- Рыночная цена вещи: не ниже сегодняшней цены редкости
function Market.worth(skin: string): number
	return math.max(Skins.price(skin), if Skins.rare(skin) then state.worth[skin] or 0 else 0)
end

-- Дешевле этого лот не выставить
function Market.floor(skin: string): number
	-- подешевевшую сегодня вещь можно и продать дешевле, подорожавшую — не обязательно дороже
	return math.floor(math.min(Market.worth(skin), if Skins.rare(skin) then math.huge else Skins.cost(skin)) * M.Floor / 10) * 10
end

-- Игра выкупает редкую вещь из фонда. false — в фонде пусто или нет связи
function Market.buyout(price: number): boolean
	if not store then
		return false
	end
	local paid = false
	local ok, new = pcall(function()
		return store:UpdateAsync("state", function(old)
			paid = type(old) == "table" and old.fund >= price
			if not paid then
				return nil
			end
			old.fund -= price
			return old
		end)
	end)
	if ok and paid and new then
		publish(new)
		return true
	end
	return false
end

--[[
	Сколько реликвий выставить в этом розыгрыше. План пишет первый сервер, остальные берут готовый: список
	лотов обязан быть одинаковым везде. sold(slot, n) отвечает, сколько из n прошлых лотов нашли покупателя.
]]
local planned: { [number]: any } = {}
local planning = false
function Market.plan(slot: number, sold: (number, number) -> number?): any
	local ready = planned[slot]
	if ready then
		return ready
	end
	while planning do
		task.wait(0.1)
	end
	if not store or planned[slot] then
		return planned[slot]
	end
	if state.day == 0 then
		Market.flush() -- сервер только поднялся: прошлый план ещё не прочитан
	end
	planning = true
	local before = state.plan[tostring(slot - 1)]
	local n = Config.Shop.Auction.HouseLots
	if before then
		local took = sold(slot - 1, before.n)
		n = if not took then before.n elseif took == 0 then math.max(M.LotsMin, before.n - 1) elseif took >= before.n then math.min(M.LotsMax, before.n + 1) else before.n
	end
	local ok, new = pcall(function()
		return store:UpdateAsync("state", function(old)
			local s = if type(old) == "table" then old else { level = 1, day = 0, minted = 0, burned = 0, fund = M.Fund, worth = {}, past = {}, plan = {} }
			Market.roll(s, os.time() // 86400)
			local key = tostring(slot)
			if not s.plan[key] then
				s.plan = { [tostring(slot - 1)] = s.plan[tostring(slot - 1)], [key] = { n = n, level = s.level } }
			end
			return s
		end)
	end)
	planning = false
	if ok and new and new.plan[tostring(slot)] then
		publish(new)
		planned = { [slot] = new.plan[tostring(slot)] }
		return planned[slot]
	end
	return nil
end

-- Что показать на странице торгов
function Market.view(): any
	local past = state.past
	local then_ = past[math.max(1, #past - 7)] or 1
	return { level = Money.level(), week = Money.level() / then_ - 1, fund = state.fund, worth = state.worth }
end

function Market.start()
	ReplicatedStorage:SetAttribute("Market", 1)
	local W = Config.Shop.Swing
	ReplicatedStorage:SetAttribute("MarketStep", os.time() // W.Step)
	task.spawn(function()
		while true do
			task.wait(5)
			ReplicatedStorage:SetAttribute("MarketStep", os.time() // W.Step)
		end
	end)
	task.spawn(function()
		while true do
			Market.flush()
			task.wait(M.Every)
		end
	end)
	game:BindToClose(Market.flush)
end

return Market
