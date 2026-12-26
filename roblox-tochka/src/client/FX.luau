--[[
	Эффекты из кубиков: крошка, искры, гильзы, капли и лужи, вспышки, дым, взрыв, протечки.
	Детали берутся из запаса и возвращаются в него, поэтому перестрелка не засоряет память.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Shared = ReplicatedStorage:WaitForChild("Shared", 15)
local Config = require(Shared:WaitForChild("Config", 10))
local Light = require(Shared:WaitForChild("Light", 10))
local Photometry = require(Shared:WaitForChild("Photometry", 10))
local Sounds = require(Shared:WaitForChild("Sounds", 10))
local Nade = require(Shared:WaitForChild("Nade", 10))
local State = require(script.Parent:WaitForChild("State", 10))
local Audio = require(script.Parent:WaitForChild("Audio", 10))
local Glow = require(script.Parent:WaitForChild("Glow", 10))
local Quality = require(script.Parent:WaitForChild("Quality", 10))
local Stain = require(script.Parent:WaitForChild("Stain", 10))

local FX = {}

local folder = Instance.new("Folder")
folder.Name = "Effects"
folder.Parent = workspace
FX.Folder = folder

local AWAY = CFrame.new(0, -5000, 0)
local GRAVITY = Vector3.new(0, -70, 0)
local rng = Random.new()

local function newPart(name: string): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CFrame = AWAY
	p.Parent = folder
	return p
end
FX.part = newPart

local params = RaycastParams.new()
params.FilterType = Enum.RaycastFilterType.Exclude
params.CollisionGroup = "Bullets"
Stain.setup(params)
local around: Instance?, lens: Instance? = nil, nil
local function ignore()
	local characters, camera = State.at("Characters"), workspace.CurrentCamera
	if characters == around and camera == lens then
		return
	end
	around, lens = characters, camera
	params.FilterDescendantsInstances = { folder, characters, camera :: Instance }
end

local function spread(dir: Vector3, k: number): Vector3
	return (dir + rng:NextUnitVector() * k).Unit
end

-- Пятна и пробоины: кольцо деталей, старые используются заново ----------------

-- Кольцо переживает карту: деталь, уничтоженная вместе со своей моделью,
-- отдаёт nil на Parent, и писать ей нельзя. Такие слоты просто наполняются
-- заново — иначе один уничтоженный объект убил бы весь эффект.
local function gone(p: Part?): boolean
	return p ~= nil and p.Parent == nil
end

local function ring(count: number, name: string)
	local list, at = {}, 0
	return function(): Part
		at = at % count + 1
		if not list[at] or gone(list[at]) then
			list[at] = newPart(name)
		end
		return list[at]
	end
end

-- пятна живут в своём кольце; индекс нужен, чтобы помнить, на какой детали пятно
local splats, splatAt = {}, 0
local function splatSlot(): (Part, number)
	splatAt = splatAt % 300 + 1
	local p = splats[splatAt]
	if not p or gone(p) then
		p = newPart("Splat")
		splats[splatAt] = p
	end
	return p, splatAt
end
local nextSplat = splatSlot
-- пробоины, потёки и следы живут в своих кольцах: у каждой детали есть пара, по которой
-- считаем, насколько её разглядеть издалека и сколько ей осталось до высыхания
local holes, holeAt, holeBase = {}, 0, {}
local rims, rimAt = {}, 0
local prints, printAt, printDry, printWet = {}, 0, {}, {}
local function holeSlot(): (Part, number)
	holeAt = holeAt % 260 + 1
	local p = holes[holeAt]
	if not p or gone(p) then
		p = newPart("Hole")
		holes[holeAt] = p
	end
	return p, holeAt
end
local function rimSlot(): Part
	rimAt = rimAt % 260 + 1
	local p = rims[rimAt]
	if not p or gone(p) then
		p = newPart("HoleRim")
		rims[rimAt] = p
	end
	return p
end
local nextHoleRim = rimSlot
local function printSlot(): (Part, number)
	printAt = printAt % 140 + 1
	local p = prints[printAt]
	if not p or gone(p) then
		p = newPart("Print")
		prints[printAt] = p
	end
	return p, printAt
end

--[[
	Метка принадлежит детали. Пробоина, ободок, пятно и след лежат не в мире, а
	на той детали, в которую попали: упал ящик — след уехал вместе с ним на то же
	место грани; разнесли ящик — следа больше нет. Хранится только сдвиг метки в
	системе координат детали, поэтому каждый кадр нужно всего одно сравнение
	CFrame — неподвижные стены (их подавляющее большинство) не стоят ничего.
	Кольца при этом не растут: запись снимается, как только слот берут под новую
	метку, и всего записей не больше HOST_MAX.
--]]
local hosted: { any } = {}
local drop: (any) -> () -- определена ниже: bind прячет вытесненные записи
local hosts = true -- false, если шаг привязки сорвался
local slotRec: { [string]: { [number]: any } } = { Hole = {}, HoleRim = {}, Splat = {}, Print = {} }
local HOST_MAX = 240

local function unhost(rec: any)
	if not rec.i then
		return
	end
	local last = hosted[#hosted]
	hosted[rec.i] = last
	if last then
		last.i = rec.i
	end
	table.remove(hosted)
	rec.i = nil
	for _, slot in rec.slots do
		local box2 = slotRec[slot.kind]
		if box2 and box2[slot.n] == rec then
			box2[slot.n] = nil
		end
	end
end

--[[
	kind+n — слот кольца, host — деталь, на которую легла метка, mark — сама
	метка, cf — куда метка легла в мире. Запись двигает ТОЛЬКО mark: host
	в rec.parts означает, что пробоина утащит за собой стену или ящик (а при
	вытеснении записи drop() отправит деталь под карту).
--]]
local function bind(kind: string, n: number, host: BasePart, mark: BasePart?, cf: CFrame, rec: any?)
	if not rec then
		rec = { host = host, was = host.CFrame, slots = {}, parts = {} }
		table.insert(hosted, rec)
		rec.i = #hosted
		while #hosted > HOST_MAX do
			drop(hosted[1]) -- иначе снятое с привязки пятно повиснет в воздухе
		end
	end
	local box = slotRec[kind]
	if not box then
		box = {}
		slotRec[kind] = box
	end
	local old = box[n]
	if old then
		unhost(old)
	end
	box[n] = rec
	table.insert(rec.slots, { kind = kind, n = n })
	if mark ~= nil and mark ~= host and not gone(mark) then
		table.insert(rec.parts, { part = mark, cf = rec.was:ToObjectSpace(cf) })
	end
	return rec
end

-- Детали нет — метка уходит в ящик, как и положено освободившейся детали
drop = function(rec: any)
	for _, q in rec.parts do
		if not gone(q.part) then
			q.part.CFrame = AWAY
		end
	end
	table.clear(rec.parts)
	unhost(rec)
end

local hmoved, hplaces = {}, {}

local function stepHosts()
	if #hosted == 0 then
		return
	end
	table.clear(hmoved)
	table.clear(hplaces)
	for i = #hosted, 1, -1 do
		local rec = hosted[i]
		local host = rec.host
		if not host.Parent or not host:IsDescendantOf(workspace) then
			drop(rec)
		else
			-- деталь метки могли убрать (новый раунд, снос): тащить её за
			-- собой запись не должна, иначе шаг падает на мёртвой детали
			for q = #rec.parts, 1, -1 do
				if gone(rec.parts[q].part) then
					table.remove(rec.parts, q)
				end
			end
			local at = host.CFrame
			if at.X ~= at.X or at.Y ~= at.Y or at.Z ~= at.Z then
				-- деталь ушла в NaN (снесённая физика, битый импорт): метки
				-- снимаем, иначе BulkMoveTo размажет их по пустоте
				drop(rec)
			elseif at ~= rec.was and #rec.parts > 0 then
				rec.was = at
				for _, q in rec.parts do
					table.insert(hmoved, q.part)
					table.insert(hplaces, at * q.cf)
				end
			end
		end
	end
	if #hmoved > 0 then
		workspace:BulkMoveTo(hmoved, hplaces, Enum.BulkMoveMode.FireCFrameChanged)
	end
end

--[[
	Ноль или NaN в нормали превращает lookAt в NaN-CFrame, а NaN в CFrame —
	это улетевшая в пустоту деталь (Studio рвёт её из физики молча). Поэтому
	нормаль всегда приводим к направлению, а координаты — к числам.
--]]
local function firm(v: Vector3, fallback: Vector3): Vector3
	if v.X == v.X and v.Y == v.Y and v.Z == v.Z and v.Magnitude > 0.02 then
		return v.Unit
	end
	return fallback
end

local function onSurface(pos: Vector3, normal: Vector3): CFrame
	local n = firm(normal, Vector3.yAxis)
	local at = if pos.X == pos.X and pos.Y == pos.Y and pos.Z == pos.Z then pos else Vector3.zero
	local up = if math.abs(n.Y) > 0.95 then Vector3.xAxis else Vector3.yAxis
	return CFrame.lookAt(at, at + n, up) * CFrame.Angles(0, 0, rng:NextNumber(0, 6.28))
end

-- Далеко от камеры мелочь не разглядеть, там её делаем меньше
local function tooFar(pos: Vector3): boolean
	local camera = workspace.CurrentCamera
	return camera ~= nil and (camera.CFrame.Position - pos).Magnitude > 110
end

function FX.hole(pos: Vector3, normal: Vector3, color: Color3, size: number, host: BasePart?)
	if host ~= nil and host:GetAttribute("Liquid") ~= nil then
		return -- в воде дырок не бывает: там брызги, см. Water
	end
	local p, at = holeSlot()
	holeBase[at] = size
	-- воронка от пули — это кратер, а не плоская точка: у него есть тёмное дно и светлый
	-- ободок, потому край даёт блик и пробоину видно даже через полкарты
	p.Size = Vector3.new(size, size, 0.05)
	p.Color = color:Lerp(Color3.new(0.04, 0.04, 0.05), 0.35)
	p.Material = Enum.Material.Slate
	p.Transparency = 0
	local cf = onSurface(pos + normal * 0.012, normal)
	p.CFrame = cf
	local rec = if host and host.Parent then bind("Hole", at, host, p, cf) else nil
	local rim = nextHoleRim()
	rim.Size = Vector3.new(size * 2.1, size * 2.1, 0.03)
	rim.Color = color:Lerp(Color3.new(1, 1, 1), 0.42)
	rim.Material = Enum.Material.Slate
	rim.Transparency = 0.45
	local rcf = onSurface(pos + normal * 0.004, normal)
	rim.CFrame = rcf
	if rec then
		bind("HoleRim", rimAt, host, rim, rcf, rec)
	elseif host and host.Parent then
		bind("HoleRim", rimAt, host, rim, rcf)
	end
end

-- Пятно крови. part — деталь, на которую легло: за её край не выходит, а что перехлестнуло, ложится на соседнюю сторону
function FX.splat(pos: Vector3, normal: Vector3, size: number, color: Color3, part: BasePart?, wrapped: boolean?)
	local sink = part ~= nil and part:GetAttribute("Liquid") ~= nil
	if sink then
		-- Жидкость не держит след сверху: копоть, масло и кровь уходят в толщу,
		-- где их и видно сквозь воду размытым пятном, а не лежат плёнкой на
		-- зеркале. Грани у объёма нет, поэтому раскладку по Stain пропускаем.
		pos -= normal * 0.42
		part = nil
	end
	local w, h = size, size * rng:NextNumber(0.6, 1)
	local cf = nil
	if part then
		local want = math.sqrt(w * w + h * h) / 2
		local u, v, room, cut = Stain.room(part, pos, normal, want)
		if cut then -- у края: пятно ровно по грани и обрезано по ней
			local a, b = math.min(room[1], w / 2), math.min(room[2], w / 2)
			local c, d = math.min(room[3], h / 2), math.min(room[4], h / 2)
			local mid = pos + u * ((b - a) / 2) + v * ((d - c) / 2)
			if not wrapped then
				for i, dir in { -u, u, -v, v } do
					local lost = (if i < 3 then w else h) / 2 - room[i]
					if lost > 0.05 then
						-- туда же, за ребро: только если та сторона открыта
						local edge = pos + dir * room[i]
						local hit = workspace:Raycast(edge + dir * 0.35 - normal * (lost / 2), dir * -0.5, params)
						if hit and hit.Instance == part and hit.Normal:Dot(dir) > 0.7 then
							FX.splat(hit.Position, hit.Normal, lost, color, part, true)
						end
					end
				end
			end
			w, h = a + b, c + d
			if w < 0.03 or h < 0.03 then
				return
			end
			local out = normal * 0.012
			cf = CFrame.fromMatrix(mid + out, u, normal:Cross(u))
		end
	end
	local p, splatAt = splatSlot()
	if sink then
		w, h = w * 1.4, h * 1.4 -- в объёме растекается шире
	end
	p.Size = Vector3.new(w, h, 0.04)
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Reflectance = 0.06
	p.Transparency = 0.05
	if sink then
		p.Transparency, p.Reflectance = 0.46, 0 -- мутный сгусток в воде, не плёнка
	end
	local here = cf or onSurface(pos + normal * 0.012, normal)
	p.CFrame = here
	if part and part.Parent then
		bind("Splat", splatAt, part, p, here)
	end
	TweenService:Create(p, TweenInfo.new(4, Enum.EasingStyle.Linear, Enum.EasingDirection.In, 0, false, Config.Gore.SplatTime), { Transparency = 1 }):Play()
end

-- Потёк вниз по стене: до нижнего края детали, но не дальше
local streaks, streakAt = {}, 0
local function streak(part: BasePart, at: Vector3, normal: Vector3, long: number, wide: number, color: Color3)
	local down = -Vector3.yAxis + normal * normal.Y
	if down.Magnitude < 0.3 then
		return
	end
	down = down.Unit
	local spot, d = Stain.fit(part, at, normal, wide)
	local u, v, room = Stain.room(part, spot, normal, long)
	for i, dir in { -u, u, -v, v } do
		if dir:Dot(down) > 0.9 then
			long = math.min(long, room[i])
		end
	end
	if long < 0.08 or d < 0.015 then
		return
	end
	streakAt = streakAt % 70 + 1
	local p = streaks[streakAt]
	if not p or not p.Parent then
		p = newPart("Streak")
		streaks[streakAt] = p
	end
	local top = spot + normal * 0.018
	p.Color, p.Material, p.Reflectance, p.Transparency = color, Enum.Material.SmoothPlastic, 0.1, 0.05
	p.Size = Vector3.new(d, 0.05, 0.02)
	p.CFrame = CFrame.lookAt(top + down * 0.025, top + down * 0.025 + normal, -down)
	local mid = top + down * (long / 2)
	TweenService:Create(p, TweenInfo.new(rng:NextNumber(3, 7), Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Size = Vector3.new(d, long, 0.02), CFrame = CFrame.lookAt(mid, mid + normal, -down) }):Play()
end

--[[
	Жидкость вытекает из раны. Сначала натекает пятно прямо под ней, потом из него
	выползают языки. Каждый язык сам ищет пол под собой, поэтому на лестнице жидкость
	спускается по ступеням, а у края стены останавливается. Деталь появляется, только
	когда до неё дошла очередь.
]]
local pools: { Part } = {}
local MAX_POOLS = 200

local function floorUnder(pos: Vector3, reach: number)
	local hit = workspace:Raycast(pos + Vector3.new(0, 0.5, 0), Vector3.new(0, -reach - 0.5, 0), params)
	return if hit and hit.Normal.Y > 0.6 then hit else nil
end

local function pool(at: RaycastResult, size: number, color: Color3, time: number)
	local spot, fit, cut, u, v = Stain.fit(at.Instance :: BasePart, at.Position, at.Normal, size)
	if cut then -- у края лужа не висит в воздухе: лишнее стекает по боку
		for i, dir in { -u, u, -v, v } do
			if cut[i] > 0.12 then
				local edge = at.Position + dir * (size / 2 - cut[i])
				local side = workspace:Raycast(edge + dir * 0.35 - at.Normal * 0.05, dir * -0.5, params)
				if side and side.Instance == at.Instance and side.Normal:Dot(dir) > 0.7 then
					for _ = 1, 2 do
						local along = at.Normal:Cross(dir) * rng:NextNumber(-0.35, 0.35) * fit
						streak(side.Instance :: BasePart, side.Position + along, side.Normal, rng:NextNumber(0.4, 1) * cut[i] * 2, rng:NextNumber(0.05, 0.16), color)
					end
				end
			end
		end
	end
	if fit < 0.1 then
		return
	end
	size = fit
	local p = table.remove(pools, if #pools >= MAX_POOLS then 1 else #pools + 1) or newPart("Puddle")
	p.Shape = Enum.PartType.Cylinder
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Reflectance = 0.16
	p.Transparency = 0.04
	p.Size = Vector3.new(0.04, 0.15, 0.15)
	-- пятна лежат на чуть разной высоте, иначе края мерцают
	local lift = 0.02 + rng:NextNumber(0, 0.018)
	p.CFrame = CFrame.lookAt(spot + at.Normal * lift, spot + at.Normal, Vector3.xAxis) * CFrame.Angles(0, math.pi / 2, 0)
	table.insert(pools, p)
	TweenService:Create(p, TweenInfo.new(time, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Size = Vector3.new(0.04, size, size) }):Play()
	-- со временем темнеет и перестаёт блестеть
	TweenService:Create(p, TweenInfo.new(50, Enum.EasingStyle.Linear, Enum.EasingDirection.In, 0, false, time), { Color = color:Lerp(Color3.new(0.06, 0.01, 0.01), 0.55), Reflectance = 0.02 }):Play()
end

function FX.bleed(part: BasePart, at: CFrame, power: number)
	if not Config.Gore.Fluids or not State.settings.fluids then
		return
	end
	local color = Config.Gore.Color:Lerp(Color3.new(0.05, 0, 0), 0.22)
	local time = Config.Gore.BleedTime
	task.spawn(function()
		-- пока тело падает, капает; лужа начинается, когда оно легло
		local begin = os.clock()
		while part.Parent and os.clock() - begin < 1.7 do
			local cf = part.CFrame * at
			FX.drops(cf.Position, cf.LookVector, 1, 4, 0.8)
			task.wait(0.12)
		end
		if not part.Parent or not Config.Gore.Pools then
			return
		end
		ignore()
		local wound = (part.CFrame * at).Position
		local base = floorUnder(wound, 7)
		if not base then
			return
		end
		pool(base, rng:NextNumber(1.7, 2.3) * power, color, time)
		local arms = {}
		local first = rng:NextNumber(0, 6.28)
		local count = if power > 0.8 then 4 else 2
		for i = 1, count do
			table.insert(arms, { angle = first + i * 6.28 / count + rng:NextNumber(-0.5, 0.5), pos = base.Position, alive = true })
		end
		for ring = 1, 4 do
			task.wait(time / 5)
			if not part.Parent then
				return
			end
			ignore()
			for _, arm in arms do
				if not arm.alive then
					continue
				end
				arm.angle += rng:NextNumber(-0.45, 0.45)
				local step = Vector3.new(math.cos(arm.angle), 0, math.sin(arm.angle)) * rng:NextNumber(0.4, 0.75) * power
				local from = arm.pos + Vector3.new(0, 0.12, 0)
				if workspace:Raycast(from, step * 1.3, params) then
					arm.alive = false -- упёрлась в стену
					continue
				end
				local ground = floorUnder(arm.pos + step, 6)
				if not ground then
					arm.alive = false
					continue
				end
				if arm.pos.Y - ground.Position.Y > 0.4 then -- стекает с уступа
					FX.drops(arm.pos + step, Vector3.new(0, -1, 0), 3, 2, 0.9)
				end
				arm.pos = ground.Position
				pool(ground, rng:NextNumber(1.1, 1.7) * power * (1 - ring * 0.13), color, time * 0.5)
			end
		end
	end)
end

-- Летящие кубики -----------------------------------------------------------------

local chips = {}
local spare: { Part } = {}

export type Chip = { life: number?, bounce: number?, splat: Color3?, spin: number?, sound: any?, gravity: number?, fade: boolean?, stay: number? }

-- Сколько секунд обломок лежит на полу: щепки от ящика видны дольше стекловаты,
-- пластик и стекло осыпаются быстрее. Нет записи — кусок тает, как раньше.
-- Мешковина и доски корпуса живут почти до конца раунда: в жизни после разбитого
-- ящика или мешков остаётся лежать то, из чего они были собраны.
local STAY = {
	wood = { 46, 110 }, glass = { 10, 20 }, metal = { 44, 100 }, plastic = { 26, 60 },
	cloth = { 70, 150 }, tile = { 50, 110 }, stone = { 60, 130 }, plaster = { 40, 90 },
	lamp = { 22, 44 },
}


function FX.chip(pos: Vector3, vel: Vector3, size: Vector3, color: Color3, material: Enum.Material, o: Chip?)
	if #chips >= Quality.get("chips") then
		-- Пул набит: выгоняем самого старого полежавшего — живой эффект важнее.
		-- Так обломки остаются на карте надолго, но не могут вытеснить пыль от
		-- только что брошенной гранаты.
		local gone = 0
		-- Уходить должен тот, что лежит дальше всего от глаз: иначе у ноги игрока
		-- обломки исчезали первыми, хотя именно их он и видит.
		local eye = workspace.CurrentCamera and workspace.CurrentCamera.CFrame.Position or Vector3.zero
		local best = -1.0
		for n, c in ipairs(chips) do
			if c.rest then
				local d = (c.pos - eye).Magnitude - (c.stay or 0) * 0.1
				if d > best then
					best, gone = d, n
				end
			end
		end
		if gone == 0 then
			return
		end
		local old = table.remove(chips, gone)
		old.part.CFrame = AWAY
		table.insert(spare, old.part)
	end
	local opts: Chip = o or {}
	local p = table.remove(spare) or newPart("Chip")
	p.Size = size
	p.Color = color
	p.Material = material
	p.Transparency = 0
	table.insert(chips, {
		part = p,
		pos = pos,
		seen = pos,
		vel = vel,
		rot = CFrame.Angles(rng:NextNumber(0, 6), rng:NextNumber(0, 6), 0),
		axis = rng:NextUnitVector(),
		spin = opts.spin or 12,
		life = opts.life or 0.8,
		age = 0,
		bounce = opts.bounce or 0.3,
		splat = opts.splat,
		sound = opts.sound,
		gravity = opts.gravity or 1,
		stay = opts.stay,
		size = size,
		rest = false,
	})
end

local moved: { BasePart } = {}
local places: { CFrame } = {}
local turn = false

--[[
	Огонь взрыва ведёт свой список: кубики берутся из ящика и возвращаются в него,
	поэтому на гранате не создаётся ни одной новой детали и не заводится ни одной
	лишней котировины. Весь веер пламени и крошка раскладываются на несколько кадров
	— взрыв перестает быть тем самым фризом.
]]
local spareFire: { Part } = {}
local spareCore: { Part } = {}
local fires: { any } = {}
local jobs: { any } = {}
local jobAt = 0.0
local FIRE_OUT = Color3.fromRGB(46, 43, 41)

-- Очередь по времени: очередная порция огня выходит, когда придёт её черёд
local function later(after: number, fn: () -> ())
	jobAt = math.max(jobAt + 0.001, os.clock() + after)
	table.insert(jobs, { at = jobAt, fn = fn })
end

local function take(list: { Part }, name: string): Part
	local p = table.remove(list)
	if not p then
		p = newPart(name)
	end
	p.Transparency = 0
	p.Parent = folder
	return p
end

-- Куб пламени: растёт, летит в сторону, остывает в дым
local function cube(at: CFrame, dir: Vector3, reach: number, time: number, size: number, color: Color3)
	if #fires >= 90 then
		return
	end
	local p = take(spareFire, "Fire")
	p.Material = Enum.Material.Neon
	p.Color = color
	p.Size = Vector3.one * size
	p.CFrame = at
	table.insert(fires, {
		part = p, t = 0, life = time, cool = 0.28, a = at.Position,
		b = at.Position + dir * reach + Vector3.new(0, reach * 0.4, 0), spin = rng:NextNumber(-1.6, 1.6),
	})
end

--[[
	Ядро взрыва: светящаяся сфера. Свет без теней — тени от вспышки стоят
	пересчёта карты теней на каждом кадре, а разглядеть их за треть секунды нельзя.
]]
local function core(pos: Vector3, radius: number, light: number)
	local has = 0
	for _, f in fires do
		if f.big then
			has += 1
		end
	end
	if has >= 3 then
		return
	end
	local p = take(spareCore, "Blast")
	p.Material = Enum.Material.Neon
	p.Color = Color3.fromRGB(255, 236, 190)
	p.Size = Vector3.new(4, 4, 4)
	p.CFrame = CFrame.new(pos + Vector3.new(0, 2, 0)) * CFrame.Angles(0.5, 0.7, 0.3)
	local glow = p:FindFirstChildOfClass("PointLight")
	if not glow then
		glow = Instance.new("PointLight")
		glow.Color = Color3.fromRGB(255, 186, 110)
		glow.Shadows = false
		glow.Parent = p
	end
	-- Дальность не назначена рукой: она считается из силы огня (6 яркости = ~1360
	-- кандел, свет виден на 90 студов), но запас не даём: пожар в подвале не должен
	-- освещать улицу сквозь перекрытие, поэтому пятно остаётся в границах карты.
	Photometry.aim(glow, 6, math.min(Photometry.reach(6 / Photometry.Fit), math.min(46, light) * 1.2))
	table.insert(fires, {
		part = p, big = true, light = glow, t = 0, life = 1.1, cool = 0.26,
		grow = radius * 0.42, a = p.CFrame.Position, b = p.CFrame.Position,
	})
end

local function stepFire(dt: number)
	for i = #fires, 1, -1 do
		local f = fires[i]
		f.t += dt
		local k = f.t / f.life
		if k >= 1 then
			f.part.CFrame = AWAY
			f.part.Parent = folder
			table.insert(if f.big then spareCore else spareFire, f.part)
			table.remove(fires, i)
		else
			local e = 1 - (1 - k) ^ 2
			if f.big then
				f.part.Size = Vector3.one * (4 + math.min(1, k / 0.28) * f.grow)
				f.light.Brightness = 6 * (1 - k)
		Photometry.shape(f.light) -- догорающий огонь светит всё ближе
			else
				f.part.CFrame = CFrame.new(f.a + (f.b - f.a) * e) * CFrame.Angles(f.spin * k, f.spin * k * 0.6, 0)
			end
			if k < f.cool then
				f.part.Transparency = 0
			else
				f.part.Material = Enum.Material.SmoothPlastic
				f.part.Color = FIRE_OUT
				f.part.Transparency = (k - f.cool) / (1 - f.cool)
			end
		end
	end
end

-- Восемь дел на кадр: вспышка гаснет за полсекунды, а не одним ударом по кадрам
local function stepJobs(budget: number)
	local now = os.clock()
	local n = 0
	while #jobs > 0 and jobs[1].at <= now and n < budget do
		local j = table.remove(jobs, 1)
		n += 1
		j.fn()
	end
end

--[[
	Запас на готовке: карту загрузили — кубики уже лежат в ящике, и первый взрыв
	не тратит кадр на создание восьмидесяти деталей.
]]
function FX.warm()
	while #spareFire < 24 do
		local p = newPart("Fire")
		p.CFrame = AWAY
		table.insert(spareFire, p)
	end
	while #spareCore < 3 do
		local p = newPart("Blast")
		p.CFrame = AWAY
		table.insert(spareCore, p)
	end
end


function FX.step(dt: number)
	dt = math.min(dt, 0.05)
	FX.dry(dt)
	-- Привязка следов к деталям — гость в чужом доме: одна ошибка не должна
	-- останавливать весь шаг эффектов, иначе пробоины замрут по всей карте.
	if hosts ~= false then
		local ok, why = pcall(stepHosts)
		if ok == false then
			hosts = false
			-- warn() в Output игрок не видит, а молчаливая остановка привязки
			-- выглядит как «следы опять висят». Поднимаем ошибку в доску
			-- ошибок на экране (см. Main.client) и живём дальше. Настоящую
			-- причину пишем целиком: без неё править вслепую.
			task.spawn(function()
				error("FX: привязка следов к деталям отключена — шаг сорвался: "
					.. tostring(why) .. ". Пришлите этот текст вместе со скриншотом", 0)
			end)
		end
	end
	stepJobs(8)
	stepFire(dt)
	if #chips == 0 then
		return
	end
	ignore()
	turn = not turn
	table.clear(moved)
	table.clear(places)
	for i = #chips, 1, -1 do
		local c = chips[i]
		c.age += dt
		local done = c.age > c.life
		if not done and not c.rest then
			c.vel += GRAVITY * (dt * c.gravity)
			local delta = c.vel * dt
			-- стену ищем через кадр, сразу за два шага: крошке точнее не нужно, а лучей вдвое меньше
			local hit = nil
			if (i % 2 == 0) == turn then
				hit = workspace:Raycast(c.seen, (c.pos + delta - c.seen) * 1.05, params)
				c.seen = if hit then hit.Position + hit.Normal * (c.size.Y * 0.5) else c.pos + delta
			end
			if hit then
				if c.splat then
					FX.splat(hit.Position, hit.Normal, c.size.X * rng:NextNumber(1.8, 3.2), c.splat, hit.Instance)
					done = true
				else
					local n = hit.Normal
					c.vel = (c.vel - n * (2 * c.vel:Dot(n))) * c.bounce
					c.pos = hit.Position + n * (c.size.Y * 0.5)
					c.spin *= 0.6
					if c.sound then
						Audio.at(c.sound, c.pos, { max = 26, min = 3, wall = false })
						c.sound = nil
					end
					if c.vel.Magnitude < 2.4 and n.Y > 0.6 then
						c.rest = true
						if c.stay then -- обломки лежат, а не тают на глазах
							c.life = c.age + c.stay
						end
					end
				end
			else
				c.pos += delta
			end
			c.rot = CFrame.fromAxisAngle(c.axis, c.spin * dt) * c.rot
		end
		if done then
			local free = true
			if not c.rest and c.size.Magnitude > 0.35 then
				-- Кусок умер в воздухе — не оставляем его висеть: опускаем на то, что
				-- под ним, и там он лежит своё время. Под пустотой убираем сразу.
				local below = workspace:Raycast(c.pos, Vector3.yAxis * -60, params)
				if below and below.Normal.Y > 0.6 then
					c.pos = below.Position + Vector3.yAxis * (c.size.Y * 0.5 + 0.01)
					c.rot = CFrame.Angles(0, rng:NextNumber(0, 6.283), 0)
					c.part.Size = c.size
					c.rest, c.still, c.age, c.life = true, true, 0, c.stay or 6
					table.insert(moved, c.part)
					table.insert(places, CFrame.new(c.pos) * c.rot)
					free = false
				end
			end
			if free then
				c.part.CFrame = AWAY
				table.insert(spare, c.part)
				table.remove(chips, i)
			end
		else
			local left = c.life - c.age
			if left < 0.25 then
				c.part.Size = c.size * math.max(0.08, left / 0.25)
			end
			if not c.still then -- улеглась: больше не двигаем
				c.still = c.rest
				table.insert(moved, c.part)
				table.insert(places, CFrame.new(c.pos) * c.rot)
			end
		end
	end
	if #moved > 0 then
		workspace:BulkMoveTo(moved, places, Enum.BulkMoveMode.FireCFrameChanged)
	end
end

-- Дым и пыль -----------------------------------------------------------------------

local puffs, puffAt = {}, 0
local function puff(pos: Vector3, normal: Vector3, color: Color3, size: number, count: number, life: number, speed: number)
	puffAt = puffAt % 18 + 1
	local p = puffs[puffAt]
	if not p then
		local spot = Instance.new("Attachment")
		spot.Name = "Puff"
		spot.Parent = workspace.Terrain
		local e = Instance.new("ParticleEmitter")
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"
		e.Rate = 0
		e.LightInfluence = 1
		e.Rotation = NumberRange.new(0, 360)
		e.RotSpeed = NumberRange.new(-40, 40)
		e.Drag = 4
		e.SpreadAngle = Vector2.new(28, 28)
		e.Parent = spot
		p = { spot = spot, e = e }
		puffs[puffAt] = p
	end
	p.spot.WorldCFrame = CFrame.lookAt(pos, pos + normal, if math.abs(normal.Y) > 0.95 then Vector3.xAxis else Vector3.yAxis) * CFrame.Angles(-math.pi / 2, 0, 0)
	local e = p.e
	e.Color = ColorSequence.new(color)
	e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, size * 0.3), NumberSequenceKeypoint.new(1, size) })
	e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.45), NumberSequenceKeypoint.new(1, 1) })
	e.Lifetime = NumberRange.new(life * 0.6, life)
	e.Speed = NumberRange.new(speed * 0.4, speed)
	e.Acceleration = Vector3.new(0, 1.4, 0)
	e:Emit(count)
