-- Оружие в руках: патроны, темп стрельбы, перезарядка, закупка. Всё считает сервер.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Net = require(Shared.Net)
local Rig = require(Shared.Rig)
local Weapons = require(Shared.Weapons)
local Maps = require(Shared.Maps)
local Classes = require(Shared.Classes)
local Config = require(Shared.Config)
local Vitals = require(Shared.Vitals)
local Ballistics = require(Shared.Ballistics)
local Entities = require(script.Parent.Entities)
local Armor = require(script.Parent.Armor)
local Trauma = require(script.Parent.Trauma)
local Fighter = require(script.Parent.Fighter)
local Bullets = require(script.Parent.Bullets)
local AntiCheat = require(script.Parent.Parent.AntiCheat)

local Arsenal = {}
Arsenal.canFire = false
Arsenal.dropped = function(_ent, _item) end -- подставляет Match
Arsenal.reclaim = function(_item): boolean -- забрать с земли брошенное при покупке, подставляет Match
	return false
end
Arsenal.canBuy = function(_ent): boolean
	return false
end

Arsenal.skinOf = function(_ent, _id: string): string?
	return nil
end

local function item(id: string, ent)
	local def = Weapons.get(id)
	return {
		skin = Arsenal.skinOf(ent, id),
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
	ent.inv = { [2] = item(Weapons.Default[ent.team], ent) }
	ent.vest = nil
	Armor.fresh(ent)
	ent.bandages = 0
	ent.kit = nil
	ent.bought = {}
	ent.slot = 2
end

-- Штурмовик носит больше патронов
function Arsenal.reserve(ent, def): number
	return if ent.class == "Assault" then math.floor(def.Reserve * Classes.Assault.Ammo) else def.Reserve
end

function Arsenal.refill(ent)
	for slot = 1, 2 do
		local w = ent.inv[slot]
		if w then
			local def = Weapons.get(w.id)
			w.skin = w.skin or Arsenal.skinOf(ent, w.id)
			w.mag, w.reserve, w.fresh, w.jam = def.Mag, Arsenal.reserve(ent, def), true, nil
		end
	end
	if ent.class == "Medic" then
		ent.bandages = math.max(ent.bandages, Classes.Medic.Start)
	end
	ent.inv[3], ent.inv[7] = nil, nil
	if ent.class == "Demo" then -- телефон подрывника звонит на тротил, а не на грудь
		ent.inv[7] = { id = "PHONE", mag = 0, reserve = 0, optic = false, fresh = false }
	end
	if ent.class == "Kamikaze" and Config.Kamikaze.On then
		ent.inv[7] = { id = "PHONE", mag = 0, reserve = 0, optic = false, fresh = false }
		ent.bandages = math.max(ent.bandages, 1)
		if not ent.inv[1] then -- автомат ему достаётся даром
			local id = if ent.team == "T" then "AKM" else "M4"
			ent.inv[1] = item(id, ent)
			ent.inv[1].reserve = Weapons.get(id).Reserve
		end
	end
	-- свой панцирь «Камикадзе» получает каждый раунд; сменил класс — снял
	if ent.class == "Kamikaze" and Config.Kamikaze.On then
		ent.vest = "SUIT"
	elseif ent.vest == "SUIT" then
		ent.vest = nil
	end
	ent.bought = {}
	ent.blindUntil = 0
	Armor.fresh(ent)
	ent.shotBudget, ent.shotAt, ent.heat = 1, 0, 0
end

function Arsenal.sync(ent)
	if not ent.player then
		return
	end
	local slots = {}
	for i = 1, 7 do
		local w = ent.inv[i]
		slots[i] = if w then { id = w.id, mag = w.mag, reserve = w.reserve, optic = w.optic, fresh = w.fresh, skin = w.skin } else false
	end
	Net.to(ent.player, "Inventory", {
		slot = ent.slot,
		slots = slots,
		vest = ent.vest,
		kit = ent.kit == true,
		money = ent.money,
		bandages = ent.bandages,
		refund = Arsenal.refundable(ent),
	})
end

-- Последняя покупка, которую ещё можно вернуть: вещь на месте и ею не пользовались
local function last(ent)
	local deals = ent.bought or {}
	for i = #deals, 1, -1 do
		local d = deals[i]
		local ok
		if d.kind == "vest" then
			ok = ent.vest == d.id and ent.armor >= Weapons.vest(d.id).Armor and ent.plate.H == 1
		elseif d.kind == "kit" then
			ok = ent.kit == true
		elseif d.kind == "medic" then
			ok = ent.bandages > 0
		elseif d.kind == "nade" then
			ok = ent.inv[d.slot] == d.item and d.item.mag > 0
		else
			local def = Weapons.get(d.id)
			ok = ent.inv[d.slot] == d.item and d.item.mag == def.Mag and d.item.reserve >= def.Reserve
		end
		if ok then
			return i, d
		end
		table.remove(deals, i)
	end
	return nil, nil
end

function Arsenal.refundable(ent): any
	local _, d = last(ent)
	return if d and Arsenal.canBuy(ent) then { id = d.id, price = d.price } else nil
end

-- Вернуть покупку: деньги полностью, прежняя вещь — если её ещё не подобрали
function Arsenal.refund(ent): boolean
	local i, d = last(ent)
	if not d or not ent.alive or not Arsenal.canBuy(ent) then
		return false
	end
	table.remove(ent.bought, i)
	if d.kind == "vest" then
		ent.vest, ent.plate = d.old, d.plate
		Armor.sync(ent)
		Arsenal.dress(ent)
	elseif d.kind == "medic" then
		ent.bandages -= 1
	elseif d.kind == "nade" then
		d.item.mag -= 1
		if d.item.mag <= 0 then
			ent.inv[d.slot] = d.old
		end
	else
		local old = d.old
		if old and old.id ~= Weapons.Default[ent.team] and not Arsenal.reclaim(old) then
			old = nil
		end
		if not old and d.slot == 2 then
			old = item(Weapons.Default[ent.team], ent)
		end
		ent.inv[d.slot] = old
	end
	Entities.pay(ent, d.price)
	if not ent.inv[ent.slot] or ent.slot <= 2 then
		Arsenal.best(ent)
	else
		Arsenal.sync(ent)
	end
	return true
end

local function stopReload(ent)
	ent.reload = nil
	if ent.char then
		ent.char:SetAttribute("ReloadAt", 0)
	end
end

-- Нервничает: страх, раненая рука, контузия или только что попали
local function isNervous(ent): boolean
	local arms = math.max(ent.wounds.ArmL or 0, ent.wounds.ArmR or 0)
	return ent.stress > 0.42 or arms > 0.35 or os.clock() - ent.lastHurt < 4 or Vitals.daze(ent.char) > 0.3
end

--[[
	Задержка при стрельбе: патрон перекосило. Редкая, у напуганного и у перегретого ствола чаще.
	Спокойный устраняет её одним движением, напуганный возится дольше и может не справиться с первого раза.
]]
local JAM = 0.0008
local function mayJam(ent, w, def)
	if def.Bolt or def.Class == "Shotgun" or w.mag <= 0 then
		return
	end
	if math.random() < JAM * (1 + ent.stress * 3.5 + (ent.heat or 0) * 1.5) then
		w.jam = true
		ent.char:SetAttribute("Jam", true)
	end
end

function Arsenal.unjam(ent): boolean
	local w = Arsenal.current(ent)
	if not ent.alive or ent.out or ent.reel or ent.drag or not w or not w.jam or ent.reload then
		return false
	end
	local nervous = isNervous(ent)
	local len = if nervous then 2.5 + math.random() * 1.3 else 1.35
	local token = {}
	ent.reload = token
	local char = ent.char
	char:SetAttribute("ReloadLen", len)
	char:SetAttribute("ReloadNervous", nervous)
	char:SetAttribute("Fix", true)
	char:SetAttribute("ReloadAt", workspace:GetServerTimeNow())
	task.delay(len, function()
		if ent.reload ~= token or not ent.alive then
			return
		end
		stopReload(ent)
		if not nervous or math.random() < 0.78 then
			w.jam = nil
			w.mag = math.max(0, w.mag - 1) -- перекошенный патрон вылетел
			char:SetAttribute("Jam", false)
		end
		Arsenal.sync(ent)
	end)
	return true
end

function Arsenal.equip(ent, slot: number, quiet: boolean?)
	local w = ent.inv[slot]
	if not w or not ent.char or (ent.lost and ent.lost.ArmR) then
		return -- нечем держать: правая рука оторвана
	end
	stopReload(ent)
	ent.slot = slot
	local def = Weapons.get(w.id)
	local heavy = 1 + (1 - def.Weight) * 1.6
	ent.readyAt = os.clock() + (if w.fresh then 1.15 else 0.55) * heavy * 0.75
	Fighter.hold(ent, w.id, if w.optic and def.Optic then def.Optic.Kind else nil, w.skin)
	ent.shotBudget = 1 -- запас темпа у каждого оружия свой
	ent.char:SetAttribute("Jam", w.jam == true)
	ent.char:SetAttribute("Bomb", ent.inv[3] ~= nil)
	if not quiet then
		Arsenal.sync(ent)
	end
	w.fresh = false
end

-- Лучшее из того, что есть
function Arsenal.best(ent)
	for _, slot in { 1, 2, 4, 6, 5 } do
		if ent.inv[slot] then
			Arsenal.equip(ent, slot)
			return
		end
	end
	-- выбросил всё: руки пустые
	stopReload(ent)
	ent.slot = 2
	Fighter.hold(ent, nil)
	Arsenal.sync(ent)
end

function Arsenal.reload(ent): boolean
	if ent.lost and ent.lost.ArmR then
		return false -- одной рукой затвор не передёрнуть
	end
	local w, def = Arsenal.current(ent)
	if w and w.jam then
		return Arsenal.unjam(ent)
	end
	if ent.reload and def and def.Style == "shell" and w.mag > 0 then
		stopReload(ent) -- хватит заряжать: патроны, что уже в магазине, остаются там
		return true
	end
	if not ent.alive or ent.out or ent.reel or ent.drag or not w or def.Class == "Bomb" or def.Class == "Grenade" or ent.reload or w.mag >= def.Mag or w.reserve <= 0 then
		return false
	end
	local empty = w.mag == 0
	local nervous = isNervous(ent)
	local shells = if def.Style == "shell" then math.min(def.Mag - w.mag, w.reserve) else nil
	local slow = Vitals.reload(ent.char) * (if nervous then 1.1 else 1) * (if ent.class == "Assault" then Classes.Assault.Reload else 1)
	local len = Weapons.reloadTime(def, empty, shells) * slow
	local token = {}
	ent.reload = token
	local char = ent.char
	char:SetAttribute("Shells", shells)
	char:SetAttribute("ReloadLen", len)
	char:SetAttribute("Fix", false)
	char:SetAttribute("ReloadEmpty", empty)
	char:SetAttribute("ReloadNervous", nervous)
	char:SetAttribute("ReloadAt", workspace:GetServerTimeNow())
	for i = 1, shells or 0 do -- каждый патрон ложится в магазин в свой момент
		task.delay((def.Load[1] + def.Load[2] * (i - 0.4)) * slow, function()
			if ent.reload == token and ent.alive and w.mag < def.Mag and w.reserve > 0 then
				w.mag += 1
				w.reserve -= 1
				Arsenal.sync(ent)
			end
		end)
	end
	task.delay(len, function()
		if ent.reload ~= token or not ent.alive then
			return
		end
		if not shells then
			local take = math.min(def.Mag - w.mag, w.reserve)
			w.mag += take
			w.reserve -= take
		end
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

local roof = RaycastParams.new()
roof.FilterType = Enum.RaycastFilterType.Exclude
function Arsenal.fire(ent, origin: Vector3, look: Vector3, sentAt: number, seed: number, aiming: boolean): boolean
	local w, def = Arsenal.current(ent)
	local now = os.clock()
	if not Arsenal.canFire or not ent.alive or not w or def.Class == "Bomb" or def.Class == "Grenade" then
		return false
	end
	if ent.lost and ent.lost.ArmR then
		return false -- стрелять нечем: рука с оружием улетела
	end
	if ent.reload or ent.out or ent.reel or w.jam or w.mag <= 0 or now < ent.readyAt or ent.using or (ent.drag and def.Class ~= "Pistol") then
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

	Room.except(ent.player, "Shot", ent.char, def.Id, origin, dir, seed)
	Bullets.fire(ent, def, origin, dir, sentAt, seed)
	mayJam(ent, w, def)
	-- под крышей свой же выстрел бьёт по ушам
	if not def.Quiet then
		if now > (ent.roofAt or 0) then
			ent.roofAt = now + 0.6
			roof.FilterDescendantsInstances = { ent.char }
			ent.roofed = workspace:Raycast(root.Position, Vector3.new(0, 16, 0), roof) ~= nil
		end
		if ent.roofed then
			Trauma.loud(ent, math.clamp(def.Damage * (def.Pellets or 1) / 36, 0.5, 2.6) * 0.016, true)
		end
	end
	return true
end

function Arsenal.dress(ent)
	Rig.dress(ent.char, ent.team, ent.vest, ent.seed)
	for _, part in ent.char:GetChildren() do
		if part:GetAttribute("Gear") then
			part.CollisionGroup = "Characters"
		end
	end
	Armor.sync(ent)
end

local function arms(): { string }?
	local map = Maps.get(Entities.hall.state:GetAttribute("Map"))
	return map and map.Arms
end

function Arsenal.buy(ent, id: string): (boolean, string?)
	local def = Weapons.any(id)
	if not def or def.Class == "Bomb" or not Weapons.sold(id, ent.team, arms()) then
		if ent.player then
			AntiCheat.flag(ent.player, "покупка чужого оружия", 20)
		end
		return false, "Недоступно"
	end
	if not ent.alive or ent.out or not Arsenal.canBuy(ent) then
		return false, "Закупка закрыта"
	end
	if ent.money < def.Price then
		return false, "Не хватает денег"
	end
	local deal: any = { id = id, price = def.Price, kind = "gun" }
	if def.IsVest then
		if ent.vest == "SUIT" then
			return false, "Ваша броня крепче"
		end
		if ent.vest == id and ent.armor >= def.Armor and ent.plate.H == 1 then
			return false, "Уже надет"
		end
		deal.kind, deal.old, deal.plate = "vest", ent.vest, ent.plate
		ent.vest = id
		Armor.fresh(ent)
		Arsenal.dress(ent)
	elseif def.Kit then
		if ent.team ~= "G" or (Room.folder:FindFirstChild("Match") :: Instance):GetAttribute("Mode") ~= "Bomb" then
			return false, "Набор сапёра нужен только там, где закладывают заряд"
		elseif ent.kit then
			return false, "Уже надет"
		end
		deal.kind = "kit"
		ent.kit = true
		ent.char:SetAttribute("Kit", true)
	elseif def.Class == "Medic" then
		if ent.bandages >= (if ent.class == "Medic" then Classes.Medic.Carry else def.Carry) then
			return false, "Больше не унести"
		end
		deal.kind = "medic"
		ent.bandages += 1
	elseif def.Class == "Grenade" then
		local have = ent.inv[def.Slot]
		if have and have.id == id and have.mag >= def.Carry then
			return false, "Больше не унести"
		end
		if have and have.id == id then
			have.mag += 1
		else
			deal.old = have
			ent.inv[def.Slot] = item(id, ent)
		end
		deal.kind, deal.slot, deal.item = "nade", def.Slot, ent.inv[def.Slot]
	else
		local slot = if Weapons.isPistol(def) then 2 else 1
		if ent.inv[slot] and ent.inv[slot].id == id then
			return false, "Уже в руках"
		end
		if ent.inv[slot] and ent.inv[slot].id ~= Weapons.Default[ent.team] then
			Arsenal.dropped(ent, ent.inv[slot]) -- старое достанется товарищу
		end
		deal.old = ent.inv[slot]
		ent.inv[slot] = item(id, ent)
		ent.inv[slot].reserve = Arsenal.reserve(ent, def)
		deal.slot, deal.item = slot, ent.inv[slot]
		Arsenal.equip(ent, slot, true)
	end
	Entities.pay(ent, -def.Price)
	table.insert(ent.bought, deal)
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
				Fighter.hold(ent, w.id, if on then def.Optic.Kind else nil, w.skin)
			end
		end)
	end
end

-- Боты закупаются сами
function Arsenal.botBuy(ent)
	local order = Weapons.shelf(ent.team, arms())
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
	local vest = Weapons.vest(ent.vest)
	if not vest or ent.armor < vest.Armor * 0.6 then
		try(5, function(def)
			return def.IsVest
		end)
	end
	if ent.bandages < 1 and ent.money >= 200 and math.random() < 0.85 then
		Arsenal.buy(ent, "BANDAGE")
	end
	-- сапёр в отряде нужен всегда: хотя бы один набор, а при деньгах два
	if ent.team == "G" and not ent.kit and ent.money >= 400 then
		local kits = 0
		for _, mate in Entities.living("G") do
			kits += if mate.kit then 1 else 0
		end
		if kits == 0 or kits < 2 and ent.money > 1200 then
			Arsenal.buy(ent, "KIT")
		end
	end
	for _, id in order[6] do -- гранаты на сдачу
		if math.random() < 0.38 and ent.money > Weapons.get(id).Price then
			Arsenal.buy(ent, id)
		end
	end
	Arsenal.best(ent)
end

return Arsenal
