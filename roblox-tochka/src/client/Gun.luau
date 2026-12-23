-- Стрельба, прицеливание, перезарядка и смена оружия на стороне игрока.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Weapons = require(Shared.Weapons)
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
local held, heldBase = "", "" -- что сейчас в руках: слот + id, отдельно с прицелом
local asked = 0
local lastSent = 0

function Gun.press()
	trigger = true
	pulled = false
end

function Gun.release()
	trigger = false
end

function Gun.aim(on: boolean)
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
	if State.alive and item and def and item.mag < def.Mag and item.reserve > 0 and State.attr("ReloadAt") <= 0 and os.clock() - asked > 0.4 then
		asked = os.clock()
		Net.send("Reload")
	end
end

function Gun.equip(slot: number)
	if State.alive and State.slots[slot] and slot ~= State.slot then
		Net.send("Equip", slot)
	end
end

function Gun.swap()
	Gun.equip(if State.slot == 1 then 2 elseif State.slots[1] then 1 else 2)
end

function Gun.optic()
	if State.alive and State.weapon and State.weapon.Optic then
		Audio.foley("switch")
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
		and ViewModel.blocked < 0.62
		and (State.char:GetAttribute("Busy") or "") == ""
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
	ViewModel.fired(def, aiming)
	local power = Vitals.recoil(char)
	local soft = (if aiming then 0.8 else 1) * (if State.crouch then 0.82 else 1)
	Cam.kick(def.Kick[1] * power * soft, def.Kick[2] * power * soft, 1)
	State.heat = math.min(1, State.heat + 0.13)
	State.Ammo:Fire()
end

function Gun.step(dt: number)
	local def, item = State.weapon, State.item
	State.heat = math.max(0, State.heat - dt * 1.6)
	local now = os.clock()

	-- Плавный переход к прицелу
	local can = wantAim and State.alive and not State.blocked() and def ~= nil and def.Class ~= "Bomb" and State.sprintK < 0.5 and State.attr("ReloadAt") <= 0 and ViewModel.blocked < 0.5
	if def and def.Bolt and ViewModel.isBusy() then
		can = false -- при передёргивании затвора прицел уходит
	end
	State.aim = can
	local time = if def then def.AimTime * Vitals.aimTime(State.char) else 0.2
	State.aimK = math.clamp(State.aimK + (if can then dt else -dt * 1.25) / time, 0, 1)

	if not trigger or not def or not item or def.Class == "Bomb" then
		return
	end
	if not canShoot() then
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
		local item = data.slots[data.slot] or nil
		State.item = item
		local def = item and Weapons.get(item.id)
		State.weapon = def
		State.optic = if item and item.optic and def then def.Optic else nil
		local base = if def then data.slot .. def.Id else ""
		local key = base .. (if item and item.optic then "+" else "")
		if key ~= held then
			local onlyOptic = base ~= "" and base == heldBase
			held, heldBase = key, base
			if def then
				ViewModel.equip(def, State.optic, item.fresh == true, onlyOptic)
				if onlyOptic then
					Audio.foley("grab")
				end
			end
			State.Armed:Fire()
		end
		State.Ammo:Fire()
	end)

	State.Spawned:Connect(function(char)
		held, heldBase = "", ""
		trigger, wantAim = false, false
		State.heat = 0
		char:GetAttributeChangedSignal("ReloadAt"):Connect(function()
			local at = char:GetAttribute("ReloadAt")
			if char ~= State.char then
				return
			end
			if at and at > 0 then
				ViewModel.reload(char:GetAttribute("ReloadEmpty") == true, char:GetAttribute("ReloadNervous") == true, char:GetAttribute("ReloadLen") or 2)
			end
		end)
	end)
	State.Died:Connect(function()
		trigger, wantAim = false, false
		State.item, State.weapon, State.optic = nil, nil, nil
		State.slots = {}
	end)
end

return Gun
