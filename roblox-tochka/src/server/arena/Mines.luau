--[[
	Подрывник. Растяжки: струна поперёк прохода, задел враг — щелчок и взрыв. Ставятся на раунд.
	Тротил: шашка лежит сколько угодно раундов подряд, пока хозяин не наберёт номер. Взорвал —
	новую выдадут через раунд. Чужую закладку видно глазами, и её можно снять: подойти и держать F.
	Снимают и товарищскую: убрал закладку свой — хозяин тут же может положить её снова, штраф
	ожидания нового тротила получает только тот, чью шашку снял враг.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Room = require(script.Parent.Room)
local Entities = require(script.Parent.Entities)
local Damage = require(script.Parent.Damage)
local Arsenal = require(script.Parent.Arsenal)
local Objective = require(script.Parent.Objective)
local World = require(script.Parent.World)

local Mines = {}
local D = Config.Demo
local wires: { any } = {}
local charges: { [any]: any } = {} -- по одному тротилу на подрывника
Mines.wires, Mines.charges = wires, charges
local round = 0
local rest: { [any]: number } = {} -- с какого раунда снова есть тротил

local ground = RaycastParams.new()
ground.FilterType = Enum.RaycastFilterType.Exclude
local UP = Vector3.yAxis

local function solid()
	ground.FilterDescendantsInstances = { Room.Characters :: Instance }
	return ground
end

local function piece(model: Instance, size: Vector3, cf: CFrame, color: Color3, material: Enum.Material, name: string?): Part
	local p = Instance.new("Part")
	p.Name, p.Size, p.CFrame, p.Color, p.Material = name or "Bit", size, cf, color, material
	p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery = true, false, false, false
	p.Parent = model
	return p
end

local function show(ent)
	local char = ent.char
	if not char then
		return
	end
	local mine = ent.class == "Demo"
	char:SetAttribute("Wires", if mine then ent.wires or 0 else 0)
	-- 0 — не подрывник, 1 — тротил с собой, 2 — заложен, 3 — ждёт нового
	char:SetAttribute("Tnt", if not mine then 0 elseif charges[ent] then 2 elseif round >= (rest[ent] or 0) then 1 else 3)
end
Mines.show = show

-- Новый раунд: растяжки сняты и выданы заново, тротил лежит, где лежал
function Mines.round(n: number)
	round = n
	for _, w in wires do
		w.model:Destroy()
	end
	table.clear(wires)
	for ent, c in charges do
		if not table.find(Entities.list, ent) or ent.class ~= "Demo" or ent.team ~= c.team or not c.model.Parent then
			c.model:Destroy()
			charges[ent] = nil
		else
			c.ring = nil
		end
	end
	for _, ent in Entities.list do
		ent.wires = D.Wires
	end
end

-- Карту меняют или чинят: всё взрывчатое убрано, целый тротил снова у хозяина.
-- keep — матч тот же: кто взорвал свой в прошлом раунде, всё равно пережидает
function Mines.clear(keep: boolean?)
	for _, w in wires do
		w.model:Destroy()
	end
	for _, c in charges do
		c.model:Destroy()
	end
	table.clear(wires)
	table.clear(charges)
	if not keep then
		table.clear(rest)
		round = 0
	end
end

-- Место для тротила: на полу перед бойцом
local function spotTnt(ent): Vector3?
	local root = ent.root
	local ahead = root.CFrame.LookVector * 2.4
	local wall = workspace:Raycast(root.Position, ahead, solid())
	local at = root.Position + (if wall then ahead * math.max(0, (wall.Distance - 0.6) / 2.4) else ahead)
	local down = workspace:Raycast(at + UP, UP * -7, ground)
	return if down and down.Normal.Y > 0.7 then down.Position else nil
end

-- Место для растяжки: от стены до стены, а на открытом месте — на двух колышках
local function spotWire(ent): (Vector3?, Vector3?, boolean?)
	local root = ent.root
	local at = root.Position + root.CFrame.LookVector * 2.6
	if workspace:Raycast(root.Position, root.CFrame.LookVector * 3, solid()) then
		return nil, nil, nil
	end
	local down = workspace:Raycast(at, UP * -6, ground)
	if not down then
		return nil, nil, nil
	end
	local mid = down.Position + UP * 0.8
	local side = root.CFrame.RightVector
	local l, r = workspace:Raycast(mid, side * -8, ground), workspace:Raycast(mid, side * 8, ground)
	local a = if l then l.Position else mid - side * 3.4
	local b = if r then r.Position else mid + side * 3.4
	return a, b, l ~= nil and r ~= nil
end

-- Начать закладку. Стоит на месте и возится, как с зарядом
function Mines.start(ent, what: string): (boolean, string?)
	if ent.class ~= "Demo" or not ent.alive or ent.out or ent.using or ent.drag or ent.reel or not Damage.Active then
		return false
	end
	if what == "Tnt" then
		if charges[ent] then
			return false, "Тротил уже заложен: взорвите его с телефона"
		elseif round < (rest[ent] or 0) then
			return false, "Новый тротил дадут через раунд после взрыва"
		elseif not spotTnt(ent) then
			return false, "Здесь тротил не положить"
		end
	elseif what == "Wire" then
		if (ent.wires or 0) < 1 then
			return false, "Растяжки кончились до следующего раунда"
		elseif not spotWire(ent) then
			return false, "Здесь растяжку не натянуть"
		end
	else
		return false
	end
	local len = if what == "Tnt" then D.TntTime else D.WireTime
	ent.using = true
	ent.use = { kind = what, at = os.clock(), len = len, from = ent.root.Position }
	ent.char:SetAttribute("BusyAt", workspace:GetServerTimeNow())
	ent.char:SetAttribute("BusyLen", len)
	ent.char:SetAttribute("Busy", what)
	return true
end

--[[
	Закладка под рукой. Своя не считается: её снимают только тем, что взрывают.
	foeOnly — искать лишь вражескую: боты так обходят и снимают только то, что им угрожает.
	Третьим значением возвращает, врагом ли эта закладка положена.
]]
local function pick(ent, foeOnly: boolean): (any, any, boolean)
	local at = ent.root.Position
	for _, w in wires do
		if w.ent ~= ent and (not foeOnly or w.team ~= ent.team) and math.abs(at.Y - 2.2 - w.a.Y) < 4 then
			local ab = w.b - w.a
			local k = math.clamp((at - w.a):Dot(ab) / math.max(ab:Dot(ab), 0.01), 0, 1)
			local gap = at - (w.a + ab * k)
			if Vector3.new(gap.X, 0, gap.Z).Magnitude < 5.5 then
				return w, nil, w.team ~= ent.team
			end
		end
	end
	for owner, c in charges do
		if owner ~= ent and (not foeOnly or c.team ~= ent.team) and not c.ring and (c.pos - at).Magnitude < 6 then
			return nil, owner, c.team ~= ent.team
		end
	end
	return nil, nil, false
end

local function foeNear(ent): (any, any, boolean)
	return pick(ent, true)
end
Mines.foeNear = foeNear

--[[
	Взяться за чужую закладку. foeOnly — только вражеская: так ищут боты, которым своя растяжка
	не помеха. Игрок же снимает любую не свою: товарищскую, чтобы пройти, и вражескую.
]]
function Mines.use(ent, foeOnly: boolean?): boolean
	if not Objective.live or not ent.alive or ent.out or ent.using then
		return false
	end
	local wire, owner, foe = pick(ent, foeOnly == true)
	if not wire and not owner then
		return false
	end
	local len = (if wire then D.CutTime else D.LiftTime) * (if ent.kit or ent.class == "Demo" then 0.5 else 1)
	ent.using = true
	ent.use = { kind = "Cut", at = os.clock(), len = len, from = ent.root.Position, wire = wire, owner = owner, foe = foe }
	ent.char:SetAttribute("BusyAt", workspace:GetServerTimeNow())
	ent.char:SetAttribute("BusyLen", len)
	ent.char:SetAttribute("Busy", "Cut")
	return true
end

local TAPE, CORD = Color3.fromRGB(52, 54, 58), Color3.fromRGB(154, 150, 138)
local function layTnt(ent)
	local at = spotTnt(ent)
	if not at then
		return
	end
	local model = Instance.new("Model")
	model.Name = "Tnt"
	local cf = CFrame.new(at) * CFrame.Angles(0, math.random() * 6.28, 0)
	for i = 0, 5 do -- шесть шашек в два ряда, смотаны изолентой, сверху телефон
		piece(model, Vector3.new(0.42, 0.34, 1), cf * CFrame.new((i % 3 - 1) * 0.44, 0.18 + (i // 3) * 0.36, 0), Color3.fromRGB(176, 142, 84), Enum.Material.Cardboard)
	end
	for _, z in { -0.3, 0.3 } do
		piece(model, Vector3.new(1.42, 0.78, 0.14), cf * CFrame.new(0, 0.37, z), TAPE, Enum.Material.SmoothPlastic)
	end
	piece(model, Vector3.new(0.3, 0.1, 0.58), cf * CFrame.new(0.1, 0.8, 0), Color3.fromRGB(38, 40, 46), Enum.Material.SmoothPlastic)
	piece(model, Vector3.new(0.05, 0.05, 0.5), cf * CFrame.new(-0.28, 0.78, 0.1) * CFrame.Angles(0, 0.5, 0), Color3.fromRGB(176, 40, 34), Enum.Material.SmoothPlastic)
	piece(model, Vector3.new(0.07, 0.05, 0.07), cf * CFrame.new(0.1, 0.87, -0.2), Color3.fromRGB(230, 40, 30), Enum.Material.Neon, "Led")
	model:SetAttribute("Team", ent.team)
	model:SetAttribute("Holder", ent.id)
	model.Parent = World.model or Room.model
	charges[ent] = { model = model, pos = at + UP * 0.5, team = ent.team, round = round }
	show(ent)
	if ent.player then
		Net.to(ent.player, "Announce", "Тротил заложен", "Он останется и в следующих раундах. Взорвать: телефон (7) и ЛКМ", "T")
	end
end

local function layWire(ent)
	local a, b, walls = spotWire(ent)
	if not a or not b then
		return
	end
	local model = Instance.new("Model")
	model.Name = "Wire"
	local mid, len = (a + b) / 2, (b - a).Magnitude
	piece(model, Vector3.new(0.035, 0.035, len), CFrame.lookAt(mid, b), CORD, Enum.Material.Metal, "Cord").Transparency = 0.25
	if not walls then
		for _, p in { a, b } do
			piece(model, Vector3.new(0.12, 1.1, 0.12), CFrame.new(p - UP * 0.25), Color3.fromRGB(96, 74, 50), Enum.Material.Wood)
		end
	end
	local at = a:Lerp(b, math.min(0.5, 0.35 / math.max(len, 1)))
	piece(model, Vector3.new(0.34, 0.46, 0.34), CFrame.new(at - UP * 0.1), Color3.fromRGB(70, 80, 50), Enum.Material.Metal)
	piece(model, Vector3.new(0.1, 0.22, 0.1), CFrame.new(at + UP * 0.22), Color3.fromRGB(120, 116, 104), Enum.Material.Metal)
	model:SetAttribute("Team", ent.team)
	model:SetAttribute("Holder", ent.id)
	model.Parent = World.model or Room.model
	ent.wires -= 1
	table.insert(wires, { model = model, a = a, b = b, ent = ent, team = ent.team, boom = at, seen = {} })
	show(ent)
end

-- Звонок на тротил: хозяин нажал — через полторы секунды взрыв
function Mines.dial(ent): (boolean, string?)
	local c = charges[ent]
	if not Damage.Active or not ent.alive or ent.out or ent.using then
		return false
	elseif not c then
		return false, "Сначала заложите тротил"
	elseif c.ring then
		return false
	end
	c.ring = os.clock() + D.Ring
	Room.all("Mines", "Ring", c.pos, D.Ring)
	return true
end

-- Тротил уже звонит: раунд подождёт взрыва
function Mines.pending(): boolean
	for _, c in charges do
		if c.ring then
			return true
		end
	end
	return false
end

local function boom(owner)
	local c = charges[owner]
	charges[owner] = nil
	rest[owner] = round + 1 + D.Rest
	c.model:Destroy()
	show(owner)
	Damage.blast(c.pos + UP * 0.4, D.TntRadius, D.TntDamage, owner, nil, "Shell")
end

local function finish(ent)
	local use = ent.use
	Objective.stopUse(ent)
	if use.kind == "Tnt" then
		layTnt(ent)
	elseif use.kind == "Wire" then
		layWire(ent)
	elseif use.kind == "Cut" then
		local i = use.wire and table.find(wires, use.wire)
		if i then
			table.remove(wires, i)
			use.wire.model:Destroy()
			if not use.foe and use.wire.ent then
				-- струну снял свой: она снова у того, кто её нёс
				local owner = use.wire.ent
				owner.wires = (owner.wires or 0) + 1
				show(owner)
				if owner.player then
					Net.to(owner.player, "Announce", "Товарищ снял вашу растяжку", "Она снова у вас", "Deny")
				end
			end
		elseif use.owner and charges[use.owner] and not charges[use.owner].ring then
			local c = charges[use.owner]
			charges[use.owner] = nil
			if use.foe then
				-- закладку снял враг: хозяин ждёт новый тротил раунд
				rest[use.owner] = round + 1 + D.Rest
			end
			c.model:Destroy()
			show(use.owner)
			if use.owner.player then
				Net.to(use.owner.player, "Announce",
					if use.foe then "Ваш тротил обезвредили" else "Ваш тротил снял товарищ",
					if use.foe then "Новый дадут через раунд" else "Тротил у вас: заложите в другом месте", "Deny")
			end
		else
			return
		end
		if use.foe then
			-- платят только за снятую вражескую: иначе двое складывали бы и снимали шашку без конца
			Entities.pay(ent, D.LiftMoney)
		end
		if ent.player then
			Net.to(ent.player, "Announce", if i then "Растяжка снята" elseif use.foe then "Тротил обезврежен" else "Тротил товарища снят", "", ent.team)
		end
	end
end

local KINDS = { Tnt = true, Wire = true, Cut = true }
local nextAt = 0
function Mines.step()
	local now = os.clock()
	for _, ent in Entities.list do
		local use = ent.use
		if use and KINDS[use.kind] then
			if not ent.alive or ent.out or not ent.root or (ent.root.Position - use.from).Magnitude > 2.2 or now < ent.downUntil then
				Objective.stopUse(ent)
			elseif now - use.at >= use.len then
				finish(ent)
			end
		end
	end
	for owner, c in table.clone(charges) do
		if c.ring and now >= c.ring then
			boom(owner)
		end
	end
	if now < nextAt or not Damage.Active then
		return
	end
	nextAt = now + 0.08
	for i = #wires, 1, -1 do
		local w = wires[i]
		if w.trip then
			if now >= w.trip then
				table.remove(wires, i)
				w.model:Destroy()
				Damage.blast(w.boom, D.WireRadius, D.WireDamage, w.ent, nil, "Shell")
			end
			continue
		end
		local ab = w.b - w.a
		local flat = Vector3.new(ab.X, 0, ab.Z)
		for _, foe in Entities.living() do
			if foe.team ~= w.team and foe.root and not (foe.use and foe.use.wire == w) then
				local at = foe.root.Position
				local to = Vector3.new(at.X - w.a.X, 0, at.Z - w.a.Z)
				local k = to:Dot(flat) / math.max(flat:Dot(flat), 0.01)
				if k > -0.05 and k < 1.05 and (to - flat * k).Magnitude < 1.15 and math.abs(at.Y - 2.2 - w.a.Y) < 2.6 then
					w.trip = now + D.Click
					Room.all("Mines", "Click", w.boom, D.Click)
					break
				end
			end
		end
	end
end

return Mines
