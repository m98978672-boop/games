--[[
	Руки и оружие от первого лица. Кисти тянутся к опорным точкам оружия через IK,
	поэтому любая анимация из Anims подходит ко всем 30 стволам.

	Слои движения: стойка → прицеливание → бег → стена перед стволом → анимация →
	качка шага → инерция поворота → дыхание и дрожь → отдача.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Spring = require(Shared.Spring)
local Anims = require(Shared.Anims)
local GunModels = require(Shared.GunModels)
local Pose = require(Shared.Pose)
local Vitals = require(Shared.Vitals)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local FX = require(script.Parent.FX)
local Cam = require(script.Parent.Cam)
local Hands = require(script.Parent.Hands)

local ViewModel = {}
ViewModel.readyAt = 0 -- раньше этого стрелять нельзя
ViewModel.blocked = 0 -- насколько ствол упёрся в стену, 0…1
ViewModel.muzzle = CFrame.identity
ViewModel.fixing = false -- руки заняты прицелом
ViewModel.pinned = true -- кольцо гранаты на месте
ViewModel.cook = 0 -- рука с гранатой отведена для броска, 0…1
ViewModel.empty = false -- граната уже улетела

local V3, CF = Vector3.new, CFrame.new
local SCALE = GunModels.Scale
local UPPER, LOWER = 1.3, 1.24

local folder = Instance.new("Folder")
folder.Name = "ViewModel"

local arms: { [string]: { [string]: Part } } = {}
local mauled = false -- правая рука оторвана: своих рук в кадре быть не должно
local gun = nil :: any
local clip, clipAt, clipEv, clipDone = nil :: any, 0, 0, nil :: any
local idleAt = 0
local shotAt = 0
local boltPulse = 0
local triggerK = 0
local wallK = 0
local clock = 0
local lastYaw, lastPitch = 0, 0
local carryK, frontK, shoveAt = 0, 0, -9 -- рука держит тело за ворот; бросок
local wasDrag = false

local sway = Spring.new(Vector3.zero, 11, 0.62)
local recoil = Spring.new(Vector3.zero, 21, 0.55) -- вверх, вбок (рад), назад (стады)
local settle = Spring.new(Vector3.zero, 12, 0.6)

local rng = Random.new()

local function rad3(x, y, z): CFrame
	return CFrame.Angles(math.rad(x), math.rad(y), math.rad(z))
end

local function limb(name: string, size: Vector3): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.Material = Enum.Material.Fabric
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = folder
	return p
end

local function buildArms()
	for _, side in { "R", "L" } do
		arms[side] = {
			upper = limb("Arm", V3(0.43, UPPER + 0.1, 0.43)),
			lower = limb("Arm", V3(0.37, LOWER, 0.37)),
			cuff = limb("Cuff", V3(0.41, 0.13, 0.41)),
			hand = limb("Hand", V3(0.31, 0.36, 0.35)),
			fingers = limb("Hand", V3(0.33, 0.18, 0.24)),
			thumb = limb("Hand", V3(0.11, 0.24, 0.12)),
		}
	end
end

-- Цвет рукавов и перчаток берём с собственного персонажа
function ViewModel.dress()
	local char = State.char
	mauled = char ~= nil and (char:GetAttribute("Lost_ArmR") or "") ~= ""
	local sleeve = char and char:FindFirstChild("RightLowerArm")
	local glove = char and char:FindFirstChild("RightHand")
	if sleeve and glove then
		for _, arm in arms do
			arm.upper.Color = sleeve.Color
			arm.lower.Color = sleeve.Color
			arm.cuff.Color = sleeve.Color:Lerp(Color3.new(0, 0, 0), 0.3)
			arm.hand.Color = glove.Color
			arm.fingers.Color = glove.Color:Lerp(Color3.new(1, 1, 1), 0.06)
			arm.thumb.Color = glove.Color:Lerp(Color3.new(1, 1, 1), 0.04)
		end
	end
end

function ViewModel.play(new: any, done: (() -> ())?)
	clip = new
	clipAt = 0
	clipEv = 1
	clipDone = done
	idleAt = os.clock() + 8
end

function ViewModel.stop()
	clip = nil
	clipDone = nil
end

function ViewModel.isBusy(): boolean
	return clip ~= nil and not clip.idle
end

function ViewModel.equip(def, optic, first: boolean, instant: boolean?)
	if gun then
		gun.model:Destroy()
		gun = nil
	end
	ViewModel.stop()
	ViewModel.fixing = false
	ViewModel.pinned, ViewModel.empty, ViewModel.cook = true, false, 0
	if not def then
		return
	end
	local model, parts = GunModels.view(def.Id, optic and optic.Kind, State.item and State.item.id == def.Id and State.item.skin or nil)
	model.Parent = folder
	gun = { def = def, model = model, parts = parts, pts = GunModels.points(def.Id), optic = optic }
	if gun.pts.legs then -- рост сошек: от шарнира до нижнего края раскрытых ног
		local low = 0
		for _, p in parts do
			if p.group == "K" then
				local cf, half = GunModels.unfold(gun.pts, p.cf, 1, 0, 0), p.part.Size / 2
				local down = math.abs(cf.RightVector.Y) * half.X + math.abs(cf.UpVector.Y) * half.Y + math.abs(cf.LookVector.Y) * half.Z
				low = math.max(low, gun.pts.legs.Y - cf.Y + down)
			end
		end
		State.tall = low
	end
	-- обойма в пальцах для винтовок и лента для пулемётов
	if def.Style == "clip" or def.Style == "belt" then
		gun.prop = {}
		for i = -2, 2 do
			local round = limb("Round", V3(0.05, 0.05, 0.22))
			round.Color = Color3.fromRGB(206, 162, 74)
			round.Material = Enum.Material.Metal
			round.Transparency = 1
			round.Parent = model
			table.insert(gun.prop, { part = round, cf = CF(i * 0.062, 0.16, -0.12) })
		end
	end
	if def.Style == "shell" then -- патрон в пальцах: красная гильза и латунное донце
		gun.prop = {}
		for i, info in { { 0.2, Color3.fromRGB(168, 32, 26), Enum.Material.SmoothPlastic, -0.2 }, { 0.06, Color3.fromRGB(206, 162, 74), Enum.Material.Metal, -0.07 } } do
			local round = limb("Round", V3(0.095, 0.095, info[1]))
			round.Color, round.Material, round.Transparency = info[2], info[3], 1
			round.Parent = model
			gun.prop[i] = { part = round, cf = CF(0, 0.1, info[4]) }
		end
	end
	if instant then
		return
	end
	local nervous = State.attr("Stress") > 0.45
	local draw = Anims.draw(def, first and def.Class ~= "Bomb" and def.Class ~= "Grenade", nervous)
	ViewModel.readyAt = os.clock() + draw.len * 0.86
	ViewModel.play(draw)
end

-- Поставить или снять прицел с движением рук
function ViewModel.optic(def, optic)
	if optic then
		ViewModel.equip(def, optic, false, true)
	end
	local c = Anims.optic(def, optic ~= nil, State.attr("Stress") > 0.45)
	ViewModel.readyAt = os.clock() + c.len
	ViewModel.play(c, function()
		ViewModel.fixing = false
		if not optic then
			ViewModel.equip(def, nil, false, true)
		end
	end)
	ViewModel.fixing = true
end

function ViewModel.reload(empty: boolean, nervous: boolean, len: number)
	if gun then
		local c = Anims.reload(gun.def, empty, nervous, rng:NextInteger(1, 1e6), len, State.char and State.char:GetAttribute("Shells"))
		c.mags = true
		ViewModel.play(c)
	end
end

-- Перезарядку дробовика прервали выстрелом
function ViewModel.cut()
	if clip and clip.shells then
		ViewModel.play(Anims.settle(Anims.numbers(clip.gun, math.min(1, clipAt / clip.len), clip.nervous) or { 0, 0, 0, 0, 0, 0 }))
	end
end

-- Заклинило: лязг и вставший на полпути затвор
function ViewModel.stuck()
	if gun then
		Audio.foley("dry")
		Audio.foley("magMiss")
		recoil:push(V3(-0.6, 0.4, 0.6))
	end
end

function ViewModel.unjam(nervous: boolean, len: number)
	if gun then
		ViewModel.play(Anims.unjam(gun.def, nervous, len))
	end
end

function ViewModel.wipe()
	ViewModel.play(Anims.wipe())
	ViewModel.readyAt = os.clock() + 1.4
end

function ViewModel.inspect()
	if gun and not ViewModel.isBusy() and State.aimK < 0.1 then
		ViewModel.play(Anims.inspect(gun.def, rng:NextInteger(1, 2), State.attr("Stress") > 0.5))
	end
end

function ViewModel.dry()
	if not ViewModel.isBusy() then
		ViewModel.play(Anims.dry())
	end
end

-- Выстрел: отдача в руках, затвор, вспышка, гильза
function ViewModel.fired(def, aiming: boolean, rise: number?, drift: number?)
	local char = State.char
	local power = Vitals.recoil(char)
	local soft = (if aiming then 0.62 else 1) * (1 - State.bipodK * 0.6)
	local up, side, back = def.Kick[1], def.Kick[2], def.Kick[3]
	local short = def.Class == "Pistol"
	-- пистолет подбрасывает вокруг кисти, длинный ствол бьёт назад, в плечо
	recoil:push(V3(math.rad(up) * (if short then 38 else 24) * (rise or 1) * soft, -math.rad(side) * 30 * (drift or 0) * soft, back * (if short then 2.4 else 3.9) * soft) * power)
	settle:push(V3((rng:NextNumber() - 0.5) * 0.4, 0.25, 0) * back * soft)
	shotAt = os.clock()
	idleAt = shotAt + 7
	triggerK = 1
	if clip and clip.idle then
		ViewModel.stop()
	end
	local cf = ViewModel.muzzle
	FX.muzzle(cf, math.clamp(def.Damage * (def.Pellets or 1) / 35, 0.6, 2.4), def.Quiet, true)
	if def.Bolt then
		ViewModel.play(Anims.cycle(def, State.attr("Stress") > 0.45, 60 / def.Rpm * 0.92))
	else
		boltPulse = 1
		ViewModel.eject()
	end
end

function ViewModel.eject()
	local camera = workspace.CurrentCamera
	if not gun or not gun.cf then
		return
	end
	local at = camera.CFrame * gun.cf * CF(gun.pts.eject)
	local vel = camera.CFrame.RightVector * rng:NextNumber(6, 10) + camera.CFrame.UpVector * rng:NextNumber(4, 7) - camera.CFrame.LookVector * rng:NextNumber(0, 2)
	FX.shell(at, vel + (if State.root then State.root.AssemblyLinearVelocity else Vector3.zero), gun.def.Class == "Rifle" or gun.def.Class == "MG", gun.def.Class)
end

local moved: { BasePart } = {}
local places: { CFrame } = {}
local function set(part: BasePart, cf: CFrame)
	table.insert(moved, part)
	table.insert(places, cf)
end

local function solveArm(side: string, sign: number, shoulder: Vector3, hand: Vector3, dir: Vector3, cam: CFrame)
	local arm = arms[side]
	dir = dir.Unit
	local wrist = hand - dir * 0.2
	local elbow, reach = Pose.bend(shoulder, wrist, UPPER, LOWER, V3(sign * 0.8, -1.2, 0.2))
	local shift = reach - wrist
	local hint = V3(0, -0.8, 0.6)
	local up = Pose.bone(shoulder, elbow, hint)
	-- сломанная рука: предплечье ушло в сторону, кисть обвисла и дрожит
	local broken = State.attr("BreakArm" .. side)
	local low = Pose.bone(elbow, reach + V3(sign * 0.13, -0.05, 0) * broken, hint)
	set(arm.upper, cam * up * CF(0, -UPPER / 2, 0))
	set(arm.lower, cam * low * CF(0, -LOWER / 2, 0))
	set(arm.cuff, cam * low * CF(0, -LOWER + 0.02, 0))
	local palm = Pose.bone(reach, reach + dir, hint) * CF(0, -0.2, 0)
	if broken > 0 then
		local shake = math.noise(os.clock() * 7, sign * 5) * 0.12
		palm *= CFrame.Angles((0.12 + shake) * broken, 0, sign * 0.34 * broken)
	end
	set(arm.hand, cam * palm)
	set(arm.fingers, cam * palm * CF(sign * -0.03, -0.18, 0.1) * rad3(24, 0, 0))
	set(arm.thumb, cam * palm * CF(sign * -0.17, -0.07, 0.09) * rad3(12, 0, sign * 14))
	return shift
end

local function smooth(x: number): number
	return x * x * (3 - 2 * x)
end

local wallParams = RaycastParams.new()
wallParams.FilterType = Enum.RaycastFilterType.Exclude

local drift, wasAir = Vector3.zero, false
function ViewModel.step(dt: number)
	local camera = workspace.CurrentCamera
	local scoped = State.optic ~= nil and State.optic.Kind ~= "Dot" and State.aimK > 0.86
	ViewModel.scoped = scoped and State.alive
	if not State.alive or State.menu or State.pilot or not gun then
		folder.Parent = nil
		Hands.hide()
		return
	end
	if folder.Parent ~= camera then
		folder.Parent = camera
	end
	clock += dt
	local cam = camera.CFrame
	local def, pts = gun.def, gun.pts
	local char = State.char
	local long = not pts.pistol
	local bomb = def.Class == "Bomb"
	local nade = def.Class == "Grenade"
	local stress = State.attr("Stress")
	local aimK = smooth(State.aimK)
	local now = os.clock()

	-- Клип ------------------------------------------------------------------
	local ax, ay, az, arx, ary, arz = 0, 0, 0, 0, 0, 0
	local bolt, cover = 0, 0
	local mag, opt = CF(), CF()
	local magShown, optShown, prop = true, true, false
	local la, lb, lk = nil :: any, nil :: any, 0
	local ra, rb, rk = nil :: any, nil :: any, 0
	if clip then
		clipAt += dt
		local t = math.min(1, clipAt / clip.len)
		while clip.ev[clipEv] and t >= clip.ev[clipEv][1] do
			local name = clip.ev[clipEv][2]
			if name == "eject" then
				ViewModel.eject()
			else
				Audio.foley(name)
			end
			clipEv += 1
		end
		local g = Anims.numbers(clip.gun, t, clip.nervous)
		if g then
			ax, ay, az, arx, ary, arz = g[1], g[2], g[3], g[4], g[5], g[6]
		end
		local m = Anims.numbers(clip.mag, t, clip.nervous)
		if m then
			mag = CF(m[1] * SCALE, m[2] * SCALE, m[3] * SCALE) * rad3(m[4], 0, 0)
			magShown = m[5] > 0.5
		end
		local o = clip.opt and Anims.numbers(clip.opt, t, clip.nervous)
		if o then
			local seat = V3(0, pts.optic, pts.opticZ)
			opt = CF(o[1] * SCALE, o[2] * SCALE, o[3] * SCALE) * CF(seat) * rad3(o[4], 0, o[4]) * CF(-seat)
			optShown = o[5] > 0.5
		end
		local b = Anims.numbers(clip.bolt, t, false)
		bolt = if b then b[1] else 0
		local c = Anims.numbers(clip.cover, t, clip.nervous)
		cover = if c then c[1] else 0
		prop = (Anims.step(clip.prop, t) or 0) > 0.5
		la, lb, lk = Anims.hand(clip.lh, t, clip.nervous)
		ra, rb, rk = Anims.hand(clip.rh, t, clip.nervous)
		if t >= 1 then
			local done = clipDone
			ViewModel.stop()
			if done then
				done()
			end
		end
	elseif def.Slide and State.item and State.item.mag == 0 then
		bolt = 1 -- затвор на задержке: магазин пуст
	end
	if char and char:GetAttribute("Jam") and not clip then
		bolt = 0.35 -- патрон перекосило, затвор не закрылся
	end
	boltPulse = math.max(0, boltPulse - dt * 17)
	bolt = math.max(bolt, math.sin(math.min(boltPulse, 1) * math.pi))
	triggerK = math.max(0, triggerK - dt * 12)

	-- Мелкие движения, если ничего не происходит
	if not clip and now > idleAt and aimK < 0.05 and State.speed < 2 and not bomb and not nade then
		local nervous = stress > 0.45
		local f = Anims.fidget(def, nervous, rng:NextInteger(1, 1e6))
		f.idle = true
		ViewModel.play(f)
		idleAt = now + (if nervous then 2.4 + rng:NextNumber() * 2 else 8 + rng:NextNumber() * 7)
	end

	-- Стойка ------------------------------------------------------------------
	local hip
	if bomb then
		hip = CF(0, -0.62, -1.02) * rad3(24, 0, 0)
	elseif nade then
		local k = ViewModel.cook
		hip = CF(0.33 + k * 0.12, -0.42 + k * 0.2, -1 + k * 0.22) * rad3(-6 + k * 22, 8, -4 - k * 8)
	elseif long then
		hip = CF(0.44, -0.47, -0.66) * rad3(-0.6, 2, 0)
	else
		hip = CF(0.31, -0.37, -1.02) * rad3(0, 1.8, 0)
	end
	local line = if State.optic then pts.optic else pts.sight
	local ads = CF(0, -line, if long then -0.6 else -1.12)
	if bomb or nade then
		ads = hip
	end
	local base = hip:Lerp(ads, aimK)
	-- опускает ствол на сошки: короткий кивок вперёд, пока ноги встают
	local plant = math.sin(math.clamp(State.bipodK, 0, 1) * math.pi)
	-- раскладка: ствол приподнят и чуть повёрнут, чтобы левая рука достала до сошек
	local fold = if pts.legs then math.sin(smooth(State.legsK) * math.pi) else 0
	base = base * CF(0.03 * fold, -0.05 * fold, 0.24 * fold) * rad3(11 * fold, 13 * fold, -9 * fold)
	base = base * CF(0, plant * -0.05, plant * -0.08) * rad3(plant * -3, 0, 0)
	base = base * CF(State.crouchK * -0.03, 0, 0) * rad3(0, 0, State.crouchK * -5 * (1 - aimK))

	-- руки заняты бинтом или кусачками: оружие уходит вниз и повисает на ремне
	local workK, wrp, wrd, wlp, wld = Hands.step(dt, camera)
	if workK > 0 then
		base = base * CF(0, -1.5 * smooth(workK), 0.3 * workK) * rad3(-30 * workK, 0, 20 * workK)
	end
	local sprint = smooth(State.sprintK) * (1 - aimK)
	base = base:Lerp(base * CF(-0.04, -0.14, 0.1) * rad3(-24, if long then 36 else 20, 14), sprint)

	-- Перед стеной боец поднимает ствол
	wallParams.FilterDescendantsInstances = { State.at("Characters"), FX.Folder, camera }
	local reachOut = -pts.muzzle.Z + 1
	local hit = workspace:Raycast(cam.Position, cam.LookVector * reachOut, wallParams)
	local want = if hit and not State.mount then math.clamp(1 - (hit.Distance - 0.9) / math.max(0.5, reachOut - 0.9), 0, 1) else 0
	wallK += (want - wallK) * math.min(1, dt * 9)
	ViewModel.blocked = wallK
	base = base * CF(0, -0.1 * wallK, 0.38 * wallK) * rad3(38 * wallK * (1 - aimK * 0.4), 8 * wallK, 8 * wallK)

	-- Инерция ---------------------------------------------------------------------
	local vy = math.clamp(((State.yaw - lastYaw + math.pi) % (math.pi * 2) - math.pi) / dt, -7, 7)
	local vp = math.clamp((State.pitch - lastPitch) / dt, -7, 7)
	lastYaw, lastPitch = State.yaw, State.pitch
	local loose = (1 - aimK * 0.6) * (1 - State.bipodK * 0.92)
	--[[
		Вес оружия: на шаге в сторону оно заваливается, на разгоне отстаёт, при остановке уходит вперёд,
		а после прыжка проваливается и возвращается пружиной.
	]]
	local root = State.root
	local vel = if root then cam:VectorToObjectSpace(root.AssemblyLinearVelocity * V3(1, 0, 1)) / 16 else Vector3.zero
	if vel.Magnitude > 1.4 then
		vel = vel.Unit * 1.4
	end
	drift = drift:Lerp(vel, math.min(1, dt * 6))
	local lag = vel - drift
	if wasAir and not State.air then
		sway:push(V3(-0.9, 0, 0.25 * (if math.random() < 0.5 then -1 else 1)) * loose)
	end
	wasAir = State.air
	sway.t = V3(-vp * 0.016 + lag.Z * 0.05, -vy * 0.018 - lag.X * 0.03, vy * 0.013 - drift.X * 0.045) * loose
	local s = sway:step(dt)
	local r = recoil:step(dt)
	local st = settle:step(dt)

	local run = math.clamp(State.speed / 13, 0, 1.3) * (1 - aimK * 0.74)
	local ph = State.phase
	-- Хромота в руках: на больную ногу оружие уходит вниз и заваливается в
	-- сторону этой ноги — в том же ритме, что и глаз (см. Cam). Без этого от
	-- первого лица подвох ноги не читается: камера качается, а руки нет.
	local lL, lR = State.attr("LegL"), State.attr("LegR")
	local limp = (lL * math.max(0, -math.cos(ph)) + lR * math.max(0, math.cos(ph))) * math.min(run * 1.6, 1)
	local bob = CF(math.sin(ph) * (0.045 + lL * 0.02 - lR * 0.02) * run,
		-math.abs(math.cos(ph)) * 0.045 * run - limp * 0.05 + (if State.air then 0.05 else 0), limp * 0.03)
		* CFrame.Angles(math.abs(math.cos(ph)) * 0.014 * run + limp * 0.02, math.sin(ph) * 0.022 * run,
			math.sin(ph) * 0.02 * run + limp * 0.05)

	local fear = Vitals.sway(char) - 1
	local calm = CF(-lag.X * 0.05 * loose, 0, -lag.Z * 0.06 * loose) * CF(0, math.sin(clock * (1.35 + fear * 0.9)) * (0.008 + fear * 0.004) * loose, 0)
	local shake = fear * (0.0055 + 0.0035 * loose)
	if clip and clip.nervous then
		shake += 0.012
	end
	local f = 8 + stress * 7
	local jitter = CFrame.Angles(math.noise(clock * f, 0.7) * shake, math.noise(clock * f, 9.1) * shake, math.noise(clock * f, 5.3) * shake * 1.6)

	if pts.legs then
		State.hinge = (base * CF(pts.legs)).Position
	end
	local stand = 1 - State.bipodK * 0.6 -- на опоре при перезарядке оружие почти не ворочают
	local g = base
		* CF(ax * stand, ay * stand, az * stand)
		* rad3(arx * stand, ary * stand, arz * stand)
		* bob
		* CFrame.Angles(s.X, s.Y, s.Z)
		* CF(s.Y * 0.35, -s.X * 0.35, 0)
		* calm
		* jitter
		* CF(st.X * 0.1, st.Y * 0.05, r.Z * 0.075)
		* CFrame.Angles(r.X, r.Y, r.Y * 0.8)
	-- сошки стоят в мире: какой бы ни была качка рук, шарнир остаётся на месте, ствол ходит вокруг него
	local m = State.mount
	if m and pts.legs then
		local off = cam:PointToObjectSpace(m.hinge) - g * pts.legs
		g += off * smooth(math.clamp(State.bipodK, 0, 1))
	end
	gun.cf = g
	ViewModel.muzzle = cam * g * CF(pts.muzzle)

	-- Детали оружия --------------------------------------------------------------
	table.clear(moved)
	table.clear(places)
	local slide = CF(0, 0, bolt * pts.travel)
	local lid = CF()
	if pts.cover then
		lid = CF(pts.cover) * CFrame.Angles(cover * -1.15, 0, 0) * CF(-pts.cover) -- петля спереди
	end
	local pull = CFrame.Angles(triggerK * 0.3, 0, 0)
	local world = cam * g
	-- правая рука оторвана: своих рук и оружия в кадре нет
	mauled = (State.char and State.char:GetAttribute("Lost_ArmR") or "") ~= ""
	local fade = if scoped or mauled then 1 else 0
	for _, p in gun.parts do
		local cf = p.cf
		local hide = fade
		if p.group == "M" then
			cf = mag * cf
			if not magShown then
				hide = 1
			end
		elseif p.group == "K" then
			if pts.legs then
				local loose = GunModels.unfold(pts, cf, smooth(math.clamp(State.legsK * 1.35 - 0.2, 0, 1)), 0, 0)
				if m then -- ноги не поворачиваются вместе со стволом: как встали, так и стоят
					local firm = CF(m.hinge) * CFrame.Angles(0, m.yaw, 0) * CF(-pts.legs) * loose
					cf = loose:Lerp(world:ToObjectSpace(firm), smooth(math.clamp(State.bipodK, 0, 1)))
				else
					cf = loose
				end
			end
		elseif p.group == "S" then
			cf = slide * cf
		elseif p.group == "C" then
			cf = lid * cf
		elseif p.group == "O" or p.group == "D" then
			cf = opt * cf
			if not optShown then
				hide = 1
			end
		elseif p.group == "P" and not ViewModel.pinned then
			hide = 1
		elseif p.group == "T" then
			cf = cf * pull
		elseif p.group == "L" and (cover > 0.3 and not prop) then
			hide = 1
		end
		if ViewModel.empty then
			hide = 1
		end
		if p.part.LocalTransparencyModifier ~= hide then
			p.part.LocalTransparencyModifier = hide
		end
		set(p.part, world * cf)
	end

	-- Руки ---------------------------------------------------------------------------
	local function anchor(key: any, home: string): (Vector3, Vector3)
		local name = if key then key[2] else home
		local off = if key and key[3] then V3(key[3], key[4] or 0, key[5] or 0) * SCALE else Vector3.zero
		if name == "pouch" then
			return V3(-0.42, -1.4, -0.42) + off, V3(0.1, -0.5, -0.85)
		end
		local at, dir
		if name == "grip" then
			at, dir = pts.right, V3(-0.05, -0.12, -1)
		elseif name == "fore" then
			at, dir = pts.left, if long then V3(0.3, 0.42, -0.86) else V3(0.35, 0.1, -0.92)
		elseif name == "mag" then
			at, dir = mag * pts.mag, V3(0.3, 0.7, -0.5)
		elseif name == "optic" then
			at, dir = V3(-0.1, pts.optic, pts.opticZ), V3(0.55, 0.05, -0.83)
		elseif name == "bolt" then
			at, dir = pts.bolt + V3(0, 0, bolt * pts.travel), if home == "grip" then V3(-0.5, 0.12, -0.85) else V3(0.5, 0.12, -0.85)
		else -- крышка
			at, dir = lid * V3(-0.1, pts.cover and pts.cover.Y or 0.15, -0.3), V3(0.5, 0.1, -0.86)
		end
		return g * (at + off), g:VectorToWorldSpace(dir)
	end
	local function place(a: any, b: any, k: number, home: string): (Vector3, Vector3)
		if not a then
			return anchor(nil, home)
		end
		local p0, d0 = anchor(a, home)
		if a == b then
			return p0, d0
		end
		local p1, d1 = anchor(b, home)
		return p0:Lerp(p1, k), d0:Lerp(d1, k)
	end
	local rp, rd = place(ra, rb, rk, "grip")
	local lp, ld = place(la, lb, lk, "fore")
	if fold > 0.01 and pts.legs then -- левая рука отводит ноги вниз до щелчка
		local swing = CFrame.Angles(math.rad(104) * smooth(State.legsK), 0, 0) * V3(-0.03, 0, 0.55)
		local k = math.min(1, fold * 1.6)
		lp, ld = lp:Lerp(g * (pts.legs + swing), k), ld:Lerp(g:VectorToWorldSpace(V3(0.25, 0.35, -0.9)), k)
	end
	-- Переноска: левая рука держит ворот и тянет рывками, при броске толкает вперёд
	if wrp and wrd and wlp and wld then
		local k = smooth(workK)
		rp, rd, lp, ld = rp:Lerp(wrp, k), rd:Lerp(wrd, k), lp:Lerp(wlp, k), ld:Lerp(wld, k)
	elseif Hands.poke > 0 then
		rp += V3(-0.02, 0.1 - Hands.poke * 0.12, -0.05) -- набирает код на заряде
	end
	local drag = char ~= nil and (char:GetAttribute("Drag") or "") ~= ""
	if wasDrag and not drag then
		shoveAt = now
		Cam.shake(0.5)
	end
	wasDrag = drag
	carryK += ((if drag then 1 else 0) - carryK) * math.min(1, dt * (if drag then 6 else 3.4))
	frontK += ((if drag and char:GetAttribute("Shield") then 1 else 0) - frontK) * math.min(1, dt * 8)
	if carryK > 0.01 then
		local pull = math.sin(State.phase) * 0.07 * math.min(1, State.speed / 5)
		local held = V3(-0.3 + pull * 0.4, -0.98 + math.abs(pull) * 0.6, -0.95 + pull):Lerp(V3(-0.34, -0.55 + pull * 0.3, -1.25), frontK)
		local push = math.clamp((now - shoveAt) / 0.5, 0, 1)
		if push < 1 then
			held += V3(0.06, -0.12, -0.75) * math.sin(push * math.pi)
		end
		local strain = math.clamp((State.now() - State.attr("DragAt")) / 9, 0, 1)
		held += V3(math.noise(clock * 9, 3), math.noise(clock * 9, 6), 0) * 0.05 * strain
		lp = lp:Lerp(held, smooth(math.min(1, carryK)))
		ld = ld:Lerp(V3(0.15, -0.25 + frontK * 0.5, -1), carryK)
		-- подъём: присел, подхватил двумя руками, рванул на себя. Бросок: толчок обеими
		local lift = if drag then math.clamp((State.now() - State.attr("DragAt")) / 0.85, 0, 1) else 1
		local both = math.max(if lift < 1 then math.sin(lift * math.pi) else 0, if push < 1 then math.sin(push * math.pi) else 0)
		if both > 0 then
			local low = if lift < 1 then V3(0.24, -1.15 + lift * 0.45, -1.2 + lift * 0.2) else V3(0.26, -0.55, -0.95 - push * 0.6)
			rp, rd = rp:Lerp(low, both), rd:Lerp(V3(-0.15, -0.35, -1), both)
			if lift < 1 then
				lp = lp:Lerp(V3(-0.24, low.Y, low.Z), both)
			end
		end
	end
	solveArm("R", 1, V3(0.72, -1.28, 0.42), rp, rd, cam)
	solveArm("L", -1, V3(-0.66, -1.32, 0.3), lp, ld, cam)
	for _, arm in arms do
		for _, part in arm do
			if part.LocalTransparencyModifier ~= fade then
				part.LocalTransparencyModifier = fade
			end
		end
	end
	if gun.prop then
		local palm = CFrame.lookAt(lp, lp + g.LookVector)
		for _, p in gun.prop do
			p.part.Transparency = if prop then 0 else 1
			set(p.part, cam * palm * p.cf)
		end
	end
	workspace:BulkMoveTo(moved, places, Enum.BulkMoveMode.FireCFrameChanged)
end

function ViewModel.start()
	buildArms()
	Hands.start()
	State.Spawned:Connect(function()
		sway:snap(Vector3.zero)
		recoil:snap(Vector3.zero)
		wallK = 0
		task.defer(ViewModel.dress)
	end)
	State.Died:Connect(function()
		folder.Parent = nil
	end)
end

ViewModel.scoped = false
ViewModel.Folder = folder
ViewModel.CamRef = Cam

return ViewModel
