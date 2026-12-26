--[[
	Процедурная поза бойца в осях HumanoidRootPart.
	Готовых анимаций нет: каждое положение считается из состояния — скорости, наклона головы,
	приседа, ранений, страха и оружия в руках. Поэтому хромота, падение и дрожь
	плавно смешиваются друг с другом.

	Этим же модулем пользуется сервер: он строит по позе настоящие хитбоксы.
]]
local Rig = require(script.Parent.Rig)
local Falls = require(script.Parent.Falls)

local Pose = {}

local V3, CF, ANG = Vector3.new, CFrame.new, CFrame.Angles

local ARM_A, ARM_B, WRIST = 0.95, 0.95, 0.14
local LEG_A, LEG_B = 0.95, 0.85
local GROUND = -3 -- пол относительно центра HumanoidRootPart
local ANKLE = 0.2

Pose.HandRight = ANG(math.rad(78), 0, 0)
Pose.HandLeft = ANG(math.rad(64), math.rad(-26), math.rad(6))

-- Кость из двух частей: где окажется локоть или колено
local function bend(from: Vector3, to: Vector3, a: number, b: number, pole: Vector3): (Vector3, Vector3)
	local d = to - from
	local dist = d.Magnitude
	if dist < 1e-3 then
		d = V3(0, -0.001, 0)
		dist = 1e-3
	end
	local dir = d / dist
	local reach = math.clamp(dist, math.abs(a - b) + 0.05, a + b - 0.003)
	local along = (a * a + reach * reach - b * b) / (2 * reach)
	local h = math.sqrt(math.max(0, a * a - along * along))
	local side = pole - dir * pole:Dot(dir)
	side = if side.Magnitude > 1e-3 then side.Unit else dir:Cross(Vector3.xAxis).Unit
	return from + dir * along + side * h, from + dir * reach
end
Pose.bend = bend

-- Ориентация кости: ось -Y смотрит от from к to
local function bone(from: Vector3, to: Vector3, hint: Vector3): CFrame
	local up = (from - to).Unit
	local z = hint - up * hint:Dot(up)
	z = if z.Magnitude > 1e-3 then z.Unit else up:Cross(Vector3.xAxis).Unit
	return CFrame.fromMatrix(from, up:Cross(z), up, z)
end
Pose.bone = bone

local ARM_HINT = V3(0, -0.8, 0.6)
local FORWARD = V3(0, 0, -1)
local LEGS = Falls.Legs

local function smooth(x: number): number
	x = math.clamp(x, 0, 1)
	return x * x * (3 - 2 * x)
end

export type State = {
	speed: number?, -- скорость по земле
	tilt: Vector3?, -- разгон и торможение в осях корня, до единицы: тело опережает ноги или отстаёт от них
	land: number?, -- 1 — только что приземлился, колени пружинят
	dir: Vector3?, -- направление движения в осях корня
	phase: number?, -- фаза шага
	t: number?, -- время, для дыхания и дрожи
	crouch: number?,
	sit: number?, -- 0…1, сидит на сиденье автобуса
	down: number?, -- 1 — сбит с ног и сидит, 2 — лежит
	back: number?, -- 1 — лежит на спине, иначе ползёт на животе
	air: number?,
	sprint: number?,
	ready: number?, -- 1 — целится, 0 — ствол опущен
	pitch: number?,
	stress: number?,
	legL: number?,
	legR: number?,
	kick: number?,
	reload: number?, -- 0…1, если перезаряжается
	lean: number?, -- выглядывает: -1 влево, 1 вправо
	reel: number?, -- 1 — тело дёргается под очередью
	daze: number?, -- контузия: шатает, рука у лица
	toss: number?, -- 0…1, бросок гранаты
	busy: boolean?, -- возится с зарядом
	work: string?, -- что именно делает руками: Heal, Revive, Treat, Plant, Defuse
	aid: number?, -- 0…1, лёжа перевязывает сам себя
	haul: number?, -- 1 — тащит тело за ворот
	hoist: number?, -- 0…1, подхватывает тело с земли
	heave: number?, -- 0…1, бросает тело
	cower: number?, -- 0…1, лёжа закрывает голову руками
	gun: any?, -- GunModels.points(id)
	fall: any?, -- Falls.state: как именно он упал
}

