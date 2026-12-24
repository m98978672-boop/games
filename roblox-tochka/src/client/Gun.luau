-- Стрельба, прицеливание, перезарядка и смена оружия на стороне игрока.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Weapons = require(Shared.Weapons)
local Anims = require(Shared.Anims)
local Vitals = require(Shared.Vitals)
local Ballistics = require(Shared.Ballistics)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local Cam = require(script.Parent.Cam)
local ViewModel = require(script.Parent.ViewModel)
local Tracers = require(script.Parent.Tracers)

local Gun = {}

local trigger, pulled = false, false
local wantAim = false
local nextShot = 0
local rng = Random.new()
local jamHeld = false -- оружие заклинило, пока палец на спуске: нужно нажать заново
local held, heldBase = "", "" -- что сейчас в руках: слот + id, отдельно с прицелом
local asked = 0
local lastSent = 0

-- Граната: нажал — выдернул кольцо, отпустил — бросил. ЛКМ далеко, ПКМ под ноги
local cook = nil :: any
local function pull(soft: boolean)
	local phase = State.current()
	if cook or not State.alive or Vitals.isOut(State.char) or (State.char:GetAttribute("Drag") or "") ~= "" or State.blocked() or phase ~= "Live" or os.clock() < ViewModel.readyAt or not State.item or State.item.mag <= 0 or (State.char:GetAttribute("Busy") or "") ~= "" then
		return
	end
	local me = { soft = soft, ready = false, let = false }
	cook = me
	local clip = Anims.pin(State.attr("Stress") > 0.45)
	ViewModel.play(clip, function()
		me.ready = true
	end)
	task.delay(clip.len * 0.6, function()
		if cook == me then
			ViewModel.pinned = false
		end
	end)
end

local function stepNade(dt: number)
	local me = cook
	ViewModel.cook += ((if me and me.ready then 1 else 0) - ViewModel.cook) * math.min(1, dt * 12)
	if me and me.ready and me.let and not me.gone then
		me.gone = true
		ViewModel.play(Anims.toss(me.soft))
		ViewModel.readyAt = os.clock() + 1
		task.delay(Anims.LET, function()
			if cook == me and State.alive then
				ViewModel.empty = true
				Net.send("Throw", State.look, me.soft)
				Audio.foley("cloth")
				Cam.kick(if me.soft then 0.5 else -1.6, 0.5, 0.3)
			end
			cook = nil
		end)
	end
end

local function isNade(): boolean
	return State.weapon ~= nil and State.weapon.Class == "Grenade"
end

function Gun.press()
	if isNade() then
		pull(false)
		return
	end
	if State.alive and State.weapon and State.weapon.Id == "PHONE" then
		if State.current() == "Live" and not State.blocked() and os.clock() - asked > 0.6 then
			asked = os.clock()
			Net.send("Call")
		end
		return
	end
	trigger = true
	pulled, jamHeld = false, false
end

function Gun.release()
	if cook and not cook.soft then
		cook.let = true
	end
	trigger = false
end

function Gun.aim(on: boolean)
	if isNade() then
		wantAim = false
		if on then
			pull(true)
		elseif cook and cook.soft then
			cook.let = true
		end
		return
	end
	if on ~= wantAim then
		wantAim = on
		if State.alive then
			Audio.foley("aim")
		end
	end
end

function Gun.isAiming(): boolean
	return wantAim
end

function Gun.reload()
	local item, def = State.item, State.weapon
	if State.alive and item and def and (item.mag < def.Mag and item.reserve > 0 or State.char:GetAttribute("Jam")) and State.attr("ReloadAt") <= 0 and os.clock() - asked > 0.4 then
		asked = os.clock()
		Net.send("Reload")
	end
end

function Gun.equip(slot: number)
	if cook then
		return -- кольцо уже выдернуто: сначала бросок
	end
	if State.alive and State.slots[slot] and slot ~= State.slot then
		Net.send("Equip", slot)
	end
end