end
FX.puff = puff

-- Попадание пули в мир ---------------------------------------------------------------

local GREY = Color3.fromRGB(40, 38, 36)
function FX.impact(pos: Vector3, normal: Vector3, kind: string, color: Color3, dir: Vector3, power: number, host: BasePart?)
	Audio.at(Sounds.Impact[kind] or Sounds.Impact.stone, pos, { max = 130, min = 6 })
	local out = (normal * 1.4 - dir * 0.4).Unit
	local n = if tooFar(pos) then 1 else math.floor(4 + power * 3)
	if kind == "metal" then
		FX.hole(pos, normal, Color3.fromRGB(28, 28, 30), 0.13, host)
		for _ = 1, n + 3 do
			FX.chip(pos, spread(out, 0.8) * rng:NextNumber(14, 34), Vector3.new(0.045, 0.045, 0.12), Color3.fromRGB(255, 196, 96), Enum.Material.Neon, { life = rng:NextNumber(0.15, 0.4), bounce = 0.4 })
		end
		return
	elseif kind == "glass" then
		FX.hole(pos, normal, Color3.fromRGB(225, 240, 246), 0.24, host)
		for _ = 1, n + 4 do
			local s = rng:NextNumber(0.05, 0.14)
			FX.chip(pos, spread(out, 0.9) * rng:NextNumber(5, 14), Vector3.new(s, s * 0.3, s), Color3.fromRGB(200, 226, 236), Enum.Material.Glass, { life = 1 })
		end
		return
	elseif kind == "dirt" or kind == "snow" then
		puff(pos, normal, color, 1.7, 5, 0.7, 7)
		for _ = 1, n do
			local s = rng:NextNumber(0.06, 0.16)
			FX.chip(pos, spread(out, 0.5) * rng:NextNumber(6, 16), Vector3.new(s, s, s), color, Enum.Material.Sand, { life = 0.8 })
		end
		return
	end
	FX.hole(pos, normal, if kind == "wood" then Color3.fromRGB(54, 34, 20) else GREY, 0.17, host)
	if kind ~= "cloth" then
		puff(pos, normal, color:Lerp(Color3.new(1, 1, 1), 0.25), 1.2 + power * 0.4, 4, 0.8, 6)
	end
	for _ = 1, n do
		local s = rng:NextNumber(0.05, 0.15)
		FX.chip(pos, spread(out, 0.7) * rng:NextNumber(6, 18), if kind == "wood" then Vector3.new(s * 0.5, s * 0.5, s * 2.4) else Vector3.new(s, s, s), color, if kind == "wood" then Enum.Material.Wood else Enum.Material.Concrete, { life = 1 })
	end
