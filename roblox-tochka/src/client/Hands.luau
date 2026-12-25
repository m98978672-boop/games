--[[
	Работа руками от первого лица: перевязка, помощь раненому, закладка и разминирование.
	Оружие уходит вниз, на экране остаются руки с инструментом. Всё считается от доли сделанного,
	поэтому движения ложатся в любую длительность: медик просто делает то же самое быстрее.
	Координаты — в осях камеры, стады.
]]
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local Cam = require(script.Parent.Cam)

local Hands = {}
Hands.k = 0 -- насколько руки заняты делом, 0…1

local V3, CF, ANG = Vector3.new, CFrame.new, CFrame.Angles
local WHITE, RED, STEEL = Color3.fromRGB(226, 222, 208), Color3.fromRGB(178, 38, 30), Color3.fromRGB(150, 154, 160)
local METAL, CLOTH, PLASTIC = Enum.Material.Metal, Enum.Material.Fabric, Enum.Material.SmoothPlastic

local props: { [string]: { any } } = {}
local folder: Folder
local kind, event = "", 0
local shownKind = ""

-- Звуки по ходу дела: доля и звук
local SOUND = {
	Tnt = { { 0.05, "cloth" }, { 0.3, "grab" }, { 0.5, "rip" }, { 0.66, "wrap" }, { 0.92, "switch" } },
	Wire = { { 0.04, "cloth" }, { 0.3, "wrap" }, { 0.55, "screw" }, { 0.72, "screw" }, { 0.93, "switch" } },
	Cut = { { 0.1, "screw" }, { 0.5, "shears" }, { 0.85, "shears" } },
	Heal = { { 0.02, "rip" }, { 0.22, "cloth" }, { 0.36, "wrap" }, { 0.5, "wrap" }, { 0.64, "wrap" }, { 0.86, "snip" } },
	Revive = { { 0.02, "rip" }, { 0.2, "cloth" }, { 0.36, "wrap" }, { 0.52, "wrap" }, { 0.68, "wrap" }, { 0.88, "snip" } },
	Aid = { { 0.07, "cloth" }, { 0.29, "rip" }, { 0.36, "cloth" }, { 0.45, "cloth" }, { 0.54, "wrap" }, { 0.64, "wrap" }, { 0.76, "wrap" }, { 0.88, "cloth" } },
	Treat = { { 0.02, "rip" }, { 0.14, "stitch" }, { 0.26, "stitch" }, { 0.38, "stitch" }, { 0.5, "snip" }, { 0.58, "wrap" }, { 0.72, "wrap" }, { 0.86, "wrap" } },
	Plant = { { 0.05, "cloth" }, { 0.2, "key" }, { 0.32, "key" }, { 0.44, "key" }, { 0.56, "key" }, { 0.76, "tap" }, { 0.9, "switch" } },
	Defuse = { { 0.03, "screw" }, { 0.1, "screw" }, { 0.17, "screw" }, { 0.25, "coverOpen" }, { 0.44, "shears" }, { 0.63, "shears" }, { 0.84, "shears" }, { 0.95, "switch" } },
}

local function piece(name: string, size: Vector3, cf: CFrame, color: Color3, material: Enum.Material, shape: Enum.PartType?)
	local p = Instance.new("Part")
	p.Name = "Tool"
	p.Shape = shape or Enum.PartType.Block
	p.Size, p.Color, p.Material = size, color, material
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
	p.Parent = folder
	props[name] = props[name] or {}
	table.insert(props[name], { part = p, cf = cf })
end

