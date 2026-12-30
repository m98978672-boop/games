--!strict
-- Постройки (раздел 9): названия, базовые цены за уровень 1 и сроки
-- строительства в ходах. Цены уровней 2 и 3 — множители из Config.Buildings.
-- Эффекты уже работают в экономике (раздел 8) или появятся в боях (этап 4):
-- крепость — защита региона, порт нужен кораблям, аэродром — самолётам.

export type BuildingDef = {
	key: string,
	name: string,
	basePrice: number, -- деньги за уровень 1
	buildTurns: number, -- ходов на строительство одного уровня
	desc: string,
}

local BuildingData = {}

local DEFS: { BuildingDef } = {
	{ key = "farm", name = "Ферма", basePrice = 60, buildTurns = 1, desc = "+40% еды региона за уровень" },
	{ key = "mine", name = "Шахта", basePrice = 80, buildTurns = 2, desc = "+50% металла региона за уровень" },
	{ key = "rig", name = "Нефтяная вышка", basePrice = 100, buildTurns = 2, desc = "+50% нефти региона за уровень" },
	{ key = "factory", name = "Завод", basePrice = 150, buildTurns = 3, desc = "+30% денег региона за уровень; нужна для техники" },
	{ key = "barracks", name = "Казарма", basePrice = 80, buildTurns = 2, desc = "Нужна для найма пехоты" },
	{ key = "fortress", name = "Крепость", basePrice = 120, buildTurns = 3, desc = "Усиливает защиту региона в бою (+15% за уровень)" },
	{ key = "port", name = "Порт", basePrice = 100, buildTurns = 2, desc = "Нужен для найма кораблей" },
	{ key = "airfield", name = "Аэродром", basePrice = 160, buildTurns = 3, desc = "Нужен для найма самолётов" },
	{ key = "hospital", name = "Больница", basePrice = 70, buildTurns = 2, desc = "+1 довольство и рост населения за уровень" },
	{ key = "school", name = "Школа", basePrice = 70, buildTurns = 2, desc = "+5% денег региона за уровень" },
}

BuildingData.List = DEFS

local BY_KEY: { [string]: BuildingDef } = {}
for _, def in ipairs(DEFS) do
	BY_KEY[def.key] = def
end
BuildingData.ByKey = BY_KEY

function BuildingData.name(key: string): string
	local def = BY_KEY[key]
	if def then
		return def.name
	end
	return key
end

return BuildingData
