--[[
	Вода. Настоящую жидкость считать дорого, поэтому поверхность — это плитки рядом с камерой:
	каждая качается на сумме трёх волн и на кругах от того, что в воду попало. Плитки двигаются
	одним вызовом BulkMoveTo тридцать раз в секунду, дальше сорока шагов воды-плиток нет вовсе.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Sounds = require(Shared.Sounds)
local FX = require(script.Parent.FX)
local Audio = require(script.Parent.Audio)
local Quality = require(script.Parent.Quality)

local Water = {}
local REACH = 46
local AWAY = CFrame.new(0, -5000, 0)
local basins: { any } = {}
local tiles: { Part } = {}
local rings: { any } = {}
local source: Instance? = nil
local again, at, used = 0, 0, 0
local moved, places = {}, {}

local function collect(map: Instance?)
	table.clear(basins)
	source = map
	if not map then
		return
	end
	for _, d in map:GetDescendants() do
		if d:IsA("BasePart") and d:GetAttribute("Liquid") == "Water" and d.Size.X * d.Size.Z > 20 and not d.CanCollide then
			local small = math.min(d.Size.X, d.Size.Z)
			local step = if small < 10 then small / 4 else 4
			local thick = d.Size.Y < 0.2 -- тонкая плёнка ручья: волна не должна уходить под землю
			table.insert(basins, {
				part = d, top = d.Position.Y + d.Size.Y / 2, x = d.Position.X - d.Size.X / 2, z = d.Position.Z - d.Size.Z / 2,
				nx = math.max(1, math.floor(d.Size.X / step + 0.5)), nz = math.max(1, math.floor(d.Size.Z / step + 0.5)),
				-- волна живёт НИЖЕ края чаши: в фонтане вода не переливается через бортик,
				-- как происходит, если качать её вокруг верхней отметки
				high = if thick then 0.035 elseif small > 15 then 0.12 else 0.05,
				-- отдельного бортика нет ни на одной чаше: край — верх самого
				-- объёма, его держит high выше. Отсекать волну по атрибуту,
				-- который никто не заводит, — проверять пустоту
			})
		end
	end
end

-- Что-то упало в воду: круги, брызги, всплеск
function Water.splash(pos: Vector3, power: number)
	if #rings >= 10 then
		table.remove(rings, 1)
	end
	table.insert(rings, { x = pos.X, z = pos.Z, at = os.clock(), k = math.clamp(power, 0.1, 6) })
	local camera = workspace.CurrentCamera
	if camera and (camera.CFrame.Position - pos).Magnitude < 90 then
		for _ = 1, math.floor(3 + power * 6) do
			local s = 0.05 + math.random() * 0.1
			FX.chip(pos + Vector3.new(0, 0.1, 0), Vector3.new((math.random() - 0.5) * 7, 6 + math.random() * 9 * math.min(2, 0.6 + power), (math.random() - 0.5) * 7), Vector3.new(s, s * 1.6, s), Color3.fromRGB(186, 206, 214), Enum.Material.Glass, { life = 0.5 + math.random() * 0.5, bounce = 0 })
		end
		Audio.at(Sounds.Splash, pos, { max = 40 + power * 40, min = 5, volume = 0.35 + math.min(1.4, power * 0.4), pitch = 1.9 - math.min(1, power * 0.3) })
	end
end

function Water.at(part: Instance?): boolean
	return part ~= nil and part:GetAttribute("Liquid") == "Water" and part:IsA("BasePart") and not part.CanCollide
end

-- Взрыв у воды поднимает столб
function Water.blast(pos: Vector3, radius: number)
	for _, b in basins do
		local x = math.clamp(pos.X, b.x, b.x + b.part.Size.X)
		local z = math.clamp(pos.Z, b.z, b.z + b.part.Size.Z)
		local spot = Vector3.new(x, b.top, z)
		if (spot - pos).Magnitude < radius * 0.6 then
			Water.splash(spot, 5)
			FX.puff(spot, Vector3.yAxis, Color3.fromRGB(206, 218, 224), 7, 12, 1.4, 26)
		end
	end
end

function Water.step(map: Instance?)
	local now = os.clock()
	if now < at then
		return
	end
	at = now + 1 / 31
	if map ~= source or now > again then
		again = now + 15
		collect(map)
	end
	local camera = workspace.CurrentCamera
	if not camera or #basins == 0 and used == 0 then
		return
	end
	for i = #rings, 1, -1 do
		if now - rings[i].at > 3.5 then
			table.remove(rings, i)
		end
	end
	table.clear(moved)
	table.clear(places)
	local eye = camera.CFrame.Position
	local most, n = Quality.get("water"), 0
	for _, b in basins do
		if not b.part.Parent or math.abs(b.top - eye.Y) > REACH then
			continue
		end
		local sx, sz = b.part.Size.X / b.nx, b.part.Size.Z / b.nz
		local x1, x2 = math.max(0, math.floor((eye.X - REACH - b.x) / sx)), math.min(b.nx - 1, math.floor((eye.X + REACH - b.x) / sx))
		local z1, z2 = math.max(0, math.floor((eye.Z - REACH - b.z) / sz)), math.min(b.nz - 1, math.floor((eye.Z + REACH - b.z) / sz))
		for i = x1, x2 do
			for j = z1, z2 do
				if n >= most then
					break
				end
				local x, z = b.x + (i + 0.5) * sx, b.z + (j + 0.5) * sz
				local h = math.sin(x * 0.42 + now * 1.3) * 0.5 + math.sin(z * 0.55 - now * 1.7) * 0.35 + math.sin((x + z) * 0.9 + now * 2.6) * 0.15
				local dx = math.cos(x * 0.42 + now * 1.3) * 0.21 + math.cos((x + z) * 0.9 + now * 2.6) * 0.135
				local dz = math.cos(z * 0.55 - now * 1.7) * 0.19 + math.cos((x + z) * 0.9 + now * 2.6) * 0.135
				h, dx, dz = h * b.high, dx * b.high, dz * b.high
				for _, r in rings do
					local age = now - r.at
					local rx, rz = x - r.x, z - r.z
					local gap = math.sqrt(rx * rx + rz * rz)
					local front = gap - age * 9
					if math.abs(front) < 5 then
						local k = r.k * 0.12 * math.exp(-age * 1.1 - gap * 0.05) * (1 - math.abs(front) / 5)
						h += math.cos(front * 1.3) * k
						local slope = -math.sin(front * 1.3) * 1.3 * k / math.max(0.5, gap)
						dx += slope * rx
						dz += slope * rz
					end
				end
				n += 1
				local p = tiles[n]
				if not p then
					p = FX.part("Water")
					tiles[n] = p
				end
				if p.Color ~= b.part.Color or p.Size.X ~= sx then
					-- вода: синевато-зелёная, с зеркалом неба; на гребне светлеет, впадина темнее
					p.Color = b.part.Color:Lerp(Color3.fromRGB(38, 96, 112), 0.35)
					p.Material = Enum.Material.Water
					p.Transparency = math.max(0.16, b.part.Transparency - 0.06)
					p.Reflectance = 0.34
					b.clear = p.Transparency
					p.Size = Vector3.new(sx, 0.07, sz)
				end
				-- бортик — верх объёма минус амплитуда: выше края вода не поднимается
				local top = math.min(b.top - b.high - 0.035 + h, b.top - 0.035)
				if b.clear then
					p.Transparency = math.clamp(b.clear - (h / math.max(0.01, b.high)) * 0.05, 0.1, 0.6)
				end
				table.insert(moved, p)
				table.insert(places, CFrame.new(x, top, z) * CFrame.Angles(math.clamp(dz, -0.3, 0.3), 0, -math.clamp(dx, -0.3, 0.3)))
			end
		end
	end
	for i = n + 1, used do
		table.insert(moved, tiles[i])
		table.insert(places, AWAY)
	end
	used = n
	if #moved > 0 then
		workspace:BulkMoveTo(moved, places, Enum.BulkMoveMode.FireCFrameChanged)
	end
end

return Water