local function build()
	folder = Instance.new("Folder")
	folder.Name = "HandsWork"
	local roll = ANG(0, 0, math.pi / 2)
	piece("roll", V3(0.2, 0.24, 0.24), CF(), WHITE, CLOTH, Enum.PartType.Cylinder)
	piece("roll", V3(0.21, 0.08, 0.08), CF(), Color3.fromRGB(150, 140, 120), CLOTH, Enum.PartType.Cylinder)
	piece("strip", V3(0.17, 0.02, 1), CF(), WHITE, CLOTH)
	piece("cuff", V3(0.4, 0.42, 0.42), roll, WHITE, CLOTH, Enum.PartType.Cylinder)
	piece("stain", V3(0.16, 0.05, 0.16), CF(), RED, CLOTH)
	piece("needle", V3(0.018, 0.018, 0.22), CF(0, 0, -0.16), STEEL, METAL)
	piece("driver", V3(0.09, 0.09, 0.24), CF(0, 0, 0.02), Color3.fromRGB(196, 96, 30), PLASTIC)
	piece("driver", V3(0.03, 0.03, 0.3), CF(0, 0, -0.24), STEEL, METAL)
	for _, s in { -1, 1 } do
		piece(if s < 0 then "jawA" else "jawB", V3(0.05, 0.06, 0.32), CF(s * 0.03, 0, 0.14), Color3.fromRGB(176, 40, 34), PLASTIC)
		piece(if s < 0 then "jawA" else "jawB", V3(0.035, 0.07, 0.16), CF(s * -0.012, 0, -0.1), STEEL, METAL)
	end
	piece("wireA", V3(0.024, 0.024, 0.34), CF(), RED, PLASTIC)
	piece("wireB", V3(0.024, 0.024, 0.34), CF(), Color3.fromRGB(60, 120, 210), PLASTIC)
	piece("wireC", V3(0.024, 0.024, 0.34), CF(), Color3.fromRGB(214, 184, 60), PLASTIC)
	piece("box", V3(0.5, 0.12, 0.34), CF(), Color3.fromRGB(58, 62, 50), METAL)
	piece("box", V3(0.2, 0.02, 0.1), CF(-0.1, 0.07, -0.05), Color3.fromRGB(255, 70, 40), Enum.Material.Neon)
end

local function show(name: string, cf: CFrame, size: Vector3?)
	for _, p in props[name] do
		if size then
			p.part.Size = size
		end
		p.part.Transparency = 0
		p.part.CFrame = cf * p.cf
	end
end

local function ease(x: number): number
	x = math.clamp(x, 0, 1)
	return x * x * (3 - 2 * x)
end

local function look(from: Vector3, to: Vector3): CFrame
	return CFrame.lookAt(from, to)
end

-- Бинт вокруг своего предплечья или чужой раны. at — середина раны
local function wind(cam: CFrame, at: Vector3, axis: CFrame, t: number, wide: number, turns: number): (Vector3, Vector3)
	local a = t * turns * math.pi * 2
	local r = 0.3 + 0.05 * math.sin(a * 2)
	local hand = at + axis:VectorToWorldSpace(V3((t - 0.5) * wide, math.cos(a) * r, math.sin(a) * r))
	local edge = at + axis:VectorToWorldSpace(V3((t - 0.5) * wide, math.cos(a + 0.8) * 0.19, math.sin(a + 0.8) * 0.19))
	show("roll", cam * CF(hand) * axis)
	show("strip", cam * look((hand + edge) / 2, hand), V3(0.17, 0.02, (hand - edge).Magnitude))
	show("cuff", cam * CF(at + axis:VectorToWorldSpace(V3((t - 1) * wide * 0.5, 0, 0))) * axis * ANG(0, 0, -math.pi / 2), V3(math.max(0.05, wide * t + 0.12), 0.4, 0.4))
	return hand + V3(0.05, -0.06, 0.12), V3(-0.55, 0.15 + math.cos(a) * 0.3, -0.75)
end

local WORK = {}
-- Плавный путь руки по опорным точкам: { доля, место, куда смотрят пальцы }
local function track(t: number, list: { { any } }): (Vector3, Vector3)
	for i = 2, #list do
		if t <= list[i][1] or i == #list then
			local a, b = list[i - 1], list[i]
			local k = ease((t - a[1]) / (b[1] - a[1]))
			return a[2]:Lerp(b[2], k), a[3]:Lerp(b[3], k)
		end
	end
	return list[1][2], list[1][3]
end

