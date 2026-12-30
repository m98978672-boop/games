--!strict
-- Виды войск (раздел 10): шесть типов. Цена — деньги/металл/нефть за отряд,
-- скорость — регионы (очки пути) за ход, срок найма — в ходах.
-- Атака и защита применяются в боях на этапе 4; содержание за ход живёт
-- в Config.ArmyUpkeep. Техника требует завод, самолёты — аэродром,
-- корабли — порт (поле requires — ключ постройки, нужен уровень >= 1).

export type UnitDef = {
	kind: string,
	name: string,
	priceMoney: number,
	priceMetal: number,
	priceOil: number,
	attack: number,
	defense: number,
	speed: number, -- очки пути за ход: сухопутное плечо = 1, морское = ходы пути
	productionTurns: number,
	requires: string, -- ключ постройки из BuildingData
	seaOnly: boolean, -- корабли ходят только по морским путям
	air: boolean, -- самолёты летают по любым соседям с ценой плеча 1
}

local UnitData = {}

local DEFS: { UnitDef } = {
	{
		kind = "infantry", name = "Пехота",
		priceMoney = 10, priceMetal = 0, priceOil = 0,
		attack = 10, defense = 10, speed = 1, productionTurns = 1,
		requires = "barracks", seaOnly = false, air = false,
	},
	{
		kind = "tank", name = "Танк",
		priceMoney = 60, priceMetal = 20, priceOil = 5,
		attack = 30, defense = 20, speed = 2, productionTurns = 2,
		requires = "factory", seaOnly = false, air = false,
	},
	{
		kind = "artillery", name = "Артиллерия",
		priceMoney = 40, priceMetal = 15, priceOil = 0,
		attack = 25, defense = 5, speed = 1, productionTurns = 2,
		requires = "factory", seaOnly = false, air = false,
	},
	{
		kind = "plane", name = "Самолёт",
		priceMoney = 100, priceMetal = 10, priceOil = 15,
		attack = 40, defense = 10, speed = 8, productionTurns = 2,
		requires = "airfield", seaOnly = false, air = true,
	},
	{
		kind = "ship", name = "Корабль",
		priceMoney = 120, priceMetal = 30, priceOil = 10,
		attack = 35, defense = 25, speed = 2, productionTurns = 2,
		requires = "port", seaOnly = true, air = false,
	},
	{
		kind = "aa", name = "ПВО",
		priceMoney = 25, priceMetal = 5, priceOil = 0,
		attack = 5, defense = 15, speed = 1, productionTurns = 1,
		requires = "factory", seaOnly = false, air = false,
	},
}

-- Корабли ходят только по морским путям.
DEFS[5].seaOnly = true

UnitData.List = DEFS

local BY_KIND: { [string]: UnitDef } = {}
for _, def in ipairs(DEFS) do
	BY_KIND[def.kind] = def
end
UnitData.ByKind = BY_KIND

function UnitData.def(kind: string): UnitDef
	local def = BY_KIND[kind]
	if def then
		return def
	end
	return DEFS[1] -- пехота: запасной вариант для старых записей
end

function UnitData.name(kind: string): string
	return UnitData.def(kind).name
end

return UnitData
