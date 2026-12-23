-- Оружие в руках: патроны, темп стрельбы, перезарядка, закупка. Всё считает сервер.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Rig = require(Shared.Rig)
local Weapons = require(Shared.Weapons)
local Vitals = require(Shared.Vitals)
local Ballistics = require(Shared.Ballistics)
local Entities = require(script.Parent.Entities)
local Fighter = require(script.Parent.Fighter)
local Bullets = require(script.Parent.Bullets)
local AntiCheat = require(script.Parent.AntiCheat)

local Arsenal = {}
Arsenal.canFire = false
Arsenal.dropped = function(_ent, _item) end -- подставляет Match
Arsenal.canBuy = function(_ent): boolean
	return false
end

local function item(id: string)
	local def = Weapons.get(id)
	return {
		id = id,
		mag = def.Mag,
		reserve = def.Reserve,
		optic = (def.Optic and def.Optic.Default) == true,
		fresh = true,
	}
end

function Arsenal.current(ent): (any, any)
	local w = ent.inv[ent.slot]
	return w, w and Weapons.get(w.id)
end

-- После гибели остаётся только табельный пистолет
function Arsenal.reset(ent)
	ent.inv = { [2] = item(Weapons.Default[ent.team]) }
	ent.vest = nil
	ent.armor = 0
	ent.slot = 2
end

function Arsenal.refill(ent)
	for slot = 1, 2 do
		local w = ent.inv[slot]
		if w then
			local def = Weapons.get(w.id)
			w.mag, w.reserve, w.fresh = def.Mag, def.Reserve, true
		end
	end
	ent.inv[3] = nil
	ent.blindUntil = 0
	local vest = Weapons.vest(ent.vest)
	ent.armor = if vest then vest.Armor else 0
	ent.shotBudget, ent.shotAt, ent.heat = 1, 0, 0
end

function Arsenal.sync(ent)
	if not ent.player then
		return
	end
	local slots = {}
	for i = 1, 6 do
		local w = ent.inv[i]
		slots[i] = if w then { id = w.id, mag = w.mag, reserve = w.reserve, optic = w.optic, fresh = w.fresh } else false
	end
	Net.to(ent.player, "Inventory", {
		slot = ent.slot,
		slots = slots,
		vest = ent.vest,
		money = ent.money,
	})
end

local function stopReload(ent)
	ent.reload = nil
	if ent.char then
		ent.char:SetAttribute("ReloadAt", 0)
	end
end

function Arsenal.equip(ent, slot: number, quiet: boolean?)
	local w = ent.inv[slot]
	if not w or not ent.char then
		return
	end
	stopReload(ent)
	ent.slot = slot
	local def = Weapons.get(w.id)
	local heavy = 1 + (1 - def.Weight) * 1.6
	ent.readyAt = os.clock() + (if w.fresh then 1.15 else 0.55) * heavy * 0.75
	Fighter.hold(ent, w.id, if w.optic and def.Optic then def.Optic.Kind else nil)
	ent.char:SetAttribute("Bomb", ent.inv[3] ~= nil)
	if not quiet then
		Arsenal.sync(ent)
	end
	w.fresh = false
end

-- Лучшее из того, что есть
function Arsenal.best(ent)
	Arsenal.equip(ent, if ent.inv[1] then 1 else 2)
end

function Arsenal.reload(ent): boolean
	local w, def = Arsenal.current(ent)
	if not ent.alive or not w or def.Class == "Bomb" or def.Class == "Grenade" or ent.reload or w.mag >= def.Mag or w.reserve <= 0 then
		return false
	end
	local empty = w.mag == 0
	local arms = math.max(ent.wounds.ArmL or 0, ent.wounds.ArmR or 0)
	-- Страшно, ранена рука или только что попали — руки действуют нервно
	local nervous = ent.stress > 0.42 or arms > 0.35 or os.clock() - ent.lastHurt < 4
	local len = def.Reload[if empty then 2 else 1] * Vitals.reload(ent.char) * (if nervous then 1.1 else 1)
	local token = {}
	ent.reload = token
	local char = ent.char
	char:SetAttribute("ReloadLen", len)
	char:SetAttribute("ReloadEmpty", empty)
	char:SetAttribute("ReloadNervous", nervous)
	char:SetAttribute("ReloadAt", workspace:GetServerTimeNow())
	task.delay(len, function()
		if ent.reload ~= token or not ent.alive then
			return
		end
		local take = math.min(def.Mag - w.mag, w.reserve)
		w.mag += take
		w.reserve -= take
		stopReload(ent)
		Arsenal.sync(ent)
	end)
	return true
end

-- Сколько выстрелов можно «накопить» из-за неровной сети
local function burstCap(def): number
	if def.Rpm < 120 then
		return 1.1
	elseif def.Rpm < 420 then
		return 1.4
	end
	return 2.2
end

