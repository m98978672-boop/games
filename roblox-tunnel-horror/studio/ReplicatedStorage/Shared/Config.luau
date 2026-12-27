--!strict
--[[
	Config — единственный источник чисел, имён объектов и профилей света для всей игры
	(этапы 1–5). Клиент и сервер читают один и тот же модуль, поэтому баланс и названия
	никогда не разъезжаются.

	Куда положить: ReplicatedStorage/Shared/Config  (ModuleScript)
	Кто требует: ServerScriptService/GameServer, StarterPlayerScripts/ClientBootstrap и все их модули.
]]

export type LobbyMode = "Friends" | "Public"
export type Phase = "Idle" | "Waiting" | "Countdown" | "Loading" | "InMatch" | "Results"
export type NoticeTone = "info" | "warn" | "error"
export type WorldZone = "Lobby" | "Surface" | "Tunnels" | "Underwater"

export type MemberPublic = {
	userId: number,
	name: string,
	displayName: string,
	ready: boolean,
	isHost: boolean,
	slot: number,
	role: number,
	roleName: string,
}

export type BrowserEntry = {
	roomId: string,
	name: string,
	hostName: string,
	mode: LobbyMode,
	players: number,
	maxPlayers: number,
	passwordRequired: boolean,
	phase: Phase,
}

export type Snapshot = {
	phase: Phase,
	mode: LobbyMode,
	hostUserId: number?,
	members: { MemberPublic },
	countdownEndsAt: number?,
	serverTime: number,
	maxPlayers: number,
	minPlayers: number,
	canStartNow: boolean,
	-- Поля этапа 6 optional, чтобы старый клиент продолжал читать снимок.
	roomId: string?,
	roomName: string?,
	passwordRequired: boolean?,
	hubCapacity: number?,
	browser: { BrowserEntry }?,
}

export type AtmosphereProfile = {
	clockTime: number,
	brightness: number,
	ambient: Color3,
	outdoorAmbient: Color3,
	exposureCompensation: number,
	fogStart: number,
	fogEnd: number,
	fogColor: Color3,
	atmosphereDensity: number,
	atmosphereHaze: number,
	atmosphereDecay: Color3,
	tint: Color3,
	contrast: number,
	saturation: number,
	colorBrightness: number,
	bloomThreshold: number,
	bloomIntensity: number,
	blurSize: number,
	dofFarIntensity: number,
	dofFocusDistance: number,
}

local Config = {}

-- ------------------------------------------------------------------ лобби
Config.MAX_PLAYERS = 4 -- размер отряда, а не вместимость хаба
Config.HUB_MAX_PLAYERS = 30 -- 30 физических точек спавна в Map_Lobby
Config.SQUAD_SIZE = 4
Config.READY_COUNTDOWN = 15 -- секунд до автостарта, когда все готовы
Config.MIN_PLAYERS_TO_START = 1 -- в Studio удобно тестировать одному
Config.HOST_START_MIN_PLAYERS = 1 -- «Начать высадку» доступно хосту уже с одним игроком
Config.RATE_LIMIT = { capacity = 12, refillPerSecond = 5 }
Config.CLIENT_COMMAND_COOLDOWN = 0.25
Config.NOTICE_TIME = 3.2

Config.LOBBY = {
	defaultMode = "Public" :: LobbyMode,
	autoJoin = false, -- true: игрок попадает в очередь сразу при заходе на сервер
	hubCapacity = 30,
	squadSize = 4,
	passwordLength = 4,
	browserRefreshSeconds = 2,
	defaultRoomName = "Отряд",
	freeCamera = true, -- Classic в хабе; LockFirstPerson включается в матче
}

-- ------------------------------------------------------------------ телепорт и матч
Config.TELEPORT = {
	fadeOut = 0.45,
	hold = 0.9,
	fadeIn = 0.7,
	freezeWalkSpeed = 0.8,
	characterTimeout = 4,
	surfaceRing = 7, -- радиус, по которому раскидываем игроков у входа в туннель
	restoreTolerance = 12, -- если персонаж уже у surface-спавна после телепорта — не трогаем
}

Config.MATCH = {
	invulnerabilityAfterTeleport = 1.5, -- чтобы не умереть от ловушки в кадре затемнения
}

