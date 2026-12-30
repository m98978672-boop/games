--!strict
-- World Fronts: 2006 — ServerModules/EconomyService.lua
-- Экономический цикл: доход с территорий -> налоги -> содержание -> дефицит.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Utilities = require(ReplicatedStorage.Shared.Utilities)
local DataService = require(script.Parent.DataService)
local TerritoryService = require(script.Parent.TerritoryService)
local EventService = require(script.Parent.EventService)

local EconomyService = {}

EconomyService.balanceHistory = {} :: { [number]: { any } }
EconomyService.lastReport = {} :: { [number]: any }

local function armyUpkeep(nation: any): number
	local sum = 0
	for _, a in ipairs(nation.armies) do
		local def = Config.UNITS[a.unitType]
		if def then sum += def.upkeep * a.count end
	end
	return sum
end

-- Один тик экономики для государства. Возвращает отчёт.
function EconomyService.tickNation(nation: any, atWar: boolean): any
	local gross = TerritoryService.totalIncome(nation)
	-- Налоговый множитель
	local taxMult = nation.taxRate
	if atWar then taxMult *= 0.9 end -- война снижает сбор налогов
	local net: { [string]: number } = {}
	-- Выравнивание применяется только на стартовой площади (2 территории):
	-- после расширения государство получает доход строго со своих земель.
	local eq = nation.equalization or {}
	if #nation.territories > Config.START_TERRITORIES then
		eq = {}
	end
	for _, key in ipairs(Config.RESOURCES) do
		-- Стартовое выравнивание: все игроки получают одинаковый доход
		net[key] = math.max(0, math.floor((gross[key] or 0) * taxMult + (eq[key] or 0)))
	end
	-- Содержание
	local terrUpkeep = TerritoryService.totalUpkeep(nation)
	local armyCost = armyUpkeep(nation)
	local totalUpkeep = math.max(0, terrUpkeep + armyCost + (eq._upkeep or 0))
	-- Применяем: Gold платит за всё; остальные ресурсы тратятся на содержание армии
	for _, key in ipairs(Config.RESOURCES) do
		local delta = net[key]
		if key == "Gold" then delta -= totalUpkeep end
		if key == "Food" then delta -= math.floor(armyCost * 0.3) end
		if key == "Fuel" then delta -= math.floor(armyCost * 0.2) end
		if key == "Energy" then delta -= math.floor(armyCost * 0.15) end
		nation.resources[key] = math.max(0, (nation.resources[key] or 0) + delta)
	end
	-- Дефицит: предупреждение и деградация
	local deficit = false
	if (nation.resources.Gold or 0) <= 0 and totalUpkeep > 0 then
		deficit = true
		EventService.push("economy", nation.name .. ": Gold deficit! Upkeep unpaid.", nation.id)
		-- Сокращение содержания: деградация морали армии
		for _, a in ipairs(nation.armies) do
			a.morale = Utilities.clamp(a.morale - 5, 0, 100)
		end
	end
	-- История баланса
	local hist = EconomyService.balanceHistory[nation.id]
	if hist == nil then
		hist = {}
		EconomyService.balanceHistory[nation.id] = hist
	end
	table.insert(hist, { time = os.time(), gold = nation.resources.Gold, net = Utilities.copyBag(net), upkeep = totalUpkeep })
	if #hist > 50 then table.remove(hist, 1) end

	local report = {
		gross = gross, net = net, terrUpkeep = terrUpkeep, armyUpkeep = armyCost,
		totalUpkeep = totalUpkeep, deficit = deficit, balance = Utilities.copyBag(nation.resources),
	}
	EconomyService.lastReport[nation.id] = report
	return report
end

function EconomyService.tickAll(warService: any)
	for _, nation in pairs(DataService.nations) do
		local atWar = false
		if warService ~= nil then
			atWar = warService.isNationAtWar(nation.id)
		end
		EconomyService.tickNation(nation, atWar)
	end
end

function EconomyService.canAfford(nation: any, cost: { [string]: number }): boolean
	for k, v in pairs(cost) do
		if (nation.resources[k] or 0) < v then return false end
	end
	return true
end

function EconomyService.pay(nation: any, cost: { [string]: number }): boolean
	if not EconomyService.canAfford(nation, cost) then return false end
	for k, v in pairs(cost) do
		nation.resources[k] = (nation.resources[k] or 0) - v
	end
	return true
end

function EconomyService.grant(nation: any, bag: { [string]: number })
	for k, v in pairs(bag) do
		nation.resources[k] = (nation.resources[k] or 0) + v
	end
end

return EconomyService
