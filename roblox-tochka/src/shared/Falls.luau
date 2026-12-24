--[[
	Падения. У каждого исхода свои манеры, и каждая умеет падать в восемь сторон:
	сбит с ног — 10 × 8 = 80, ползком — 8 × 8 = 64, тяжело ранен — 8 × 8 = 64, гибель — 12 × 8 = 96.
	Сервер выбирает номер, поэтому хитбоксы и картинка у всех игроков падают одинаково (см. Pose).

	Поля манеры:
	len — длина падения, swing — насколько корпус заваливает по дороге, rest — насколько он остался завален,
	spin и yaw — разворот по дороге и в конце, knee — как глубоко подломились колени, slide — куда унесло,
	curl — складывает в поясе, legs — как легли ноги (LEGS), arm — что делают руки: brace — выставлены
	в сторону падения, clutch — держат рану, fling — всплеснули, prop — опирается на руку, когда уже сел.
]]
local V3 = Vector3.new

local Falls = {}
local DIRS = 8
Falls.Dirs = DIRS

-- Стопы сидящего относительно корня (X, Z), левая и правая. high — таз выше: стоит на коленях
local LEGS = {
	{ V3(-0.62, 0, -1.5), V3(0.55, 0, -0.92) },
	{ V3(-0.55, 0, -0.92), V3(0.62, 0, -1.5) },
	{ V3(-0.5, 0, -1.55), V3(0.5, 0, -1.48) },
	{ V3(-0.62, 0, -0.85), V3(0.62, 0, -0.95) },
	{ V3(0.2, 0, -1.05), V3(1.15, 0, -0.7) },
	{ V3(-1.15, 0, -0.7), V3(-0.2, 0, -1.05) },
	{ V3(-0.5, 0, -1.5), V3(0.6, 0, 0.6) },
	{ V3(-0.6, 0, 0.6), V3(0.5, 0, -1.5) },
	{ V3(-0.45, 0, 0.95), V3(0.45, 0, 1), high = 0.5 },
	{ V3(-1.1, 0, -1.15), V3(1.1, 0, -1.2) },
}
Falls.Legs = LEGS

local function m(len, swing, rest, spin, yaw, knee, slide, curl, legs, arm)
	return { len = len, swing = swing, rest = rest, spin = spin, yaw = yaw, knee = knee, slide = slide, curl = curl, legs = legs, arm = arm }
end

