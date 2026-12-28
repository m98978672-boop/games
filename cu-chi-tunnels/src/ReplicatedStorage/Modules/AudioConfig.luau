--!nonstrict
--[[
	AudioConfig — вся звуковая библиотека игры.
	Путь в Explorer: ReplicatedStorage/Modules/AudioConfig (ModuleScript)

	ВАЖНО ПРО ЗВУКИ:
	* Id можно и нужно заменять на свои загруженные звуки вида rbxassetid://<id>.
	* По умолчанию стоят встроенные звуки клиента Roblox (rbxasset://sounds/...).
	  Они гарантированно существуют у каждого игрока, не проходят модерацию и
	  никогда не «отваливаются». Характер (страшный/глухой/жестяной) задаётся
	  питчем, громкостью и звуковыми группами с эффектами ниже.
	* Если SoundId всё-таки не загрузился за 5 секунд, AudioManager пишет:
	  warn("[AudioMissing]: <имя>", <SoundId>) — это требование проекта.
]]

local AudioConfig = {}

AudioConfig.LoadTimeoutSeconds = 5
-- Гарантированно встроенный звук клиента: подставляется, если Id не загрузился.
AudioConfig.FallbackSoundId = "rbxasset://sounds/uuhhh.mp3"
AudioConfig.Preload = true
AudioConfig.MaxConcurrent3D = 28 -- защита от «пулемётного» наложения звуков

-- Звуковые группы и эффекты на них создаются AudioManager'ом автоматически.
AudioConfig.Groups = {
	Master = {
		Name = "SFX_Master",
		Volume = 1,
		Effects = {},
	},
	Ambience = {
		Name = "SFX_Ambience",
		Volume = 0.55,
		Effects = {
			{ Class = "ReverbSoundEffect", Properties = { DecayTime = 4.5, Density = 0.6, Diffusion = 0.9, DryLevel = -6, WetLevel = -12 } },
		},
	},
	World = {
		Name = "SFX_World",
		Volume = 0.9,
		Effects = {
			{ Class = "ReverbSoundEffect", Properties = { DecayTime = 6, Density = 0.8, Diffusion = 1, DryLevel = -3, WetLevel = -9 } },
		},
	},
	Voice = {
		Name = "SFX_Voice",
		Volume = 0.8,
		Effects = {
			{ Class = "ReverbSoundEffect", Properties = { DecayTime = 8, Density = 0.9, Diffusion = 1, DryLevel = -8, WetLevel = -4 } },
		},
	},
	Gunshot = {
		Name = "SFX_Gunshot",
		Volume = 1,
		Effects = {
			{ Class = "DistortionSoundEffect", Properties = { Level = 0.55 } },
			{ Class = "EqualizerSoundEffect", Properties = { LowGain = 6, MidGain = -4, HighGain = 2 } },
			{ Class = "ReverbSoundEffect", Properties = { DecayTime = 3.2, Density = 0.7, Diffusion = 1, DryLevel = 0, WetLevel = -14 } },
		},
	},
	Impact = {
		Name = "SFX_Impact",
		Volume = 0.85,
		Effects = {},
	},
	Ui = {
		Name = "SFX_UI",
		Volume = 0.7,
		Effects = {},
	},
	-- Глухой подводный звук: подключается на Master, когда игрок под водой.
	Underwater = {
		Name = "SFX_Underwater",
		Effects = {
			{ Class = "EqualizerSoundEffect", Properties = { LowGain = 8, MidGain = -18, HighGain = -26 } },
			{ Class = "ReverbSoundEffect", Properties = { DecayTime = 2.2, Density = 1, Diffusion = 1, DryLevel = -4, WetLevel = -6 } },
		},
	},
}

--[[
	Поля записи:
	Id          — звук (встроенный rbxasset или ваш rbxassetid)
	Volume      — базовая громкость
	Group       — ключ из AudioConfig.Groups
	Pitch       — { мин, макс } случайный питч
	RollOffMin/Max — дистанция слышимости для 3D
	Looped      — зациклен ли
	Lifetime    — сколько живёт временный 3D-источник (сек), 0 = по длине звука
]]
AudioConfig.Sounds = {
	-- ===================== ШАГИ И ТЕЛО =====================
	FootstepMud = { Id = "rbxasset://sounds/splat.mp3", Volume = 0.22, Group = "Impact", Pitch = { 0.55, 0.72 }, RollOffMin = 2, RollOffMax = 26 },
	FootstepWood = { Id = "rbxasset://sounds/unsheath.mp3", Volume = 0.14, Group = "Impact", Pitch = { 0.45, 0.6 }, RollOffMin = 2, RollOffMax = 22 },
	FootstepWater = { Id = "rbxasset://sounds/action_swim.mp3", Volume = 0.3, Group = "Impact", Pitch = { 0.7, 0.9 }, RollOffMin = 2, RollOffMax = 28 },
	CrawlDrag = { Id = "rbxasset://sounds/swoosh.wav", Volume = 0.18, Group = "Impact", Pitch = { 0.35, 0.5 }, RollOffMin = 2, RollOffMax = 18 },
	LandHard = { Id = "rbxasset://sounds/impact_water.mp3", Volume = 0.4, Group = "Impact", Pitch = { 0.5, 0.7 }, RollOffMin = 2, RollOffMax = 30 },
	BoneSnap = { Id = "rbxasset://sounds/snap.mp3", Volume = 0.6, Group = "Impact", Pitch = { 0.4, 0.55 }, RollOffMin = 3, RollOffMax = 40 },
	HeartBeat = { Id = "rbxasset://sounds/bass.wav", Volume = 0.45, Group = "Voice", Pitch = { 0.18, 0.22 }, Looped = true },

	-- ===================== ПИСТОЛЕТ M1911 =====================
	PistolShot = { Id = "rbxasset://sounds/snap.mp3", Volume = 0.95, Group = "Gunshot", Pitch = { 0.42, 0.5 }, RollOffMin = 6, RollOffMax = 180 },
	PistolDryFire = { Id = "rbxasset://sounds/clickfast.wav", Volume = 0.5, Group = "Impact", Pitch = { 0.9, 1.1 }, RollOffMin = 2, RollOffMax = 30 },
	PistolReload = { Id = "rbxasset://sounds/metal.ogg", Volume = 0.45, Group = "Impact", Pitch = { 0.55, 0.7 }, RollOffMin = 2, RollOffMax = 28 },
	BulletImpact = { Id = "rbxasset://sounds/impact_water.mp3", Volume = 0.35, Group = "Impact", Pitch = { 0.8, 1.3 }, RollOffMin = 2, RollOffMax = 40 },

	-- ===================== ФОНАРИК =====================
	FlashlightClick = { Id = "rbxasset://sounds/clickfast.wav", Volume = 0.45, Group = "Ui", Pitch = { 0.75, 0.85 }, RollOffMin = 2, RollOffMax = 20 },
	FlashlightFizzle = { Id = "rbxasset://sounds/electronicpingshort.wav", Volume = 0.25, Group = "Ui", Pitch = { 0.3, 0.45 }, RollOffMin = 2, RollOffMax = 18 },
	BatteryDead = { Id = "rbxasset://sounds/electronicpingshort.wav", Volume = 0.4, Group = "Ui", Pitch = { 0.15, 0.22 }, RollOffMin = 2, RollOffMax = 20 },

	-- ===================== МЕЛ / КАРТА =====================
	ChalkDraw = { Id = "rbxasset://sounds/swoosh.wav", Volume = 0.2, Group = "Impact", Pitch = { 1.2, 1.6 }, RollOffMin = 2, RollOffMax = 24 },
	MapOpen = { Id = "rbxasset://sounds/unsheath.mp3", Volume = 0.32, Group = "Ui", Pitch = { 0.5, 0.62 }, RollOffMin = 2, RollOffMax = 18 },
	MapClose = { Id = "rbxasset://sounds/unsheath.mp3", Volume = 0.26, Group = "Ui", Pitch = { 0.65, 0.78 }, RollOffMin = 2, RollOffMax = 18 },

	-- ===================== МЕХАНИЗМЫ =====================
	ValveTurn = { Id = "rbxasset://sounds/metal.ogg", Volume = 0.75, Group = "World", Pitch = { 0.32, 0.42 }, RollOffMin = 6, RollOffMax = 120 },
	ValveScream = { Id = "rbxasset://sounds/metal.ogg", Volume = 0.85, Group = "World", Pitch = { 0.18, 0.26 }, RollOffMin = 10, RollOffMax = 160 },
	BulkheadOpen = { Id = "rbxasset://sounds/metal.ogg", Volume = 0.9, Group = "World", Pitch = { 0.25, 0.3 }, RollOffMin = 10, RollOffMax = 150 },
	DoorCreak = { Id = "rbxasset://sounds/unsheath.mp3", Volume = 0.5, Group = "World", Pitch = { 0.2, 0.3 }, RollOffMin = 5, RollOffMax = 70 },
	HatchOpen = { Id = "rbxasset://sounds/metal.ogg", Volume = 0.6, Group = "World", Pitch = { 0.5, 0.62 }, RollOffMin = 4, RollOffMax = 60 },

	-- ===================== ЛОВУШКИ =====================
	TrapPunjiHit = { Id = "rbxasset://sounds/splat.mp3", Volume = 0.8, Group = "Impact", Pitch = { 0.5, 0.6 }, RollOffMin = 3, RollOffMax = 60 },
	TrapBambooWhip = { Id = "rbxasset://sounds/swoosh.wav", Volume = 0.85, Group = "World", Pitch = { 0.45, 0.55 }, RollOffMin = 3, RollOffMax = 80 },
	TrapPendulum = { Id = "rbxasset://sounds/swoosh.wav", Volume = 0.7, Group = "World", Pitch = { 0.3, 0.4 }, RollOffMin = 3, RollOffMax = 70 },
	TrapTripwireBow = { Id = "rbxasset://sounds/electronicpingshort.wav", Volume = 0.7, Group = "World", Pitch = { 1.4, 1.6 }, RollOffMin = 5, RollOffMax = 90 },
	TrapExplosion = { Id = "rbxasset://sounds/bass.wav", Volume = 1, Group = "World", Pitch = { 0.35, 0.45 }, RollOffMin = 20, RollOffMax = 300 },
	TrapCartridge = { Id = "rbxasset://sounds/snap.mp3", Volume = 0.8, Group = "Gunshot", Pitch = { 0.6, 0.7 }, RollOffMin = 3, RollOffMax = 60 },
	TrapViper = { Id = "rbxasset://sounds/snap.mp3", Volume = 0.55, Group = "Impact", Pitch = { 1.6, 2 }, RollOffMin = 3, RollOffMax = 40 },
	TrapCollapse = { Id = "rbxasset://sounds/impact_water.mp3", Volume = 0.9, Group = "World", Pitch = { 0.3, 0.4 }, RollOffMin = 8, RollOffMax = 120 },
	TrapSpiderHole = { Id = "rbxasset://sounds/uuhhh.mp3", Volume = 0.7, Group = "Voice", Pitch = { 0.5, 0.6 }, RollOffMin = 4, RollOffMax = 70 },

	-- ===================== ВРАГИ =====================
	VietcongBreath = { Id = "rbxasset://sounds/uuhhh.mp3", Volume = 0.35, Group = "Voice", Pitch = { 0.3, 0.4 }, RollOffMin = 4, RollOffMax = 45 },
	VietcongAlert = { Id = "rbxasset://sounds/uuhhh.mp3", Volume = 0.7, Group = "Voice", Pitch = { 0.75, 0.9 }, RollOffMin = 5, RollOffMax = 60 },
	VietcongDeath = { Id = "rbxasset://sounds/uuhhh.mp3", Volume = 0.6, Group = "Voice", Pitch = { 0.28, 0.34 }, RollOffMin = 5, RollOffMax = 60 },
	AkShot = { Id = "rbxasset://sounds/snap.mp3", Volume = 0.9, Group = "Gunshot", Pitch = { 0.34, 0.42 }, RollOffMin = 8, RollOffMax = 200 },
	MacheteSwing = { Id = "rbxasset://sounds/swoosh.wav", Volume = 0.7, Group = "World", Pitch = { 0.6, 0.75 }, RollOffMin = 3, RollOffMax = 45 },
	FootstepsApproach = { Id = "rbxasset://sounds/splat.mp3", Volume = 0.3, Group = "World", Pitch = { 0.35, 0.45 }, RollOffMin = 4, RollOffMax = 40 },

	-- ===================== МОНСТР И СКРИМЕРЫ =====================
	MonsterGrowl = { Id = "rbxasset://sounds/bass.wav", Volume = 1, Group = "Voice", Pitch = { 0.12, 0.16 }, Looped = true },
	MonsterBreath = { Id = "rbxasset://sounds/uuhhh.mp3", Volume = 0.5, Group = "Voice", Pitch = { 0.22, 0.28 }, RollOffMin = 6, RollOffMax = 70 },
	MonsterScream = { Id = "rbxasset://sounds/uuhhh.mp3", Volume = 1, Group = "Voice", Pitch = { 0.2, 0.26 }, RollOffMin = 10, RollOffMax = 240 },
	Jumpscare = { Id = "rbxasset://sounds/bass.wav", Volume = 1, Group = "Voice", Pitch = { 0.9, 1.1 }, RollOffMin = 5, RollOffMax = 120 },
	WhisperGhost = { Id = "rbxasset://sounds/uuhhh.mp3", Volume = 0.5, Group = "Voice", Pitch = { 0.42, 0.52 }, RollOffMin = 3, RollOffMax = 30 },
	UnderwaterSwim = { Id = "rbxasset://sounds/action_swim.mp3", Volume = 0.6, Group = "Ambience", Pitch = { 0.35, 0.45 }, Looped = true },
	SecretWhisper = { Id = "rbxasset://sounds/uuhhh.mp3", Volume = 0.55, Group = "Voice", Pitch = { 0.3, 0.38 }, RollOffMin = 3, RollOffMax = 35 },
	CollapseRumble = { Id = "rbxasset://sounds/bass.wav", Volume = 1, Group = "World", Pitch = { 0.2, 0.26 }, Looped = true },

	-- ===================== АТМОСФЕРА =====================
	JungleNight = { Id = "rbxasset://sounds/action_falling.mp3", Volume = 0.3, Group = "Ambience", Pitch = { 0.5, 0.6 }, Looped = true },
	Crickets = { Id = "rbxasset://sounds/electronicpingshort.wav", Volume = 0.08, Group = "Ambience", Pitch = { 1.8, 2.2 }, Looped = true },
	DistantHelicopter = { Id = "rbxasset://sounds/action_swim.mp3", Volume = 0.3, Group = "Ambience", Pitch = { 0.28, 0.34 }, Looped = true },
	TunnelDrone = { Id = "rbxasset://sounds/bass.wav", Volume = 0.35, Group = "Ambience", Pitch = { 0.2, 0.25 }, Looped = true },
	DripWater = { Id = "rbxasset://sounds/impact_water.mp3", Volume = 0.25, Group = "World", Pitch = { 1.4, 1.9 }, RollOffMin = 3, RollOffMax = 45 },
	RadioStatic = { Id = "rbxasset://sounds/electronicpingshort.wav", Volume = 0.3, Group = "Voice", Pitch = { 0.5, 0.7 }, Looped = true },
	HelicopterArrive = { Id = "rbxasset://sounds/action_swim.mp3", Volume = 0.85, Group = "World", Pitch = { 0.34, 0.4 }, Looped = true },

	-- ===================== ИНТЕРФЕЙС =====================
	UiClick = { Id = "rbxasset://sounds/clickfast.wav", Volume = 0.35, Group = "Ui", Pitch = { 1, 1.1 } },
	UiOpenPaper = { Id = "rbxasset://sounds/unsheath.mp3", Volume = 0.3, Group = "Ui", Pitch = { 0.75, 0.85 } },
	EndingSting = { Id = "rbxasset://sounds/bass.wav", Volume = 0.9, Group = "Voice", Pitch = { 0.28, 0.34 } },

	-- ===================== ВЕНТИЛЯЦИЯ / ВОДА =====================
	WaterEnter = { Id = "rbxasset://sounds/impact_water.mp3", Volume = 0.7, Group = "Impact", Pitch = { 0.7, 0.9 }, RollOffMin = 3, RollOffMax = 40 },
	BubbleLoop = { Id = "rbxasset://sounds/action_swim.mp3", Volume = 0.35, Group = "Ambience", Pitch = { 0.5, 0.6 }, Looped = true },
	OxygenLow = { Id = "rbxasset://sounds/bass.wav", Volume = 0.5, Group = "Voice", Pitch = { 0.3, 0.34 }, Looped = true },
	HeartLow = { Id = "rbxasset://sounds/bass.wav", Volume = 0.35, Group = "Voice", Pitch = { 0.2, 0.24 } },
}

-- Быстрый доступ по «алиасам», которые используют скрипты Part 2.
AudioConfig.Aliases = {
	Footstep = "FootstepMud",
	Crawl = "CrawlDrag",
	Gunshot = "PistolShot",
	Empty = "PistolDryFire",
	FleshHit = "TrapPunjiHit",
	Chalk = "ChalkDraw",
	Valve = "ValveTurn",
	Monster = "MonsterGrowl",
	Ghost = "WhisperGhost",
}

function AudioConfig.Resolve(name)
	if type(name) ~= "string" then
		return nil, nil
	end
	if AudioConfig.Sounds[name] then
		return name, AudioConfig.Sounds[name]
	end
	local alias = AudioConfig.Aliases[name]
	if alias and AudioConfig.Sounds[alias] then
		return alias, AudioConfig.Sounds[alias]
	end
	return nil, nil
end

-- Список ключей — AudioManager прогревает их через ContentProvider.
function AudioConfig.GetAllNames()
	local names = {}
	for name in pairs(AudioConfig.Sounds) do
		table.insert(names, name)
	end
	table.sort(names)
	return names
end

return AudioConfig