-- По кругу: основное, пистолет, гранаты, заряд. Колесо крутят быстрее, чем отвечает сервер,
-- поэтому щелчки копятся, а в руки берётся то, на чём остановились
local ORDER = { 1, 2, 4, 5, 6, 3, 7 }
local scrolled, scrolledAt = nil :: number?, 0
function Gun.scroll(by: number)
	if cook or not State.alive or State.blocked() then
		return
	end
	local at = table.find(ORDER, scrolled or State.slot) or 1
	for _ = 1, #ORDER do
		at = (at + by - 1) % #ORDER + 1
		if State.slots[ORDER[at]] then
			break
		end
	end
	if ORDER[at] ~= (scrolled or State.slot) then
		scrolled, scrolledAt = ORDER[at], os.clock()
		Audio.foley("wheel")
	end
end

function Gun.swap()
	Gun.scroll(1)
end

function Gun.picking(): number?
	return scrolled
end

function Gun.optic()
	if State.alive and State.weapon and State.weapon.Optic and os.clock() >= ViewModel.readyAt and State.attr("ReloadAt") <= 0 then
		Net.send("Optic")
	end
end

local function canShoot(): boolean
	local phase = State.current()
	return State.alive
		and not State.blocked()
		and (phase == "Live" or phase == "RoundEnd")
		and State.attr("ReloadAt") <= 0
		and os.clock() >= ViewModel.readyAt
		and State.sprintK < 0.45
		and not Vitals.isOut(State.char)
		and not Vitals.isReeling(State.char)
		and ViewModel.blocked < 0.62
		and (State.char:GetAttribute("Busy") or "") == ""
end

--[[
	Отдача у каждого оружия своя и повторяется от очереди к очереди: первый патрон подбрасывает сильнее, следующие
	пять ведут вверх, дальше стрелок наваливается и ствол уже не лезет, а гуляет вбок. Рисунок увода берётся из
	названия оружия, поэтому его можно выучить.
]]
local burst, burstAt = 0, 0
local function pattern(def): (number, number)
	local now = os.clock()
	if now - burstAt > math.max(0.22, 90 / def.Rpm) then
		burst = 0
	end
	burst, burstAt = burst + 1, now
	local seed = 0
	for i = 1, #def.Id do
		seed = (seed * 31 + def.Id:byte(i)) % 997
	end
	local n = burst
	local up = if not def.Auto then 1 elseif n == 1 then 1.25 elseif n <= 6 then 1.05 elseif n <= 12 then 0.78 else 0.6
	local bias = (seed % 100 / 100 - 0.35) * 0.5 -- правша: чаще вправо
	local walk = math.noise(n * 0.31 + seed * 0.17, seed * 0.73) * 2.2 * math.min(1, 0.35 + n * 0.1)
	return up * rng:NextNumber(0.88, 1.12), bias + walk + rng:NextNumber(-0.22, 0.22)
end

local function shoot(def, item)
	item.mag -= 1
	local seed = rng:NextInteger(1, 2 ^ 30)
	local aiming = State.aim and State.aimK > 0.6
	local char = State.char
	local cone = Vitals.cone(char, def, aiming, State.speed, State.crouch, State.air, State.heat)
	local dir = Ballistics.spread(State.look, cone, seed)
	-- два выстрела в одном кадре получают разное время
	lastSent = math.max(State.now(), lastSent + 0.001)
	Net.send("Fire", State.eye, State.look, lastSent, seed, aiming)
	Tracers.fire(def, State.eye, dir, seed, ViewModel.muzzle.Position, true)
	Audio.shot(def.Id)
	local up, side = pattern(def)
	ViewModel.fired(def, aiming, up, side)
	local power = Vitals.recoil(char)
	local soft = (if aiming then 0.8 else 1) * (if State.bipod then 0.22 elseif State.prone then 0.6 elseif State.crouch then 0.8 else 1)
	if State.speed > 3 then
		soft *= 1.2 -- на ходу упереться не во что
	end
	Cam.kick(def.Kick[1] * power * soft * up, def.Kick[2] * power * soft * side, 1)
	State.heat = math.min(1, State.heat + 0.13)
	State.Ammo:Fire()
end

