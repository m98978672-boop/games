--[[
	Урон и состояние бойца: броня, ранения по зонам, падение, кровопотеря, страх, смерть.
	Все решения принимает сервер. Клиенты получают только события для картинки и звука.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Signal = require(Shared.Signal)
local Vitals = require(Shared.Vitals)
local Weapons = require(Shared.Weapons)
local Entities = require(script.Parent.Entities)
local Smash = require(script.Parent.Smash)

local Damage = {}
Damage.Died = Signal.new() -- (ent, info)
Damage.Hit = Signal.new() -- (attacker, ent, info)
Damage.Active = false -- урон проходит только во время раунда

-- Уронить оружие погибшего. Подставляет Match, чтобы модули не ссылались друг на друга по кругу
Damage.drop = function(_ent): boolean
	return false
end

-- Смертельный урон, после которого боец ещё может выжить. Подставляет Care
Damage.save = function(_ent, _info, _overkill: number): boolean
	return false
end

local rng = Random.new()

local function setStress(ent, value: number)
	value = math.clamp(value, 0, 1)
	if math.abs(value - (ent.sentStress or -1)) > 0.02 then
		ent.sentStress = value
		if ent.char then
			ent.char:SetAttribute("Stress", math.round(value * 100) / 100)
		end
	end
	ent.stress = value
end

-- Напугать: свист пули, взрыв, гибель товарища рядом
function Damage.scare(ent, amount: number)
	if ent.alive then
		ent.calmAt = os.clock() + 2.5
		setStress(ent, ent.stress + amount * (if amount > 0 then ent.nerve else 1))
	end
end

-- Перевязка: здоровье, кровь и часть ранений
function Damage.treat(ent, hp: number, keep: number)
	ent.hp, ent.bleed = hp, 0
	for zone, value in ent.wounds do
		ent.wounds[zone] = value * keep
		if ent.char then
			ent.char:SetAttribute(zone, math.round(value * keep * 100) / 100)
		end
	end
	if ent.char then
		ent.char:SetAttribute("HP", math.ceil(hp))
	end
end

-- Ноги больше не держат: до конца раунда только ползком
local function cripple(ent, zone: string, chance: number)
	if ent.crawl or rng:NextNumber() > chance then
		return
	end
	ent.crawl = true
	for _, leg in if zone == "Chest" then { "LegL", "LegR" } else { zone } do
		ent.wounds[leg] = 1
		if ent.char then
			ent.char:SetAttribute(leg, 1)
		end
	end
	if ent.char then
		ent.char:SetAttribute("Crawl", true)
	end
end

local function wound(ent, zone: string, amount: number)
	local value = math.min(1, (ent.wounds[zone] or 0) + amount / 45)
	ent.wounds[zone] = value
	if ent.char then
		ent.char:SetAttribute(zone, math.round(value * 100) / 100)
	end
end

local function knockDown(ent, chance: number)
	local now = os.clock()
	if now < ent.nextFall or rng:NextNumber() > chance then
		return
	end
	local len = rng:NextNumber(1.6, 2.5)
	ent.nextFall = now + len + 5
	ent.downUntil = now + len
	if ent.char then
		ent.char:SetAttribute("DownUntil", workspace:GetServerTimeNow() + len)
	end
end

-- Какие детали отстегнутся. Голова не отрывается: вместо неё слетает шлем.
local LIMBS = { "LeftLowerArm", "RightLowerArm", "LeftUpperArm", "RightUpperArm", "LeftLowerLeg", "RightLowerLeg", "LeftUpperLeg", "RightUpperLeg" }
local function detach(info, overkill: number): { string }
	local out = {}
	if not Config.Gore.Detach then
		return out
	end
	if info.cause == "Blast" then
		for _ = 1, rng:NextInteger(1, 3) do
			local limb = LIMBS[rng:NextInteger(1, #LIMBS)]
			if not table.find(out, limb) then
				table.insert(out, limb)
			end
		end
	elseif info.def and info.part then
		local limb = info.part:gsub("Hand", "LowerArm"):gsub("Foot", "LowerLeg")
		if table.find(LIMBS, limb) and (info.def.Damage >= 48 or overkill > 14 or rng:NextNumber() < 0.3) then
			table.insert(out, limb)
		end
		if info.zone == "Head" and Config.Gore.DetachHead and info.def.Damage >= 70 then
			table.insert(out, "Head")
		end
	end
	return out
end

local function die(ent, info, overkill: number)
	ent.alive = false
	ent.hp = 0
	ent.deaths += 1
	local killer = info.attacker
	if killer and killer ~= ent then
		killer.kills += 1
		if info.zone == "Head" then
			killer.heads += 1
		end
		Entities.pay(killer, Config.Match.KillMoney)
		Entities.sync(killer)
	end
	-- помощник — тот, кто снял хотя бы 40 здоровья
	local helper, most = nil, 40
	for other, dealt in ent.hurtBy do
		if other ~= killer and dealt > most then
			helper, most = other, dealt
		end
	end
	if helper then
		helper.assists += 1
		Entities.sync(helper)
	end
	Entities.sync(ent)

	local char = ent.char
	if char then
		char:SetAttribute("HP", 0)
		char:SetAttribute("ReloadAt", 0)
	end
	info.dropped = Damage.drop(ent)
	Net.all("Death", char, {
		eid = ent.id,
		dropped = info.dropped,
		dir = info.dir or Vector3.new(0, 0, 0),
		power = math.clamp((info.raw or 30) / 30, 0.6, 5) * (if info.cause == "Blast" then 3 else 1),
		part = info.part or "UpperTorso",
		pos = info.pos,
		off = detach(info, overkill),
		helmet = info.zone == "Head" or info.cause == "Blast",
	})
	Net.all("Feed", {
		killer = if killer and killer ~= ent then killer.name else nil,
		killerTeam = killer and killer.team,
		helper = helper and helper.name,
		victim = ent.name,
		victimTeam = ent.team,
		weapon = if info.def then info.def.Id else info.cause,
		head = info.zone == "Head",
		wall = info.through == true,
		killerId = killer and killer.id,
		victimId = ent.id,
	})
	for _, mate in Entities.living(ent.team) do
		if mate.root and ent.root and (mate.root.Position - ent.root.Position).Magnitude < 45 then
			Damage.scare(mate, 0.22)
		end
	end
	Damage.Died:Fire(ent, info)
end

--[[
	info: amount, zone, touched, part, attacker, def, cause ("Bullet"/"Blast"/"Bleed"/"Void"),
	      dir, pos, through
]]
function Damage.apply(ent, info)
	if not ent.alive or not Damage.Active then
		return
	end
	local zone = info.zone or "Chest"
	local vest = Weapons.vest(ent.vest)
	local mult = if info.cause == "Bullet" then Vitals.Damage[zone] or 1 else 1
	local armored = false

	if zone == "Head" and vest and vest.Helmet and ent.armor > 0 and info.cause == "Bullet" then
		mult = 2.1
		armored = true
	end
	local amount = info.amount * mult
	info.raw = amount
	if vest and ent.armor > 0 and (zone == "Chest" or zone == "Stomach") and info.cause ~= "Bleed" then
		local pen = info.def and info.def.Pen or 0.5
		local eaten = amount * vest.Absorb * math.clamp(1 - pen * 0.13, 0.5, 1)
		amount -= eaten
		ent.armor = math.max(0, ent.armor - eaten)
		armored = true
	elseif armored then
		ent.armor = math.max(0, ent.armor - amount * 0.2)
	end

	ent.hp -= amount
	local now = os.clock()
	-- упал, но жив: дальше его судьба в руках товарищей
	local fell = ent.hp <= 0 and Damage.save(ent, info, -ent.hp)
	if info.attacker and info.attacker ~= ent then
		ent.hurtBy[info.attacker] = (ent.hurtBy[info.attacker] or 0) + amount
	end
	local char = ent.char
	if char then
		char:SetAttribute("HP", math.max(0, math.ceil(ent.hp)))
		char:SetAttribute("Armor", math.floor(ent.armor))
	end

	if info.cause ~= "Bleed" then
		ent.lastHurt = now
		wound(ent, zone, amount)
		-- рука, через которую пуля вошла в корпус, тоже ранена
		if info.touched then
			for other in info.touched do
				if other ~= zone and Vitals.Damage[other] < 1 then
					wound(ent, other, amount * 0.35)
				end
			end
		end
		ent.bleed = if ent.out then 0 else math.min(26, ent.bleed + amount * 0.13)
		Damage.scare(ent, 0.16 + amount / 160)
		if ent.hp > 0 and amount >= (if info.cause == "Blast" then 1 else 0.55) * Config.Care.CrawlDamage then
			if info.cause == "Blast" then
				cripple(ent, "Chest", 0.55)
			elseif zone == "LegL" or zone == "LegR" then
				cripple(ent, zone, if amount >= Config.Care.CrawlDamage then 0.6 else 0.2)
			end
		end
		if ent.out then
			-- и так лежит
		elseif zone == "LegL" or zone == "LegR" then
			knockDown(ent, 0.3 + amount / 70)
		elseif info.cause == "Blast" and amount > 30 then
			knockDown(ent, 0.8)
		elseif amount > 60 then
			knockDown(ent, 0.4)
		end
	end

	local killed = ent.hp <= 0
	if info.cause == "Bullet" or info.cause == "Blast" then
		Net.all("BodyHit", char, info.part or "UpperTorso", zone, info.pos, info.dir, math.round(amount), killed, armored)
	end
	if ent.player then
		Net.to(ent.player, "Hurt", zone, math.round(amount), info.dir, info.cause)
	end
	local attacker = info.attacker
	if attacker and attacker ~= ent then
		if attacker.player and info.cause ~= "Bleed" then
			Net.to(attacker.player, "Confirm", zone, killed, armored)
		end
		Damage.Hit:Fire(attacker, ent, info)
	end
	if killed then
		if info.cause == "Bleed" then
			info.attacker = ent.lastAttacker
			info.def = ent.lastDef
		end
		die(ent, info, -ent.hp)
	elseif attacker and (fell or not ent.out or info.def) then
		ent.lastAttacker = attacker
		ent.lastDef = info.def
	end
end

local sight = RaycastParams.new()
sight.FilterType = Enum.RaycastFilterType.Exclude

-- def передаёт граната: она не ранит своих и не достаёт за стену
function Damage.blast(pos: Vector3, radius: number, amount: number, attacker, def)
	sight.FilterDescendantsInstances = { workspace:FindFirstChild("Characters") :: Instance }
	Net.all("Blast", pos, radius, if def then "Nade" else "Bomb")
	Smash.blast(pos, if def then radius * 0.8 else radius)
	for _, ent in table.clone(Entities.list) do
		local root = ent.root
		if ent.alive and root then
			local delta = root.Position - pos
			local dist = delta.Magnitude
			if def and not Config.Match.FriendlyFire and attacker and ent ~= attacker and ent.team == attacker.team then
				if dist < radius then
					Damage.scare(ent, 0.3)
				end
			elseif dist < radius then
				local k = 1 - dist / radius
				local hidden = workspace:Raycast(pos + Vector3.new(0, 2, 0), delta - Vector3.new(0, 2, 0), sight)
				if def then -- осколкам нужна прямая: грудь, голова или ноги на виду
					hidden = workspace:Raycast(pos, delta, sight)
						and workspace:Raycast(pos, delta + Vector3.new(0, 1.7, 0), sight)
						and workspace:Raycast(pos, delta - Vector3.new(0, 1.8, 0), sight)
				end
				Damage.scare(ent, 0.8 * k + 0.2)
				Damage.apply(ent, {
					amount = amount * k * k * (if hidden then (if def then 0.05 else 0.4) else 1),
					def = def,
					zone = "Chest",
					part = "UpperTorso",
					cause = "Blast",
					attacker = attacker,
					dir = (delta + Vector3.new(0, 4, 0)).Unit,
					pos = root.Position,
				})
			elseif dist < radius * 2.5 then
				Damage.scare(ent, 0.3)
			end
		end
	end
end

-- Кровопотеря, испуг, вставание после падения. Вызывается каждый кадр.
function Damage.step(dt: number)
	local now = os.clock()
	for _, ent in table.clone(Entities.list) do
		if ent.alive then
			ent.crouchK += ((if ent.state.crouch then 1 else 0) - ent.crouchK) * math.min(1, dt * 10)
			ent.downK += ((if ent.out or ent.crawl then 2 elseif now < ent.downUntil then 1 else 0) - ent.downK) * math.min(1, dt * 7)
			if ent.root and ent.root.Position.Y < -80 then
				Damage.apply(ent, { amount = 1000, cause = "Void", zone = "Chest" })
				continue
			end
			local rest = (100 - ent.hp) / 100 * 0.42
			if now > ent.calmAt and ent.stress > rest then
				setStress(ent, math.max(rest, ent.stress - dt * 0.075))
			elseif ent.stress < rest then
				setStress(ent, rest)
			end
			if ent.bleed > 0 and not ent.out and now - ent.lastHurt > 0.6 then
				ent.bleedTick = (ent.bleedTick or 0) + dt
				if ent.bleedTick >= 1 then
					ent.bleedTick = 0
					local lost = math.min(ent.bleed, 1.4)
					ent.bleed -= lost
					Damage.apply(ent, { amount = lost, cause = "Bleed", zone = "Chest" })
				end
			end
		end
	end
end

return Damage
