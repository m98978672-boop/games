--[[
	Магазин, кейсы и гардероб. Клиент только просит: цена, наличие и бросок кейса — на сервере.
	Жетоны зарабатываются в матчах и за деньги не продаются.
]]
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Skins = require(Shared.Skins)
local Classes = require(Shared.Classes)
local Profile = require(script.Parent.Profile)
local Auction = require(script.Parent.Auction)
local Market = require(script.Parent.Market)
local Money = require(Shared.Money)

local Shop = {}
local rng = Random.new()

local function say(player: Player, text: string, ok: boolean)
	Net.to(player, "Shop", "Say", text, ok)
end

local ACTIONS = {}

-- seen — цена, которую игрок видел на кнопке. Рынок подскочил, пока он нажимал: дороже не продаём
local function jumped(player: Player, seen: number, price: number): boolean
	if seen > 0 and price > seen then
		say(player, "Цена только что выросла: посмотрите новую", false)
		return true
	end
	return false
end

function ACTIONS.Skin(player, data, skin, seen)
	if not Skins.parse(skin) then
		return
	end
	local price = Skins.cost(skin)
	if Skins.rare(skin) then
		say(player, "Реликвии бывают только на аукционе", false)
	elseif (data.skins[skin] or 0) > 0 then
		say(player, "Этот облик у вас уже есть", false)
	elseif jumped(player, seen, price) then
		return
	elseif data.coins < price then
		say(player, "Не хватает жетонов", false)
	else
		data.coins -= price
		Market.burn(price)
		Profile.give(player, skin, 1)
		local gun = Skins.parse(skin)
		data.wear[gun] = skin
		say(player, "Куплено", true)
		return true
	end
end

function ACTIONS.Wear(player, data, skin)
	local gun = Skins.parse(skin)
	if gun and (data.skins[skin] or 0) > 0 then
		data.wear[gun] = if data.wear[gun] == skin then nil else skin
		return true
	end
end

function ACTIONS.Outfit(player, data, id, seen)
	local o = Skins.outfit(id)
	if not o then
		return
	end
	local price = Skins.outfitCost(o)
	if data.outfits[id] then
		data.outfit[o.Team] = if data.outfit[o.Team] == id then nil else id
		return true
	elseif jumped(player, seen, price) then
		return
	elseif data.coins < price then
		say(player, "Не хватает жетонов", false)
	else
		data.coins -= price
		Market.burn(price)
		data.outfits[id] = true
		data.outfit[o.Team] = id
		say(player, "Куплено", true)
		return true
	end
end

-- Купить класс или выбрать купленный. amount = 2 — второй уровень очков глушителя
function ACTIONS.Class(player, data, id, amount)
	local class = Classes.get(id)
	if not class then
		return
	end
	local own = class.Price == 0 or data.classes[id] == true
	if amount == 2 and class.Price2 then
		if not own or data.jammer >= 2 then
			return
		elseif data.coins < Money.price(class.Price2) then
			say(player, "Не хватает жетонов", false)
			return
		end
		data.coins -= Money.price(class.Price2)
		Market.burn(Money.price(class.Price2))
		data.jammer = 2
		say(player, "Куплено", true)
		return true
	end
	if not own then
		if class.Rare then
			say(player, "Этот класс бывает только на аукционе", false)
			return
		elseif data.coins < Money.price(class.Price) then
			say(player, "Не хватает жетонов", false)
			return
		end
		data.coins -= Money.price(class.Price)
		Market.burn(Money.price(class.Price))
		data.classes[id] = true
	end
	data.class = id
	say(player, "Класс сменится со следующего раунда", true)
	return true
end

function ACTIONS.Case(player, data, id)
	local case = Skins.case(id)
	if not case then
		return
	elseif data.coins < Money.price(case.Price) then
		say(player, "Не хватает жетонов", false)
		return
	end
	data.coins -= Money.price(case.Price)
	Market.burn(Money.price(case.Price))
	local row = (data.luck[id] or 0) + 1
	local skin = Skins.roll(case, rng, row >= Config.Shop.Pity)
	local rarity = Skins.rarity(skin)
	data.luck[id] = if rarity == "Epic" or rarity == "Legend" then 0 else row
	Profile.give(player, skin, 1)
	Net.to(player, "Shop", "Case", skin, id)
	return true
end

