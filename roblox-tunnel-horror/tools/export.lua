-- Serialises the mocked DataModel to JSON on stdout.
do
	local out = {}
	local function w(s) out[#out + 1] = s end
	local function num(n)
		if n ~= n or n == math.huge or n == -math.huge then return "0" end
		local r = math.floor(n * 1000 + 0.5) / 1000
		if r == math.floor(r) then return string.format("%d", r) end
		return tostring(r)
	end
	local ESC = { ['"'] = '\\"', ["\\"] = "\\\\", ["\n"] = "\\n", ["\r"] = "\\r", ["\t"] = "\\t" }
	local function str(s)
		return '"' .. s:gsub('[%c"\\]', function(c) return ESC[c] or string.format("\\u%04x", string.byte(c)) end) .. '"'
	end
	local function val(v)
		local tv = type(v)
		if tv == "number" then return num(v) end
		if tv == "string" then return str(v) end
		if tv == "boolean" then return v and "true" or "false" end
		if tv ~= "table" then return "null" end
		local t = rawget(v, "__t")
		if t == "Vector3" then return "[" .. num(v.X) .. "," .. num(v.Y) .. "," .. num(v.Z) .. "]" end
		if t == "Vector2" then return "[" .. num(v.X) .. "," .. num(v.Y) .. "]" end
		if t == "Color3" then return "[" .. num(v.R * 255) .. "," .. num(v.G * 255) .. "," .. num(v.B * 255) .. "]" end
		if t == "UDim" then return "[" .. num(v.Scale) .. "," .. num(v.Offset) .. "]" end
		if t == "UDim2" then return "[" .. num(v.X.Scale) .. "," .. num(v.X.Offset) .. "," .. num(v.Y.Scale) .. "," .. num(v.Y.Offset) .. "]" end
		if t == "EnumItem" then return str(v.Name) end
		if t == "NumberRange" then return "[" .. num(v.Min) .. "," .. num(v.Max) .. "]" end
		if t == "Instance" then return str("@" .. v._p.Name) end
		if t == "CFrame" then
			local m = {}
			for i = 1, 9 do m[i] = num(v.m[i]) end
			return '{"p":[' .. num(v.x) .. "," .. num(v.y) .. "," .. num(v.z) .. '],"r":[' .. table.concat(m, ",") .. "]}"
		end
		if t == "NumberSequence" or t == "ColorSequence" then
			local k = {}
			for i, kp in ipairs(v.Keypoints) do k[i] = "[" .. num(kp.Time) .. "," .. val(kp.Value) .. "]" end
			return "[" .. table.concat(k, ",") .. "]"
		end
		return "null"
	end
	local SKIP_CLASS = { WeldConstraint = true }
	local SKIP_PROP = { TopSurface = true, BottomSurface = true, Name = true, Part0 = true, Part1 = true }
	local counts = { instances = 0, welds = 0, parts = 0 }
	local function inst(o)
		counts.instances = counts.instances + 1
		w('{"n":' .. str(o._p.Name) .. ',"c":' .. str(o.ClassName))
		local first = true
		for _, k in ipairs(o._po) do
			if not SKIP_PROP[k] then
				w(first and ',"p":{' or ",")
				first = false
				w(str(k) .. ":" .. val(o._p[k]))
			end
		end
		if not first then w("}") end
		if #o._ato > 0 then
			w(',"a":{')
			for i, k in ipairs(o._ato) do w((i > 1 and "," or "") .. str(k) .. ":" .. val(o._at[k])) end
			w("}")
		end
		if #o._tags > 0 then
			w(',"t":[')
			for i, t in ipairs(o._tags) do w((i > 1 and "," or "") .. str(t)) end
			w("]")
		end
		local kids = {}
		for _, c in ipairs(o._ch) do
			if SKIP_CLASS[c.ClassName] then counts.welds = counts.welds + 1 counts.instances = counts.instances + 1 else kids[#kids + 1] = c end
		end
		if #kids > 0 then
			w(',"ch":[')
			for i, c in ipairs(kids) do
				if i > 1 then w(",") end
				inst(c)
			end
			w("]")
		end
		w("}")
	end
	local function keys(t)
		local k = {}
		for name in pairs(t) do k[#k + 1] = name end
		table.sort(k)
		return k
	end

	-- sanity: GameConfig source must compile and return 5 endings
	local cfgCheck = "not-run"
	local okCfg, errCfg = pcall(function()
		local src = game:GetService("ReplicatedStorage").GameConfig.Source
		local fn = loadstring(src)
		assert(fn, "GameConfig does not compile")
		local cfg = fn()
		assert(#cfg.Endings == 5, "GameConfig.Endings ~= 5")
		assert(cfg.Pistol.StartAmmo == 7 and cfg.MaxPlayers == 4 and cfg.C4.Timer == 45, "GameConfig constants")
		cfgCheck = "ok"
	end)
	if not okCfg then cfgCheck = "FAILED: " .. tostring(errCfg) end
	local modCheck = {}
	for _, d in ipairs(game:GetService("ReplicatedStorage"):GetDescendants()) do
		if d.ClassName == "ModuleScript" then
			local fn, e = loadstring(d.Source)
			modCheck[#modCheck + 1] = str(d.Name .. ": " .. (fn and "compiles" or ("COMPILE ERROR " .. tostring(e))))
		end
	end

	w('{"services":{')
	local svc = { "Workspace", "ReplicatedStorage", "ServerStorage", "StarterGui", "Lighting", "SoundService" }
	for i, name in ipairs(svc) do
		if i > 1 then w(",") end
		w(str(name) .. ":")
		inst(game:GetService(name))
	end
	w('},"water":[')
	for i, e in ipairs(__LOG.water) do
		w((i > 1 and "," or "") .. '{"cf":' .. val(e.cf) .. ',"size":' .. val(e.size) .. ',"material":' .. str(e.material) .. "}")
	end
	w('],"log":{"classes":{')
	for i, k in ipairs(keys(__LOG.classes)) do w((i > 1 and "," or "") .. str(k) .. ":" .. num(__LOG.classes[k])) end
	w('},"props":{')
	for i, k in ipairs(keys(__LOG.props)) do
		w((i > 1 and "," or "") .. str(k) .. ":[")
		for j, p in ipairs(keys(__LOG.props[k])) do w((j > 1 and "," or "") .. str(p)) end
		w("]")
	end
	w('},"enums":[')
	for i, k in ipairs(keys(__LOG.enums)) do w((i > 1 and "," or "") .. str(k)) end
	w('],"prints":[')
	for i, k in ipairs(__LOG.prints) do w((i > 1 and "," or "") .. str(k)) end
	w('],"waypoint":' .. str(tostring(__LOG.waypoint)) .. ',"configCheck":' .. str(cfgCheck) .. ',"modules":[' .. table.concat(modCheck, ",") .. "]")
	w(',"instances":' .. num(counts.instances) .. ',"welds":' .. num(counts.welds) .. "}}")
	__REALPRINT(table.concat(out))
end
