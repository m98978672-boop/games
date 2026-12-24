--[[
	Ноги бота. Решения Bots принимает раз в 0,15 секунды, а шагает бот каждый кадр: здесь его
	ведут по маршруту плавно, как ведёт бойца человек. Он разгоняется и тормозит не мгновенно,
	держится своей стороны улицы, слегка плывёт в сторону, сбавляет ход, чтобы оглядеться,
	обходит товарищей, а в узком месте протискивается, а не прыгает.
	Тело поворачивает AlignOrientation: если крутить CFrame напрямую, у игроков бот дёргается.
]]
local Entities = require(script.Parent.Entities)
local Nav = require(script.Parent.Nav)

local Steer = {}

local UP = Vector3.new(0, 1, 0)
local ZERO = Vector3.zero
local ROOM = 3.4 -- ближе этого к товарищу бот посторонится

local solid = RaycastParams.new()
solid.FilterType = Enum.RaycastFilterType.Exclude
solid.RespectCanCollide = true

local function flat(v: Vector3): Vector3
	return Vector3.new(v.X, 0, v.Z)
end

function Steer.ignore(list: { Instance })
	solid.FilterDescendantsInstances = list
end

-- Идти прямо в точку: последний приказ отменяет прежний
function Steer.to(brain, point: Vector3)
	brain.to, brain.follow = point, false
end

function Steer.stop(brain)
	brain.to, brain.follow = nil, false
end

function Steer.moving(brain): boolean
	return brain.to ~= nil or brain.follow == true
end

-- Маршрут у каждого свой: точки сдвинуты к его стороне улицы, если там есть место
function Steer.lane(brain, points: { Vector3 }): { Vector3 }
	local side = brain.lane
	for i = 1, #points - 1 do
		local before = points[i - 1] or points[i]
		local along = flat(points[i + 1] - before)
		if along.Magnitude > 4 then
			local shift = along.Unit:Cross(UP) * side
			for _, k in { 1, 0.5 } do
				local p = points[i] + shift * k
				if Nav.flat(points[i] + UP * 3, p + UP * 3, 1) and Nav.flat(p + UP * 3, points[i + 1] + UP * 3, 1) and (i == 1 or Nav.flat(before + UP * 3, p + UP * 3, 1)) then
					points[i] = Vector3.new(p.X, points[i].Y, p.Z)
					break
				end
			end
		end
	end
	return points
end

-- Невысокая преграда по колено, а выше свободно: единственный случай, когда боту нужен прыжок
local function hop(ent, dir: Vector3, now: number, brain)
	local root = ent.root.Position
	if now < (brain.hopAt or 0) then
		return
	end
	if workspace:Raycast(root - UP * 1.7, dir * 2.4, solid) and not workspace:Raycast(root + UP * 0.9, dir * 3, solid) then
		brain.hopAt = now + 2.5
		ent.hum.Jump = true
	end
end