end

function FX.sparks(pos: Vector3, dir: Vector3)
	for _ = 1, 6 do
		FX.chip(pos, spread(dir, 0.35) * rng:NextNumber(18, 40), Vector3.new(0.04, 0.04, 0.16), Color3.fromRGB(255, 210, 120), Enum.Material.Neon, { life = 0.25 })
	end
end

-- Жидкость из бойца: кубические капли, которые оставляют квадратные следы ---------------

function FX.drops(pos: Vector3, dir: Vector3, count: number, speed: number, size: number?)
	if not Config.Gore.Fluids or not State.settings.fluids then
		puff(pos, dir, Color3.fromRGB(190, 180, 168), 0.9, 4, 0.5, 5)
		return
	end
	local color = Config.Gore.Color
	if tooFar(pos) then
		count = math.ceil(count * 0.3)
	end
	for _ = 1, count do
		local s = rng:NextNumber(0.06, 0.15) * (size or 1)
		local tone = color:Lerp(Color3.new(0.05, 0, 0), rng:NextNumber(0, 0.3))
		FX.chip(pos, spread(dir, 0.55) * rng:NextNumber(speed * 0.35, speed), Vector3.new(s, s, s), tone, Enum.Material.SmoothPlastic, { life = 1.6, splat = tone, spin = 8 })
	end
end

-- Дульная вспышка --------------------------------------------------------------------

-- За стеной ли точка: для взрывов и брызг
function FX.blocked(from: Vector3, to: Vector3): boolean
	ignore()
	return workspace:Raycast(from, to - from, params) ~= nil
end

