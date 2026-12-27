
	---------------------------------------------------------------------------
	-- 9. WORKSPACE / Map_Underwater — затопленный зал, воздушный карман, алтарь
	---------------------------------------------------------------------------
	local function enemySpawn(parent, name, pos, enemyType, extra)
		local p = block(parent, name, V(2.4, 0.3, 2.4), CFrame.new(pos), enemyType == "Monster_TunnelHorror" and C.Purple or C.Red, M.Neon, { Transparency = 0.55, CanCollide = false, CanQuery = false })
		tag(p, "EnemySpawn")
		attrs(p, { EnemyType = enemyType, Ambush = false, Active = true })
		if extra then
			attrs(p, extra)
		end
		return p
	end

	do
		local uw = MapUnderwater
		local FY, WY = FLOOD_Y, WATER_Y

		-- потолок затопленного зала с вырезом под воздушный карман (x 240..252)
		local ceilModel = make("Model", { Name = "FloodedHall_Ceiling" }, uw)
		local cw = block(ceilModel, "Ceiling_West", V(32, WALL_T, 12), at(222, WY + 1, 100), C.DirtCeil, M.Ground)
		local ce = block(ceilModel, "Ceiling_East", V(28, WALL_T, 12), at(268, WY + 1, 100), C.DirtCeil, M.Ground)
		cw:SetAttribute("Surface", "Ceiling")
		ce:SetAttribute("Surface", "Ceiling")
		weldModel(ceilModel, cw, "Static")

		local pocket = make("Model", { Name = "AirPocket" }, uw)
		local pw = block(pocket, "Pocket_Wall_W", V(WALL_T, 6, 8), at(239, WY + 3, 100), C.DirtWall, M.Ground)
		block(pocket, "Pocket_Wall_E", V(WALL_T, 6, 8), at(253, WY + 3, 100), C.DirtWall, M.Ground)
		block(pocket, "Pocket_Wall_N", V(16, 6, WALL_T), at(246, WY + 3, 95), C.DirtWall, M.Ground)
		block(pocket, "Pocket_Wall_S", V(16, 6, WALL_T), at(246, WY + 3, 105), C.DirtWall, M.Ground)
		local ptop = block(pocket, "Pocket_Top", V(16, WALL_T, 12), at(246, WY + 7, 100), C.DirtCeil, M.Ground)
		ptop:SetAttribute("Surface", "Ceiling")
		for i = 1, 5 do
			block(pocket, "Root_" .. i, V(0.2, 1.5 + rnd(i) * 2, 0.2), at(241 + i * 1.8, WY + 6 - (0.75 + rnd(i)), 97 + rnd(i * 3) * 6), C.WoodDark, M.Wood, { CanCollide = false })
		end
		local airZone = zone(pocket, "AirPocketZone", V(12, 6, 8), at(246, WY + 3, 100))
		tag(airZone, "AirPocket")
		attrs(airZone, { OxygenRefill = true, RefillPerSecond = 30 })
		tag(pocket, "AirPocketModel")
		weldModel(pocket, pw, "Static")
		lantern(uw, "Lantern_AirPocket", V(246, WY + 4.6, 100), 13, 0.5, rgb(170, 220, 200))

		-- реальная вода Terrain + объёмы-маркеры для скриптов кислорода
		local waterFolder = folder("WaterVolumes", uw)
		local function fillWater(name, cx, cz, sx, sz)
			local cf = at(cx, (FY + WY) / 2, cz)
			local size = V(sx, WY - FY, sz)
			Terrain:FillBlock(cf, size, Enum.Material.Water)
			local vol = zone(waterFolder, name, size, cf)
			tag(vol, "WaterVolume")
			attrs(vol, { SurfaceY = WY, FloorY = FY, DrainsOxygen = true })
		end
		fillWater("Water_FloodedHall", 244, 100, 72, 8)
		fillWater("Water_SlopeDown", 212, 84, 8, 24)
		fillWater("Water_SlopeUp", 292, 100, 24, 8)
		fillWater("Water_SecretCrawl", 268, 114, 8, 20)

		-- подводные препятствия
		local obstacles = folder("Obstacles", uw)
		crate(obstacles, "SunkenCrate_1", V(222, FY, 98.2), V(3, 2.4, 3), 20, C.WoodDark)
		crate(obstacles, "SunkenCrate_2", V(264.5, FY, 102.2), V(3, 2.6, 3), -8, C.WoodDark)
		beamBetween(obstacles, "CollapsedBeam_1", V(229, FY, 96.8), V(233, WY - 0.4, 103.4), 0.8, C.WoodDark, M.Wood)
		beamBetween(obstacles, "CollapsedBeam_2", V(256, FY, 103.2), V(259, WY - 0.4, 96.6), 0.8, C.WoodDark, M.Wood)
		beamBetween(obstacles, "CollapsedBeam_3", V(274, FY + 3.5, 96.4), V(277, FY + 3.5, 103.6), 0.8, C.Wood, M.Wood)
		for i = 1, 5 do
			rock(obstacles, "Boulder_" .. i, V(214 + i * 11.5, FY + 0.8, 97.5 + rnd(i * 4) * 5), V(2 + rnd(i) * 1.5, 1.6 + rnd(i + 1), 2 + rnd(i + 2) * 1.5), 1200 + i)
		end
		for i = 1, 8 do
			block(obstacles, "HangingRoot_" .. i, V(0.2, 1.5 + rnd(i * 2) * 2.5, 0.2), at(212 + i * 8 + rnd(i) * 3, WY - 1.2 - rnd(i * 2), 97 + rnd(i * 6) * 6), C.WoodDark, M.Wood, { CanCollide = false })
		end
		local ghost = block(obstacles, "GhostSpawnPoint", V(1, 1, 1), at(236, FY + 4, 100), C.White, M.Neon, { Transparency = 0.7, CanCollide = false, CanQuery = false })
		tag(ghost, "GhostSpawn")
		attrs(ghost, { ScareLink = "Scare_UnderwaterGhost" })

		-- потайной проход: гнилые доски закрывают лаз в южной стене под водой
		local secret = block(uw, "SecretDoor_RottenPlanks", V(CRAWL_W + 0.5, CRAWL_H + 0.3, 0.5), at(268, FY + CRAWL_H / 2, 104.3), rgb(54, 44, 32), M.WoodPlanks)
		tag(secret, "SecretDoor", "Shootable")
		attrs(secret, { Breakable = true, HitsToBreak = 1, LeadsTo = "SecretAltarRoom", HintNote = 3 })

		-- SecretAltarRoom: алтарь и CursedHeart (Концовка 3)
		local ay = -36
		local altar = folder("SecretAltarRoom_Props", uw)
		local altarModel = make("Model", { Name = "Altar" }, altar)
		local base = block(altarModel, "Base", V(6, 2.2, 3.6), at(268, ay + 1.1, 146), C.Stone, M.Slate)
		block(altarModel, "Slab", V(7.2, 0.4, 4.2), at(268, ay + 2.4, 146), C.ConcreteDark, M.Slate)
		block(altarModel, "Idol_L", V(1.4, 5, 1.4), at(262.5, ay + 2.5, 148), C.Stone, M.Slate)
		block(altarModel, "Idol_R", V(1.4, 5, 1.4), at(273.5, ay + 2.5, 148), C.Stone, M.Slate)
		tag(altarModel, "Altar")
		weldModel(altarModel, base, "Prop")

		local heart = make("Model", { Name = "CursedHeart" }, altar)
		local hp = V(268, ay + 4.3, 146)
		local core = block(heart, "HeartCore", V(1.7, 2, 1.4), CFrame.new(hp) * CFrame.Angles(0, 0, math.rad(12)), C.Blood, M.Neon)
		make("SpecialMesh", { Name = "Mesh", MeshType = Enum.MeshType.Sphere, Scale = V(1, 1, 1) }, core)
		cylY(heart, "Artery_1", 0.9, 0.3, CFrame.new(hp + V(-0.3, 1.1, 0)) * CFrame.Angles(0, 0, math.rad(20)), rgb(70, 12, 12), M.SmoothPlastic, { CanCollide = false })
		cylY(heart, "Artery_2", 0.7, 0.25, CFrame.new(hp + V(0.4, 1.05, 0.1)) * CFrame.Angles(0, 0, math.rad(-25)), rgb(70, 12, 12), M.SmoothPlastic, { CanCollide = false })
		local hitbox = block(heart, "Hitbox", V(2.6, 3, 2.4), CFrame.new(hp), C.Red, M.ForceField, { Transparency = 1, CanCollide = false })
		light(core, "PointLight", rgb(255, 40, 30), 16, 1.2)
		make("ParticleEmitter", { Name = "BloodMist", Rate = 8, Lifetime = NumberRange.new(1.5, 3), Speed = NumberRange.new(0.2, 0.8), Size = NumberSequence.new(0.6, 1.6), Transparency = NumberSequence.new(0.4, 1), Color = ColorSequence.new(rgb(120, 10, 10), rgb(20, 0, 0)), SpreadAngle = Vector2.new(180, 180) }, core)
		tag(heart, "CursedHeart", "QuestTarget", "Shootable")
		tag(hitbox, "ShootableHitbox")
		attrs(heart, { RequiresNotes = 3, Destroyed = false, EndingLink = 3, PulsePeriod = 1.1, InvulnerableWithoutNotes = true })
		weldModel(heart, core, "Prop")
		for i, c in ipairs({ { 259, 131 }, { 277, 131 }, { 277, 149 }, { 259, 149 } }) do
			beamBetween(altar, "HeartChain_" .. i, hp + V(0, 0.4, 0), V(c[1], ay + 7.8, c[2]), 0.14, C.MetalDark, M.CorrodedMetal, { CanCollide = false })
		end
		cylY(altar, "RitualCircle_Outer", 0.05, 13, at(268, ay + 0.03, 140), C.Blood, M.SmoothPlastic, { CanCollide = false })
		cylY(altar, "RitualCircle_Inner", 0.06, 10.5, at(268, ay + 0.035, 140), C.ConcreteDark, M.Slate, { CanCollide = false })
		for i = 1, 6 do
			local a = i / 6 * math.pi * 2
			local cx, cz = 268 + math.cos(a) * 6, 140 + math.sin(a) * 6
			cylY(altar, "Candle_" .. i, 0.9, 0.3, at(cx, ay + 0.45, cz), C.Bone, M.SmoothPlastic, { CanCollide = false })
			local flame = ball(altar, "CandleFlame_" .. i, 0.3, at(cx, ay + 1.05, cz), rgb(255, 170, 70), M.Neon, { CanCollide = false })
			light(flame, "PointLight", rgb(255, 150, 70), 7, 0.7)
			tag(flame, "TunnelLamp")
			attrs(flame, { Flicker = true, BaseBrightness = 0.7 })
		end
		for i = 1, 5 do
			ball(altar, "Skull_" .. i, 1, at(263 + i * 1.7, ay + 3.1, 147.3), C.Bone, M.SmoothPlastic, { CanCollide = false })
		end
		local inscription = block(altar, "Inscription", V(12, 2.4, 0.2), at(268, ay + 6, 149.85), C.ConcreteDark, M.Slate, { CanCollide = false })
		surfaceText(inscription, Enum.NormalId.Front, "ТРИ ЗАПИСКИ — ТРИ УДАРА. ЗАТЕМ СТРЕЛЯЙ.", { TextColor3 = C.Blood, PixelsPerStud = 24, Font = Enum.Font.PermanentMarker })
		tag(NODES.FloodedHall.model, "FloodedHall")
		attrs(NODES.FloodedHall.model, { RoomTitle = "Затопленный зал", WaterSurfaceY = WY, HasAirPocket = true })
		local altarNode = NODES.SecretAltarRoom
		tag(altarNode.model, "SecretAltarRoom")
		attrs(altarNode.model, { RoomTitle = "Тайный алтарь", QuestItems = "CursedHeart", Hidden = true })
	end

	---------------------------------------------------------------------------
	-- 10. ФИНАЛЬНАЯ РАЗВИЛКА, Exit_True / Exit_False, Map_Extraction, засада
	---------------------------------------------------------------------------
	do
		local exits = MapTunnels.Exits
		local y = TUNNEL_Y

		-- обманные указатели на развилке (правду показывает только старая карта)
		local signFalse = block(exits, "ForkSign_Bait", V(3.2, 1.6, 0.2), at(326.4, y + 4.6, 103.9), C.WoodPale, M.WoodPlanks, { CanCollide = false })
		surfaceText(signFalse, Enum.NormalId.Front, "LOI RA ↓\nВЫХОД", { TextColor3 = C.Black, PixelsPerStud = 30 })
		local signTrue = block(exits, "ForkSign_Warning", V(0.2, 1.6, 3.2), at(333.9, y + 4.6, 96.2), C.WoodDark, M.WoodPlanks, { CanCollide = false })
		surfaceText(signTrue, Enum.NormalId.Left, "✖ CAM VAO\nНЕ ВХОДИТЬ", { TextColor3 = C.Blood, PixelsPerStud = 30, Font = Enum.Font.PermanentMarker })
		tag(signFalse, "ForkSign")
		tag(signTrue, "ForkSign")
		attrs(NODES.J11_FinalFork.model, { RoomTitle = "Финальная развилка", TrueExit = "East", FalseExit = "South" })
		tag(NODES.J11_FinalFork.model, "FinalFork")

		local exitTrue = zone(exits, "Exit_True", V(8, 6, 8), at(378, 3, 100))
		tag(exitTrue, "ExitTrigger")
		attrs(exitTrue, { ExitType = "True", EndingIds = "1,4", LeadsTo = "Map_Extraction", ShownOnOldMap = true })
		local exitFalse = zone(exits, "Exit_False", V(8, 6, 8), at(330, 3, 148))
		tag(exitFalse, "ExitTrigger")
		attrs(exitFalse, { ExitType = "False", EndingIds = "5", LeadsTo = "AmbushClearing", ScareSound = "Scare_Ending5Stinger" })
		lantern(exits, "BaitLantern", V(330, -9, 145.6), 20, 1.1)
		block(exits, "Exit_True_LeafCover", V(8.6, 0.2, 8.6), at(378, 0.1, 100), C.LeafDark, M.LeafyGrass, { CanCollide = false, Transparency = 0.15 })

		-- Map_Extraction: поляна эвакуации ---------------------------------------
		local map = folder("Map_Extraction", Workspace)
		attrs(map, { MapRole = "Extraction" })
		buildGroundWithHole(map, "Ground", 424, 100, 100, 100, 4, 378, 100, 8, C.Grass, M.Grass)
		jungleRing(folder("Jungle", map), 428, 100, 45, 24, 2000, { 378, 100, 12 })
		local zoneAll = zone(map, "ExtractionZone", V(100, 30, 100), at(424, 15, 100))
		tag(zoneAll, "ExtractionZone")

		local lz = cylY(map, "LandingZone", 0.1, 30, at(438, 0.05, 100), C.Sand, M.Sand, { CanCollide = false })
		tag(lz, "LandingZone")

		-- рация для вызова вертолёта (Концовка 1)
		crate(map, "RadioCrate", V(392, 0, 86), V(3.4, 2.4, 3), 12, C.Olive)
		local radio = make("Model", { Name = "ExtractionRadio" }, map)
		local rcf = at(392, 2.4, 86) * yaw(12)
		local rbody = block(radio, "Body", V(2.4, 1.8, 1.2), rcf * at(0, 0.9, 0), C.OliveDark, M.Metal)
		block(radio, "Handset", V(0.4, 0.4, 1.4), rcf * at(0.6, 1.95, 0), C.Black, M.SmoothPlastic, { CanCollide = false })
		cylY(radio, "Antenna", 5, 0.1, rcf * at(-0.9, 4.3, 0), C.Metal, M.Metal, { CanCollide = false })
		local rled = block(radio, "SignalLED", V(0.2, 0.2, 0.06), rcf * at(-0.6, 1.3, -0.62), C.Green, M.Neon, { CanCollide = false })
		light(rled, "PointLight", C.Green, 5, 0.8)
		prompt(rbody, "Вызвать эвакуацию", "Рация PRC-25", 3, 9)
		tag(radio, "ExtractionRadio", "QuestTarget")
		attrs(radio, { RequiresItem = "Intel_Documents", EndingLink = 1, HelicopterETA = 30, Called = false })
		weldModel(radio, rbody, "Prop")

		-- дымовая зона
		local smoke = cylY(map, "SmokeZone", 0.2, 9, at(412, 0.1, 118), C.Purple, M.Neon, { Transparency = 0.6, CanCollide = false })
		make("ParticleEmitter", { Name = "SignalSmoke", Enabled = false, Rate = 30, Lifetime = NumberRange.new(4, 7), Speed = NumberRange.new(3, 6), Size = NumberSequence.new(2, 9), Transparency = NumberSequence.new(0.3, 1), Color = ColorSequence.new(rgb(170, 80, 200), rgb(90, 60, 110)), SpreadAngle = Vector2.new(14, 14) }, smoke)
		cylY(map, "SmokeGrenade", 0.8, 0.4, at(412, 0.4, 118), C.OliveDark, M.Metal, { CanCollide = false })
		tag(smoke, "SmokeZone")
		attrs(smoke, { Active = false, Color = "Purple" })

		-- вертолёт-плейсхолдер (UH-1). Локальная ось -Z — нос.
		local heli = make("Model", { Name = "Helicopter_UH1" }, map)
		local hc = at(438, 0, 100) * yaw(-90)
		local cabinFloor = block(heli, "CabinFloor", V(6, 0.5, 12), hc * at(0, 2.5, 0), C.OliveDark, M.Metal)
		block(heli, "CabinRoof", V(6, 0.5, 12), hc * at(0, 7.4, 0), C.Olive, M.Metal)
		block(heli, "CabinBack", V(6, 4.4, 0.5), hc * at(0, 4.95, 5.75), C.Olive, M.Metal)
		for i, s in ipairs(LEGS) do
			block(heli, "CabinPost_" .. i, V(0.5, 4.4, 0.5), hc * at(s[1] * 2.75, 4.95, s[2] * 2.2 - 1.6), C.Olive, M.Metal)
		end
		block(heli, "Nose", V(5.4, 2.6, 4), hc * at(0, 3.5, -7.6), C.Olive, M.Metal)
		block(heli, "Cockpit_Glass", V(5.2, 2.6, 3.4), hc * at(0, 6, -7.3), rgb(120, 150, 150), M.Glass, { Transparency = 0.5 })
		wedge(heli, "Nose_Tip", V(5.4, 2.6, 2.4), hc * at(0, 3.5, -10.8), C.OliveDark, M.Metal)
		block(heli, "TailBoom", V(1.6, 1.6, 15), hc * at(0, 6.2, 13.4), C.Olive, M.Metal)
		block(heli, "TailFin", V(0.4, 5, 3), hc * at(0, 8.6, 19.6), C.OliveDark, M.Metal)
		local tailRotor = block(heli, "TailRotor", V(0.2, 5.4, 0.6), hc * at(0.5, 9.4, 20), C.Black, M.Metal, { CanCollide = false })
		cylY(heli, "Mast", 2, 0.7, hc * at(0, 8.6, 0), C.MetalDark, M.Metal)
		local rotor = block(heli, "MainRotor", V(42, 0.2, 1.6), hc * at(0, 9.7, 0), C.Black, M.Metal, { CanCollide = false })
		for _, sx in ipairs({ -1, 1 }) do
			block(heli, "Skid", V(0.4, 0.4, 13), hc * at(sx * 3.1, 0.3, 0), C.MetalDark, M.Metal)
			block(heli, "SkidStrut", V(0.3, 2, 0.3), hc * at(sx * 3.1, 1.3, -3.2), C.MetalDark, M.Metal)
			block(heli, "SkidStrut", V(0.3, 2, 0.3), hc * at(sx * 3.1, 1.3, 3.2), C.MetalDark, M.Metal)
			block(heli, "DoorGunMount", V(0.3, 1.6, 0.3), hc * at(sx * 3.1, 3.5, 0.6), C.MetalDark, M.Metal)
		end
		for i, p in ipairs({ { -1.5, -4.6 }, { 1.5, -4.6 }, { -1.6, 0 }, { 1.6, 0 }, { -1.6, 3.2 }, { 1.6, 3.2 } }) do
			local seat = rawPart("Seat", heli, "Seat_" .. i, V(2, 0.6, 2), hc * at(p[1], 3.05, p[2]), C.Cloth, M.Fabric)
			tag(seat, "HeliSeat")
			attrs(seat, { IsPilotSeat = i <= 2 })
		end
		local leave = block(heli, "LeaveNowButton", V(0.9, 0.9, 0.4), hc * at(0, 4.9, -5.4), C.Red, M.Neon)
		prompt(leave, "Улететь немедленно", "Бросить напарников", 3, 7)
		tag(leave, "BetrayalButton", "QuestTarget")
		attrs(leave, { EndingLink = 4, RequiresTeammatesBelow = true })
		local board = zone(heli, "BoardZone", V(12, 7, 16), hc * at(0, 4.5, 0))
		tag(board, "HeliBoardZone")
		attrs(board, { Capacity = 4, EndingLink = 1 })
		local landing = block(heli, "LandingLight", V(0.8, 0.3, 0.8), hc * at(0, 2.1, -7), rgb(255, 244, 214), M.Neon, { CanCollide = false })
		light(landing, "SpotLight", rgb(255, 240, 210), 40, 2, { Face = Enum.NormalId.Bottom, Angle = 70 })
		tag(rotor, "MainRotor")
		tag(tailRotor, "TailRotor")
		attrs(rotor, { SpinSpeed = 14 })
		tag(heli, "Helicopter")
		attrs(heli, { State = "Hidden", ArrivalTime = 30, Capacity = 4 })
		weldModel(heli, cabinFloor, "Prop", { [rotor] = true, [tailRotor] = true })

		crate(map, "SupplyCrate_1", V(404, 0, 80), V(4, 3, 4), -15)
		crate(map, "SupplyCrate_2", V(409, 0, 78), V(3, 2.2, 3), 25, C.Olive)
		barrel(map, "FuelBarrel", V(400, 0, 122), C.Rust)
		local flare = ball(map, "SignalFlare", 0.6, at(424, 0.4, 84), rgb(255, 60, 40), M.Neon, { CanCollide = false })
		light(flare, "PointLight", rgb(255, 70, 50), 20, 1.3)
		tag(flare, "TunnelLamp")
		attrs(flare, { Flicker = true, BaseBrightness = 1.3 })

		-- засада у ложного выхода (Концовка 5) ------------------------------------
		local surface = Workspace:FindFirstChild("Map_Surface")
		local amb = folder("AmbushClearing", surface)
		buildGroundWithHole(amb, "Ground", 330, 160, 46, 46, 4, 330, 148, 8, C.Grass, M.Grass)
		for i = 1, 14 do
			local a = i / 14 * math.pi * 2
			local px, pz = 330 + math.cos(a) * 20, 161 + math.sin(a) * 20
			bamboo(amb, "BambooWall_" .. i, V(px, 0, pz), 3000 + i * 13)
		end
		enemySpawn(amb, "AmbushSpawn_1", V(318, 0.15, 166), "NPC_Vietcong", { Ambush = true, EndingLink = 5 })
		enemySpawn(amb, "AmbushSpawn_2", V(342, 0.15, 166), "NPC_Vietcong", { Ambush = true, EndingLink = 5 })
		enemySpawn(amb, "AmbushSpawn_3", V(330, 0.15, 174), "NPC_Vietcong", { Ambush = true, EndingLink = 5 })
		enemySpawn(amb, "AmbushSpawn_4", V(322, 0.15, 156), "NPC_Vietcong", { Ambush = true, EndingLink = 5 })
		local ambushZone = zone(amb, "Ending5_AmbushZone", V(44, 14, 44), at(330, 7, 160))
		tag(ambushZone, "AmbushZone")
		attrs(ambushZone, { EndingLink = 5, ScareSound = "Scare_Ending5Stinger" })
		local flood = block(amb, "AmbushFloodlight", V(1.6, 1.6, 0.6), CFrame.lookAt(V(330, 9, 178), V(330, 1, 150)), rgb(255, 244, 214), M.Neon)
		light(flood, "SpotLight", rgb(255, 244, 220), 50, 4, { Face = Enum.NormalId.Front, Angle = 50, Enabled = false })
		block(amb, "AmbushFloodlight_Pole", V(0.5, 9, 0.5), at(330, 4.5, 178.6), C.WoodDark, M.Wood)
		tag(flood, "AmbushLight")
		tag(amb, "AmbushClearing")
	end
