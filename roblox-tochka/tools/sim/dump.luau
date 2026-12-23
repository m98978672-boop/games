-- Снимки из симулятора: дерево интерфейса и детали в мире — чтобы посмотреть на них глазами.
local Dump = {}

local function rgb(c)
	return { math.round(c.R * 255), math.round(c.G * 255), math.round(c.B * 255) }
end

local function ud(u)
	return { u.X.Scale, u.X.Offset, u.Y.Scale, u.Y.Offset }
end

local function en(item, default)
	return if item then item.Name else default
end

local function node(inst)
	local out = { c = inst.ClassName, n = inst.Name, k = {} }
	if inst:IsA("GuiObject") then
		if not inst.Visible then
			return nil
		end
		out.p, out.s, out.a = ud(inst.Position), ud(inst.Size), { inst.AnchorPoint.X, inst.AnchorPoint.Y }
		out.bg, out.bt, out.r, out.z = rgb(inst.BackgroundColor3), inst.BackgroundTransparency, inst.Rotation, inst.ZIndex
		out.auto = en(inst.AutomaticSize, "None")
		out.lo = inst.LayoutOrder
		out.sc = en(inst.SizeConstraint, "RelativeXY")
		if inst:IsA("CanvasGroup") then
			out.gt = inst.GroupTransparency
		end
		if inst.ClassName:sub(1, 4) == "Text" then
			out.t, out.ts, out.tc, out.tt = inst.Text, inst.TextSize, rgb(inst.TextColor3), inst.TextTransparency
			out.xa, out.ya, out.w = en(inst.TextXAlignment, "Center"), en(inst.TextYAlignment, "Center"), inst.TextWrapped
			out.f, out.fw = inst.FontFace.Family, en(inst.FontFace.Weight, "Regular")
			if inst.ClassName == "TextBox" then
				out.ph = inst.PlaceholderText
			end
		end
	elseif inst:IsA("ScreenGui") then
		if not inst.Enabled then
			return nil
		end
		out.o = inst.DisplayOrder
	elseif inst.ClassName == "UICorner" then
		out.cr = { inst.CornerRadius.Scale, inst.CornerRadius.Offset }
	elseif inst.ClassName == "UIStroke" then
		out.sk = { rgb(inst.Color), inst.Thickness, inst.Transparency }
	elseif inst.ClassName == "UIGradient" then
		out.gr = inst.Rotation
		out.gk = {}
		for _, k in inst.Transparency.Keypoints do
			table.insert(out.gk, { k.Time, k.Value })
		end
	elseif inst.ClassName == "UIListLayout" then
		out.ld = { en(inst.FillDirection, "Vertical"), inst.Padding.Offset, en(inst.HorizontalAlignment, "Left"), en(inst.VerticalAlignment, "Top") }
	elseif inst.ClassName == "UIGridLayout" then
		out.gd = { inst.CellSize.X.Offset, inst.CellSize.Y.Offset, inst.CellPadding.X.Offset, inst.CellPadding.Y.Offset }
	elseif inst.ClassName == "UIPadding" then
		out.pd = { inst.PaddingLeft.Offset, inst.PaddingTop.Offset, inst.PaddingRight.Offset, inst.PaddingBottom.Offset }
	elseif inst.ClassName == "UIScale" then
		out.us = inst.Scale
	end
	for _, kid in inst:GetChildren() do
		local k = node(kid)
		if k then
			table.insert(out.k, k)
		end
	end
	return out
end

function Dump.gui(root)
	return node(root)
end

-- Все видимые детали мира плюс камера
function Dump.world(Engine)
	local parts = {}
	local camera = Engine.workspace.CurrentCamera
	local function visit(inst)
		if inst:IsA("BasePart") and inst.ClassName ~= "Terrain" then
			local alpha = 1 - (1 - inst.Transparency) * (1 - (inst.LocalTransparencyModifier or 0))
			if alpha < 0.98 and inst.CFrame.Y > -1000 then
				local m = { inst.CFrame:GetComponents() }
				local s, c = inst.Size, rgb(inst.Color)
				table.insert(parts, { { s.X, s.Y, s.Z }, m, c[1] * 65536 + c[2] * 256 + c[3], if inst.ClassName == "Part" and en(inst.Shape, "Block") == "Cylinder" then 1 else 0, alpha, en(inst.Material, "Plastic") })
			end
		end
		for _, kid in inst:GetChildren() do
			visit(kid)
		end
	end
	local motors = {}
	for _, d in Engine.workspace:GetDescendants() do
		if d.ClassName == "Motor6D" then
			table.insert(motors, d)
		end
	end
	for _ = 1, 4 do
		for _, d in motors do
			d.Part1.CFrame = d.Part0.CFrame * d.C0 * d.Transform * d.C1:Inverse()
		end
	end
	for _, d in Engine.workspace:GetDescendants() do
		if d.ClassName == "Weld" and d.Part0 and d.Part1 then
			d.Part1.CFrame = d.Part0.CFrame * d.C0
		end
	end
	visit(Engine.workspace)
	return { cam = { camera.CFrame:GetComponents() }, fov = camera.FieldOfView, parts = parts }
end

return Dump