-- ------------------------------------------------------------------ имена объектов в Explorer
local function spawnNames(prefix: string, count: number): { string }
	local names: { string } = {}
	for index = 1, count do
		table.insert(names, prefix .. index)
	end
	return names
end

Config.NAMES = {
	remotesFolder = "Remotes",
	lobbySpawns = spawnNames("LobbySpawn_", Config.HUB_MAX_PLAYERS),
	surfaceSpawns = spawnNames("SurfaceSpawn_", 4),
	lobbyFolder = "Map_Lobby",
	startZone = "StartZone",
	modeBoard = "ModeBoard",
	modeGui = "ModeGui",
	modeButtons = { Friends = "FriendsButton", Public = "PublicButton" },
	tunnelEntrance = "TunnelEntrance",
	lighting = {
		atmosphere = "HorrorAtmosphere",
		sky = "NightSky",
		colorCorrection = "HorrorColorCorrection",
		underwaterColorCorrection = "UnderwaterColorCorrection",
		bloom = "HorrorBloom",
		blur = "HorrorBlur",
		depthOfField = "HorrorDepthOfField",
	},
	soundGroups = { "Ambience", "SFX", "Player", "Enemies", "Jumpscares", "Underwater" },
	-- имена Sound, которые уже создаёт builder.lua в SoundService/<группа>
	ambience = {
		Lobby = { "Amb_LobbyRadioStatic", "Amb_Heartbeat" },
		Surface = { "Amb_JungleNight", "Amb_DistantArtillery" },
		Tunnels = { "Amb_TunnelDrone", "Amb_WaterDrips" },
		Underwater = { "Amb_TunnelDrone", "Amb_WaterDrips" },
	},
	ambienceVolume = {
		Lobby = { Amb_LobbyRadioStatic = 0.25, Amb_Heartbeat = 0.1 },
		Surface = { Amb_JungleNight = 0.55, Amb_DistantArtillery = 0.35 },
		Tunnels = { Amb_TunnelDrone = 0.45, Amb_WaterDrips = 0.3 },
		Underwater = { Amb_TunnelDrone = 0.22, Amb_WaterDrips = 0.4 },
	},
}

-- ------------------------------------------------------------------ атмосфера
Config.ATMOSPHERE_TWEEN = {
	time = 2.2,
	style = Enum.EasingStyle.Quad,
	direction = Enum.EasingDirection.Out,
}