--[[
	Выход пули. Кровь веером ложится на то, что за спиной: крупное пятно, брызги вокруг
	и потёки, которые ползут вниз по стене и останавливаются.
]]
function FX.spray(pos: Vector3, dir: Vector3, power: number)
	if not Config.Gore.Fluids or not State.settings.fluids or tooFar(pos) then
		return
	end
	ignore()
	local color = Config.Gore.Color
	local count = math.clamp(math.floor(2 + power * 4), 2, 11)
	for i = 1, count do
		local way = spread(dir, if i == 1 then 0.04 else 0.3)
		local hit = workspace:Raycast(pos, way * 13, params)
		if hit and hit.Instance.Transparency < 0.9 then
			local near = 1 - hit.Distance / 16
			local tone = color:Lerp(Color3.new(0.05, 0, 0), rng:NextNumber(0, 0.35))
			local size = (if i == 1 then rng:NextNumber(0.5, 0.95) else rng:NextNumber(0.1, 0.4)) * near * math.clamp(0.7 + power * 0.25, 0.7, 1.7)
			FX.splat(hit.Position, hit.Normal, size, tone, hit.Instance)
			if math.abs(hit.Normal.Y) < 0.3 and i <= 3 and size > 0.2 then
				local long = rng:NextNumber(0.5, 2.2) * near * math.min(1.6, 0.6 + power * 0.4)
				local side = hit.Normal:Cross(Vector3.yAxis) * rng:NextNumber(-0.3, 0.3) * size
				streak(hit.Instance :: BasePart, hit.Position + side, hit.Normal, long, rng:NextNumber(0.03, 0.07), tone)
			end
		end
	end
end

-- Кто наступил в лужу, ещё несколько шагов оставляет следы
function FX.wet(pos: Vector3): boolean
	for i = #pools, math.max(1, #pools - 60), -1 do
		local p = pools[i]
		local gap = p.Position - pos
		if math.abs(gap.Y) < 1.5 and gap.X * gap.X + gap.Z * gap.Z < (p.Size.Y * 0.5) ^ 2 then
			return true
		end
	end
	return false
end

function FX.print(pos: Vector3, look: Vector3, k: number)
	ignore()
	local hit = workspace:Raycast(pos + Vector3.new(0, 1, 0), Vector3.new(0, -2.5, 0), params)
	if hit and hit.Normal.Y > 0.7 then
		local spot, fit = Stain.fit(hit.Instance :: BasePart, hit.Position, hit.Normal, 0.86) -- на краю ступени отпечаток целиком на ней
		if fit < 0.3 then
			return
		end
		local p, at = printSlot()
		p.Size = Vector3.new(0.34, 0.85, 0.03) * Vector3.new(1, fit / 0.86, 1)
		p.Color, p.Material, p.Reflectance, p.Transparency = Config.Gore.Color, Enum.Material.SmoothPlastic, 0.04, 1 - 0.85 * k
		printDry[at], printWet[at] = os.clock(), p.Transparency
		local flat = Vector3.new(look.X, 0, look.Z)
		p.CFrame = CFrame.lookAt(spot + hit.Normal * 0.014, spot + hit.Normal, if flat.Magnitude > 0.1 then flat.Unit else Vector3.xAxis)
			if hit.Instance and (hit.Instance :: BasePart).Parent then
				-- след на полу: уедет вместе с полом, а не останется висеть
				bind("Print", at, hit.Instance :: BasePart, p, p.CFrame)
			end
	end
end

--[[
	Кровавый след: за телом, которое тащат, и за тем, кто ползёт с окровавленными ногами. key — что именно
	волочится, pos — где оно сейчас, k — сколько на нём крови. След тянется полосами: пока идут прямо,
	растёт последняя, поэтому длинный след — это десяток деталей, а не сотня.
]]
local smears, smearAt, smearDry, smearWet = {}, 0, {}, {}
local function smearSlot(): (Part, number)
	smearAt = smearAt % 260 + 1
	local p = smears[smearAt]
	if not p then
		p = newPart("Smear")
		smears[smearAt] = p
	end
	return p, smearAt
end
local trails: { [any]: any } = setmetatable({}, { __mode = "k" }) :: any
function FX.smear(key: any, pos: Vector3, width: number, k: number)
	if not Config.Gore.Fluids or not State.settings.fluids or k <= 0.02 then
		return
	end
	local t = trails[key]
	if t and (pos - t.raw).Magnitude < 0.3 then
		return
	end
	if tooFar(pos) then
		trails[key] = nil
		return
	end
	ignore()
	local hit = workspace:Raycast(pos + Vector3.new(0, 0.6, 0), Vector3.new(0, -2.4, 0), params)
	if not hit or hit.Normal.Y < 0.6 or hit.Instance.Transparency > 0.9 or hit.Instance:GetAttribute("Liquid") ~= nil then -- оторвалось от пола
		trails[key] = nil
		return
	end
	local part = hit.Instance :: BasePart
	local spot, wide = Stain.fit(part, hit.Position, hit.Normal, width)
	local gap = if t then spot - t.at else nil
	if not t or not gap or gap.Magnitude > 2.5 or math.abs(gap:Dot(hit.Normal)) > 0.08 or wide < width * 0.3 or t.normal:Dot(hit.Normal) < 0.99 then
		trails[key] = { raw = pos, at = spot, normal = hit.Normal, wide = wide, gone = if t then t.gone else 0 }
		return
	end
	local len = gap.Magnitude
	if len < 0.12 then
		return
	end
	t.raw = pos
	t.gone += len
	-- чем дальше тащат, тем суше след
	local wet = math.clamp(k * (1 - t.gone / 90), 0.16, 1)
	local dir = gap / len
	local p = t.strip
	if p and p.Name == "Smear" and t.stamp == p:GetAttribute("Stamp") and t.dir:Dot(dir) > 0.985 and t.long < 2.6 and wide >= t.size * 0.98 then
		t.long += len
	else
		local at
		p, at = smearSlot()
		smearDry[at], smearWet[at] = os.clock(), 0
		t.slot = at
		t.stamp = (p:GetAttribute("Stamp") or 0) + 1
		p:SetAttribute("Stamp", t.stamp)
		t.strip, t.dir, t.long, t.from = p, dir, len, t.at
		t.size = math.min(wide, t.wide) * rng:NextNumber(0.72, 1)
		p.Color = Config.Gore.Color:Lerp(Color3.new(0.05, 0, 0), rng:NextNumber(0.15, 0.4))
		p.Material, p.Reflectance = Enum.Material.SmoothPlastic, 0.1
		p.Transparency = 0.06 + (1 - wet) * 0.6
		t.lift = 0.012 + rng:NextNumber(0, 0.012)
	end
	local whole = spot - t.from
	p.Size = Vector3.new(t.size, whole.Magnitude, 0.03)
	local mid = (t.from + spot) / 2 + hit.Normal * t.lift
	p.CFrame = CFrame.lookAt(mid, mid + hit.Normal, whole.Unit)
	if t.slot then
		smearDry[t.slot], smearWet[t.slot] = os.clock(), p.Transparency
	end
	t.at, t.normal, t.wide = spot, hit.Normal, wide
end

--[[
	Кровь на полу не висит вечно: след сохнет, темнеет и исчезает — как в жизни, где
	через минуту-другую от капли остаётся пятнышко, а потом и оно стирается. Заодно этим
	же проходом подсвечиваем пробоины: издалека точка в четверть Studа просто растворяется,
	поэтому её размер растянута так, чтобы оставаться различимой на экране.
]]
local lodAt = 0
function FX.dry(dt: number)
	lodAt -= dt
	if lodAt > 0 then
		return
	end
	lodAt = 0.25
	local now, eye = os.clock(), workspace.CurrentCamera and workspace.CurrentCamera.CFrame.Position
	for i, p in smears do
		local born, wet = smearDry[i], smearWet[i]
		if born then
			local age = now - born
			if age > Config.Gore.PrintTime then
				smearDry[i] = nil
				p.Transparency = 1
			else
				p.Transparency = math.clamp(wet + age / Config.Gore.PrintTime, 0, 1)
			end
		end
	end
	for i, p in prints do
		local born, wet = printDry[i], printWet[i]
		if born then
			local age = now - born
			if age > Config.Gore.PrintTime * 0.8 then
				printDry[i] = nil
				p.Transparency = 1
			else
				p.Transparency = math.clamp(wet + age / (Config.Gore.PrintTime * 0.8), 0, 1)
			end
		end
	end
	if not eye then
		return
	end
	for i, p in holes do
		local base = holeBase[i]
		if base then
			local k = math.clamp((eye - p.Position).Magnitude * Config.Gore.HoleSeen, 1, Config.Gore.HoleCap)
			if k > 1.02 then
				p.Size = Vector3.new(base * k, base * k, 0.05)
			end
		end
	end
end

local flashes, flashAt = {}, 0
function FX.muzzle(cf: CFrame, power: number, quiet: boolean?, inView: boolean?)
	local pos = cf.Position
	puff(pos, cf.LookVector, Color3.fromRGB(196, 192, 184), (if inView then 0.5 else 1.1) * (0.7 + power * 0.3), if quiet then 2 else 3, 0.6, 5)
	if quiet then
		return
	end
	flashAt = flashAt % 10 + 1
	local f = flashes[flashAt]
	if not f then
		f = { newPart("Flash"), newPart("Flash"), newPart("Flash") }
		for _, p in f do
			p.Material = Enum.Material.Neon
		end
		local light = Instance.new("PointLight")
		light.Color = Color3.fromRGB(255, 190, 110)
		light.Shadows = false
		light.Parent = f[1]
		f.light = light
		flashes[flashAt] = f
	end
	local k = (0.8 + power * 0.35) * rng:NextNumber(0.75, 1.2) * (if inView then 0.55 else 1)
	local spin = rng:NextNumber(0, 1.57)
	f[1].Size = Vector3.new(0.16, 0.16, 1) * k
	f[2].Size = Vector3.new(0.62, 0.1, 0.24) * k
	f[3].Size = Vector3.new(0.1, 0.62, 0.24) * k
	f[1].Color = Color3.fromRGB(255, 240, 190)
	f[2].Color = Color3.fromRGB(255, 196, 96)
	f[3].Color = Color3.fromRGB(255, 196, 96)
	f[1].CFrame = cf * CFrame.new(0, 0, -0.5 * k)
	f[2].CFrame = cf * CFrame.new(0, 0, -0.14 * k) * CFrame.Angles(0, 0, spin)
	f[3].CFrame = f[2].CFrame
	-- дульная вспышка: яркость по калибровке, пятно — куда её видно, но без
	-- запаса через стену (иначе выстрел выдавал бы позицию через весь дом)
	local want = 1.6 + power * 0.6
	Photometry.aim(f.light, want, math.min(Photometry.reach(want / Photometry.Fit), (11 + power * 3) * 1.2))
	Glow.set(f.light, want)
	f.light.Shadows = inView == true -- своя вспышка бросает тени на стены
	f.light.Enabled = true
	local token = {}
	f.token = token
	task.delay(0.045, function()
		if f.token == token then
			f.light.Enabled = false
			for i = 1, 3 do
				f[i].CFrame = AWAY
			end
		end
	end)
end

function FX.shell(cf: CFrame, vel: Vector3, big: boolean?, class: string?)
	if class == "Shotgun" then -- пластиковая гильза с латунным донцем
		FX.chip(cf.Position, vel, Vector3.new(0.09, 0.09, 0.24), Color3.fromRGB(168, 32, 26), Enum.Material.SmoothPlastic, { life = 5, bounce = 0.36, spin = 20, sound = Sounds.Shell })
		return
	end
	local k = if big then 1.4 else 1
	FX.chip(cf.Position, vel, Vector3.new(0.042, 0.042, 0.13) * k, Color3.fromRGB(206, 162, 74), Enum.Material.Metal, { life = 3.5, bounce = 0.42, spin = 26, sound = Sounds.Shell })
end

-- Пар из пробитой трубы. Жидкости рисует Leaks
local steams = 0
function FX.steam(pos: Vector3, normal: Vector3)
	if steams > 7 then
		return
	end
	steams += 1
	Audio.at(Sounds.Steam, pos, { max = 60 })
	task.spawn(function()
		for _ = 1, 26 do
			puff(pos, normal, Color3.fromRGB(236, 238, 240), 2.6, 3, 1.1, 16)
			task.wait(0.09)
		end
		steams -= 1
	end)
end

-- Взрыв заряда ----------------------------------------------------------------------------