--[[
	Себе, лёжа на спине и из последних сил. Одна рука всё время зажимает рану, другая работает:
	нашарила пакет на поясе — разорвала зубами — затолкала бинт в рану — намотала три витка, с каждым
	медленнее — стянула рывком и держит. Дрожь мелкая и растёт к концу; резкого дёрганья нет.
]]
local WOUND = V3(-0.04, -0.52, -1.24)
function WORK.Aid(cam: CFrame, t: number): (Vector3, Vector3, Vector3, Vector3)
	local now = os.clock()
	local weak = 0.008 + 0.014 * t
	local shiver = V3(math.noise(now * 6, 4), math.noise(now * 6.5, 8), math.noise(now * 5, 1)) * weak
	local heave = V3(0, math.sin(now * 2.6) * 0.022, 0) -- живот поднимается с каждым вдохом
	local at = WOUND + heave
	local press = V3(-0.12, 0.1, 0.06)
	local lp, ld = at + press, V3(0.78, 0.34, -0.5)
	local rp, rd
	show("stain", cam * CF(at + V3(0, 0.02, 0)), V3(0.3, 0.06, 0.3))
	if t < 0.34 then
		local out, pocket, mouth = V3(0.46, -0.5, -1.05), V3(0.66, -0.86, -0.85), V3(0.14, -0.34, -0.84)
		rp, rd = track(t, {
			{ 0, out, V3(-0.4, 0.1, -0.9) },
			{ 0.1, pocket, V3(0, -0.9, -0.4) }, -- нашаривает на поясе
			{ 0.14, pocket + V3(-0.05, 0.03, 0.04), V3(-0.2, -0.9, -0.3) },
			{ 0.23, mouth, V3(-0.7, 0.5, -0.4) }, -- к зубам
			{ 0.27, mouth + V3(0.02, 0, 0.03), V3(-0.7, 0.5, -0.4) },
			{ 0.3, mouth + V3(0.22, -0.1, -0.06), V3(-0.7, 0.2, -0.6) }, -- рванул
			{ 0.34, at + V3(0.16, 0.22, 0.04), V3(-0.6, 0.35, -0.7) },
		})
		if t > 0.12 then
			show("roll", cam * CF(rp + rd.Unit * 0.13 + V3(-0.03, 0.03, 0)) * ANG(0.4, 0.3, 0))
		end
	elseif t < 0.5 then
		-- заталкивает: три коротких нажима ладонью, вторая рука уступает место
		local k = (t - 0.34) / 0.16
		local push = math.sin(k * math.pi * 3) ^ 2
		rp, rd = at + V3(0.08, 0.17 - push * 0.08, 0.05), V3(-0.6, 0.3, -0.72)
		lp += V3(-0.05 * push, 0.02, 0)
		show("roll", cam * CF(at + V3(0.01, 0.06 - push * 0.04, 0)))
	elseif t < 0.84 then
		-- витки: сила уходит, последний почти не даётся
		local k = (t - 0.5) / 0.34
		local a = (1 - (1 - k) ^ 1.5) * 3 * math.pi * 2
		local r = 0.19 + 0.03 * math.sin(a)
		rp = at + V3(0.06 + math.cos(a) * r, 0.14 + math.sin(a) * r * 0.75, 0.02 + math.sin(a) * 0.05)
		rd = V3(-0.55 - math.cos(a) * 0.2, 0.4, -0.7)
		local edge = at + V3(-0.02 + math.cos(a + 0.7) * 0.1, 0.1, 0)
		show("roll", cam * CF(rp + V3(-0.09, -0.05, -0.05)) * ANG(0, a * 0.2, 0))
		show("strip", cam * look((rp + edge) / 2, edge), V3(0.15, 0.018, (rp - edge).Magnitude))
		show("cuff", cam * CF(at) * ANG(0, 0.25, -math.pi / 2), V3(0.14 + k * 0.24, 0.3 + k * 0.06, 0.3 + k * 0.06))
	else
		-- стягивает: рука уходит в сторону с натягом, потом падает на повязку
		show("cuff", cam * CF(at) * ANG(0, 0.25, -math.pi / 2), V3(0.38, 0.36, 0.36))
		rp, rd = track(t, {
			{ 0.84, at + V3(0.2, 0.2, 0.02), V3(-0.55, 0.4, -0.7) },
			{ 0.91, at + V3(0.44, 0.24, 0.1), V3(-0.85, 0.25, -0.45) },
			{ 0.95, at + V3(0.46, 0.25, 0.1), V3(-0.85, 0.25, -0.45) },
			{ 1, at + V3(0.1, 0.17, 0.05), V3(-0.65, 0.3, -0.7) },
		})
		if t < 0.96 then
			local edge = at + V3(0.05, 0.13, 0)
			show("strip", cam * look((rp + edge) / 2, edge), V3(0.13, 0.018, (rp - edge).Magnitude))
		end
	end
	return rp + shiver, rd.Unit, lp + shiver * 0.6, ld
