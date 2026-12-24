--[[
	Где пятну можно лежать. Кровь не должна торчать за край детали: Stain считает, сколько места на грани
	вокруг точки попадания, и продолжает пятно на соседнюю деталь, только если та лежит с ней вровень.
	Что не поместилось, рисует FX уже на другой стороне — если туда действительно попало.
]]
local Stain = {}
local params: RaycastParams

function Stain.setup(rays: RaycastParams)
	params = rays
end

-- Оси грани и расстояния от точки до четырёх её краёв. nil — край не известен (рельеф)
local function face(part: BasePart, pos: Vector3, normal: Vector3): (Vector3, Vector3, { number }?)
	local cf, half = part.CFrame, part.Size / 2
	local n, at = cf:VectorToObjectSpace(normal), cf:PointToObjectSpace(pos)
	local ax, ay, az = math.abs(n.X), math.abs(n.Y), math.abs(n.Z)
	local shape = if part:IsA("Part") then (part :: Part).Shape elseif part:IsA("WedgePart") then Enum.PartType.Wedge else nil
	if shape == Enum.PartType.Cylinder then
		if ax > 0.99 then -- торец: круг
			local left = math.max(0, math.min(half.Y, half.Z) - Vector2.new(at.Y, at.Z).Magnitude) * 0.8
			return cf.UpVector, cf.LookVector, { left, left, left, left }
		end
		local around = normal:Cross(cf.RightVector).Unit
		local wide = math.min(half.Y, half.Z) * 0.3 -- бок круглый: широкое плоское пятно отошло бы от него
		return cf.RightVector, around, { half.X + at.X, half.X - at.X, wide, wide }
	elseif shape == Enum.PartType.Ball then
		local r = half.X * 0.3
		local u = normal:Cross(if math.abs(normal.Y) > 0.9 then Vector3.xAxis else Vector3.yAxis).Unit
		return u, normal:Cross(u), { r, r, r, r }
	end
	if part:IsA("Terrain") then
		local u = normal:Cross(if math.abs(normal.Y) > 0.9 then Vector3.xAxis else Vector3.yAxis).Unit
		return u, normal:Cross(u), nil
	end
	if math.max(ax, ay, az) > 0.995 then
		if ay > 0.995 then
			return cf.RightVector, cf.LookVector, { half.X + at.X, half.X - at.X, half.Z - at.Z, half.Z + at.Z }
		elseif ax > 0.995 then
			if shape == Enum.PartType.Wedge then -- боковой треугольник
				local r = math.max(0, math.min(half.Y + at.Y, half.Z - at.Z, (at.Z / half.Z - at.Y / half.Y) * math.min(half.Y, half.Z) * 0.6))
				return cf.UpVector, cf.LookVector, { r, r, r, r }
			end
			return cf.UpVector, cf.LookVector, { half.Y + at.Y, half.Y - at.Y, half.Z - at.Z, half.Z + at.Z }
		end
		return cf.RightVector, cf.UpVector, { half.X + at.X, half.X - at.X, half.Y + at.Y, half.Y - at.Y }
	elseif shape == Enum.PartType.Wedge and ax < 0.05 then -- скат
		local down = cf.RightVector:Cross(normal).Unit
		local long = math.sqrt(half.Y * half.Y + half.Z * half.Z)
		local s = (pos - cf.Position):Dot(down)
		return cf.RightVector, down, { half.X + at.X, half.X - at.X, long + s, long - s }
	end
	local u = normal:Cross(if math.abs(normal.Y) > 0.9 then Vector3.xAxis else Vector3.yAxis).Unit
	return u, normal:Cross(u), { 0.12, 0.12, 0.12, 0.12 }
end

-- Есть ли в этой точке поверхность в той же плоскости
local function flush(at: Vector3, normal: Vector3): boolean
	local hit = workspace:Raycast(at + normal * 0.25, normal * -0.32, params)
	return hit ~= nil and hit.Normal:Dot(normal) > 0.99 and math.abs((hit.Position - at):Dot(normal)) < 0.05 and hit.Instance.Transparency < 0.9
end

--[[
	Сколько места вокруг точки, не дальше want: оси грани u и v и отступы { -u, +u, -v, +v }.
	cut — на какие стороны пятно не поместилось и сколько там не хватило.
]]
function Stain.room(part: BasePart, pos: Vector3, normal: Vector3, want: number): (Vector3, Vector3, { number }, { number }?)
	local u, v, edge = face(part, pos, normal)
	if not edge or math.min(edge[1], edge[2], edge[3], edge[4]) >= want then
		return u, v, { want, want, want, want }, nil
	end
	local dirs = { -u, u, -v, v }
	local room, open = {}, false
	for i = 1, 4 do
		local e = math.clamp(edge[i], 0, want)
		if e < want and flush(pos + dirs[i] * (e + (want - e) * 0.5), normal) and flush(pos + dirs[i] * want, normal) then
			e, open = want, true
		end
		room[i] = e
	end
	if open then -- стороны свободны, а угол может висеть
		for i = 1, 2 do
			for j = 3, 4 do
				if (room[i] > edge[i] or room[j] > edge[j]) and not flush(pos + dirs[i] * room[i] + dirs[j] * room[j], normal) then
					room[i], room[j] = math.clamp(edge[i], 0, room[i]), math.clamp(edge[j], 0, room[j])
				end
			end
		end
	end
	local cut = { 0, 0, 0, 0 }
	local any = false
	for i = 1, 4 do
		cut[i] = want - room[i]
		any = any or cut[i] > 0.005
	end
	return u, v, room, if any then cut else nil
end

-- Круг поперечником size около точки, целиком на грани: середина и поперечник
function Stain.fit(part: BasePart, pos: Vector3, normal: Vector3, size: number): (Vector3, number, { number }?, Vector3, Vector3)
	local u, v, room, cut = Stain.room(part, pos, normal, size / 2)
	if not cut then
		return pos, size, nil, u, v
	end
	local d = math.min(size, room[1] + room[2], room[3] + room[4])
	local x, y = 0, 0
	if d / 2 > room[1] then
		x = d / 2 - room[1]
	elseif d / 2 > room[2] then
		x = room[2] - d / 2
	end
	if d / 2 > room[3] then
		y = d / 2 - room[3]
	elseif d / 2 > room[4] then
		y = room[4] - d / 2
	end
	return pos + u * x + v * y, d, cut, u, v
end

return Stain
