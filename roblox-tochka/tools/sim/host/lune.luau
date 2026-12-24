-- Подмена Lune для симулятора: @lune/* и типы Roblox поверх host.cpp. Аргументы: файл, его аргументы.
local host = host
local fields = setmetatable({}, { __mode = "k" }) :: any

local function kind(name, methods, ops)
	local mt = ops or {}
	mt.__type = name
	mt.__index = function(self, key)
		local v = fields[self][key]
		if v == nil then
			v = methods[key]
			if v == nil then
				error(`{key} is not a valid member of {name}`, 2)
			end
		end
		return v
	end
	mt.__newindex = function(_, key)
		error(`{name}.{key} нельзя менять`, 2)
	end
	return function(t)
		local u = host.box(mt)
		fields[u] = t
		return u
	end
end
local function num(v, or0)
	v = if v == nil then or0 or 0 else v
	if type(v) ~= "number" then
		error("ждали число, получили " .. typeof(v), 3)
	end
	return v
end

local R = {}
R.Vector3 = { new = host.vector, zero = host.vector(), one = host.vector(1, 1, 1), xAxis = host.vector(1, 0, 0), yAxis = host.vector(0, 1, 0), zAxis = host.vector(0, 0, 1) }
R.CFrame = { new = host.cfNew, identity = host.cfNew(), Angles = host.cfAngles, fromEulerAnglesXYZ = host.cfAngles, fromOrientation = host.cfOrient, fromEulerAnglesYXZ = host.cfOrient, lookAt = host.cfLook, fromAxisAngle = host.cfAxis, fromMatrix = host.cfMatrix }

local vec2
local V2 = {}
local function v2(x, y)
	return vec2({ X = x, Y = y, Magnitude = math.sqrt(x * x + y * y) })
end
function V2:Dot(b) return self.X * b.X + self.Y * b.Y end
function V2:Lerp(b, k) return v2(self.X + (b.X - self.X) * k, self.Y + (b.Y - self.Y) * k) end
local ops2 = {
	__add = function(a, b) return v2(a.X + b.X, a.Y + b.Y) end,
	__sub = function(a, b) return v2(a.X - b.X, a.Y - b.Y) end,
	__mul = function(a, b) if type(a) == "number" then a, b = b, a end return if type(b) == "number" then v2(a.X * b, a.Y * b) else v2(a.X * b.X, a.Y * b.Y) end,
	__div = function(a, b) return if type(b) == "number" then v2(a.X / b, a.Y / b) else v2(a.X / b.X, a.Y / b.Y) end,
	__unm = function(a) return v2(-a.X, -a.Y) end,
	__eq = function(a, b) return a.X == b.X and a.Y == b.Y end,
}
vec2 = kind("Vector2", V2, ops2)
do
	local old = getmetatable(v2(0, 0)).__index
	getmetatable(v2(0, 0)).__index = function(self, key)
		if key == "Unit" then
			return v2(self.X / self.Magnitude, self.Y / self.Magnitude)
		end
		return old(self, key)
	end
end
R.Vector2 = { new = function(x, y) return v2(num(x), num(y)) end, zero = v2(0, 0), one = v2(1, 1), xAxis = v2(1, 0), yAxis = v2(0, 1) }

local C3 = {}
local color = kind("Color3", C3, { __eq = function(a, b) return a.R == b.R and a.G == b.G and a.B == b.B end })
local function c3(r, g, b) return color({ R = num(r), G = num(g), B = num(b) }) end
function C3:Lerp(b, k) return c3(self.R + (b.R - self.R) * k, self.G + (b.G - self.G) * k, self.B + (b.B - self.B) * k) end
function C3:ToHex() return ("%02x%02x%02x"):format(math.round(self.R * 255), math.round(self.G * 255), math.round(self.B * 255)) end
function C3:ToHSV()
	local hi, lo = math.max(self.R, self.G, self.B), math.min(self.R, self.G, self.B)
	local d, h = hi - lo, 0
	if d > 0 then
		h = if hi == self.R then ((self.G - self.B) / d) % 6 elseif hi == self.G then (self.B - self.R) / d + 2 else (self.R - self.G) / d + 4
	end
	return h / 6, if hi > 0 then d / hi else 0, hi
end
R.Color3 = {
	new = c3,
	fromRGB = function(r, g, b) return c3(num(r) / 255, num(g) / 255, num(b) / 255) end,
	fromHSV = function(h, s, v)
		local function f(n)
			local k = (n + h * 6) % 6
			return v - v * s * math.max(0, math.min(k, 4 - k, 1))
		end
		return c3(f(5), f(3), f(1))
	end,
	fromHex = function(s) s = s:gsub("#", "") return c3(tonumber(s:sub(1, 2), 16) / 255, tonumber(s:sub(3, 4), 16) / 255, tonumber(s:sub(5, 6), 16) / 255) end,
}

local udim = kind("UDim", {}, { __add = function(a, b) return R.UDim.new(a.Scale + b.Scale, a.Offset + b.Offset) end, __eq = function(a, b) return a.Scale == b.Scale and a.Offset == b.Offset end })
R.UDim = { new = function(s, o) return udim({ Scale = num(s), Offset = num(o) }) end }
local U2 = {}
local udim2
local function u2(a, b, c, d)
	local x, y = R.UDim.new(a, b), R.UDim.new(c, d)
	return udim2({ X = x, Y = y, Width = x, Height = y })
end
function U2:Lerp(b, k)
	local a = self
	return u2(a.X.Scale + (b.X.Scale - a.X.Scale) * k, a.X.Offset + (b.X.Offset - a.X.Offset) * k, a.Y.Scale + (b.Y.Scale - a.Y.Scale) * k, a.Y.Offset + (b.Y.Offset - a.Y.Offset) * k)
end
udim2 = kind("UDim2", U2, {
	__add = function(a, b) return u2(a.X.Scale + b.X.Scale, a.X.Offset + b.X.Offset, a.Y.Scale + b.Y.Scale, a.Y.Offset + b.Y.Offset) end,
	__sub = function(a, b) return u2(a.X.Scale - b.X.Scale, a.X.Offset - b.X.Offset, a.Y.Scale - b.Y.Scale, a.Y.Offset - b.Y.Offset) end,
	__eq = function(a, b) return a.X == b.X and a.Y == b.Y end,
})
R.UDim2 = {
	new = function(a, b, c, d)
		if typeof(a) == "UDim" then
			return u2(a.Scale, a.Offset, b.Scale, b.Offset)
		end
		return u2(a, b, c, d)
	end,
	fromScale = function(x, y) return u2(x, 0, y, 0) end,
	fromOffset = function(x, y) return u2(0, x, 0, y) end,
}

-- Перечисления и база классов: db.luau собирает db.py
local base = host.load(host.readFile(host.dir .. "/db.luau"), "db", setmetatable({}, { __index = _G }))()
local enumType = kind("Enum", { GetEnumItems = function(self) return fields[self]._list end, FromName = function(self, n) return fields[self][n] end, FromValue = function(self, v)
	for _, item in fields[self]._list do
		if item.Value == v then
			return item
		end
	end
	return nil
end }, { __tostring = function(self) return fields[self]._name end })
local enumItem = kind("EnumItem", { IsA = function(self, n) return tostring(self.EnumType) == n end }, { __tostring = function(self) return "Enum." .. fields[self]._of .. "." .. fields[self].Name end })
local enums = {}
local function enumOf(name)
	local e = enums[name]
	if not e and base.Enums[name] then
		local t = { _name = name, _list = {} } :: any
		e = enumType(t)
		for item, value in base.Enums[name] do
			local it = enumItem({ Name = item, Value = value, EnumType = e, _of = name })
			t[item] = it
			table.insert(t._list, it)
		end
		table.sort(t._list, function(a, b) return a.Value < b.Value end)
		enums[name] = e
	end
	return e
end
R.Enum = setmetatable({}, { __index = function(_, name) return enumOf(name) or error(name .. " is not a valid member of Enum", 2) end })

local font = kind("Font", {}, { __eq = function(a, b) return a.Family == b.Family and a.Weight == b.Weight and a.Style == b.Style end })
R.Font = { new = function(family, weight, style) return font({ Family = family, Weight = weight or R.Enum.FontWeight.Regular, Style = style or R.Enum.FontStyle.Normal, Bold = false }) end, fromEnum = function() return R.Font.new("rbxasset://fonts/families/BuilderSans.json") end }

local nkey = kind("NumberSequenceKeypoint", {})
R.NumberSequenceKeypoint = { new = function(t, v, e) return nkey({ Time = num(t), Value = num(v), Envelope = num(e) }) end }
local ckey = kind("ColorSequenceKeypoint", {})
R.ColorSequenceKeypoint = { new = function(t, v) return ckey({ Time = num(t), Value = v }) end }
local function sequence(name, key)
	local make = kind(name, {})
	return { new = function(a, b)
		local list = a
		if type(a) ~= "table" then
			list = { key.new(0, a), key.new(1, if b == nil then a else b) }
		end
		assert(#list >= 2 and #list <= 20 and list[1].Time == 0 and list[#list].Time == 1, name .. ": крайние точки 0 и 1, не больше двадцати")
		for i = 2, #list do
			assert(list[i].Time >= list[i - 1].Time, name .. ": точки не по порядку")
		end
		return make({ Keypoints = list })
	end }
end
R.NumberSequence = sequence("NumberSequence", R.NumberSequenceKeypoint)
R.ColorSequence = sequence("ColorSequence", R.ColorSequenceKeypoint)
local range = kind("NumberRange", {})
R.NumberRange = { new = function(a, b)
	b = if b == nil then a else b
	assert(num(a) <= num(b), "NumberRange: наоборот")
	return range({ Min = a, Max = b })
end }
local phys = kind("PhysicalProperties", {})
R.PhysicalProperties = { new = function(d, f, e, fw, ew) return phys({ Density = d, Friction = f, Elasticity = e, FrictionWeight = fw or 1, ElasticityWeight = ew or 1 }) end }

local TAKE = {
	Bool = function(v) return v end, String = function(v) return v end, Float32 = function(v) return v end, Float64 = function(v) return v end, Int32 = function(v) return v end, Int64 = function(v) return v end,
	Color3 = function(v) return c3(v[1], v[2], v[3]) end, Color3uint8 = function(v) return R.Color3.fromRGB(v[1], v[2], v[3]) end,
	Vector3 = function(v) return host.vector(v[1], v[2], v[3]) end, Vector2 = function(v) return v2(v[1], v[2]) end,
	UDim = function(v) return R.UDim.new(v[1], v[2]) end, UDim2 = function(v) return u2(v[1][1], v[1][2], v[2][1], v[2][2]) end,
	CFrame = function() return R.CFrame.identity end,
}
local found = {}
local db = {}
function db:FindClass(name)
	if found[name] ~= nil then
		return found[name] or nil
	end
	local c = base.Classes[name]
	if not c then
		found[name] = false
		return nil
	end
	local out = { Name = name, Superclass = c.S, Properties = {}, DefaultProperties = {} }
	for key, t in c.P do
		out.Properties[key] = { Datatype = t:gsub("[!]", ""), Locked = t:find("!") ~= nil }
	end
	for key, v in c.D do
		if v[1] == "Enum" then
			local e = enumOf(v[3])
			out.DefaultProperties[key] = e and e:FromValue(v[2])
		elseif TAKE[v[1]] then
			out.DefaultProperties[key] = TAKE[v[1]](v[2])
		end
	end
	found[name] = out
	return out
end
function R.getReflectionDatabase() return db end

local function json(v)
	local t = typeof(v)
	if t == "table" then
		local out = {}
		if #v > 0 or next(v) == nil then
			for _, x in ipairs(v) do
				table.insert(out, json(x))
			end
			return "[" .. table.concat(out, ",") .. "]"
		end
		for k, x in v do
			table.insert(out, json(tostring(k)) .. ":" .. json(x))
		end
		return "{" .. table.concat(out, ",") .. "}"
	elseif t == "string" then
		return '"' .. v:gsub('[%c"\\]', function(c) return ("\\u%04x"):format(c:byte()) end) .. '"'
	elseif t == "number" then
		return if v ~= v or math.abs(v) == math.huge then "0" else ("%.6g"):format(v)
	end
	return tostring(v)
end

local LUNE = {
	fs = { readFile = host.readFile, writeFile = host.writeFile, readDir = host.readDir, isDir = host.isDir, isFile = host.isFile, writeDir = host.writeDir },
	process = { args = {}, exit = host.exit },
	serde = { encode = function(_, v) return json(v) end },
	roblox = R,
	luau = { load = function(source, o) return host.load(source, o.debugName, setmetatable(o.environment, { __index = _G })) end },
}
local loaded = {}
local function run(path)
	if loaded[path] then
		return loaded[path][1]
	end
	local dir = path:match("^(.*)/[^/]*$") or "."
	local env = setmetatable({ host = false, require = function(name)
		local lune = name:match("^@lune/(.+)$")
		if lune then
			return LUNE[lune] or error("нет @lune/" .. lune)
		end
		local at = if name:sub(1,1) == "/" then "" else dir
		name = name:gsub("^%./", "")
		while name:sub(1, 3) == "../" do
			name, at = name:sub(4), at .. "/.."
		end
		at ..= "/" .. name
		return run(if host.isFile(at) then at else at .. ".luau")
	end }, { __index = _G })
	loaded[path] = { host.load(host.readFile(path), path:match("([^/]+)%.luau$") or path, env)() }
	return loaded[path][1]
end
for i = 2, #host.args do
	LUNE.process.args[i - 1] = host.args[i]
end
run(host.args[1])