-- Падение: корпус валится вокруг опоры, по дороге его крутит и складывает, а в конце он лежит так, как упал
local function topple(f: any, lower: CFrame, upper: CFrame, down: number, still: number): (CFrame, CFrame, CFrame)
	local v, u, d = f.v, f.u, f.d
	local bell = math.sin(u ^ 0.8 * math.pi)
	local set = smooth(u) * down * still
	local lean = CFrame.fromAxisAngle(V3(d.Z, 0, -d.X), v.swing * bell + v.rest * set)
	local pivot = V3(lower.X, GROUND + 0.3, lower.Z)
	local high = (LEGS[v.legs].high or 0) * set
	local turn = CF(pivot + d * (v.slide * bell) + V3(0, high - v.knee * math.sin(math.min(1, u * 1.7) * math.pi) * 0.8, 0)) * lean * ANG(0, v.spin * bell + v.yaw * set, 0) * CF(-pivot)
	lower, upper = turn * lower, turn * upper * CF(0, -0.75, 0) * ANG(-v.curl * bell, 0, 0) * CF(0, 0.75, 0)
	local low = math.min(lower.Y, upper.Y, (upper * CF(0, 1.25, 0)).Y)
	if low < GROUND + 0.5 then -- сквозь пол не проваливаемся
		local up = V3(0, GROUND + 0.5 - low, 0)
		lower, upper = lower + up, upper + up
	end
	return lower, upper, lean
end

