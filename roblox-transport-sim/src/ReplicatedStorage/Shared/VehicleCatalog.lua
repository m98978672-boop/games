-- Shared catalog used by the server and the in-game configurator.
-- All prices and statistics are validated again on the server before use.
local Catalog = {}

Catalog.Metrics = {
	{ key = "power", label = "Мощность", short = "Тяга" },
	{ key = "efficiency", label = "Экономичность", short = "Расход" },
	{ key = "durability", label = "Надёжность", short = "Ресурс" },
	{ key = "handling", label = "Управляемость", short = "Контроль" },
	{ key = "utility", label = "Практичность", short = "Полезность" },
	{ key = "comfort", label = "Комфорт", short = "Комфорт" },
}

Catalog.Bodies = {
	city = {
		id = "city",
		name = "Городской хэтчбек",
		description = "Компактный кузов для плотного трафика.",
		cost = 4500,
		color = Color3.fromRGB(45, 174, 190),
		stats = { power = 55, efficiency = 88, durability = 62, handling = 85, utility = 56, comfort = 82 },
	},
	van = {
		id = "van",
		name = "Грузовой фургон",
		description = "Большой объём и удобная погрузка.",
		cost = 6500,
		color = Color3.fromRGB(226, 159, 72),
		stats = { power = 62, efficiency = 63, durability = 78, handling = 58, utility = 95, comfort = 70 },
	},
	pickup = {
		id = "pickup",
		name = "Пикап 4×4",
		description = "Усиленный кузов для тяжёлых маршрутов.",
		cost = 7500,
		color = Color3.fromRGB(123, 159, 112),
		stats = { power = 74, efficiency = 57, durability = 86, handling = 67, utility = 86, comfort = 67 },
	},
}

Catalog.Engines = {
	eco = {
		id = "eco",
		name = "Экономичный",
		description = "Небольшая мощность, зато низкий расход.",
		cost = 5000,
		stats = { power = 45, efficiency = 96, durability = 76, handling = 70, utility = 58, comfort = 70 },
	},
	balanced = {
		id = "balanced",
		name = "Сбалансированный",
		description = "Разумный компромисс для ежедневной работы.",
		cost = 7500,
		stats = { power = 68, efficiency = 75, durability = 80, handling = 75, utility = 67, comfort = 76 },
	},
	sport = {
		id = "sport",
		name = "Турбированный",
		description = "Сильная тяга и быстрый разгон.",
		cost = 11500,
		stats = { power = 94, efficiency = 42, durability = 64, handling = 85, utility = 60, comfort = 62 },
	},
}

Catalog.Chassis = {
	light = {
		id = "light",
		name = "Лёгкая рама",
		description = "Меньше масса — легче управлять.",
		cost = 3500,
		stats = { power = 75, efficiency = 85, durability = 55, handling = 88, utility = 61, comfort = 72 },
	},
	balanced = {
		id = "balanced",
		name = "Универсальная рама",
		description = "Надёжная основа без крайностей.",
		cost = 5200,
		stats = { power = 70, efficiency = 72, durability = 76, handling = 75, utility = 72, comfort = 77 },
	},
	reinforced = {
		id = "reinforced",
		name = "Усиленная рама",
		description = "Выше ресурс и грузоподъёмность.",
		cost = 7600,
		stats = { power = 64, efficiency = 58, durability = 96, handling = 68, utility = 88, comfort = 63 },
	},
}

Catalog.Tires = {
	road = {
		id = "road",
		name = "Дорожные",
		description = "Тихие шины для асфальта.",
		cost = 1600,
		stats = { power = 66, efficiency = 82, durability = 62, handling = 91, utility = 55, comfort = 78 },
	},
	mixed = {
		id = "mixed",
		name = "Универсальные",
		description = "Одинаково уверенно на дороге и грунте.",
		cost = 2300,
		stats = { power = 72, efficiency = 70, durability = 81, handling = 77, utility = 78, comfort = 72 },
	},
	offroad = {
		id = "offroad",
		name = "Вездеходные",
		description = "Крупный протектор для сложного покрытия.",
		cost = 3600,
		stats = { power = 77, efficiency = 54, durability = 95, handling = 68, utility = 92, comfort = 64 },
	},
}

Catalog.MarketProfiles = {
	{
		id = "urban",
		title = "Городской автопарк",
		buyer = "Парк «Мобильность»",
		focus = "экономичность, управляемость и комфорт",
		description = "Покупатель ищет удобный транспорт для ежедневных городских маршрутов.",
		weights = { power = 0.08, efficiency = 0.25, durability = 0.10, handling = 0.22, utility = 0.10, comfort = 0.25 },
	},
	{
		id = "logistics",
		title = "Служба доставки",
		buyer = "Логистическая группа «Поток»",
		focus = "полезность, ресурс и низкие затраты",
		description = "Покупателю важны грузовой потенциал и надёжная работа каждый день.",
		weights = { power = 0.08, efficiency = 0.18, durability = 0.24, handling = 0.08, utility = 0.32, comfort = 0.10 },
	},
	{
		id = "expedition",
		title = "Экспедиционный клуб",
		buyer = "Клуб «Дальний маршрут»",
		focus = "ресурс, тяга и контроль на плохой дороге",
		description = "Покупатель готов платить за выносливую машину для сложных маршрутов.",
		weights = { power = 0.18, efficiency = 0.06, durability = 0.30, handling = 0.20, utility = 0.20, comfort = 0.06 },
	},
	{
		id = "eco",
		title = "Эко-такси",
		buyer = "Сервис «Чистый город»",
		focus = "экономичность, комфорт и предсказуемое обслуживание",
		description = "Покупатель выбирает практичные машины с низким расходом и хорошим ресурсом.",
		weights = { power = 0.06, efficiency = 0.34, durability = 0.16, handling = 0.12, utility = 0.18, comfort = 0.14 },
	},
}

Catalog.LineUpgradeCosts = {
	[2] = 18000,
	[3] = 45000,
	[4] = 88000,
}

Catalog.MaxLineLevel = 4
Catalog.BaseBuildSeconds = 18

function Catalog.GetBuild(selection)
	if type(selection) ~= "table" then
		return nil
	end

	local body = Catalog.Bodies[selection.body]
	local engine = Catalog.Engines[selection.engine]
	local chassis = Catalog.Chassis[selection.chassis]
	local tires = Catalog.Tires[selection.tires]
	if not body or not engine or not chassis or not tires then
		return nil
	end

	local stats = {}
	for _, metric in ipairs(Catalog.Metrics) do
		local key = metric.key
		local combined = body.stats[key] + engine.stats[key] + chassis.stats[key] + tires.stats[key]
		stats[key] = math.clamp(math.floor(combined / 4 + 0.5), 25, 99)
	end

	return {
		body = body,
		engine = engine,
		chassis = chassis,
		tires = tires,
		cost = body.cost + engine.cost + chassis.cost + tires.cost,
		stats = stats,
		name = body.name,
	}
end

function Catalog.GetMarketProfile(slot)
	local count = #Catalog.MarketProfiles
	local index = (slot % count) + 1
	return Catalog.MarketProfiles[index]
end

return Catalog
