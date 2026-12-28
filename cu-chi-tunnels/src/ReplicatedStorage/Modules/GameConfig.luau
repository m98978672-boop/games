--!nonstrict
--[[
	GameConfig — единственный источник правды для всей игры «CU CHI 1968».
	Путь в Explorer: ReplicatedStorage/Modules/GameConfig (ModuleScript)

	Правило проекта: ни один скрипт не хардкодит имена RemoteEvent, атрибутов,
	тегов или размеров туннелей. Всё берётся отсюда. Так серверные Script и
	клиентские LocalScript физически не могут разойтись в именах.
]]

local GameConfig = {}

GameConfig.Version = "1.0.0"
GameConfig.Title = "CU CHI 1968 — ТУННЕЛИ ЖЕЛЕЗНОГО ТРЕУГОЛЬНИКА"
GameConfig.MinimumRobloxVersion = "R15"

-- ===========================================================================
-- 1. СЕССИЯ, ОТРЯД, ЛОББИ
-- ===========================================================================
GameConfig.Session = {
	MinSquad = 1,
	MaxSquad = 4, -- отряд 1..4 (сценарий рассчитан на 4)
	LobbyCapacity = 30, -- лобби-лагерь на 30 игроков
	MaxRooms = 24, -- сколько комнат одновременно держит LobbyManager
	PasswordDigits = 4,
	RoomIdLength = 6,
	-- Продакшен: true — отряд уезжает на зарезервированный сервер через TeleportService.
	-- В Roblox Studio и при false — карта генерируется сразу в текущем сервере
	-- и отряд телепортируется к люку в земле (удобно тестировать кнопкой Play).
	UsePlaceTeleport = false,
	TeleportPlaceId = 0, -- сюда вписать PlaceId отдельного места-забега
	LobbyToRunDelay = 2.5, -- секунды «затемнения» перед высадкой
	RoundTimeLimit = 60 * 60, -- жёсткий предохранитель на забег, секунд
}

-- ===========================================================================
-- 2. REMOTE-КОНТРАКТ
-- Имена создаёт Command Bar скрипт; Net.EnsureAll() досоздаёт отсутствующие.
-- ===========================================================================
GameConfig.Remotes = {
	Folder = "Remotes",
	Events = {
		-- клиент -> сервер
		SetCrawl = "RE_SetCrawl",
		Fire = "RE_Fire",
		Flashlight = "RE_Flashlight",
		Chalk = "RE_Chalk",
		MapRequest = "RE_MapRequest",
		Interact = "RE_Interact",
		Pickup = "RE_Pickup",
		LobbyAction = "RE_LobbyAction",
		-- сервер -> клиент
		MapData = "RE_MapData",
		Notify = "RE_Notify",
		LobbyState = "RE_LobbyState",
		Jumpscare = "RE_Jumpscare",
		Objective = "RE_Objective",
		Ending = "RE_Ending",
		EnemyAlert = "RE_EnemyAlert",
		ChalkPaint = "RE_ChalkPaint",
	},
	Bindables = {
		-- сервер -> сервер, с возвратом значения (пикапы)
		GiveAmmo = "BE_GiveAmmo",
		GiveBattery = "BE_GiveBattery",
		HealPlayer = "BE_HealPlayer",
		SetDeployed = "BE_SetDeployed",
	},
	BindableEvents = {
		-- сервер -> сервер, без возврата (оркестрация забега)
		StartRound = "BE_StartRound",
		RequestEnding = "BE_RequestEnding",
		RoundPhase = "BE_RoundPhase",
	},
	-- Протокол Notify: (kind: string, a: any, b: any)
	NotifyKinds = {
		Shake = "Shake", -- a = сила 0..3, b = длительность сек
		Recoil = "Recoil", -- a = сила 0..2
		DryFire = "DryFire",
		Message = "Message", -- a = текст, b = длительность
		Flash = "Flash", -- a = цвет (Color3), b = длительность
		Hurt = "Hurt", -- a = сила вспышки урона 0..1
		Sector = "Sector", -- a = номер яруса 1..3
	},
}

