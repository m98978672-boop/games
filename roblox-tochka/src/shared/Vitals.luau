--[[
	Как ранения и страх влияют на бойца.
	Сервер пишет ранения в атрибуты персонажа (0 — цел, 1 — тяжело), а этот модуль
	превращает их в множители. Обе стороны считают одинаково, подделать нечего.
]]
local Config = require(script.Parent.Config)
local Classes = require(script.Parent.Classes)

local Vitals = {}

Vitals.Zones = { "Head", "Chest", "Stomach", "ArmL", "ArmR", "LegL", "LegR" }

-- Тяжёлые травмы: 1 — свежая, 0.5 — перевязана или в шине. Кто их получает, решает server/Trauma
Vitals.Traumas = { "BreakArmL", "BreakArmR", "BreakLegL", "BreakLegR", "Ribs", "Lung", "Gut", "Eye", "Spine", "Artery", "Blind", "Drum" }

-- Множитель урона по зонам
Vitals.Damage = { Head = 3.6, Chest = 1, Stomach = 1.15, ArmL = 0.62, ArmR = 0.62, LegL = 0.58, LegR = 0.58 }

--[[
	Копия атрибутов бойца. Клиент заводит её на каждого, кого видит: поза, раны и звуки спрашивают
	сотни значений за кадр, и таблица отвечает быстрее, чем персонаж. Сервер копий не держит:
	там ранение должно быть видно в ту же строку.
]]
local mirrors: { [Model]: { [string]: any } } = {}
local links: { [Model]: RBXScriptConnection } = {}
function Vitals.mirror(char: Model): { [string]: any }
	local m = mirrors[char]
	if not m then
		m = char:GetAttributes()
		mirrors[char] = m
		links[char] = char.AttributeChanged:Connect(function(name)
			m[name] = char:GetAttribute(name)
		end)
	end
	return m
end
function Vitals.forget(char: Model)
	if links[char] then
		links[char]:Disconnect()
	end
	mirrors[char], links[char] = nil, nil
end
local function read(char: Model, name: string): any
	local m = mirrors[char]
	if m then
		return m[name]
	end
	return char:GetAttribute(name)
end

local function get(char: Model?, name: string): number
	local v = char and read(char, name)
	return if typeof(v) == "number" then v else 0
end
Vitals.get = get

-- Сколько воздуха в лёгких: 1 — дышит свободно, 0 — задыхается. Считает server/Trauma
function Vitals.air(char: Model?): number
	local v = char and read(char, "Air")
	return if typeof(v) == "number" then v else 1
end

-- Насколько боец оглох: 0 — слышит всё, 1 — ничего. Считает server/Trauma
function Vitals.deaf(char: Model?): number
	return math.clamp(get(char, "Deaf"), 0, 1)
end

-- Во сколько раз медленнее ноги от груза. Груз (кг) пишет сервер
function Vitals.burden(char: Model?): number
	return 1 - math.min(0.24, math.max(0, get(char, "Load") - Config.Move.LoadFree) * Config.Move.LoadSlow)
end

-- Правая рука ведёт прицел, левая держит цевьё
function Vitals.spread(char: Model?): number
	return 1 + Vitals.daze(char) * 1.6 + get(char, "ArmR") * 1.7 + get(char, "ArmL") * 0.6 + get(char, "Head") * 0.5 + get(char, "Stress") * 0.6 + get(char, "BreakArmR") * 0.9 + get(char, "BreakArmL") * 0.4
end

function Vitals.recoil(char: Model?): number
	return 1 + get(char, "ArmL") * 0.9 + get(char, "ArmR") * 0.5 + get(char, "Stress") * 0.2 + get(char, "BreakArmL") * 0.6 + get(char, "BreakArmR") * 0.3
end

function Vitals.sway(char: Model?): number
	return 1
		+ get(char, "ArmR") * 2.4
		+ get(char, "ArmL") * 1.4
		+ get(char, "Chest") * 0.9
		+ get(char, "Stomach") * 0.8
		+ get(char, "Stress") * 2.2
		+ get(char, "BreakArmR") * 1.6
		+ get(char, "BreakArmL") * 0.9
		+ get(char, "Ribs") * 1.3
		+ get(char, "Lung") * 1.2
		+ (1 - Vitals.air(char)) * 2
		+ Vitals.daze(char) * 4
end

function Vitals.reload(char: Model?): number
	return 1 + get(char, "ArmL") * 0.5 + get(char, "ArmR") * 0.3 + get(char, "BreakArmL") * 0.45 + get(char, "BreakArmR") * 0.35
end

function Vitals.aimTime(char: Model?): number
	return 1 + get(char, "ArmL") * 0.45 + get(char, "ArmR") * 0.55 + get(char, "BreakArmL") * 0.3 + get(char, "BreakArmR") * 0.5
end

-- Тяжелоранен: лежит и ждёт перевязку. В атрибуте — время, когда он умрёт
function Vitals.isOut(char: Model?): boolean
	return get(char, "Out") > 0
end

