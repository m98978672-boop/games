
	---------------------------------------------------------------------------
	-- 1. LIGHTING — мрачная ночь, плотный туман, пост-эффекты
	---------------------------------------------------------------------------
	do
		Lighting.ClockTime = 0.4
		Lighting.GeographicLatitude = 11
		Lighting.Brightness = 0.55
		Lighting.Ambient = rgb(7, 9, 11)
		Lighting.OutdoorAmbient = rgb(16, 22, 28)
		Lighting.ColorShift_Top = rgb(40, 52, 70)
		Lighting.ColorShift_Bottom = rgb(6, 8, 6)
		Lighting.EnvironmentDiffuseScale = 0.12
		Lighting.EnvironmentSpecularScale = 0.08
		Lighting.ExposureCompensation = -0.45
		Lighting.GlobalShadows = true
		Lighting.ShadowSoftness = 0.35
		Lighting.FogColor = rgb(10, 14, 12)
		Lighting.FogStart = 0
		Lighting.FogEnd = 140

		make("Atmosphere", { Name = "HorrorAtmosphere", Density = 0.52, Offset = 0.08, Color = rgb(24, 32, 30), Decay = rgb(8, 12, 10), Glare = 0, Haze = 2.6 }, Lighting)
		make("Sky", { Name = "NightSky", StarCount = 1800, MoonAngularSize = 9, SunAngularSize = 0, CelestialBodiesShown = true }, Lighting)
		make("ColorCorrectionEffect", { Name = "HorrorColorCorrection", Brightness = -0.04, Contrast = 0.22, Saturation = -0.38, TintColor = rgb(214, 226, 208) }, Lighting)
		make("ColorCorrectionEffect", { Name = "UnderwaterColorCorrection", Enabled = false, Brightness = -0.1, Contrast = 0.1, Saturation = -0.2, TintColor = rgb(96, 150, 140) }, Lighting)
		make("BloomEffect", { Name = "HorrorBloom", Intensity = 0.35, Size = 18, Threshold = 1.6 }, Lighting)
		make("BlurEffect", { Name = "HorrorBlur", Size = 0 }, Lighting)
		make("DepthOfFieldEffect", { Name = "HorrorDepthOfField", FarIntensity = 0.28, FocusDistance = 16, InFocusRadius = 22, NearIntensity = 0.08 }, Lighting)
		attrs(Lighting, { HorrorPreset = "NightJungle", TunnelAmbientR = 4, TunnelAmbientG = 4, TunnelAmbientB = 5 })
	end

	---------------------------------------------------------------------------
	-- 2. SOUNDSERVICE — группы, эффекты и именованные плейсхолдеры звуков
	---------------------------------------------------------------------------
	do
		-- { имя звука, зациклен?, громкость, описание для следующего агента }
		local SOUND_PLAN = {
			{ "Ambience", 0.7, {
				{ "Amb_JungleNight", true, 0.5, "Ночные джунгли: цикады, лягушки, ветер" },
				{ "Amb_TunnelDrone", true, 0.4, "Низкий гул земли в туннелях" },
				{ "Amb_WaterDrips", true, 0.35, "Капли воды, эхо" },
				{ "Amb_Whisper", true, 0.25, "Шёпот на вьетнамском (галлюцинации)" },
				{ "Amb_DistantArtillery", false, 0.5, "Далёкие разрывы артиллерии" },
				{ "Amb_LobbyRadioStatic", true, 0.3, "Радиопомехи в лобби" },
				{ "Amb_Heartbeat", true, 0.6, "Сердцебиение (страх / CursedHeart)" },
			} },
			{ "SFX", 0.9, {
				{ "Pistol_Fire", false, 1, "Выстрел старого пистолета" },
				{ "Pistol_EmptyClick", false, 0.8, "Щелчок без патронов" },
				{ "Flashlight_Click", false, 0.7, "Клик фонарика вкл/выкл" },
				{ "Flashlight_Flicker", false, 0.5, "Треск мерцающего фонаря перед разрядом" },
				{ "Chalk_Draw", false, 0.7, "Рисование мелом/углём по стене" },
				{ "Map_Unfold", false, 0.6, "Шорох старой бумажной карты" },
				{ "Item_Pickup", false, 0.7, "Подбор предмета" },
				{ "Hatch_Open", false, 0.8, "Скрип деревянного люка" },
				{ "Ladder_Climb", false, 0.5, "Лазание по лестнице" },
				{ "Trap_PunjiFall", false, 1, "Провал в яму Пунджи" },
				{ "Trap_TripwireSnap", false, 0.9, "Срыв растяжки" },
				{ "Trap_GrenadeExplosion", false, 1, "Взрыв гранаты" },
				{ "Trap_SpiderHoleOpen", false, 0.9, "Резко открывающийся люк-засада" },
				{ "C4_Plant", false, 0.8, "Установка C4" },
				{ "C4_Beep", true, 0.7, "Писк таймера C4" },
				{ "C4_Explosion", false, 1, "Взрыв C4" },
				{ "Tunnel_Collapse", false, 1, "Обрушение туннеля" },
				{ "Helicopter_Loop", true, 0.9, "Вертолёт UH-1 (петля)" },
				{ "Radio_Call", false, 0.8, "Вызов эвакуации по рации" },
				{ "Heart_Destroy", false, 1, "Разрушение проклятого сердца" },
			} },
			{ "Player", 0.8, {
				{ "Footstep_Dirt", false, 0.5, "Шаги по земле" },
				{ "Footstep_Wood", false, 0.5, "Шаги по дереву" },
				{ "Crawl_Loop", true, 0.5, "Ползание по лазу" },
				{ "Breath_Heavy", true, 0.4, "Тяжёлое дыхание (низкая стамина)" },
				{ "Player_Hurt", false, 0.8, "Получение урона" },
				{ "Player_Death", false, 0.9, "Смерть игрока" },
				{ "Heartbeat_Fast", true, 0.6, "Учащённый пульс при страхе" },
			} },
			{ "Enemies", 0.9, {
				{ "VC_Shout_1", false, 0.9, "Крик вьетнамца №1" },
				{ "VC_Shout_2", false, 0.9, "Крик вьетнамца №2" },
				{ "VC_Alert", false, 0.9, "Вьетнамец заметил игрока" },
				{ "VC_RifleShot", false, 1, "Выстрел винтовки" },
				{ "VC_Footsteps", true, 0.5, "Шаги патруля" },
				{ "VC_Death", false, 0.8, "Смерть вьетнамца" },
				{ "Monster_Growl", true, 0.7, "Рык монстра" },
				{ "Monster_Screech", false, 1, "Визг монстра при атаке" },
				{ "Monster_Crawl", true, 0.6, "Скрежет когтей по земле" },
			} },
			{ "Jumpscares", 1, {
				{ "Scare_1_MonsterJumpscare", false, 1, "Скример 1: атака монстра" },
				{ "Scare_2_Hallucination", false, 0.8, "Скример 2: силуэт + шёпот" },
				{ "Scare_3_VietcongAmbush", false, 1, "Скример 3: засада" },
				{ "Scare_4_UnderwaterGhost", false, 0.9, "Скример 4: призрак под водой" },
				{ "Scare_5_LightsFlicker", false, 0.8, "Скример 5: мерцание света" },
				{ "Scare_FalseFootsteps", false, 0.7, "Ложные шаги позади" },
				{ "Scare_Ending5Stinger", false, 1, "Стингер концовки 5 (ложный выход)" },
			} },
			{ "Underwater", 0.8, {
				{ "Water_Splash", false, 0.8, "Всплеск при входе в воду" },
				{ "Water_Bubbles", true, 0.6, "Бульканье воды / пузыри" },
				{ "Water_SwimLoop", true, 0.5, "Плавание" },
				{ "Water_Submerge", false, 0.7, "Погружение" },
				{ "Water_Emerge", false, 0.7, "Всплытие + вдох" },
				{ "Water_Drowning", false, 0.9, "Захлёбывание" },
			} },
		}
		for _, groupDef in ipairs(SOUND_PLAN) do
			local group = make("SoundGroup", { Name = groupDef[1], Volume = groupDef[2] }, SoundService)
			tag(group, "HorrorSoundGroup")
			-- эхо туннелей (включается скриптом, когда игрок под землёй)
			make("ReverbSoundEffect", { Name = "TunnelReverb", Enabled = groupDef[1] ~= "Underwater", DecayTime = 2.4, Density = 0.9, Diffusion = 0.7, DryLevel = -2, WetLevel = -6, Priority = 1 }, group)
			-- приглушение под водой (для группы Underwater включено всегда)
			make("EqualizerSoundEffect", { Name = "UnderwaterMuffle", Enabled = groupDef[1] == "Underwater", HighGain = -42, MidGain = -14, LowGain = 3, Priority = 2 }, group)
			for _, s in ipairs(groupDef[3]) do
				local sound = make("Sound", { Name = s[1], SoundId = "", Looped = s[2], Volume = s[3], SoundGroup = group, RollOffMaxDistance = 90 }, group)
				attrs(sound, { Description = s[4], Placeholder = true })
				tag(sound, "SoundPlaceholder")
			end
		end
	end

	---------------------------------------------------------------------------
	-- 3. REPLICATEDSTORAGE — Remotes, GameConfig, Animations
	---------------------------------------------------------------------------
	local Assets = folder("Assets", ReplicatedStorage)
	do
		local remotes = folder("Remotes", ReplicatedStorage)
		local REMOTE_EVENTS = {
			{ "LobbyAction", "Both", "Готов/не готов, выбор режима Друзья/Публичная" },
			{ "StartGame", "ServerToClient", "Старт матча: телепорт на поверхность, выдача снаряжения" },
			{ "FirePistol", "ClientToServer", "Выстрел: origin, direction; сервер валидирует Ammo" },
			{ "ToggleFlashlight", "ClientToServer", "Вкл/выкл фонаря, сервер считает Battery" },
			{ "CrouchState", "ClientToServer", "Состояние: Stand / Crawl" },
			{ "PlaceWallMark", "ClientToServer", "Метка на стене: position, normal, markType" },
			{ "ToggleMap", "Both", "Открыть/закрыть старую карту (если найдена)" },
			{ "PickupItem", "Both", "Подбор предмета / синхронизация инвентаря команды" },
			{ "TriggerJumpscare", "ServerToClient", "Запуск скримера: scareId, параметры" },
			{ "OxygenUpdate", "ServerToClient", "Кислород игрока под водой" },
			{ "TrapTriggered", "ServerToClient", "Сработала ловушка: тип, позиция" },
			{ "MonsterEvent", "ServerToClient", "События монстра: Spawn / Chase / Lost / Attack" },
			{ "TriggerEnding", "ServerToClient", "Показ концовки: endingId, статистика" },
			{ "QuickChat", "Both", "Быстрый чат: индекс фразы клиент→сервер, текст сервер→клиент" },
		}
		for _, def in ipairs(REMOTE_EVENTS) do
			local re = make("RemoteEvent", { Name = def[1] }, remotes)
			attrs(re, { Direction = def[2], Description = def[3] })
			tag(re, "HorrorRemote")
		end
		local REMOTE_FUNCTIONS = {
			{ "GetLobbyState", "Список игроков, готовность, режим" },
			{ "GetUnlockedEndings", "Открытые концовки игрока (DataStore) для доски X/5" },
			{ "RequestTeamInventory", "Квестовые предметы команды (карта, документы, C4, записки)" },
		}
		for _, def in ipairs(REMOTE_FUNCTIONS) do
			local rf = make("RemoteFunction", { Name = def[1] }, remotes)
			attrs(rf, { Direction = "ClientToServer", Description = def[2] })
			tag(rf, "HorrorRemote")
		end

		local config = make("ModuleScript", { Name = "GameConfig" }, ReplicatedStorage)
		config.Source = [==[
-- GameConfig — единый источник констант (сгенерирован BuildTunnelHorrorTemplate)
local GameConfig = {}

GameConfig.GameTitle = "Tunnel Rats: Cu Chi '67"
GameConfig.MaxPlayers = 4 -- размер отряда
GameConfig.HubCapacity = 30 -- физический хаб на 30 спавнов
GameConfig.SquadSize = 4 -- максимумplayers в одном отряде
GameConfig.MatchPlaceId = 0 -- 0 = текущий плейс; укажите ID плейса для production
GameConfig.UsePlaceTeleport = false -- true только после заполнения MatchPlaceId
GameConfig.MinPlayersToStart = 1
GameConfig.LobbyCountdown = 5 -- сек после того, как все нажали «Готов»

GameConfig.Pistol = {
	StartAmmo = 7, -- ровно 7 патронов на старте
	MaxAmmo = 7,
	Damage = 50,
	FireCooldown = 0.45,
	Range = 180,
	AmmoPerPickup = 2, -- патроны — редкость
}

GameConfig.Flashlight = {
	MaxBattery = 100,
	DrainPerSecond = 1.35, -- ~74 секунды непрерывного света
	FlickerBelow = 20, -- % заряда, с которого начинается мерцание
	FlickerMinInterval = 0.05,
	FlickerMaxInterval = 0.6,
	ChargePerPickup = 35,
	Range = 42,
	Angle = 58,
	Brightness = 2.2,
}

GameConfig.Movement = {
	WalkSpeed = 10,
	SprintSpeed = 15,
	CrawlSpeed = 5,
	SwimSpeed = 8,
	CrawlCameraOffsetY = -2.2,
	CrawlHeightLimit = 3.2, -- высота лаза в studs
	StaminaMax = 100,
	StaminaDrainPerSecond = 18,
	StaminaRegenPerSecond = 12,
}

GameConfig.Oxygen = {
	Max = 100,
	DrainPerSecond = 5, -- 20 секунд под водой
	RegenPerSecond = 30, -- на поверхности и в воздушном кармане
	GhostThreshold = 0.30, -- <30% — шанс скримера UnderwaterGhost
	DrownDamagePerSecond = 15,
}

GameConfig.WallMarks = {
	MaxPerPlayer = 12, -- лимит меток на игрока (старые стираются)
	Cooldown = 1.5,
	MaxDistance = 10, -- дальность луча Raycast до стены
	SurfaceOffset = 0.03,
	Types = { "Arrow", "Cross", "Skull", "Safe" },
	Symbols = { Arrow = "➔", Cross = "✖", Skull = "☠", Safe = "✔", Exit = "EXIT" },
}

GameConfig.C4 = {
	Timer = 45, -- секунд на побег после закладки (Концовка 2)
	BlastRadius = 60,
	PlantHoldTime = 4,
}

GameConfig.Vietcong = {
	Health = 100,
	WalkSpeed = 9,
	ChaseSpeed = 13,
	VisionRange = 45,
	HearingRange = 30,
	Damage = 25,
	FireCooldown = 1.6,
}

GameConfig.Monster = {
	Health = 100000, -- неуязвим для пистолета, отпугивается светом
	CrawlSpeed = 12,
	ChaseSpeed = 19,
	SpawnChancePerMinute = 0.18, -- «редкий»
	FlashlightStunTime = 2.5,
	KillDistance = 4,
	JumpscareCamDistance = 2.5,
}

GameConfig.Scares = {
	{ Id = 1, Name = "Scare_MonsterJumpscare", Cooldown = 120, OneShot = false },
	{ Id = 2, Name = "Scare_Hallucination", Cooldown = 90, OneShot = false },
	{ Id = 3, Name = "Scare_VietcongAmbush", Cooldown = 0, OneShot = true },
	{ Id = 4, Name = "Scare_UnderwaterGhost", Cooldown = 60, OneShot = false },
	{ Id = 5, Name = "Scare_LightsFlicker", Cooldown = 75, OneShot = false },
}

GameConfig.Endings = {
	{
		Id = 1, Key = "Extraction", BadgeId = 0,
		Title = "Эвакуация",
		Description = "Вы нашли документы, выбрались через настоящий выход и дождались вертолёта. Все выжившие улетают вместе.",
		Requires = { "Intel_Documents", "Exit_True", "Radio_Call" },
	},
	{
		Id = 2, Key = "BuryTheTunnels", BadgeId = 0,
		Title = "Похоронить туннели",
		Description = "C4 заложен на несущей опоре. 45 секунд — и туннели Кути перестали существовать.",
		Requires = { "Explosives_C4", "Blast_Anchor", "EscapeInTime" },
	},
	{
		Id = 3, Key = "BreakTheCurse", BadgeId = 0,
		Title = "Снять проклятие",
		Description = "Три записки ритуала привели к алтарю. Выстрел в проклятое сердце — и тварь из туннелей исчезла навсегда.",
		Requires = { "RitualNote_1", "RitualNote_2", "RitualNote_3", "CursedHeart_Shot" },
	},
	{
		Id = 4, Key = "Betrayal", BadgeId = 0,
		Title = "Предательство",
		Description = "Ты улетел немедленно. Напарники остались внизу, и рация ещё долго хрипела их голосами.",
		Requires = { "Exit_True", "LeaveNowButton", "TeammatesAliveBelow" },
	},
	{
		Id = 5, Key = "FalseExit", BadgeId = 0,
		Title = "Ложный выход",
		Description = "Свет в конце туннеля оказался приманкой. Наверху вас уже ждали.",
		Requires = { "Exit_False" },
	},
}

GameConfig.Tags = {
	Pickup = "Pickup", QuestItem = "QuestItem", RitualNote = "RitualNote", WallMark = "WallMark",
	CrawlZone = "CrawlZone", WaterVolume = "WaterVolume", AirPocket = "AirPocket",
	TrapTrigger = "TrapTrigger", ScareTrigger = "ScareTrigger", EnemySpawn = "EnemySpawn",
	PatrolWaypoint = "PatrolWaypoint", ExitTrigger = "ExitTrigger", BlastAnchor = "BlastAnchor",
	CursedHeart = "CursedHeart", TunnelLamp = "TunnelLamp",
}

return GameConfig
]==]
		attrs(config, { Version = "1.0", GeneratedBy = BUILD_NAME })

		local animations = folder("Animations", ReplicatedStorage)
		local ANIMS = {
			{ "Player_Crawl", "Movement", true, "Ползание по-пластунски" },
			{ "Player_PistolHold", "Action", true, "Удержание пистолета" },
			{ "Player_PistolFire", "Action2", false, "Отдача при выстреле" },
			{ "Player_FlashlightHold", "Action", true, "Удержание фонаря" },
			{ "Player_ReadMap", "Action", true, "Чтение бумажной карты двумя руками" },
			{ "Player_DrawMark", "Action2", false, "Рисование метки мелом на стене" },
			{ "Vietcong_Walk", "Movement", true, "Патруль вьетнамца" },
			{ "Vietcong_Shoot", "Action", false, "Выстрел из винтовки" },
			{ "Monster_Crawl", "Movement", true, "Ползущий монстр" },
			{ "Monster_Jumpscare", "Action4", false, "Атака в камеру (JumpscareCamAnchor)" },
		}
		for _, def in ipairs(ANIMS) do
			local anim = make("Animation", { Name = def[1], AnimationId = "" }, animations)
			attrs(anim, { Priority = def[2], Looped = def[3], Description = def[4], Placeholder = true })
			tag(anim, "AnimationPlaceholder")
		end
	end
