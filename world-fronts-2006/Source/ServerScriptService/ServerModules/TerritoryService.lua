--!strict
-- World Fronts: 2006 — ServerModules/TerritoryService.lua
-- Доход территории, гарнизон, захват, повреждения, осада.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local MapService = require(script.Parent.MapService)
local DataService = require(script.Parent.DataService)
local EventService = require(script.Parent.EventService)

local TerritoryService = {}

-- Пересчёт валового дохода территории (источник каждого ресурса).
function TerritoryService.recalcIncome(terr: any)
	local def = Config.TERRITORY_TYPES[terr.terrType]
	local income: { [string]: number } = {}
	for _, key in ipairs(Config.RESOURCES) do
		income[key] = (def.income[key] or 0) * terr.devLevel
	end
	-- Инфраструктура
	local b = terr.buildings
	if (b.Farm or 0) > 0 then income.Food += 20 * b.Farm end
	if (b.Mine or 0) > 0 then
		income.RareMetals += 12 * b.Mine
		income.Materials += 10 * b.Mine
	end
	if (b.PowerPlant or 0) > 0 then income.Energy += 18 * b.PowerPlant end
	if (b.PortBuilding or 0) > 0 then income.Gold += 25 * b.PortBuilding end
	if (b.Refinery or 0) > 0 then
		local conv = math.min(income.Oil, 20 * b.Refinery)
		income.Fuel += conv
	end
	-- Штрафы: повреждения и осада
	local dmgMult = 1 - (terr.damage / 200) -- damage 0..100 -> до -50%
	if terr.status == "Besieged" then
		dmgMult *= (1 - Config.BATTLE.siegeIncomePenalty)
	end
	if terr.status == "Destroyed" then
		dmgMult = 0.1
	end
	for _, key in ipairs(Config.RESOURCES) do
		income[key] = math.max(0, math.floor(income[key] * dmgMult))
	end
	terr.income = income
	-- Содержание
	local upkeep = def.upkeep
	for bid, lvl in pairs(b) do
		local bd = Config.BUILDINGS[bid]
		if bd then upkeep += bd.upkeep * lvl end
	end
	terr.upkeep = upkeep
end

function TerritoryService.recalcAll()
	for _, terr in pairs(MapService.territories) do
		TerritoryService.recalcIncome(terr)
	end
end

-- Стартовая зона: ровно 2 соседние свободные территории (одинаковая площадь у всех).
-- startId = nil -> выбирается первый свободный слот (детерминированно, по возрастанию id).
function TerritoryService.assignStartTerritories(nation: any, startId: number?): boolean
	local sId = startId
	if sId == nil or MapService.getTerritory(sId) == nil or MapService.getTerritory(sId).ownerId ~= nil then
		local DataService = require(script.Parent.DataService)
		sId = DataService.claimStartSlot()
	end
	if sId == nil then return false end
	local terr = MapService.getTerritory(sId)
	terr.ownerId = nation.id
	terr.garrison = { Infantry = Config.START_GARRISON }
	terr.lastChanged = os.time()
	table.insert(nation.territories, sId)
	-- Вторая территория — первый свободный сосед (детерминированно)
	local second: number? = nil
	local nbrs = MapService.graph[sId] or {}
	for _, n in ipairs(nbrs) do
		local t2 = MapService.getTerritory(n)
		if t2 ~= nil and t2.ownerId == nil then
			second = n
			break
		end
	end
	if second ~= nil then
		local t2 = MapService.getTerritory(second)
		t2.ownerId = nation.id
		t2.garrison = { Infantry = 1 }
		t2.lastChanged = os.time()
		table.insert(nation.territories, second)
	end
	MapService.setOwnerVisual(sId, nation.color)
	if second ~= nil then MapService.setOwnerVisual(second, nation.color) end
	TerritoryService.recalcAll()
	return second ~= nil
end

