--[[
	Процедурная поза бойца в осях HumanoidRootPart.
	Готовых анимаций нет: каждое положение считается из состояния — скорости, наклона головы,
	приседа, ранений, страха и оружия в руках. Поэтому хромота, падение и дрожь
	плавно смешиваются друг с другом.

	Этим же модулем пользуется сервер: он строит по позе настоящие хитбоксы.
]]
local Rig = require(script.Parent.Rig)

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

local function smooth(x: number): number
	x = math.clamp(x, 0, 1)
	return x * x * (3 - 2 * x)
end

export type State = {
	speed: number?, -- скорость по земле
	dir: Vector3?, -- направление движения в осях корня
	phase: number?, -- фаза шага
	t: number?, -- время, для дыхания и дрожи
	crouch: number?,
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
	reel: number?, -- 1 — тело дёргается под очередью
	daze: number?, -- контузия: шатает, рука у лица
	toss: number?, -- 0…1, бросок гранаты
	busy: boolean?, -- возится с зарядом
	gun: any?, -- GunModels.points(id)
}

function Pose.solve(s: State): { [string]: CFrame }
	local out: { [string]: CFrame } = {}
	local crouch, down, stress = s.crouch or 0, math.min(s.down or 0, 1), s.stress or 0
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
	local dip = (legL * onLeft + legR * onRight) * 0.26 * moving
	local roll = (legL * onLeft - legR * onRight) * 0.17 * moving + (legL - legR) * 0.05

	local breath = math.sin(t * (1.5 + stress * 4.5)) * (0.012 + stress * 0.012)
	local hip = 0.05 + crouch * 0.92 + run * 0.06 + dip - math.cos(phase * 2) * 0.05 * run
	hip += (1.6 - hip) * down
	hip += (s.reel or 0) * (0.28 + math.abs(math.noise(t * 6, 1.7)) * 0.3)

	local lean = (0.1 * -dir.Z * run + 0.16 * sprint + crouch * 0.24 + stress * 0.1) * (1 - down)
	if s.busy then
		lean += 0.4
	end
	local stance = (if long then -0.62 else -0.16) * (1 - sprint * 0.6)

	local lower = CF(roll * -0.3, -0.75 - hip, crouch * 0.12 + down * 0.1)
		* ANG(-lean * 0.35 + down * 0.1, stance * 0.35 + sinP * 0.1 * run, roll)
	local upper = lower
		* CF(0, 0.25, 0)
		* ANG(-lean * 0.65 + pitch * 0.32 * (1 - sprint) + down * 0.14 + breath, stance * 0.65 - sinP * 0.16 * run, -roll * 0.6)
		* CF(0, 0.75, 0)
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
	out.LowerTorso = lower
	out.UpperTorso = upper

	-- Испуганный боец дёргает головой, спокойный почти не двигает
	local scan = math.noise(t * (0.35 + stress * 1.6), 3.7) * (0.12 + stress * 0.55)
	local neck = (upper * CF(0, 0.75, 0)).Position
	local ready = s.ready or 0
	out.Head = CF(neck)
		* ANG(math.clamp(pitch * 0.82 - stress * 0.05, -1.1, 1.1) - down * 0.05 + (s.reel or 0) * 0.55 - (s.daze or 0) * 0.4, scan * (1 - ready * 0.7), -0.1 * ready * (if long then 1 else 0) + roll * 0.4)
		* CF(0, 0.6, 0)
	if lie > 0 then
		local rest = upper * CF(0, 0.75, 0) * ANG(if back then -0.25 + scan * 0.3 else 0.95 + pitch * 0.6, 0, if back then scan * 0.5 else 0) * CF(0, 0.6, 0)
		out.Head = out.Head:Lerp(rest, smooth(lie))
	end

	-- Руки ----------------------------------------------------------------
	local shoulderL = (upper * CF(-1.37, 0.5, 0)).Position
	local shoulderR = (upper * CF(1.37, 0.5, 0)).Position

	local function arm(side: string, sign: number, shoulder: Vector3, hand: CFrame)
		local wrist = (hand * CF(0, WRIST, 0)).Position
		local elbow, reach = bend(shoulder, wrist, ARM_A, ARM_B, V3(sign * 0.7, -1, 0.35))
		out[side .. "UpperArm"] = bone(shoulder, elbow, ARM_HINT) * CF(0, -0.45, 0)
		out[side .. "LowerArm"] = bone(elbow, reach, ARM_HINT) * CF(0, -0.45, 0)
		out[side .. "Hand"] = hand + (reach - wrist)
	end

	if gun then
		local shake = stress * 0.03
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
		arm("Right", 1, shoulderR, right)
		arm("Left", -1, shoulderL, left)
	elseif lie > 0.5 then
		-- одна рука зажимает рану, другая брошена в сторону
		local side = upper * CF(-1.75, -0.7, 0)
		arm("Left", -1, shoulderL, CF(V3(side.X, GROUND + 0.22, side.Z)) * ANG(math.pi / 2, 0, 0))
		arm("Right", 1, shoulderR, upper * CF(0.35, -0.75, if back then -0.68 else 0.2) * ANG(0.2, 0, 1.1))
	else
		local swing = sinP * 0.62 * run
		arm("Left", -1, shoulderL, CF(shoulderL + V3(-0.08, -1.86, -0.18 + swing)) * ANG(0.12, 0, 0))
		arm("Right", 1, shoulderR, CF(shoulderR + V3(0.08, -1.86, -0.18 - swing)) * ANG(0.12, 0, 0))
	end

	-- Ноги ----------------------------------------------------------------
	local function leg(side: string, sign: number, p: number, hurt: number)
		local hipPos = (lower * CF(sign * 0.48, -0.25, 0)).Position
		local reach = (0.26 + 0.6 * run) * moving * (1 - hurt * 0.4)
		local lift = math.max(0, math.cos(p)) * (0.12 + 0.46 * run) * moving * (1 - hurt * 0.65)
		local still = 1 - moving
		local foot = V3(sign * (0.5 + crouch * 0.12), GROUND + ANKLE + lift, sign * (0.22 + crouch * 0.42) * still * (if long then 1 else 0.6))
			+ dir * (math.sin(p) * reach)
		if air > 0 then
			foot += V3(0, 0.55 * air, (0.25 + sign * 0.3) * air)
		end
		if down > 0 then
			-- Сел на землю: одна нога вытянута, другая согнута
			local target = if sign < 0 then V3(-0.62, GROUND + ANKLE, -1.5) else V3(0.55, GROUND + ANKLE, -0.92)
			foot = foot:Lerp(target, smooth(down))
		end
		if lie > 0 then
			local along = lower * CF(sign * 0.55, -1.95 + (if hurt > 0.3 then 0 else 0.3), 0)
			foot = foot:Lerp(V3(along.X, GROUND + ANKLE + 0.1, along.Z), smooth(lie))
		end
		local knee, ankle = bend(hipPos, foot, LEG_A, LEG_B, if lie > 0.5 then V3(sign * 0.8, 0.4, 0) else V3(sign * 0.14, 0.12, -1))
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

return Pose