-- ===========================================================================
-- 3. АТРИБУТЫ (состояние игрока/персонажа, видно и серверу, и клиенту)
-- ===========================================================================
GameConfig.Attributes = {
	Crawling = "Crawling", -- персонаж ползёт (пишет только сервер)
	Deployed = "Deployed", -- игрок уже в туннелях (не в лобби)
	Sector = "Sector", -- текущий ярус 1..3
	Ammo = "Ammo", -- патроны в пистолете
	AmmoReserve = "AmmoReserve",
	Battery = "Battery", -- 0..1
	FlashlightOn = "FlashlightOn",
	ChalkGlyph = "ChalkGlyph",
	ChalkCount = "ChalkCount",
	HasMap = "HasMap",
	HasIntel = "HasIntel",
	HasC4 = "HasC4",
	NotesFound = "NotesFound",
	Oxygen = "Oxygen", -- 0..1 (ярус 3)
	Bleeding = "Bleeding", -- кровотечение от пунджи/патрона
	Hobbled = "Hobbled", -- хромота
	Poisoned = "Poisoned", -- змея
	SafeZone = "SafeZone", -- лобби/поверхность: оружие заблокировано
	UIOpen = "UIOpen", -- строка: какое меню открыто (курсор свободен)
	HideInFirstPerson = "HideInFirstPerson",
	IsEnemy = "IsEnemy",
	TrapType = "TrapType",
	PickupType = "PickupType",
	HideInLobby = "HideInLobby",
	-- Часть 2: отряд, роли, прогресс забега
	SquadSlot = "SquadSlot", -- 1..4, выдаёт LobbyManager
	Role = "Role", -- Commander / Medic / RTO / Assault
	HasCrowbar = "HasCrowbar",
	ValvesTurned = "ValvesTurned",
	BulkheadOpen = "BulkheadOpen",
	C4Placed = "C4Placed",
	C4Timer = "C4Timer",
	Escaped = "Escaped",
	EndingId = "EndingId",
	InWater = "InWater",
	Downed = "Downed",
	CurrentRoom = "CurrentRoom",
}

GameConfig.Tags = {
	CrawlZone = "CrawlZone", -- невидимый триггер низкого лаза (сервер форсит ползание)
	CrawlCeiling = "CrawlCeiling",
	Enemy = "Enemy",
	Monster = "Monster",
	Trap = "Trap",
	Pickup = "Pickup",
	Interactable = "Interactable",
	Valve = "SectorValve",
	MapPart = "MapPart",
	ChalkMark = "ChalkMark",
	Water = "WaterVolume",
	Key = "KeyItem",
}

-- ===========================================================================
-- 4. ПЕРСОНАЖ, КАМЕРА, ПОЛЗАНИЕ
-- ===========================================================================
GameConfig.Character = {
	WalkSpeed = 13,
	CrawlSpeed = 4.5,
	JumpPower = 42,
	Health = 100,

	-- R15: рост стоя ≈ 5.2 стада. 5.6 — минимальный потолок, где можно встать.
	StandCeilingClearance = 5.6,
	CrawlCeilingClearance = 3.9,

	-- Смещения камеры относительно HumanoidRootPart (Z < 0 — вперёд)
	CameraOffsetStand = Vector3.new(0, 0.35, -0.45),
	CameraOffsetCrawl = Vector3.new(0, -1.9, -0.45),
	CrawlBlendSpeed = 6.5,
	CameraLerpSpeed = 9,

	-- Покачивание камеры при ходьбе (стад)
	Bob = {
		StandAmplitude = 0.055,
		StandFrequency = 9.2,
		CrawlAmplitude = 0.09,
		CrawlFrequency = 5.4,
		HorizontalRatio = 1.7,
		SpeedForFullBob = 11,
	},

	-- Оружие «плавает» при повороте мыши
	Sway = {
		MaxDegrees = 2.6,
		FollowSpeed = 9,
		DecaySpeed = 3.2,
		MouseSensitivityScale = 0.25,
	},

	-- Углы процедурного ползания (градусы, локальные оси McMotor6D.Transform)
	CrawlPose = {
		Waist = Vector3.new(-52, 0, 0),
		Neck = Vector3.new(46, 0, 0),
		LeftUpperArm = Vector3.new(-72, 0, 18),
		RightUpperArm = Vector3.new(-72, 0, -18),
		LeftLowerArm = Vector3.new(-26, 0, 0),
		RightLowerArm = Vector3.new(-26, 0, 0),
		LeftUpperLeg = Vector3.new(38, 0, -6),
		RightUpperLeg = Vector3.new(38, 0, 6),
		LeftLowerLeg = Vector3.new(-30, 0, 0),
		RightLowerLeg = Vector3.new(-30, 0, 0),
	},
	-- Размах перебирания руками/ногами при ползании (градусы)
	CrawlStride = {
		Arms = 24,
		Legs = 16,
	},
}

