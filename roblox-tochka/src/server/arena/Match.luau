--[[
	Ход одного матча: загрузка карты → раунды → победа → зал свободен. Кого и куда пустить, решает Lobby.
	Текущее состояние лежит в атрибутах ReplicatedStorage.Hall<номер>.Match, клиент просто читает их.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Maps = require(Shared.Maps)
local Vitals = require(Shared.Vitals)
local Phrases = require(Shared.Phrases)
local Server = script.Parent
local Entities = require(Server.Entities)
local AntiCheat = require(Server.Parent.AntiCheat)
local Fighter = require(Server.Fighter)
local Hitbox = require(Server.Hitbox)
local Damage = require(Server.Damage)
local Bullets = require(Server.Bullets)
local Weapons = require(Shared.Weapons)
local Classes = require(Shared.Classes)
local Arsenal = require(Server.Arsenal)
local World = require(Server.World)
local Objective = require(Server.Objective)
local Bots = require(Server.Bots)
local Profile = require(Server.Parent.Profile)
local Nades = require(Server.Nades)
local Drops = require(Server.Drops)
local Care = require(Server.Care)
local Shop = require(Server.Parent.Shop)
local Drones = require(Server.Drones)
local Chat = require(Server.Parent.Chat)
local Tanks = require(Server.Tanks)
local Rescue = require(Server.Rescue)
local Tasks = require(Server.Parent.Tasks)
local Gate = require(Server.Parent.Gate)
local Learn = require(Server.Learn)
local Caller = require(Server.Caller)
local Mines = require(Server.Mines)
local Breach = require(Server.Breach)
local Torch = require(Server.Torch)
local Train = require(Server.Train)

local Match = {}
local M = Config.Match

local state = Instance.new("Folder")
state.Name = "Match"
state.Parent = Room.folder
state:SetAttribute("Phase", "Lobby")
Entities.hall.state = state
Objective.bind(state)

local running = false
local score = { T = 0, G = 0 }
local lossRow = { T = 0, G = 0 }
local buyUntil = 0
local again: { [Player]: boolean }? = nil -- одиночка попросил начать тот же матч сначала
local rules = { size = Config.Bots.TeamSize, seats = Config.Bots.Humans, wins = M.WinsToFinish, swap = M.SwapAfter, time = M.RoundTime, drones = false }

local hall: any = nil
local function setPhase(name: string, len: number)
	state:SetAttribute("EndsAt", if len > 0 then workspace:GetServerTimeNow() + len else 0)
	if name == "Live" then
		state:SetAttribute("LiveAt", workspace:GetServerTimeNow()) -- отсюда начинает темнеть, см. Light.fade
	end
	state:SetAttribute("Phase", name)
end

local function showScore()
	state:SetAttribute("ScoreT", score.T)
	state:SetAttribute("ScoreG", score.G)
end

hall = { room = Room, entities = Entities, state = state, match = Match, on = {} }

-- Составы ------------------------------------------------------------------

local function capacity(): number
	local humans = #Room.players
	return math.max(rules.seats, math.ceil(humans / 2))
end

local function assign(ent)
	local t, g = Entities.count("T", "human"), Entities.count("G", "human")
	local cap = capacity()
	local pick = ent.wish
	if pick == "T" and t >= cap then
		pick = "G"
	elseif pick == "G" and g >= cap then
		pick = "T"
	elseif pick ~= "T" and pick ~= "G" then
		pick = if t < g then "T" elseif g < t then "G" elseif math.random() < 0.5 then "T" else "G"
	end
	ent.team = pick
	ent.money = M.StartMoney
	Arsenal.reset(ent)
	Entities.sync(ent)
end

-- Опоздавший в открытый матч занимает место живого бота: стоит там же и держит то же оружие
local function replace(ent): boolean
	local best, bestDist = nil, 40
	for _, bot in Entities.living(ent.team) do
		if bot.bot and bot.root and not bot.drag and not bot.using and Objective.bomb.carrier ~= bot then
			local near = 400
			for _, foe in Entities.living(Config.Teams[ent.team].Enemy) do
				near = math.min(near, (foe.root.Position - bot.root.Position).Magnitude)
			end
			if near > bestDist then
				best, bestDist = bot, near
			end
		end
	end
	if not best then
		return false
	end
	local at, inv, vest, armor, bandages = best.root.CFrame, best.inv, best.vest, best.plate, best.bandages
	Bots.forget(best)
	Entities.remove(best)
	ent.class, ent.level = Profile.class(ent)
	ent.card:SetAttribute("Class", ent.class)
	ent.outfit = Profile.outfit(ent)
	ent.vest = vest
	Arsenal.refill(ent)
	ent.inv, ent.plate, ent.bandages, ent.kit = inv, armor, bandages, best.kit
	Fighter.spawn(ent, at)
	Fighter.freeze(ent, false)
	Arsenal.best(ent)
	return true
end

local function syncBots()
	for _, team in { "T", "G" } do
		local want = if Config.Bots.Enabled then rules.size else 0
		while Entities.count(team) > want do
			local victim = nil
			for _, ent in Entities.list do
				if ent.bot and ent.team == team then
					victim = ent
				end
			end
			if not victim then
				break
			end
			Bots.forget(victim)
			Entities.remove(victim)
		end
		while Entities.count(team) < want do
			local bot = Entities.addBot(team)
			Arsenal.reset(bot)
			Entities.sync(bot)
		end
	end
end

local humansPlaying = Entities.hall.humans

--[[
	Обвал: Breach сам не знает, кто где стоит. Плита бьёт всех под собой; тех, кто был наверху, роняет сам пол.
	Не падает то, без чего раунд не сыграть: база и точки целей.
]]
Breach.crush = function(pos: Vector3, r: number, low: number, high: number)
	for _, ent in table.clone(Entities.list) do
		local root = ent.alive and ent.root
		if root and root.Position.Y - 3 > low - 2 and root.Position.Y < high then
			local gap = Vector3.new(root.Position.X - pos.X, 0, root.Position.Z - pos.Z).Magnitude
			if gap < r + 1.5 then
				local k = 1 - math.clamp(gap / (r + 1.5), 0, 1)
				Damage.scare(ent, 0.9)
				Damage.apply(ent, { amount = 55 + 170 * k, cause = "Blast", zone = "Chest", part = "UpperTorso", dir = Vector3.new(0, -1, 0), pos = root.Position + Vector3.yAxis, from = root.Position + Vector3.new(0, 5, 0) })
			end
		end
	end
end
Breach.above = function(pos: Vector3, r: number): number
	local n = 0
	for _, ent in Entities.living() do
		local d = ent.root and ent.root.Position - pos
		if d and d.Y > 0 and d.Y < 6 and Vector3.new(d.X, 0, d.Z).Magnitude < r then
			n += 1
		end
	end
	return n
end
Breach.keep = function(pos: Vector3): boolean
	for _, points in World.spawns do
		for _, at in points do
			local p = if typeof(at) == "CFrame" then at.Position else at
			if math.abs(p.Y - pos.Y) < 6 and Vector3.new(p.X - pos.X, 0, p.Z - pos.Z).Magnitude < 12 then
				return true
			end
		end
	end
	for _, zone in World.zones do
		local p = zone.cf:PointToObjectSpace(pos)
		if math.abs(p.X) < zone.size.X / 2 + 6 and math.abs(p.Z) < zone.size.Z / 2 + 6 and p.Y < 1 and p.Y > -8 then
			return true
		end
	end
	return false
end

-- Раунд ----------------------------------------------------------------------

-- У ботов тоже есть роли: в каждой команде без живого медика один бот лечит, на большой карте один глушит дроны
local function assignClasses()
	for _, team in { "T", "G" } do
		local need = { "Medic", "Demo", if rules.drones then "Jammer" else nil }
		for _, ent in Entities.list do
			if ent.team == team and ent.player then
				ent.class, ent.level = Profile.class(ent)
				local i = table.find(need, ent.class)
				if i then
					table.remove(need, i)
				end
			end
		end
		for _, ent in Entities.list do
			if ent.team == team and ent.bot then
				ent.class, ent.level = table.remove(need, 1) or "Assault", 1
			end
		end
	end
	for _, ent in Entities.list do
		ent.healed = 0
		ent.card:SetAttribute("Class", if ent.team then ent.class else nil)
	end
end

local function spawnAll(fallen: boolean?, only: string?)
	assignClasses()
	for _, team in if only then { only } else { "T", "G" } do
		local points = table.clone(World.spawns[team])
		local i = 0
		for _, ent in Entities.list do
			if ent.team == team and not (fallen and ent.alive) then
				i += 1
				if not ent.kept then
					Arsenal.reset(ent)
				end
				Arsenal.refill(ent)
				ent.outfit = Profile.outfit(ent)
				local at = points[(i - 1) % #points + 1]
				Fighter.spawn(ent, at)
				Arsenal.best(ent)
				Mines.show(ent)
				if ent.bot then
					Bots.reset(ent)
				end
			end
		end
	end
end

local function freezeAll(on: boolean)
	for _, ent in Entities.living() do
		Fighter.freeze(ent, on)
	end
end

local function countAlive()
	state:SetAttribute("AliveT", #Entities.living("T"))
	state:SetAttribute("AliveG", #Entities.living("G"))
	state:SetAttribute("Alone", humansPlaying() == 1)
end

-- Команды меняются сторонами. Счёт переходит вместе с людьми, закупка начинается заново
local function swapSides()
	for _, ent in Entities.list do
		if ent.team then
			ent.team = Config.Teams[ent.team].Enemy
			ent.kept = false
			ent.money = M.StartMoney
			Arsenal.reset(ent)
			Entities.sync(ent)
		end
	end
	score.T, score.G = score.G, score.T
	lossRow.T, lossRow.G = 0, 0
	showScore()
end

--[[
	Карта встаёт заново из хранилища: стены целы, столы на местах, растяжек и чужого тротила нет.
	Делается между половинами матча, пока у всех экран загрузки: тел на карте в это время нет.
]]
local function repair()
	local id = World.id
	if not id then
		return
	end
	setPhase("Loading", M.LoadTime)
	for _, clear in { Bullets.clear, Nades.clear, Caller.clear, Drops.clear, Care.clear, Tanks.calm } do
		clear()
	end
	Mines.clear(true) -- матч тот же: счёт раундов до нового тротила не сбрасываем
	for _, ent in Entities.list do
		Bots.forget(ent)
		Fighter.despawn(ent)
	end
	World.load(id)
	Room.all("Mended")
	task.wait(M.LoadTime)
	Room.all("Announce", "Смена сторон", "Карту восстановили, счёт сохранён, закупка с начала", "T")
end

local function botsBuy()
	for _, ent in Entities.living() do
		if ent.bot and not ent.shopped then
			ent.shopped = true
			task.delay(math.random() * 3 + 0.5, function()
				if ent.alive then
					Arsenal.botBuy(ent)
				end
			end)
		end
	end
end

-- «Война»: подкрепление. Павшие встают на базе, раненых и живых это не касается
local function reinforce(why: string?, only: string?)
	syncBots()
	for _, ent in Entities.list do
		if ent.team and not ent.alive and (only == nil or ent.team == only) then
			Fighter.despawn(ent)
			ent.kept, ent.shopped = false, false
			ent.money = math.max(ent.money, rules.pay)
			ent.buyTill = os.clock() + 25
			ent.card:SetAttribute("BuyTill", workspace:GetServerTimeNow() + 25)
			Entities.sync(ent)
		end
	end
	spawnAll(true, only)
	freezeAll(false)
	botsBuy()
	if why then
		Room.all("Announce", "Подкрепление на базе", why, "T")
	end
	Room.all("Wave")
end

-- Миссия: через сколько секунд возвращаются павшие. Обороняться легче, поэтому правительство ждёт дольше
local STORY_WAVE = { T = 15, G = 50 }

local function playRound(mode: string, round: number)
	Bullets.clear()
	Nades.clear()
	Drops.clear()
	Care.clear()
	Tanks.calm()
	Rescue.clear()
	Caller.clear()
	Mines.round(round)
	syncBots()
	Objective.start(mode)
	Damage.Active = false
	Arsenal.canFire = false
	state:SetAttribute("Round", round)
	state:SetAttribute("Winner", "")
	for _, ent in Entities.list do
		ent.shopped, ent.buyTill = false, nil
	end
	spawnAll()
	countAlive()
	Bots.length = rules.time
	-- на карте с автобусом закупка длится, пока правительство едет и выходит; едут все и видят это одинаково
	-- и только в первом раунде матча: дальше бойцы уже на месте, автобус стоит у ворот
	local ride = if round == 1 then (Maps.get(World.id) or {} :: any).Ride else nil
	local freeze = ride or M.FreezeTime
	if ride then
		local seat = 0
		for _, human in { true, false } do -- живым игрокам — места у двери
			for _, ent in Entities.living("G") do
				if (ent.player ~= nil) == human then
					seat += 1
					ent.char:SetAttribute("Seat", seat)
				end
			end
		end
	end
	state:SetAttribute("RideAt", if ride then workspace:GetServerTimeNow() else 0)
	buyUntil = os.clock() + freeze + 14
	Drones.round(round, rules.drones and not rules.waves)
	state:SetAttribute("BuyTill", workspace:GetServerTimeNow() + freeze + 14)
	state:SetAttribute("WaveAt", 0)
	state:SetAttribute("Waves", if rules.waves then #rules.waves else 0)
	setPhase("Freeze", freeze)
	if mode == "Bomb" then
		local squad = Entities.living("T")
		if #squad > 0 then
			Objective.giveBomb(squad[math.random(1, #squad)])
		end
	elseif mode == "Case" then
		Objective.layCase()
	end
	botsBuy()
	local thaw = os.clock() + freeze
	while os.clock() < thaw and not again do
		task.wait(0.1)
	end

	freezeAll(false)
	Damage.Active = true
	Arsenal.canFire = true
	Objective.live = true
	Bots.startedAt = os.clock()
	setPhase("Live", rules.time)
	local began = os.clock()
	local endAt = began + rules.time
	local winner, reason = nil, nil
	local wave, droneAt = 1, began + 15
	local storyWave = { T = began + STORY_WAVE.T, G = began + STORY_WAVE.G }
	while not winner do
		task.wait(0.1)
		countAlive()
		if humansPlaying() == 0 or again then
			return nil
		end
		if rules.waves then
			local now = os.clock()
			local due = rules.waves[wave]
			state:SetAttribute("WaveAt", if due then workspace:GetServerTimeNow() + (began + due - now) else 0)
			state:SetAttribute("Waves", #rules.waves - wave + 1)
			if due then
				-- команда легла целиком, а резерв ещё есть: его вводят раньше срока, а не ждут впустую
				local wiped = (#Entities.living("T") == 0 or #Entities.living("G") == 0) and now - began > 5
				if now >= began + due then
					wave += 1
					reinforce("Следующее — по часам вверху экрана")
				elseif wiped then
					wave += 1
					task.wait(8)
					reinforce("Отряд лёг целиком: резерв введён раньше срока")
				end
			end
			Objective.reserve = rules.waves[wave] ~= nil
			if rules.every and now >= droneAt then
				droneAt = now + rules.every
				Drones.deal(3)
			end
		end
		if Caller.pending() or Mines.pending() then
			continue -- звонок уже сделан: сперва взрыв, потом итог раунда
		end
		winner, reason = Objective.outcome(os.clock() >= endAt)
		if Objective.relief and not winner then -- шаг миссии сделан: павшие в строю, времени больше
			Objective.relief = false
			endAt = math.max(endAt, os.clock() + 40) + 50
			storyWave.T, storyWave.G = os.clock() + STORY_WAVE.T, os.clock() + STORY_WAVE.G
			state:SetAttribute("EndsAt", workspace:GetServerTimeNow() + endAt - os.clock())
			reinforce()
		elseif Objective.story and not winner then
			local now = os.clock()
			for team, at in storyWave do
				if Objective.reserve and now >= at then
					at = now + STORY_WAVE[team]
					storyWave[team] = at
					reinforce(nil, team)
				end
				state:SetAttribute("Wave" .. team, if Objective.reserve then workspace:GetServerTimeNow() + at - now else 0)
			end
		end
	end

	local givenUp = Objective.yielded ~= nil -- раунд отдали без боя: тянуть итог незачем
	Objective.live = false
	Damage.Active = false
	Drones.clear()
	for _, ent in Entities.living() do
		Objective.stopUse(ent)
	end
	score[winner] += 1
	local loser = Config.Teams[winner].Enemy
	lossRow[winner] = 0
	lossRow[loser] = math.min(lossRow[loser] + 1, 4)
	for _, ent in Entities.list do
		if ent.team == winner then
			Entities.pay(ent, M.WinMoney)
			Shop.pay(ent, Config.Shop.Round)
			Tasks.did(ent, "Round")
		elseif ent.team == loser then
			Shop.pay(ent, Config.Shop.Lost)
			Entities.pay(ent, M.LossMoney + (lossRow[loser] - 1) * 400)
		end
		ent.kept = ent.alive
		if ent.alive and not ent.out then
			Tasks.did(ent, "Live")
		end
	end
	showScore()
	state:SetAttribute("Winner", winner)
	state:SetAttribute("Reason", reason)
	local rest = if givenUp then math.min(M.RoundEndTime, 2) else M.RoundEndTime
	setPhase("RoundEnd", rest)
	local stop = os.clock() + rest
	while os.clock() < stop and not again do
		task.wait(0.1)
	end
	Arsenal.canFire = false
	return winner
end

local function finish(champion: string)
	local best = nil
	for _, ent in Entities.list do
		if ent.team and (best == nil or ent.kills - ent.deaths * 0.4 > best.kills - best.deaths * 0.4) then
			best = ent
		end
		if ent.player and ent.team then
			Shop.pay(ent, Config.Shop.Match + if ent.team == champion then Config.Shop.Win else 0)
			Tasks.did(ent, "Match")
			if ent.team == champion then
				Tasks.did(ent, "Win")
				Shop.first(ent)
			end
			Profile.addMatch(ent, ent.team == champion)
		end
	end
	state:SetAttribute("Winner", champion)
	state:SetAttribute("Best", best and best.name or "")
	state:SetAttribute("BestKills", best and best.kills or 0)
	Learn.save()
	setPhase("MatchEnd", M.MatchEndTime)
	local stop = os.clock() + M.MatchEndTime
	while os.clock() < stop and not again and humansPlaying() > 0 do
		task.wait(0.2)
	end
end

-- Уборка идёт до конца, что бы ни сломалось по дороге: иначе зал навсегда остался бы занят
local function safe(what: string, fn, ...)
	local ok, err = pcall(fn, ...)
	if not ok then
		warn(`[Матч] {what}: {err}`)
	end
end

local function cleanUp()
	Objective.live = false
	Damage.Active = false
	Arsenal.canFire = false
	safe("цели", Objective.start, "Elim")
	for name, fn in { ["пули"] = Bullets.clear, ["гранаты"] = Nades.clear, ["взрывы"] = Damage.calm, ["звонки"] = Caller.clear, ["закладки"] = Mines.clear, ["вещи"] = Drops.clear, ["раненые"] = Care.clear, ["дроны"] = Drones.reset } do
		safe(name, fn)
	end
	for _, ent in table.clone(Entities.list) do
		if ent.bot then
			safe("бот", Bots.forget, ent)
			safe("бот", Entities.remove, ent)
		else
			safe("выход", Match.exit, ent.player)
		end
	end
	safe("карта", World.unload)
	state:SetAttribute("Map", "")
	state:SetAttribute("Alone", false)
end

-- Обучение: один боец, ни раундов, ни закупки по часам, ни проигрыша
local function playTraining()
	local ent = nil
	for _, one in Entities.list do
		ent = ent or one.player and one
	end
	if not ent then
		return
	end
	ent.team, ent.money, ent.class, ent.level = "G", 5000, "Assault", 1
	Arsenal.reset(ent)
	Entities.sync(ent)
	task.wait(M.LoadTime)
	Objective.start("Elim")
	Arsenal.refill(ent)
	ent.outfit = Profile.outfit(ent)
	if not ent.player.Parent or Entities.byPlayer[ent.player] ~= ent then
		return
	end
	Fighter.spawn(ent, World.spawns.G[1])
	Fighter.freeze(ent, false)
	Arsenal.best(ent)
	buyUntil = math.huge
	state:SetAttribute("BuyTill", workspace:GetServerTimeNow() + 7200)
	state:SetAttribute("RideAt", 0)
	state:SetAttribute("Round", 1)
	Damage.Active, Arsenal.canFire, Objective.live = true, true, true
	Bots.length, Bots.startedAt = 1800, os.clock()
	setPhase("Live", 0)
	local stop = os.clock() + 2400
	local function here(): boolean
		countAlive()
		return Entities.byPlayer[ent.player] == ent and ent.player.Parent ~= nil and not again and os.clock() < stop
	end
	if Train.run(ent, here) then
		local data = Profile.get(ent.player)
		if data and not data.trained then -- награда одна за всё время
			data.trained = true
			Shop.pay(ent, Config.Shop.First)
		end
		local till = os.clock() + 7
		while os.clock() < till and here() do
			task.wait(0.2)
		end
	end
	buyUntil = 0
end

local function playMatch(map: string, mode: string)
	state:SetAttribute("Map", map)
	state:SetAttribute("Mode", mode)
	local def = Maps.Modes[mode]
	rules = { size = def.Size or Config.Bots.TeamSize, seats = def.Size or Config.Bots.Humans, wins = def.Wins or M.WinsToFinish, swap = def.Swap or M.SwapAfter, time = def.Time or M.RoundTime, drones = def.Drones == true, waves = def.Waves, every = def.DroneEvery, pay = 4200 }
	state:SetAttribute("Size", rules.size)
	state:SetAttribute("Wins", rules.wins)
	setPhase("Loading", M.LoadTime)
	World.load(map)
	Learn.load(map)
	local grave = World.zones.Grave
	state:SetAttribute("Grave", if grave then grave.cf.Position else nil)
	score.T, score.G, lossRow.T, lossRow.G = 0, 0, 0, 0
	showScore()
	for _, ent in Entities.list do
		ent.kept = false
		ent.kills, ent.deaths, ent.assists, ent.heads = 0, 0, 0, 0
		assign(ent)
	end
	if mode == "Train" then
		playTraining()
		return
	end
	local pair = rules.size == 1 and #Room.players > 1
	task.wait(M.LoadTime)
	local round = 0
	while score.T < rules.wins and score.G < rules.wins do
		round += 1
		if round == rules.swap + 1 then
			swapSides()
			repair()
		end
		if humansPlaying() == 0 or not playRound(def.Rule or mode, round) then
			return
		end
		if pair and humansPlaying() == 1 then -- соперник ушёл: победа за тем, кто остался
			for _, ent in Entities.list do
				if ent.player and ent.team then
					finish(ent.team)
				end
			end
			return
		end
	end
	finish(if score.T >= rules.wins then "T" else "G")
end

-- Игрок вошёл в зал. В идущий матч — сразу, вместо живого бота, если место нашлось
function Match.enter(player: Player, wish: string?)
	if Entities.byPlayer[player] then
		return
	end
	Room.join(player)
	local ent = Entities.addPlayer(player)
	ent.wish = wish or "Auto"
	Gate.where[player] = hall
	player:SetAttribute("Hall", Room.index)
	local phase = state:GetAttribute("Phase")
	if running and phase ~= "Loading" and phase ~= "MatchEnd" then
		ent.kept = false
		assign(ent)
		if phase == "Live" and Objective.live then
			-- клиенту нужно время принять карту
			task.delay(2.5, function()
				if ent.team and not ent.alive and Objective.live and Entities.byPlayer[player] == ent then
					replace(ent)
				end
			end)
		end
	end
end

function Match.exit(player: Player)
	local ent = Entities.byPlayer[player]
	if ent then
		Care.release(ent)
		Objective.dropFrom(ent)
		Fighter.despawn(ent)
		Entities.remove(ent)
	end
	Room.leave(player)
	if Gate.where[player] == hall then
		Gate.where[player] = nil
		if player.Parent then
			player:SetAttribute("Hall", 0)
		end
	end
end

-- Свободные места: столько живых игроков ещё можно пустить
function Match.free(): number
	return if running and state:GetAttribute("Phase") ~= "MatchEnd" and state:GetAttribute("Mode") ~= "Train" then rules.seats * 2 - #Room.players else 0
end

function Match.busy(): boolean
	return running
end

-- Команды от игроков ---------------------------------------------------------

local function entity(player: Player)
	return Entities.byPlayer[player]
end

local function bindRemotes()
	local function bind(name: string, spec: any, fn: (Player, ...any) -> ())
		Gate.bind(hall, name, spec, fn)
	end

	bind("State", { rate = 26, burst = 40, args = { "number", "number" } }, function(player, pitch, flags)
		local ent = entity(player)
		if not ent or not ent.alive then
			return
		end
		local char, s = ent.char, ent.state
		pitch = math.clamp(pitch, -1.5, 1.5)
		s.pitch = pitch
		local crouch, sprint = bit32.band(flags, 1) ~= 0, bit32.band(flags, 2) ~= 0
		local aim, slow = bit32.band(flags, 4) ~= 0, bit32.band(flags, 8) ~= 0
		sprint = sprint and Vitals.canSprint(char)
		if aim ~= s.aim then
			ent.aimAt = os.clock()
		end
		local prone = bit32.band(flags, 16) ~= 0 and not ent.out and not ent.drag
		local lean = if bit32.band(flags, 32) ~= 0 then -1 elseif bit32.band(flags, 64) ~= 0 then 1 else 0
		local _, def = Arsenal.current(ent)
		s.crouch, s.sprint, s.aim, s.slow = crouch, sprint and not prone, aim, slow
		s.prone, s.lean = prone, if ent.out or ent.crawl then 0 else lean
		char:SetAttribute("Prone", prone)
		char:SetAttribute("Lean", s.lean)
		local still = ent.root.AssemblyLinearVelocity.Magnitude < 4
		char:SetAttribute("Bipod", bit32.band(flags, 128) ~= 0 and still and def ~= nil and Weapons.hasBipod(def.Id))
		char:SetAttribute("Pitch", math.round(pitch * 50) / 50)
		char:SetAttribute("Crouch", crouch)
		char:SetAttribute("Sprint", sprint)
		char:SetAttribute("Aim", aim)
		char:SetAttribute("Slow", slow)
		local yaw = ent.root.CFrame.Rotation
		AntiCheat.looked(player, (yaw * CFrame.Angles(pitch, 0, 0)).LookVector)
	end)

	bind("Fire", { rate = 22, burst = 26, args = { "vector", "unit", "number", "number", "boolean" } }, function(player, origin, dir, sentAt, seed, aiming)
		local ent = entity(player)
		if not ent or not ent.alive or not Arsenal.canFire then
			return
		end
		if not AntiCheat.shot(ent, origin, dir, sentAt) or not Arsenal.fire(ent, origin, dir, sentAt, math.floor(seed), aiming) then
			Arsenal.sync(ent)
		end
	end)

	bind("Torch", { rate = 4, burst = 8, args = { "boolean" } }, function(player, on)
		local ent = entity(player)
		if ent and ent.alive then
			Torch.set(ent, on)
		end
	end)

	bind("Reload", { rate = 3, burst = 6, args = {} }, function(player)
		local ent = entity(player)
		if ent then
			Arsenal.reload(ent)
		end
	end)

	bind("Equip", { rate = 6, burst = 12, args = { "number" } }, function(player, slot)
		local ent = entity(player)
		if ent and ent.alive and not ent.out and slot ~= ent.slot and not ent.using and (not ent.drag or slot == 2) then
			Arsenal.equip(ent, slot)
		end
	end)

	bind("Optic", { rate = 2, burst = 4, args = {} }, function(player)
		local ent = entity(player)
		if ent then
			Arsenal.toggleOptic(ent)
		end
	end)

	bind("Use", { rate = 8, burst = 16, args = { "boolean" } }, function(player, on)
		local ent = entity(player)
		if ent and ent.alive then
			if on and (Care.use(ent) or Mines.use(ent)) then
				return
			end
			if not Objective.use(ent, on) and on and not Drops.take(ent) and ent.root and not ent.out then
				World.nextSong(ent.root.Position)
			end
		end
	end)

	bind("Throw", { rate = 3, burst = 5, args = { "unit", "boolean" } }, function(player, dir, soft)
		local ent = entity(player)
		if ent and ent.alive and not Nades.throw(ent, dir, soft) then
			Arsenal.sync(ent)
		end
	end)

	bind("Drop", { rate = 2, burst = 4, args = {} }, function(player)
		local ent = entity(player)
		if ent and ent.alive and not ent.out and not ent.drag and not Objective.toss(ent) then
			Drops.throw(ent)
		end
	end)

	bind("Refund", { rate = 4, burst = 8, args = {} }, function(player)
		local ent = entity(player)
		if ent and not Arsenal.refund(ent) then
			Net.to(player, "Announce", "Вернуть нечего", "Возвращается только то, чем ещё не пользовались", "Deny")
		end
	end)

	-- Начать матч заново может только тот, кто играет один с ботами
	bind("Again", { rate = 1, burst = 3, args = {} }, function(player)
		local ent = entity(player)
		local phase = state:GetAttribute("Phase")
		if ent and ent.team and humansPlaying() == 1 and phase ~= "Lobby" and phase ~= "Loading" and phase ~= nil then
			again = { [player] = true }
		end
	end)

	bind("Tell", { rate = 0.6, burst = 4, args = { "text" } }, function(player, text)
		local ent = entity(player)
		if ent and ent.team and Chat.allow(player, "@" .. text) then
			Bots.hear(ent, text)
			Tasks.did(ent, "Order")
		end
	end)

	bind("Heal", { rate = 2, burst = 4, args = { "boolean" } }, function(player, on)
		local ent = entity(player)
		if ent and on then
			Care.heal(ent)
		elseif ent and ent.use and (ent.use.kind == "Heal" or ent.use.kind == "Aid") then
			Objective.stopUse(ent)
		end
	end)

	bind("Call", { rate = 1, burst = 2, args = {} }, function(player)
		local ent = entity(player)
		if ent and ent.class == "Demo" then
			local w = Arsenal.current(ent)
			if w and w.id == "PHONE" then
				local ok, why = Mines.dial(ent)
				if not ok and why then
					Net.to(player, "Announce", why, "", "Deny")
				end
			end
		elseif ent then
			Caller.dial(ent)
		end
	end)

	bind("Mine", { rate = 3, burst = 5, args = { "string" } }, function(player, what)
		local ent = entity(player)
		if ent and ent.alive then
			local ok, why = Mines.start(ent, what)
			if not ok and why then
				Net.to(player, "Announce", why, "", "Deny")
			end
		end
	end)

	bind("Drag", { rate = 3, burst = 6, args = { "string" } }, function(player, id)
		local ent = entity(player)
		if ent and ent.drag then
			Care.drop(ent)
		elseif ent and id ~= "" then
			Care.grab(ent, id)
		end
	end)

	bind("Shield", { rate = 5, burst = 10, args = { "boolean" } }, function(player, on)
		local ent = entity(player)
		if ent then
			Care.shield(ent, on)
		end
	end)

	bind("Plea", { rate = 1, burst = 2, args = { "number" } }, function(player, index)
		local ent = entity(player)
		if ent then
			Care.plea(ent, index)
		end
	end)

	bind("Yield", { rate = 1, burst = 3, args = {} }, function(player)
		local ent = entity(player)
		if ent and ent.team then
			Care.yield(ent)
		end
	end)

	bind("Buy", { rate = 6, burst = 12, args = { "string" } }, function(player, id)
		local ent = entity(player)
		if ent then
			local ok, why = Arsenal.buy(ent, id)
			if not ok then
				Net.to(player, "Announce", why or "Нельзя", "", "Deny")
			end
		end
	end)

	bind("Say", { rate = 0.6, burst = 4, args = { "number" } }, function(player, index)
		local ent = entity(player)
		if ent and ent.team and Phrases.List[index] and Chat.allow(player, "#" .. index) then
			Bots.say(ent, index)
			Bots.order(ent, index)
			Tasks.did(ent, "Order")
		end
	end)

	bind("Drone", { rate = 4, burst = 8, args = { "string" } }, function(player, what)
		local ent = entity(player)
		if ent and what == "Launch" then
			Drones.launch(ent)
		elseif ent and what == "Boom" then
			Drones.boom(ent)
		end
	end)

	bind("DroneMove", { rate = 24, burst = 30, args = { "vector", "unit" } }, function(player, pos, look)
		local ent = entity(player)
		if ent then
			Drones.move(ent, pos, look)
		end
	end)

end

-- Запуск -----------------------------------------------------------------------

function Match.start()
	Arsenal.canBuy = function(ent): boolean
		local phase = state:GetAttribute("Phase")
		return ent.team ~= nil and (phase == "Freeze" or (phase == "Live" and os.clock() < math.max(buyUntil, ent.buyTill or 0)))
	end
	showScore()
	state:SetAttribute("Map", "")
	state:SetAttribute("Mode", "")
	World.unload()
	Bullets.setIgnore({ Room.Drops, Room.Characters })
	table.insert(Gate.halls, hall)
	Gate.ignores()
	bindRemotes()
	Arsenal.skinOf = Profile.skin
	Care.paid = function(ent)
		Shop.pay(ent, Classes.Medic.Coins)
	end
	Care.saved = function(ent)
		Shop.pay(ent, Config.Shop.Save)
		Tasks.did(ent, "Save")
	end
	Care.money = function(ent, amount, why)
		if ent.player then
			Net.to(ent.player, "Announce", why, ("Награда: $%d"):format(amount), ent.team)
		end
	end
	Care.selfDone = function(ent)
		Tasks.did(ent, "Heal")
	end
	Care.carried = function(ent)
		Tasks.did(ent, "Carry")
	end
	Objective.done = function(ent)
		Shop.pay(ent, Config.Shop.Objective)
		Tasks.did(ent, "Objective")
	end
	Drones.downed = function(ent)
		Tasks.did(ent, "Drone")
	end
	Bullets.touched = Train.touched
	Nades.boom = Train.boom
	Bullets.broke = function(ent)
		Tasks.did(ent, "Smash")
	end
	Damage.helped = function(ent)
		Shop.pay(ent, Config.Shop.Assist)
		Tasks.did(ent, "Assist")
	end
	Damage.drop = Drops.fromBody
	Arsenal.reclaim = Drops.reclaim
	Arsenal.dropped = function(ent, item)
		if ent.root then
			Drops.spawn(item, ent.root.CFrame * CFrame.new(1, 0, -1.5), Vector3.new(0, 3, 0))
		end
	end
	Damage.Died:Connect(function(ent, info)
		local killer = info and info.attacker
		if killer and killer ~= ent and killer.team ~= ent.team then
			if killer.class == "Assault" then
				Damage.scare(killer, -Classes.Assault.Calm)
				if killer.char then
					killer.char:SetAttribute("Rush", workspace:GetServerTimeNow()) -- клиент возвращает дыхание
				end
			end
			Shop.pay(killer, Config.Shop.Kill + if info.zone == "Head" then Config.Shop.Head else 0)
			Learn.saw(killer, ent)
			Tasks.killed(killer, ent, info)
			if info.def then
				Shop.tally(killer, info.def.Id)
			end
		end
		Objective.dropFrom(ent)
		ent.kept = false
		countAlive()
		-- клиенты успевают снять с тела копию для тряпичной куклы
		task.delay(0.35, function()
			if not ent.alive then
				Fighter.despawn(ent)
			end
		end)
	end)
	Damage.Hit:Connect(function(attacker, ent, info, amount)
		if attacker.player and attacker.team ~= ent.team then
			Tasks.did(attacker, "Damage", math.floor(amount or 0))
			if info.cause == "Bullet" and info.zone ~= "Head" and info.zone ~= "Chest" and info.zone ~= "Stomach" then
				Tasks.did(attacker, "Limb")
			end
		end
		if attacker.player and info.cause == "Bullet" then
			AntiCheat.hit(attacker.player, info.zone, false)
		end
	end)

	local ticks, span = 0, 0
	RunService.Heartbeat:Connect(function(dt)
		if not running then
			return -- пустой зал ничего не считает
		end
		ticks, span = ticks + 1, span + dt
		if span >= 1 then -- клиенты показывают частоту сервера рядом с пингом
			state:SetAttribute("ServerFps", math.round(ticks / span))
			ticks, span = 0, 0
		end
		Hitbox.record(workspace:GetServerTimeNow())
		Bullets.step(dt)
		Nades.step(dt)
		Drones.step(dt)
		Damage.step(dt)
		Tanks.step(dt)
		Breach.step(dt) -- опоры: у чего не осталось тяг, то падает
		Rescue.step(dt)
		Care.step()
		Caller.step()
		Mines.step()
		Torch.step()
		Objective.step(dt)
		Bots.step(dt, state:GetAttribute("Phase") == "Freeze")
	end)
	return hall
end

-- Матч от загрузки до конца. people: { { player, wish } }
function Match.play(map: string, mode: string, people: { any })
	running = true
	setPhase("Loading", M.LoadTime)
	for _, p in people do
		if p.player.Parent then
			safe("вход", Match.enter, p.player, p.wish)
		end
	end
	repeat -- одиночка может начать тот же матч заново
		again = nil
		local ok, err = pcall(playMatch, map, mode)
		if not ok then
			warn(`[Матч] {map}, {mode}: {err}`)
			-- причину видно прямо в игре: разработчику — текст ошибки, остальным — что делать
			for _, player in Room.players do
				local data = Profile.get(player)
				Net.to(player, "Announce", "Матч остановлен", if data and data.dev then tostring(err):sub(1, 140) else "Что-то сломалось. Начните поиск ещё раз", "Deny")
			end
			again = nil
		end
		local stay = {}
		if again then
			for player in again do
				if player.Parent and Entities.byPlayer[player] then
					table.insert(stay, { player = player, wish = Entities.byPlayer[player].wish })
				end
			end
		end
		cleanUp()
		if #stay > 0 then
			setPhase("Loading", M.LoadTime)
			for _, p in stay do
				safe("вход", Match.enter, p.player, p.wish)
			end
		end
	until #stay == 0
	setPhase("Lobby", 0)
	running = false
end

return Match
