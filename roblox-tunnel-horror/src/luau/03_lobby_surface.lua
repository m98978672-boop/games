
	---------------------------------------------------------------------------
	-- 5. WORKSPACE / Map_Lobby — военный хаб на 30 игроков, отряд по-прежнему до 4
	---------------------------------------------------------------------------
	local function looseNode(name, kind, center, sx, sz, h, opts)
		return { name = name, kind = kind, c = center, sx = sx, sz = sz, h = h, opts = opts or {}, doors = {}, links = {} }
	end

	do
		local map = folder("Map_Lobby", Workspace)
		attrs(map, { MapRole = "Lobby", MaxPlayers = 30, SquadSize = 4, CameraMode = "Classic" })
		local LX, LZ = -150, 0
		buildRoom(map, looseNode("LobbyRoom", "Room", V(LX, 0, LZ), 64, 52, 12, {
			plain = true, tag = "LobbyShell",
			floorColor = C.ConcreteDark, floorMat = M.Concrete, wallColor = C.Concrete, wallMat = M.Concrete, ceilColor = C.ConcreteDark,
		}))

		-- 30 пронумерованных спавнов: сетка 5 × 6, правая сторона отдана под брифинг.
		local spawns = folder("LobbySpawns", map)
		for i = 1, 30 do
			local column = (i - 1) % 5
			local row = math.floor((i - 1) / 5)
			local sp = rawPart("SpawnLocation", spawns, "LobbySpawn_" .. i, V(5, 0.4, 5), at(LX - 24 + column * 8, 0.2, LZ - 20 + row * 8), C.OliveDark, M.Metal)
			sp.Neutral = true
			sp.Duration = 0
			sp.Enabled = false
			sp.CanCollide = false
			attrs(sp, { SlotIndex = i, HubIndex = i })
			tag(sp, "LobbySpawn")
			surfaceText(sp, Enum.NormalId.Top, tostring(i), { TextColor3 = C.Yellow, Font = Enum.Font.Oswald })
		end

		-- зона высадки отдельного отряда (не ограничивает число игроков в хабе)
		local startZone = block(map, "StartZone", V(10, 0.3, 10), at(LX + 20, 0.15, LZ + 10), C.Green, M.Neon, { Transparency = 0.45, CanCollide = false })
		tag(startZone, "StartZone")
		attrs(startZone, { RequiresAllReady = true, MinPlayers = 1, MaxPlayers = 4, TeleportTarget = "SurfaceSpawns" })
		prompt(startZone, "Начать высадку", "Отряд в туннели", 1.5, 12)
		local startVolume = zone(map, "StartZoneVolume", V(10, 8, 10), at(LX + 20, 4, LZ + 10))
		tag(startVolume, "StartZoneVolume")
		local door = block(map, "BunkerDoor", V(0.6, 9, 8), at(LX + 31.7, 4.5, LZ + 10), C.MetalDark, M.DiamondPlate)
		surfaceText(door, Enum.NormalId.Left, "ВЫЛАЗКА\nCU CHI — 1967", { TextColor3 = C.Yellow, Font = Enum.Font.Oswald, PixelsPerStud = 24 })

		-- доска выбора режима «Друзья / Публичная» (северная стена)
		local modeBoard = block(map, "ModeBoard", V(16, 7, 0.4), at(LX - 4, 6, LZ - 15.75), C.WoodDark, M.WoodPlanks)
		tag(modeBoard, "LobbyModeBoard")
		attrs(modeBoard, { SelectedMode = "Friends" })
		local modeGui = make("SurfaceGui", { Name = "ModeGui", Face = Enum.NormalId.Back, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, PixelsPerStud = 40, LightInfluence = 0.2 }, modeBoard)
		make("TextLabel", { Name = "Title", Size = UDim2.fromScale(1, 0.3), BackgroundTransparency = 1, Text = "РЕЖИМ ИГРЫ", TextColor3 = C.Paper, TextScaled = true, Font = Enum.Font.SpecialElite }, modeGui)
		make("TextButton", { Name = "FriendsButton", Position = UDim2.fromScale(0.05, 0.38), Size = UDim2.fromScale(0.42, 0.5), BackgroundColor3 = C.Olive, BorderSizePixel = 0, Text = "С ДРУЗЬЯМИ", TextColor3 = C.Paper, TextScaled = true, Font = Enum.Font.SpecialElite }, modeGui)
		make("TextButton", { Name = "PublicButton", Position = UDim2.fromScale(0.53, 0.38), Size = UDim2.fromScale(0.42, 0.5), BackgroundColor3 = C.OliveDark, BorderSizePixel = 0, Text = "ПУБЛИЧНАЯ", TextColor3 = C.Paper, TextScaled = true, Font = Enum.Font.SpecialElite }, modeGui)
		for i, def in ipairs({ { "Friends", "С друзьями", -4 }, { "Public", "Публичная", 4 } }) do
			local b = block(map, "ModeButton_" .. def[1], V(3, 1.2, 0.6), at(LX - 4 + def[3], 1.8, LZ - 15.6), i == 1 and C.Green or C.Yellow, M.Neon)
			prompt(b, "Выбрать: " .. def[2], "Режим игры", 0.2, 8)
			tag(b, "LobbyModeButton")
			attrs(b, { Mode = def[1] })
		end

		-- доска статистики «Открыто концовок: 0/5» (южная стена)
		local board = block(map, "EndingsBoard", V(16, 7, 0.4), at(LX - 4, 6, LZ + 15.75), C.WoodDark, M.WoodPlanks)
		tag(board, "EndingsBoard")
		attrs(board, { Unlocked = 0, Total = 5 })
		local statsGui = make("SurfaceGui", { Name = "StatsGui", Face = Enum.NormalId.Front, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, PixelsPerStud = 40, LightInfluence = 0.2 }, board)
		make("TextLabel", { Name = "Counter", Size = UDim2.fromScale(1, 0.28), BackgroundTransparency = 1, Text = "ОТКРЫТО КОНЦОВОК: 0/5", TextColor3 = C.Yellow, TextScaled = true, Font = Enum.Font.SpecialElite }, statsGui)
		for i = 1, 5 do
			make("TextLabel", { Name = "Ending_" .. i, Position = UDim2.fromScale(0.05, 0.3 + (i - 1) * 0.135), Size = UDim2.fromScale(0.9, 0.12), BackgroundTransparency = 1, Text = i .. ". ? ? ?", TextColor3 = C.Paper, TextScaled = true, TextXAlignment = Enum.TextXAlignment.Left, Font = Enum.Font.SpecialElite }, statsGui)
		end

		-- обстановка бункера
		local decor = folder("Decor", map)
		local _, tableTop = tableProp(decor, "BriefingTable", V(LX + 20, 0, LZ - 10), 9, 5, 0)
		local paper = block(decor, "BriefingMap", V(5.5, 0.05, 3.4), tableTop * at(0, 0.03, 0), C.Paper, M.Fabric, { CanCollide = false })
		surfaceText(paper, Enum.NormalId.Top, "РАЙОН КУТИ — СЕКТОР 4", { TextColor3 = C.Black, PixelsPerStud = 30 })
		for i, z in ipairs({ -22, 22 }) do
			local bench = make("Model", { Name = "Bench_" .. i }, decor)
			local seat = block(bench, "Seat", V(9, 0.4, 1.8), at(LX + 20, 1.6, z), C.Wood, M.WoodPlanks)
			block(bench, "Leg_1", V(0.4, 1.4, 1.6), at(LX + 16, 0.7, z), C.WoodDark, M.Wood)
			block(bench, "Leg_2", V(0.4, 1.4, 1.6), at(LX + 24, 0.7, z), C.WoodDark, M.Wood)
			weldModel(bench, seat, "Prop")
		end
		for i = 1, 4 do
			local x = LX - 24 + (i - 1) * 8
			local locker = block(decor, "Locker_" .. i, V(1.8, 7, 2.4), at(x, 3.5, LZ - 24), C.Olive, M.Metal)
			surfaceText(locker, Enum.NormalId.Right, tostring(i), { TextColor3 = C.Paper, PixelsPerStud = 14 })
		end
		for i = 1, 3 do
			local lamp = block(decor, "CeilingLamp_" .. i, V(3, 0.3, 1), at(LX - 14 + (i - 1) * 14, 11.8, LZ), C.Lamp, M.Neon)
			light(lamp, "PointLight", C.Lamp, 28, 1.1)
			tag(lamp, "LobbyLamp")
		end
		crate(decor, "AmmoCrate_1", V(LX + 27, 0, LZ - 20), V(4, 2.5, 3), 8, C.Olive)
		crate(decor, "AmmoCrate_2", V(LX + 27, 0, LZ - 15.5), V(3, 2, 3), -12, C.Olive)
		crate(decor, "AmmoCrate_3", V(LX + 27, 2.5, LZ - 20), V(2.5, 1.8, 2.5), 20, C.Khaki)
		barrel(decor, "Barrel_1", V(LX + 28, 0, LZ + 20))
		barrel(decor, "Barrel_2", V(LX + 24.5, 0, LZ + 21), C.Rust)
		local radio = block(decor, "LobbyRadio", V(2.4, 1.4, 1.2), tableTop * at(-3, 0.7, -1.2), C.OliveDark, M.Metal)
		cylY(decor, "LobbyRadio_Antenna", 2.6, 0.12, tableTop * at(-3.9, 2.6, -1.2), C.Metal, M.Metal, { CanCollide = false })
		tag(radio, "LobbyRadio")
	end

	---------------------------------------------------------------------------
	-- 6. WORKSPACE / Map_Surface — ночная поляна джунглей и вход в туннель
	---------------------------------------------------------------------------
	local HOLE = V(30, 0, 0) -- центр дыры-входа
	do
		local map = folder("Map_Surface", Workspace)
		attrs(map, { MapRole = "Surface" })
		buildGroundWithHole(map, "Ground", 10, 0, 150, 150, 4, HOLE.X, HOLE.Z, 8, C.Grass, M.Grass)
		block(map, "DirtPath", V(22, 0.08, 7), at(14, 0.04, 0), C.Mud, M.Mud, { CanCollide = false })

		-- вход: рама, деревянный люк с ProximityPrompt, точка петли
		local entrance = make("Model", { Name = "TunnelEntrance" }, map)
		local frameN = block(entrance, "Frame_N", V(10, 0.6, 1), at(HOLE.X, 0.3, HOLE.Z - 4.5), C.WoodDark, M.Wood)
		block(entrance, "Frame_S", V(10, 0.6, 1), at(HOLE.X, 0.3, HOLE.Z + 4.5), C.WoodDark, M.Wood)
		block(entrance, "Frame_W", V(1, 0.6, 8), at(HOLE.X - 4.5, 0.3, HOLE.Z), C.WoodDark, M.Wood)
		block(entrance, "Frame_E", V(1, 0.6, 8), at(HOLE.X + 4.5, 0.3, HOLE.Z), C.WoodDark, M.Wood)
		local lid = block(entrance, "HatchLid", V(6.2, 0.4, 9), at(HOLE.X + 1.4, 0.8, HOLE.Z), C.Wood, M.WoodPlanks)
		local lidBrace1 = block(entrance, "HatchBrace_1", V(6.2, 0.15, 0.6), at(HOLE.X + 1.4, 1.05, HOLE.Z - 2.5), C.WoodDark, M.Wood, { CanCollide = false })
		local lidBrace2 = block(entrance, "HatchBrace_2", V(6.2, 0.15, 0.6), at(HOLE.X + 1.4, 1.05, HOLE.Z + 2.5), C.WoodDark, M.Wood, { CanCollide = false })
		prompt(lid, "Открыть люк", "Вход в туннель", 1.2, 10)
		tag(lid, "TunnelHatch")
		attrs(lid, { IsOpen = false, OpenAngle = 105 })
		local hinge = zone(entrance, "HingeTarget", V(0.3, 0.3, 9), at(HOLE.X + 4.5, 0.8, HOLE.Z))
		tag(hinge, "HingeTarget")
		attrs(hinge, { OpenAngle = 105, OpenTime = 0.9, HingeAxis = "Z" })
		make("Attachment", { Name = "HingePivot" }, hinge)
		tag(entrance, "TunnelEntrance")
		attrs(entrance, { LeadsTo = "Map_Tunnels/N_Entry", Depth = 30 })
		weldModel(entrance, frameN, "Prop", { [lid] = true, [lidBrace1] = true, [lidBrace2] = true, [hinge] = true })

		-- 4 стартовых спавна матча у дыры
		local spawns = folder("SurfaceSpawns", map)
		for i, p in ipairs({ { 18, -7 }, { 18, 7 }, { 11, -3.5 }, { 11, 3.5 } }) do
			local sp = rawPart("SpawnLocation", spawns, "SurfaceSpawn_" .. i, V(4, 0.3, 4), at(p[1], 0.15, p[2]), C.Mud, M.Mud)
			sp.Neutral = true
			sp.Duration = 0
			sp.Enabled = false
			tag(sp, "SurfaceSpawn")
			attrs(sp, { SlotIndex = i })
		end

		-- мешки с песком полукольцом вокруг дыры
		local sandbags = folder("Sandbags", map)
		for i = 0, 8 do
			local a = math.rad(-100 + i * 25)
			local px, pz = HOLE.X + math.cos(a) * 8.6, HOLE.Z + math.sin(a) * 8.6
			block(sandbags, "Sandbag_" .. i, V(1.3, 0.8, 2.9), at(px, 0.4, pz) * CFrame.Angles(0, -a, 0), C.Sand, M.Fabric)
			if i % 2 == 0 then
				block(sandbags, "Sandbag_Top_" .. i, V(1.2, 0.75, 2.6), at(px, 1.15, pz) * CFrame.Angles(0, -a + 0.2, 0), C.Khaki, M.Fabric)
			end
		end

		-- ящики, бочки, палатка, костёр, указатель
		local props = folder("Props", map)
		crate(props, "Crate_1", V(4, 0, -15), V(4, 3, 4), 12)
		crate(props, "Crate_2", V(8.5, 0, -16.5), V(3, 2.4, 3), -20, C.Olive)
		crate(props, "Crate_3", V(4.5, 3, -15.2), V(2.6, 2, 2.6), 35, C.Khaki)
		crate(props, "Crate_4", V(40, 0, 13), V(3.5, 2.6, 3.5), 5, C.Olive)
		crate(props, "Crate_5", V(-6, 0, -4), V(3, 2, 5), 80)
		barrel(props, "Barrel_1", V(12, 0, -18))
		barrel(props, "Barrel_2", V(43.5, 0, 9.5), C.Rust)

		local tent = make("Model", { Name = "Tent" }, props)
		local tentBase = at(-14, 0, 20) * yaw(25)
		local tentA = wedge(tent, "Canvas_A", V(11, 5, 4.5), tentBase * at(0, 2.5, -2.25), C.Olive, M.Fabric)
		wedge(tent, "Canvas_B", V(11, 5, 4.5), tentBase * at(0, 2.5, 2.25) * yaw(180), C.Olive, M.Fabric)
		cylY(tent, "Pole_1", 5.2, 0.25, tentBase * at(-5.4, 2.6, 0), C.WoodDark, M.Wood)
		cylY(tent, "Pole_2", 5.2, 0.25, tentBase * at(5.4, 2.6, 0), C.WoodDark, M.Wood)
		weldModel(tent, tentA, "Prop")

		local fire = make("Model", { Name = "Campfire" }, props)
		local firePos = V(0, 0, 11)
		local log1 = cylZ(fire, "Log_1", 3, 0.6, CFrame.new(firePos + V(0, 0.3, 0)) * yaw(20), C.WoodDark, M.Wood)
		cylZ(fire, "Log_2", 3, 0.6, CFrame.new(firePos + V(0, 0.3, 0)) * yaw(100), C.WoodDark, M.Wood)
		cylZ(fire, "Log_3", 2.6, 0.5, CFrame.new(firePos + V(0, 0.75, 0)) * yaw(60), C.Black, M.Wood)
		for i = 1, 7 do
			local a = i / 7 * math.pi * 2
			rock(fire, "Stone_" .. i, firePos + V(math.cos(a) * 2.2, 0.3, math.sin(a) * 2.2), V(0.9, 0.7, 0.9), i * 5)
		end
		local ember = ball(fire, "Embers", 1.1, CFrame.new(firePos + V(0, 0.9, 0)), rgb(255, 120, 40), M.Neon, { Transparency = 0.25, CanCollide = false })
		light(ember, "PointLight", rgb(255, 140, 60), 22, 1.4)
		make("ParticleEmitter", { Name = "Flames", Rate = 18, Lifetime = NumberRange.new(0.5, 1.1), Speed = NumberRange.new(2, 4), Size = NumberSequence.new(1.2, 0.1), Color = ColorSequence.new(rgb(255, 190, 80), rgb(200, 50, 20)), LightEmission = 1, SpreadAngle = Vector2.new(12, 12) }, ember)
		tag(ember, "Campfire", "TunnelLamp")
		attrs(ember, { Flicker = true, BaseBrightness = 1.4 })
		weldModel(fire, log1, "Prop")

		local sign = make("Model", { Name = "EntranceSign" }, props)
		local post = block(sign, "Post", V(0.4, 5, 0.4), at(22, 2.5, -10.5), C.WoodDark, M.Wood)
		local plank = block(sign, "Board", V(5, 1.8, 0.25), at(22, 4.3, -10.75) * yaw(180), C.WoodPale, M.WoodPlanks)
		surfaceText(plank, Enum.NormalId.Back, "ДИА ДАО КУТИ\nВХОД ↓", { TextColor3 = C.Black, PixelsPerStud = 30 })
		weldModel(sign, post, "Prop")

		-- прожектор на треноге, направлен на вход
		local sl = make("Model", { Name = "Searchlight" }, props)
		local slPos = V(46, 0, -14)
		local pole = cylY(sl, "Pole", 7, 0.4, CFrame.new(slPos + V(0, 3.5, 0)), C.MetalDark, M.Metal)
		for i = 1, 3 do
			local a = i / 3 * math.pi * 2
			cylY(sl, "Leg_" .. i, 4.4, 0.25, CFrame.new(slPos + V(math.cos(a) * 1.3, 2, math.sin(a) * 1.3)) * CFrame.Angles(math.sin(a) * 0.6, 0, -math.cos(a) * 0.6), C.MetalDark, M.Metal)
		end
		local headCf = CFrame.lookAt(slPos + V(0, 7.6, 0), HOLE + V(0, 1, 0))
		block(sl, "Head", V(2.2, 2.2, 2.6), headCf, C.OliveDark, M.Metal)
		local lens = block(sl, "Lens", V(1.8, 1.8, 0.2), headCf * at(0, 0, -1.4), rgb(255, 244, 214), M.Neon)
		light(lens, "SpotLight", rgb(255, 240, 210), 60, 3, { Face = Enum.NormalId.Front, Angle = 38, Shadows = true })
		tag(lens, "Searchlight")
		attrs(lens, { SweepAngle = 0, Flicker = false })
		weldModel(sl, pole, "Prop")

		-- джунгли по периметру, кусты и камни
		local foliage = folder("Jungle", map)
		jungleRing(foliage, 10, 0, 62, 34, 100)
		for i = 1, 18 do
			local ang = i / 18 * math.pi * 2 + rnd(i + 400)
			local r = 30 + rnd(i + 500) * 22
			bush(foliage, "Bush_" .. i, V(10 + math.cos(ang) * r, 0, math.sin(ang) * r), 600 + i * 9)
		end
		for i = 1, 6 do
			local ang = i / 6 * math.pi * 2 + 0.4
			rock(foliage, "Rock_" .. i, V(10 + math.cos(ang) * (24 + rnd(i) * 20), 0.6, math.sin(ang) * (24 + rnd(i + 9) * 20)), V(3 + rnd(i) * 2, 2, 2.5 + rnd(i + 3) * 2), 700 + i)
		end

		-- невидимые границы поляны
		local bounds = folder("Boundaries", map)
		for _, def in ipairs({ { "N", 10, -75, 150, 2 }, { "S", 10, 75, 150, 2 }, { "W", -65, 0, 2, 150 }, { "E", 85, 0, 2, 150 } }) do
			local wall = block(bounds, "Boundary_" .. def[1], V(def[4], 40, def[5]), at(def[2], 20, def[3]), C.White, M.SmoothPlastic, { Transparency = 1, CastShadow = false })
			tag(wall, "MapBoundary")
		end

		-- светлячки (мягкая атмосферная анимация)
		local flies = zone(map, "Fireflies", V(70, 10, 70), at(10, 6, 0))
		make("ParticleEmitter", { Name = "FireflyEmitter", Rate = 6, Lifetime = NumberRange.new(4, 8), Speed = NumberRange.new(0.3, 1), Size = NumberSequence.new(0.18), Color = ColorSequence.new(rgb(190, 255, 120)), LightEmission = 1, SpreadAngle = Vector2.new(180, 180) }, flies)
		tag(flies, "AmbientFX")
	end
