--[[
	«Война» не чистит карту: ни крови, ни воронок, ни павших. С каждым подкреплением и новым раундом
	тела свозят в ров за окраиной. Над ним кружат мухи, рядом доска, и надпись на ней меняется.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Net = require(Shared.Net)
local Lang = require(Shared.Lang)
local Phrases = require(Shared.Phrases)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local FX = require(script.Parent.FX)
local Quality = require(script.Parent.Quality)
local Ragdoll = require(script.Parent.Ragdoll)

local Heap = {}
local rng = Random.new()
local MOST = 34 -- больше не нужно: снизу кучи всё равно никого не видно
local heap: { Model } = {}
local flies: { any } = {}
local moved, places = {}, {}
local total, page = 0, 0
local buzz: Sound? = nil
local shown = false

-- Доска у рва: сколько здесь лежит и строка о войне
local function write()
	local map = State.map()
	local board = map and map:FindFirstChild("Epitaph", true)
	if not board then
		return
	end
	page += 1
	local line = Phrases.Epitaph[(page - 1) % #Phrases.Epitaph + 1]
	for _, d in board:GetDescendants() do
		if d:IsA("TextLabel") then
			d.TextScaled, d.TextWrapped = true, true
			d.Text = if total > 0 then Lang.t(line) .. "\n" .. Lang.f("Здесь лежат: %d", total) else Lang.t(line)
		end
	end
end

local function lay(body: Model, spot: Vector3, index: number)
	local torso = body:FindFirstChild("UpperTorso") :: BasePart?
	if not torso then
		body:Destroy()
		return false
	end
	Ragdoll.pin(body)
	body:SetAttribute("Graved", true) -- в ров складываем один раз за раунд
	-- снизу широко, кверху горкой
	local k = math.min(1, index / MOST)
	local wide = 1 - k * 0.72
	local a, r = rng:NextNumber(0, 6.28), math.sqrt(rng:NextNumber()) * wide
	local at = spot + Vector3.new(math.cos(a) * r * 9.5, 0.55 + k * 4.6 * (1 - r * 0.5), math.sin(a) * r * 6)
	local flat = if torso.CFrame.UpVector.Y > 0.6 then CFrame.Angles(math.pi / 2, 0, 0) else torso.CFrame.Rotation
	local to = CFrame.new(at) * CFrame.Angles(rng:NextNumber(-0.25, 0.25), rng:NextNumber(0, 6.28), rng:NextNumber(-0.25, 0.25)) * flat
	local from = torso.CFrame
	for _, d in body:GetDescendants() do
		if d:IsA("BasePart") then
			local near = from:ToObjectSpace(d.CFrame)
			if near.Position.Magnitude > 6 then -- оторванное лежало далеко: его тоже принесли
				near = CFrame.new(rng:NextUnitVector() * 1.4) * near.Rotation
			end
			d.CFrame = to * near
			d.CastShadow = false
		end
	end
	return true
end

function Heap.gather()
	local grave = State.match:GetAttribute("Grave")
	if not grave then
		return
	end
	local spot = grave - Vector3.new(0, 4, 0)
	-- Гору складывают от пола, а не от отметки рва: ниже первого ряда тела
	-- ложились в грунт, и первый же выстрел по такому телу выталкивал его
	-- из-под земли на пару десятков studs/с.
	local probe = RaycastParams.new()
	probe.FilterType = Enum.RaycastFilterType.Exclude
	probe.FilterDescendantsInstances = { FX.Folder }
	probe.CollisionGroup = "Debris"
	local hit = workspace:Raycast(grave + Vector3.yAxis * 6, Vector3.yAxis * -60, probe)
	if hit then
		spot = Vector3.new(grave.X, hit.Position.Y + 0.2, grave.Z)
	end
	local eye = workspace.CurrentCamera.CFrame.Position
	local keep = {}
	for _, body in table.clone(Ragdoll.bodies) do
		local torso = body:FindFirstChild("UpperTorso") :: BasePart?
		keep[body] = body
		if body.Parent and torso and not body:GetAttribute("Graved") then
			-- тело в руках, только что выпущенное из рук и лежащее рядом с
			-- глазами игрока в ров не свозят: иначе товарищ «пропадает»
			if Ragdoll.busy(body) or (torso.Position - eye).Magnitude < 30 then
				continue
			end
			total += 1
			if #heap >= MOST then -- новые ложатся поверх, нижние уходят под землю
				local gone = 1
				for n, old in ipairs(heap) do
					local t = old:FindFirstChild("UpperTorso") :: BasePart?
					if t and not Ragdoll.busy(old) and (t.Position - eye).Magnitude > 30 then
						gone = n
						break
					end
				end
				local old = table.remove(heap, gone) :: Model
				keep[old] = nil
				old:Destroy()
			end
			if lay(body, spot, #heap + 1) then
				table.insert(heap, body)
			end
		end
	end
	-- тела остаются в списке: на них должен находиться и «X» взятия, и
	-- Ragdoll.find, и очистка в конце раунда. table.clear ломал подсказку.
	for i = #Ragdoll.bodies, 1, -1 do
		local body = Ragdoll.bodies[i]
		if not body.Parent or keep[body] == nil then
			table.remove(Ragdoll.bodies, i)
		end
	end
	write()
end

function Heap.clear()
	for _, body in heap do
		body:Destroy()
	end
	table.clear(heap)
	total, page = 0, 0
end

local function swarm(on: boolean, spot: Vector3)
	if on == shown then
		return
	end
	shown = on
	for _, f in flies do
		f.part:Destroy()
	end
	table.clear(flies)
	if buzz then
		buzz:Destroy()
		buzz = nil
	end
	if not on then
		return
	end
	for i = 1, math.floor(46 * Quality.get("weather")) do
		local p = FX.part("Fly")
		p.Size = Vector3.new(0.07, 0.05, 0.1)
		p.Color, p.Material = Color3.fromRGB(16, 18, 16), Enum.Material.SmoothPlastic
		p.CastShadow = false
		flies[i] = { part = p, r = rng:NextNumber(1.5, 9), y = rng:NextNumber(0.6, 6), w = rng:NextNumber(0.9, 2.6) * (if i % 2 == 0 then 1 else -1), a = rng:NextNumber(0, 6.28), s = rng:NextNumber(0, 99) }
	end
	if flies[1] then
		flies[1].part.CFrame = CFrame.new(spot)
		flies[1].still = true
		buzz = Audio.attach(flies[1].part, Sounds.Flies, 70, 7)
	end
end

function Heap.step(_dt: number)
	local grave = State.match:GetAttribute("Grave")
	local camera = workspace.CurrentCamera.CFrame.Position
	local near = grave ~= nil and #heap > 0 and not State.menu and (grave - camera).Magnitude < 130
	swarm(near, grave or Vector3.zero)
	if not near then
		return
	end
	table.clear(moved)
	table.clear(places)
	local t = os.clock()
	for _, f in flies do
		if not f.still then
			local a = f.a + t * f.w + math.noise(t * 1.7, f.s) * 2.4
			local pos = grave + Vector3.new(math.cos(a) * f.r, f.y - 3.4 + math.noise(t * 2.3, f.s, 5) * 2.2, math.sin(a) * f.r * 0.7)
			table.insert(moved, f.part)
			table.insert(places, CFrame.new(pos) * CFrame.Angles(0, -a, 0))
		end
	end
	workspace:BulkMoveTo(moved, places, Enum.BulkMoveMode.FireCFrameChanged)
end

function Heap.start()
	Net.on("Wave", function()
		-- те, кто погиб только что, ещё падают
		task.delay(1.2, Heap.gather)
	end)
end

return Heap
