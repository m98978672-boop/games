--[[
	Хрупкое: стекло, тонкие доски, плитка, лампы. Решает сервер, поэтому дыра в окне одна для всех.

	Стекло. Первое попадание раскалывает лист на клинья, вылетают те, что рядом с пулей,
	соседние держатся ещё немного и осыпаются по одному. Следующие пули выбивают остальное.
	Взрыв выносит стекло целиком. Разбитое остаётся разбитым до конца матча.
	Лампа гаснет от одной пули — так можно самому сделать темноту.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Net = require(Shared.Net)

local Smash = {}

local M = Enum.Material
local WOOD = { [M.Wood] = "wood", [M.WoodPlanks] = "wood", [M.CeramicTiles] = "tile", [M.Marble] = "tile", [M.Plaster] = "tile" }
local MAX_SHARDS = 900 -- больше осколков в рамах сервер не держит: дальше листы бьются сразу целиком

local rng = Random.new()
local fragile: { [BasePart]: string } = {}
local worn: { [BasePart]: number } = {} -- сколько урона приняла доска
local groups: { [BasePart]: any } = {} -- осколок → лист, из которого он
local shards = 0

local function lampOf(part: BasePart): Light?
	return part:FindFirstChildOfClass("PointLight") or part:FindFirstChildOfClass("SpotLight") or part:FindFirstChildOfClass("SurfaceLight")
end
Smash.lampOf = lampOf

local function classify(part: BasePart): string?
	local s = part.Size
	local thin, long = math.min(s.X, s.Y, s.Z), math.max(s.X, s.Y, s.Z)
	if part.Material == M.Glass then
		return if thin <= 0.8 and long <= 30 and not part:GetAttribute("Liquid") then "glass" else nil
	elseif part.Material == M.Neon then
		return if long <= 9 and lampOf(part) then "lamp" else nil
	end
	return if thin <= 0.3 and long <= 8 then WOOD[part.Material] else nil
end

--[[
	Салон машины на карте — один толстый стеклянный блок, такой не разобьёшь. Меняем его на четыре
	тонких стекла и сиденья внутри: каждое окно бьётся отдельно, пуля проходит салон насквозь.
]]
local function openCabin(block: BasePart)
	local s, cf = block.Size, block.CFrame
	local function put(name: string, size: Vector3, at: Vector3, tilt: number?): Part
		local p = Instance.new("Part")
		p.Name = name
		p.Anchored = true
		p.CanTouch = false
		p.Size = size
		p.CFrame = cf * CFrame.new(at) * CFrame.Angles(tilt or 0, 0, 0)
		p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
		p.Parent = block.Parent
		return p
	end
	local T = 0.12
	for _, side in { -1, 1 } do
		for _, w in {
			{ Vector3.new(T, s.Y, s.Z), Vector3.new(side * (s.X - T) / 2, 0, 0) },
			{ Vector3.new(s.X - T * 2, s.Y, T), Vector3.new(0, 0, side * (s.Z - T) / 2) },
		} do
			local pane = put("Pane", w[1], w[2])
			pane.Material, pane.Color, pane.Transparency, pane.Reflectance = M.Glass, block.Color, 0.45, 0.08
			pane.CastShadow = false
		end
	end
	for _, x in { -0.24, 0.24 } do
		for _, z in { -0.12, 0.28 } do
			local back = put("Seat", Vector3.new(s.X * 0.32, s.Y * 0.72, 0.35), Vector3.new(x * s.X, -s.Y * 0.12, z * s.Z), math.rad(9))
			back.Material, back.Color, back.CanCollide = M.Fabric, Color3.fromRGB(46, 44, 42), false
		end
	end
	local dash = put("Dash", Vector3.new(s.X * 0.9, s.Y * 0.3, 0.7), Vector3.new(0, -s.Y * 0.34, -s.Z * 0.42))
	dash.Material, dash.Color, dash.CanCollide = M.SmoothPlastic, Color3.fromRGB(32, 32, 34), false
	block:Destroy()
end

-- Карта загружена: запоминаем всё, что на ней бьётся
function Smash.scan(model: Instance)
	table.clear(fragile)
	table.clear(worn)
	table.clear(groups)
	shards = 0
	for _, d in model:GetDescendants() do
		if d:IsA("BasePart") and d.Material == M.Glass and not d:GetAttribute("Liquid") then
			local s = d.Size
			if math.min(s.X, s.Y, s.Z) > 0.8 and math.max(s.X, s.Y, s.Z) < 10 then
				openCabin(d)
			end
		end
	end
	for _, d in model:GetDescendants() do
		if d:IsA("BasePart") then
			fragile[d] = classify(d)
		end
	end
end

-- Лист в осях, где X — толщина
local function plane(part: BasePart): (CFrame, number, number, number)
	local s = part.Size
	if s.X <= s.Y and s.X <= s.Z then
		return part.CFrame, s.X, s.Y, s.Z
	elseif s.Z <= s.Y then
		return part.CFrame * CFrame.Angles(0, math.pi / 2, 0), s.Z, s.Y, s.X
	end
	return part.CFrame * CFrame.Angles(0, 0, math.pi / 2), s.Y, s.X, s.Z
end

Smash.plane = plane

function Smash.isFragile(part: BasePart): boolean
	return fragile[part] ~= nil
end

local function cuts(len: number): { number }
	local n = math.clamp(math.round(len / 1.25), 1, 6)
	local out = { -len / 2 }
	for i = 1, n - 1 do
		table.insert(out, -len / 2 + len * (i + rng:NextNumber(-0.28, 0.28)) / n)
	end
	table.insert(out, len / 2)
	return out
end

local function crack(part: BasePart)
	local frame, thick, h, w = plane(part)
	local group = { list = {}, total = 0 }
	local ys, zs = cuts(h), cuts(w)
	for i = 1, #ys - 1 do
		for j = 1, #zs - 1 do
			local a, b = ys[i + 1] - ys[i], zs[j + 1] - zs[j]
			local mid = frame * CFrame.new(0, (ys[i] + ys[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)
			if rng:NextNumber() < 0.5 then
				mid *= CFrame.Angles(0, math.pi, 0)
			end
			for _, turn in { 0, math.pi } do -- два клина складываются в прямоугольник
				local p = Instance.new("WedgePart")
				p.Name = "Shard"
				p.Anchored = true
				p.CanCollide = part.CanCollide
				p.CanTouch = false
				p.CastShadow = false
				p.Material = part.Material
				p.Color = part.Color
				p.Transparency = math.clamp(part.Transparency + rng:NextNumber(-0.12, 0.1), 0.05, 0.9)
				p.Reflectance = part.Reflectance
				p.Size = Vector3.new(thick, a, b)
				p.CFrame = mid * CFrame.Angles(turn, 0, 0) * CFrame.Angles(0, rng:NextNumber(-0.012, 0.012), 0)
				p.Parent = part.Parent
				groups[p] = group
				table.insert(group.list, p)
			end
		end
	end
	group.total = #group.list
	shards += group.total
	fragile[part] = nil
	part:Destroy()
	return group
end

local function send(kind: string, list: { any }, dir: Vector3)
	if #list > 0 then
		Room.all("Smash", kind, list, dir)
	end
end

-- Осколки, которые выпали: деталь убираем, падение рисует клиент
local function fall(group, chosen: { BasePart }, dir: Vector3)
	local out = {}
	for _, p in chosen do
		local i = table.find(group.list, p)
		if i then
			table.remove(group.list, i)
			table.insert(out, { p.CFrame, p.Size, p.Color })
			groups[p] = nil
			shards -= 1
			p:Destroy()
		end
	end
	send("glass", out, dir)
end

local function knock(group, pos: Vector3, reach: number, dir: Vector3)
	local now, later = {}, {}
	for _, p in group.list do
		local dist = (p.Position - pos).Magnitude - p.Size.Magnitude * 0.25
		if dist < reach then
			table.insert(now, p)
		elseif dist < reach * 2.4 and rng:NextNumber() < 0.45 then
			table.insert(later, p)
		end
	end
	if #now == 0 and #group.list > 0 then
		table.insert(now, group.list[1])
	end
	fall(group, now, dir)
	if #group.list < group.total * 0.4 then -- держаться уже не за что
		later = table.clone(group.list)
	end
	for _, p in later do
		task.delay(rng:NextNumber(0.12, 1.6), fall, group, { p }, Vector3.new(0, -0.2, 0))
	end
end

local function whole(part: BasePart, kind: string, dir: Vector3): any
	local look = { part.CFrame, part.Size, part.Color }
	fragile[part] = nil
	if kind == "lamp" then
		local light = lampOf(part)
		if light then
			light.Enabled = false
		end
		part.Material = M.SmoothPlastic
		part.Color = Color3.fromRGB(44, 44, 46)
	else
		part:Destroy()
	end
	return look
end

-- Пуля попала в деталь карты
function Smash.hit(part: Instance, pos: Vector3, dir: Vector3, power: number): boolean
	local p = part :: BasePart
	if not p.Parent then
		return false
	end
	local reach = 0.35 + math.clamp(power, 10, 130) / 110
	local group = groups[p]
	if group then
		knock(group, pos, reach, dir)
		return true
	end
	local kind = fragile[p]
	if not kind then
		return false
	elseif kind == "glass" then
		local s = p.Size
		local area = s.X * s.Y * s.Z / math.min(s.X, s.Y, s.Z)
		if area < 2 or shards > MAX_SHARDS then
			send("glass", { whole(p, kind, dir) }, dir)
		else
			knock(crack(p), pos, reach, dir)
		end
	elseif kind == "lamp" then
		send(kind, { whole(p, kind, dir) }, dir)
	else
		worn[p] = (worn[p] or 0) + power
		if worn[p] > (if kind == "tile" then 45 else 110) then
			worn[p] = nil
			send(kind, { whole(p, kind, dir) }, dir)
		else
			return false
		end
	end
	return true
end

-- Взрыв: в радиусе не остаётся ни стёкол, ни тонких досок
function Smash.blast(pos: Vector3, radius: number)
	local out = { glass = {}, wood = {}, tile = {}, lamp = {} }
	for part, kind in table.clone(fragile) do
		local gap = (part.Position - pos).Magnitude - part.Size.Magnitude * 0.4
		if part.Parent and gap < radius * (if kind == "glass" then 1 elseif kind == "lamp" then 0.55 else 0.4) then
			table.insert(out[kind], whole(part, kind, Vector3.zero))
		end
	end
	for part, group in table.clone(groups) do
		if part.Parent and (part.Position - pos).Magnitude < radius then
			fall(group, { part }, (part.Position - pos).Unit)
		end
	end
	for kind, list in out do
		-- клиенту хватит ближайших: тысяча летящих осколков всё равно сольётся
		table.sort(list, function(a, b)
			return (a[1].Position - pos).Magnitude < (b[1].Position - pos).Magnitude
		end)
		send(kind, table.move(list, 1, math.min(#list, 40), 1, {}), Vector3.zero)
	end
end

return Smash