Config.ATMOSPHERE = {
	Lobby = {
		clockTime = 0.35,
		brightness = 0.85,
		ambient = Color3.fromRGB(26, 24, 22),
		outdoorAmbient = Color3.fromRGB(38, 34, 30),
		exposureCompensation = -0.15,
		fogStart = 40,
		fogEnd = 400,
		fogColor = Color3.fromRGB(24, 22, 20),
		atmosphereDensity = 0.22,
		atmosphereHaze = 0.8,
		atmosphereDecay = Color3.fromRGB(96, 88, 76),
		tint = Color3.fromRGB(255, 246, 232),
		contrast = 0.02,
		saturation = -0.05,
		colorBrightness = 0.02,
		bloomThreshold = 1.4,
		bloomIntensity = 0.25,
		blurSize = 0,
		dofFarIntensity = 0.05,
		dofFocusDistance = 30,
	} :: AtmosphereProfile,

	Surface = {
		clockTime = 0.15, -- глухая ночь
		brightness = 0.42,
		ambient = Color3.fromRGB(8, 10, 12),
		outdoorAmbient = Color3.fromRGB(18, 24, 30),
		exposureCompensation = -0.5,
		fogStart = 12,
		fogEnd = 145,
		fogColor = Color3.fromRGB(12, 16, 14),
		atmosphereDensity = 0.46,
		atmosphereHaze = 2.4,
		atmosphereDecay = Color3.fromRGB(58, 70, 66),
		tint = Color3.fromRGB(148, 172, 186),
		contrast = 0.16,
		saturation = -0.28,
		colorBrightness = -0.06,
		bloomThreshold = 1.8,
		bloomIntensity = 0.18,
		blurSize = 0,
		dofFarIntensity = 0.12,
		dofFocusDistance = 22,
	} :: AtmosphereProfile,

	Tunnels = {
		clockTime = 0.15,
		brightness = 0.04,
		ambient = Color3.fromRGB(2, 2, 2),
		outdoorAmbient = Color3.fromRGB(0, 0, 0),
		exposureCompensation = -0.7,
		fogStart = 0,
		fogEnd = 32,
		fogColor = Color3.fromRGB(8, 7, 6),
		atmosphereDensity = 0.72,
		atmosphereHaze = 4,
		atmosphereDecay = Color3.fromRGB(40, 33, 26),
		tint = Color3.fromRGB(196, 176, 140),
		contrast = 0.24,
		saturation = -0.35,
		colorBrightness = -0.12,
		bloomThreshold = 2.2,
		bloomIntensity = 0.12,
		blurSize = 0,
		dofFarIntensity = 0.2,
		dofFocusDistance = 14,
	} :: AtmosphereProfile,

	Underwater = {
		clockTime = 0.15,
		brightness = 0.02,
		ambient = Color3.fromRGB(1, 3, 4),
		outdoorAmbient = Color3.fromRGB(0, 2, 3),
		exposureCompensation = -0.85,
		fogStart = 0,
		fogEnd = 18,
		fogColor = Color3.fromRGB(6, 14, 15),
		atmosphereDensity = 0.8,
		atmosphereHaze = 5,
		atmosphereDecay = Color3.fromRGB(26, 40, 40),
		tint = Color3.fromRGB(128, 186, 186),
		contrast = 0.3,
		saturation = -0.45,
		colorBrightness = -0.2,
		bloomThreshold = 2.6,
		bloomIntensity = 0.1,
		blurSize = 6,
		dofFarIntensity = 0.3,
		dofFocusDistance = 8,
	} :: AtmosphereProfile,
}

-- ------------------------------------------------------------------ игрок (этап 2 подключится сюда)
Config.PLAYER = {
	defaultWalkSpeed = 16,
	crawlWalkSpeed = 6,
	defaultJumpPower = 50,
	maxHealth = 100,
}

-- ------------------------------------------------------------------ этап 2: игрок, оружие, свет
Config.STAGE2 = {
	-- пистолет: ровно 7 патронов в магазине и ноль в запасе на старте матча
	magazine = 7,
	reserveStart = 0,
	reserveMax = 14,
	reloadTime = 1.15,
	fireCooldown = 0.42,
	range = 120,
	damage = 34,
	headMultiplier = 3, -- попадание в Head убивает вьетнамца с 1 выстрела (этап 4)
	ammoPickupAmount = 3,

	-- фонарик: короткий заряд, ниже 20% мерцает, потом тухнет
	batterySeconds = 150,
	batteryMax = 240,
	batteryPickupSeconds = 60,
	flickerBelow = 0.2,

	-- выносливость
	stamina = 100,
	sprintDrainPerSecond = 18,
	regenPerSecond = 12,
	regenDelay = 1.2,
	crawlRegenPerSecond = 6,
	sprintMinStamina = 12,

	-- скорости по стойкам (studs/s)
	speeds = { Stand = 16, Crouch = 8, Crawl = 5.5, Sprint = 24 },

	-- хитбокс ползания (правьте аккуратно: см. docs/STAGE-2.md, «если проваливается»)
	crawlRootSize = Vector3.new(2, 1.2, 2), -- R15: высоту корня можно уменьшать (есть HipHeight)
	crawlRootSizeR6 = Vector3.new(2, 2, 1), -- R6: HipHeight нет — высоту не трогаем, иначе персонаж висит
	crawlHipHeight = 0.4,

	statsHz = 8, -- частота пакетов PlayerStats на игрока
	tickHz = 10, -- частота серверного тика стамины/батареи

	-- клавиши (клиент читает отсюда, чтобы не было магии в коде)
	keys = {
		crawl = Enum.KeyCode.C,
		crouch = Enum.KeyCode.LeftControl,
		sprint = Enum.KeyCode.LeftShift,
		flashlight = Enum.KeyCode.F,
		reload = Enum.KeyCode.R,
	},
}

