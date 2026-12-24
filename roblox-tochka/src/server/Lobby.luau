--[[
	Подбор матчей и залы.

	Игрок выбирает режим и карты и жмёт «Играть». Дальше:
	  открытый режим (Штурм, Война) — сразу в идущий матч, здесь или на другом сервере; нет такого — новый;
	  обычный режим — ждём остальных до минуты, пустые места занимают боты;
	  Дуэль — ждём соперника; с одинаковым словом находят друг друга только двое друзей.
	Матчей на сервере идёт несколько: каждому достаётся зал — своя копия папки arena.
]]
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Maps = require(Shared.Maps)
local Server = script.Parent
local AntiCheat = require(Server.AntiCheat)
local Gate = require(Server.Gate)
local Profile = require(Server.Profile)
local Shop = require(Server.Shop)
local Board = require(Server.Board)
local Films = require(Server.Films)
local Directory = require(Server.Directory)

local Lobby = {}
local M, H = Config.Match, Config.Halls

local sheet = Instance.new("Folder") -- что видно всем: кто где ждёт и какие матчи идут
sheet.Name = "Lobby"
sheet.Parent = ReplicatedStorage

type Seek = { mode: string, maps: { [string]: boolean }?, team: string, code: string, at: number, tried: { [string]: boolean }, moving: number? }
local seeks: { [Player]: Seek } = {}
Lobby.seeks = seeks
local halls: { any } = {}
Lobby.halls = halls
local PLACES = { { 0, 0 }, { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { -1, -1 } }

-- Залы ------------------------------------------------------------------------

local function sizeOf(mode: string): number
	return Maps.Modes[mode].Size or Config.Bots.TeamSize
end

local function build(i: number): any
	local copy = Server.arena:Clone()
	copy.Name = "Hall" .. i
	copy:SetAttribute("Index", i)
	copy:SetAttribute("Origin", Vector3.new(PLACES[i][1] * H.Gap, 0, PLACES[i][2] * H.Gap))
	copy.Parent = Server
	return (require(copy.Match) :: any).start()
end

-- Сломанный зал не должен останавливать подбор: берём следующий
local broken = {}
local function open(i: number): any
	if not halls[i] and not broken[i] then
		local ok, made = pcall(build, i)
		if ok then
			halls[i] = made
		else
			broken[i] = true
			warn(`[Подбор] зал {i} не открылся: {made}`)
		end
	end
	return halls[i]
end

-- Свободный зал, если серверу хватит на него сил
local function vacant(mode: string): any
	local load = sizeOf(mode) * 2
	for _, hall in halls do
		if hall.match.busy() then
			load += sizeOf(hall.mode) * 2
		end
	end
	if load > H.Fighters then
		return nil
	end
	for i = 1, H.Max do
		local hall = open(i)
		if hall and not hall.match.busy() then
			return hall
		end
	end
	return nil
end

local function show(player: Player)
	local s = seeks[player]
	player:SetAttribute("Seek", s and s.mode or "")
	player:SetAttribute("SeekAt", s and s.at or 0)
	player:SetAttribute("SeekEnds", 0)
	player:SetAttribute("SeekNote", "")
	player:SetAttribute("SeekGot", if s then 1 else 0)
end

local function start(mode: string, map: string, group: { Player }): boolean
	local hall = vacant(mode)
	if not hall then
		return false
	end
	local people = {}
	for _, player in group do
		table.insert(people, { player = player, wish = seeks[player] and seeks[player].team or "Auto" })
		seeks[player] = nil
		show(player)
	end
	hall.mode, hall.map = mode, map
	task.spawn(hall.match.play, map, mode, people)
	return true
end

local function join(player: Player, hall: any, team: string?)
	seeks[player] = nil
	show(player)
	hall.match.enter(player, team or "Auto")
end

-- Поиск -------------------------------------------------------------------------

local function likes(s: Seek, map: string): boolean
	return s.maps == nil or s.maps[map] == true
end

-- Просьба игрока или другого сервера: всё лишнее и недоступное отбрасываем
local function sane(player: Player, mode: any, maps: any, team: any, code: any): Seek?
	local def = Maps.Modes[mode]
	if not def or def.Hidden then
		return nil
	end
	local pool = {}
	for _, id in Maps.pool(mode) do
		pool[id] = def.Pool ~= "Film" or Films.open(player, id) or nil
	end
	if next(pool) == nil then
		Net.to(player, "Announce", "Миссии сейчас закрыты", "Карты по мотивам кино появляются сами, на 25 минут", "Deny")
		return nil
	end
	local picked, any = {}, false
	if type(maps) == "table" then
		local seen = 0
		for _, id in maps do
			seen += 1
			if seen > 60 then
				break
			end
			if type(id) == "string" and pool[id] then
				picked[id], any = true, true
			end
		end
	end
	return {
		mode = mode,
		maps = if any then picked elseif def.Pool == "Film" then pool else nil, -- закрытую миссию случай выбрать не должен
		team = if team == "T" or team == "G" then team else "Auto",
		code = if type(code) == "string" and mode == "Duel" then code:lower():gsub("%s", ""):sub(1, 40) else "",
		at = workspace:GetServerTimeNow(),
		tried = {},
	}
end

-- Карта, на которой согласны больше всего ждущих. Без пожеланий — случайная
local stock = game:GetService("ServerStorage"):WaitForChild("Maps", 10)
local function bestMap(mode: string, group: { Player }): (string?, { Player })
	local pool = {}
	for _, id in Maps.pool(mode) do -- карту могли удалить из места
		if not stock or stock:FindFirstChild(id) then
			table.insert(pool, id)
		end
	end
	local best, most, fans = {}, 0, {}
	for _, id in pool do
		local n, own = 0, {}
		for _, p in group do
			local s = seeks[p]
			if likes(s, id) then
				n += if s.maps then 1.01 else 1
				table.insert(own, p)
			end
		end
		if n > most then
			best, most = { id }, n
		elseif n == most and n > 0 then
			table.insert(best, id)
		end
		fans[id] = own
	end
	local id = best[math.random(1, math.max(1, #best))]
	return id, id and fans[id] or {}
end

local function tellAll(group: { Player }, ends: number, note: string)
	for _, p in group do
		p:SetAttribute("SeekEnds", ends)
		p:SetAttribute("SeekGot", #group)
		p:SetAttribute("SeekNote", note)
	end
end

local function wish(s: Seek): any
	local list = {}
	for id in s.maps or {} do
		table.insert(list, id)
	end
	return { mode = s.mode, maps = list, team = s.team, code = s.code }
end

-- Есть ли это на другом сервере. want: "open" — идущий матч, "wait" — такие же ждущие
local function elsewhere(s: Seek, count: number, want: string): string?
	local bestJob, bestN = nil, if want == "open" then 0 else count
	for job, row in Directory.others do
		if s.tried[job] or (row.n or 0) + count > (row.max or 0) then
			continue
		end
		if want == "open" then
			for _, h in row.h or {} do
				if h.mode == s.mode and likes(s, h.map) and (h.free or 0) >= count and (h.n or 0) > bestN then
					bestJob, bestN = job, h.n
				end
			end
		elseif (row.free or 0) > 0 then
			local n = 0
			for key, waits in row.q or {} do
				local mode, map = key:match("^(%w+)|(.+)$")
				if mode == s.mode and map ~= "+" and (map == "*" or likes(s, map)) then
					n = math.max(n, waits)
				end
			end
			-- двое серверов не должны меняться ждущими: идут к большему, а при равенстве — к меньшему имени
			if n > bestN or (n == bestN and n > 0 and bestJob == nil and job < game.JobId) then
				bestJob, bestN = job, n
			end
		end
	end
	return bestJob
end

-- Ждёт ли этот режим хоть кто-то на других серверах
local function queued(mode: string): boolean
	for _, row in Directory.others do
		for key in row.q or {} do
			if key:match("^(%w+)|") == mode then
				return true
			end
		end
	end
	return false
end

local function move(group: { Player }, job: string): boolean
	local s = seeks[group[1]]
	for _, p in group do
		seeks[p].tried[job] = true
		seeks[p].moving = os.clock()
	end
	tellAll(group, 0, "Матч найден на другом сервере, переходим")
	if Directory.move(group, job, wish(s)) then
		return true
	end
	for _, p in group do
		seeks[p].moving = nil
	end
	return false
end

local function openMode(mode: string, group: { Player })
	-- идущий матч здесь
	for _, p in table.clone(group) do
		for _, hall in halls do
			if hall.match.busy() and hall.mode == mode and likes(seeks[p], hall.map) and hall.match.free() > 0 then
				local team = seeks[p].team
				table.remove(group, table.find(group, p) :: number)
				join(p, hall, team)
				break
			end
		end
	end
	if #group == 0 then
		return
	end
	-- или у соседей
	for _, p in table.clone(group) do
		local job = elsewhere(seeks[p], 1, "open")
		if job and move({ p }, job) then
			table.remove(group, table.find(group, p) :: number)
		end
	end
	if #group == 0 then
		return
	end
	local map, fans = bestMap(mode, group)
	if not map then
		return
	end
	local first = math.huge
	for _, p in fans do
		first = math.min(first, seeks[p].at)
	end
	local ends = first + H.Gather
	tellAll(fans, ends, "Начинаем новый матч, остальные войдут по ходу")
	if workspace:GetServerTimeNow() >= ends and not start(mode, map, fans) then
		tellAll(fans, 0, "Все площадки сервера заняты: ждём, пока освободится")
	end
end

local function waitMode(mode: string, group: { Player }, code: string)
	local map, fans = bestMap(mode, group)
	if not map or #fans == 0 then
		return
	end
	local need = sizeOf(mode) * 2
	while #fans > need do
		table.remove(fans)
	end
	local now = workspace:GetServerTimeNow()
	local first = math.huge
	for _, p in fans do
		first = math.min(first, seeks[p].at)
	end
	local alone = #Players:GetPlayers() == 1 and next(Directory.others) == nil
	local span = if #fans >= need then 2 elseif code ~= "" then 600 elseif alone and Config.Bots.Enabled then M.SoloTime elseif mode == "Duel" then 40 elseif #Players:GetPlayers() == 1 and not queued(mode) then M.QuietTime else M.SearchTime
	local ends = first + span
	if #fans >= need then
		ends = math.min(ends, now)
	end
	local note = if code ~= "" then "Ждём друга с тем же словом" elseif alone then "Других игроков нет: начнём с ботами" elseif mode == "Duel" then "Ищем соперника; не найдётся — выйдет бот" else "Собираем игроков, пустые места займут боты"
	tellAll(fans, ends, note)
	-- у соседей ждут такие же: собираемся вместе
	if #fans < need and code == "" and now - first > 6 then
		local job = elsewhere(seeks[fans[1]], #fans, "wait")
		if job and move(fans, job) then
			return
		end
	end
	if now >= ends and not start(mode, map, fans) then
		tellAll(fans, 0, "Все площадки сервера заняты: ждём, пока освободится")
	end
end

local function step()
	local groups: { [string]: { mode: string, code: string, list: { Player } } } = {}
	for player, s in seeks do
		if not player.Parent then
			seeks[player] = nil
		elseif s.moving then
			if os.clock() - s.moving > 12 then
				s.moving = nil -- перевод не состоялся
			end
		else
			local key = s.mode .. "|" .. s.code
			groups[key] = groups[key] or { mode = s.mode, code = s.code, list = {} }
			table.insert(groups[key].list, player)
		end
	end
	for _, g in groups do
		table.sort(g.list, function(a, b)
			return seeks[a].at < seeks[b].at
		end)
		if Maps.Modes[g.mode].Open then
			openMode(g.mode, g.list)
		else
			waitMode(g.mode, g.list, g.code)
		end
	end
end

-- Что видно всем ------------------------------------------------------------------

local function count(): ({ [string]: number }, { any })
	local q: { [string]: number }, h = {}, {}
	for _, s in seeks do
		if s.code == "" then
			q[s.mode .. "|+"] = (q[s.mode .. "|+"] or 0) + 1 -- всего ждут в режиме
			q[s.mode .. "|*"] = (q[s.mode .. "|*"] or 0) + if s.maps then 0 else 1
			for id in s.maps or {} do
				q[s.mode .. "|" .. id] = (q[s.mode .. "|" .. id] or 0) + 1
			end
		end
	end
	for _, hall in halls do
		if hall.match.busy() then
			local st = hall.state
			table.insert(h, { mode = hall.mode, map = hall.map, n = hall.entities.hall.humans(), free = if Maps.Modes[hall.mode].Open then hall.match.free() else 0, t = st:GetAttribute("ScoreT") or 0, g = st:GetAttribute("ScoreG") or 0 })
		end
	end
	return q, h
end

local shown: { [string]: any } = {}
local function put(name: string, value: any)
	if shown[name] ~= value then
		shown[name] = value
		sheet:SetAttribute(name, value)
	end
end

local function publish()
	local q, h = count()
	local fresh, online = {}, #Players:GetPlayers()
	local function add(key: string, n: number)
		local name = "W_" .. key:gsub("|%*", "_Any"):gsub("|%+", "_All"):gsub("|", "_")
		fresh[name] = (fresh[name] or 0) + n
	end
	local function live(row: any, here: boolean, i: number)
		-- играющие в открытом матче считаются вместе с ждущими: туда можно войти сейчас же
		put((if here then "Here" else "Far") .. i, `{row.mode}|{row.map}|{row.t}|{row.g}|{row.n}|{row.free}`)
		if row.free > 0 then
			fresh[`P_{row.mode}_{row.map}`] = (fresh[`P_{row.mode}_{row.map}`] or 0) + row.n
		end
	end
	for key, n in q do
		add(key, n)
	end
	for i = 1, 6 do
		if h[i] then
			live(h[i], true, i)
		else
			put("Here" .. i, nil)
		end
	end
	local far = 0
	for _, row in Directory.others do
		online += row.n or 0
		for key, n in row.q or {} do
			add(key, n)
		end
		for _, m in row.h or {} do
			far += 1
			if far <= 12 then
				live(m, false, far)
			end
		end
	end
	for i = far + 1, 12 do
		put("Far" .. i, nil)
	end
	for name in shown do
		if (name:sub(1, 2) == "W_" or name:sub(1, 2) == "P_") and not fresh[name] then
			fresh[name] = 0
		end
	end
	for name, n in fresh do
		put(name, n)
	end
	put("Online", online)
end

-- Игроки ------------------------------------------------------------------------

local function arrive(player: Player)
	player:SetAttribute("Hall", 0)
	show(player)
	Profile.load(player)
	if not player.Parent then
		return
	end
	Shop.daily(player)
	Films.tell(player)
	-- перевели с другого сервера: поиск продолжается сам
	local ok, data = pcall(function()
		return player:GetJoinData().TeleportData
	end)
	local seek = if ok and type(data) == "table" then data.seek else nil
	if type(seek) == "table" and not seeks[player] then
		seeks[player] = sane(player, seek.mode, seek.maps, seek.team, seek.code)
		show(player)
	end
end

local function leave(player: Player)
	local hall = Gate.where[player]
	if hall then
		hall.match.exit(player)
	end
end

function Lobby.start()
	AntiCheat.bind("Search", { rate = 2, burst = 8, args = { "string", "table", "string", "string" } }, function(player, mode, maps, team, code)
		if Gate.where[player] then
			return
		end
		local s = if mode == "" then nil else sane(player, mode, maps, team, code)
		seeks[player] = s
		show(player)
	end)
	-- Нажал на идущий матч в списке: входит вместо бота
	AntiCheat.bind("Join", { rate = 1, burst = 4, args = { "number" } }, function(player, i)
		local busy = 0
		for _, hall in halls do
			if hall.match.busy() then
				busy += 1
				if busy == i and not Gate.where[player] and hall.match.free() > 0 and Maps.Modes[hall.mode].Open then
					join(player, hall, "Auto")
				end
			end
		end
	end)
	-- Обучение: свой зал и своя карта, ждать никого не нужно
	AntiCheat.bind("Train", { rate = 0.5, burst = 2, args = {} }, function(player)
		if Gate.where[player] then
			return
		end
		seeks[player] = nil
		show(player)
		if not start("Train", "Range", { player }) then
			Net.to(player, "Announce", "Полигон занят", "Все площадки сервера заняты: попробуйте чуть позже", "Deny")
		end
	end)
	AntiCheat.bind("Leave", { rate = 1, burst = 3, args = {} }, leave)
	AntiCheat.bind("Board", { rate = 1, burst = 5, args = { "string", "string?", "text?" } }, function(player, what, id, text)
		Board.act(player, what, id, text)
	end)
	AntiCheat.bind("Shop", { rate = 3, burst = 8, args = { "string", "string?", "number?" } }, function(player, what, id, amount)
		Shop.act(player, what, id, amount)
	end)
	AntiCheat.bind("Settings", { rate = 1, burst = 6, args = { "table" } }, function(player, raw)
		Profile.setSettings(player, raw)
	end)

	Directory.failed = function(player)
		if seeks[player] then
			seeks[player].moving = nil
			Net.to(player, "Announce", "Перейти не удалось", "Ищем дальше на этом сервере", "Deny")
		end
	end
	Directory.start()

	open(1)
	for _, player in Players:GetPlayers() do
		task.spawn(arrive, player)
	end
	Players.PlayerAdded:Connect(arrive)
	Players.PlayerRemoving:Connect(function(player)
		seeks[player] = nil
		leave(player)
		Profile.drop(player)
	end)
	task.spawn(function()
		local tick = 0
		while true do
			task.wait(0.25)
			tick += 1
			local ok, err = pcall(step)
			if not ok then
				warn("[Подбор] " .. tostring(err))
			end
			publish()
			if tick % 40 == 0 then
				for _, player in Players:GetPlayers() do
					Films.tell(player)
				end
			end
			if tick % 32 == 1 then
				task.spawn(function()
					local q, h = count()
					local free = 0
					for i = 1, H.Max do
						free += if halls[i] and halls[i].match.busy() then 0 else 1
					end
					Directory.sync({ n = #Players:GetPlayers(), max = Players.MaxPlayers, free = free, q = q, h = h })
				end)
			end
		end
	end)
	game:BindToClose(Directory.leave)
end

return Lobby