--[[
	Ударная волна — то, что в жизни идёт первым: сжатый воздух раздувается куполом,
	по земле расходится кольцо пыли, а экран коротко ведёт в сторону. Дешевле всего делать
	это двумя деталями с твином: никаких эмитентов и симуляции, а читается издалека лучше,
	чем огонь, потому что волна именно что прозрачная.
]]
function FX.wave(pos: Vector3, radius: number, k: number?)
	local camera = workspace.CurrentCamera
	local dist = if camera then (camera.CFrame.Position - pos).Magnitude else 0
	if dist > 420 then
		return
	end
	local power = (k or 1) * math.clamp(radius / 12, 0.45, 2.4)
	local dome = newPart("Wave")
	dome.Material = Enum.Material.Glass
	dome.Color = Color3.fromRGB(232, 236, 240)
	dome.Transparency = 0.82
	dome.Size = Vector3.one * radius * 0.35 * power
	dome.CFrame = CFrame.new(pos + Vector3.new(0, radius * 0.12, 0))
	local floor = workspace:Raycast(pos, Vector3.new(0, -26, 0), params)
	local skirt = newPart("Wave")
	skirt.Material = Enum.Material.Neon
	skirt.Color = Color3.fromRGB(196, 186, 168)
	skirt.Transparency = 0.72
	skirt.Size = Vector3.new(radius * 0.4, radius * 0.4, 0.05)
	skirt.CFrame = CFrame.new((floor and floor.Position or pos - Vector3.new(0, 1.4, 0)) + Vector3.new(0, 0.35, 0))
	local reach = radius * (2.2 + power)
	TweenService:Create(dome, TweenInfo.new(0.3 + power * 0.07, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Size = Vector3.one * reach, Transparency = 1,
	}):Play()
	TweenService:Create(skirt, TweenInfo.new(0.42 + power * 0.1, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Size = Vector3.new(reach, reach, 0.04), CFrame = skirt.CFrame * CFrame.new(0, radius * 0.24, 0), Transparency = 1,
	}):Play()
	task.delay(0.95, function()
		dome:Destroy()
		skirt:Destroy()
	end)
end

function FX.blast(pos: Vector3, radius: number, why: string?)
	local camera = workspace.CurrentCamera
	local dist = if camera then (camera.CFrame.Position - pos).Magnitude else 0
	FX.wave(pos, radius, 1)
	-- глаз не успевает зажмуриться: вспышка выбеливает кадр, дальше привыкание
	-- считает сам Light — ровно так же, как после сварки или выстрела в темноте
	local near = math.clamp(1 - dist / (radius * 6 + 30), 0, 1)
	if near > 0.05 then
		Light.glare(near * near * 1.15, why or "Взрыв")
	end
	Audio.at(Sounds.Explosion, pos, { volume = 2.2, max = 1200, min = 60, late = true })
	Audio.at(Sounds.ExplosionFar, pos, { volume = 1, max = 1200, min = 90, late = true })
	task.delay(0.6 + dist / 1150, function()
		Audio.at(Sounds.Debris, pos, { volume = 1.2, max = 260, min = 20 })
	end)

	core(pos, radius, radius * 1.4 + 12)

	--[[
		Веер пламени и крошка идут порциями: восемь дел на кадр, весь взрыв —
		за полсекунды. Глаз видит растущий огненный купол, а не один удар по кадрам.
	]]
	for i = 1, 26 do
		local dir = spread(Vector3.new(0, 0.7, 0), 1)
		local size = rng:NextNumber(2, 5)
		local reach = rng:NextNumber(0.12, 0.42) * radius
		local time = rng:NextNumber(0.7, 1.5)
		local hot = Color3.fromRGB(255, rng:NextInteger(120, 210), 60)
		local at = CFrame.new(pos + dir * 2) * CFrame.Angles(rng:NextNumber(0, 6), rng:NextNumber(0, 6), 0)
		later(0.012 * i, function()
			cube(at, dir, reach, time, size, hot)
		end)
	end
	--[[
		Крошка и грунт вылетают не в тот же кадр, что вспышка: свет идёт мгновенно,
		а отрывает землю ударной волной — у самой воронки это около одной десятой
		секунды, крупные куски волна переворачивает ещё позже. Раньше обломки
		стартовали синхронно с огнём, и взрыв выглядел плоской картинкой, а не
		нарастающим выбросом.
	]]
	for i = 1, 46 do
		local size = rng:NextNumber(0.15, 0.7)
		local vel = spread(Vector3.yAxis, 1.1) * rng:NextNumber(24, 72)
		local lag = 0.07 + rng:NextNumber(0, 0.2) + size * 0.45 + (i / 46) * 0.12
		later(lag, function()
			FX.chip(pos + Vector3.new(0, 1, 0), vel, Vector3.new(size, size, size), Color3.fromRGB(92, 84, 76), Enum.Material.Concrete)
		end)
	end
	-- пыль из-под волны: первый клубок встаёт, когда волна дошла до грунта
	for k = 0, 8 do
		task.delay(0.12 + k * 0.18, puff, pos + Vector3.new(rng:NextNumber(-4, 4), 2, rng:NextNumber(-4, 4)), Vector3.yAxis, Color3.fromRGB(62, 58, 55), 15, 5, 4.5, 14)
	end
	FX.scorch(pos, "Bomb")
end

-- Выброс частиц из точки: дым, огонь, искры. Живёт, пока не осядет последняя
local TEX = "rbxasset://textures/particles/"
local function burst(pos: Vector3, dir: Vector3, o: any)
	local spot = Instance.new("Attachment")
	spot.Name = "Burst"
	spot.Parent = workspace.Terrain
	spot.WorldCFrame = CFrame.lookAt(pos, pos + dir, if math.abs(dir.Unit.Y) > 0.95 then Vector3.xAxis else Vector3.yAxis) * CFrame.Angles(-math.pi / 2, 0, 0)
	local e = Instance.new("ParticleEmitter")
	e.Texture = TEX .. (o.tex or "smoke_main.dds")
	e.Rate = 0
	e.LightInfluence = o.lit or 1
	e.LightEmission = o.glow or 0
	e.Color = if o.to then ColorSequence.new(o.color, o.to) else ColorSequence.new(o.color)
	e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, o.size * 0.25), NumberSequenceKeypoint.new(0.3, o.size * 0.75), NumberSequenceKeypoint.new(1, o.size * (o.grow or 1)) })
	e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, o.clear or 0.15), NumberSequenceKeypoint.new(0.5, (o.clear or 0.15) + 0.25), NumberSequenceKeypoint.new(1, 1) })
	e.Lifetime = NumberRange.new(o.life * 0.6, o.life)
	e.Speed = NumberRange.new(o.speed * 0.3, o.speed)
	e.Drag = o.drag or 4
	e.Acceleration = Vector3.new(0, o.rise or 1.5, 0)
	e.SpreadAngle = Vector2.new(o.wide or 30, o.wide or 30)
	e.Rotation = NumberRange.new(0, 360)
	e.RotSpeed = NumberRange.new(-50, 50)
	e.Squash = NumberSequence.new(o.squash or 0)
	e.Parent = spot
	e:Emit(math.ceil(o.count * (if tooFar(pos) then 0.6 else 1)))
	task.delay(o.life + 0.3, spot.Destroy, spot)
end

local function flare(pos: Vector3, color: Color3, bright: number, range: number, time: number)
	local p = newPart("Blast")
	p.Transparency = 1
	p.Size = Vector3.one * 0.2
	p.CFrame = CFrame.new(pos)
	local light = Instance.new("PointLight")
	light.Color, light.Shadows = color, false -- тень от вспышки не дают: она живёт кадр
	-- Вспышка яркая и короткая: дальность берётся из её силы, но запаса не даём —
	-- иначе заряд освещал бы квартал сквозь стены
	light.Parent = p
	Photometry.aim(light, bright, math.min(Photometry.reach(bright / Photometry.Fit), range * 1.2))
	Glow.flash(light, bright, time)
	task.delay(time + 0.1, p.Destroy, p)
end

--[[
	Заряд на точке — главный взрыв игры: слепящая вспышка, кольцо пыли по земле, огненный шар,
	который поднимается столбом, летящие балки, пожар на месте. Звук приходит позже света.
]]
function FX.charge(pos: Vector3, radius: number)
	FX.blast(pos, radius, "Зарыв")
	flare(pos + Vector3.new(0, 6, 0), Color3.fromRGB(255, 214, 160), 9, 60, 1.6)
	burst(pos, Vector3.yAxis, { tex = "fire_main.dds", color = Color3.fromRGB(255, 226, 160), to = Color3.fromRGB(196, 62, 16), size = 26, life = 1.3, speed = 46, count = 40, wide = 70, glow = 0.9, lit = 0, rise = 12, clear = 0.05 })
	burst(pos + Vector3.new(0, 4, 0), Vector3.yAxis, { color = Color3.fromRGB(58, 50, 46), to = Color3.fromRGB(26, 24, 24), size = 34, life = 8, speed = 52, count = 42, wide = 26, rise = 7, clear = 0.05, drag = 2.2, grow = 1.4 })
	burst(pos + Vector3.new(0, 1, 0), Vector3.yAxis, { color = Color3.fromRGB(146, 128, 106), to = Color3.fromRGB(96, 88, 80), size = 20, life = 4.5, speed = 110, count = 60, wide = 88, rise = 0.6, clear = 0.2, drag = 3.4, grow = 1.7 })
	burst(pos + Vector3.new(0, 2, 0), Vector3.yAxis, { tex = "sparkles_main.dds", color = Color3.fromRGB(255, 190, 90), to = Color3.fromRGB(255, 90, 20), size = 1.2, life = 2.6, speed = 120, count = 90, wide = 80, glow = 1, lit = 0, rise = -26, drag = 0.8 })
	-- ударная волна бежит по земле
	local ring = newPart("Blast")
	ring.Shape = Enum.PartType.Cylinder
	ring.Material = Enum.Material.ForceField
	ring.Color = Color3.fromRGB(255, 240, 214)
	ring.Size = Vector3.new(1.5, 6, 6)
	ring.CFrame = CFrame.new(pos + Vector3.new(0, 1, 0)) * CFrame.Angles(0, 0, math.pi / 2)
	TweenService:Create(ring, TweenInfo.new(0.55, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Size = Vector3.new(0.6, radius * 3.2, radius * 3.2), Transparency = 1 }):Play()
	task.delay(0.6, ring.Destroy, ring)
	for i = 1, 16 do -- тяжёлые обломки
		local long = rng:NextNumber(1.2, 4)
		FX.chip(pos + Vector3.new(0, 2, 0), spread(Vector3.yAxis, 0.9) * rng:NextNumber(50, 105), Vector3.new(0.3, 0.3, long), if i % 2 == 0 then Color3.fromRGB(74, 70, 66) else Color3.fromRGB(104, 74, 48), if i % 2 == 0 then Enum.Material.Metal else Enum.Material.Wood, { life = rng:NextNumber(5, 9), bounce = 0.3 })
	end
	for i = 1, 6 do -- догорает
		local a = i / 6 * math.pi * 2
		local at = pos + Vector3.new(math.cos(a), 0, math.sin(a)) * rng:NextNumber(3, radius * 0.35)
		for k = 0, 9 do
			task.delay(0.7 + k * 0.8 + i * 0.1, burst, at, Vector3.yAxis, { tex = "fire_main.dds", color = Color3.fromRGB(255, 176, 80), to = Color3.fromRGB(150, 40, 10), size = 4 - k * 0.25, life = 1, speed = 5, count = 5, wide = 20, glow = 0.8, lit = 0, rise = 6 })
		end
	end
end

--[[
	Осколочная граната. У настоящей почти нет огня: миг вспышки, чёрно-серый выброс, кольцо пыли
	по земле, столб, который потом сносит, и осколки, которые секут стены вокруг.
]]
-- Пыль из-под упавшего тела
function FX.dust(pos: Vector3)
	burst(pos, Vector3.yAxis, { color = Color3.fromRGB(150, 143, 132), size = 1.8, count = 7, life = 0.9, speed = 5, wide = 85, clear = 0.5 })
end