-- ------------------------------------------------------------------ камера (вид от первого лица)
Config.CAMERA = {
	firstPerson = true, -- хоррор от первого лица: колесо мыши не выбивает в третий вид
	fov = 70,
	sprintFov = 76,
	underwaterFov = 63,
	fovLerpSeconds = 0.35,
	zoomDistance = 0.5, -- CameraMinZoomDistance = CameraMaxZoomDistance
}

-- ------------------------------------------------------------------ этап 3: вода, кислород, ловушки
Config.STAGE3 = {
	-- кислород: полный баллон ~78 c под водой, на поверхности восстанавливается
	oxygenMax = 78,
	refillPerSecond = 26,
	drownDamagePerSecond = 11,
	warnThresholds = { 0.6, 0.35, 0.15 }, -- доли остатка, на которых сервер шлёт предупреждение
	drownWarnInterval = 4, -- как часто напоминать «воздуха нет»
	tickHz = 5,

	-- вода: части с тегом WaterVolume (builder.lua уже расставил их в Map_Underwater),
	-- они невидимы, поэтому сервер делает их видимой водой
	waterTags = { "WaterVolume" },
	airPocketTags = { "AirPocketModel" },
	waterMaterial = Enum.Material.Water,
	waterTransparency = 0.35,
	waterColor = Color3.fromRGB(46, 78, 76),
	submergedDepth = 0.25, -- насколько голова должна быть ниже поверхности
	envSpeedMultiplier = 0.72, -- под водой идём медленнее (сервер сам считает скорость)

	-- ловушки вьетнамцев: три типа, размечены тегами builder.lua
	traps = {
		punji = {
			tag = "Trap_PunjiPit",
			damage = 60,
			bleedSeconds = 30,
			rearmSeconds = 40,
			fall = "Trap_PunjiFall",
			enabled = true,
		},
		tripwire = {
			tag = "Trap_Tripwire",
			damage = 80,
			radius = 10,
			rearmSeconds = 75,
			snap = "Trap_TripwireSnap",
			blast = "Trap_GrenadeExplosion",
			enabled = true,
		},
		spiderhole = {
			tag = "Trap_SpiderHole",
			damage = 25,
			rearmSeconds = 50,
			open = "Trap_SpiderHoleOpen",
			enabled = true,
		},
	},
	defuseHoldTime = 1.6, -- сколько держать E на растяжке, чтобы обезвредить
	bleedDamagePerSecond = 1.2, -- кровотечение от пунджи (снимает аптечка)
	triggerSoundRange = 65, -- слышимость ловушки от места срабатывания
}

-- ------------------------------------------------------------------ этап 4: ИИ вьетнамцев и Монстр
Config.STAGE4 = {
	-- папка, куда сервер складывает живых NPC (чтобы клиенты и скрипты их видели)
	enemiesFolder = "Enemies",
	enemyTag = "Enemy",

	-- чемпионы-вьетконговцы: спавнятся на EnemySpawn с EnemyType = NPC_Vietcong
	vc = {
		health = 100,
		walkSpeed = 12,
		chaseSpeed = 17,
		-- зрение
		sightRange = 55,
		flashlightBonus = 1.7, -- игрок со включённым фонарём виден дальше
		crouchFactor = 0.72, -- присевшего/ползущего замечают позже
		sprintFactor = 1.15,
		fovDegrees = 130,
		-- слух
		hearRange = 95, -- выстрел игрока
		hearSprintRange = 26,
		-- бой
		attackRange = 42,
		fireInterval = 1.15,
		damage = 34, -- 3 попадания в корпус = смерть (100 HP), в голову — 102 = сразу
		headMultiplier = 3,
		accuracy = 0.55, -- 0..1, меньше = больше разброс
		spreadStuds = 3.6,
		loseSightAfter = 7, -- секунд преследования после потери контакта
		-- движение
		brainHz = 3,
		repathInterval = 1.4,
		arriveDistance = 3.5,
		patrolPause = 2.5,
		respawnAfter = 90, -- возрождение вьетнамца на своей точке
		corpseSeconds = 25,
		stepSoundRange = 30,
		stepSoundInterval = 0.65,
	},
	-- монстр: редкий, раз в 2–4 минуты, гасит фонарики, гул, догоняет
	monster = {
		enabled = true,
		firstSpawnMin = 120,
		firstSpawnMax = 240,
		nextSpawnMin = 120,
		nextSpawnMax = 240,
		lifetime = 95,
		walkSpeed = 15,
		brainHz = 4,
		repathInterval = 1.0,
		killRange = 6,
		damage = 100,
		growlInterval = 7,
		flickerRange = 65, -- в этом радиусе фонарики мерцают
		lightRange = 32, -- фонарь в лицо отгоняет
		retreatAfterLight = 3,
		proximityRange = 80,
		proximityHz = 1,
	},
}