function Gun.step(dt: number)
	local def, item = State.weapon, State.item
	stepNade(dt)
	if scrolled and os.clock() - scrolledAt > 0.13 then
		local slot = scrolled
		scrolled = nil
		Gun.equip(slot)
	end
	State.heat = math.max(0, State.heat - dt * 1.6)
	local now = os.clock()

	-- Плавный переход к прицелу
	local can = wantAim and State.alive and not State.blocked() and def ~= nil and def.Class ~= "Bomb" and def.Class ~= "Grenade" and not ViewModel.fixing and State.sprintK < 0.5 and State.attr("ReloadAt") <= 0 and ViewModel.blocked < 0.5
	if def and def.Bolt and ViewModel.isBusy() then
		can = false -- при передёргивании затвора прицел уходит
	end
	State.aim = can
	local time = if def then def.AimTime * Vitals.aimTime(State.char) else 0.2
	State.aimK = math.clamp(State.aimK + (if can then dt else -dt * 1.25) / time, 0, 1)

	if not trigger or not def or not item or def.Class == "Bomb" or def.Class == "Grenade" then
		return
	end
	if def.Style == "shell" and item.mag > 0 and State.attr("ReloadAt") > 0 and not pulled and os.clock() - asked > 0.25 then
		asked = os.clock()
		Net.send("Reload") -- повторная просьба прерывает зарядку патронов; спуск нажат, выстрел будет сразу
	end
	if not canShoot() then
		return
	end
	if State.char:GetAttribute("Jam") then
		if not pulled and not jamHeld then
			pulled = true
			Gun.reload() -- сервер сам поймёт, что сначала надо устранить задержку
		end
		return
	end
	if item.mag <= 0 then
		if not pulled then
			pulled = true
			ViewModel.dry()
			Gun.reload()
		end
		return
	end
	if not def.Auto and pulled then
		return
	end
	local gap = 60 / def.Rpm
	if now - nextShot > gap then
		nextShot = now
	end
	for _ = 1, 2 do
		if now < nextShot or item.mag <= 0 then
			break
		end
		nextShot += gap
		pulled = true
		shoot(def, item)
		if not def.Auto then
			break
		end
	end
end

function Gun.start()
	Net.on("Inventory", function(data)
		State.slots = data.slots
		State.slot = data.slot
		State.money = data.money
		State.vest = data.vest
		State.kit = data.kit == true
		State.bandages, State.refund = data.bandages or 0, data.refund
		local item = data.slots[data.slot] or nil
		State.item = item
		local def = item and Weapons.get(item.id)
		State.weapon = def
		State.optic = if item and item.optic and def then def.Optic else nil
		local base = if def then data.slot .. def.Id else ""
		if def and def.Class == "Grenade" then
			base ..= "x" .. item.mag -- следующая граната достаётся заново
		else
			cook = nil
		end
		local key = base .. (if item and item.optic then "+" else "")
		if key ~= held then
			local onlyOptic = base ~= "" and base == heldBase
			held, heldBase = key, base
			if def then
				if onlyOptic then
					ViewModel.optic(def, State.optic)
				else
					ViewModel.equip(def, State.optic, item.fresh == true)
				end
			end
			State.Armed:Fire()
		end
		State.Ammo:Fire()
	end)

	State.Spawned:Connect(function(char)
		char:GetAttributeChangedSignal("Jam"):Connect(function()
			if char == State.char and char:GetAttribute("Jam") and State.attr("ReloadAt") <= 0 then
				jamHeld = trigger
				ViewModel.stuck()
			end
		end)
		held, heldBase = "", ""
		trigger, wantAim, cook = false, false, nil
		State.heat = 0
		char:GetAttributeChangedSignal("ReloadAt"):Connect(function()
			local at = char:GetAttribute("ReloadAt")
			if char ~= State.char then
				return
			end
			if at == 0 then
				ViewModel.cut()
			end
			if at and at > 0 then
				if char:GetAttribute("Fix") then
					ViewModel.unjam(char:GetAttribute("ReloadNervous") == true, char:GetAttribute("ReloadLen") or 2)
					return
				end
				ViewModel.reload(char:GetAttribute("ReloadEmpty") == true, char:GetAttribute("ReloadNervous") == true, char:GetAttribute("ReloadLen") or 2)
			end
		end)
	end)
	State.Died:Connect(function()
		trigger, wantAim, cook = false, false, nil
		State.item, State.weapon, State.optic = nil, nil, nil
		State.slots = {}
	end)
end

return Gun
