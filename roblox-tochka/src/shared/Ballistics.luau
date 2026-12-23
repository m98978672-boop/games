--[[
	Баллистика, общая для сервера и клиента.
	Сервер считает по ней настоящие попадания, клиент — видимый полёт пули.
	Одинаковые входные данные дают одинаковую траекторию, поэтому картинка совпадает с уроном.
]]
local Ballistics = {}

Ballistics.Gravity = Vector3.new(0, -34, 0)
Ballistics.Drag = 0.16
Ballistics.MaxDistance = 700
-- Пуля отскакивает один раз и быстро гаснет. Раньше отскоков было до трёх подряд, а по металлу
-- вскользь они выпадали почти всегда, поэтому очередь звенела и искрила без конца.
Ballistics.MaxRicochets = 1
Ballistics.RicochetSpeed = 0.42
Ballistics.RicochetReach = 45 -- дальше отскочившая пуля не летит

export type Surface = { hard: number, rico: number, fx: string }

local M = Enum.Material
local function group(list, hard, rico, fx, out)
	for _, mat in list do
		out[mat] = { hard = hard, rico = rico, fx = fx }
	end
end

-- hard — сколько «пробивной силы» съедает один стад толщины, rico — склонность к рикошету
local SURFACES: { [Enum.Material]: Surface } = {}
group({ M.Concrete, M.Brick, M.Sandstone, M.Slate, M.Granite, M.Marble, M.Cobblestone, M.Pavement, M.Limestone, M.Basalt, M.Rock, M.Asphalt, M.Plaster, M.CeramicTiles }, 1.6, 0.24, "stone", SURFACES)
group({ M.Wood, M.WoodPlanks, M.Cardboard }, 0.4, 0.03, "wood", SURFACES)
group({ M.Metal, M.DiamondPlate, M.CorrodedMetal, M.Foil }, 2.2, 0.34, "metal", SURFACES)
group({ M.Glass, M.ForceField }, 0.1, 0, "glass", SURFACES)
group({ M.Sand, M.Ground, M.Grass, M.LeafyGrass, M.Mud, M.Salt }, 1, 0.05, "dirt", SURFACES)
group({ M.Snow, M.Ice, M.Glacier }, 0.7, 0.05, "snow", SURFACES)
group({ M.Fabric, M.Carpet, M.Leather, M.Rubber }, 0.25, 0, "cloth", SURFACES)
group({ M.Plastic, M.SmoothPlastic, M.Neon }, 0.6, 0.08, "plastic", SURFACES)
local DEFAULT: Surface = { hard = 1.2, rico = 0.1, fx = "stone" }

function Ballistics.surface(material: Enum.Material): Surface
	return SURFACES[material] or DEFAULT
end

-- Один шаг полёта: сопротивление воздуха + падение пули.
function Ballistics.step(pos: Vector3, vel: Vector3, dt: number): (Vector3, Vector3)
	local v1 = vel * math.exp(-Ballistics.Drag * dt) + Ballistics.Gravity * dt
	return pos + (vel + v1) * (0.5 * dt), v1
end

-- Разброс из общего зерна: клиент и сервер отклоняют пулю одинаково.
function Ballistics.spread(look: Vector3, degrees: number, seed: number): Vector3
	if degrees <= 0.001 then
		return look.Unit
	end
	local rng = Random.new(seed)
	local r = rng:NextNumber() * math.rad(degrees)
	local a = rng:NextNumber() * math.pi * 2
	local up = if math.abs(look.Unit.Y) > 0.98 then Vector3.xAxis else Vector3.yAxis
	local base = CFrame.lookAt(Vector3.zero, look, up)
	return (base * CFrame.Angles(math.sin(a) * r, math.cos(a) * r, 0)).LookVector
end

-- Направления дробин: пучок вокруг оси выстрела. Сервер и клиент получают его из одного зерна
function Ballistics.pellets(def, dir: Vector3, seed: number): { Vector3 }
	if not def.Pellets then
		return { dir }
	end
	local out = {}
	for i = 1, def.Pellets do
		out[i] = Ballistics.spread(dir, def.Spread * (if i <= 2 then 0.35 else 1), seed + i * 101)
	end
	return out
end

-- Луч против повёрнутого бокса. Возвращает долю пути 0…1 и нормаль.
function Ballistics.rayBox(from: Vector3, dir: Vector3, cf: CFrame, half: Vector3): (number?, Vector3?)
	local o = cf:PointToObjectSpace(from)
	local d = cf:VectorToObjectSpace(dir)
	local t0, t1 = 0, 1
	local normal = Vector3.zero
	local os, ds, hs = { o.X, o.Y, o.Z }, { d.X, d.Y, d.Z }, { half.X, half.Y, half.Z }
	local axes = { Vector3.xAxis, Vector3.yAxis, Vector3.zAxis }
	for i = 1, 3 do
		if math.abs(ds[i]) < 1e-7 then
			if math.abs(os[i]) > hs[i] then
				return nil, nil
			end
		else
			local a = (-hs[i] - os[i]) / ds[i]
			local b = (hs[i] - os[i]) / ds[i]
			local sign = -1
			if a > b then
				a, b = b, a
				sign = 1
			end
			if a > t0 then
				t0 = a
				normal = axes[i] * sign
			end
			t1 = math.min(t1, b)
			if t0 > t1 then
				return nil, nil
			end
		end
	end
	if normal == Vector3.zero then
		normal = -d.Unit
	end
	return t0, cf:VectorToWorldSpace(normal)
end

-- Расстояние от точки до отрезка: по нему считается свист пули и испуг.
function Ballistics.pointToSegment(p: Vector3, a: Vector3, b: Vector3): (number, Vector3)
	local ab = b - a
	local len2 = ab:Dot(ab)
	local t = if len2 > 1e-6 then math.clamp((p - a):Dot(ab) / len2, 0, 1) else 0
	local c = a + ab * t
	return (p - c).Magnitude, c
end

-- Толщина преграды по ходу пули (nil — толще, чем пуля способна пройти).
function Ballistics.thickness(hit: RaycastResult, dir: Vector3, max: number): number?
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = { hit.Instance }
	local back = workspace:Raycast(hit.Position + dir * max, -dir * max, params)
	if back then
		return math.max(0.02, (back.Position - hit.Position).Magnitude)
	end
	return nil
end

--[[
	Встреча с преградой. Возвращает "ricochet", "pass" или "stop", остаток силы и толщину.
	power — пробивная сила пули до удара, seed — общее зерно выстрела.
]]
function Ballistics.interact(hit: RaycastResult, dir: Vector3, power: number, seed: number, ricochets: number?): (string, number, number)
	local s = Ballistics.surface(hit.Material)
	local cos = math.abs(dir:Dot(hit.Normal))
	if cos < 0.3 and s.rico > 0 and (ricochets or 0) < Ballistics.MaxRicochets then
		local roll = Random.new(seed + 77):NextNumber()
		if roll < s.rico * (1.5 - cos * 3) then
			return "ricochet", power * 0.3, 0
		end
	end
	local thick = Ballistics.thickness(hit, dir, math.min(6, power / s.hard + 0.3))
	if thick then
		local cost = thick * s.hard
		if cost < power then
			return "pass", power - cost, thick
		end
	end
	return "stop", 0, 0
end

function Ballistics.reflect(dir: Vector3, normal: Vector3): Vector3
	return (dir - normal * (2 * dir:Dot(normal))).Unit
end

return Ballistics
