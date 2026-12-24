--[[
	Тела убитых тоже принимают пули и взрывы. Пуля толкает ту часть, в которую попала, и рвёт её,
	а когда набралось достаточно — отрывает. Граната рядом разбрасывает тела, вплотную разносит.
	Всё это видно только на экране игрока и на бой не влияет, поэтому серверу ничего не стоит.
]]
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Rig = require(Shared.Rig)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local FX = require(script.Parent.FX)
local Wounds = require(script.Parent.Wounds)
local Ragdoll = require(script.Parent.Ragdoll)

local Remains = {}
local rng = Random.new()
local V3 = Vector3.new

-- Что отрывается целиком, если перебито у корня. Туловище не отрывается, а вскрывается
local TEAR = { LeftUpperArm = 95, RightUpperArm = 95, LeftLowerArm = 70, RightLowerArm = 70, LeftHand = 50, RightHand = 50, LeftUpperLeg = 125, RightUpperLeg = 125, LeftLowerLeg = 85, RightLowerLeg = 85, LeftFoot = 55, RightFoot = 55 }
local hurt: { [Model]: { [string]: number } } = setmetatable({}, { __mode = "k" }) :: any

-- Луч против повёрнутого ящика: где вошёл, от 0 до 1
local function slab(p: number, v: number, h: number, near: number, far: number): (number, number)
	if math.abs(v) < 1e-6 then
		if math.abs(p) > h then
			return 1, 0
		end
		return near, far
	end
	local a, b = (-h - p) / v, (h - p) / v
	if a > b then
		a, b = b, a
	end
	return math.max(near, a), math.min(far, b)
end
local function cross(cf: CFrame, half: Vector3, from: Vector3, seg: Vector3): number?
	local o, d = cf:PointToObjectSpace(from), cf:VectorToObjectSpace(seg)
	local near, far = slab(o.X, d.X, half.X, 0, 1)
	if near <= far then
		near, far = slab(o.Y, d.Y, half.Y, near, far)
	end
	if near <= far then
		near, far = slab(o.Z, d.Z, half.Z, near, far)
	end
	return if near <= far then near else nil
end

--[[
	Где лежат тела, спрашиваем раз за кадр, а не у каждой пули заново: в большом бою пуль летит до сотни, а тел
	лежит до сорока. Части тела ищем, только когда пуля прошла рядом с ним.
]]
local frame = 0
local known: { [Model]: { frame: number, pos: Vector3?, torso: BasePart? } } = setmetatable({}, { __mode = "k" }) :: any
function Remains.frame()
	frame += 1
end
local function lie(body: Model)
	local k = known[body]
	if not k then
		k = { frame = -1 }
		known[body] = k
	end
	if k.frame ~= frame then
		k.frame = frame
		local torso = k.torso
		if not torso or torso.Parent ~= body then
			torso = body:FindFirstChild("UpperTorso") :: BasePart?
			k.torso = torso
		end
		k.pos = if torso then torso.Position else nil
	end
	return k
end

local function limbOff(body: Model, name: string, push: Vector3)
	local part = body:FindFirstChild(name) :: BasePart?
	local joint = part and part:FindFirstChildOfClass("BallSocketConstraint")
	if part and joint and joint.Attachment0 and joint.Attachment1 then
		Ragdoll.sever(joint, push)
		return true
	end
	return false
end

local function wreck(body: Model, name: string, dir: Vector3)
	local done = body:GetAttribute("Gone_" .. name)
	if not done then
		body:SetAttribute("Gone_" .. name, true)
		Wounds.pulp(body, name, dir)
		if name == "LowerTorso" then
			Wounds.guts(body, dir)
		end
	end
end

