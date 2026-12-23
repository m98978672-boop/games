--[[
	Участники матча. Игрок и бот — одна и та же сущность, поэтому оружие, урон
	и правила раунда не знают разницы между ними.
	Для клиентов на каждого заводится карточка в ReplicatedStorage.Hall<номер>.Roster.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Room = require(script.Parent.Room)

local Entities = {}
Entities.list = {} :: { any }
Entities.byPlayer = {} :: { [Player]: any }

local roster = Instance.new("Folder")
roster.Name = "Roster"
roster.Parent = Room.folder
local hall = {} -- общим модулям сервера: чей это боец и кто рядом с ним
Entities.hall = hall

local counter = 0

local function create(name: string, player: Player?, team: string?)
	counter += 1
	local id = (if player then "P" else "B") .. counter
	local card = Instance.new("Folder")
	card.Name = id
	card:SetAttribute("Name", name)
	card:SetAttribute("Team", team or "")
	card:SetAttribute("Bot", player == nil)
	card:SetAttribute("UserId", if player then player.UserId else 0)
	card:SetAttribute("Kills", 0)
	card:SetAttribute("Deaths", 0)
	card:SetAttribute("Assists", 0)
	card:SetAttribute("Money", 0)
	card:SetAttribute("Alive", false)
	card:SetAttribute("Ready", false)
	card.Parent = roster

	local ent = {
		hall = hall,
		id = id,
		seed = counter,
		card = card,
		player = player,
		bot = player == nil,
		name = name,
		team = team,
		wish = "Auto",
		ready = false,
		alive = false,
		char = nil :: Model?,
		hum = nil :: Humanoid?,
		root = nil :: BasePart?,
		hp = 0,
		armor = 0,
		vest = nil :: string?,
		money = Config.Match.StartMoney,
		kills = 0,
		deaths = 0,
		assists = 0,
		heads = 0,
		inv = {} :: { [number]: any },
		slot = 2,
		state = { pitch = 0, crouch = false, sprint = false, slow = false, aim = false, prone = false, lean = 0 },
		crouchK = 0,
		leanK = 0,
		downK = 0,
		downUntil = 0,
		nextFall = 0,
		wounds = {} :: { [string]: number },
		stress = 0,
		calmAt = 0,
		bleed = 0,
		lastHurt = 0,
		hurtBy = {} :: { [any]: number },
		track = {} :: { any },
		reload = nil :: any,
		readyAt = 0,
		using = false,
		bandages = 0,
		nerve = if player then 1 else 0.7 + math.random() * 0.8, -- у ботов нервы разные
	}
	table.insert(Entities.list, ent)
	return ent
end

function Entities.addPlayer(player: Player)
	local ent = create(player.DisplayName, player, nil)
	Entities.byPlayer[player] = ent
	return ent
end

function Entities.addBot(team: string)
	local names = Config.Bots.Names[team]
	local used = {}
	for _, ent in Entities.list do
		used[ent.name] = true
	end
	local name = names[math.random(1, #names)]
	for _ = 1, 20 do
		if not used[name] then
			break
		end
		name = names[math.random(1, #names)]
	end
	return create(name, nil, team)
end

function Entities.remove(ent)
	local i = table.find(Entities.list, ent)
	if i then
		table.remove(Entities.list, i)
	end
	if ent.player then
		Entities.byPlayer[ent.player] = nil
	end
	if ent.char then
		ent.char:Destroy()
		ent.char = nil
	end
	ent.alive = false
	ent.card:Destroy()
end

-- Те, кто стоит на ногах и воюет. Тяжелораненые сюда не входят
function Entities.living(team: string?): { any }
	local out = {}
	for _, ent in Entities.list do
		if ent.alive and not ent.out and (team == nil or ent.team == team) then
			table.insert(out, ent)
		end
	end
	return out
end

function Entities.count(team: string, kind: string?): number
	local n = 0
	for _, ent in Entities.list do
		if ent.team == team and (kind == nil or (kind == "bot") == ent.bot) then
			n += 1
		end
	end
	return n
end

function Entities.pay(ent, amount: number)
	ent.money = math.clamp(ent.money + amount, 0, Config.Match.MaxMoney)
	ent.card:SetAttribute("Money", ent.money)
end

function Entities.sync(ent)
	local card = ent.card
	card:SetAttribute("Team", ent.team or "")
	card:SetAttribute("Kills", ent.kills)
	card:SetAttribute("Deaths", ent.deaths)
	card:SetAttribute("Assists", ent.assists)
	card:SetAttribute("Money", ent.money)
	card:SetAttribute("Alive", ent.alive)
	card:SetAttribute("Ready", ent.ready)
end

hall.living = Entities.living
function hall.humans(): number
	local n = 0
	for _, ent in Entities.list do
		n += if ent.player and ent.team then 1 else 0
	end
	return n
end

return Entities