end

-- Себе: левая рука поперёк экрана, правая мотает бинт
function WORK.Heal(cam: CFrame, t: number)
	local shake = math.noise(os.clock() * 9, 2) * 0.03 * State.attr("Stress")
	local lp, ld = V3(0.16, -0.52 + shake, -1.12), V3(0.9, 0.12, -0.25)
	local wound = V3(-0.2, -0.56 + shake, -1.02)
	if t < 0.16 then -- рвёт упаковку
		local k = ease(t / 0.16)
		show("roll", cam * CF(0.1 + k * 0.08, -0.5, -1))
		return V3(0.12 + k * 0.2, -0.5, -0.95), V3(-0.5, 0.2, -0.8), lp:Lerp(V3(-0.06, -0.52, -1), 1 - k), ld
	end
	show("stain", cam * CF(wound + V3(0, 0.2, 0)))
	if t > 0.84 then -- отрезает и прижимает
		show("cuff", cam * CF(wound) * ANG(0, 0.27, 0.13) * ANG(0, 0, -math.pi / 2), V3(0.5, 0.4, 0.4))
		local k = math.sin(ease((t - 0.84) / 0.16) * math.pi)
		return wound + V3(0.06, 0.24 - k * 0.05, 0.08), V3(-0.6, -0.3, -0.7), lp, ld
	end
	local rp, rd = wind(cam, wound, ANG(0, 0.27, 0.13), (t - 0.16) / 0.68, 0.4, 4)
	return rp, rd, lp, ld
end

-- Товарищу: прижал рану, замотал, затянул
function WORK.Revive(cam: CFrame, t: number)
	local wound = V3(0, -0.72, -1.45)
	if t < 0.2 then
		local press = math.abs(math.sin(t * 40)) * 0.05
		show("stain", cam * CF(wound + V3(0, 0.05, 0)))
		return wound + V3(0.12, 0.14 - press, 0.12), V3(-0.3, -0.7, -0.6), wound + V3(-0.12, 0.16 - press, 0.1), V3(0.3, -0.7, -0.6)
	elseif t > 0.86 then -- тянет узел
		local k = ease((t - 0.86) / 0.14)
		show("cuff", cam * CF(wound), V3(0.6, 0.42, 0.42))
		return wound + V3(0.1 + k * 0.28, 0.22, 0.14), V3(0.4, 0.1, -0.8), wound + V3(-0.1 - k * 0.28, 0.22, 0.14), V3(-0.4, 0.1, -0.8)
	end
	local rp, rd = wind(cam, wound, ANG(0, 0, 0), (t - 0.2) / 0.66, 0.5, 4)
	return rp, rd, wound + V3(-0.34, 0.08, 0.12), V3(0.5, -0.5, -0.7)
end