function TerritoryService.capture(terr: any, newOwner: any, oldOwner: any?)
	if oldOwner ~= nil and oldOwner.territories ~= nil then
		for i, tid in ipairs(oldOwner.territories) do
			if tid == terr.id then
				table.remove(oldOwner.territories, i)
				break
			end
		end
	end
	terr.ownerId = newOwner.id
	terr.status = "Normal"
	terr.damage = math.max(0, terr.damage - 20) -- частично повреждённые здания остаются
	terr.siegeArmyId = nil
	terr.lastChanged = os.time()
	-- Гарнизон сокращается при захвате
	local g = terr.garrison
	for k, v in pairs(g) do
		g[k] = math.floor(v * 0.5)
		if g[k] <= 0 then g[k] = nil end
	end
	table.insert(newOwner.territories, terr.id)
	newOwner.stats.captures += 1
	newOwner.reputation = Utilities.clamp(newOwner.reputation + 2, -100, 100)
	MapService.setOwnerVisual(terr.id, newOwner.color)
	MapService.setSiegeVisual(terr.id, false)
	TerritoryService.recalcIncome(terr)
	EventService.push("war", newOwner.name .. " captured " .. terr.name, newOwner.id)
end

function TerritoryService.applySiegeDamage(terr: any, amount: number)
	terr.damage = Utilities.clamp(terr.damage + amount, 0, 100)
	if terr.damage >= 100 then
		terr.status = "Destroyed"
	elseif terr.damage >= 40 then
		terr.status = "Damaged"
	end
	TerritoryService.recalcIncome(terr)
end

-- Осада: одновременно только одна осаждающая армия.
-- Повторная параллельная атака другой армией отклоняется (возвращает false).
function TerritoryService.setBesieged(terr: any, armyId: number?): boolean
	if armyId ~= nil then
		if terr.siegeArmyId ~= nil and terr.siegeArmyId ~= armyId then
			return false
		end
		terr.status = "Besieged"
		terr.siegeArmyId = armyId
		MapService.setSiegeVisual(terr.id, true)
	else
		if terr.status == "Besieged" then terr.status = "Normal" end
		terr.siegeArmyId = nil
		MapService.setSiegeVisual(terr.id, false)
	end
	TerritoryService.recalcIncome(terr)
	return true
end

-- Проверка, можно ли начать осаду (без изменения состояния).
function TerritoryService.canBesiege(terr: any, armyId: number): boolean
	return terr.siegeArmyId == nil or terr.siegeArmyId == armyId
end

function TerritoryService.totalIncome(nation: any): { [string]: number }
	local total: { [string]: number } = {}
	for _, key in ipairs(Config.RESOURCES) do total[key] = 0 end
	for _, tid in ipairs(nation.territories) do
		local terr = MapService.getTerritory(tid)
		if terr ~= nil then
			for _, key in ipairs(Config.RESOURCES) do
				total[key] += terr.income[key] or 0
			end
		end
	end
	return total
end

-- Выравнивание стартового дохода: все игроки получают одинаковый доход
-- независимо от типов стартовых территорий (при одинаковой площади/ресурсах).
function TerritoryService.equalizeStartIncome(nation: any, baseline: { [string]: number }, baselineUpkeep: number)
	local inc = TerritoryService.totalIncome(nation)
	nation.equalization = {}
	for _, key in ipairs(Config.RESOURCES) do
		nation.equalization[key] = (baseline[key] or 0) - (inc[key] or 0)
	end
	nation.equalization._upkeep = baselineUpkeep - TerritoryService.totalUpkeep(nation)
end

function TerritoryService.totalUpkeep(nation: any): number
	local sum = 0
	for _, tid in ipairs(nation.territories) do
		local terr = MapService.getTerritory(tid)
		if terr ~= nil then sum += terr.upkeep end
	end
	return sum
end

function TerritoryService.territorySnapshot(terr: any): any
	return {
		id = terr.id, name = terr.name, region = terr.region, continent = terr.continent,
		terrType = terr.terrType, ownerId = terr.ownerId, status = terr.status,
		garrison = Utilities.copyBag(terr.garrison), defenseLevel = terr.defenseLevel,
		devLevel = terr.devLevel, buildings = Utilities.copyBag(terr.buildings),
		neighbors = Utilities.copyBag(terr.neighbors), income = Utilities.copyBag(terr.income),
		upkeep = terr.upkeep, damage = terr.damage, position = terr.position,
	}
end

return TerritoryService
