--[[
	Обучение на карте «Полигон». Один игрок проходит полосу: каждый шаг он делает сам, а сервер видит,
	сделано ли. Рассказывать нечего — всё настоящее: проволока, мишени, граната, взрыв, рана, раненый
	товарищ, заряд и двое противников с пистолетами. Погиб — встаёт у последней пройденной точки.
	Слова подсказок у клиента, см. Tutor: сюда уходит только имя шага.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Net = require(Shared.Net)
local Entities = require(script.Parent.Entities)
local World = require(script.Parent.World)
local Nav = require(script.Parent.Nav)
local Fighter = require(script.Parent.Fighter)
local Arsenal = require(script.Parent.Arsenal)
local Damage = require(script.Parent.Damage)
local Trauma = require(script.Parent.Trauma)
local Objective = require(script.Parent.Objective)
local Care = require(script.Parent.Care)
local Bots = require(script.Parent.Bots)

local Train = {}
local TARGETS = { "Corner", "Mark1", "Mark2", "Mark3" }

local me: any = nil
local fallen: { [string]: boolean } = {}
local mate: any = nil
local foes: { any } = {}
local memo: any = {} -- чем занят текущий шаг

local function at(name: string): Vector3
	local point = World.points[name]
	if not point then
		-- метки на карте нет: иначе луч и перенос падают на nil, а боец
		-- остаётся там, где его создал движок, то есть под картой
		local side = World.spawns.G[1] or World.spawns.T[1] or CFrame.new(0, 6, 0)
		return side.Position
	end
	return point.Position
end

local function near(name: string, reach: number): boolean
	local gap = me.root.Position - at(name)
	return Vector3.new(gap.X, 0, gap.Z).Magnitude < reach
end

local function say(title: string, text: string)
	Net.to(me.player, "Announce", title, text, "G")
end

-- Внутри проволоки: между двумя метками по X, рядом с дорожкой
local function under(x1: number, x2: number): boolean
	local p = me.root.Position - Room.origin
	return p.X > x1 and p.X < x2 and p.Z < 0
end

-- Мишень падает от одного попадания и лежит до конца занятия
function Train.touched(part: BasePart)
	if not me or part.Name ~= "Target" then
		return
	end
	local best, gap = nil, 4
	for _, name in TARGETS do
		local d = part.Position - at(name)
		local far = Vector3.new(d.X, 0, d.Z).Magnitude
		if far < gap then
			best, gap = name, far
		end
	end
	if not best or fallen[best] then
		return
	end
	fallen[best] = true
	local hinge = CFrame.new(at(best) + Vector3.new(0, 0.35, 0))
	for _, p in (World.model :: Instance):GetDescendants() do
		-- Падаем только сами себя и только от исходной стойки. Раньше в захват
		-- попадали соседние мишени (радиус три стада), а каждое новое падение
		-- считалось от уже повёрнутой позы: после пары попаданий мишень уезжала
		-- вверх и висела в небе над полигоном.
		if p:IsA("BasePart") and p.Name == "Target" then
			local stand = p:GetAttribute("Stand") :: CFrame?
			if not stand then
				p:SetAttribute("Stand", p.CFrame)
				stand = p.CFrame
			end
			local d = Vector3.new((stand :: CFrame).X - hinge.X, 0, (stand :: CFrame).Z - hinge.Z)
				if d.Magnitude < 0.9 then
					TweenService:Create(p, TweenInfo.new(0.35, Enum.EasingStyle.Bounce, Enum.EasingDirection.Out), { CFrame = hinge * CFrame.Angles(0, 0, -math.pi / 2) * hinge:ToObjectSpace(stand :: CFrame) }):Play()
				end
		end
	end
end

local function recruit(team: string, where: CFrame): any
	local bot = Entities.addBot(team)
	Arsenal.reset(bot)
	Arsenal.refill(bot)
	bot.class = "Assault"
	bot.idle = true
	Fighter.spawn(bot, where)
	Arsenal.best(bot)
	Bots.reset(bot)
	Fighter.freeze(bot, false)
	Entities.sync(bot)
	return bot
end

local function dismiss(bot: any)
	Bots.forget(bot)
	Entities.remove(bot)
end

-- Раненый товарищ. Если его убили случайной пулей или гранатой, на то же место кладут нового
local function layMate()
	if mate then
		dismiss(mate)
	end
	mate = recruit("G", World.points.Mate)
	Care.lay(mate, 900)
end

-- Бинт у ученика есть всегда: потратил не туда — вот ещё один
local function bandage()
	if me.bandages < 1 and not me.using then
		me.bandages = 1
		Arsenal.sync(me)
	end
end

-- { имя, куда идти, готово ли, что подготовить }
type Step = { skip: (() -> boolean)?, id: string, goal: string?, done: () -> boolean, begin: (() -> ())?, back: string }
local STEPS: { Step } = {
	{ id = "Walk", goal = "Walk", back = "Walk", done = function()
		return near("Walk", 5)
	end },
	{ id = "Sprint", goal = "Sprint", back = "Walk", done = function()
		if me.state.sprint and me.root.AssemblyLinearVelocity.Magnitude > 13 then
			memo.ran = (memo.ran or 0) + 0.1
		end
		return near("Sprint", 6) and (memo.ran or 0) >= 0.5
	end },
	{ id = "Crouch", goal = "Crouch", back = "Sprint", done = function()
		if under(-37, -28) then
			if me.state.crouch or me.state.prone then
				memo.low = true
			else
				memo.low = false
				if os.clock() > (memo.tell or 0) then
					memo.tell = os.clock() + 4
					say("Проволока!", "Во весь рост здесь не пройти: вернитесь и пригнитесь")
				end
			end
		end
		return near("Crouch", 6) and memo.low == true
	end },
	{ id = "Prone", goal = "Prone", back = "Crouch", done = function()
		if under(-21, -9) then
			if me.state.prone then
				memo.low = true
			else
				memo.low = false
				if os.clock() > (memo.tell or 0) then
					memo.tell = os.clock() + 4
					say("Проволока ниже!", "Здесь только ползком")
				end
			end
		end
		return near("Prone", 6) and memo.low == true
	end },
	{ id = "Lean", goal = "Lean", back = "Prone", done = function()
		if near("Lean", 7) and me.state.lean ~= 0 then
			memo.t = (memo.t or 0) + 0.1
		end
		return (memo.t or 0) >= 0.6
	end },
	{ id = "Corner", goal = nil, back = "Lean", done = function()
		return fallen.Corner == true
	end },
	{ id = "Buy", goal = "Shop", back = "Lean", begin = function()
		me.money = math.max(me.money, 5000)
		Entities.sync(me)
	end, done = function()
		return me.vest ~= nil
	end },
	{ id = "Shoot", goal = "Shoot", back = "Shop", done = function()
		if me.state.aim then
			memo.aimed = true
		end
		return fallen.Mark1 and fallen.Mark2 and fallen.Mark3 and memo.aimed == true
	end },
	{ id = "Reload", back = "Shop", begin = function()
		for i = 1, 2 do -- полный магазин не перезарядить, а в руках может оказаться любое из двух
			local w = me.inv[i]
			if w then
				w.mag = math.min(w.mag, 4)
				w.reserve = math.max(w.reserve, 30)
			end
		end
		Arsenal.sync(me)
	end, done = function()
		memo.seen = memo.seen or me.reload ~= nil
		return memo.seen and me.reload == nil
	end },
	{ id = "Nade", goal = "Throw", back = "Throw", done = function()
		if not me.inv[4] and os.clock() > (memo.next or 0) then -- мимо — вот ещё одна
			memo.next = os.clock() + 5
			me.money += 300
			Arsenal.buy(me, "M67")
		end
		return memo.boom == true
	end },
	{ id = "Blast", goal = "Down", back = "Down", done = function()
		local now = os.clock()
		if not memo.at then
			if near("Down", 7) and now > (memo.wait or 0) then
				memo.at = now + 7
				Objective.prime(at("Bang"), 7, true)
			end
			return false
		elseif now < memo.at then
			return false
		end
		memo.at, memo.wait = nil, now + 5
		local low = me.state.prone and near("Down", 14)
		Objective.start("Bomb")
		Objective.live = true
		Room.all("Blast", at("Bang") + Vector3.new(0, 1, 0), 26, "Shell", math.random(1, 2 ^ 20))
		Trauma.loud(me, if low then 0.55 else 0.7)
		Damage.scare(me, 0.4)
		Damage.daze(me, if low then 0.3 else 0.9, 3)
		if low then
			return true
		end
		local away = me.root.Position - at("Bang")
		Damage.shove(me, Vector3.new(away.X, 0, away.Z).Unit * 16 + Vector3.new(0, 9, 0))
		Damage.apply(me, { amount = math.min(22, me.hp - 30), cause = "Blast", zone = "Chest", part = "UpperTorso", dir = away.Unit, pos = me.root.Position })
		say("Накрыло волной", "Ложитесь за блок до взрыва. Сейчас повторим")
		return false
	end },
	{ id = "Heal", back = "Down", begin = function()
		me.hp, me.bleed = math.min(me.hp, 64), 0.8
		me.wounds.ArmL = 0.6
		me.char:SetAttribute("ArmL", 0.6)
		me.char:SetAttribute("HP", me.hp)
		me.bandages = math.max(me.bandages, 2)
		Arsenal.sync(me)
	end, done = function()
		me.hp = math.max(me.hp, 30) -- учебная рана не убивает
		if me.bleed > 0 then
			bandage()
		end
		return me.bleed <= 0 and not me.using
	end },
	{ id = "Dark", goal = "Light", back = "Dark", done = function()
		memo.lit = memo.lit or me.char:GetAttribute("Torch") == true and not near("Dark", 3)
		return near("Light", 6) and memo.lit == true
	end },
	{ id = "Carry", goal = "Mate", back = "Light", begin = function()
		layMate()
	end, done = function()
		if not mate.alive or not mate.root then
			memo.held = nil
			layMate()
			Train.guide("Mate")
			return false
		elseif mate.out == nil then
			-- перевязал сразу, не оттаскивая: раненый на ногах, дальше делать с ним нечего
			say("Перевязали на месте", "Так тоже можно. Под огнём сперва оттащите: X")
			return true
		end
		if me.drag and not memo.held then
			memo.held = true
			Train.guide("Med")
		end
		local gap = mate.root.Position - at("Med")
		return mate.carrier == nil and Vector3.new(gap.X, 0, gap.Z).Magnitude < 8
	end },
	{ id = "Revive", back = "Med", skip = function()
		return mate ~= nil and mate.alive and mate.out == nil
	end, done = function()
		if not mate.alive or not mate.root then
			layMate()
			Train.guide("Mate")
			return false
		end
		bandage()
		return mate.alive and mate.out == nil
	end },
	{ id = "Defuse", goal = "Charge", back = "Med", begin = function()
		Objective.prime(at("Charge"), 60)
	end, done = function()
		if Objective.bomb.state == "Exploded" and me.alive then
			Objective.prime(at("Charge"), 60)
		end
		return Objective.bomb.state == "Defused"
	end },
	{ id = "Fight", goal = "Fight", back = "Med", begin = function()
		Objective.start("Elim")
		Objective.live = true
		for _, bot in foes do
			dismiss(bot)
		end
		foes = {}
		Arsenal.refill(me)
		Arsenal.best(me)
		for i, cf in World.spawns.T do
			if i <= 2 then
				table.insert(foes, recruit("T", cf))
			end
		end
	end, done = function()
		local left = 0
		for _, bot in foes do
			if bot.alive then
				left += if bot.out then 0 else 1
				if bot.hp < 100 or near("Fight", 7) then
					memo.go = true
				end
			end
		end
		if memo.go then
			for _, bot in foes do
				bot.idle = nil
			end
		end
		return left == 0
	end },
}
Train.count = #STEPS

local trip = 0
function Train.guide(name: string?)
	trip += 1
	local n = trip
	if not name then
		Net.to(me.player, "Trail", nil)
		return
	end
	task.spawn(function()
		local goal = at(name)
		local ent = me
		local points = Nav.path(ent.root.Position, goal + Vector3.new(0, 2, 0), {
			alive = function()
				return trip == n and ent.alive and ent.root ~= nil
			end,
		})
		if trip == n and ent.player then
			Net.to(ent.player, "Trail", "Goal", "", points or { goal })
		end
	end)
end

-- Граната разорвалась: засчитываем, если в яме или рядом с ней
function Train.boom(pos: Vector3)
	if me then
		local pit = World.zones.Pit
		local gap = pit and pos - pit.cf.Position
		if gap and Vector3.new(gap.X, 0, gap.Z).Magnitude < 17 then
			memo.boom = true
		end
	end
end

-- Всё занятие. alive — остался ли игрок. Возвращает true, если прошёл до конца
function Train.run(ent: any, alive: () -> boolean): boolean
	me, mate, foes, fallen, memo = ent, nil, {}, {}, {}
	Arsenal.buy(ent, "M4")
	Arsenal.refill(ent)
	Arsenal.best(ent)
	local finished = true
	for i, step in STEPS do
		memo = {}
		if step.skip and step.skip() then
			continue
		end
		Net.to(ent.player, "Task", step.id, i, #STEPS)
		if step.begin then
			step.begin()
		end
		Train.guide(step.goal)
		local clock = os.clock()
		while true do
			task.wait(0.1)
			if not alive() then
				finished = false
				break
			end
			if not ent.alive or ent.out then
				say("Вы погибли", "На полигоне это не страшно: начните с последней точки")
				task.wait(2.6)
				if not alive() then
					finished = false
					break
				end
				Care.release(ent)
				Fighter.spawn(ent, World.points[step.back] or World.spawns.G[1] or CFrame.new(0, 6, 0))
				Fighter.freeze(ent, false)
				Arsenal.refill(ent)
				if not ent.inv[1] then
					Arsenal.buy(ent, "M4")
				end
				ent.bandages = math.max(ent.bandages, 2)
				Arsenal.best(ent)
				memo = {}
				if step.begin then
					step.begin()
				end
				Train.guide(step.goal)
			elseif step.done() then
				break
			elseif os.clock() - clock > 6 and step.goal and not ent.drag then
				clock = os.clock()
				if not near(step.goal, 8) then -- свернул не туда: дорогу проложим заново
					Train.guide(step.goal)
				end
			end
		end
		if not finished then
			break
		end
		Net.to(ent.player, "Task", "Good", i, #STEPS)
		task.wait(0.9)
	end
	if finished then
		Net.to(ent.player, "Task", "End", #STEPS, #STEPS)
		Net.to(ent.player, "Trail", nil)
	end
	me, trip = nil, trip + 1
	return finished
end

return Train
