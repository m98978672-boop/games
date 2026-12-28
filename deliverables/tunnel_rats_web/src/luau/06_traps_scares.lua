
	---------------------------------------------------------------------------
	-- 11. WORKSPACE / Traps — 2 ямы Пунджи, 2 растяжки, 2 люка-засады
	---------------------------------------------------------------------------
	do
		local traps = folder("Traps", Workspace)
		for _, t in ipairs(TRAP_PLAN) do
			buildTrap(traps, t.kind, t.name, t.pos, t.axis)
		end
		attrs(traps, { Count = #TRAP_PLAN })
	end

	---------------------------------------------------------------------------
	-- 12. WORKSPACE / ScareTriggers — 5 видов пугалок
	---------------------------------------------------------------------------
	do
		local scares = folder("ScareTriggers", Workspace)
		local y = TUNNEL_Y
		local function scareBox(id, name, size, cf, color, values)
			local p = block(scares, name, size, cf, color, M.ForceField, { Transparency = 0.7, CanCollide = false, CanQuery = false, CastShadow = false })
			tag(p, "ScareTrigger")
			attrs(p, { ScareId = id, ScareType = name, Enabled = true })
			attrs(p, values)
			return p
		end

		-- 1. Атака / появление монстра (вход в комнату пыток)
		scareBox(1, "Scare_MonsterJumpscare", V(22, 6, 8), at(70, y + 3, 83), rgb(200, 40, 40), {
			Cooldown = 120, OneShot = false, Chance = 0.6, Sound = "Scare_1_MonsterJumpscare", Animation = "Monster_Jumpscare",
			CamAnchor = "JumpscareCamAnchor", SpawnPoint = "Monster_Spawn_Torture",
			Description = "Монстр бросается в камеру: камера игрока привязывается к JumpscareCamAnchor",
		})

		-- 2. Галлюцинация: силуэт в конце длинного тёмного коридора + шёпот
		scareBox(2, "Scare_Hallucination", V(6, 6, 6), at(172, y + 3, 0), rgb(150, 80, 200), {
			Cooldown = 90, OneShot = false, Sound = "Scare_2_Hallucination", Whisper = "Amb_Whisper", VanishOnFlashlight = true, Figure = "HallucinationFigure",
			Description = "Силуэт стоит в конце коридора и исчезает, когда на него попадает луч фонаря",
		})
		local figure = make("Model", { Name = "HallucinationFigure" }, scares)
		local fb = block(figure, "Body", V(1.7, 4.2, 0.8), at(203, y + 2.1, 0), C.Black, M.SmoothPlastic, { Transparency = 0.3, CanCollide = false })
		ball(figure, "Head", 1.3, at(203, y + 4.9, 0), C.Black, M.SmoothPlastic, { Transparency = 0.3, CanCollide = false })
		block(figure, "Arm_L", V(0.5, 3.4, 0.5), at(203, y + 2.6, -1.15), C.Black, M.SmoothPlastic, { Transparency = 0.3, CanCollide = false })
		block(figure, "Arm_R", V(0.5, 3.4, 0.5), at(203, y + 2.6, 1.15), C.Black, M.SmoothPlastic, { Transparency = 0.3, CanCollide = false })
		tag(figure, "HallucinationFigure")
		attrs(figure, { VanishOnFlashlight = true, VisibleByDefault = false })
		weldModel(figure, fb, "Prop")

		-- 3. Резкая засада вьетнамца у угла
		scareBox(3, "Scare_VietcongAmbush", V(8, 6, 8), at(160, y + 3, -40), rgb(220, 140, 40), {
			Cooldown = 0, OneShot = true, Sound = "Scare_3_VietcongAmbush", Shout = "VC_Shout_1", SpawnPoint = "Scare3_AmbushSpawn",
			Description = "Вьетнамец выскакивает из-за угла южного коридора с криком",
		})
		enemySpawn(scares, "Scare3_AmbushSpawn", V(160, y + 0.15, -30), "NPC_Vietcong", { Ambush = true, Active = false })

		-- 4. Призрак под водой (только при кислороде < 30%)
		scareBox(4, "Scare_UnderwaterGhost", V(20, 7, 7), at(232, FLOOD_Y + 4, 100), rgb(60, 160, 200), {
			Cooldown = 60, OneShot = false, OxygenThreshold = 0.3, Sound = "Scare_4_UnderwaterGhost", GhostSpawn = "GhostSpawnPoint",
			Description = "Бледное лицо всплывает из мути перед игроком, когда кислорода меньше 30%",
		})

		-- 5. Мерцание фонариков и ложные шаги позади
		scareBox(5, "Scare_LightsFlicker", V(6, 6, 10), at(114, y + 3, 17), rgb(230, 220, 90), {
			Cooldown = 75, OneShot = false, Sound = "Scare_5_LightsFlicker", FlickerDuration = 3.5, FalseFootsteps = "Scare_FalseFootsteps", Emitter = "FalseFootstepsEmitter",
			Description = "Фонари всей команды мерцают 3.5 сек, позади слышны шаги",
		})
		local emitter = zone(scares, "FalseFootstepsEmitter", V(2, 2, 2), at(114, y + 1, 1))
		tag(emitter, "ScareSoundEmitter")
		attrs(emitter, { Sound = "Scare_FalseFootsteps" })
	end

	---------------------------------------------------------------------------
	-- 13. WORKSPACE / Waypoints — граф патруля и точки появления врагов
	---------------------------------------------------------------------------
	do
		local wps = folder("Waypoints", Workspace)
		local patrol = folder("Patrol", wps)
		local spawnsFolder = folder("EnemySpawns", wps)
		local y = TUNNEL_Y
		for index, n in ipairs(NODE_ORDER) do
			local underwater = n.name == "FloodedHall"
			local wp = ball(patrol, "WP_" .. n.name, 1.2, at(n.c.X, n.c.Y + 1.5, n.c.Z), underwater and rgb(60, 160, 220) or C.Yellow, M.Neon, { Transparency = 0.5, CanCollide = false, CanQuery = false, CastShadow = false })
			tag(wp, "PatrolWaypoint")
			attrs(wp, { Index = index, Node = n.name, Links = table.concat(n.links, ","), Underwater = underwater, IsRoom = n.kind == "Room" })
		end
		enemySpawn(spawnsFolder, "VC_Spawn_HQ", V(108, y + 0.15, 39), "NPC_Vietcong", { PatrolStart = "Room_HQ" })
		enemySpawn(spawnsFolder, "VC_Spawn_Storage", V(124, y + 0.15, -44), "NPC_Vietcong", { PatrolStart = "Room_Storage" })
		enemySpawn(spawnsFolder, "VC_Spawn_J9", V(160, y + 0.15, 44), "NPC_Vietcong", { PatrolStart = "J9_SouthCorner" })
		enemySpawn(spawnsFolder, "VC_Spawn_J7", V(212, y + 0.15, -1), "NPC_Vietcong", { PatrolStart = "J7_DeepJunction" })
		enemySpawn(spawnsFolder, "Monster_Spawn_DeepLair", V(273, y + 0.15, 11), "Monster_TunnelHorror", { Rare = true, SpawnChance = 0.18 })
		enemySpawn(spawnsFolder, "Monster_Spawn_Torture", V(70, y + 0.15, 99), "Monster_TunnelHorror", { Rare = true, ScareLink = "Scare_MonsterJumpscare" })
		enemySpawn(spawnsFolder, "Monster_Spawn_EscapeRun", V(330, y + 0.15, 40), "Monster_TunnelHorror", { Rare = true, OnlyAfterC4 = true })
	end
