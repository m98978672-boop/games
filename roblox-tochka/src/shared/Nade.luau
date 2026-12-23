--[[
	Полёт гранаты. Сервер и клиенты считают его одинаковыми шагами по одним и тем же стенам,
	поэтому у всех граната летит плавно и ложится в одно место, а по сети идёт только бросок.
]]
local Nade = {}

Nade.STEP = 1 / 60
local GRAVITY = Vector3.new(0, -62, 0)
local RADIUS = 0.17

local params = RaycastParams.new()
params.FilterType = Enum.RaycastFilterType.Exclude
params.CollisionGroup = "Bullets"

function Nade.ignore(list: { Instance })
	params.FilterDescendantsInstances = list
end

-- Начальная скорость: сильный бросок или мягкий — под ноги и за угол
function Nade.launch(dir: Vector3, soft: boolean, carry: Vector3): Vector3
	local up = Vector3.new(0, if soft then 7 else 13, 0)
	return dir * (if soft then 27 else 66) + up + carry * 0.6
end

function Nade.new(pos: Vector3, vel: Vector3)
	return { pos = pos, vel = vel, rest = false, bounced = 0, left = 0 }
end

-- Один шаг. Возвращает силу удара, если граната стукнулась
function Nade.step(n): number?
	if n.rest then
		return nil
	end
	local dt = Nade.STEP
	n.vel += GRAVITY * dt
	local delta = n.vel * dt
	local len = delta.Magnitude
	if len < 1e-5 then
		return nil
	end
	local hit = workspace:Raycast(n.pos, delta.Unit * (len + RADIUS), params)
	if not hit then
		n.pos += delta
		return nil
	end
	local normal = hit.Normal
	local into = n.vel:Dot(normal)
	-- стекло не держит полкило железа: граната проходит насквозь, теряя скорость. Бьёт лист сервер (onGlass)
	if hit.Material == Enum.Material.Glass and hit.Instance.Transparency > 0.05 and -into > 9 and math.min(hit.Instance.Size.X, hit.Instance.Size.Y, hit.Instance.Size.Z) < 0.9 then
		if n.onGlass then
			n.onGlass(hit.Instance, hit.Position, n.vel.Unit)
		end
		n.pos = hit.Position + n.vel.Unit * 1.1
		n.vel *= 0.62
		n.bounced += 1
		return -into
	end
	local along = n.vel - normal * into
	-- металл звонче, песок и снег гасят удар
	local mat = hit.Material
	local soft = mat == Enum.Material.Sand or mat == Enum.Material.Snow or mat == Enum.Material.Grass or mat == Enum.Material.Ground or mat == Enum.Material.Fabric
	local spring = if soft then 0.16 elseif mat == Enum.Material.Metal or mat == Enum.Material.DiamondPlate then 0.44 else 0.36
	n.pos = hit.Position + normal * (RADIUS + 0.01)
	n.vel = along * (if normal.Y > 0.6 then (if soft then 0.55 else 0.78) else 0.72) - normal * (into * spring)
	n.bounced += 1
	if normal.Y > 0.6 and n.vel.Magnitude < 2.2 then
		n.rest = true
		n.vel = Vector3.zero
	end
	return -into
end

-- Продвинуть на dt секунд. onHit(сила) — на каждый заметный удар
function Nade.advance(n, dt: number, onHit: ((number) -> ())?)
	n.left += dt
	local guard = 0
	while n.left >= Nade.STEP and guard < 240 do
		n.left -= Nade.STEP
		guard += 1
		local power = Nade.step(n)
		if power and power > 3 and onHit then
			onHit(power)
		end
	end
end

-- Осколки: у сервера и у клиента одни и те же направления, поэтому скол на стене появляется там же,
-- где прошёл настоящий осколок. Рубашка рвётся в стороны, вверх и в землю уходит меньше.
Nade.SHARDS = 130
Nade.REACH = 1.8 -- во сколько раз осколки летят дальше ударной волны
function Nade.shards(seed: number): { Vector3 }
	local rng = Random.new(seed)
	local out = {}
	for i = 1, Nade.SHARDS do
		local a = rng:NextNumber() * math.pi * 2
		local y = rng:NextNumber(-0.12, 0.62) * rng:NextNumber()
		out[i] = Vector3.new(math.cos(a), y, math.sin(a)).Unit
	end
	return out
end

return Nade