-- ===========================================================================
-- 5. СНАРЯЖЕНИЕ
-- ===========================================================================
GameConfig.Pistol = {
	Name = "Pistol",
	M1911Magazine = 7, -- ровно 7 патронов на старте, без запаса
	AmmoStart = 7,
	AmmoMax = 7 * 3,
	AmmoPerBox = 7,
	FireCooldown = 0.42,
	Range = 240,
	Damage = 32,
	HeadshotMultiplier = 3.5,
	SpreadDegrees = 0.75,
	MuzzleFlashSeconds = 0.07,
	RecoilShake = 0.55,
	MaxOriginDistanceFromHead = 9, -- античит: выстрел должен идти от персонажа
}

GameConfig.Flashlight = {
	FullBatterySeconds = 165, -- ~2.75 минуты активного света
	LowBatteryThreshold = 0.2,
	Range = 58,
	Angle = 42,
	Brightness = 1.9,
	Shadows = true,
	Flicker = {
		MinInterval = 0.04,
		MaxInterval = 0.22,
		DutyCycle = 0.55,
	},
}

GameConfig.Chalk = {
	Glyphs = { "arrow", "cross", "skull", "check" },
	Range = 15,
	Cooldown = 0.35,
	MaxMarksPerPlayer = 24,
	MaxMarksTotal = 60,
	MaxOriginDistanceFromHead = 9,
	Thickness = 0.09,
	Color = Color3.fromRGB(228, 226, 210),
	Transparency = 0.12,
	Material = Enum.Material.Slate,
	LifetimeSeconds = 0, -- 0 = до конца раунда
}

GameConfig.Map = {
	PickupName = "OldPaperMap_Pickup",
	OverlayGui = "OldMapOverlay",
	MaxAcquisitionRange = 12,
}

GameConfig.Tools = {
	FolderInReplicatedStorage = "Tools",
	PistolTemplate = "Pistol",
	-- Все детали Tool обязаны быть такими (EquipmentSystem приводит их к норме)
	PartRules = {
		Anchored = false,
		CanCollide = false,
		Massless = true,
	},
}

-- ===========================================================================
-- 6. ГЕОМЕТРИЯ КАРТЫ (студа) — под R15 игрока
-- ===========================================================================
GameConfig.Tunnel = {
	InnerWidth = 6, -- свободный проход по X
	WalkHeight = 7, -- свободная высота обычного коридора
	CrawlWidth = 5,
	CrawlHeight = 3.6, -- лаз: только ползком
	SegmentLength = 24,
	WallThickness = 2,
	FloorThickness = 2,
	DoorWidth = 7,
	DoorHeight = 7,
	ConnectorName = "EntryPoint",
	ExitConnectorName = "ExitPoint",
	BranchConnectorName = "ExitPoint_B",
	ConnectorSize = Vector3.new(0.5, 0.5, 0.5),
	SectorY = {
		[1] = -25,
		[2] = -65,
		[3] = -105,
	},
	SectorNames = {
		[1] = "ЗЕМЛЯНЫЕ ЛАЗЫ",
		[2] = "ПОДЗЕМНЫЙ КОМПЛЕКС",
		[3] = "ЗАТОПЛЕННЫЕ КАТАКОМБЫ",
	},
	SegmentCounts = {
		[1] = { Min = 12, Max = 16 },
		[2] = { Min = 18, Max = 24 },
		[3] = { Min = 12, Max = 16 },
	},
	GenerationRetries = 15,
	WaterLevel = {
		[3] = -3.5, -- относительно пола яруса 3 (полузатопленные участки)
	},
}

