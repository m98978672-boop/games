-- Minimal Roblox API mock for the Luau CLI. Records everything the builder creates.
__LOG = { classes = {}, props = {}, enums = {}, water = {}, prints = {} }
__REALPRINT = print
do
	local LOG = __LOG
	local function isT(x, n) return type(x) == "table" and rawget(x, "__t") == n end

	-------------------------------------------------------------- Vector3
	local V3mt = {}
	local function v3(x, y, z) return setmetatable({ X = x or 0, Y = y or 0, Z = z or 0, __t = "Vector3" }, V3mt) end
	local V3m = {
		Dot = function(a, b) return a.X * b.X + a.Y * b.Y + a.Z * b.Z end,
		Cross = function(a, b) return v3(a.Y * b.Z - a.Z * b.Y, a.Z * b.X - a.X * b.Z, a.X * b.Y - a.Y * b.X) end,
		Lerp = function(a, b, t) return v3(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t, a.Z + (b.Z - a.Z) * t) end,
	}
	V3mt.__index = function(t, k)
		if V3m[k] then return V3m[k] end
		local m = math.sqrt(t.X * t.X + t.Y * t.Y + t.Z * t.Z)
		if k == "Magnitude" then return m end
		if k == "Unit" then return v3(t.X / m, t.Y / m, t.Z / m) end
		error("Vector3: invalid member " .. tostring(k), 2)
	end
	V3mt.__add = function(a, b) assert(isT(a, "Vector3") and isT(b, "Vector3"), "Vector3 + non-Vector3") return v3(a.X + b.X, a.Y + b.Y, a.Z + b.Z) end
	V3mt.__sub = function(a, b) assert(isT(a, "Vector3") and isT(b, "Vector3"), "Vector3 - non-Vector3") return v3(a.X - b.X, a.Y - b.Y, a.Z - b.Z) end
	V3mt.__unm = function(a) return v3(-a.X, -a.Y, -a.Z) end
	V3mt.__mul = function(a, b)
		if type(a) == "number" then return v3(a * b.X, a * b.Y, a * b.Z) end
		if type(b) == "number" then return v3(a.X * b, a.Y * b, a.Z * b) end
		return v3(a.X * b.X, a.Y * b.Y, a.Z * b.Z)
	end
	V3mt.__div = function(a, b)
		if type(b) == "number" then return v3(a.X / b, a.Y / b, a.Z / b) end
		return v3(a.X / b.X, a.Y / b.Y, a.Z / b.Z)
	end
	V3mt.__eq = function(a, b) return a.X == b.X and a.Y == b.Y and a.Z == b.Z end
	Vector3 = { new = v3, zero = v3(0, 0, 0), one = v3(1, 1, 1), xAxis = v3(1, 0, 0), yAxis = v3(0, 1, 0), zAxis = v3(0, 0, 1) }
	Vector2 = { new = function(x, y) return { X = x or 0, Y = y or 0, __t = "Vector2" } end }

	-------------------------------------------------------------- CFrame
	local CFmt = {}
	local function cf(x, y, z, m) return setmetatable({ x = x, y = y, z = z, m = m or { 1, 0, 0, 0, 1, 0, 0, 0, 1 }, __t = "CFrame" }, CFmt) end
	local function mm(a, b)
		local r = {}
		for i = 0, 2 do for j = 0, 2 do
			r[i * 3 + j + 1] = a[i * 3 + 1] * b[j + 1] + a[i * 3 + 2] * b[3 + j + 1] + a[i * 3 + 3] * b[6 + j + 1]
		end end
		return r
	end
	local function mv(m, x, y, z) return m[1] * x + m[2] * y + m[3] * z, m[4] * x + m[5] * y + m[6] * z, m[7] * x + m[8] * y + m[9] * z end
	local function inv(a)
		local m = a.m
		local t = { m[1], m[4], m[7], m[2], m[5], m[8], m[3], m[6], m[9] }
		local x, y, z = mv(t, a.x, a.y, a.z)
		return cf(-x, -y, -z, t)
	end
	CFmt.__mul = function(a, b)
		assert(isT(a, "CFrame"), "CFrame * : left side is not a CFrame")
		if isT(b, "CFrame") then
			local x, y, z = mv(a.m, b.x, b.y, b.z)
			return cf(a.x + x, a.y + y, a.z + z, mm(a.m, b.m))
		elseif isT(b, "Vector3") then
			local x, y, z = mv(a.m, b.X, b.Y, b.Z)
			return v3(a.x + x, a.y + y, a.z + z)
		end
		error("CFrame * invalid operand", 2)
	end
	CFmt.__add = function(a, v) assert(isT(v, "Vector3")) return cf(a.x + v.X, a.y + v.Y, a.z + v.Z, a.m) end
	CFmt.__sub = function(a, v) assert(isT(v, "Vector3")) return cf(a.x - v.X, a.y - v.Y, a.z - v.Z, a.m) end
	local CFm = {
		Inverse = inv,
		ToWorldSpace = function(a, b) return a * b end,
		ToObjectSpace = function(a, b) return inv(a) * b end,
		PointToWorldSpace = function(a, p) return a * p end,
		GetComponents = function(a) return a.x, a.y, a.z, table.unpack(a.m) end,
	}
	CFmt.__index = function(t, k)
		if CFm[k] then return CFm[k] end
		local m = t.m
		if k == "Position" or k == "p" then return v3(t.x, t.y, t.z) end
		if k == "X" then return t.x elseif k == "Y" then return t.y elseif k == "Z" then return t.z end
		if k == "LookVector" then return v3(-m[3], -m[6], -m[9]) end
		if k == "RightVector" then return v3(m[1], m[4], m[7]) end
		if k == "UpVector" then return v3(m[2], m[5], m[8]) end
		if k == "Rotation" then return cf(0, 0, 0, m) end
		error("CFrame: invalid member " .. tostring(k), 2)
	end
	local function lookAt(at, target, up)
		up = up or v3(0, 1, 0)
		local back = (at - target).Unit
		local right = up:Cross(back)
		assert(right.Magnitude > 1e-6, "CFrame.lookAt: degenerate (vertical) direction")
		right = right.Unit
		local up2 = back:Cross(right)
		return cf(at.X, at.Y, at.Z, { right.X, up2.X, back.X, right.Y, up2.Y, back.Y, right.Z, up2.Z, back.Z })
	end
	local function rx(a) local c, s = math.cos(a), math.sin(a) return { 1, 0, 0, 0, c, -s, 0, s, c } end
	local function ry(a) local c, s = math.cos(a), math.sin(a) return { c, 0, s, 0, 1, 0, -s, 0, c } end
	local function rz(a) local c, s = math.cos(a), math.sin(a) return { c, -s, 0, s, c, 0, 0, 0, 1 } end
	CFrame = {
		new = function(a, b, c, ...)
			if a == nil then return cf(0, 0, 0) end
			if type(a) == "number" then
				local rest = { ... }
				if #rest == 9 then return cf(a, b, c, rest) end
				assert(#rest == 0 and type(b) == "number" and type(c) == "number", "CFrame.new: bad args")
				return cf(a, b, c)
			end
			assert(isT(a, "Vector3"), "CFrame.new: bad first arg")
			if b ~= nil then return lookAt(a, b) end
			return cf(a.X, a.Y, a.Z)
		end,
		lookAt = lookAt,
		Angles = function(x, y, z) return cf(0, 0, 0, mm(mm(rx(x), ry(y)), rz(z))) end,
		fromEulerAnglesXYZ = function(x, y, z) return cf(0, 0, 0, mm(mm(rx(x), ry(y)), rz(z))) end,
		fromEulerAnglesYXZ = function(x, y, z) return cf(0, 0, 0, mm(mm(ry(y), rx(x)), rz(z))) end,
		fromOrientation = function(x, y, z) return cf(0, 0, 0, mm(mm(ry(y), rx(x)), rz(z))) end,
		identity = cf(0, 0, 0),
	}

	-------------------------------------------------------------- simple value types
	Color3 = {
		new = function(r, g, b) return { R = r or 0, G = g or 0, B = b or 0, __t = "Color3" } end,
		fromRGB = function(r, g, b)
			assert(type(r) == "number" and type(g) == "number" and type(b) == "number", "Color3.fromRGB args")
			return { R = r / 255, G = g / 255, B = b / 255, __t = "Color3" }
		end,
	}
	UDim = { new = function(s, o) return { Scale = s or 0, Offset = o or 0, __t = "UDim" } end }
	local function ud2(xs, xo, ys, yo) return { X = UDim.new(xs, xo), Y = UDim.new(ys, yo), __t = "UDim2" } end
	UDim2 = {
		new = function(xs, xo, ys, yo) assert(type(xs) == "number" and type(xo) == "number" and type(ys) == "number" and type(yo) == "number", "UDim2.new args") return ud2(xs, xo, ys, yo) end,
		fromScale = function(x, y) assert(type(x) == "number" and type(y) == "number") return ud2(x, 0, y, 0) end,
		fromOffset = function(x, y) assert(type(x) == "number" and type(y) == "number") return ud2(0, x, 0, y) end,
	}
	NumberRange = { new = function(a, b) return { Min = a, Max = b or a, __t = "NumberRange" } end }
	NumberSequenceKeypoint = { new = function(t, v, e) return { Time = t, Value = v, Envelope = e or 0, __t = "NumberSequenceKeypoint" } end }
	NumberSequence = { new = function(a, b)
		if type(a) == "table" then return { Keypoints = a, __t = "NumberSequence" } end
		return { Keypoints = { NumberSequenceKeypoint.new(0, a), NumberSequenceKeypoint.new(1, b or a) }, __t = "NumberSequence" }
	end }
	ColorSequenceKeypoint = { new = function(t, c) assert(isT(c, "Color3")) return { Time = t, Value = c, __t = "ColorSequenceKeypoint" } end }
	ColorSequence = { new = function(a, b)
		if isT(a, "Color3") then return { Keypoints = { ColorSequenceKeypoint.new(0, a), ColorSequenceKeypoint.new(1, b or a) }, __t = "ColorSequence" } end
		return { Keypoints = a, __t = "ColorSequence" }
	end }
	Rect = { new = function(a, b, c, d) return { a, b, c, d, __t = "Rect" } end }
	task = { wait = function() end }

	-------------------------------------------------------------- Enum
	local enumCache = {}
	Enum = setmetatable({}, { __index = function(_, typeName)
		return setmetatable({}, { __index = function(_, item)
			local key = typeName .. "." .. item
			LOG.enums[key] = true
			if not enumCache[key] then enumCache[key] = { __t = "EnumItem", EnumType = typeName, Name = item } end
			return enumCache[key]
		end })
	end })

	-------------------------------------------------------------- Instance
	local Imt = {}
	local BASEPART = { Part = true, WedgePart = true, CornerWedgePart = true, TrussPart = true, SpawnLocation = true, Seat = true, VehicleSeat = true, MeshPart = true }
	local TAGS = {}
	local SERVICES = {}
	local function newInst(class)
		assert(type(class) == "string", "Instance.new: class name must be a string")
		LOG.classes[class] = (LOG.classes[class] or 0) + 1
		return setmetatable({ __t = "Instance", ClassName = class, _p = { Name = class }, _po = {}, _ch = {}, _at = {}, _ato = {}, _tags = {} }, Imt)
	end
	local function setParent(o, parent)
		local old = rawget(o, "_parent")
		if old then
			for i, c in ipairs(old._ch) do if c == o then table.remove(old._ch, i) break end end
		end
		rawset(o, "_parent", parent)
		if parent then
			assert(isT(parent, "Instance"), "Parent must be an Instance")
			table.insert(parent._ch, o)
		end
	end
	local function descend(o, out)
		for _, c in ipairs(o._ch) do table.insert(out, c) descend(c, out) end
		return out
	end
	local ATTR_OK = { Vector3 = true, Color3 = true, CFrame = true, UDim2 = true, UDim = true, Vector2 = true, NumberRange = true }
	local IM = {}
	function IM.SetAttribute(self, name, value)
		assert(type(name) == "string" and #name <= 100 and name:match("^[%w_]+$") and name:sub(1, 3) ~= "RBX", "bad attribute name: " .. tostring(name))
		local tv = type(value)
		assert(tv == "string" or tv == "number" or tv == "boolean" or (tv == "table" and ATTR_OK[value.__t]), "bad attribute value for " .. name .. " (" .. tv .. ")")
		if self._at[name] == nil then table.insert(self._ato, name) end
		self._at[name] = value
	end
	function IM.GetAttribute(self, name) return self._at[name] end
	function IM.AddTag(self, a, b)
		local inst, t = self, a
		if self.ClassName == "CollectionService" then inst, t = a, b end
		assert(isT(inst, "Instance") and type(t) == "string", "AddTag args")
		for _, e in ipairs(inst._tags) do if e == t then return end end
		table.insert(inst._tags, t)
		TAGS[t] = TAGS[t] or {}
		table.insert(TAGS[t], inst)
	end
	function IM.GetTagged(self, t) return TAGS[t] or {} end
	function IM.FindFirstChild(self, name, recursive)
		for _, c in ipairs(self._ch) do if c._p.Name == name then return c end end
		if recursive then for _, c in ipairs(descend(self, {})) do if c._p.Name == name then return c end end end
		return nil
	end
	IM.WaitForChild = IM.FindFirstChild
	function IM.FindFirstChildOfClass(self, class)
		for _, c in ipairs(self._ch) do if c.ClassName == class then return c end end
		return nil
	end
	function IM.GetChildren(self) local r = {} for i, c in ipairs(self._ch) do r[i] = c end return r end
	function IM.GetDescendants(self) return descend(self, {}) end
	function IM.IsA(self, class)
		if self.ClassName == class or class == "Instance" then return true end
		if class == "BasePart" then return BASEPART[self.ClassName] == true end
		if class == "Model" then return self.ClassName == "Tool" end
		if class == "PostEffect" then return self.ClassName:sub(-6) == "Effect" and self.ClassName:find("Sound") == nil end
		if class == "GuiObject" then return self.ClassName == "Frame" or self.ClassName == "TextLabel" or self.ClassName == "TextButton" or self.ClassName == "ImageLabel" or self.ClassName == "ImageButton" or self.ClassName == "ScrollingFrame" end
		return false
	end
	function IM.Destroy(self)
		setParent(self, nil)
		local all = descend(self, { self })
		for _, o in ipairs(all) do
			for _, t in ipairs(o._tags) do
				local list = TAGS[t]
				for i, e in ipairs(list) do if e == o then table.remove(list, i) break end end
			end
		end
	end
	function IM.ClearAllChildren(self) for _, c in ipairs(IM.GetChildren(self)) do IM.Destroy(c) end end
	function IM.GetFullName(self)
		local parts, o = {}, self
		while o and o ~= game do table.insert(parts, 1, o._p.Name) o = rawget(o, "_parent") end
		return table.concat(parts, ".")
	end
	function IM.GetService(self, name)
		assert(self == game, "GetService on non-game")
		if not SERVICES[name] then
			local s = newInst(name)
			LOG.classes[name] = nil
			s._p.Name = name
			setParent(s, game)
			SERVICES[name] = s
		end
		return SERVICES[name]
	end
	function IM.FillBlock(self, c, size, material)
		assert(self.ClassName == "Terrain" and isT(c, "CFrame") and isT(size, "Vector3") and isT(material, "EnumItem"), "FillBlock args")
		table.insert(LOG.water, { cf = c, size = size, material = material.Name })
	end
	function IM.SetWaypoint(self, name) LOG.waypoint = name end

	local READ_NIL = { PrimaryPart = true, Adornee = true, Part0 = true, Part1 = true, SoundGroup = true }
	Imt.__index = function(t, k)
		local m = IM[k]
		if m then return m end
		if k == "Parent" then return rawget(t, "_parent") end
		local p = rawget(t, "_p")
		local v = p[k]
		if v ~= nil then return v end
		if k == "Position" and BASEPART[t.ClassName] then local c = p.CFrame return c and c.Position or v3() end
		for _, c in ipairs(rawget(t, "_ch")) do if c._p.Name == k then return c end end
		if READ_NIL[k] then return nil end
		error("read of unset property / missing child '" .. tostring(k) .. "' on " .. t.ClassName .. " '" .. tostring(p.Name) .. "'", 2)
	end
	Imt.__newindex = function(t, k, v)
		if k == "Parent" then setParent(t, v) return end
		assert(type(k) == "string", "property name must be string")
		assert(v ~= nil or READ_NIL[k], "assigning nil to property " .. k .. " of " .. t.ClassName)
		local c = LOG.props[t.ClassName]
		if not c then c = {} LOG.props[t.ClassName] = c end
		c[k] = true
		if k == "Name" then assert(type(v) == "string", "Name must be a string") end
		if k == "Position" and BASEPART[t.ClassName] then
			local old = t._p.CFrame or cf(0, 0, 0)
			k, v = "CFrame", cf(v.X, v.Y, v.Z, old.m)
		end
		if t._p[k] == nil or k == "Name" then
			local seen = false
			for _, e in ipairs(t._po) do if e == k then seen = true break end end
			if not seen then table.insert(t._po, k) end
		end
		t._p[k] = v
	end
	Instance = { new = function(class, parent)
		local o = newInst(class)
		if parent then setParent(o, parent) end
		return o
	end }
	game = setmetatable({ __t = "Instance", ClassName = "DataModel", _p = { Name = "game" }, _po = {}, _ch = {}, _at = {}, _ato = {}, _tags = {} }, Imt)
	workspace = game:GetService("Workspace")
	local terrain = newInst("Terrain")
	LOG.classes.Terrain = nil
	terrain._p.Name = "Terrain"
	setParent(terrain, workspace)
	print = function(...)
		local s = {}
		for i = 1, select("#", ...) do s[#s + 1] = tostring((select(i, ...))) end
		table.insert(LOG.prints, table.concat(s, " "))
	end
	warn = print
end