--[[
	Взорвалась бочка с топливом. В отличие от гранаты, огня много: шар поднимается и чернеет,
	горящие брызги разлетаются, рваное железо скачет по полу, дым стоит столбом.
]]
function FX.fuel(pos: Vector3, radius: number)
	local up = Vector3.yAxis
	FX.wave(pos, radius, 1.4)
	local k = radius / 24
	Audio.at(Sounds.Explosion, pos, { volume = 2, max = 1000, min = 48, late = true, pitch = 0.86 })
	Audio.at(Sounds.Ignite, pos, { volume = 1.6, max = 400, min = 30, pitch = 0.7 })
	Audio.echo(Sounds.Explosion, pos, 1.6, 1000)
	Audio.at(Sounds.Debris, pos, { volume = 1, max = 200, min = 16 })
	flare(pos + up * 3, Color3.fromRGB(255, 168, 82), 6, math.min(60, 40 * k), 1.1)
	local hot, red = Color3.fromRGB(255, 208, 122), Color3.fromRGB(176, 48, 14)
	burst(pos + up, up, { tex = "fire_main.dds", color = hot, to = red, glow = 1, lit = 0, size = 9 * k, grow = 1.3, count = 22, life = 0.75, speed = 26 * k, wide = 80, drag = 5, rise = 12, clear = 0 })
	burst(pos + up * 2, up, { tex = "fire_main.dds", color = hot, to = red, glow = 1, lit = 0, size = 11 * k, grow = 1.5, count = 14, life = 1.5, speed = 20 * k, wide = 22, drag = 1.6, rise = 14, clear = 0.05 })
	burst(pos + up * 3, up, { color = Color3.fromRGB(26, 23, 21), to = Color3.fromRGB(70, 66, 62), size = 13 * k, grow = 1.7, count = 20, life = 5.5, speed = 22 * k, wide = 26, drag = 1.4, rise = 5, clear = 0.05 })
	burst(pos, up, { color = Color3.fromRGB(120, 110, 98), to = Color3.fromRGB(150, 142, 130), size = 6 * k, grow = 1.6, count = 14, life = 2, speed = 34 * k, wide = 88, drag = 6, rise = 0.5, clear = 0.35 })
	for _ = 1, 34 do -- горящие брызги
		local s = rng:NextNumber(0.1, 0.3)
		FX.chip(pos + up, spread(up, 1) * rng:NextNumber(18, 62) * math.sqrt(k), Vector3.new(s, s, s), Color3.fromRGB(255, rng:NextInteger(110, 190), 46), Enum.Material.Neon, { life = rng:NextNumber(0.7, 2), bounce = 0.15 })
	end
	for _ = 1, 16 do -- рваное железо
		local s = rng:NextNumber(0.3, 0.9)
		FX.chip(pos + up, spread(up, 1.1) * rng:NextNumber(24, 66), Vector3.new(s, 0.06, s * rng:NextNumber(0.4, 1)), Color3.fromRGB(58, 34, 28), Enum.Material.CorrodedMetal, { life = rng:NextNumber(2.4, 4.5), bounce = 0.4, spin = 18, sound = Sounds.Impact.metal })
	end
	FX.scorch(pos, "Bomb")
end

function FX.frag(pos: Vector3, radius: number, seed: number)
	local up = Vector3.yAxis
	FX.wave(pos, radius * 0.8, 0.7)
	Audio.at(Sounds.Explosion, pos, { volume = 1.9, max = 900, min = 38, late = true, pitch = 1.22 })
	Audio.echo(Sounds.Explosion, pos, 1.6, 900)
	Audio.at(Sounds.Debris, pos, { volume = 0.7, max = 150, min = 12, pitch = 1.2 })
	flare(pos + up * 0.8, Color3.fromRGB(255, 196, 128), 5, 36, 0.28)
	burst(pos + up * 0.4, up, { tex = "fire_main.dds", color = Color3.fromRGB(255, 220, 150), to = Color3.fromRGB(190, 70, 24), glow = 1, lit = 0, size = 5, count = 9, life = 0.16, speed = 22, wide = 90, drag = 6, clear = 0 })
	burst(pos + up * 0.5, up, { color = Color3.fromRGB(48, 45, 42), to = Color3.fromRGB(104, 98, 90), size = 6, grow = 1.5, count = 16, life = 3.4, speed = 24, wide = 34, drag = 3.4, rise = 2.4, clear = 0.08 })
	burst(pos + up * 0.3, up, { color = Color3.fromRGB(124, 115, 102), to = Color3.fromRGB(158, 150, 138), size = 4.6, grow = 1.6, count = 22, life = 2.2, speed = 32, wide = 88, drag = 6, rise = 0.6, clear = 0.3 })
	-- комья и искры
	for _ = 1, 14 do
		FX.chip(pos + up * 0.3, spread(Vector3.new(0, 0.5, 0), 1.1) * rng:NextNumber(50, 110), Vector3.new(0.04, 0.04, 0.3), Color3.fromRGB(255, 206, 120), Enum.Material.Neon, { life = rng:NextNumber(0.1, 0.3), bounce = 0.4, gravity = 0.4 })
	end
	for _ = 1, 24 do
		local s = rng:NextNumber(0.06, 0.28)
		FX.chip(pos + up * 0.3, spread(up, 0.9) * rng:NextNumber(14, 42), Vector3.new(s, s * rng:NextNumber(0.5, 1), s), Color3.fromRGB(88, 80, 70), Enum.Material.Slate, { life = rng:NextNumber(1.4, 2.8), bounce = 0.28 })
	end
	-- осколки секут стены: где попали, там скол и пыль
	ignore()
	local puffs = 0
	for i, dir in Nade.shards(seed) do
		if tooFar(pos) and i > 30 then
			break
		end
		local hit = workspace:Raycast(pos, dir * radius * Nade.REACH, params)
		if hit and hit.Distance > 2 then
			FX.hole(hit.Position, hit.Normal, Color3.fromRGB(36, 34, 32), rng:NextNumber(0.07, 0.2), hit.Instance :: BasePart)
			if puffs < 9 then
				puffs += 1
				local s = rng:NextNumber(0.05, 0.12)
				FX.chip(hit.Position, spread(hit.Normal, 0.7) * rng:NextNumber(6, 16), Vector3.new(s, s, s), hit.Instance.Color, hit.Material, { life = 1 })
				task.delay(hit.Distance / 300, puff, hit.Position, hit.Normal, hit.Instance.Color:Lerp(Color3.new(1, 1, 1), 0.2), 1.1, 2, 0.7, 5)
			end
		end
	end
	FX.scorch(pos, "Frag")
end

-- Свето-шумовая: ослепительный магниевый хлопок и редкий белый дымок, без осколков
function FX.flash(pos: Vector3)
	local up = Vector3.yAxis
	Audio.at(Sounds.Explosion, pos, { volume = 1.5, max = 700, min = 40, late = true, pitch = 1.9 })
	flare(pos + up * 0.6, Color3.fromRGB(240, 246, 255), 8, 50, 0.35)
	burst(pos + up * 0.4, up, { tex = "sparkles_main.dds", color = Color3.new(1, 1, 1), glow = 1, lit = 0, size = 7, count = 10, life = 0.14, speed = 10, wide = 180, clear = 0 })
	for _ = 1, 26 do -- горящий магний разлетается и гаснет
		FX.chip(pos + up * 0.3, spread(up, 1) * rng:NextNumber(18, 52), Vector3.new(0.05, 0.05, 0.14), Color3.new(1, 1, 0.92), Enum.Material.Neon, { life = rng:NextNumber(0.3, 1.1), bounce = 0.5 })
	end
	burst(pos + up * 0.4, up, { color = Color3.fromRGB(232, 232, 228), size = 3.6, grow = 1.7, count = 12, life = 2.6, speed = 9, wide = 60, rise = 2, clear = 0.35 })
	FX.scorch(pos, "Flash")
end

--[[
	Следы взрывов держатся три раунда. Копоть — мягкая картинка дыма, прижатая к полу и стенам,
	а не стопка плиток: у плиток мерцали края, и пятно казалось живым. Слои разнесены по высоте.
	  Frag  — чёрная подпалина и выбоины от осколков лучами в стороны;
	  Flash — белёсый налёт от вспышки и маленький ожог;
	  Smoke — серое пятно осевшего дыма;
	  Bomb  — выжженный круг с сажей на ближних стенах.
]]
local SOOT = "rbxasset://textures/particles/smoke_main.dds"
local scorches = {}

local sootAt = 0

--[[
	Копоть принадлежит детали: пока деталь жива, пятно едет вместе с
	ней — ящик сдвинули, след остаётся на той же грани; ящик разнесли,
	следа нет. Одна запись привязки на деталь, все пятна с неё в неё же.
--]]
local function stick(recs, host, pt)
	if host == nil or gone(host) then
		return
	end
	sootAt += 1
	recs[host] = bind("Soot", sootAt, host, pt, pt.CFrame, recs[host])
end

local function stain(parts, recs, host, pos: Vector3, normal: Vector3, size: number, lift: number, color: Color3, clear: number)
	local p = newPart("Scorch")
	p.Transparency = 1
	p.Size = Vector3.new(size, size * rng:NextNumber(0.86, 1), 0.02)
	p.CFrame = onSurface(pos + normal * lift, normal)
	local d = Instance.new("Decal")
	d.Texture = SOOT
	d.Color3 = color
	d.Transparency = clear
	d.Face = Enum.NormalId.Front
	d.Parent = p
	stick(recs, host, p)
	table.insert(parts, p)
end

local function pit(parts, recs, host, pos: Vector3, normal: Vector3, along: Vector3, l: number, w: number, tone: number)
	local flat = along - normal * along:Dot(normal)
	if flat.Magnitude < 0.05 then
		return
	end
	local p = newPart("Scorch")
	p.Material = Enum.Material.Slate
	p.Color = Color3.fromRGB(tone, tone, tone - 2)
	p.Transparency = 0.12
	p.Size = Vector3.new(w, 0.02, l)
	p.CFrame = CFrame.lookAt(pos + normal * 0.006, pos + normal * 0.006 + flat, normal)
	stick(recs, host, p)
	table.insert(parts, p)
end

local TRACE = {
	Frag = { size = 6.5, dark = Color3.fromRGB(16, 15, 14), wide = Color3.fromRGB(46, 42, 38), clear = 0, walls = 11, pits = 18 },
	Flash = { size = 3, dark = Color3.fromRGB(54, 50, 46), wide = Color3.fromRGB(206, 204, 196), clear = 0.35, walls = 4, pits = 0 },
	Smoke = { size = 4.6, dark = Color3.fromRGB(116, 118, 112), wide = Color3.fromRGB(162, 164, 158), clear = 0.4, walls = 5, pits = 0 },
	Bomb = { size = 17, dark = Color3.fromRGB(10, 9, 9), wide = Color3.fromRGB(34, 31, 29), clear = 0, walls = 24, pits = 26 },
}

function FX.scorch(pos: Vector3, kind: string)
	ignore()
	local t = TRACE[kind] or TRACE.Frag
	local parts = {}
	local recs = {}
	local floor = workspace:Raycast(pos + Vector3.new(0, 0.8, 0), Vector3.new(0, -7, 0), params)
	if floor and floor.Normal.Y > 0.7 then
		local at, n = floor.Position, floor.Normal
		-- у края стены или ступеньки пятно меньше, иначе оно повиснет в воздухе
		local size = t.size
		for i = 0, 3 do
			local side = Vector3.new(math.cos(i * 1.571), 0, math.sin(i * 1.571)) * size * 0.4
			local under = workspace:Raycast(at + side + Vector3.new(0, 0.5, 0), Vector3.new(0, -1, 0), params)
			if not under then
				size *= 0.8
			end
		end
		stain(parts, recs, floor.Instance, at, n, size * 1.5, 0.02, t.wide, 0.15 + t.clear)
		stain(parts, recs, floor.Instance, at, n, size, 0.045, t.dark, t.clear)
		stain(parts, recs, floor.Instance, at, n, size * 0.62, 0.07, t.dark, t.clear)
		if kind == "Bomb" or kind == "Frag" then
			stain(parts, recs, floor.Instance, at, n, size * 0.45, 0.095, t.dark, 0)
		end
		for i = 1, t.pits do
			local a = i / t.pits * 6.283 + rng:NextNumber(-0.15, 0.15)
			local dir = Vector3.new(math.cos(a), 0, math.sin(a))
			local spot = at + dir * t.size * rng:NextNumber(0.3, 0.95)
			local hit = workspace:Raycast(spot + Vector3.new(0, 0.4, 0), Vector3.new(0, -0.8, 0), params)
			if hit and hit.Normal.Y > 0.7 then
				pit(parts, recs, hit.Instance, hit.Position, hit.Normal, dir, rng:NextNumber(0.18, 0.7), rng:NextNumber(0.04, 0.11), rng:NextInteger(26, 44))
			end
		end
	end
	--[[
		Стены и потолок. Лучи идут веером на трёх высотах: сажа ложится широкой полосой, гуще у самого
		взрыва, и поднимается по стене языком. Пятно не шире стены: край проверяют четыре луча.
	]]
	if t.walls > 0 then
		local laid = {}
		local function soot(dir: Vector3)
			local wall = workspace:Raycast(pos + Vector3.new(0, 0.6, 0), dir * t.walls, params)
			if not wall or math.abs(wall.Normal.Y) > 0.4 and dir.Y < 0.8 then
				return
			end
			for _, p in laid do -- рядом уже закопчено
				if (p - wall.Position).Magnitude < t.size * 0.45 then
					return
				end
			end
			local k = 1 - wall.Distance / t.walls
			local n = wall.Normal
			local size = t.size * (0.4 + k * 0.55)
			local cf = onSurface(wall.Position, n)
			for _, side in { cf.RightVector, -cf.RightVector, cf.UpVector, -cf.UpVector } do
				local edge = workspace:Raycast(wall.Position + side * size * 0.36 + n * 0.4, n * -0.8, params)
				if not edge then
					size *= 0.72
				end
			end
			if size < 0.7 then
				return
			end
			table.insert(laid, wall.Position)
			local lift = 0.02 + #laid * 0.004
			stain(parts, recs, wall.Instance, wall.Position, n, size * 1.25, lift, t.wide, 0.55 - k * 0.4)
			if k > 0.4 then
				stain(parts, recs, wall.Instance, wall.Position, n, size * 0.8, lift + 0.05, t.dark, 0.6 - k * 0.6)
			end
			if t.pits > 0 and k > 0.35 then -- выбоины вокруг
				for _ = 1, 2 do
					local spot = wall.Position + (cf.RightVector * rng:NextNumber(-0.4, 0.4) + cf.UpVector * rng:NextNumber(-0.4, 0.4)) * size
					local hit = workspace:Raycast(spot + n * 0.4, n * -0.8, params)
					if hit and hit.Normal:Dot(n) > 0.9 then
						pit(parts, recs, hit.Instance, hit.Position, n, spot - pos, rng:NextNumber(0.15, 0.5), rng:NextNumber(0.05, 0.13), rng:NextInteger(30, 52))
					end
				end
			end
		end
		for row = 0, 2 do
			for i = 0, 11 do
				if #laid < 9 then
					local a = (i + row * 0.33) * 0.5236
					soot(Vector3.new(math.cos(a), row * 0.42, math.sin(a)).Unit)
				end
			end
		end
		soot(Vector3.yAxis)
	end
	table.insert(scorches, { parts = parts, recs = recs, round = State.match:GetAttribute("Round") or 1 })
