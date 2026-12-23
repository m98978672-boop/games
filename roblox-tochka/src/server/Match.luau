--[[
	Ход игры: лобби → голосование → раунды → победа первой команды, взявшей 8 → снова лобби.
	Текущее состояние лежит в атрибутах ReplicatedStorage.Match, клиент просто читает их.
]]
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Maps = require(Shared.Maps)
local Vitals = require(Shared.Vitals)
local Phrases = require(Shared.Phrases)
local Server = script.Parent
local Entities = require(Server.Entities)
local AntiCheat = require(Server.AntiCheat)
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
local Profile = require(Server.Profile)
local Nades = require(Server.Nades)
local Drops = require(Server.Drops)
local Care = require(Server.Care)
local Shop = require(Server.Shop)
local Drones = require(Server.Drones)
local Chat = require(Server.Chat)
local Tanks = require(Server.Tanks)
local Rescue = require(Server.Rescue)
local Tasks = require(Server.Tasks)
local Board = require(Server.Board)
local Learn = require(Server.Learn)

local Match = {}
local M = Config.Match

local state = Instance.new("Folder")
state.Name = "Match"
state.Parent = ReplicatedStorage
Objective.bind(state)

local votes: { [Player]: { map: string?, mode: string? } } = {}
local score = { T = 0, G = 0 }
local lossRow = { T = 0, G = 0 }
local buyUntil = 0
local again: { [Player]: boolean }? = nil -- одиночка попросил начать тот же матч сначала
local rules = { size = Config.Bots.TeamSize, wins = M.WinsToFinish, swap = M.SwapAfter, time = M.RoundTime, drones = false }

local function setPhase(name: string, len: number)
	state:SetAttribute("EndsAt", if len > 0 then workspace:GetServerTimeNow() + len else 0)
	state:SetAttribute("Phase", name)
end

local function showScore()
	state:SetAttribute("ScoreT", score.T)
	state:SetAttribute("ScoreG", score.G)
end

-- Лобби --------------------------------------------------------------------