function Pose.solve(s: State): { [string]: CFrame }
	local out: { [string]: CFrame } = {}
	local hoist = if s.hoist then math.sin(s.hoist * math.pi) else 0
	local crouch, down, stress = math.max(s.crouch or 0, hoist * 0.85, if s.work and s.work ~= "Heal" and s.work ~= "Treat" then 0.95 else 0), math.min(s.down or 0, 1), s.stress or 0
	local lie, back = math.clamp((s.down or 0) - 1, 0, 1), s.back == 1
	local run = math.clamp((s.speed or 0) / 14, 0, 1.25) * (1 - down)
	local dir = s.dir or FORWARD
	local phase, t = s.phase or 0, s.t or 0
	local air, sprint = s.air or 0, s.sprint or 0
	local legL, legR = s.legL or 0, s.legR or 0
	local pitch = s.pitch or 0
	local gun = s.gun
	local long = gun ~= nil and not gun.pistol
	local moving = math.min(run * 2, 1)

	local cosP, sinP = math.cos(phase), math.sin(phase)
	-- На раненую ногу боец припадает: таз проваливается, корпус заваливается в её сторону
	local onLeft, onRight = math.max(0, -cosP), math.max(0, cosP)
	local dip = (legL * onLeft + legR * onRight) * 0.34 * moving
	local roll = (legL * onLeft - legR * onRight) * 0.22 * moving + (legL - legR) * 0.05

	local breath = math.sin(t * (1.5 + stress * 4.5)) * (0.012 + stress * 0.012)
	local hip = 0.05 + crouch * 0.92 + run * 0.06 + dip - math.cos(phase * 2) * 0.05 * run
	hip += (s.land or 0) * 0.55 * (1 - crouch * 0.6)
	hip += (1.6 - hip) * down
	hip += (s.reel or 0) * (0.28 + math.abs(math.noise(t * 6, 1.7)) * 0.3)

	local lean = (0.1 * -dir.Z * run + 0.16 * sprint + crouch * 0.24 + stress * 0.1) * (1 - down)
	if s.busy then
		lean += if s.work == "Heal" then 0.15 else 0.4
	end
	-- вес: на разгоне корпус валится вперёд, при остановке назад, в повороте — внутрь; отдача толкает плечо
	local mass = if s.tilt then s.tilt * (1 - down) else Vector3.zero
	local push = (s.kick or 0) * (if long then 0.07 else 0.03) * (1 - down)
	lean += mass.Z * -0.2 + (s.land or 0) * 0.3 * (1 - down) - push
	roll -= mass.X * 0.13
	lean += hoist * 0.6 + (s.haul or 0) * 0.22 + (if s.heave then math.sin(s.heave * math.pi) * 0.5 - (1 - s.heave) * 0.15 else 0)
	local stance = (if long then -0.62 else -0.16) * (1 - sprint * 0.6)

	local lower = CF(roll * -0.3, -0.75 - hip, crouch * 0.12 + down * 0.1)
		* ANG(-lean * 0.35 + down * 0.1, stance * 0.35 + sinP * 0.1 * run, roll)
	local upper = lower
		* CF(0, 0.25, 0)
		* ANG(-lean * 0.65 + pitch * 0.32 * (1 - sprint) + down * 0.14 + breath, stance * 0.65 - sinP * 0.16 * run - push * 0.8, -roll * 0.6)
		* CF(0, 0.75, 0)
	local sit = smooth(s.sit or 0)
	if sit > 0 then -- таз на подушке, спина чуть откинута
		local low = CF(0, GROUND + 1.2, 0.25) * ANG(0.06, 0, 0)
		lower = lower:Lerp(low, sit)
		upper = upper:Lerp(low * CF(0, 0.25, 0) * ANG(0.05 + breath, 0, 0) * CF(0, 0.75, 0), sit)
	end
	local side = (s.lean or 0) * (1 - down)
	if side ~= 0 then
		-- выглядывает: корпус ломается в поясе, таз уходит в другую сторону, голова остаётся ровной
		lower = CF(side * -0.1, 0, 0) * lower
		upper = lower * CF(0, 0.25, 0) * ANG(0, 0, side * -0.46) * CF(0, -0.25, 0) * lower:Inverse() * upper
	end
	local reel, daze = s.reel or 0, (s.daze or 0) * (1 - down)
	if reel > 0 then
		-- каждая пуля разворачивает корпус, колени подламываются
		upper = upper * ANG(0.22 * reel + math.noise(t * 11, 5.1) * 0.55 * reel, math.noise(t * 9, 2.2) * 0.8 * reel, math.noise(t * 10, 8.4) * 0.45 * reel)
	end
	if daze > 0 then
		upper = upper * ANG(-0.22 * daze, math.sin(t * 1.3) * 0.1 * daze, math.sin(t * 1.9) * 0.17 * daze)
	end
	if lie > 0 then
		-- Плашмя: таз у самого пола, ползущий приподнят на локтях и подтягивается рывками
		local pull = if back then 0 else math.sin((s.t or 0) * 4) * 0.1 * math.min(1, (s.speed or 0) / 2)
		local flat = CF(0, GROUND + 0.55, if back then 0.4 else 0.7) * ANG(if back then math.pi / 2 - 0.08 else -math.pi / 2, 0, pull)
		if back then
			flat = CF(0, GROUND + 0.55, 0.6) * ANG(0, math.pi, 0) * ANG(math.pi / 2, 0, 0)
		end
		lower = lower:Lerp(flat, smooth(lie))
		upper = upper:Lerp(flat * CF(0, 0.25, 0) * ANG(if back then -0.12 + breath else 0.42, 0, -pull) * CF(0, 0.75, 0), smooth(lie))
	end
	-- сам себе: приподнялся с пола, чтобы видеть рану, и напрягся, когда стягивает узел
	local aid = if s.aid and back and lie > 0.5 then s.aid else nil
	local effort = 0
	if aid then
		effort = smooth(math.min(1, aid / 0.1)) * (0.75 + 0.25 * math.sin(t * 2.6)) + 0.5 * smooth((aid - 0.84) / 0.07) - 0.9 * smooth((aid - 0.95) / 0.05)
		upper = upper * CF(0, -0.75, 0) * ANG(-0.3 * effort, 0, math.sin(t * 1.3) * 0.03) * CF(0, 0.75, 0)
	end
	local fall = if down > 0.02 or lie > 0 then s.fall else nil
	local tilt, bell = CFrame.identity, 0
	if fall then
		lower, upper, tilt = topple(fall, lower, upper, down * (if lie > 0 and aid then 0 else 1), 1 - moving)
		bell = math.sin(fall.u ^ 0.8 * math.pi)
	end
	out.LowerTorso = lower
	out.UpperTorso = upper

	-- Испуганный боец дёргает головой, спокойный почти не двигает
	local scan = math.noise(t * (0.35 + stress * 1.6), 3.7) * (0.12 + stress * 0.55)
	--[[
		Страх у каждого свой, и тело меняет его каждые несколько секунд: оглянуться через плечо, втянуть голову
		и вздрогнуть, уставиться в пол и качаться, часто кивать, хватая воздух.
	]]
	local dread = math.clamp((stress - 0.5) / 0.4, 0, 1) * (1 - down) * (1 - lie)
	local nod = 0
	if dread > 0 then
		local slot = math.floor(t / 3.1)
		local n = math.sin(slot * 91.7 + 4.1) * 7919
		local what, u = math.floor((n - math.floor(n)) * 5), t / 3.1 - slot
		local swell = math.sin(math.clamp(u, 0, 1) * math.pi) ^ 0.6 * dread
		if what == 0 then
			scan += (if slot % 2 == 0 then 1.05 else -1.05) * swell
		elseif what == 1 then
			local jolt = math.exp(-((u - 0.3) * 16) ^ 2) + math.exp(-((u - 0.62) * 16) ^ 2) * 0.6
			nod = -0.3 * swell - jolt * 0.35 * dread
			scan += jolt * 0.4 * dread
		elseif what == 2 then
			nod = -0.45 * swell + math.sin(t * 3.4) * 0.09 * swell
			scan *= 1 - 0.8 * swell
		elseif what == 3 then
			nod = math.sin(t * 8.5) * 0.12 * swell + 0.12 * swell
		end
	end
	local neck = (upper * CF(0, 0.75, 0)).Position
	local ready = s.ready or 0
	out.Head = CF(neck)
		* CFrame.identity:Lerp(tilt, 0.6)
		* ANG(math.clamp(pitch * 0.82 - stress * 0.05, -1.1, 1.1) - down * 0.05 + (s.reel or 0) * 0.55 - (s.daze or 0) * 0.4 + nod * (1 - ready * 0.6), scan * (1 - ready * 0.7), -0.1 * ready * (if long then 1 else 0) + roll * 0.4)
		* CF(0, 0.6, 0)
	if lie > 0 then
		local rest = upper * CF(0, 0.75, 0) * ANG(if aid then -0.55 * effort elseif back then -0.25 + scan * 0.3 else 0.95 + pitch * 0.6, 0, if back then scan * 0.5 else 0) * CF(0, 0.6, 0)
		out.Head = out.Head:Lerp(rest, smooth(lie))
	end

	-- Руки ----------------------------------------------------------------
	local shoulderL = (upper * CF(-1.37, 0.5, 0)).Position
	local shoulderR = (upper * CF(1.37, 0.5, 0)).Position

	local function arm(side: string, sign: number, shoulder: Vector3, hand: CFrame)
		if fall then
			-- руки ловят землю, держат рану или всплёскивают; усевшись, боец опирается на одну из них
			local v = fall.v
			local w = bell
			local to: Vector3
			if v.arm == "clutch" then
				to = (lower * CF(sign * 0.3, -0.7, -0.75)).Position
			elseif v.arm == "fling" then
				to = shoulder + V3(sign * 1.1, 0.7, 0) + fall.d * 0.5
			else
				to = V3(shoulder.X + fall.d.X * 1.1 + sign * 0.3, math.max(GROUND + 0.2, shoulder.Y - 1.6), shoulder.Z + fall.d.Z * 1.1)
			end
			if v.arm == "prop" and sign < 0 and lie == 0 then
				w = math.max(w, smooth(fall.u) * down * (1 - (s.ready or 0)))
			end
			if s.gun and sign > 0 then
				w *= 0.35 -- оружие из правой руки не выпускает
			end
			hand = hand:Lerp(CF(to) * ANG(0.5, 0, sign * 0.4), w)
		end
		local wrist = (hand * CF(0, WRIST, 0)).Position
		local elbow, reach = bend(shoulder, wrist, ARM_A, ARM_B, V3(sign * 0.7, -1, 0.35))
		out[side .. "UpperArm"] = bone(shoulder, elbow, ARM_HINT) * CF(0, -0.45, 0)
		out[side .. "LowerArm"] = bone(elbow, reach, ARM_HINT) * CF(0, -0.45, 0)
		out[side .. "Hand"] = hand + (reach - wrist)
	end

	if gun then
		local shake = stress * 0.03 + dread * 0.045
		local jitter = V3(math.noise(t * 9, 1), math.noise(t * 9, 2), 0) * shake
		local kick = s.kick or 0
		local body = upper.Position
		local gunCF: CFrame
		if long then
			gunCF = CF(body + V3(0.34, 0.28 + 0.85 * ready, -0.15) + jitter)
				* ANG(pitch - (1 - ready) * 0.5 + kick * 0.06, (1 - ready) * 0.12, 0)
				* CF(0, 0, -0.72 + kick * 0.14)
		else
			gunCF = CF(body + V3(0.12, 0.2 + 0.95 * ready, -0.1) + jitter)
				* ANG(pitch - (1 - ready) * 0.55 + kick * 0.16, 0, 0)
				* CF(0, 0, -1.2 + kick * 0.1)
		end
		if sprint > 0 then
			local carry = CF(body + V3(0.1, 0.12 + math.sin(phase * 2) * 0.04, -0.98)) * ANG(-0.4, if long then 0.95 else 0.5, 0.2)
			gunCF = gunCF:Lerp(carry, smooth(sprint))
		end

		local left = gunCF * CF(gun.left) * Pose.HandLeft
		if s.reload then
			-- Левая рука: цевьё → магазин → подсумок → магазин → цевьё
			local r = s.reload
			gunCF = gunCF * ANG(0.28 * math.sin(math.min(r, 1) * math.pi), 0.12, -0.3 * math.sin(math.min(r, 1) * math.pi))
			local onMag = gunCF * CF(gun.mag) * Pose.HandLeft
			local onFore = gunCF * CF(gun.left) * Pose.HandLeft
			local pouch = lower * CF(-0.62, 0.05, -0.75) * ANG(0.5, 0, 0)
			if r < 0.15 then
				left = onFore:Lerp(onMag, smooth(r / 0.15))
			elseif r < 0.38 then
				left = onMag:Lerp(pouch, smooth((r - 0.15) / 0.23))
			elseif r < 0.62 then
				left = pouch:Lerp(onMag, smooth((r - 0.42) / 0.2))
			else
				left = onMag:Lerp(onFore, smooth((r - 0.76) / 0.18))
			end
		end
		if reel > 0 then
			-- оружие опущено, свободная рука хватается за раны
			gunCF = gunCF:Lerp(CF(body + V3(0.62, -0.85, -0.35)) * ANG(-1.1, 0.3, 0.3), reel)
			left = left:Lerp(upper * CF(0.1, -0.35, -0.72) * ANG(0.3, 0, -1), reel)
		elseif daze > 0.12 and not s.reload then
			left = left:Lerp(out.Head * CF(-0.32, 0.12, -0.62) * ANG(1.9, 0, -0.5), math.min(1, daze * 1.8))
		end
		local right = gunCF * CF(gun.right) * Pose.HandRight
		if s.toss then
			-- замах за голову, выпуск в верхней точке, рука проваливается вниз по инерции
			local k = s.toss
			local back = upper * CF(1.25, 0.95, 0.75) * ANG(2.6, 0, 0)
			local over = upper * CF(0.95, 1.35, -1.05) * ANG(1.7, 0, 0)
			local low = upper * CF(0.2, -0.3, -1.05) * ANG(0.6, 0, 0)
			right = if k < 0.3 then right:Lerp(back, smooth(k / 0.3)) elseif k < 0.55 then back:Lerp(over, smooth((k - 0.3) / 0.25)) elseif k < 0.8 then over:Lerp(low, smooth((k - 0.55) / 0.25)) else low:Lerp(right, smooth((k - 0.8) / 0.2))
		end
		local haul = math.max(s.haul or 0, if s.heave then 1 - s.heave else 0)
		if haul > 0 then
			-- левая рука держит ворот; при подъёме и броске работают обе
			local tug = math.sin(phase) * 0.12 * moving
			local both = math.max(hoist, if s.heave then math.sin(s.heave * math.pi) else 0)
			local reachOut = if s.heave then s.heave else 0
			local grab = upper * CF(-0.25, -0.75 + reachOut * 0.8, -1.25 - reachOut * 0.35 + tug) * ANG(1.1 + reachOut * 0.5, 0, 0)
			left = left:Lerp(grab, smooth(haul))
			right = right:Lerp(grab * CF(0.6, 0, 0), both)
		end
		arm("Right", 1, shoulderR, right)
		arm("Left", -1, shoulderL, left)
	elseif s.work and lie < 0.5 then
		-- руки перед собой: мотают бинт, шьют, крутят отвёртку, режут провод
		local quick = if s.work == "Heal" or s.work == "Revive" then 7 elseif s.work == "Treat" then 5 else 3
		local a = t * quick
		local mid = if s.work == "Heal" then upper * CF(-0.2, -0.55, -0.95) else upper * CF(0, -0.95, -1.15)
		local turn = if s.work == "Defuse" or s.work == "Plant" or s.work == "Tnt" or s.work == "Wire" or s.work == "Cut" then V3(0.06, 0.05, 0.12) else V3(0.02, 0.26, 0.24)
		arm("Left", -1, shoulderL, mid * CF(-0.22, 0, 0) * ANG(1.2, 0, -0.5))
		arm("Right", 1, shoulderR, mid * CF(0.2 + math.sin(a * 0.4) * turn.X, math.cos(a) * turn.Y, math.sin(a) * turn.Z) * ANG(1.2, 0, 0.5))
	elseif lie > 0.5 then
		-- одна рука зажимает рану, другая брошена в сторону
		if aid then
			-- левая зажимает рану, правая: пояс → зубы → рана → витки → рывок
			local wound = V3(0.1, -0.95, -0.78)
			local shiver = V3(math.noise(t * 7, 2), math.noise(t * 6, 5), 0) * 0.05
			local belt, mouth = V3(1.05, -1.35, -0.35), V3(0.16, 1, -0.95)
			local p
			if aid < 0.12 then
				p = wound:Lerp(belt, smooth(aid / 0.1))
			elseif aid < 0.24 then
				p = belt:Lerp(mouth, smooth((aid - 0.13) / 0.1))
			elseif aid < 0.36 then
				p = mouth:Lerp(wound, smooth((aid - 0.28) / 0.08))
			elseif aid < 0.5 then
				p = wound + V3(0, 0, -0.16 * math.cos((aid - 0.36) / 0.14 * math.pi * 6) - 0.1)
			elseif aid < 0.84 then
				local a = (1 - (1 - (aid - 0.5) / 0.34) ^ 1.5) * 3 * math.pi * 2
				p = wound + V3(0.2 + math.cos(a) * 0.36, math.sin(a) * 0.3, -0.14 - math.sin(a) * 0.12)
			else
				p = wound + V3(0.75, 0.15, -0.3) * smooth((aid - 0.84) / 0.07) * (1 - smooth((aid - 0.95) / 0.05))
			end
			arm("Left", -1, shoulderL, upper * CF(wound + V3(-0.12, 0.05, 0.04)) * ANG(0.25, 0, -1))
			arm("Right", 1, shoulderR, upper * CF(p + shiver) * ANG(0.3, 0, 0.9))
		else
			local side = upper * CF(-1.75, -0.7, 0)
			arm("Left", -1, shoulderL, CF(V3(side.X, GROUND + 0.22, side.Z)) * ANG(math.pi / 2, 0, 0))
			arm("Right", 1, shoulderR, upper * CF(0.35, -0.75, if back then -0.68 else 0.2) * ANG(0.2, 0, 1.1))
		end
	else
		--[[
			Мах рук асимметричен, как сам шаг: вперёд рука уходит коротко и
			быстро (это толчок), назад — длинно и мягко (инерция), левая и
			правая не зеркальные копии, а с лагом в треть такта — корпус от
			этого доворачивается. Зеркальный мах туда-сюда читался как
			робот на месте, и это было видно и в очках, и на своих руках.
		]]
		local function stroke(ph: number): number
			local v = math.sin(ph)
			return if v > 0 then v * 0.42 else v * 0.8
		end
		local swingL = stroke(phase + 0.34) * 0.62 * run
		local swingR = stroke(phase + math.pi - 0.34) * 0.62 * run
		arm("Left", -1, shoulderL, CF(shoulderL + V3(-0.08 - swingL * 0.06, -1.86 + math.abs(swingL) * 0.06, -0.18 + swingL)) * ANG(0.12 + swingL * 0.12, 0, 0.05))
		arm("Right", 1, shoulderR, CF(shoulderR + V3(0.08 + swingR * 0.06, -1.86 + math.abs(swingR) * 0.06, -0.18 + swingR)) * ANG(0.12 + swingR * 0.12, 0, -0.05))
	end

	if s.cower and lie > 0.5 then
		-- лицом в землю, ладони на затылке, локти прижаты к ушам
		local k = s.cower * smooth((lie - 0.5) / 0.5)
		out.Head = out.Head:Lerp(upper * CF(0, 0.75, 0) * ANG(-0.2, 0, 0) * CF(0, 0.6, 0), k)
		for _, one in { { "Left", -1, shoulderL }, { "Right", 1, shoulderR } } do
			local side, sign = one[1] :: string, one[2] :: number
			local was = out[side .. "Hand"]
			arm(side, sign, one[3] :: Vector3, was:Lerp(out.Head * CF(sign * 0.3, 0.12, 0.62) * ANG(math.pi - 0.3, 0, sign * 0.5), k))
		end
	end

	-- Ноги ----------------------------------------------------------------
	local function leg(side: string, sign: number, p: number, hurt: number)
		local hipPos = (lower * CF(sign * 0.48, -0.25, 0)).Position
			-- Хромота читается темпом, а не длиной шага: над больной ногой вес
			-- проскакивается (фаза уходит быстрее, чем нога успевает отойти
			-- назад), зато здоровая делает длинный мах. Перекоос считается из
			-- самой величины раны — при hurt = 0 фаза не меняется вовсе.
			local w = p - hurt * 0.55 * math.sin(p)
			local guard = math.max(legL, legR)
			local reach = (0.26 + 0.6 * run) * moving * (1 - hurt * 0.4) * (1 + (guard - hurt) * 0.3)
			local lift = math.max(0, math.cos(w)) * (0.12 + 0.46 * run) * moving * (1 - hurt * 0.65)
		local still = 1 - moving
		local foot = V3(sign * (0.5 + crouch * 0.12), GROUND + ANKLE + lift, sign * (0.22 + crouch * 0.42) * still * (if long then 1 else 0.6))
			+ dir * (math.sin(w) * reach)
		if air > 0 then
			foot += V3(0, 0.55 * air, (0.25 + sign * 0.3) * air)
		end
		if down > 0 then
			-- Сел на землю: одна нога вытянута, другая согнута
			local target = if sign < 0 then V3(-0.62, GROUND + ANKLE, -1.5) else V3(0.55, GROUND + ANKLE, -0.92)
			if fall then
				local one = LEGS[fall.v.legs][if sign < 0 then 1 else 2]
				target = V3(one.X, GROUND + ANKLE, one.Z)
				-- раненую ногу выбивает из-под него, здоровая ещё цепляется за землю
				foot -= fall.d * (0.55 * bell * (0.4 + hurt))
			end
			foot = foot:Lerp(target, smooth(down))
		end
		if sit > 0 then
			foot = foot:Lerp(V3(sign * 0.55, GROUND + ANKLE, -1.05), sit)
		end
		if lie > 0 then
			-- упирается целой ногой, вторая вытянута
			local prop = aid ~= nil and sign > 0
			local along = lower * CF(sign * 0.55, if prop then -1.15 - 0.12 * effort else -1.95 + (if hurt > 0.3 then 0 else 0.3), 0)
			local flung = if fall and not prop then LEGS[fall.v.legs][if sign < 0 then 1 else 2] else nil
			local wide = if flung then lower:VectorToWorldSpace(V3(flung.X - sign * 0.5, 0, 0)) * 0.7 * (1 - moving) else Vector3.zero
			foot = foot:Lerp(V3(along.X + wide.X, GROUND + ANKLE + 0.1, along.Z + wide.Z), smooth(lie))
		end
			if hurt > 0.08 then
				-- носок волочится: подъём меньше, у земли стопа ещё и
				-- разворачивается наружу, как у того, кто бережёт ногу
				foot = V3(foot.X, math.max(GROUND + ANKLE + 0.02, foot.Y - hurt * 0.16), foot.Z)
				lift = lift * (1 - hurt * 0.5)
			end
		local knee, ankle = bend(hipPos, foot, LEG_A, LEG_B, if aid and sign > 0 then V3(0.15, 1, 0) elseif lie > 0.5 then V3(sign * 0.8, 0.4, 0) else V3(sign * 0.14, 0.12, -1))
		local hint = if down > 0.5 then ARM_HINT else Vector3.zAxis
		out[side .. "UpperLeg"] = bone(hipPos, knee, hint) * CF(0, -0.45, 0)
		out[side .. "LowerLeg"] = bone(knee, ankle, hint) * CF(0, -0.4, 0)
		out[side .. "Foot"] = CF(ankle) * ANG(-lift * 0.9 + down * 0.5, sign * -0.12, 0) * CF(0, -0.04, -0.12)
	end
	leg("Left", -1, phase, legL)
	leg("Right", 1, phase + math.pi, legR)

	return out
end

-- Из положений деталей получаем Motor6D.Transform для каждого сустава
function Pose.transforms(cf: { [string]: CFrame }): { [string]: CFrame }
	local out = {}
	for _, j in Rig.Joints do
		local base = if j.P0 == "HumanoidRootPart" then CFrame.identity else cf[j.P0]
		out[j.Name] = (base * j.C0):Inverse() * cf[j.P1] * j.C1
	end
	return out
end

-- Глаза бойца относительно центра HumanoidRootPart: отсюда смотрит камера и вылетает пуля
function Pose.eye(crouch: number, down: number): Vector3
	local y = 1.72 - 1.04 * crouch
	y += (0.1 - y) * math.min(down, 1)
	y += (-1.7 - y) * math.clamp(down - 1, 0, 1) -- лёжа
	return V3(0, y, -0.22)
end

-- То же в мире, вместе с наклоном за угол
function Pose.eyeAt(root: BasePart, crouch: number, down: number, lean: number?): Vector3
	local k = (lean or 0) * (1 - math.clamp(down - 1, 0, 1) * 0.6)
	return root.Position + Pose.eye(crouch, down) + root.CFrame.RightVector * (k * 0.9) - V3(0, math.abs(k) * 0.18, 0)
end

return Pose