-- Медик: три стежка, обрезал нитку, замотал
function WORK.Treat(cam: CFrame, t: number)
	if t > 0.54 then
		return WORK.Revive(cam, 0.2 + (t - 0.54) / 0.46 * 0.8)
	end
	local wound = V3(0, -0.62, -1.3)
	show("stain", cam * CF(wound + V3(0, 0.03, 0)))
	local n = (t / 0.54 * 4) % 1
	local up = math.sin(n * math.pi) * 0.3
	local tip = wound + V3(0.02 + math.floor(t / 0.54 * 4) * 0.05 - 0.08, 0.05 + up, 0.05 + up * 0.3)
	show("needle", cam * CF(tip) * ANG(-0.9 + n * 1.4, 0.4, 0))
	show("wireA", cam * look((tip + wound) / 2, tip), V3(0.008, 0.008, (tip - wound).Magnitude))
	return tip + V3(0.09, 0.04, 0.16), V3(-0.45, -0.35, -0.8), wound + V3(-0.2, 0.08, 0.12), V3(0.45, -0.45, -0.75)
end

-- Заряд лежит на полу: снять крышку, по одному перекусить три провода
local WIRES = { { "wireA", -0.12, 0.44 }, { "wireB", 0, 0.63 }, { "wireC", 0.12, 0.84 } }
function WORK.Defuse(cam: CFrame, t: number)
	local base = V3(0, -0.78, -1.4)
	local tilt = ANG(0.35, 0, 0)
	show("box", cam * CF(base) * tilt)
	if t < 0.26 then
		local n = t / 0.26 * 3
		local spot = base + V3(({ -0.18, 0.18, 0.18 })[math.floor(math.min(n, 2.99)) + 1], 0.1, ({ -0.1, -0.1, 0.12 })[math.floor(math.min(n, 2.99)) + 1])
		local twist = math.sin(n % 1 * math.pi * 6) * 0.9
		local at = spot + V3(0.02, 0.4 + (1 - math.sin(n % 1 * math.pi)) * 0.08, 0.14)
		show("driver", cam * look(at, spot) * ANG(0, 0, twist))
		return at + V3(0.03, 0.04, 0.1), V3(-0.25, -0.75, -0.5), base + V3(-0.28, 0.06, 0.1), V3(0.6, -0.35, -0.6)
	end
	local at, wire, bite = nil :: Vector3?, nil :: Vector3?, 0
	for i, w in WIRES do
		local cut = t >= w[3]
		local mid = base + V3(w[2], 0.16, 0)
		if cut then -- концы разошлись
			show(w[1], cam * CF(mid + V3(0, -0.03, 0.12)) * ANG(-0.5, 0.2, 0), V3(0.024, 0.024, 0.16))
		else
			show(w[1], cam * CF(mid) * ANG(0.35, 0, 0), V3(0.024, 0.024, 0.34))
			if not at then
				local from = if i == 1 then 0.26 else WIRES[i - 1][3]
				local k = ease((t - from) / (w[3] - from - 0.03))
				-- подвёл, помедлил, перекусил
				at = mid + V3(0.12, 0.3, 0.28):Lerp(V3(0.02, 0.06, 0.1), math.min(1, k * 1.25))
				wire, bite = mid, math.clamp((k - 0.85) / 0.15, 0, 1)
			end
		end
	end
	at = at or base + V3(0.2, 0.34, 0.3)
	wire = wire or base + V3(-0.05, 0.2, 0.05)
	local cf = cam * look(at :: Vector3, base + V3(0, 0.1, -0.2))
	local open = 0.34 * (1 - bite)
	show("jawA", cf * ANG(0, -open, 0))
	show("jawB", cf * ANG(0, open, 0))
	local nerve = V3(math.noise(os.clock() * 7, 4), math.noise(os.clock() * 7, 8), 0) * 0.03
	return (at :: Vector3) + V3(0.05, 0.03, 0.2) + nerve, V3(-0.3, -0.4, -0.85), (wire :: Vector3) + V3(-0.14, 0.08, 0.14), V3(0.55, -0.4, -0.7)
end