-- Ноги не держат до конца раунда: только ползком, но стрелять можно
function Vitals.isCrawling(char: Model?): boolean
	return char ~= nil and read(char, "Crawl") == true
end

function Vitals.isDown(char: Model?): boolean
	return get(char, "DownUntil") > workspace:GetServerTimeNow() or Vitals.isOut(char) or Vitals.isCrawling(char)
end

function Vitals.isLimping(char: Model?): boolean
	return math.max(get(char, "LegL"), get(char, "LegR")) > 0.25 or Vitals.isBroken(char)
end

-- Сломана нога: шина помогает идти, но не бежать
function Vitals.isBroken(char: Model?): boolean
	return math.max(get(char, "BreakLegL"), get(char, "BreakLegR")) > 0
end

-- Во сколько раз быстрее кончается дыхание и до какой доли восстанавливается
function Vitals.breath(char: Model?): (number, number)
	return 1 + get(char, "Chest") * 1.2 + get(char, "Ribs") * 1.6 + get(char, "Lung") * 2, math.clamp(math.min(1 - get(char, "Ribs") * 0.4 - get(char, "Lung") * 0.4, Vitals.air(char)), 0.08, 1)
end

function Vitals.canSprint(char: Model?): boolean
	return not (char and read(char, "Prone")) and not Vitals.isLimping(char) and not Vitals.isDown(char) and get(char, "Stomach") < 0.7 and get(char, "Gut") < 0.8 and get(char, "Ribs") < 0.8 and get(char, "Lung") < 0.8 and Vitals.air(char) > 0.45 and Vitals.daze(char) < 0.35 and (not char or (read(char, "Drag") or "") == "")
end

--[[
	Итоговый разброс в градусах. Клиент рисует по нему прицел, сервер — настоящий выстрел.
	heat — разогрев от непрерывной стрельбы, 0…1.
]]
function Vitals.cone(char: Model?, def, aiming: boolean, speed: number, crouch: boolean, air: boolean, heat: number): number
	local base = if aiming then def.Aim else def.Hip
	local cone = base * (1 + math.clamp(speed / 14, 0, 1.4) * (if aiming then 1.7 else 0.8))
	cone *= 1 + heat * (if aiming then 1.3 else 0.6)
	if char and read(char, "Prone") then
		cone *= 0.6
	elseif crouch then
		cone *= 0.72
	end
	if char and read(char, "Bipod") then
		cone *= 0.55 -- сошки держат ствол
	end
	if air then
		cone = cone * 1.6 + 1.5
	end
	if Vitals.isDown(char) then
		cone = cone * 1.3 + 0.8
	end
	return cone * Vitals.spread(char)
end

-- Контузия: 0…1, к концу срока отпускает сама
function Vitals.daze(char: Model?): number
	local left = get(char, "DazeUntil") - workspace:GetServerTimeNow()
	return if left > 0 then get(char, "Daze") * math.min(1, left / 3) else 0
end

-- Прошит очередью: ещё стоит на ногах, но уже ничего не может
function Vitals.isReeling(char: Model?): boolean
	return get(char, "Reel") > 0
end

export type MoveFlags = { sprint: boolean?, crouch: boolean?, slow: boolean?, aim: boolean?, prone: boolean? }

-- Разрешённая скорость. Клиент ставит её себе, античит сверяет с ней пройденный путь.
function Vitals.speed(char: Model?, weight: number, flags: MoveFlags): number
	local move = Config.Move
	if char and read(char, "Frozen") then
		return 0
	end
	if Vitals.isOut(char) then
		return move.Fade
	elseif Vitals.isCrawling(char) then
		return move.Crawl
	elseif Vitals.isDown(char) then
		return move.Down
	elseif Vitals.isReeling(char) then
		return 1
	end
	local base = move.Run
	if flags.prone then
		base = move.Prone
	elseif flags.crouch then
		base = move.Crouch
	elseif flags.slow then
		base = move.Slow
	elseif flags.sprint and Vitals.canSprint(char) then
		base = move.Sprint
	end
	if flags.aim then
		base = math.min(base, move.Aim)
	end
	local worst = math.max(get(char, "LegL"), get(char, "LegR"))
	local other = math.min(get(char, "LegL"), get(char, "LegR"))
	local wound = 1 - worst * 0.42 - other * 0.18 - get(char, "Stomach") * 0.1 - math.max(get(char, "BreakLegL"), get(char, "BreakLegR")) * 0.22 - get(char, "Gut") * 0.1
	-- каждый шаг отдаёт в сломанные рёбра, а без воздуха ноги не несут
	wound *= (1 - get(char, "Ribs") * 0.2 - get(char, "Lung") * 0.12) * (0.55 + 0.45 * math.min(1, Vitals.air(char) / 0.6))
	local load = if not char or (read(char, "Drag") or "") == "" then 1 elseif read(char, "Shield") then 0.42 else 0.55
	local pace = Classes.pace(char and read(char, "Class")) * Vitals.burden(char)
	return base * weight * pace * math.max(0.3, wound) * load * (1 - Vitals.daze(char) * 0.4)
end

return Vitals
