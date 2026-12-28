-- ReplicatedStorage/GameConfig (ModuleScript)
local GameConfig = {
	-- Лобби / телепорт (используется LobbyManager из Части 2)
	UsePlaceTeleport = false, -- true: отряд уезжает на ReserveServer (только в опубликованной игре)
	MaxSquadSize = 4,
	MaxLobbyPlayers = 30, -- большое общее лобби: до 30 человек, отряды внутри него маленькие
	AllowQuickDeploy = false, -- рация в лобби: в Studio работает всегда, в продакшене только при true

	-- Движение
	WalkSpeed = 12,
	CrawlSpeed = 5,
	CrawlHipHeightR15 = 0.2,
	CrawlHipHeightR6 = -1.8,
	CrawlCameraOffsetY = -0.4, -- вместе с опусканием HipHeight камера опускается примерно на 2.2 studs
	CameraForward = -0.45,
	StandClearance = 5.3, -- сколько studs над полом нужно, чтобы встать

	-- Окружение
	TunnelDepth = -8, -- камера ниже этой высоты считается под землёй
	TunnelFogStart = 8,
	TunnelFogEnd = 50,

	-- Пистолет
	PistolStartAmmo = 7,
	AmmoBoxMin = 4,
	AmmoBoxMax = 7,
	PistolCooldown = 0.35,
	PistolRange = 200,
	HeadDamage = 100,
	BodyDamage = 40, -- 3 попадания в тело
	FriendlyFire = false,

	-- Фонарик
	BatterySeconds = 150,
	BatteryPickupPercent = 50,
	BatteryLowPercent = 20,

	-- Мел
	MaxMarks = 60,
	MarkRange = 9,

	-- Лечение
	HealAmount = 45,
	HealCooldown = 25,
	SelfHealTime = 5,
	MedicSelfHealTime = 2.5,
	AllyHealTime = 4,
	MedicAllyHealTime = 1.8,

	Roles = {
		[1] = {Id = "Commander", Title = "Командир"},
		[2] = {Id = "Medic", Title = "Медик"},
		[3] = {Id = "RTO", Title = "Радист"},
		[4] = {Id = "Assault", Title = "Штурмовик"},
	},
}

return GameConfig
