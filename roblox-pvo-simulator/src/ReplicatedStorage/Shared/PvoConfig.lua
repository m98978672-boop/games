-- Fictional gameplay values shared by the server and interface.
local Config = {}

Config.Title = "НЕБОЩИТ"
Config.StartingCredits = 3000
Config.StartingAmmo = 8
Config.StartingTech = 0
Config.StartingLauncherLevel = 1
Config.StartingRadarLevel = 1
Config.StartingFactoryLevel = 0
Config.MaxAmmo = 60

Config.Delivery = {
	ammo = 8,
	credits = 900,
	seconds = 12,
}

Config.Waves = {
	firstDelay = 10,
	pause = 22,
	spawnInterval = 4.5,
	baseCount = 2,
	maxExtra = 4,
}

Config.BaseHealth = 100
Config.FactoryProductionSeconds = {
	[1] = 45,
	[2] = 30,
	[3] = 18,
}

Config.Upgrades = {
	launcher = {
		[2] = { credits = 1600, tech = 2, label = "Пусковая II", detail = "Точнее перехват и быстрее перезарядка." },
		[3] = { credits = 4500, tech = 5, label = "Пусковая III", detail = "Продвинутый модуль перехвата." },
	},
	radar = {
		[2] = { credits = 1400, tech = 2, label = "Радар II", detail = "Раньше обнаруживает быстрые цели." },
		[3] = { credits = 3800, tech = 5, label = "Радар III", detail = "Улучшает сопровождение нескольких целей." },
	},
	factory = {
		[1] = { credits = 6000, tech = 6, requiredLauncher = 2, requiredRadar = 2, label = "Построить завод", detail = "Завод автоматически производит ракеты-перехватчики." },
		[2] = { credits = 5500, tech = 4, label = "Линия снабжения II", detail = "Производство ускоряется до одной ракеты за 30 секунд." },
		[3] = { credits = 12000, tech = 7, label = "Линия снабжения III", detail = "Максимальная скорость производства." },
	},
}

Config.Threats = {
	standard = { name = "Учебная ракета", health = 1, speed = 10, damage = 12, reward = 320, color = Color3.fromRGB(245, 91, 75) },
	fast = { name = "Быстрая цель", health = 1, speed = 15, damage = 10, reward = 440, color = Color3.fromRGB(255, 147, 76) },
	heavy = { name = "Тяжёлая цель", health = 2, speed = 8, damage = 24, reward = 620, color = Color3.fromRGB(211, 76, 111) },
}

Config.FactorySlots = {
	{ x = 58, z = 92 }, { x = 80, z = 92 }, { x = 102, z = 92 }, { x = 124, z = 92 },
	{ x = 146, z = 92 }, { x = 168, z = 92 }, { x = 58, z = 119 }, { x = 80, z = 119 },
	{ x = 102, z = 119 }, { x = 124, z = 119 }, { x = 146, z = 119 }, { x = 168, z = 119 },
}

return Config
