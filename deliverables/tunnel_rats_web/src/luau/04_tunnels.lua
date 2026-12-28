
	---------------------------------------------------------------------------
	-- 7. КОНСТРУКТОРЫ ПОДБОРОВ (используются и на карте, и как шаблоны в Assets)
	---------------------------------------------------------------------------
	local function beamBetween(parent, name, p, q, thickness, color, material, extra)
		return block(parent, name, V(thickness, thickness, (q - p).Magnitude), CFrame.lookAt((p + q) / 2, q), color, material, extra)
	end

	local function buildAmmoBox(parent, cf, name)
		local model = make("Model", { Name = name or "AmmoBox" }, parent)
		local box = block(model, "Box", V(1.2, 0.6, 0.8), cf * at(0, 0.3, 0), C.Olive, M.Metal)
		block(model, "Label", V(0.8, 0.02, 0.5), cf * at(0, 0.61, 0), C.Yellow, M.SmoothPlastic, { CanCollide = false })
		for i = 1, 3 do
			cylY(model, "Bullet_" .. i, 0.45, 0.16, cf * at(0.85, 0.225, -0.4 + i * 0.2), C.Yellow, M.Metal, { CanCollide = false })
		end
		prompt(box, "Подобрать патроны", "Патроны .45 ACP", 0.3, 7)
		tag(model, "Pickup", "AmmoPickup")
		attrs(model, { ItemId = "Ammo", Amount = 2, Respawns = false })
		weldModel(model, box, "Prop")
		return model
	end

	local function buildBattery(parent, cf, name)
		local model = make("Model", { Name = name or "BatteryPickup" }, parent)
		local cellA = cylX(model, "Cell_A", 1, 0.42, cf * at(0, 0.21, -0.25), C.Rust, M.Metal)
		cylX(model, "Cell_B", 1, 0.42, cf * at(0, 0.21, 0.25), C.Rust, M.Metal)
		cylX(model, "Cap_A", 0.12, 0.2, cf * at(0.56, 0.21, -0.25), C.Metal, M.Metal, { CanCollide = false })
		cylX(model, "Cap_B", 0.12, 0.2, cf * at(0.56, 0.21, 0.25), C.Metal, M.Metal, { CanCollide = false })
		prompt(cellA, "Подобрать батарейки", "Батарейки для фонаря", 0.3, 7)
		tag(model, "Pickup", "BatteryPickup")
		attrs(model, { ItemId = "Battery", Charge = 35, Respawns = false })
		weldModel(model, cellA, "Prop")
		return model
	end

	local function buildOldMapPickup(parent, cf, name)
		local model = make("Model", { Name = name or "OldPaperMap_Pickup" }, parent)
		local sheet = block(model, "Sheet", V(2.3, 0.04, 1.7), cf * at(0, 0.02, 0), C.PaperOld, M.Fabric)
		cylZ(model, "RolledEdge", 1.7, 0.3, cf * at(-1.2, 0.15, 0), C.Paper, M.Fabric, { CanCollide = false })
		block(model, "Crease", V(0.03, 0.045, 1.7), cf * at(0.3, 0.022, 0), rgb(120, 96, 60), M.Fabric, { CanCollide = false })
		block(model, "Stain", V(0.6, 0.045, 0.5), cf * at(0.7, 0.022, 0.4), rgb(140, 104, 62), M.Fabric, { CanCollide = false })
		surfaceText(sheet, Enum.NormalId.Top, "SO DO DIA DAO", { TextColor3 = rgb(70, 40, 24), PixelsPerStud = 40, Font = Enum.Font.PermanentMarker })
		prompt(sheet, "Взять старую карту", "Потрёпанная карта туннелей", 0.8, 8)
		tag(model, "Pickup", "MapPickup", "QuestItem")
		attrs(model, { ItemId = "OldPaperMap", GivesTool = "OldPaperMap", TeamItem = true, RevealsTrueExit = true })
		weldModel(model, sheet, "Prop")
		return model
	end

	local function buildRitualNote(parent, cf, index, text)
		local model = make("Model", { Name = "RitualNote_" .. index }, parent)
		local sheet = block(model, "Sheet", V(1.1, 0.03, 1.5), cf * at(0, 0.015, 0), C.Paper, M.Fabric)
		block(model, "BloodSigil", V(0.5, 0.035, 0.5), cf * at(0, 0.017, 0.3) * yaw(45), C.Blood, M.Fabric, { CanCollide = false })
		surfaceText(sheet, Enum.NormalId.Top, "☠ " .. index .. "/3", { TextColor3 = C.Blood, PixelsPerStud = 40, Font = Enum.Font.PermanentMarker })
		prompt(sheet, "Прочитать записку", "Записка ритуала " .. index .. "/3", 0.6, 7)
		tag(model, "Pickup", "RitualNote", "QuestItem")
		attrs(model, { ItemId = "RitualNote_" .. index, NoteIndex = index, NoteText = text, EndingLink = 3, TeamItem = true })
		weldModel(model, sheet, "Prop")
		return model
	end

	local function buildMedkit(parent, cf)
		local model = make("Model", { Name = "MedkitPickup" }, parent)
		local box = block(model, "Box", V(1.4, 0.7, 1), cf * at(0, 0.35, 0), C.White, M.Metal)
		block(model, "Cross_A", V(0.8, 0.02, 0.24), cf * at(0, 0.71, 0), C.Red, M.SmoothPlastic, { CanCollide = false })
		block(model, "Cross_B", V(0.24, 0.02, 0.8), cf * at(0, 0.71, 0), C.Red, M.SmoothPlastic, { CanCollide = false })
		prompt(box, "Взять аптечку", "Полевая аптечка", 0.5, 7)
		tag(model, "Pickup", "MedkitPickup")
		attrs(model, { ItemId = "Medkit", Heal = 50 })
		weldModel(model, box, "Prop")
		return model
	end

	local function lootSpawn(parent, name, pos, lootType, chance)
		local p = block(parent, name, V(0.8, 0.2, 0.8), CFrame.new(pos), lootType == "Ammo" and C.Yellow or C.Green, M.Neon, { Transparency = 0.7, CanCollide = false, CanQuery = false })
		tag(p, "LootSpawn")
		attrs(p, { LootType = lootType, Chance = chance })
		return p
	end

	---------------------------------------------------------------------------
	-- 8. WORKSPACE / Map_Tunnels (+ узлы Map_Underwater)
	---------------------------------------------------------------------------
	local MapTunnels = folder("Map_Tunnels", Workspace)
	local MapUnderwater = folder("Map_Underwater", Workspace)
	local TRAP_PLAN = {} -- { kind, name, pos, axis } — заполняется при прокладке коридоров
	do
		attrs(MapTunnels, { MapRole = "Tunnels", FloorY = TUNNEL_Y })
		attrs(MapUnderwater, { MapRole = "Underwater", FloorY = FLOOD_Y, WaterSurfaceY = WATER_Y })
		local junctions = folder("Junctions", MapTunnels)
		local corridors = folder("Corridors", MapTunnels)
		local rooms = folder("Rooms", MapTunnels)
		local exits = folder("Exits", MapTunnels)
		local passages = folder("Passages", MapUnderwater)

		-- 8.1 УЗЛЫ ГРАФА -------------------------------------------------------
		local E0 = cell("N_Entry", 30, 0, { noCeiling = true })
		local J1 = cell("J1_Crossroad", 70, 0)
		local J2 = cell("J2_NorthCorner", 70, -40)
		local J3 = cell("J3_MedJunction", 160, -40)
		local J4 = cell("J4_Crossroad", 160, 0)
		local J5 = cell("J5_HQJunction", 114, 0)
		local J6 = cell("J6_SouthJunction", 70, 44)
		local J7 = cell("J7_DeepJunction", 212, 0)
		local J9 = cell("J9_SouthCorner", 160, 44)
		local J10 = cell("J10_WaterGate", 212, 44)
		local J11 = cell("J11_FinalFork", 330, 100)
		local J12 = cell("J12_EscapeCorner", 330, 0)
		local XT = cell("N_ExitTrue", 378, 100, { noCeiling = true })
		local XF = cell("N_ExitFalse", 330, 148, { noCeiling = true })
		local HQ = declareNode("Room_HQ", "Room", V(114, TUNNEL_Y, 44), 30, 26, 9)
		local STO = declareNode("Room_Storage", "Room", V(118, TUNNEL_Y, -40), 28, 24, 9)
		local MED = declareNode("Room_Medbay", "Room", V(160, TUNNEL_Y, -84), 24, 22, 8)
		local TOR = declareNode("Room_Torture", "Room", V(70, TUNNEL_Y, 90), 24, 24, 8)
		local DEEP = declareNode("Room_DeepSector", "Room", V(262, TUNNEL_Y, 0), 32, 32, 12)
		local FLOOD = declareNode("FloodedHall", "Room", V(244, FLOOD_Y, 100), 72, 8, 8, { noCeiling = true, plain = true, floorColor = C.Mud })
		local ALTAR = declareNode("SecretAltarRoom", "Room", V(268, -36, 140), 20, 20, 8, { wallColor = C.Stone, wallMat = M.Slate, floorColor = C.ConcreteDark, floorMat = M.Slate, ceilColor = C.ConcreteDark })

		-- 8.2 СОЕДИНЕНИЯ: 6x6 — обычный коридор, crawl — лаз 3.5 x 3.2 ---------
		local function planTrap(kind, name, pa, pb, dist, axis)
			table.insert(TRAP_PLAN, { kind = kind, name = name, pos = pa + (pb - pa).Unit * dist, axis = axis })
		end
		local _, pa, pb
		connect(corridors, "C01_Entry_J1", E0, "E", J1, "W", { lamp = true })
		_, pa, pb = connect(corridors, "C02_J1_J5", J1, "E", J5, "W")
		planTrap("Tripwire", "Trap_Tripwire_1", pa, pb, 16, "X")
		connect(corridors, "C03_J5_J4", J5, "E", J4, "W", { lamp = true })
		connect(corridors, "C04_J1_J2_Crawl", J1, "N", J2, "S", { crawl = true })
		connect(corridors, "C05_J2_Storage", J2, "E", STO, "W")
		_, pa, pb = connect(corridors, "C06_Storage_J3", STO, "E", J3, "W")
		planTrap("Tripwire", "Trap_Tripwire_2", pa, pb, 10, "X")
		connect(corridors, "C07_J3_J4", J3, "S", J4, "N", { lamp = true })
		connect(corridors, "C08_J3_Medbay_Crawl", J3, "N", MED, "S", { crawl = true })
		_, pa, pb = connect(corridors, "C09_J1_J6", J1, "S", J6, "N", { gaps = { { at = 16, len = 6 } } })
		planTrap("PunjiPit", "Trap_PunjiPit_1", pa, pb, 16, "Z")
		connect(corridors, "C10_J6_HQ_Crawl", J6, "E", HQ, "W", { crawl = true })
		connect(corridors, "C11_J5_HQ", J5, "S", HQ, "N")
		_, pa, pb = connect(corridors, "C12_J6_Torture", J6, "S", TOR, "N", { gaps = { { at = 13, len = 4 } } })
		planTrap("SpiderHole", "Trap_SpiderHole_1", pa, pb, 13, "Z")
		connect(corridors, "C13_J4_J7_LongDark", J4, "E", J7, "W")
		connect(corridors, "C14_J4_J9_Crawl", J4, "S", J9, "N", { crawl = true })
		_, pa, pb = connect(corridors, "C15_J9_J10", J9, "E", J10, "W", { gaps = { { at = 20, len = 4 } } })
		planTrap("SpiderHole", "Trap_SpiderHole_2", pa, pb, 20, "X")
		_, pa, pb = connect(corridors, "C16_J7_J10", J7, "S", J10, "N", { gaps = { { at = 16, len = 6 } } })
		planTrap("PunjiPit", "Trap_PunjiPit_2", pa, pb, 16, "Z")
		connect(corridors, "C17_J7_Deep", J7, "E", DEEP, "W", { lamp = true })
		connect(corridors, "C18_Deep_J12_EscapeCrawl", DEEP, "E", J12, "W", { crawl = true, hidden = true })
		connect(corridors, "C19_J12_J11_EscapeRun", J12, "S", J11, "N", { hidden = true })
		connect(exits, "C20_J11_ExitTrue", J11, "E", XT, "W")
		connect(exits, "C21_J11_ExitFalse", J11, "S", XF, "N", { lamp = true }) -- свет-приманка у ложного выхода
		connect(passages, "U01_SlopeDown", J10, "S", FLOOD, "N", { flooded = true, noBeams = true })
		connect(passages, "U02_SlopeUp", FLOOD, "E", J11, "W", { flooded = true, noBeams = true })
		connect(passages, "U03_SecretCrawl", FLOOD, "S", ALTAR, "N", { crawl = true, lateral = 268, flooded = true, hidden = true })

		-- 8.3 ОБОЛОЧКИ УЗЛОВ (проёмы вырезаются по зарегистрированным дверям) ---
		for _, n in ipairs(NODE_ORDER) do
			local parent = junctions
			if n == FLOOD or n == ALTAR then
				parent = MapUnderwater
			elseif n == XT or n == XF then
				parent = exits
			elseif n.kind == "Room" then
				parent = rooms
			end
			buildRoom(parent, n)
		end
		buildShaft(junctions, "EntryShaft", E0, 0, "W")
		buildShaft(exits, "ExitShaft_True", XT, 0, "E")
		buildShaft(exits, "ExitShaft_False", XF, 0, "S")
		lantern(junctions, "Lantern_J1", V(70, TUNNEL_Y + 5.6, 0), 15, 0.8)
		lantern(junctions, "Lantern_J4", V(160, TUNNEL_Y + 5.6, 0), 15, 0.8)
		lantern(junctions, "Lantern_J10", V(212, TUNNEL_Y + 5.6, 44), 14, 0.6, rgb(160, 210, 200))

		local y = TUNNEL_Y

		-- 8.4 ШТАБ ВЬЕТНАМЦЕВ ---------------------------------------------------
		do
			local f = folder("Room_HQ_Props", rooms)
			local _, top = tableProp(f, "CommandTable", V(116, y, 46), 10, 5, 0)
			local docs = make("Model", { Name = "Intel_Documents" }, f)
			local docFolder = block(docs, "Folder", V(1.6, 0.12, 2.1), top * at(-2.5, 0.06, 0.2) * yaw(12), C.PaperOld, M.Fabric)
			block(docs, "Sheet", V(1.4, 0.03, 1.9), top * at(-2.4, 0.14, 0.25) * yaw(4), C.Paper, M.Fabric, { CanCollide = false })
			block(docs, "Stamp", V(0.5, 0.02, 0.3), top * at(-2.3, 0.165, 0.6) * yaw(4), C.Red, M.Fabric, { CanCollide = false })
			prompt(docFolder, "Забрать документы", "Разведданные", 1, 8)
			tag(docs, "QuestItem", "Pickup")
			attrs(docs, { ItemId = "Intel_Documents", EndingLink = 1, TeamItem = true })
			weldModel(docs, docFolder, "Prop")
			buildRitualNote(f, top * at(3, 0, -0.8) * yaw(-20), 1, "Они выкопали его из-под корней. Сердце всё ещё бьётся. Оно спит там, где кончается воздух.")
			chair(f, "Chair_1", V(113, y, 50.2), 0)
			chair(f, "Chair_2", V(119, y, 50.2), 0)
			chair(f, "Chair_3", V(116, y, 41.8), 180)

			local _, rtop = tableProp(f, "RadioTable", V(126, y, 38), 4, 3, 0)
			local radio = make("Model", { Name = "Radio_HQ" }, f)
			local rbody = block(radio, "Body", V(2.6, 1.6, 1.3), rtop * at(0, 0.8, 0), C.OliveDark, M.Metal)
			local dial = block(radio, "Dial", V(0.9, 0.5, 0.06), rtop * at(-0.5, 0.95, -0.68), C.Lamp, M.Neon, { CanCollide = false })
			light(dial, "PointLight", C.Lamp, 6, 0.6)
			block(radio, "Speaker", V(0.9, 0.9, 0.06), rtop * at(0.6, 0.85, -0.68), C.Black, M.Metal, { CanCollide = false })
			cylY(radio, "Antenna", 3, 0.1, rtop * at(1.1, 3.1, 0.3), C.Metal, M.Metal, { CanCollide = false })
			prompt(rbody, "Слушать эфир", "Трофейная рация", 0.5, 7)
			tag(radio, "Radio", "Interactable")
			attrs(radio, { RadioId = "HQ", PlaysSound = "Amb_Whisper" })
			weldModel(radio, rbody, "Prop")

			block(f, "WallMapBoard", V(11, 6, 0.3), at(114, y + 5, 56.8), C.WoodDark, M.WoodPlanks)
			local wallMap = block(f, "WallMapPaper", V(10, 5.2, 0.05), at(114, y + 5, 56.62), C.PaperOld, M.Fabric, { CanCollide = false })
			surfaceText(wallMap, Enum.NormalId.Front, "КАРТА ТУННЕЛЕЙ\n(фрагмент, восточная часть оторвана)", { TextColor3 = C.Black, PixelsPerStud = 24 })
			tag(wallMap, "WallMapBoard")
			attrs(wallMap, { HintExit = "East" })

			crate(f, "MapCrate", V(103, y, 53), V(3, 2.2, 3), 10)
			buildOldMapPickup(f, at(103, y + 2.2, 53) * yaw(30))
			cot(f, "Bunk", V(126.5, y, 52), 0)
			block(f, "Flag", V(6, 3.6, 0.1), at(105, y + 5.6, 31.15), C.Red, M.Fabric, { CanCollide = false })
			block(f, "Flag_Star", V(1.3, 1.3, 0.05), at(105, y + 5.6, 31.23) * CFrame.Angles(0, 0, math.rad(45)), C.Yellow, M.Fabric, { CanCollide = false })
			shelf(f, "Shelf", V(123, y, 32), 0, 6, 6, 11)
			lantern(f, "Lantern_HQ", V(114, y + 7.4, 44), 26, 1.1)
			lootSpawn(f, "LootSpawn_HQ_Battery", V(123, y + 2, 32), "Battery", 0.5)
			tag(HQ.model, "Room_HQ")
			attrs(HQ.model, { RoomTitle = "Штаб вьетнамцев", QuestItems = "Intel_Documents,OldPaperMap_Pickup,RitualNote_1" })
		end

		-- 8.5 СКЛАД --------------------------------------------------------------
		do
			local f = folder("Room_Storage_Props", rooms)
			shelf(f, "Shelf_1", V(110, y, -51), 0, 7, 7, 21)
			shelf(f, "Shelf_2", V(118, y, -51), 0, 7, 7, 37)
			shelf(f, "Shelf_3", V(126, y, -51), 0, 7, 7, 53)
			crate(f, "Crate_1", V(108, y, -31), V(4, 3, 4), 6)
			crate(f, "Crate_2", V(113, y, -30.5), V(3, 2.4, 3), -14, C.Olive)
			crate(f, "Crate_3", V(108.5, y + 3, -31), V(2.6, 2, 2.6), 30, C.Khaki)
			crate(f, "Crate_4", V(127, y, -31), V(4.5, 3, 4), -5, C.Olive)
			crate(f, "Crate_C4", V(121, y, -31.5), V(3.4, 2.4, 3), 4, C.OliveDark)
			barrel(f, "Barrel_1", V(130, y, -46))
			barrel(f, "Barrel_2", V(130, y, -49), C.Rust)

			local c4 = make("Model", { Name = "Explosives_C4" }, f)
			local cb = at(121, y + 2.4, -31.5) * yaw(15)
			local charge = block(c4, "Charge_1", V(1.6, 0.5, 0.9), cb * at(0, 0.25, 0), C.Khaki, M.SmoothPlastic)
			block(c4, "Charge_2", V(1.6, 0.5, 0.9), cb * at(0, 0.75, 0), C.Khaki, M.SmoothPlastic)
			block(c4, "Tape", V(0.4, 1.06, 0.95), cb * at(0, 0.5, 0), C.Black, M.Fabric, { CanCollide = false })
			block(c4, "Timer", V(0.7, 0.2, 0.5), cb * at(0.3, 1.1, 0), C.MetalDark, M.Metal, { CanCollide = false })
			local led = block(c4, "TimerLED", V(0.3, 0.06, 0.2), cb * at(0.3, 1.22, 0), C.Red, M.Neon, { CanCollide = false })
			light(led, "PointLight", C.Red, 6, 0.9)
			prompt(charge, "Взять C4", "Взрывчатка C4", 1, 8)
			tag(c4, "QuestItem", "Pickup")
			attrs(c4, { ItemId = "Explosives_C4", EndingLink = 2, TeamItem = true })
			weldModel(c4, charge, "Prop")

			buildAmmoBox(f, at(113, y + 2.4, -30.5) * yaw(20), "AmmoBox_Storage")
			buildBattery(f, at(127, y + 3, -31) * yaw(-30), "BatteryPickup_Storage")
			lootSpawn(f, "LootSpawn_Ammo_1", V(110, y + 2.2, -51), "Ammo", 0.35)
			lootSpawn(f, "LootSpawn_Ammo_2", V(126, y + 2.2, -51), "Ammo", 0.35)
			lootSpawn(f, "LootSpawn_Battery_1", V(118, y + 2.2, -51), "Battery", 0.5)
			lootSpawn(f, "LootSpawn_Battery_2", V(108.5, y + 5.1, -31), "Battery", 0.5)
			lantern(f, "Lantern_Storage", V(118, y + 7.4, -40), 24, 0.9)
			tag(STO.model, "Room_Storage")
			attrs(STO.model, { RoomTitle = "Склад", QuestItems = "Explosives_C4" })
		end

		-- 8.6 МЕДПУНКТ -----------------------------------------------------------
		do
			local f = folder("Room_Medbay_Props", rooms)
			for i, x in ipairs({ 151, 156, 164, 169 }) do
				cot(f, "Cot_" .. i, V(x, y, -90), 0)
			end
			local _, top = tableProp(f, "SurgeryTable", V(160, y, -81), 3.4, 7, 90)
			block(f, "SurgerySheet", V(3.2, 0.06, 6.6), top * at(0, 0.03, 0), C.Cloth, M.Fabric, { CanCollide = false })
			block(f, "SurgeryBlood", V(1.6, 0.03, 2.4), top * at(0.2, 0.08, 0.5), C.Blood, M.Fabric, { CanCollide = false })
			for i, p in ipairs({ { 150, -76 }, { 153.5, -75.5 }, { 170, -76 } }) do
				crate(f, "MedCrate_" .. i, V(p[1], y, p[2]), V(2.6, 2, 2.6), 0, C.White)
				block(f, "MedCross_A_" .. i, V(1.4, 0.04, 0.4), at(p[1], y + 2.02, p[2]), C.Red, M.SmoothPlastic, { CanCollide = false })
				block(f, "MedCross_B_" .. i, V(0.4, 0.04, 1.4), at(p[1], y + 2.02, p[2]), C.Red, M.SmoothPlastic, { CanCollide = false })
			end
			cylY(f, "IV_Stand", 6, 0.15, at(166.5, y + 3, -86), C.Metal, M.Metal)
			block(f, "IV_Bag", V(0.6, 1, 0.3), at(166.5, y + 5.6, -85.7), rgb(190, 200, 190), M.Glass, { Transparency = 0.4, CanCollide = false })
			cylY(f, "Bucket", 1.2, 1.3, at(171, y + 0.6, -79), C.Rust, M.CorrodedMetal)
			buildRitualNote(f, top * at(-0.6, 0.1, -2.4) * yaw(10), 2, "Три записки — три удара сердца. Не стреляй в него, пока не прочтёшь все три.")
			buildMedkit(f, at(153.5, y + 2, -75.5) * yaw(15))
			lootSpawn(f, "LootSpawn_Med_Battery", V(170, y + 2.2, -76), "Battery", 0.6)
			lantern(f, "Lantern_Medbay", V(160, y + 6.5, -86), 22, 0.85, rgb(210, 230, 200))
			tag(MED.model, "Room_Medbay")
			attrs(MED.model, { RoomTitle = "Медпункт", QuestItems = "RitualNote_2" })
		end

		-- 8.7 КОМНАТА ПЫТОК / ТУПИК ---------------------------------------------
		do
			local f = folder("Room_Torture_Props", rooms)
			local function cage(name, cx, cz, size, height)
				local model = make("Model", { Name = name }, f)
				local base = block(model, "Base", V(size, 0.3, size), at(cx, y + 0.15, cz), C.MetalDark, M.CorrodedMetal)
				block(model, "Top", V(size, 0.3, size), at(cx, y + height, cz), C.MetalDark, M.CorrodedMetal)
				local count, e = 0, size / 2 - 0.2
				for i = 0, 4 do
					local o = -e + i * (e * 2) / 4
					for _, p in ipairs({ { o, -e }, { o, e }, { -e, o }, { e, o } }) do
						count = count + 1
						cylY(model, "Bar_" .. count, height, 0.2, at(cx + p[1], y + height / 2, cz + p[2]), C.Rust, M.CorrodedMetal)
					end
				end
				tag(model, "Prop", "Cage")
				weldModel(model, base, "Prop")
			end
			cage("Cage_1", 62.5, 97, 5, 6)
			cage("Cage_2", 77.5, 97, 5, 6)
			for i, p in ipairs({ { 64, 84 }, { 67, 95 }, { 73, 95 }, { 76, 86 } }) do
				local chain = make("Model", { Name = "Chain_" .. i }, f)
				local first
				for l = 1, 6 do
					local link = block(chain, "Link_" .. l, V(0.28, 0.6, 0.1), at(p[1], y + 8 - 0.3 - (l - 1) * 0.5, p[2]) * yaw(l % 2 == 0 and 90 or 0), C.MetalDark, M.CorrodedMetal, { CanCollide = false })
					first = first or link
				end
				block(chain, "Shackle", V(0.7, 0.5, 0.25), at(p[1], y + 8 - 3.5, p[2]), C.Rust, M.CorrodedMetal, { CanCollide = false })
				tag(chain, "ChainPlaceholder")
				weldModel(chain, first, "Prop")
			end
			chair(f, "TortureChair", V(70, y, 92), 0)
			block(f, "ChairStrap_1", V(1.7, 0.2, 0.3), at(70, y + 1.75, 91.6), C.Black, M.Fabric, { CanCollide = false })
			block(f, "ChairStrap_2", V(1.7, 0.2, 0.3), at(70, y + 2.6, 92.55), C.Black, M.Fabric, { CanCollide = false })
			local _, top = tableProp(f, "ToolTable", V(80, y, 84), 3, 6, 0)
			for i = 1, 4 do
				block(f, "Tool_" .. i, V(0.2, 0.08, 1 + rnd(i) * 0.8), top * at(-0.9 + i * 0.4, 0.04, -1.5 + i * 0.7) * yaw(rnd(i + 5) * 40 - 20), C.Metal, M.Metal, { CanCollide = false })
			end
			for i, p in ipairs({ { 70, 93, 4.5 }, { 63, 88, 3 }, { 76, 99, 2.5 } }) do
				cylY(f, "BloodPool_" .. i, 0.05, p[3], at(p[1], y + 0.03, p[2]), C.Blood, M.SmoothPlastic, { CanCollide = false })
			end
			buildRitualNote(f, at(70, y + 4, 101.9) * CFrame.Angles(math.rad(-90), 0, 0), 3, "Сердце на алтаре за затопленным залом. Ищи лаз под водой, у южной стены, за гнилыми досками.")
			lantern(f, "Lantern_Torture", V(70, y + 6.5, 88), 20, 0.7, rgb(255, 80, 60))
			tag(TOR.model, "Room_Torture", "DeadEnd")
			attrs(TOR.model, { RoomTitle = "Комната пыток", QuestItems = "RitualNote_3", ScareZone = "Scare_MonsterJumpscare" })
		end

		-- 8.8 ГЛУБОКИЙ СЕКТОР: несущая опора и Blast_Anchor ---------------------
		do
			local f = folder("Room_DeepSector_Props", rooms)
			local pillar = make("Model", { Name = "SupportPillar" }, f)
			local core = block(pillar, "Core", V(4, 12, 4), at(262, y + 6, 0), C.WoodDark, M.Wood)
			block(pillar, "Footing", V(6.5, 1, 6.5), at(262, y + 0.5, 0), C.Stone, M.Slate)
			block(pillar, "Cap", V(7.5, 0.8, 7.5), at(262, y + 11.6, 0), C.Wood, M.Wood)
			for i, d in ipairs({ { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }) do
				beamBetween(pillar, "Strut_" .. i, V(262 + d[1] * 7, y + 5, d[2] * 7), V(262 + d[1] * 2.6, y + 11, d[2] * 2.6), 0.8, C.Wood, M.Wood)
			end
			local anchor = block(pillar, "Blast_Anchor", V(2.4, 2.4, 0.4), at(262, y + 3.4, -2.25), C.Yellow, M.Neon, { Transparency = 0.5, CanCollide = false })
			prompt(anchor, "Заложить C4", "Несущая опора", 4, 8)
			tag(anchor, "BlastAnchor", "QuestTarget")
			attrs(anchor, { RequiresItem = "Explosives_C4", EndingLink = 2, Timer = 45, Planted = false })
			make("Attachment", { Name = "C4_AttachPoint" }, anchor)
			surfaceText(anchor, Enum.NormalId.Front, "C4", { TextColor3 = C.Black, Font = Enum.Font.Oswald, PixelsPerStud = 30 })
			tag(pillar, "SupportPillar")
			weldModel(pillar, core, "Prop")

			for i, s in ipairs(LEGS) do
				block(f, "SidePost_" .. i, V(1, 12, 1), at(262 + s[1] * 11, y + 6, s[2] * 11), C.WoodDark, M.Wood)
			end
			for i = 1, 7 do
				rock(f, "Rubble_" .. i, V(250 + rnd(i * 3) * 24, y + 0.5, -13 + rnd(i * 5) * 26), V(1.5 + rnd(i) * 2, 1 + rnd(i + 1), 1.5 + rnd(i + 2) * 2), 900 + i)
			end
			for i = 1, 5 do
				cylX(f, "Bone_" .. i, 1.6 + rnd(i) * 1.2, 0.25, at(272 + rnd(i * 7) * 4, y + 0.15, 10 + rnd(i * 9) * 4) * yaw(rnd(i) * 180), C.Bone, M.SmoothPlastic, { CanCollide = false })
			end
			-- завал в аварийном лазе: открывается только после закладки C4
			local plug = block(f, "C4EscapeDoor", V(1.2, CRAWL_H + 0.2, CRAWL_W + 0.4), at(278.7, y + CRAWL_H / 2, 0), C.WoodDark, M.WoodPlanks)
			tag(plug, "C4EscapeDoor")
			attrs(plug, { OpensOnC4 = true, LeadsTo = "J12_EscapeCorner" })
			beamBetween(f, "C4EscapeDoor_Plank_1", V(277.9, y + 0.3, -2), V(277.9, y + 3.3, 2), 0.3, C.Wood, M.WoodPlanks)
			beamBetween(f, "C4EscapeDoor_Plank_2", V(277.9, y + 3.3, -2), V(277.9, y + 0.3, 2), 0.3, C.Wood, M.WoodPlanks)
			local warnSign = block(f, "WarningSign", V(0.2, 2, 3.4), at(246.2, y + 5, 6), C.WoodPale, M.WoodPlanks)
			surfaceText(warnSign, Enum.NormalId.Right, "NGUY HIEM!\nопора держит весь сектор", { TextColor3 = C.Blood, PixelsPerStud = 24, Font = Enum.Font.PermanentMarker })
			lantern(f, "Lantern_Deep", V(254, y + 9.5, -8), 24, 0.6)
			tag(DEEP.model, "Room_DeepSector")
			attrs(DEEP.model, { RoomTitle = "Глубокий сектор", QuestItems = "Blast_Anchor" })
		end
	end
