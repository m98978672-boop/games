--[[
	Аукцион обликов, общий для всех серверов. Лот лежит в DataStore и меняется только через
	UpdateAsync, поэтому две ставки с разных серверов не затрут друг друга.
	Список открытых лотов — в MemoryStore, он быстрый и сам забывает старое.

	Чужие профили сервер не трогает: ставка снимается со своего счёта сразу, а при каждом
	обращении игрок сверяет свои ставки с лотами. Перебили — жетоны вернулись, выиграл — облик твой.
	Реликвии выставляет сама игра, несколько штук в день.
]]
local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Skins = require(Shared.Skins)
local Classes = require(Shared.Classes)
local Profile = require(script.Parent.Profile)
local Market = require(script.Parent.Market)

local Auction = {}
local A = Config.Shop.Auction

local store: any, index: any = nil, nil
pcall(function()
	store = DataStoreService:GetDataStore("TochkaLots_v1")
end)
pcall(function()
	index = game:GetService("MemoryStoreService"):GetSortedMap("TochkaLots_v1")
end)

local function minimum(lot): number
	return if lot.top then lot.top + math.max(10, math.ceil(lot.top * A.Step)) else lot.start
end
Auction.minimum = minimum

-- Достался ли розыгрышу лот «Камикадзе»: ровно одному из каждых Every
function Auction.rare(slot: number): boolean
	local K = Config.Kamikaze
	return K.On and slot % K.Every == Random.new(slot // K.Every * 977 + 5):NextInteger(0, K.Every - 1)
end

-- Какой из ста лимитированных обликов разыгрывают сейчас. Срок вышел — nil
function Auction.season(slot: number): string?
	local S, at = Config.Shop.Season, slot * A.HouseTime
	if at + A.HouseTime <= S.From or at >= S.Till then
		return nil
	end
	local pool = Skins.ByRarity.Season
	return pool[(slot * 37) % #pool + 1]
end

-- Лоты игры: одинаковые на всех серверах, потому что считаются от времени
local function house(): { any }
	local out = {}
	local slot = os.time() // A.HouseTime
	-- сколько лотов и по каким ценам, решает рынок. Плана нет — нет связи, и торговать всё равно нельзя
	local plan = Market.plan(slot, function(last, n)
		local sold = 0
		for i = 1, n do
			local ok, lot = pcall(function()
				return store:GetAsync(`H{last}_{i}`)
			end)
			if not ok then
				return nil
			end
			sold += if lot and lot.top then 1 else 0
		end
		return sold
	end)
	if not plan then
		return out
	end
	local function dear(base: number): number
		return math.floor(base * plan.level / 100) * 100
	end
	for i = 1, plan.n do
		local rng = Random.new(slot * 31 + i * 7919)
		local pool = Skins.ByRarity.Relic
		local skin = pool[rng:NextInteger(1, #pool)]
		table.insert(out, { id = `H{slot}_{i}`, skin = skin, seller = 0, start = dear(Skins.Rarity.Relic.Price + rng:NextInteger(0, 8) * 2500), ends = (slot + 1) * A.HouseTime })
	end
	-- лимитированная серия: по лоту в каждом розыгрыше, все сто по кругу, пока идут эти полгода
	local limited = Auction.season(slot)
	if limited then
		table.insert(out, { id = `H{slot}_S`, skin = limited, seller = 0, start = dear(Skins.Rarity.Season.Price), ends = (slot + 1) * A.HouseTime })
	end
	-- редчайший лот: класс «Камикадзе», ровно раз в неделю. Все серверы считают его от времени и видят одно и то же
	if Auction.rare(slot) then
		table.insert(out, { id = `H{slot}_K`, skin = Classes.Lot, seller = 0, start = dear(Config.Kamikaze.Start), ends = (slot + 1) * A.HouseTime })
	end
	return out
end

local function read(id: string): (boolean, any)
	local ok, lot = pcall(function()
		return store:GetAsync(id)
	end)
	return ok, lot
end

local cache, cacheAt = {} :: { any }, 0
function Auction.list(): { any }
	if os.clock() - cacheAt < 6 then
		return cache
	end
	cacheAt = os.clock()
	local out = {}
	if store then
		local own = house()
		if #own == 0 then
			cacheAt -= 4 -- план не прочитан: спросим снова через пару секунд
		end
		for _, lot in own do
			local ok, saved = read(lot.id)
			table.insert(out, if ok and saved then saved else lot)
		end
		if index then
			local ok, page = pcall(function()
				return index:GetRangeAsync(Enum.SortDirection.Ascending, 40)
			end)
			if ok then
				for _, row in page do
					if type(row.value) == "table" and (row.value.ends or 0) > os.time() then
						table.insert(out, row.value)
					end
				end
			end
		end
	end
	local rows = {}
	for _, lot in out do
		if Skins.parse(lot.skin) or lot.skin == Classes.Lot then
			table.insert(rows, { id = lot.id, skin = lot.skin, seller = lot.seller, name = lot.name, top = lot.top, who = lot.who, next = minimum(lot), left = lot.ends - os.time() })
		end
	end
	cache = rows
	return rows
end

function Auction.bid(player: Player, id: string, amount: number): (boolean, string)
	local data = Profile.get(player)
	if not store or not data or not Profile.safe(player) then
		return false, "Аукцион сейчас недоступен"
	end
	if data.dev then
		return false, "У разработчика уже всё есть: ставки только для игроков"
	end
	amount = math.floor(amount)
	local held = data.bids[id] or 0
	if amount <= held or data.coins < amount - held then
		return false, "Не хватает жетонов"
	end
	local fresh = nil
	for _, lot in house() do
		if lot.id == id then
			fresh = lot
		end
	end
	if fresh and fresh.skin == Classes.Lot and data.classes.Kamikaze then
		return false, "Этот класс у вас уже есть"
	end
	-- жетоны снимаются до обращения к хранилищу: обрыв связи не подарит их дважды
	data.coins -= amount - held
	data.bids[id] = amount
	Profile.save(player)
	local why = "Ставку перебили раньше"
	local ok, lot = pcall(function()
		return store:UpdateAsync(id, function(old)
			local now = old or (fresh and table.clone(fresh))
			if not now or os.time() >= now.ends or now.seller == player.UserId then
				why = "Лот закрыт"
				return nil
			elseif amount < minimum(now) then
				return nil
			end
			now.top, now.who = amount, player.UserId
			-- ставка в последнюю минуту продлевает торг
			now.ends = math.max(now.ends, os.time() + A.Extend)
			return now
		end)
	end)
	cacheAt = 0
	if ok and lot and lot.who == player.UserId and lot.top == amount then
		if index and id:sub(1, 1) == "P" then
			pcall(function()
				index:SetAsync(id, lot, math.max(60, lot.ends - os.time() + 60), lot.ends)
			end)
		end
		Profile.changed(player)
		return true, "Ставка принята"
	end
	if ok then
		-- старая ставка этого же игрока, если она была, остаётся в силе
		data.coins += amount - held
		data.bids[id] = if held > 0 then held else nil
		Profile.changed(player)
		return false, why
	end
	return false, "Связь прервалась: ставка проверится сама"
end

function Auction.sell(player: Player, skin: string, price: number): (boolean, string)
	local data = Profile.get(player)
	if not store or not data or not Profile.safe(player) then
		return false, "Аукцион сейчас недоступен"
	elseif not Skins.parse(skin) or (data.skins[skin] or 0) < 1 then
		return false, "Этого облика у вас нет"
	end
	local count = 0
	for _ in data.sales do
		count += 1
	end
	if count >= A.MaxSales then
		return false, "Слишком много ваших лотов"
	end
	price = math.clamp(math.floor(price), 50, 10 ^ 9)
	if price < Market.floor(skin) then
		return false, "Слишком дёшево: рынок не даст сбить цену"
	end
	local id = "P" .. HttpService:GenerateGUID(false)
	-- разработчик выставляет лот от имени игры: вещь у него остаётся, а жетоны за неё никто не получает
	local lot = { id = id, skin = skin, seller = if data.dev then 0 else player.UserId, name = player.DisplayName, start = price, ends = os.time() + A.SaleTime }
	if not data.dev then
		Profile.give(player, skin, -1)
		data.sales[id] = skin
	end
	Profile.save(player)
	local ok = pcall(function()
		store:SetAsync(id, lot)
	end)
	if ok and index then
		pcall(function()
			index:SetAsync(id, lot, A.SaleTime + 60, lot.ends)
		end)
	end
	cacheAt = 0
	Profile.changed(player)
	return true, if ok then "Лот выставлен" else "Связь прервалась: облик вернётся сам"
end

-- Сверить свои ставки и продажи с лотами
function Auction.settle(player: Player)
	local data = Profile.get(player)
	if not store or not data or not Profile.safe(player) then
		return
	end
	local touched = false
	for id, amount in table.clone(data.bids) do
		local ok, lot = read(id)
		if ok and data.bids[id] == amount then
			if not lot or lot.who ~= player.UserId or lot.top ~= amount then
				data.bids[id] = nil
				data.coins += amount
				touched = true
			elseif os.time() > lot.ends + 5 then
				data.bids[id] = nil
				Market.deal(lot.skin, amount, lot.seller == 0)
				Profile.give(player, lot.skin, 1)
				touched = true
			end
		end
	end
	for id, skin in table.clone(data.sales) do
		local ok, lot = read(id)
		if ok and data.sales[id] then
			if not lot then
				data.sales[id] = nil
				Profile.give(player, skin, 1)
				touched = true
			elseif os.time() > lot.ends + 5 then
				data.sales[id] = nil
				if lot.top then
					data.coins += math.floor(lot.top * (1 - A.Fee))
				else
					Profile.give(player, skin, 1)
				end
				touched = true
			end
		end
	end
	if touched then
		Profile.changed(player)
		Profile.save(player)
	end
end

return Auction
