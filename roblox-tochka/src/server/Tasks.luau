--[[
	Задания дня: сервер сам считает, что сделал игрок, клиент только показывает.
	В профиле лежит день, счёт по каждому заданию и сколько дней подряд набор закрыт.
]]
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Quests = require(Shared.Quests)
local Weapons = require(Shared.Weapons)
local Entities = require(script.Parent.Entities)
local Profile = require(script.Parent.Profile)

local Tasks = {}
local state: any = nil -- папка Match появляется позже этого модуля, поэтому берётся в start
local stale: { [Player]: boolean } = {}
local steps: { [Player]: { pos: Vector3?, sum: number } } = {}

local function open(data): any
	local today = Quests.today()
	local q = data.quests
	if q.day ~= today then
		q.streak = if q.closed == today - 1 then (q.streak or 0) else 0
		q.day, q.n = today, {}
	end
	for i = 1, #Quests.ofDay(today) do -- без дыр: DataStore и сеть теряют числа после пропуска
		q.n[i] = q.n[i] or 0
	end
	return q
end
Tasks.open = open

local function fits(q, ctx): boolean
	local tool, way = q.Tool, q.Way
	if tool.Kind == "Class" and ctx.class ~= tool.Id or tool.Kind == "Gun" and ctx.gun ~= tool.Id then
		return false
	end
	if way.Kind == "" then
		return true
	elseif way.Kind == "Map" then
		return state:GetAttribute("Map") == way.Id
	elseif way.Kind == "Mode" then
		return state:GetAttribute("Mode") == way.Id
	end
	return ctx.ways ~= nil and ctx.ways[way.Kind] == true
end

-- Игрок сделал дело. n — сколько раз или сколько единиц
function Tasks.did(ent, deed: string, n: number?, ctx: any?)
	local player = ent and ent.player
	local data = player and Profile.get(player)
	if not data then
		return
	end
	local mine = open(data)
	local list = Quests.ofDay(mine.day)
	local all = true
	local closed = false
	for i, q in list do
		local at = mine.n[i] or 0
		if at < q.Need and q.Deed == deed and fits(q, ctx or {}) then
			at = math.min(q.Need, at + (n or 1))
			mine.n[i] = at
			stale[player] = true
			if at >= q.Need then
				closed = true
				local pay = math.floor(q.Pay * (1 + math.min(mine.streak or 0, 5) * Quests.Streak))
				data.coins += pay
				Net.to(player, "Announce", "Задание выполнено", ("Награда: %d жетонов"):format(pay), "G")
			end
		end
		all = all and at >= q.Need
	end
	if closed and all then
		mine.closed = mine.day
		mine.streak = (mine.streak or 0) + 1
		data.coins += Quests.Bonus
		Net.to(player, "Announce", "Все задания дня закрыты", ("Награда: %d жетонов"):format(Quests.Bonus), "G")
	end
	if closed then
		stale[player] = nil
		Profile.changed(player)
	end
end

-- Враг выбит: собираем, как именно
function Tasks.killed(killer, victim, info)
	if not killer.player or not killer.root then
		return
	end
	local id = if info.def then info.def.Id else ""
	local s = killer.state
	local from = info.from or killer.root.Position
	local far = if victim.root then (victim.root.Position - from).Magnitude * 0.28 else 0
	local mates = 0
	for _, mate in Entities.living(killer.team) do
		mates += if mate ~= killer then 1 else 0
	end
	local bullet = info.cause == "Bullet"
	Tasks.did(killer, "Kill", 1, {
		gun = id, class = if info.cause == "Blast" and id ~= "FPV" then "Grenade" else (Weapons.List[id] or {}).Class,
		ways = {
			Head = info.zone == "Head", Far = bullet and far > 25, VeryFar = bullet and far > 45, Near = bullet and far < 5,
			Crouch = s.crouch == true, Prone = s.prone == true, Lean = (s.lean or 0) ~= 0, Hip = bullet and not s.aim,
			Wall = info.through == true, Hurt = killer.hp < 50, Last = mates == 0,
		},
	})
	local now = os.clock()
	if now - (killer.lastKill or -99) < 5 then
		Tasks.did(killer, "Multi")
		killer.lastKill = -99
	else
		killer.lastKill = now
	end
end

function Tasks.start()
	state = ReplicatedStorage:WaitForChild("Match")
	Players.PlayerRemoving:Connect(function(player)
		stale[player], steps[player] = nil, nil
	end)
	task.spawn(function()
		while true do
			task.wait(2)
			for _, ent in Entities.list do
				if ent.player and ent.alive and ent.root and not ent.out then
					local s = steps[ent.player] or { sum = 0 }
					steps[ent.player] = s
					local pos = ent.root.Position
					local gap = if s.pos then (pos - s.pos).Magnitude else 0
					s.pos = pos
					if gap < 60 then -- скачок — это новый раунд, а не шаги
						s.sum += gap * 0.28
					end
					if s.sum >= 10 then
						Tasks.did(ent, "Walk", math.floor(s.sum))
						s.sum = 0
					end
				end
			end
			for player in table.clone(stale) do
				stale[player] = nil
				if player.Parent then
					Profile.changed(player)
				end
			end
		end
	end)
end

return Tasks