-- ------------------------------------------------------------------ этап 5: скримеры, команда, концовки
Config.STAGE5 = {
	-- пять скримеров на готовых ScareTrigger (ScareId 1–5, Cooldown/OneShot/Chance читаются из карты)
	scares = {
		enabled = true,
		playerCooldown = 20, -- общий кулдаун скримеров на игрока
		maxPerPlayerPerMatch = 10,
		shakes = { [1] = 1.6, [2] = 0.5, [3] = 0.9, [4] = 1.1, [5] = 0.45 },
		freeze = { [1] = 1.4, [2] = 0, [3] = 0.6, [4] = 1.6, [5] = 0 },
		ghostOxygenPenalty = 12,
		-- картинки скримеров: вставь свои rbxassetid, пустая строка = процедурная вспышка
		images = {
			[1] = "",
			[2] = "",
			[3] = "",
			[4] = "",
			[5] = "",
		},
	},

	-- командные задачи: предметы, C4, сердце, выходы (этап 5)
	team = {
		notesRequired = 3,
		c4TimerFallback = 45,
		c4Damage = 55,
		c4DamageRadius = 40,
		objectiveDefault = "Спуститесь в туннели: найдите карту в штабе и документы у командира",
		objectiveC4 = "C4 у вас: заложите заряд на несущей опоре в глубоком секторе",
		objectiveC4Planted = "C4 тикает — уходите к выходу!",
		objectiveHeart = "Сердце проклятого на алтаре: три записки собраны — стреляйте",
		objectiveExitTrue = "Выход настоящий — ведите команду к свету",
		objectiveExitFalse = "Выход выглядит слишком легко…",
	},

	-- концовки и жизни
	endings = {
		lives = 2, -- возрождений на игрока за матч
		respawnDelay = 4.5,
		resultsSeconds = 9, -- сколько висит экран концовки до возврата в лобби
		saveUnlocked = true, -- DataStore; в Studio без API тихо пропускается
		dataStoreKey = "TunnelRats67_Endings_v1",
	},

	-- звуковой менеджер (клиент)
	sound = {
		maxVoices = 14,
		duckFactor = 0.35,
		duckSeconds = 3,
	},
}