end

function FX.newRound()
	local round = State.match:GetAttribute("Round") or 1
	for i = #scorches, 1, -1 do
		if round >= scorches[i].round + 3 or round < scorches[i].round or #scorches > 14 and i == 1 then
			for _, rec in pairs(scorches[i].recs) do
				unhost(rec)
			end
			for _, p in scorches[i].parts do
				p:Destroy()
			end
			table.remove(scorches, i)
		end
	end
end

-- Разлетевшееся хрупкое: { CFrame, Size, Color } на каждую деталь
local DUST = {
	wood = Color3.fromRGB(150, 124, 92), tile = Color3.fromRGB(196, 194, 186),
	stone = Color3.fromRGB(168, 158, 146), plaster = Color3.fromRGB(206, 202, 194),
	-- мешок с песком рвётся пылью песка, бочка — ржавой гарью
	cloth = Color3.fromRGB(192, 172, 130), metal = Color3.fromRGB(120, 96, 74),
	plastic = Color3.fromRGB(150, 148, 144),
}
local HEAVY = { stone = "stone", plaster = "stone", metal = "metal", plastic = "plastic", cloth = "cloth", wood = "wood" }
local MATTER = { glass = Enum.Material.Glass, lamp = Enum.Material.Glass, wood = Enum.Material.Wood, tile = Enum.Material.CeramicTiles, stone = Enum.Material.Concrete, plaster = Enum.Material.Plaster, metal = Enum.Material.Metal, plastic = Enum.Material.SmoothPlastic, cloth = Enum.Material.Fabric }

-- Какие метки считать следами выстрела: обод пробоины (HoleRim) и отпечатки
-- (Print) раньше в список не входили, и после разрушения детали в воздухе
-- оставался висеть светлый квадратик — «след пули весит в воздухе».
local MARK = {
	Hole = true, HoleRim = true, Print = true, Scorch = true,
	Splat = true, Streak = true, Smear = true,
}

-- Следы пуль на куске, которого больше нет, иначе они висели бы в воздухе
-- Прятать метку, оставив её в записи привязки, нельзя: деталь уйдёт
-- в ящик и будет использована для другого следа, а запись продолжит
-- её двигать. Поэтому сначала снимаем деталь со всех записей.
local function detach(pt)
	for r = #hosted, 1, -1 do
		local rec = hosted[r]
		for q = #rec.parts, 1, -1 do
			if rec.parts[q].part == pt then
				table.remove(rec.parts, q)
			end
		end
		if #rec.parts == 0 then
			unhost(rec)
		end
	end
end