--[[
	Точка маршрута, к которой бот идёт сейчас. done — маршрут пройден, lost — точка не приближается:
	вызывающий построит дорогу заново, уже в обход этого места.
]]
local function along(ent, brain, now: number): (Vector3?, boolean)
	local path = brain.path
	local root = ent.root.Position
	local point = path[brain.step]
	while point and flat(point - root).Magnitude < (if brain.step == #path then 1.4 else 1.5) and math.abs(point.Y + 3 - root.Y) < 5 do
		brain.step += 1
		brain.best, brain.gainAt = math.huge, now
		point = path[brain.step]
	end
	if not point then
		brain.path, brain.follow = nil, false
		brain.arrived = now
		return nil, true
	end
	-- следующий поворот уже открыт: срезаем, не дойдя до угла
	if now > (brain.cutAt or 0) then
		brain.cutAt = now + 0.12
		local after = path[brain.step + 1]
		if after and flat(point - root).Magnitude < 10 and Nav.flat(root, after + UP * 3, 2) then
			brain.step += 1
			brain.best, brain.gainAt = math.huge, now
			point = after
		end
	end
	local gap = flat(point - root).Magnitude
	if gap < brain.best - 0.4 then
		brain.best, brain.gainAt = gap, now
	elseif now - brain.gainAt > 1.1 then
		brain.lost = root
		brain.gainAt = now
	end
	return point, brain.step == #path
end

function Steer.step(ent, brain, dt: number, now: number)
	local root = ent.root.Position
	local goal, last = brain.to, true
	if brain.follow then
		if brain.path then
			goal, last = along(ent, brain, now)
		else
			goal = nil
		end
	end
	if now < (brain.sideUntil or 0) and brain.side then
		goal, last = brain.side, true
	end
	local want = ZERO
	if goal then
		local to = flat(goal - root)
		local gap = to.Magnitude
		if gap > (if last then 0.45 else 0.2) then
			local dir = to.Unit
			local pace = if last then math.clamp(gap / 2.6, 0.4, 1) else 1
			if brain.follow and gap > 5 then
				-- человек не идёт по линейке
				dir = (dir + dir:Cross(UP) * math.noise(now * 0.45, brain.taste * 0.13) * 0.34).Unit
				-- и не бежит без остановки: иногда сбавляет ход, чтобы оглядеться
				if now > brain.lullAt then
					brain.lullAt = now + 5 + math.random() * 10
					if not brain.rush then
						brain.lullUntil = now + 0.4 + math.random() * 0.9
						brain.glance = (math.random() - 0.5) * 1.9
					end
				end
				if now < (brain.lullUntil or 0) then
					pace *= 0.5
				end
			end
			-- товарищ вплотную: расходимся, а не идём след в след
			local push = ZERO
			for _, mate in Entities.living(ent.team) do
				if mate ~= ent and mate.root then
					local off = flat(root - mate.root.Position)
					local d = off.Magnitude
					if d < ROOM and d > 0.05 and math.abs(mate.root.Position.Y - root.Y) < 4 then
						push += off.Unit * (1 - d / ROOM)
						-- тот, кто сзади, ещё и притормаживает
						if off.Unit:Dot(dir) < -0.6 then
							pace *= 0.72
						end
					end
				end
			end
			if push.Magnitude > 0.05 then
				local turned = dir + push * 0.8
				if turned.Magnitude > 0.1 and Nav.flat(root, root + turned.Unit * 2.4, 1) then
					dir = turned.Unit
				end
			end
			want = dir * pace
			if brain.follow and now - (brain.gainAt or now) > 0.45 then
				hop(ent, dir, now, brain)
			end
		elseif not brain.follow then
			brain.to = nil
		end
	end
	-- разгон и остановка не мгновенные; в бою ноги быстрее
	brain.go = (brain.go or ZERO):Lerp(want, 1 - math.exp(-dt * (if brain.target then 11 else 7)))
	local go = brain.go
	if want == ZERO and go.Magnitude < 0.08 then
		go = ZERO
		brain.go = ZERO
	end
	ent.hum:Move(go)
	-- удар ещё несёт тело: ноги гасят его не сразу
	local since = now - (ent.shoveAt or 0)
	if ent.shove and since < 0.35 then
		local v, k = ent.root.AssemblyLinearVelocity, 1 - since / 0.35
		local s = ent.shove
		if s.Y > 1 then
			v += UP * s.Y
			ent.shove = flat(s)
		end
		ent.root.AssemblyLinearVelocity = v:Lerp(Vector3.new(s.X * k + v.X * 0.4, v.Y, s.Z * k + v.Z * 0.4), math.min(1, dt * 30 * k))
	else
		ent.shove = nil
	end
end

local function wrap(d: number): number
	return (d + math.pi) % (math.pi * 2) - math.pi
end

-- Поворот с разгоном: плечи не щёлкают из стороны в сторону, а на резком развороте чуть проскакивают
function Steer.turn(ent, brain, dt: number, top: number)
	local want = brain.wantYaw
	if brain.follow and not brain.target and not brain.watching and brain.glance and os.clock() < (brain.lullUntil or 0) then
		want += brain.glance
	end
	local d = wrap(want - brain.yaw)
	local speed = math.clamp(d * 9, -top, top)
	brain.spin = (brain.spin or 0) + (speed - (brain.spin or 0)) * math.min(1, dt * 16)
	brain.yaw = wrap(brain.yaw + brain.spin * dt)
	local tilt = math.clamp((brain.wantPitch - brain.pitch) * 9, -top, top)
	brain.nod = (brain.nod or 0) + (tilt - (brain.nod or 0)) * math.min(1, dt * 16)
	brain.pitch += brain.nod * dt
	local align = ent.align
	if align then
		if not align.Enabled then
			align.Enabled = true
		end
		align.CFrame = CFrame.Angles(0, brain.yaw, 0)
	end
end

-- Бот лежит или его несут: поворачивать его нечем
function Steer.loose(ent)
	if ent.align then
		ent.align.Enabled = false
	end
end

function Steer.rig(ent)
	local spot = Instance.new("Attachment")
	spot.Name = "Turn"
	spot.Parent = ent.root
	local align = Instance.new("AlignOrientation")
	align.Mode = Enum.OrientationAlignmentMode.OneAttachment
	align.Attachment0 = spot
	align.MaxTorque = 1e7
	align.Responsiveness = 60
	align.CFrame = ent.root.CFrame.Rotation
	align.Parent = ent.root
	ent.align = align
end

return Steer
