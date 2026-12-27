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

local function toUDim2(v)
	if type(v) ~= "table" or #v < 4 then return nil end
	return UDim2.new(v[1], v[2], v[3], v[4])
end

local function toColor3(v)
	if type(v) ~= "table" or #v < 3 then return nil end
	return Color3.fromRGB(v[1], v[2], v[3])
end

local function toColorSequence(v)
	if type(v) ~= "table" or #v < 1 then return nil end
	local colors = {}
	for _, point in ipairs(v) do
		if type(point) == "table" and type(point[2]) == "table" then
			colors[#colors + 1] = Color3.fromRGB(point[2][1], point[2][2], point[2][3])
		end
	end
	if #colors == 0 then return nil end
	return ColorSequence.new(table.unpack(colors))
end

local function toNumberSequence(v)
	if type(v) ~= "table" or #v < 2 then return nil end
	local a, b = v[1], v[2]
	if type(a) == "table" and type(b) == "table" then
		a = a[2]
		b = b[2]
	end
	if type(a) ~= "number" or type(b) ~= "number" then return nil end
	return NumberSequence.new(a, b)
end

local function toFont(v)
	-- scene.json stores Font as a plain string (family name). Accept both
	-- string and {family, weight, style} table forms.
	local family, weight, style
	if type(v) == "string" then
		family = v
	elseif type(v) == "table" and type(v.family) == "string" then
		family = v.family
		weight = v.weight
		style = v.style
	end
	if family == nil then return nil end
	weight = weight or "Regular"
	style = style or "Normal"
	local w = Enum.FontWeight[weight] or Enum.FontWeight.Regular
	local s = Enum.FontStyle[style] or Enum.FontStyle.Normal
	return Font.new(family, w, s)
end

local function toUDim(v)
	if type(v) ~= "table" or #v < 2 then return nil end
	return UDim.new(v[1], v[2])
end

-- Применяет одно R_<name> значение к инстансу.
local function applyOne(inst: Instance, name: string, value): ()
	local cls = inst.ClassName

	if name == "Position" or name == "Size" then
		-- UDim2 для UI-элементов (Frame, TextLabel, TextButton, ImageLabel)
		if inst:IsA("GuiObject") then
			local udim = toUDim2(value)
			if udim ~= nil then
				if name == "Position" then inst.Position = udim else inst.Size = udim end
			end
		end
		return
	end

	if name == "Color" then
		if inst:IsA("ParticleEmitter") or inst:IsA("UIGradient") then
			local seq = toColorSequence(value)
			if seq ~= nil then inst.Color = seq end
		elseif inst:IsA("BasePart") then
			local color = toColor3(value)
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

	if name == "Lifetime" or name == "Speed" or name == "Transparency" or name == "Size" then
		if inst:IsA("ParticleEmitter") or inst:IsA("UIGradient") then
			local seq = toNumberSequence(value)
			if seq ~= nil then
				if name == "Lifetime" then inst.Lifetime = seq
				elseif name == "Speed" then inst.Speed = seq
				elseif name == "Transparency" then inst.Transparency = seq
				elseif name == "Size" and inst:IsA("ParticleEmitter") then inst.Size = seq end
			end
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
			local udim = toUDim(value)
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
				applyOne(inst, name, value)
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
