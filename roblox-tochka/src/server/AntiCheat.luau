--[[
	АНТИЧИТ. Главное правило: клиенту не верим. Урон, патроны, деньги, скорость и попадания
	живут на сервере. Этот модуль добавляет к правилу проверки:

	 1. Лимит частоты на каждый канал (ведро с жетонами) — спам и лаг-машины.
	 2. Типы и диапазоны аргументов: NaN, бесконечность, лишние параметры.
	 3. Точка выстрела рядом с настоящей головой и не за стеной.
	 4. Время выстрела: нельзя «выстрелить» из прошлого дальше MaxRewind.
	 5. Направление выстрела совпадает со взглядом (silent aim).
	 6. Рывки прицела в голову и невозможная статистика (aimbot).
	 7. Бюджет пройденного пути: спидхак и телепорт, с возвратом назад.
	 8. Полёт и прохождение сквозь стены.
	 9. Приманки: каналы, которые вызывает только чит.
	10. Проверка «клиент жив» со случайным числом и самопроверкой клиента (ESP, гравитация, скорость).
	11. Слежка сквозь стену: прицел долго ведёт бегущего врага, которого не видно и не слышно.
	12. Очки подозрений: возврат на место → кик → бан. Бан общий на все серверы и запасные аккаунты,
	    приходит с задержкой, чтобы читер не понял, на чём попался. Повторный — дольше, третий — навсегда.
	13. Память: с чем игрок ушёл с прошлого сервера, с тем и придёт на новый.
	Темп стрельбы и перезарядку дополнительно проверяет Arsenal, хитбоксы — Hitbox.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Pose = require(Shared.Pose)
local Vitals = require(Shared.Vitals)
local Weapons = require(Shared.Weapons)
local answer = require(Shared.Pulse)

local AntiCheat = {}
local settings = Config.AntiCheat

--[[
	Возврат на последнее чистое место — мера против движения: полёта, скорости,
	телепорта, сквозной стены. На остальные подозрения она не распространяется:
	игрока, который три секунды водит прицелом за стеной (там могли пройти впотьмах,
	можно смотреть на дверь, за которой идёт бой), отбрасывает назад в самый
	неподходящий кадр — а от читерства это не лечит вовсе. Такие пункты всё равно
	копятся в общий счёт и ведут к кику и бану по своим порогам.
]]
local MOVE = {
	["телепорт"] = true, ["скорость"] = true, ["рывок вверх"] = true, ["полёт"] = true,
	["сквозь стену"] = true, ["подмена скорости на клиенте"] = true,
}
local profiles: { [Player]: any } = {}
local studio = RunService:IsStudio()
local rng = Random.new()

local solid = RaycastParams.new()
solid.FilterType = Enum.RaycastFilterType.Exclude
solid.RespectCanCollide = true
local inside = OverlapParams.new()
inside.FilterType = Enum.RaycastFilterType.Exclude
inside.RespectCanCollide = true

-- Бойцы всех залов. Подставляет Gate
AntiCheat.everyone = function(): { any }
	return {}
end

function AntiCheat.setIgnore(list: { Instance })
	solid.FilterDescendantsInstances = list
	inside.FilterDescendantsInstances = list
end

local function profile(player: Player)
	local p = profiles[player]
	if not p then
		p = {
			score = 0,
			buckets = {},
			budget = 0,
			air = 0,
			missed = 0,
			nonce = nil,
			look = {},
			shots = 0,
			hits = 0,
			heads = 0,
			snaps = 0,
			lastShot = 0,
			gone = false,
			log = {},
			kinds = {},
			trace = 0,
			move = 0, -- только движение: по этому счёту игрока возвращает назад
			saw = setmetatable({}, { __mode = "k" }),
			worst = 0,
		}
		profiles[player] = p
	end
	return p
end

-- Срок по истории банов: первый — BanSeconds, второй вчетверо дольше, третий — навсегда
local function sentence(userId: number): number
	local before = 0
	pcall(function()
		local pages = Players:GetBanHistoryAsync(userId)
		for _, row in pages:GetCurrentPage() do
			before += if row.Ban then 1 else 0
		end
	end)
	return if before == 0 then settings.BanSeconds elseif before == 1 then settings.BanSeconds * 4 else -1
end

local function punish(player: Player, p, ban: boolean, reason: string)
	if p.gone then
		return
	end
	if studio then
		warn(("[Античит] в Studio наказания выключены. Было бы: %s — %s"):format(if ban then "бан" else "кик", reason))
		p.score, p.move = 0, 0
		return
	end
	p.gone = true
	local text = "Античит: " .. reason
	local id = player.UserId
	if ban and settings.Ban then
		local proof = table.concat(p.log, "; "):sub(1, 700)
		task.delay(rng:NextNumber(settings.BanDelay[1], settings.BanDelay[2]), function()
			local ok = pcall(function()
				Players:BanAsync({
					UserIds = { id },
					Duration = sentence(id),
					DisplayReason = "Нечестная игра",
					PrivateReason = `{reason} / очки {math.floor(p.score)} / {proof}`,
					ExcludeAltAccounts = false,
					ApplyToUniverse = true,
					ApplyDeviceBlock = true,
				})
			end)
			if not ok and player.Parent then
				player:Kick(text)
			end
		end)
	elseif settings.Kick then
		player:Kick(text)
	end
end

function AntiCheat.flag(player: Player, reason: string, points: number)
	if not settings.Enabled then
		return
	end
	local p = profile(player)
	-- Одинаковые мелкие подозрения подряд значат мало: так выглядит плохая связь
	local seen = p.kinds[reason] or 0
	p.kinds[reason] = seen + 1
	if points < 26 and seen >= 6 then
		points *= 0.5
	end
	p.score += points
	if MOVE[reason] then
		p.move = (p.move or 0) + points
	end
	table.insert(p.log, 1, reason)
	p.log[13] = nil
	warn(("[Античит] %s: %s, +%.1f, всего %.0f"):format(player.Name, reason, points, p.score))
	--[[
		Бан — только по твёрдой улике (приманка, подмена на клиенте, поддельный ответ) или когда
		сошлись три разных подозрения. По одному косвенному признаку, даже повторившемуся,
		игрока самое большее отключают от сервера, а сильных игроков не трогают вовсе.
	]]
	local kinds = 0
	for _ in p.kinds do
		kinds += 1
	end
	if points >= 40 then
		p.proof = true
	end
	if p.score >= settings.BanScore and (p.proof or kinds >= 3) then
		punish(player, p, true, reason)
	elseif p.score >= settings.KickScore and (p.proof or kinds >= 2 or p.score >= settings.BanScore) then
		punish(player, p, false, reason)
	end
end

-- Проверка аргументов ----------------------------------------------------

-- Время сервера — около 1,7 миллиарда секунд, поэтому потолок для чисел высокий,
-- а координаты проверяются отдельно и строже.
local function finite(n: any, limit: number?): boolean
	return type(n) == "number" and n == n and math.abs(n) < (limit or 1e12)
end
local function point(v: any): boolean
	return typeof(v) == "Vector3" and finite(v.X, 1e5) and finite(v.Y, 1e5) and finite(v.Z, 1e5)
end

local function valid(value: any, kind: string): boolean
	if kind:sub(-1) == "?" then
		if value == nil then
			return true
		end
		kind = kind:sub(1, -2)
	end
	if kind == "number" then
		return finite(value)
	elseif kind == "vector" then
		return point(value)
	elseif kind == "unit" then
		return point(value) and math.abs(value.Magnitude - 1) < 0.02
	elseif kind == "string" then
		return type(value) == "string" and #value <= 64
	elseif kind == "text" then -- набранное руками: кириллица занимает два байта на букву
		return type(value) == "string" and #value <= 400 and utf8.len(value) ~= nil
	elseif kind == "boolean" then
		return type(value) == "boolean"
	elseif kind == "table" then
		return type(value) == "table"
	end
	return false
end

-- Подписка на канал от клиента. spec: rate — сообщений в секунду, burst — запас, args — типы.
function AntiCheat.bind(name: string, spec: { rate: number, burst: number, args: { string } }, handler: (...any) -> ())
	Net.on(name, function(player: Player, ...)
		local p = profile(player)
		if p.gone then
			return
		end
		local now = os.clock()
		local bucket = p.buckets[name]
		if not bucket then
			bucket = { n = spec.burst, t = now }
			p.buckets[name] = bucket
		end
		bucket.n = math.min(spec.burst, bucket.n + (now - bucket.t) * spec.rate)
		bucket.t = now
		if bucket.n < 1 then
			AntiCheat.flag(player, "слишком частый " .. name, 0.6)
			return
		end
		bucket.n -= 1
		local args = table.pack(...)
		if args.n > #spec.args then
			AntiCheat.flag(player, "лишние аргументы " .. name, 15)
			return
		end
		for i, kind in spec.args do
			if not valid(args[i], kind) then
				AntiCheat.flag(player, "подделка аргументов " .. name, 15)
				return
			end
		end
		handler(player, ...)
	end)
end

-- Движение -----------------------------------------------------------------

-- Сервер сам переставил игрока: старые замеры больше не годятся
function AntiCheat.moved(player: Player, pos: Vector3)
	local p = profile(player)
	p.last = nil
	p.budget = 8
	p.air = 0
	p.safe = CFrame.new(pos + Vector3.new(0, 3.2, 0))
	p.graceUntil = os.clock() + 1
end

-- Сервер сам толкнул игрока: этот путь он не пробежал, а пролетел
function AntiCheat.nudge(player: Player, far: number)
	local p = profile(player)
	p.budget = (p.budget or 0) + far
	p.air = 0
end

local function setback(player: Player, p, root: BasePart)
	if (p.move or 0) >= settings.SetbackScore and p.safe then
		root.AssemblyLinearVelocity = Vector3.zero
		root.CFrame = p.safe
		p.last = nil
		p.budget = 6
		p.graceUntil = os.clock() + 0.6
		-- Тело игрока физически принадлежит клиенту: серверная запись в CFrame
		-- на своём игроке держится ровно до следующего кадра клиента. Возврат
		-- держится только если его сам клиент проглотит — отсюда канал Setback.
		Net.to(player, "Setback", p.safe)
	end
end

local FEET = { Vector3.zero, Vector3.new(1.2, 0, 0), Vector3.new(-1.2, 0, 0), Vector3.new(0, 0, 1.2), Vector3.new(0, 0, -1.2) }
local function grounded(pos: Vector3): boolean
	for _, off in FEET do
		if workspace:Raycast(pos + off, Vector3.new(0, -7, 0), solid) then
			return true
		end
	end
	return false
end

local function checkMotion(ent, now: number)
	local player = ent.player
	local root = ent.root
	local p = profile(player)
	local pos = root.Position
	--[[
		Тело двигает не его хозяин: бойца тащат на себе, или он падает физически
		после ранения. Сверять такие перемещения с шагами того, кого несут, нечего:
		под «скорость» и «телепорт» попадает как раз честный раненый, а setback
		обрывает и перетаскивание, и ragdoll — тело возвращается на последнее
		чистое место прямо на середине падения. Замер переставляем на текущую
		точку: когда телом снова начнут управлять, запас пойдёт от неё, а не от
		того, куда тело утащили.
	]]
	if ent.carrier or (ent.ragUntil or 0) > workspace:GetServerTimeNow() then
		p.last, p.lastAt = pos, now
		p.budget, p.air = 0, 0
		return
	end
	if (p.graceUntil or 0) > now or not p.last then
		p.last, p.lastAt = pos, now
		return
	end
	local dt = now - p.lastAt
	local delta = pos - p.last
	local flat = Vector3.new(delta.X, 0, delta.Z).Magnitude
	p.last, p.lastAt = pos, now

	local slot = ent.inv[ent.slot]
	local def = slot and Weapons.get(slot.id)
	local vest = Weapons.vest(ent.vest)
	local weight = (if def then def.Weight else 1) * (if vest then vest.Weight else 1)
	local top = math.max(Vitals.speed(ent.char, weight, { sprint = true }), 4)
	-- при плохой связи движение приходит рывками: запас растёт вместе с задержкой
	local lag = math.clamp(player:GetNetworkPing() * 4, 0, 2)
	p.budget = math.min(p.budget + top * 1.22 * dt, top * (1.3 + lag) + 4) - flat
	local clean = true
	if p.budget < -5 then
		AntiCheat.flag(player, if flat > 25 then "телепорт" else "скорость", if flat > 25 then 18 else 7)
		p.budget = 0
		clean = false
		setback(player, p, root)
	end
	if delta.Y / math.max(dt, 0.05) > 48 then
		AntiCheat.flag(player, "рывок вверх", 8)
		clean = false
		setback(player, p, root)
	end

	-- Полёт: под ногами пусто, а боец не падает. Лучей пять: на краю мостика
	-- центр тела висит в воздухе, и это не чит
	if grounded(pos) then
		p.air = 0
	else
		p.air += dt
		if p.air > 1.3 and delta.Y > -1 * dt * 10 then
			AntiCheat.flag(player, "полёт", 9)
			clean = false
			p.air = 0.6
			setback(player, p, root)
		end
	end

	-- Под ногами кончилась карта: пролом, яма или неудачная точка высадки.
	-- Ждать, пока боец уйдёт в пустоту и раунд сломается, нельзя — его вернём
	-- на последнее чистое место, а если такого нет, на место высадки.
	if p.air > 1.1 then
		-- луч из-под бедра, а не из центра тела: из своего же бойца его не видно
		local deep = workspace:Raycast(pos + Vector3.new(1.2, 0, 0), Vector3.new(0, -620, 0), solid)
		local gap = if deep then pos.Y - (deep :: RaycastResult).Position.Y else 999
		local home = ent.home :: CFrame?
		-- Пустота под ногами: луч не находит пол вовсе, или пол ниже больше
		-- чем на 90 студа (дальше не падает даже крыша самого высокого
		-- корпуса), или боец ушёл под своё место высадки и под ним тоже
		-- пусто. Провалиться на второй этаж честному падению не даём: там
		-- пол находится сразу под ногами.
		local under = home ~= nil and pos.Y < (home :: CFrame).Y - 12
		if (not deep or gap > 90 or (under and gap > 40) or pos.Y < -240) and (p.safe or home) then
			local back = if p.safe then (p.safe :: CFrame) else (home :: CFrame)
			root.CFrame = back
			root.AssemblyLinearVelocity = Vector3.zero
			root.AssemblyAngularVelocity = Vector3.zero
			AntiCheat.moved(player, back.Position)
			p.air = 0
			Net.to(player, "Setback", back)
			return
		end
	end

	-- Внутри стены честный боец не бывает
	if #workspace:GetPartBoundsInBox(CFrame.new(pos), Vector3.new(0.5, 0.8, 0.5), inside) > 0 then
		p.clip = (p.clip or 0) + 1
		if p.clip >= 3 then
			AntiCheat.flag(player, "сквозь стену", 8)
			clean = false
			p.clip = 1
			setback(player, p, root)
		end
	else
		p.clip = 0
	end
	if clean and p.air == 0 and (p.clip or 0) == 0 then
		p.safe = root.CFrame
	end
end

-- Выстрелы -----------------------------------------------------------------

-- Клиент сообщает, куда смотрит, 20 раз в секунду: по этим замерам ловим рывки прицела
function AntiCheat.looked(player: Player, dir: Vector3)
	local p = profile(player)
	table.insert(p.look, { t = os.clock(), dir = dir })
	if #p.look > 12 then
		table.remove(p.look, 1)
	end
end

function AntiCheat.shot(ent, origin: Vector3, dir: Vector3, sentAt: number): boolean
	local player = ent.player
	local p = profile(player)
	local now = workspace:GetServerTimeNow()
	local age = now - sentAt
	if age < -0.1 or age > 1 then
		AntiCheat.flag(player, "время выстрела", 4)
		return false
	end
	if sentAt < p.lastShot then
		AntiCheat.flag(player, "повтор выстрела", 3)
		return false
	end
	p.lastShot = sentAt

	local root = ent.root
	local eye = Pose.eyeAt(root, ent.crouchK, ent.downK, ent.leanK) -- с наклоном: из-за угла стреляют честно
	local speed = root.AssemblyLinearVelocity.Magnitude
	local allowed = 3.4 + math.min(speed, 30) * (0.18 + player:GetNetworkPing())
	if (origin - eye).Magnitude > allowed then
		AntiCheat.flag(player, "выстрел не из головы", 5)
		return false
	end
	if workspace:Raycast(eye, origin - eye, solid) then
		return false -- точка выстрела за стеной
	end

	local last = p.look[#p.look]
	if last and os.clock() - last.t < 0.25 then
		local angle = math.deg(math.acos(math.clamp(last.dir:Dot(dir), -1, 1)))
		if angle > 70 then
			AntiCheat.flag(player, "выстрел мимо взгляда", 4)
		end
	end
	p.shots += 1
	return true
end

function AntiCheat.hit(player: Player, zone: string, killed: boolean)
	local p = profile(player)
	p.hits += 1
	if zone == "Head" then
		p.heads += 1
	end
	-- Рывок больше 40° за десятую секунды с попаданием в голову
	local n = #p.look
	if zone == "Head" and n >= 3 then
		local now = os.clock()
		local before = nil
		for i = n, 1, -1 do
			if now - p.look[i].t > 0.12 then
				before = p.look[i]
				break
			end
		end
		if before then
			local angle = math.deg(math.acos(math.clamp(before.dir:Dot(p.look[n].dir), -1, 1)))
			if angle > 50 then
				p.snaps += 1
				if p.snaps >= 7 then
					AntiCheat.flag(player, "рывки прицела в голову", 26)
					p.snaps = 1
				end
			end
		end
	end
	if p.shots >= 60 then
		if p.hits / p.shots > 0.82 and p.heads / math.max(1, p.hits) > 0.7 then
			AntiCheat.flag(player, "нечеловеческая точность", 34)
		end
		p.shots, p.hits, p.heads = 0, 0, 0
		p.snaps = math.max(0, p.snaps - 1)
	end
end

-- Слежка сквозь стену ---------------------------------------------------------

local TRACE_ANGLE = math.cos(math.rad(2.2))
local function checkTrace(ent, now: number, dt: number)
	local p = profile(ent.player)
	local last = p.look[#p.look]
	if not last or now - last.t > 0.3 or type(ent.drone) == "table" then
		return
	end
	local eye = ent.root.Position + Pose.eye(ent.crouchK, ent.downK)
	local caught = false
	for _, foe in ent.hall.living() do
		if foe.team ~= ent.team and foe.root and now - (foe.shotAt or 0) > 3 then
			local to = foe.root.Position - eye
			local dist = to.Magnitude
			local dir = to.Unit
			local dot = dir:Dot(last.dir)
			if dist > 36 and dist < 260 and dot > 0.86 then
				if not workspace:Raycast(eye, to * 0.97, solid) then
					p.saw[foe] = now -- видел сам: ещё несколько секунд честно помнит, куда тот побежал
				elseif dot > TRACE_ANGLE and now - (p.saw[foe] or -99) > 5 then
					local v = foe.root.AssemblyLinearVelocity
					caught = caught or (v - dir * v:Dot(dir)).Magnitude > 6
				end
			end
		end
	end
	-- случайно навестись на бегущего за стеной можно на миг, но не на секунды подряд
	p.trace = math.max(0, p.trace + (if caught then dt else -dt * 0.3))
	if p.trace > 3.4 then
		p.trace = 0.8
		AntiCheat.flag(ent.player, "ведёт врага сквозь стену", 22)
	end
end

-- Память между серверами -------------------------------------------------------

local memory: any = nil
pcall(function()
	memory = game:GetService("DataStoreService"):GetDataStore("TochkaTrust_v1")
end)

local function recallScore(player: Player)
	local ok, row = pcall(function()
		return memory:GetAsync("t" .. player.UserId)
	end)
	if ok and type(row) == "table" and type(row.score) == "number" and player.Parent then
		local days = (os.time() - (row.at or 0)) / 86400
		profile(player).score += math.clamp(row.score, 0, settings.KickScore * 0.5) * math.max(0, 1 - days / 7)
	end
end

local function rememberScore(player: Player, p)
	if p and p.worst > settings.SetbackScore then
		pcall(function()
			memory:SetAsync("t" .. player.UserId, { score = math.floor(p.worst), at = os.time(), log = p.log })
		end)
	end
end

-- Пульс ----------------------------------------------------------------------

local SELF_CHECK = {
	[1] = { "подмена скорости на клиенте", 18 },
	[2] = { "подмена гравитации", 22 },
	[4] = { "подсветка врагов сквозь стены", 45 },
	[8] = { "увеличенные хитбоксы", 45 },
}

local function pulse(player: Player, now: number)
	local p = profile(player)
	if p.nonce and now - p.pulseAt > 12 then
		p.missed += 1
		p.nonce = nil
		if p.missed >= 3 then
			AntiCheat.flag(player, "клиент не отвечает на проверку", 60)
			p.missed = 1
		end
	end
	if not p.nonce and now - (p.pulseAt or now - 100) > 8 then
		p.nonce = rng:NextInteger(1, 2 ^ 31 - 1)
		p.pulseAt = now
		Net.to(player, "Pulse", p.nonce)
	end
end

function AntiCheat.start()
	for _, name in Net.Honeypots do
		Net.on(name, function(player)
			AntiCheat.flag(player, "вызвал приманку " .. name, settings.BanScore)
		end)
	end
	AntiCheat.bind("Pulse", { rate = 0.5, burst = 4, args = { "number", "number" } }, function(player, reply, mask)
		local p = profile(player)
		if not p.nonce then
			return
		end
		if reply ~= answer(p.nonce, player.UserId) then
			AntiCheat.flag(player, "неверный ответ на проверку", 40)
		else
			p.missed = 0
		end
		p.nonce = nil
		for bit, info in SELF_CHECK do
			if bit32.band(mask, bit) ~= 0 then
				AntiCheat.flag(player, info[1], info[2])
			end
		end
	end)
	Players.PlayerRemoving:Connect(function(player)
		local p = profiles[player]
		profiles[player] = nil
		if memory and not studio then
			task.spawn(rememberScore, player, p)
		end
	end)
	if memory and not studio then
		Players.PlayerAdded:Connect(recallScore)
		for _, player in Players:GetPlayers() do
			task.spawn(recallScore, player)
		end
	end
	task.spawn(function()
		local before = os.clock()
		while true do
			task.wait(0.2)
			local now = os.clock()
			if now - before > 0.6 then -- сервер запнулся: замеры врут у всех сразу
				for _, p in profiles do
					p.last = nil
				end
			end
			before = now
			for _, ent in AntiCheat.everyone() do
				if ent.player and ent.player.Parent then
					local p = profile(ent.player)
					p.worst = math.max(p.worst, p.score)
					p.score = math.max(0, p.score - settings.Decay * 0.2)
					p.move = math.max(0, (p.move or 0) - settings.Decay * 0.2)
					if settings.Enabled then
						if ent.alive and ent.root and not ent.carrier then
							checkMotion(ent, now)
							checkTrace(ent, now, 0.2)
						else
							p.last = nil
						end
						pulse(ent.player, now)
					end
				end
			end
		end
	end)
end

return AntiCheat