-- Параметры процедурного забега (MapGenerator / RoundDirector / TrapSystem)
GameConfig.Round = {
	StartSector = 1,
	BranchChance = 0.55, -- шанс вырастить ветку от ExitPoint_B
	BranchSteps = { Min = 1, Max = 3 },
	MaxBranchesPerSector = 4,
	TrapCountPerSector = { [1] = 6, [2] = 8, [3] = 5 },
	EnemyCountPerSector = { [1] = 2, [2] = 4, [3] = 3 },
	RoomOverlapPadding = 3, -- стадов между префабами (проверка GetBoundingBox)
	PlacementAttempts = 6, -- попыток поставить один префаб до отката
	SectorSeedAttempts = 15, -- Retry-Seed: до 15 пересевов яруса
	DeadEndCount = { [1] = 3, [2] = 4, [3] = 2 },
	C4EscapeSeconds = 45,
	C4NoiseRadius = 400,
	OxygenDrainSeconds = 40, -- полный баллон под водой
	OxygenRefillPerSecond = 0.45,
	LowOxygenThreshold = 0.3,
	ValveNoiseRadius = 160,
	MonsterFlickerLead = 4,
	SurviveLogSeconds = 10,
	TransitionRoomSize = 14,
	TransitionShaftHeight = 40,
}

GameConfig.Roles = {
	[1] = "Commander",
	[2] = "Medic",
	[3] = "RTO",
	[4] = "Assault",
}

GameConfig.Rooms = {
	HQ = "Room_HQ",
	Warehouse = "Room_Warehouse",
	Medbay = "Room_Medbay",
	Torture = "Room_Torture",
	DeepSector = "Room_DeepSector",
	Barracks = "Room_Barracks",
	Radio = "Room_Radio",
	Collapse = "Room_Collapse",
	Altar = "SecretAltarRoom",
	Extraction = "Map_Extraction",
}

GameConfig.Objectives = {
	Crowbar = "RustKey_Crowbar",
	ValvesRequired = 3,
	Bulkhead = "BulkheadGate",
	Intel = "Intel_Documents",
	Notes = { "RitualNote_1", "RitualNote_2", "RitualNote_3" },
	C4 = "Explosives_C4",
	BlastAnchor = "Blast_Anchor",
	CursedHeart = "CursedHeart",
	ExitTrue = "Exit_True",
	ExitFalse = "Exit_False",
	JumpscareAnchor = "JumpscareCamAnchor",
}

-- ===========================================================================
-- 7. ЛОВУШКИ И ВРАГИ (данные для Part 2: TrapSystem / EnemyAI)
-- ===========================================================================
GameConfig.Traps = {
	PunjiPit = {
		Type = "Trap_PunjiPit",
		Damage = 18,
		BleedSeconds = 20,
		EscapePrompts = 4,
	},
	BambooWhip = {
		Type = "Trap_BambooWhip",
		Damage = 24,
		SafeIfCrawling = true,
	},
	SpikedPendulum = {
		Type = "Trap_SpikedPendulum",
		Damage = 30,
		SwingSeconds = 6,
	},
	TripwireGrenade = {
		Type = "Trap_TripwireGrenade",
		Damage = 65,
		FuseSeconds = 1.2,
		ExplosionRadius = 14,
		NoiseRadius = 90,
	},
	CartridgeSpike = {
		Type = "Trap_CartridgeSpike",
		Damage = 14,
		HobbleSeconds = 25,
	},
	SpiderHole = {
		Type = "Trap_SpiderHole",
		Damage = 8,
		AmbushChance = 0.35,
	},
	BambooViper = {
		Type = "Trap_BambooViper",
		Damage = 6,
		PoisonSeconds = 15,
	},
	FalseCollapse = {
		Type = "Trap_FalseCollapse",
		Damage = 10,
		BlockSeconds = 12,
	},
}