-- Лишний экземпляр можно сдать: обычный за малую долю, редкий выкупает фонд рынка
function ACTIONS.Scrap(player, data, skin)
	if data.dev then
		say(player, "Вещи разработчика не продаются", false)
	elseif Skins.parse(skin) and (data.skins[skin] or 0) > 0 then
		local sum = Skins.scrap(skin)
		if Skins.rare(skin) then
			-- вещь снимаем до ответа хранилища: иначе за время ожидания её успеют и выставить на торги
			Profile.give(player, skin, -1)
			if not Market.buyout(sum) then
				Profile.give(player, skin, 1)
				say(player, "Фонд рынка пуст: выставьте на торги", false)
				return true
			end
		else
			Profile.give(player, skin, -1)
			Market.burn(-sum) -- напечатанные жетоны
		end
		data.coins += sum
		say(player, "Сдано за жетоны", true)
		return true
	end
end

function ACTIONS.Lots(player)
	Auction.settle(player)
	Net.to(player, "Shop", "Lots", Auction.list(), Market.view())
end

function ACTIONS.Bid(player, _data, lot, amount)
	local ok, why = Auction.bid(player, lot, amount)
	say(player, why, ok)
	Net.to(player, "Shop", "Lots", Auction.list(), Market.view())
end

function ACTIONS.Sell(player, _data, skin, price)
	local ok, why = Auction.sell(player, skin, price)
	say(player, why, ok)
	Net.to(player, "Shop", "Lots", Auction.list(), Market.view())
end

local busy: { [Player]: boolean } = {}
function Shop.act(player: Player, what: string, id: string?, amount: number?)
	local action = ACTIONS[what]
	local data = Profile.get(player)
	if not action or not data or busy[player] then
		return
	end
	busy[player] = true -- аукцион ждёт ответа хранилища: вторая просьба в это время опасна
	local ok, changed = pcall(action, player, data, id or "", amount or 0)
	busy[player] = nil
	if not ok then
		warn("[Магазин] " .. tostring(changed))
	elseif changed then
		Profile.changed(player)
	end
end

-- Жетоны за бой. Наедине с ботами — вдвое меньше
function Shop.pay(ent, amount: number)
	local data = ent.player and Profile.get(ent.player)
	if data then
		local k = if ent.hall.humans() > 1 then 1 else Config.Shop.SoloShare
		local sum = math.max(1, Market.earn(amount * k))
		data.coins += sum
		ent.earned = (ent.earned or 0) + sum
		Profile.touch(ent.player)
	end
end

-- Первый вход за сутки. Пропустил день — счёт дней подряд начинается заново
function Shop.daily(player: Player)
	local data = Profile.get(player)
	local today = os.time() // 86400
	if not data or data.gift.day >= today then
		return
	end
	local S = Config.Shop
	data.gift.row = if data.gift.day == today - 1 then math.min(S.DailyMax, data.gift.row + 1) else 1
	data.gift.day = today
	local sum = Market.earn(S.Daily + (data.gift.row - 1) * S.DailyStep)
	data.coins += sum
	Net.to(player, "Announce", ("Награда за вход: %d жетонов"):format(sum), ("Дней подряд: %d"):format(data.gift.row), "G")
	Profile.changed(player)
end

-- Первая победа дня
function Shop.first(ent)
	local data = ent.player and Profile.get(ent.player)
	local today = os.time() // 86400
	if data and data.gift.win < today then
		data.gift.win = today
		local sum = Market.earn(Config.Shop.First)
		data.coins += sum
		Net.to(ent.player, "Announce", "Первая победа дня", ("Награда: %d жетонов"):format(sum), "G")
	end
end

-- Счётчик на облике: сколько врагов выбито с ним
function Shop.tally(ent, gun: string)
	local data = ent.player and Profile.get(ent.player)
	local skin = data and data.wear[gun]
	if skin then
		local n = (data.tally[skin] or 0) + 1
		data.tally[skin] = n
		Profile.changed(ent.player)
	end
end

function Shop.start()
	Market.start()
	Players.PlayerRemoving:Connect(function(player)
		busy[player] = nil
	end)
	task.spawn(function()
		while true do
			task.wait(45)
			for _, player in Players:GetPlayers() do
				if not busy[player] then
					busy[player] = true
					pcall(Auction.settle, player)
					busy[player] = nil
				end
			end
		end
	end)
end

return Shop