local function unmark(list: { any })
	local marks = {}
	for _, p in folder:GetChildren() do
		if MARK[p.Name] and (p :: BasePart).Position.Y > -200 then
			table.insert(marks, p)
		end
	end
	for n = 1, math.min(#list, 12) do
		local cf, half = list[n][1], list[n][2] / 2 + Vector3.one * 0.12
		for _, p in marks do
			local at = cf:PointToObjectSpace((p :: BasePart).Position)
			if math.abs(at.X) < half.X and math.abs(at.Y) < half.Y and math.abs(at.Z) < half.Z then
				(p :: BasePart).CFrame = AWAY
				detach(p :: BasePart)
			end
		end
	end
end
--[[
	Куски бетона, кирпича и дерева. Крупные обломки остаются лежать под дырой, мелочь сыплется следом,
	пыль сперва вылетает по удару, а потом стоит облаком. По краю дыры в бетоне торчит гнутая арматура.
]]
-- Куски каких материалов стоит резать на крупные обломки (см. FX.smash).
-- Ткань мешка и металл бочки попали сюда специально: без этой строки из них
-- получалась только щепочка на полторы секунды.
local RAW = {
	stone = Color3.fromRGB(150, 144, 136), plaster = Color3.fromRGB(198, 190, 178),
	wood = Color3.fromRGB(176, 138, 94), cloth = Color3.fromRGB(162, 142, 104),
	metal = Color3.fromRGB(116, 112, 110), plastic = Color3.fromRGB(146, 142, 136),
}
local rods: { BasePart } = {}
local function rebar(cf: CFrame, size: Vector3)
	-- самая тонкая сторона куска — толщина стены, прутья торчат из длинных краёв внутрь дыры
	local thinX = size.X <= size.Y and size.X <= size.Z
	local w = if thinX then size.Z else size.X
	for _ = 1, math.clamp(math.floor(w / 1.4), 1, 4) do
		local len = rng:NextNumber(0.7, 1.9)
		local along = rng:NextNumber(-0.46, 0.46) * w
		local side = if rng:NextNumber() < 0.6 then 1 else -1
		local at = cf * (if thinX then Vector3.new(0, side * (size.Y / 2 - len * 0.35), along) else Vector3.new(along, side * (size.X / 2 - len * 0.35), 0))
		-- прут гнутый, в ржавчине и с насечкой: прямой куб выглядит леской, а не сталью
		local thick = rng:NextNumber(0.1, 0.15)
		local steel = Color3.fromRGB(92, 84, 76):Lerp(Color3.fromRGB(132, 78, 40), rng:NextNumber(0.2, 0.75))
		local tilt = CFrame.new(at) * cf.Rotation * CFrame.Angles(rng:NextNumber(-0.5, 0.5), 0, rng:NextNumber(-0.5, 0.5))
		local kink = rng:NextNumber(0.1, 0.4) * side
		for n = 1, 3 do
			local p = newPart("Rebar")
			local piece = len / 3
			local rib = if n % 2 == 0 then 1.22 else 1
			p.Size = Vector3.new(thick * rib, piece, thick * rib)
			p.Color = steel:Lerp(Color3.fromRGB(52, 46, 42), (n - 1) * 0.14)
			p.Material = Enum.Material.CorrodedMetal
			p.Reflectance = 0.16
			local bow = (n - 2) * kink * 0.35
			p.CFrame = tilt * CFrame.new(0, (n - 2) * piece, 0) * CFrame.Angles(bow * 0.6, 0, bow)
			table.insert(rods, p)
			if #rods > Quality.get("chips") * 0.3 then
				table.remove(rods, 1):Destroy()
			end
		end
	end
end

local function ruin(kind: string, cf: CFrame, size: Vector3, color: Color3, dir: Vector3, share: number)
	local pos, area = cf.Position, size.Magnitude
	local far = tooFar(pos)
	local thin = math.min(size.X, size.Y, size.Z)
	-- Мешок с песком: не щепки, а несколько увесистых мешковин; их всегда не меньше
	-- двух, иначе на карте оставалась пыль и ничего больше.
	local lumpy = kind == "cloth"
	local big = math.clamp(math.floor(area * area * (if lumpy then 0.5 else 0.16) * share),
		if lumpy then 3 else 1, if far then (if lumpy then 3 else 2) else 7)
	local small = if far then 2 else math.clamp(math.floor(area * 3 * share), 3, 16)
	local raw = RAW[kind]
	local function spotIn(): Vector3
		return cf * Vector3.new(rng:NextNumber(-0.42, 0.42) * size.X, rng:NextNumber(-0.42, 0.42) * size.Y, rng:NextNumber(-0.42, 0.42) * size.Z)
	end
	local function throw(k: number): Vector3
		return (if dir.Magnitude > 0 then dir * rng:NextNumber(2, 8) else rng:NextUnitVector() * rng:NextNumber(5, 20)) * k + rng:NextUnitVector() * 2
	end
	for _ = 1, big do
		local s = math.clamp(area / math.sqrt(big) * rng:NextNumber(0.2, 0.42), 0.3, 1.9)
		local shape = if kind == "wood" then Vector3.new(math.min(s * 0.4, 0.5), math.min(thin, 0.3), s * 1.7)
			elseif lumpy then Vector3.new(s * rng:NextNumber(1.1, 1.6), s * rng:NextNumber(0.45, 0.75), s * rng:NextNumber(0.9, 1.4))
			else Vector3.new(s, math.clamp(thin * rng:NextNumber(0.6, 1), 0.2, 1.1), s * rng:NextNumber(0.55, 0.95))
		FX.chip(spotIn(), throw(if lumpy then 0.3 else 0.55), shape, color:Lerp(raw, rng:NextNumber(0.1, 0.6)), MATTER[kind], {
			life = 6, stay = (STAY[kind] or { 24, 50 })[2] * rng:NextNumber(0.6, 1.0),
			bounce = if lumpy then 0.03 else 0.12, spin = if lumpy then 1.4 else 4,
			sound = if rng:NextNumber() < 0.6 then Sounds.Impact[HEAVY[kind]] else nil,
		})
	end
	for n = 1, small do
		local s = rng:NextNumber(0.08, 0.34)
		local shape = if kind == "wood" then Vector3.new(s * 0.25, s * 0.14, s * 3.4) else Vector3.new(s, s * rng:NextNumber(0.5, 0.9), s * rng:NextNumber(0.5, 1))
		-- мелочь сыплется с края ещё пару секунд
		task.delay(if n % 3 == 0 then rng:NextNumber(0.2, 1.8) else 0, FX.chip, spotIn(), throw(if n % 3 == 0 then 0.1 else 1), shape, raw:Lerp(color, rng:NextNumber()), MATTER[kind], { life = 4, stay = rng:NextNumber(8, 22), bounce = 0.24, spin = 9 })
	end
	local grey = DUST[kind]
	burst(pos, if dir.Magnitude > 0 then dir else Vector3.yAxis, { color = grey, size = math.clamp(area * 1.1, 2.4, 9), count = math.clamp(area * 1.6, 3, 9), life = 1.4, speed = 16, wide = 50, drag = 5, rise = -2 })
	if area > 3 and not far then
		burst(pos, Vector3.yAxis, { color = grey, size = math.clamp(area * 1.7, 5, 14), count = 4, life = 6.5, speed = 3, wide = 80, drag = 2, rise = 0.3, clear = 0.5 })
	end
	if kind == "stone" and area > 2.6 and not far and thin > 0.5 then
		rebar(cf, size)
	end
end

--[[
	Перекрытие. «Creak» — трещит, сыплется побелка. «Fall» — плита летит вниз, раскалывается о пол и
	накрывает всё, что под ней: тела остаются под обломками.
]]
FX.crushed = function(_pos: Vector3, _r: number, _seed: number) end -- подставляет Main
function FX.slab(what: string, at: Vector3, r: number, thick: number, floor: number, color: Color3, kind: string, seed: number)
	local wood = kind == "wood"
	if what == "Creak" then
		Audio.at(if wood then Sounds.Creak.wood else Sounds.Creak.stone, at, { volume = 1.8, max = 170, min = 14 })
		for n = 0, 9 do
			task.delay(n * 0.15, function()
				local spot = at + Vector3.new(rng:NextNumber(-0.8, 0.8) * r, -thick / 2 - 0.1, rng:NextNumber(-0.8, 0.8) * r)
				burst(spot, -Vector3.yAxis, { color = DUST.plaster, size = 2, count = 2, life = 1.1, speed = 7, wide = 16, drag = 1, rise = -14 })
				for _ = 1, 2 do
					FX.chip(spot, Vector3.new(0, -2, 0), Vector3.one * rng:NextNumber(0.08, 0.3), color, MATTER[kind] or Enum.Material.Concrete, { life = 3, stay = 12, bounce = 0.2 })
				end
			end)
		end
		return
	end
	local look = Random.new(seed)
	local gap = at.Y - thick / 2 - floor
	local time = math.sqrt(2 * gap / 90)
	local plates = {}
	local n = if wood then 7 elseif tooFar(at) then 3 else 5
	for i = 1, n do
		local turn = i / n * 6.28 + look:NextNumber(-0.4, 0.4)
		local p = newPart("Slab")
		p.Material = if wood then Enum.Material.WoodPlanks else Enum.Material.Concrete
		p.Color = color:Lerp(RAW.stone, look:NextNumber(0, 0.5))
		p.CastShadow = true
		p.Size = if wood then Vector3.new(0.9, 0.35, r * look:NextNumber(0.9, 1.5)) else Vector3.new(r * look:NextNumber(0.55, 0.9), thick, r * look:NextNumber(0.5, 0.8))
		local from = CFrame.new(at + Vector3.new(math.cos(turn), 0, math.sin(turn)) * r * 0.45) * CFrame.Angles(0, turn, 0)
		local tilt = CFrame.Angles(look:NextNumber(-0.5, 0.5), 0, look:NextNumber(-0.5, 0.5))
		table.insert(plates, { part = p, from = from, tilt = tilt, late = look:NextNumber(0, 0.12) })
	end
	task.spawn(function()
		local began = os.clock()
		while os.clock() - began < time do
			local t = os.clock() - began
			for _, one in plates do
				local fell = math.min(gap, 45 * math.max(0, t - one.late) ^ 2)
				one.part.CFrame = (one.from - Vector3.new(0, fell, 0)) * CFrame.identity:Lerp(one.tilt, math.min(1, t / time))
			end
			task.wait()
		end
		for i, one in plates do -- легли вразнобой, одна на другую
			local spot = one.from.Position
			one.part.CFrame = CFrame.new(spot.X, floor + 0.3 + (i % 3) * 0.35, spot.Z) * one.from.Rotation * CFrame.identity:Lerp(one.tilt, 0.45)
		end
		local down = Vector3.new(at.X, floor + 0.6, at.Z)
		Audio.at(Sounds.Collapse, down, { volume = 2.4, max = 420, min = 26, late = true })
		task.delay(0.5, Audio.at, Sounds.Debris, down, { volume = 1.3, max = 220, min = 16 })
		for k = 0, 5 do -- пыль бьёт из-под плиты кольцом и долго стоит в комнате
			local side = CFrame.Angles(0, k * 1.05, 0).LookVector
			burst(down + side * r * 0.5, side + Vector3.new(0, 0.25, 0), { color = DUST[kind] or DUST.stone, size = r * 1.1, count = 4, life = 2.4, speed = 26, wide = 24, drag = 4 })
		end
		burst(down + Vector3.yAxis * 2, Vector3.yAxis, { color = DUST[kind] or DUST.stone, size = r * 2, count = 7, life = 9, speed = 5, wide = 80, drag = 2, rise = 0.2, clear = 0.4 })
		FX.crushed(down, r, seed)
		task.wait(70)
		for _, one in plates do
			one.part:Destroy()
		end
	end)
end

function FX.smash(kind: string, list: { any }, dir: Vector3)
	if kind == "scab" then -- несущая стена устояла: осыпалась облицовка, видна сетка арматуры
		for _, item in list do
			local cf, size, color = item[1], item[2], item[3]
			ruin("stone", cf, Vector3.new(0.3, size.Y, size.Z), color, Vector3.zero, 0.6)
			rebar(cf, size) -- сетка в теле стены: та же гнутая ржавая сталь, что и на обломках
			while #rods > Quality.get("chips") * 0.3 do
				table.remove(rods, 1):Destroy()
			end
		end
		Audio.at(Sounds.Impact.stone, list[1][1].Position, { max = 190, min = 10, volume = 1.6, pitch = 0.7 })
		return
	end
	local heard = 0
	unmark(list)
	for _, item in list do
		local cf, size, color = item[1], item[2], item[3]
		local pos = cf.Position
		if heard < 3 then
			heard += 1
			Audio.at(Sounds.Impact[HEAVY[kind] or if kind == "tile" then "stone" else "glass"], pos, { max = 150, min = 9, volume = if size.Magnitude > 4 then 1.5 else 1, pitch = rng:NextNumber(0.85, 1.15) })
		end
		if RAW[kind] and (size.Magnitude > 1.5 or kind ~= "wood") then
			ruin(kind, cf, size, color, dir, if #list > 8 then 0.5 else 1)
			continue
		end
		-- дальше ста метров хватает пары кусков, вблизи лист рассыпается целиком
		local area = size.Magnitude
		local count = math.clamp(math.floor(area * area * 0.9), 1, if tooFar(pos) then 3 elseif #list > 8 then 6 else 22)
		if area < 2.4 and kind == "glass" then
			count = 2
		end
		if DUST[kind] then
			puff(pos, Vector3.yAxis, DUST[kind], math.clamp(area, 2.4, 7), 5, if area > 4 then 2.4 else 1, 6)
		end
		for n = 1, count do
			local at = cf * Vector3.new(rng:NextNumber(-0.42, 0.42) * size.X, rng:NextNumber(-0.42, 0.42) * size.Y, rng:NextNumber(-0.42, 0.42) * size.Z)
			local s = math.clamp(area / math.sqrt(count) * rng:NextNumber(0.25, 0.6), 0.07, 0.9)
			local shape = if kind == "wood" then Vector3.new(s * 0.22, s * 0.12, s * 1.9) elseif kind == "stone" or kind == "plaster" then Vector3.new(s, s * rng:NextNumber(0.4, 0.8), s * rng:NextNumber(0.5, 1)) else Vector3.new(s, 0.05, s * rng:NextNumber(0.5, 1))
			local push = if dir.Magnitude > 0 then dir * rng:NextNumber(1, 9) else rng:NextUnitVector() * rng:NextNumber(8, 26)
			-- Кусок разбитой модели остаётся лежать: щепка и опилки не тают в
			-- воздухе, а уступают место только новому эффекту (см. вытеснение в
			-- FX.chip) — и падают, как им положено по физике.
			FX.chip(at, push + rng:NextUnitVector() * 2.4, shape, if kind == "lamp" then Color3.fromRGB(214, 218, 220) else color, MATTER[kind], { life = rng:NextNumber(1.6, 3.4), bounce = 0.22, spin = 7, sound = if n <= 2 and (kind == "glass" or kind == "lamp" or kind == "tile") then Sounds.Impact.glass else nil, stay = STAY[kind] and rng:NextNumber(STAY[kind][1], STAY[kind][2]) })
			if kind == "wood" then
				-- труха: мелкая и недолгая, но на полу, а не в воздухе
				for _ = 1, 2 do
					FX.chip(at + Vector3.new(0, rng:NextNumber(0, 0.3), 0), push * 0.3 + rng:NextUnitVector() * 1.6,
						Vector3.new(0.05, 0.03, 0.05), DUST.wood, Enum.Material.Sand,
						{ life = 1.4, bounce = 0.05, spin = 3, gravity = 1.3, stay = rng:NextNumber(9, 16) })
				end
			end
		end
		if kind == "lamp" then
			FX.sparks(pos, Vector3.new(0, -1, 0))
		end
	end
end

--[[
	Магнитолу разбили. Крышка и динамики срываются в сторону пули, плата искрит ещё пару секунд,
	из корпуса тянет дымом. Облитая не разлетается: шипит, бьёт искрой и гаснет в пару.
]]
local GUTS = Color3.fromRGB(38, 92, 54)
function FX.wreck(cf: CFrame, size: Vector3, color: Color3, dir: Vector3, how: string)
	local pos, up = cf.Position, Vector3.yAxis
	local s = math.clamp(size.Magnitude * 0.3, 0.25, 1)
	local wet = how == "wet"
	local push = if how == "blast" then 26 else 13
	Audio.at(Sounds.Impact.plastic, pos, { max = 90, min = 7, volume = 1.4, pitch = 0.85 })
	if not wet then
		local side = if dir.Magnitude > 0.1 then dir.Unit else up
		local function fly(shape: Vector3, tone: Color3, material: Enum.Material, k: number)
			local at = cf * Vector3.new(rng:NextNumber(-0.4, 0.4) * size.X, rng:NextNumber(0, 0.4) * size.Y, rng:NextNumber(-0.4, 0.4) * size.Z)
			FX.chip(at, (side * 0.5 + up * 0.7 + rng:NextUnitVector() * 0.6) * push * k * rng:NextNumber(0.6, 1.1), shape, tone, material, { life = rng:NextNumber(4, 7), bounce = 0.3, spin = 9, sound = Sounds.Impact.plastic })
		end
		fly(Vector3.new(size.X * 0.8, 0.05, size.Z * 0.8), color, Enum.Material.SmoothPlastic, 0.7) -- крышка
		for _ = 1, 2 do
			fly(Vector3.new(s * 0.7, 0.08, s * 0.7), Color3.fromRGB(22, 22, 24), Enum.Material.Fabric, 0.8) -- динамик
			fly(Vector3.new(s * 0.18, s * 0.18, s * 0.18), Color3.fromRGB(150, 152, 156), Enum.Material.Metal, 1) -- магнит, ручка
		end
		fly(Vector3.new(0.04, 0.04, 1.1), Color3.fromRGB(176, 178, 182), Enum.Material.Metal, 1) -- антенна
		fly(Vector3.new(s * 0.7, 0.03, s * 0.5), GUTS, Enum.Material.SmoothPlastic, 0.8)
		for _ = 1, 12 do
			fly(Vector3.new(rng:NextNumber(0.05, 0.2), 0.03, rng:NextNumber(0.05, 0.24)), color, Enum.Material.SmoothPlastic, 1.1)
		end
	end
	flare(pos + up * 0.3, Color3.fromRGB(150, 196, 255), 3, 12, 0.18)
	puff(pos, up, if wet then Color3.fromRGB(206, 210, 212) else Color3.fromRGB(58, 56, 54), 1.6, 6, 2.2, 3)
	task.spawn(function()
		for n = 1, if wet then 8 else 6 do -- коротит: всё реже
			FX.sparks(pos + rng:NextUnitVector() * s * 0.6, (up + rng:NextUnitVector()).Unit)
			if n % 2 == 1 then
				flare(pos + up * 0.2, Color3.fromRGB(150, 196, 255), 2, 7, 0.09)
			end
			puff(pos + up * 0.2, up, if wet then Color3.fromRGB(214, 218, 220) else Color3.fromRGB(70, 68, 66), 0.9, 2, 2.6, 2)
			task.wait(0.12 + n * rng:NextNumber(0.05, 0.12))
		end
	end)
end

-- Новый раунд: крови и луж больше нет
function FX.wash()
	-- кровь смываем между раундами: и след, и потёки за телами
	for i in smears do
		smearDry[i] = nil
	end
	for i in prints do
		printDry[i] = nil
	end
	for _, c in chips do
		if c.splat then -- капли крови в полёте не должны лечь на чистый пол
			c.life = 0
		end
	end
	table.clear(trails)
	for _, p in folder:GetChildren() do
		if p.Name == "Puddle" then
			p:Destroy()
		elseif p.Name == "Splat" or p.Name == "Streak" or p.Name == "Smear" or p.Name == "Print" then
			(p :: BasePart).CFrame = AWAY
		end
	end
	table.clear(pools)
end

function FX.clear()
	for _, s in scorches do
		for _, rec in pairs(s.recs) do
			unhost(rec)
		end
		for _, p in s.parts do
			p:Destroy()
		end
	end
	--[[
		Огонь гасим сразу: ни одного куба, который пережил раунд и теперь висит
		над новой картой. Деталь возвращается в ящик, очередь чистится.
	]]
	for _, f in fires do
		f.light = nil
		f.part.CFrame = AWAY
		f.part.Parent = folder
		table.insert(if f.big then spareCore else spareFire, f.part)
	end
	table.clear(fires)
	table.clear(jobs)
	jobAt = 0.0
	table.clear(scorches)
	table.clear(rods)
	table.clear(trails)
	for _, c in chips do
		c.life = 0
	end
	for _, p in folder:GetChildren() do
		if p.Name == "Rebar" or p.Name == "Slab" then
			p:Destroy()
		elseif p.Name == "Puddle" or p.Name == "Corpse" then
			p:Destroy()
			table.clear(pools)
		elseif p.Name == "Hole" or p.Name == "Splat" or p.Name == "Streak" or p.Name == "Smear" then
			(p :: BasePart).CFrame = AWAY
		end
	end
end

return FX