local function hit(body: Model, part: BasePart, pos: Vector3, dir: Vector3, damage: number, tear: number)
	local name = part.Name
	Audio.at(Sounds.Impact.flesh, pos, { max = 80, min = 6 })
	if not State.settings.fluids then
		FX.puff(pos, -dir, Color3.fromRGB(190, 180, 168), 0.9, 4, 0.5, 5)
		Ragdoll.wake(body)
		part:ApplyImpulseAtPosition(dir * part.AssemblyMass * math.clamp(damage / 9, 2, 16), pos)
		return
	end
	FX.drops(pos, -dir * 0.6 + V3(0, 0.4, 0), 3, 8)
	FX.spray(pos + dir * 0.6, dir, damage / 40)
	Wounds.crater(body, name, pos, dir, damage, false)
	Ragdoll.wake(body)
	part:ApplyImpulseAtPosition(dir * part.AssemblyMass * math.clamp(damage / 9, 2, 16), pos)
	local sum = hurt[body] or {}
	hurt[body] = sum
	sum[name] = (sum[name] or 0) + damage * (if name == "UpperTorso" or name == "LowerTorso" then tear else math.min(1, tear * 2.4))
	local need = TEAR[name]
	if need and sum[name] >= need and Config.Gore.Detach then
		sum[name] = -400 -- второй раз на куски не рвётся
		if damage > 60 and tear > 0.4 and not name:find("Hand") and not name:find("Foot") then
			wreck(body, name, dir)
		end
		limbOff(body, name, dir * 16)
	elseif (name == "UpperTorso" or name == "LowerTorso") and sum[name] >= Config.Gore.Pulp * 1.4 then
		sum[name] = -900
		wreck(body, name, dir)
	elseif name == "Head" and sum[name] >= Config.Gore.Pulp then
		sum[name] = -900
		FX.drops(pos, dir, 14, 16, 1.2)
	end
end

-- Отрезок полёта пули. Возвращает точку, если она застряла в теле
function Remains.shot(from: Vector3, to: Vector3, damage: number, tear: number?): Vector3?
	local seg = to - from
	local len = seg.Magnitude
	if len < 0.01 then
		return nil
	end
	local dir = seg / len
	local best, bestPart, bestBody = 1.01, nil, nil
	for _, body in Ragdoll.bodies do
		local lying = lie(body)
		local pos = lying.pos
		if pos then
			local along = math.clamp((pos - from):Dot(dir), 0, len)
			if (from + dir * along - pos).Magnitude < 5.5 then
				for name in Rig.Sizes do
					local part = body:FindFirstChild(name) :: BasePart?
					local t = part and cross(part.CFrame, part.Size / 2 + V3(0.06, 0.06, 0.06), from, seg)
					if t and t < best then
						best, bestPart, bestBody = t, part, body
					end
				end
			end
		end
	end
	if bestPart and bestBody then
		local pos = from + seg * best
		hit(bestBody, bestPart, pos, dir, damage, tear or 1)
		return pos
	end
	return nil
end

function Remains.blast(pos: Vector3, radius: number)
	for _, body in table.clone(Ragdoll.bodies) do
		local torso = body:FindFirstChild("LowerTorso") :: BasePart?
		local gap = torso and torso.Position - pos
		if torso and gap and gap.Magnitude < radius * 0.75 then
			local k = 1 - gap.Magnitude / (radius * 0.75)
			-- за стеной тело не тронет
			if gap.Magnitude > 4 and FX.blocked(pos + V3(0, 1, 0), torso.Position) then
				continue
			end
			local dir = (gap + V3(0, 2, 0)).Unit
			Ragdoll.wake(body)
			if State.settings.fluids and Config.Gore.Detach then
				if gap.Magnitude < math.max(6, radius * 0.22) then
					Wounds.scatter(torso.Position, dir, 1.2)
					if gap.Magnitude < 4 and rng:NextNumber() < 0.6 then
						limbOff(body, "UpperTorso", dir * 14) -- вплотную разрывает пополам
					end
					wreck(body, "LowerTorso", dir)
					FX.spray(torso.Position, dir, 3)
				end
				for name in TEAR do
					local part = body:FindFirstChild(name) :: BasePart?
					local d = part and (part.Position - pos).Magnitude or 99
					if d < radius * 0.34 and rng:NextNumber() < 0.75 - d / radius then
						limbOff(body, name, ((part :: BasePart).Position - pos).Unit * math.clamp(150 / (d + 1.6), 16, 58) * rng:NextNumber(0.7, 1.15))
					end
				end
			end
			for _, d in body:GetChildren() do
				if d:IsA("BasePart") and Rig.Sizes[d.Name] then
					d:ApplyImpulse(((d.Position - pos).Unit + V3(0, 0.6, 0)) * d.AssemblyMass * (14 + 48 * k))
				end
			end
		end
	end
end

return Remains
