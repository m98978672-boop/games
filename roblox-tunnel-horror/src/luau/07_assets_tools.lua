
	---------------------------------------------------------------------------
	-- 14. REPLICATEDSTORAGE / Assets — метки на стенах, инструменты, подборы
	--     (шаблоны стоят в ряд у точки STAGE — позиция в хранилище не важна)
	---------------------------------------------------------------------------
	local STAGE = V(-178, 0, -62)
	local INK = rgb(62, 40, 24)
	local MAP_BOUNDS = { X0 = 14, X1 = 396, Z0 = -106, Z1 = 162 }

	-- drawTunnelMap: рисует схему туннелей из Frame'ов по реальным координатам графа.
	-- Используется и в SurfaceGui инструмента OldPaperMap, и в HUD (OldMapOverlay).
	local function drawTunnelMap(parent)
		local W, H = MAP_BOUNDS.X1 - MAP_BOUNDS.X0, MAP_BOUNDS.Z1 - MAP_BOUNDS.Z0
		local function u(x)
			return (x - MAP_BOUNDS.X0) / W
		end
		local function v(z)
			return (z - MAP_BOUNDS.Z0) / H
		end
		local root = make("Frame", { Name = "TunnelScheme", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, BorderSizePixel = 0 }, parent)

		for _, c in ipairs(CORRIDORS) do
			local x0, x1 = math.min(c.a.X, c.b.X), math.max(c.a.X, c.b.X)
			local z0, z1 = math.min(c.a.Z, c.b.Z), math.max(c.a.Z, c.b.Z)
			local th = c.crawl and 2.4 or 4.6
			local pos, size
			if (x1 - x0) > (z1 - z0) then
				pos, size = UDim2.fromScale(u(x0), v(c.a.Z - th / 2)), UDim2.fromScale((x1 - x0) / W, th / H)
			else
				pos, size = UDim2.fromScale(u(c.a.X - th / 2), v(z0)), UDim2.fromScale(th / W, (z1 - z0) / H)
			end
			local line = make("Frame", {
				Name = "Line_" .. c.name, Position = pos, Size = size, BorderSizePixel = 0,
				BackgroundColor3 = c.flooded and rgb(58, 86, 100) or INK,
				BackgroundTransparency = c.crawl and 0.4 or 0.15,
				Visible = not (c.hidden and c.flooded), -- потайной лаз к алтарю на карте не показан
			}, root)
			attrs(line, { Crawl = c.crawl, Flooded = c.flooded, Hidden = c.hidden })
		end

		for _, n in ipairs(NODE_ORDER) do
			local isRoom = n.kind == "Room"
			local box = make("Frame", {
				Name = "Node_" .. n.name,
				Position = UDim2.fromScale(u(n.c.X - n.sx / 2 - 1), v(n.c.Z - n.sz / 2 - 1)),
				Size = UDim2.fromScale((n.sx + 2) / W, (n.sz + 2) / H),
				BackgroundColor3 = isRoom and C.PaperOld or INK,
				BackgroundTransparency = isRoom and 0.25 or 0.1,
				BorderSizePixel = 0,
				Visible = n.name ~= "SecretAltarRoom",
			}, root)
			if isRoom then
				make("UIStroke", { Color = INK, Thickness = 2 }, box)
			end
		end

		local function mark(name, x, z, text, size, color)
			return make("TextLabel", {
				Name = name, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(u(x), v(z)), Size = UDim2.fromScale(size, size * 0.5),
				BackgroundTransparency = 1, Text = text, TextColor3 = color or INK, TextScaled = true, Font = Enum.Font.PermanentMarker,
			}, root)
		end
		mark("Label_HQ", 114, 44, "ШТАБ", 0.07)
		mark("Label_Storage", 118, -40, "СКЛАД", 0.07)
		mark("Label_Medbay", 160, -84, "ЛАЗАРЕТ", 0.06)
		mark("Label_Torture", 70, 90, "? ? ?", 0.05, C.Blood)
		mark("Label_Deep", 262, 0, "ОПОРА", 0.07)
		mark("Label_Water", 244, 114, "~ ВОДА ~", 0.11, rgb(50, 80, 96))
		for i, t in ipairs(TRAP_PLAN) do
			local s = mark("Danger_" .. i, t.pos.X + 7, t.pos.Z - 6, t.kind == "Tripwire" and "✖" or "☠", 0.075, C.Blood)
			attrs(s, { TrapName = t.name })
		end
		local here = mark("YouAreHere", 58, -20, "● ВЫ ЗДЕСЬ", 0.13, C.Red)
		attrs(here, { TracksPlayer = true, EnglishText = "YOU ARE HERE" })
		tag(here, "MapYouAreHere")
		local ring = make("Frame", { Name = "ExitTrue_Ring", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(u(378), v(100)), Size = UDim2.fromScale(0.07, 0.1), BackgroundTransparency = 1, BorderSizePixel = 0 }, root)
		make("UICorner", { CornerRadius = UDim.new(1, 0) }, ring)
		make("UIStroke", { Color = rgb(30, 96, 44), Thickness = 3 }, ring)
		mark("ExitTrue_Mark", 372, 82, "ВЫХОД ✔", 0.11, rgb(30, 96, 44))
		mark("ExitFalse_Mark", 356, 150, "✖ ЛОВУШКА", 0.1, C.Blood)
		mark("Compass", 40, 140, "С ↑", 0.08)
		mark("Title", 290, -90, "SO DO DIA DAO — CU CHI", 0.36)
		for i, s in ipairs({ { 0.22, 0.7, 0.16 }, { 0.72, 0.18, 0.12 }, { 0.55, 0.82, 0.09 } }) do
			local stain = make("Frame", { Name = "Stain_" .. i, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(s[1], s[2]), Size = UDim2.fromScale(s[3], s[3] * 1.3), BackgroundColor3 = rgb(110, 76, 40), BackgroundTransparency = 0.82, BorderSizePixel = 0 }, root)
			make("UICorner", { CornerRadius = UDim.new(1, 0) }, stain)
		end
		make("Frame", { Name = "Fold_V", Position = UDim2.fromScale(0.5, 0), Size = UDim2.new(0, 2, 1, 0), BackgroundColor3 = rgb(96, 70, 40), BackgroundTransparency = 0.6, BorderSizePixel = 0 }, root)
		make("Frame", { Name = "Fold_H", Position = UDim2.fromScale(0, 0.5), Size = UDim2.new(1, 0, 0, 2), BackgroundColor3 = rgb(96, 70, 40), BackgroundTransparency = 0.6, BorderSizePixel = 0 }, root)
		return root
	end

	do
		-- 14.1 WallMarks -----------------------------------------------------------
		local wallMarks = folder("WallMarks", Assets)
		local function buildMark(name, markType, symbol, color, pos)
			local p = block(wallMarks, name, V(2.4, 2.4, 0.05), CFrame.new(pos), C.White, M.SmoothPlastic, { Transparency = 1, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false })
			local gui = make("SurfaceGui", { Name = "MarkGui", Face = Enum.NormalId.Front, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, PixelsPerStud = 50, LightInfluence = 1 }, p)
			make("TextLabel", { Name = "Symbol", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Text = symbol, TextColor3 = color, TextTransparency = 0.1, TextScaled = true, Font = Enum.Font.PermanentMarker }, gui)
			make("ImageLabel", { Name = "Icon", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Image = "", ImageColor3 = color, Visible = false }, gui)
			tag(p, "WallMark")
			attrs(p, { MarkType = markType, OwnerUserId = 0, IsTemplate = true })
			return p
		end
		buildMark("WallMarkTemplate", "Arrow", "➔", C.White, STAGE + V(15, 3.5, 0))
		buildMark("WallMark_Cross", "Cross", "✖", C.Red, STAGE + V(18, 3.5, 0))
		buildMark("WallMark_Skull", "Skull", "☠", C.White, STAGE + V(21, 3.5, 0))
		buildMark("WallMark_Safe", "Safe", "✔", C.Green, STAGE + V(24, 3.5, 0))
		buildMark("WallMark_Exit", "Exit", "EXIT", C.Yellow, STAGE + V(27, 3.5, 0))

		local util = make("ModuleScript", { Name = "WallMarkUtil" }, wallMarks)
		util.Source = [==[
-- WallMarkUtil — постановка метки ровно по нормали поверхности (после Raycast).
local WallMarkUtil = {}

-- CFrame плашки: грань Front (-Z) смотрит ОТ стены, плашка отодвинута на offset.
function WallMarkUtil.GetMarkCFrame(hitPosition, hitNormal, offset)
	offset = offset or 0.03
	local pos = hitPosition + hitNormal * offset
	local up = Vector3.new(0, 1, 0)
	if math.abs(hitNormal.Y) > 0.95 then
		up = Vector3.new(0, 0, -1) -- пол / потолок
	end
	return CFrame.lookAt(pos, pos + hitNormal, up)
end

-- Сервер: клонирует шаблон, ставит по результату Raycast и возвращает метку.
function WallMarkUtil.PlaceMark(template, raycastResult, markType, symbol, parent, ownerUserId)
	local mark = template:Clone()
	mark.Name = "WallMark_" .. markType
	mark.CFrame = WallMarkUtil.GetMarkCFrame(raycastResult.Position, raycastResult.Normal)
	mark:SetAttribute("MarkType", markType)
	mark:SetAttribute("OwnerUserId", ownerUserId or 0)
	mark:SetAttribute("IsTemplate", false)
	mark.MarkGui.Symbol.Text = symbol
	mark.Parent = parent
	return mark
end

return WallMarkUtil
]==]

		-- 14.2 Tools ---------------------------------------------------------------
		local tools = folder("Tools", Assets)
		local function toolPart(tool, name, size, cf, color, material)
			return block(tool, name, size, cf, color, material, { CanCollide = false, Massless = true })
		end

		-- Pistol: старый M1911, ровно 7 патронов
		do
			local tool = make("Tool", { Name = "Pistol", RequiresHandle = true, CanBeDropped = false, ToolTip = "Старый пистолет — 7 патронов", Grip = CFrame.new(0, -0.1, 0.1) }, tools)
			local cf = CFrame.new(STAGE + V(0, 3.5, 0))
			local handle = block(tool, "Handle", V(0.32, 1, 0.48), cf * at(0, -0.4, 0.3) * CFrame.Angles(math.rad(-10), 0, 0), C.MetalDark, M.Metal)
			toolPart(tool, "GripPanel_L", V(0.05, 0.8, 0.4), handle.CFrame * at(-0.18, 0, 0), C.WoodDark, M.Wood)
			toolPart(tool, "GripPanel_R", V(0.05, 0.8, 0.4), handle.CFrame * at(0.18, 0, 0), C.WoodDark, M.Wood)
			toolPart(tool, "Frame", V(0.3, 0.3, 1.5), cf * at(0, 0.2, -0.2), C.MetalDark, M.Metal)
			toolPart(tool, "Slide", V(0.34, 0.34, 1.7), cf * at(0, 0.5, -0.2), C.Metal, M.Metal)
			cylZ(tool, "Barrel", 0.5, 0.2, cf * at(0, 0.48, -1.2), C.Black, M.Metal, { CanCollide = false, Massless = true })
			toolPart(tool, "FrontSight", V(0.06, 0.1, 0.12), cf * at(0, 0.72, -0.95), C.Black, M.Metal)
			toolPart(tool, "RearSight", V(0.22, 0.1, 0.1), cf * at(0, 0.72, 0.55), C.Black, M.Metal)
			toolPart(tool, "Hammer", V(0.1, 0.22, 0.14), cf * at(0, 0.62, 0.72), C.MetalDark, M.Metal)
			toolPart(tool, "Trigger", V(0.06, 0.22, 0.08), cf * at(0, -0.02, -0.2), C.Black, M.Metal)
			toolPart(tool, "TriggerGuard", V(0.08, 0.06, 0.5), cf * at(0, -0.16, -0.28), C.MetalDark, M.Metal)
			toolPart(tool, "TriggerGuard_Front", V(0.08, 0.22, 0.06), cf * at(0, -0.05, -0.5), C.MetalDark, M.Metal)
			toolPart(tool, "MagazineBase", V(0.3, 0.08, 0.52), handle.CFrame * at(0, -0.54, 0), C.Black, M.Metal)
			local muzzle = make("Attachment", { Name = "MuzzleAttachment", CFrame = handle.CFrame:Inverse() * (cf * at(0, 0.48, -1.5)) }, handle)
			make("PointLight", { Name = "MuzzleFlashLight", Enabled = false, Color = rgb(255, 200, 120), Range = 12, Brightness = 6 }, muzzle)
			make("ParticleEmitter", { Name = "MuzzleFlash", Enabled = false, Rate = 0, Lifetime = NumberRange.new(0.04, 0.09), Speed = NumberRange.new(8, 14), Size = NumberSequence.new(0.7, 0.1), Color = ColorSequence.new(rgb(255, 230, 150), rgb(255, 120, 40)), LightEmission = 1, SpreadAngle = Vector2.new(18, 18) }, muzzle)
			make("ParticleEmitter", { Name = "MuzzleSmoke", Enabled = false, Rate = 0, Lifetime = NumberRange.new(0.6, 1.2), Speed = NumberRange.new(1, 3), Size = NumberSequence.new(0.3, 1.4), Transparency = NumberSequence.new(0.5, 1), Color = ColorSequence.new(rgb(160, 160, 160)), SpreadAngle = Vector2.new(25, 25) }, muzzle)
			attrs(tool, { Ammo = 7, MaxAmmo = 7, Damage = 50, FireCooldown = 0.45, Range = 180, FireSound = "Pistol_Fire", EmptySound = "Pistol_EmptyClick" })
			tag(tool, "Tool_Pistol", "StarterGear")
			weldModel(tool, handle, "Dynamic")
		end

		-- Flashlight: быстро садится, мерцает перед разрядом
		do
			local tool = make("Tool", { Name = "Flashlight", RequiresHandle = true, CanBeDropped = false, ToolTip = "Фонарик — батарея садится быстро" }, tools)
			local cf = CFrame.new(STAGE + V(3.5, 3.5, 0))
			local handle = block(tool, "Handle", V(0.3, 0.3, 1.4), cf, C.Black, M.Metal)
			cylZ(tool, "Body", 1.6, 0.5, cf, C.OliveDark, M.Metal, { CanCollide = false, Massless = true })
			cylZ(tool, "Head", 0.5, 0.8, cf * at(0, 0, -1), C.Olive, M.Metal, { CanCollide = false, Massless = true })
			cylZ(tool, "Lens", 0.06, 0.66, cf * at(0, 0, -1.27), rgb(240, 236, 200), M.Glass, { CanCollide = false, Massless = true, Transparency = 0.2 })
			cylZ(tool, "TailCap", 0.15, 0.54, cf * at(0, 0, 0.86), C.MetalDark, M.Metal, { CanCollide = false, Massless = true })
			toolPart(tool, "Button", V(0.14, 0.08, 0.26), cf * at(0, 0.27, -0.3), C.Red, M.SmoothPlastic)
			local emitter = block(tool, "LightEmitter", V(0.2, 0.2, 0.2), cf * at(0, 0, -1.3), C.White, M.SmoothPlastic, { Transparency = 1, CanCollide = false, Massless = true })
			make("SpotLight", { Name = "Beam", Enabled = false, Face = Enum.NormalId.Front, Color = rgb(255, 236, 190), Range = 42, Angle = 58, Brightness = 2.2, Shadows = true }, emitter)
			make("PointLight", { Name = "Spill", Enabled = false, Color = rgb(255, 236, 190), Range = 6, Brightness = 0.5 }, emitter)
			attrs(tool, { Battery = 100, MaxBattery = 100, IsOn = false, DrainPerSecond = 1.35, FlickerBelow = 20, ClickSound = "Flashlight_Click" })
			tag(tool, "Tool_Flashlight", "StarterGear")
			weldModel(tool, handle, "Dynamic")
		end

		-- ChalkMarker: уголь/мел для меток на стенах
		do
			local tool = make("Tool", { Name = "ChalkMarker", RequiresHandle = true, CanBeDropped = false, ToolTip = "Уголь — [G] оставить метку на стене" }, tools)
			local cf = CFrame.new(STAGE + V(6.5, 3.5, 0))
			local handle = block(tool, "Handle", V(0.28, 0.28, 1), cf, C.White, M.Sand)
			toolPart(tool, "PaperWrap", V(0.31, 0.31, 0.4), cf * at(0, 0, 0.25), C.PaperOld, M.Fabric)
			toolPart(tool, "CharcoalTip", V(0.24, 0.24, 0.2), cf * at(0, 0, -0.58), C.Black, M.Slate)
			make("Attachment", { Name = "TipAttachment", CFrame = CFrame.new(0, 0, -0.7) }, handle)
			attrs(tool, { MarkTypes = "Arrow,Cross,Skull,Safe", SelectedMark = "Arrow", UsesLeft = 12, MaxUses = 12, Cooldown = 1.5, MaxDistance = 10, DrawSound = "Chalk_Draw" })
			tag(tool, "Tool_ChalkMarker", "StarterGear")
			weldModel(tool, handle, "Dynamic")
		end

		-- OldPaperMap: выдаётся после подбора OldPaperMap_Pickup
		do
			local tool = make("Tool", { Name = "OldPaperMap", RequiresHandle = true, CanBeDropped = false, ToolTip = "Старая карта туннелей — [M]" }, tools)
			local cf = CFrame.new(STAGE + V(10.5, 3.5, 0))
			local handle = block(tool, "Handle", V(2.6, 1.9, 0.05), cf, C.PaperOld, M.Fabric)
			cylY(tool, "RolledEdge_L", 1.9, 0.16, cf * at(-1.32, 0, 0), C.Paper, M.Fabric, { CanCollide = false, Massless = true })
			cylY(tool, "RolledEdge_R", 1.9, 0.16, cf * at(1.32, 0, 0), C.Paper, M.Fabric, { CanCollide = false, Massless = true })
			toolPart(tool, "TornCorner", V(0.5, 0.4, 0.06), cf * at(1.05, 0.75, 0) * CFrame.Angles(0, 0, math.rad(40)), rgb(150, 124, 76), M.Fabric)
			local gui = make("SurfaceGui", { Name = "MapGui", Face = Enum.NormalId.Front, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, PixelsPerStud = 200, LightInfluence = 0.6 }, handle)
			local paper = make("Frame", { Name = "Paper", Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.PaperOld, BorderSizePixel = 0 }, gui)
			drawTunnelMap(paper)
			attrs(tool, { RequiresPickup = "OldPaperMap_Pickup", ShowsTrueExit = true, UnfoldSound = "Map_Unfold" })
			tag(tool, "Tool_OldPaperMap")
			weldModel(tool, handle, "Dynamic")
		end

		-- 14.3 Pickups (шаблоны) -----------------------------------------------------
		local pickups = folder("Pickups", Assets)
		local templates = {
			buildAmmoBox(pickups, CFrame.new(STAGE + V(31, 3, 0)), "AmmoBox"),
			buildBattery(pickups, CFrame.new(STAGE + V(34, 3, 0)), "BatteryPickup"),
			buildOldMapPickup(pickups, CFrame.new(STAGE + V(37.5, 3, 0)), "OldPaperMap_Pickup"),
			buildMedkit(pickups, CFrame.new(STAGE + V(40.5, 3, 0))),
		}
		for _, t in ipairs(templates) do
			t:SetAttribute("IsTemplate", true)
		end
	end