-- ------------------------------------------------------------------ этап 6: хаб, солдаты, NPC и исторические ловушки
Config.STAGE6 = {
	hub = {
		capacity = 30,
		spawnColumns = 5,
		spawnRows = 6,
		cameraMode = "Classic",
	},
	soldiers = {
		folder = "PlayerModels",
		roles = {
			{ id = 1, template = "Soldier_1_Lead", name = "Боец 1", title = "Командир / Tunnel Rat" },
			{ id = 2, template = "Soldier_2_Medic", name = "Боец 2", title = "Медик" },
			{ id = 3, template = "Soldier_3_RTO", name = "Боец 3", title = "Радист" },
			{ id = 4, template = "Soldier_4_Heavy", name = "Боец 4", title = "Тяжёлый" },
		},
		headTransparency = 1,
		bodyTransparency = 1, -- локально для своего персонажа; остальные видят модель полностью
		retroTextureFilter = "Pixelated",
	},
	npc = {
		folder = "Enemies",
		variants = { "NPC_Vietcong_Scout", "NPC_Vietcong_Guard", "NPC_Vietcong_Sapper" },
		walkAnimation = "NPC_Walk",
		crouchAnimation = "NPC_Crouch",
		aimAnimation = "NPC_Aim",
		meleeAnimation = "NPC_Melee",
	},
	traps = {
		punji = {
			tag = "Trap_PunjiPit", damage = 35, bleedSeconds = 8, slowSeconds = 8,
			rearmSeconds = 18, rescueHoldTime = 1.2, enabled = true,
		},
		bambooWhip = {
			tag = "Trap_BambooWhip", damage = 40, crawlSeconds = 8,
			defuseHoldTime = 1.8, rearmSeconds = 20, enabled = true,
		},
		pendulum = {
			tag = "Trap_SpikedPendulum", damage = 50, shake = 1.35,
			dodgeWindow = 0.65, rearmSeconds = 16, enabled = true,
		},
		tripwireGrenade = {
			tag = "Trap_TripwireGrenade", damage = 75, radius = 12,
			fuseSeconds = 1.2, defuseHoldTime = 2, rearmSeconds = 24, enabled = true,
		},
		cartridgeSpike = {
			tag = "Trap_CartridgeSpike", damage = 30, lameSeconds = 8,
			oneShot = true, rearmSeconds = 0, enabled = true,
		},
		spiderHole = {
			tag = "Trap_SpiderHole", damage = 25, scareSeconds = 3,
			falseScareChance = 0.5, rearmSeconds = 35, enabled = true,
		},
		bambooViper = {
			tag = "Trap_BambooViper", damage = 8, poisonSeconds = 15,
			poisonDamagePerSecond = 0.8, medicHealMultiplier = 2,
			antidoteHoldTime = 1.4, rearmSeconds = 25, enabled = true,
		},
		falseCollapse = {
			tag = "Trap_FalseCollapse", damage = 20, blockSeconds = 12,
			rearmSeconds = 30, enabled = true,
		},
	},
}

-- ------------------------------------------------------------------ защита от эксплойтов
Config.LIMITS = {
	nameLength = 24, -- анти-спам длинных строк в Remote
	maxCommandPayloadBytes = 512,
}

-- ------------------------------------------------------------------ локализация
-- Выбор языка при заходе в игру; выбор сохраняется навсегда (UserSettings клиента).
Config.LOCALIZATION = {
	defaultLanguage = "ru",
	languages = { "ru", "en", "uk" },
	storageKey = "TunnelRats67_Language",
}

-- ------------------------------------------------------------------ настройки игрока
-- Тонкая настройка: всё хранится локально на клиенте (UserSettings) и не
-- отправляется на сервер — сервер никогда не доверяет настройкам игрока.
Config.SETTINGS = {
	storageKey = "TunnelRats67_Settings",
	-- 0..1 — громкости умножаются на базовые значения SoundGroup/Sound.
	masterVolume = 0.8,
	ambienceVolume = 0.9,
	sfxVolume = 0.9,
	jumpscareVolume = 1.0,
	-- масштаб FieldOfView от первого лица (0.8..1.3)
	cameraFovScale = 1.0,
	-- подсказки по управлению и тосты сервера
	hintsEnabled = true,
	subtitlesEnabled = true,
	-- тряска камеры (ловушки, скримеры)
	screenShakeEnabled = true,
	-- подсветка селекта ролей в лобби
	lobbyHighlightsEnabled = true,
}

-- ------------------------------------------------------------------ быстрый чат
-- Фразы доступны даже когда чат игрока заблокирован: сервер принимает только
-- индекс фразы, сам формирует текст и раздаёт всем — клиенты рисуют свои окна.
Config.QUICK_CHAT = {
	storageKey = "TunnelRats67_QuickChat",
	-- индексы 0..#phrases — ключ фразы; текст берётся из Localization.
	phrases = {
		"needAmmo",
		"needMedic",
		"enemyAhead",
		"trapAhead",
		"waitForMe",
		"letsGo",
		"help",
		"thanks",
		"reportIn",
		"holdPosition",
	},
	windowSeconds = 6, -- как долго окно чата держит последнее сообщение
	maxVisible = 4,
}

-- ------------------------------------------------------------------ антиспам чата
Config.RATE_LIMIT.chat = {
	capacity = 5, --Token bucket на быстрый чат
	refillPerSecond = 0.8,
	cooldown = 1.0, -- минимальный интервал между сообщениями, секунды
	maxStrikes = 3, -- страйков до временного мута
	muteSeconds = 30,
	maxPhraseIndex = 32,
}

return Config