GameConfig.Enemies = {
	Scout = {
		Model = "NPC_Vietcong_Scout",
		Health = 40,
		WalkSpeed = 10,
		Damage = 9,
		Weapon = "AK-47",
		SightRange = 55,
		HearingRadius = 45,
	},
	Guard = {
		Model = "NPC_Vietcong_Guard",
		Health = 70,
		WalkSpeed = 8.5,
		Damage = 13,
		Weapon = "SKS",
		SightRange = 70,
		HearingRadius = 55,
	},
	Sapper = {
		Model = "NPC_Vietcong_Sapper",
		Health = 55,
		WalkSpeed = 12,
		Damage = 22,
		Weapon = "Мачете",
		SightRange = 35,
		HearingRadius = 70,
	},
	Monster = {
		Model = "Monster_TunnelHorror",
		Health = 100000, -- неубиваемый: только отступление/свет
		WalkSpeed = 17,
		Damage = 80,
		SpawnInterval = { Min = 120, Max = 240 },
		JumpscareRange = 9,
		JumpscareSeconds = 1.6,
		FlickerLeadSeconds = 4,
	},
	HeadshotParts = { "Head" },
}

-- ===========================================================================
-- 8. КОНЦОВКИ
-- ===========================================================================
GameConfig.Endings = {
	Evacuation = { Id = "evac", Title = "ЭВАКУАЦИЯ НА РАССВЕТЕ", Number = 1 },
	Buried = { Id = "buried", Title = "ПОГРЕБЁННЫЕ ЗАЖИВО", Number = 2 },
	Curse = { Id = "curse", Title = "ТАЙНА ПРОКЛЯТИЯ", Number = 3 },
	RatHole = { Id = "rat", Title = "КРЫСИНАЯ НОРА", Number = 4 },
	FalseExit = { Id = "false", Title = "ЛОЖНЫЙ ВЫХОД", Number = 5 },
	Total = 5,
}

-- ===========================================================================
-- 9. ИНТЕРФЕЙС / ИМЕНА ЭЛЕМЕНТОВ STARTERGUI
-- ===========================================================================
GameConfig.Ui = {
	Hud = "HorrorHUD",
	Lobby = "LobbyUI",
	MapOverlay = "OldMapOverlay",
	MarkWheel = "WallMarkWheel",
	Ending = "EndingScreenUI",
	Reticle = "Reticle",
	MenuScreens = { "OldMapOverlay", "WallMarkWheel", "EndingScreenUI" },
	Colors = {
		Paper = Color3.fromRGB(198, 184, 152),
		Ink = Color3.fromRGB(38, 32, 24),
		Blood = Color3.fromRGB(122, 18, 14),
		Olive = Color3.fromRGB(74, 82, 52),
		Black = Color3.fromRGB(6, 6, 6),
	},
	-- Плёночное зерно: встроенная текстура клиента (не требует модерации/загрузки).
	FilmGrainTexture = "rbxasset://textures/particles/smoke_main.dds",
}

-- ===========================================================================
-- 10. КЛАВИШИ
-- ===========================================================================
GameConfig.Keys = {
	-- Основные
	Flashlight = Enum.KeyCode.F,
	MarkWheel = Enum.KeyCode.G,
	Map = Enum.KeyCode.M,
	Crawl = Enum.KeyCode.C,
	CrawlAlt = Enum.KeyCode.LeftControl,
	CloseMenu = Enum.KeyCode.Escape,
	-- Выбор значка мелом, пока открыто колесо
	GlyphKeys = {
		[Enum.KeyCode.One] = "arrow",
		[Enum.KeyCode.Two] = "cross",
		[Enum.KeyCode.Three] = "skull",
		[Enum.KeyCode.Four] = "check",
	},
}

-- ===========================================================================
-- 11. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ (общие для сервера и клиента)
-- ===========================================================================
function GameConfig.GetSectorY(sector)
	return GameConfig.Tunnel.SectorY[sector] or 0
end

function GameConfig.GetSectorName(sector)
	return GameConfig.Tunnel.SectorNames[sector] or "НЕИЗВЕСТНЫЙ ЯРУС"
end

function GameConfig.GetWalkSpeed(isCrawling, isHobbled)
	local speed = isCrawling and GameConfig.Character.CrawlSpeed or GameConfig.Character.WalkSpeed
	if isHobbled then
		speed *= 0.55
	end
	return speed
end

function GameConfig.IsDeployed(player)
	return player:GetAttribute(GameConfig.Attributes.Deployed) == true
end

function GameConfig.IsCrawling(character)
	return character ~= nil and character:GetAttribute(GameConfig.Attributes.Crawling) == true
end

function GameConfig.IsEnemy(model)
	return model ~= nil and (model:GetAttribute(GameConfig.Attributes.IsEnemy) == true)
end

return GameConfig