Falls.Kinds = {
	Down = {
		m(0.75, 0.55, 0.1, 0, 0, 0.5, 0.2, 0.2, 1, "brace"), -- подломилось колено, сел
		m(0.65, 0.9, 0.5, 0.2, 0.15, 0.2, 0.5, 0, 2, "prop"), -- ногу вышибло, упал на руку
		m(1, 0.35, 0.12, 0, 0, 0.9, 0, 0.5, 9, "clutch"), -- осел на колени
		m(0.8, 0.75, 0.3, 1.1, 0.35, 0.3, 0.3, 0.1, 5, "prop"), -- развернуло и посадило боком
		m(0.8, 0.75, 0.3, -1.1, -0.35, 0.3, 0.3, 0.1, 6, "prop"),
		m(0.6, 1.05, 0.62, 0, 0, 0.1, 0.7, -0.2, 3, "fling"), -- рухнул плашмя и приподнялся
		m(1.05, 0.5, 0.2, 0.3, 0.1, 0.7, 0.4, 0.55, 4, "clutch"), -- согнулся, держит ногу
		m(0.9, 0.85, 0.4, -0.5, -0.2, 0.4, 0.8, 0.1, 7, "brace"), -- проехал боком, нога под собой
		m(0.9, 0.85, 0.4, 0.5, 0.2, 0.4, 0.8, 0.1, 8, "brace"),
		m(0.7, 0.65, 0.22, 0.15, 0, 0.6, 0.15, -0.35, 10, "fling"), -- сел враскоряку
	},
	Crawl = {
		m(0.8, 0.7, 0, 0, 0, 0.6, 0.3, 0.3, 1, "brace"),
		m(0.7, 1.05, 0, 0.5, 0.2, 0.2, 0.7, 0, 2, "brace"),
		m(1.1, 0.4, 0, 0, 0, 0.95, 0.1, 0.55, 9, "clutch"), -- колени, потом локти
		m(0.95, 0.85, 0.12, 1.4, 0.3, 0.4, 0.4, 0.1, 5, "brace"), -- крутануло
		m(0.95, 0.85, 0.12, -1.4, -0.3, 0.4, 0.4, 0.1, 6, "brace"),
		m(0.65, 1.15, 0, 0, 0, 0.1, 1, -0.15, 3, "fling"),
		m(1.2, 0.6, 0.18, 0.4, 0.15, 0.8, 0.2, 0.6, 7, "clutch"),
		m(1, 0.95, -0.15, -0.6, -0.2, 0.5, 0.9, 0.2, 8, "brace"), -- перекатился
	},
	Out = {
		m(0.9, 0.8, 0, 0, 0, 0.5, 0.3, 0.1, 1, "fling"),
		m(1.25, 0.45, 0.1, 0.2, 0.1, 0.95, 0.1, 0.5, 4, "clutch"), -- осел и завалился
		m(0.75, 1.15, 0, 0, 0, 0.1, 0.9, -0.25, 3, "fling"), -- опрокинуло
		m(1.05, 0.85, 0.22, 1.5, 0.35, 0.4, 0.4, 0.1, 5, "fling"),
		m(1.05, 0.85, 0.22, -1.5, -0.35, 0.4, 0.4, 0.1, 6, "clutch"),
		m(1.4, 0.5, 0.14, 0, 0, 0.85, 0.2, 0.65, 9, "clutch"), -- стоял на коленях, потом лёг
		m(0.85, 1, -0.2, 0.7, 0.2, 0.3, 0.7, 0, 10, "brace"),
		m(1.1, 0.7, 0.28, -0.7, -0.25, 0.6, 0.5, 0.35, 7, "clutch"),
	},
	--[[
		Гибель. Тело сразу в физике, поэтому здесь скорости: push — куда валит корпус, drop — вниз, kick — ноги
		вылетают навстречу, turn — закручивает, arms — разбрасывает руки, tone и hold — сколько секунд
		и как сильно мышцы ещё держат: жёсткий падает доской, мягкий складывается на месте.
	]]
	Dead = {
		{ push = 1.2, drop = 7, kick = 2, turn = 0, arms = 0, tone = 2, hold = 0.1 }, -- выключили: сложился
		{ push = 7, drop = 1, kick = 3, turn = 0.4, arms = 3, tone = 90, hold = 0.7 }, -- доской
		{ push = 4, drop = 4, kick = 6, turn = 0, arms = 2, tone = 12, hold = 0.35 }, -- ноги подкосились
		{ push = 4.5, drop = 2, kick = 1, turn = 5, arms = 5, tone = 25, hold = 0.45 }, -- крутануло
		{ push = 4.5, drop = 2, kick = 1, turn = -5, arms = 5, tone = 25, hold = 0.45 },
		{ push = 2, drop = 5, kick = -4, turn = 0.5, arms = 1, tone = 45, hold = 0.6 }, -- на колени и вперёд
		{ push = 9, drop = 0, kick = 5, turn = 1, arms = 7, tone = 8, hold = 0.2 }, -- опрокинуло
		{ push = 3, drop = 3, kick = 2, turn = 2.5, arms = -3, tone = 60, hold = 0.5 }, -- схватился за рану и осел
		{ push = 3, drop = 3, kick = 2, turn = -2.5, arms = -3, tone = 60, hold = 0.5 },
		{ push = 6, drop = 3, kick = 7, turn = 1.5, arms = 4, tone = 18, hold = 0.3 }, -- подсекло на бегу
		{ push = 5, drop = 2, kick = -2, turn = -1.5, arms = 6, tone = 35, hold = 0.9 }, -- шагнул и рухнул
		{ push = 2.5, drop = 6, kick = 3, turn = 3.5, arms = 0, tone = 6, hold = 0.15 }, -- винтом вниз
	},
} :: { [string]: { any } }

local ORDER = { "Down", "Crawl", "Out", "Dead" }

function Falls.count(kind: string): number
	return #Falls.Kinds[kind] * DIRS
end

-- Угол в осях корня: 0 — вперёд, четверть круга — вправо
function Falls.angle(root: CFrame, dir: Vector3): number
	local d = root:VectorToObjectSpace(dir)
	return math.atan2(d.X, -d.Z)
end

-- Номер падения. angle — куда должно свалить; соседние стороны тоже годятся, прошлая манера не повторяется
function Falls.pick(kind: string, angle: number, last: number?, rng: Random): number
	local list = Falls.Kinds[kind]
	local was = if last and last > 0 then (last % 1000) // DIRS else -1
	local i = rng:NextInteger(0, #list - 1)
	if i == was then
		i = (i + 1) % #list
	end
	local d = (math.round(angle / (math.pi * 2) * DIRS) + rng:NextInteger(-1, 1)) % DIRS
	return (table.find(ORDER, kind) or 1) * 1000 + i * DIRS + d
end

function Falls.get(code: number?): (any, number)
	if not code or code < 1000 then
		return nil, 0
	end
	local list = Falls.Kinds[ORDER[code // 1000] or ""]
	local v = list and list[(code % 1000) // DIRS + 1]
	return v, (code % DIRS) / DIRS * math.pi * 2
end

-- Для Pose: падение, которое идёт сейчас или в котором боец лежит. since — сколько секунд назад оно началось
function Falls.state(code: number?, since: number): any
	local v, a = Falls.get(code)
	if not v or not v.len then
		return nil
	end
	return { v = v, u = math.clamp(since / v.len, 0, 1), d = V3(math.sin(a), 0, -math.cos(a)) }
end

return Falls
