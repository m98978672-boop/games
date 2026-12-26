--[[
	Разрушения: стены, ящики, мебель, магнитолы. Решает сервер, поэтому дыра одна для всех.

	Стена — прямоугольник. Дыра вычитается из него, остаток раскладывается на прямоугольники вокруг,
	куски без опоры падают. Детали — обычные Part, поэтому пули, гранаты и боты учитывают дыру сразу.

	Пулемёт грызёт одно место, пока оно не выкрошится; автомат и винтовка крошат слабее. Взрыв
	вырывает кусок целиком. Из карты через дыру не выпасть: стена пробивается насквозь, только если
	с обеих сторон есть куда встать (спрашиваем у сетки ботов). Земля и глухие здания не ломаются.

	Несущие стены (толще HEAVY и каждая пятая кирпичная, см. bearing) взрыв только обкалывает: дрон или
	граната их не возьмут, тонкую из них берёт лишь заряд, поставленный вплотную.

	Перекрытие копит нагрузку: близкие взрывы, выбитые под ним стены, люди сверху. Перегрузили — оно
	трещит полторы секунды и обваливается плитами: кто внизу, того давит, кто наверху — летит вниз.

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
local HEAVY = 1.9 -- каменная стена толще — несущая
local BEAR = 1.25 -- столько нагрузки держит перекрытие, см. strain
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
-- мелкие детали карты: корпус ящика, его обода, днища бочек — всё, что не стена
local loose: { BasePart } = {}
local pieces = 0
local source: Instance? = nil
local scanRods: (Instance) -> ()
local busyAt = 0

Breach.guard = function(_part: BasePart): boolean -- цистерны ведут свой счёт, см. Tanks
	return false
end

-- Подставляет Match: кого придавило плитой, и нельзя ли ронять перекрытие в этом месте
Breach.crush = function(_pos: Vector3, _r: number, _low: number, _high: number) end
Breach.above = function(_pos: Vector3, _r: number): number -- сколько людей стоит на плите
	return 0
end
Breach.keep = function(_pos: Vector3): boolean
	return false
end

local function kindOf(part: BasePart): string?
	local fx = Ballistics.surface(part.Material).fx
	if part.Material == Enum.Material.Plaster then
		return "plaster"
	end
	return if TOUGH[fx] then fx else nil
end

-- Каждая пятая длинная кирпичная стена дома — несущая. Считается от места: на одной карте всегда одни и те же
local function bearing(part: BasePart, thick: number, h: number, w: number): boolean
	local p = part.Position - Room.origin
	local n = math.sin(math.round(p.X) * 12.9 + math.round(p.Z) * 78.2) * 4375.5
	return thick >= 0.85 and math.min(h, w) >= 5 and math.max(h, w) >= 9 and n - math.floor(n) < 0.2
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
	if part.Name == "Furniture" and kind then -- мебель ломается целиком и никого не «держит»
		local bulk = (part.Size.X * part.Size.Y * part.Size.Z) ^ (1 / 3)
		info[part] = { d = 0, hp = TOUGH[kind][1] * math.clamp(bulk * 0.42, 0.25, 1.6), kind = kind, furniture = true }
		return
	end
	if not kind or m == Enum.Material.Glass or m == Enum.Material.Neon then
		return
	end
	local frame, thick, h, w = Smash.plane(part)
	local block = part:IsA("Part") and part.Shape == Enum.PartType.Block
	local long = math.max(h, w)
	-- столешница, полка, лавка: небольшая доска плашмя. Дыр в ней не бывает, ломается целиком
	local board = kind ~= "stone" and kind ~= "plaster" and long <= 9 and thick <= 0.7 and math.abs(frame.RightVector.Y) > 0.7
	if block and not board and thick <= THICK and math.min(h, w) >= 2.6 and #part:GetChildren() == 0 then
		local bank = {
			frame = frame, thick = thick, y = h / 2, z = w / 2, kind = kind, flat = math.abs(frame.RightVector.Y) > 0.7,
			hp = TOUGH[kind][1] * math.clamp(thick, 0.35, 3), look = part, solid = part.CanCollide,
			heavy = kind == "stone" and math.abs(frame.RightVector.Y) < 0.3 and (if thick >= HEAVY then 2 elseif bearing(part, thick, h, w) then 1 else 0) or 0,
			rects = { { part = part, y0 = -h / 2, y1 = h / 2, z0 = -w / 2, z1 = w / 2 } }, spots = {},
		}
		info[part] = { bank = bank, kind = kind }
		table.insert(banks, bank)
	elseif long <= 9 then
		local bulk = (part.Size.X * part.Size.Y * part.Size.Z) ^ (1 / 3)
		info[part] = { d = 0, hp = TOUGH[kind][1] * math.clamp(bulk * 0.6, 0.3, 3), kind = kind }
		table.insert(loose, part)
	end
end

--[[
	Ящик — это три детали: корпус и два обода; бочка — корпус и два днища
	(tools/builder.luau). Если выбить только корпус, обода повиснут в воздухе,
	а выстрел в обод ни к чему не ведёт. После сканирования деталь, чей центр
	попал внутрь другой, большей, записывается к ней в связку: держатся вместе,
	падают вместе.
]]
local function box(p: Vector3): (number, number, number)
	return math.floor(p.X / 6), math.floor(p.Y / 6), math.floor(p.Z / 6)
end

local function mark(p: Vector3): string
	local x, y, z = box(p)
	return x .. ":" .. y .. ":" .. z
end

local function bundle()
	local grid: { [string]: { BasePart } } = {}
	for _, p in loose do
		local s = p.Size * 0.5
		local c = p.Position
		-- деталь занимает все ячейки, до которых дотягивается её коробка
		for ix = math.floor((c.X - s.X) / 6), math.floor((c.X + s.X) / 6) do
			for iy = math.floor((c.Y - s.Y) / 6), math.floor((c.Y + s.Y) / 6) do
				for iz = math.floor((c.Z - s.Z) / 6), math.floor((c.Z + s.Z) / 6) do
					local key = ix .. ":" .. iy .. ":" .. iz
					local row = grid[key]
					if not row then
						row = {}
						grid[key] = row
					end
					table.insert(row, p)
				end
			end
		end
	end
	for _, a in loose do
		local row = grid[mark(a.Position)]
		if row then
			local va = a.Size.X * a.Size.Y * a.Size.Z
			local best, less = nil, math.huge
			for _, b in row do
				if b ~= a then
					local vb = b.Size.X * b.Size.Y * b.Size.Z
					local inB = b.CFrame:PointToObjectSpace(a.Position)
					local half = b.Size * 0.5 + Vector3.new(0.1, 0.1, 0.1)
					if vb > va * 1.8 and vb < less
					and math.abs(inB.X) <= half.X and math.abs(inB.Y) <= half.Y and math.abs(inB.Z) <= half.Z then
						local on = info[b]
						if on and on.kind == info[a].kind then
							best, less = b, vb
						end
					end
				end
			end
			if best then
				local rec, up = info[a], info[best]
				rec.owner = best
				up.with = up.with or {}
				table.insert(up.with, a)
			end
		end
	end
end

function Breach.scan(model: Instance)
	table.clear(info)
	table.clear(banks)
	table.clear(loose)
	pieces, busyAt = 0, 0
	source = model:FindFirstChild("Geometry") or model
	for _, d in (source :: Instance):GetDescendants() do
		if d:IsA("BasePart") then
			Breach.add(d)
		end
	end
	scanRods(source :: Instance) -- тяги, на которых висят трубы и вывески
	bundle() -- обода ящика знают, к какому корпусу они относятся
end

-- На детали стоят или по ней ходят: лестница, крыльцо, помост
local function holds(part: BasePart): boolean
	local cf, s = part.CFrame, part.Size
	local up = (math.abs(cf.RightVector.Y) * s.X + math.abs(cf.UpVector.Y) * s.Y + math.abs(cf.LookVector.Y) * s.Z) / 2
	local top = cf.Position.Y + up
	local rec = info[part]
	return part.CanCollide and not (rec and rec.furniture) and Nav.near(cf.Position, math.clamp(math.min(s.X, s.Z) / 2, 1, 3), top - 0.8, top + 0.8)
end

-- Можно ли пробить стену здесь: с обеих сторон должно быть место внутри карты
local function safe(bank, y: number, z: number, r: number): boolean
	if not bank.solid then
		return true
	end
	local at = (bank.frame * CFrame.new(0, y, z)).Position
	local n = bank.frame.RightVector
	if bank.flat then -- потолок и крыша: снизу комната, сверху никто не ходит
		return not Breach.keep(at) and Nav.near(at, 4, at.Y - 60, at.Y - 2) and not Nav.near(at, r + 1.5, at.Y - bank.thick, at.Y + bank.thick + 1)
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

-- То, что висело на стене в этом месте: полки, картины, розетки
local inside = OverlapParams.new()
inside.FilterType = Enum.RaycastFilterType.Include
inside.MaxParts = 40

local drop: (BasePart) -> ()
function drop(part: BasePart)
	local rec = info[part]
	if rec and rec.sound and part.Parent then
		wreck(part, "blast", Vector3.yAxis)
		return
	end
	-- обод сам не держится: удар по нему — это удар по ящику
	local up = rec and rec.owner
	if up and up ~= part and up.Parent and info[up] then
		drop(up)
		return
	end
	info[part] = nil
	if part.Parent then
		if rec and rec.furniture then -- по столу ходили — больше не ходят, а то, что на нём стояло, падает следом
			local s = part.Size
			local top = part.Position.Y + s.Y / 2
			Nav.shut(part.Position, math.max(s.X, s.Z) / 2, top - 0.5, top + 0.5)
			inside.FilterDescendantsInstances = { source :: Instance }
			for _, p in workspace:GetPartBoundsInBox(part.CFrame * CFrame.new(0, s.Y / 2 + 0.2, 0), Vector3.new(s.X * 0.9, 0.5, s.Z * 0.9), inside) do
				local on = info[p]
				if p ~= part and on and not on.bank and not on.sound and p.Position.Y > part.Position.Y and math.max(p.Size.X, p.Size.Z) <= math.max(s.X, s.Z) + 1.6 then
					task.delay(0.12, drop, p)
				end
			end
		end
		local kind, kids = if rec then rec.kind else "wood", rec and rec.with
		crumble(kind, part.CFrame, part.Size, part.Color)
		part:Destroy()
		if kids then -- вместе с корпусом уходят и обода, иначе они висят в воздухе
			for _, sib in kids do
				if sib.Parent then
					info[sib] = nil
					crumble(kind, sib.CFrame, sib.Size, sib.Color)
					sib:Destroy()
				end
			end
		end
	end
end

--[[
	Опоры. hold.luau ставит висящим деталям — трубам, вывескам, лампам,
	навесам, проводам — то, на чём они держатся в жизни: тонкие
	металлические тяги сечением до 0.42 студа. Раньше такая тяга была
	декорацией: её сбивали выстрелом или снимали взрывом, а труба
	продолжала висеть в воздухе — ровно та жалоба на «висящие модельки».

	При загрузке карты находится связь «тяга -> деталь»: вокруг каждого
	конца тяги ищем ближайшую прикреплённую деталь большего объёма (не
	такую же тягу и не конструкцию из SKIP). Дальше раз в треть секунды
	смотрим, живы ли опоры детали: тяга удалена или снята с крепления —
	значит держаться больше не на чем, и деталь падает сама: физика
	движка, а не подставка. Падает, а не рассыпается: упор можно
	отстрелить, и деталь должна лечь на землю целой, со своими следами
	от пуль на месте.

	Не роняем: детали тяжелее HEAVYD студа³ (это конструкция, а не
	труба), всё из SKIP, и то, что кроме тяги держится на чём-то ещё.
]]
local ROD = 0.42
local HEAVYD = 90
-- собственный зонд: общий ground объявлен ниже по файлу (в секции плит),
-- и на момент компиляции этой функции был бы просто nil
local rodGround = RaycastParams.new()
rodGround.FilterType = Enum.RaycastFilterType.Include
local rods: { [BasePart]: BasePart } = {}
local held: { [BasePart]: { BasePart } } = {}
local rig: { BasePart } = {}
local rodAt = 0

local function rodlike(part: BasePart): boolean
	if not part.Anchored or part.Material ~= Enum.Material.Metal or SKIP[part.Name] then
		return false
	end
	local z = part.Size
	return math.min(z.X, z.Y, z.Z) <= ROD and math.max(z.X, z.Y, z.Z) >= 1 and z.X * z.Y * z.Z <= 6
end

-- Деталь и так стоит на чём-то: на полу, на подоконнике, на другой
-- тяге. Такую снимать с крепления бессмысленно — она не висела.
local function rests(part: BasePart): boolean
	local cf, z = part.CFrame, part.Size
	local up = (math.abs((cf :: CFrame).RightVector.Y) * z.X + math.abs((cf :: CFrame).UpVector.Y) * z.Y
		+ math.abs((cf :: CFrame).LookVector.Y) * z.Z) / 2
	rodGround.FilterDescendantsInstances = { source :: Instance }
	local hit = workspace:Raycast((cf :: CFrame).Position - Vector3.new(0, up - 0.25, 0), Vector3.new(0, -0.9, 0), rodGround)
	return hit ~= nil and (hit.Instance :: BasePart) ~= part
end

local function release(part: BasePart)
	held[part] = nil
	part.Anchored = false
	part.CanCollide = true
	part.CollisionGroup = "Debris"
	part.AssemblyLinearVelocity = Vector3.new(rng:NextNumber(-0.6, 0.6), -0.6, rng:NextNumber(-0.6, 0.6))
	part.AssemblyAngularVelocity = Vector3.new(rng:NextNumber(-2.5, 2.5), rng:NextNumber(-1.5, 1.5), rng:NextNumber(-2.5, 2.5))
	-- скрип уходящей опоры слышно: иначе деталь снимается с места молча
	local z = part.Size
	pcall(function()
		Room.all("Slab", "Creak", (part :: BasePart).Position, math.max(z.X, z.Y, z.Z) / 2, math.min(z.X, z.Y, z.Z),
			(part :: BasePart).Position.Y, (part :: BasePart).Color, "metal", rng:NextInteger(1, 2 ^ 20))
	end)
end

scanRods = function(model: Instance)
	table.clear(rods)
	table.clear(held)
	table.clear(rig)
	local isRod: { [BasePart]: boolean } = {}
	for _, d in model:GetDescendants() do
		if d:IsA("BasePart") and rodlike(d :: BasePart) then
			isRod[d :: BasePart] = true
			table.insert(rig, d :: BasePart)
		end
	end
	if #rig == 0 then
		return
	end
	inside.FilterDescendantsInstances = { model }
	for _, rod in rig do
		local z = rod.Size
		local long = math.max(z.X, z.Y, z.Z) * 0.5 - 0.25
		local off = if z.X >= z.Y and z.X >= z.Z then Vector3.new(long, 0, 0)
			elseif z.Y >= z.Z then Vector3.new(0, long, 0) else Vector3.new(0, 0, long)
		local best, bestVol = nil :: BasePart?, 0
		for _, at in { rod.CFrame * CFrame.new(off), rod.CFrame * CFrame.new(-off) } do
			for _, p in workspace:GetPartBoundsInBox(at, Vector3.one * 1.9, inside) do
				local q = p.Size
				local vol = q.X * q.Y * q.Z
				if p ~= rod and not isRod[p] and not SKIP[p.Name] and p.Anchored and p.Transparency < 0.5
					and vol > bestVol and vol <= HEAVYD and math.max(q.X, q.Y, q.Z) <= 14 then
					best, bestVol = p, vol
				end
			end
		end
		if best then
			rods[rod] = best :: BasePart
			local row = held[best :: BasePart]
			if not row then
				row = {}
				held[best :: BasePart] = row
			end
			table.insert(row, rod)
		end
	end
end

-- Раз в треть секунды: у какой детали не осталось живых опор.
-- Проверка дешёвая (тяг на карте десятки), и ловит любой способ их
-- снять — выстрел, осколок, лом, обвал.
function Breach.step(_dt: number)
	local now = os.clock()
	if now < rodAt or #rig == 0 then
		return
	end
	rodAt = now + 0.34
	local i = 1
	while i <= #rig do
		local rod = rig[i]
		local piece = rods[rod]
		if rod.Parent and rod.Anchored then
			i += 1
		else
			table.remove(rig, i)
			rods[rod] = nil
			local row = piece and held[piece :: BasePart]
			local left = 0
			if row then
				local k = 1
				while k <= #row do
					local r = row[k]
					if r == rod or not r.Parent or not r.Anchored then
						table.remove(row, k)
					else
						left += 1
						k += 1
					end
				end
			end
			if piece and left == 0 and (piece :: BasePart).Parent and (piece :: BasePart).Anchored
				and not SKIP[(piece :: BasePart).Name] and not rests(piece :: BasePart) then
				release(piece :: BasePart)
			end
		end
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

local strain: (Vector3, number, number) -> ()

--[[
	Плита уже вырезана из перекрытия. Клиент роняет её на глазах, сервер через то же время давит тех, кто
	внизу, и кладёт на пол обломки, за которыми можно лечь.
]]
local ground = RaycastParams.new()
ground.FilterType = Enum.RaycastFilterType.Include
local function tumble(bank, y: number, z: number, r: number)
	local at = (bank.frame * CFrame.new(0, y, z)).Position
	ground.FilterDescendantsInstances = { source :: Instance }
	local hit = workspace:Raycast(at - Vector3.new(0, bank.thick / 2 + 0.6, 0), Vector3.new(0, -60, 0), ground)
	local floor = if hit then hit.Position.Y else at.Y - 10
	local gap = at.Y - bank.thick / 2 - floor
	if gap < 3 then
		return
	end
	local time = math.sqrt(2 * gap / 90)
	local seed = rng:NextInteger(1, 2 ^ 20)
	Room.all("Slab", "Fall", at, r, bank.thick, floor, bank.look.Color, bank.kind, seed)
	local home = source
	task.delay(time, function()
		if source ~= home or not (home :: Instance).Parent then
			return -- карту уже сменили
		end
		Breach.crush(Vector3.new(at.X, floor, at.Z), r, floor - 1, at.Y - bank.thick)
		-- мебель под плитой не выживает
		inside.FilterDescendantsInstances = { source :: Instance }
		for _, p in workspace:GetPartBoundsInBox(CFrame.new(at.X, floor + 2.5, at.Z), Vector3.new(r * 1.7, 4.4, r * 1.7), inside) do
			local rec = info[p]
			if rec and rec.furniture then
				drop(p)
			end
		end
		flush(Vector3.zero)
		if bank.kind == "stone" and pieces < HARD_LIMIT then
			local look = Random.new(seed)
			for n = 1, if r > 4 then 3 else 1 do
				local turn = look:NextNumber(0, 6.28)
				local p = Instance.new("Part")
				p.Name = "Rubble"
				p.Anchored, p.CanTouch = true, false
				p.Material, p.Color = Enum.Material.Concrete, bank.look.Color:Lerp(Color3.fromRGB(128, 122, 114), 0.4)
				p.Size = Vector3.new(r * look:NextNumber(0.45, 0.75), math.clamp(bank.thick * 0.8, 0.4, 0.8), r * look:NextNumber(0.4, 0.6))
				p.CFrame = CFrame.new(at.X + math.cos(turn) * r * 0.42 * (n - 1) / 2, floor + p.Size.Y * 0.35, at.Z + math.sin(turn) * r * 0.42 * (n - 1) / 2) * CFrame.Angles(look:NextNumber(-0.09, 0.09), turn, look:NextNumber(-0.09, 0.09))
				p.Parent = source
				pieces += 1
			end
		end
	end)
end

local function hole(bank, y: number, z: number, r: number, force: boolean?): boolean
	if #bank.rects == 0 or not force and not safe(bank, y, z, r) then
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
		if bank.flat and bank.solid and r >= 2.2 and bank.kind ~= "cloth" and not bank.quiet then
			tumble(bank, y, z, r)
		elseif not bank.flat and bank.solid and r >= 2.2 and bank.y > 3.4 then
			strain((bank.frame * CFrame.new(0, bank.y, z)).Position, 0.3, 4) -- стены под перекрытием стало меньше
		end
	end
	return hit
end

--[[
	Обвал. Плита трещит и сыплет пылью, и у тех, кто под ней, есть полторы секунды. Вместе с ней уходит
	всё, что лежало сверху: кровля, стяжка, мебель. Верхний этаж в этом месте боты больше не считают полом.
]]
local function collapse(bank, y: number, z: number, r: number)
	local at = (bank.frame * CFrame.new(0, y, z)).Position
	local home = source
	Room.all("Slab", "Creak", at, r, bank.thick, at.Y, bank.look.Color, bank.kind, 0)
	task.delay(1.5, function()
		if source ~= home or not (home :: Instance).Parent or #bank.rects == 0 or Breach.keep(at) then
			return
		end
		Nav.shut(at, r, at.Y - bank.thick, at.Y + bank.thick + 1.2)
		hole(bank, y, z, r, true)
		for _, top in banks do -- кровля прямо над плитой
			if top ~= bank and top.flat and #top.rects > 0 then
				local p = top.frame:PointToObjectSpace(at)
				if math.abs(p.X) < 1.6 + top.thick and math.abs(p.Y) < top.y and math.abs(p.Z) < top.z then
					top.quiet = true
					hole(top, p.Y, p.Z, r * 0.9, true)
					top.quiet = nil
				end
			end
		end
		inside.FilterDescendantsInstances = { source :: Instance }
		for _, p in workspace:GetPartBoundsInBox(CFrame.new(at.X, at.Y + 3.4, at.Z), Vector3.new(r * 1.4, 5.4, r * 1.4), inside) do
			local rec = info[p]
			if rec and not rec.bank and not rec.sound and math.max(p.Size.X, p.Size.Y, p.Size.Z) <= 9 then
				drop(p)
			end
		end
		flush(Vector3.zero)
	end)
end

-- Нагрузка на перекрытия возле точки. Складывается в пределах reach, лежит до конца половины
function strain(pos: Vector3, amount: number, reach: number)
	for _, bank in banks do
		if not bank.flat or not bank.solid or bank.kind ~= "stone" and bank.kind ~= "wood" or math.min(bank.y, bank.z) < 5 or #bank.rects == 0 then
			continue
		end
		local at = bank.frame:PointToObjectSpace(pos)
		if math.abs(at.X) > reach or math.abs(at.Y) > bank.y + 1 or math.abs(at.Z) > bank.z + 1 then
			continue
		end
		-- ближе метра-двух к краю плиту держит стена
		local y, z = math.clamp(at.Y, -bank.y + 3, bank.y - 3), math.clamp(at.Z, -bank.z + 3, bank.z - 3)
		bank.loads = bank.loads or {}
		local spot = nil
		for _, s in bank.loads do
			if (s.y - y) ^ 2 + (s.z - z) ^ 2 < 90 then
				spot = s
				break
			end
		end
		if not spot then
			spot = { y = y, z = z, d = 0 }
			table.insert(bank.loads, spot)
		end
		if spot.gone then
			continue
		end
		local grow = 1 / (1 + (spot.d * 2))
		spot.y, spot.z = spot.y + (y - spot.y) * grow, spot.z + (z - spot.z) * grow
		spot.d += amount
		local world = (bank.frame * CFrame.new(0, spot.y, spot.z)).Position
		local limit = BEAR * math.clamp(bank.thick / 0.8, 0.5, 2.5) * (if bank.kind == "wood" then 0.75 else 1)
		-- снизу должна быть комната, иначе падать некуда
		if spot.d + Breach.above(world, 7) * 0.15 >= limit and Nav.near(world, 4, world.Y - 40, world.Y - 5) and not Breach.keep(world) then
			spot.gone = true
			collapse(bank, spot.y, spot.z, rng:NextNumber(4.6, 7.2))
		end
	end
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
			if s.d >= bank.hp * 0.5 and bank.heavy == 0 and chipped < 5 and pieces < LIMIT then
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
	if spot.d < bank.hp or bank.heavy > 0 or pieces > LIMIT or now < busyAt then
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
	local scabs = {}
	if hard then
		-- волна бьёт снизу и сверху: чем ближе перекрытие и сильнее заряд, тем больше ему досталось
		for _, side in { 1, -1 } do
			for _, k in { 0.35, 0.9, 1.5 } do
				strain(pos + Vector3.new(0, side * reach * k, 0), reach * 0.075 * (1.7 - k), reach * 0.3)
			end
		end
	end
	for _, bank in banks do
		local limit = reach * TOUGH[bank.kind][2]
		local at = bank.frame:PointToObjectSpace(pos)
		local y, z = math.clamp(at.Y, -bank.y, bank.y), math.clamp(at.Z, -bank.z, bank.z)
		local gap = math.sqrt(math.max(0, math.abs(at.X) - bank.thick / 2) ^ 2 + (at.Y - y) ^ 2 + (at.Z - z) ^ 2)
		if gap < limit and #bank.rects > 0 and pieces < HARD_LIMIT and (hard or bank.kind ~= "stone" and bank.kind ~= "metal") then
			local size = math.max(0.9, math.sqrt(limit * limit - gap * gap))
			if bank.heavy == 2 or bank.heavy == 1 and (reach < 9.5 or gap > reach * 0.4) then
				-- несущую стену взрыв только обколол: облицовка осыпалась, арматура держит
				local face = bank.frame * CFrame.new(math.sign(at.X) * (bank.thick / 2 + 0.06), y, z)
				if #scabs < 10 then
					table.insert(scabs, { face, Vector3.new(0.12, math.min(size, 5), math.min(size, 5)), bank.look.Color })
				end
			else
				hole(bank, y, z, if bank.heavy == 1 then size * 0.55 else size)
			end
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
	if #scabs > 0 then
		Room.all("Smash", "scab", scabs, Vector3.zero)
	end
end

-- Для проверок: где перекрытия и какие стены несущие
Breach.banks = banks
Breach.strain = function(pos: Vector3, amount: number, reach: number)
	strain(pos, amount, reach)
end

function Breach.count(): number
	return pieces
end

return Breach
