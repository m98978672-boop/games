--!strict
--[[\
	Props — восстановление проперти, которые Rojo не может применить в .model.json
	(UDim2, Color3uint8, ColorSequence, NumberRange, NumberSequence, Font, и т.д.).

	Зачем: Rojo's AmbiguousValue::resolve() не имеет mapping для UDim2,
	Color3uint8, ColorSequence, NumberRange, NumberSequence. Конвертор
	scene.json → .model.json stripит эти проперти и сохраняет их значения в
	атрибуты R_<prop>. Этот модуль читает R_* атрибуты и применяет проперти
	к инстансу — так UI-элементы получают Position/Size, части — Color,
	TextLabel — Font и т.д.

	Важно: Rojo's resolve_unambiguous() резолвит только Bool/Number/String.
	Аррейсы и объекты не могут быть атрибутами, поэтому конвертор сериализует
	их в JSON-строки. Этот модуль декодирует JSON-строки обратно в таблицы.

	Куда: ReplicatedStorage/Shared/Props.luau (ModuleScript)
	Использование: Props.restoreAll() — пройтись по иерархии и применить R_*.
]]

local Props = {}

local roots = {
	game:GetService("Workspace"),
	game:GetService("ReplicatedStorage"),
	game:GetService("StarterGui"),
	game:GetService("ServerStorage"),
}

-- Утилиты для конвертации значений из R_* атрибутов в Roblox-типы.
-- Значения приходят либо как простые (bool/number/string), либо как
-- строки с разделителями "," (для списков) — формат, который парсит Luau.

local function parseList(s: string): { number }?
	if type(s) ~= "string" then return nil end
	local parts = string.split(s, ",")
	local result = {}
	for _, p in ipairs(parts) do
		local n = tonumber(p)
		if n == nil then return nil end
		result[#result + 1] = n
	end
	return result
end

local function parseUDim2(s: string): UDim2?
	if type(s) ~= "string" then return nil end
	local parts = parseList(s)
	if not parts or #parts < 4 then return nil end
	return UDim2.new(parts[1], parts[2], parts[3], parts[4])
end

local function parseColor3(s: string): Color3?
	if type(s) ~= "string" then return nil end
	local parts = parseList(s)
	if not parts or #parts < 3 then return nil end
	return Color3.fromRGB(parts[1], parts[2], parts[3])
end

local function parseColorSequence(s: string): ColorSequence?
	-- Формат: "t1,r1,g1,b1|t2,r2,g2,b2" — разделитель "|" между точками
	if type(s) ~= "string" then return nil end
	local points = string.split(s, "|")
	local colors = {}
	for _, point in ipairs(points) do
		local coords = parseList(point)
		if not coords or #coords < 4 then return nil end
		colors[#colors + 1] = Color3.fromRGB(coords[2], coords[3], coords[4])
	end
	if #colors == 0 then return nil end
	return ColorSequence.new(table.unpack(colors))
end

local function parseNumberSequence(s: string): NumberSequence?
	-- Формат: "t1,v1|t2,v2" или просто "v1,v2"
	if type(s) ~= "string" then return nil end
	local parts = string.split(s, "|")
	if #parts == 1 then
		local vals = parseList(parts[1])
		if not vals or #vals < 2 then return nil end
		return NumberSequence.new(vals[1], vals[2])
	else
		local v1 = parseList(parts[1])
		local v2 = parseList(parts[2])
		if not v1 or not v2 then return nil end
		return NumberSequence.new(v1[2], v2[2])
	end
end

local function toFont(v: any): Font?
	-- Font приходит как строка (название шрифта)
	if type(v) == "string" then
		return Font.new(v, Enum.FontWeight.Regular, Enum.FontStyle.Normal)
	end
	return nil
end

local function parseUDim(s: string): UDim?
	if type(s) ~= "string" then return nil end
	local parts = parseList(s)
	if not parts or #parts < 2 then return nil end
	return UDim.new(parts[1], parts[2])
end

-- Применяет одно R_<name> значение к инстансу.
local function applyOne(inst: Instance, name: string, value: any): ()
	local cls = inst.ClassName

	-- ParticleEmitter/UIGradient sequence-проперти — обрабатываем до
	-- UDim2-блока, чтобы Size для ParticleEmitter не падало в GuiObject-ветку.
	if inst:IsA("ParticleEmitter") or inst:IsA("UIGradient") then
		if name == "Color" then
			local seq = parseColorSequence(value)
			if seq ~= nil then inst.Color = seq end
			return
		end
		if name == "Lifetime" or name == "Speed" or name == "Transparency" or name == "Size" then
			local seq = parseNumberSequence(value)
			if seq ~= nil then
				if name == "Lifetime" then inst.Lifetime = seq
				elseif name == "Speed" then inst.Speed = seq
				elseif name == "Transparency" then inst.Transparency = seq
				elseif name == "Size" and inst:IsA("ParticleEmitter") then inst.Size = seq end
			end
			return
		end
	end

	if name == "Position" or name == "Size" then
		-- UDim2 для UI-элементов (Frame, TextLabel, TextButton, ImageLabel)
		if inst:IsA("GuiObject") then
			local udim = parseUDim2(value)
			if udim ~= nil then
				if name == "Position" then inst.Position = udim else inst.Size = udim end
			end
		end
		return
	end

	if name == "Color" then
		if inst:IsA("BasePart") then
			local color = parseColor3(value)
			if color ~= nil then inst.Color = color end
		end
		return
	end

	if name == "Font" then
		if inst:IsA("TextLabel") or inst:IsA("TextButton") then
			local font = toFont(value)
			if font ~= nil then inst.Font = font end
		end
		return
	end

	if name == "IgnoreGuiInset" then
		if inst:IsA("ScreenGui") and type(value) == "boolean" then
			inst.IgnoreGuiInset = value
		end
		return
	end

	if name == "CornerRadius" then
		if inst:IsA("UICorner") then
			local udim = parseUDim(value)
			if udim ~= nil then inst.CornerRadius = udim end
		end
		return
	end

	if name == "Image" then
		if inst:IsA("ImageLabel") or inst:IsA("ImageButton") then
			if type(value) == "string" then inst.Image = value end
		end
		return
	end

	if name == "AnimationId" then
		if inst:IsA("Animation") and type(value) == "string" then
			inst.AnimationId = value
		end
		return
	end

	if name == "SoundId" then
		if inst:IsA("Sound") and type(value) == "string" then
			inst.SoundId = value
		end
		return
	end

	if name == "Health" then
		if inst:IsA("Humanoid") and type(value) == "number" then
			inst.Health = value
		end
		return
	end

	if name == "ClockTime" then
		if inst:IsA("Lighting") and type(value) == "number" then
			inst.ClockTime = value
		end
		return
	end
end

local function restoreInstance(inst: Instance): ()
	local attrs = inst:GetAttributes()
	for attrName in attrs do
		if attrName:sub(1, 2) == "R_" then
			local name = attrName:sub(3)
			local value = inst:GetAttribute(attrName)
			if value ~= nil then
				-- pcall: одна неудачная проперти не должна ломать восстановление
				-- всех остальных инстансов в дереве.
				pcall(function()
					applyOne(inst, name, value)
				end)
			end
		end
	end
end

local function walk(inst: Instance): ()
	restoreInstance(inst)
	for _, child in ipairs(inst:GetChildren()) do
		walk(child)
	end
end

function Props.restoreAll(): ()
	for _, root in ipairs(roots) do
		walk(root)
	end
end

return Props