local function tally(field: string, options: { string }): string
	local count = {}
	for _, v in votes do
		if v[field] then
			count[v[field]] = (count[v[field]] or 0) + 1
		end
	end
	local best, most = {}, 0
	for _, id in options do
		local n = count[id] or 0
		state:SetAttribute("Vote_" .. id, n)
		if n > most then
			best, most = { id }, n
		elseif n == most and n > 0 then
			table.insert(best, id)
		end
	end
	if #best == 0 then
		return options[math.random(1, #options)]
	end
	return best[math.random(1, #best)]
end

local function lobby(): (string, string)
	for _, ent in Entities.list do
		ent.ready = false
		Entities.sync(ent)
	end
	setPhase("Lobby", 0)
	local startAt, fullAt = nil :: number?, nil :: number?
	state:SetAttribute("Solo", false)
	while true do
		task.wait(0.25)
		local total, ready = 0, 0
		for _, ent in Entities.list do
			if ent.player then
				total += 1
				if ent.ready then
					ready += 1
				end
			end
		end
		tally("map", Maps.All)
		tally("mode", Maps.ModeOrder)
		local now = workspace:GetServerTimeNow()
		if ready == 0 then
			startAt = nil
		elseif not startAt then
			startAt = now + M.SearchTime -- первый нажал «Играть» — начался поиск
			fullAt = startAt
			if total == 1 and Config.Bots.Enabled then -- на сервере больше никого: ждать некого
				startAt = now + M.SoloTime
			end
		elseif ready >= (if (state:GetAttribute("Vote_Siege") or 0) > 0 then Maps.Modes.Siege.Size else Config.Bots.TeamSize) * 2 then
			startAt = math.min(startAt, now + 3) -- обе команды полны, ждать некого
		end
		if startAt and total > 1 and state:GetAttribute("Solo") then
			startAt = fullAt -- кто-то зашёл: ищем дальше как обычно
		end
		state:SetAttribute("Solo", startAt ~= nil and total == 1)
		state:SetAttribute("Searching", ready)
		state:SetAttribute("EndsAt", startAt or 0)
		if startAt and now >= startAt then
			break
		end
	end
	local anyMode, anyMap = false, false
	for _, v in votes do
		anyMode = anyMode or v.mode ~= nil
		anyMap = anyMap or v.map ~= nil
	end
	local map = tally("map", if anyMap then Maps.All else Maps.Order)
	-- большие карты живут только в режиме 15 на 15, и наоборот
	if Maps.get(map).Big then
		return map, "Siege"
	elseif anyMode and tally("mode", Maps.ModeOrder) == "Siege" then
		return tally("map", Maps.Big), "Siege"
	end
	-- за режим никто не голосовал — берём тот, под который построена карта
	local mode = if anyMode then tally("mode", Maps.ModeOrder) else Maps.get(map).Main
	return map, mode
end

-- Составы ------------------------------------------------------------------

local function capacity(): number
	local humans = #Players:GetPlayers()
	return math.max(rules.size, math.ceil(humans / 2))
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

local function humansPlaying(): number
	local n = 0
	for _, ent in Entities.list do
		if ent.player and ent.team then
			n += 1
		end
	end
	return n
end

-- Раунд ----------------------------------------------------------------------

-- У ботов тоже есть роли: в каждой команде без живого медика один бот лечит, на большой карте один глушит дроны
local function assignClasses()
	for _, team in { "T", "G" } do
		local need = { "Medic", if rules.drones then "Jammer" else nil }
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

local function spawnAll()
	assignClasses()
	for _, team in { "T", "G" } do
		local points = table.clone(World.spawns[team])
		local i = 0
		for _, ent in Entities.list do
			if ent.team == team then
				i += 1
				if not ent.kept then
					Arsenal.reset(ent)
				end
				Arsenal.refill(ent)
				ent.outfit = Profile.outfit(ent)
				local at = points[(i - 1) % #points + 1]
				Fighter.spawn(ent, at)
				Arsenal.best(ent)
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
	Net.all("Announce", "Смена сторон", "Счёт сохранён, закупка с начала", "T")
end

local function playRound(mode: string, round: number)
	Bullets.clear()
	Nades.clear()
	Drops.clear()
	Care.clear()
	Tanks.calm()
	Rescue.clear()
	syncBots()
	Objective.start(mode)
	Damage.Active = false
	Arsenal.canFire = false
	state:SetAttribute("Round", round)
	state:SetAttribute("Winner", "")
	spawnAll()
	countAlive()
	buyUntil = os.clock() + M.FreezeTime + 14
	Drones.round(round, rules.drones)
	setPhase("Freeze", M.FreezeTime)
	if mode == "Bomb" then
		local squad = Entities.living("T")
		if #squad > 0 then
			Objective.giveBomb(squad[math.random(1, #squad)])
		end
	end
	for _, ent in Entities.living() do
		if ent.bot then
			task.delay(math.random() * 3 + 0.5, function()
				if ent.alive then
					Arsenal.botBuy(ent)
				end
			end)
		end
	end
	local thaw = os.clock() + M.FreezeTime
	while os.clock() < thaw and not again do
		task.wait(0.1)
	end

	freezeAll(false)
	Damage.Active = true
	Arsenal.canFire = true
	Objective.live = true
	Bots.startedAt = os.clock()
	setPhase("Live", rules.time)
	local endAt = os.clock() + rules.time
	local winner, reason = nil, nil
	while not winner do
		task.wait(0.1)
		countAlive()
		if humansPlaying() == 0 or again then
			return nil
		end
		winner, reason = Objective.outcome(os.clock() >= endAt)
	end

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
	setPhase("RoundEnd", M.RoundEndTime)
	local stop = os.clock() + M.RoundEndTime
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

local function cleanUp()
	Objective.live = false
	Damage.Active = false
	Arsenal.canFire = false
	Objective.start("Elim")
	Bullets.clear()
	Nades.clear()
	Drops.clear()
	Care.clear()
	Drones.reset()
	for _, ent in table.clone(Entities.list) do
		if ent.bot then
			Bots.forget(ent)
			Entities.remove(ent)
		else
			Fighter.despawn(ent)
			ent.team = nil
			ent.kills, ent.deaths, ent.assists, ent.heads = 0, 0, 0, 0
			ent.kept = false
			Entities.sync(ent)
		end
	end
	table.clear(votes)
	World.unload()
	state:SetAttribute("Map", "")
	state:SetAttribute("Alone", false)
end

local function playMatch(map: string, mode: string)
	state:SetAttribute("Map", map)
	state:SetAttribute("Mode", mode)
	local def = Maps.Modes[mode]
	rules = { size = def.Size or Config.Bots.TeamSize, wins = def.Wins or M.WinsToFinish, swap = def.Swap or M.SwapAfter, time = def.Time or M.RoundTime, drones = def.Drones == true }
	state:SetAttribute("Size", rules.size)
	state:SetAttribute("Wins", rules.wins)
	setPhase("Loading", M.LoadTime)
	World.load(map)
	Learn.load(map)
	score.T, score.G, lossRow.T, lossRow.G = 0, 0, 0, 0
	showScore()
	for _, ent in Entities.list do
		if ent.player and ent.ready then
			ent.kept = false
			assign(ent)
		end
	end
	task.wait(M.LoadTime)
	local round = 0
	while score.T < rules.wins and score.G < rules.wins do
		round += 1
		if round == rules.swap + 1 then
			swapSides()
		end
		if humansPlaying() == 0 or not playRound(def.Rule or mode, round) then
			return
		end
	end
	finish(if score.T >= rules.wins then "T" else "G")
end

-- Команды от игроков ---------------------------------------------------------

local function entity(player: Player)
	return Entities.byPlayer[player]
end

local function bindRemotes()
	local bind = AntiCheat.bind

	bind("Vote", { rate = 4, burst = 10, args = { "string?", "string?" } }, function(player, map, mode)
		local v = votes[player] or {}
		if map and Maps.get(map) then
			v.map = map
		elseif map == "" then
			v.map = nil
		end
		if mode and Maps.Modes[mode] then
			v.mode = mode
		elseif mode == "Auto" then
			v.mode = nil
		end
		votes[player] = v
	end)

	bind("Ready", { rate = 3, burst = 8, args = { "boolean" } }, function(player, on)
		local ent = entity(player)
		if ent and state:GetAttribute("Phase") == "Lobby" then
			ent.ready = on
			Entities.sync(ent)
		end
	end)

	bind("Team", { rate = 2, burst = 6, args = { "string" } }, function(player, team)
		local ent = entity(player)
		if not ent or (team ~= "T" and team ~= "G" and team ~= "Auto") then
			return
		end
		ent.wish = team
		ent.card:SetAttribute("Wish", team)
		local phase = state:GetAttribute("Phase")
		-- вход в уже идущий матч: появится в следующем раунде вместо бота
		if phase ~= "Lobby" and phase ~= "MatchEnd" and not ent.team then
			ent.kept = false
			assign(ent)
		end
	end)

	bind("Leave", { rate = 1, burst = 3, args = {} }, function(player)
		local ent = entity(player)
		if ent and ent.team then
			Care.release(ent)
			Objective.dropFrom(ent)
			Fighter.despawn(ent)
			ent.team = nil
			ent.ready = false
			ent.kept = false
			Entities.sync(ent)
		end
	end)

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
			if on and Care.use(ent) then
				return
			end
			if not Objective.use(ent, on) and on then
				Drops.take(ent)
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
		if ent and ent.team and humansPlaying() == 1 and phase ~= "Lobby" and phase ~= "Loading" then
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

	bind("Board", { rate = 1, burst = 5, args = { "string", "string?", "text?" } }, function(player, what, id, text)
		Board.act(player, what, id, text)
	end)

	bind("Heal", { rate = 2, burst = 4, args = { "boolean" } }, function(player, on)
		local ent = entity(player)
		if ent and on then
			Care.heal(ent)
		elseif ent and ent.use and ent.use.kind == "Heal" then
			Objective.stopUse(ent)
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

	bind("Shop", { rate = 3, burst = 8, args = { "string", "string?", "number?" } }, function(player, what, id, amount)
		Shop.act(player, what, id, amount)
	end)

	bind("DroneMove", { rate = 24, burst = 30, args = { "vector", "unit" } }, function(player, pos, look)
		local ent = entity(player)
		if ent then
			Drones.move(ent, pos, look)
		end
	end)

	bind("Settings", { rate = 1, burst = 6, args = { "table" } }, function(player, raw)
		Profile.setSettings(player, raw)
	end)
end

-- Запуск -----------------------------------------------------------------------

function Match.start()
	Arsenal.canBuy = function(ent): boolean
		local phase = state:GetAttribute("Phase")
		return ent.team ~= nil and (phase == "Freeze" or (phase == "Live" and os.clock() < buyUntil))
	end
	showScore()
	state:SetAttribute("Map", "")
	state:SetAttribute("Mode", "")
	World.unload()
	bindRemotes()
	AntiCheat.start()
	Chat.start()

	Profile.start()
	Shop.start()
	Tasks.start()
	Board.start()
	Arsenal.skinOf = Profile.skin
	Care.paid = function(ent)
		Shop.pay(ent, Classes.Medic.Coins)
	end
	Care.saved = function(ent)
		Shop.pay(ent, Config.Shop.Save)
		Tasks.did(ent, "Save")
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

	Players.PlayerAdded:Connect(function(player)
		if not Entities.byPlayer[player] then
			Entities.addPlayer(player)
			Profile.load(player)
			Shop.daily(player)
		end
	end)
	Players.PlayerRemoving:Connect(function(player)
		local ent = Entities.byPlayer[player]
		votes[player] = nil
		if ent then
			Care.release(ent)
			Objective.dropFrom(ent)
			Entities.remove(ent)
		end
		Profile.drop(player)
	end)
	for _, player in Players:GetPlayers() do
		if not Entities.byPlayer[player] then
			Entities.addPlayer(player)
			task.spawn(function()
				Profile.load(player)
				Shop.daily(player)
			end)
		end
	end

	local ticks, span = 0, 0
	RunService.Heartbeat:Connect(function(dt)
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
		Rescue.step(dt)
		Care.step()
		Objective.step(dt)
		Bots.step(dt, state:GetAttribute("Phase") == "Freeze")
	end)

	task.spawn(function()
		while true do
			local map, mode = state:GetAttribute("Last") or "", state:GetAttribute("LastMode") or ""
			local wish = again
			again = nil
			local ready = false
			for _, ent in Entities.list do -- лобби пропускаем: матч тот же, игрок тот же
				if wish and ent.player and wish[ent.player] then
					ent.ready, ready = true, true
				end
			end
			if not ready or not Maps.get(map) then
				map, mode = lobby()
			end
			state:SetAttribute("Last", map)
			state:SetAttribute("LastMode", mode)
			local ok, err = pcall(playMatch, map, mode)
			if not ok then
				warn("[Матч] остановлен из-за ошибки: " .. tostring(err))
			end
			cleanUp()
		end
	end)
end

return Match