function Arsenal.fire(ent, origin: Vector3, look: Vector3, sentAt: number, seed: number, aiming: boolean): boolean
	local w, def = Arsenal.current(ent)
	local now = os.clock()
	if not Arsenal.canFire or not ent.alive or not w or def.Class == "Bomb" or def.Class == "Grenade" then
		return false
	end
	if ent.reload or w.mag <= 0 or now < ent.readyAt or ent.using then
		return false
	end
	local gap = 60 / def.Rpm
	local since = now - (ent.shotAt or 0)
	local budget = math.min(burstCap(def), (ent.shotBudget or 1) + since / gap)
	if budget < 0.88 then
		if ent.player then
			AntiCheat.flag(ent.player, "темп стрельбы", 1.6)
		end
		return false
	end
	ent.shotBudget = budget - 1
	ent.shotAt = now
	ent.heat = math.clamp((ent.heat or 0) - since * 1.6, 0, 1)
	w.mag -= 1

	local root = ent.root
	local vel = root.AssemblyLinearVelocity
	local aimed = aiming and (ent.state.aim or now - (ent.aimAt or 0) < 0.35)
	local cone = Vitals.cone(ent.char, def, aimed, Vector3.new(vel.X, 0, vel.Z).Magnitude, ent.state.crouch, math.abs(vel.Y) > 6, ent.heat)
	ent.heat = math.min(1, ent.heat + 0.13)
	local dir = Ballistics.spread(look, cone, seed)

	Net.except(ent.player, "Shot", ent.char, def.Id, origin, dir, seed)
	Bullets.fire(ent, def, origin, dir, sentAt, seed)
	return true
end

function Arsenal.buy(ent, id: string): (boolean, string?)
	local def = Weapons.any(id)
	if not def or def.Team ~= ent.team or def.Class == "Bomb" then
		if ent.player then
			AntiCheat.flag(ent.player, "покупка чужого оружия", 20)
		end
		return false, "Недоступно"
	end
	if not ent.alive or not Arsenal.canBuy(ent) then
		return false, "Закупка закрыта"
	end
	if ent.money < def.Price then
		return false, "Не хватает денег"
	end
	if def.IsVest then
		if ent.vest == id and ent.armor >= def.Armor then
			return false, "Уже надет"
		end
		ent.vest = id
		ent.armor = def.Armor
		Rig.dress(ent.char, ent.team, id, ent.seed)
		for _, part in ent.char:GetChildren() do
			if part:GetAttribute("Gear") then
				part.CollisionGroup = "Characters"
			end
		end
		ent.char:SetAttribute("Armor", ent.armor)
	elseif def.Class == "Grenade" then
		local have = ent.inv[def.Slot]
		if have and have.id == id and have.mag >= def.Carry then
			return false, "Больше не унести"
		end
		if have and have.id == id then
			have.mag += 1
		else
			ent.inv[def.Slot] = item(id)
		end
	else
		local slot = if Weapons.isPistol(def) then 2 else 1
		if ent.inv[slot] and ent.inv[slot].id == id then
			return false, "Уже в руках"
		end
		if ent.inv[slot] and ent.inv[slot].id ~= Weapons.Default[ent.team] then
			Arsenal.dropped(ent, ent.inv[slot]) -- старое достанется товарищу
		end
		ent.inv[slot] = item(id)
		Arsenal.equip(ent, slot, true)
	end
	Entities.pay(ent, -def.Price)
	Arsenal.sync(ent)
	return true
end

-- T: снять или поставить оптику, дальше целимся по мушке
function Arsenal.toggleOptic(ent)
	local w, def = Arsenal.current(ent)
	if ent.alive and w and def.Optic and not ent.reload and os.clock() >= ent.readyAt then
		w.optic = not w.optic
		ent.readyAt = math.max(ent.readyAt, os.clock() + 0.85) -- руки заняты креплением
		Arsenal.sync(ent)
		local on = w.optic
		task.delay(if on then 0.5 else 0.3, function() -- прицел появляется, когда рука его поставила
			if ent.alive and ent.inv[ent.slot] == w and w.optic == on then
				Fighter.hold(ent, w.id, if on then def.Optic.Kind else nil)
			end
		end)
	end
end

-- Боты закупаются сами
function Arsenal.botBuy(ent)
	local order = Weapons.Order[ent.team]
	local function try(cat, filter)
		local pool = {}
		for _, id in order[cat] do
			local def = Weapons.any(id)
			if def.Price <= ent.money and def.Price > 0 and (not filter or filter(def)) then
				table.insert(pool, id)
			end
		end
		if #pool > 0 then
			Arsenal.buy(ent, pool[math.random(1, #pool)])
			return true
		end
		return false
	end
	if not ent.inv[1] then
		local roll = math.random()
		local cats = if roll < 0.5 then { 2, 1, 3 } elseif roll < 0.7 then { 1, 2 } elseif roll < 0.86 then { 3, 2, 1 } else { 4, 2, 1 }
		for _, cat in cats do
			if try(cat, function(def)
				return def.Class ~= "Pistol"
			end) then
				break
			end
		end
	end
	if ent.armor < 30 then
		try(5)
	end
	for _, id in order[6] do -- гранаты на сдачу
		if math.random() < 0.38 and ent.money > Weapons.get(id).Price then
			Arsenal.buy(ent, id)
		end
	end
	Arsenal.best(ent)
end

return Arsenal