-- Подрывник: опустил связку на пол, прижал, вставил провод и включил телефон
function WORK.Tnt(cam: CFrame, t: number)
	local floor = V3(0, -0.95, -1.35)
	local k = ease(math.min(1, t / 0.32))
	local base = V3(0, -0.42, -1.05):Lerp(floor, k)
	show("box", cam * CF(base) * ANG(0.3 * k, 0, 0))
	if t < 0.4 then
		return base + V3(0.3, 0.06, 0.06), V3(-0.5, -0.2, -0.8), base + V3(-0.3, 0.06, 0.06), V3(0.5, -0.2, -0.8)
	end
	local n = (t - 0.4) / 0.6
	local tip = base + V3(0.06, 0.18 + math.abs(math.sin(n * 15)) * 0.06, 0.02 + math.sin(n * 7) * 0.05)
	show("wireA", cam * CF(base + V3(-0.1, 0.16, 0)) * ANG(0.4, n * 0.8, 0), V3(0.02, 0.02, 0.34))
	return tip + V3(0.04, 0.07, 0.14), V3(-0.2, -0.65, -0.7), base + V3(-0.28, 0.08, 0.08), V3(0.6, -0.35, -0.7)
end

-- Растяжка: тянет струну вбок, крепит, потом осторожно ставит гранату
function WORK.Wire(cam: CFrame, t: number)
	local span = 0.15 + ease(math.min(1, t / 0.45)) * 0.75
	local y = -0.72 - 0.12 * ease(math.min(1, t / 0.3))
	local l, r = V3(-span * 0.55, y, -1.3), V3(span * 0.55, y, -1.3)
	show("wireA", cam * look((l + r) / 2, r), V3(0.012, 0.012, (r - l).Magnitude))
	local tie = if t > 0.5 then math.sin(t * 44) * 0.03 else 0
	return r + V3(0.05, 0.05 + tie, 0.13), V3(-0.4, -0.5, -0.8), l + V3(-0.05, 0.05 - tie, 0.13), V3(0.4, -0.5, -0.8)
end

function WORK.Cut(cam: CFrame, t: number)
	return WORK.Defuse(cam, 0.26 + t * 0.74)
end

--[[
	Вернёт, что делают руки: k, правая кисть и куда она смотрит, левая и куда смотрит.
	У закладки руки остаются на заряде, поэтому там nil: только стук по кнопкам (Hands.poke).
]]
Hands.poke = 0
function Hands.step(dt: number, camera: Camera): (number, Vector3?, Vector3?, Vector3?, Vector3?)
	local char = State.char
	local now = if char and State.alive then char:GetAttribute("Busy") or "" else ""
	if now ~= kind then
		kind, event = now, 1
	end
	local t = 0
	if kind ~= "" then
		t = math.clamp((State.now() - State.attr("BusyAt")) / math.max(0.1, State.attr("BusyLen")), 0, 1)
		local list = SOUND[kind]
		while list and list[event] and t >= list[event][1] do
			Audio.foley(list[event][2])
			if kind == "Aid" and list[event][1] == 0.88 then
				Cam.shake(0.35) -- стянул: темнеет в глазах
				if char then
					Audio.voice(char, "strain", 0.9) -- стянул рану: стиснул зубы
				end
			end
			if list[event][2] == "shears" then
				Cam.shake(0.12)
			end
			event += 1
		end
	end
	Hands.poke = if kind == "Plant" and t > 0.15 and t < 0.62 then math.abs(math.sin((t - 0.15) / 0.12 * math.pi)) else 0
	local work = WORK[kind]
	if work then
		shownKind = kind
	end
	Hands.k += ((if work then 1 else 0) - Hands.k) * math.min(1, dt * 9)
	if Hands.k < 0.02 or not WORK[shownKind] then
		if folder.Parent then
			folder.Parent = nil
		end
		return 0
	end
	for _, list in props do
		for _, p in list do
			p.part.Transparency = 1
		end
	end
	folder.Parent = camera
	local cam = camera.CFrame * CF(0, (1 - Hands.k) * -0.9, 0)
	local rp, rd, lp, ld = WORK[shownKind](cam, if work then t else 1)
	return Hands.k, rp, rd, lp, ld
end

function Hands.hide()
	if folder.Parent then
		folder.Parent = nil
	end
	Hands.k = 0
end

function Hands.start()
	build()
end

return Hands
