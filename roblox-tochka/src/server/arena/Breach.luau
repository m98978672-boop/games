--[[
	Разрушения: стены, ящики, мебель, магнитолы. Решает сервер, поэтому дыра одна для всех.

	Стена — прямоугольник. Дыра вычитается из него, остаток раскладывается на прямоугольники вокруг,
	куски без опоры падают. Детали — обычные Part, поэтому пули, гранаты и боты учитывают дыру сразу.

	Пулемёт грызёт одно место, пока оно не выкрошится; автомат и винтовка крошат слабее. Взрыв
	вырывает кусок целиком. Из карты через дыру не выпасть: стена пробивается насквозь, только если
	с обеих сторон есть куда встать (спрашиваем у сетки ботов). Пол и глухие здания не ломаются.

	Чтобы сервер не захлебнулся: счёт попаданий вместо новых деталей, не больше LIMIT кусков на карту,
	мелочь меньше CRUMB сразу становится крошкой, а крошку рисует только клиент.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Ballistics = require(Shared.Ballistics)
local Room = require(script.Parent.Room)
local Smash = require(script.Parent.Smash)
local Nav = require(script.Parent.Nav)

local Breach = {}

local LIMIT, HARD_LIMIT = 1100, 1700 -- кусков стен на карту: для пуль и для взрывов
local CRUMB = 0.45 -- полоска у́же отваливается вместе с дырой
local THICK = 3.2 -- толще — это уже здание, а не стена
local NEAR = 1.25 -- попадания в этом радиусе бьют в одно место
-- сколько урона держит стад толщины, и насколько легко материал поддаётся взрыву
local TOUGH = { stone = { 290, 1 }, plaster = { 150, 1.1 }, wood = { 85, 1.2 }, metal = { 520, 0.65 }, plastic = { 80, 1.2 }, cloth = { 45, 1.2 } }
-- насколько легко материал колют осколки
local CHIP = { stone = 1, plaster = 1.7, wood = 1.5, metal = 0.15, plastic = 1.6, cloth = 1.4 }
-- какая доля урона пули идёт в стену
local BITE = { MG = 1, Rifle = 0.5, AR = 0.22, Shotgun = 0.12, SMG = 0.08, Pistol = 0.05 }
local SKIP = { Building = true, Floor = true, Barrier = true, Epitaph = true, Bus = true, BusWheel = true, BusDoor = true, Target = true }
local SOUND = { Stereo = true, MusicBox = true }

local rng = Random.new()
local info: { [BasePart]: any } = {}
local banks: { any } = {}
local pieces = 0
local source: Instance? = nil
local busyAt = 0

Breach.guard = function(_part: BasePart): boolean -- цистерны ведут свой счёт, см. Tanks
	return false
end

local function kindOf(part: BasePart): string?
	local fx = Ballistics.surface(part.Material).fx
	if part.Material == Enum.Material.Plaster then
		return "plaster"
	end
	return if TOUGH[fx] then fx else nil
end

function Breach.add(part: BasePart)
	if SOUND[part.Name] then
		info[part] = { sound = true, d = 0, hp = 45, kind = "plastic" }
		return
	end
	if SKIP[part.Name] or part.Transparency >= 0.9 or not part.CanQuery or part:GetAttribute("Liquid") or Smash.isFragile(part) or Breach.guard(part) or Smash.lampOf(part) then
		return
	end
	local m = part.Material
	local kind = kindOf(part)
	if not kind or m == Enum.Material.Glass or m == Enum.Material.Neon then
		return
	end
	local frame, thick, h, w = Smash.plane(part)
	local block = part:IsA("Part") and part.Shape == Enum.PartType.Block
	local long = math.max(h, w)
	if block and thick <= THICK and math.min(h, w) >= 2.6 and #part:GetChildren() == 0 then
		local bank = {
			frame = frame, thick = thick, y = h / 2, z = w / 2, kind = kind, flat = math.abs(frame.RightVector.Y) > 0.7,
			hp = TOUGH[kind][1] * math.clamp(thick, 0.35, 3), look = part, solid = part.CanCollide,
			rects = { { part = part, y0 = -h / 2, y1 = h / 2, z0 = -w / 2, z1 = w / 2 } }, spots = {},
		}
		info[part] = { bank = bank, kind = kind }
		table.insert(banks, bank)
	elseif long <= 9 then
		local bulk = (part.Size.X * part.Size.Y * part.Size.Z) ^ (1 / 3)
		info[part] = { d = 0, hp = TOUGH[kind][1] * math.clamp(bulk * 0.6, 0.3, 3), kind = kind }
	end
end

function Breach.scan(model: Instance)
	table.clear(info)
	table.clear(banks)
	pieces, busyAt = 0, 0
	source = model:FindFirstChild("Geometry") or model
	for _, d in (source :: Instance):GetDescendants() do
		if d:IsA("BasePart") then
			Breach.add(d)
		end
	end
end

-- На детали стоят или по ней ходят: лестница, крыльцо, помост
local function holds(part: BasePart): boolean
	local cf, s = part.CFrame, part.Size
	local up = (math.abs(cf.RightVector.Y) * s.X + math.abs(cf.UpVector.Y) * s.Y + math.abs(cf.LookVector.Y) * s.Z) / 2
	local top = cf.Position.Y + up
	return part.CanCollide and Nav.near(cf.Position, math.clamp(math.min(s.X, s.Z) / 2, 1, 3), top - 0.8, top + 0.8)
end

-- Можно ли пробить стену здесь: с обеих сторон должно быть место внутри карты
local function safe(bank, y: number, z: number, r: number): boolean
	if not bank.solid then
		return true
	end
	local at = (bank.frame * CFrame.new(0, y, z)).Position
	local n = bank.frame.RightVector
	if bank.flat then -- потолок и крыша: снизу комната, сверху никто не ходит
		return Nav.near(at, 4, at.Y - 60, at.Y - 2) and not Nav.near(at, r + 1.5, at.Y - bank.thick, at.Y + bank.thick + 1)
	end
	local off = bank.thick / 2 + 2.4
	return Nav.near(at + n * off, 3, at.Y - 60, at.Y + 6) and Nav.near(at - n * off, 3, at.Y - 60, at.Y + 6)
end

-- Крошка для клиента копится за один удар и уходит одним пакетом на каждый материал
local dust: { [string]: { any } } = {}
local function crumble(kind: string, cf: CFrame, size: Vector3, color: Color3)
	local list = dust[kind]
	if not list then
		list = {}
		dust[kind] = list
	end
	if #list < 14 then
		table.insert(list, { cf, size, color })
	end
end
local function flush(dir: Vector3)
	for kind, list in dust do
		Room.all("Smash", kind, list, dir)
	end
	table.clear(dust)
end

--[[
	Магнитола гибнет на глазах: клиент рисует, как срывает крышку и динамики, песня плывёт и гаснет
	(см. client/Radio), а на ящике остаётся мёртвый корпус. how — «shot», «blast» или «wet».
]]
local function wreck(part: BasePart, how: string, dir: Vector3)
	info[part] = nil
	Room.all("Wreck", part.CFrame, part.Size, part.Color, dir, how)
	local shell = Instance.new("Part")
	shell.Name = "Shell"
	shell.Anchored, shell.CanCollide, shell.CanTouch = true, part.CanCollide, false
	shell.Size = part.Size * Vector3.new(0.92, if how == "blast" then 0.5 else 0.82, 0.9)
	shell.Color = part.Color:Lerp(Color3.fromRGB(18, 17, 16), if how == "wet" then 0.4 else 0.75)
	shell.Material = Enum.Material.CorrodedMetal
	shell.CFrame = part.CFrame * CFrame.new(0, (shell.Size.Y - part.Size.Y) / 2, 0) * CFrame.Angles(0, rng:NextNumber(-0.35, 0.35), if how == "wet" then 0 else rng:NextNumber(-0.12, 0.12))
	shell.Parent = part.Parent
	if part.Name == "MusicBox" and part.Parent and part.Parent.Name == "Music" then
		for _, d in part.Parent:GetChildren() do -- ручка, динамики и огоньки разлетелись
			if d.Name ~= "Crate" and d ~= shell and d ~= part then
				d:Destroy()
			end
		end
	end
	part:Destroy()
end

local function drop(part: BasePart)
	local rec = info[part]
	if rec and rec.sound and part.Parent then
		wreck(part, "blast", Vector3.yAxis)
		return
	end
	info[part] = nil
	if part.Parent then
		crumble(if rec then rec.kind else "wood", part.CFrame, part.Size, part.Color)
		part:Destroy()
	end
end

local function put(bank, r)
	local look = bank.look
	local p = Instance.new("Part")
	p.Name = "Piece"
	p.Anchored = true
	p.CanTouch = false
	p.CanCollide, p.CanQuery, p.CastShadow = look.CanCollide, look.CanQuery, look.CastShadow
	p.Material, p.Color, p.Transparency, p.Reflectance = look.Material, look.Color, look.Transparency, look.Reflectance
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	p.Size = Vector3.new(bank.thick, r.y1 - r.y0, r.z1 - r.z0)
	p.CFrame = bank.frame * CFrame.new(0, (r.y0 + r.y1) / 2, (r.z0 + r.z1) / 2)
	p.Parent = bank.home
	r.part = p
	info[p] = { bank = bank, kind = bank.kind }
	pieces += 1
end

local function gone(bank, r)
	if r.part then
		info[r.part] = nil
		if r.part ~= bank.look then
			pieces -= 1
			r.part:Destroy()
		else
			r.part.Parent = nil -- образец цвета и материала для кусков
		end
		r.part = nil
	end
end

local function chunk(bank, y0, y1, z0, z1)
	crumble(bank.kind, bank.frame * CFrame.new(0, (y0 + y1) / 2, (z0 + z1) / 2), Vector3.new(bank.thick, y1 - y0, z1 - z0), bank.look.Color)
end

-- Вычесть прямоугольник из кусков стены. Новые детали ставятся позже, когда готова вся дыра
local function cut(bank, a0: number, a1: number, b0: number, b1: number): boolean
	local out, hit = {}, false
	for _, r in bank.rects do
		local y0, y1, z0, z1 = math.max(r.y0, a0), math.min(r.y1, a1), math.max(r.z0, b0), math.min(r.z1, b1)
		if y0 >= y1 or z0 >= z1 then
			table.insert(out, r)
			continue
		end
		hit = true
		-- узкие полоски не оставляем
		y0 = if y0 - r.y0 < CRUMB then r.y0 else y0
		y1 = if r.y1 - y1 < CRUMB then r.y1 else y1
		z0 = if z0 - r.z0 < CRUMB then r.z0 else z0
		z1 = if r.z1 - z1 < CRUMB then r.z1 else z1
		chunk(bank, y0, y1, z0, z1)
		gone(bank, r)
		for _, n in { { r.y0, y0, r.z0, r.z1 }, { y1, r.y1, r.z0, r.z1 }, { y0, y1, r.z0, z0 }, { y0, y1, z1, r.z1 } } do
			if n[2] > n[1] and n[4] > n[3] then
				table.insert(out, { y0 = n[1], y1 = n[2], z0 = n[3], z1 = n[4] })
			end
		end
	end
	bank.rects = out
	return hit
end

-- Куски, не связанные с краем стены, держаться не могут
local function settle(bank)
	local queue, held, rects = {}, {}, bank.rects
	for _, r in rects do
		if r.y0 < -bank.y + 0.05 or r.y1 > bank.y - 0.05 or math.abs(r.z0 + bank.z) < 0.05 or math.abs(r.z1 - bank.z) < 0.05 then
			held[r] = true
			table.insert(queue, r)
		end
	end
	local i = 1
	while i <= #queue do
		local a = queue[i]
		i += 1
		for _, b in rects do
			if not held[b] and math.min(a.y1, b.y1) - math.max(a.y0, b.y0) > -0.02 and math.min(a.z1, b.z1) - math.max(a.z0, b.z0) > -0.02 then
				held[b] = true
				table.insert(queue, b)
			end
		end
	end
	for n = #rects, 1, -1 do
		local r = rects[n]
		if not held[r] then
			chunk(bank, r.y0, r.y1, r.z0, r.z1)
			gone(bank, r)
			table.remove(rects, n)
		end
	end
	for _, r in rects do
		if not r.part then
			put(bank, r)
		end
	end
end

-- То, что висело на стене в этом месте: полки, картины, розетки
local inside = OverlapParams.new()
inside.FilterType = Enum.RaycastFilterType.Include
inside.MaxParts = 40
local function strip(bank, y: number, z: number, r: number)
	inside.FilterDescendantsInstances = { source :: Instance }
	for _, p in workspace:GetPartBoundsInBox(bank.frame * CFrame.new(0, y, z), Vector3.new(bank.thick + 1.4, r * 1.7, r * 1.7), inside) do
		local rec = info[p]
		if rec and not rec.bank and not rec.sound and math.max(p.Size.X, p.Size.Y, p.Size.Z) <= 5 and not holds(p) then
			local at = bank.frame:PointToObjectSpace(p.Position)
			if math.abs(at.Y - y) < r and math.abs(at.Z - z) < r then
				drop(p)
			end
		end
	end
end

local function hole(bank, y: number, z: number, r: number): boolean
	if #bank.rects == 0 or not safe(bank, y, z, r) then
		return false
	end
	bank.home = bank.home or bank.look.Parent
	-- рваный край: несколько прямоугольников разной высоты
	local steps = if r > 2.4 then { { 1, 0.42 }, { 0.8, 0.72 }, { 0.5, 1 } } else { { 1, 0.62 }, { 0.6, 1 } }
	local hit = false
	for _, s in steps do
		local function edge()
			return rng:NextNumber(0.86, 1.14)
		end
		local a0, a1 = y - r * s[1] * edge(), y + r * s[1] * edge()
		local b0, b1 = z - r * s[2] * edge(), z + r * s[2] * edge()
		if not bank.flat and a0 < -bank.y + 1.2 then
			a0 = -bank.y -- порог по колено ни к чему: в дыру можно войти
		end
		hit = cut(bank, a0, a1, b0, b1) or hit
	end
	if hit then
		settle(bank)
		strip(bank, y, z, r)
	end
	return hit
end

-- Магнитола ещё держится: искрит и хрипит, см. client/Radio
local function batter(part: BasePart, rec, force: number, dir: Vector3): boolean
	rec.d += force
	if rec.d >= rec.hp then
		wreck(part, "shot", dir)
		return true
	end
	part:SetAttribute("Hurt", math.round(rec.d / rec.hp * 100) / 100)
	return false
end

-- Осколок. Рядом со взрывом они бьют в одно место десятками и выкрашивают кусок стены
local chipped = 0
function Breach.shard(part: Instance, pos: Vector3, dir: Vector3, force: number)
	local rec = info[part :: BasePart]
	if not rec or not (part :: Instance).Parent then
		return
	elseif rec.sound then
		batter(part :: BasePart, rec, force, dir)
		return
	end
	force *= CHIP[rec.kind] or 0
	local bank = rec.bank
	if not bank then
		rec.d += force
		if rec.d >= rec.hp and not holds(part :: BasePart) then
			drop(part :: BasePart)
		end
		return
	end
	local at = bank.frame:PointToObjectSpace(pos)
	bank.nicks = bank.nicks or {}
	for _, s in bank.nicks do
		if (s.y - at.Y) ^ 2 + (s.z - at.Z) ^ 2 < 2.4 then
			s.d += force
			if s.d >= bank.hp * 0.5 and chipped < 5 and pieces < LIMIT then
				chipped += 1
				s.d = 0
				hole(bank, s.y, s.z, rng:NextNumber(0.6, 1.05))
			end
			return
		end
	end
	if #bank.nicks > 24 then
		table.remove(bank.nicks, 1)
	end
	table.insert(bank.nicks, { y = at.Y, z = at.Z, d = force })
end

-- Осколки одного взрыва посчитаны: крошка уходит клиентам
function Breach.flush()
	chipped = 0
	flush(Vector3.zero)
end

--[[
	Жидкость. Струя из пробитой бочки или лужа под корпусом: сперва искрит, через секунду с небольшим
	замыкает. test отвечает, мокро ли в этой точке.
]]
function Breach.soak(test: (BasePart) -> boolean)
	for part, rec in table.clone(info) do
		if rec.sound and part.Parent and test(part) then
			rec.wet = (rec.wet or 0) + 1
			if rec.wet >= 4 then
				wreck(part, "wet", Vector3.yAxis)
			else
				part:SetAttribute("Wet", rec.wet)
			end
		end
	end
end

-- Пуля в детали карты. true — что-то отвалилось
function Breach.bullet(part: Instance, pos: Vector3, dir: Vector3, force: number, class: string): boolean
	local rec = info[part :: BasePart]
	if not rec or not (part :: Instance).Parent then
		return false
	elseif rec.sound then -- магнитолу берёт любой ствол
		return batter(part :: BasePart, rec, force, dir)
	end
	force *= BITE[class] or 0
	if force <= 0 then
		return false
	end
	local bank = rec.bank
	if not bank then
		rec.d += force
		if rec.d < rec.hp or holds(part :: BasePart) then
			return false
		end
		drop(part :: BasePart)
		flush(dir)
		return true
	end
	local at = bank.frame:PointToObjectSpace(pos)
	local spot, best = nil, NEAR
	for _, s in bank.spots do
		local gap = math.sqrt((s.y - at.Y) ^ 2 + (s.z - at.Z) ^ 2)
		if gap < best then
			spot, best = s, gap
		end
	end
	if not spot then
		spot = { y = at.Y, z = at.Z, d = 0 }
		table.insert(bank.spots, spot)
		if #bank.spots > 40 then
			table.remove(bank.spots, 1)
		end
	end
	spot.y, spot.z, spot.d = spot.y * 0.7 + at.Y * 0.3, spot.z * 0.7 + at.Z * 0.3, spot.d + force
	local now = os.clock()
	if spot.d < bank.hp or pieces > LIMIT or now < busyAt then
		return false
	end
	busyAt = now + 0.03 -- не больше одной дыры за кадр
	table.remove(bank.spots, table.find(bank.spots, spot))
	if not hole(bank, spot.y, spot.z, rng:NextNumber(0.95, 1.4)) then
		return false
	end
	flush(dir)
	return true
end

-- Взрыв. hard — берёт кирпич и бетон; граната выносит только доски и штукатурку
function Breach.blast(pos: Vector3, reach: number, hard: boolean)
	for _, bank in banks do
		local limit = reach * TOUGH[bank.kind][2]
		local at = bank.frame:PointToObjectSpace(pos)
		local y, z = math.clamp(at.Y, -bank.y, bank.y), math.clamp(at.Z, -bank.z, bank.z)
		local gap = math.sqrt(math.max(0, math.abs(at.X) - bank.thick / 2) ^ 2 + (at.Y - y) ^ 2 + (at.Z - z) ^ 2)
		if gap < limit and #bank.rects > 0 and pieces < HARD_LIMIT and (hard or bank.kind ~= "stone" and bank.kind ~= "metal") then
			hole(bank, y, z, math.max(0.9, math.sqrt(limit * limit - gap * gap)))
		end
	end
	local loose = {}
	for part, rec in table.clone(info) do
		if rec.bank or not part.Parent then
			continue
		end
		local gap = (part.Position - pos).Magnitude - part.Size.Magnitude * 0.3
		local limit = reach * TOUGH[rec.kind][2]
		if gap < limit * 0.9 and (hard or rec.sound or rec.kind ~= "stone" and rec.kind ~= "metal") and not holds(part) then
			drop(part)
		elseif gap < limit * 1.7 and not rec.sound then
			table.insert(loose, part)
		end
	end
	-- верх шкафа без самого шкафа в воздухе не висит
	if #loose > 0 and #loose < 160 then
		inside.FilterDescendantsInstances = { source :: Instance }
		for _ = 1, 2 do
			for _, part in loose do
				if part.Parent and #workspace:GetPartBoundsInBox(part.CFrame, part.Size + Vector3.one * 0.25, inside) <= 1 and not holds(part) then
					drop(part)
				end
			end
		end
	end
	flush(Vector3.zero)
end

function Breach.count(): number
	return pieces
end

return Breach
